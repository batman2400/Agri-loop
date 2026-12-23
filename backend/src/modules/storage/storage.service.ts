import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MembershipStatus } from '@prisma/client';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import type { RequestActor } from '../../common/auth/actor.types';
import { PrismaService } from '../../common/prisma/prisma.service';

const ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const DEFAULT_SIGNED_TTL_SECONDS = 60;

export class RequestUploadUrlDto {
  @ApiProperty({ example: 'stall-photo.jpg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fileName: string;

  @ApiProperty({ enum: ALLOWED_CONTENT_TYPES })
  @IsEnum(ALLOWED_CONTENT_TYPES)
  contentType: (typeof ALLOWED_CONTENT_TYPES)[number];

  @ApiProperty({ example: 102400 })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  organizationId?: string;
}

@Injectable()
export class StorageService {
  private readonly supabase: SupabaseClient | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const url = this.config.get<string>('SUPABASE_URL');
    const key = this.config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (url && key && this.config.get<string>('SUPABASE_STORAGE_MOCK') !== 'true') {
      this.supabase = createClient(url, key, { auth: { persistSession: false } });
    }
  }

  private getBucket(): string {
    return this.config.get<string>('SUPABASE_STORAGE_BUCKET') ?? 'agriloop-private';
  }

  private getSigningSecret(): string {
    return (
      this.config.get<string>('STORAGE_SIGNING_SECRET') ??
      this.config.get<string>('SUPABASE_JWT_SECRET') ??
      'dev-storage-signing-secret'
    );
  }

  async createUploadSlot(actor: RequestActor, dto: RequestUploadUrlDto) {
    if (dto.organizationId) {
      const m = await this.prisma.membership.findUnique({
        where: {
          organizationId_profileId: {
            organizationId: dto.organizationId,
            profileId: actor.profileId,
          },
        },
      });
      if (!m || m.status !== MembershipStatus.ACTIVE) {
        throw new ForbiddenException({
          code: 'MEMBERSHIP_REQUIRED',
          message: 'Active membership is required to upload files for this organization.',
        });
      }
    }

    const bucket = this.getBucket();
    const scope = dto.organizationId ? `orgs/${dto.organizationId}` : `personal/${actor.profileId}`;
    const safeName = dto.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectPath = `${scope}/${randomUUID()}-${safeName}`;

    const asset = await this.prisma.fileAsset.create({
      data: {
        bucket,
        objectPath,
        contentType: dto.contentType,
        sizeBytes: dto.sizeBytes,
        isPublic: false,
        ownerProfileId: actor.profileId,
        organizationId: dto.organizationId ?? null,
        originalName: dto.fileName,
      },
    });

    if (this.supabase) {
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .createSignedUploadUrl(objectPath);
      if (error || !data) {
        throw new UnprocessableEntityException({
          code: 'STORAGE_UPLOAD_FAILED',
          message: 'Could not create upload URL.',
        });
      }
      return {
        assetId: asset.id,
        bucket,
        objectPath,
        uploadUrl: data.signedUrl,
        isMock: false,
      };
    }

    const expiresAt = Math.floor(Date.now() / 1000) + DEFAULT_SIGNED_TTL_SECONDS;
    const sig = this.computeSignature(asset.id, expiresAt);
    return {
      assetId: asset.id,
      bucket,
      objectPath,
      uploadUrl: `mock-storage://upload/${encodeURIComponent(objectPath)}?exp=${expiresAt}&sig=${sig}`,
      isMock: true,
    };
  }

  async getSignedDownloadUrl(
    actor: RequestActor,
    assetId: string,
    ttlSeconds = DEFAULT_SIGNED_TTL_SECONDS,
  ) {
    const asset = await this.prisma.fileAsset.findUnique({ where: { id: assetId } });
    if (!asset) {
      throw new NotFoundException({
        code: 'FILE_NOT_FOUND',
        message: 'File not found.',
      });
    }

    let authorized = actor.isOperator || asset.isPublic || asset.ownerProfileId === actor.profileId;
    if (!authorized && asset.organizationId) {
      const m = await this.prisma.membership.findUnique({
        where: {
          organizationId_profileId: {
            organizationId: asset.organizationId,
            profileId: actor.profileId,
          },
        },
      });
      authorized = Boolean(m && m.status === MembershipStatus.ACTIVE);
    }

    if (!authorized) {
      // Return 404 so private file existence is never leaked across vendors.
      throw new NotFoundException({
        code: 'FILE_NOT_FOUND',
        message: 'File not found.',
      });
    }

    const clampedTtl = Math.max(10, Math.min(300, ttlSeconds));
    const expiresAtUnix = Math.floor(Date.now() / 1000) + clampedTtl;

    if (this.supabase) {
      const { data, error } = await this.supabase.storage
        .from(asset.bucket)
        .createSignedUrl(asset.objectPath, clampedTtl);
      if (error || !data) {
        throw new UnprocessableEntityException({
          code: 'STORAGE_SIGN_FAILED',
          message: 'Could not generate download URL.',
        });
      }
      return {
        assetId: asset.id,
        url: data.signedUrl,
        expiresAt: new Date(expiresAtUnix * 1000).toISOString(),
        isMock: false,
      };
    }

    const sig = this.computeSignature(asset.id, expiresAtUnix);
    return {
      assetId: asset.id,
      url: `mock-storage://download/${asset.id}?exp=${expiresAtUnix}&sig=${sig}`,
      expiresAt: new Date(expiresAtUnix * 1000).toISOString(),
      isMock: true,
    };
  }

  verifyMockSignedToken(assetId: string, expiresAtUnix: number, signature: string, nowUnix?: number): boolean {
    const now = nowUnix ?? Math.floor(Date.now() / 1000);
    if (expiresAtUnix < now) {
      return false;
    }
    const expected = this.computeSignature(assetId, expiresAtUnix);
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private computeSignature(assetId: string, expiresAtUnix: number): string {
    return createHmac('sha256', this.getSigningSecret())
      .update(`${assetId}:${expiresAtUnix}`)
      .digest('hex');
  }
}

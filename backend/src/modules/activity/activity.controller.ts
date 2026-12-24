import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { RequestActor } from '../../common/auth/actor.types';
import { OperatorGuard } from '../../common/auth/operator.guard';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { TokenVerifierService } from '../../common/auth/token-verifier.service';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { resetDemoDatabase } from '../../common/prisma/demo-seed';
import { PrismaService } from '../../common/prisma/prisma.service';

interface ActivityCursor {
  createdAt: string;
  id: string;
}

function encodeActivityCursor(c: ActivityCursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}

function decodeActivityCursor(raw?: string): ActivityCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<ActivityCursor>;
    if (
      typeof parsed.createdAt === 'string' &&
      typeof parsed.id === 'string' &&
      !Number.isNaN(new Date(parsed.createdAt).getTime()) &&
      /^[0-9a-f-]{36}$/i.test(parsed.id)
    ) {
      return parsed as ActivityCursor;
    }
  } catch {
    // ignore malformed cursor
  }
  return null;
}

@ApiTags('Activity & Reporting')
@Controller()
export class ActivityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tokenVerifier: TokenVerifierService,
  ) {}

  @Get('activity')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'cursor', required: false })
  @ApiOperation({ summary: 'Get authenticated participant activity feed (cursor-paged by event time then ID)' })
  async getActivity(
    @CurrentActor() actor: RequestActor,
    @Query('limit') limitRaw?: string,
    @Query('cursor') cursorRaw?: string,
  ) {
    const limit = Math.max(1, Math.min(50, Number.parseInt(limitRaw ?? '20', 10) || 20));
    const cursor = decodeActivityCursor(cursorRaw);
    const cursorDate = cursor ? new Date(cursor.createdAt) : null;

    const rows = await this.prisma.runAsActor(actor, (tx) =>
      tx.activityEvent.findMany({
        where: {
          recipientProfileId: actor.profileId,
          ...(cursor && cursorDate
            ? {
                OR: [
                  { createdAt: { lt: cursorDate } },
                  { createdAt: cursorDate, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      }),
    );

    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    const nextCursor =
      rows.length > limit && last
        ? encodeActivityCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
        : null;

    return { items, nextCursor };
  }

  @Get('operations/:action/:key')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Look up a durable operation by action and Idempotency-Key for the signed-in actor and context',
  })
  async getOperation(
    @CurrentActor() actor: RequestActor,
    @Param('action') action: string,
    @Param('key') idempotencyKey: string,
  ) {
    const op = await this.prisma.runAsActor(actor, (tx) =>
      tx.operation.findUnique({
        where: {
          actorProfileId_actingContext_action_idempotencyKey: {
            actorProfileId: actor.profileId,
            actingContext: actor.actingContext,
            action,
            idempotencyKey,
          },
        },
      }),
    );

    if (!op) {
      throw new NotFoundException({
        code: 'OPERATION_NOT_FOUND',
        message: 'No committed operation was found for this key in the current context.',
      });
    }

    return {
      action: op.action,
      idempotencyKey: op.idempotencyKey,
      actingContext: op.actingContext,
      resultId: op.resultId,
      committed: op.responsePayload !== null,
      response: op.responsePayload,
      createdAt: op.createdAt.toISOString(),
    };
  }

  @Get('revisions')
  @ApiOperation({
    summary:
      'Read public catalog revisions and (when a valid Bearer token is sent) the caller personal inbox revision',
  })
  async getRevisions(@Headers('authorization') authHeader?: string) {
    return this.readRevisionsSnapshot(authHeader);
  }

  @Get('revisions/stream')
  @ApiOperation({
    summary:
      'Server-Sent Events revision signal stream for local/demo browsers when Supabase Realtime is not configured',
  })
  async streamRevisions(
    @Req() req: Request,
    @Res() res: Response,
    @Headers('authorization') authHeader?: string,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    const seenCatalog = new Map<string, string>();
    let seenInbox: string | null = null;

    const sendFrame = (event: unknown) => {
      if (closed) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      const initial = await this.readRevisionsSnapshot(authHeader);
      for (const c of initial.catalog) {
        seenCatalog.set(c.areaKey, c.revision);
      }
      seenInbox = initial.inboxRevision;
      sendFrame({ type: 'ready', ...initial });
    } catch {
      res.end();
      return;
    }

    const pollTimer = setInterval(() => {
      void (async () => {
        if (closed) return;
        try {
          const snap = await this.readRevisionsSnapshot(authHeader);
          for (const c of snap.catalog) {
            const prev = seenCatalog.get(c.areaKey);
            if (prev !== c.revision) {
              seenCatalog.set(c.areaKey, c.revision);
              sendFrame({ type: 'catalog_revisions', areaKey: c.areaKey, revision: c.revision });
            }
          }
          if (snap.inboxRevision !== null && snap.inboxRevision !== seenInbox) {
            seenInbox = snap.inboxRevision;
            sendFrame({ type: 'inbox_revisions', revision: snap.inboxRevision });
          }
        } catch {
          // Transient DB hiccup; keep connection open until client or max lifetime closes it
        }
      })();
    }, 750);

    const maxLifetime = setTimeout(() => {
      cleanup();
      res.end();
    }, 55_000);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(pollTimer);
      clearTimeout(maxLifetime);
    };

    req.on('close', cleanup);
  }

  private async readRevisionsSnapshot(authHeader?: string): Promise<{
    catalog: Array<{ areaKey: string; revision: string }>;
    inboxRevision: string | null;
  }> {
    let verifiedSub: string | null = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const verified = await this.tokenVerifier.verifyAccessToken(
          authHeader.slice('Bearer '.length).trim(),
        );
        verifiedSub = verified.sub;
      } catch {
        verifiedSub = null;
      }
    }

    const [catalogRows, inboxRow] = await Promise.all([
      this.prisma.catalogRevision.findMany({ orderBy: { areaKey: 'asc' } }),
      verifiedSub
        ? this.prisma.inboxRevision.findUnique({ where: { supabaseAuthId: verifiedSub } })
        : Promise.resolve(null),
    ]);

    return {
      catalog: catalogRows.map((r) => ({
        areaKey: r.areaKey,
        revision: r.revision.toString(),
      })),
      inboxRevision: inboxRow ? inboxRow.revision.toString() : null,
    };
  }

  @Get('reports/transfers')
  @UseGuards(SupabaseAuthGuard, OperatorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Platform-wide demo transfer export (operator only)' })
  async getTransfersReport() {
    const outcomes = await this.prisma.outcome.findMany({
      include: {
        reservation: {
          select: {
            listing: { select: { stream: true, mode: true } },
          },
        },
      },
      orderBy: { completedAt: 'asc' },
    });

    return {
      demo: true,
      note: 'Demo records provide no evidence of real waste reduction, meals or revenue.',
      rowCount: outcomes.length,
      rows: outcomes.map((o) => ({
        outcomeId: o.id,
        completedAt: o.completedAt.toISOString(),
        stream: o.reservation.listing.stream,
        mode: o.reservation.listing.mode,
        measuredQty: o.measuredQty,
        discrepancyQty: o.discrepancyQty,
        finalAmountMinor: o.finalAmountMinor,
      })),
    };
  }

  @Post('demo/reset')
  @UseGuards(SupabaseAuthGuard, OperatorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reset disposable demo database fixtures (disabled when APP_STAGE=live)' })
  async resetDemo() {
    const resetEnabled = this.config.get<string>('DEMO_RESET_ENABLED') === 'true';
    const appStage = (this.config.get<string>('APP_STAGE') ?? 'demo').toLowerCase();
    if (!resetEnabled || appStage === 'live') {
      throw new ForbiddenException({
        code: 'DEMO_RESET_DISABLED',
        message: 'Demo reset is disabled in this environment.',
      });
    }
    await resetDemoDatabase(this.prisma);
    return { reset: true, timestamp: new Date().toISOString() };
  }
}

import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RequestActor } from '../../common/auth/actor.types';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { RequestUploadUrlDto, StorageService } from './storage.service';

@ApiTags('Storage & Private Files')
@Controller('files')
@UseGuards(SupabaseAuthGuard)
@ApiBearerAuth()
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post('upload-url')
  @ApiOperation({ summary: 'Create a private upload slot for optional supporting photos' })
  createUploadUrl(
    @CurrentActor() actor: RequestActor,
    @Body() dto: RequestUploadUrlDto,
  ) {
    return this.storage.createUploadSlot(actor, dto);
  }

  @Get(':id/signed-url')
  @ApiOperation({ summary: 'Get a short-lived signed download URL for an authorized file asset' })
  getSignedUrl(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.storage.getSignedDownloadUrl(actor, id);
  }
}

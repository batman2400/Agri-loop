import { Controller, ForbiddenException, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { RequestActor } from '../../common/auth/actor.types';
import { OperatorGuard } from '../../common/auth/operator.guard';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { resetDemoDatabase } from '../../common/prisma/demo-seed';

@ApiTags('Activity & Reporting')
@Controller()
export class ActivityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get('activity')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'Get authenticated participant activity feed' })
  async getActivity(
    @CurrentActor() actor: RequestActor,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = Math.max(1, Math.min(50, Number.parseInt(limitRaw ?? '20', 10) || 20));
    const items = await this.prisma.runAsActor(actor, (tx) =>
      tx.activityEvent.findMany({
        where: { recipientProfileId: actor.profileId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
    );
    return { items };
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

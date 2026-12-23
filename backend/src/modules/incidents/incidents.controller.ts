import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OperatorGuard } from '../../common/auth/operator.guard';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Incidents & Reliability')
@Controller('incidents')
@UseGuards(SupabaseAuthGuard, OperatorGuard)
@ApiBearerAuth()
export class IncidentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Operator incident queue (populated in Milestone 5)' })
  async listIncidents() {
    const incidents = await this.prisma.incident.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { items: incidents };
  }
}

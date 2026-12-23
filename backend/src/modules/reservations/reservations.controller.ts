import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RequestActor } from '../../common/auth/actor.types';
import { canReadPickupReference } from '../../common/auth/org-permissions';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Reservations & Pickup')
@Controller('reservations')
@UseGuards(SupabaseAuthGuard)
@ApiBearerAuth()
export class ReservationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List reservations visible to the signed-in actor context' })
  async listReservations(@CurrentActor() actor: RequestActor) {
    const where = actor.actingOrganizationId
      ? { actingOrganizationId: actor.actingOrganizationId }
      : {
          OR: [
            { requesterProfileId: actor.profileId },
            { collectorProfileId: actor.profileId },
          ],
        };

    const items = await this.prisma.reservation.findMany({
      where,
      select: {
        id: true,
        listingId: true,
        actingOrganizationId: true,
        collectorProfileId: true,
        heldQty: true,
        estimatedTotalMinor: true,
        platformFeeMinor: true,
        pickupDeadlineAt: true,
        status: true,
        termsSnapshot: true,
        listing: {
          select: { title: true, areaKey: true, stream: true, mode: true },
        },
        collector: {
          select: { id: true, fullName: true },
        },
      },
      orderBy: { pickupDeadlineAt: 'asc' },
    });

    return {
      items: items.map((r) => ({
        ...r,
        canReadPickupReference: canReadPickupReference(actor.profileId, r.collectorProfileId),
      })),
    };
  }

  @Get(':id/reference')
  @ApiOperation({
    summary: 'Retrieve protected pickup reference (strictly restricted to the assigned collector)',
  })
  async getPickupReference(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
      select: {
        id: true,
        collectorProfileId: true,
        actingOrganizationId: true,
        status: true,
        pickupDeadlineAt: true,
        pickupReferenceCipher: true,
        listing: {
          select: { privateDirections: true, areaKey: true, title: true },
        },
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: 'RESERVATION_NOT_FOUND',
        message: 'Reservation not found.',
      });
    }

    // Even an Organization Owner or Manager cannot read another member's pickup reference.
    if (!canReadPickupReference(actor.profileId, reservation.collectorProfileId)) {
      throw new ForbiddenException({
        code: 'ASSIGNED_COLLECTOR_REQUIRED',
        message: 'Only the assigned collector can view this pickup reference and directions.',
      });
    }

    const reference = reservation.pickupReferenceCipher.startsWith('demo-plain:')
      ? reservation.pickupReferenceCipher.slice('demo-plain:'.length)
      : reservation.pickupReferenceCipher;

    return {
      reservationId: reservation.id,
      status: reservation.status,
      pickupReference: reference,
      privateDirections: reservation.listing.privateDirections,
      pickupDeadlineAt: reservation.pickupDeadlineAt.toISOString(),
    };
  }
}

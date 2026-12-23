import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RequestActor } from '../../common/auth/actor.types';
import { OperatorGuard } from '../../common/auth/operator.guard';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import {
  AddMemberDto,
  ChangeMemberRoleDto,
  CreateOrganizationDto,
  CreateVendorDto,
  DemoTokenDto,
  ReviewOrganizationDto,
  ReviewVendorVerificationDto,
  SubmitPersonalVerificationDto,
  TransferOwnershipDto,
} from './accounts.dto';
import { AccountsService } from './accounts.service';

@ApiTags('Accounts & Organizations')
@Controller()
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post('auth/demo-token')
  @ApiOperation({ summary: 'Issue a demo access token (disabled in production)' })
  issueDemoToken(@Body() dto: DemoTokenDto) {
    return this.accounts.issueDemoToken(dto.email);
  }

  @Get('me')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated profile, memberships, vendor profile and restrictions' })
  getMe(@CurrentActor() actor: RequestActor) {
    return this.accounts.getMe(actor);
  }

  @Post('organizations')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a new organization application' })
  createOrganization(
    @CurrentActor() actor: RequestActor,
    @Body() dto: CreateOrganizationDto,
  ) {
    return this.accounts.createOrganization(actor, dto);
  }

  @Get('organizations/:id')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get organization details and roster for members or operators' })
  getOrganization(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.getOrganization(actor, id);
  }

  @Post('organizations/:id/review')
  @UseGuards(SupabaseAuthGuard, OperatorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Operator review to approve, decline or suspend an organization' })
  reviewOrganization(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewOrganizationDto,
  ) {
    return this.accounts.reviewOrganization(actor, id, dto);
  }

  @Post('organizations/:id/members')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add an employee to an organization (role hierarchy enforced)' })
  addMember(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.accounts.addMember(actor, id, dto);
  }

  @Post('organizations/:id/members/:memberId/role')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change an organization member role' })
  changeMemberRole(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: ChangeMemberRoleDto,
  ) {
    return this.accounts.changeMemberRole(actor, id, memberId, dto);
  }

  @Post('organizations/:id/members/:memberId/remove')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke an organization membership' })
  removeMember(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.accounts.removeMember(actor, id, memberId);
  }

  @Post('organizations/:id/transfer')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Owner-only ownership transfer to an active member' })
  transferOwnership(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    return this.accounts.transferOwnership(actor, id, dto);
  }

  @Get('organizations/:id/financials')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Simulated financial summary for Owners and Managers only' })
  getFinancials(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.getOrganizationFinancials(actor, id);
  }

  @Post('vendors')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set up personal or organization vendor profile' })
  createVendor(
    @CurrentActor() actor: RequestActor,
    @Body() dto: CreateVendorDto,
  ) {
    return this.accounts.createVendor(actor, dto);
  }

  @Post('vendors/:id/verification')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit personal vendor wholesale verification application' })
  submitPersonalVerification(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitPersonalVerificationDto,
  ) {
    return this.accounts.submitPersonalVerification(actor, id, dto);
  }

  @Post('vendors/:id/verification/review')
  @UseGuards(SupabaseAuthGuard, OperatorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Operator review for personal vendor wholesale verification' })
  reviewPersonalVerification(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewVendorVerificationDto,
  ) {
    return this.accounts.reviewPersonalVerification(actor, id, dto);
  }

  @Get('reviews')
  @UseGuards(SupabaseAuthGuard, OperatorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Operator queue for pending vendor and organization applications' })
  getReviewQueue(@CurrentActor() actor: RequestActor) {
    return this.accounts.getOperatorReviewQueue(actor);
  }
}

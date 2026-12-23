export interface ActiveMembershipContext {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationType: 'VENDOR' | 'RECIPIENT';
  organizationStatus: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
  role: 'OWNER' | 'MANAGER' | 'STAFF' | 'COLLECTOR';
  status: 'ACTIVE' | 'REVOKED';
}

export interface RequestActor {
  profileId: string;
  supabaseAuthId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  isOperator: boolean;
  actingOrganizationId: string | null;
  actingMembership: ActiveMembershipContext | null;
  actingContext: string; // 'personal' or 'org:<uuid>'
}

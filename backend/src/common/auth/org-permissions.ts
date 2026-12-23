export type OrgRole = 'OWNER' | 'MANAGER' | 'STAFF' | 'COLLECTOR';
export type OrgStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';

export type OrgPermission =
  | 'ORG_SETTINGS_EDIT'
  | 'ORG_OWNERSHIP_TRANSFER'
  | 'EMPLOYEE_MANAGE_MANAGERS'
  | 'EMPLOYEE_MANAGE_STAFF_COLLECTORS'
  | 'LISTING_DRAFT_EDIT'
  | 'LISTING_PUBLISH'
  | 'PICKUP_VERIFY'
  | 'WHOLESALE_REQUEST_DECIDE'
  | 'RESERVE_OR_REQUEST'
  | 'COLLECT_WHEN_ASSIGNED'
  | 'FINANCIALS_VIEW';

const ROLE_PERMISSIONS: Record<OrgRole, ReadonlySet<OrgPermission>> = {
  OWNER: new Set<OrgPermission>([
    'ORG_SETTINGS_EDIT',
    'ORG_OWNERSHIP_TRANSFER',
    'EMPLOYEE_MANAGE_MANAGERS',
    'EMPLOYEE_MANAGE_STAFF_COLLECTORS',
    'LISTING_DRAFT_EDIT',
    'LISTING_PUBLISH',
    'PICKUP_VERIFY',
    'WHOLESALE_REQUEST_DECIDE',
    'RESERVE_OR_REQUEST',
    'COLLECT_WHEN_ASSIGNED',
    'FINANCIALS_VIEW',
  ]),
  MANAGER: new Set<OrgPermission>([
    'EMPLOYEE_MANAGE_STAFF_COLLECTORS',
    'LISTING_DRAFT_EDIT',
    'LISTING_PUBLISH',
    'PICKUP_VERIFY',
    'WHOLESALE_REQUEST_DECIDE',
    'RESERVE_OR_REQUEST',
    'COLLECT_WHEN_ASSIGNED',
    'FINANCIALS_VIEW',
  ]),
  STAFF: new Set<OrgPermission>([
    'LISTING_DRAFT_EDIT',
    'LISTING_PUBLISH',
    'PICKUP_VERIFY',
    'COLLECT_WHEN_ASSIGNED',
  ]),
  COLLECTOR: new Set<OrgPermission>(['COLLECT_WHEN_ASSIGNED']),
};

export function hasOrgPermission(role: OrgRole, permission: OrgPermission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Employee management hierarchy (docs/02-technical-requirements.md):
 * - Owners manage Managers, Staff and Collectors (never assigning Owner directly — use transfer).
 * - Managers manage Staff and Collectors only.
 * - Staff and Collectors cannot manage employees.
 */
export function canManageTargetRole(actorRole: OrgRole, targetRole: OrgRole): boolean {
  if (targetRole === 'OWNER') {
    return false;
  }
  if (actorRole === 'OWNER') {
    return targetRole === 'MANAGER' || targetRole === 'STAFF' || targetRole === 'COLLECTOR';
  }
  if (actorRole === 'MANAGER') {
    return targetRole === 'STAFF' || targetRole === 'COLLECTOR';
  }
  return false;
}

export function canRemoveOrChangeMember(
  actorRole: OrgRole,
  currentTargetRole: OrgRole,
  nextTargetRole?: OrgRole,
): boolean {
  if (!canManageTargetRole(actorRole, currentTargetRole)) {
    return false;
  }
  if (nextTargetRole !== undefined && !canManageTargetRole(actorRole, nextTargetRole)) {
    return false;
  }
  return true;
}

export function canPublishForVendorOrganization(
  orgStatus: OrgStatus,
  orgType: 'VENDOR' | 'RECIPIENT',
  role: OrgRole,
): boolean {
  return orgType === 'VENDOR' && orgStatus === 'APPROVED' && hasOrgPermission(role, 'LISTING_PUBLISH');
}

export function canReadPickupReference(
  actorProfileId: string,
  assignedCollectorProfileId: string,
): boolean {
  return actorProfileId === assignedCollectorProfileId;
}

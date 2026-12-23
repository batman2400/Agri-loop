import {
  canManageTargetRole,
  canPublishForVendorOrganization,
  canReadPickupReference,
  canRemoveOrChangeMember,
  hasOrgPermission,
} from '../src/common/auth/org-permissions';

describe('Organization Role Matrix (docs/01-product-requirements.md)', () => {
  it('enforces organization settings and ownership transfer as Owner-only', () => {
    expect(hasOrgPermission('OWNER', 'ORG_SETTINGS_EDIT')).toBe(true);
    expect(hasOrgPermission('OWNER', 'ORG_OWNERSHIP_TRANSFER')).toBe(true);
    for (const role of ['MANAGER', 'STAFF', 'COLLECTOR'] as const) {
      expect(hasOrgPermission(role, 'ORG_SETTINGS_EDIT')).toBe(false);
      expect(hasOrgPermission(role, 'ORG_OWNERSHIP_TRANSFER')).toBe(false);
    }
  });

  it('enforces employee management hierarchy', () => {
    expect(canManageTargetRole('OWNER', 'MANAGER')).toBe(true);
    expect(canManageTargetRole('OWNER', 'STAFF')).toBe(true);
    expect(canManageTargetRole('OWNER', 'COLLECTOR')).toBe(true);
    expect(canManageTargetRole('OWNER', 'OWNER')).toBe(false);

    expect(canManageTargetRole('MANAGER', 'MANAGER')).toBe(false);
    expect(canManageTargetRole('MANAGER', 'STAFF')).toBe(true);
    expect(canManageTargetRole('MANAGER', 'COLLECTOR')).toBe(true);
    expect(canManageTargetRole('MANAGER', 'OWNER')).toBe(false);

    expect(canManageTargetRole('STAFF', 'COLLECTOR')).toBe(false);
    expect(canManageTargetRole('COLLECTOR', 'COLLECTOR')).toBe(false);

    expect(canRemoveOrChangeMember('MANAGER', 'MANAGER', 'STAFF')).toBe(false);
    expect(canRemoveOrChangeMember('MANAGER', 'STAFF', 'MANAGER')).toBe(false);
    expect(canRemoveOrChangeMember('MANAGER', 'STAFF', 'COLLECTOR')).toBe(true);
  });

  it('restricts financials and manual wholesale decisions to Owner and Manager', () => {
    expect(hasOrgPermission('OWNER', 'FINANCIALS_VIEW')).toBe(true);
    expect(hasOrgPermission('MANAGER', 'FINANCIALS_VIEW')).toBe(true);
    expect(hasOrgPermission('STAFF', 'FINANCIALS_VIEW')).toBe(false);
    expect(hasOrgPermission('COLLECTOR', 'FINANCIALS_VIEW')).toBe(false);

    expect(hasOrgPermission('OWNER', 'WHOLESALE_REQUEST_DECIDE')).toBe(true);
    expect(hasOrgPermission('MANAGER', 'WHOLESALE_REQUEST_DECIDE')).toBe(true);
    expect(hasOrgPermission('STAFF', 'WHOLESALE_REQUEST_DECIDE')).toBe(false);
    expect(hasOrgPermission('COLLECTOR', 'WHOLESALE_REQUEST_DECIDE')).toBe(false);
  });

  it('allows draft edit, publishing and pickup verification for Owner, Manager, Staff only', () => {
    for (const role of ['OWNER', 'MANAGER', 'STAFF'] as const) {
      expect(hasOrgPermission(role, 'LISTING_DRAFT_EDIT')).toBe(true);
      expect(hasOrgPermission(role, 'LISTING_PUBLISH')).toBe(true);
      expect(hasOrgPermission(role, 'PICKUP_VERIFY')).toBe(true);
    }
    expect(hasOrgPermission('COLLECTOR', 'LISTING_DRAFT_EDIT')).toBe(false);
    expect(hasOrgPermission('COLLECTOR', 'LISTING_PUBLISH')).toBe(false);
    expect(hasOrgPermission('COLLECTOR', 'PICKUP_VERIFY')).toBe(false);
  });

  it('denies publishing for pending/suspended/declined vendor orgs and recipient orgs', () => {
    expect(canPublishForVendorOrganization('APPROVED', 'VENDOR', 'STAFF')).toBe(true);
    expect(canPublishForVendorOrganization('PENDING', 'VENDOR', 'OWNER')).toBe(false);
    expect(canPublishForVendorOrganization('SUSPENDED', 'VENDOR', 'OWNER')).toBe(false);
    expect(canPublishForVendorOrganization('DECLINED', 'VENDOR', 'OWNER')).toBe(false);
    expect(canPublishForVendorOrganization('APPROVED', 'RECIPIENT', 'OWNER')).toBe(false);
    expect(canPublishForVendorOrganization('APPROVED', 'VENDOR', 'COLLECTOR')).toBe(false);
  });

  it('restricts pickup reference reading strictly to the assigned collector', () => {
    expect(canReadPickupReference('suresh-id', 'suresh-id')).toBe(true);
    expect(canReadPickupReference('amara-owner-id', 'suresh-id')).toBe(false);
  });
});

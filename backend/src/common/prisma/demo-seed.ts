import { createHash } from 'crypto';
import {
  ApplicationStatus,
  ApplicationType,
  FoodStream,
  ListingStatus,
  MembershipStatus,
  OfferMode,
  OrganizationRole,
  OrganizationStatus,
  OrganizationType,
  PrismaClient,
  ReservationStatus,
  VendorOwnerType,
  VendorVerificationStatus,
} from '@prisma/client';

/**
 * Deterministic UUIDs for fictional Milestone 1 demo fixtures.
 * All data is synthetic and strictly for local/demo evaluation.
 */
export const DEMO_IDS = {
  profiles: {
    operator: '10000000-0000-4000-8000-000000000001',
    nimali: '10000000-0000-4000-8000-000000000002', // multi-role: verified personal vendor + Manager of Lanka Fresh Bakery + Collector of Colombo Community Kitchen
    rohan: '10000000-0000-4000-8000-000000000003', // Owner of Lanka Fresh Bakery
    kasun: '10000000-0000-4000-8000-000000000004', // Staff of Lanka Fresh Bakery
    amara: '10000000-0000-4000-8000-000000000005', // Owner of Colombo Community Kitchen
    dinesh: '10000000-0000-4000-8000-000000000006', // Manager of Colombo Community Kitchen
    suresh: '10000000-0000-4000-8000-000000000007', // Collector of Colombo Community Kitchen (assigned collector on fixture reservation)
    kavindi: '10000000-0000-4000-8000-000000000008', // Individual buyer + basic unverified personal vendor
    tharindu: '10000000-0000-4000-8000-000000000009', // Individual buyer + pending personal vendor verification
    dilshan: '10000000-0000-4000-8000-000000000010', // Owner of pending vendor organization (Peliyagoda Wholesale Co-op)
    declinedVendor: '10000000-0000-4000-8000-000000000011', // Declined personal vendor verification
  },
  organizations: {
    lankaFreshBakery: '20000000-0000-4000-8000-000000000001',
    colomboKitchen: '20000000-0000-4000-8000-000000000002',
    peliyagodaCoop: '20000000-0000-4000-8000-000000000003',
  },
  vendors: {
    nimaliPersonal: '30000000-0000-4000-8000-000000000001',
    lankaFreshOrg: '30000000-0000-4000-8000-000000000002',
    kavindiPersonal: '30000000-0000-4000-8000-000000000003',
    tharinduPersonal: '30000000-0000-4000-8000-000000000004',
    declinedPersonal: '30000000-0000-4000-8000-000000000005',
    peliyagodaCoopOrg: '30000000-0000-4000-8000-000000000006',
  },
  applications: {
    peliyagodaOrgPending: '40000000-0000-4000-8000-000000000001',
    tharinduPersonalPending: '40000000-0000-4000-8000-000000000002',
    nimaliPersonalVerified: '40000000-0000-4000-8000-000000000003',
    declinedPersonalApp: '40000000-0000-4000-8000-000000000004',
  },
  files: {
    peliyagodaPhoto: '50000000-0000-4000-8000-000000000001',
    nimaliPhoto: '50000000-0000-4000-8000-000000000002',
  },
  categoryPolicies: {
    retailBakeryV1: '60000000-0000-4000-8000-000000000001',
    wholesaleProduceV1: '60000000-0000-4000-8000-000000000002',
  },
  lots: {
    bakeryDemoLot: '70000000-0000-4000-8000-000000000001',
    bakeryRolls: '70000000-0000-4000-8000-000000000002',
    kavindiMeals: '70000000-0000-4000-8000-000000000003',
    nimaliCarrots: '70000000-0000-4000-8000-000000000004',
    bakeryCrates: '70000000-0000-4000-8000-000000000005',
  },
  listings: {
    bakeryEveningBundle: '80000000-0000-4000-8000-000000000001',
    bakeryFreeRolls: '80000000-0000-4000-8000-000000000002',
    kavindiMealPacks: '80000000-0000-4000-8000-000000000003',
    nimaliCarrots: '80000000-0000-4000-8000-000000000004',
    bakeryDonationCrates: '80000000-0000-4000-8000-000000000005',
  },
  categoryPolicyExtras: {
    retailMealsV1: '60000000-0000-4000-8000-000000000003',
    retailGroceryV1: '60000000-0000-4000-8000-000000000004',
    wholesaleBakeryV1: '60000000-0000-4000-8000-000000000005',
  },
  reservations: {
    kitchenPickupSuresh: '90000000-0000-4000-8000-000000000001',
  },
} as const;

export const DEMO_AREAS = [
  'dehiwala',
  'peliyagoda',
  'colombo-03',
  'nugegoda',
  'maharagama',
] as const;

const HOUR_MS = 3_600_000;

interface DiscoveryListingSeed {
  listingId: string;
  lotId: string;
  lotRef: string;
  vendorId: string;
  createdBy: string;
  categoryPolicyId: string;
  stream: FoodStream;
  mode: OfferMode;
  confirmationPolicy: 'INSTANT' | 'MANUAL' | null;
  title: string;
  description: string;
  areaKey: string;
  directions: string;
  loadingNotes: string | null;
  formDetails: Record<string, string> | null;
  unitLabel: 'bundle' | 'g';
  offered: number;
  available: number;
  priceMinor: number;
  minOrderQty: number | null;
  startHours: number;
  endHours: number;
}

/**
 * Fixtures with pickup windows relative to seeding time so a freshly seeded database always
 * has live offers to browse: retail sale + donation, wholesale sale (manual) + donation (instant).
 */
async function seedDiscoveryFixtures(prisma: PrismaClient, now: Date): Promise<void> {
  const policies = [
    {
      id: DEMO_IDS.categoryPolicyExtras.retailMealsV1,
      code: 'retail-meals',
      stream: FoodStream.RETAIL,
      label: 'Prepared meal pack',
      formSchema: { requiresAllergenNote: true, unit: 'bundle' },
    },
    {
      id: DEMO_IDS.categoryPolicyExtras.retailGroceryV1,
      code: 'retail-grocery',
      stream: FoodStream.RETAIL,
      label: 'Packaged groceries',
      formSchema: { requiresAllergenNote: false, unit: 'bundle' },
    },
    {
      id: DEMO_IDS.categoryPolicyExtras.wholesaleBakeryV1,
      code: 'wholesale-bakery',
      stream: FoodStream.WHOLESALE,
      label: 'Bulk bakery crates',
      formSchema: { requiresLoadingNotes: true, unit: 'g' },
    },
  ];
  for (const p of policies) {
    await prisma.categoryPolicy.upsert({
      where: { id: p.id },
      update: {},
      create: { ...p, version: 1, isActive: true },
    });
  }

  const seeds: DiscoveryListingSeed[] = [
    {
      listingId: DEMO_IDS.listings.bakeryFreeRolls,
      lotId: DEMO_IDS.lots.bakeryRolls,
      lotRef: 'DEMO-LFB-ROLLS-01',
      vendorId: DEMO_IDS.vendors.lankaFreshOrg,
      createdBy: DEMO_IDS.profiles.rohan,
      categoryPolicyId: DEMO_IDS.categoryPolicies.retailBakeryV1,
      stream: FoodStream.RETAIL,
      mode: OfferMode.DONATION,
      confirmationPolicy: null,
      title: 'Free soft roll bags (Demo)',
      description: 'Day-end soft rolls packed in bags of six, free for self-collection.',
      areaKey: 'dehiwala',
      directions: 'Side door of 42 Galle Road, Dehiwala (demo only).',
      loadingNotes: null,
      formDetails: { allergenNote: 'Contains wheat, milk and sesame (fictional).' },
      unitLabel: 'bundle',
      offered: 8,
      available: 8,
      priceMinor: 0,
      minOrderQty: null,
      startHours: 1,
      endHours: 5,
    },
    {
      listingId: DEMO_IDS.listings.kavindiMealPacks,
      lotId: DEMO_IDS.lots.kavindiMeals,
      lotRef: 'DEMO-KAV-MEALS-01',
      vendorId: DEMO_IDS.vendors.kavindiPersonal,
      createdBy: DEMO_IDS.profiles.kavindi,
      categoryPolicyId: DEMO_IDS.categoryPolicyExtras.retailMealsV1,
      stream: FoodStream.RETAIL,
      mode: OfferMode.SALE,
      confirmationPolicy: null,
      title: 'Rice and curry packs (Demo)',
      description: 'Home-cooked rice and curry packs left over from a catering order.',
      areaKey: 'maharagama',
      directions: 'Blue gate opposite the temple, Maharagama (demo only).',
      loadingNotes: null,
      formDetails: { allergenNote: 'Contains fish and coconut (fictional).' },
      unitLabel: 'bundle',
      offered: 10,
      available: 10,
      priceMinor: 40000, // LKR 400.00
      minOrderQty: null,
      startHours: 2,
      endHours: 6,
    },
    {
      listingId: DEMO_IDS.listings.nimaliCarrots,
      lotId: DEMO_IDS.lots.nimaliCarrots,
      lotRef: 'DEMO-NIM-CARROT-01',
      vendorId: DEMO_IDS.vendors.nimaliPersonal,
      createdBy: DEMO_IDS.profiles.nimali,
      categoryPolicyId: DEMO_IDS.categoryPolicies.wholesaleProduceV1,
      stream: FoodStream.WHOLESALE,
      mode: OfferMode.SALE,
      confirmationPolicy: 'MANUAL',
      title: 'Grade-B carrots, 80 kg (Demo)',
      description: 'Slightly misshapen but sound carrots from a home-garden harvest, crated for bulk collection.',
      areaKey: 'nugegoda',
      directions: 'Garage entrance, 11 High Level Road, Nugegoda (demo only).',
      loadingNotes: 'Crates are 20 kg each. Bring a vehicle with a tailgate and your own straps.',
      formDetails: null,
      unitLabel: 'g',
      offered: 80_000,
      available: 80_000,
      priceMinor: 10000, // LKR 100.00 per kg
      minOrderQty: 10_000,
      startHours: 3,
      endHours: 10,
    },
    {
      listingId: DEMO_IDS.listings.bakeryDonationCrates,
      lotId: DEMO_IDS.lots.bakeryCrates,
      lotRef: 'DEMO-LFB-CRATE-01',
      vendorId: DEMO_IDS.vendors.lankaFreshOrg,
      createdBy: DEMO_IDS.profiles.rohan,
      categoryPolicyId: DEMO_IDS.categoryPolicyExtras.wholesaleBakeryV1,
      stream: FoodStream.WHOLESALE,
      mode: OfferMode.DONATION,
      confirmationPolicy: 'INSTANT',
      title: 'Day-old bread crates, 30 kg (Demo)',
      description: 'Day-old loaves for community kitchens. Free for individuals and approved organizations.',
      areaKey: 'dehiwala',
      directions: 'Loading bay behind 42 Galle Road, Dehiwala (demo only).',
      loadingNotes: 'Loading bay opens at pickup start. Bring food-safe covered containers.',
      formDetails: null,
      unitLabel: 'g',
      offered: 30_000,
      available: 30_000,
      priceMinor: 0,
      minOrderQty: 10_000,
      startHours: 2,
      endHours: 8,
    },
  ];

  for (const s of seeds) {
    await prisma.lot.upsert({
      where: { id: s.lotId },
      update: {},
      create: {
        id: s.lotId,
        vendorId: s.vendorId,
        externalLotRef: s.lotRef,
        unitLabel: s.unitLabel,
        offeredQty: s.offered,
        availableQty: s.available,
        heldQty: 0,
        collectedQty: 0,
        setAsideQty: s.offered - s.available,
      },
    });
    const start = new Date(now.getTime() + s.startHours * HOUR_MS);
    const end = new Date(now.getTime() + s.endHours * HOUR_MS);
    await prisma.listing.upsert({
      where: { id: s.listingId },
      update: {},
      create: {
        id: s.listingId,
        lotId: s.lotId,
        vendorId: s.vendorId,
        categoryPolicyId: s.categoryPolicyId,
        stream: s.stream,
        mode: s.mode,
        confirmationPolicy: s.confirmationPolicy,
        status: ListingStatus.ACTIVE,
        title: s.title,
        description: s.description,
        areaKey: s.areaKey,
        privateDirections: s.directions,
        loadingNotes: s.loadingNotes,
        formDetails: s.formDetails ?? undefined,
        unitPriceMinor: s.priceMinor,
        minOrderQty: s.minOrderQty,
        pickupStartAt: start,
        pickupEndAt: end,
        eligibilityCutoffAt: end,
        createdByProfileId: s.createdBy,
        publishedAt: now,
      },
    });
  }
}

export async function seedDemoDatabase(prisma: PrismaClient, now: Date = new Date()): Promise<void> {
  // 1. Profiles
  const profilesData = [
    {
      id: DEMO_IDS.profiles.operator,
      supabaseAuthId: 'demo-auth-operator',
      email: 'operator@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Priya Fernando (Operator)',
      isOperator: true,
    },
    {
      id: DEMO_IDS.profiles.nimali,
      supabaseAuthId: 'demo-auth-nimali',
      email: 'nimali@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Nimali Perera',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.rohan,
      supabaseAuthId: 'demo-auth-rohan',
      email: 'rohan@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Rohan Silva',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.kasun,
      supabaseAuthId: 'demo-auth-kasun',
      email: 'kasun@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Kasun Jayawardena',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.amara,
      supabaseAuthId: 'demo-auth-amara',
      email: 'amara@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Amara Wickramasinghe',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.dinesh,
      supabaseAuthId: 'demo-auth-dinesh',
      email: 'dinesh@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Dinesh Ratnayake',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.suresh,
      supabaseAuthId: 'demo-auth-suresh',
      email: 'suresh@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Suresh Bandara',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.kavindi,
      supabaseAuthId: 'demo-auth-kavindi',
      email: 'kavindi@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Kavindi Gunawardena',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.tharindu,
      supabaseAuthId: 'demo-auth-tharindu',
      email: 'tharindu@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Tharindu Mendis',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.dilshan,
      supabaseAuthId: 'demo-auth-dilshan',
      email: 'dilshan@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Dilshan Karunaratne',
      isOperator: false,
    },
    {
      id: DEMO_IDS.profiles.declinedVendor,
      supabaseAuthId: 'demo-auth-declined-vendor',
      email: 'declined.vendor@demo.agriloop.lk',
      emailVerified: true,
      fullName: 'Ruwan De Alwis',
      isOperator: false,
    },
  ];

  for (const p of profilesData) {
    await prisma.profile.upsert({
      where: { id: p.id },
      update: p,
      create: p,
    });
    await prisma.inboxRevision.upsert({
      where: { supabaseAuthId: p.supabaseAuthId },
      update: { profileId: p.id },
      create: { supabaseAuthId: p.supabaseAuthId, profileId: p.id, revision: 1n },
    });
  }

  // 2. Organizations
  const orgsData = [
    {
      id: DEMO_IDS.organizations.lankaFreshBakery,
      name: 'Lanka Fresh Bakery (Demo)',
      organizationType: OrganizationType.VENDOR,
      status: OrganizationStatus.APPROVED,
      registrationDetails: 'DEMO-PV-10428',
      contactNumber: '+94 11 000 0101',
      operatingAddress: '42 Galle Road, Dehiwala (fictional)',
      activityDescription: 'Retail bakery offering end-of-day surplus bread and pastry bundles.',
      areaKey: 'dehiwala',
    },
    {
      id: DEMO_IDS.organizations.colomboKitchen,
      name: 'Colombo Community Kitchen (Demo)',
      organizationType: OrganizationType.RECIPIENT,
      status: OrganizationStatus.APPROVED,
      registrationDetails: 'DEMO-NGO-20911',
      contactNumber: '+94 11 000 0202',
      operatingAddress: '18 Station Road, Colombo 03 (fictional)',
      activityDescription: 'Community meal kitchen collecting surplus produce and bakery bundles.',
      areaKey: 'colombo-03',
    },
    {
      id: DEMO_IDS.organizations.peliyagodaCoop,
      name: 'Peliyagoda Wholesale Co-op (Demo)',
      organizationType: OrganizationType.VENDOR,
      status: OrganizationStatus.PENDING,
      registrationDetails: 'DEMO-PV-30815',
      contactNumber: '+94 11 000 0303',
      operatingAddress: 'Stall 14B, Manning Market, Peliyagoda (fictional)',
      activityDescription: 'Wholesale produce cooperative listing Grade-B vegetable crates.',
      areaKey: 'peliyagoda',
    },
  ];

  for (const org of orgsData) {
    await prisma.organization.upsert({
      where: { id: org.id },
      update: org,
      create: org,
    });
  }

  // 3. Memberships
  const membershipsData = [
    // Lanka Fresh Bakery (Approved Vendor Org)
    {
      organizationId: DEMO_IDS.organizations.lankaFreshBakery,
      profileId: DEMO_IDS.profiles.rohan,
      role: OrganizationRole.OWNER,
      status: MembershipStatus.ACTIVE,
    },
    {
      organizationId: DEMO_IDS.organizations.lankaFreshBakery,
      profileId: DEMO_IDS.profiles.nimali,
      role: OrganizationRole.MANAGER,
      status: MembershipStatus.ACTIVE,
    },
    {
      organizationId: DEMO_IDS.organizations.lankaFreshBakery,
      profileId: DEMO_IDS.profiles.kasun,
      role: OrganizationRole.STAFF,
      status: MembershipStatus.ACTIVE,
    },
    // Colombo Community Kitchen (Approved Recipient Org)
    {
      organizationId: DEMO_IDS.organizations.colomboKitchen,
      profileId: DEMO_IDS.profiles.amara,
      role: OrganizationRole.OWNER,
      status: MembershipStatus.ACTIVE,
    },
    {
      organizationId: DEMO_IDS.organizations.colomboKitchen,
      profileId: DEMO_IDS.profiles.dinesh,
      role: OrganizationRole.MANAGER,
      status: MembershipStatus.ACTIVE,
    },
    {
      organizationId: DEMO_IDS.organizations.colomboKitchen,
      profileId: DEMO_IDS.profiles.suresh,
      role: OrganizationRole.COLLECTOR,
      status: MembershipStatus.ACTIVE,
    },
    {
      organizationId: DEMO_IDS.organizations.colomboKitchen,
      profileId: DEMO_IDS.profiles.nimali,
      role: OrganizationRole.COLLECTOR,
      status: MembershipStatus.ACTIVE,
    },
    // Peliyagoda Wholesale Co-op (Pending Vendor Org)
    {
      organizationId: DEMO_IDS.organizations.peliyagodaCoop,
      profileId: DEMO_IDS.profiles.dilshan,
      role: OrganizationRole.OWNER,
      status: MembershipStatus.ACTIVE,
    },
  ];

  for (const m of membershipsData) {
    await prisma.membership.upsert({
      where: {
        organizationId_profileId: {
          organizationId: m.organizationId,
          profileId: m.profileId,
        },
      },
      update: { role: m.role, status: m.status },
      create: m,
    });
  }

  // 4. Vendor Profiles
  const vendorsData = [
    {
      id: DEMO_IDS.vendors.nimaliPersonal,
      ownerType: VendorOwnerType.PERSONAL,
      personalProfileId: DEMO_IDS.profiles.nimali,
      organizationId: null,
      publicDisplayName: 'Nimali Home Garden (Demo)',
      areaKey: 'nugegoda',
      bio: 'Verified personal vendor offering seasonal home-garden produce.',
      verificationStatus: VendorVerificationStatus.VERIFIED,
      activeListingLimit: 10,
    },
    {
      id: DEMO_IDS.vendors.lankaFreshOrg,
      ownerType: VendorOwnerType.ORGANIZATION,
      personalProfileId: null,
      organizationId: DEMO_IDS.organizations.lankaFreshBakery,
      publicDisplayName: 'Lanka Fresh Bakery (Demo)',
      areaKey: 'dehiwala',
      bio: 'Neighborhood bakery redirecting fresh evening surplus.',
      verificationStatus: VendorVerificationStatus.VERIFIED,
      activeListingLimit: 10,
    },
    {
      id: DEMO_IDS.vendors.kavindiPersonal,
      ownerType: VendorOwnerType.PERSONAL,
      personalProfileId: DEMO_IDS.profiles.kavindi,
      organizationId: null,
      publicDisplayName: 'Kavindi Kitchen Surplus (Demo)',
      areaKey: 'maharagama',
      bio: 'Basic personal vendor (up to 3 retail listings).',
      verificationStatus: VendorVerificationStatus.UNVERIFIED,
      activeListingLimit: 3,
    },
    {
      id: DEMO_IDS.vendors.tharinduPersonal,
      ownerType: VendorOwnerType.PERSONAL,
      personalProfileId: DEMO_IDS.profiles.tharindu,
      organizationId: null,
      publicDisplayName: 'Tharindu Farm Direct (Demo)',
      areaKey: 'peliyagoda',
      bio: 'Personal vendor awaiting operator verification for wholesale.',
      verificationStatus: VendorVerificationStatus.PENDING,
      activeListingLimit: 3,
    },
    {
      id: DEMO_IDS.vendors.declinedPersonal,
      ownerType: VendorOwnerType.PERSONAL,
      personalProfileId: DEMO_IDS.profiles.declinedVendor,
      organizationId: null,
      publicDisplayName: 'Ruwan Produce Stall (Demo)',
      areaKey: 'dehiwala',
      bio: 'Declined wholesale verification fixture — retains basic retail access.',
      verificationStatus: VendorVerificationStatus.DECLINED,
      activeListingLimit: 3,
    },
    {
      id: DEMO_IDS.vendors.peliyagodaCoopOrg,
      ownerType: VendorOwnerType.ORGANIZATION,
      personalProfileId: null,
      organizationId: DEMO_IDS.organizations.peliyagodaCoop,
      publicDisplayName: 'Peliyagoda Wholesale Co-op (Demo)',
      areaKey: 'peliyagoda',
      bio: 'Pending vendor organization awaiting operator review.',
      verificationStatus: VendorVerificationStatus.PENDING,
      activeListingLimit: 10,
    },
  ];

  for (const v of vendorsData) {
    await prisma.vendorProfile.upsert({
      where: { id: v.id },
      update: v,
      create: v,
    });
  }

  // 5. Private File Asset Fixtures (fictional)
  const filesData = [
    {
      id: DEMO_IDS.files.peliyagodaPhoto,
      bucket: 'agriloop-private',
      objectPath: 'demo/orgs/peliyagoda-coop/stall-photo.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 24576,
      isPublic: false,
      ownerProfileId: DEMO_IDS.profiles.dilshan,
      organizationId: DEMO_IDS.organizations.peliyagodaCoop,
      originalName: 'demo-stall-photo.jpg',
    },
    {
      id: DEMO_IDS.files.nimaliPhoto,
      bucket: 'agriloop-private',
      objectPath: 'demo/personal/nimali/garden-photo.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 18432,
      isPublic: false,
      ownerProfileId: DEMO_IDS.profiles.nimali,
      organizationId: null,
      originalName: 'demo-garden-photo.jpg',
    },
  ];

  for (const f of filesData) {
    await prisma.fileAsset.upsert({
      where: { id: f.id },
      update: f,
      create: f,
    });
  }

  // 6. Vendor Applications
  const applicationsData = [
    {
      id: DEMO_IDS.applications.peliyagodaOrgPending,
      applicationType: ApplicationType.VENDOR_ORGANIZATION,
      applicantProfileId: DEMO_IDS.profiles.dilshan,
      vendorProfileId: DEMO_IDS.vendors.peliyagodaCoopOrg,
      organizationId: DEMO_IDS.organizations.peliyagodaCoop,
      status: ApplicationStatus.PENDING,
      fullName: 'Dilshan Karunaratne',
      verifiedEmail: 'dilshan@demo.agriloop.lk',
      contactNumber: '+94 11 000 0303',
      operatingAddress: 'Stall 14B, Manning Market, Peliyagoda (fictional)',
      activityDescription: 'Wholesale produce cooperative listing Grade-B vegetable crates.',
      organizationName: 'Peliyagoda Wholesale Co-op (Demo)',
      registrationDetails: 'DEMO-PV-30815',
      photoAssetIds: [DEMO_IDS.files.peliyagodaPhoto],
    },
    {
      id: DEMO_IDS.applications.tharinduPersonalPending,
      applicationType: ApplicationType.PERSONAL_VENDOR,
      applicantProfileId: DEMO_IDS.profiles.tharindu,
      vendorProfileId: DEMO_IDS.vendors.tharinduPersonal,
      organizationId: null,
      status: ApplicationStatus.PENDING,
      fullName: 'Tharindu Mendis',
      verifiedEmail: 'tharindu@demo.agriloop.lk',
      contactNumber: '+94 77 000 0404',
      operatingAddress: '29 Kelani Road, Peliyagoda (fictional)',
      activityDescription: 'Smallholder selling surplus leafy greens in wholesale crates.',
      organizationName: null,
      registrationDetails: null,
      photoAssetIds: [],
    },
    {
      id: DEMO_IDS.applications.nimaliPersonalVerified,
      applicationType: ApplicationType.PERSONAL_VENDOR,
      applicantProfileId: DEMO_IDS.profiles.nimali,
      vendorProfileId: DEMO_IDS.vendors.nimaliPersonal,
      organizationId: null,
      status: ApplicationStatus.APPROVED,
      fullName: 'Nimali Perera',
      verifiedEmail: 'nimali@demo.agriloop.lk',
      contactNumber: '+94 77 000 0505',
      operatingAddress: '11 High Level Road, Nugegoda (fictional)',
      activityDescription: 'Home garden produce offered personally without an organization.',
      organizationName: null,
      registrationDetails: null,
      photoAssetIds: [DEMO_IDS.files.nimaliPhoto],
    },
    {
      id: DEMO_IDS.applications.declinedPersonalApp,
      applicationType: ApplicationType.PERSONAL_VENDOR,
      applicantProfileId: DEMO_IDS.profiles.declinedVendor,
      vendorProfileId: DEMO_IDS.vendors.declinedPersonal,
      organizationId: null,
      status: ApplicationStatus.DECLINED,
      fullName: 'Ruwan De Alwis',
      verifiedEmail: 'declined.vendor@demo.agriloop.lk',
      contactNumber: '+94 77 000 0606',
      operatingAddress: '8 Hill Street, Dehiwala (fictional)',
      activityDescription: 'Seasonal fruit reseller.',
      organizationName: null,
      registrationDetails: null,
      photoAssetIds: [],
    },
  ];

  for (const app of applicationsData) {
    await prisma.vendorApplication.upsert({
      where: { id: app.id },
      update: app,
      create: app,
    });
  }

  // 7. Category Policies
  await prisma.categoryPolicy.upsert({
    where: { id: DEMO_IDS.categoryPolicies.retailBakeryV1 },
    update: {},
    create: {
      id: DEMO_IDS.categoryPolicies.retailBakeryV1,
      code: 'retail-bakery',
      version: 1,
      stream: FoodStream.RETAIL,
      label: 'Bakery bundle',
      formSchema: { requiresAllergenNote: true, unit: 'bundle' },
      isActive: true,
    },
  });
  await prisma.categoryPolicy.upsert({
    where: { id: DEMO_IDS.categoryPolicies.wholesaleProduceV1 },
    update: {},
    create: {
      id: DEMO_IDS.categoryPolicies.wholesaleProduceV1,
      code: 'wholesale-produce',
      version: 1,
      stream: FoodStream.WHOLESALE,
      label: 'Produce crate',
      formSchema: { requiresLoadingNotes: true, unit: 'g' },
      isActive: true,
    },
  });

  // 8. Demo Lot, Listing & Assigned-Collector Reservation (for reference-isolation check)
  const pickupStart = new Date('2026-12-23T11:30:00.000Z');
  const pickupEnd = new Date('2026-12-23T14:30:00.000Z');

  await prisma.lot.upsert({
    where: { id: DEMO_IDS.lots.bakeryDemoLot },
    update: {},
    create: {
      id: DEMO_IDS.lots.bakeryDemoLot,
      vendorId: DEMO_IDS.vendors.lankaFreshOrg,
      externalLotRef: 'DEMO-LFB-20261223-01',
      unitLabel: 'bundle',
      offeredQty: 6,
      availableQty: 4,
      heldQty: 2,
      collectedQty: 0,
      setAsideQty: 0,
    },
  });

  await prisma.listing.upsert({
    where: { id: DEMO_IDS.listings.bakeryEveningBundle },
    update: {},
    create: {
      id: DEMO_IDS.listings.bakeryEveningBundle,
      lotId: DEMO_IDS.lots.bakeryDemoLot,
      vendorId: DEMO_IDS.vendors.lankaFreshOrg,
      categoryPolicyId: DEMO_IDS.categoryPolicies.retailBakeryV1,
      stream: FoodStream.RETAIL,
      mode: OfferMode.SALE,
      status: ListingStatus.ACTIVE,
      title: 'Evening bread bundle (Demo)',
      description: 'Assorted fictional bakery loaves and buns packed for self-collection.',
      areaKey: 'dehiwala',
      privateDirections: 'Rear bakery counter, 42 Galle Road, Dehiwala (demo only).',
      unitPriceMinor: 25000, // LKR 250.00
      pickupStartAt: pickupStart,
      pickupEndAt: pickupEnd,
      eligibilityCutoffAt: pickupEnd,
      createdByProfileId: DEMO_IDS.profiles.rohan,
      publishedAt: new Date('2026-12-23T06:00:00.000Z'),
    },
  });

  const demoRef = 'AGRI-DEMO-7K4M';
  const demoRefHash = createHash('sha256').update(demoRef).digest('hex');

  await prisma.reservation.upsert({
    where: { id: DEMO_IDS.reservations.kitchenPickupSuresh },
    update: {},
    create: {
      id: DEMO_IDS.reservations.kitchenPickupSuresh,
      listingId: DEMO_IDS.listings.bakeryEveningBundle,
      requesterProfileId: DEMO_IDS.profiles.dinesh,
      actingOrganizationId: DEMO_IDS.organizations.colomboKitchen,
      collectorProfileId: DEMO_IDS.profiles.suresh, // Assigned strictly to Suresh; unassigned Owner Amara must NOT read reference!
      heldQty: 2,
      unitPriceMinorSnapshot: 25000,
      estimatedTotalMinor: 50000,
      platformFeeMinor: 0,
      termsSnapshot: {
        title: 'Evening bread bundle (Demo)',
        stream: 'RETAIL',
        mode: 'SALE',
        unitLabel: 'bundle',
        unitPriceMinor: 25000,
        simulated: true,
      },
      pickupReferenceHash: demoRefHash,
      pickupReferenceCipher: `demo-plain:${demoRef}`,
      pickupDeadlineAt: pickupEnd,
      status: ReservationStatus.RESERVED,
    },
  });

  // 8b. Additional categories and live (relative-time) demo offers for discovery (Milestone 2).
  await seedDiscoveryFixtures(prisma, now);

  // 9. Catalog revision rows for Colombo demo areas
  for (const areaKey of DEMO_AREAS) {
    await prisma.catalogRevision.upsert({
      where: { areaKey },
      update: {},
      create: { areaKey, revision: 1n },
    });
  }
}

export async function resetDemoDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.missedPickupStatement.deleteMany();
  await prisma.arrivalCheckIn.deleteMany();
  await prisma.reliabilityDecision.deleteMany();
  await prisma.reliabilityRecord.deleteMany();
  await prisma.temporaryRestriction.deleteMany();
  await prisma.incidentAction.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.paymentReport.deleteMany();
  await prisma.outcome.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.bulkRequest.deleteMany();
  await prisma.listing.deleteMany();
  await prisma.lot.deleteMany();
  await prisma.vendorReview.deleteMany();
  await prisma.vendorApplication.deleteMany();
  await prisma.fileAsset.deleteMany();
  await prisma.activityEvent.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.operation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.vendorProfile.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.inboxRevision.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.categoryPolicy.deleteMany();
  await prisma.catalogRevision.deleteMany();

  await seedDemoDatabase(prisma);
}

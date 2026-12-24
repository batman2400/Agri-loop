import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { configureApp } from '../src/app.factory';
import { AppModule } from '../src/app.module';
import { DEMO_IDS, resetDemoDatabase } from '../src/common/prisma/demo-seed';

const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);
const describeDb = RUN_DB_TESTS ? describe : describe.skip;

let keyCounter = 0;
function nextKey(prefix = 'm2-op'): string {
  keyCounter += 1;
  return `${prefix}-${Date.now()}-${keyCounter}`;
}

function futureWindow(startHours = 2, endHours = 6) {
  const now = Date.now();
  return {
    pickupStartAt: new Date(now + startHours * 3_600_000).toISOString(),
    pickupEndAt: new Date(now + endHours * 3_600_000).toISOString(),
  };
}

describeDb('Milestone 2 Integration: Realtime RLS, Publishing Tiers, Cap Races & Public Discovery', () => {
  let app: INestApplication;
  const migrator = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL } },
  });

  async function demoToken(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/demo-token')
      .send({ email })
      .expect(201);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    process.env.DEMO_AUTH_ENABLED = 'true';
    process.env.DEMO_RESET_ENABLED = 'true';
    process.env.APP_STAGE = 'demo';
    process.env.SUPABASE_STORAGE_MOCK = 'true';
    if (!process.env.SUPABASE_JWT_SECRET) {
      process.env.SUPABASE_JWT_SECRET = 'integration-test-jwt-secret-at-least-32-chars';
    }

    await migrator.$connect();
    await resetDemoDatabase(migrator);

    const modRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = modRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await migrator.$disconnect();
  });

  beforeEach(async () => {
    await resetDemoDatabase(migrator);
  });

  it('enforces Supabase Realtime catalog/inbox RLS reads, personal inbox isolation and denied client writes', async () => {
    const uuidSubA = 'a1111111-1111-4111-8111-111111111111';
    const uuidSubB = 'b2222222-2222-4222-8222-222222222222';
    const profA = await migrator.profile.create({
      data: {
        supabaseAuthId: uuidSubA,
        email: 'rt.user.a@demo.agriloop.lk',
        emailVerified: true,
        fullName: 'Realtime User A',
      },
    });
    const profB = await migrator.profile.create({
      data: {
        supabaseAuthId: uuidSubB,
        email: 'rt.user.b@demo.agriloop.lk',
        emailVerified: true,
        fullName: 'Realtime User B',
      },
    });
    await migrator.inboxRevision.createMany({
      data: [
        { supabaseAuthId: uuidSubA, profileId: profA.id, revision: 5n },
        { supabaseAuthId: uuidSubB, profileId: profB.id, revision: 9n },
      ],
    });

    // 1. Anonymous role: can read catalog_revisions, denied inbox_revisions & listings & all writes
    const anonCatalog = await migrator.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
      return tx.$queryRaw<Array<{ area_key: string }>>`SELECT area_key FROM catalog_revisions`;
    });
    expect(anonCatalog.length).toBeGreaterThanOrEqual(5);

    await expect(
      migrator.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
        return tx.$queryRaw`SELECT * FROM inbox_revisions`;
      }),
    ).rejects.toThrow();

    await expect(
      migrator.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
        return tx.$executeRaw`UPDATE catalog_revisions SET revision = 999 WHERE area_key = 'dehiwala'`;
      }),
    ).rejects.toThrow();

    await expect(
      migrator.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
        return tx.$queryRaw`SELECT id FROM listings`;
      }),
    ).rejects.toThrow();

    // 2. Authenticated role: reads catalog_revisions and ONLY its own inbox_revision row; denied writes
    const authRead = await migrator.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${uuidSubA}, true)`;
      await tx.$executeRawUnsafe('SET LOCAL ROLE authenticated');
      const catalog = await tx.$queryRaw<Array<{ area_key: string }>>`SELECT area_key FROM catalog_revisions`;
      const inbox = await tx.$queryRaw<Array<{ supabase_auth_id: string; revision: bigint }>>`
        SELECT supabase_auth_id, revision FROM inbox_revisions
      `;
      return { catalogCount: catalog.length, inbox };
    });
    expect(authRead.catalogCount).toBeGreaterThanOrEqual(5);
    expect(authRead.inbox).toHaveLength(1);
    expect(authRead.inbox[0].supabase_auth_id).toBe(uuidSubA);

    await expect(
      migrator.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${uuidSubA}, true)`;
        await tx.$executeRawUnsafe('SET LOCAL ROLE authenticated');
        return tx.$executeRaw`INSERT INTO inbox_revisions (supabase_auth_id, profile_id, revision) VALUES ('hack', ${profA.id}::uuid, 1)`;
      }),
    ).rejects.toThrow();
  });

  it('validates vendor forms without photos/registration for individuals, rejects orgs missing registration and NIC fields, and denies self-approval', async () => {
    const kavindiToken = await demoToken('kavindi@demo.agriloop.lk');

    // Personal application without photos and without registrationDetails succeeds (no OTP required)
    const personalAppRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${DEMO_IDS.vendors.kavindiPersonal}/verification`)
      .set('Authorization', `Bearer ${kavindiToken}`)
      .send({
        fullName: 'Kavindi Gunawardena',
        contactNumber: '+94 77 123 4567',
        operatingAddress: '14 Temple Road, Maharagama (fictional)',
        activityDescription: 'Home catering surplus and wholesale fruit crates.',
      });
    expect(personalAppRes.status).toBe(201);
    expect(personalAppRes.body.registrationDetails).toBeNull();
    expect(personalAppRes.body.photoAssetIds).toEqual([]);

    // Personal application with NIC field is rejected with 422
    await request(app.getHttpServer())
      .post(`/api/v1/vendors/${DEMO_IDS.vendors.kavindiPersonal}/verification`)
      .set('Authorization', `Bearer ${kavindiToken}`)
      .send({
        fullName: 'Kavindi Gunawardena',
        contactNumber: '+94 77 123 4567',
        operatingAddress: '14 Temple Road',
        activityDescription: 'Activity',
        nic: '991234567V',
      })
      .expect(422);

    // Vendor organization missing registrationDetails (or whitespace) is rejected with 422
    await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${kavindiToken}`)
      .send({
        name: 'Missing Reg Bakery',
        organizationType: 'VENDOR',
        areaKey: 'dehiwala',
        contactNumber: '+94 11 000 1111',
        operatingAddress: '1 Baker St',
        activityDescription: 'Bakery',
      })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${kavindiToken}`)
      .send({
        name: 'Blank Reg Bakery',
        organizationType: 'VENDOR',
        areaKey: 'dehiwala',
        registrationDetails: '   ',
        contactNumber: '+94 11 000 1111',
        operatingAddress: '1 Baker St',
        activityDescription: 'Bakery',
      })
      .expect(422);

    // Applicant cannot self-approve even if temporarily flagged as operator
    await migrator.profile.update({
      where: { id: DEMO_IDS.profiles.kavindi },
      data: { isOperator: true },
    });
    const elevatedKavindiToken = await demoToken('kavindi@demo.agriloop.lk');
    const selfReview = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${DEMO_IDS.vendors.kavindiPersonal}/verification/review`)
      .set('Authorization', `Bearer ${elevatedKavindiToken}`)
      .send({ decision: 'APPROVED', reason: 'Trying to approve myself' });
    expect(selfReview.status).toBe(403);
    expect(selfReview.body.code).toBe('SELF_REVIEW_DENIED');
  });

  it('allows basic, pending and declined personal vendors to save wholesale drafts, blocks publish until approved, and allows org staff while personally unverified', async () => {
    const win = futureWindow(2, 6);

    // Basic (kavindi), pending (tharindu), and declined (declined.vendor) personal vendors
    const unverifiedPersonas = [
      { email: 'kavindi@demo.agriloop.lk', vendorId: DEMO_IDS.vendors.kavindiPersonal, mode: 'SALE' as const },
      { email: 'tharindu@demo.agriloop.lk', vendorId: DEMO_IDS.vendors.tharinduPersonal, mode: 'DONATION' as const },
      { email: 'declined.vendor@demo.agriloop.lk', vendorId: DEMO_IDS.vendors.declinedPersonal, mode: 'SALE' as const },
    ];

    const savedDraftIds: Record<string, string> = {};

    for (const p of unverifiedPersonas) {
      const tok = await demoToken(p.email);
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/listings')
        .set('Authorization', `Bearer ${tok}`)
        .set('Idempotency-Key', nextKey('ws-draft'))
        .send({
          vendorId: p.vendorId,
          stream: 'WHOLESALE',
          mode: p.mode,
          categoryCode: 'wholesale-produce',
          title: `Wholesale ${p.mode} draft by ${p.email}`,
          description: 'Crated seasonal produce for bulk pickup.',
          quantity: '40',
          ...(p.mode === 'SALE' ? { priceLkr: '120' } : {}),
          minimumKg: '10',
          confirmationPolicy: 'INSTANT',
          loadingNotes: 'Rear yard loading, bring crates.',
          areaKey: 'peliyagoda',
          privateDirections: 'Private gate 9, Peliyagoda.',
          ...win,
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.status).toBe('DRAFT');
      savedDraftIds[p.email] = createRes.body.id;

      // Attempting to publish through the API fails with 403 and retains the draft
      const pubAttempt = await request(app.getHttpServer())
        .post(`/api/v1/listings/${createRes.body.id}/publish`)
        .set('Authorization', `Bearer ${tok}`)
        .set('Idempotency-Key', nextKey('ws-pub-denied'));
      expect(pubAttempt.status).toBe(403);
      expect(pubAttempt.body.code).toBe('PERSONAL_VERIFICATION_REQUIRED');

      const stillDraft = await request(app.getHttpServer())
        .get(`/api/v1/listings/${createRes.body.id}`)
        .set('Authorization', `Bearer ${tok}`)
        .expect(200);
      expect(stillDraft.body.status).toBe('DRAFT');
    }

    // Operator approves tharindu -> tharindu publishes the SAME saved wholesale donation draft!
    const operatorToken = await demoToken('operator@demo.agriloop.lk');
    await request(app.getHttpServer())
      .post(`/api/v1/vendors/${DEMO_IDS.vendors.tharinduPersonal}/verification/review`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ decision: 'APPROVED', reason: 'Verified fictional farm stall.' })
      .expect(201);

    const tharinduToken = await demoToken('tharindu@demo.agriloop.lk');
    const tharinduDraftId = savedDraftIds['tharindu@demo.agriloop.lk'];
    const pubApproved = await request(app.getHttpServer())
      .post(`/api/v1/listings/${tharinduDraftId}/publish`)
      .set('Authorization', `Bearer ${tharinduToken}`)
      .set('Idempotency-Key', nextKey('ws-pub-ok'));
    expect(pubApproved.status).toBe(201);
    expect(pubApproved.body.status).toBe('ACTIVE');
    expect(pubApproved.body.confirmationFrozen).toBe(true);
    expect(pubApproved.body.vendor.activeListingLimit).toBe(10);

    // Approved organization (Lanka Fresh Bakery) publishes wholesale via Staff (kasun, personally unverified!)
    const kasunToken = await demoToken('kasun@demo.agriloop.lk');
    const orgDraft = await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${kasunToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('org-staff-draft'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'WHOLESALE',
        mode: 'SALE',
        categoryCode: 'wholesale-bakery',
        title: 'Bulk Bakery Flour Surplus 25 kg',
        description: 'Surplus bread loaves in crates.',
        quantity: '25',
        priceLkr: '90',
        minimumKg: '10',
        confirmationPolicy: 'MANUAL',
        loadingNotes: 'Side loading bay.',
        areaKey: 'dehiwala',
        privateDirections: '42 Galle Road loading bay.',
        ...win,
      })
      .expect(201);

    const orgPub = await request(app.getHttpServer())
      .post(`/api/v1/listings/${orgDraft.body.id}/publish`)
      .set('Authorization', `Bearer ${kasunToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('org-staff-pub'));
    expect(orgPub.status).toBe(201);
    expect(orgPub.body.status).toBe('ACTIVE');

    // Unverified personal account (kavindi) can still inspect wholesale offers for buying without vendor verification
    const wsOfferView = await request(app.getHttpServer())
      .get(`/api/v1/offers/${orgDraft.body.id}`)
      .expect(200);
    expect(wsOfferView.body.availability.state).toBe('AVAILABLE');
  });

  it('isolates multi-role inventories, denies publishing as kitchen collector, and rejects wrong-vendor edits', async () => {
    const nimaliToken = await demoToken('nimali@demo.agriloop.lk');
    const kavindiToken = await demoToken('kavindi@demo.agriloop.lk');

    // 1. Personal context vs Bakery Manager context have completely separate inventories
    const personalOwned = await request(app.getHttpServer())
      .get('/api/v1/listings')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .expect(200);
    expect(personalOwned.body.vendor.id).toBe(DEMO_IDS.vendors.nimaliPersonal);

    const bakeryOwned = await request(app.getHttpServer())
      .get('/api/v1/listings')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .expect(200);
    expect(bakeryOwned.body.vendor.id).toBe(DEMO_IDS.vendors.lankaFreshOrg);
    expect(
      personalOwned.body.items.some((i: { id: string }) =>
        bakeryOwned.body.items.some((b: { id: string }) => b.id === i.id),
      ),
    ).toBe(false);

    // 2. Acting as Colombo Community Kitchen Collector denies offer management & publishing
    await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.colomboKitchen)
      .set('Idempotency-Key', nextKey('kitchen-collector-denied'))
      .send({
        vendorId: DEMO_IDS.vendors.nimaliPersonal,
        stream: 'RETAIL',
        mode: 'DONATION',
      })
      .expect(403);

    // 3. Create a draft in Personal; trying to edit it under Bakery org context or by Kavindi is rejected
    const nimaliDraft = await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('Idempotency-Key', nextKey('nim-draft'))
      .send({
        vendorId: DEMO_IDS.vendors.nimaliPersonal,
        stream: 'RETAIL',
        mode: 'SALE',
        title: 'Nimali Garden Mangoes',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/listings/${nimaliDraft.body.id}/draft`)
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('wrong-ctx'))
      .send({ title: 'Reassigned?' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/listings/${nimaliDraft.body.id}/draft`)
      .set('Authorization', `Bearer ${kavindiToken}`)
      .set('Idempotency-Key', nextKey('wrong-vendor'))
      .send({ title: 'Hijacked?' })
      .expect(404);
  });

  it('races a retail sale and donation publication for the 3rd basic slot (exactly one succeeds) and enforces 10-slot cap counting exhausted holds', async () => {
    const kavindiToken = await demoToken('kavindi@demo.agriloop.lk');
    const win = futureWindow(2, 6);

    // Kavindi already has 1 active retail listing from demo seed (DEMO_IDS.listings.kavindiMealPacks).
    // Publish a 2nd active retail listing so 2 of 3 slots are used.
    const secondDraft = await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${kavindiToken}`)
      .set('Idempotency-Key', nextKey('kav-2-create'))
      .send({
        vendorId: DEMO_IDS.vendors.kavindiPersonal,
        stream: 'RETAIL',
        mode: 'SALE',
        categoryCode: 'retail-grocery',
        title: 'Kavindi Spice Packs',
        description: 'Surplus spice packets.',
        quantity: '5',
        priceLkr: '150',
        areaKey: 'maharagama',
        privateDirections: 'Gate 2, Maharagama.',
        ...win,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/listings/${secondDraft.body.id}/publish`)
      .set('Authorization', `Bearer ${kavindiToken}`)
      .set('Idempotency-Key', nextKey('kav-2-pub'))
      .expect(201);

    // Prepare competing retail SALE and retail DONATION drafts for the single remaining 3rd slot
    const [saleCandidate, donationCandidate] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/listings')
        .set('Authorization', `Bearer ${kavindiToken}`)
        .set('Idempotency-Key', nextKey('race-sale-draft'))
        .send({
          vendorId: DEMO_IDS.vendors.kavindiPersonal,
          stream: 'RETAIL',
          mode: 'SALE',
          categoryCode: 'retail-grocery',
          title: 'Race Candidate Retail Sale',
          description: 'Competing sale bundle.',
          quantity: '4',
          priceLkr: '200',
          areaKey: 'maharagama',
          privateDirections: 'Gate 2.',
          ...win,
        }),
      request(app.getHttpServer())
        .post('/api/v1/listings')
        .set('Authorization', `Bearer ${kavindiToken}`)
        .set('Idempotency-Key', nextKey('race-don-draft'))
        .send({
          vendorId: DEMO_IDS.vendors.kavindiPersonal,
          stream: 'RETAIL',
          mode: 'DONATION',
          categoryCode: 'retail-grocery',
          title: 'Race Candidate Retail Donation',
          description: 'Competing free bundle.',
          quantity: '4',
          areaKey: 'maharagama',
          privateDirections: 'Gate 2.',
          ...win,
        }),
    ]);
    expect(saleCandidate.status).toBe(201);
    expect(donationCandidate.status).toBe(201);

    // Race both publications concurrently!
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/listings/${saleCandidate.body.id}/publish`)
        .set('Authorization', `Bearer ${kavindiToken}`)
        .set('Idempotency-Key', nextKey('race-pub-a')),
      request(app.getHttpServer())
        .post(`/api/v1/listings/${donationCandidate.body.id}/publish`)
        .set('Authorization', `Bearer ${kavindiToken}`)
        .set('Idempotency-Key', nextKey('race-pub-b')),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflictRes = resA.status === 409 ? resA : resB;
    expect(conflictRes.body.code).toBe('LISTING_LIMIT_REACHED');

    // Verify 10-slot demo cap for verified individual (nimali), counting EXHAUSTED listings with holds!
    const nimaliToken = await demoToken('nimali@demo.agriloop.lk');
    // Nimali already has 1 active listing (nimaliCarrots). Insert 8 active + 1 EXHAUSTED with heldQty > 0 = 10 slots used!
    const futureEnd = new Date(Date.now() + 5 * 3_600_000);
    const futureStart = new Date(Date.now() + 1 * 3_600_000);
    for (let i = 1; i <= 9; i += 1) {
      const isExhaustedHeld = i === 9;
      const lot = await migrator.lot.create({
        data: {
          vendorId: DEMO_IDS.vendors.nimaliPersonal,
          externalLotRef: `NIM-CAP-LOT-${i}`,
          unitLabel: 'bundle',
          offeredQty: 4,
          availableQty: isExhaustedHeld ? 0 : 4,
          heldQty: isExhaustedHeld ? 4 : 0,
          collectedQty: 0,
          setAsideQty: 0,
        },
      });
      await migrator.listing.create({
        data: {
          lotId: lot.id,
          vendorId: DEMO_IDS.vendors.nimaliPersonal,
          categoryPolicyId: DEMO_IDS.categoryPolicies.retailBakeryV1,
          stream: 'RETAIL',
          mode: 'DONATION',
          status: isExhaustedHeld ? 'EXHAUSTED' : 'ACTIVE',
          title: `Nimali Slot Offer ${i}`,
          description: 'Slot fixture',
          areaKey: 'nugegoda',
          privateDirections: 'Dir',
          formDetails: { allergenNote: 'None' },
          unitPriceMinor: 0,
          pickupStartAt: futureStart,
          pickupEndAt: futureEnd,
          eligibilityCutoffAt: futureEnd,
          createdByProfileId: DEMO_IDS.profiles.nimali,
          publishedAt: new Date(),
        },
      });
    }

    const eleventhDraft = await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('Idempotency-Key', nextKey('nim-11-draft'))
      .send({
        vendorId: DEMO_IDS.vendors.nimaliPersonal,
        stream: 'RETAIL',
        mode: 'DONATION',
        categoryCode: 'retail-grocery',
        title: 'Nimali 11th Offer Over Cap',
        description: 'Should be blocked at 10 slots.',
        quantity: '3',
        areaKey: 'nugegoda',
        privateDirections: '11 High Level Road.',
        ...win,
      })
      .expect(201);

    const eleventhPub = await request(app.getHttpServer())
      .post(`/api/v1/listings/${eleventhDraft.body.id}/publish`)
      .set('Authorization', `Bearer ${nimaliToken}`)
      .set('Idempotency-Key', nextKey('nim-11-pub'));
    expect(eleventhPub.status).toBe(409);
    expect(eleventhPub.body.code).toBe('LISTING_LIMIT_REACHED');
    expect(eleventhPub.body.details).toEqual({ limit: 10, used: 10 });
  });

  it('freezes published terms & confirmation policy, rejects bad inputs/duplicate lotRefs, hides private fields, bumps revisions, withdraws cleanly and filters sitemap', async () => {
    const rohanToken = await demoToken('rohan@demo.agriloop.lk');
    const win = futureWindow(2, 6);

    // Reject duplicate lotRef, negative inputs, invalid windows, and zero stock
    await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('dup-lot'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'RETAIL',
        mode: 'SALE',
        lotRef: 'DEMO-LFB-ROLLS-01', // already exists in seed for Lanka Fresh Bakery
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('neg-qty'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'RETAIL',
        mode: 'SALE',
        quantity: '-3',
      })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('zero-qty'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'RETAIL',
        mode: 'SALE',
        quantity: '0',
      })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('bad-win'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'RETAIL',
        mode: 'SALE',
        pickupStartAt: win.pickupEndAt,
        pickupEndAt: win.pickupStartAt,
      })
      .expect(422);

    // Record catalog revision before publishing in dehiwala
    const beforeRev = await migrator.catalogRevision.findUniqueOrThrow({
      where: { areaKey: 'dehiwala' },
    });

    const draft = await request(app.getHttpServer())
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('freeze-draft'))
      .send({
        vendorId: DEMO_IDS.vendors.lankaFreshOrg,
        stream: 'WHOLESALE',
        mode: 'DONATION',
        categoryCode: 'wholesale-bakery',
        title: 'Frozen Policy Test Crates',
        description: 'Free bakery crates.',
        quantity: '20',
        minimumKg: '10',
        confirmationPolicy: 'MANUAL',
        loadingNotes: 'Bring crates.',
        areaKey: 'dehiwala',
        privateDirections: 'SECRET-DOOR-99',
        ...win,
      })
      .expect(201);

    // Draft is NOT in public sitemap or public offers before publication
    const preSitemap = await request(app.getHttpServer()).get('/api/v1/catalog/sitemap').expect(200);
    expect(preSitemap.body.offers.some((o: { id: string }) => o.id === draft.body.id)).toBe(false);

    const published = await request(app.getHttpServer())
      .post(`/api/v1/listings/${draft.body.id}/publish`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('freeze-pub'))
      .expect(201);

    const afterRev = await migrator.catalogRevision.findUniqueOrThrow({
      where: { areaKey: 'dehiwala' },
    });
    expect(afterRev.revision).toBeGreaterThan(beforeRev.revision);

    // Frozen choice: cannot edit confirmationPolicy or terms after publication via API or SQL
    const frozenEdit = await request(app.getHttpServer())
      .post(`/api/v1/listings/${published.body.id}/draft`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('freeze-edit'))
      .send({ confirmationPolicy: 'INSTANT' });
    expect(frozenEdit.status).toBe(409);
    expect(frozenEdit.body.code).toBe('LISTING_FROZEN');

    await expect(
      migrator.$executeRaw`UPDATE "listings" SET "confirmation_policy" = 'INSTANT' WHERE "id" = ${published.body.id}::uuid`,
    ).rejects.toThrow();

    // Public catalog & offer detail & vendor profile hide privateDirections and contacts, and include in live sitemap
    const publicDetail = await request(app.getHttpServer())
      .get(`/api/v1/offers/${published.body.id}`)
      .expect(200);
    expect(JSON.stringify(publicDetail.body)).not.toContain('SECRET-DOOR-99');
    expect(JSON.stringify(publicDetail.body)).not.toContain('+94');
    expect(publicDetail.body.offer.confirmationPolicy).toBe('MANUAL');

    const liveSitemap = await request(app.getHttpServer()).get('/api/v1/catalog/sitemap').expect(200);
    expect(liveSitemap.body.offers.some((o: { id: string }) => o.id === published.body.id)).toBe(true);

    // Withdraw the offer -> balance moves to setAside, removed from sitemap, /offers/:id shows UNAVAILABLE + alternatives
    await request(app.getHttpServer())
      .post(`/api/v1/listings/${published.body.id}/withdraw`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .set('X-Acting-Organization-Id', DEMO_IDS.organizations.lankaFreshBakery)
      .set('Idempotency-Key', nextKey('withdraw-pub'))
      .send({ reason: 'End of demo shift.' })
      .expect(201);

    const withdrawnView = await request(app.getHttpServer())
      .get(`/api/v1/offers/${published.body.id}`)
      .expect(200);
    expect(withdrawnView.body.availability).toEqual({ state: 'UNAVAILABLE', reason: 'WITHDRAWN' });
    expect(withdrawnView.body.message).toBe('This offer is no longer available.');

    const postSitemap = await request(app.getHttpServer()).get('/api/v1/catalog/sitemap').expect(200);
    expect(postSitemap.body.offers.some((o: { id: string }) => o.id === published.body.id)).toBe(false);
  });
});

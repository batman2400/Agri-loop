import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import request from 'supertest';
import { configureApp } from '../src/app.factory';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

const TEST_SECRET = 'test-secret-key-at-least-32-characters-long';

async function signTestJwt(opts: {
  sub: string;
  email: string;
  emailVerified?: boolean;
  fullName?: string;
  expiresIn?: string;
  secret?: string;
}) {
  const key = new TextEncoder().encode(opts.secret ?? TEST_SECRET);
  return new SignJWT({
    email: opts.email,
    email_verified: opts.emailVerified ?? true,
    user_metadata: { full_name: opts.fullName ?? 'Test User' },
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(opts.sub)
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '1h')
    .sign(key);
}

describe('Milestone 1 API Authorization & Validation Contract', () => {
  let app: INestApplication;

  const IDS = {
    operator: '10000000-0000-4000-8000-000000000001',
    nimali: '10000000-0000-4000-8000-000000000002',
    rohan: '10000000-0000-4000-8000-000000000003',
    kasun: '10000000-0000-4000-8000-000000000004',
    amara: '10000000-0000-4000-8000-000000000005',
    suresh: '10000000-0000-4000-8000-000000000007',
    dilshan: '10000000-0000-4000-8000-000000000010',
    bakeryOrg: '20000000-0000-4000-8000-000000000001',
    kitchenOrg: '20000000-0000-4000-8000-000000000002',
    pendingOrg: '20000000-0000-4000-8000-000000000003',
    bakeryVendor: '30000000-0000-4000-8000-000000000002',
    pendingVendor: '30000000-0000-4000-8000-000000000006',
    sureshRes: '90000000-0000-4000-8000-000000000001',
    nimaliFile: '50000000-0000-4000-8000-000000000002',
  };

  const profiles = new Map<string, any>([
    ['auth-operator', { id: IDS.operator, supabaseAuthId: 'auth-operator', email: 'operator@demo.agriloop.lk', emailVerified: true, fullName: 'Priya Operator', isOperator: true }],
    ['auth-nimali', { id: IDS.nimali, supabaseAuthId: 'auth-nimali', email: 'nimali@demo.agriloop.lk', emailVerified: true, fullName: 'Nimali Perera', isOperator: false }],
    ['auth-rohan', { id: IDS.rohan, supabaseAuthId: 'auth-rohan', email: 'rohan@demo.agriloop.lk', emailVerified: true, fullName: 'Rohan Silva', isOperator: false }],
    ['auth-kasun', { id: IDS.kasun, supabaseAuthId: 'auth-kasun', email: 'kasun@demo.agriloop.lk', emailVerified: true, fullName: 'Kasun Staff', isOperator: false }],
    ['auth-amara', { id: IDS.amara, supabaseAuthId: 'auth-amara', email: 'amara@demo.agriloop.lk', emailVerified: true, fullName: 'Amara Owner', isOperator: false }],
    ['auth-suresh', { id: IDS.suresh, supabaseAuthId: 'auth-suresh', email: 'suresh@demo.agriloop.lk', emailVerified: true, fullName: 'Suresh Collector', isOperator: false }],
    ['auth-dilshan', { id: IDS.dilshan, supabaseAuthId: 'auth-dilshan', email: 'dilshan@demo.agriloop.lk', emailVerified: true, fullName: 'Dilshan Pending', isOperator: false }],
  ]);

  const orgs = new Map<string, any>([
    [IDS.bakeryOrg, { id: IDS.bakeryOrg, name: 'Lanka Fresh Bakery', organizationType: 'VENDOR', status: 'APPROVED', areaKey: 'dehiwala', vendorProfile: { id: IDS.bakeryVendor } }],
    [IDS.kitchenOrg, { id: IDS.kitchenOrg, name: 'Colombo Kitchen', organizationType: 'RECIPIENT', status: 'APPROVED', areaKey: 'colombo-03', vendorProfile: null }],
    [IDS.pendingOrg, { id: IDS.pendingOrg, name: 'Peliyagoda Co-op', organizationType: 'VENDOR', status: 'PENDING', areaKey: 'peliyagoda', vendorProfile: { id: IDS.pendingVendor } }],
  ]);

  const memberships = new Map<string, any>([
    [`${IDS.bakeryOrg}:${IDS.rohan}`, { id: 'm-rohan', organizationId: IDS.bakeryOrg, profileId: IDS.rohan, role: 'OWNER', status: 'ACTIVE', organization: orgs.get(IDS.bakeryOrg) }],
    [`${IDS.bakeryOrg}:${IDS.nimali}`, { id: 'm-nimali', organizationId: IDS.bakeryOrg, profileId: IDS.nimali, role: 'MANAGER', status: 'ACTIVE', organization: orgs.get(IDS.bakeryOrg) }],
    [`${IDS.bakeryOrg}:${IDS.kasun}`, { id: 'm-kasun', organizationId: IDS.bakeryOrg, profileId: IDS.kasun, role: 'STAFF', status: 'ACTIVE', organization: orgs.get(IDS.bakeryOrg) }],
    [`${IDS.kitchenOrg}:${IDS.amara}`, { id: 'm-amara', organizationId: IDS.kitchenOrg, profileId: IDS.amara, role: 'OWNER', status: 'ACTIVE', organization: orgs.get(IDS.kitchenOrg) }],
    [`${IDS.kitchenOrg}:${IDS.suresh}`, { id: 'm-suresh', organizationId: IDS.kitchenOrg, profileId: IDS.suresh, role: 'COLLECTOR', status: 'ACTIVE', organization: orgs.get(IDS.kitchenOrg) }],
    [`${IDS.pendingOrg}:${IDS.dilshan}`, { id: 'm-dilshan', organizationId: IDS.pendingOrg, profileId: IDS.dilshan, role: 'OWNER', status: 'ACTIVE', organization: orgs.get(IDS.pendingOrg) }],
  ]);

  const vendors = new Map<string, any>([
    [IDS.bakeryVendor, { id: IDS.bakeryVendor, ownerType: 'ORGANIZATION', organizationId: IDS.bakeryOrg, organization: orgs.get(IDS.bakeryOrg), activeListingLimit: 10, verificationStatus: 'VERIFIED' }],
    [IDS.pendingVendor, { id: IDS.pendingVendor, ownerType: 'ORGANIZATION', organizationId: IDS.pendingOrg, organization: orgs.get(IDS.pendingOrg), activeListingLimit: 10, verificationStatus: 'PENDING' }],
  ]);

  const prismaMock = {
    profile: {
      findUnique: jest.fn(({ where }) => {
        if (where.supabaseAuthId) return Promise.resolve(profiles.get(where.supabaseAuthId) ?? null);
        if (where.id) return Promise.resolve([...profiles.values()].find((p) => p.id === where.id) ?? null);
        if (where.email) return Promise.resolve([...profiles.values()].find((p) => p.email === where.email) ?? null);
        return Promise.resolve(null);
      }),
    },
    membership: {
      findUnique: jest.fn(({ where }) => {
        const key = `${where.organizationId_profileId.organizationId}:${where.organizationId_profileId.profileId}`;
        return Promise.resolve(memberships.get(key) ?? null);
      }),
    },
    vendorProfile: {
      findUnique: jest.fn(({ where }) => {
        if (where.id) return Promise.resolve(vendors.get(where.id) ?? null);
        if (where.organizationId) return Promise.resolve([...vendors.values()].find((v) => v.organizationId === where.organizationId) ?? null);
        return Promise.resolve(null);
      }),
    },
    outcome: { findMany: jest.fn(() => Promise.resolve([])) },
    reservation: {
      findUnique: jest.fn(({ where }) => {
        if (where.id === IDS.sureshRes) {
          return Promise.resolve({
            id: IDS.sureshRes,
            collectorProfileId: IDS.suresh,
            actingOrganizationId: IDS.kitchenOrg,
            status: 'RESERVED',
            pickupDeadlineAt: new Date('2026-12-24T12:00:00Z'),
            pickupReferenceCipher: 'demo-plain:AGRI-DEMO-7K4M',
            listing: { privateDirections: 'Rear counter', areaKey: 'dehiwala', title: 'Bread bundle' },
          });
        }
        return Promise.resolve(null);
      }),
    },
    fileAsset: {
      findUnique: jest.fn(({ where }) => {
        if (where.id === IDS.nimaliFile) {
          return Promise.resolve({
            id: IDS.nimaliFile,
            bucket: 'agriloop-private',
            objectPath: 'demo/personal/nimali/garden.jpg',
            contentType: 'image/jpeg',
            sizeBytes: 12000,
            isPublic: false,
            ownerProfileId: IDS.nimali,
            organizationId: null,
            originalName: 'garden.jpg',
          });
        }
        return Promise.resolve(null);
      }),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  };

  beforeAll(async () => {
    process.env.SKIP_DB_CONNECT_ON_BOOT = 'true';
    process.env.SUPABASE_JWT_SECRET = TEST_SECRET;
    process.env.SUPABASE_STORAGE_MOCK = 'true';
    process.env.DEMO_AUTH_ENABLED = 'true';
    process.env.NODE_ENV = 'test';

    const modRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = modRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 without auth', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects missing, invalid and expired tokens with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', 'Bearer not-a-valid-jwt')
      .expect(401);

    const expired = await signTestJwt({
      sub: 'auth-nimali',
      email: 'nimali@demo.agriloop.lk',
      expiresIn: '-10s',
    });
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
  });

  it('rejects NIC fields and unknown properties with 422', async () => {
    const token = await signTestJwt({ sub: 'auth-nimali', email: 'nimali@demo.agriloop.lk' });
    const res = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Test Org',
        organizationType: 'VENDOR',
        areaKey: 'dehiwala',
        registrationDetails: 'DEMO-123',
        contactNumber: '+94 11 000 0000',
        operatingAddress: '1 Demo Street',
        activityDescription: 'Demo vendor',
        nicNumber: '199912345678',
      });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('denies pending vendor org publishing and allows approved vendor org Staff', async () => {
    const dilshanToken = await signTestJwt({ sub: 'auth-dilshan', email: 'dilshan@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .post('/api/v1/listings/check-publish-eligibility')
      .set('Authorization', `Bearer ${dilshanToken}`)
      .send({ vendorId: IDS.pendingVendor, stream: 'RETAIL' })
      .expect(403);

    const kasunToken = await signTestJwt({ sub: 'auth-kasun', email: 'kasun@demo.agriloop.lk' });
    const okRes = await request(app.getHttpServer())
      .post('/api/v1/listings/check-publish-eligibility')
      .set('Authorization', `Bearer ${kasunToken}`)
      .send({ vendorId: IDS.bakeryVendor, stream: 'RETAIL' });
    expect(okRes.status).toBe(201);
    expect(okRes.body.eligible).toBe(true);
  });

  it('prevents unassigned Owner from reading a pickup reference while allowing assigned Collector', async () => {
    const ownerToken = await signTestJwt({ sub: 'auth-amara', email: 'amara@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .get(`/api/v1/reservations/${IDS.sureshRes}/reference`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);

    const collectorToken = await signTestJwt({ sub: 'auth-suresh', email: 'suresh@demo.agriloop.lk' });
    const ok = await request(app.getHttpServer())
      .get(`/api/v1/reservations/${IDS.sureshRes}/reference`)
      .set('Authorization', `Bearer ${collectorToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.pickupReference).toBe('AGRI-DEMO-7K4M');
  });

  it('denies Manager from ownership transfer, platform exports and operator queue', async () => {
    const nimaliToken = await signTestJwt({ sub: 'auth-nimali', email: 'nimali@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${IDS.bakeryOrg}/transfer`)
      .set('Authorization', `Bearer ${nimaliToken}`)
      .send({ newOwnerProfileId: IDS.kasun, reason: 'Unauthorized attempt' })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/reports/transfers')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/reviews')
      .set('Authorization', `Bearer ${nimaliToken}`)
      .expect(403);
  });

  it('denies Staff from viewing organization financials and allows Manager', async () => {
    const staffToken = await signTestJwt({ sub: 'auth-kasun', email: 'kasun@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${IDS.bakeryOrg}/financials`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    const managerToken = await signTestJwt({ sub: 'auth-nimali', email: 'nimali@demo.agriloop.lk' });
    const ok = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${IDS.bakeryOrg}/financials`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.commissionMinor).toBe(0);
  });

  it('enforces private file isolation across vendors and issues signed URLs to owner & operator', async () => {
    const rohanToken = await signTestJwt({ sub: 'auth-rohan', email: 'rohan@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .get(`/api/v1/files/${IDS.nimaliFile}/signed-url`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .expect(404);

    const nimaliToken = await signTestJwt({ sub: 'auth-nimali', email: 'nimali@demo.agriloop.lk' });
    const ok = await request(app.getHttpServer())
      .get(`/api/v1/files/${IDS.nimaliFile}/signed-url`)
      .set('Authorization', `Bearer ${nimaliToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.url).toContain(IDS.nimaliFile);
  });

  it('rejects revoked or unauthorized X-Acting-Organization-Id header immediately', async () => {
    const kasunToken = await signTestJwt({ sub: 'auth-kasun', email: 'kasun@demo.agriloop.lk' });
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${kasunToken}`)
      .set('X-Acting-Organization-Id', IDS.kitchenOrg)
      .expect(403);
  });
});

import { PrismaClient } from '@prisma/client';
import { DEMO_IDS, resetDemoDatabase } from '../src/common/prisma/demo-seed';

const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);
const describeDb = RUN_DB_TESTS ? describe : describe.skip;

describeDb('PostgreSQL Constraints, Seed & RLS Integration', () => {
  const migrator = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL } },
  });
  const runtime = process.env.RUNTIME_DATABASE_URL
    ? new PrismaClient({
        datasources: { db: { url: process.env.RUNTIME_DATABASE_URL } },
      })
    : null;

  beforeAll(async () => {
    await migrator.$connect();
    await resetDemoDatabase(migrator);
    if (runtime) await runtime.$connect();
  });

  afterAll(async () => {
    await migrator.$disconnect();
    if (runtime) await runtime.$disconnect();
  });

  it('enforces lot balance conservation CHECK constraint', async () => {
    await expect(
      migrator.$executeRaw`
        INSERT INTO "lots" ("id", "vendor_id", "external_lot_ref", "unit_label", "offered_qty", "available_qty", "held_qty", "collected_qty", "set_aside_qty")
        VALUES ('79999999-0000-4000-8000-000000000001'::uuid, ${DEMO_IDS.vendors.lankaFreshOrg}::uuid, 'BAD-LOT-1', 'bundle', 10, 5, 2, 0, 0)
      `,
    ).rejects.toThrow();
  });

  it('enforces XOR vendor owner CHECK constraint', async () => {
    await expect(
      migrator.$executeRaw`
        INSERT INTO "vendor_profiles" ("id", "owner_type", "personal_profile_id", "organization_id", "public_display_name", "area_key")
        VALUES ('39999999-0000-4000-8000-000000000001'::uuid, 'PERSONAL', ${DEMO_IDS.profiles.kavindi}::uuid, ${DEMO_IDS.organizations.lankaFreshBakery}::uuid, 'Bad Dual Owner', 'dehiwala')
      `,
    ).rejects.toThrow();
  });

  it('enforces donation zero-price CHECK constraint', async () => {
    await expect(
      migrator.$executeRaw`
        INSERT INTO "listings" ("id", "lot_id", "vendor_id", "stream", "mode", "status", "title", "description", "area_key", "private_directions", "unit_price_minor", "pickup_start_at", "pickup_end_at", "eligibility_cutoff_at", "created_by_profile_id")
        VALUES ('89999999-0000-4000-8000-000000000001'::uuid, ${DEMO_IDS.lots.bakeryDemoLot}::uuid, ${DEMO_IDS.vendors.lankaFreshOrg}::uuid, 'RETAIL', 'DONATION', 'DRAFT', 'Bad Donation', 'desc', 'dehiwala', 'dir', 500, NOW(), NOW() + interval '1 hour', NOW() + interval '1 hour', ${DEMO_IDS.profiles.rohan}::uuid)
      `,
    ).rejects.toThrow();
  });

  it('enforces RLS isolation across consecutive actor sessions on runtime role', async () => {
    if (!runtime) return;

    const nimaliApps = await runtime.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_profile_id', ${DEMO_IDS.profiles.nimali}, true), set_config('app.current_auth_id', 'demo-auth-nimali', true), set_config('app.is_operator', 'false', true)`;
      return tx.vendorApplication.findMany();
    });
    expect(nimaliApps.every((a) => a.applicantProfileId === DEMO_IDS.profiles.nimali)).toBe(true);

    const operatorApps = await runtime.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_profile_id', ${DEMO_IDS.profiles.operator}, true), set_config('app.current_auth_id', 'demo-auth-operator', true), set_config('app.is_operator', 'true', true)`;
      return tx.vendorApplication.findMany();
    });
    expect(operatorApps.length).toBeGreaterThanOrEqual(4);

    // No context set on reused connection -> zero private applications leaked
    const unauthApps = await runtime.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_profile_id', '', true), set_config('app.current_auth_id', '', true), set_config('app.is_operator', 'false', true)`;
      return tx.vendorApplication.findMany();
    });
    expect(unauthApps.length).toBe(0);
  });
});

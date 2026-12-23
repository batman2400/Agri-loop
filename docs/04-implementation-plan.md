# AgriLoop implementation plan

**Deliverable** — A working website for desktop and mobile browsers using synthetic inventory, identities and payments. Native apps are later work. This is a backlog. No task or test below is complete yet.

Follow the [product criteria](01-product-requirements.md), [technical rules](02-technical-requirements.md) and [architecture](03-architecture.md). Use the [screen guide](05-ui-ux.md) from the first milestone. Each milestone ends with a demonstration using persisted data.

## 1. Establish the frontend, backend and roles · P01

- [ ] Generate the /api/v1 OpenAPI contract from NestJS. Set up Next.js App Router in [website/](../website/) and NestJS as a separate project (backend/). Use TypeScript for both. Give each an independent build and deployment. Keep PostgreSQL migrations, seeds and database tests with the backend. Document local setup and environment variable names without secrets.
- [ ] Configure Prisma Client for Supabase PostgreSQL and restrict Prisma Migrate to application-owned objects. Include custom SQL functions and constraints in versioned migrations. Verify a clean database rebuild from migration history.
- [ ] Configure independent Vercel projects for Next.js (website/) and NestJS (backend/). Pair preview and demo builds with the corresponding isolated API and Supabase environments. Test authenticated requests across origins, pooled database access and a retry across separate API instances. Verify that the deployed frontend can reach the separate API and that fictional pages carry noindex. Confirm plan suitability before deployment.
- [ ] Use GitHub Actions on pull requests for npm ci, lint, TypeScript checks, Jest tests, PostgreSQL integration tests, both builds and Playwright browser tests. Run real provider checks separately on the isolated demo environment.
- [ ] Create NestJS modules for the responsibilities in the architecture. Test request validation, access guards and application services through the API independently of the website.
- [ ] Integrate Supabase Auth sessions and NestJS token verification. Add participant and operator views, organization application, approval and suspension. Seed a personal vendor who also manages a vendor organization and collects for a separate kitchen, two individual buyers, an approved kitchen with a separate collector, a pending organization and an operator.
- [ ] Configure email verification, password reset and Google OAuth for the MVP. Use synthetic accounts and a test inbox for email flows. Simulate Google callbacks in automated tests and verify the full provider flow separately with a dedicated test identity. Test cancelled sign-in, expired links and return to the original offer without reserving. Confirm both methods enforce identical organization permissions.
- [ ] Implement the [four organization roles](01-product-requirements.md#organization-roles), membership management, ownership transfer and organization financial views. Test every allowed and denied action through the API, including changes during a session. Check that an unassigned Owner cannot read a pickup reference and a Manager cannot transfer ownership or export platform data.
- [ ] Test invalid and expired tokens, revoked memberships and consecutive requests from different accounts sharing a database connection. Verify that runtime queries respect row-level policies.
- [ ] Configure Supabase Storage with fictional fixtures. Test private file access, expired signed links and isolation between vendors.
- [ ] Display the simulation banner globally. Provide a repeatable reset restricted to disposable test data.

**Exit check** — Apply migrations and seeds to an empty PostgreSQL test database. A pending vendor organization cannot publish. Approval grants access to authorized staff. Switching accounts clears private data. Run the frontend and API separately, verify the same authorization rules through both, and check that a compatible API upgrade works with the previous frontend build.

## 2. Publish and discover stock · P02, P03, P13

- [ ] Set up Supabase Realtime for catalog and inbox revisions. Test anonymous and authenticated catalog reads, personal inbox isolation and denied client writes. Confirm a published offer appears in a second browser without manual refresh.

- [ ] Build separate personal and organization vendor forms with fictional data and a manual operator queue. Test both without photos, a personal application without registration and rejection of a vendor organization submission missing registration. Check that a contact number triggers no OTP, NIC fields are rejected and private details never appear in public responses. Deny self-approval by applicants. Verify approval and decline effects on publishing. Seed basic, pending, declined and verified personal vendors. With the multi-role fixture, verify separate inventories, histories and scores. Deny publication as a kitchen collector and reject edits under the wrong vendor identity.
- [ ] For sales and donations, test that basic, pending and declined personal vendors can save wholesale drafts but cannot publish them, even through the API. Approve a personal vendor and publish the same draft. Verify an approved organization can publish through authorized staff while their personal profile remains unverified. Test wholesale buying without vendor verification.
- [ ] Race a retail sale and donation publication with two active listings under the same basic personal vendor. Exactly one succeeds. Test the ten-listing demo cap for verified individuals and approved organizations. Count exhausted listings with holds.
- [ ] Implement lot balances, versioned demo forms, listing drafts, publication and withdrawal. Use separate stream and mode fields from the first migration. Require wholesale vendors to choose instant reservation or manual approval before publishing and freeze the choice at publication.
- [ ] Build the [mission homepage and shared navigation](06-app-flow.md). Test both entry actions, direct offer links, sign-in return and the mobile vendor dashboard entry.
- [ ] Build the public catalog, stream switch, mixed sale and donation results, Free filter, vendor profiles and offer details. Test manual area selection, optional location suggestion, denial and out-of-area fallback without storing coordinates. Add a fixture for each product scenario and show the correct unit, total, timing and eligibility.
- [ ] Inspect initial HTML without JavaScript for Home, marketplace, vendor and offer pages. Check links, titles, canonical URLs and absence of private fields. Verify noindex on previews and demo pages. In isolated tests, check live sitemap inclusion, expired links and reservation refusal after stock changes.
- [ ] Test missing fields, invalid windows, negative inputs, hidden directions, duplicate lot references and zero stock.

**Exit check** — Publish from a vendor browser and locate the new offer in a separate browser without GPS. A different vendor cannot edit it.

## 3. Finish retail pickup · P04, P06, P07, P08, P13

- [ ] Add operation lookup, durable activity and live refresh after reservation, cancellation, expiry and withdrawal. Cancel the last held bundle before close and confirm the exhausted offer reopens. At the deadline verify no reopening. Test a lost response and retry on another API instance. Replace a revoked collector and verify the old reference fails and the new one works only once.

- [ ] Test a forced failure after a SQL stock update but before the final Prisma write. Verify that balances, reservations, activity, audit events and the operation key all roll back. Retry with the same key and verify a single reservation.
- [ ] Implement operation keys, database locks, immutable terms, personal and organization reservations, reference display and separate vendor verification.
- [ ] Add cancellation, expiry, withdrawal and rejection before connecting the final pickup action. Build history and printable receipt views.
- [ ] Simulate the vendor reporting payment at pickup. Omit commissions and payment controls on donations. Run personal vendor sales and donations through pickup without organization membership. Test donation claims as an individual and as an approved organization.

**Exit check** — Complete the retail sale and donation examples. Race 20 reservations for one bundle. Retry a timed-out pickup and confirm a single result.

## 4. Finish wholesale pickup · P05, P06, P07, P08, P13

- [ ] Verify live vendor inbox updates, pending requests, approval, decline and withdrawal from separate browsers. Deliver a delayed approval signal after cancellation and verify the current cancellation remains visible.

- [ ] Add bulk request, requested time, capacity and collector details. Use the published policy for both sales and donations. Instant reservations confirm immediately. Only manual requests enter the pending inbox for withdrawal, acceptance or decline. Share the stock transaction across both confirmation paths.
- [ ] Add measured weight, rejected amount and reason, price recalculation and a final review before confirmation.
- [ ] Run wholesale donations as an individual collecting personally and as an organization with a nominated collector. For a wholesale sale with a 10 kg minimum and 30 kg available, reject 9.999 kg and allow 10 kg and 15 kg from a personal account without organization membership. Complete one approved personal purchase and repeat with an approved organization.

- [ ] Test sales and donations under both policies with 100 kg offered and a 20 kg minimum. Reserve 50 kg then 40 kg. Keep the offer visible, reject 5 kg and allow exactly 10 kg. Race two claims for the remainder and confirm only one. In a separate manual run, cancel the 40 kg hold before approving a pending 10 kg request. Verify 50 kg available, a restored 20 kg minimum and no hold on failed approval.

**Exit check** — Run both wholesale examples. Test both confirmation policies for sales and donations. Two manual approvals cannot overbook a lot. Race two instant requests for 20 kg each against 30 kg. Exactly one confirms, 10 kg remains and neither enters the pending inbox. Retry the winner with the same key and verify one hold. A 27 kg collection against a 30 kg hold closes it with 3 kg set aside. Duplicate submission leaves the same receipt.

## 5. Handle incidents, reliability and reporting · P08, P09, P10, P11, P12

- [ ] Add a restricted report form, operator queue, lot suspension, participant updates and decision history. Schedule the PostgreSQL expiry function through Supabase Cron. Test delayed, overlapping and repeated runs, including overdue offers while the job is paused.
- [ ] Implement optional GPS arrival check-in with simulated locations, independent customer and vendor statements and an operator review queue for conflicts. Test agreement, silence and conflicting accounts with and without a check-in. Verify no score change or suspension from an unresolved case.
- [ ] Test skipped, denied, timed-out and unavailable location. Complete pickup and dispute flows without GPS. Verify check-in alone never completes a transfer and raw coordinates never appear in logs, storage or exports.
- [ ] Apply the [demo defaults](01-product-requirements.md#configurable-demo-defaults). Test 48-hour escalation without automatic blame, 90-day score expiry and exclusions. Check a confirmed pickup remains valid during a reliability suspension. Build both score views, temporary restrictions, automatic expiry and dispute corrections.
- [ ] Run identical customer and vendor fixtures for the first warning, final warning, 3-day, 7-day and 30-day suspensions and subsequent operator review. Check the rolling 30-day boundary, delayed decisions, simultaneous violations and retries. Verify "New Member" after four eligible transactions and a percentage after five. Test the extra warning for both roles at the third violation. Unit-test the two eligibility gates at 19 versus 20 transactions and just below versus exactly 95% without display rounding. Verify only one grant in a rolling 30 days, even on retries. Check that violations four through six then trigger 3, 7 and 30 days. Test grant expiry without an automatic penalty.
- [ ] Test new accounts, successful pickups, customer absence, unavailable vendor stock, unresolved misses and corrected decisions. Replay events to check for duplicate penalties. Verify both roles immediately before and at the restriction deadline, with scheduled jobs paused.
- [ ] Add date, mode and stream filters and a demo CSV export. Use controlled records with missed, rejected, partial and completed outcomes.
- [ ] Rehearse restoring a test backup. Compare balances, final outcome counts and audit links with the source fixture.

**Exit check** — Suspend a lot during pickup. Exactly one outcome wins and historical receipts remain readable. Compare export totals with a manual calculation. Demonstrate a temporary suspension and restored access for each side using the agreed P11 rules.

## 6. Decide whether the demo is ready

| Product checks | Required demonstration | Milestone |
| --- | --- | --- |
| P01, P02, P03 | Two sign-in methods, role isolation, vendor review, publication and anonymous discovery | 1–2 |
| P04, P05 | Last bundle race, both wholesale policies and a full smaller remainder | 3–4 |
| P06, P07, P08 | One outcome per handover, correct totals, free donations and inventory recovery | 3–4 |
| P09, P10 | Trace a lot, block outstanding pickups and reconcile exported totals | 5 |
| P11, P12 | Score both sides, resolve a disputed miss without GPS and correct a restriction | 5 |
| P13 | Live stock, private activity, offline recovery and account isolation | 2–5 |

| Test layer | Required evidence |
| --- | --- |
| Unit | Boundary cases for fractions, rounding, donation zero amounts and local dates |
| Database | Independent PostgreSQL sessions racing reserve, accept, cancel, expire and complete. Record final balances and counts |
| API | Role matrix including wrong vendor, revoked collector, pending organization and personal donation claims. Check operation replay and changed payloads |
| Browser | Four full journeys, interrupted responses, narrow and wide layouts, keyboard and screen reader review |
| Realtime · P13 | Measure 100 changes across ten sessions against the 3-second p95 target. Simulate missing, duplicate and reordered signals, sign-out, revoked membership and context changes. Disconnect Realtime with the API online and verify 30-second polling. Reconnect after a missed withdrawal and verify one current status and one activity entry |
| Rehearsal | Fresh seed, participants unfamiliar with the UI, observed task times, confusion about pickup status, and reconciled demo export |

### Demo deployment and recovery

1. Run CI and rebuild a disposable Supabase environment from migrations and fictional fixtures. Verify Auth redirects, Storage access, Realtime policies and Cron schedules.
2. Back up the demo database. Apply backward-compatible migrations once, deploy NestJS first and test the previous frontend against it. Deploy Next.js after the API smoke tests pass.
3. Check public noindex pages, both sign-in flows, a two-browser reservation and an activity update. Inspect logs for failed operations and stale jobs without recording sensitive fields.
4. If checks fail, stop promotion and restore the previous compatible deployments. Fix schema changes with a reviewed forward migration. Rehearse backup restoration in isolation before relying on it.

Record build revision, environment, scenario, expected and observed results, owner and retest status. Fix failed core journeys and any release blocker from the product requirements before presenting the MVP as working. Passing this checklist covers the simulated website only.

For changes, update the product decision first, then the affected technical rule, data flow, task and screen. Record who approved the change, when and why in the change description.

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · **Implementation plan** · [UI and UX](05-ui-ux.md)

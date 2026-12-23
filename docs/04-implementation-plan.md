# AgriLoop implementation plan

**Deliverable** — A working website for desktop and mobile browsers using synthetic inventory, identities and payments. Native apps are later work. This is a backlog. No task or test below is complete yet.

Follow the [product criteria](01-product-requirements.md), [technical rules](02-technical-requirements.md) and [architecture](03-architecture.md). Use the [screen guide](05-ui-ux.md) from the first milestone. Each milestone ends with a demonstration using persisted data.

## 1. Establish the web project and roles · P01

- [ ] Record the chosen stack. With the proposed stack, create a Next.js TypeScript project in [website/](../website/) and keep migrations, seed and database tests in supabase/. Document local setup and environment variable names without secrets.
- [ ] Configure lint, type checks, unit tests, browser tests and a clean build. Run them on each proposed change.
- [ ] Add session handling, participant and operator views, organization application, approval and suspension. Seed two vendors, two individual buyers, an approved kitchen with a separate collector, a pending organization and an operator.
- [ ] Display the simulation banner globally. Provide a repeatable reset restricted to disposable test data.

**Exit check** — Start from an empty test database, apply migrations and seeds. A pending vendor cannot publish. Approval grants access. Switching accounts clears private data.

## 2. Publish and discover stock · P02, P03

- [ ] Implement lot balances, versioned demo forms, listing drafts, publication and withdrawal. Use separate stream and mode fields from the first migration.
- [ ] Build the public catalog, filters and offer details. Add a fixture for each product scenario and show the correct unit, total, timing and eligibility.
- [ ] Test missing fields, invalid windows, negative inputs, hidden directions, duplicate lot references and zero stock.

**Exit check** — Publish from a vendor browser and locate the new offer in a separate browser without GPS. A different vendor cannot edit it.

## 3. Finish retail pickup · P04, P06, P07, P08

- [ ] Implement operation keys, database locks, immutable terms, personal and organization reservations, reference display and separate vendor verification.
- [ ] Add cancellation, expiry, withdrawal and rejection before connecting the final pickup action. Build history and printable receipt views.
- [ ] Simulate the vendor reporting payment at pickup. Omit commissions and payment controls on donations. Test donation claims as an individual and as an approved organization.

**Exit check** — Complete the retail sale and donation examples. Race 20 reservations for one bundle. Retry a timed-out pickup and confirm a single result.

## 4. Finish wholesale pickup · P05, P06, P07, P08

- [ ] Add bulk request, requested time, capacity and collector details. Show pending, withdrawal, accept and decline actions. Reuse the retail transaction logic when accepting.
- [ ] Add measured weight, rejected amount and reason, price recalculation and a final review before confirmation.
- [ ] Run wholesale donations as an individual collecting personally and as an organization with a nominated collector. Exercise the proposed organization restriction on wholesale sales.

**Exit check** — Run both wholesale examples. Two approvals cannot overbook a lot. A 27 kg collection against a 30 kg hold closes it with 3 kg set aside. Duplicate submission leaves the same receipt.

## 5. Handle incidents and reporting · P08, P09, P10

- [ ] Add a restricted report form, operator queue, lot suspension, participant updates and decision history. Build scheduled expiry and test overdue offers with the job paused.
- [ ] Add date, mode and stream filters and a demo CSV export. Use controlled records with missed, rejected, partial and completed outcomes.
- [ ] Rehearse restoring a test backup. Compare balances, final outcome counts and audit links with the source fixture.

**Exit check** — Suspend a lot during pickup. Exactly one outcome wins and historical receipts remain readable. Compare export totals with a manual calculation.

## 6. Decide whether the demo is ready

| Test layer | Required evidence |
| --- | --- |
| Unit | Boundary cases for fractions, rounding, donation zero amounts and local dates |
| Database | Independent sessions racing reserve, accept, cancel, expire and complete. Record final balances and counts |
| API | Role matrix including wrong vendor, revoked collector, pending organization and personal donation claims. Check operation replay and changed payloads |
| Browser | Four full journeys, interrupted responses, narrow and wide layouts, keyboard and screen reader review |
| Rehearsal | Fresh seed, participants unfamiliar with the UI, observed task times, confusion about pickup status, and reconciled demo export |

Record build revision, environment, scenario, expected and observed results, owner and retest status. Fix failed core journeys and any release blocker from the product requirements before presenting the MVP as working. Passing this checklist covers the simulated website only.

For changes, update the product decision first, then the affected technical rule, data flow, task and screen. Record who approved the change, when and why in the change description.

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · **Implementation plan** · [UI and UX](05-ui-ux.md)

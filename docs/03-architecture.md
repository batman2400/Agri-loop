# AgriLoop architecture

**Proposed design for the synthetic MVP.** Start with a single TypeScript web application using Next.js on Node.js, Supabase Auth and PostgreSQL. This keeps deployment small and puts all inventory decisions in one database. Hosting remains open. See the [technical contract](02-technical-requirements.md) for quantities, timing and failure behavior.

## Runtime boundaries

```mermaid
flowchart LR
  UI[Mobile or desktop browser] -->|Sign in| Auth[Supabase Auth]
  UI -->|HTTPS session| API[Next.js route handlers]
  API -->|Verify identity| Auth
  API -->|Scoped reads and commands| DB[(PostgreSQL)]
  Job[Scheduled expiry task] -->|Close overdue offers| DB
  DB -->|Status and receipts| API
```

The browser renders catalog, organization, pickup and operator views. Route handlers validate input, resolve the authenticated user and return only the fields each view needs. Database functions own multi-record writes. Run expiry on a schedule and check deadlines inside each command so delayed jobs cannot authorize a late pickup. The MVP uses an in-app activity feed. Email, SMS, maps and background message queues can wait.

## Data model

| Records | Relationships and constraints | Product |
| --- | --- | --- |
| profile, organization, membership | Auth user → profile. Membership links a profile to an organization and role. Store approval state separately from role. Operator grants are restricted | P01 |
| category_policy, lot, listing | Lot belongs to supplier and owns all four balances. Unique supplier and external lot reference. One listing per lot for MVP. Store stream, mode, unit, terms, policy version and window. Separate private directions from public fields | P02, P03 |
| bulk_request | Many per listing. Store requesting user, optional acting organization, collector, grams, slot, capacity confirmation and decision reason | P05 |
| reservation | Belongs to listing and individual or organization. Optional unique request ID for bulk. Store collector, held quantity, terms snapshot, deadline and protected reference | P04, P05 |
| outcome, payment_report | One outcome per reservation. Store measured amount, difference, reason, vendor actor and time. Optional sale report links to outcome. Render receipt from snapshot and outcome | P06, P07 |
| operation, activity, audit_event | Unique operation per actor, action and key with input fingerprint and result ID. Participant status events and restricted audit events commit with the change | P08 |
| incident, incident_action | Link report to lot and optional reservation. Record operator actions separately. Reporting view joins final outcomes with snapshots once | P09, P10 |

Use database checks for nonnegative balances and conservation, valid mode and price pairs, and valid time intervals. Index open listings by area and end, requests by supplier listing and status, reservations by collector and deadline, and outcomes by completion time. Do not reuse an existing lot as new supply when editing a draft.

## State transitions

| Object | Allowed paths |
| --- | --- |
| Organization | Pending → approved or declined. Approved → suspended. Reapproval requires operator review |
| Listing | Draft → active → exhausted when all stock is held or consumed. Eligible cancellation can reopen exhausted stock. Active or exhausted → expired, suspended or withdrawn |
| Bulk request | Pending → accepted, declined, withdrawn or expired. Acceptance inserts the linked reservation in the same commit |
| Reservation | Reserved → collected, partially collected, rejected, cancelled, vendor cancelled, no-show or blocked. Each final state ends the hold |
| Incident | Open → under review → resolved. Resolution never reopens blocked stock automatically |

Exhausted hides the offer from discovery while existing pickups remain valid. On vendor withdrawal, close pending requests with a reason and vendor-cancel outstanding reservations. On an incident hold, block affected reservations and close pending requests. Suspending a recipient revokes collection authority and cancels its outstanding holds under the cancellation rule.

## API sketch

All routes below are relative to /api. Use GET for reads and POST for commands. Mutations carry an Idempotency-Key header. A read after a timeout returns the current persisted state. Keep the JSON contract independent of browser navigation so a future mobile client can reuse it. Only the responsive website ships in this release.

| Route | Caller and result |
| --- | --- |
| GET /offers, GET /offers/{id} | Public filtered cards and offer details |
| POST /organizations, POST /organizations/{id}/review | Applicant submits profile. Operator approves, declines or suspends |
| POST /listings, POST /listings/{id}/publish or /withdraw | Supplier staff save a draft, publish or withdraw their own listing |
| POST /listings/{id}/reserve | Eligible retail buyer receives a confirmed reservation |
| POST /listings/{id}/requests, POST /requests/{id}/decision or /withdraw | Eligible individual or organization requests or withdraws. Supplier accepts or declines |
| GET /activity, GET /reservations/{id}, POST /reservations/{id}/cancel | Participant reads status, instructions or receipt and cancels an open hold |
| POST /pickups/check, POST /pickups/complete | Supplier checks reference, then submits reference, agreed quantity, discrepancy and sale report if applicable |
| POST /incidents, POST /incidents/{id}/actions, GET /reports/transfers | Participant reports an issue. Operator takes action or exports demo records |

Return a stable error code with a safe message. Use 401 for missing identity, 403 for insufficient role, 404 for inaccessible private records, 409 for changed stock or state, and 422 for invalid inputs. Provide fresh availability where the caller may see it.

## One transaction per stock change

1. Verify session and role. Start a database transaction, claim the operation key and handle authorized replays.
2. Lock relevant organization and membership rows, then lot, listing, request and reservation in a consistent order. Sort multiple IDs within each group. Recheck permissions, state, time and amounts after locks.
3. Move balances, write state, final outcome if applicable, audit and participant events. Save the result ID and commit together. Roll back the whole command on failure.
4. Return the saved result. If a response is lost, retry the same operation. A second pickup with a different key returns the existing final status without moving stock.

Use PostgreSQL read committed isolation with explicit row locks for these commands. Use the same lock order in expiry and operator actions. The initial pickup check is advisory. Completion repeats every check under lock.

## Access and deployment

- Use caller-scoped access with row-level policies for private reads. Expose public catalog fields through a dedicated projection. Deny direct client writes to balances, roles, outcomes and audit tables.
- Restrict privileged database routines to the necessary actions, derive identity from the verified session and check ownership inside the routine. Keep scheduled-job credentials on the server.
- Show the reference only to the assigned collector. Use an opaque random reference with a protected lookup value and restricted recoverable display copy. Limit attempts and expire it with the reservation. The vendor sees the matched record after validation.
- Maintain local and demo environments with versioned migrations and deterministic seeds. Run migrations on a fresh database and exercise role policies with ordinary sessions. No production connection is required.

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · **Architecture** · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

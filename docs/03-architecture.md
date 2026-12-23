# AgriLoop architecture

**Owner decision — separate frontend and modular backend.** Build a responsive web frontend and a separately deployable REST API. The backend is a modular monolith. Its modules ship together and share one transactional database. This gives the simulated MVP a small deployment footprint and a common API for future commercial clients. Launch readiness is a separate decision.

Deploy two independent TypeScript projects on Vercel, one for the Next.js website and one for the NestJS REST API on Node.js. Supabase provides managed PostgreSQL, Auth, Storage and Realtime. NestJS uses Prisma with selective raw SQL. The MVP supports email and password plus Google sign-in. Phone authentication is deferred. Hosting plans and budget remain open. See the [technical contract](02-technical-requirements.md) for quantities, timing and failure behavior.

## Runtime boundaries

```mermaid
flowchart LR
  UI[Next.js frontend on Vercel] -->|Sign in| Auth[Supabase Auth]
  UI -->|HTTPS REST| API[NestJS REST API on Vercel]
  API -->|Verify access token| Auth
  API -->|Prisma and parameterized SQL| DB[(Supabase PostgreSQL)]
  API -->|Authorized file operations| Storage[Supabase Storage]
  Job[Supabase Cron] -->|Run expiry function| DB
  DB -->|Status and receipts| API
  DB -->|Committed changes| RT[Supabase Realtime]
  RT -->|Refresh signal| UI
```

The browser renders catalog, organization, pickup and operator views. NestJS guards check identity and route permissions. Controllers validate incoming requests and return only the fields each view needs. Application services coordinate business rules across modules. The transaction design uses PostgreSQL functions for atomic multi-record writes. Those functions recheck permissions, deadlines and stock under lock. Use Supabase Cron to call an idempotent PostgreSQL expiry function in bounded batches. Check deadlines inside each command so delayed jobs cannot authorize a late pickup. The MVP uses an in-app activity feed. Email and SMS activity notifications, maps and background message queues can wait.

## Live availability and notifications · P13

Use [Supabase Realtime Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) on two small application tables. Publish only these tables for this feature. Clients subscribe to inserts and updates. Keep rows stable and increment revisions instead of broadcasting deletes.

| Table | Readers and payload | Refresh through NestJS |
| --- | --- | --- |
| catalog_revision | Anonymous and signed-in readers see a public area key and revision only | Active catalog, vendor and offer views for that area |
| inbox_revision | A signed-in user sees only their own Auth ID and revision | Activity, requests, reservations and authorized operator or vendor queues |

Use row-level SELECT policies for each audience. Deny client writes. No listing rows, references, GPS data or complaint text go through Realtime. Write durable activity and increment affected revisions in the same database transaction as the business change, including Cron changes. Update multiple revision rows in stable key order. Network delivery happens independently of the commit.

Follow the [technical refresh rules](02-technical-requirements.md) for reconnects and polling. Reauthorize every private API read. Tear down subscriptions and clear private state on logout or context changes. Reconnect using the current session. Never replay a business command because an update was missed.

## Public web routes · P03

Next.js renders /marketplace, /vendors/{id} and /offers/{id} from public REST responses. Link vendor pages to their active offers and offers back to the vendor. Use only public fields in HTML, metadata and caches. Keep private sessions out of shared caches. Refresh stock and eligibility through the API before commitment. Search snippets can outlive an offer, so handle stale links explicitly.

## NestJS backend modules

| Module | Responsibility |
| --- | --- |
| Accounts and organizations | Resolve identities, memberships, approval and acting roles |
| Listings and inventory | Publish offers and maintain lot balances for sales and donations |
| Reservations and pickup | Coordinate requests, confirmation, cancellation, expiry, handover and receipts |
| Incidents and reliability | Review disputes, calculate scores and enforce restrictions |
| Activity and reporting | Present participant updates and operator exports |

Modules call each other in process. For example, accepting a wholesale request checks account authority and restrictions, moves stock, creates a reservation and records activity in one database transaction. Scheduled expiry uses the same database lock order, stock rules and audit trail as interactive commands. The frontend never performs these writes directly.

## Data model

| Records | Relationships and constraints | Product |
| --- | --- | --- |
| profile, organization, membership | Unique Supabase Auth user ID → application profile. Each active membership grants one predefined role in that organization (Owner, Manager, Staff or Collector). Store approval state separately from role. Operator grants are restricted | P01 |
| vendor_profile | A vendor has exactly one owner, either a personal profile or an organization. Enforce this with a database check and unique owner references. Store public display fields separately from private account details. Personal vendors use their existing login | P01, P02 |
| vendor_application | Private submission linked to a personal vendor profile or vendor organization. Store applicant, type, basic fields, optional private photo references and submission time. No NIC fields. Keep public display data separate | P01 |
| vendor_review | Link the manual operator decision, reviewer, time and reason to the submission. Update the relevant personal verification or vendor organization status in the same transaction. Keep review history separate from login and reliability restrictions | P01, P02 |
| category_policy, lot, listing | Lot belongs to a vendor profile and owns all four balances. Unique supplier and external lot reference. One listing per lot for MVP. Store stream, mode, wholesale confirmation policy (instant or manual), unit, terms, policy version and window. Separate private directions from public fields | P02, P03 |
| bulk_request | Many per listing. Store requesting user, optional acting organization, collector, grams, slot, capacity confirmation and decision reason | P05 |
| reservation | Belongs to listing and individual or organization. Require one unique request ID for wholesale and none for retail. Store collector, held quantity, terms snapshot, deadline and protected reference | P04, P05 |
| outcome, payment_report | One outcome per reservation. Store measured amount, difference, reason, vendor actor and time. Optional sale report links to outcome. Render receipt from snapshot and outcome | P06, P07 |
| operation, activity, audit_event | Unique operation per actor, acting context, action and key with input fingerprint and result ID. Participant status events and restricted audit events commit with the change | P08 |
| incident, incident_action | Link report to lot and optional reservation. Record operator actions separately. Reporting view joins final outcomes with snapshots once | P09, P10 |

Use database checks for nonnegative balances and conservation, valid mode and price pairs, and valid time intervals. Index open listings by area and end, requests by supplier listing and status, reservations by collector and deadline, and outcomes by completion time. Do not reuse an existing lot as new supply when editing a draft.

### Reliability model · P11

Track one reliability record per reservation and side, linked to the acting customer account or organization and the responsible vendor profile. Keep personal and organization vendor records separate even when the same person manages both. Store the assessed outcome, review status and policy version. Derive scores from [eligible records in the 90-day demo window](01-product-requirements.md#configurable-demo-defaults). Show the other party "New Member" until five eligible transactions in 90 days, then show the reliability percentage. Keep the reason and evidence private.

Use a shared versioned policy for both roles. Serialize decisions per account and role, count confirmed violations in the rolling 30-day window and record the triggering reservation, count, score inputs and resulting warning, suspension or review. Persist the extra warning with its grant time, eligible transaction count and unrounded score inputs. Under the same lock, enforce one grant per rolling 30 days at the third violation for either role with at least 20 eligible transactions and reliability of 95% or higher. Shift suspension tiers by one while the grant is in the window. Replaying a decision must never extend a suspension or duplicate a warning. Route continued abuse to an operator even if earlier violations have aged out during a 30-day suspension.

Store temporary restrictions by account, role, start, end and reason separately from organization approval. Check both parties under lock before a new commitment. A restriction alone moves no stock. Use incident review to correct attribution, recalculate the score and reassess any related restriction in one audited transaction.

### Arrival and dispute review · P12

Link optional arrival evidence to the reservation and assigned collector. Demo fields are server time, source (simulated or device) and coarse proximity result. Use a fictional pickup point visible only to the confirmed collector for the comparison. Treat the result as an unverified signal. Never require location access.

Store independent structured statements by reservation and side. Keep private notes separate. Agreement on responsibility or an operator decision can resolve attribution. Escalate missing replies 48 hours after the missed pickup through a scheduled check. Keep the case unresolved until reviewed. On conflict, open one linked incident for review. Lock the case before updating reliability. No check-in, statement or review changes inventory, payment or collection records.

## State transitions

| Object | Allowed paths |
| --- | --- |
| Organization | Pending → approved or declined. Approved → suspended. Reapproval requires operator review |
| Personal vendor verification | Unverified → pending → verified or declined. Only verified personal vendors can publish wholesale. Pending and declined applicants retain basic retail access subject to normal restrictions |
| Listing | Draft → active → exhausted when all stock is held or consumed. Eligible cancellation can reopen exhausted stock. Active or exhausted → expired, suspended or withdrawn |
| Bulk request | Manual requests start pending → accepted, declined, withdrawn, expired or closed by vendor withdrawal or incident. Instant requests start accepted without a pending step. Both paths create the linked reservation and hold stock in the acceptance transaction |
| Reservation | Reserved → collected, partially collected, rejected, cancelled, vendor cancelled, no-show or blocked. Each final state ends the hold |
| Incident | Open → under review → resolved. Resolution never reopens blocked stock automatically |

Exhausted hides the offer from discovery while existing pickups remain valid. On vendor withdrawal, close pending requests with a reason and vendor-cancel outstanding reservations. On an incident hold, block affected reservations and close pending requests. Suspending a recipient revokes collection authority and cancels its outstanding holds under the cancellation rule.

## REST contract

All routes below are relative to /api/v1 on the backend. Configure the API base URL per environment. Use GET for reads and POST for commands. Mutations carry an Idempotency-Key header. A read after a timeout returns the current persisted state. Keep the JSON contract independent of browser navigation so a future mobile client can reuse it. Only the responsive website ships in this release.

| Route | Caller and result |
| --- | --- |
| GET /me | Profile, authorized contexts, memberships and current restrictions |
| GET /reviews, GET /incidents | Operator queues for applications and unresolved cases |
| GET /vendors/{id} | Public profile of an eligible personal or organization vendor and links to available offers. Exclude contacts and pickup directions |
| GET /offers, GET /offers/{id} | Public filtered cards and offer details |
| POST /vendors | Set up personal selling or donating under the signed-in profile, or create a vendor profile for an authorized organization. |
| POST /vendors/{id}/verification, POST /vendors/{id}/verification/review | Personal owner requests verification. An operator manually approves or declines the fictional application with a reason |
| POST /organizations, POST /organizations/{id}/review | Applicant submits profile. Operator approves, declines or suspends |
| POST /organizations/{id}/members, POST /organizations/{id}/members/{memberId}/role or /remove | Check actor and target roles against the organization policy. Audit membership changes |
| POST /organizations/{id}/transfer | Owner transfers ownership to an active member in one audited transaction |
| GET /organizations/{id}/financials | Owner or Manager views simulated financial results for this organization only |
| POST /listings, POST /listings/{id}/publish or /withdraw | Check the selected vendor under lock before publication. Enforce the three-active-listing cap for basic personal vendors and require verification or organization approval for wholesale sales and donations |
| POST /listings/{id}/reserve | Eligible retail buyer receives a confirmed reservation |
| POST /listings/{id}/requests, POST /requests/{id}/decision or /withdraw | Any signed-in individual or approved organization can request a sale or donation at or above the minimum or for the full smaller remainder. Server reads the locked listing policy. Instant returns a confirmed reservation, manual returns a pending request. Only pending manual requests allow supplier decisions or requester withdrawal |
| GET /operations/{action}/{key} | Look up the operation for the signed-in actor in the same context. Return the authorized result and current resource state. If no commit is visible, retry only with the original key and payload |
| GET /requests, GET /requests/{id}, GET /reservations | Authorized lists and detail for requests, vendor inbox and pickup history |
| GET /listings, POST /listings/{id}/draft | List owned offers and update editable draft fields |
| POST /reservations/{id}/collector | Owner or Manager assigns an active replacement before completion. Invalidate the old reference atomically and notify participants |
| GET /activity, GET /reservations/{id}, POST /reservations/{id}/cancel | Participant reads status, instructions or receipt. Personal requester or organization Owner or Manager can cancel before close. Page activity by cursor and order by event time then ID |
| POST /pickups/check, POST /pickups/complete | Supplier checks reference, then submits reference, actual quantity, measurement basis, discrepancy and sale report if applicable |
| POST /reservations/{id}/check-in, POST /reservations/{id}/statements | Assigned collector optionally records arrival. Customer and vendor submit separate accounts of a missed pickup. Operators resolve conflicts through incident actions |
| POST /incidents, POST /incidents/{id}/actions, GET /reports/transfers | Participant reports an issue. Operator takes action or exports demo records |

Include vendor scores in offer details and customer scores in vendor request and reservation views. Return active restriction details only to the affected account and authorized operators. Use the incident routes for disputes.

Return a stable error code with a safe message. Use 401 for missing identity, 403 for insufficient role, 404 for inaccessible private records, 409 for changed stock or state, and 422 for invalid inputs. Provide fresh availability where the caller may see it.

## Database access in NestJS

Use Prisma Client for profiles, memberships, listing drafts and ordinary queries. Keep parameterized SQL in backend data access methods for locking, stock commands and reports that benefit from SQL. Use one Prisma Migrate history for the application schema and custom SQL, including PostgreSQL functions and constraints. Review generated migrations before applying them.

## One transaction per stock change

1. Verify session and role. Start a Prisma transaction and pass its transaction client to every participating method, including raw SQL calls. Claim the operation key and handle authorized replays.
2. Lock relevant profile, organization, membership and vendor profile rows, then lot, listing, request and reservation in a consistent order. Sort multiple IDs within each group. Recheck permissions, state, time and amounts after locks. For wholesale submission and manual acceptance, derive the effective minimum from the smaller of the published minimum and current available grams. Reject zero stock. Return 409 on stale quantities with fresh availability and the effective minimum. Keep the published minimum unchanged.
3. Move balances, write state, final outcome if applicable, audit and participant events. Save the result ID and commit together. Roll back the whole command on failure.
4. Return the saved result. If a response is lost, retry the same operation. A second pickup with a different key returns the existing final status without moving stock.

Use PostgreSQL read committed isolation with explicit row locks for these commands. Use the same lock order in expiry and operator actions. For scheduled expiry, run the same stock transition inside the database using the scheduled role and an idempotent state check. No Prisma client is needed for Cron. The initial pickup check is advisory. Completion repeats every check under lock.

## Access and deployment

Use Next.js App Router in website/ and NestJS in backend/. Publish the versioned OpenAPI contract from NestJS. Validate request bodies and reject unknown fields. Pin the same supported Node.js LTS major for both builds and commit npm lockfiles. Keep business data out of shared response caches except public catalog metadata.

- Configure separate Vercel project roots, builds and environment variables. Point each web deployment at its matching API. Restrict browser access to approved origins. Never put database credentials in the web project.
- Use a pooled Supabase connection for the serverless API and a separate migration connection. Verify Prisma driver compatibility with the selected pooling mode. Run Supabase Cron every minute for expiry and overdue reviews. Use batches of 100, retry overdue items on the next run and enforce deadlines inside each database command.

- Next.js uses Supabase Auth for email registration, verification, password sign-in, recovery and Google OAuth. Configure allowed callback URLs for each environment. Keep Google client secrets and passwords out of the application database. NestJS verifies the access token, maps its subject to a profile and checks current memberships and suspensions. Keep organization roles in application data.
- Keep business data behind NestJS. Use separate migration and runtime roles. The runtime role must respect row-level security. Set verified caller context locally within each transaction that needs it, including private reads. Never rely on pooled connections carrying browser identity. Expose public catalog fields through a dedicated projection. Deny direct client writes to balances, roles, outcomes and audit tables.
- Keep provider-managed Auth and Storage schemas outside Prisma migrations. Store file references and ownership in application tables. Default uploads to private storage. Authorize private downloads in NestJS and use short-lived signed URLs. Keep elevated credentials out of the frontend.
- Restrict privileged database routines to the necessary actions, derive identity from the verified session and check ownership inside the routine. Keep scheduled-job credentials on the server.
- Show the reference only to the assigned collector. Use an opaque random reference with a protected lookup value and restricted recoverable display copy. Limit attempts and expire it with the reservation. The vendor sees the matched record after validation.
- Maintain local and demo environments with versioned migrations and deterministic seeds. Run migrations on a fresh database and exercise role policies with ordinary sessions. No production connection is required.

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · **Architecture** · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

# AgriLoop technical requirements

**MVP technical contract.** Product IDs refer to the [acceptance criteria](01-product-requirements.md). Use Supabase PostgreSQL for application data, Supabase Auth for identities and Supabase Storage for files. Verify these behaviors against a dedicated PostgreSQL test database with synthetic records. Use a test inbox for verification and recovery emails. No SMS, external payment or food transfer is needed.

## Application boundary

Use TypeScript for both applications. Build and deploy the responsive Next.js website and the NestJS REST API as independent Vercel projects. Keep durable state, including operation keys and inventory holds, in Supabase PostgreSQL so retries can reach any API instance. The website submits business actions through the backend REST API. The backend verifies identity and permissions, enforces business rules and owns database access for domain records. Test the same rules through direct API calls and the website. Keep API responses compatible with the deployed client during upgrades.

## Authentication · P01

Support verified email and password accounts, password reset and Google sign-in through Supabase Auth. Defer phone authentication. Both methods must produce a session accepted by the same NestJS authorization checks. Use the verified Supabase user ID to resolve the profile. Sign-in alone grants no organization privileges. Return users to a validated internal destination after authentication without automatically submitting a reservation.

## Personal and organization permissions · P01, P02

A personal vendor acts through their own profile. No organization membership is required to sell or donate personally. For organization actions, check current membership, organization status and the permission for that action. A role in one organization grants no rights over another. Record both the signed-in actor and the vendor responsible for each offer. Recheck the owning vendor on edits, request decisions, file access and handover. Never transfer ownership when a user switches context.

Apply the [organization role matrix](01-product-requirements.md#organization-roles) in NestJS on each request. Only the assigned collector can retrieve a pickup reference, regardless of rank. Limit financial reports to the acting organization. Platform exports remain operator-only. Employee management defaults — Managers administer Staff and Collectors only. Owners manage Managers. Transfer ownership through a separate owner-only transaction.

### Vendor applications · P01

Use the [vendor application fields](01-product-requirements.md#vendor-verification-for-the-mvp) for personal wholesale and vendor organization reviews. Resolve verified email from Supabase Auth. Validate required fields by applicant type on the server. A contact number requires no OTP. Accept only the defined fields and exclude NIC numbers and identity document uploads. Supporting photos are optional and private.

Submission creates a pending application. Only an operator independent of the application may approve or decline after manual review. Record the decision, reviewer, time and reason. Expose application details only to the submitting applicant and authorized reviewers. Exclude them from public profiles, logs and transfer exports.

### Publishing checks

At publication, NestJS checks the acting vendor and the database transaction locks the vendor profile before rechecking status and the active listing count. An email-verified personal vendor without operator verification can publish up to three active retail listings across sales and donations. Require current personal vendor verification for wholesale publication in either mode. For organizations require approval and publishing permission. For the demo, verified individuals and approved organizations each have a ten-listing cap. Count active listings and exhausted listings with holds until the window closes. Exclude drafts and terminal listings.

Allow wholesale drafts before verification. Reject unauthorized publication with 403 and retain the draft. Return 409 if a concurrent publication fills the last permitted slot. Keep these checks separate from buyer eligibility and the vendor decision on a manual wholesale request.

## Public search visibility · P03

Serve meaningful HTML and ordinary links without requiring sign-in or client JavaScript on the marketplace, public vendor profiles and active listing pages. Give each a stable URL, descriptive title and canonical URL. Include eligible live pages in the XML sitemap. Omit filter combinations and private routes. Require authentication for private data.

Default demo and preview pages to noindex and omit their URLs from public sitemaps. Enable indexing only for approved live content. Remove unavailable listings from the sitemap, prevent new reservations and show visitors current availability or nearby alternatives. Test search eligibility separately from actual Google indexing.

## Inputs and boundaries

| Product | Rule | Reject or handle |
| --- | --- | --- |
| P01 | Verify the Supabase Auth access token in NestJS for each private action. Resolve user, role, resource owner and any acting organization and membership server-side | Ignore roles supplied by the browser. Recheck suspended actors on every write |
| P02 | One listing per physical demo lot. Require a unique supplier and lot reference, positive supply, category form version, description, pickup area, private directions, start, end and eligibility cutoff | Require start < end ≤ cutoff. Require 0 < bulk minimum ≤ offered stock, loading notes and an explicit confirmation policy (instant or manual) for wholesale sales and donations. Freeze published terms. Withdraw to close the lot. Never republish its inventory under a new reference |
| P03 | Public list returns active, eligible stock by area, stream and mode in pages of 20 ordered by earliest end then ID | Hide private contacts, exact directions and exhausted offers. Return updated availability on conflicts |
| P04 | Retail uses whole bundles. Reserve immediately in a single transaction | Reject fractions, zero, negatives and excess quantities |
| P05 | Wholesale input uses kg with up to three decimal places. Store integer grams. Requested arrival must fall within the window. Require capacity acknowledgment and an active collector. Individuals collect their own reservations. Approved organizations nominate a member. For sales, allow any signed-in buyer meeting the quantity rule. Require organization approval only when acting for an organization | For sales and donations, require 0 < requested ≤ available and requested ≥ min(published minimum, available) in grams. Check quantity and eligibility at submission. Instant reservations hold stock in the same transaction. Manual requests hold nothing until acceptance repeats all checks. If a cancellation restores stock, the original minimum applies again once available stock reaches it. Reject stale approvals with updated availability and require a fresh valid request. Never resize a request automatically |
| P06 | Validate the assigned vendor, active collector authority, pickup reference, reservation and time online. Retail is all or rejected. Bulk accepts zero through reserved weight with measurement basis and discrepancy reason | Zero means rejected. Partial bulk closes the reservation. Preserve rejected balance outside available stock |
| P07 | Store LKR in integer minor units. Sale rate must be positive per bundle or kg. Snapshot terms at reservation. For bulk, round rate × grams ÷ 1,000 once to nearest minor unit, halves up | Donation rate, amount and fee must equal zero. Omit payment records for donations. Display sales as simulated vendor reports |
| P08 | Use database time in UTC. Display local dates and times in Asia/Colombo. Pickup includes start and excludes end. Reserve until end while eligible | Check time even if the expiry job is delayed. At end, expire pending requests and close uncollected confirmed reservations as no-shows |
| P09 | Restrict incident narrative to the reporter and operators. Audit actor, action, resource, timestamp and reason. Block affected supply on withdrawal or suspension | Keep prior transfers intact. Surface changes in the participant history without exposing complaint details |
| P10 | Filter exports by completion time using inclusive start and exclusive end. Group by stream, mode and unit. Use a single row per finalized reservation | Exclude pending, rejected, cancelled and missed pickups from completed totals. Exclude personal data and mark all exports as demo |
| P11 | Derive separate customer and vendor scores from eligible pickup records. Show "New Member" below five eligible transactions in 90 days. From five onward show the percentage. Use the same rolling 30-day schedule for both roles | Record a missed pickup without assigning blame. Count each reservation once per side. Recompute after corrections. Never expose complaint details with scores |
| P12 | Accept independent accounts from the customer and vendor for a missed pickup. Allow the assigned collector to initiate a one-time optional GPS check-in during the confirmed pickup window. Check-in never completes a pickup | Skip, denial, timeout or unavailable location must leave pickup and reporting usable. GPS alone cannot establish fault. Route conflicting accounts to operator review. Exclude unresolved cases from penalties and score calculations |
| P13 | Supabase Realtime signals stock and activity changes. Re-read affected views from NestJS and use the persisted server response for status, quantity and permission checks | Handle delayed, missing, duplicate and out-of-order messages. No event alone confirms a pickup or changes stock |

### Live update contract · P13

Subscribe first and refresh immediately after joining, reconnecting or returning to the tab. Combine rapid signals into one refresh per view. Ignore older responses and discard responses from a previous account or organization. Refresh active views at least once per minute while connected to recover silently missed signals. Merge activity by immutable event ID. On disconnect, poll visible views every 30 seconds while online and offer manual refresh. If offline, label stale data and disable commitments and handover. Retry connection with backoff up to 30 seconds. Restore live mode after a successful refresh.

On staging with ten sessions, target p95 of 3 seconds or less from commit to visible update across 100 connected changes. Count missed events separately. A failed live connection must never reverse a committed transaction.

### Dispute and penalty rules · P11, P12

**Discovery location.** Only “Use my location” initiates a one-time browser lookup for browsing. Match locally against bundled demo area boundaries, discard coordinates and ask the visitor to confirm the suggested area. Send only the selected area to the catalog. On denial, timeout or no match, keep manual selection available. Never reuse discovery location as arrival evidence.

**Demo arrival privacy controls.** Use simulated location fixtures for fictional pickup sites. For arrival, request browser location only on an explicit check-in action if testing device GPS. Compare locally and send only a coarse proximity result. Keep raw coordinates out of storage, logs and reports. Restrict evidence to the submitting party and reviewing operators.

**P11 enforcement.** Use the [demo scoring rules](01-product-requirements.md#configurable-demo-defaults). For each side, divide eligible pickups without a confirmed violation by all eligible pickups in the rolling 90 days. Evaluate both windows in UTC, excluding the lower bound and including the current decision. An empty sample has no percentage. Count only confirmed violations against the responsible party. The first two trigger a warning and final warning respectively. The third, fourth and fifth trigger base suspensions of 3, 7 and 30 days respectively. Refer continued abuse for operator review. Apply each decision once, even before a score is visible. Use database time and an explicit end time. At the third violation, grant an extra warning instead of suspension if the account has at least 20 eligible transactions, reliability of at least 95% and no extra warning in the rolling 30 days. Evaluate the unrounded score including the current decision. While the extra warning counts in the window, subtract one from the violation count for suspension tiers only. Keep the full count for display. Expiry of a warning alone never triggers a penalty.

**Suspension scope.** Keep temporary restrictions separate from operator safety suspensions. Check the affected role on new commitments, including instant reservations and manual acceptance. Preserve existing confirmed pickups unless separately blocked. End restrictions at the recorded deadline even if a job is delayed. Keep history and dispute access available. Hide restricted vendors from new orders while preserving existing pickup details. If an assigned collector loses membership, revoke reference access immediately. Allow an Owner or Manager to assign another active member and rotate the reference before pickup.

## Database access

Use Prisma Client in NestJS for routine reads and writes. Use parameterized raw SQL selectively for database functions, explicit locks and complex reporting. Bind input values separately from SQL text. Apply the same authorization rules to both paths. All Prisma and SQL operations for a stock change must use the same transaction and roll back together on failure.

## File access

NestJS authorizes file operations against the acting user and associated record. Keep private files in private Supabase Storage buckets. Only explicitly public assets may use public URLs. Use fictional files in the demo. Test unauthorized access independently of the website.

## Inventory contract

For each lot maintain **offered = available + held + collected + set aside** in one base unit. All balances are nonnegative. Each transaction moves quantity between buckets exactly once.

| Event | Movement |
| --- | --- |
| Publish | Offered quantity starts available |
| Pending request, decline or pending withdrawal | None |
| Reserve retail, confirm instant wholesale or accept manual wholesale | Available → held |
| Valid cancellation before close | Held → available for eligible active or exhausted listings and reopen if necessary. Otherwise set aside |
| Handover | Held → collected for actual quantity and set aside for any difference |
| Lot expiry, withdrawal or safety suspension | Remaining available and affected holds → set aside. No automatic republication |

For 80 kg offered and 30 kg accepted, the held balance is 30 kg. Collecting 27 kg leaves 50 available, zero held, 27 collected and 3 set aside. This is a regression fixture for both modes.

## Reliability and usability checks

- **Retries.** Require a client-generated operation ID for every mutation. Reuse it on timeout. The same actor, acting context, action, key and input return the original result after authorization. Changed input with the same key returns a conflict. Distinct keys cannot finalize a reservation twice.
- **Consistency.** Run 20 concurrent attempts against the last bundle. Exactly one succeeds. Race instant wholesale reservations, manual approvals, cancellation and redemption in separate connections. Assert balances and final records after each run.
- **Connectivity.** Disable reservation, approval and handover offline. On an uncertain response, fetch status before allowing another action. An unavailable notification channel cannot roll back a pickup.
- **Performance targets.** On a warmed staging build with 1,000 synthetic listings and 10 concurrent sessions, target p95 below 1 second for list and reservation API responses over 100 calls each. Record environment, latency and failures alongside results.
- **Accessibility.** Test the four journeys at 320 CSS pixels, 200% text size, keyboard only and with a screen reader. Include text expansion and network interruption. See [screen checks](05-ui-ux.md).
- **Data isolation.** Use a dedicated demo database, fictional identities and a persistent simulation label. Restrict exports to operators. Keep credentials, pickup secrets and private directions out of logs. Restore a test backup and reconcile balances before claiming recoverability.

---

[Product requirements](01-product-requirements.md) · **Technical requirements** · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

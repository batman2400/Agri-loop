# AgriLoop product requirements

**Reviewed MVP requirements · 23 December 2026**

Use this file to decide what belongs in the release. The [project handover](../archive/research/AgriLoop_AI_Context.md) contains the research background and earlier proposals. The project is at concept stage. The owner intends to launch a commercial platform in the longer term. The first milestone remains a simulated web MVP. A live launch requires a separate readiness review.

## What the first build should prove

A vendor with surplus near closing time can publish an offer. Someone who can collect it can understand the terms, secure a quantity and leave with an accurate receipt. A kitchen requesting a large lot needs to know when it can send a vehicle. A shopper taking the last bundle needs immediate certainty.

The [project overview](../README.md) confirms retail and wholesale from the start, discounted sales and free food donations, self-collection and a business with a free donation channel. No delivery service is planned.

### Owner decisions for this build

The [locked app flow](06-app-flow.md) starts with a dedicated mission and how-it-works homepage. Food rescue leads the message. Use a premium agricultural look with food photography. One marketplace switches between Retail and Wholesale, with free donations alongside sales and a Free filter in each. Offer manual area selection and optional “Use my location”. A permanent “Sell or Donate” entry opens the vendor dashboard on the same website. Reserve one listing at a time without a cart.

On 23 December 2026 the owner selected a working end-to-end web MVP with simulated food and payments. Individuals and approved organizations may claim free donations. Sales simulate paying the vendor at pickup with no platform commission. A separate mobile app is deferred. These decisions update the open questions in the earlier handover.

Any signed-in user can request a wholesale purchase at or above the listing minimum or take the entire remainder when less is available. No business registration is required.

At publication, vendors can offer instant reservations or review requests individually. This applies to wholesale sales and donations.

For wholesale sales and donations, keep the listing visible while eligible stock remains. If available stock falls below the minimum, allow only the full remainder under the existing confirmation policy. For example, with a 20 kg minimum and 10 kg left, allow 10 kg and reject 5 kg.

Both customers and vendors have reliability scores and can receive temporary suspensions. Customers can see vendor reliability and vendors can see customer reliability.

Disputed pickups use mutual confirmation, optional GPS arrival check-in and administrator review. GPS is supporting evidence only. Skipping it has no effect on access or reliability.

The website uses Next.js and TypeScript. At commercial launch, people should be able to discover the marketplace, public vendor profiles and active food listings through Google. Build these pages in the MVP but keep fictional inventory out of search results.

For the MVP, the owner chose email and password with email verification and password reset, plus Google sign-in. Phone authentication is deferred. Browsing remains public.

One personal account supports different permissions in each organization. Individuals may sell or donate from their personal account without creating an organization or registering a business. Personal vendors need operator verification before publishing any wholesale sale or donation. This rule does not affect wholesale buying or requesting donations.

The owner selected Supabase Realtime for live availability and in-app activity. The defaults below apply to the simulated MVP. Review them before a commercial launch.

| Decision | First build | Why |
| --- | --- | --- |
| Release | Responsive desktop and mobile browser MVP using fictional accounts, food and money | Test competing reservations and handovers across devices |
| Access | Anyone can browse. Individuals and approved organizations can reserve retail offers and request wholesale offers for both sales and donations | Exercise authorization without collecting hardship evidence |
| Allocation | First successful eligible retail reservation wins. Wholesale vendors choose instant reservation or manual approval per listing. Manual requests are accepted in full or declined with a reason | A request alone never justifies sending a vehicle |
| Sales | Simulate payment directly to vendor at pickup in LKR. No commission calculation | Test variable totals without moving funds |
| Language and area | English first, sample Colombo-area locations, manual area selection | Browse without GPS and plan for Sinhala and Tamil |

## Organization roles

The owner selected four predefined roles for the MVP. Permissions apply only within the active organization and its approved vendor or recipient activities. Platform operators are separate. No custom roles.

| Permission | Owner | Manager | Staff | Collector |
| --- | --- | --- | --- | --- |
| Manage organization settings or transfer ownership | Yes | No | No | No |
| Manage employees | Yes | Yes | No | No |
| Edit drafts, publish offers and verify customer pickups | Yes | Yes | Yes | No |
| Decide manual wholesale requests | Yes | Yes | No | No |
| Reserve or request food for the organization and nominate a collector | Yes | Yes | No | No |
| Collect when assigned | Yes | Yes | Yes | Yes |
| View organization financial reports | Yes | Yes | No | No |

## Vendor publishing tiers

| Vendor | Retail sales and donations | Wholesale sales and donations | Active listing limit |
| --- | --- | --- | --- |
| Individual with verified email, pending or without vendor verification | Yes | No | 3 total |
| Verified individual | Yes | Yes | 10 total (demo default) |
| Approved vendor organization with authorized staff | Yes | Yes | 10 total (demo default) |

### Vendor verification for the MVP

The owner chose basic information and manual administrator approval using fictional data. The operator reviews applications for personal wholesale access and vendor organization approval. Email verification and organization membership do not confer personal wholesale publishing rights.

| Application field | Individual vendor | Vendor organization |
| --- | --- | --- |
| Full name and verified email | Applicant | Authorized representative |
| Contact number, operating address and business or farming activity | Required | Required |
| Organization name and business registration details | Business registration optional, no organization needed | Both required |
| Supporting photographs of the operation | Optional | Optional |

Contact numbers are for review only. Phone authentication and National Identity Card (NIC) verification are deferred. Do not request NIC numbers or document images in the MVP. Review privacy, access and retention before introducing identity documents.

Count open listings with outstanding holds toward the cap even when fully reserved. This keeps a cancellation from reopening an offer above the limit.

## Four release scenarios

All values below are fictional test inputs. Each row must work from publication through history.

| Journey | What the user does | Observable result |
| --- | --- | --- |
| Retail sale | Shopper reserves two of six bakery bundles at LKR 250 each | Four remain available. Pickup receipt shows two bundles and LKR 500 |
| Retail donation | Signed-in individual reserves one free bundle. Repeat with an approved kitchen | One unit is held immediately. No payment step or fee for either side |
| Wholesale sale | Kitchen requests 30 kg from 80 kg at LKR 100/kg. Vendor accepts under manual approval. Collector takes 27 kg | 50 kg remains available. Receipt shows LKR 2,700 and records why 3 kg was set aside |
| Wholesale donation | Under manual approval, two approved organizations request 20 and 15 kg from 30 kg | After the first 20 kg is approved, the second request cannot be accepted as submitted. A fresh 10 kg request can succeed. Both receipts are free |

## Acceptance criteria

| ID | Capability | Release check |
| --- | --- | --- |
| P01 | Accounts and authority | Users can sign in with email and password or Google. One login supports personal buying, personal vending and distinct roles in multiple organizations. An operator approves or suspends vendor and recipient organizations. An authorized member nominates a collector. A collector cannot publish or approve requests by default |
| P02 | Publish | Eligible personal vendor or authorized staff of an approved vendor organization enters description, category details, quantity, unit, sale price or donation, area, pickup instructions and window. Bulk adds lot, minimum, loading details and a required confirmation choice. Incomplete offers and wholesale offers awaiting personal verification stay in draft |
| P03 | Discover | Open the marketplace, a public vendor profile or an offer without signing in. Follow links between them. Filter by area, stream and mode without GPS. See remaining units, time, requirements and estimated total before committing. Closed offers cannot be reserved |
| P04 | Reserve retail | Two buyers compete for one bundle. Exactly one gets a confirmed pickup. The other sees updated availability |
| P05 | Request wholesale | Individuals and approved organizations can request at least the listed minimum or the full smaller remainder. Specify collector, arrival time and capacity. Instant reservations confirm and hold stock immediately for the first eligible submission that succeeds. Manual requests hold nothing until the vendor accepts after rechecking stock and eligibility. Decline and withdrawal are visible |
| P06 | Collect | Vendor checks reference during the agreed window and records the actual quantity. One final outcome survives repeated attempts. Both sides can retrieve the result |
| P07 | Record terms | Preserve the agreed price and description. Separate vendor-reported payment from collection. Donations always have zero food price and zero platform fee |
| P08 | Recover | Cancellation, expiry, no-show, rejection and vendor withdrawal have distinct explanations. Affected parties see updates. Only eligible cancellations return stock |
| P09 | Resolve problems | Users report a problem from a listing or receipt. Operator can stop affected pickups, trace the lot, record a decision and retain history |
| P10 | Measure | Operator exports completed quantities by period, stream, mode and unit. A receipt viewed twice contributes once. Unknown weight stays unknown |
| P11 | Reliability | Show "New Member" until five eligible transactions in 90 days, then show a reliability percentage. Apply the same progressive penalties to customers and vendors. Show affected users the reason, end time and a way to dispute errors |
| P12 | Resolve missed pickups | Each side can independently report what happened. The collector can optionally check in at arrival. Conflicts go to an operator. Neither party receives a penalty from an unresolved case |
| P13 | Live updates | A second browser sees stock changes without reloading. Buyers and vendors see confirmations, decisions, cancellations and withdrawals in their activity feed. Reconnecting restores current status and missed activity without duplicate entries |

### Reliability and penalties

The owner chose a combination of reliability percentage and recent confirmed violations. Use the same schedule for customers and vendors. The five-transaction minimum controls score display only.

| Confirmed violations in a rolling 30-day window | Base consequence for the latest violation |
| --- | --- |
| 1 | Warning |
| 2 | Final warning |
| 3 | 3-day suspension |
| 4 | 7-day suspension |
| 5 | 30-day suspension |

Refer continued abuse to an administrator for review. Both customers and vendors with at least 20 eligible transactions and at least 95% reliability receive one extra warning instead of the first 3-day suspension, at most once in any rolling 30 days. This does not erase a violation. While that warning is in the window, the fourth, fifth and sixth violations trigger 3, 7 and 30 days respectively. Later violations go to review. A score change alone cannot revoke a warning already granted.

A missed pickup alone does not tell us who was responsible. A customer might arrive to find the vendor has already sold the food. Keep unverified misses out of both scores until the parties agree or an operator resolves responsibility. Silence is not agreement. After 48 hours without agreement, route the case to an operator. A conflict goes to review immediately.

### Configurable demo defaults

- Score each side separately over the last 90 days. Use the share of eligible pickups without a confirmed violation. Show “New Member” when fewer than five qualify in that window.
- Count completed and partially completed pickups and resolved misses once each. Exclude cancellations, withdrawals, rejections, blocked pickups and unresolved misses. Use completion or resolution time. Use the confirmation date of a violation for the separate 30-day penalty window.
- Restrict new commitments in the affected role only. A suspended vendor cannot publish or receive new orders. Honor existing reservations unless an operator separately blocks them. Keep receipts, cancellations and dispute access available.
- Customers may cancel a confirmed pickup before the pickup window closes. Return eligible stock even if all units were held. A vendor withdrawal closes the listing and its outstanding commitments.

## How we will evaluate it

Run the four scenarios with fresh fixtures. Repeat both wholesale journeys with instant reservation. Verify immediate confirmation without vendor action and reject any quantity exceeding remaining stock. Record whether participants complete each task unaided, time to publish, and whether they can explain the amount due and when to travel. Repeat any task that led someone to travel on a pending request. Interrupt live updates, cancel a confirmed pickup elsewhere and verify that reconnecting restores the cancellation without a duplicate alert. Treat overbooking, duplicate handover, unauthorized access or any donation charge as release blockers.

Report collected bundles and measured kilograms separately. Track no-shows as missed confirmed pickups divided by confirmed pickups whose windows ended, excluding cancellations, withdrawals and blocked reservations. Show an empty denominator as unavailable. Demo records provide no evidence of real waste reduction, meals or revenue.

## Decisions before live use

The team still needs real sites and participants, qualified review of category and handling rules, an incident owner, privacy and retention decisions, payment and dispute procedures, and a funded operating model. Review each stream separately. The demo excludes real transfers, automatic safety judgments, online checkout, paid plans and automatic conversion of unsold stock to donations.

---

**Product requirements** · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

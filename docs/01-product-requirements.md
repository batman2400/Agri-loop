# AgriLoop product requirements

**Draft for the first build · 23 December 2026**

Use this file to decide what belongs in the release. The [project handover](../archive/research/AgriLoop_AI_Context.md) contains the research background and earlier proposals. The project is at concept stage.

## What the first build should prove

A vendor with surplus near closing time can publish an offer. Someone who can collect it can understand the terms, secure a quantity and leave with an accurate receipt. A kitchen requesting a large lot needs to know when it can send a vehicle. A shopper taking the last bundle needs immediate certainty.

The [project overview](../README.md) confirms retail and wholesale from the start, discounted sales and free food donations, self-collection and a business with a free donation channel. No delivery service is planned.

### Owner decisions for this build

On 23 December 2026 the owner selected a working end-to-end web MVP with simulated food and payments. Individuals and approved organizations may claim free donations. Sales simulate paying the vendor at pickup with no platform commission. A separate mobile app is deferred. These decisions update the open questions in the earlier handover.

Wholesale sale eligibility, allocation, language and sample locations remain proposals.

| Decision | First build | Why |
| --- | --- | --- |
| Release | Responsive desktop and mobile browser MVP using fictional accounts, food and money | Test competing reservations and handovers across devices |
| Access | Anyone can browse. Individuals and approved organizations can reserve retail sales and donations or request wholesale donations. Wholesale sales initially require an approved organization | Exercise authorization without collecting hardship evidence |
| Allocation | First successful eligible retail reservation wins. Vendors decide wholesale requests in full or decline with a reason | A request alone never justifies sending a vehicle |
| Sales | Simulate payment directly to vendor at pickup in LKR. No commission calculation | Test variable totals without moving funds |
| Language and area | English first, sample Colombo-area locations, manual area selection | Test without GPS and plan for Sinhala and Tamil |

## Four release scenarios

All values below are fictional test inputs. Each row must work from publication through history.

| Journey | What the user does | Observable result |
| --- | --- | --- |
| Retail sale | Shopper reserves two of six bakery bundles at LKR 250 each | Four remain available. Pickup receipt shows two bundles and LKR 500 |
| Retail donation | Signed-in individual reserves one free bundle. Repeat with an approved kitchen | One unit is held immediately. No payment step or fee for either side |
| Wholesale sale | Kitchen requests 30 kg from 80 kg at LKR 100/kg. Vendor accepts. Collector takes 27 kg | 50 kg remains available. Receipt shows LKR 2,700 and records why 3 kg was set aside |
| Wholesale donation | Two approved organizations request 20 and 15 kg from 30 kg | After the first 20 kg is approved, the second request cannot be accepted as submitted. A fresh 10 kg request can succeed. Both receipts are free |

## Acceptance criteria

| ID | Capability | Release check |
| --- | --- | --- |
| P01 | Accounts and authority | An operator approves or suspends vendor and recipient organizations. An authorized member nominates a collector. A collector cannot publish or approve requests by default |
| P02 | Publish | Approved vendor enters description, category details, quantity, unit, sale price or donation, area, pickup instructions and window. Bulk adds lot, minimum and loading details. Incomplete offers stay in draft |
| P03 | Discover | Filter by area, stream and mode without GPS. See remaining units, time, requirements and estimated total before committing. Closed offers cannot be reserved |
| P04 | Reserve retail | Two buyers compete for one bundle. Exactly one gets a confirmed pickup. The other sees updated availability |
| P05 | Request wholesale | Eligible requester states quantity, collector, arrival time and capacity. Pending stock remains available. Vendor acceptance rechecks stock and eligibility. Decline and withdrawal are visible |
| P06 | Collect | Vendor checks reference during the agreed window and records the actual quantity. One final outcome survives repeated attempts. Both sides can retrieve the result |
| P07 | Record terms | Preserve the agreed price and description. Separate vendor-reported payment from collection. Donations always have zero food price and zero platform fee |
| P08 | Recover | Cancellation, expiry, no-show, rejection and vendor withdrawal have distinct explanations. Affected parties see updates. Only eligible cancellations return stock |
| P09 | Resolve problems | Users report a problem from a listing or receipt. Operator can stop affected pickups, trace the lot, record a decision and retain history |
| P10 | Measure | Operator exports completed quantities by period, stream, mode and unit. A receipt viewed twice contributes once. Unknown weight stays unknown |

## How we will evaluate it

Run the four scenarios with fresh fixtures. Record whether participants complete each task unaided, time to publish, and whether they can explain the amount due and when to travel. Repeat any task that led someone to travel on a pending request. Treat overbooking, duplicate handover, unauthorized access or any donation charge as release blockers.

Report collected bundles and measured kilograms separately. Track no-shows as missed confirmed pickups divided by confirmed pickups whose windows ended, excluding cancellations and withdrawals. Show an empty denominator as unavailable. Demo records provide no evidence of real waste reduction, meals or revenue.

## Decisions before live use

The team still needs real sites and participants, qualified review of category and handling rules, an incident owner, privacy and retention decisions, payment and dispute procedures, and a funded operating model. Review each stream separately. The demo excludes real transfers, automatic safety judgments, online checkout, paid plans and automatic conversion of unsold stock to donations.

---

**Product requirements** · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

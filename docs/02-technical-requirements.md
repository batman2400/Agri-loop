# AgriLoop technical requirements

**Proposed MVP contract.** Product IDs refer to the [acceptance criteria](01-product-requirements.md). Verify these behaviors against a real test database with synthetic records. No external payment, messaging service or food transfer is needed.

## Inputs and boundaries

| Product | Rule | Reject or handle |
| --- | --- | --- |
| P01 | Authenticate each private action. Resolve user, role, resource owner and any acting organization and membership server-side | Ignore roles supplied by the browser. Recheck suspended actors on every write |
| P02 | One listing per physical demo lot. Require a unique supplier and lot reference, positive supply, category form version, description, pickup area, private directions, start, end and eligibility cutoff | Require start < end ≤ cutoff. Require bulk minimum ≤ offered stock and loading notes. Freeze published terms. Withdraw and replace after resolving existing commitments |
| P03 | Public list returns active, eligible stock by area, stream and mode in pages of 20 ordered by earliest end then ID | Hide private contacts, exact directions and exhausted offers. Return updated availability on conflicts |
| P04 | Retail uses whole bundles. Reserve immediately in a single transaction | Reject fractions, zero, negatives and excess quantities |
| P05 | Wholesale input uses kg with up to three decimal places. Store integer grams. Requested arrival must fall within the window. Require capacity acknowledgment and an active collector. Individuals collect their own donations. Approved organizations nominate a member. Wholesale sales require an approved organization under the proposed access rule | Check minimum at request and acceptance. No hold until accepted. If available stock shrinks, require a new request for a different quantity |
| P06 | Validate the assigned vendor, active collector authority, pickup reference, reservation and time online. Retail is all or rejected. Bulk accepts zero through reserved weight with measurement basis and discrepancy reason | Zero means rejected. Partial bulk closes the reservation. Preserve rejected balance outside available stock |
| P07 | Store LKR in integer minor units. Sale rate must be positive per bundle or kg. Snapshot terms at reservation. For bulk, round rate × grams ÷ 1,000 once to nearest minor unit, halves up | Donation rate, amount and fee must equal zero. Omit payment records for donations. Display sales as simulated vendor reports |
| P08 | Use database time in UTC. Display local dates and times in Asia/Colombo. Pickup includes start and excludes end. Reserve until end while eligible | Check time even if the expiry job is delayed. At end, expire pending requests and close uncollected confirmed reservations as no-shows |
| P09 | Restrict incident narrative to the reporter and operators. Audit actor, action, resource, timestamp and reason. Block affected supply on withdrawal or suspension | Keep prior transfers intact. Surface changes in the participant history without exposing complaint details |
| P10 | Filter exports by completion time using inclusive start and exclusive end. Group by stream, mode and unit. Use a single row per finalized reservation | Exclude pending, rejected, cancelled and missed pickups from completed totals. Exclude personal data and mark all exports as demo |

## Inventory contract

For each lot maintain **offered = available + held + collected + set aside** in one base unit. All balances are nonnegative. Each transaction moves quantity between buckets exactly once.

| Event | Movement |
| --- | --- |
| Publish | Offered quantity starts available |
| Pending request, decline or pending withdrawal | None |
| Reserve retail or accept wholesale | Available → held |
| Valid cancellation before close | Held → available if still active and eligible, otherwise set aside |
| Handover | Held → collected for actual quantity and set aside for any difference |
| Expire, withdraw or suspend | Remaining available and affected holds → set aside. No automatic republication |

For 80 kg offered and 30 kg accepted, the held balance is 30 kg. Collecting 27 kg leaves 50 available, zero held, 27 collected and 3 set aside. This is a regression fixture for both modes.

## Reliability and usability checks

- **Retries.** Require a client-generated operation ID for every mutation. Reuse it on timeout. The same actor, action, key and input return the original result after authorization. Changed input with the same key returns a conflict. Distinct keys cannot finalize a reservation twice.
- **Consistency.** Run 20 concurrent attempts against the last bundle. Exactly one succeeds. Race bulk approvals, cancellation and redemption in separate connections. Assert balances and final records after each run.
- **Connectivity.** Disable final confirmation offline. On an uncertain response, fetch status before allowing another action. An unavailable notification channel cannot roll back a pickup.
- **Performance targets.** On a warmed staging build with 1,000 synthetic listings and 10 concurrent sessions, target p95 below 1 second for list and reservation API responses over 100 calls each. Record environment, latency and failures alongside results.
- **Accessibility.** Test the four journeys at 320 CSS pixels, 200% text size, keyboard only and with a screen reader. Include text expansion and network interruption. See [screen checks](05-ui-ux.md).
- **Data isolation.** Use a dedicated demo database, fictional identities and a persistent simulation label. Restrict exports to operators. Keep credentials, pickup secrets and private directions out of logs. Restore a test backup and reconcile balances before claiming recoverability.

---

[Product requirements](01-product-requirements.md) · **Technical requirements** · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · [UI and UX](05-ui-ux.md)

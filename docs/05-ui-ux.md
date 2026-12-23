# AgriLoop web UI and UX

**MVP screen and interaction requirements.** A visitor should be able to answer three questions before committing. What can I collect? When and where? What will I owe? After committing, the most important message is whether the pickup is confirmed.

The website uses the separate backend API for availability, eligibility and confirmation. If the API is unreachable, keep drafts visible and show a retry action. After an interrupted submission, check the saved result before offering another attempt.

## Navigation and layouts

Follow the [locked app flow](06-app-flow.md). The logo opens Home. Keep **Browse**, **My pickups**, **Sell or Donate**, **Activity** and the account menu accessible across the site. Members can switch between Personal and their organizations. Place **Manage offers** inside the vendor dashboard and show **Review** to operators. Always show “Demo · Fictional food and payments”. Preserve filters and return to the selected offer after sign-in.

- **Desktop, 1024 px and wider** — Use a centered 1200 px content area, left filter column and two or three offer columns. On details, place a 360 px reservation panel beside the description. Vendor and operator queues use tables with labelled actions.
- **Tablet, 640–1023 px** — Two offer columns and a filter drawer. Move quantity controls under the terms if the side panel would squeeze the content.
- **Narrow browser, below 640 px** — Single column. Keep the current role visible. Collapse queues into cards, keep primary actions within reach and reserve space beneath sticky controls so they never cover text or keyboard focus. No install prompt.

### Example offer detail

```text
Demo · Fictional food and payments
Browse / Retail / Bakery

Evening bread bundle                   Reserve for yourself
6 bundles available                    Quantity   [−]  2  [+]
Dehiwala · 23 Dec · 5–6 pm             2 × LKR 250
Self-collection · Colombo time         Due at pickup   LKR 500
Contents and vendor notes              [ Reserve 2 bundles ]
Bring your own bag                     Exact directions after confirmation
```

On narrow screens read down the left column first, followed by the reservation controls. Use the actual pickup date alongside relative labels such as “Today”.

## Screen map

| Screen | Primary interaction | What must be visible |
| --- | --- | --- |
| Sign-in and recovery · P01 | Offer email and password, "Continue with Google", "Create account" and "Forgot password?" | Explain email verification, resending and reset steps. Allow retry after cancelled Google sign-in or expired links. Restore the selected offer and require explicit confirmation. Omit phone sign-in |
| Account and organization · P01 | Sign in, choose personal or organization context, request review | Pending or suspended status with next step. A pending organization does not remove personal donation access |
| Organization team · P01 | Show the active organization and role. Owners and Managers manage employees and view organization financials. Only Owners edit settings or transfer ownership | Use predefined roles only. Staff can publish and verify handovers. Collectors see assigned pickups. Within an organization, only Owners and Managers decide manual requests. Personal vendors decide their own requests |
| Personal vendor setup · P01 | Choose "Sell or donate as yourself" in Personal. Preview the public vendor name and area | No organization setup required. Keep sign-in details private. Show the acting vendor before publishing or confirming a pickup |
| Personal verification · P01, P02 | Show "Request wholesale verification" and review status | Explain the three active retail listing limit for basic vendors. For wholesale drafts show "Save draft" and explain that publication requires verification. Show the decision and next step without blocking wholesale purchases |
| Vendor application · P01 | Choose personal or organization review. Show verified email, full name, contact number, operating address and activity. Require organization name and registration details for vendor organizations. Registration is optional for individuals | Label photos optional and private. Show "Use fictional details only. Do not upload identity documents." Explain manual review and display pending, approved or declined status with the next step |
| Public vendor profile · P03 | Open from an offer or search result without signing in | Public vendor name, area, reliability and available offers. If none remain, link to the marketplace. Hide personal contacts and private directions |
| Browse · P03 | Choose area, retail or wholesale, sale or donation | Each card shows descriptive title, quantity and unit, price basis or “Free donation”, pickup area and window. Label wholesale cards "Instant reservation" or "Vendor approval required". Offer a clear filters action on empty results |
| Offer detail · P04, P05, P09 | Review terms, enter quantity, confirm acting identity or report a problem | Retail shows whole bundles. Wholesale shows confirmation policy, kg, minimum, slot, capacity and loading instructions before submission. Allow personal purchases without an organization prompt. If less than the minimum remains, keep the card visible and fix the quantity to the full remainder. Show the updated total before submission. Individuals collect their own reservations. Owners and Managers select an active member as collector |
| My pickups · P06, P08 | Open upcoming pickup, cancel or withdraw request | Separate pending requests from confirmed pickups and history. Show directions and a text reference only to the confirmed collector. Owners and Managers can replace a revoked collector. Explain that the old reference expires |
| Vendor offers · P02 | Save draft, preview, publish, withdraw | Show the owning vendor and used listing slots on every draft. Explain that fully held offers still occupy a slot until resolved. Switching context must never reassign a draft. Stream and mode are independent choices. For wholesale sales and donations, require a choice between "Instant reservation" and "Vendor approval required". Explain that buyers can take the entire remainder below the minimum. Show the choice in preview and lock it on publication. Donation hides price and resets it to zero. Preview shows the exact public fields. Withdrawal warns how many reservations are affected |
| Bulk inbox · P05 | Review pending manual requests only, accept in full or decline with reason | Requested and remaining quantities side by side. If stock changed, refresh and explain why approval failed |
| Vendor pickup · P06, P07 | Enter reference, check details, review actual amount, confirm once | Show expected and received quantities, discrepancy reason, sale total and simulated payment report. Keep verification separate from completion |
| Receipt and help · P07, P09 | View result or report a problem | Original terms, actual quantity, timestamp, outcome and payment status when relevant. Link the incident automatically |
| Reliability · P11 | See vendor score on offer details and customer score in vendor requests and confirmed pickups | Show "New Member" until five eligible transactions in the last 90 days, then the percentage. Privately show the confirmed violation count over 30 days, reason, warning or suspension, restricted actions, local end time when applicable and a dispute link. Keep complaint details private |
| Arrival · P12 | On a confirmed pickup, offer "Check in with GPS (optional)" and "Skip" to the collector | Explain the purpose and what is saved before requesting permission. Label simulated results. Keep the pickup reference accessible without checking in |
| Missed pickup · P12 | Each side submits its own account or asks for review | Show "Waiting for response" or "Under review" and explain that neither side is penalized while unresolved. Explain that unanswered cases go to review after 48 hours. Keep location evidence and private statements hidden from the other party |
| Activity · P13 | Open a request or pickup update and view the latest status | Show time, acting context and a link to the current record. Hide inaccessible items immediately. Preserve focus and the current draft when refreshing |
| Operator review · P01, P09, P10, P11, P12 | Review personal vendor verification and organization applications separately, suspend lots, resolve incidents, correct reliability decisions, export | Independent accounts, optional arrival evidence, affected pickup count, decision reason, filters, unit-specific totals and demo label |

## Live changes · P13

Supabase Realtime prompts the website to refresh the affected view. Announce changed stock and pickup status once with a polite live region. Keep focus stable. If availability changes while someone is entering a quantity, show the new maximum and total, and require confirmation before submitting. Never tell someone to travel based on a notification alone.

| Connection | What the user sees |
| --- | --- |
| Live connection lost, API reachable | “Live updates paused. Checking every 30 seconds.” Include “Refresh now” |
| Offline | “Offline. Availability may have changed.” Show the last update time and keep draft input. Disable reservations, approvals and handover |
| Reconnected | Refresh the current view and missed activity. Remove the warning only when the refresh succeeds. Do not resubmit a form automatically |

## Words that prevent pickup mistakes

| Situation | Action or message |
| --- | --- |
| Retail sale | “Reserve 2 bundles” followed by “Pickup confirmed. Pay LKR 500 to the vendor at collection.” |
| Retail donation | “Reserve free bundle” followed by “Pickup confirmed. No payment required.” |
| Instant wholesale | Reserve 30 kg → show "Pickup confirmed for 30 kg" only after server confirmation. On conflict, show remaining stock and ask for a new quantity |
| Manual wholesale request | “Request 30 kg” followed by “Waiting for vendor approval. Please wait for confirmation before travelling.” |
| Manual wholesale approval | “Pickup confirmed for 30 kg. View collection instructions.” |
| Partial sale | “27 kg accepted · 3 kg set aside · LKR 2,700 due.” Require the reason before confirmation |
| Wholesale remainder | "Only 10 kg left. Take all 10 kg. Usual minimum 20 kg." Show "Reserve all 10 kg" for instant or "Request all 10 kg" for manual approval |
| Minimum restored before approval | "Stock changed. The minimum is now 20 kg. Please submit a new request." Show current values and require a new submission |
| Unavailable listing from search | "This offer is no longer available." Hide reservation controls and link to current offers from this vendor or area |
| Last unit taken | “That bundle was just reserved. See other offers in this area.” |
| Uncertain submission | “Checking whether your reservation went through…” Retrieve the original operation before enabling retry |
| Offline at handover | “Reconnect to verify pickup.” Keep entered quantities while preventing final submission |
| Location unavailable | "You can still collect your order or report a problem without sharing your location." |
| Final warning | "You have 2 confirmed violations in the last 30 days. Another may lead to suspension." Link to the decisions and dispute options |
| Extra warning | "You received an extra warning because your reliability is at least 95% across 20 or more eligible transactions. All 3 violations still count." Show the date when this warning leaves the 30-day window and explain the next suspension tier |
| Missed pickup | "This pickup was not recorded as completed. Tell us what happened." Offer a report link to both parties |
| Withdrawal | “The vendor withdrew this offer. Please do not travel.” Link to history and help |

For donation screens, use the same card quality and neutral wording as sales. Never ask someone to disclose financial hardship publicly. Explain self-collection costs or required containers before confirmation. Keep personal contact details out of the catalog.

## Visual and accessibility checks

Use a warm white background, dark charcoal text and deep green primary buttons with white labels. Pair status colors with plain words and icons. Default sizes are 16 px body text, 24 px section headings and 44 px minimum touch targets. Use a system font with fallbacks for Sinhala and Tamil. Keep English copy in translation files.

- [ ] Complete every journey by keyboard. Move focus to the first invalid field, associate instructions and errors with their input, and announce stock and status changes to screen readers.
- [ ] Verify text contrast, visible focus, 200% text size, a 320 px viewport, expanded translations and a wide desktop. No critical information should require hover, color, a camera or a map.
- [ ] Use two browsers to test a last-unit race, approval followed by cancellation, and lost connectivity. Check for duplicate announcements, focus jumps, stale travel advice and private data after switching roles.
- [ ] Test loading, empty, stale and failure states. Preserve valid draft fields after errors. On shared devices remove private information on sign-out.
- [ ] Ask a participant to explain who is collecting, the amount due, whether to travel and how to cancel. Record misunderstandings against the [implementation checklist](04-implementation-plan.md).

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · **UI and UX**

# AgriLoop web UI and UX

**Design proposal for the responsive website.** A visitor should be able to answer three questions before committing. What can I collect? When and where? What will I owe? After committing, the most important message is whether the pickup is confirmed.

## Navigation and layouts

Use a shared website header with **Browse**, **My pickups**, the current account and an organization switcher for members. Add **Manage offers** for vendor staff and **Review** for operators. Always show “Demo · Fictional food and payments”. Preserve filters and return to the selected offer after sign-in.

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
| Account and organization · P01 | Sign in, choose personal or organization context, request review | Pending or suspended status with next step. A pending organization does not remove personal donation access |
| Browse · P03 | Choose area, retail or wholesale, sale or donation | Each card shows descriptive title, quantity and unit, price basis or “Free donation”, pickup area and window. Offer a clear filters action on empty results |
| Offer detail · P04, P05 | Review terms, enter quantity, confirm acting identity | Retail shows whole bundles. Wholesale shows kg, minimum, slot, capacity and loading instructions. Individuals collect their own donations. Organization members select an authorized collector |
| My pickups · P06, P08 | Open upcoming pickup, cancel or withdraw request | Separate pending requests from confirmed pickups and history. Show directions and a text reference to the assigned collector only after confirmation |
| Vendor offers · P02 | Save draft, preview, publish, withdraw | Stream and mode are independent choices. Donation hides price and resets it to zero. Preview shows the exact public fields. Withdrawal warns how many reservations are affected |
| Bulk inbox · P05 | Review request, accept in full or decline with reason | Requested and remaining quantities side by side. If stock changed, refresh and explain why approval failed |
| Vendor pickup · P06, P07 | Enter reference, check details, review actual amount, confirm once | Show expected and received quantities, discrepancy reason, sale total and simulated payment report. Keep verification separate from completion |
| Receipt and help · P07, P09 | View result or report a problem | Original terms, actual quantity, timestamp, outcome and payment status when relevant. Link the incident automatically |
| Operator review · P01, P09, P10 | Review applications, suspend lots, resolve incidents, export | Role-restricted case details, affected pickup count, decision reason, filters, unit-specific totals and demo label |

## Words that prevent pickup mistakes

| Situation | Action or message |
| --- | --- |
| Retail sale | “Reserve 2 bundles” followed by “Pickup confirmed. Pay LKR 500 to the vendor at collection.” |
| Retail donation | “Reserve free bundle” followed by “Pickup confirmed. No payment required.” |
| Wholesale request | “Request 30 kg” followed by “Waiting for vendor approval. Please wait for confirmation before travelling.” |
| Wholesale approval | “Pickup confirmed for 30 kg. View collection instructions.” |
| Partial sale | “27 kg accepted · 3 kg set aside · LKR 2,700 due.” Require the reason before confirmation |
| Last unit taken | “That bundle was just reserved. See other offers in this area.” |
| Uncertain submission | “Checking whether your reservation went through…” Retrieve the original operation before enabling retry |
| Offline at handover | “Reconnect to verify pickup.” Keep entered quantities while preventing final submission |
| Withdrawal | “The vendor withdrew this offer. Please do not travel.” Link to history and help |

For donation screens, use the same card quality and neutral wording as sales. Never ask someone to disclose financial hardship publicly. Explain self-collection costs or required containers before confirmation. Keep personal contact details out of the catalog.

## Visual and accessibility checks

Use a warm white background, dark charcoal text and deep green primary buttons with white labels. Pair status colors with plain words and icons. Proposed starting sizes are 16 px body text, 24 px section headings and 44 px minimum touch targets. Use a system font with fallbacks for Sinhala and Tamil. Keep English copy in translation files.

- [ ] Complete every journey by keyboard. Move focus to the first invalid field, associate instructions and errors with their input, and announce stock and status changes to screen readers.
- [ ] Verify text contrast, visible focus, 200% text size, a 320 px viewport, expanded translations and a wide desktop. No critical information should require hover, color, a camera or a map.
- [ ] Test loading, empty, stale and failure states. Preserve valid draft fields after errors. On shared devices remove private information on sign-out.
- [ ] Ask a participant to explain who is collecting, the amount due, whether to travel and how to cancel. Record misunderstandings against the [implementation checklist](04-implementation-plan.md).

---

[Product requirements](01-product-requirements.md) · [Technical requirements](02-technical-requirements.md) · [Architecture](03-architecture.md) · [Implementation plan](04-implementation-plan.md) · **UI and UX**

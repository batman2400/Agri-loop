# AgriLoop app flow

**Locked for the simulated web MVP.** The [owner decisions](01-product-requirements.md#owner-decisions-for-this-build) set the direction. The navigation, ordering and interaction defaults below complete the plan. Use the [screen requirements](05-ui-ux.md) for field-level behavior and accessibility.

## First visit

Home → Browse food → Choose an offer → Sign in → Review → Reserve or request → My pickups → Handover → Receipt

Home → Sell or Donate → Sign in → Choose vendor → Create offer → Preview → Publish → Manage pickups → Verify and complete

### Home · /

1. Open with **Help good food find a home** over a photograph of local produce being packed for collection. Explain in one sentence that people can collect surplus food at a discount or for free. Use **Browse food** as the primary action and **Sell or Donate** as the second.
2. Explain why edible surplus goes unused near closing time. Pair a bakery bundle with a wholesale crate to show who the service helps. Avoid unverified impact figures.
3. Show three steps for collectors (choose, confirm, collect) and three for suppliers (list, coordinate, hand over). Explain self-collection, waiting for approval and payment at pickup.
4. End with common questions about eligibility, donations and missed pickups, then repeat both actions. Keep inventory on Browse. No registration, location prompt or forced tour on arrival.

Use warm white, deep green, charcoal and restrained harvest tones. Give photography room on Home. Use consistent crops and compact, legible terms on offer cards, including free offers. Use a category illustration when a photo is missing.

### Returning visits

Keep Home at the root. Shared links open their destination directly. On mobile, use a bottom bar with Home, Browse, Sell or Donate, My pickups and Account. Keep Activity in the header with an accessible bell label and show the active identity. On desktop use the [shared header](05-ui-ux.md#navigation-and-layouts). A signed-in user with a confirmed upcoming pickup gets a shortcut to it on Home.

## Browse and decide

| Screen | What happens |
| --- | --- |
| Browse · /marketplace | Start with Retail and all demo areas. Switch to Wholesale on the same page. Keep area, search, category and All / For sale / Free filters when switching. Reset unit-specific input. Remember the last stream and area for the session. Explicit link filters win. |
| Area picker | Choose manually or tap Use my location and confirm a suggested area. If unavailable or outside coverage, leave the current filter intact. Show area names without distance estimates. |
| Results | Search food or vendor by name. Default to earliest pickup window end, then newest listing. Offer Newest as an alternate sort. Mix paid and free offers equally under the selected sort. Show active filters and Clear filters on empty results. Back restores results and scroll position. |
| Offer · /offers/{id} | Show contents, vendor reliability, area, date, window, available units, collection requirements, price or Free, and confirmation policy. Link to /vendors/{id} for the vendor’s other offers. Keep exact directions private. |
| Review | One listing per action. Start with one bundle or the eligible wholesale minimum. Show quantity, total, acting identity, collector and time together. Wholesale adds arrival time and capacity acknowledgment. No cart, delivery address or online checkout. |

### Sign-in and identity

Ask guests to sign in when they try to reserve, request, sell or open a private page. Support Google and verified email/password, recovery and resend. Return to the intended screen with valid inputs, refresh stock and require a deliberate final action. Signing in never places an order.

Start in Personal. Account contains profile, reliability, applications, organizations and sign-out. Members can switch context explicitly. Switching clears private views and keeps drafts with the original vendor. If the selected role lacks permission, explain why and offer an eligible context without switching automatically.

Owners and Managers reserve for approved recipient organizations and assign an active collector. Collectors open their assignments in My pickups. Owners and Managers manage teams and view financials. Only Owners edit organization settings or transfer ownership. A pending application leaves personal access intact.

## Reservation and collection

| Action | Result | Next step |
| --- | --- | --- |
| Reserve retail or instant wholesale | Server confirms and holds stock | Open the confirmed pickup |
| Request manual wholesale | Pending, no stock held | Show “Wait for approval before travelling” and Withdraw |
| Vendor accepts in full | Recheck eligibility and available stock, then hold | Move to Confirmed and alert the collector |
| Declined, withdrawn or expired request | No pickup | Explain the outcome and link back to Browse |
| Stock changed | Show current terms and total | Require a new confirmation. Below the wholesale minimum offer only the entire remainder |

**My pickups** opens on Confirmed, ordered by next pickup. Separate Pending and History tabs show counts. After a request, open its pending detail directly. Activity links fetch the latest record before showing travel instructions.

1. Only the confirmed collector sees private directions and a text reference. Show the window, what to bring, amount due and Cancel. Replacing a revoked collector invalidates the old reference.
2. At arrival, offer optional check-in or Skip. The reference remains available either way. Discovery location is never evidence of arrival.
3. The vendor enters the reference during the window, checks the match, records actual quantity and explains discrepancies. For a sale, show the revised total and record simulated payment separately. For a donation, omit all payment controls.
4. The vendor reviews and confirms once. Both parties can reopen the same receipt in history, compare agreed and actual amounts and report a problem.

## Sell or Donate · /sell

Keep the entry visible to everyone. First-time sellers choose Personal or an organization. Personal setup previews the public name and area. Show verification requirements and listing slots before starting. Allow wholesale drafts while verification is pending. Link directly back to the draft after approval.

Returning vendors see **Create offer**, pickups due today and outstanding decisions first. Use Offers, Requests, Pickups and History tabs. Hide decision controls from staff who can only publish and verify. Show the owning vendor on each screen.

1. **Food** — choose Retail or Wholesale, then Sale or Donation. Add title, category, description and applicable lot details.
2. **Terms** — enter bundles or kilograms and sale price per unit. Donation clears price. Wholesale requires a minimum, loading details and an explicit choice of instant reservation or vendor approval.
3. **Collection** — enter public area, private instructions and a dated pickup window in Colombo time.
4. **Preview** — show the public card and detail view, separately label private fields and allow edits. Save draft from any step. Publish locks the wholesale policy and opens the live offer with a link to manage it.
5. **Manage** — personal vendors or organization Owners and Managers compare requests with current stock and accept in full or decline with a reason. Show affected pickups before withdrawal. Use Pickups for handover.

## Recovery and operator review

| Situation | Required response |
| --- | --- |
| Connection interrupted | Keep input. Disable commitments offline. Check an uncertain submission before retry. Refresh status on reconnect. |
| Cancellation or withdrawal | Allow cancellation before the window ends. Restore only eligible stock. Vendor withdrawal alerts affected users and removes travel instructions. Preserve history. |
| Pickup window closes | Expire pending requests. For uncollected confirmed pickups, invite separate accounts from both sides. Escalate conflicts immediately and unanswered cases after 48 hours. No penalty while unresolved. |
| Complaint or restriction | Link reports to the offer or receipt. Show the affected user the decision, reason, duration and dispute path. Keep private statements separate. |
| Operator · /review | Separate application and incident queues. Prioritize active pickups at risk. Show affected records, require a reason for decisions and retain an audit trail. Include lot suspension, reliability corrections and demo exports by unit. |

## Release walkthrough

Run the [four release scenarios](01-product-requirements.md#four-release-scenarios) on narrow and desktop layouts, including both wholesale policies. Add a first-time visitor and a returning collector. Verify that each can find the correct entry point, explain the total and identify when to travel without coaching. Repeat with location denied, a stale link, a competing reservation and a cancelled pickup opened from an old alert.

# AgriLoop 🌾🔄

> **SDG Solutions Challenge 2026 — Team Fade**  
> Surplus Food Redistribution Platform Concept connecting retail food vendors and wholesale produce markets with buyers and community recipients through scheduled self-collection.

---

## 📌 Executive Summary

**AgriLoop** is an idea-stage surplus food redistribution platform designed for Sri Lanka to tackle urban food waste and improve food accessibility. By providing structured scheduling, verified listings, and self-collection workflows, AgriLoop enables food businesses to redirect safe, eligible surplus to nearby consumers at discounted rates or to community kitchens and welfare organizations as free donations.

AgriLoop aligns directly with the United Nations Sustainable Development Goals:
* **Primary Target:** **SDG 12.3** — Halve per capita global food waste at retail and consumer levels and reduce food losses along production and supply chains.
* **Secondary Target:** **SDG 2.1** — End hunger and ensure access by all people to safe, nutritious, and sufficient food year-round.

---

## 👥 Team Fade

Developed by second-year Software Engineering undergraduates at **General Sir John Kotelawala Defence University (KDU)**:

* **Mohanaram Uvaram** — Backend Development, Stock Logic & Data Integrity
* **Manidu Samaranayake** — Interface Usability, Frontend Architecture & User Flows
* **Yasith Peiris** — Coordination, Stakeholder Research & Vendor Interviews

---

## 🎯 Confirmed Operating Model

AgriLoop is anchored on five foundational design decisions confirmed for the project:

1. **Current Stage:** **Idea stage**. All technical designs, pilot budgets, and workflows are structured proposals ready for prototype validation; no live prototype or commercial partnerships are claimed.
2. **Dual-Stream Scope:** Covers both:
   * *Retail Surplus:* Small, pre-packaged consumer bundles from bakeries, eateries, and grocers.
   * *Wholesale Produce:* Larger Grade-B/surplus produce lots from regional wholesale markets (e.g., Peliyagoda).
3. **Transaction Modes:**
   * *Discounted Sales:* Affordable, reduced-price food for price-conscious consumers.
   * *Free Food Donations:* Zero food price and zero platform fee for welfare organizations, canteens, and vulnerable groups.
4. **Fulfilment Model:** **Buyer / recipient self-collection** within vendor-specified pickup windows. AgriLoop does not operate an internal delivery fleet.
5. **Organizational Model:** A sustainable business model with a free, cross-subsidized donation channel.

---

## Web MVP planning

The [locked app flow](docs/06-app-flow.md) maps the first visit, marketplace, vendor dashboard and pickup journeys. The homepage leads with food rescue. Browse opens the marketplace directly.

Start with the [product requirements](docs/01-product-requirements.md) for the latest owner decisions. The first build targets a responsive website with simulated food and payments. Individuals and approved organizations can claim donations. Sales simulate payment to the vendor at pickup without commission.

Continue with the [technical requirements](docs/02-technical-requirements.md), [architecture](docs/03-architecture.md), [implementation plan](docs/04-implementation-plan.md) and [UI/UX guide](docs/05-ui-ux.md). These documents describe planned work.

## Repository guide

| Folder | Contents |
| --- | --- |
| [website/](website/) | Responsive web application workspace |
| [docs/](docs/) | Current requirements, architecture, implementation plan and UI/UX |
| [scripts/](scripts/) | [Verification report generator](scripts/build_report.py) |
| [archive/challenge/](archive/challenge/) | Competition handbook and templates |
| [archive/submissions/](archive/submissions/) | Confirmed concept deck, validation submission and evaluation workbook |
| [archive/drafts/](archive/drafts/) | Earlier slide decks and exports |
| [archive/pitch/](archive/pitch/) | [Pitch script and jury questions](archive/pitch/AgriLoop_Corrected_Rehearsal_Pack.md) |
| [archive/research/](archive/research/) | Project guide, historical handover and verification reports |

### Project references

- [Confirmed concept deck (PDF)](archive/submissions/Fade_Submission1_ConceptDeck_Confirmed.pdf) · [Editable PowerPoint](archive/submissions/Fade_Submission1_ConceptDeck_Confirmed.pptx)
- [Project guide](archive/research/AgriLoop_Complete_Project_Guide.pdf) · [Historical handover](archive/research/AgriLoop_AI_Context.md)
- [Verification report](archive/research/AgriLoop_Verification_Report.md) · [PDF](archive/research/AgriLoop_Verification_Report.pdf)

Use the current planning documents for development decisions where earlier proposals differ.

---

## 🛠️ Technical Architecture

The team chose a separate web frontend and modular backend for the simulated MVP, with a commercial launch as the longer-term goal. The frontend uses Next.js and the backend uses NestJS. Both use TypeScript. See the [architecture decision](docs/03-architecture.md).

* **Client:** Responsive Web Application (optimized for mobile browsers to avoid mandatory app installs for vendors and recipients).
* **Backend:** Independently deployable NestJS REST API on Node.js with modules running together in one application.
* **Primary database:** Supabase PostgreSQL. Use Supabase Auth for email/password and Google sign-in and Supabase Storage for files.
* **Data access:** NestJS uses Prisma for routine operations and selective parameterized SQL for row locking, stock changes and complex reports. Each reservation or pickup commits in one PostgreSQL transaction.
* **Prototype Hosting:** Two independent Vercel projects host the Next.js website and NestJS REST API. Supabase provides PostgreSQL, Auth, Storage, Realtime for live updates and Cron for scheduled expiry.

---

## ⚖️ Food Safety & Risk Mitigation

* **Simulated Prototype Phase:** All initial usability and stock validation tests will be run with simulated/mock food items.
* **Pre-Pilot Requirements:** Prior to any live-food transfers, formal consultation with qualified food safety authorities and mentors will be conducted to establish category-specific holding protocols, temperature constraints, and liability frameworks under local Sri Lankan food regulations.

---

*© 2026 Team Fade — General Sir John Kotelawala Defence University. Prepared for the SDG Solutions Challenge 2026.*

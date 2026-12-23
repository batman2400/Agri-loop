/**
 * Centralized English copy for AgriLoop MVP (docs/05-ui-ux.md, docs/06-app-flow.md).
 * Structured for future Sinhala and Tamil localization.
 */
export const en = {
  brand: {
    name: 'AgriLoop',
    demoBanner: 'Demo · Fictional food and payments',
    footerNote:
      'SDG Solutions Challenge 2026 — Team Fade. Simulated MVP using fictional accounts, food lots and payments. No live food transfer or real money.',
  },
  nav: {
    home: 'Home',
    browse: 'Browse',
    sellOrDonate: 'Sell or Donate',
    myPickups: 'My pickups',
    activity: 'Activity',
    review: 'Review',
    account: 'Account',
    signIn: 'Sign in',
    signOut: 'Sign out',
    personal: 'Personal',
  },
  home: {
    heroTitle: 'Help good food find a home',
    heroSubtitle:
      'Collect safe surplus food from nearby bakeries, grocers and wholesale markets at a discount or for free — scheduled self-collection with clear pickup terms.',
    primaryCta: 'Browse food',
    secondaryCta: 'Sell or Donate',
    whyTitle: 'Why surplus goes unused near closing time',
    whyBody:
      'Fresh bread, prepared bundles and Grade-B produce often remain unsold at closing simply because there is no simple way to notify nearby shoppers or community kitchens before pickup windows shut.',
    retailCardTitle: 'Retail surplus bundles',
    retailCardBody:
      'Small, pre-packaged consumer bundles from neighborhood bakeries, eateries and grocers — discounted sales or free donations.',
    wholesaleCardTitle: 'Wholesale produce lots',
    wholesaleCardBody:
      'Larger Grade-B crates and bulk surplus from regional markets for households, community kitchens and canteens.',
    howTitle: 'How self-collection works',
    collectorStepsTitle: 'For collectors',
    collectorSteps: [
      {
        title: '1. Choose an offer',
        body: 'Browse retail or wholesale offers by area, including free donations, with clear pickup windows and estimated totals.',
      },
      {
        title: '2. Confirm your terms',
        body: 'Reserve instantly when offered, or send a manual wholesale request and wait for vendor approval before travelling.',
      },
      {
        title: '3. Collect at pickup',
        body: 'Bring your pickup reference during the window. Sales are paid directly to the vendor at collection with zero platform commission.',
      },
    ],
    supplierStepsTitle: 'For suppliers',
    supplierSteps: [
      {
        title: '1. List your surplus',
        body: 'Publish from your personal account (up to 3 retail offers) or through a verified personal or approved organization vendor profile.',
      },
      {
        title: '2. Coordinate pickup',
        body: 'Choose instant reservation or manual approval per wholesale listing. Track confirmed pickups in one clear queue.',
      },
      {
        title: '3. Hand over accurately',
        body: 'Verify the collector reference, record actual quantity collected and issue one final receipt to both sides.',
      },
    ],
    faqTitle: 'Common questions',
    faqs: [
      {
        q: 'Who can claim free donations?',
        a: 'Both signed-in individuals and approved community organizations can claim free retail or wholesale donations. Donations always have zero food price and zero platform fee.',
      },
      {
        q: 'Do I need to register a business to buy wholesale or sell retail?',
        a: 'No. Any signed-in person can buy wholesale at or above the listing minimum (or the full smaller remainder). Individuals with a verified email can publish up to 3 active retail offers; wholesale publishing requires manual operator verification.',
      },
      {
        q: 'What happens if a pickup is missed?',
        a: 'Both sides can report what happened independently. Conflicts go to operator review, and unanswered cases escalate after 48 hours. Neither party is penalized from an unresolved case.',
      },
    ],
  },
  auth: {
    signInTitle: 'Sign in to AgriLoop',
    signUpTitle: 'Create your account',
    forgotTitle: 'Reset your password',
    googleButton: 'Continue with Google',
    noPhoneNote: 'Email/password and Google sign-in are supported for the MVP. Phone sign-in is deferred.',
    fictionalNotice: 'Use fictional details only during the simulated demo. Do not upload identity documents or NIC numbers.',
  },
  demoPersonas: [
    { email: 'nimali@demo.agriloop.lk', label: 'Nimali Perera', summary: 'Multi-role: Verified Personal Vendor · Bakery Manager · Kitchen Collector' },
    { email: 'rohan@demo.agriloop.lk', label: 'Rohan Silva', summary: 'Owner · Lanka Fresh Bakery (Approved Vendor Org)' },
    { email: 'kasun@demo.agriloop.lk', label: 'Kasun Jayawardena', summary: 'Staff · Lanka Fresh Bakery (Publish & Verify only)' },
    { email: 'amara@demo.agriloop.lk', label: 'Amara Wickramasinghe', summary: 'Owner · Colombo Community Kitchen (Approved Recipient)' },
    { email: 'suresh@demo.agriloop.lk', label: 'Suresh Bandara', summary: 'Collector · Assigned to fixture pickup AGRI-DEMO-7K4M' },
    { email: 'dilshan@demo.agriloop.lk', label: 'Dilshan Karunaratne', summary: 'Owner · Peliyagoda Wholesale Co-op (Pending Vendor Org)' },
    { email: 'kavindi@demo.agriloop.lk', label: 'Kavindi Gunawardena', summary: 'Buyer & Basic Unverified Personal Vendor (3 retail slots)' },
    { email: 'operator@demo.agriloop.lk', label: 'Priya Fernando', summary: 'Platform Operator · Reviews & Transfers' },
  ],
  roles: {
    OWNER: 'Owner',
    MANAGER: 'Manager',
    STAFF: 'Staff',
    COLLECTOR: 'Collector',
  },
  statuses: {
    PENDING: 'Pending review',
    APPROVED: 'Approved',
    DECLINED: 'Declined',
    SUSPENDED: 'Suspended',
    UNVERIFIED: 'Unverified (basic retail)',
    VERIFIED: 'Verified',
  },
} as const;

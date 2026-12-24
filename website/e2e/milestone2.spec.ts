import { expect, test } from '@playwright/test';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';

async function resetDemoFixtures(request: import('@playwright/test').APIRequestContext) {
  const tokRes = await request.post(`${API_BASE}/api/v1/auth/demo-token`, {
    data: { email: 'operator@demo.agriloop.lk' },
  });
  expect(tokRes.ok()).toBeTruthy();
  const { accessToken } = (await tokRes.json()) as { accessToken: string };

  const resetRes = await request.post(`${API_BASE}/api/v1/demo/reset`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Idempotency-Key': `pw-reset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  expect(resetRes.ok()).toBeTruthy();
}

test.describe('Milestone 2: Publish, Discover, SSR SEO & Live Realtime Updates', () => {
  test.describe.configure({ mode: 'serial' });

  test('renders meaningful initial SSR HTML without JavaScript, canonical links, noindex and zero private fields', async ({
    browser,
    request,
  }) => {
    await resetDemoFixtures(request);

    const noJsContext = await browser.newContext({ javaScriptEnabled: false });
    const page = await noJsContext.newPage();

    // 1. Home
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Help good food find a home' })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

    // 2. Marketplace without JS: renders seeded retail offers & ordinary links
    await page.goto('/marketplace?area=dehiwala');
    await expect(page.getByRole('heading', { name: 'Browse surplus food' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Free soft roll bags (Demo)' })).toBeVisible();
    // Canonical omits filter query parameters
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/marketplace$/);
    const marketplaceHtml = await page.content();
    expect(marketplaceHtml).not.toContain('Side door');
    expect(marketplaceHtml).not.toContain('Rear bakery counter');
    expect(marketplaceHtml).not.toContain('+94');

    // 3. Follow ordinary link to Offer detail without JS
    await page.getByRole('link', { name: 'Free soft roll bags (Demo)' }).click();
    await expect(page).toHaveURL(/\/offers\/80000000-0000-4000-8000-000000000002/);
    await expect(page.getByRole('heading', { name: 'Free soft roll bags (Demo)' })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/offers\/80000000-0000-4000-8000-000000000002$/,
    );
    const offerHtml = await page.content();
    expect(offerHtml).not.toContain('Side door of 42 Galle Road');
    expect(offerHtml).not.toContain('+94');

    // 4. Follow ordinary link to Public Vendor Profile without JS
    await page.getByRole('link', { name: 'Lanka Fresh Bakery (Demo)' }).first().click();
    await expect(page).toHaveURL(/\/vendors\/30000000-0000-4000-8000-000000000002/);
    await expect(
      page.getByRole('heading', { name: 'Lanka Fresh Bakery (Demo)' }),
    ).toBeVisible();
    const vendorHtml = await page.content();
    expect(vendorHtml).not.toContain('DEMO-PV-10428');
    expect(vendorHtml).not.toContain('+94');

    // 5. Expired link renders "This offer is no longer available." without reservation controls and offers alternatives
    await page.goto('/offers/80000000-0000-4000-8000-000000000001');
    await expect(
      page.getByRole('heading', { name: 'This offer is no longer available.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Free soft roll bags (Demo)' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Reserve/i })).toHaveCount(0);

    // 6. Demo sitemap omits fictional URLs when NEXT_PUBLIC_ALLOW_INDEXING=false
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.ok()).toBeTruthy();
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain('80000000-0000-4000-8000-000000000002');

    await noJsContext.close();
  });

  test('supports stream switch, Free filter, local-only location suggestion, denial & out-of-area fallback without sending coordinates', async ({
    browser,
    request,
  }) => {
    await resetDemoFixtures(request);

    // Context 1: Geolocation inside Dehiwala (6.852, 79.865)
    const geoContext = await browser.newContext({
      permissions: ['geolocation'],
      geolocation: { latitude: 6.852, longitude: 79.865 },
    });
    const page = await geoContext.newPage();

    const apiUrls: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/')) {
        apiUrls.push(req.url());
      }
    });

    await page.goto('/marketplace');
    await expect(page.getByRole('link', { name: 'Rice and curry packs (Demo)' })).toBeVisible();

    // Open filters drawer if on tablet/mobile
    const drawerBtn = page.getByRole('button', { name: /Filters & area/i });
    if (await drawerBtn.isVisible()) {
      await drawerBtn.click();
    }

    // Tap "Use my location" -> must prompt for confirmation before changing filter
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByText('Suggested area: Dehiwala')).toBeVisible();
    // Maharagama offer is still visible until confirmed
    await expect(page.getByRole('link', { name: 'Rice and curry packs (Demo)' })).toBeVisible();

    await page.getByRole('button', { name: 'Confirm Dehiwala' }).click();
    await expect(page.getByRole('link', { name: 'Free soft roll bags (Demo)' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rice and curry packs (Demo)' })).toHaveCount(0);

    // Switch to Wholesale on the same page -> keeps Dehiwala area filter!
    await page.getByRole('link', { name: 'Wholesale lots' }).click();
    await expect(
      page.getByRole('link', { name: 'Day-old bread crates, 30 kg (Demo)' }),
    ).toBeVisible();
    await expect(page.getByText('Instant reservation')).toBeVisible();

    // Switch to out-of-coverage coordinates (Kandy: 7.2906, 80.6337) -> leaves Dehiwala intact
    await geoContext.setGeolocation({ latitude: 7.2906, longitude: 80.6337 });
    if ((await drawerBtn.isVisible()) && !(await page.getByRole('button', { name: 'Use my location' }).isVisible())) {
      await drawerBtn.click();
    }
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByText(/outside the Colombo demo coverage areas/i)).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Day-old bread crates, 30 kg (Demo)' }),
    ).toBeVisible();

    // Assert zero coordinates ever appeared in any API URL
    for (const url of apiUrls) {
      expect(url).not.toContain('6.852');
      expect(url).not.toContain('79.865');
      expect(url).not.toContain('7.2906');
    }
    await geoContext.close();

    // Context 2: Geolocation denied -> fallback message & manual selection works
    const deniedContext = await browser.newContext({ permissions: [] });
    const deniedPage = await deniedContext.newPage();
    await deniedPage.goto('/marketplace');
    const deniedDrawer = deniedPage.getByRole('button', { name: /Filters & area/i });
    if (await deniedDrawer.isVisible()) {
      await deniedDrawer.click();
    }
    await deniedPage.getByRole('button', { name: 'Use my location' }).click();
    await expect(deniedPage.getByText(/Choose any pickup area manually/i)).toBeVisible();
    await deniedPage.getByRole('link', { name: 'Free', exact: true }).click();
    await expect(deniedPage.getByRole('link', { name: 'Free soft roll bags (Demo)' })).toBeVisible();
    await expect(deniedPage.getByRole('link', { name: 'Rice and curry packs (Demo)' })).toHaveCount(0);
    await deniedContext.close();
  });

  test('restores direct offer link & quantity after sign-in without auto-reserving, and exposes mobile vendor entry', async ({
    page,
    request,
  }) => {
    await resetDemoFixtures(request);

    await page.goto('/offers/80000000-0000-4000-8000-000000000003?qty=3');
    await expect(page.getByRole('heading', { name: 'Rice and curry packs (Demo)' })).toBeVisible();
    await expect(page.getByText('LKR 1,200')).toBeVisible();

    await page.getByRole('link', { name: /Sign in to reserve/i }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in/);

    await page.getByRole('button', { name: /Amara Wickramasinghe/i }).click();
    await expect(page).toHaveURL(/\/offers\/80000000-0000-4000-8000-000000000003\?qty=3/);
    // Quantity 3 is preserved and deliberate action button is still required (not auto-submitted)
    await expect(page.getByRole('button', { name: 'Reserve 3 bundles' })).toBeVisible();
  });

  test('Exit check: publishes from vendor browser, appears live in separate shopper browser without GPS or reload, blocks wrong-vendor edit and handles withdrawal/disconnect', async ({
    browser,
    request,
  }) => {
    await resetDemoFixtures(request);

    // Separate Browser 1 (Vendor) and Browser 2 (Shopper without GPS)
    const vendorContext = await browser.newContext({ permissions: [] });
    const shopperContext = await browser.newContext({ permissions: [] });
    const rivalVendorContext = await browser.newContext({ permissions: [] });

    const vendorPage = await vendorContext.newPage();
    const shopperPage = await shopperContext.newPage();
    const rivalPage = await rivalVendorContext.newPage();

    const uniqueTitle = `Live Cinnamon Buns ${Date.now()}`;

    // Shopper opens Dehiwala marketplace BEFORE vendor publishes (no GPS)
    await shopperPage.goto('/marketplace?area=dehiwala');
    await expect(shopperPage.getByRole('heading', { name: 'Browse surplus food' })).toBeVisible();
    await expect(shopperPage.getByText(uniqueTitle)).toHaveCount(0);

    // Vendor signs in as Rohan (Owner of Lanka Fresh Bakery), switches to Lanka Fresh Bakery, and publishes
    await vendorPage.goto('/auth/sign-in?next=/account');
    await vendorPage.getByRole('button', { name: /Rohan Silva/i }).click();
    await expect(vendorPage).toHaveURL(/\/account$/);
    await expect(vendorPage.getByRole('heading', { name: 'Active context' })).toBeVisible();
    await vendorPage.getByRole('button', { name: /Lanka Fresh Bakery/i }).click();

    await vendorPage.goto('/sell');
    await expect(vendorPage.getByText(/Owning vendor: Lanka Fresh Bakery/i)).toBeVisible();
    await vendorPage.getByRole('button', { name: 'Create offer' }).first().click();

    // Step 1: Food
    await vendorPage.getByLabel('Offer title').fill(uniqueTitle);
    await vendorPage.getByLabel(/Contents & handling description/i).fill(
      'Warm fictional cinnamon buns packed in paper bags of four.',
    );
    await vendorPage.getByLabel(/Allergens & ingredients note/i).fill(
      'Contains wheat, milk and cinnamon (fictional).',
    );
    await vendorPage.getByRole('button', { name: /Next step/i }).click();

    // Step 2: Terms
    await vendorPage.getByLabel(/Offered bundles/i).fill('5');
    await vendorPage.getByLabel(/Sale price in LKR/i).fill('300');
    await vendorPage.getByRole('button', { name: /Next step/i }).click();

    // Step 3: Collection
    await vendorPage.getByLabel('Public pickup area').selectOption('dehiwala');
    await vendorPage.getByLabel(/Private pickup directions/i).fill(
      'PRIVATE-COUNTER-77, 42 Galle Road, Dehiwala',
    );
    await vendorPage.getByRole('button', { name: /Next step/i }).click();

    // Step 4: Preview & Publish
    await expect(vendorPage.getByText('Exact public catalog card preview')).toBeVisible();
    await vendorPage.getByRole('button', { name: 'Publish offer' }).click();
    await expect(vendorPage.getByText('Live on the public marketplace')).toBeVisible();

    const liveOfferHref = await vendorPage
      .getByRole('link', { name: 'View live offer' })
      .first()
      .getAttribute('href');
    expect(liveOfferHref).toMatch(/^\/offers\/[0-9a-f-]{36}$/i);
    const offerId = liveOfferHref!.split('/offers/')[1];

    // Shopper browser automatically receives the new offer WITHOUT manual reload!
    await expect(shopperPage.getByRole('link', { name: uniqueTitle })).toBeVisible({
      timeout: 10_000,
    });

    // Shopper opens the new offer without GPS and verifies private directions are hidden
    await shopperPage.getByRole('link', { name: uniqueTitle }).click();
    await expect(shopperPage.getByRole('heading', { name: uniqueTitle })).toBeVisible();
    await expect(shopperPage.getByText('5 bundles available')).toBeVisible();
    expect(await shopperPage.content()).not.toContain('PRIVATE-COUNTER-77');

    // Different vendor (Kavindi) cannot edit Rohan's offer
    await rivalPage.goto('/auth/sign-in?next=/account');
    await rivalPage.getByRole('button', { name: /Kavindi Gunawardena/i }).click();
    await expect(rivalPage).toHaveURL(/\/account$/);
    await expect(rivalPage.getByRole('heading', { name: 'Active context' })).toBeVisible();
    await rivalPage.goto(`/sell?draft=${offerId}`);
    await expect(rivalPage.locator('main').getByRole('alert')).toContainText(
      /Offer not found|different vendor/i,
    );

    // Vendor withdraws the offer -> Shopper's open offer page automatically transitions to unavailable!
    await vendorPage.goto('/sell');
    const offerRow = vendorPage.locator('div', { hasText: uniqueTitle }).first();
    await offerRow.getByRole('button', { name: 'Withdraw' }).first().click();
    await vendorPage.getByRole('button', { name: 'Confirm withdrawal' }).click();

    await expect(
      shopperPage.getByRole('heading', { name: 'This offer is no longer available.' }),
    ).toBeVisible({
      timeout: 10_000,
    });
    await expect(shopperPage.locator('[aria-live="polite"]')).toHaveText(
      'This offer is no longer available.',
    );

    // Simulate live connection loss -> surfaces 30s fallback banner & Refresh now
    const disconnectPage = await shopperContext.newPage();
    await disconnectPage.route('**/api/v1/revisions/stream', (route) => route.abort('failed'));
    await disconnectPage.goto('/marketplace');
    await expect(
      disconnectPage.getByText('Live updates paused. Checking every 30 seconds.'),
    ).toBeVisible();
    await expect(disconnectPage.getByRole('button', { name: 'Refresh now' })).toBeVisible();

    await vendorContext.close();
    await shopperContext.close();
    await rivalVendorContext.close();
  });
});

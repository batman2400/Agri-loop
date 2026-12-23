import { expect, test } from '@playwright/test';

test('home renders mission copy, demo banner and noindex meta', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Demo · Fictional food and payments')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Help good food find a home' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse food' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sell or Donate' }).first()).toBeVisible();

  const robots = await page.locator('meta[name="robots"]').getAttribute('content');
  expect(robots).toContain('noindex');
});

test('sign-in page omits phone auth and exposes email and Google sign-in', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByLabel('Phone')).toHaveCount(0);
});

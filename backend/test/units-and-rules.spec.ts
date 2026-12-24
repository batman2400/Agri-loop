import {
  bulkTotalMinor,
  displayQuantity,
  effectiveMinimumGrams,
  isRemainderOnly,
  kgToGrams,
  lkrToMinor,
  parseScaledDecimal,
  retailTotalMinor,
} from '../src/common/domain/units';
import {
  collectPublicationIssues,
  type ListingDraftState,
} from '../src/modules/listings/listing-rules';

describe('Milestone 2 Domain Units, Rounding & Publication Rules', () => {
  const now = new Date('2026-12-24T06:00:00.000Z');

  function validRetailDraft(): ListingDraftState {
    return {
      stream: 'RETAIL',
      mode: 'SALE',
      confirmationPolicy: null,
      title: 'Evening Bread Bundle',
      description: 'Assorted loaves and buns packed for collection.',
      areaKey: 'dehiwala',
      privateDirections: 'Rear counter at 42 Galle Road.',
      loadingNotes: null,
      formDetails: { allergenNote: 'Contains wheat and dairy' },
      unitPriceMinor: 25000,
      minOrderQty: null,
      pickupStartAt: new Date('2026-12-24T11:30:00.000Z'),
      pickupEndAt: new Date('2026-12-24T13:30:00.000Z'),
      eligibilityCutoffAt: new Date('2026-12-24T13:30:00.000Z'),
      categoryPolicyId: '60000000-0000-4000-8000-000000000001',
      categoryFormSchema: { requiresAllergenNote: true, unit: 'bundle' },
      offeredQty: 6,
    };
  }

  function validWholesaleDraft(): ListingDraftState {
    return {
      stream: 'WHOLESALE',
      mode: 'SALE',
      confirmationPolicy: 'MANUAL',
      title: 'Grade-B Carrots, 80 kg',
      description: 'Sound crated carrots for bulk kitchen pickup.',
      areaKey: 'peliyagoda',
      privateDirections: 'Stall 14B rear loading bay.',
      loadingNotes: 'Bring covered food-grade crates and vehicle with tailgate.',
      formDetails: null,
      unitPriceMinor: 10000,
      minOrderQty: 10000,
      pickupStartAt: new Date('2026-12-24T08:00:00.000Z'),
      pickupEndAt: new Date('2026-12-24T12:00:00.000Z'),
      eligibilityCutoffAt: new Date('2026-12-24T12:00:00.000Z'),
      categoryPolicyId: '60000000-0000-4000-8000-000000000002',
      categoryFormSchema: { requiresLoadingNotes: true, unit: 'g' },
      offeredQty: 80000,
    };
  }

  it('parses scaled decimals accurately and rejects extra decimals, negatives and fractions on retail', () => {
    expect(parseScaledDecimal('6', 0)).toBe(6);
    expect(parseScaledDecimal('2.5', 0)).toBeNull();
    expect(parseScaledDecimal('-1', 0)).toBeNull();
    expect(kgToGrams('10')).toBe(10000);
    expect(kgToGrams('9.999')).toBe(9999);
    expect(kgToGrams('9.9999')).toBeNull();
    expect(kgToGrams('-0.5')).toBeNull();
    expect(lkrToMinor('250')).toBe(25000);
    expect(lkrToMinor('250.55')).toBe(25055);
    expect(lkrToMinor('250.555')).toBeNull();
    expect(displayQuantity('WHOLESALE', 27500)).toBe(27.5);
    expect(displayQuantity('RETAIL', 4)).toBe(4);
  });

  it('rounds wholesale totals once (rate * grams / 1000, halves up) and keeps retail exact', () => {
    expect(retailTotalMinor(25000, 2)).toBe(50000);
    // 27 kg at LKR 100/kg -> LKR 2,700.00 (270,000 minor)
    expect(bulkTotalMinor(10000, 27000)).toBe(270000);
    // Half-up boundary: 100 minor/kg * 5 g / 1000 = 0.5 -> 1 minor
    expect(bulkTotalMinor(100, 5)).toBe(1);
    // Below half: 100 minor/kg * 4 g / 1000 = 0.4 -> 0 minor
    expect(bulkTotalMinor(100, 4)).toBe(0);
    // 333 minor/kg * 1500 g / 1000 = 499.5 -> 500 minor
    expect(bulkTotalMinor(333, 1500)).toBe(500);
  });

  it('computes effective wholesale minimum and remainder-only flag accurately', () => {
    expect(effectiveMinimumGrams(20000, 50000)).toBe(20000);
    expect(isRemainderOnly(20000, 50000)).toBe(false);
    expect(effectiveMinimumGrams(20000, 10000)).toBe(10000);
    expect(isRemainderOnly(20000, 10000)).toBe(true);
    expect(isRemainderOnly(20000, 0)).toBe(false);
  });

  it('validates retail and wholesale publication completeness, windows, donation zero-price and policy schema', () => {
    expect(collectPublicationIssues(validRetailDraft(), now)).toEqual([]);
    expect(collectPublicationIssues(validWholesaleDraft(), now)).toEqual([]);

    // Missing allergen note required by category policy schema
    const missingAllergen = { ...validRetailDraft(), formDetails: {} };
    expect(collectPublicationIssues(missingAllergen, now).map((i) => i.code)).toContain(
      'ALLERGEN_NOTE_REQUIRED',
    );

    // Donation with non-zero price or sale with zero price
    const badDonation = { ...validRetailDraft(), mode: 'DONATION' as const, unitPriceMinor: 100 };
    expect(collectPublicationIssues(badDonation, now).map((i) => i.code)).toContain(
      'DONATION_PRICE_FORBIDDEN',
    );
    const freeSale = { ...validRetailDraft(), unitPriceMinor: 0 };
    expect(collectPublicationIssues(freeSale, now).map((i) => i.code)).toContain('PRICE_REQUIRED');

    // Wholesale missing confirmation policy, loading notes, or minimum > stock
    const badWholesale = {
      ...validWholesaleDraft(),
      confirmationPolicy: null,
      loadingNotes: '   ',
      minOrderQty: 90000,
    };
    const codes = collectPublicationIssues(badWholesale, now).map((i) => i.code);
    expect(codes).toEqual(
      expect.arrayContaining(['POLICY_REQUIRED', 'MINIMUM_EXCEEDS_STOCK', 'LOADING_NOTES_REQUIRED']),
    );

    // Invalid windows: start >= end, end in past, cutoff < end
    const badWindow = {
      ...validRetailDraft(),
      pickupStartAt: new Date('2026-12-24T14:00:00.000Z'),
      pickupEndAt: new Date('2026-12-24T13:00:00.000Z'),
      eligibilityCutoffAt: new Date('2026-12-24T12:30:00.000Z'),
    };
    expect(collectPublicationIssues(badWindow, now).map((i) => i.code)).toEqual(
      expect.arrayContaining(['WINDOW_INVALID', 'CUTOFF_INVALID']),
    );

    // Zero stock and hidden directions missing
    const zeroStock = { ...validRetailDraft(), offeredQty: 0, privateDirections: '  ' };
    expect(collectPublicationIssues(zeroStock, now).map((i) => i.code)).toEqual(
      expect.arrayContaining(['QUANTITY_REQUIRED', 'DIRECTIONS_REQUIRED']),
    );
  });
});

import { isKnownArea } from '../../common/domain/areas';
import {
  MAX_RETAIL_BUNDLES,
  MAX_TOTAL_MINOR,
  MAX_UNIT_PRICE_MINOR,
  MAX_WHOLESALE_GRAMS,
  bulkTotalMinor,
} from '../../common/domain/units';

export interface ListingIssue {
  field: string;
  code: string;
  message: string;
}

export interface ListingDraftState {
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  confirmationPolicy: 'INSTANT' | 'MANUAL' | null;
  title: string;
  description: string;
  areaKey: string;
  privateDirections: string;
  loadingNotes: string | null;
  formDetails: Record<string, unknown> | null;
  unitPriceMinor: number;
  minOrderQty: number | null;
  pickupStartAt: Date | null;
  pickupEndAt: Date | null;
  eligibilityCutoffAt: Date | null;
  categoryPolicyId: string | null;
  categoryFormSchema: Record<string, unknown> | null;
  offeredQty: number;
}

/**
 * Field-level check of whether a draft can be published (docs/02 "Inputs and boundaries" P02).
 * Independent of authority and listing caps, which are checked under lock by the service.
 * A draft with issues stays a draft; the wizard shows them next to the matching step.
 */
export function collectPublicationIssues(draft: ListingDraftState, now: Date): ListingIssue[] {
  const issues: ListingIssue[] = [];
  const add = (field: string, code: string, message: string) => issues.push({ field, code, message });

  if (draft.title.trim().length < 3) {
    add('title', 'TITLE_REQUIRED', 'Add a descriptive title of at least 3 characters.');
  }
  if (!draft.categoryPolicyId) {
    add('categoryCode', 'CATEGORY_REQUIRED', 'Choose a category.');
  }
  if (draft.description.trim().length === 0) {
    add('description', 'DESCRIPTION_REQUIRED', 'Describe what will be collected.');
  }

  const formSchema = draft.categoryFormSchema ?? {};
  const details = draft.formDetails ?? {};
  if (formSchema.requiresAllergenNote === true) {
    const note = details.allergenNote;
    if (typeof note !== 'string' || note.trim().length === 0) {
      add('formDetails.allergenNote', 'ALLERGEN_NOTE_REQUIRED', 'Add an allergen and ingredients note for this category.');
    }
  }

  if (draft.offeredQty <= 0) {
    add('quantity', 'QUANTITY_REQUIRED', 'Enter a quantity greater than zero.');
  } else if (draft.stream === 'RETAIL' && draft.offeredQty > MAX_RETAIL_BUNDLES) {
    add('quantity', 'QUANTITY_TOO_LARGE', `Retail offers are limited to ${MAX_RETAIL_BUNDLES} bundles.`);
  } else if (draft.stream === 'WHOLESALE' && draft.offeredQty > MAX_WHOLESALE_GRAMS) {
    add('quantity', 'QUANTITY_TOO_LARGE', 'Wholesale lots are limited to 100,000 kg in the demo.');
  }

  if (draft.mode === 'SALE') {
    if (draft.unitPriceMinor <= 0) {
      add('priceLkr', 'PRICE_REQUIRED', 'Enter a sale price greater than zero.');
    } else if (draft.unitPriceMinor > MAX_UNIT_PRICE_MINOR) {
      add('priceLkr', 'PRICE_TOO_LARGE', 'The demo price limit is LKR 100,000 per unit.');
    } else if (draft.offeredQty > 0) {
      const total =
        draft.stream === 'WHOLESALE'
          ? bulkTotalMinor(draft.unitPriceMinor, draft.offeredQty)
          : draft.unitPriceMinor * draft.offeredQty;
      if (total > MAX_TOTAL_MINOR) {
        add('priceLkr', 'TOTAL_TOO_LARGE', 'The total value of this lot exceeds the demo limit.');
      }
    }
  } else if (draft.unitPriceMinor !== 0) {
    add('priceLkr', 'DONATION_PRICE_FORBIDDEN', 'Donations are always free. Clear the price.');
  }

  if (draft.stream === 'WHOLESALE') {
    if (draft.confirmationPolicy === null) {
      add('confirmationPolicy', 'POLICY_REQUIRED', 'Choose instant reservation or vendor approval before publishing.');
    }
    if (draft.minOrderQty === null || draft.minOrderQty <= 0) {
      add('minimumKg', 'MINIMUM_REQUIRED', 'Set a bulk minimum greater than zero.');
    } else if (draft.offeredQty > 0 && draft.minOrderQty > draft.offeredQty) {
      add('minimumKg', 'MINIMUM_EXCEEDS_STOCK', 'The minimum cannot be larger than the offered quantity.');
    }
    if (!draft.loadingNotes || draft.loadingNotes.trim().length === 0) {
      add('loadingNotes', 'LOADING_NOTES_REQUIRED', 'Add loading details (access, equipment, packaging).');
    }
  } else {
    if (draft.minOrderQty !== null) {
      add('minimumKg', 'MINIMUM_NOT_ALLOWED', 'Retail offers are reserved in whole bundles without a minimum.');
    }
    if (draft.confirmationPolicy !== null) {
      add('confirmationPolicy', 'POLICY_NOT_ALLOWED', 'Retail bundles are always reserved immediately.');
    }
  }

  if (!isKnownArea(draft.areaKey)) {
    add('areaKey', 'AREA_REQUIRED', 'Choose a pickup area.');
  }
  if (draft.privateDirections.trim().length === 0) {
    add('privateDirections', 'DIRECTIONS_REQUIRED', 'Add private pickup directions (shown only to confirmed collectors).');
  }

  const { pickupStartAt: start, pickupEndAt: end, eligibilityCutoffAt: cutoff } = draft;
  if (!start || !end) {
    add('pickupWindow', 'WINDOW_REQUIRED', 'Set the pickup start and end time.');
  } else {
    if (start.getTime() >= end.getTime()) {
      add('pickupEndAt', 'WINDOW_INVALID', 'The pickup window must end after it starts.');
    }
    if (end.getTime() <= now.getTime()) {
      add('pickupEndAt', 'WINDOW_IN_PAST', 'The pickup window must end in the future.');
    }
    if (!cutoff || cutoff.getTime() < end.getTime()) {
      add('eligibilityCutoffAt', 'CUTOFF_INVALID', 'The eligibility cut-off cannot be earlier than the pickup end.');
    }
  }

  return issues;
}

export function isWholesaleOnlyAction(stream: 'RETAIL' | 'WHOLESALE'): boolean {
  return stream === 'WHOLESALE';
}

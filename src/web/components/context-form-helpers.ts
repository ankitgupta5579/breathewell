/**
 * Helper utilities for household context form state, validation, and error feedback.
 */

import { userContextSchema } from '@shared/schemas.js';
import type { UserContext } from '@shared/types.js';

import { setText } from '../utils/dom.js';

type RequiredChipField = 'healthConditions' | 'homeType' | 'commuteMode';

const REQUIRED_CHIP_LABELS: Readonly<Record<RequiredChipField, string>> = {
  healthConditions: 'Health conditions in household',
  homeType: 'Type of home',
  commuteMode: 'Primary commute mode',
};

const REQUIRED_CHIP_SINGLE_ERRORS: Readonly<Record<RequiredChipField, string>> = {
  healthConditions: 'Select at least one health condition option.',
  homeType: 'Select your type of home.',
  commuteMode: 'Select your primary commute mode.',
};

/** Result of parsing and validating the context form. */
export type ContextFormParseResult =
  | { readonly success: true; readonly data: UserContext }
  | {
      readonly success: false;
      readonly error: string;
      readonly missingFields?: readonly string[];
    };

/**
 * Configures mutually exclusive selection between "None" and other health condition checkboxes.
 * @param form - Context form element containing health condition checkboxes.
 */
export function setupHealthConditionsExclusive(form: HTMLFormElement): void {
  const none = form.querySelector<HTMLInputElement>('#healthConditions-none');
  const others = Array.from(
    form.querySelectorAll<HTMLInputElement>('input[name="healthConditions"]:not([value="none"])'),
  );
  if (!none) {
    return;
  }
  none.addEventListener('change', () => {
    if (none.checked) {
      others.forEach((other) => {
        other.checked = false;
      });
    }
  });
  others.forEach((other) => {
    other.addEventListener('change', () => {
      if (other.checked) {
        none.checked = false;
      }
    });
  });
}

/** Reads a non-empty string field from FormData with a default fallback. */
function readFormString(formData: FormData, key: string, fallback: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' && raw.length > 0 ? raw : fallback;
}

/** Finds missing required chip groups on the household form before schema parsing. */
function findMissingChipFields(formData: FormData): RequiredChipField[] {
  const missing: RequiredChipField[] = [];
  if (formData.getAll('healthConditions').length === 0) {
    missing.push('healthConditions');
  }
  if (!formData.get('homeType')) {
    missing.push('homeType');
  }
  if (!formData.get('commuteMode')) {
    missing.push('commuteMode');
  }
  return missing;
}

/** Builds a readable validation message from missing chip group keys. */
function formatMissingFieldsError(missing: readonly RequiredChipField[]): string {
  if (missing.length === 1 && missing[0]) {
    return REQUIRED_CHIP_SINGLE_ERRORS[missing[0]];
  }
  const labels = missing.map((field) => REQUIRED_CHIP_LABELS[field]).join(', ');
  return `Complete required selections: ${labels}.`;
}

/** Shows validation message, marks missing fieldsets invalid, and focuses first missing control. */
export function showFormValidationFeedback(
  form: HTMLFormElement,
  hintEl: HTMLElement | null,
  error: string,
  missingFields: readonly string[] = [],
): void {
  if (hintEl) {
    hintEl.classList.add('is-error');
    setText(hintEl, error);
  }
  let firstMissingControl: HTMLInputElement | null = null;
  for (const field of missingFields) {
    const group = form.querySelector<HTMLElement>(`fieldset[data-field="${field}"]`);
    if (group) {
      group.classList.add('is-invalid');
      group.setAttribute('aria-invalid', 'true');
      firstMissingControl ??= group.querySelector<HTMLInputElement>('input');
    }
  }
  firstMissingControl?.focus();
}

/** Clears invalid styling on a form group and invokes callback when all fields become valid. */
export function handleFieldValidationChange(
  form: HTMLFormElement,
  hintEl: HTMLElement | null,
  target: EventTarget | null,
  onAllResolved: () => void,
): void {
  if (target instanceof HTMLInputElement && target.name) {
    const group = form.querySelector<HTMLElement>(`fieldset[data-field="${target.name}"]`);
    if (group) {
      group.classList.remove('is-invalid');
      group.removeAttribute('aria-invalid');
    }
  }
  if (hintEl?.classList.contains('is-error') && parseContextFormData(form).success) {
    onAllResolved();
  }
}

/**
 * Extracts and validates household context fields using {@link userContextSchema}.
 * @param form - Submitted context form element.
 * @returns Validated context payload or a human-readable validation error message.
 */
export function parseContextFormData(form: HTMLFormElement): ContextFormParseResult {
  const formData = new FormData(form);
  const missing = findMissingChipFields(formData);
  if (missing.length > 0) {
    return {
      success: false,
      error: formatMissingFieldsError(missing),
      missingFields: missing,
    };
  }

  const parsed = userContextSchema.safeParse({
    childAgeGroup: formData.get('childAgeGroup'),
    healthConditions: formData.getAll('healthConditions'),
    homeType: formData.get('homeType'),
    commuteMode: formData.get('commuteMode'),
    activityLevel: readFormString(formData, 'activityLevel', 'moderate'),
    heatingSource: readFormString(formData, 'heatingSource', 'electric'),
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Complete required household questions.',
    };
  }

  return { success: true, data: parsed.data };
}

export type FormFieldErrors = Record<string, string>;

type ValidatableField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isValidatableField(element: Element): element is ValidatableField {
  return element instanceof HTMLInputElement
    || element instanceof HTMLSelectElement
    || element instanceof HTMLTextAreaElement;
}

function getFieldMessage(field: ValidatableField): string {
  const { validity } = field;
  if (validity.valueMissing) return 'এই ঘরটি পূরণ করুন।';
  if (validity.typeMismatch) {
    if (field instanceof HTMLInputElement && field.type === 'email') return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    if (field instanceof HTMLInputElement && field.type === 'url') return 'সঠিক ওয়েব ঠিকানা লিখুন।';
    return 'সঠিক মান লিখুন।';
  }
  if (validity.tooShort) {
    const minLength = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
      ? field.minLength
      : 0;
    return `কমপক্ষে ${minLength} অক্ষর লিখুন।`;
  }
  if (validity.tooLong) {
    const maxLength = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
      ? field.maxLength
      : 0;
    return `সর্বোচ্চ ${maxLength} অক্ষর লিখুন।`;
  }
  if (validity.rangeUnderflow) {
    const min = field instanceof HTMLInputElement ? field.min : '';
    return `কমপক্ষে ${min} মান লিখুন।`;
  }
  if (validity.rangeOverflow) {
    const max = field instanceof HTMLInputElement ? field.max : '';
    return `${max} বা তার কম মান লিখুন।`;
  }
  if (validity.stepMismatch) return 'সঠিক মান লিখুন।';
  if (validity.patternMismatch) return 'নির্ধারিত বিন্যাসে লিখুন।';
  return 'এই তথ্যটি যাচাই করুন।';
}

export function validateFormFields(form: HTMLFormElement): FormFieldErrors {
  const errors: FormFieldErrors = {};
  for (const element of Array.from(form.elements)) {
    if (!isValidatableField(element) || !element.willValidate || element.validity.valid) continue;
    const key = element.name || element.id;
    if (key && !errors[key]) errors[key] = getFieldMessage(element);
  }
  return errors;
}

export function fieldErrorId(key: string) {
  return `${key.replace(/[^a-zA-Z0-9_-]/g, '-')}-error`;
}

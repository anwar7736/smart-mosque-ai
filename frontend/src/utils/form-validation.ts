export type FormFieldErrors = Record<string, string>;

type ValidatableField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isValidatableField(element: Element): element is ValidatableField {
  return element instanceof HTMLInputElement
    || element instanceof HTMLSelectElement
    || element instanceof HTMLTextAreaElement;
}

function getFieldMessage(field: ValidatableField): string {
  const { validity } = field;
  if (validity.valueMissing) return 'This field is required.';
  if (validity.typeMismatch) {
    if (field instanceof HTMLInputElement && field.type === 'email') return 'Enter a valid email address.';
    if (field instanceof HTMLInputElement && field.type === 'url') return 'Enter a valid URL.';
    return 'Enter a valid value.';
  }
  if (validity.tooShort) {
    const minLength = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
      ? field.minLength
      : 0;
    return `Enter at least ${minLength} characters.`;
  }
  if (validity.tooLong) {
    const maxLength = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
      ? field.maxLength
      : 0;
    return `Enter no more than ${maxLength} characters.`;
  }
  if (validity.rangeUnderflow) {
    const min = field instanceof HTMLInputElement ? field.min : '';
    return `Enter a value of at least ${min}.`;
  }
  if (validity.rangeOverflow) {
    const max = field instanceof HTMLInputElement ? field.max : '';
    return `Enter a value no greater than ${max}.`;
  }
  if (validity.stepMismatch) return 'Enter a valid value.';
  if (validity.patternMismatch) return 'Enter a value in the required format.';
  return 'Check this value.';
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

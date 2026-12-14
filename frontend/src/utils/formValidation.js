export function getFieldErrors(error, fieldAliases = {}) {
  const validationErrors = error?.response?.data?.errors;
  if (!validationErrors || typeof validationErrors !== 'object') return {};

  return Object.fromEntries(
    Object.entries(validationErrors).map(([field, messages]) => {
      const message = Array.isArray(messages) ? messages[0] : messages;
      return [fieldAliases[field] || field, String(message)];
    })
  );
}

export function getFormError(error, fallback = 'ফর্মটি যাচাই করে আবার চেষ্টা করুন।') {
  const responseData = error?.response?.data;
  if (typeof responseData === 'string') return responseData;
  return responseData?.message || fallback;
}

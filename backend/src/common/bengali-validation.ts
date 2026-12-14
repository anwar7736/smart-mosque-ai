import { ValidationError } from 'class-validator';

const fieldLabels: Record<string, string> = {
  address: 'ঠিকানা',
  amount: 'পরিমাণ',
  code: 'কোড',
  email: 'ইমেইল',
  name: 'নাম',
  otp: 'যাচাইকরণ কোড',
  password: 'পাসওয়ার্ড',
  phone: 'মোবাইল নম্বর',
  photoUrl: 'ছবির ঠিকানা',
  slug: 'ঠিকানা-পরিচিতি',
  username: 'ব্যবহারকারীর নাম',
};

function lengthFromMessage(message: string): string {
  const match = message.match(/\b(\d+)\s+characters?\b/i);
  return match?.[1] ?? '';
}

function translateConstraint(property: string, rule: string, original: string): string {
  const label = fieldLabels[property] ?? 'তথ্য';

  switch (rule) {
    case 'isDefined':
    case 'isNotEmpty':
      return `${label} অবশ্যই পূরণ করতে হবে।`;
    case 'isEmail':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'isUrl':
      return 'সঠিক ওয়েব ঠিকানা লিখুন।';
    case 'minLength':
      return `${label} কমপক্ষে ${lengthFromMessage(original)} অক্ষরের হতে হবে।`;
    case 'maxLength':
      return `${label} সর্বোচ্চ ${lengthFromMessage(original)} অক্ষরের হতে পারবে।`;
    case 'isInt':
      return `${label} পূর্ণসংখ্যা হতে হবে।`;
    case 'isNumber':
      return `${label} সংখ্যা হতে হবে।`;
    case 'min':
      return `${label} নির্ধারিত সর্বনিম্ন মানের কম হতে পারবে না।`;
    case 'max':
      return `${label} নির্ধারিত সর্বোচ্চ মানের বেশি হতে পারবে না।`;
    case 'isBoolean':
      return `${label} হ্যাঁ অথবা না হিসেবে দিন।`;
    case 'isEnum':
    case 'isIn':
      return `${label} তালিকা থেকে নির্বাচন করুন।`;
    case 'matches':
      return `${label} নির্ধারিত বিন্যাসে লিখুন।`;
    case 'isUUID':
      return 'রেকর্ডের পরিচিতি সঠিক নয়।';
    case 'isDate':
    case 'isDateString':
      return 'সঠিক তারিখ লিখুন।';
    case 'isArray':
      return `${label} তালিকা হিসেবে দিন।`;
    case 'arrayMinSize':
      return 'তালিকায় প্রয়োজনীয় সংখ্যক তথ্য যোগ করুন।';
    case 'arrayMaxSize':
      return 'তালিকায় অনুমোদিত সংখ্যার বেশি তথ্য যোগ করা যাবে না।';
    case 'isPositive':
      return `${label} শূন্যের চেয়ে বেশি হতে হবে।`;
    default:
      return `${label} সঠিকভাবে দিন।`;
  }
}

export function bengaliValidationMessages(errors: ValidationError[]): string[] {
  return errors.flatMap(({ property, constraints }) =>
    Object.entries(constraints ?? {}).map(([rule, message]) =>
      translateConstraint(property, rule, message)
    )
  );
}

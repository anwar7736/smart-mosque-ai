import { ValidationError } from 'class-validator';
import { bengaliValidationMessages } from './bengali-validation';

describe('bengaliValidationMessages', () => {
  it('localizes common field validation failures', () => {
    const errors: ValidationError[] = [
      {
        property: 'email',
        constraints: { isEmail: 'email must be an email' },
        children: [],
      },
      {
        property: 'password',
        constraints: { minLength: 'password must be longer than or equal to 8 characters' },
        children: [],
      },
    ];

    expect(bengaliValidationMessages(errors)).toEqual([
      'সঠিক ইমেইল ঠিকানা লিখুন।',
      'পাসওয়ার্ড কমপক্ষে 8 অক্ষরের হতে হবে।',
    ]);
  });

  it('returns a Bengali fallback for uncommon validation rules', () => {
    const errors: ValidationError[] = [
      {
        property: 'customField',
        constraints: { customRule: 'customField has an invalid value' },
        children: [],
      },
    ];

    expect(bengaliValidationMessages(errors)).toEqual(['তথ্য সঠিকভাবে দিন।']);
  });
});

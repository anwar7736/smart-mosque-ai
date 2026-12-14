'use client';

import Select2Field from './Select2Field';

type MemberOption = {
  id: number;
  name: string;
  token_no: string | number;
};

export default function MemberTokenSelect({
  id,
  value,
  members,
  onChange,
  disabled = false,
  dropdownParent,
  ariaLabel = 'নাম বা টোকেন নম্বর দিয়ে সদস্য নির্বাচন করুন',
}: {
  id: string;
  value: string;
  members: MemberOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  dropdownParent: string;
  ariaLabel?: string;
}) {
  return (
    <Select2Field
      id={id}
      value={String(value || '')}
      onChange={onChange}
      disabled={disabled || members.length === 0}
      dropdownParent={dropdownParent}
      ariaLabel={ariaLabel}
    >
      <option value="" disabled>নাম বা টোকেন দিয়ে সদস্য নির্বাচন করুন</option>
      {members.map((member) => (
        <option key={member.id} value={String(member.token_no)}>
          {member.name} · টোকেন {member.token_no}
        </option>
      ))}
    </Select2Field>
  );
}

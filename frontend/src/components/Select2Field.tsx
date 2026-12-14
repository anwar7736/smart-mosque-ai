'use client';

import { useEffect, useRef } from 'react';
import $ from 'jquery';

type Select2FieldProps = {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  ariaLabel?: string;
  dropdownParent?: string;
};

export default function Select2Field({
  id,
  name,
  value,
  onChange,
  children,
  className = '',
  disabled = false,
  required = false,
  ariaInvalid,
  ariaDescribedBy,
  ariaLabel,
  dropdownParent,
}: Select2FieldProps) {
  const selectRef = useRef<HTMLSelectElement>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let disposed = false;
    let select: JQuery | null = null;
    const handleChange = () => {
      const selected = select?.val();
      onChangeRef.current(typeof selected === 'string' ? selected : '');
    };

    async function initialize() {
      const { default: initializeSelect2 } = await import('select2');
      if (disposed || !selectRef.current) return;
      if (typeof $.fn.select2 !== 'function') initializeSelect2(window, $);
      select = $(selectRef.current);
      const parent = dropdownParent ? $(dropdownParent) : null;
      if (dropdownParent && !parent?.length) {
        throw new Error(`Select2 dropdown parent was not found: ${dropdownParent}`);
      }
      select.select2({
        width: '100%',
        ...(parent ? {dropdownParent: parent} : {}),
      });
      select.on('change.select2-react', handleChange);
    }

    void initialize().catch((error: unknown) => {
      console.error('Unable to initialize Select2:', error);
    });

    return () => {
      disposed = true;
      select?.off('.select2-react');
      if (select?.hasClass('select2-hidden-accessible')) select.select2('destroy');
    };
  }, [dropdownParent]);

  useEffect(() => {
    if (selectRef.current) {
      $(selectRef.current).val(value).trigger('change');
    }
  }, [value]);

  return (
    <select
      ref={selectRef}
      id={id}
      name={name}
      value={value}
      disabled={disabled}
      required={required}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      className={`form-control ${className}`}
      onChange={(event) => onChangeRef.current(event.target.value)}
    >
      {children}
    </select>
  );
}

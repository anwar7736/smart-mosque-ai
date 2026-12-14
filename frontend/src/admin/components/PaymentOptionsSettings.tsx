'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_PAYMENT_OPTIONS,
  readPaymentOptions,
  savePaymentOptions,
  type PaymentOptions,
} from '../../lib/payment-options';
import cogoToast from '../../utils/cogoToast';

export default function PaymentOptionsSettings() {
  const [settings, setSettings] = useState<PaymentOptions>(DEFAULT_PAYMENT_OPTIONS);
  const [errors, setErrors] = useState<{ qrPayload?: string; manualAccount?: string }>({});

  useEffect(() => setSettings(readPaymentOptions()), []);

  const update = (field: keyof PaymentOptions, value: string | boolean) => {
    setSettings((current) => ({ ...current, [field]: value }));
    if (field === 'qrPayload' || field === 'manualAccount') {
      setErrors((current) => ({ ...current, [field]: '' }));
    }
  };

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (settings.qrEnabled && !settings.qrPayload.trim()) {
      nextErrors.qrPayload = 'QR পেমেন্ট লিংক বা পে‌লোড লিখুন।';
    }
    if (settings.manualEnabled && !settings.manualAccount.trim()) {
      nextErrors.manualAccount = 'পেমেন্ট অ্যাকাউন্ট বা মোবাইল নম্বর লিখুন।';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    savePaymentOptions(settings);
    cogoToast.success('এই ডিভাইসে পেমেন্ট বিকল্প সংরক্ষণ করা হয়েছে।');
  };

  return (
    <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
      <div className="mb-6">
        <p className="mb-1 text-xs font-bold uppercase tracking-[.15em] text-emerald-700">ডেমো পেমেন্ট সেটআপ</p>
        <h2 className="m-0 text-xl font-bold text-[var(--text-primary)]">QR ও ম্যানুয়াল পেমেন্ট</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          এই ডেমো সেটিংস শুধু এই ব্রাউজারে সংরক্ষিত থাকে; বর্তমান API-তে পেমেন্ট-সেটিংসের endpoint নেই।
        </p>
      </div>
      <form onSubmit={save} noValidate className="grid gap-5">
        <label className="flex items-start gap-3 rounded-xl border border-[var(--border)] p-4">
          <input
            type="checkbox"
            checked={settings.qrEnabled}
            onChange={(event) => update('qrEnabled', event.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-600"
          />
          <span>
            <span className="block font-semibold text-[var(--text-primary)]">QR পেমেন্ট চালু করুন</span>
            <span className="text-sm text-[var(--text-secondary)]">সদস্যদের জন্য স্ক্যানযোগ্য পেমেন্ট কোড দেখান।</span>
          </span>
        </label>
        <div>
          <label htmlFor="payment-qr-payload" className="mb-2 block text-sm font-semibold">QR পেমেন্ট লিংক বা পে‌লোড</label>
          <input
            id="payment-qr-payload"
            name="qrPayload"
            required={settings.qrEnabled}
            value={settings.qrPayload}
            onChange={(event) => update('qrPayload', event.target.value)}
            className={`form-control ${errors.qrPayload ? 'is-invalid' : ''}`}
            aria-invalid={Boolean(errors.qrPayload)}
            aria-describedby={errors.qrPayload ? 'payment-qr-payload-error' : undefined}
            maxLength={1000}
            placeholder="https://..."
          />
          {errors.qrPayload && <p id="payment-qr-payload-error" className="field-error" role="alert">{errors.qrPayload}</p>}
          <p className="mt-1 text-xs text-[var(--text-secondary)]">QR এই লেখাটি এনকোড করবে। গোপন তথ্য লিখবেন না।</p>
        </div>
        <label className="flex items-start gap-3 rounded-xl border border-[var(--border)] p-4">
          <input
            type="checkbox"
            checked={settings.manualEnabled}
            onChange={(event) => update('manualEnabled', event.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-600"
          />
          <span>
            <span className="block font-semibold text-[var(--text-primary)]">ম্যানুয়াল পেমেন্ট চালু করুন</span>
            <span className="text-sm text-[var(--text-secondary)]">পেমেন্ট অ্যাকাউন্ট এবং ক্লিপবোর্ডে কপি করার সুবিধা দেখান।</span>
          </span>
        </label>
        <div>
          <label htmlFor="manual-payment-account" className="mb-2 block text-sm font-semibold">অ্যাকাউন্ট বা মোবাইল পেমেন্ট নম্বর</label>
          <input
            id="manual-payment-account"
            name="manualAccount"
            required={settings.manualEnabled}
            value={settings.manualAccount}
            onChange={(event) => update('manualAccount', event.target.value)}
            className={`form-control ${errors.manualAccount ? 'is-invalid' : ''}`}
            aria-invalid={Boolean(errors.manualAccount)}
            aria-describedby={errors.manualAccount ? 'manual-payment-account-error' : undefined}
            maxLength={100}
            placeholder="ডেমো পেমেন্ট অ্যাকাউন্ট লিখুন"
          />
          {errors.manualAccount && <p id="manual-payment-account-error" className="field-error" role="alert">{errors.manualAccount}</p>}
        </div>
        <div>
          <label htmlFor="manual-payment-instructions" className="mb-2 block text-sm font-semibold">পেমেন্ট নির্দেশনা</label>
          <textarea
            id="manual-payment-instructions"
            value={settings.manualInstructions}
            onChange={(event) => update('manualInstructions', event.target.value)}
            className="form-control"
            rows={3}
            maxLength={500}
            placeholder="সদস্যদের জন্য ঐচ্ছিক নির্দেশনা"
          />
        </div>
        <div>
          <button type="submit" className="btn btn-success px-5">পেমেন্ট বিকল্প সংরক্ষণ করুন</button>
        </div>
      </form>
    </section>
  );
}

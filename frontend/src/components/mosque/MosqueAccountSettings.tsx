'use client';

import { FormEvent, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { fieldErrorId, FormFieldErrors, validateFormFields } from '../../utils/form-validation';

type AccountProfile = {
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  photoUrl: string | null;
};

type TwoFactorSetup = { secret: string; otpauthUrl: string };

export default function MosqueAccountSettings({ mode }: { mode: 'profile' | 'security'; slug?: string }) {
  const [profile, setProfile] = useState<AccountProfile>({
    name: '',
    email: '',
    phone: '',
    address: '',
    photoUrl: '',
  });
  const [enabled, setEnabled] = useState(false);
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});

  useEffect(() => {
    let active = true;
    const path = mode === 'profile'
      ? '/api/backend/auth/profile'
      : '/api/backend/auth/security/two-factor';
    void fetch(path, { cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(readMessage(result, 'তথ্য লোড করা যায়নি।'));
        if (!active) return;
        if (mode === 'profile' && isProfile(result)) setProfile(result);
        if (mode === 'security' && isRecord(result)) setEnabled(result.enabled === true);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'তথ্য লোড করা যায়নি।');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const errors = validateFormFields(form);
    setFieldErrors(errors);
    setError('');
    setNotice('');
    if (Object.keys(errors).length) return;

    setPending(true);
    try {
      const response = await fetch('/api/backend/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name.trim(),
          email: profile.email.trim(),
          phone: profile.phone?.trim() || undefined,
          address: profile.address?.trim() || undefined,
          photoUrl: profile.photoUrl?.trim() || undefined,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isProfile(result)) throw new Error(readMessage(result, 'প্রোফাইল সংরক্ষণ করা যায়নি।'));
      setProfile(result);
      setNotice('প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'প্রোফাইল সংরক্ষণ করা যায়নি।');
    } finally {
      setPending(false);
    }
  }

  async function beginSetup() {
    setPending(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/backend/auth/security/two-factor/setup', { method: 'POST' });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isSetup(result)) throw new Error(readMessage(result, 'টু-ফ্যাক্টর সেটআপ শুরু করা যায়নি।'));
      setSetup(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'টু-ফ্যাক্টর সেটআপ শুরু করা যায়নি।');
    } finally {
      setPending(false);
    }
  }

  async function updateTwoFactor(event: FormEvent<HTMLFormElement>, action: 'confirm' | 'disable') {
    event.preventDefault();
    const errors = validateFormFields(event.currentTarget);
    setFieldErrors(errors);
    setError('');
    setNotice('');
    if (Object.keys(errors).length) return;
    setPending(true);
    try {
      const response = await fetch(`/api/backend/auth/security/two-factor/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(result)) throw new Error(readMessage(result, 'যাচাইকরণ সম্পন্ন করা যায়নি।'));
      setEnabled(result.enabled === true);
      setSetup(null);
      setCode('');
      setNotice(action === 'confirm' ? 'টু-ফ্যাক্টর নিরাপত্তা চালু হয়েছে।' : 'টু-ফ্যাক্টর নিরাপত্তা বন্ধ হয়েছে।');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'যাচাইকরণ সম্পন্ন করা যায়নি।');
    } finally {
      setPending(false);
    }
  }

  if (loading) return <p className="mosque-empty-state">লোড হচ্ছে…</p>;

  return (
    <section className="mosque-panel-card mosque-account-settings">
      <p className="mosque-eyebrow">{mode === 'profile' ? 'অ্যাকাউন্ট' : 'অ্যাকাউন্ট নিরাপত্তা'}</p>
      <h3>{mode === 'profile' ? 'আমার প্রোফাইল' : 'টু-ফ্যাক্টর অথেনটিকেশন'}</h3>
      <p>{mode === 'profile'
        ? 'আপনার ব্যক্তিগত তথ্য হালনাগাদ করুন।'
        : 'অথেনটিকেটর অ্যাপের সময়ভিত্তিক কোড দিয়ে অ্যাকাউন্ট সুরক্ষিত রাখুন।'}</p>
      {error && <p className="mosque-inline-error" role="alert">{error}</p>}
      {notice && <p className="mosque-success-note" role="status">{notice}</p>}
      {mode === 'profile' ? (
        <form noValidate onSubmit={saveProfile} className="mosque-workspace-form">
          <label>নাম
            <input name="name" value={profile.name} required minLength={2}
              aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined}
              onChange={(event) => {
                setProfile((current) => ({ ...current, name: event.target.value }));
                setFieldErrors((current) => ({ ...current, name: '' }));
              }} />
            {fieldErrors.name && <span className="field-error" id={fieldErrorId('name')} role="alert">{fieldErrors.name}</span>}
          </label>
          <label>ইমেইল
            <input type="email" name="email" value={profile.email} required
              aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldErrorId('email') : undefined}
              onChange={(event) => {
                setProfile((current) => ({ ...current, email: event.target.value }));
                setFieldErrors((current) => ({ ...current, email: '' }));
              }} />
            {fieldErrors.email && <span className="field-error" id={fieldErrorId('email')} role="alert">{fieldErrors.email}</span>}
          </label>
          <label>মোবাইল নম্বর
            <input type="tel" name="phone" value={profile.phone ?? ''} pattern="^(?:\+?88|0088)?01[3-9]\d{8}$"
              aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? fieldErrorId('phone') : undefined}
              onChange={(event) => {
                setProfile((current) => ({ ...current, phone: event.target.value }));
                setFieldErrors((current) => ({ ...current, phone: '' }));
              }} />
            {fieldErrors.phone && <span className="field-error" id={fieldErrorId('phone')} role="alert">{fieldErrors.phone}</span>}
          </label>
          <label>ঠিকানা
            <input name="address" value={profile.address ?? ''} maxLength={250}
              onChange={(event) => setProfile((current) => ({ ...current, address: event.target.value }))} />
          </label>
          <label>প্রোফাইল ছবির URL (HTTPS)
            <input type="url" name="photoUrl" value={profile.photoUrl ?? ''}
              onChange={(event) => setProfile((current) => ({ ...current, photoUrl: event.target.value }))} />
          </label>
          <button type="submit" className="mosque-primary-button" disabled={pending}>{pending ? 'সংরক্ষণ হচ্ছে…' : 'প্রোফাইল হালনাগাদ করুন'}</button>
        </form>
      ) : (
        <>
          <div className={`security-status ${enabled ? 'is-enabled' : 'is-disabled'}`}>
            {enabled ? 'চালু আছে' : 'চালু নেই'}
          </div>
          {!enabled && !setup && (
            <button type="button" className="mosque-primary-button" onClick={() => void beginSetup()} disabled={pending}>
              {pending ? 'প্রস্তুত হচ্ছে…' : 'অথেনটিকেটর সেটআপ করুন'}
            </button>
          )}
          {!enabled && setup && (
            <form noValidate onSubmit={(event) => void updateTwoFactor(event, 'confirm')} className="mosque-workspace-form">
              <div className="two-factor-setup">
                <div className="two-factor-qr"><QRCodeSVG value={setup.otpauthUrl} size={200} includeMargin /></div>
                <div>
                  <h4>QR কোড স্ক্যান করুন</h4>
                  <p>অথেনটিকেটর অ্যাপ ব্যবহার করুন, অথবা নিচের সেটআপ কী লিখুন।</p>
                  <code className="two-factor-secret">{setup.secret}</code>
                </div>
              </div>
              <label>৬ সংখ্যার অথেনটিকেটর কোড
                <input name="code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="\d{6}"
                  aria-invalid={Boolean(fieldErrors.code)} aria-describedby={fieldErrors.code ? fieldErrorId('code') : undefined} />
                {fieldErrors.code && <span className="field-error" id={fieldErrorId('code')} role="alert">{fieldErrors.code}</span>}
              </label>
              <button type="submit" className="mosque-primary-button" disabled={pending || code.length !== 6}>{pending ? 'যাচাই হচ্ছে…' : 'যাচাই করে চালু করুন'}</button>
            </form>
          )}
          {enabled && (
            <form noValidate onSubmit={(event) => void updateTwoFactor(event, 'disable')} className="mosque-workspace-form">
              <p>টু-ফ্যাক্টর বন্ধ করতে বর্তমান অথেনটিকেটর কোড লিখুন।</p>
              <label>অথেনটিকেটর কোড
                <input name="code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="\d{6}" />
              </label>
              <button type="submit" className="mosque-secondary-button" disabled={pending || code.length !== 6}>{pending ? 'হালনাগাদ হচ্ছে…' : 'টু-ফ্যাক্টর বন্ধ করুন'}</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isProfile(value: unknown): value is AccountProfile {
  return isRecord(value)
    && typeof value.name === 'string'
    && typeof value.email === 'string'
    && (typeof value.phone === 'string' || value.phone === null)
    && (typeof value.address === 'string' || value.address === null)
    && (typeof value.photoUrl === 'string' || value.photoUrl === null);
}

function isSetup(value: unknown): value is TwoFactorSetup {
  return isRecord(value) && typeof value.secret === 'string' && typeof value.otpauthUrl === 'string';
}

function readMessage(value: unknown, fallback: string): string {
  if (isRecord(value) && 'message' in value) {
    if (typeof value.message === 'string') return value.message;
    if (Array.isArray(value.message)) return value.message.filter((item): item is string => typeof item === 'string').join(' ');
  }
  return fallback;
}

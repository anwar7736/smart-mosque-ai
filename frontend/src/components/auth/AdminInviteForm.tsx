'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import PasswordField from '../PasswordField';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields, type FormFieldErrors } from '../../utils/form-validation';

type InviteDetails = { mosqueName: string; mosqueSlug: string; email: string; name: string };

export default function AdminInviteForm({ mosque, token }: { mosque: string; token: string }) {
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyInvite() {
      try {
        const response = await fetch('/api/backend/auth/initial-admin-invite/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ mosque_slug: mosque, token }),
          cache: 'no-store',
        });
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result !== 'object') {
          throw new Error(readMessage(result, 'সেটআপের আমন্ত্রণটি অবৈধ অথবা মেয়াদোত্তীর্ণ।'));
        }
        const data = result as Record<string, unknown>;
        if (
          typeof data.mosqueName !== 'string' ||
          typeof data.mosqueSlug !== 'string' ||
          typeof data.email !== 'string' ||
          typeof data.name !== 'string'
        ) throw new Error('সেটআপের আমন্ত্রণের উত্তরটি সঠিক নয়।');
        if (active) setInvite({
          mosqueName: data.mosqueName,
          mosqueSlug: data.mosqueSlug,
          email: data.email,
          name: data.name,
        });
      } catch (cause) {
        if (active) {
          const message = cause instanceof Error ? cause.message : 'সেটআপের আমন্ত্রণটি অবৈধ অথবা মেয়াদোত্তীর্ণ।';
          setError(message);
          cogoToast.error(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (mosque && token) void verifyInvite();
    else {
      setError('সেটআপের আমন্ত্রণটি অসম্পূর্ণ।');
      setLoading(false);
    }
    return () => { active = false; };
  }, [mosque, token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setFieldErrors({});
    const nativeErrors = validateFormFields(event.currentTarget);
    if (Object.keys(nativeErrors).length) {
      setFieldErrors(nativeErrors);
      return;
    }
    if (password.length < 12) {
      setFieldErrors({ password: 'অন্তত ১২ অক্ষরের পাসওয়ার্ড ব্যবহার করুন।' });
      return;
    }
    if (password !== confirmation) {
      setFieldErrors({ confirmation: 'পাসওয়ার্ড দুটি মিলছে না।' });
      return;
    }
    setPending(true);
    try {
      const response = await fetch('/api/backend/auth/initial-admin-invite/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ mosque_slug: mosque, token, password }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(readMessage(result, 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।'));
      const message = readMessage(result, 'আপনার মসজিদের অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে। চালিয়ে যেতে সাইন ইন করুন।');
      setNotice(message);
      cogoToast.success(message);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="admin-invite-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">অ্যাডমিনের ব্যক্তিগত সেটআপ</p>
        <h1 id="admin-invite-title">{loading ? 'আমন্ত্রণ যাচাই করা হচ্ছে…' : invite?.mosqueName || 'অ্যাকাউন্ট সেটআপ করুন'}</h1>
        {invite && (
          <>
            <p className="auth-description">আমন্ত্রণে দেওয়া ইমেইল ঠিকানা ব্যবহার করে মসজিদের প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি সম্পন্ন করুন।</p>
            <p className="admin-invite-email">{invite.email}</p>
          </>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice ? (
          <>
            <p className="auth-success" role="status">{notice}</p>
            <Link className="btn btn-success auth-submit grid place-items-center" href="/login">সাইন ইন পাতায় যান</Link>
          </>
        ) : invite && (
          <form noValidate onSubmit={submit}>
            <div className="auth-field">
              <label htmlFor="admin-invite-password">পাসওয়ার্ড তৈরি করুন (কমপক্ষে ১২ অক্ষর)</label>
              <PasswordField id="admin-invite-password" name="password" className={`form-control${fieldErrors.password ? ' is-invalid' : ''}`} autoComplete="new-password"
                minLength={12}
                value={password} onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((current) => {
                    const next = { ...current };
                    delete next.password;
                    return next;
                  });
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? fieldErrorId('admin-invite-password') : undefined}
                required />
              {fieldErrors.password && <p className="field-error" id={fieldErrorId('admin-invite-password')} role="alert">{fieldErrors.password}</p>}
            </div>
            <div className="auth-field">
              <label htmlFor="admin-invite-confirmation">পাসওয়ার্ড নিশ্চিত করুন</label>
              <PasswordField id="admin-invite-confirmation" name="confirmation" className={`form-control${fieldErrors.confirmation ? ' is-invalid' : ''}`} autoComplete="new-password"
                value={confirmation} onChange={(event) => {
                  setConfirmation(event.target.value);
                  setFieldErrors((current) => {
                    const next = { ...current };
                    delete next.confirmation;
                    return next;
                  });
                }}
                aria-invalid={Boolean(fieldErrors.confirmation)}
                aria-describedby={fieldErrors.confirmation ? fieldErrorId('admin-invite-confirmation') : undefined}
                required />
              {fieldErrors.confirmation && <p className="field-error" id={fieldErrorId('admin-invite-confirmation')} role="alert">{fieldErrors.confirmation}</p>}
            </div>
            <button type="submit" className="btn btn-success auth-submit" disabled={pending}>
              {pending ? 'অ্যাকাউন্ট সেটআপ করা হচ্ছে…' : 'অ্যাকাউন্ট সেটআপ সম্পন্ন করুন'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

function readMessage(value: unknown, fallback: string) {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((item): item is string => typeof item === 'string').join(' ');
  }
  return fallback;
}

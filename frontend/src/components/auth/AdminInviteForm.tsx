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
          throw new Error(readMessage(result, 'This setup invitation is invalid or expired.'));
        }
        const data = result as Record<string, unknown>;
        if (
          typeof data.mosqueName !== 'string' ||
          typeof data.mosqueSlug !== 'string' ||
          typeof data.email !== 'string' ||
          typeof data.name !== 'string'
        ) throw new Error('The setup invitation response was invalid.');
        if (active) setInvite({
          mosqueName: data.mosqueName,
          mosqueSlug: data.mosqueSlug,
          email: data.email,
          name: data.name,
        });
      } catch (cause) {
        if (active) {
          const message = cause instanceof Error ? cause.message : 'This setup invitation is invalid or expired.';
          setError(message);
          cogoToast.error(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (mosque && token) void verifyInvite();
    else {
      setError('This setup invitation is incomplete.');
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
      setFieldErrors({ password: 'Use a password with at least 12 characters.' });
      return;
    }
    if (password !== confirmation) {
      setFieldErrors({ confirmation: 'The passwords do not match.' });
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
      if (!response.ok) throw new Error(readMessage(result, 'The administrator account could not be set up.'));
      const message = readMessage(result, 'Your mosque administrator account is ready. Sign in to continue.');
      setNotice(message);
      cogoToast.success(message);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The administrator account could not be set up.';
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
        <p className="auth-eyebrow">Private administrator setup</p>
        <h1 id="admin-invite-title">{loading ? 'Checking invitation…' : invite?.mosqueName || 'Set up your account'}</h1>
        {invite && (
          <>
            <p className="auth-description">Complete your initial mosque administrator account using the invited email address.</p>
            <p className="admin-invite-email">{invite.email}</p>
          </>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice ? (
          <>
            <p className="auth-success" role="status">{notice}</p>
            <Link className="btn btn-success auth-submit grid place-items-center" href="/login">Go to sign in</Link>
          </>
        ) : invite && (
          <form noValidate onSubmit={submit}>
            <div className="auth-field">
              <label htmlFor="admin-invite-password">Create password (12+ characters)</label>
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
              <label htmlFor="admin-invite-confirmation">Confirm password</label>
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
              {pending ? 'Setting up account…' : 'Complete account setup'}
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

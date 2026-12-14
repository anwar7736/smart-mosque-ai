'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { signIn, useSession } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PasswordField from '../PasswordField';
import LoadingScreen from '../LoadingScreen';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields } from '../../utils/form-validation';

type LoginErrors = Partial<Record<'email' | 'password' | 'otp', string>>;

export default function PlatformLoginForm() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated' || !session?.user) return;

    if (session.user.role === 'platform_admin') {
      router.replace('/platform');
    } else if (session.user.tenantSlug) {
      router.replace(`/t/${encodeURIComponent(session.user.tenantSlug)}`);
    } else {
      router.replace('/');
    }
  }, [router, session?.user, status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nativeErrors = validateFormFields(event.currentTarget);
    const nextErrors: LoginErrors = {};
    if (nativeErrors.email) nextErrors.email = nativeErrors.email;
    if (nativeErrors.password) nextErrors.password = nativeErrors.password;
    if (!email.trim()) nextErrors.email = 'অ্যাডমিন ইমেইল লিখুন।';
    if (!password) nextErrors.password = 'পাসওয়ার্ড লিখুন।';
    if (requiresOtp && !/^\d{6}$/.test(otp)) nextErrors.otp = '৬ সংখ্যার অথেনটিকেটর কোড লিখুন।';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    setPending(true);
    try {
      const optionsResponse = await fetch('/api/backend/auth/platform-login-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, ...(otp ? { otp } : {}) }),
        cache: 'no-store',
      });
      const options: unknown = await optionsResponse.json().catch(() => null);
      if (!optionsResponse.ok) {
        const message = options && typeof options === 'object' && 'message' in options
          && typeof options.message === 'string'
          ? options.message
          : 'ইমেইল, পাসওয়ার্ড অথবা অথেনটিকেটর কোড সঠিক নয়।';
        setFormError(message);
        cogoToast.error(message);
        return;
      }
      if (options && typeof options === 'object' && 'twoFactorRequired' in options && options.twoFactorRequired === true) {
        setRequiresOtp(true);
        setFormError('');
        return;
      }
      if (!options || typeof options !== 'object' || !('ready' in options) || options.ready !== true) {
        throw new Error('লগইন যাচাইকরণের উত্তর সঠিক নয়।');
      }

      const result = await signIn('credentials', {
        redirect: false,
        role: 'platform_admin',
        username: email.trim(),
        password,
        otp,
      });
      if (!result?.ok) {
        if (result?.error === 'CredentialsSignin') {
          const message = 'ইমেইল, পাসওয়ার্ড অথবা অথেনটিকেটর কোড সঠিক নয়।';
          setErrors({ password: message });
          cogoToast.error(message);
        } else {
          const message = 'সাইন ইন করা যায়নি। আবার চেষ্টা করুন।';
          setFormError(message);
          cogoToast.error(message);
        }
        return;
      }
      cogoToast.success('সফলভাবে সাইন ইন হয়েছে।');
      router.replace('/platform');
    } catch {
      const message = 'সাইন ইন করা যায়নি। আবার চেষ্টা করুন।';
      setFormError(message);
      cogoToast.error(message);
    } finally {
      setPending(false);
    }
  }

  if (status !== 'unauthenticated') return <LoadingScreen />;

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="platform-login-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">স্মার্ট মসজিদ এআই প্ল্যাটফর্ম</p>
        <h1 id="platform-login-title">প্ল্যাটফর্ম অ্যাডমিন লগইন</h1>
        <form noValidate onSubmit={submit}>
          {formError && <p className="auth-error" role="alert">{formError}</p>}
          <div className="auth-field">
            <label htmlFor="platform-email">অ্যাডমিন ইমেইল</label>
            <input
              id="platform-email"
              name="email"
              type="email"
              className={`form-control${errors.email ? ' is-invalid' : ''}`}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
                setFormError('');
                setRequiresOtp(false);
                setOtp('');
              }}
              autoComplete="username"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? fieldErrorId('platform-email') : undefined}
              required
            />
            {errors.email && (
              <p className="field-error" id={fieldErrorId('platform-email')} role="alert">
                {errors.email}
              </p>
            )}
          </div>
          <div className="auth-field">
            <label htmlFor="platform-password">পাসওয়ার্ড</label>
            <PasswordField
              id="platform-password"
              name="password"
              className={`form-control${errors.password ? ' is-invalid' : ''}`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setFormError('');
                setRequiresOtp(false);
                setOtp('');
              }}
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? fieldErrorId('platform-password') : undefined}
              required
            />
            {errors.password && (
              <p className="field-error" id={fieldErrorId('platform-password')} role="alert">
                {errors.password}
              </p>
            )}
          </div>
          {requiresOtp && (
            <div className="auth-field">
              <label htmlFor="platform-otp">অথেনটিকেটর কোড</label>
              <input
                id="platform-otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(event) => {
                  setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setErrors((current) => ({ ...current, otp: undefined }));
                  setFormError('');
                }}
                className={`form-control${errors.otp ? ' is-invalid' : ''}`}
                aria-invalid={Boolean(errors.otp)}
                aria-describedby={errors.otp ? fieldErrorId('platform-otp') : undefined}
                required
              />
              {errors.otp && (
                <p className="field-error" id={fieldErrorId('platform-otp')} role="alert">{errors.otp}</p>
              )}
            </div>
          )}
          <button className="btn btn-success auth-submit" type="submit" disabled={pending}>
            {pending ? 'সাইন ইন হচ্ছে…' : 'সাইন ইন'}
          </button>
        </form>
        <Link className="auth-forgot" href="/platform/forgot-password">
          পাসওয়ার্ড ভুলে গেছেন?
        </Link>
      </section>
    </main>
  );
}

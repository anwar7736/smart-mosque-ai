'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSession, signIn, useSession } from 'next-auth/react';
import { FormEvent, useEffect, useState } from 'react';
import PasswordField from '../PasswordField';
import Select2Field from '../Select2Field';
import LoadingScreen from '../LoadingScreen';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields, type FormFieldErrors } from '../../utils/form-validation';

type MosqueOption = { name: string; slug: string };

function parseMosques(result: unknown): MosqueOption[] {
  if (!result || typeof result !== 'object' || !('mosques' in result) || !Array.isArray(result.mosques)) {
    throw new Error('মসজিদের তালিকার তথ্য সঠিক নয়।');
  }
  return result.mosques.map((item): MosqueOption => {
    if (
      !item || typeof item !== 'object' ||
      !('name' in item) || typeof item.name !== 'string' ||
      !('slug' in item) || typeof item.slug !== 'string'
    ) {
      throw new Error('মসজিদের তালিকার তথ্য সঠিক নয়।');
    }
    return { name: item.name, slug: item.slug };
  });
}

function getErrorMessage(result: unknown, fallback: string) {
  return result && typeof result === 'object' && 'message' in result && typeof result.message === 'string'
    ? result.message
    : fallback;
}

export default function LoginForm({ role }: { role: 'user' | 'admin' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mosques, setMosques] = useState<MosqueOption[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [step, setStep] = useState<'credentials' | 'mosque' | 'two-factor'>('credentials');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [pending, setPending] = useState(false);
  const callbackUrl = searchParams.get('callbackUrl');

  useEffect(() => {
    if (status !== 'authenticated' || !session?.user) return;

    if (session.user.role === 'platform_admin') {
      router.replace('/platform');
      return;
    }

    const tenantSlug = session.user.tenantSlug;
    if (!tenantSlug) {
      router.replace('/');
      return;
    }

    const workspace = `/t/${encodeURIComponent(tenantSlug)}`;
    const safeCallback = callbackUrl?.startsWith(`${workspace}/`) || callbackUrl === workspace
      ? callbackUrl
      : workspace;
    router.replace(safeCallback);
  }, [callbackUrl, router, session?.user, status]);

  async function signInToMosque(slug: string, code = '') {
    const result = await signIn('credentials', {
      redirect: false,
      role,
      username: email.trim(),
      password,
      tenantSlug: slug,
      otp: code,
    });
    if (!result?.ok) {
      const message = result?.error === 'CredentialsSignin'
        ? 'ইমেইল/পাসওয়ার্ড ভুল, সদস্যপদ নিষ্ক্রিয়, অথবা যাচাইকরণ কোড সঠিক নয়।'
        : 'সাইন-ইন সেবা পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।';
      setError(message);
      cogoToast.error(message);
      return;
    }

    const session = await getSession();
    if (!session?.user || session.user.role !== role && role === 'admin') {
      setError('অ্যাকাউন্টের তথ্য পাওয়া যায়নি। আবার সাইন ইন করুন।');
      return;
    }
    const workspace = `/t/${encodeURIComponent(slug)}`;
    const callback = searchParams.get('callbackUrl');
    const safeCallback = callback?.startsWith(`${workspace}/`) || callback === workspace
      ? callback
      : workspace;
    cogoToast.success('সফলভাবে সাইন ইন হয়েছে।');
    router.replace(safeCallback);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    if (step === 'mosque') {
      if (!selectedSlug) {
        setError('চালিয়ে যেতে একটি মসজিদ নির্বাচন করুন।');
        cogoToast.error('চালিয়ে যেতে একটি মসজিদ নির্বাচন করুন।');
        return;
      }
      setPending(true);
      try {
        await signInToMosque(selectedSlug, otp);
      } catch {
        setError('সাইন ইন করা যায়নি। আবার চেষ্টা করুন।');
      } finally {
        setPending(false);
      }
      return;
    }
    if (step === 'two-factor') {
      if (!/^\d{6}$/.test(otp)) {
        setFieldErrors({ otp: '৬ সংখ্যার যাচাইকরণ কোড লিখুন।' });
        return;
      }
      setPending(true);
      setError('');
      try {
        const response = await fetch('/api/backend/auth/tenant-options', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ email: email.trim(), password, otp }),
          cache: 'no-store',
        });
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(getErrorMessage(result, 'যাচাইকরণ কোড সঠিক নয় বা মেয়াদ শেষ হয়েছে।'));
        const options = parseMosques(result);
        if (!options.length) throw new Error('এই অ্যাকাউন্টে সক্রিয় মসজিদ সদস্যপদ পাওয়া যায়নি।');
        if (options.length === 1) {
          await signInToMosque(options[0].slug, otp);
        } else {
          setMosques(options);
          setSelectedSlug('');
          setStep('mosque');
        }
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'যাচাইকরণ সম্পন্ন করা যায়নি।';
        setError(message);
        cogoToast.error(message);
      } finally {
        setPending(false);
      }
      return;
    }

    const nativeErrors = validateFormFields(event.currentTarget);
    if (nativeErrors.email || nativeErrors.password || !email.trim() || !password) {
      setFieldErrors({
        email: !email.trim() ? 'ইমেইল লিখুন।' : nativeErrors.email,
        password: !password ? 'পাসওয়ার্ড লিখুন।' : nativeErrors.password,
      });
      return;
    }
    setPending(true);
    try {
      const response = await fetch('/api/backend/auth/tenant-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
        cache: 'no-store',
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = getErrorMessage(result, 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।');
        const resultRecord = result && typeof result === 'object' ? result as Record<string, unknown> : null;
        if (resultRecord?.twoFactorRequired === true) {
          setOtp('');
          setStep('two-factor');
          return;
        }
        setError(message);
        cogoToast.error(message);
        return;
      }

      const resultRecord = result && typeof result === 'object' ? result as Record<string, unknown> : null;
      if (resultRecord?.twoFactorRequired === true) {
        setOtp('');
        setStep('two-factor');
        return;
      }
      const options = parseMosques(result);
      if (options.length === 0) {
        const message = 'এই অ্যাকাউন্টে কোনো সক্রিয় মসজিদ সদস্যপদ পাওয়া যায়নি।';
        setError(message);
        cogoToast.error(message);
      } else if (options.length === 1) {
        await signInToMosque(options[0].slug);
      } else {
        setMosques(options);
        setSelectedSlug('');
        setStep('mosque');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'আপনার তথ্য যাচাই করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setPending(false);
    }
  }

  if (status !== 'unauthenticated') return <LoadingScreen />;

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="mosque-login-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">স্মার্ট মসজিদ ব্যবস্থাপনা</p>
        <h1 id="mosque-login-title">{step === 'mosque' ? 'আপনার মসজিদ বেছে নিন' : step === 'two-factor' ? 'দুই-ধাপ যাচাইকরণ' : 'মসজিদে সাইন ইন করুন'}</h1>
        <p className="auth-description">
          {step === 'mosque'
            ? 'আপনার অ্যাকাউন্টে একাধিক মসজিদের প্রবেশাধিকার আছে। চালিয়ে যেতে একটি বেছে নিন।'
            : step === 'two-factor'
              ? 'আপনার অথেনটিকেটর অ্যাপের ৬ সংখ্যার কোড লিখুন।'
              : 'মসজিদের কর্মক্ষেত্রে যেতে ইমেইল ও পাসওয়ার্ড লিখুন।'}
        </p>
        <form noValidate onSubmit={submit}>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {step === 'credentials' ? (
            <>
              <div className="auth-field">
                <label htmlFor="mosque-login-email">ইমেইল</label>
                <input id="mosque-login-email" name="email" className={`form-control${fieldErrors.email ? ' is-invalid' : ''}`} type="email" autoComplete="username"
                  value={email} onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldErrors((current) => {
                      const next = { ...current };
                      delete next.email;
                      return next;
                    });
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? fieldErrorId('mosque-login-email') : undefined}
                  required />
                {fieldErrors.email && <p className="field-error" id={fieldErrorId('mosque-login-email')} role="alert">{fieldErrors.email}</p>}
              </div>
              <div className="auth-field">
                <label htmlFor="mosque-login-password">পাসওয়ার্ড</label>
                <PasswordField id="mosque-login-password" name="password" className={`form-control${fieldErrors.password ? ' is-invalid' : ''}`} autoComplete="current-password"
                  value={password} onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldErrors((current) => {
                      const next = { ...current };
                      delete next.password;
                      return next;
                    });
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? fieldErrorId('mosque-login-password') : undefined}
                  required />
                {fieldErrors.password && <p className="field-error" id={fieldErrorId('mosque-login-password')} role="alert">{fieldErrors.password}</p>}
              </div>
              <button className="btn btn-success auth-submit" type="submit" disabled={pending}>
                {pending ? 'সাইন ইন হচ্ছে…' : 'সাইন ইন'}
              </button>
            </>
          ) : step === 'two-factor' ? (
            <>
              <div className="auth-field">
                <label htmlFor="mosque-login-otp">অথেনটিকেটর কোড</label>
                <input id="mosque-login-otp" name="otp" className={`form-control${fieldErrors.otp ? ' is-invalid' : ''}`}
                  value={otp} onChange={(event) => {
                    setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
                    setFieldErrors({});
                    setError('');
                  }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
                  aria-invalid={Boolean(fieldErrors.otp)} aria-describedby={fieldErrors.otp ? fieldErrorId('mosque-login-otp') : undefined} />
                {fieldErrors.otp && <p className="field-error" id={fieldErrorId('mosque-login-otp')} role="alert">{fieldErrors.otp}</p>}
              </div>
              <button className="btn btn-success auth-submit" type="submit" disabled={pending || otp.length !== 6}>
                {pending ? 'যাচাই হচ্ছে…' : 'যাচাই করে সাইন ইন'}
              </button>
              <button className="btn btn-outline-secondary mt-2 w-full" type="button" disabled={pending}
                onClick={() => { setStep('credentials'); setOtp(''); setError(''); setFieldErrors({}); }}>ফিরে যান</button>
            </>
          ) : (
            <>
              <div className="auth-field">
                <label htmlFor="mosque-login-workspace">মসজিদ কর্মক্ষেত্র</label>
                <Select2Field
                  id="mosque-login-workspace"
                  value={selectedSlug}
                  onChange={(value) => {
                    setSelectedSlug(value);
                    setError('');
                  }}
                  ariaLabel="মসজিদ কর্মক্ষেত্র"
                >
                  <option value="">মসজিদ নির্বাচন করুন</option>
                  {mosques.map((mosque) => (
                    <option key={mosque.slug} value={mosque.slug}>{mosque.name}</option>
                  ))}
                </Select2Field>
              </div>
              <button className="btn btn-success auth-submit" type="submit" disabled={pending || !selectedSlug}>
                {pending ? 'সাইন ইন হচ্ছে…' : 'চালিয়ে যান'}
              </button>
              <button className="btn btn-outline-secondary mt-2 w-full" type="button" disabled={pending}
                onClick={() => { setStep('credentials'); setSelectedSlug(''); setError(''); }}>
                ফিরে যান
              </button>
            </>
          )}
        </form>
        {step === 'credentials' && (
          <>
            <Link className="auth-forgot" href="/forgot-password">পাসওয়ার্ড ভুলে গেছেন?</Link>
            {role === 'user' && (
              <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
                মসজিদ পরিচালনা করেন? <Link href="/signup">মসজিদ নিবন্ধন করুন</Link>
              </p>
            )}
            {role === 'user' && (
              <p className="mt-2 text-center text-sm text-[var(--text-secondary)]">
                সদস্য অ্যাকাউন্ট প্রয়োজন? মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।
              </p>
            )}
          </>
        )}
        <Link className="auth-forgot" href="/">মসজিদ খোঁজার পাতায় ফিরুন</Link>
      </section>
    </main>
  );
}

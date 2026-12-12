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
    throw new Error('The mosque list response was invalid.');
  }
  return result.mosques.map((item): MosqueOption => {
    if (
      !item || typeof item !== 'object' ||
      !('name' in item) || typeof item.name !== 'string' ||
      !('slug' in item) || typeof item.slug !== 'string'
    ) {
      throw new Error('The mosque list response was invalid.');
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
  const [step, setStep] = useState<'credentials' | 'mosque'>('credentials');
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

  async function signInToMosque(slug: string) {
    const result = await signIn('credentials', {
      redirect: false,
      role,
      username: email.trim(),
      password,
      tenantSlug: slug,
    });
    if (!result?.ok) {
      const message = result?.error === 'CredentialsSignin'
        ? 'Email or password is incorrect, or your membership is inactive.'
        : 'Sign-in service is unavailable. Please try again.';
      setError(message);
      cogoToast.error(message);
      return;
    }

    const session = await getSession();
    if (!session?.user || session.user.role !== role && role === 'admin') {
      setError('Unable to load your account. Please sign in again.');
      return;
    }
    const workspace = `/t/${encodeURIComponent(slug)}`;
    const callback = searchParams.get('callbackUrl');
    const safeCallback = callback?.startsWith(`${workspace}/`) || callback === workspace
      ? callback
      : workspace;
    cogoToast.success('Signed in successfully.');
    router.replace(safeCallback);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    if (step === 'mosque') {
      if (!selectedSlug) {
        setError('Choose a mosque workspace to continue.');
        cogoToast.error('Choose a mosque workspace to continue.');
        return;
      }
      setPending(true);
      try {
        await signInToMosque(selectedSlug);
      } catch {
        setError('Unable to sign in. Please try again.');
      } finally {
        setPending(false);
      }
      return;
    }

    const nativeErrors = validateFormFields(event.currentTarget);
    if (nativeErrors.email || nativeErrors.password || !email.trim() || !password) {
      setFieldErrors({
        email: !email.trim() ? 'Enter your email.' : nativeErrors.email,
        password: !password ? 'Enter your password.' : nativeErrors.password,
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
        const message = getErrorMessage(result, 'Email or password is incorrect.');
        setError(message);
        cogoToast.error(message);
        return;
      }

      const options = parseMosques(result);
      if (options.length === 0) {
        const message = 'No active mosque membership was found for this account.';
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
      const message = cause instanceof Error ? cause.message : 'Unable to verify your credentials.';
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
        <p className="auth-eyebrow">Smart MosqueAI workspace</p>
        <h1 id="mosque-login-title">{step === 'mosque' ? 'Choose your mosque' : 'Sign in to your mosque'}</h1>
        <p className="auth-description">
          {step === 'mosque'
            ? 'Your account has access to more than one mosque. Choose a workspace to continue.'
            : 'Use your email and password to continue to your mosque workspace.'}
        </p>
        <form noValidate onSubmit={submit}>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {step === 'credentials' ? (
            <>
              <div className="auth-field">
                <label htmlFor="mosque-login-email">Email</label>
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
                <label htmlFor="mosque-login-password">Password</label>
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
                {pending ? 'Signing in…' : 'Sign in'}
              </button>
            </>
          ) : (
            <>
              <div className="auth-field">
                <label htmlFor="mosque-login-workspace">Mosque workspace</label>
                <Select2Field
                  id="mosque-login-workspace"
                  value={selectedSlug}
                  onChange={(value) => {
                    setSelectedSlug(value);
                    setError('');
                  }}
                  ariaLabel="Mosque workspace"
                >
                  <option value="">Select a mosque workspace</option>
                  {mosques.map((mosque) => (
                    <option key={mosque.slug} value={mosque.slug}>{mosque.name}</option>
                  ))}
                </Select2Field>
              </div>
              <button className="btn btn-success auth-submit" type="submit" disabled={pending || !selectedSlug}>
                {pending ? 'Signing in…' : 'Continue'}
              </button>
              <button className="btn btn-outline-secondary mt-2 w-full" type="button" disabled={pending}
                onClick={() => { setStep('credentials'); setSelectedSlug(''); setError(''); }}>
                Back
              </button>
            </>
          )}
        </form>
        {step === 'credentials' && (
          <>
            <Link className="auth-forgot" href="/forgot-password">Forgot password?</Link>
            {role === 'user' && (
              <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
                Managing a mosque? <Link href="/signup">Register your mosque</Link>
              </p>
            )}
            {role === 'user' && (
              <p className="mt-2 text-center text-sm text-[var(--text-secondary)]">
                Need a member account? Ask your mosque administrator.
              </p>
            )}
          </>
        )}
        <Link className="auth-forgot" href="/">Return to public mosque search</Link>
      </section>
    </main>
  );
}

'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { signIn, useSession } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PasswordField from '../PasswordField';
import LoadingScreen from '../LoadingScreen';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields } from '../../utils/form-validation';

type LoginErrors = Partial<Record<'email' | 'password', string>>;

export default function PlatformLoginForm() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    if (!email.trim()) nextErrors.email = 'Enter your admin email.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    setPending(true);
    try {
      const result = await signIn('credentials', {
        redirect: false,
        role: 'platform_admin',
        username: email.trim(),
        password,
      });
      if (!result?.ok) {
        if (result?.error === 'CredentialsSignin') {
          const message = 'Email or password is incorrect.';
          setErrors({ password: message });
          cogoToast.error(message);
        } else {
          const message = 'Unable to sign in. Please try again.';
          setFormError(message);
          cogoToast.error(message);
        }
        return;
      }
      cogoToast.success('Signed in successfully.');
      router.replace('/platform');
    } catch {
      const message = 'Unable to sign in. Please try again.';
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
        <p className="auth-eyebrow">Smart MosqueAI Platform</p>
        <h1 id="platform-login-title">Platform administration</h1>
        <form noValidate onSubmit={submit}>
          {formError && <p className="auth-error" role="alert">{formError}</p>}
          <div className="auth-field">
            <label htmlFor="platform-email">Admin email</label>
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
            <label htmlFor="platform-password">Password</label>
            <PasswordField
              id="platform-password"
              name="password"
              className={`form-control${errors.password ? ' is-invalid' : ''}`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setFormError('');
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
          <button className="btn btn-success auth-submit" type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <Link className="auth-forgot" href="/platform/forgot-password">
          Forgot password?
        </Link>
      </section>
    </main>
  );
}

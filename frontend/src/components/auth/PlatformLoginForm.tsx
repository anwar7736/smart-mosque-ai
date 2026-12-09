'use client';

import { useState, type FormEvent } from 'react';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PasswordField from '../PasswordField';

type LoginErrors = Partial<Record<'email' | 'password', string>>;

export default function PlatformLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: LoginErrors = {};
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
          setErrors({ password: 'Email or password is incorrect.' });
        } else {
          setFormError('Unable to sign in. Please try again.');
        }
        return;
      }
      router.replace('/platform');
    } catch {
      setFormError('Unable to sign in. Please try again.');
    } finally {
      setPending(false);
    }
  }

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
              aria-describedby={errors.email ? 'platform-email-error' : undefined}
              required
            />
            {errors.email && (
              <p className="field-error" id="platform-email-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>
          <div className="auth-field">
            <label htmlFor="platform-password">Password</label>
            <PasswordField
              id="platform-password"
              className={`form-control${errors.password ? ' is-invalid' : ''}`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setFormError('');
              }}
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'platform-password-error' : undefined}
              required
            />
            {errors.password && (
              <p className="field-error" id="platform-password-error" role="alert">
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

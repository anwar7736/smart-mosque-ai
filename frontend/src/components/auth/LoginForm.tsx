'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { FormEvent, useState } from 'react';
import PasswordField from '../PasswordField';

export default function LoginForm({ role }: { role: 'user' | 'admin' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mosqueSlug, setMosqueSlug] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password || !mosqueSlug.trim()) {
      setError('Enter your email, password, and mosque workspace slug.');
      return;
    }

    setPending(true);
    try {
      const result = await signIn('credentials', {
        redirect: false,
        role,
        username: email.trim(),
        password,
        tenantSlug: mosqueSlug.trim().toLowerCase(),
      });
      if (!result?.ok) {
        setError(result?.error === 'CredentialsSignin'
          ? 'Email, password, or mosque workspace slug is incorrect.'
          : 'Sign-in service is unavailable. Please try again.');
        return;
      }

      const callback = searchParams.get('callbackUrl');
      const workspace = `/t/${encodeURIComponent(mosqueSlug.trim().toLowerCase())}`;
      const safeCallback = callback?.startsWith('/') && !callback.startsWith('//')
        ? callback
        : workspace;
      router.replace(safeCallback.startsWith('/t/') ? safeCallback : workspace);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="mosque-login-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">Smart MosqueAI workspace</p>
        <h1 id="mosque-login-title">Sign in to your mosque</h1>
        <p className="auth-description">Use your member account and mosque workspace slug.</p>
        <form noValidate onSubmit={submit}>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="auth-field">
            <label htmlFor="mosque-login-email">Email</label>
            <input id="mosque-login-email" className="form-control" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="auth-field">
            <label htmlFor="mosque-login-slug">Mosque workspace slug</label>
            <input id="mosque-login-slug" className="form-control" autoComplete="organization" value={mosqueSlug} onChange={(event) => setMosqueSlug(event.target.value)} placeholder="e.g. central-mosque-dhaka" required />
          </div>
          <div className="auth-field">
            <label htmlFor="mosque-login-password">Password</label>
            <PasswordField id="mosque-login-password" className="form-control" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <button className="btn btn-success auth-submit" type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <Link className="auth-forgot" href="/">Return to public mosque search</Link>
      </section>
    </main>
  );
}

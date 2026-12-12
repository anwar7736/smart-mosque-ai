'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import PasswordField from '../PasswordField';

type RecoveryStep = 'email' | 'otp' | 'password' | 'complete';
type ApiError = { message?: string };

async function postRecoveryRequest(
  basePath: string,
  endpoint: string,
  payload: Record<string, string>,
): Promise<{ response: Response; data: unknown }> {
  const response = await fetch(`${basePath}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data: unknown = await response.json();
  return { response, data };
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as ApiError).message;
    if (typeof message === 'string') return message;
  }
  return fallback;
}

export default function PlatformPasswordRecovery({
  scope = 'platform',
}: {
  scope?: 'platform' | 'member';
}) {
  const isPlatform = scope === 'platform';
  const basePath = isPlatform
    ? '/api/backend/platform/password-reset'
    : '/api/backend/auth/password-reset';
  const signInPath = isPlatform ? '/platform/login' : '/login';
  const [step, setStep] = useState<RecoveryStep>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (step !== 'otp' || secondsRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsRemaining, step]);

  async function sendCode() {
    setPending(true);
    setError('');
    setNotice('');
    try {
      const { response, data } = await postRecoveryRequest(basePath, 'send-otp', { email: email.trim() });
      if (!response.ok) {
        setError(getErrorMessage(data, 'Unable to send a verification code. Please try again.'));
        return;
      }
      const expiration = await postRecoveryRequest(basePath, 'otp-expiration', { email: email.trim() });
      const seconds = typeof expiration.data === 'number' ? expiration.data : 300;
      setSecondsRemaining(Math.max(0, seconds));
      setNotice(isPlatform
        ? 'If this is the platform administrator email, a verification code has been sent.'
        : 'If this email has an active mosque account, a verification code has been sent.');
      setStep('otp');
    } catch {
      setError('Unable to send a verification code. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (step === 'email') {
      if (!email.trim()) {
        setError('Enter your admin email.');
        return;
      }
      await sendCode();
      return;
    }

    if (step === 'otp') {
      if (!/^\d{6}$/.test(otp)) {
        setError('Enter the 6-digit verification code.');
        return;
      }
      setPending(true);
      try {
        const { response, data } = await postRecoveryRequest(basePath, 'verify-otp', {
          email: email.trim(),
          otp,
        });
        if (!response.ok) {
          setError(getErrorMessage(data, 'The verification code is invalid or expired.'));
          return;
        }
        if (!data || typeof data !== 'object' || !('reset_token' in data)
          || typeof data.reset_token !== 'string') {
          setError('Unable to verify the code. Please request a new one.');
          return;
        }
        setResetToken(data.reset_token);
        setStep('password');
      } catch {
        setError('Unable to verify the code. Please try again.');
      } finally {
        setPending(false);
      }
      return;
    }

    if (step === 'password') {
      if (password.length < 8) {
        setError('Your password must be at least 8 characters.');
        return;
      }
      if (password !== passwordConfirmation) {
        setError('The passwords do not match.');
        return;
      }
      setPending(true);
      try {
        const { response, data } = await postRecoveryRequest(basePath, 'reset', {
          email: email.trim(),
          password,
          reset_token: resetToken,
        });
        if (!response.ok) {
          setError(getErrorMessage(data, 'Unable to reset your password. Please restart the recovery process.'));
          return;
        }
        setStep('complete');
        setNotice('Your password has been updated. Sign in with your new password.');
      } catch {
        setError('Unable to reset your password. Please try again.');
      } finally {
        setPending(false);
      }
    }
  }

  const titles: Record<RecoveryStep, string> = {
    email: 'Forgot password?',
    otp: 'Verify your email',
    password: 'Create a new password',
    complete: 'Password updated',
  };
  const descriptions: Record<RecoveryStep, string> = {
    email: isPlatform
      ? 'We will send a verification code to your platform administrator email.'
      : 'We will send a verification code to your email if it belongs to an active mosque account.',
    otp: `Enter the 6-digit code sent to ${email}.`,
    password: isPlatform
      ? 'Choose a new password for your platform administrator account.'
      : 'Choose a new password for your mosque account.',
    complete: 'Your password has been updated. You can sign in now.',
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="platform-recovery-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">{isPlatform ? 'Smart MosqueAI Platform' : 'Smart MosqueAI workspace'}</p>
        <h1 id="platform-recovery-title">{titles[step]}</h1>
        <p className="auth-description">{descriptions[step]}</p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-success" role="status">{notice}</p>}

        {step !== 'complete' ? (
          <form noValidate onSubmit={submit}>
            {step === 'email' && (
              <div className="auth-field">
                <label htmlFor="recovery-email">{isPlatform ? 'Admin email' : 'Email'}</label>
                <input
                  id="recovery-email"
                  type="email"
                  className="form-control"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            )}
            {step === 'otp' && (
              <>
                <div className="auth-field">
                  <label htmlFor="recovery-otp">Verification code</label>
                  <input
                    id="recovery-otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    className="form-control"
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoComplete="one-time-code"
                    required
                  />
                </div>
                <button
                  className="auth-forgot"
                  type="button"
                  onClick={sendCode}
                  disabled={pending || secondsRemaining > 0}
                >
                  {secondsRemaining > 0 ? `Resend code in ${secondsRemaining}s` : 'Resend code'}
                </button>
              </>
            )}
            {step === 'password' && (
              <>
                <div className="auth-field">
                  <label htmlFor="recovery-password">New password</label>
                  <PasswordField
                    id="recovery-password"
                    className="form-control"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="recovery-password-confirmation">Confirm new password</label>
                  <PasswordField
                    id="recovery-password-confirmation"
                    className="form-control"
                    value={passwordConfirmation}
                    onChange={(event) => setPasswordConfirmation(event.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
              </>
            )}
            <button className="btn btn-success auth-submit" type="submit" disabled={pending}>
              {pending
                ? 'Please wait…'
                : step === 'email'
                  ? 'Send verification code'
                  : step === 'otp'
                    ? 'Verify code'
                    : 'Reset password'}
            </button>
            {step !== 'email' && (
              <button
                className="btn btn-outline-secondary mt-2 w-full"
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setStep(step === 'otp' ? 'email' : 'otp');
                }}
                disabled={pending}
              >
                Back
              </button>
            )}
          </form>
        ) : null}
        <Link className="auth-forgot" href={signInPath}>
          {step === 'complete' ? 'Return to sign in' : 'Back to sign in'}
        </Link>
      </section>
    </main>
  );
}

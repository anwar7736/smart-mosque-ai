'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import PasswordField from '../PasswordField';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields } from '../../utils/form-validation';

type RecoveryStep = 'email' | 'otp' | 'password' | 'complete';
type ApiError = { message?: string };
type RecoveryFieldErrors = Partial<Record<'email' | 'otp' | 'password' | 'passwordConfirmation', string>>;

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
  const [fieldErrors, setFieldErrors] = useState<RecoveryFieldErrors>({});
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
        const message = getErrorMessage(data, 'Unable to send a verification code. Please try again.');
        setError(message);
        cogoToast.error(message);
        return;
      }
      const expiration = await postRecoveryRequest(basePath, 'otp-expiration', { email: email.trim() });
      const seconds = typeof expiration.data === 'number' ? expiration.data : 300;
      setSecondsRemaining(Math.max(0, seconds));
      setNotice(isPlatform
        ? 'If this is the platform administrator email, a verification code has been sent.'
        : 'If this email has an active mosque account, a verification code has been sent.');
      cogoToast.success('Verification code sent.');
      setStep('otp');
    } catch {
      const message = 'Unable to send a verification code. Please try again.';
      setError(message);
      cogoToast.error(message);
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (step === 'email') {
      const nativeErrors = validateFormFields(event.currentTarget);
      if (nativeErrors.email || nativeErrors['recovery-email']) {
        setFieldErrors({ email: nativeErrors.email || nativeErrors['recovery-email'] });
        return;
      }
      if (!email.trim()) {
        setFieldErrors({ email: isPlatform ? 'Enter your admin email.' : 'Enter your email.' });
        return;
      }
      setFieldErrors({});
      await sendCode();
      return;
    }

    if (step === 'otp') {
      const nativeErrors = validateFormFields(event.currentTarget);
      if (nativeErrors.otp || nativeErrors['recovery-otp']) {
        setFieldErrors({ otp: nativeErrors.otp || nativeErrors['recovery-otp'] });
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        setFieldErrors({ otp: 'Enter the 6-digit verification code.' });
        return;
      }
      setFieldErrors({});
      setPending(true);
      try {
        const { response, data } = await postRecoveryRequest(basePath, 'verify-otp', {
          email: email.trim(),
          otp,
        });
        if (!response.ok) {
          const message = getErrorMessage(data, 'The verification code is invalid or expired.');
          setFieldErrors({ otp: message });
          cogoToast.error(message);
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
        const message = 'Unable to verify the code. Please try again.';
        setError(message);
        cogoToast.error(message);
      } finally {
        setPending(false);
      }
      return;
    }

    if (step === 'password') {
      const nativeErrors = validateFormFields(event.currentTarget);
      if (Object.keys(nativeErrors).length) {
        setFieldErrors({
          password: nativeErrors.password || nativeErrors['recovery-password'],
          passwordConfirmation: nativeErrors.confirmation || nativeErrors.password_confirmation || nativeErrors['recovery-password-confirmation'],
        });
        return;
      }
      if (password.length < 8) {
        setFieldErrors({ password: 'Your password must be at least 8 characters.' });
        return;
      }
      if (password !== passwordConfirmation) {
        setFieldErrors({ passwordConfirmation: 'The passwords do not match.' });
        return;
      }
      setFieldErrors({});
      setPending(true);
      try {
        const { response, data } = await postRecoveryRequest(basePath, 'reset', {
          email: email.trim(),
          password,
          reset_token: resetToken,
        });
        if (!response.ok) {
          const message = getErrorMessage(data, 'Unable to reset your password. Please restart the recovery process.');
          setError(message);
          cogoToast.error(message);
          return;
        }
        setStep('complete');
        setNotice('Your password has been updated. Sign in with your new password.');
        cogoToast.success('Password updated successfully.');
      } catch {
        const message = 'Unable to reset your password. Please try again.';
        setError(message);
        cogoToast.error(message);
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
                  name="email"
                  type="email"
                  className={`form-control${fieldErrors.email ? ' is-invalid' : ''}`}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldErrors((current) => ({ ...current, email: undefined }));
                  }}
                  onBlur={() => {
                    if (!email.trim()) setFieldErrors((current) => ({ ...current, email: isPlatform ? 'Enter your admin email.' : 'Enter your email.' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? fieldErrorId('recovery-email') : undefined}
                  autoComplete="email"
                  required
                />
                {fieldErrors.email && <p className="field-error" id={fieldErrorId('recovery-email')} role="alert">{fieldErrors.email}</p>}
              </div>
            )}
            {step === 'otp' && (
              <>
                <div className="auth-field">
                  <label htmlFor="recovery-otp">Verification code</label>
                  <input
                    id="recovery-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    className={`form-control${fieldErrors.otp ? ' is-invalid' : ''}`}
                    value={otp}
                    onChange={(event) => {
                      setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
                      setFieldErrors((current) => ({ ...current, otp: undefined }));
                    }}
                    onBlur={() => {
                      if (otp && !/^\d{6}$/.test(otp)) setFieldErrors((current) => ({ ...current, otp: 'Enter the 6-digit verification code.' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.otp)}
                    aria-describedby={fieldErrors.otp ? fieldErrorId('recovery-otp') : undefined}
                    autoComplete="one-time-code"
                    required
                  />
                  {fieldErrors.otp && <p className="field-error" id={fieldErrorId('recovery-otp')} role="alert">{fieldErrors.otp}</p>}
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
                    name="password"
                    className={`form-control${fieldErrors.password ? ' is-invalid' : ''}`}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setFieldErrors((current) => ({ ...current, password: undefined, passwordConfirmation: undefined }));
                    }}
                    onBlur={() => {
                      if (password && password.length < 8) setFieldErrors((current) => ({ ...current, password: 'Your password must be at least 8 characters.' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? fieldErrorId('recovery-password') : undefined}
                    autoComplete="new-password"
                    required
                  />
                  {fieldErrors.password && <p className="field-error" id={fieldErrorId('recovery-password')} role="alert">{fieldErrors.password}</p>}
                </div>
                <div className="auth-field">
                  <label htmlFor="recovery-password-confirmation">Confirm new password</label>
                  <PasswordField
                    id="recovery-password-confirmation"
                    name="password_confirmation"
                    className={`form-control${fieldErrors.passwordConfirmation ? ' is-invalid' : ''}`}
                    value={passwordConfirmation}
                    onChange={(event) => {
                      setPasswordConfirmation(event.target.value);
                      setFieldErrors((current) => ({ ...current, passwordConfirmation: undefined }));
                    }}
                    onBlur={() => {
                      if (passwordConfirmation && password !== passwordConfirmation) setFieldErrors((current) => ({ ...current, passwordConfirmation: 'The passwords do not match.' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
                    aria-describedby={fieldErrors.passwordConfirmation ? fieldErrorId('recovery-password-confirmation') : undefined}
                    autoComplete="new-password"
                    required
                  />
                  {fieldErrors.passwordConfirmation && <p className="field-error" id={fieldErrorId('recovery-password-confirmation')} role="alert">{fieldErrors.passwordConfirmation}</p>}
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

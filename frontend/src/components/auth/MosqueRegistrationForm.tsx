'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useEffect, useState, type FormEvent } from 'react';
import PasswordField from '../PasswordField';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, validateFormFields, type FormFieldErrors } from '../../utils/form-validation';

type RegistrationValues = {
  mosqueName: string;
  name: string;
  email: string;
  address: string;
  city: string;
  phone: string;
  password: string;
  passwordConfirmation: string;
};

type PendingAction = 'send' | 'resend' | 'complete' | null;

function responseMessage(result: unknown, fallback: string) {
  if (!result || typeof result !== 'object' || !('message' in result)) return fallback;
  if (typeof result.message === 'string') return result.message;
  if (Array.isArray(result.message)) return result.message.join(' ');
  return fallback;
}

export default function MosqueRegistrationForm() {
  const router = useRouter();
  const [values, setValues] = useState<RegistrationValues>({
    mosqueName: '',
    name: '',
    email: '',
    address: '',
    city: '',
    phone: '',
    password: '',
    passwordConfirmation: '',
  });
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [step, setStep] = useState<'details' | 'verification'>('details');
  const [otp, setOtp] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  function updateValue(key: keyof RegistrationValues, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === 'email' && value.trim().toLowerCase() !== values.email.trim().toLowerCase()) {
      setOtp('');
      setRegistrationToken('');
      setResendCooldown(0);
    }
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[key];
      if (key === 'password') delete next.passwordConfirmation;
      return next;
    });
    setFormError('');
  }

  async function sendCode(action: 'send' | 'resend') {
    if (action === 'resend' && (resendCooldown > 0 || pending)) return;
    setPending(action);
    setFormError('');
    try {
      const response = await fetch('/api/mosque/public/mosques/registration/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: values.email.trim().toLowerCase(), name: values.name.trim() }),
        cache: 'no-store',
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(responseMessage(result, 'Could not send the verification code.'));

      setOtp('');
      setRegistrationToken('');
      setResendCooldown(65);
      setStep('verification');
      cogoToast.success(action === 'resend' ? 'A new verification code has been sent.' : 'Verification code sent to your email.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send the verification code.';
      setFormError(message);
      cogoToast.error(message);
    } finally {
      setPending(null);
    }
  }

  async function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateFormFields(event.currentTarget);
    if (values.password !== values.passwordConfirmation) {
      errors.passwordConfirmation = 'The password confirmation does not match.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;
    if (resendCooldown > 0) {
      setStep('verification');
      return;
    }
    await sendCode('send');
  }

  async function completeRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateFormFields(event.currentTarget);
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;

    setPending('complete');
    try {
      const email = values.email.trim().toLowerCase();
      let token = registrationToken;
      if (!token) {
        const verifyResponse = await fetch('/api/mosque/public/mosques/registration/verify-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ email, otp }),
          cache: 'no-store',
        });
        const verification: unknown = await verifyResponse.json().catch(() => null);
        if (!verifyResponse.ok) {
          throw new Error(responseMessage(verification, 'The verification code is invalid or expired.'));
        }
        if (!verification || typeof verification !== 'object' || !('registration_token' in verification)
          || typeof verification.registration_token !== 'string') {
          throw new Error('The verification response was invalid. Please try again.');
        }
        token = verification.registration_token;
        setRegistrationToken(token);
      }

      const registrationResponse = await fetch('/api/mosque/public/mosques/registration/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          mosqueName: values.mosqueName.trim(),
          name: values.name.trim(),
          email,
          address: values.address.trim(),
          city: values.city.trim(),
          phone: values.phone.trim() || undefined,
          password: values.password,
          registration_token: token,
        }),
        cache: 'no-store',
      });
      const registration: unknown = await registrationResponse.json().catch(() => null);
      if (!registrationResponse.ok) {
        throw new Error(responseMessage(registration, 'Could not create the mosque workspace.'));
      }
      if (!registration || typeof registration !== 'object' || !('mosque' in registration)
        || !registration.mosque || typeof registration.mosque !== 'object'
        || !('slug' in registration.mosque) || typeof registration.mosque.slug !== 'string') {
        throw new Error('The registration response was invalid. Please contact support.');
      }

      const slug = registration.mosque.slug;
      cogoToast.success('Mosque workspace created. Welcome!');
      try {
        const login = await signIn('credentials', {
          redirect: false,
          role: 'user',
          username: email,
          password: values.password,
          tenantSlug: slug,
        });
        router.replace(login?.ok ? `/t/${encodeURIComponent(slug)}` : '/login');
      } catch {
        router.replace('/login');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not complete mosque registration.';
      setFormError(message);
      cogoToast.error(message);
    } finally {
      setPending(null);
    }
  }

  function renderError(field: keyof RegistrationValues | 'otp') {
    const message = fieldErrors[field];
    if (!message) return null;
    const id = fieldErrorId(`mosque-registration-${field}`);
    return <p className="field-error" id={id} role="alert">{message}</p>;
  }

  function fieldClass(field: keyof RegistrationValues) {
    return `form-control${fieldErrors[field] ? ' is-invalid' : ''}`;
  }

  function fieldDescription(field: keyof RegistrationValues) {
    return fieldErrors[field] ? fieldErrorId(`mosque-registration-${field}`) : undefined;
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="mosque-registration-title">
        <div className="auth-brand" aria-hidden="true">☾</div>
        <p className="auth-eyebrow">Smart MosqueAI workspace</p>
        <h1 id="mosque-registration-title">
          {step === 'details' ? 'Register your mosque' : 'Verify your email'}
        </h1>
        <p className="auth-description">
          {step === 'details'
            ? 'Create a mosque workspace and its first administrator account.'
            : `Enter the six-digit code sent to ${values.email}.`}
        </p>
        {step === 'details' ? (
          <form noValidate onSubmit={submitDetails}>
            {formError && <p className="auth-error" role="alert">{formError}</p>}
            <div className="auth-field">
              <label htmlFor="mosque-registration-mosqueName">Mosque name</label>
              <input id="mosque-registration-mosqueName" name="mosqueName" className={fieldClass('mosqueName')}
                autoComplete="organization" maxLength={120} required value={values.mosqueName}
                onChange={(event) => updateValue('mosqueName', event.target.value)}
                aria-invalid={Boolean(fieldErrors.mosqueName)} aria-describedby={fieldDescription('mosqueName')} />
              {renderError('mosqueName')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-name">Your name</label>
              <input id="mosque-registration-name" name="name" className={fieldClass('name')}
                autoComplete="name" minLength={2} maxLength={120} required value={values.name}
                onChange={(event) => updateValue('name', event.target.value)}
                aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldDescription('name')} />
              {renderError('name')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-email">Administrator email</label>
              <input id="mosque-registration-email" name="email" className={fieldClass('email')}
                type="email" autoComplete="email" maxLength={255} required value={values.email}
                onChange={(event) => updateValue('email', event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldDescription('email')} />
              {renderError('email')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-address">Address</label>
              <input id="mosque-registration-address" name="address" className={fieldClass('address')}
                autoComplete="street-address" minLength={5} maxLength={255} required value={values.address}
                onChange={(event) => updateValue('address', event.target.value)}
                aria-invalid={Boolean(fieldErrors.address)} aria-describedby={fieldDescription('address')} />
              {renderError('address')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-city">City</label>
              <input id="mosque-registration-city" name="city" className={fieldClass('city')}
                autoComplete="address-level2" minLength={2} maxLength={120} required value={values.city}
                onChange={(event) => updateValue('city', event.target.value)}
                aria-invalid={Boolean(fieldErrors.city)} aria-describedby={fieldDescription('city')} />
              {renderError('city')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-phone">Phone <span>(optional)</span></label>
              <input id="mosque-registration-phone" name="phone" className={fieldClass('phone')}
                type="tel" autoComplete="tel" maxLength={40} value={values.phone}
                onChange={(event) => updateValue('phone', event.target.value)}
                aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldDescription('phone')} />
              {renderError('phone')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-password">Password</label>
              <PasswordField id="mosque-registration-password" name="password" className={fieldClass('password')}
                autoComplete="new-password" minLength={12} maxLength={255} required value={values.password}
                onChange={(event) => updateValue('password', event.target.value)}
                aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldDescription('password')} />
              {renderError('password')}
            </div>
            <div className="auth-field">
              <label htmlFor="mosque-registration-passwordConfirmation">Confirm password</label>
              <PasswordField id="mosque-registration-passwordConfirmation" name="passwordConfirmation"
                className={fieldClass('passwordConfirmation')} autoComplete="new-password" required
                value={values.passwordConfirmation}
                onChange={(event) => updateValue('passwordConfirmation', event.target.value)}
                aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
                aria-describedby={fieldDescription('passwordConfirmation')} />
              {renderError('passwordConfirmation')}
            </div>
            <p className="auth-registration-note">
              Your workspace is available immediately. Its public profile remains private until platform approval.
            </p>
            <button className="btn auth-submit" type="submit" disabled={pending !== null}>
              {pending === 'send' ? 'Sending verification code…' : 'Continue with email verification'}
            </button>
          </form>
        ) : (
          <form noValidate onSubmit={completeRegistration}>
            {formError && <p className="auth-error" role="alert">{formError}</p>}
            <div className="auth-field">
              <label htmlFor="mosque-registration-otp">Verification code</label>
              <input id="mosque-registration-otp" name="otp" className={`form-control${fieldErrors.otp ? ' is-invalid' : ''}`}
                inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6}
                required value={otp} onChange={(event) => {
                  setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setFieldErrors((current) => {
                    const next = { ...current };
                    delete next.otp;
                    return next;
                  });
                }}
                aria-invalid={Boolean(fieldErrors.otp)}
                aria-describedby={fieldErrors.otp ? fieldErrorId('mosque-registration-otp') : undefined} />
              {renderError('otp')}
            </div>
            <button className="btn auth-submit" type="submit" disabled={pending !== null}>
              {pending === 'complete' ? 'Creating workspace…' : 'Verify and create workspace'}
            </button>
            <button className="btn btn-outline-secondary mt-2 w-full" type="button" disabled={pending !== null}
              onClick={() => { setStep('details'); setFormError(''); }}>
              Back to details
            </button>
            <button className="auth-forgot auth-resend" type="button" onClick={() => void sendCode('resend')}
              disabled={pending !== null || resendCooldown > 0}>
              {pending === 'resend' ? 'Sending…' : resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
            </button>
          </form>
        )}
        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          Already registered? <Link href="/login">Sign in</Link>
        </p>
        <Link className="auth-forgot" href="/">Return to public mosque search</Link>
      </section>
    </main>
  );
}

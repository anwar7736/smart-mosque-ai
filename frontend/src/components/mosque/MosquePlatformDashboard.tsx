'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { shareQrCode } from '../../lib/share-qr-code';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, FormFieldErrors, validateFormFields } from '../../utils/form-validation';

type PlatformMosque = {
  id: string;
  slug: string;
  name: string;
  city: string;
  isPublished: boolean;
  isSuspended: boolean;
  createdAt: string;
  memberships?: { status: string; user: { name: string; email: string } }[];
  _count: { memberships: number; donations: number };
};

type InitialAdminInvite = {
  mosqueName: string;
  mosqueSlug: string;
  token: string;
  email: string;
  expiresAt: string;
};

export default function MosquePlatformDashboard() {
  const router = useRouter();
  const [mosques, setMosques] = useState<PlatformMosque[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [origin, setOrigin] = useState('');
  const [activeInvite, setActiveInvite] = useState<InitialAdminInvite | null>(null);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      router.replace('/platform/login');
    } catch (cause) {
      console.error('Unable to sign out:', cause);
      setSigningOut(false);
      cogoToast.error('সাইন আউট করা যায়নি। আবার চেষ্টা করুন।');
    }
  }

  const loadMosques = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/mosque/platform/mosques', { cache: 'no-store' });
      const data: unknown = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(readMessage(data, 'মসজিদ ওয়ার্কস্পেস লোড করা যায়নি।'));
      }
      setMosques(data as PlatformMosque[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'মসজিদ ওয়ার্কস্পেস লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadMosques();
  }, [loadMosques]);

  function clearFieldError(name: string) {
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  async function createAdminInvite(mosque: PlatformMosque) {
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/mosque/platform/mosques/${encodeURIComponent(mosque.id)}/admin-invite`, {
        method: 'POST',
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== 'object' || !('token' in result) || typeof result.token !== 'string') {
        throw new Error(readMessage(result, 'অ্যাডমিন সেটআপ QR তৈরি করা যায়নি।'));
      }
      setActiveInvite({
        mosqueName: mosque.name,
        mosqueSlug: mosque.slug,
        token: result.token,
        email: 'email' in result && typeof result.email === 'string' ? result.email : '',
        expiresAt: 'expiresAt' in result && typeof result.expiresAt === 'string' ? result.expiresAt : '',
      });
      cogoToast.success('অ্যাডমিন সেটআপ QR তৈরি করা হয়েছে।');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'অ্যাডমিন সেটআপ QR তৈরি করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    }
  }

  async function shareInvite() {
    if (!activeInvite || !origin) return;
    const url = `${origin}/admin-invite?mosque=${encodeURIComponent(activeInvite.mosqueSlug)}&token=${encodeURIComponent(activeInvite.token)}`;
    try {
      const result = await shareQrCode(
        'admin-invite-qr-code',
        `${activeInvite.mosqueName} administrator setup`,
        'মসজিদের অ্যাডমিন অ্যাকাউন্ট তৈরির সেটআপ সম্পন্ন করুন।',
        url,
      );
      if (result === 'copied') {
        setNotice('আমন্ত্রণের লিংক কপি করা হয়েছে। প্রথম মসজিদ অ্যাডমিনের সঙ্গে এটি শেয়ার করুন।');
        cogoToast.success('আমন্ত্রণের লিংক কপি করা হয়েছে।');
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      const message = cause instanceof Error ? cause.message : 'আমন্ত্রণের লিংক শেয়ার করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    }
  }

  async function createMosque(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const validationErrors = validateFormFields(form);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      cogoToast.error('চিহ্নিত ঘরগুলোর তথ্য ঠিক করুন।');
      return;
    }
    const values = new FormData(form);
    const body = Object.fromEntries(
      [...values.entries()].filter(([, value]) => typeof value === 'string' && value.trim() !== ''),
    ) as Record<string, string>;
    body.publishImmediately = values.get('publishImmediately') === 'on' ? 'true' : 'false';
    body.sslCommerzSandbox = values.get('sslCommerzSandbox') === 'on' ? 'true' : 'false';
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/mosque/platform/mosques', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...body,
          publishImmediately: body.publishImmediately === 'true',
          sslCommerzSandbox: body.sslCommerzSandbox === 'true',
          latitude: body.latitude ? Number(body.latitude) : undefined,
          longitude: body.longitude ? Number(body.longitude) : undefined,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(readMessage(result, 'মসজিদ ওয়ার্কস্পেস তৈরি করা যায়নি।'));
      form.reset();
      setFieldErrors({});
      setNotice('মসজিদ ওয়ার্কস্পেস ও এর প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে।');
      cogoToast.success('মসজিদ ওয়ার্কস্পেস তৈরি হয়েছে।');
      await loadMosques();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'মসজিদ ওয়ার্কস্পেস তৈরি করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(mosque: PlatformMosque, values: Partial<Pick<PlatformMosque, 'isPublished' | 'isSuspended'>>) {
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/mosque/platform/mosques/${encodeURIComponent(mosque.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(readMessage(result, 'মসজিদের অবস্থা হালনাগাদ করা যায়নি।'));
      setNotice(`${mosque.name} অবস্থা হালনাগাদ হয়েছে।`);
      cogoToast.success(`${mosque.name} অবস্থা হালনাগাদ হয়েছে।`);
      await loadMosques();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'মসজিদের অবস্থা হালনাগাদ করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    }
  }

  return (
    <main className="mosque-platform-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav><Link href="/">পাবলিক তালিকা</Link><Link href="/platform/backups">ব্যাকআপ</Link><button type="button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</button></nav>
      </header>
      <div className="mosque-platform-content">
        <div className="mosque-workspace-title">
          <div><p className="mosque-eyebrow">প্ল্যাটফর্ম প্রশাসন</p><h1>মসজিদ ওয়ার্কস্পেস</h1></div>
          <span className="mosque-workspace-slug">{mosques.length} নিবন্ধিত</span>
        </div>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}
        {notice && <p className="mosque-success-note" role="status">{notice}</p>}
        <div className="mosque-platform-grid">
          <section className="mosque-panel-card">
            <p className="mosque-eyebrow">নতুন সেটআপ</p><h2>মসজিদ তৈরি করুন</h2>
            <form
              noValidate
              onSubmit={createMosque}
              onChange={(event) => {
                if (event.target instanceof HTMLInputElement && event.target.name) clearFieldError(event.target.name);
              }}
              className="mosque-workspace-form mosque-platform-form"
            >
              <label>মসজিদের নাম<input name="name" minLength={2} required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined} />{fieldErrors.name && <InlineFieldError name="name" message={fieldErrors.name} />}</label>
              <label>পাবলিক স্লাগ<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="central-mosque-dhaka" required aria-invalid={Boolean(fieldErrors.slug)} aria-describedby={fieldErrors.slug ? fieldErrorId('slug') : undefined} />{fieldErrors.slug && <InlineFieldError name="slug" message={fieldErrors.slug} />}</label>
              <label>রাস্তার ঠিকানা<input name="address" minLength={5} required aria-invalid={Boolean(fieldErrors.address)} aria-describedby={fieldErrors.address ? fieldErrorId('address') : undefined} />{fieldErrors.address && <InlineFieldError name="address" message={fieldErrors.address} />}</label>
              <label>শহর<input name="city" minLength={2} required aria-invalid={Boolean(fieldErrors.city)} aria-describedby={fieldErrors.city ? fieldErrorId('city') : undefined} />{fieldErrors.city && <InlineFieldError name="city" message={fieldErrors.city} />}</label>
              <label>অক্ষাংশ (ঐচ্ছিক)<input type="number" step="any" name="latitude" min="-90" max="90" aria-invalid={Boolean(fieldErrors.latitude)} aria-describedby={fieldErrors.latitude ? fieldErrorId('latitude') : undefined} />{fieldErrors.latitude && <InlineFieldError name="latitude" message={fieldErrors.latitude} />}</label>
              <label>দ্রাঘিমাংশ (ঐচ্ছিক)<input type="number" step="any" name="longitude" min="-180" max="180" aria-invalid={Boolean(fieldErrors.longitude)} aria-describedby={fieldErrors.longitude ? fieldErrorId('longitude') : undefined} />{fieldErrors.longitude && <InlineFieldError name="longitude" message={fieldErrors.longitude} />}</label>
              <label>পাবলিক ইমেইল<input type="email" name="email" aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldErrorId('email') : undefined} />{fieldErrors.email && <InlineFieldError name="email" message={fieldErrors.email} />}</label>
              <label>ফোন<input type="tel" name="phone" /></label>
              <hr />
              <h3>মসজিদের প্রথম অ্যাডমিন</h3>
              <label>নাম<input name="initialAdminName" minLength={2} required aria-invalid={Boolean(fieldErrors.initialAdminName)} aria-describedby={fieldErrors.initialAdminName ? fieldErrorId('initialAdminName') : undefined} />{fieldErrors.initialAdminName && <InlineFieldError name="initialAdminName" message={fieldErrors.initialAdminName} />}</label>
              <label>ইমেইল<input type="email" name="initialAdminEmail" required aria-invalid={Boolean(fieldErrors.initialAdminEmail)} aria-describedby={fieldErrors.initialAdminEmail ? fieldErrorId('initialAdminEmail') : undefined} />{fieldErrors.initialAdminEmail && <InlineFieldError name="initialAdminEmail" message={fieldErrors.initialAdminEmail} />}</label>
              <p>প্রথম অ্যাডমিন ব্যক্তিগত সেটআপ QR ব্যবহার করে পাসওয়ার্ড নির্ধারণ করবেন। বিদ্যমান অ্যাকাউন্টের পাসওয়ার্ড অপরিবর্তিত থাকবে।</p>
              <div className="mosque-platform-check"><label><input type="checkbox" name="publishImmediately" /> তৈরির পর মসজিদের প্রোফাইল প্রকাশ করুন</label></div>
              <hr />
              <h3>ঐচ্ছিক মসজিদ SSLCommerz মার্চেন্ট</h3>
              <p>এই পরিচয়তথ্য মসজিদের নিজস্ব, সংরক্ষণের সময় এনক্রিপ্ট করা হয় এবং ড্যাশবোর্ডে পরে আর দেখানো হয় না।</p>
              <label>স্টোর আইডি<input name="sslCommerzStoreId" autoComplete="off" /></label>
              <label>স্টোর পাসওয়ার্ড<input type="password" name="sslCommerzStorePassword" autoComplete="new-password" /></label>
              <div className="mosque-platform-check"><label><input type="checkbox" name="sslCommerzSandbox" defaultChecked /> SSLCommerz স্যান্ডবক্স ব্যবহার করুন</label></div>
              <button className="mosque-primary-button" disabled={saving}>{saving ? 'তৈরি হচ্ছে…' : 'ওয়ার্কস্পেস তৈরি করুন'}</button>
            </form>
          </section>
          <section className="mosque-panel-card mosque-platform-list">
            <p className="mosque-eyebrow">ওয়ার্কস্পেস</p><h2>নিবন্ধিত মসজিদ</h2>
            {loading ? <p>ওয়ার্কস্পেস লোড হচ্ছে…</p> : mosques.length ? (
              <div className="mosque-platform-table">
                {mosques.map((mosque) => (
                  <article key={mosque.id}>
                    <div className="mosque-platform-row-heading">
                      <div><h3>{mosque.name}</h3><span>{mosque.city} · /{mosque.slug}</span></div>
                      <span className={mosque.isSuspended ? 'mosque-status-pill suspended' : 'mosque-status-pill'}>{mosque.isSuspended ? 'স্থগিত' : 'সক্রিয়'}</span>
                    </div>
                    <p>{mosque._count.memberships} সদস্য · {mosque._count.donations} অনুদানের নথি</p>
                    <div className="mosque-platform-actions">
                      <Link href={`/mosques/${encodeURIComponent(mosque.slug)}`} target="_blank">পাবলিক প্রোফাইল</Link>
                      {mosque.memberships?.[0]?.status === 'INVITED' && (
                        <button type="button" onClick={() => void createAdminInvite(mosque)}>সেটআপ QR তৈরি করুন</button>
                      )}
                      <button type="button" onClick={() => void updateStatus(mosque, { isPublished: !mosque.isPublished })}>{mosque.isPublished ? 'প্রকাশনা প্রত্যাহার করুন' : 'প্রকাশ করুন'}</button>
                      <button type="button" onClick={() => void updateStatus(mosque, { isSuspended: !mosque.isSuspended })}>{mosque.isSuspended ? 'সক্রিয় করুন' : 'স্থগিত করুন'}</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="mosque-empty-state">এখনও কোনো মসজিদ ওয়ার্কস্পেস নেই।</p>}
          </section>
        </div>
      </div>
      {activeInvite && origin && (
        <div className="mosque-modal-backdrop" role="presentation" onClick={() => setActiveInvite(null)}>
          <section className="mosque-invite-modal" role="dialog" aria-modal="true" aria-labelledby="admin-invite-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="mosque-modal-close" aria-label="আমন্ত্রণ QR বন্ধ করুন" onClick={() => setActiveInvite(null)}>×</button>
            <p className="mosque-eyebrow">অ্যাডমিনের ব্যক্তিগত সেটআপ</p>
            <h2 id="admin-invite-title">{activeInvite.mosqueName}</h2>
            <p>এই একবার ব্যবহারযোগ্য QR-টি শেয়ার করুন <strong>{activeInvite.email}</strong>. এটির মেয়াদ সাত দিনে শেষ হবে।</p>
            <div className="mosque-invite-qr">
              <QRCodeSVG
                id="admin-invite-qr-code"
                value={`${origin}/admin-invite?mosque=${encodeURIComponent(activeInvite.mosqueSlug)}&token=${encodeURIComponent(activeInvite.token)}`}
                size={220}
                level="H"
                includeMargin
              />
            </div>
            <div className="mosque-platform-actions">
              <Link
                href={`/admin-invite/print?mosque=${encodeURIComponent(activeInvite.mosqueSlug)}&token=${encodeURIComponent(activeInvite.token)}&name=${encodeURIComponent(activeInvite.mosqueName)}`}
                target="_blank"
              >
                A4 প্রিন্ট করুন
              </Link>
              <button type="button" onClick={() => void shareInvite()}>আমন্ত্রণ শেয়ার করুন</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((entry): entry is string => typeof entry === 'string').join(' ');
  }

  return fallback;
}

function InlineFieldError({ name, message }: { name: string; message?: string }) {
  if (!message) return null;
  return <span id={fieldErrorId(name)} className="field-error" role="alert">{message}</span>;
}

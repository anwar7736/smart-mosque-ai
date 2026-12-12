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
      cogoToast.error('Unable to sign out. Please try again.');
    }
  }

  const loadMosques = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/mosque/platform/mosques', { cache: 'no-store' });
      const data: unknown = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(readMessage(data, 'Could not load mosque workspaces.'));
      }
      setMosques(data as PlatformMosque[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load mosque workspaces.');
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
        throw new Error(readMessage(result, 'Admin setup QR could not be created.'));
      }
      setActiveInvite({
        mosqueName: mosque.name,
        mosqueSlug: mosque.slug,
        token: result.token,
        email: 'email' in result && typeof result.email === 'string' ? result.email : '',
        expiresAt: 'expiresAt' in result && typeof result.expiresAt === 'string' ? result.expiresAt : '',
      });
      cogoToast.success('Administrator setup QR created.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Admin setup QR could not be created.';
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
        'Complete your mosque administrator account setup.',
        url,
      );
      if (result === 'copied') {
        setNotice('Invite link copied. Share it with the initial mosque administrator.');
        cogoToast.success('Invite link copied.');
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      const message = cause instanceof Error ? cause.message : 'Could not share the invite link.';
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
      cogoToast.error('Please correct the highlighted fields.');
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
      if (!response.ok) throw new Error(readMessage(result, 'Mosque workspace could not be created.'));
      form.reset();
      setFieldErrors({});
      setNotice('Mosque workspace and its first administrator were created.');
      cogoToast.success('Mosque workspace created successfully.');
      await loadMosques();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Mosque workspace could not be created.';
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
      if (!response.ok) throw new Error(readMessage(result, 'Mosque status could not be updated.'));
      setNotice(`${mosque.name} status updated.`);
      cogoToast.success(`${mosque.name} status updated.`);
      await loadMosques();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Mosque status could not be updated.';
      setError(message);
      cogoToast.error(message);
    }
  }

  return (
    <main className="mosque-platform-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav><Link href="/">Public directory</Link><Link href="/platform/backups">Backup</Link><button type="button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button></nav>
      </header>
      <div className="mosque-platform-content">
        <div className="mosque-workspace-title">
          <div><p className="mosque-eyebrow">Platform administration</p><h1>Mosque workspaces</h1></div>
          <span className="mosque-workspace-slug">{mosques.length} registered</span>
        </div>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}
        {notice && <p className="mosque-success-note" role="status">{notice}</p>}
        <div className="mosque-platform-grid">
          <section className="mosque-panel-card">
            <p className="mosque-eyebrow">Onboarding</p><h2>Create a mosque</h2>
            <form
              noValidate
              onSubmit={createMosque}
              onChange={(event) => {
                if (event.target instanceof HTMLInputElement && event.target.name) clearFieldError(event.target.name);
              }}
              className="mosque-workspace-form mosque-platform-form"
            >
              <label>Mosque name<input name="name" minLength={2} required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined} />{fieldErrors.name && <InlineFieldError name="name" message={fieldErrors.name} />}</label>
              <label>Public slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="central-mosque-dhaka" required aria-invalid={Boolean(fieldErrors.slug)} aria-describedby={fieldErrors.slug ? fieldErrorId('slug') : undefined} />{fieldErrors.slug && <InlineFieldError name="slug" message={fieldErrors.slug} />}</label>
              <label>Street address<input name="address" minLength={5} required aria-invalid={Boolean(fieldErrors.address)} aria-describedby={fieldErrors.address ? fieldErrorId('address') : undefined} />{fieldErrors.address && <InlineFieldError name="address" message={fieldErrors.address} />}</label>
              <label>City<input name="city" minLength={2} required aria-invalid={Boolean(fieldErrors.city)} aria-describedby={fieldErrors.city ? fieldErrorId('city') : undefined} />{fieldErrors.city && <InlineFieldError name="city" message={fieldErrors.city} />}</label>
              <label>Latitude (optional)<input type="number" step="any" name="latitude" min="-90" max="90" aria-invalid={Boolean(fieldErrors.latitude)} aria-describedby={fieldErrors.latitude ? fieldErrorId('latitude') : undefined} />{fieldErrors.latitude && <InlineFieldError name="latitude" message={fieldErrors.latitude} />}</label>
              <label>Longitude (optional)<input type="number" step="any" name="longitude" min="-180" max="180" aria-invalid={Boolean(fieldErrors.longitude)} aria-describedby={fieldErrors.longitude ? fieldErrorId('longitude') : undefined} />{fieldErrors.longitude && <InlineFieldError name="longitude" message={fieldErrors.longitude} />}</label>
              <label>Public email<input type="email" name="email" aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldErrorId('email') : undefined} />{fieldErrors.email && <InlineFieldError name="email" message={fieldErrors.email} />}</label>
              <label>Phone<input type="tel" name="phone" /></label>
              <hr />
              <h3>First mosque administrator</h3>
              <label>Name<input name="initialAdminName" minLength={2} required aria-invalid={Boolean(fieldErrors.initialAdminName)} aria-describedby={fieldErrors.initialAdminName ? fieldErrorId('initialAdminName') : undefined} />{fieldErrors.initialAdminName && <InlineFieldError name="initialAdminName" message={fieldErrors.initialAdminName} />}</label>
              <label>Email<input type="email" name="initialAdminEmail" required aria-invalid={Boolean(fieldErrors.initialAdminEmail)} aria-describedby={fieldErrors.initialAdminEmail ? fieldErrorId('initialAdminEmail') : undefined} />{fieldErrors.initialAdminEmail && <InlineFieldError name="initialAdminEmail" message={fieldErrors.initialAdminEmail} />}</label>
              <p>The initial administrator will set a password using a private setup QR. Existing accounts keep their current password.</p>
              <div className="mosque-platform-check"><label><input type="checkbox" name="publishImmediately" /> Publish mosque profile after creation</label></div>
              <hr />
              <h3>Optional mosque SSLCommerz merchant</h3>
              <p>Credentials belong to this mosque, are encrypted at rest, and are never shown again in the dashboard.</p>
              <label>Store ID<input name="sslCommerzStoreId" autoComplete="off" /></label>
              <label>Store password<input type="password" name="sslCommerzStorePassword" autoComplete="new-password" /></label>
              <div className="mosque-platform-check"><label><input type="checkbox" name="sslCommerzSandbox" defaultChecked /> Use SSLCommerz sandbox</label></div>
              <button className="mosque-primary-button" disabled={saving}>{saving ? 'Creating…' : 'Create workspace'}</button>
            </form>
          </section>
          <section className="mosque-panel-card mosque-platform-list">
            <p className="mosque-eyebrow">Tenants</p><h2>Registered mosques</h2>
            {loading ? <p>Loading workspaces…</p> : mosques.length ? (
              <div className="mosque-platform-table">
                {mosques.map((mosque) => (
                  <article key={mosque.id}>
                    <div className="mosque-platform-row-heading">
                      <div><h3>{mosque.name}</h3><span>{mosque.city} · /{mosque.slug}</span></div>
                      <span className={mosque.isSuspended ? 'mosque-status-pill suspended' : 'mosque-status-pill'}>{mosque.isSuspended ? 'Suspended' : 'Active'}</span>
                    </div>
                    <p>{mosque._count.memberships} members · {mosque._count.donations} donation records</p>
                    <div className="mosque-platform-actions">
                      <Link href={`/mosques/${encodeURIComponent(mosque.slug)}`} target="_blank">Public profile</Link>
                      {mosque.memberships?.[0]?.status === 'INVITED' && (
                        <button type="button" onClick={() => void createAdminInvite(mosque)}>Create setup QR</button>
                      )}
                      <button type="button" onClick={() => void updateStatus(mosque, { isPublished: !mosque.isPublished })}>{mosque.isPublished ? 'Unpublish' : 'Publish'}</button>
                      <button type="button" onClick={() => void updateStatus(mosque, { isSuspended: !mosque.isSuspended })}>{mosque.isSuspended ? 'Activate' : 'Suspend'}</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="mosque-empty-state">No mosque workspaces yet.</p>}
          </section>
        </div>
      </div>
      {activeInvite && origin && (
        <div className="mosque-modal-backdrop" role="presentation" onClick={() => setActiveInvite(null)}>
          <section className="mosque-invite-modal" role="dialog" aria-modal="true" aria-labelledby="admin-invite-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="mosque-modal-close" aria-label="Close invite QR" onClick={() => setActiveInvite(null)}>×</button>
            <p className="mosque-eyebrow">Private administrator setup</p>
            <h2 id="admin-invite-title">{activeInvite.mosqueName}</h2>
            <p>Share this one-time QR with <strong>{activeInvite.email}</strong>. It expires in seven days.</p>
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
                Print A4
              </Link>
              <button type="button" onClick={() => void shareInvite()}>Share invite</button>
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

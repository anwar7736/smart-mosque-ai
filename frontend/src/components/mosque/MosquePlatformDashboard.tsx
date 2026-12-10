'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { FormEvent, useCallback, useEffect, useState } from 'react';

type PlatformMosque = {
  id: string;
  slug: string;
  name: string;
  city: string;
  isPublished: boolean;
  isSuspended: boolean;
  createdAt: string;
  _count: { memberships: number; donations: number };
};

export default function MosquePlatformDashboard() {
  const [mosques, setMosques] = useState<PlatformMosque[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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

  useEffect(() => { void loadMosques(); }, [loadMosques]);

  async function createMosque(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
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
      setNotice('Mosque workspace and its first administrator were created.');
      await loadMosques();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Mosque workspace could not be created.');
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
      await loadMosques();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Mosque status could not be updated.');
    }
  }

  return (
    <main className="mosque-platform-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav><Link href="/">Public directory</Link><Link href="/platform/backups">Backup</Link><button type="button" onClick={() => void signOut({ callbackUrl: '/' })}>Sign out</button></nav>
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
            <form onSubmit={createMosque} className="mosque-workspace-form mosque-platform-form">
              <label>Mosque name<input name="name" minLength={2} required /></label>
              <label>Public slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="central-mosque-dhaka" required /></label>
              <label>Street address<input name="address" minLength={5} required /></label>
              <label>City<input name="city" minLength={2} required /></label>
              <label>Latitude (optional)<input type="number" step="any" name="latitude" min="-90" max="90" /></label>
              <label>Longitude (optional)<input type="number" step="any" name="longitude" min="-180" max="180" /></label>
              <label>Public email<input type="email" name="email" /></label>
              <label>Phone<input type="tel" name="phone" /></label>
              <hr />
              <h3>First mosque administrator</h3>
              <label>Name<input name="initialAdminName" minLength={2} required /></label>
              <label>Email<input type="email" name="initialAdminEmail" required /></label>
              <label>Temporary password (12+ characters)<input type="password" name="initialAdminPassword" minLength={12} required /></label>
              <p>If this email already has a Smart MosqueAI account, its current password stays unchanged.</p>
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

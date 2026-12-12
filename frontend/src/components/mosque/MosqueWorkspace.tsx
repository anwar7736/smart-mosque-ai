'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';

type WorkspaceSection = 'overview' | 'donations' | 'expenses' | 'assets' | 'events' | 'volunteers' | 'prayer-schedule' | 'members' | 'assistant';
type ApiRecord = Record<string, unknown>;
type DraftRecord = { id: string; action: string; summary: string; payload: unknown; expiresAt: string };

const sectionLabels: Record<WorkspaceSection, string> = {
  overview: 'Overview',
  donations: 'Donations',
  expenses: 'Expenses',
  assets: 'Assets',
  events: 'Events',
  volunteers: 'Volunteers',
  'prayer-schedule': 'Prayer schedule',
  members: 'Members & roles',
  assistant: 'AI assistant',
};

const sectionPermissions: Partial<Record<WorkspaceSection, string>> = {
  donations: 'donations:read',
  expenses: 'expenses:read',
  assets: 'assets:read',
  events: 'events:read',
  volunteers: 'volunteers:read',
  'prayer-schedule': 'prayer-schedule:read',
  members: 'members:read',
};

export default function MosqueWorkspace({ slug }: { slug: string }) {
  const { data: session, status } = useSession();
  const [section, setSection] = useState<WorkspaceSection>('overview');
  const [records, setRecords] = useState<Record<string, ApiRecord[]>>({});
  const [summary, setSummary] = useState<ApiRecord | null>(null);
  const [roles, setRoles] = useState<ApiRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantAnswer, setAssistantAnswer] = useState('');
  const [assistantDraft, setAssistantDraft] = useState<DraftRecord | null>(null);
  const [memberRoleKey, setMemberRoleKey] = useState('MEMBER');
  const [customRoleKey, setCustomRoleKey] = useState('CUSTOM_ROLE');
  const [roleName, setRoleName] = useState('');
  const [rolePermissions, setRolePermissions] = useState('');

  const user = session?.user;
  const permissionList = user?.permissions ?? [];
  const can = useCallback(
    (permission: string) => permissionList.includes('*') || permissionList.includes(permission),
    [permissionList],
  );
  const mosqueName = user?.tenantSlug === slug ? 'Mosque workspace' : 'Smart MosqueAI';

  const request = useCallback(async (path: string, init?: RequestInit): Promise<unknown> => {
    const response = await fetch(`/api/mosque/${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
      cache: 'no-store',
    });
    const data: unknown = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(readMessage(data, 'The request could not be completed.'));
    return data;
  }, []);

  const loadSection = useCallback(async (target: WorkspaceSection) => {
    if (target === 'overview' || target === 'assistant') return;
    setLoading(true);
    setError('');
    try {
      if (target === 'members') {
        const [members, availableRoles] = await Promise.all([
          request(`mosques/${encodeURIComponent(slug)}/members`),
          request(`mosques/${encodeURIComponent(slug)}/roles`),
        ]);
        setRecords((current) => ({ ...current, members: asRecords(members) }));
        setRoles(asRecords(availableRoles));
        return;
      }
      if (target === 'donations') {
        const [items, totals] = await Promise.all([
          request(`mosques/${encodeURIComponent(slug)}/donations`),
          can('donations:reports')
            ? request(`mosques/${encodeURIComponent(slug)}/donations/summary`)
            : Promise.resolve(null),
        ]);
        setRecords((current) => ({ ...current, donations: asRecords(items) }));
        setSummary(totals && typeof totals === 'object' ? totals as ApiRecord : null);
        return;
      }
      const items = await request(`mosques/${encodeURIComponent(slug)}/${target}`);
      setRecords((current) => ({ ...current, [target]: asRecords(items) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this section.');
    } finally {
      setLoading(false);
    }
  }, [can, request, slug]);

  useEffect(() => {
    if (status === 'authenticated' && user?.tenantSlug === slug) {
      void Promise.all(
        (Object.keys(sectionPermissions) as WorkspaceSection[])
          .filter((key) => can(sectionPermissions[key]!))
          .map((key) => loadSection(key)),
      );
    }
  }, [status, user?.tenantSlug, slug, loadSection]);

  const visibleSections = useMemo(() => (
    (Object.keys(sectionLabels) as WorkspaceSection[]).filter((key) => (
      key === 'overview'
      || key === 'assistant'
      || (sectionPermissions[key] ? can(sectionPermissions[key]!) : false)
    ))
  ), [permissionList]);

  async function submitResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const raw = Object.fromEntries(values.entries());
    const body: Record<string, unknown> = Object.fromEntries(
      Object.entries(raw).filter(([, value]) => typeof value === 'string' && value.trim() !== ''),
    );
    let route: string = section;
    let method = 'POST';

    if (section === 'prayer-schedule') {
      route = 'prayer-schedule';
      method = 'PUT';
    } else if (section === 'members') {
      if (form.dataset.form === 'role') {
        route = 'roles';
        body.permissions = rolePermissions.split(',').map((value) => value.trim()).filter(Boolean);
        body.name = roleName;
        body.key = customRoleKey;
      }
    } else if (section === 'volunteers' && form.dataset.form === 'assignment') {
      route = 'volunteers/assignments';
    } else if (section === 'assistant') {
      return;
    }
    if (section === 'volunteers' && form.dataset.form !== 'assignment' && typeof body.skills === 'string') {
      body.skills = body.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await request(`mosques/${encodeURIComponent(slug)}/${route}`, {
        method,
        body: JSON.stringify(body),
      });
      form.reset();
      setNotice('Saved successfully.');
      if (section === 'members' && form.dataset.form === 'role') {
        setRoleName('');
        setCustomRoleKey('CUSTOM_ROLE');
        setRolePermissions('');
      }
      await loadSection(section);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The record could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function updateMemberRole(membershipId: string, roleKey: string) {
    setError('');
    setNotice('');
    try {
      await request(`mosques/${encodeURIComponent(slug)}/members/${encodeURIComponent(membershipId)}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ roleKey }),
      });
      setNotice('Member role updated.');
      await loadSection('members');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member role could not be updated.');
    }
  }

  async function publishEvent(eventId: string) {
    setError('');
    setNotice('');
    try {
      await request(`mosques/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: true }),
      });
      setNotice('Event is now public.');
      await loadSection('events');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Event could not be published.');
    }
  }

  async function completeVolunteerAssignment(assignmentId: string) {
    setError('');
    setNotice('');
    try {
      await request(`mosques/${encodeURIComponent(slug)}/volunteers/assignments/${encodeURIComponent(assignmentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'COMPLETED' }),
      });
      setNotice('Volunteer assignment marked complete.');
      await loadSection('volunteers');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Assignment status could not be updated.');
    }
  }

  async function savePaymentSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await request(`mosques/${encodeURIComponent(slug)}/settings/sslcommerz`, {
        method: 'PATCH',
        body: JSON.stringify({
          storeId: values.get('storeId'),
          storePassword: values.get('storePassword') || undefined,
          sandbox: values.get('sandbox') === 'on',
        }),
      });
      form.reset();
      setNotice('Online donation settings saved. The merchant password remains encrypted and hidden.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Online donation settings could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    setAssistantDraft(null);
    try {
      const result = await request(`mosques/${encodeURIComponent(slug)}/assistant/message`, {
        method: 'POST',
        body: JSON.stringify({ message: assistantPrompt }),
      });
      if (result && typeof result === 'object') {
        setAssistantAnswer('answer' in result && typeof result.answer === 'string' ? result.answer : '');
        if ('draft' in result && isDraftRecord(result.draft)) {
          setAssistantDraft(result.draft);
        }
        if ('data' in result && result.data) {
          setAssistantAnswer((current) => `${current}\n${JSON.stringify(result.data, null, 2)}`);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Assistant request failed.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDraft() {
    if (!assistantDraft) return;
    setSaving(true);
    setError('');
    try {
      await request(
        `mosques/${encodeURIComponent(slug)}/assistant/drafts/${encodeURIComponent(assistantDraft.id)}/confirm`,
        { method: 'POST' },
      );
      setNotice('Confirmed and saved. The action was added to the audit log.');
      setAssistantDraft(null);
      setAssistantAnswer((current) => `${current}\nAction confirmed.`);
      await loadSection('overview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The assistant action could not be confirmed.');
    } finally {
      setSaving(false);
    }
  }

  if (status === 'loading') {
    return <main className="mosque-workspace-page"><p>Loading your workspace…</p></main>;
  }
  if (!user || user.tenantSlug !== slug) {
    return (
      <main className="mosque-workspace-page">
        <section className="mosque-panel-card">
          <h1>Sign in to this mosque</h1>
          <p>Access is limited to an active membership in this mosque.</p>
          <Link className="mosque-primary-button" href={`/login?callbackUrl=${encodeURIComponent(`/t/${slug}`)}`}>Continue to sign in</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mosque-workspace-page">
      <header className="mosque-workspace-topbar">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <div><span>{user.name}</span><button type="button" onClick={() => void signOut({ callbackUrl: '/' })}>Sign out</button></div>
      </header>
      <div className="mosque-workspace-layout">
        <aside className="mosque-workspace-sidebar">
          <p className="mosque-eyebrow">Mosque workspace</p>
          <h1>{mosqueName}</h1>
          <p className="mosque-workspace-role">{user.membershipRole?.replaceAll('_', ' ') ?? 'Member'}</p>
          <nav aria-label="Workspace sections">
            {visibleSections.map((item) => (
              <button key={item} type="button" className={section === item ? 'active' : ''} onClick={() => { setSection(item); setError(''); setNotice(''); void loadSection(item); }}>
                {sectionLabels[item]}
              </button>
            ))}
          </nav>
          <Link href={`/mosques/${encodeURIComponent(slug)}`} className="mosque-workspace-public-link">View public mosque page</Link>
        </aside>
        <section className="mosque-workspace-content">
          <div className="mosque-workspace-title">
            <div><p className="mosque-eyebrow">{sectionLabels[section]}</p><h2>{section === 'overview' ? 'Community overview' : sectionLabels[section]}</h2></div>
            <span className="mosque-workspace-slug">{slug}</span>
          </div>
          {error && <p className="mosque-inline-error" role="alert">{error}</p>}
          {notice && <p className="mosque-success-note" role="status">{notice}</p>}
          {loading && <p className="mosque-empty-state">Loading records…</p>}
          {!loading && section === 'overview' && <OverviewPanel userName={user.name || 'Member'} />}
          {!loading && section === 'assistant' && (
            <section className="mosque-panel-card mosque-workspace-assistant">
              <p>Ask about your mosque records or prepare a supported task. Any change is only saved after you review and confirm the draft.</p>
              <form onSubmit={askAssistant}>
                <label htmlFor="workspace-assistant">Message</label>
                <textarea id="workspace-assistant" rows={4} value={assistantPrompt} onChange={(event) => setAssistantPrompt(event.target.value)} placeholder="e.g. Record a 500 BDT individual donation today" required minLength={2} />
                <button className="mosque-primary-button" disabled={saving}>{saving ? 'Working…' : 'Ask Smart MosqueAI'}</button>
              </form>
              {assistantAnswer && <pre className="mosque-assistant-workspace-answer">{assistantAnswer}</pre>}
              {assistantDraft && (
                <div className="mosque-assistant-draft">
                  <strong>Review before saving</strong><p>{assistantDraft.summary}</p>
                  <pre>{JSON.stringify(assistantDraft.payload, null, 2)}</pre>
                  <button type="button" className="mosque-primary-button" disabled={saving} onClick={() => void confirmDraft()}>Confirm and save</button>
                  <small>Expires {new Date(assistantDraft.expiresAt).toLocaleString()}. Confirming creates an audit record.</small>
                </div>
              )}
            </section>
          )}
          {!loading && isDataSection(section) && (
            <div className="mosque-workspace-grid">
              {section === 'donations' && can('payments:configure') && (
                <section className="mosque-panel-card mosque-workspace-form-card">
                  <h3>Configure online donations</h3>
                  <p>Your mosque&apos;s SSLCommerz merchant credentials are encrypted at rest. Leave the password blank to keep the current one.</p>
                  <form onSubmit={savePaymentSettings} className="mosque-workspace-form">
                    <label>Store ID<input name="storeId" autoComplete="off" required /></label>
                    <label>Store password<input name="storePassword" type="password" autoComplete="new-password" /></label>
                    <label className="mosque-platform-check"><input name="sandbox" type="checkbox" defaultChecked /> Use SSLCommerz sandbox</label>
                    <button className="mosque-primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save payment settings'}</button>
                  </form>
                </section>
              )}
              {section === 'donations' && can('donations:read') && (
                <section className="mosque-panel-card mosque-donation-qr-panel">
                  <p className="mosque-eyebrow">Share with your community</p>
                  <h3>Donation QR code</h3>
                  <p>Print a polished A4 sheet or share the public donation page with donors.</p>
                  <Link className="mosque-primary-button" href={`/mosques/${encodeURIComponent(slug)}/donation-qr`}>
                    Print or share donation QR
                  </Link>
                </section>
              )}
              {section !== 'members' && section !== 'prayer-schedule' && (
                <section className="mosque-panel-card mosque-workspace-form-card">
                  <h3>{section === 'donations' ? 'Record a donation' : `Add ${sectionLabels[section].toLowerCase().replace(/s$/, '')}`}</h3>
                  <form onSubmit={submitResource} className="mosque-workspace-form">
                    <ResourceForm section={section} roles={roles} />
                    <button className="mosque-primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button>
                  </form>
                  {section === 'volunteers' && (
                    <form data-form="assignment" onSubmit={submitResource} className="mosque-workspace-form">
                      <h4>Assign a volunteer</h4>
                      <label>Volunteer
                        <select name="volunteerId" required defaultValue="">
                          <option value="" disabled>Select volunteer</option>
                          {(records.volunteers ?? []).map((volunteer) => (
                            <option key={String(volunteer.id)} value={String(volunteer.id)}>{String(volunteer.name)}</option>
                          ))}
                        </select>
                      </label>
                      <label>Duty<input name="duty" minLength={2} required /></label>
                      <label>Related event (optional)
                        <select name="eventId" defaultValue="">
                          <option value="">No event</option>
                          {(records.events ?? []).map((event) => (
                            <option key={String(event.id)} value={String(event.id)}>{String(event.title)}</option>
                          ))}
                        </select>
                      </label>
                      <label>Starts at (optional)<input type="datetime-local" name="startsAt" /></label>
                      <button className="mosque-primary-button" disabled={saving}>Assign volunteer</button>
                    </form>
                  )}
                </section>
              )}
              {section === 'members' && can('roles:manage') && (
                <section className="mosque-panel-card mosque-workspace-form-card">
                  <h3>Create a custom role</h3>
                  <form data-form="role" onSubmit={submitResource} className="mosque-workspace-form">
                    <label>Role name<input value={roleName} onChange={(event) => setRoleName(event.target.value)} required /></label>
                    <label>Role key (uppercase, e.g. LIBRARIAN)<input value={customRoleKey} onChange={(event) => setCustomRoleKey(event.target.value.toUpperCase())} required /></label>
                    <label>Permissions (comma-separated)<input value={rolePermissions} onChange={(event) => setRolePermissions(event.target.value)} placeholder="events:read, prayer-schedule:read" /></label>
                    <button className="mosque-primary-button" disabled={saving}>Create role</button>
                  </form>
                </section>
              )}
              {section === 'prayer-schedule' && (
                <section className="mosque-panel-card mosque-workspace-form-card">
                  <h3>Publish Jamaat times</h3>
                  <form onSubmit={submitResource} className="mosque-workspace-form">
                    <ResourceForm section={section} roles={roles} />
                    <button className="mosque-primary-button" disabled={saving}>Save schedule</button>
                  </form>
                </section>
              )}
              <section className="mosque-panel-card mosque-workspace-records">
                <h3>{sectionLabels[section]}</h3>
                {section === 'donations' && summary && <SummaryCards summary={summary} />}
                {section === 'members' && can('members:create') && (
                  <form onSubmit={submitResource} className="mosque-workspace-form mosque-member-create-form">
                    <h4>Add a member</h4>
                    <ResourceForm section="members" roles={roles} roleKey={memberRoleKey} onRoleChange={setMemberRoleKey} />
                    <button className="mosque-primary-button" disabled={saving}>Add member</button>
                  </form>
                )}
                <RecordList
                  records={records[section] ?? []}
                  section={section}
                  roles={roles}
                  canManageRoles={can('roles:manage')}
                  canUpdateEvents={can('events:update')}
                  onMemberRoleChange={updateMemberRole}
                  onPublishEvent={publishEvent}
                  onAssignmentComplete={completeVolunteerAssignment}
                />
              </section>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function isDataSection(section: WorkspaceSection) {
  return ['donations', 'expenses', 'assets', 'events', 'volunteers', 'prayer-schedule', 'members'].includes(section);
}

function OverviewPanel({ userName }: { userName: string }) {
  return (
    <div className="mosque-overview-grid">
      <article className="mosque-overview-card"><span>Account</span><strong>{userName}</strong><small>Active mosque membership</small></article>
      <article className="mosque-overview-card"><span>Shared records</span><strong>Tenant-scoped</strong><small>Data access is enforced by the API.</small></article>
      <article className="mosque-overview-card"><span>AI assistance</span><strong>Review before saving</strong><small>Changes need your explicit confirmation.</small></article>
      <article className="mosque-overview-card"><span>Public profile</span><strong>QR ready</strong><small>Share your public page to show schedules and donation details.</small></article>
    </div>
  );
}

function ResourceForm({
  section,
  roles,
  roleKey,
  onRoleChange,
}: {
  section: WorkspaceSection;
  roles: ApiRecord[];
  roleKey?: string;
  onRoleChange?: (key: string) => void;
}) {
  if (section === 'donations') {
    return <>
      <label>Amount (BDT)<input type="number" name="amount" min="0.01" step="0.01" required /></label>
      <label>Donation frequency/type<select name="type" defaultValue="INDIVIDUAL"><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="INDIVIDUAL">Individual</option></select></label>
      <label>Donor name (optional)<input name="donorName" /></label>
      <label>Member ID (optional)<input name="donorMembershipId" /></label>
      <label>Note (optional)<input name="note" /></label>
    </>;
  }
  if (section === 'expenses') {
    return <>
      <label>Category<input name="category" required /></label>
      <label>Description<input name="description" required /></label>
      <label>Amount (BDT)<input type="number" name="amount" min="0.01" step="0.01" required /></label>
      <label>Date<input type="date" name="incurredAt" required /></label>
      <label>Receipt URL (HTTPS)<input type="url" name="receiptUrl" /></label>
    </>;
  }
  if (section === 'assets') {
    return <>
      <label>Asset name<input name="name" required /></label>
      <label>Category<input name="category" required /></label>
      <label>Location<input name="location" /></label>
      <label>Condition<input name="condition" /></label>
      <label>Purchase value (BDT)<input type="number" name="purchaseValue" min="0" step="0.01" /></label>
      <label>Purchase date<input type="date" name="purchaseDate" /></label>
      <label>Maintenance notes<input name="maintenanceNotes" /></label>
    </>;
  }
  if (section === 'events') {
    return <>
      <label>Event title<input name="title" required /></label>
      <label>Location<input name="location" /></label>
      <label>Starts at<input type="datetime-local" name="startsAt" required /></label>
      <label>Ends at<input type="datetime-local" name="endsAt" /></label>
      <label>Description<textarea name="description" rows={3} /></label>
    </>;
  }
  if (section === 'volunteers') {
    return <>
      <label>Volunteer name<input name="name" required /></label>
      <label>Phone<input name="phone" /></label>
      <label>Email<input type="email" name="email" /></label>
      <label>Skills (comma-separated)<input name="skills" /></label>
      <label>Availability<input name="availability" /></label>
    </>;
  }
  if (section === 'prayer-schedule') {
    return <>
      <label>Date<input type="date" name="date" required /></label>
      <label>Fajr Jamaat<input type="time" name="fajrJamaat" /></label>
      <label>Dhuhr Jamaat<input type="time" name="dhuhrJamaat" /></label>
      <label>Asr Jamaat<input type="time" name="asrJamaat" /></label>
      <label>Maghrib Jamaat<input type="time" name="maghribJamaat" /></label>
      <label>Isha Jamaat<input type="time" name="ishaJamaat" /></label>
      <label>Jumu&apos;ah Jamaat<input type="time" name="jummahJamaat" /></label>
      <label>Notes<input name="notes" /></label>
    </>;
  }
  if (section === 'members') {
    return <>
      <label>Name<input name="name" required /></label>
      <label>Email<input type="email" name="email" required /></label>
      <label>Temporary password<input type="password" name="password" minLength={12} required /></label>
      <p>If this email already has an account, its current password stays unchanged.</p>
      <label>Role<select name="roleKey" value={roleKey ?? 'MEMBER'} onChange={(event) => onRoleChange?.(event.target.value)}>{roles.map((role) => <option key={String(role.key)} value={String(role.key)}>{String(role.name)}</option>)}</select></label>
    </>;
  }
  return null;
}

function RecordList({
  records,
  section,
  roles,
  canManageRoles,
  canUpdateEvents,
  onMemberRoleChange,
  onPublishEvent,
  onAssignmentComplete,
}: {
  records: ApiRecord[];
  section: WorkspaceSection;
  roles: ApiRecord[];
  canManageRoles: boolean;
  canUpdateEvents: boolean;
  onMemberRoleChange: (membershipId: string, roleKey: string) => void;
  onPublishEvent: (eventId: string) => void;
  onAssignmentComplete: (assignmentId: string) => void;
}) {
  if (!records.length) return <p className="mosque-empty-state">No records yet.</p>;
  const fields: Record<WorkspaceSection, string[]> = {
    overview: [],
    donations: ['donatedAt', 'type', 'amount', 'status', 'donorName'],
    expenses: ['incurredAt', 'category', 'description', 'amount'],
    assets: ['name', 'category', 'location', 'condition'],
    events: ['startsAt', 'title', 'location', 'isPublished'],
    volunteers: ['name', 'phone', 'email', 'availability'],
    'prayer-schedule': ['date', 'fajrJamaat', 'dhuhrJamaat', 'asrJamaat', 'maghribJamaat', 'ishaJamaat', 'jummahJamaat'],
    members: ['user', 'role', 'status'],
    assistant: [],
  };
  return (
    <div className="mosque-record-list">
      {records.map((record, index) => (
        <article key={String(record.id ?? index)}>
          {fields[section].map((field) => {
            const value = record[field];
            const label = field.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
            return <p key={field}><span>{label}</span><strong>{displayValue(value, field)}</strong></p>;
          })}
          {section === 'members' && canManageRoles && typeof record.id === 'string'
            && record.role !== null && typeof record.role === 'object' && 'key' in record.role && (
              <label>Change role
                <select
                  defaultValue={String(record.role.key)}
                  onChange={(event) => onMemberRoleChange(record.id as string, event.target.value)}
                >
                  {roles.map((role) => <option key={String(role.key)} value={String(role.key)}>{String(role.name)}</option>)}
                </select>
              </label>
            )}
          {section === 'events' && canUpdateEvents && record.isPublished === false && typeof record.id === 'string' && (
            <button type="button" className="mosque-secondary-button" onClick={() => onPublishEvent(record.id as string)}>Publish event</button>
          )}
          {section === 'volunteers' && Array.isArray(record.assignments) && (
            <div className="mosque-volunteer-assignments">
              {(record.assignments as ApiRecord[]).map((assignment) => (
                <p key={String(assignment.id)}>
                  <span>{String(assignment.duty)} · {displayValue(assignment.status, 'status')}</span>
                  {assignment.status !== 'COMPLETED' && assignment.status !== 'CANCELLED' && typeof assignment.id === 'string' && (
                    <button type="button" onClick={() => onAssignmentComplete(assignment.id as string)}>Mark complete</button>
                  )}
                </p>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function SummaryCards({ summary }: { summary: ApiRecord }) {
  const groups = Array.isArray(summary.groups) ? summary.groups as ApiRecord[] : [];
  return (
    <div className="mosque-donation-summary">
      <strong>Total: BDT {Number(summary.total ?? 0).toLocaleString()}</strong>
      <span>{groups.reduce((count, item) => count + Number(item.count ?? 0), 0)} recorded donations</span>
    </div>
  );
}

function asRecords(value: unknown): ApiRecord[] {
  return Array.isArray(value)
    ? value.filter((item): item is ApiRecord => Boolean(item) && typeof item === 'object')
    : [];
}

function isDraftRecord(value: unknown): value is DraftRecord {
  return value !== null
    && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string'
    && 'action' in value && typeof value.action === 'string'
    && 'summary' in value && typeof value.summary === 'string'
    && 'expiresAt' in value && typeof value.expiresAt === 'string'
    && 'payload' in value;
}

function displayValue(value: unknown, key: string): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') {
    if ('name' in value && typeof value.name === 'string') return value.name;
    if ('key' in value && typeof value.key === 'string') return value.key;
    if ('user' in value && value.user && typeof value.user === 'object' && 'name' in value.user) {
      return String(value.user.name);
    }
    return 'Details available';
  }
  if (key === 'amount') return `BDT ${Number(value).toLocaleString()}`;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && key.toLowerCase().includes('at')) return new Date(value).toLocaleString();
  return String(value);
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((entry): entry is string => typeof entry === 'string').join(' ');
  }
  return fallback;
}

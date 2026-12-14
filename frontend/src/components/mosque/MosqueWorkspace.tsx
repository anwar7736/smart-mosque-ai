'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload, faPrint, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, FormFieldErrors, validateFormFields } from '../../utils/form-validation';
import Select2Field from '../Select2Field';
import MosqueAccountSettings from './MosqueAccountSettings';
import DonationReceipt, {
  DonationReceiptData,
  downloadDonationReceiptAsJpg,
  shareDonationReceipt as shareDonationReceiptFile,
} from './DonationReceipt';
import MosqueOnlinePaymentSetting from './MosqueOnlinePaymentSetting';

type WorkspaceSection = 'overview' | 'donations' | 'expenses' | 'assets' | 'events' | 'volunteers' | 'prayer-schedule' | 'members' | 'assistant' | 'profile' | 'security';
type ApiRecord = Record<string, unknown>;
type DraftRecord = { id: string; action: string; summary: string; payload: unknown; expiresAt: string };
type ResourceModalState = { section: WorkspaceSection; record?: ApiRecord; form?: 'role' | 'assignment' };

const sectionLabels: Record<WorkspaceSection, string> = {
  overview: 'সারসংক্ষেপ',
  donations: 'দান',
  expenses: 'ব্যয়',
  assets: 'সম্পদ',
  events: 'অনুষ্ঠান',
  volunteers: 'স্বেচ্ছাসেবক',
  'prayer-schedule': 'নামাজের সময়সূচি',
  members: 'সদস্য ও ভূমিকা',
  assistant: 'এআই সহকারী',
  profile: 'আমার প্রোফাইল',
  security: 'নিরাপত্তা',
};

const routeSectionNames: Record<WorkspaceSection, string> = {
  overview: 'overview',
  donations: 'donations',
  expenses: 'expenses',
  assets: 'assets',
  events: 'events',
  volunteers: 'volunteers',
  'prayer-schedule': 'prayer-schedule',
  members: 'members',
  assistant: 'assistant',
  profile: 'profile',
  security: 'security',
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
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [section, setSection] = useState<WorkspaceSection>('overview');
  const [records, setRecords] = useState<Record<string, ApiRecord[]>>({});
  const [summary, setSummary] = useState<ApiRecord | null>(null);
  const [roles, setRoles] = useState<ApiRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantAnswer, setAssistantAnswer] = useState('');
  const [assistantDraft, setAssistantDraft] = useState<DraftRecord | null>(null);
  const [memberRoleKey, setMemberRoleKey] = useState('MEMBER');
  const [customRoleKey, setCustomRoleKey] = useState('CUSTOM_ROLE');
  const [roleName, setRoleName] = useState('');
  const [rolePermissions, setRolePermissions] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [resourceModal, setResourceModal] = useState<ResourceModalState | null>(null);
  const [resourceModalClosing, setResourceModalClosing] = useState(false);
  const [origin, setOrigin] = useState('');
  const [assignmentVolunteerId, setAssignmentVolunteerId] = useState('');
  const [assignmentEventId, setAssignmentEventId] = useState('');
  const [mosqueName, setMosqueName] = useState('মসজিদের তথ্য');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [receiptRecord, setReceiptRecord] = useState<DonationReceiptData | null>(null);

  function openResourceModal(next: ResourceModalState) {
    setFieldErrors({});
    setError('');
    setNotice('');
    setResourceModalClosing(false);
    setResourceModal(next);
  }

  function closeResourceModal() {
    if (saving) return;
    if (resourceModalClosing) return;
    setFieldErrors({});
    setError('');
    setResourceModalClosing(true);
    window.setTimeout(() => {
      setResourceModalClosing(false);
      setResourceModalClosing(false);
      setResourceModal(null);
    }, 220);
  }

  useEffect(() => {
    if (!resourceModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeResourceModal();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [resourceModal, saving]);

  const user = session?.user;
  const permissionList = user?.permissions ?? [];
  const can = useCallback(
    (permission: string) => permissionList.includes('*') || permissionList.includes(permission),
    [permissionList],
  );

  useEffect(() => {
    setOrigin(window.location.origin);
    let active = true;
    fetch(`/api/mosque/public/mosques/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (response.ok && result && typeof result === 'object' && 'name' in result && typeof result.name === 'string') {
          if (active) setMosqueName(result.name);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [slug]);

  function printDonationQr() {
    const root = document.documentElement;
    root.classList.add('mosque-qr-print-mode');
    window.addEventListener('afterprint', () => root.classList.remove('mosque-qr-print-mode'), { once: true });
    window.print();
  }

  function printProfileQr() {
    const root = document.documentElement;
    root.classList.add('mosque-qr-print-mode');
    window.addEventListener('afterprint', () => root.classList.remove('mosque-qr-print-mode'), { once: true });
    window.print();
  }

  function printDonationReceipt(record: ApiRecord) {
    const fund = record.fund && typeof record.fund === 'object' ? record.fund as ApiRecord : {};
    setReceiptRecord({
      id: typeof record.id === 'string' ? record.id : undefined,
      transactionId: typeof record.transactionId === 'string' ? record.transactionId : null,
      mosqueName,
      amount: Number(record.amount ?? 0),
      currency: typeof record.currency === 'string' ? record.currency : 'BDT',
      status: typeof record.status === 'string' ? record.status : undefined,
      donorName: typeof record.donorName === 'string' ? record.donorName : null,
      fundName: typeof fund.name === 'string' ? fund.name : null,
      paymentMethod: typeof record.paymentMethod === 'string' ? record.paymentMethod : null,
      type: typeof record.type === 'string' ? record.type : null,
      donatedAt: typeof record.donatedAt === 'string' ? record.donatedAt : null,
    });
    const root = document.documentElement;
    root.classList.add('mosque-donation-print-mode');
    window.addEventListener('afterprint', () => root.classList.remove('mosque-donation-print-mode'), { once: true });
    window.setTimeout(() => window.print(), 80);
  }

  function downloadDonationReceipt(record: ApiRecord) {
    const fund = record.fund && typeof record.fund === 'object' ? record.fund as ApiRecord : {};
    const data: DonationReceiptData = {
      id: typeof record.id === 'string' ? record.id : undefined,
      transactionId: typeof record.transactionId === 'string' ? record.transactionId : null,
      mosqueName,
      amount: Number(record.amount ?? 0),
      currency: typeof record.currency === 'string' ? record.currency : 'BDT',
      status: typeof record.status === 'string' ? record.status : undefined,
      donorName: typeof record.donorName === 'string' ? record.donorName : null,
      fundName: typeof fund.name === 'string' ? fund.name : null,
      paymentMethod: typeof record.paymentMethod === 'string' ? record.paymentMethod : null,
      type: typeof record.type === 'string' ? record.type : null,
      donatedAt: typeof record.donatedAt === 'string' ? record.donatedAt : null,
    };
    setReceiptRecord(data);
    window.setTimeout(() => {
      void downloadDonationReceiptAsJpg(`donation-${data.transactionId || data.id || 'receipt'}.jpg`)
        .catch((cause) => setError(cause instanceof Error ? cause.message : 'JPG রসিদ তৈরি করা যায়নি।'));
    }, 80);
  }

  function shareDonationReceipt(record: ApiRecord) {
    const fund = record.fund && typeof record.fund === 'object' ? record.fund as ApiRecord : {};
    const data: DonationReceiptData = {
      id: typeof record.id === 'string' ? record.id : undefined,
      transactionId: typeof record.transactionId === 'string' ? record.transactionId : null,
      mosqueName,
      amount: Number(record.amount ?? 0),
      currency: typeof record.currency === 'string' ? record.currency : 'BDT',
      status: typeof record.status === 'string' ? record.status : undefined,
      donorName: typeof record.donorName === 'string' ? record.donorName : null,
      fundName: typeof fund.name === 'string' ? fund.name : null,
      paymentMethod: typeof record.paymentMethod === 'string' ? record.paymentMethod : null,
      type: typeof record.type === 'string' ? record.type : null,
      donatedAt: typeof record.donatedAt === 'string' ? record.donatedAt : null,
    };
    setReceiptRecord(data);
    window.setTimeout(() => {
      void shareDonationReceiptFile(data)
        .catch((cause) => setError(cause instanceof Error ? cause.message : 'রসিদ শেয়ার করা যায়নি।'));
    }, 80);
  }

  function clearFieldError(name: string) {
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function handleFormChange(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)
      && target.name
    ) {
      clearFieldError(target.name);
    }
  }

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
    if (!response.ok) throw new Error(readMessage(data, 'অনুরোধটি সম্পন্ন করা যায়নি।'));
    return data;
  }, []);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      router.replace('/login');
    } catch (cause) {
      console.error('Unable to sign out:', cause);
      setSigningOut(false);
      cogoToast.error('সাইন আউট করা যায়নি। আবার চেষ্টা করুন।');
    }
  }

  const loadSection = useCallback(async (target: WorkspaceSection) => {
    if (target === 'overview' || target === 'assistant' || target === 'profile' || target === 'security') return;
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
      setError(cause instanceof Error ? cause.message : 'এই বিভাগটি লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [can, request, slug]);

  useEffect(() => {
    if (status !== 'authenticated' || user?.tenantSlug !== slug) return;
    const routeParts = (pathname || '').split('/').filter(Boolean);
    const routeValue = routeParts[2] || 'overview';
    const nextSection = (Object.keys(routeSectionNames) as WorkspaceSection[])
      .find((key) => routeSectionNames[key] === routeValue) || 'overview';
    setSection(nextSection);
    setError('');
    setNotice('');
    setFieldErrors({});
    setSidebarOpen(false);
    void loadSection(nextSection);
  }, [status, user?.tenantSlug, slug, pathname, loadSection]);

  const visibleSections = useMemo(() => (
    (Object.keys(sectionLabels) as WorkspaceSection[]).filter((key) => (
      key === 'overview'
      || key === 'profile'
      || key === 'security'
      || (key !== 'assistant' && (sectionPermissions[key] ? can(sectionPermissions[key]!) : false))
    ))
  ), [permissionList]);

  async function submitResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const validationErrors = validateFormFields(form);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      cogoToast.error('চিহ্নিত ঘরগুলোর তথ্য ঠিক করুন।');
      return;
    }
    const values = new FormData(form);
    const raw = Object.fromEntries(values.entries());
    const body: Record<string, unknown> = Object.fromEntries(
      Object.entries(raw).filter(([, value]) => typeof value === 'string' && value.trim() !== ''),
    );
    const targetSection = resourceModal?.section ?? section;
    let route: string = targetSection;
    let method = 'POST';

    if (targetSection === 'prayer-schedule') {
      route = 'prayer-schedule';
      method = 'PUT';
    } else if (targetSection === 'members') {
      if (form.dataset.form === 'role-update' && resourceModal?.record?.id) {
        route = `members/${encodeURIComponent(String(resourceModal.record.id))}/role`;
        method = 'PATCH';
      } else if (form.dataset.form === 'role') {
        route = 'roles';
        body.permissions = rolePermissions.split(',').map((value) => value.trim()).filter(Boolean);
        body.name = roleName;
        body.key = customRoleKey;
        delete body.customRoleName;
      }
    } else if (targetSection === 'volunteers' && form.dataset.form === 'assignment') {
      route = 'volunteers/assignments';
    } else if (targetSection === 'assistant') {
      return;
    }
    if (targetSection === 'volunteers' && form.dataset.form !== 'assignment' && typeof body.skills === 'string') {
      body.skills = body.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
    }
    if (resourceModal?.record && targetSection !== 'prayer-schedule' && targetSection !== 'members') {
      route = `${route}/${encodeURIComponent(String(resourceModal.record.id))}`;
      method = 'PATCH';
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
      setFieldErrors({});
      setResourceModal(null);
      setAssignmentVolunteerId('');
      setAssignmentEventId('');
      setNotice('সফলভাবে সংরক্ষণ করা হয়েছে।');
      cogoToast.success('সফলভাবে সংরক্ষণ করা হয়েছে।');
      if (targetSection === 'members' && form.dataset.form === 'role') {
        setRoleName('');
        setCustomRoleKey('CUSTOM_ROLE');
        setRolePermissions('');
      }
      await loadSection(targetSection);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'তথ্য সংরক্ষণ করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setSaving(false);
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
      setNotice('আয়োজনটি এখন সবার জন্য প্রকাশিত।');
      await loadSection('events');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'আয়োজনটি প্রকাশ করা যায়নি।');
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
      setNotice('স্বেচ্ছাসেবকের দায়িত্ব সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
      await loadSection('volunteers');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'দায়িত্বের অবস্থা হালনাগাদ করা যায়নি।');
    }
  }

  async function savePaymentSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const validationErrors = validateFormFields(form);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      cogoToast.error('চিহ্নিত ঘরগুলোর তথ্য ঠিক করুন।');
      return;
    }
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
      setFieldErrors({});
      setNotice('অনলাইন অনুদানের সেটিংস সংরক্ষণ করা হয়েছে। মার্চেন্টের পাসওয়ার্ড এনক্রিপ্ট করা ও গোপন রাখা হয়েছে।');
      cogoToast.success('অনলাইন অনুদানের সেটিংস সংরক্ষণ করা হয়েছে।');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'অনলাইন অনুদানের সেটিংস সংরক্ষণ করা যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validateFormFields(event.currentTarget);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      cogoToast.error('চিহ্নিত ঘরগুলোর তথ্য ঠিক করুন।');
      return;
    }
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
      cogoToast.success('সহকারীর উত্তর প্রস্তুত।');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'সহকারীর কাছে অনুরোধ পাঠানো যায়নি।';
      setError(message);
      cogoToast.error(message);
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
      setNotice('নিশ্চিত করে সংরক্ষণ করা হয়েছে। কাজটি নিরীক্ষা লগে যোগ হয়েছে।');
      setAssistantDraft(null);
      setAssistantAnswer((current) => `${current}\nকাজটি নিশ্চিত করা হয়েছে।`);
      await loadSection('overview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'সহকারীর কাজটি নিশ্চিত করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  if (status === 'loading') {
    return <main className="mosque-workspace-page"><p>আপনার কর্মক্ষেত্র লোড হচ্ছে…</p></main>;
  }
  if (!user || user.tenantSlug !== slug) {
    return (
      <main className="mosque-workspace-page">
        <section className="mosque-panel-card">
          <h1>এই মসজিদে প্রবেশ করুন</h1>
          <p>এই কর্মক্ষেত্রে প্রবেশের জন্য সক্রিয় সদস্যপদ প্রয়োজন।</p>
          <Link className="mosque-primary-button" href={`/login?callbackUrl=${encodeURIComponent(`/t/${slug}`)}`}>সাইন ইন করুন</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mosque-workspace-page">
      <header className="mosque-workspace-topbar">
        <button type="button" className="mosque-sidebar-toggle" onClick={() => setSidebarOpen((open) => !open)} aria-expanded={sidebarOpen} aria-controls="mosque-workspace-sidebar">
          <span aria-hidden="true">☰</span><span>মেনু</span>
        </button>
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <div><span>{user.name}</span><button type="button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</button></div>
      </header>
      <div className="mosque-workspace-layout">
        <button type="button" className={`mosque-workspace-backdrop${sidebarOpen ? ' is-open' : ''}`} onClick={() => setSidebarOpen(false)} aria-label="মেনু বন্ধ করুন" tabIndex={sidebarOpen ? 0 : -1} />
        <aside id="mosque-workspace-sidebar" className={`mosque-workspace-sidebar${sidebarOpen ? ' is-open' : ''}`}>
          <p className="mosque-eyebrow">মসজিদ পরিচালনা</p>
          <h1>{mosqueName}</h1>
          <p className="mosque-workspace-role">{user.membershipRole === 'MOSQUE_ADMIN' ? 'মসজিদ প্রশাসক' : user.membershipRole?.replaceAll('_', ' ') ?? 'সদস্য'}</p>
          <nav aria-label="কর্মক্ষেত্রের বিভাগ">
            {visibleSections.map((item) => (
              <Link
                key={item}
                href={item === 'overview' ? `/t/${encodeURIComponent(slug)}` : `/t/${encodeURIComponent(slug)}/${routeSectionNames[item]}`}
                className={section === item ? 'active' : ''}
                onClick={() => {
                  setSidebarOpen(false);
                  setError('');
                  setNotice('');
                  setFieldErrors({});
                }}
              >
                {sectionLabels[item]}
              </Link>
            ))}
          </nav>
          <Link href={`/mosques/${encodeURIComponent(slug)}`} className="mosque-workspace-public-link">সবার জন্য মসজিদ পেজ দেখুন</Link>
        </aside>
        <section className="mosque-workspace-content">
          <div className="mosque-workspace-title">
            <div><p className="mosque-eyebrow">{sectionLabels[section]}</p><h2>{section === 'overview' ? 'কমিউনিটির সারসংক্ষেপ' : sectionLabels[section]}</h2></div>
            <div className="mosque-workspace-title-actions">
              <span className="mosque-workspace-slug">{slug}</span>
              {isDataSection(section) && section !== 'donations' && can(`${section === 'prayer-schedule' ? 'prayer-schedule' : section}:create`) && section !== 'prayer-schedule' && (
                <button type="button" className="mosque-primary-button" onClick={() => openResourceModal({ section })}>
                  + নতুন যোগ করুন
                </button>
              )}
              {section === 'prayer-schedule' && can('prayer-schedule:update') && (
                <button type="button" className="mosque-primary-button" onClick={() => openResourceModal({ section })}>
                  + সময়সূচি যোগ করুন
                </button>
              )}
              {section === 'members' && can('roles:manage') && (
                <button type="button" className="mosque-secondary-button" onClick={() => openResourceModal({ section, form: 'role' })}>
                  + ভূমিকা যোগ করুন
                </button>
              )}
              {section === 'volunteers' && can('volunteers:update') && (
                <button type="button" className="mosque-secondary-button" onClick={() => openResourceModal({ section, form: 'assignment' })}>
                  স্বেচ্ছাসেবককে দায়িত্ব দিন
                </button>
              )}
            </div>
          </div>
          {error && <p className="mosque-inline-error" role="alert">{error}</p>}
          {notice && <p className="mosque-success-note" role="status">{notice}</p>}
          {loading && (
            <div className="mosque-skeleton-grid" role="status" aria-label="তথ্য লোড হচ্ছে">
              {[0, 1, 2, 3].map((item) => (
                <div className="app-skeleton-card" key={item}>
                  <div className="app-skeleton app-skeleton-line" />
                  <div className="app-skeleton app-skeleton-line" style={{ width: '72%' }} />
                  <div className="app-skeleton app-skeleton-line" style={{ width: '44%' }} />
                </div>
              ))}
            </div>
          )}
          {!loading && section === 'profile' && <MosqueAccountSettings mode="profile" slug={slug} />}
          {!loading && section === 'security' && <MosqueAccountSettings mode="security" slug={slug} />}
          {!loading && section === 'overview' && (
            <>
              <OverviewPanel
                userName={user.name || 'সদস্য'}
                mosqueName={mosqueName}
                membershipRole={user.membershipRole || 'সদস্য'}
                publicUrl={`/mosques/${encodeURIComponent(slug)}`}
              />
              <section className="mosque-panel-card mosque-profile-qr-panel">
                <p className="mosque-eyebrow">কমিউনিটির সঙ্গে শেয়ার করুন</p>
                <h3>মসজিদের তথ্য QR কোড</h3>
                <p>অত্র মসজিদ সম্পর্কে জানতে QR কোডটি স্ক্যান করুন</p>
                <div className="mosque-workspace-qr mosque-print-target">
                  {origin && <QRCodeSVG value={`${origin}/mosques/${encodeURIComponent(slug)}`} size={180} level="M" includeMargin />}
                  <strong>{mosqueName}</strong>
                  <span>অত্র মসজিদ সম্পর্কে জানতে QR কোডটি স্ক্যান করুন</span>
                  <span>{origin && `${origin}/mosques/${encodeURIComponent(slug)}`}</span>
                </div>
                <button type="button" className="mosque-primary-button mosque-qr-print-button" onClick={printProfileQr} disabled={!origin}>
                  QR কোড প্রিন্ট করুন
                </button>
              </section>
            </>
          )}
          {!loading && section === 'assistant' && (
            <section className="mosque-panel-card mosque-workspace-assistant">
              <p>মসজিদের নথি সম্পর্কে জিজ্ঞাসা করুন বা সমর্থিত কোনো কাজের খসড়া তৈরি করুন। পর্যালোচনা করে নিশ্চিত করার পরই পরিবর্তন সংরক্ষিত হবে।</p>
              <form noValidate onSubmit={askAssistant} onChange={handleFormChange}>
                <label htmlFor="workspace-assistant">বার্তা</label>
                <textarea
                  id="workspace-assistant"
                  name="message"
                  rows={4}
                  value={assistantPrompt}
                  aria-invalid={Boolean(fieldErrors.message)}
                  aria-describedby={fieldErrors.message ? fieldErrorId('message') : undefined}
                  onChange={(event) => setAssistantPrompt(event.target.value)}
                  placeholder="যেমন: আজকের ৫০০ টাকার ব্যক্তিগত অনুদান নথিভুক্ত করুন"
                  required
                  minLength={2}
                />
                <InlineFieldError name="message" message={fieldErrors.message} />
                <button className="mosque-primary-button" disabled={saving}>{saving ? 'কাজ চলছে…' : 'Smart MosqueAI-কে জিজ্ঞাসা করুন'}</button>
              </form>
              {assistantAnswer && <pre className="mosque-assistant-workspace-answer">{assistantAnswer}</pre>}
              {assistantDraft && (
                <div className="mosque-assistant-draft">
                  <strong>সংরক্ষণের আগে পর্যালোচনা করুন</strong><p>{assistantDraft.summary}</p>
                  <pre>{JSON.stringify(assistantDraft.payload, null, 2)}</pre>
                  <button type="button" className="mosque-primary-button" disabled={saving} onClick={() => void confirmDraft()}>নিশ্চিত করে সংরক্ষণ করুন</button>
                  <small>মেয়াদ শেষ হবে {new Date(assistantDraft.expiresAt).toLocaleString()}। নিশ্চিত করলে নিরীক্ষার নথি তৈরি হবে।</small>
                </div>
              )}
            </section>
          )}
          {!loading && isDataSection(section) && (
            <div className="mosque-workspace-grid">
              {section === 'donations' && can('payments:configure') && (
                <>
                <MosqueOnlinePaymentSetting slug={slug} />
                <section className="mosque-panel-card mosque-workspace-form-card">
                  <h3>অনলাইন অনুদান কনফিগার করুন</h3>
                  <p>আপনার মসজিদের SSLCommerz মার্চেন্ট পরিচয়তথ্য সংরক্ষণের সময় এনক্রিপ্ট করা হয়। বর্তমান পাসওয়ার্ড রাখতে ঘরটি ফাঁকা রাখুন।</p>
                  <form noValidate onSubmit={savePaymentSettings} onChange={handleFormChange} className="mosque-workspace-form">
                    <label>
                      স্টোর আইডি
                      <input name="storeId" autoComplete="off" required aria-invalid={Boolean(fieldErrors.storeId)} aria-describedby={fieldErrors.storeId ? fieldErrorId('storeId') : undefined} />
                      <InlineFieldError name="storeId" message={fieldErrors.storeId} />
                    </label>
                    <label>স্টোর পাসওয়ার্ড<input name="storePassword" type="password" autoComplete="new-password" /></label>
                    <label className="mosque-platform-check"><input name="sandbox" type="checkbox" defaultChecked /> SSLCommerz স্যান্ডবক্স ব্যবহার করুন</label>
                    <button className="mosque-primary-button" disabled={saving}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'পেমেন্ট সেটিংস সংরক্ষণ করুন'}</button>
                  </form>
                </section>
                </>
              )}
              {section === 'donations' && can('donations:read') && (
                <section className="mosque-panel-card mosque-donation-qr-panel">
                  <p className="mosque-eyebrow">কমিউনিটির সঙ্গে শেয়ার করুন</p>
                  <h3>অনুদানের QR কোড</h3>
                  <p>মসজিদে মুক্ত হস্তে দান করতে QR কোডটি স্ক্যান করুন</p>
                  <div className="mosque-workspace-qr mosque-print-target">
                    {origin && <QRCodeSVG value={`${origin}/mosques/${encodeURIComponent(slug)}#donation`} size={180} level="H" includeMargin />}
                    <strong>{mosqueName}</strong>
                    <span>মসজিদে মুক্ত হস্তে দান করতে QR কোডটি স্ক্যান করুন</span>
                    <span>{origin && `${origin}/mosques/${encodeURIComponent(slug)}#donation`}</span>
                  </div>
                  <button type="button" className="mosque-primary-button mosque-qr-print-button" onClick={printDonationQr} disabled={!origin}>
                    QR কোড প্রিন্ট করুন
                  </button>
                </section>
              )}
              <section className="mosque-panel-card mosque-workspace-records">
                <div className="mosque-workspace-records-header">
                  <h3>{sectionLabels[section]}</h3>
                  {section === 'donations' && can('donations:create') && (
                    <button type="button" className="mosque-primary-button" onClick={() => openResourceModal({ section })}>
                      + নতুন যোগ করুন
                    </button>
                  )}
                </div>
                {section === 'donations' && summary && <SummaryCards summary={summary} />}
                <RecordList
                  records={records[section] ?? []}
                  section={section}
                  canManageRoles={can('roles:manage')}
                  canUpdateEvents={can('events:update')}
                  canUpdateSection={can(`${section}:update`)}
                  onEdit={(record) => openResourceModal({ section, record })}
                  onPublishEvent={publishEvent}
                  onAssignmentComplete={completeVolunteerAssignment}
                  mosqueName={mosqueName}
                  onPrintDonation={printDonationReceipt}
                  onDownloadDonation={downloadDonationReceipt}
                  onShareDonation={shareDonationReceipt}
                />
              </section>
            </div>
          )}
          {receiptRecord && (
            <div className="mosque-donation-print-target" aria-hidden="true">
              <DonationReceipt data={receiptRecord} />
              <DonationReceipt data={receiptRecord} />
            </div>
          )}
          <div className={`mosque-assistant-widget${assistantOpen ? ' is-open' : ''}`}>
            {assistantOpen ? (
              <section className="mosque-assistant-widget-panel mosque-panel-card" role="dialog" aria-label="Smart MosqueAI সহায়ক">
                <header>
                  <div>
                    <h3>Smart MosqueAI সহায়ক</h3>
                    <p>মসজিদের তথ্য, প্রতিবেদন ও ঘোষণার খসড়া</p>
                  </div>
                  <button type="button" className="mosque-assistant-widget-close" onClick={() => setAssistantOpen(false)} aria-label="সহায়ক বন্ধ করুন">×</button>
                </header>
                <div className="mosque-assistant-widget-body">
                  {assistantAnswer && <div className="mosque-assistant-widget-answer" role="status">{assistantAnswer}</div>}
                  {assistantDraft && <div className="mosque-assistant-widget-draft"><strong>{assistantDraft.summary}</strong></div>}
                  {!assistantAnswer && !assistantDraft && (
                    <p className="mosque-assistant-widget-empty">মসজিদের তথ্য, অনুদান, প্রতিবেদন বা নোটিশ সম্পর্কে লিখুন।</p>
                  )}
                </div>
                <form noValidate onSubmit={askAssistant} className="mosque-assistant-widget-composer">
                  {fieldErrors.message && <p className="field-error" role="alert">{fieldErrors.message}</p>}
                  <div className="mosque-assistant-widget-input-row">
                    <textarea
                      name="message"
                      rows={2}
                      value={assistantPrompt}
                      onChange={(event) => {
                        setAssistantPrompt(event.target.value);
                        setFieldErrors((current) => ({ ...current, message: '' }));
                      }}
                      minLength={2}
                      placeholder="মসজিদের তথ্য বা কাজ সম্পর্কে লিখুন…"
                      aria-label="সহায়ককে বার্তা"
                    />
                    <button type="submit" className="mosque-primary-button" disabled={saving}>
                      {saving ? 'পাঠানো হচ্ছে…' : 'পাঠান'}
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <button type="button" className="mosque-assistant-widget-launcher" onClick={() => setAssistantOpen(true)} aria-label="Smart MosqueAI সহায়ক খুলুন">
                <span className="mosque-assistant-widget-launcher-image">
                  <img src="/support.jpg" alt="" />
                </span>
              </button>
            )}
          </div>
          {resourceModal && typeof document !== 'undefined' && createPortal(
            <div className={`mosque-modal-overlay${resourceModalClosing ? ' is-closing' : ''}`} onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeResourceModal();
            }}>
              <section id="mosque-form-modal" className="mosque-form-modal mosque-panel-card" role="dialog" aria-modal="true" aria-labelledby="mosque-form-modal-title">
                <header>
                  <div>
                    <p className="mosque-eyebrow">{resourceModal.record ? 'তথ্য সম্পাদনা' : 'নতুন তথ্য'}</p>
                    <h3 id="mosque-form-modal-title">
                      {resourceModal.form === 'role'
                        ? 'নতুন ভূমিকা তৈরি করুন'
                        : resourceModal.form === 'assignment'
                          ? 'স্বেচ্ছাসেবকের দায়িত্ব'
                          : resourceModal.section === 'members' && resourceModal.record
                            ? 'সদস্যের ভূমিকা পরিবর্তন'
                            : resourceModal.record
                              ? `${sectionLabels[resourceModal.section]} সম্পাদনা`
                              : sectionLabels[resourceModal.section]}
                    </h3>
                  </div>
                  <button type="button" className="mosque-modal-close" onClick={closeResourceModal} disabled={saving} aria-label="বন্ধ করুন">×</button>
                </header>
                {resourceModal.form === 'role' ? (
                  <form noValidate data-form="role" onSubmit={submitResource} onChange={handleFormChange} className="mosque-workspace-form">
                    <label>ভূমিকার নাম<input name="customRoleName" value={roleName} onChange={(event) => setRoleName(event.target.value)} required aria-invalid={Boolean(fieldErrors.customRoleName)} aria-describedby={fieldErrors.customRoleName ? fieldErrorId('customRoleName') : undefined} /><InlineFieldError name="customRoleName" message={fieldErrors.customRoleName} /></label>
                    <label>ভূমিকার কী<input name="key" pattern="[A-Z][A-Z0-9_]*" value={customRoleKey} onChange={(event) => setCustomRoleKey(event.target.value.toUpperCase())} required aria-invalid={Boolean(fieldErrors.key)} aria-describedby={fieldErrors.key ? fieldErrorId('key') : undefined} /><InlineFieldError name="key" message={fieldErrors.key} /></label>
                    <label>অনুমতি (কমা দিয়ে আলাদা করুন)<input value={rolePermissions} onChange={(event) => setRolePermissions(event.target.value)} placeholder="events:read, prayer-schedule:read" /></label>
                    <ModalActions onCancel={closeResourceModal} saving={saving} />
                  </form>
                ) : resourceModal.form === 'assignment' ? (
                  <form noValidate data-form="assignment" onSubmit={submitResource} onChange={handleFormChange} className="mosque-workspace-form">
                    <label>স্বেচ্ছাসেবক
                      <Select2Field id="assignment-volunteer" name="volunteerId" value={assignmentVolunteerId} required onChange={setAssignmentVolunteerId} dropdownParent="#mosque-form-modal" ariaInvalid={Boolean(fieldErrors.volunteerId)} ariaDescribedBy={fieldErrors.volunteerId ? fieldErrorId('volunteerId') : undefined}>
                        <option value="">স্বেচ্ছাসেবক নির্বাচন করুন</option>
                        {(records.volunteers ?? []).map((volunteer) => <option key={String(volunteer.id)} value={String(volunteer.id)}>{String(volunteer.name)}</option>)}
                      </Select2Field>
                      <InlineFieldError name="volunteerId" message={fieldErrors.volunteerId} />
                    </label>
                    <label>দায়িত্ব<input name="duty" minLength={2} required aria-invalid={Boolean(fieldErrors.duty)} aria-describedby={fieldErrors.duty ? fieldErrorId('duty') : undefined} /><InlineFieldError name="duty" message={fieldErrors.duty} /></label>
                    <label>অনুষ্ঠান (ঐচ্ছিক)
                      <Select2Field id="assignment-event" name="eventId" value={assignmentEventId} onChange={setAssignmentEventId} dropdownParent="#mosque-form-modal">
                        <option value="">কোনো অনুষ্ঠান নয়</option>
                        {(records.events ?? []).map((event) => <option key={String(event.id)} value={String(event.id)}>{String(event.title)}</option>)}
                      </Select2Field>
                    </label>
                    <label>শুরুর সময় (ঐচ্ছিক)<input type="datetime-local" name="startsAt" /></label>
                    <ModalActions onCancel={closeResourceModal} saving={saving} />
                  </form>
                ) : resourceModal.section === 'members' && resourceModal.record ? (
                  <form noValidate data-form="role-update" onSubmit={submitResource} className="mosque-workspace-form">
                    <label>ভূমিকা
                      <select name="roleKey" defaultValue={memberRoleOf(resourceModal.record)} required>
                        {roles.map((role) => <option key={String(role.key)} value={String(role.key)}>{String(role.name)}</option>)}
                      </select>
                    </label>
                    <ModalActions onCancel={closeResourceModal} saving={saving} />
                  </form>
                ) : (
                  <form noValidate onSubmit={submitResource} onChange={handleFormChange} className="mosque-workspace-form">
                    <ResourceForm
                      section={resourceModal.section}
                      roles={roles}
                      roleKey={memberRoleKey}
                      onRoleChange={setMemberRoleKey}
                      fieldErrors={fieldErrors}
                      record={resourceModal.record}
                    />
                    <ModalActions onCancel={closeResourceModal} saving={saving} />
                  </form>
                )}
              </section>
            </div>,
            document.body,
          )}
        </section>
      </div>
    </main>
  );
}

function isDataSection(section: WorkspaceSection) {
  return ['donations', 'expenses', 'assets', 'events', 'volunteers', 'prayer-schedule', 'members'].includes(section);
}

function OverviewPanel({
  userName,
  mosqueName,
  membershipRole,
  publicUrl,
}: {
  userName: string;
  mosqueName: string;
  membershipRole: string;
  publicUrl: string;
}) {
  return (
    <div className="mosque-overview-grid">
      <article className="mosque-overview-card"><span>অ্যাকাউন্ট</span><strong>{userName}</strong><small>{membershipRole === 'MOSQUE_ADMIN' ? 'মসজিদ প্রশাসক' : membershipRole}</small></article>
      <article className="mosque-overview-card"><span>মসজিদ</span><strong>{mosqueName}</strong><small>বর্তমান কর্মক্ষেত্র</small></article>
      <article className="mosque-overview-card"><span>নিরাপত্তা</span><strong>অ্যাকাউন্ট সুরক্ষা</strong><small>প্রোফাইল ও দুই-ধাপ যাচাইকরণ</small></article>
      <article className="mosque-overview-card"><span>পাবলিক পেজ</span><strong><a href={publicUrl}>মসজিদ পেজ খুলুন</a></strong><small>সবার জন্য প্রকাশিত তথ্য</small></article>
    </div>
  );
}

function ResourceForm({
  section,
  roles,
  roleKey,
  onRoleChange,
  fieldErrors,
  record,
}: {
  section: WorkspaceSection;
  roles: ApiRecord[];
  roleKey?: string;
  onRoleChange?: (key: string) => void;
  fieldErrors: FormFieldErrors;
  record?: ApiRecord;
}) {
  const initialValue = (key: string, type?: 'date' | 'datetime-local') => {
    const value = record?.[key];
    if (value === undefined || value === null) return '';
    const text = String(value);
    if (type === 'date') return text.slice(0, 10);
    if (type === 'datetime-local') return text.slice(0, 16);
    return text;
  };
  if (section === 'donations') {
    return <>
        <label>পরিমাণ (BDT)<input type="number" name="amount" min="0.01" step="0.01" required aria-invalid={Boolean(fieldErrors.amount)} aria-describedby={fieldErrors.amount ? fieldErrorId('amount') : undefined} /><InlineFieldError name="amount" message={fieldErrors.amount} /></label>
      <label>অনুদানের ধরন<select name="type" defaultValue="INDIVIDUAL"><option value="DAILY">দৈনিক</option><option value="WEEKLY">সাপ্তাহিক</option><option value="INDIVIDUAL">এককালীন</option></select></label>
      <label>দাতার নাম (ঐচ্ছিক)<input name="donorName" /></label>
      <label>সদস্য আইডি (ঐচ্ছিক)<input name="donorMembershipId" /></label>
      <label>নোট (ঐচ্ছিক)<input name="note" /></label>
    </>;
  }
  if (section === 'expenses') {
    return <>
      <label>খরচের খাত<input name="category" defaultValue={initialValue('category')} required aria-invalid={Boolean(fieldErrors.category)} aria-describedby={fieldErrors.category ? fieldErrorId('category') : undefined} /><InlineFieldError name="category" message={fieldErrors.category} /></label>
      <label>বিবরণ<input name="description" defaultValue={initialValue('description')} required aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? fieldErrorId('description') : undefined} /><InlineFieldError name="description" message={fieldErrors.description} /></label>
      <label>পরিমাণ (টাকা)<input type="number" name="amount" defaultValue={initialValue('amount')} min="0.01" step="0.01" required aria-invalid={Boolean(fieldErrors.amount)} aria-describedby={fieldErrors.amount ? fieldErrorId('amount') : undefined} /><InlineFieldError name="amount" message={fieldErrors.amount} /></label>
      <label>তারিখ<input type="date" name="incurredAt" defaultValue={initialValue('incurredAt', 'date')} required aria-invalid={Boolean(fieldErrors.incurredAt)} aria-describedby={fieldErrors.incurredAt ? fieldErrorId('incurredAt') : undefined} /><InlineFieldError name="incurredAt" message={fieldErrors.incurredAt} /></label>
      <label>রসিদের URL (HTTPS)<input type="url" name="receiptUrl" defaultValue={initialValue('receiptUrl')} aria-invalid={Boolean(fieldErrors.receiptUrl)} aria-describedby={fieldErrors.receiptUrl ? fieldErrorId('receiptUrl') : undefined} /><InlineFieldError name="receiptUrl" message={fieldErrors.receiptUrl} /></label>
    </>;
  }
  if (section === 'assets') {
    return <>
      <label>সম্পদের নাম<input name="name" defaultValue={initialValue('name')} required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined} /><InlineFieldError name="name" message={fieldErrors.name} /></label>
      <label>ধরন<input name="category" defaultValue={initialValue('category')} required aria-invalid={Boolean(fieldErrors.category)} aria-describedby={fieldErrors.category ? fieldErrorId('category') : undefined} /><InlineFieldError name="category" message={fieldErrors.category} /></label>
      <label>অবস্থান<input name="location" defaultValue={initialValue('location')} /></label>
      <label>অবস্থা<input name="condition" defaultValue={initialValue('condition')} /></label>
      <label>ক্রয়মূল্য (টাকা)<input type="number" name="purchaseValue" defaultValue={initialValue('purchaseValue')} min="0" step="0.01" aria-invalid={Boolean(fieldErrors.purchaseValue)} aria-describedby={fieldErrors.purchaseValue ? fieldErrorId('purchaseValue') : undefined} /><InlineFieldError name="purchaseValue" message={fieldErrors.purchaseValue} /></label>
      <label>ক্রয়ের তারিখ<input type="date" name="purchaseDate" defaultValue={initialValue('purchaseDate', 'date')} /></label>
      <label>রক্ষণাবেক্ষণের নোট<input name="maintenanceNotes" defaultValue={initialValue('maintenanceNotes')} /></label>
    </>;
  }
  if (section === 'events') {
    return <>
      <label>অনুষ্ঠানের নাম<input name="title" defaultValue={initialValue('title')} required aria-invalid={Boolean(fieldErrors.title)} aria-describedby={fieldErrors.title ? fieldErrorId('title') : undefined} /><InlineFieldError name="title" message={fieldErrors.title} /></label>
      <label>স্থান<input name="location" defaultValue={initialValue('location')} /></label>
      <label>শুরুর সময়<input type="datetime-local" name="startsAt" defaultValue={initialValue('startsAt', 'datetime-local')} required aria-invalid={Boolean(fieldErrors.startsAt)} aria-describedby={fieldErrors.startsAt ? fieldErrorId('startsAt') : undefined} /><InlineFieldError name="startsAt" message={fieldErrors.startsAt} /></label>
      <label>শেষ হওয়ার সময়<input type="datetime-local" name="endsAt" defaultValue={initialValue('endsAt', 'datetime-local')} aria-invalid={Boolean(fieldErrors.endsAt)} aria-describedby={fieldErrors.endsAt ? fieldErrorId('endsAt') : undefined} /><InlineFieldError name="endsAt" message={fieldErrors.endsAt} /></label>
      <label>বিবরণ<textarea name="description" defaultValue={initialValue('description')} rows={3} /></label>
    </>;
  }
  if (section === 'volunteers') {
    return <>
      <label>স্বেচ্ছাসেবকের নাম<input name="name" defaultValue={initialValue('name')} required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined} /><InlineFieldError name="name" message={fieldErrors.name} /></label>
      <label>ফোন<input name="phone" defaultValue={initialValue('phone')} /></label>
      <label>ইমেইল<input type="email" name="email" defaultValue={initialValue('email')} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldErrorId('email') : undefined} /><InlineFieldError name="email" message={fieldErrors.email} /></label>
      <label>দক্ষতা (কমা দিয়ে আলাদা করুন)<input name="skills" defaultValue={Array.isArray(record?.skills) ? record.skills.join(', ') : ''} /></label>
      <label>সময়-সুবিধা<input name="availability" defaultValue={initialValue('availability')} /></label>
    </>;
  }
  if (section === 'prayer-schedule') {
    return <>
      <label>তারিখ<input type="date" name="date" defaultValue={initialValue('date', 'date')} required aria-invalid={Boolean(fieldErrors.date)} aria-describedby={fieldErrors.date ? fieldErrorId('date') : undefined} /><InlineFieldError name="date" message={fieldErrors.date} /></label>
      <label>ফজরের জামাত<input type="time" name="fajrJamaat" defaultValue={initialValue('fajrJamaat')} /></label>
      <label>যোহরের জামাত<input type="time" name="dhuhrJamaat" defaultValue={initialValue('dhuhrJamaat')} /></label>
      <label>আসরের জামাত<input type="time" name="asrJamaat" defaultValue={initialValue('asrJamaat')} /></label>
      <label>মাগরিবের জামাত<input type="time" name="maghribJamaat" defaultValue={initialValue('maghribJamaat')} /></label>
      <label>এশার জামাত<input type="time" name="ishaJamaat" defaultValue={initialValue('ishaJamaat')} /></label>
      <label>জুমার জামাত<input type="time" name="jummahJamaat" defaultValue={initialValue('jummahJamaat')} /></label>
      <label>নোট<input name="notes" defaultValue={initialValue('notes')} /></label>
    </>;
  }
  if (section === 'members') {
    return <>
      <label>নাম<input name="name" required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? fieldErrorId('name') : undefined} /><InlineFieldError name="name" message={fieldErrors.name} /></label>
      <label>ইমেইল<input type="email" name="email" required aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldErrorId('email') : undefined} /><InlineFieldError name="email" message={fieldErrors.email} /></label>
      <label>অস্থায়ী পাসওয়ার্ড<input type="password" name="password" minLength={12} required aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? fieldErrorId('password') : undefined} /><InlineFieldError name="password" message={fieldErrors.password} /></label>
      <p>এই ইমেইলে আগে থেকেই অ্যাকাউন্ট থাকলে বর্তমান পাসওয়ার্ড অপরিবর্তিত থাকবে।</p>
      <label>ভূমিকা<select name="roleKey" value={roleKey ?? 'MEMBER'} onChange={(event) => onRoleChange?.(event.target.value)}>{roles.map((role) => <option key={String(role.key)} value={String(role.key)}>{String(role.name)}</option>)}</select></label>
    </>;
  }
  return null;
}

function RecordList({
  records,
  section,
  canManageRoles,
  canUpdateEvents,
  canUpdateSection,
  onEdit,
  onPublishEvent,
  onAssignmentComplete,
  mosqueName,
  onPrintDonation,
  onDownloadDonation,
  onShareDonation,
}: {
  records: ApiRecord[];
  section: WorkspaceSection;
  canManageRoles: boolean;
  canUpdateEvents: boolean;
  canUpdateSection: boolean;
  onEdit: (record: ApiRecord) => void;
  onPublishEvent: (eventId: string) => void;
  onAssignmentComplete: (assignmentId: string) => void;
  mosqueName: string;
  onPrintDonation: (record: ApiRecord) => void;
  onDownloadDonation: (record: ApiRecord) => void;
  onShareDonation: (record: ApiRecord) => void;
}) {
  if (!records.length) return <p className="mosque-empty-state">এখনো কোনো তথ্য নেই।</p>;
  if (section === 'members') {
    return (
      <>
        <div className="mosque-member-table">
          <table>
            <thead>
              <tr>
                <th>নাম</th>
                <th>ইমেইল</th>
                <th>ভূমিকা</th>
                <th>অবস্থা</th>
                {canManageRoles && <th>কাজ</th>}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => {
                const user = record.user && typeof record.user === 'object' ? record.user as ApiRecord : {};
                const role = record.role && typeof record.role === 'object' ? record.role as ApiRecord : {};
                const memberStatus = record.status === 'ACTIVE' ? 'সক্রিয়'
                  : record.status === 'INVITED' ? 'আমন্ত্রণে অপেক্ষমান'
                    : record.status === 'SUSPENDED' ? 'স্থগিত'
                      : String(record.status ?? '—');
                return (
                  <tr key={String(record.id ?? index)}>
                    <td data-label="নাম">{String(user.name ?? '—')}</td>
                    <td data-label="ইমেইল">{String(user.email ?? '—')}</td>
                    <td data-label="ভূমিকা">{String(role.name ?? role.key ?? '—')}</td>
                    <td data-label="অবস্থা">{memberStatus}</td>
                    {canManageRoles && (
                      <td data-label="কাজ">
                        <button type="button" className="mosque-secondary-button" onClick={() => onEdit(record)}>সম্পাদনা</button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mosque-member-cards">
          {records.map((record, index) => {
            const user = record.user && typeof record.user === 'object' ? record.user as ApiRecord : {};
            const role = record.role && typeof record.role === 'object' ? record.role as ApiRecord : {};
            const memberStatus = record.status === 'ACTIVE' ? 'সক্রিয়'
              : record.status === 'INVITED' ? 'আমন্ত্রণে অপেক্ষমান'
                : record.status === 'SUSPENDED' ? 'স্থগিত'
                  : String(record.status ?? '—');
            return (
              <article key={String(record.id ?? index)}>
                <p><span>নাম</span><strong>{String(user.name ?? '—')}</strong></p>
                <p><span>ইমেইল</span><strong>{String(user.email ?? '—')}</strong></p>
                <p><span>ভূমিকা</span><strong>{String(role.name ?? role.key ?? '—')}</strong></p>
                <p><span>অবস্থা</span><strong>{memberStatus}</strong></p>
                {canManageRoles && (
                  <button type="button" className="mosque-secondary-button" onClick={() => onEdit(record)}>সম্পাদনা</button>
                )}
              </article>
            );
          })}
        </div>
      </>
    );
  }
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
    profile: [],
    security: [],
  };
  return (
    <div className="mosque-record-list">
      {records.map((record, index) => (
        <article key={String(record.id ?? index)}>
          {fields[section].map((field) => {
            const value = record[field];
            const label = fieldLabels[field] ?? field.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
            return <p key={field}><span>{label}</span><strong>{displayValue(value, field)}</strong></p>;
          })}
          {typeof record.id === 'string' && (
            canUpdateSection && ['expenses', 'assets', 'events', 'prayer-schedule'].includes(section)
          ) && (
            <button type="button" className="mosque-secondary-button" onClick={() => onEdit(record)}>সম্পাদনা</button>
          )}
          {section === 'donations' && typeof record.id === 'string' && (
            <div className="mosque-donation-record-actions">
              <button type="button" className="mosque-primary-button mosque-donation-action" onClick={() => onPrintDonation(record)}>
                <FontAwesomeIcon icon={faPrint} aria-hidden="true" />
                <span>প্রিন্ট</span>
              </button>
              <button type="button" className="mosque-secondary-button mosque-donation-action" onClick={() => onDownloadDonation(record)}>
                <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                <span>JPG ডাউনলোড</span>
              </button>
              <button type="button" className="mosque-secondary-button mosque-donation-action" onClick={() => onShareDonation(record)}>
                <FontAwesomeIcon icon={faShareNodes} aria-hidden="true" />
                <span>শেয়ার</span>
              </button>
            </div>
          )}
          {section === 'events' && canUpdateEvents && record.isPublished === false && typeof record.id === 'string' && (
            <button type="button" className="mosque-secondary-button" onClick={() => onPublishEvent(record.id as string)}>অনুষ্ঠান প্রকাশ করুন</button>
          )}
          {section === 'volunteers' && Array.isArray(record.assignments) && (
            <div className="mosque-volunteer-assignments">
              {(record.assignments as ApiRecord[]).map((assignment) => (
                <p key={String(assignment.id)}>
                  <span>{String(assignment.duty)} · {displayValue(assignment.status, 'status')}</span>
                  {assignment.status !== 'COMPLETED' && assignment.status !== 'CANCELLED' && typeof assignment.id === 'string' && (
                    <button type="button" onClick={() => onAssignmentComplete(assignment.id as string)}>সম্পন্ন করুন</button>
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

const fieldLabels: Record<string, string> = {
  donatedAt: 'দানের তারিখ',
  type: 'দানের ধরন',
  amount: 'পরিমাণ',
  status: 'অবস্থা',
  donorName: 'দাতার নাম',
  incurredAt: 'খরচের তারিখ',
  category: 'খরচের খাত',
  description: 'বিবরণ',
  name: 'নাম',
  location: 'অবস্থান',
  condition: 'অবস্থা',
  startsAt: 'শুরুর সময়',
  title: 'শিরোনাম',
  isPublished: 'প্রকাশিত',
  phone: 'ফোন',
  email: 'ইমেইল',
  availability: 'সময়-সুবিধা',
  date: 'তারিখ',
  fajrJamaat: 'ফজরের জামাত',
  dhuhrJamaat: 'যোহরের জামাত',
  asrJamaat: 'আসরের জামাত',
  maghribJamaat: 'মাগরিবের জামাত',
  ishaJamaat: 'এশার জামাত',
  jummahJamaat: 'জুমার জামাত',
  user: 'সদস্য',
  role: 'ভূমিকা',
};

function SummaryCards({ summary }: { summary: ApiRecord }) {
  const groups = Array.isArray(summary.groups) ? summary.groups as ApiRecord[] : [];
  return (
    <div className="mosque-donation-summary">
      <strong>সর্বমোট: টাকা {Number(summary.total ?? 0).toLocaleString('bn-BD')}</strong>
      <span>{groups.reduce((count, item) => count + Number(item.count ?? 0), 0)}টি নথিভুক্ত অনুদান</span>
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
    return 'বিস্তারিত তথ্য পাওয়া যায়';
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

function InlineFieldError({ name, message }: { name: string; message?: string }) {
  if (!message) return null;
  return <span id={fieldErrorId(name)} className="field-error" role="alert">{message}</span>;
}

function ModalActions({ onCancel, saving }: { onCancel: () => void; saving: boolean }) {
  return (
    <div className="mosque-modal-actions">
      <button type="button" className="mosque-secondary-button" onClick={onCancel} disabled={saving}>বাতিল</button>
      <button type="submit" className="mosque-primary-button" disabled={saving}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
    </div>
  );
}

function memberRoleOf(record: ApiRecord) {
  return record.role && typeof record.role === 'object' && 'key' in record.role
    ? String(record.role.key)
    : 'MEMBER';
}

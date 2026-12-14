'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import dynamic from 'next/dynamic';
import API from '../../api/API';
import sanitizeRichText from '../../utils/sanitizeRichText';
import cogoToast from '../../utils/cogoToast';

const RichTextEditor = dynamic(() => import('../RichTextEditor'), {
  ssr: false,
  loading: () => (
    <div className="min-h-[120px] rounded-lg border border-slate-700 p-3 text-sm text-slate-400">
      Loading editor…
    </div>
  ),
});

function hasRichTextContent(value: string): boolean {
  return value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').trim().length > 0;
}

type PlatformNotification = {
  id: number;
  notification_id: number;
  status: string;
  create_date: string;
  create_time: string;
  author_name: string;
  msg_title: string;
  msg_body: string;
  tenant_name: string;
};

type NoticeDraftPreview = {
  draft_id: string;
  title: string;
  body: string;
  tenant_count: number;
  recipient_count: number;
  tenants: Array<{
    id: number;
    name: string;
    slug: string;
    active_admin_count: number;
  }>;
};

type NotificationPage = {
  data: PlatformNotification[];
  current_page: number;
  last_page: number;
  total: number;
};

type SentNotice = {
  group_id: string;
  msg_title: string;
  msg_body: string;
  tenant_count: number;
  recipient_count: number;
  created_at: string;
};

type SentNoticePage = {
  data: SentNotice[];
  current_page: number;
  last_page: number;
  total: number;
};

function isNotificationPage(value: unknown): value is NotificationPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;

  return Array.isArray(page.data)
    && typeof page.current_page === 'number'
    && typeof page.last_page === 'number'
    && typeof page.total === 'number';
}

function isSentNoticePage(value: unknown): value is SentNoticePage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;

  return Array.isArray(page.data)
    && typeof page.current_page === 'number'
    && typeof page.last_page === 'number'
    && typeof page.total === 'number'
    && page.data.every((notice) => (
      Boolean(notice)
      && typeof notice === 'object'
      && 'group_id' in notice
      && typeof notice.group_id === 'string'
      && 'msg_title' in notice
      && typeof notice.msg_title === 'string'
      && 'msg_body' in notice
      && typeof notice.msg_body === 'string'
      && 'tenant_count' in notice
      && Number.isInteger(notice.tenant_count)
      && 'recipient_count' in notice
      && Number.isInteger(notice.recipient_count)
      && 'created_at' in notice
      && typeof notice.created_at === 'string'
    ));
}

function isNoticeDraftPreview(value: unknown): value is NoticeDraftPreview {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;

  return typeof draft.draft_id === 'string'
    && typeof draft.title === 'string'
    && typeof draft.body === 'string'
    && Number.isInteger(draft.tenant_count)
    && Number.isInteger(draft.recipient_count)
    && Array.isArray(draft.tenants)
    && draft.tenants.every((tenant) => (
      Boolean(tenant)
      && typeof tenant === 'object'
      && 'id' in tenant
      && Number.isInteger(tenant.id)
      && 'name' in tenant
      && typeof tenant.name === 'string'
      && 'slug' in tenant
      && typeof tenant.slug === 'string'
      && 'active_admin_count' in tenant
      && Number.isInteger(tenant.active_admin_count)
    ));
}

export default function PlatformNotifications() {
  const [notifications, setNotifications] = useState<NotificationPage>({
    data: [],
    current_page: 1,
    last_page: 1,
    total: 0,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeErrors, setNoticeErrors] = useState<{title?: string; body?: string}>({});
  const [noticeDraft, setNoticeDraft] = useState<NoticeDraftPreview | null>(null);
  const [noticeBusy, setNoticeBusy] = useState(false);
  const [noticeError, setNoticeError] = useState('');
  const [sentNotices, setSentNotices] = useState<SentNoticePage>({
    data: [],
    current_page: 1,
    last_page: 1,
    total: 0,
  });
  const [sentPage, setSentPage] = useState(1);
  const [sentRefreshKey, setSentRefreshKey] = useState(0);
  const [sentLoading, setSentLoading] = useState(true);
  const [sentError, setSentError] = useState('');
  const [editingNotice, setEditingNotice] = useState<SentNotice | null>(null);
  const [editingNoticeTitle, setEditingNoticeTitle] = useState('');
  const [editingNoticeBody, setEditingNoticeBody] = useState('');
  const [editingNoticeErrors, setEditingNoticeErrors] = useState<{title?: string; body?: string}>({});
  const [editingNoticeBusy, setEditingNoticeBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadNotifications() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`${API.PlatformNotifications}?page=${page}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'message' in result
            ? String(result.message)
            : 'প্ল্যাটফর্ম নোটিফিকেশন লোড করা যায়নি।';
          throw new Error(message);
        }
        if (!isNotificationPage(result)) {
          throw new Error('প্ল্যাটফর্ম নোটিফিকেশন উত্তরটি সঠিক নয়।');
        }
        if (active) setNotifications(result);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'প্ল্যাটফর্ম নোটিফিকেশন লোড করা যায়নি।');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNotifications();
    return () => {
      active = false;
    };
  }, [page]);

  useEffect(() => {
    let active = true;

    async function loadSentNotices() {
      setSentLoading(true);
      setSentError('');
      try {
        const response = await fetch(`${API.PlatformSentNotifications}?page=${sentPage}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'message' in result
            ? String(result.message)
            : 'পাঠানো বিজ্ঞপ্তি লোড করা যায়নি।';
          throw new Error(message);
        }
        if (!isSentNoticePage(result)) {
          throw new Error('পাঠানো বিজ্ঞপ্তির উত্তর সঠিক নয়।');
        }
        if (active) setSentNotices(result);
      } catch (reason) {
        if (active) setSentError(reason instanceof Error ? reason.message : 'পাঠানো বিজ্ঞপ্তি লোড করা যায়নি।');
      } finally {
        if (active) setSentLoading(false);
      }
    }

    void loadSentNotices();
    return () => {
      active = false;
    };
  }, [sentPage, sentRefreshKey]);

  async function markAsRead(notificationId: number) {
    if (updatingId !== null) return;

    setUpdatingId(notificationId);
    setError('');
    try {
      const response = await fetch(`${API.PlatformNotificationRead}${notificationId}/read`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'এই নোটিফিকেশন পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।';
        throw new Error(message);
      }

      setNotifications((current) => ({
        ...current,
        data: current.data.map((item) => item.notification_id === notificationId
          ? {...item, status: 'Read'}
          : item),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'এই নোটিফিকেশন পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।');
    } finally {
      setUpdatingId(null);
    }
  }

  function openNoticeModal() {
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeErrors({});
    setNoticeDraft(null);
    setNoticeError('');
    setSuccess('');
    setShowNoticeModal(true);
  }

  function openEditNotice(notice: SentNotice) {
    setEditingNotice(notice);
    setEditingNoticeTitle(notice.msg_title);
    setEditingNoticeBody(notice.msg_body);
    setEditingNoticeErrors({});
    setSentError('');
  }

  async function saveEditedNotice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingNotice || editingNoticeBusy) return;

    const nextErrors: {title?: string; body?: string} = {};
    if (!editingNoticeTitle.trim()) nextErrors.title = 'বার্তার শিরোনাম লিখুন।';
    if (!hasRichTextContent(editingNoticeBody)) nextErrors.body = 'আপনার বার্তা লিখুন।';
    setEditingNoticeErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setEditingNoticeBusy(true);
    setSentError('');
    try {
      const response = await fetch(`${API.PlatformSentNotifications}/${encodeURIComponent(editingNotice.group_id)}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        credentials: 'same-origin',
        body: JSON.stringify({
          msg_title: editingNoticeTitle.trim(),
          msg_body: editingNoticeBody,
        }),
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'এই বিজ্ঞপ্তি আপডেট করা যায়নি।';
        throw new Error(message);
      }
      setEditingNotice(null);
      setSuccess('প্রাপক সকল মসজিদের জন্য পাঠানো বিজ্ঞপ্তি আপডেট হয়েছে।');
      cogoToast.success('প্রাপক সকল মসজিদের জন্য পাঠানো বিজ্ঞপ্তি আপডেট হয়েছে।');
      setSentRefreshKey((current) => current + 1);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'এই বিজ্ঞপ্তি আপডেট করা যায়নি।';
      setSentError(message);
      cogoToast.error(message);
    } finally {
      setEditingNoticeBusy(false);
    }
  }

  async function deleteSentNotice(notice: SentNotice) {
    if (!window.confirm('প্রাপক সকল মসজিদ থেকে এই পাঠানো বিজ্ঞপ্তিটি মুছবেন? এই কাজটি ফিরিয়ে আনা যাবে না।')) return;

    setSentError('');
    try {
      const response = await fetch(`${API.PlatformSentNotifications}/${encodeURIComponent(notice.group_id)}`, {
        method: 'DELETE',
        headers: {Accept: 'application/json'},
        credentials: 'same-origin',
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'এই বিজ্ঞপ্তি মুছে ফেলা যায়নি।';
        throw new Error(message);
      }
      setSuccess('প্রাপক সকল মসজিদ থেকে পাঠানো বিজ্ঞপ্তি মুছে ফেলা হয়েছে।');
      cogoToast.success('প্রাপক সকল মসজিদ থেকে পাঠানো বিজ্ঞপ্তি মুছে ফেলা হয়েছে।');
      setSentRefreshKey((current) => current + 1);
    } catch (reason) {
      setSentError(reason instanceof Error ? reason.message : 'এই বিজ্ঞপ্তি মুছে ফেলা যায়নি।');
    }
  }

  function closeNoticeModal() {
    if (noticeBusy) return;
    setShowNoticeModal(false);
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeErrors({});
    setNoticeDraft(null);
    setNoticeError('');
  }

  async function prepareNotice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: {title?: string; body?: string} = {};
    if (!noticeTitle.trim()) nextErrors.title = 'বার্তার শিরোনাম লিখুন।';
    if (!hasRichTextContent(noticeBody)) nextErrors.body = 'বার্তা লিখুন।';
    setNoticeErrors(nextErrors);
    setNoticeError('');
    if (Object.keys(nextErrors).length > 0) return;

    setNoticeBusy(true);
    try {
      const response = await fetch(API.PlatformAssistantNoticeDraft, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'send_selected_tenant_admin_notice',
          title: noticeTitle.trim(),
          body: noticeBody.trim(),
          all_tenants: true,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'এই বিজ্ঞপ্তির প্রস্তুতি নেওয়া যায়নি।';
        throw new Error(message);
      }
      if (!isNoticeDraftPreview(result)) {
        throw new Error('বিজ্ঞপ্তির প্রিভিউ উত্তর সঠিক নয়।');
      }
      setNoticeDraft(result);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'এই বিজ্ঞপ্তির প্রস্তুতি নেওয়া যায়নি।';
      setNoticeError(message);
      cogoToast.error(message);
    } finally {
      setNoticeBusy(false);
    }
  }

  async function confirmNotice() {
    if (!noticeDraft || noticeBusy) return;

    setNoticeBusy(true);
    setNoticeError('');
    try {
      const response = await fetch(
        `${API.PlatformAssistantNoticeDraft}/${encodeURIComponent(noticeDraft.draft_id)}/confirm`,
        {
          method: 'POST',
          headers: {Accept: 'application/json'},
          credentials: 'same-origin',
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'এই বিজ্ঞপ্তি পাঠানো যায়নি।';
        throw new Error(message);
      }
      if (
        !result
        || typeof result !== 'object'
        || !('tenant_count' in result)
        || typeof result.tenant_count !== 'number'
        || !('recipient_count' in result)
        || typeof result.recipient_count !== 'number'
      ) {
        throw new Error('বিজ্ঞপ্তি নিশ্চিতকরণের উত্তর সঠিক নয়।');
      }
      setSuccess(`${result.tenant_count}টি সক্রিয় মসজিদ এবং ${result.recipient_count}জন অ্যাডমিনিস্ট্রেটরকে বিজ্ঞপ্তি পাঠানো হয়েছে।`);
      cogoToast.success(`${result.tenant_count}টি সক্রিয় মসজিদ এবং ${result.recipient_count}জন অ্যাডমিনিস্ট্রেটরকে বিজ্ঞপ্তি পাঠানো হয়েছে।`);
      setShowNoticeModal(false);
      setNoticeTitle('');
      setNoticeBody('');
      setNoticeErrors({});
      setNoticeDraft(null);
      setSentRefreshKey((current) => current + 1);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'এই বিজ্ঞপ্তি পাঠানো যায়নি।';
      setNoticeError(message);
      cogoToast.error(message);
    } finally {
      setNoticeBusy(false);
    }
  }

  return (
    <section className="platform-page">
      <div className="platform-hero mb-6">
        <p className="mb-2 text-sm font-bold uppercase tracking-[.15em] text-emerald-100">মসজিদ বার্তা</p>
        <h1 className="m-0 text-3xl font-extrabold">নোটিফিকেশন</h1>
        <p className="mb-0 mt-2 max-w-2xl text-sm text-emerald-50/85">
          প্ল্যাটফর্মজুড়ে মসজিদ অ্যাডমিনিস্ট্রেটরদের পাঠানো বিজ্ঞপ্তি।
        </p>
      </div>

      {error && <p className="mb-5 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{error}</p>}
      {success && <p className="mb-5 rounded-xl bg-emerald-950 px-4 py-3 text-emerald-200" role="status">{success}</p>}

      <section className="platform-panel">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-xl font-extrabold">ইনবক্স</h2>
            <p className="mb-0 mt-1 text-sm text-slate-400">{notifications.total}টি নোটিফিকেশন</p>
          </div>
          <Button
            variant="success"
            size="sm"
            className="message-send-trigger"
            onClick={openNoticeModal}
            aria-label="সকল সক্রিয় মসজিদ অ্যাডমিনকে বিজ্ঞপ্তি পাঠান"
            title="সকল সক্রিয় মসজিদ অ্যাডমিনকে বিজ্ঞপ্তি পাঠান"
          >
            বিজ্ঞপ্তি পাঠান
          </Button>
        </div>

        {loading ? (
          <p className="py-6 text-slate-400">নোটিফিকেশন লোড হচ্ছে…</p>
        ) : notifications.data.length === 0 ? (
          <p className="py-6 text-slate-400">এখনও কোনো মসজিদ নোটিফিকেশন নেই।</p>
        ) : (
          <div className="space-y-3">
            {notifications.data.map((notification) => (
              <article
                key={notification.id}
                className={`rounded-xl border p-4 ${
                  notification.status === 'Read'
                    ? 'border-slate-800 bg-slate-950/30'
                    : 'border-emerald-800/70 bg-emerald-950/20'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-300">
                      {notification.tenant_name}
                    </p>
                    <h3 className="m-0 text-base font-bold">{notification.msg_title}</h3>
                  </div>
                  {notification.status !== 'Read' && (
                    <button
                      type="button"
                      onClick={() => void markAsRead(notification.notification_id)}
                      disabled={updatingId !== null}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold disabled:opacity-60"
                    >
                      {updatingId === notification.notification_id ? 'সংরক্ষণ হচ্ছে…' : 'পড়া হয়েছে চিহ্নিত করুন'}
                    </button>
                  )}
                </div>
                <div
                  className="notification-detail-body mb-2 mt-3 break-words text-sm text-slate-200"
                  dangerouslySetInnerHTML={{__html: sanitizeRichText(notification.msg_body)}}
                />
                <p className="m-0 text-xs text-slate-500">
                  প্রেরক: {notification.author_name} · {notification.create_date} {notification.create_time}
                </p>
              </article>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 text-sm text-slate-500">
          <span>পৃষ্ঠা {notifications.current_page} / {notifications.last_page}</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={loading || page <= 1}
            >
              পূর্ববর্তী
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setPage((current) => Math.min(notifications.last_page, current + 1))}
              disabled={loading || page >= notifications.last_page}
            >
              পরবর্তী
            </button>
          </div>
        </div>
      </section>

      <section className="platform-panel mt-6">
        <div className="mb-5">
          <h2 className="m-0 text-xl font-extrabold">পাঠানো বিজ্ঞপ্তি</h2>
          <p className="mb-0 mt-1 text-sm text-slate-400">
            আপনার পাঠানো {sentNotices.total}টি সম্প্রচার বিজ্ঞপ্তি
          </p>
        </div>
        {sentError && <p className="mb-4 rounded-lg bg-red-950 px-3 py-2 text-sm text-red-200" role="alert">{sentError}</p>}
        {sentLoading ? (
          <p className="py-4 text-slate-400">পাঠানো বিজ্ঞপ্তি লোড হচ্ছে…</p>
        ) : sentNotices.data.length === 0 ? (
          <p className="py-4 text-slate-400">আপনি এখনো কোনো প্ল্যাটফর্ম বিজ্ঞপ্তি পাঠাননি।</p>
        ) : (
          <div className="space-y-3">
            {sentNotices.data.map((notice) => (
              <article key={notice.group_id} className="rounded-xl border border-slate-800 bg-slate-950/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="m-0 text-base font-bold">{notice.msg_title}</h3>
                    <p className="mb-0 mt-1 text-xs text-slate-500">
                      প্রাপক: {notice.tenant_count}টি মসজিদ · {notice.recipient_count}জন অ্যাডমিনিস্ট্রেটর · {notice.created_at}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEditNotice(notice)}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold"
                    >
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSentNotice(notice)}
                      className="rounded-lg border border-red-900 px-3 py-2 text-xs font-bold text-red-300"
                    >
                      মুছে ফেলুন
                    </button>
                  </div>
                </div>
                <div
                  className="notification-detail-body mt-3 break-words text-sm text-slate-200"
                  dangerouslySetInnerHTML={{__html: sanitizeRichText(notice.msg_body)}}
                />
              </article>
            ))}
          </div>
        )}
        <div className="mt-5 flex items-center justify-between gap-3 text-sm text-slate-500">
          <span>পৃষ্ঠা {sentNotices.current_page} / {sentNotices.last_page}</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setSentPage((current) => Math.max(1, current - 1))}
              disabled={sentLoading || sentPage <= 1}
            >
              পূর্ববর্তী
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setSentPage((current) => Math.min(sentNotices.last_page, current + 1))}
              disabled={sentLoading || sentPage >= sentNotices.last_page}
            >
              পরবর্তী
            </button>
          </div>
        </div>
      </section>

      <Modal
        show={showNoticeModal}
        onHide={closeNoticeModal}
        centered
        scrollable
        contentClassName="border border-slate-700 bg-slate-900 text-slate-100"
      >
        <Modal.Header closeButton closeVariant="white" className="border-slate-700 bg-slate-900 text-white">
          <Modal.Title>সকল সক্রিয় মসজিদে বিজ্ঞপ্তি পাঠান</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-slate-900 text-slate-100">
          {noticeError && <p className="mb-4 rounded-lg bg-red-950 px-3 py-2 text-sm text-red-200" role="alert">{noticeError}</p>}
          {noticeDraft ? (
            <div className="space-y-4">
              <p className="m-0 text-sm text-slate-300">
                এই বিজ্ঞপ্তি <strong>{noticeDraft.tenant_count}টি সক্রিয় মসজিদ</strong> এবং{' '}
                <strong>{noticeDraft.recipient_count}জন সক্রিয় অ্যাডমিনিস্ট্রেটর</strong>-কে পাঠানো হবে।
              </p>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-700 bg-slate-950 p-3">
                <ul className="m-0 list-inside list-disc space-y-1 text-sm text-slate-300">
                  {noticeDraft.tenants.map((tenant) => (
                    <li key={tenant.id}>{tenant.name} ({tenant.active_admin_count}জন অ্যাডমিন)</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-700 p-3">
                <h3 className="mb-1 text-base font-bold">{noticeDraft.title}</h3>
                <div
                  className="notification-detail-body text-sm text-slate-300"
                  dangerouslySetInnerHTML={{__html: sanitizeRichText(noticeDraft.body)}}
                />
              </div>
            </div>
          ) : (
            <form id="platform-notice-form" noValidate onSubmit={prepareNotice} className="space-y-4">
              <p className="m-0 text-sm text-slate-400">
                সকল সক্রিয় মসজিদ অ্যাডমিনিস্ট্রেটর এই বিজ্ঞপ্তি পাবেন। পাঠানোর আগে প্রাপকের সংখ্যা যাচাই করতে পারবেন।
              </p>
              <div>
                <label htmlFor="platform-notice-title" className="mb-1 block text-sm font-semibold">শিরোনাম</label>
                <input
                  id="platform-notice-title"
                  value={noticeTitle}
                  onChange={(event) => {
                    setNoticeTitle(event.target.value);
                    setNoticeErrors((current) => ({...current, title: undefined}));
                  }}
                  name="title"
                  required
                  maxLength={255}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  aria-invalid={Boolean(noticeErrors.title)}
                  aria-describedby={noticeErrors.title ? 'platform-notice-title-error' : undefined}
                />
                {noticeErrors.title && <p id="platform-notice-title-error" className="mt-1 text-sm text-red-300" role="alert">{noticeErrors.title}</p>}
              </div>
              <div>
                <label htmlFor="platform-notice-body" className="mb-1 block text-sm font-semibold">বার্তা</label>
                <RichTextEditor
                  id="platform-notice-body"
                  value={noticeBody}
                  invalid={Boolean(noticeErrors.body)}
                  onChange={(value: string) => {
                    setNoticeBody(value);
                    setNoticeErrors((current) => ({...current, body: undefined}));
                  }}
                />
                {noticeErrors.body && <p id="platform-notice-body-error" className="mt-1 text-sm text-red-300" role="alert">{noticeErrors.body}</p>}
              </div>
            </form>
          )}
        </Modal.Body>
        <Modal.Footer className="border-slate-700 bg-slate-900">
          {noticeDraft ? (
            <>
              <Button variant="danger" disabled={noticeBusy} onClick={() => setNoticeDraft(null)}>
                বার্তা সম্পাদনা করুন
              </Button>
              <Button variant="success" disabled={noticeBusy} onClick={() => void confirmNotice()}>
                {noticeBusy ? 'পাঠানো হচ্ছে…' : 'নিশ্চিত করুন ও পাঠান'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="danger" disabled={noticeBusy} onClick={closeNoticeModal}>বাতিল</Button>
              <Button type="submit" form="platform-notice-form" variant="success" disabled={noticeBusy}>
                {noticeBusy ? 'প্রস্তুত হচ্ছে…' : 'বিজ্ঞপ্তি যাচাই করুন'}
              </Button>
            </>
          )}
        </Modal.Footer>
      </Modal>
      <Modal
        show={editingNotice !== null}
        onHide={() => !editingNoticeBusy && setEditingNotice(null)}
        centered
        scrollable
        contentClassName="border border-slate-700 bg-slate-900 text-slate-100"
      >
        <Modal.Header closeButton closeVariant="white" className="border-slate-700 bg-slate-900 text-white">
          <Modal.Title>পাঠানো বিজ্ঞপ্তি সম্পাদনা করুন</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-slate-900 text-slate-100">
          <form id="edit-sent-notice-form" noValidate onSubmit={saveEditedNotice} className="space-y-4">
            <div>
              <label htmlFor="sent-notice-title" className="mb-1 block text-sm font-semibold">শিরোনাম</label>
              <input
                id="sent-notice-title"
                name="title"
                required
                value={editingNoticeTitle}
                onChange={(event) => {
                  setEditingNoticeTitle(event.target.value);
                  setEditingNoticeErrors((current) => ({...current, title: undefined}));
                }}
                maxLength={255}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                aria-invalid={Boolean(editingNoticeErrors.title)}
                aria-describedby={editingNoticeErrors.title ? 'sent-notice-title-error' : undefined}
              />
              {editingNoticeErrors.title && <p id="sent-notice-title-error" className="mt-1 text-sm text-red-300" role="alert">{editingNoticeErrors.title}</p>}
            </div>
            <div>
              <label htmlFor="sent-notice-body" className="mb-1 block text-sm font-semibold">বার্তা</label>
              <RichTextEditor
                id="sent-notice-body"
                value={editingNoticeBody}
                invalid={Boolean(editingNoticeErrors.body)}
                onChange={(value: string) => {
                  setEditingNoticeBody(value);
                  setEditingNoticeErrors((current) => ({...current, body: undefined}));
                }}
              />
              {editingNoticeErrors.body && <p className="mt-1 text-sm text-red-300" role="alert">{editingNoticeErrors.body}</p>}
            </div>
          </form>
        </Modal.Body>
        <Modal.Footer className="border-slate-700 bg-slate-900">
          <Button variant="danger" disabled={editingNoticeBusy} onClick={() => setEditingNotice(null)}>
            বাতিল
          </Button>
          <Button type="submit" form="edit-sent-notice-form" variant="success" disabled={editingNoticeBusy}>
            {editingNoticeBusy ? 'সংরক্ষণ হচ্ছে…' : 'পরিবর্তন সংরক্ষণ করুন'}
          </Button>
        </Modal.Footer>
      </Modal>
    </section>
  );
}

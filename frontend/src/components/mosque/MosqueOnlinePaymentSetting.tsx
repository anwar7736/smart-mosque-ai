'use client';

import { useEffect, useState } from 'react';

export default function MosqueOnlinePaymentSetting({ slug }: { slug: string }) {
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/mosque/mosques/${encodeURIComponent(slug)}/features`, { cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok || !isRecord(result) || typeof result.onlinePaymentsEnabled !== 'boolean') {
          throw new Error(readMessage(result, 'অনলাইন পেমেন্ট সেটিংস লোড করা যায়নি।'));
        }
        return result.onlinePaymentsEnabled;
      })
      .then((value) => { if (active) setEnabled(value); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'অনলাইন পেমেন্ট সেটিংস লোড করা যায়নি।');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  async function toggleEnabled() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/mosque/mosques/${encodeURIComponent(slug)}/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onlinePaymentsEnabled: !enabled }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(readMessage(result, 'পেমেন্ট সেটিংস হালনাগাদ করা যায়নি।'));
      setEnabled((value) => !value);
      setNotice('মসজিদের অনলাইন পেমেন্ট সেটিংস হালনাগাদ হয়েছে।');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'পেমেন্ট সেটিংস হালনাগাদ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mosque-panel-card mosque-workspace-form-card">
      <h3>অনলাইন অনুদান</h3>
      <p>আপনার মসজিদের জন্য অনলাইন অনুদান চালু বা বন্ধ করুন। প্ল্যাটফর্ম প্রশাসক বৈশ্বিকভাবে বন্ধ করলে এই সেটিংস কার্যকর হবে না।</p>
      {error && <p className="mosque-inline-error" role="alert">{error}</p>}
      {notice && <p className="mosque-success-note" role="status">{notice}</p>}
      <label className="mosque-platform-check">
        <input type="checkbox" checked={enabled} onChange={() => void toggleEnabled()} disabled={loading || saving} />
        এই মসজিদের অনলাইন অনুদান চালু
      </label>
    </section>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function readMessage(value: unknown, fallback: string): string {
  if (isRecord(value) && typeof value.message === 'string') return value.message;
  return fallback;
}

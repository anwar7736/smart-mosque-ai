'use client';

import { FormEvent, useEffect, useState } from 'react';

type Features = {
  onlinePaymentsEnabled: boolean;
  aiAssistantEnabled: boolean;
  supportImageUrl: string;
};

type MosqueFeature = {
  id: string;
  name: string;
  city: string;
  onlinePaymentsEnabled: boolean;
  aiAssistantEnabled: boolean;
};

const initialFeatures: Features = {
  onlinePaymentsEnabled: true,
  aiAssistantEnabled: true,
  supportImageUrl: '/support.jpg',
};

export default function PlatformFeatureSettings() {
  const [features, setFeatures] = useState(initialFeatures);
  const [mosques, setMosques] = useState<MosqueFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingMosque, setUpdatingMosque] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/mosque/platform/settings/features', { cache: 'no-store' }).then(readResponse<Features>),
      fetch('/api/mosque/platform/mosques', { cache: 'no-store' }).then(readResponse<MosqueFeature[]>),
    ])
      .then(([settings, tenants]) => {
        if (!active) return;
        setFeatures(settings);
        setMosques(tenants);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'ফিচার সেটিংস লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function saveFeatures(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await fetch('/api/mosque/platform/settings/features', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(features),
      }).then(readResponse<Features>);
      setFeatures(saved);
      setNotice('প্ল্যাটফর্ম ফিচার সেটিংস সংরক্ষণ হয়েছে।');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  async function updateMosqueFeature(
    mosqueId: string,
    feature: 'onlinePaymentsEnabled' | 'aiAssistantEnabled',
    enabled: boolean,
  ) {
    setUpdatingMosque(mosqueId);
    setError('');
    setNotice('');
    try {
      const saved = await fetch(`/api/mosque/platform/mosques/${encodeURIComponent(mosqueId)}/features`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [feature]: enabled }),
      }).then(readResponse<Pick<MosqueFeature, 'id' | 'onlinePaymentsEnabled' | 'aiAssistantEnabled'>>);
      setMosques((current) => current.map((mosque) => mosque.id === saved.id ? { ...mosque, ...saved } : mosque));
      setNotice('মসজিদের ফিচার সেটিংস হালনাগাদ হয়েছে।');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'মসজিদের সেটিংস হালনাগাদ করা যায়নি।');
    } finally {
      setUpdatingMosque('');
    }
  }

  return (
    <section className="platform-panel grid gap-5">
      <header>
        <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">প্ল্যাটফর্ম নিয়ন্ত্রণ</p>
        <h2 className="m-0 text-xl font-extrabold">পেমেন্ট ও এআই সহায়তা</h2>
        <p className="mb-0 mt-2 text-sm text-slate-500">
          পুরো প্ল্যাটফর্মে ফিচার বন্ধ করুন, অথবা নির্দিষ্ট মসজিদের জন্য আলাদাভাবে নিয়ন্ত্রণ করুন।
        </p>
      </header>
      {error && <p className="m-0 rounded-xl bg-red-50 px-4 py-3 text-red-800" role="alert">{error}</p>}
      {notice && <p className="m-0 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800" role="status">{notice}</p>}
      {loading ? (
        <p className="py-4 text-slate-500" role="status">ফিচার সেটিংস লোড হচ্ছে…</p>
      ) : (
        <>
          <form onSubmit={(event) => void saveFeatures(event)} className="grid gap-4">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
              <input
                type="checkbox"
                checked={features.onlinePaymentsEnabled}
                onChange={(event) => setFeatures((current) => ({ ...current, onlinePaymentsEnabled: event.target.checked }))}
                disabled={saving}
              />
              <span><strong className="block text-sm">সবার অনলাইন পেমেন্ট চালু</strong>
                <small className="text-slate-500">বন্ধ করলে কোনো মসজিদেই অনলাইন অনুদান নেওয়া যাবে না।</small></span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
              <input
                type="checkbox"
                checked={features.aiAssistantEnabled}
                onChange={(event) => setFeatures((current) => ({ ...current, aiAssistantEnabled: event.target.checked }))}
                disabled={saving}
              />
              <span><strong className="block text-sm">সবার এআই সহায়তা চালু</strong>
                <small className="text-slate-500">বন্ধ করলে পাবলিক ও মসজিদ-ওয়ার্কস্পেসের এআই সহায়তা বন্ধ হবে।</small></span>
            </label>
            <label className="grid gap-2 text-sm font-bold">
              সাপোর্ট উইজেটের ছবির HTTPS URL বা সাইটের image path
              <input
                type="text"
                value={features.supportImageUrl}
                onChange={(event) => setFeatures((current) => ({ ...current, supportImageUrl: event.target.value }))}
                maxLength={2048}
                className="form-control"
                placeholder="/support.jpg"
                disabled={saving}
              />
            </label>
            <button type="submit" className="w-fit rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50" disabled={saving}>
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'প্ল্যাটফর্ম সেটিংস সংরক্ষণ'}
            </button>
          </form>

          <div className="border-t border-slate-200 pt-5">
            <h3 className="mb-1 text-base font-bold">মসজিদভিত্তিক নিয়ন্ত্রণ</h3>
            <p className="mb-4 text-sm text-slate-500">এখানে বন্ধ করা ফিচার প্ল্যাটফর্মের বৈশ্বিক সুইচ চালু থাকলেও কার্যকর হবে না।</p>
            {mosques.length === 0 ? (
              <p className="text-sm text-slate-500">এখনো কোনো মসজিদ নিবন্ধিত হয়নি।</p>
            ) : (
              <div className="grid gap-3">
                {mosques.map((mosque) => (
                  <article key={mosque.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center">
                    <div className="min-w-0">
                      <strong className="block truncate">{mosque.name}</strong>
                      <span className="text-sm text-slate-500">{mosque.city}</span>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={mosque.onlinePaymentsEnabled}
                        onChange={(event) => void updateMosqueFeature(mosque.id, 'onlinePaymentsEnabled', event.target.checked)}
                        disabled={updatingMosque === mosque.id}
                      />
                      অনলাইন পেমেন্ট
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={mosque.aiAssistantEnabled}
                        onChange={(event) => void updateMosqueFeature(mosque.id, 'aiAssistantEnabled', event.target.checked)}
                        disabled={updatingMosque === mosque.id}
                      />
                      এআই সহায়তা
                    </label>
                  </article>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

async function readResponse<T>(response: Response): Promise<T> {
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(readMessage(result, 'অনুরোধটি সম্পন্ন করা যায়নি।'));
  if (result === null) throw new Error('সার্ভার থেকে সঠিক উত্তর পাওয়া যায়নি।');
  if (Array.isArray(result)) return result as T;
  if (typeof result === 'object') return result as T;
  throw new Error('সার্ভার থেকে সঠিক উত্তর পাওয়া যায়নি।');
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((item): item is string => typeof item === 'string').join(' ');
  }
  return fallback;
}

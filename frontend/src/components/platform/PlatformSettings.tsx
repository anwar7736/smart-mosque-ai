'use client';

import { type FormEvent, useEffect, useState } from 'react';
import cogoToast from '../../utils/cogoToast';
import { validateFormFields } from '../../utils/form-validation';
import MosqueAccountSettings from '../mosque/MosqueAccountSettings';
import PlatformFeatureSettings from './PlatformFeatureSettings';

type SettingsResponse = {
  webhook_url: string;
  secret_configured: boolean;
};

type PusherSettingsResponse = {
  app_id: string;
  app_key: string;
  cluster: string;
  source: 'environment' | 'platform';
  enabled: boolean;
  secret_configured: boolean;
};

function firstError(errors: string[] | undefined): string | undefined {
  return Array.isArray(errors) ? errors[0] : undefined;
}

export default function PlatformSettings() {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [savedWebhookUrl, setSavedWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [clearSecret, setClearSecret] = useState(false);
  const [secretConfigured, setSecretConfigured] = useState(false);
  const [secretFeedback, setSecretFeedback] = useState('');
  const [secretFeedbackError, setSecretFeedbackError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pageError, setPageError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [testError, setTestError] = useState('');
  const [pusherAppId, setPusherAppId] = useState('');
  const [pusherAppKey, setPusherAppKey] = useState('');
  const [pusherAppSecret, setPusherAppSecret] = useState('');
  const [pusherCluster, setPusherCluster] = useState('');
  const [pusherSource, setPusherSource] = useState<'environment' | 'platform'>('environment');
  const [savedPusherSettings, setSavedPusherSettings] = useState({
    app_id: '',
    app_key: '',
    cluster: '',
  });
  const [pusherUseEnvironment, setPusherUseEnvironment] = useState(true);
  const [clearPusherSecret, setClearPusherSecret] = useState(false);
  const [pusherSecretConfigured, setPusherSecretConfigured] = useState(false);
  const [pusherEnabled, setPusherEnabled] = useState(false);
  const [pusherErrors, setPusherErrors] = useState<Record<string, string>>({});
  const [pusherPageError, setPusherPageError] = useState('');
  const [pusherSuccess, setPusherSuccess] = useState('');
  const [pusherLoading, setPusherLoading] = useState(true);
  const [pusherSaving, setPusherSaving] = useState(false);

  function generateWebhookSecret() {
    if (!globalThis.crypto?.getRandomValues) {
      setSecretFeedbackError('এই ব্রাউজারে নিরাপদ র্যান্ডম তৈরি করা যাচ্ছে না।');
      setSecretFeedback('');
      return;
    }

    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    const generatedSecret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    setWebhookSecret(generatedSecret);
    setClearSecret(false);
    setErrors((current) => ({...current, webhook_secret: ''}));
    setSuccess('');
    setSecretFeedback('নতুন সিক্রেট তৈরি হয়েছে। সংরক্ষণ করার আগে কপি করুন; সংরক্ষিত সিক্রেট আবার দেখা যাবে না।');
    setSecretFeedbackError('');
  }

  async function copyWebhookSecret() {
    if (!webhookSecret) return;

    try {
      await navigator.clipboard.writeText(webhookSecret);
      setSecretFeedback('ওয়েবহুক সিক্রেট ক্লিপবোর্ডে কপি হয়েছে।');
      setSecretFeedbackError('');
    } catch {
      setSecretFeedbackError('ক্লিপবোর্ডে প্রবেশ করা যায়নি। ব্রাউজারের অনুমতি পরীক্ষা করে আবার চেষ্টা করুন।');
      setSecretFeedback('');
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/api/backend/platform/settings/assistant-webhook', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'সহায়ক সেটিংস লোড করা যায়নি।');
        if (typeof result.webhook_url !== 'string' || typeof result.secret_configured !== 'boolean') {
          throw new Error('সহায়ক সেটিংসের উত্তর সঠিক নয়।');
        }
        return result as SettingsResponse;
      })
      .then((result) => {
        if (!active) return;
        setWebhookUrl(result.webhook_url);
        setSavedWebhookUrl(result.webhook_url);
        setSecretConfigured(result.secret_configured);
      })
      .catch((reason: unknown) => {
        if (active) setPageError(reason instanceof Error ? reason.message : 'সহায়ক সেটিংস লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/backend/platform/settings/pusher', {cache: 'no-store'})
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'message' in result
            ? String(result.message)
            : 'Pusher সেটিংস লোড করা যায়নি।';
          throw new Error(message);
        }
        if (!result || typeof result !== 'object') {
          throw new Error('Pusher সেটিংসের উত্তর সঠিক নয়।');
        }
        const settings = result as PusherSettingsResponse;
        if (
          typeof settings.app_id !== 'string'
          || typeof settings.app_key !== 'string'
          || typeof settings.cluster !== 'string'
          || (settings.source !== 'environment' && settings.source !== 'platform')
          || typeof settings.enabled !== 'boolean'
          || typeof settings.secret_configured !== 'boolean'
        ) {
          throw new Error('Pusher সেটিংসের উত্তর সঠিক নয়।');
        }
        return settings;
      })
      .then((settings) => {
        if (!active) return;
        setPusherAppId(settings.app_id);
        setPusherAppKey(settings.app_key);
        setPusherCluster(settings.cluster);
        setSavedPusherSettings({
          app_id: settings.app_id,
          app_key: settings.app_key,
          cluster: settings.cluster,
        });
        setPusherSource(settings.source);
        setPusherUseEnvironment(settings.source === 'environment');
        setPusherSecretConfigured(settings.secret_configured);
        setPusherEnabled(settings.enabled);
      })
      .catch((reason: unknown) => {
        if (active) {
          setPusherPageError(reason instanceof Error ? reason.message : 'Pusher সেটিংস লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (active) setPusherLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nativeErrors = validateFormFields(event.currentTarget);
    if (Object.keys(nativeErrors).length) {
      setErrors(nativeErrors);
      cogoToast.error('চিহ্নিত সেটিংসগুলো সংশোধন করুন।');
      return;
    }
    setSaving(true);
    setErrors({});
    setPageError('');
    setSuccess('');

    try {
      const response = await fetch('/api/backend/platform/settings/assistant-webhook', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhook_url: webhookUrl.trim() || null,
          webhook_secret: webhookSecret || null,
          clear_webhook_secret: clearSecret,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        const mapped = Object.fromEntries(
          Object.entries(result.errors ?? {}).map(([key, messages]) => [
            key,
            firstError(messages as string[]) ?? 'এই মানটি পরীক্ষা করুন।',
          ])
        );
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
          return;
        }
        throw new Error(result.message || 'সহায়ক সেটিংস সংরক্ষণ করা যায়নি।');
      }

      if (typeof result.webhook_url !== 'string' || typeof result.secret_configured !== 'boolean') {
        throw new Error('সহায়ক সেটিংসের উত্তর সঠিক নয়।');
      }
      setWebhookUrl(result.webhook_url);
      setSavedWebhookUrl(result.webhook_url);
      setSecretConfigured(result.secret_configured);
      setWebhookSecret('');
      setClearSecret(false);
      setSecretFeedback('');
      setSecretFeedbackError('');
      setSuccess(result.message || 'সহায়ক ওয়েবহুক সেটিংস সংরক্ষণ হয়েছে।');
      cogoToast.success(result.message || 'সহায়ক ওয়েবহুক সেটিংস সংরক্ষণ হয়েছে।');
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : 'সহায়ক সেটিংস সংরক্ষণ করা যায়নি।';
      setPageError(message);
      cogoToast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function testWebhook() {
    setTesting(true);
    setTestMessage('');
    setTestError('');
    try {
      const response = await fetch('/api/backend/platform/settings/assistant-webhook/test', {
        method: 'POST',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'ওয়েবহুক সংযোগ পরীক্ষা ব্যর্থ হয়েছে।');
      setTestMessage(result.message || 'n8n ওয়েবহুক সংযোগ পরীক্ষা সফল হয়েছে।');
      cogoToast.success(result.message || 'n8n ওয়েবহুক সংযোগ পরীক্ষা সফল হয়েছে।');
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : 'ওয়েবহুক সংযোগ পরীক্ষা ব্যর্থ হয়েছে।';
      setTestError(message);
      cogoToast.error(message);
    } finally {
      setTesting(false);
    }
  }

  async function savePusherSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nativeErrors = validateFormFields(event.currentTarget);
    if (Object.keys(nativeErrors).length) {
      setPusherErrors(nativeErrors);
      cogoToast.error('চিহ্নিত Pusher সেটিংসগুলো সংশোধন করুন।');
      return;
    }
    setPusherSaving(true);
    setPusherErrors({});
    setPusherPageError('');
    setPusherSuccess('');

    try {
      const response = await fetch('/api/backend/platform/settings/pusher', {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(pusherUseEnvironment
          ? {use_environment_settings: true}
          : {
              pusher_app_id: pusherAppId.trim() || null,
              pusher_app_key: pusherAppKey.trim() || null,
              pusher_app_secret: pusherAppSecret || null,
              pusher_app_cluster: pusherCluster.trim() || null,
              clear_pusher_app_secret: clearPusherSecret,
            }),
      });
      const result = await response.json();
      if (!response.ok) {
        const mapped = Object.fromEntries(
          Object.entries(result.errors ?? {}).map(([key, messages]) => [
            key,
            firstError(messages as string[]) ?? 'এই মানটি পরীক্ষা করুন।',
          ])
        );
        if (Object.keys(mapped).length > 0) {
          setPusherErrors(mapped);
          return;
        }
        throw new Error(result.message || 'Pusher সেটিংস সংরক্ষণ করা যায়নি।');
      }

      if (
        typeof result.app_id !== 'string'
        || typeof result.app_key !== 'string'
        || typeof result.cluster !== 'string'
        || (result.source !== 'environment' && result.source !== 'platform')
        || typeof result.enabled !== 'boolean'
        || typeof result.secret_configured !== 'boolean'
      ) {
        throw new Error('Pusher সেটিংসের উত্তর সঠিক নয়।');
      }
      setPusherAppId(result.app_id);
      setPusherAppKey(result.app_key);
      setPusherCluster(result.cluster);
      setSavedPusherSettings({
        app_id: result.app_id,
        app_key: result.app_key,
        cluster: result.cluster,
      });
      setPusherSource(result.source);
      setPusherUseEnvironment(result.source === 'environment');
      setPusherSecretConfigured(result.secret_configured);
      setPusherEnabled(result.enabled);
      setPusherAppSecret('');
      setClearPusherSecret(false);
      setPusherSuccess(result.message || 'Pusher সেটিংস সংরক্ষণ হয়েছে।');
      cogoToast.success(result.message || 'Pusher সেটিংস সংরক্ষণ হয়েছে।');
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : 'Pusher সেটিংস সংরক্ষণ করা যায়নি।';
      setPusherPageError(message);
      cogoToast.error(message);
    } finally {
      setPusherSaving(false);
    }
  }

  const hasUnsavedChanges = webhookUrl.trim() !== savedWebhookUrl || webhookSecret !== '' || clearSecret;
  const hasPusherUnsavedChanges = pusherAppId.trim() !== savedPusherSettings.app_id
    || pusherAppKey.trim() !== savedPusherSettings.app_key
    || pusherCluster.trim() !== savedPusherSettings.cluster
    || pusherAppSecret !== ''
    || clearPusherSecret
    || pusherUseEnvironment !== (pusherSource === 'environment');

  return (
    <section className="platform-page grid gap-6">
      <PlatformFeatureSettings />
      <div className="platform-panel max-w-3xl">
        <div className="mb-5">
          <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">ইন্টিগ্রেশন</p>
          <h1 className="m-0 text-2xl font-extrabold">সহায়ক ওয়েবহুক সেটিংস</h1>
          <p className="mb-0 mt-2 text-sm text-slate-500">
            সব প্যানেলে সহায়কের ব্যবহৃত n8n এন্ডপয়েন্ট কনফিগার করুন।
          </p>
        </div>
        {loading ? (
          <p className="py-6 text-slate-500" role="status">সহায়ক সেটিংস লোড হচ্ছে…</p>
        ) : (
          <form className="grid gap-5" onSubmit={(event) => void saveSettings(event)} noValidate>
            {pageError && <p className="m-0 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{pageError}</p>}
            {success && <p className="m-0 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800" role="status">{success}</p>}

            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="assistant-webhook-url">
                n8n ওয়েবহুক URL
              </label>
              <input
                id="assistant-webhook-url"
                type="url"
                autoComplete="url"
                value={webhookUrl}
                onChange={(event) => {
                  setWebhookUrl(event.target.value);
                  setErrors((current) => ({ ...current, webhook_url: '' }));
                  setSuccess('');
                }}
                aria-invalid={Boolean(errors.webhook_url)}
                aria-describedby={errors.webhook_url ? 'assistant-webhook-url-error' : 'assistant-webhook-url-help'}
                className={`form-control${errors.webhook_url ? ' is-invalid' : ''}`}
                placeholder="https://n8n.example.com/webhook/mosque-assistant"
              />
              {errors.webhook_url ? (
                <p className="field-error" id="assistant-webhook-url-error" role="alert">{errors.webhook_url}</p>
              ) : (
                <p className="mt-2 text-xs text-slate-500" id="assistant-webhook-url-help">
                  HTTPS ব্যবহার করুন। ডেভেলপমেন্টের সময় শুধু localhost-এর জন্য HTTP গ্রহণযোগ্য। সহায়ক বন্ধ করতে ফাঁকা রাখুন।
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="assistant-webhook-secret">
                ওয়েবহুক সিক্রেট <span className="font-normal text-slate-500">(ঐচ্ছিক)</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="assistant-webhook-secret"
                  type="password"
                  autoComplete="new-password"
                  value={webhookSecret}
                  onChange={(event) => {
                    setWebhookSecret(event.target.value);
                    setErrors((current) => ({ ...current, webhook_secret: '' }));
                    setSuccess('');
                    setSecretFeedback('');
                    setSecretFeedbackError('');
                    if (event.target.value) setClearSecret(false);
                  }}
                  aria-invalid={Boolean(errors.webhook_secret)}
                  aria-describedby={errors.webhook_secret ? 'assistant-webhook-secret-error' : 'assistant-webhook-secret-help'}
                  className={`form-control min-w-0 flex-1${errors.webhook_secret ? ' is-invalid' : ''}`}
                  placeholder={secretConfigured ? 'সিক্রেট সংরক্ষিত; রেখে দিতে ফাঁকা রাখুন' : 'প্রয়োজনে একটি শেয়ার্ড ওয়েবহুক সিক্রেট লিখুন'}
                />
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-bold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={generateWebhookSecret}
                    disabled={saving}
                  >
                    তৈরি করুন
                  </button>
                  <button
                    type="button"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => void copyWebhookSecret()}
                    disabled={!webhookSecret || saving}
                  >
                    কপি করুন
                  </button>
                </div>
              </div>
              {errors.webhook_secret ? (
                <p className="field-error" id="assistant-webhook-secret-error" role="alert">{errors.webhook_secret}</p>
              ) : (
                <p className="mt-2 text-xs text-slate-500" id="assistant-webhook-secret-help">
                  Authorization Bearer সিক্রেট হিসেবে n8n-এ পাঠানো হবে। সংরক্ষণকালে এটি এনক্রিপ্ট থাকে এবং আবার দেখানো হয় না। সংরক্ষণ করার আগে নতুন সিক্রেট কপি করুন; বর্তমানটি রাখতে ফাঁকা রাখুন।
                </p>
              )}
              {secretFeedback && <p className="mt-2 text-sm text-emerald-700" role="status">{secretFeedback}</p>}
              {secretFeedbackError && <p className="mt-2 text-sm text-red-700" role="alert">{secretFeedbackError}</p>}
              {secretConfigured && (
                <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={clearSecret}
                    onChange={(event) => {
                      setClearSecret(event.target.checked);
                      setWebhookSecret('');
                      setErrors((current) => ({ ...current, webhook_secret: '' }));
                      setSecretFeedback('');
                      setSecretFeedbackError('');
                    }}
                  />
                  সংরক্ষিত সিক্রেট মুছে ফেলুন
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-60"
                disabled={saving}
              >
                {saving ? 'সংরক্ষণ হচ্ছে…' : 'সেটিংস সংরক্ষণ করুন'}
              </button>
              <button
                type="button"
                className="rounded-xl border border-emerald-700 px-5 py-3 font-bold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => void testWebhook()}
                disabled={saving || testing || !savedWebhookUrl || hasUnsavedChanges}
              >
                {testing ? 'পরীক্ষা হচ্ছে…' : 'ওয়েবহুক পরীক্ষা করুন'}
              </button>
              {secretConfigured && <span className="text-xs text-emerald-700">ওয়েবহুক সিক্রেট কনফিগার করা হয়েছে</span>}
            </div>
            {hasUnsavedChanges && savedWebhookUrl && (
              <p className="m-0 text-xs text-slate-500">ওয়েবহুক পরীক্ষা করার আগে পরিবর্তনগুলো সংরক্ষণ করুন।</p>
            )}
            <p className="m-0 text-xs text-slate-500">
              পরীক্ষাটি n8n-এর মাধ্যমে একটি নিরাপদ প্রম্পট পাঠায় এবং একটি Gemini অনুরোধ ব্যবহার করতে পারে; এটি কোনো কাজ চালায় বা সংরক্ষণ করে না।
            </p>
            {testMessage && <p className="m-0 text-sm text-emerald-700" role="status">{testMessage}</p>}
            {testError && <p className="m-0 text-sm text-red-700" role="alert">{testError}</p>}
          </form>
        )}
      </div>
      <div className="platform-panel max-w-3xl">
        <div className="mb-5">
          <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">রিয়েলটাইম চ্যাট</p>
          <h2 className="m-0 text-2xl font-extrabold">Pusher সেটিংস</h2>
          <p className="mb-0 mt-2 text-sm text-slate-500">
            মেম্বার, মসজিদ অ্যাডমিন এবং প্ল্যাটফর্ম অ্যাডমিন প্যানেলের লাইভ চ্যাটের জন্য ব্যবহৃত Pusher Channels অ্যাপ কনফিগার করুন।
          </p>
        </div>
        {pusherLoading ? (
          <p className="py-6 text-slate-500" role="status">Pusher সেটিংস লোড হচ্ছে…</p>
        ) : (
          <form className="grid gap-5" onSubmit={(event) => void savePusherSettings(event)} noValidate>
            {pusherPageError && <p className="m-0 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{pusherPageError}</p>}
            {pusherSuccess && <p className="m-0 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800" role="status">{pusherSuccess}</p>}
            <p className={`m-0 rounded-xl px-4 py-3 text-sm ${pusherEnabled ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
              {pusherEnabled ? 'রিয়েলটাইম চ্যাট কনফিগার করা হয়েছে।' : 'রিয়েলটাইম চ্যাট কনফিগার করা হয়নি; বার্তা তবুও সংরক্ষিত হবে।'}
            </p>

            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={pusherUseEnvironment}
                onChange={(event) => {
                  const useEnvironment = event.target.checked;
                  setPusherUseEnvironment(useEnvironment);
                  setPusherErrors((current) => ({...current, use_environment_settings: ''}));
                  setPusherSuccess('');
                  if (useEnvironment) {
                    setPusherAppId('');
                    setPusherAppKey('');
                    setPusherAppSecret('');
                    setPusherCluster('');
                    setClearPusherSecret(false);
                  }
                }}
              />
              <span>
                ব্যাকএন্ড environment ফাইলের Pusher সেটিংস ব্যবহার করুন
                <span className="mt-1 block text-xs text-slate-500">
                  এখানে credential পরিচালনা করতে টিক উঠিয়ে দিন। এই বিকল্প সংরক্ষণ করলে ডাটাবেস override মুছে যাবে।
                </span>
              </span>
            </label>
            {pusherErrors.use_environment_settings && (
              <p className="field-error" role="alert">{pusherErrors.use_environment_settings}</p>
            )}

            {!pusherUseEnvironment && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-bold" htmlFor="pusher-app-id">Pusher অ্যাপ ID</label>
                  <input
                    id="pusher-app-id"
                    type="text"
                    autoComplete="off"
                    value={pusherAppId}
                    onChange={(event) => {
                      setPusherAppId(event.target.value);
                      setPusherErrors((current) => ({...current, pusher_app_id: ''}));
                      setPusherSuccess('');
                    }}
                    aria-invalid={Boolean(pusherErrors.pusher_app_id)}
                    aria-describedby={pusherErrors.pusher_app_id ? 'pusher-app-id-error' : 'pusher-app-id-help'}
                    className={`form-control${pusherErrors.pusher_app_id ? ' is-invalid' : ''}`}
                    placeholder="123456"
                  />
                  {pusherErrors.pusher_app_id ? (
                    <p className="field-error" id="pusher-app-id-error" role="alert">{pusherErrors.pusher_app_id}</p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500" id="pusher-app-id-help">এটি আপনার Pusher Channels অ্যাপ ড্যাশবোর্ডে পাবেন।</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold" htmlFor="pusher-app-key">Pusher অ্যাপ কী</label>
                  <input
                    id="pusher-app-key"
                    type="text"
                    autoComplete="off"
                    value={pusherAppKey}
                    onChange={(event) => {
                      setPusherAppKey(event.target.value);
                      setPusherErrors((current) => ({...current, pusher_app_key: ''}));
                      setPusherSuccess('');
                    }}
                    aria-invalid={Boolean(pusherErrors.pusher_app_key)}
                    aria-describedby={pusherErrors.pusher_app_key ? 'pusher-app-key-error' : 'pusher-app-key-help'}
                    className={`form-control${pusherErrors.pusher_app_key ? ' is-invalid' : ''}`}
                    placeholder="আপনার পাবলিক অ্যাপ কী"
                  />
                  {pusherErrors.pusher_app_key ? (
                    <p className="field-error" id="pusher-app-key-error" role="alert">{pusherErrors.pusher_app_key}</p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500" id="pusher-app-key-help">অ্যাপ কী হল পাবলিক ক্লায়েন্ট কনফিগারেশন; সিক্রেট ব্রাউজারে পাঠানো হয় না।</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold" htmlFor="pusher-app-secret">Pusher অ্যাপ সিক্রেট</label>
                  <input
                    id="pusher-app-secret"
                    type="password"
                    autoComplete="new-password"
                    value={pusherAppSecret}
                    onChange={(event) => {
                      setPusherAppSecret(event.target.value);
                      setPusherErrors((current) => ({...current, pusher_app_secret: ''}));
                      setPusherSuccess('');
                      if (event.target.value) setClearPusherSecret(false);
                    }}
                    aria-invalid={Boolean(pusherErrors.pusher_app_secret)}
                    aria-describedby={pusherErrors.pusher_app_secret ? 'pusher-app-secret-error' : 'pusher-app-secret-help'}
                    className={`form-control${pusherErrors.pusher_app_secret ? ' is-invalid' : ''}`}
                    placeholder={pusherSecretConfigured ? 'সিক্রেট সংরক্ষিত; রেখে দিতে ফাঁকা রাখুন' : 'অ্যাপ সিক্রেট লিখুন'}
                  />
                  {pusherErrors.pusher_app_secret ? (
                    <p className="field-error" id="pusher-app-secret-error" role="alert">{pusherErrors.pusher_app_secret}</p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500" id="pusher-app-secret-help">
                      সংরক্ষণকালে এনক্রিপ্ট থাকে এবং আবার দেখানো হয় না। সংরক্ষিত সিক্রেট রাখতে ফাঁকা রাখুন।
                    </p>
                  )}
                  {pusherSecretConfigured && (
                    <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={clearPusherSecret}
                        onChange={(event) => {
                          setClearPusherSecret(event.target.checked);
                          setPusherAppSecret('');
                          setPusherErrors((current) => ({...current, pusher_app_secret: ''}));
                        }}
                      />
                      সংরক্ষিত সিক্রেট মুছে ফেলুন
                    </label>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold" htmlFor="pusher-app-cluster">Pusher ক্লাস্টার</label>
                  <input
                    id="pusher-app-cluster"
                    type="text"
                    autoComplete="off"
                    value={pusherCluster}
                    onChange={(event) => {
                      setPusherCluster(event.target.value);
                      setPusherErrors((current) => ({...current, pusher_app_cluster: ''}));
                      setPusherSuccess('');
                    }}
                    aria-invalid={Boolean(pusherErrors.pusher_app_cluster)}
                    aria-describedby={pusherErrors.pusher_app_cluster ? 'pusher-app-cluster-error' : 'pusher-app-cluster-help'}
                    className={`form-control${pusherErrors.pusher_app_cluster ? ' is-invalid' : ''}`}
                    placeholder="ap1"
                  />
                  {pusherErrors.pusher_app_cluster ? (
                    <p className="field-error" id="pusher-app-cluster-error" role="alert">{pusherErrors.pusher_app_cluster}</p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500" id="pusher-app-cluster-help">Pusher অ্যাপ ড্যাশবোর্ডের ক্লাস্টার মান ব্যবহার করুন, যেমন ap1 বা mt1।</p>
                  )}
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-60"
                disabled={pusherSaving}
              >
                {pusherSaving ? 'সংরক্ষণ হচ্ছে…' : 'Pusher সেটিংস সংরক্ষণ করুন'}
              </button>
              {pusherSecretConfigured && <span className="text-xs text-emerald-700">Pusher সিক্রেট কনফিগার করা হয়েছে</span>}
            </div>
            {hasPusherUnsavedChanges && (
              <p className="m-0 text-xs text-slate-500">সব রিয়েলটাইম চ্যাট সংযোগে প্রয়োগ করতে পরিবর্তন সংরক্ষণ করুন।</p>
            )}
          </form>
        )}
      </div>
      <div className="platform-panel max-w-3xl">
        <MosqueAccountSettings mode="profile" />
      </div>
      <div className="platform-panel max-w-3xl">
        <MosqueAccountSettings mode="security" />
      </div>
    </section>
  );
}

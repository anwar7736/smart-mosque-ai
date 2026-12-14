'use client';

import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { FormEvent, useEffect, useState } from 'react';
import cogoToast from '../../utils/cogoToast';
import { fieldErrorId, FormFieldErrors, validateFormFields } from '../../utils/form-validation';

type MosqueProfileData = {
  slug: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  latitude: number | null;
  longitude: number | null;
  sslCommerzEnabled: boolean;
  donationFunds: { id: string; name: string }[];
  prayerSchedules: {
    date: string;
    fajrJamaat: string | null;
    dhuhrJamaat: string | null;
    asrJamaat: string | null;
    maghribJamaat: string | null;
    ishaJamaat: string | null;
    jummahJamaat: string | null;
    notes: string | null;
  }[];
  events: { id: string; title: string; description: string | null; location: string | null; startsAt: string }[];
};

export default function MosquePublicProfile({ slug }: { slug: string }) {
  const [mosque, setMosque] = useState<MosqueProfileData | null>(null);
  const [origin, setOrigin] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('INDIVIDUAL');
  const [fundId, setFundId] = useState('');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [donating, setDonating] = useState(false);
  const [donationError, setDonationError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});

  function clearFieldError(name: string) {
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  useEffect(() => {
    setOrigin(window.location.origin);
    let active = true;
    fetch(`/api/mosque/public/mosques/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok) throw new Error(readMessage(data, 'মসজিদের প্রোফাইল লোড করা যায়নি।'));
        return data as MosqueProfileData;
      })
      .then((data) => { if (active) setMosque(data); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'মসজিদের প্রোফাইল লোড করা যায়নি।');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  async function donate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mosque) return;
    const form = event.currentTarget;
    const validationErrors = validateFormFields(form);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      cogoToast.error('চিহ্নিত ঘরগুলোর তথ্য ঠিক করুন।');
      return;
    }
    setDonating(true);
    setDonationError('');
    try {
      const response = await fetch(`/api/mosque/public/mosques/${encodeURIComponent(slug)}/donations/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(amount),
          type,
          fundId: fundId || undefined,
          donorName,
          donorEmail,
          donorPhone: donorPhone || undefined,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== 'object' || !('checkoutUrl' in result) || typeof result.checkoutUrl !== 'string') {
        throw new Error(readMessage(result, 'অনলাইন অনুদান শুরু করা যায়নি।'));
      }
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'অনলাইন অনুদান শুরু করা যায়নি।';
      setDonationError(message);
      cogoToast.error(message);
      setDonating(false);
    }
  }

  if (loading) return <main className="mosque-profile-page"><p>মসজিদের তথ্য লোড হচ্ছে…</p></main>;
  if (!mosque) return <main className="mosque-profile-page"><p className="mosque-inline-error" role="alert">{error || 'মসজিদটি পাওয়া যায়নি।'}</p><Link href="/">খোঁজার পাতায় ফিরে যান</Link></main>;

  const directionsUrl = mosque.latitude !== null && mosque.longitude !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${mosque.latitude},${mosque.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mosque.name}, ${mosque.address}, ${mosque.city}`)}`;

  return (
    <main className="mosque-profile-page">
      <header className="mosque-nav">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav><Link href="/">অন্য মসজিদ খুঁজুন</Link><Link className="mosque-nav-cta" href="/login">মসজিদ ওয়ার্কস্পেস</Link></nav>
      </header>
      <section className="mosque-profile-hero">
        <div>
          <p className="mosque-eyebrow">{mosque.city}, বাংলাদেশ</p>
          <h1>{mosque.name}</h1>
          <p>{mosque.address}</p>
          {mosque.description && <p className="mosque-profile-description">{mosque.description}</p>}
          <div className="mosque-hero-actions">
            <a href={directionsUrl} target="_blank" rel="noreferrer" className="mosque-primary-button">যাওয়ার পথ দেখুন</a>
            {mosque.phone && <a className="mosque-secondary-button" href={`tel:${mosque.phone}`}>মসজিদে ফোন করুন</a>}
          </div>
        </div>
        <div className="mosque-qr-card">
          {origin && <QRCodeSVG value={`${origin}/mosques/${encodeURIComponent(mosque.slug)}`} size={150} level="M" includeMargin />}
          <strong>অত্র মসজিদ সম্পর্কে জানতে</strong>
          <span>অত্র মসজিদ সম্পর্কে জানতে QR কোডটি স্ক্যান করুন</span>
        </div>
      </section>
      <div className="mosque-profile-grid">
        <section className="mosque-panel-card">
          <p className="mosque-eyebrow">নামাজের সময়</p>
          <h2>প্রকাশিত জামাতের সময়সূচি</h2>
          {mosque.prayerSchedules.length ? (
            <div className="mosque-schedule-list">
              {mosque.prayerSchedules.map((schedule) => (
                <article key={schedule.date}>
                  <strong>{formatDate(schedule.date)}</strong>
                  <div className="mosque-prayer-times">
                    <span>ফজর <b>{schedule.fajrJamaat || 'প্রকাশিত হয়নি'}</b></span>
                    <span>যোহর <b>{schedule.dhuhrJamaat || 'প্রকাশিত হয়নি'}</b></span>
                    <span>আসর <b>{schedule.asrJamaat || 'প্রকাশিত হয়নি'}</b></span>
                    <span>মাগরিব <b>{schedule.maghribJamaat || 'প্রকাশিত হয়নি'}</b></span>
                    <span>এশা <b>{schedule.ishaJamaat || 'প্রকাশিত হয়নি'}</b></span>
                    <span>জুমার নামাজ <b>{schedule.jummahJamaat || 'প্রকাশিত হয়নি'}</b></span>
                  </div>
                  {schedule.notes && <small>{schedule.notes}</small>}
                </article>
              ))}
            </div>
          ) : <p className="mosque-empty-state">এই মসজিদ এখনও জামাতের সময়সূচি প্রকাশ করেনি।</p>}
        </section>
        <section id="donation" className="mosque-panel-card mosque-donation-card">
          <p className="mosque-eyebrow">নিজের সমাজকে সহায়তা করুন</p>
          <h2>অনুদান দিন</h2>
          {mosque.sslCommerzEnabled ? (
            <form noValidate onSubmit={donate} className="mosque-donation-form">
              <label>
                অনুদানের পরিমাণ (BDT)
                <input
                  name="amount"
                  type="number"
                  min="10"
                  step="0.01"
                  value={amount}
                  aria-invalid={Boolean(fieldErrors.amount)}
                  aria-describedby={fieldErrors.amount ? fieldErrorId('amount') : undefined}
                  onChange={(event) => { setAmount(event.target.value); clearFieldError('amount'); }}
                  required
                />
                {fieldErrors.amount && <span id={fieldErrorId('amount')} className="field-error" role="alert">{fieldErrors.amount}</span>}
              </label>
              <label>
                অনুদানের ধরন
                <select name="type" value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="DAILY">দৈনিক</option><option value="WEEKLY">সাপ্তাহিক</option><option value="INDIVIDUAL">ব্যক্তিগত</option>
                </select>
              </label>
              {mosque.donationFunds.length > 0 && (
                <label>
                  তহবিল
                  <select name="fundId" value={fundId} onChange={(event) => setFundId(event.target.value)}>
                    <option value="">সাধারণ অনুদান</option>
                    {mosque.donationFunds.map((fund) => <option key={fund.id} value={fund.id}>{fund.name}</option>)}
                  </select>
                </label>
              )}
              <label>
                আপনার নাম
                <input
                  name="donorName"
                  value={donorName}
                  aria-invalid={Boolean(fieldErrors.donorName)}
                  aria-describedby={fieldErrors.donorName ? fieldErrorId('donorName') : undefined}
                  onChange={(event) => { setDonorName(event.target.value); clearFieldError('donorName'); }}
                  required
                  minLength={2}
                />
                {fieldErrors.donorName && <span id={fieldErrorId('donorName')} className="field-error" role="alert">{fieldErrors.donorName}</span>}
              </label>
              <label>
                ইমেইল
                <input
                  name="donorEmail"
                  type="email"
                  value={donorEmail}
                  aria-invalid={Boolean(fieldErrors.donorEmail)}
                  aria-describedby={fieldErrors.donorEmail ? fieldErrorId('donorEmail') : undefined}
                  onChange={(event) => { setDonorEmail(event.target.value); clearFieldError('donorEmail'); }}
                  required
                />
                {fieldErrors.donorEmail && <span id={fieldErrorId('donorEmail')} className="field-error" role="alert">{fieldErrors.donorEmail}</span>}
              </label>
              <label>ফোন (ঐচ্ছিক)<input name="donorPhone" type="tel" value={donorPhone} onChange={(event) => setDonorPhone(event.target.value)} /></label>
              {donationError && <p className="mosque-inline-error" role="alert">{donationError}</p>}
              <button type="submit" className="mosque-primary-button" disabled={donating}>{donating ? 'SSLCommerz-এ সংযোগ হচ্ছে…' : 'নিরাপদে অনুদান দিতে এগিয়ে যান'}</button>
              <small>মসজিদের SSLCommerz মার্চেন্ট অ্যাকাউন্টের মাধ্যমে পেমেন্ট যাচাই করা হয়।</small>
            </form>
          ) : (
            <p className="mosque-empty-state">এই মসজিদের জন্য অনলাইন অনুদান চালু নেই। অনুদান দিতে সরাসরি মসজিদের সঙ্গে যোগাযোগ করুন।</p>
          )}
        </section>
      </div>
      <section className="mosque-panel-card mosque-upcoming-events">
        <p className="mosque-eyebrow">সমাজ</p><h2>আসন্ন আয়োজন</h2>
        {mosque.events.length ? <div className="mosque-event-list">{mosque.events.map((event) => <article key={event.id}><strong>{event.title}</strong><time>{new Date(event.startsAt).toLocaleString()}</time>{event.location && <span>{event.location}</span>}{event.description && <p>{event.description}</p>}</article>)}</div> : <p className="mosque-empty-state">এখনও কোনো আয়োজন প্রকাশ করা হয়নি।</p>}
      </section>
      <footer className="mosque-footer"><Link href="/" className="mosque-brand">☾ Smart MosqueAI</Link></footer>
    </main>
  );
}

function formatDate(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long', month: 'short', day: 'numeric',
  });
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((entry): entry is string => typeof entry === 'string').join(' ');
  }
  return fallback;
}

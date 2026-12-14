'use client';

import { useEffect, useState } from 'react';
import QrPrintPage from './QrPrintPage';

export default function DonationQrPrint({ slug }: { slug: string }) {
  const [mosqueName, setMosqueName] = useState('মসজিদের অনুদান');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const response = await fetch(`/api/mosque/public/mosques/${encodeURIComponent(slug)}`, { cache: 'no-store' });
        const result: unknown = await response.json();
        if (response.status === 404) {
          throw new Error(
            'মসজিদটি পাওয়া যায়নি অথবা এখনো প্রকাশিত হয়নি। লিংকটি যাচাই করুন; অনুমোদনের অপেক্ষায় থাকলে প্ল্যাটফর্ম প্রশাসকের সঙ্গে যোগাযোগ করুন।',
          );
        }
        if (!response.ok || !result || typeof result !== 'object') {
          throw new Error(readMessage(result, 'মসজিদের অনুদান পেজ লোড করা যায়নি।'));
        }
        if (!('name' in result) || typeof result.name !== 'string') {
          throw new Error('মসজিদের প্রোফাইলের তথ্য সঠিক নয়।');
        }
        if (active) {
          setMosqueName(result.name);
          setCity('city' in result && typeof result.city === 'string' ? result.city : '');
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'মসজিদের অনুদান পেজ লোড করা যায়নি।');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [slug]);

  if (loading) return <main className="qr-print-page"><p>মসজিদের অনুদানের QR কোড প্রস্তুত হচ্ছে…</p></main>;
  if (error) return <main className="qr-print-page"><p className="mosque-inline-error" role="alert">{error}</p></main>;
  return (
    <QrPrintPage
      eyebrow={city ? `${city} · কমিউনিটির অনুদান` : 'কমিউনিটির অনুদান'}
      title={mosqueName}
      description="এক পেজে মসজিদের তথ্য এবং অনুদানের QR কোড"
      targetPath={`/mosques/${encodeURIComponent(slug)}`}
      secondTargetPath={`/mosques/${encodeURIComponent(slug)}#donation`}
      secondEyebrow="মুক্ত হস্তে অনুদান"
      secondTitle={mosqueName}
      secondDescription="মসজিদে অনুদান দিতে QR কোডটি স্ক্যান করুন"
    />
  );
}

function readMessage(value: unknown, fallback: string) {
  if (value && typeof value === 'object' && 'message' in value) {
    const message = value.message;
    if (typeof message === 'string') return message;
  }
  return fallback;
}

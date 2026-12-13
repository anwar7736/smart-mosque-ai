'use client';

import { useEffect, useState } from 'react';
import QrPrintPage from './QrPrintPage';

export default function DonationQrPrint({ slug }: { slug: string }) {
  const [mosqueName, setMosqueName] = useState('Mosque donations');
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
            'This mosque page could not be found or is not published yet. Verify the mosque link; if it is awaiting approval, ask the platform administrator to publish it before printing the donation QR.',
          );
        }
        if (!response.ok || !result || typeof result !== 'object') {
          throw new Error(readMessage(result, 'Mosque donation page could not be loaded.'));
        }
        if (!('name' in result) || typeof result.name !== 'string') {
          throw new Error('The mosque profile response was invalid.');
        }
        if (active) {
          setMosqueName(result.name);
          setCity('city' in result && typeof result.city === 'string' ? result.city : '');
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Mosque donation page could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [slug]);

  if (loading) return <main className="qr-print-page"><p>Preparing mosque donation QR…</p></main>;
  if (error) return <main className="qr-print-page"><p className="mosque-inline-error" role="alert">{error}</p></main>;
  return (
    <QrPrintPage
      eyebrow={city ? `${city} · Community giving` : 'Community giving'}
      title={mosqueName}
      description="One A4 page with mosque information and donation QR codes"
      targetPath={`/mosques/${encodeURIComponent(slug)}`}
      secondTargetPath={`/mosques/${encodeURIComponent(slug)}#donation`}
      secondEyebrow="Open donation"
      secondTitle={mosqueName}
      secondDescription="Scan to donate to the mosque"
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

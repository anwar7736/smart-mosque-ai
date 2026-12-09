'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type PaymentResult = {
  status: string;
  amount: number;
  currency: string;
  mosque: { name: string; slug: string };
};

export default function DonationResult({ transactionId }: { transactionId: string }) {
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!transactionId) {
      setError('No donation transaction was provided.');
      setLoading(false);
      return;
    }

    let active = true;
    fetch(`/api/mosque/public/payments/${encodeURIComponent(transactionId)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok || !isPaymentResult(data)) {
          throw new Error(readMessage(data, 'Donation status could not be verified.'));
        }
        return data;
      })
      .then((data) => { if (active) setResult(data); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Donation status could not be verified.');
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [transactionId]);

  const heading = result?.status === 'PAID'
    ? 'Donation confirmed'
    : result?.status === 'PENDING'
      ? 'Payment is still pending'
      : result
        ? 'Payment was not completed'
        : 'Checking your donation';

  return (
    <main className="mosque-profile-page">
      <header className="mosque-nav">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
      </header>
      <section className="mosque-panel-card mosque-payment-result">
        <p className="mosque-eyebrow">Online donation</p>
        <h1>{loading ? 'Checking your donation…' : heading}</h1>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}
        {result && (
          <>
            <p>{result.mosque.name}</p>
            <p>{result.currency} {result.amount.toLocaleString()}</p>
            <p className={result.status === 'PAID' ? 'mosque-success-note' : 'mosque-empty-state'}>
              Gateway status: {result.status.toLowerCase().replaceAll('_', ' ')}
            </p>
            <Link className="mosque-primary-button" href={`/mosques/${encodeURIComponent(result.mosque.slug)}`}>
              Return to mosque
            </Link>
          </>
        )}
        {!result && !loading && <Link className="mosque-primary-button" href="/">Return to mosque search</Link>}
      </section>
    </main>
  );
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value && typeof value.message === 'string') {
    return value.message;
  }
  return fallback;
}

function isPaymentResult(value: unknown): value is PaymentResult {
  if (!value || typeof value !== 'object') return false;
  if (!('status' in value) || typeof value.status !== 'string') return false;
  if (!('amount' in value) || typeof value.amount !== 'number') return false;
  if (!('currency' in value) || typeof value.currency !== 'string') return false;
  if (!('mosque' in value) || !value.mosque || typeof value.mosque !== 'object') return false;
  return 'name' in value.mosque
    && typeof value.mosque.name === 'string'
    && 'slug' in value.mosque
    && typeof value.mosque.slug === 'string';
}

'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload, faPrint, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import DonationReceipt, {
  downloadDonationReceiptAsJpg,
  printDonationReceipt,
  shareDonationReceipt,
} from './DonationReceipt';

type PaymentResult = {
  status: string;
  amount: number;
  currency: string;
  transactionId: string | null;
  donatedAt: string;
  donorName: string | null;
  paymentMethod: string;
  type: string;
  fundName: string | null;
  mosque: { name: string; slug: string; address?: string; city?: string; phone?: string };
};

export default function DonationResult({ transactionId }: { transactionId: string }) {
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [shareNotice, setShareNotice] = useState('');

  useEffect(() => {
    if (!transactionId) {
      setError('অনুদানের লেনদেনের তথ্য দেওয়া হয়নি।');
      setLoading(false);
      return;
    }

    let active = true;
    fetch(`/api/mosque/public/payments/${encodeURIComponent(transactionId)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok || !isPaymentResult(data)) {
          throw new Error(readMessage(data, 'অনুদানের অবস্থা যাচাই করা যায়নি।'));
        }
        return data;
      })
      .then((data) => { if (active) setResult(data); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'অনুদানের অবস্থা যাচাই করা যায়নি।');
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [transactionId]);

  const heading = result?.status === 'PAID'
    ? 'অনুদান নিশ্চিত হয়েছে'
    : result?.status === 'PENDING'
      ? 'পেমেন্ট এখনও অপেক্ষমাণ'
      : result
        ? 'পেমেন্ট সম্পন্ন হয়নি'
        : 'অনুদানের তথ্য যাচাই হচ্ছে';

  return (
    <main className="mosque-profile-page">
      <header className="mosque-nav">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
      </header>
      <section className="mosque-panel-card mosque-payment-result">
        <p className="mosque-eyebrow">অনলাইনে অনুদান</p>
        <h1>{loading ? 'আপনার অনুদানের তথ্য যাচাই হচ্ছে…' : heading}</h1>
        {error && <p className="mosque-inline-error" role="alert">{error}</p>}
        {result && (
          <>
            <div className="mosque-donation-result-actions">
              {result.status === 'PAID' && (
                <>
                  <button type="button" className="mosque-primary-button mosque-donation-action" onClick={() => printDonationReceipt()}>
                    <FontAwesomeIcon icon={faPrint} aria-hidden="true" />
                    <span>প্রিন্ট</span>
                  </button>
                  <button type="button" className="mosque-secondary-button mosque-donation-action" onClick={() => void downloadDonationReceiptAsJpg(`donation-${result.transactionId || result.status}.jpg`).catch((cause) => setError(cause instanceof Error ? cause.message : 'JPG রসিদ তৈরি করা যায়নি।'))}>
                    <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                    <span>JPG ডাউনলোড</span>
                  </button>
                  <button type="button" className="mosque-secondary-button mosque-donation-action" onClick={() => void shareDonationReceipt(paymentReceiptData(result)).then(() => setShareNotice('রসিদ শেয়ার প্রস্তুত হয়েছে।')).catch((cause) => setError(cause instanceof Error ? cause.message : 'রসিদ শেয়ার করা যায়নি।'))}>
                    <FontAwesomeIcon icon={faShareNodes} aria-hidden="true" />
                    <span>শেয়ার</span>
                  </button>
                </>
              )}
              <Link className="mosque-secondary-button" href={`/mosques/${encodeURIComponent(result.mosque.slug)}`}>
                মসজিদের পাতায় ফিরুন
              </Link>
            </div>
            {shareNotice && <p className="mosque-success-note" role="status">{shareNotice}</p>}
            {result.status === 'PAID' && (
              <>
                <div className="mosque-donation-result-print">
                  <DonationReceipt data={paymentReceiptData(result)} />
                </div>
                <div className="mosque-donation-print-target" aria-hidden="true">
                  <DonationReceipt data={paymentReceiptData(result)} />
                  <DonationReceipt data={paymentReceiptData(result)} />
                </div>
              </>
            )}
          </>
        )}
        {!result && !loading && <Link className="mosque-primary-button" href="/">মসজিদ খোঁজার পাতায় ফিরুন</Link>}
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

function paymentReceiptData(result: PaymentResult) {
  return {
    transactionId: result.transactionId,
    mosqueName: result.mosque.name,
    mosqueAddress: [result.mosque.address, result.mosque.city].filter(Boolean).join(', '),
    mosquePhone: result.mosque.phone,
    amount: result.amount,
    currency: result.currency,
    status: result.status,
    donorName: result.donorName,
    fundName: result.fundName,
    paymentMethod: result.paymentMethod,
    type: result.type,
    donatedAt: result.donatedAt,
  };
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

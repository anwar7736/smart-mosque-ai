'use client';

import { toJpeg } from 'html-to-image';

export type DonationReceiptData = {
  id?: string;
  transactionId?: string | null;
  mosqueName: string;
  mosqueAddress?: string;
  mosquePhone?: string;
  amount: number;
  currency?: string;
  status?: string;
  donorName?: string | null;
  fundName?: string | null;
  paymentMethod?: string | null;
  type?: string | null;
  donatedAt?: string | null;
};

export default function DonationReceipt({ data }: { data: DonationReceiptData }) {
  const receiptNumber = data.transactionId || data.id || '—';
  const amount = Number(data.amount || 0).toLocaleString('bn-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const date = data.donatedAt
    ? new Date(data.donatedAt).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <article className="mosque-donation-receipt" aria-label="অনুদানের রসিদ">
      <header className="mosque-donation-receipt__header">
        <div className="mosque-donation-receipt__mark" aria-hidden="true">☾</div>
        <div>
          <p>SMART MOSQUEAI</p>
          <h1>{data.mosqueName}</h1>
          {(data.mosqueAddress || data.mosquePhone) && (
            <small>{[data.mosqueAddress, data.mosquePhone].filter(Boolean).join(' · ')}</small>
          )}
        </div>
      </header>
      <div className="mosque-donation-receipt__title">
        <span>অনুদান রসিদ</span>
        <strong>{receiptNumber}</strong>
      </div>
      <div className="mosque-donation-receipt__amount">
        <span>প্রাপ্ত অনুদান</span>
        <strong>{data.currency || 'BDT'} {amount}</strong>
        {data.status && <small>অবস্থা: {statusLabel(data.status)}</small>}
      </div>
      <dl className="mosque-donation-receipt__details">
        <div><dt>তারিখ ও সময়</dt><dd>{date}</dd></div>
        <div><dt>দাতার নাম</dt><dd>{data.donorName?.trim() || 'বেনামী / অতিথি'}</dd></div>
        <div><dt>অনুদানের খাত</dt><dd>{data.fundName?.trim() || typeLabel(data.type)}</dd></div>
        <div><dt>প্রদান পদ্ধতি</dt><dd>{paymentLabel(data.paymentMethod)}</dd></div>
      </dl>
      <p className="mosque-donation-receipt__thanks">আপনার সহায়তায় মসজিদের সামাজিক সেবা অব্যাহত থাকবে।</p>
      <footer>
        <span>গ্রহীতার স্বাক্ষর</span>
        <span>ডিজিটাল অনুদান রসিদ</span>
      </footer>
    </article>
  );
}

export function printDonationReceipt() {
  const root = document.documentElement;
  root.classList.add('mosque-donation-print-mode');
  const cleanup = () => root.classList.remove('mosque-donation-print-mode');
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  window.setTimeout(cleanup, 1500);
}

export async function downloadDonationReceiptAsJpg(fileName = 'mosque-donation-receipt.jpg') {
  const target = document.querySelector<HTMLElement>(
    '.mosque-donation-result-print .mosque-donation-receipt, .mosque-donation-print-target .mosque-donation-receipt',
  );
  if (!target) throw new Error('অনুদানের রসিদ পাওয়া যায়নি।');

  const dataUrl = await toJpeg(target, {
    quality: 0.96,
    pixelRatio: 3,
    backgroundColor: '#ffffff',
  });
  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  link.click();
}

export async function shareDonationReceipt(data: DonationReceiptData) {
  const target = document.querySelector<HTMLElement>(
    '.mosque-donation-result-print .mosque-donation-receipt, .mosque-donation-print-target .mosque-donation-receipt',
  );
  const text = `${data.mosqueName}\nঅনুদান রসিদ: ${data.transactionId || data.id || '—'}\nপরিমাণ: ${data.currency || 'BDT'} ${Number(data.amount || 0).toLocaleString('bn-BD')}`;

  if (navigator.share) {
    if (target) {
      try {
        const dataUrl = await toJpeg(target, { quality: 0.94, pixelRatio: 2, backgroundColor: '#ffffff' });
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], 'mosque-donation-receipt.jpg', { type: 'image/jpeg' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: 'অনুদানের রসিদ', text, files: [file] });
          return;
        }
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
      }
    }
    await navigator.share({ title: 'অনুদানের রসিদ', text });
    return;
  }

  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
}

function statusLabel(status: string) {
  return ({ PAID: 'পরিশোধিত', MANUAL: 'নথিভুক্ত', PENDING: 'অপেক্ষমাণ', FAILED: 'ব্যর্থ', REFUNDED: 'ফেরত দেওয়া' } as Record<string, string>)[status] || status;
}

function typeLabel(type?: string | null) {
  return ({ DAILY: 'দৈনিক অনুদান', WEEKLY: 'সাপ্তাহিক অনুদান', INDIVIDUAL: 'এককালীন অনুদান' } as Record<string, string>)[type || ''] || 'সাধারণ অনুদান';
}

function paymentLabel(method?: string | null) {
  return ({ SSLCOMMERZ: 'অনলাইন পেমেন্ট', CASH: 'নগদ', BANK_TRANSFER: 'ব্যাংক স্থানান্তর', OTHER: 'অন্যান্য' } as Record<string, string>)[method || ''] || 'অনলাইন পেমেন্ট';
}

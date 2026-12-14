'use client';

import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCreditCard, faSackDollar } from '@fortawesome/free-solid-svg-icons';
import ResponsiveDataTable from '../ResponsiveDataTable';
import { getCurrentMonthDateRange } from '../../utils/dateRange';

type PaymentRecord = {
  id: number;
  transaction_id: string;
  amount: string | number;
  currency: string;
  status: string;
  gateway: string;
  paid_at: string | null;
  created_at: string;
  tenant: { name: string; slug: string } | null;
  plan: { name: string; slug: string } | null;
};

type PaymentPage = {
  data: PaymentRecord[];
  current_page: number;
  last_page: number;
  total: number;
};

function isPaymentPage(value: unknown): value is PaymentPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;
  return (
    Array.isArray(page.data) &&
    typeof page.current_page === 'number' &&
    typeof page.last_page === 'number' &&
    typeof page.total === 'number'
  );
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '—';
}

function paymentStatusCategory(status: string): 'paid' | 'pending' | 'failed' | 'other' {
  const normalized = status.trim().toLowerCase();
  if (['paid', 'complete', 'completed'].includes(normalized)) return 'paid';
  if (normalized === 'pending') return 'pending';
  if (['failed', 'canceled', 'cancelled'].includes(normalized)) return 'failed';
  return 'other';
}

export default function PlatformPayments() {
  const [paymentPage, setPaymentPage] = useState<PaymentPage>({
    data: [],
    current_page: 1,
    last_page: 1,
    total: 0,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateRange, setDateRange] = useState(getCurrentMonthDateRange);

  const visiblePayments = paymentPage.data.filter((payment) => {
    return statusFilter === 'all' || paymentStatusCategory(payment.status) === statusFilter;
  });
  const paidOnPage = paymentPage.data.filter((payment) => paymentStatusCategory(payment.status) === 'paid');
  const paidAmount = paidOnPage.reduce((total, payment) => total + Number(payment.amount), 0);
  const paymentColumns = [
    {name: 'মসজিদ', selector: (payment: PaymentRecord) => payment.tenant?.name || 'মুছে ফেলা মসজিদ', sortable: true},
    {name: 'প্যাকেজ', selector: (payment: PaymentRecord) => payment.plan?.name || 'মুছে ফেলা প্যাকেজ', sortable: true},
    {name: 'লেনদেন', selector: (payment: PaymentRecord) => payment.transaction_id, sortable: true},
    {name: 'পরিমাণ', selector: (payment: PaymentRecord) => `${payment.currency} ${Number(payment.amount).toLocaleString()}`, sortable: true},
    {name: 'অবস্থা', selector: (payment: PaymentRecord) => payment.status, sortable: true},
    {name: 'গেটওয়ে', selector: (payment: PaymentRecord) => payment.gateway, sortable: true},
    {name: 'পরিশোধের সময়', selector: (payment: PaymentRecord) => formatDate(payment.paid_at), sortable: true},
  ];

  useEffect(() => {
    let active = true;

    async function loadPayments() {
      setLoading(true);
      setError('');
      if (!dateRange.from_date || !dateRange.to_date || dateRange.from_date > dateRange.to_date) {
        setError('সঠিক তারিখের পরিসর নির্বাচন করুন।');
        setLoading(false);
        return;
      }
      try {
        const params = new URLSearchParams({
          page: String(page),
          from_date: dateRange.from_date,
          to_date: dateRange.to_date,
        });
        const response = await fetch(`/api/backend/platform/payments?${params}`, {
          cache: 'no-store',
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'message' in result
            ? String(result.message)
            : 'সাবস্ক্রিপশন পেমেন্ট লোড করা যায়নি।';
          throw new Error(message);
        }
        if (!isPaymentPage(result)) {
          throw new Error('পেমেন্টের উত্তর সঠিক নয়।');
        }
        if (active) setPaymentPage(result);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'সাবস্ক্রিপশন পেমেন্ট লোড করা যায়নি।');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPayments();
    return () => {
      active = false;
    };
  }, [page, dateRange.from_date, dateRange.to_date]);

  return (
    <section className="platform-page">
      <div>
        <div className="platform-hero mb-6">
          <p className="mb-2 text-sm font-bold uppercase tracking-[.15em] text-emerald-100">রাজস্ব ও বিলিং</p>
          <h1 className="m-0 text-3xl font-extrabold">সাবস্ক্রিপশন পেমেন্ট</h1>
          <p className="mb-0 mt-2 max-w-2xl text-sm text-emerald-50/85">
            অমীমাংসিত ও ব্যর্থ পেমেন্টসহ সব মসজিদের SaaS লেনদেন দেখুন।
          </p>
        </div>

        {error && <p className="mb-5 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{error}</p>}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <article className="platform-metric-card flex items-start justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">নির্বাচিত সময়ের লেনদেন</p>
              <p className="m-0 text-3xl font-extrabold">{paymentPage.total}</p>
            </div>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-50 text-sky-700"><FontAwesomeIcon icon={faCreditCard} /></span>
          </article>
          <article className="platform-metric-card flex items-start justify-between gap-4">
            <div><p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">এই পৃষ্ঠায় পরিশোধিত</p><p className="m-0 text-3xl font-extrabold">{paidOnPage.length}</p></div>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><FontAwesomeIcon icon={faSackDollar} /></span>
          </article>
          <article className="platform-metric-card">
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">এই পৃষ্ঠায় পরিশোধের পরিমাণ</p>
            <p className="m-0 text-2xl font-extrabold">{paidOnPage[0]?.currency || 'BDT'} {paidAmount.toLocaleString()}</p>
          </article>
        </div>

        <section className="platform-panel">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-xl font-extrabold">লেনদেনের ইতিহাস</h2>
            <p className="mb-0 mt-1 text-sm text-slate-400">সন্ধান ও অবস্থার ফিল্টার শুধু বর্তমানে লোড হওয়া পৃষ্ঠায় প্রয়োগ হয়।</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <div className="platform-date-filters">
              <label className="text-sm text-slate-400">শুরু
                <input className="platform-filter" type="date" value={dateRange.from_date} onChange={(event) => {
                  setDateRange((current) => ({...current, from_date: event.target.value}));
                  setPage(1);
                }} />
              </label>
              <label className="text-sm text-slate-400">শেষ
                <input className="platform-filter" type="date" value={dateRange.to_date} onChange={(event) => {
                  setDateRange((current) => ({...current, to_date: event.target.value}));
                  setPage(1);
                }} />
              </label>
              <button type="button" className="platform-filter platform-date-reset" onClick={() => {
                setDateRange(getCurrentMonthDateRange());
                setPage(1);
              }}>
                তারিখ রিসেট করুন
              </button>
            </div>
            <select className="platform-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="পেমেন্টের অবস্থা অনুযায়ী ফিল্টার করুন">
              <option value="all">সকল অবস্থা</option>
              <option value="paid">পরিশোধিত</option>
              <option value="pending">অমীমাংসিত</option>
              <option value="failed">ব্যর্থ</option>
            </select>
          </div>
        </div>
        {loading ? <p className="py-6 text-slate-400">পেমেন্ট লোড হচ্ছে…</p> : (
          <ResponsiveDataTable
            columns={paymentColumns}
            data={visiblePayments}
            keyField="id"
            pagination={false}
            paginationPerPage={5}
          />
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <p className="mb-0">সর্বমোট {paymentPage.total}টি পেমেন্ট · এই পৃষ্ঠায় {visiblePayments.length}টি দেখানো হয়েছে</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={loading || page <= 1}
            >
              পূর্ববর্তী
            </button>
            <span>পৃষ্ঠা {paymentPage.current_page} / {paymentPage.last_page}</span>
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setPage((current) => Math.min(paymentPage.last_page, current + 1))}
              disabled={loading || page >= paymentPage.last_page}
            >
              পরবর্তী
            </button>
          </div>
        </div>
        </section>
      </div>
    </section>
  );
}

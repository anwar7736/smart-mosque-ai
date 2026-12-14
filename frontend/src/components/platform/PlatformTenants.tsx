'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faPause, faPlay, faPlus } from '@fortawesome/free-solid-svg-icons';
import confirmAction from '../../utils/confirmAction';
import ResponsiveDataTable from '../ResponsiveDataTable';

type Tenant = {
  id: number;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  users_count: number;
};

export default function PlatformTenants() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [error, setError] = useState('');
  const [pendingTenantId, setPendingTenantId] = useState<number | null>(null);
  const [tenantPage, setTenantPage] = useState(1);
  const [tenantLastPage, setTenantLastPage] = useState(1);
  const [tenantTotal, setTenantTotal] = useState(0);
  const [tenantsLoading, setTenantsLoading] = useState(true);
  const [tenantStatus, setTenantStatus] = useState('all');

  const visibleTenants = tenants.filter((tenant) => (
    tenantStatus === 'all' || tenant.status === tenantStatus
  ));

  useEffect(() => {
    let active = true;
    setTenantsLoading(true);
    fetch(`/api/backend/platform/tenants?page=${tenantPage}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('মসজিদসমূহ লোড করা যায়নি।');
        return response.json();
      })
      .then((result) => {
        if (!active) return;
        if (!Array.isArray(result.data)) throw new Error('মসজিদসমূহের উত্তর সঠিক নয়।');
        setTenants(result.data);
        setTenantLastPage(typeof result.last_page === 'number' ? result.last_page : 1);
        setTenantTotal(typeof result.total === 'number' ? result.total : result.data.length);
        setError('');
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'মসজিদসমূহ লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setTenantsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantPage]);

  async function updateTenantStatus(tenant: Tenant) {
    const status = tenant.status === 'active' ? 'suspended' : 'active';
    const confirmed = await confirmAction({
      title: `${status === 'suspended' ? 'স্থগিত করুন' : 'পুনরায় সক্রিয় করুন'} ${tenant.name}?`,
      text: status === 'suspended'
        ? 'এই মসজিদের সদস্যরা আর ওয়ার্কস্পেস ব্যবহার করতে পারবে না।'
        : 'এই মসজিদের সদস্যরা আবার ওয়ার্কস্পেস ব্যবহার করতে পারবে।',
      confirmButtonText: status === 'suspended' ? 'মসজিদ স্থগিত করুন' : 'মসজিদ পুনরায় সক্রিয় করুন',
    });
    if (!confirmed) return;

    setPendingTenantId(tenant.id);
    setError('');
    try {
      const response = await fetch(`/api/backend/platform/tenants/${tenant.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error('মসজিদের অবস্থা আপডেট করা যায়নি।');
      setTenants((current) => current.map((item) => (
        item.id === tenant.id ? { ...item, status } : item
      )));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'মসজিদের অবস্থা আপডেট করা যায়নি।');
    } finally {
      setPendingTenantId(null);
    }
  }

  const tenantColumns = [
    { name: 'মসজিদ', selector: (tenant: Tenant) => tenant.name, sortable: true },
    { name: 'স্লাগ', selector: (tenant: Tenant) => `/t/${tenant.slug}`, sortable: true },
    { name: 'ব্যবহারকারী', selector: (tenant: Tenant) => tenant.users_count, sortable: true },
    { name: 'অবস্থা', selector: (tenant: Tenant) => tenant.status, sortable: true },
    {
      name: 'পদক্ষেপ',
      selector: (tenant: Tenant) => tenant.id,
      sortable: false,
      exportable: false,
      width: '104px',
      minWidth: '104px',
      cell: (tenant: Tenant) => (
        <div className="table-action-group">
          <Link
            className="table-action-button table-action-success"
            href={`/platform/tenants/${tenant.id}`}
            title={`${tenant.name} পরিচালনা করুন`}
            aria-label={`${tenant.name} পরিচালনা করুন`}
          >
            <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={`table-action-button ${tenant.status === 'active' ? 'table-action-warning' : 'table-action-success'}`}
            onClick={() => void updateTenantStatus(tenant)}
            disabled={pendingTenantId === tenant.id}
            title={pendingTenantId === tenant.id
              ? 'মসজিদের অবস্থা আপডেট হচ্ছে'
              : tenant.status === 'active' ? 'মসজিদ স্থগিত করুন' : 'মসজিদ পুনরায় সক্রিয় করুন'}
            aria-label={pendingTenantId === tenant.id
              ? 'মসজিদের অবস্থা আপডেট হচ্ছে'
              : tenant.status === 'active' ? 'মসজিদ স্থগিত করুন' : 'মসজিদ পুনরায় সক্রিয় করুন'}
          >
            <FontAwesomeIcon icon={tenant.status === 'active' ? faPause : faPlay} aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="platform-page">
      <div className="platform-panel">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[.14em] text-emerald-700">ওয়ার্কস্পেস ডিরেক্টরি</p>
            <h1 className="m-0 text-2xl font-extrabold">মসজিদ ওয়ার্কস্পেস</h1>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <select
              className="platform-filter"
              value={tenantStatus}
              onChange={(event) => setTenantStatus(event.target.value)}
              aria-label="মসজিদের অবস্থা অনুযায়ী ফিল্টার করুন"
            >
              <option value="all">সকল অবস্থা</option>
              <option value="active">সক্রিয়</option>
              <option value="suspended">স্থগিত</option>
            </select>
            <Link
              className="platform-hero-action inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-bold"
              href="/platform/tenants/new"
            >
              <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
              মসজিদ তৈরি করুন
            </Link>
          </div>
        </div>
        {error && <p className="mb-5 rounded-xl bg-red-950 px-4 py-3 text-red-200" role="alert">{error}</p>}
        {tenantsLoading ? (
          <p className="py-6 text-slate-500" role="status">মসজিদ লোড হচ্ছে…</p>
        ) : (
          <ResponsiveDataTable
            columns={tenantColumns}
            data={visibleTenants}
            keyField="id"
            pagination={false}
            paginationPerPage={10}
          />
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <span>এই পৃষ্ঠায় {tenants.length}-এর মধ্যে {visibleTenants.length}টি দেখানো হচ্ছে · সর্বমোট {tenantTotal}টি</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setTenantPage((current) => Math.max(1, current - 1))}
              disabled={tenantsLoading || tenantPage <= 1}
            >
              পূর্ববর্তী
            </button>
            <span>পৃষ্ঠা {tenantPage} / {tenantLastPage}</span>
            <button
              type="button"
              className="rounded-xl border border-slate-700 px-3 py-2 font-bold disabled:opacity-50"
              onClick={() => setTenantPage((current) => Math.min(tenantLastPage, current + 1))}
              disabled={tenantsLoading || tenantPage >= tenantLastPage}
            >
              পরবর্তী
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

'use client';

import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBell,
  faBuilding,
  faCreditCard,
  faLayerGroup,
  faLifeRing,
  faPlus,
  faSliders,
} from '@fortawesome/free-solid-svg-icons';

const destinations = [
  {
    href: '/platform/tenants',
    title: 'Tenant Workspaces',
    description: 'Browse tenants, manage their accounts, and update workspace status.',
    icon: faBuilding,
  },
  {
    href: '/platform/plans',
    title: 'Subscription Plans',
    description: 'Review available plans and their billing settings.',
    icon: faLayerGroup,
  },
  {
    href: '/platform/payments',
    title: 'Payments',
    description: 'Review platform subscription payments.',
    icon: faCreditCard,
  },
  {
    href: '/platform/notifications',
    title: 'Notifications',
    description: 'Read tenant notices and platform updates.',
    icon: faBell,
  },
  {
    href: '/platform/support',
    title: 'Support Inbox',
    description: 'Respond to tenant support conversations.',
    icon: faLifeRing,
  },
  {
    href: '/platform/settings',
    title: 'Platform Settings',
    description: 'Configure the assistant n8n webhook connection.',
    icon: faSliders,
  },
];

export default function PlatformDashboard() {
  return (
    <section className="platform-page">
      <div>
        <div className="platform-hero mb-6 flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-[.15em] text-emerald-100">
              Smart MosqueAI Control Plane
            </p>
            <h1 className="m-0 text-3xl font-extrabold">Platform Overview</h1>
            <p className="mb-0 mt-2 max-w-2xl text-sm text-emerald-50/85">
              Manage tenant workspaces, subscriptions, support, and platform integrations.
            </p>
          </div>
          <Link
            className="platform-hero-action inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 font-bold text-emerald-800 shadow-lg transition hover:-translate-y-0.5"
            href="/platform/tenants/new"
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            Create Canteen
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {destinations.map(({ href, title, description, icon }) => (
            <Link
              key={href}
              href={href}
              className="platform-metric-card group flex min-h-40 flex-col items-start gap-4 transition hover:-translate-y-1 hover:shadow-lg"
            >
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
                <FontAwesomeIcon icon={icon} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-lg font-extrabold text-slate-900 group-hover:text-emerald-800">
                  {title}
                </span>
                <span className="mt-1 block text-sm text-slate-500">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

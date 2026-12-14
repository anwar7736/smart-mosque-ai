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
    title: 'মসজিদ ওয়ার্কস্পেস',
    description: 'মসজিদ দেখুন, অ্যাকাউন্ট পরিচালনা করুন এবং ওয়ার্কস্পেসের অবস্থা পরিবর্তন করুন।',
    icon: faBuilding,
  },
  {
    href: '/platform/plans',
    title: 'সাবস্ক্রিপশন প্যাকেজ',
    description: 'উপলভ্য প্যাকেজ ও বিলিং সেটিংস দেখুন।',
    icon: faLayerGroup,
  },
  {
    href: '/platform/payments',
    title: 'পেমেন্ট',
    description: 'প্ল্যাটফর্মের সাবস্ক্রিপশন পেমেন্ট দেখুন।',
    icon: faCreditCard,
  },
  {
    href: '/platform/notifications',
    title: 'নোটিফিকেশন',
    description: 'মসজিদের বিজ্ঞপ্তি ও প্ল্যাটফর্ম আপডেট দেখুন।',
    icon: faBell,
  },
  {
    href: '/platform/support',
    title: 'সহায়তা ইনবক্স',
    description: 'মসজিদের সহায়তা কথোপকথনের উত্তর দিন।',
    icon: faLifeRing,
  },
  {
    href: '/platform/settings',
    title: 'প্ল্যাটফর্ম সেটিংস',
    description: 'সহায়ক n8n ওয়েবহুক সংযোগ কনফিগার করুন।',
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
              স্মার্ট মসজিদএআই নিয়ন্ত্রণ কেন্দ্র
            </p>
            <h1 className="m-0 text-3xl font-extrabold">প্ল্যাটফর্ম এক নজরে</h1>
            <p className="mb-0 mt-2 max-w-2xl text-sm text-emerald-50/85">
              মসজিদ ওয়ার্কস্পেস, সাবস্ক্রিপশন, সহায়তা এবং প্ল্যাটফর্ম ইন্টিগ্রেশন পরিচালনা করুন।
            </p>
          </div>
          <Link
            className="platform-hero-action inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 font-bold text-emerald-800 shadow-lg transition hover:-translate-y-0.5"
            href="/platform/tenants/new"
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            মসজিদ তৈরি করুন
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

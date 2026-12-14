'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars,
  faBell,
  faBuilding,
  faCreditCard,
  faLifeRing,
  faHouse,
  faLayerGroup,
  faPowerOff,
  faSliders,
} from '@fortawesome/free-solid-svg-icons';
import { rememberSidebarScroll, restoreSidebarScroll } from '../../utils/sidebarScroll';
import BrowserPushToggle from '../BrowserPushToggle';
import AssistantWidget from '../AssistantWidget';
import { subscribeToAppRealtime } from '../../lib/app-realtime';

const navigation = [
  { href: '/platform', label: 'এক নজরে', icon: faHouse },
  { href: '/platform/tenants', label: 'মসজিদসমূহ', icon: faBuilding },
  { href: '/platform/plans', label: 'প্যাকেজসমূহ', icon: faLayerGroup },
  { href: '/platform/payments', label: 'পেমেন্ট', icon: faCreditCard },
  { href: '/platform/notifications', label: 'নোটিফিকেশন', icon: faBell },
  { href: '/platform/support', label: 'সহায়তা ইনবক্স', icon: faLifeRing },
  { href: '/platform/settings', label: 'সেটিংস', icon: faSliders },
];

export default function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);

  const loadSupportUnreadCount = useCallback(async () => {
    try {
      const response = await fetch('/api/backend/platform/support/unread-count', {cache: 'no-store'});
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'message' in result
          ? String(result.message)
          : 'অপঠিত সহায়তা বার্তার সংখ্যা লোড করা যায়নি।';
        throw new Error(message);
      }
      if (
        !result
        || typeof result !== 'object'
        || !('unread_count' in result)
        || typeof result.unread_count !== 'number'
        || !Number.isSafeInteger(result.unread_count)
        || result.unread_count < 0
      ) {
        throw new Error('সহায়তা বার্তার সংখ্যা সম্পর্কিত উত্তরটি সঠিক নয়।');
      }
      setSupportUnreadCount(result.unread_count);
    } catch (error) {
      console.error('প্ল্যাটফর্ম সহায়তা বার্তার সংখ্যা লোড করা যায়নি:', error);
    }
  }, []);

  const handleSupportCountVisibility = useCallback(() => {
    if (document.visibilityState === 'visible') void loadSupportUnreadCount();
  }, [loadSupportUnreadCount]);

  useEffect(() => {
    if (pathname === '/platform/support') {
      window.scrollTo(0, 0);
    }
    restoreSidebarScroll();
  }, [pathname]);

  useEffect(() => {
    void loadSupportUnreadCount();
  }, [loadSupportUnreadCount, pathname]);

  useEffect(() => {
    const refresh = () => void loadSupportUnreadCount();
    const stopRealtime = subscribeToAppRealtime({
      tenantSlug: null,
      userId: null,
      supportChannels: ['platform-support'],
      onSupportMessage: refresh,
      onTenantDataChanged: () => {},
      onAccessRevoked: () => {},
    });
    window.addEventListener('support-unread-updated', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleSupportCountVisibility);

    return () => {
      stopRealtime();
      window.removeEventListener('support-unread-updated', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleSupportCountVisibility);
    };
  }, [loadSupportUnreadCount, handleSupportCountVisibility]);

  function isActive(href: string) {
    if (href !== '/platform') return pathname === href || pathname.startsWith(`${href}/`);
    return pathname === href;
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      router.replace('/platform/login');
    } catch (error) {
      console.error('সাইন আউট করা যায়নি:', error);
      setSigningOut(false);
    }
  }

  return (
    <>
      <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="প্ল্যাটফর্ম নেভিগেশন">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">C</div>
          <div className="min-w-0">
            <div className="brand-title">Smart MosqueAI</div>
            <div className="brand-subtitle">প্ল্যাটফর্ম প্রশাসন</div>
          </div>
        </div>
        <div className="sidebar-section-label">প্ল্যাটফর্ম</div>
        <nav className="sidebar-nav">
          {navigation.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              scroll={href.includes('#') ? undefined : false}
              className={`sidebar-link ${isActive(href) ? 'active' : ''}`}
              aria-current={isActive(href) ? 'page' : undefined}
              onClick={() => {
                rememberSidebarScroll(new URL(href, window.location.origin).pathname);
                setSidebarOpen(false);
              }}
            >
              <FontAwesomeIcon icon={icon} aria-hidden="true" />
              <span>{label}</span>
              {href === '/platform/support' && supportUnreadCount > 0 && (
                <span className="support-unread-nav-badge" aria-label={`${supportUnreadCount}টি অপঠিত বার্তা`}>
                  {supportUnreadCount > 99 ? '99+' : supportUnreadCount}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="font-semibold text-slate-200">প্ল্যাটফর্ম অ্যাডমিন</div>
          <div className="mt-1">সকল মসজিদ ওয়ার্কস্পেস</div>
        </div>
      </aside>

      <button
        type="button"
        className={`admin-sidebar-backdrop ${sidebarOpen ? 'is-open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-label="প্ল্যাটফর্ম নেভিগেশন বন্ধ করুন"
      />

      <header className="admin-topbar">
        <button
          type="button"
          className="admin-sidebar-toggle"
          onClick={() => setSidebarOpen((current) => !current)}
          aria-label="প্ল্যাটফর্ম নেভিগেশন খুলুন"
        >
          <FontAwesomeIcon icon={faBars} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <div className="topbar-shop">প্ল্যাটফর্ম প্রশাসন</div>
          <div className="topbar-caption truncate">স্মার্ট মসজিদএআই প্ল্যাটফর্ম</div>
        </div>
        <BrowserPushToggle panel="platform" />
        <button
          type="button"
          className="platform-signout ml-auto disabled:opacity-60"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label={signingOut ? 'সাইন আউট হচ্ছে' : 'সাইন আউট'}
        >
          <FontAwesomeIcon icon={faPowerOff} aria-hidden="true" />
          <span>{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</span>
        </button>
      </header>

      <main className="admin-app-main">{children}</main>
      <AssistantWidget panel="platform-admin"/>
    </>
  );
}

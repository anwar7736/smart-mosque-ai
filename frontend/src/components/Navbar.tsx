import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Link, NavLink, useLocation, useNavigate} from 'react-router-dom';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
    faBars, faBell, faBookOpen, faChartLine, faHouse,
    faKey, faListCheck, faMoneyBillWave, faPowerOff, faShieldHalved, faUser,
    faComments,
} from '@fortawesome/free-solid-svg-icons';
import Axios from 'axios';
import API from '../api/API';
import {signOut} from 'next-auth/react';
import {rememberSidebarScroll, restoreSidebarScroll} from '../utils/sidebarScroll';
import BrowserPushToggle from './BrowserPushToggle';
import AssistantWidget from './AssistantWidget';
import {subscribeToAppRealtime} from '../lib/app-realtime';

const primaryLinks = [
    {to: '/', label: 'ড্যাশবোর্ড', icon: faHouse, end: true},
    {to: '/user_profile', label: 'আমার প্রোফাইল', icon: faUser},
    {to: '/order_daily_meal', label: 'খাবারের অর্ডার', icon: faListCheck},
    {to: '/make_payment', label: 'পেমেন্ট', icon: faMoneyBillWave},
    {to: '/day_wise_meal', label: 'খাবারের প্রতিবেদন', icon: faChartLine},
    {to: '/dailyMealItem', label: 'খাবারের সময়সূচি', icon: faBookOpen},
    {to: '/all_notification', label: 'বার্তা', icon: faBell},
    {to: '/support_chat', label: 'অ্যাডমিনের সঙ্গে চ্যাট', icon: faComments},
];

function NavigationBar() {
    const navigate = useNavigate();
    const {pathname} = useLocation();
    const [sideNav, setSideNav] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [countLatest, setCountLatest] = useState('');
    const [supportUnreadCount, setSupportUnreadCount] = useState(0);
    const [shopLogo, setShopLogo] = useState('');
    const [login, setLogin] = useState(false);
    const [displayName, setDisplayName] = useState('');
    const isAuthPage = /\/(?:login|email_verification|otp_verification|forget_password|reset_password)\/?$/.test(pathname);
    const showNavigation = login && !isAuthPage;

    const loadSupportUnreadCount = useCallback(() => {
        Axios.get(API.MemberSupportUnreadCount)
            .then(({data}) => {
                const unreadCount = Number(data?.unread_count);
                if (!Number.isSafeInteger(unreadCount) || unreadCount < 0) {
                    throw new Error('সহায়তা বার্তার অপঠিত সংখ্যা সঠিক নয়।');
                }
                setSupportUnreadCount(unreadCount);
            })
            .catch((error) => console.error('Unable to load support unread count:', error));
    }, []);

    const handleSupportCountVisibility = useCallback(() => {
        if (document.visibilityState === 'visible') loadSupportUnreadCount();
    }, [loadSupportUnreadCount]);

    useEffect(() => {
        restoreSidebarScroll();
    }, [pathname]);

    useEffect(() => {
        const userId = localStorage.getItem('id');
        setLogin(Boolean(localStorage.getItem('login')));
        setDisplayName(localStorage.getItem('name') || 'মসজিদ সদস্য');
        setShopLogo(localStorage.getItem('shop_logo') || '');

        if (userId) {
            Axios.get(`${API.CountLastest}/${userId}`)
                .then((response) => setCountLatest(response.data))
                .catch((error) => console.error('Unable to load notifications:', error));
        }
        Axios.get(API.GetShopLogo)
            .then((response) => {
                const logo = response.data?.[0]?.shop_logo;
                if (logo) {
                    localStorage.setItem('shop_logo', logo);
                    setShopLogo(logo);
                }
            })
            .catch((error) => console.error('Unable to load canteen logo:', error));
    }, []);

    const logout = async () => {
        if (signingOut) return;
        setSigningOut(true);
        try {
            if (localStorage.getItem('demo_preview') !== 'true') {
                try {
                    await Axios.post(API.Logout);
                } catch (error) {
                    console.error('Unable to revoke API session:', error);
                }
            }
            await signOut({redirect: false});
            [
                'demo_preview', 'login', 'id', 'name', 'token_no', 'username', 'email', 'phone', 'tenant_slug',
                'photo', 'address', 'user', 'pass',
            ].forEach((key) => localStorage.removeItem(key));
            window.dispatchEvent(new Event('demo-preview-ended'));
            setLogin(false);
            setSideNav(false);
            navigate('/login', {replace: true});
        } catch (error) {
            console.error('Unable to sign out:', error);
            setSigningOut(false);
        }
    };

    const logoutRef = useRef(logout);
    logoutRef.current = logout;

    useEffect(() => {
        if (!showNavigation) return;

        const userId = localStorage.getItem('id');
        const tenantSlug = localStorage.getItem('tenant_slug');
        const stopRealtime = subscribeToAppRealtime({
            tenantSlug,
            userId,
            supportChannels: userId ? [`user-support.${userId}`] : [],
            onSupportMessage: loadSupportUnreadCount,
            onTenantDataChanged: () => window.dispatchEvent(new Event('tenant-data-changed')),
            onAccessRevoked: () => {
                void logoutRef.current();
            },
        });
        window.addEventListener('support-unread-updated', loadSupportUnreadCount);
        window.addEventListener('focus', loadSupportUnreadCount);
        document.addEventListener('visibilitychange', handleSupportCountVisibility);
        loadSupportUnreadCount();

        return () => {
            stopRealtime();
            window.removeEventListener('support-unread-updated', loadSupportUnreadCount);
            window.removeEventListener('focus', loadSupportUnreadCount);
            document.removeEventListener('visibilitychange', handleSupportCountVisibility);
        };
    }, [showNavigation, loadSupportUnreadCount, handleSupportCountVisibility]);

    const openNotifications = () => {
        const userId = localStorage.getItem('id');
        Axios.get(`${API.SetUnreadStatus}/${userId}`)
            .then(() => setCountLatest(''))
            .catch((error) => console.error('Unable to mark notifications as read:', error));
    };

    return (
        <div className={`user-shell${showNavigation ? ' is-authenticated' : ''}`}>
            <aside className={`user-sidebar ${sideNav ? 'is-open' : ''}`} aria-label="ব্যবহারকারীর নেভিগেশন">
                    <div className="brand-lockup">
                        <div className="brand-mark">
                            {shopLogo ? <img src={shopLogo} alt="" className="h-8 w-8 rounded-xl object-cover"/> : 'C'}
                        </div>
                        <div className="min-w-0">
                            <div className="brand-title">Smart MosqueAI</div>
                            <div className="brand-subtitle">আপনার মসজিদ, এক জায়গায়</div>
                        </div>
                    </div>
                    <div className="sidebar-section-label">মেনু</div>
                    <nav className="sidebar-nav">
                        {primaryLinks.map(({to, label, icon, end}) => (
                            <NavLink
                                key={to}
                                to={to}
                                end={end}
                                className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                                onClick={(event) => {
                                    rememberSidebarScroll(event.currentTarget.pathname);
                                    setSideNav(false);
                                    if (label === 'বার্তা') openNotifications();
                                }}
                            >
                                <FontAwesomeIcon icon={icon}/>
                                <span>{label}</span>
                                {label === 'বার্তা' && Number(countLatest) > 0 && (
                                    <span className="ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-[10px] text-white">
                                        {countLatest}
                                    </span>
                                )}
                                {label === 'অ্যাডমিনের সঙ্গে চ্যাট' && supportUnreadCount > 0 && (
                                    <span className="support-unread-nav-badge" aria-label={`${supportUnreadCount} টি অপঠিত বার্তা`}>
                                        {supportUnreadCount > 99 ? '99+' : supportUnreadCount}
                                    </span>
                                )}
                            </NavLink>
                        ))}
                        <NavLink
                            to="/payment_summary"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                setSideNav(false);
                            }}
                        >
                            <FontAwesomeIcon icon={faMoneyBillWave}/><span>পেমেন্টের হিসাব</span>
                        </NavLink>
                        <NavLink
                            to="/monthly_statement"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                setSideNav(false);
                            }}
                        >
                            <FontAwesomeIcon icon={faChartLine}/><span>মাসিক হিসাব</span>
                        </NavLink>
                        <NavLink
                            to="/user_token"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                setSideNav(false);
                            }}
                        >
                            <FontAwesomeIcon icon={faListCheck}/><span>আমার টোকেন</span>
                        </NavLink>
                        <NavLink
                            to="/change_password"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                setSideNav(false);
                            }}
                        >
                            <FontAwesomeIcon icon={faKey}/><span>পাসওয়ার্ড পরিবর্তন</span>
                        </NavLink>
                        <NavLink
                            to="/security"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                setSideNav(false);
                            }}
                        >
                            <FontAwesomeIcon icon={faShieldHalved}/><span>দুই ধাপের নিরাপত্তা</span>
                        </NavLink>
                    </nav>
                    <div className="sidebar-footer">
                        <div className="truncate font-semibold text-slate-200">{displayName}</div>
                        <div className="mt-1">{login ? 'মসজিদ সদস্য' : 'অতিথি প্রবেশ'}</div>
                        {!login && (
                            <Link className="sidebar-link mt-3" to="/login">
                                <FontAwesomeIcon icon={faPowerOff}/><span>সাইন ইন</span>
                            </Link>
                        )}
                    </div>
            </aside>
            <button
                    type="button"
                    className={`user-sidebar-backdrop ${sideNav ? 'is-open' : ''}`}
                    onClick={() => setSideNav(false)}
                    aria-label="নেভিগেশন বন্ধ করুন"
            />
            {showNavigation && (
                <header className="user-topbar">
                    <div className="flex min-w-0 items-center gap-3">
                        <button
                            type="button"
                            className="user-sidebar-toggle"
                            onClick={() => setSideNav(true)}
                            aria-label="নেভিগেশন খুলুন"
                        >
                            <FontAwesomeIcon icon={faBars}/>
                        </button>
                        <div className="min-w-0">
                            <div className="topbar-shop">{localStorage.getItem('shop_name') || 'মসজিদ ওয়ার্কস্পেস'}</div>
                            <div className="topbar-caption">স্বাগতম, {displayName}</div>
                        </div>
                    </div>
                    <div className="user-topbar-actions flex items-center gap-3">
                        <BrowserPushToggle panel="member" />
                        <Link
                            to="/admin_notification"
                            className="relative grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)]"
                            aria-label="বিজ্ঞপ্তি খুলুন"
                        >
                            <FontAwesomeIcon icon={faBell}/>
                            {Number(countLatest) > 0 && (
                                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] text-white">
                                    {countLatest}
                                </span>
                            )}
                            </Link>
                        <Link to="/user_profile" className="hidden items-center gap-2 sm:flex">
                            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                <FontAwesomeIcon icon={faUser}/>
                            </span>
                            <span className="max-w-32 truncate text-sm font-semibold text-[var(--text-primary)]">
                                {displayName}
                            </span>
                        </Link>
                        <button
                            type="button"
                            className="platform-signout user-topbar-signout disabled:opacity-60"
                            onClick={logout}
                            disabled={signingOut}
                            aria-label={signingOut ? 'সাইন আউট হচ্ছে' : 'সাইন আউট'}
                        >
                            <FontAwesomeIcon icon={faPowerOff} aria-hidden="true"/>
                            <span className="topbar-signout-label">{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</span>
                        </button>
                    </div>
                </header>
            )}
            {showNavigation && <AssistantWidget />}
        </div>
    );
}

export default NavigationBar;

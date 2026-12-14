import React, {Component, Fragment} from 'react';
import {NavLink, Navigate} from 'react-router-dom';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
    faBars, faBell, faBookOpen, faCartShopping, faChartLine,
    faChevronRight, faCoins, faEnvelope, faGear, faHouse,
    faKey, faPowerOff, faUserGroup, faCreditCard, faTruck, faLifeRing, faComments,
} from '@fortawesome/free-solid-svg-icons';
import Axios from 'axios';
import API from './../api/api';
import {getSession, signOut} from 'next-auth/react';
import {rememberSidebarScroll, restoreSidebarScroll} from '../../utils/sidebarScroll';
import BrowserPushToggle from '../../components/BrowserPushToggle';
import AssistantWidget from '../../components/AssistantWidget';
import {subscribeToAppRealtime} from '../../lib/app-realtime';

const navigation = [
    {to: '/admin', label: 'সংক্ষিপ্ত বিবরণ', icon: faHouse, end: true},
    {to: '/admin/notification', label: 'বিজ্ঞপ্তি', icon: faBell},
    {to: '/admin/customer', label: 'সদস্য', icon: faUserGroup},
    {to: '/admin/daily_meal_item', label: 'খাবারের মেনু', icon: faBookOpen},
    {to: '/admin/send_notification', label: 'বার্তা', icon: faEnvelope},
    {to: '/admin/support', label: 'প্ল্যাটফর্ম সহায়তা', icon: faLifeRing},
    {to: '/admin/member-chats', label: 'সদস্য বার্তা', icon: faComments},
    {to: '/admin/faqs', label: 'সাধারণ জিজ্ঞাসা', icon: faBookOpen},
    {to: '/admin/make_payment', label: 'পেমেন্ট', icon: faCartShopping},
    {to: '/admin/order_daily_meal', label: 'খাবারের অর্ডার', icon: faChevronRight},
    {to: '/admin/delivery_management', label: 'হোম ডেলিভারি ব্যবস্থাপনা', icon: faTruck},
    {to: '/admin/day_wise_meal_report', label: 'খাবারের রিপোর্ট', icon: faChartLine},
    {to: '/admin/daily_bazar_cost', label: 'বাজার খরচ', icon: faCoins},
    {to: '/admin/billing', label: 'সাবস্ক্রিপশন ও বিলিং', icon: faCreditCard},
];

class SideBar extends Component {
    constructor(props) {
        super(props);
        this.state = {
            sideNav: false,
            authStatus: 'checking',
            signingOut: false,
            countLatest: '',
            platformSupportUnreadCount: 0,
            memberChatsUnreadCount: 0,
            user_id: '',
            shopLogo: '',
        };
        this.stopRealtime = null;
    }

    async componentDidMount() {
        restoreSidebarScroll();
        try {
            const session = await getSession();
            const sessionUser = session?.user;
            const tenantMatch = window.location.pathname.match(/^\/t\/([^/]+)/);
            const routeTenantSlug = tenantMatch ? decodeURIComponent(tenantMatch[1]) : null;
            const isMatchingAdmin = sessionUser?.role === 'admin'
                && (!routeTenantSlug || sessionUser.tenantSlug === routeTenantSlug);

            if (!isMatchingAdmin) {
                this.setState({authStatus: 'unauthenticated'});
                return;
            }

            localStorage.setItem('id', String(sessionUser.id));
            localStorage.setItem('login', sessionUser.username || 'true');
            if (sessionUser.tenantSlug) localStorage.setItem('tenant_slug', sessionUser.tenantSlug);
            if (sessionUser.name) localStorage.setItem('name', sessionUser.name);
            if (sessionUser.email) localStorage.setItem('email', sessionUser.email);
            if (sessionUser.phone) localStorage.setItem('phone', sessionUser.phone);
            this.setState({authStatus: 'authenticated'});
        } catch (error) {
            console.error('Unable to verify the admin session:', error);
            this.setState({authStatus: 'unauthenticated'});
            return;
        }

        window.addEventListener('shop-logo-updated', this.handleShopLogoUpdated);
        window.addEventListener('support-unread-updated', this.loadSupportUnreadCounts);
        window.addEventListener('focus', this.loadSupportUnreadCounts);
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        const user_id = localStorage.getItem('id');
        const tenantSlug = localStorage.getItem('tenant_slug');
        this.stopRealtime = subscribeToAppRealtime({
            tenantSlug,
            userId: user_id,
            supportChannels: tenantSlug ? [`tenant-support.${tenantSlug}`] : [],
            onSupportMessage: this.loadSupportUnreadCounts,
            onTenantDataChanged: () => window.dispatchEvent(new Event('tenant-data-changed')),
            onAccessRevoked: () => {
                void this.Logout();
            },
        });
        this.setState({
            user_id,
            shopLogo: localStorage.getItem('shop_logo') || '',
        });
        this.loadSupportUnreadCounts();
        Axios.get(API.CountLastest + user_id)
            .then((res) => this.setState({countLatest: res.data}))
            .catch((error) => console.error('Unable to load admin notifications:', error));

        Axios.get(API.GetShopName)
            .then((response) => {
                const profile = response.data?.[0];
                if (profile?.shop_name) {
                    localStorage.setItem('shop_name', profile.shop_name);
                }
                if (profile) {
                    const shopLogo = profile.shop_logo || '';
                    if (shopLogo) localStorage.setItem('shop_logo', shopLogo);
                    else localStorage.removeItem('shop_logo');
                    this.setState({shopLogo});
                }
            })
            .catch((error) => console.error('Unable to load canteen name:', error));
    }

    componentWillUnmount() {
        window.removeEventListener('shop-logo-updated', this.handleShopLogoUpdated);
        window.removeEventListener('support-unread-updated', this.loadSupportUnreadCounts);
        window.removeEventListener('focus', this.loadSupportUnreadCounts);
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        if (this.stopRealtime) this.stopRealtime();
    }

    loadSupportUnreadCounts = () => {
        Axios.get(API.SupportUnreadCount)
            .then(({data}) => {
                const platformSupportUnreadCount = Number(data?.platform_support);
                const memberChatsUnreadCount = Number(data?.member_chats);
                if (
                    !Number.isSafeInteger(platformSupportUnreadCount)
                    || platformSupportUnreadCount < 0
                    || !Number.isSafeInteger(memberChatsUnreadCount)
                    || memberChatsUnreadCount < 0
                ) {
                    throw new Error('সহায়তার অপঠিত বার্তার উত্তরটি সঠিক নয়।');
                }
                this.setState({platformSupportUnreadCount, memberChatsUnreadCount});
            })
            .catch((error) => console.error('Unable to load support unread counts:', error));
    };

    handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') this.loadSupportUnreadCounts();
    };

    handleShopLogoUpdated = (event) => {
        this.setState({shopLogo: typeof event.detail === 'string' ? event.detail : ''});
    };

    toggleSideNav = () => this.setState((state) => ({sideNav: !state.sideNav}));

    Logout = async () => {
        if (this.state.signingOut) return;
        this.setState({signingOut: true});
        try {
            try {
                await Axios.post(API.Logout);
            } catch (error) {
                console.error('Unable to revoke API session:', error);
            }
            await signOut({redirect: false});
            ['id', 'email', 'login', 'phone', 'tenant_slug'].forEach((key) => localStorage.removeItem(key));
            this.setState({authStatus: 'unauthenticated'});
        } catch (error) {
            console.error('Unable to sign out:', error);
            this.setState({signingOut: false});
        }
    };

    changeLatest = () => {
        const {user_id, countLatest} = this.state;
        if (countLatest !== '' && countLatest !== 0) {
            Axios.get(API.SetUnreadStatus + user_id)
                .then(() => Axios.get(API.CountLastest + user_id))
                .then((res) => this.setState({countLatest: res.data}))
                .catch((error) => console.error('Unable to mark notifications as read:', error));
        }
    };

    render() {
        const {
            countLatest, sideNav, authStatus, shopLogo, signingOut,
            platformSupportUnreadCount, memberChatsUnreadCount,
        } = this.state;
        const shopName = localStorage.getItem('shop_name') || 'ক্যানটিন কর্মপরিসর';
        const isAdminAuthRoute = /\/admin\/(login|email_verification|otp_verification|forget_password)\/?$/
            .test(window.location.pathname);

        if (authStatus === 'checking' && !isAdminAuthRoute) {
            return <main className="admin-auth-page" aria-busy="true" />;
        }

        if (authStatus !== 'authenticated') {
            return (
                <Fragment>
                    {isAdminAuthRoute && <main className="admin-auth-page">{this.props.children}</main>}
                    {!isAdminAuthRoute && <Navigate to="/admin/login" replace/>}
                </Fragment>
            );
        }

        return (
            <Fragment>
                <aside className={`admin-sidebar ${sideNav ? 'is-open' : ''}`} aria-label="অ্যাডমিন নেভিগেশন">
                    <div className="brand-lockup">
                        <div className="brand-mark">
                            {shopLogo ? <img src={shopLogo} alt="" className="h-8 w-8 rounded-xl object-cover"/> : 'C'}
                        </div>
                        <div className="min-w-0">
                            <div className="brand-title">Smart MosqueAI</div>
                            <div className="brand-subtitle">ব্যবস্থাপনা কর্মপরিসর</div>
                        </div>
                    </div>
                    <div className="sidebar-section-label">কর্মপরিসর</div>
                    <nav className="sidebar-nav">
                        {navigation.map(({to, label, icon, end}) => (
                            <NavLink
                                key={to}
                                to={to}
                                end={end}
                                className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                                onClick={(event) => {
                                    rememberSidebarScroll(event.currentTarget.pathname);
                                    if (label === 'বিজ্ঞপ্তি') this.changeLatest();
                                    this.setState({sideNav: false});
                                }}
                            >
                                <FontAwesomeIcon icon={icon}/>
                                <span>{label}</span>
                                {label === 'বিজ্ঞপ্তি' && Number(countLatest) > 0 && (
                                    <span className="ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-[10px] text-white">
                                        {countLatest}
                                    </span>
                                )}
                                {label === 'প্ল্যাটফর্ম সহায়তা' && platformSupportUnreadCount > 0 && (
                                    <span className="support-unread-nav-badge" aria-label={`${platformSupportUnreadCount}টি অপঠিত বার্তা`}>
                                        {platformSupportUnreadCount > 99 ? '99+' : platformSupportUnreadCount}
                                    </span>
                                )}
                                {label === 'সদস্য বার্তা' && memberChatsUnreadCount > 0 && (
                                    <span className="support-unread-nav-badge" aria-label={`${memberChatsUnreadCount}টি অপঠিত বার্তা`}>
                                        {memberChatsUnreadCount > 99 ? '99+' : memberChatsUnreadCount}
                                    </span>
                                )}
                            </NavLink>
                        ))}
                    </nav>
                    <div className="sidebar-section-label">অ্যাকাউন্ট</div>
                    <nav className="sidebar-nav">
                        <NavLink
                            to="/admin/changePassword"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                this.setState({sideNav: false});
                            }}
                        >
                            <FontAwesomeIcon icon={faKey}/><span>পাসওয়ার্ড পরিবর্তন</span>
                        </NavLink>
                        <NavLink
                            to="/admin/settings"
                            className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}
                            onClick={(event) => {
                                rememberSidebarScroll(event.currentTarget.pathname);
                                this.setState({sideNav: false});
                            }}
                        >
                            <FontAwesomeIcon icon={faGear}/><span>সেটিংস</span>
                        </NavLink>
                    </nav>
                    <div className="sidebar-footer">
                        <div className="truncate font-semibold text-slate-200">{shopName}</div>
                        <div className="mt-1">অ্যাডমিন কর্মপরিসর</div>
                    </div>
                </aside>
                <button
                    type="button"
                    className={`admin-sidebar-backdrop ${sideNav ? 'is-open' : ''}`}
                    onClick={this.toggleSideNav}
                    aria-label="নেভিগেশন বন্ধ করুন"
                />
                <header className="admin-topbar">
                    <button
                        type="button"
                        className="admin-sidebar-toggle"
                        onClick={this.toggleSideNav}
                        aria-label="অ্যাডমিন নেভিগেশন খুলুন"
                    >
                        <FontAwesomeIcon icon={faBars}/>
                    </button>
                    <div className="min-w-0">
                        <div className="topbar-shop">{this.props.title || 'অ্যাডমিন কর্মপরিসর'}</div>
                        <div className="topbar-caption truncate">{shopName}</div>
                    </div>
                    <div className="admin-topbar-actions ml-auto flex items-center gap-2">
                        <BrowserPushToggle panel="admin" />
                        <span className="hidden rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 sm:inline-flex">
                            অ্যাডমিন
                        </span>
                    </div>
                    <button
                        type="button"
                        className="platform-signout admin-topbar-signout disabled:opacity-60"
                        onClick={this.Logout}
                        disabled={signingOut}
                        aria-label={signingOut ? 'সাইন আউট হচ্ছে' : 'সাইন আউট'}
                    >
                        <FontAwesomeIcon icon={faPowerOff} aria-hidden="true"/>
                        <span className="topbar-signout-label">{signingOut ? 'সাইন আউট হচ্ছে…' : 'সাইন আউট'}</span>
                    </button>
                </header>
                <main className="admin-app-main">{this.props.children}</main>
                <AssistantWidget panel="tenant-admin"/>
            </Fragment>
        );
    }
}

export default SideBar;

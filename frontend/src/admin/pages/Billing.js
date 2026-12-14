import React, {Component, Fragment} from 'react';
import Axios from 'axios';
import SideBar from '../components/SideBar';
import API from '../api/api';
import PaymentResultCard from '../../components/PaymentResultCard';
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import {getCurrentMonthDateRange} from '../../utils/dateRange';

function getPaymentResultNotice(result, payment, subscription) {
    const paymentStatus = String(payment?.status || '').toLowerCase();

    if (result === 'completed' || result === 'already_completed') {
        if (paymentStatus === 'complete' && subscription?.status === 'active') {
            return {
                status: 'success',
                title: 'ধন্যবাদ! আপনার সাবস্ক্রিপশন সক্রিয়',
                message: 'পেমেন্ট সফল হয়েছে এবং আপনার মসজিদের সাবস্ক্রিপশন ব্যবহার করা যাবে।',
            };
        }
        if (paymentStatus === 'pending') {
            return {
                status: 'pending',
                title: 'আপনার পেমেন্ট যাচাই করা হচ্ছে',
                message: 'আপনার সাবস্ক্রিপশন এখনও সক্রিয় হয়নি। চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে সহায়তার সঙ্গে যোগাযোগ করুন।',
            };
        }
        return {
            status: 'error',
            title: 'এই পেমেন্ট নিশ্চিত করা যায়নি',
            message: 'পেমেন্টের ইতিহাস দেখুন অথবা আবার চেষ্টা করার আগে সহায়তার সঙ্গে যোগাযোগ করুন।',
        };
    }

    if (result === 'failed' && paymentStatus === 'failed') {
        return {
            status: 'failed',
            title: 'পেমেন্ট সম্পন্ন হয়নি',
            message: 'আপনার সাবস্ক্রিপশন পরিবর্তন হয়নি। বিলিং-এ ফিরে আবার চেষ্টা করুন।',
        };
    }
    if (result === 'canceled' && paymentStatus === 'canceled') {
        return {
            status: 'canceled',
            title: 'পেমেন্ট বাতিল হয়েছে',
            message: 'সাবস্ক্রিপশন পরিবর্তন হয়নি। বর্তমান প্যাকেজটি অপরিবর্তিত রয়েছে।',
        };
    }
    if (result === 'validation_failed' || paymentStatus === 'pending') {
        return {
            status: 'pending',
            title: 'আপনার পেমেন্ট পরীক্ষা করা হচ্ছে',
            message: 'SSLCommerz এখনও পেমেন্টের ফলাফল যাচাই করেনি। সাবস্ক্রিপশন অপরিবর্তিত; চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে সহায়তার সঙ্গে যোগাযোগ করুন।',
        };
    }
    if (result) {
        return {
            status: 'error',
            title: 'এই পেমেন্ট নিশ্চিত করা যায়নি',
            message: 'পেমেন্টের ইতিহাস দেখুন অথবা আরেকটি পেমেন্ট শুরু করার আগে সহায়তার সঙ্গে যোগাযোগ করুন।',
        };
    }

    return null;
}

class Billing extends Component {
    state = {
        plans: [],
        subscription: null,
        payments: [],
        pending: false,
        error: '',
        resultNotice: null,
        resultLoading: false,
        ...getCurrentMonthDateRange(),
    };

    componentDidMount() {
        const result = new URLSearchParams(window.location.search).get('subscription');
        if (result) {
            this.setState({resultLoading: true});
            const url = new URL(window.location.href);
            url.searchParams.delete('subscription');
            window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
        }
        this.loadBilling(result);
    }

    loadBilling = async (result = null) => {
        try {
            const [plansResponse, subscriptionResponse] = await Promise.all([
            Axios.get(API.GetSubscriptionPlans),
            Axios.get(API.GetTenantSubscription, {params: {
                from_date: this.state.from_date,
                to_date: this.state.to_date,
            }}),
            ]);
            const subscription = subscriptionResponse.data?.subscription || null;
            const payments = subscriptionResponse.data?.payments || [];
            this.setState({
                plans: plansResponse.data || [],
                subscription,
                payments,
                resultNotice: getPaymentResultNotice(result, payments[0], subscription),
                resultLoading: false,
            });
        } catch (error) {
            this.setState({
                error: error?.response?.data?.message || 'সাবস্ক্রিপশনের তথ্য লোড করা যায়নি।',
                resultLoading: false,
                resultNotice: result ? {
                    status: 'error',
                    title: 'আপনার পেমেন্টের অবস্থা লোড করা যায়নি',
                    message: 'বিলিং তথ্য সাময়িকভাবে পাওয়া যাচ্ছে না। চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে সহায়তার সঙ্গে যোগাযোগ করুন।',
                } : null,
            });
        }
    };

    checkout = async (planId) => {
        this.setState({pending: true, error: ''});
        try {
            const response = await Axios.post(API.CheckoutSubscription, {plan_id: planId});
            if (response.data?.gateway_url) {
                window.location.assign(response.data.gateway_url);
                return;
            }
            throw new Error('SSLCommerz থেকে পেমেন্টের লিংক পাওয়া যায়নি।');
        } catch (error) {
            this.setState({
                error: error?.response?.data?.message || error.message || 'পেমেন্ট প্রক্রিয়া শুরু করা যায়নি।',
                pending: false,
            });
        }
    };

    render() {
        const {plans, subscription, payments, pending, error, resultNotice, resultLoading, from_date, to_date} = this.state;
        if (resultLoading) {
            return (
                <SideBar title="পেমেন্টের অবস্থা">
                    <PaymentResultCard
                        status="pending"
                        title="আপনার পেমেন্ট পরীক্ষা করা হচ্ছে"
                        message="সাবস্ক্রিপশনের অবস্থা যাচাই করা হচ্ছে। অপেক্ষা করুন।"
                    />
                </SideBar>
            );
        }
        if (resultNotice) {
            return (
                <SideBar title="পেমেন্টের অবস্থা">
                    <PaymentResultCard
                        {...resultNotice}
                        actionLabel="বিলিং-এ ফিরুন"
                        onAction={() => this.setState({resultNotice: null, error: ''})}
                    />
                </SideBar>
            );
        }

        const subscriptionStatus = subscription?.status || 'unconfigured';
        const subscriptionEnd = subscriptionStatus === 'trialing'
            ? subscription?.trial_ends_at || subscription?.current_period_end
            : subscription?.current_period_end;
        const subscriptionEndTime = subscriptionEnd ? new Date(subscriptionEnd).getTime() : Number.NaN;
        const subscriptionIsRunning = ['active', 'trialing', 'canceled'].includes(subscriptionStatus)
            && (!Number.isFinite(subscriptionEndTime) || subscriptionEndTime > Date.now());
        const periodEnd = subscriptionEnd
            ? new Date(subscriptionEnd).toLocaleDateString()
            : 'নির্ধারিত হয়নি';
        const paymentColumns = [
            {name: 'লেনদেন', selector: row => row.transaction_id, sortable: true},
            {name: 'পরিমাণ', selector: row => `${row.currency} ${Number(row.amount).toLocaleString()}`, sortable: true},
            {name: 'অবস্থা', selector: row => row.status, sortable: true},
            {name: 'তারিখ', selector: row => new Date(row.created_at).toLocaleString(), sortable: true},
        ];

        return (
            <SideBar title="সাবস্ক্রিপশন ও বিলিং">
                <div className="container-fluid animated zoomIn">
                    <h4 className="text-success text-center p-2 my-2">সাবস্ক্রিপশন ও বিলিং</h4>
                    {error && <div className="alert alert-danger">{error}</div>}
                    <div className="card mb-4">
                        <div className="card-body">
                            <h5 className="card-title">বর্তমান সাবস্ক্রিপশন</h5>
                            <p className="mb-1"><b>অবস্থা:</b> {subscriptionStatus}</p>
                            <p className="mb-1"><b>প্যাকেজ:</b> {subscription?.plan?.name || 'কোনোটি নয়'}</p>
                            <p className="mb-0"><b>বর্তমান মেয়াদ শেষ:</b> {periodEnd}</p>
                        </div>
                    </div>
                    <div className="row">
                        {plans.map((plan) => (
                            <div className="col-lg-4 col-md-6 mb-3" key={plan.id}>
                                <div className="card h-100">
                                    <div className="card-body">
                                        <h5 className="card-title">{plan.name}</h5>
                                        <h3>{plan.currency} {Number(plan.price).toLocaleString()}</h3>
                                        <p className="text-muted">
                                            {plan.interval} · {plan.trial_days} দিনের ট্রায়াল
                                        </p>
                                        <button
                                            type="button"
                                            className="btn btn-success"
                                            disabled={pending || subscriptionIsRunning}
                                            onClick={() => this.checkout(plan.id)}
                                        >
                                            {pending
                                                ? 'পেমেন্ট শুরু হচ্ছে…'
                                                : subscriptionIsRunning
                                                    ? 'বর্তমান প্যাকেজ সক্রিয়'
                                                    : 'প্যাকেজ নির্বাচন করুন'}
                                        </button>
                                        {subscriptionIsRunning && (
                                            <p className="text-muted mt-2 mb-0">
                                                বর্তমান প্যাকেজের মেয়াদ শেষ হলে আবার পেমেন্ট করতে পারবেন।
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="card mt-3">
                        <div className="card-body">
                            <h5 className="card-title">পেমেন্টের ইতিহাস</h5>
                            <div className="report-date-filters mb-3">
                                <label>শুরু <input type="date" value={from_date} onChange={(event) => this.setState({from_date: event.target.value}, () => this.loadBilling())} className="form-control form-control-sm"/></label>
                                <label>শেষ <input type="date" value={to_date} onChange={(event) => this.setState({to_date: event.target.value}, () => this.loadBilling())} className="form-control form-control-sm"/></label>
                                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => this.setState({...getCurrentMonthDateRange()}, () => this.loadBilling())}>তারিখ রিসেট করুন</button>
                            </div>
                            {payments.length === 0 ? (
                                <p className="text-muted mb-0">এখনও কোনো সাবস্ক্রিপশন পেমেন্ট নেই।</p>
                            ) : (
                                <ResponsiveDataTable
                                    columns={paymentColumns}
                                    data={payments}
                                    keyField="id"
                                    paginationPerPage={5}
                                />
                            )}
                        </div>
                    </div>
                </div>
            </SideBar>
        );
    }
}

export default Billing;

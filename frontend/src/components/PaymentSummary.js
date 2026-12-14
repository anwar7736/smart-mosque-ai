import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from './ResponsiveDataTable';
import Axios from 'axios';
import API from '../api/API';
import cogoToast from '../utils/cogoToast';
import PaymentResultCard from './PaymentResultCard';
import {getCurrentMonthDateRange} from '../utils/dateRange';
class PaymentSummary extends React.Component{
        state={
            dataTable : [],
            allDataTable: [],
            token_no   : '',
            ...getCurrentMonthDateRange(),
            callbackStatus: '',
            loadError: '',
            paymentHistoryLoading: false,
        }

        componentDidMount=()=>{
         const token_no = localStorage.getItem('token_no');
             const callbackStatus = new URLSearchParams(window.location.search).get('payment') || '';
             this.setState({
                 token_no,
                 callbackStatus,
                 loadError: '',
                 paymentHistoryLoading: Boolean(callbackStatus),
             }, this.filterByDate);
             if (callbackStatus) {
                 const url = new URL(window.location.href);
                 url.searchParams.delete('payment');
                 window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
             }

     }

       resetForm=()=>{
            this.setState({...getCurrentMonthDateRange()}, this.filterByDate);
        }
     
      handleDateChange=(field, value)=>{
           this.setState({[field]: value}, ()=>{
               const {from_date, to_date} = this.state;
               if (!from_date || !to_date) {
                   this.setState({loadError: 'Choose both dates to filter payment history.'});
                   return;
               }
               this.filterByDate();
           });
        }

      filterByDate=()=>{
           const {token_no, from_date, to_date} = this.state;
           if (from_date > to_date) {
               this.setState({loadError: 'শুরুর তারিখ শেষ তারিখের পরে হতে পারে না।'});
               return;
           }
           this.setState({loadError: ''});
                let myData = new FormData();
                myData.append('token_no', token_no);
                myData.append('from_date', from_date);
                myData.append('to_date', to_date);

              Axios.post(API.PaymentDetailsFilterByDate, myData)
             .then(response=>{
                  this.setState({dataTable : response.data, paymentHistoryLoading: false});
             })
             .catch(error=>{
                 this.setState({paymentHistoryLoading: false, loadError: 'পেমেন্টের ইতিহাস লোড করা যায়নি।'});
                cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
             })
         } 

       getPaymentNotice=()=>{
            const {callbackStatus, dataTable, paymentHistoryLoading, loadError} = this.state;
            if (!callbackStatus) return null;
            if (paymentHistoryLoading) {
                return {
                    status: 'pending',
                    title: 'Checking your payment',
                    message: 'মসজিদের সঙ্গে পেমেন্টটি নিশ্চিত করা হচ্ছে। অপেক্ষা করুন।',
                };
            }
            if (loadError) {
                return {
                    status: 'error',
                    title: 'পেমেন্টের অবস্থা লোড করা যায়নি',
                    message: 'পেমেন্টের ইতিহাস সাময়িকভাবে পাওয়া যাচ্ছে না। চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।',
                };
            }
            const latestStatus = String(dataTable[0]?.status || '').toLowerCase();

            if (callbackStatus === 'completed' || callbackStatus === 'already_completed') {
                if (['processing', 'complete', 'completed', 'paid'].includes(latestStatus)) {
                    return {
                        status: 'success',
                        title: 'ধন্যবাদ! পেমেন্ট সফল হয়েছে',
                        message: 'পেমেন্টটি আপনার হিসাবভুক্তিতে যোগ করা হয়েছে। পেমেন্টের ইতিহাসে এটি দেখতে পারবেন।',
                    };
                }
                if (latestStatus === 'pending') {
                    return {
                        status: 'pending',
                        title: 'আপনার পেমেন্ট এখনও যাচাই করা হচ্ছে',
                        message: 'কিছুক্ষণের মধ্যে হিসাব দেখুন। চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।',
                    };
                }
                return {
                    status: 'error',
                    title: 'এই পেমেন্ট নিশ্চিত করা যায়নি',
                    message: 'হিসাব দেখুন অথবা আরেকটি পেমেন্ট করার আগে মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।',
                };
            }
            if (callbackStatus === 'failed' && latestStatus === 'failed') {
                return {
                    status: 'failed',
                    title: 'Payment was not completed',
                    message: 'No payment was added to your statement. You can try again when you are ready.',
                    retryHref: '/make_payment',
                };
            }
            if (callbackStatus === 'canceled' && latestStatus === 'canceled') {
                return {
                    status: 'canceled',
                    title: 'Payment canceled',
                    message: 'No payment was added to your statement. You can start a new payment whenever you are ready.',
                    retryHref: '/make_payment',
                };
            }
            if (callbackStatus === 'validation_failed' || latestStatus === 'pending') {
                return {
                    status: 'pending',
                    title: 'We are checking your payment',
                    message: 'SSLCommerz এখনও পেমেন্টের ফলাফল নিশ্চিত করেনি। চার্জ হওয়া থাকলে আবার চেষ্টা করার আগে মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।',
                };
            }
            return {
                status: 'error',
                title: 'এই পেমেন্ট নিশ্চিত করা যায়নি',
                message: 'আরেকটি পেমেন্ট করার আগে মসজিদ প্রশাসকের সঙ্গে যোগাযোগ করুন।',
            };
        }

 render(){
    const {from_date, to_date, loadError, callbackStatus} = this.state;
    const paymentNotice = this.getPaymentNotice();
    if (callbackStatus && paymentNotice) {
        return (
            <PaymentResultCard
                {...paymentNotice}
                actionLabel="View payment history"
                onAction={() => this.setState({callbackStatus: ''})}
            />
        );
    }

     const payments = [
            {
                name: 'Payment Date',
                selector: 'payment_date',
                sortable: true,

            },  
            {
                name: 'Payment Time',
                selector: 'payment_time',
                sortable: true,

            }, 
            {
                name: 'Token No',
                selector: 'token_no',
                sortable: false,
            },
            {
                name: 'Name',
                selector: 'name',
                sortable: true,

            },
            {
                name: 'Phone',
                selector: 'phone',
                sortable: true,

            },
            {
                name: 'Amount',
                selector: 'amount',
                sortable: true,
            },
            {
                name: 'TrxID',
                selector: 'transaction_id',
                sortable: true,
            }, 
            {
                name: 'Status',
                selector: 'status',
                sortable: true,
            }, 
        ];

 	return(
 		<Fragment>
              {loadError && <div className="alert alert-danger mx-3" role="alert">{loadError}</div>}
 			  <div className="container-fluid animated zoomIn transaction-preview">
                    <h3 className="heading-title text-danger text-center m-3">সব পেমেন্টের বিবরণ</h3><hr/>
                    <div className="report-date-filters">
                        <label>From <input value={from_date} onChange={(e)=> this.handleDateChange('from_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <label>To <input value={to_date} onChange={(e)=> this.handleDateChange('to_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <button onClick={this.resetForm} className="btn btn-sm btn-outline-secondary">তারিখ মুছুন</button>
                    </div>
                </div>
                <hr/>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={payments}
                        data={this.state.dataTable}
                    />
                <br/>
                <br/>
                <br/>

 		</Fragment>
 		)
 }
}
export default PaymentSummary;
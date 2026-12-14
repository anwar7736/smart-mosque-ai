import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import Axios from 'axios';
import API from './../api/api';
import cogoToast from '../../utils/cogoToast';
import {Navigate} from 'react-router-dom';
import SideBar from '../components/SideBar';
import MemberTokenSelect from '../../components/MemberTokenSelect';
import Select2Field from '../../components/Select2Field';
import confirmAction from '../../utils/confirmAction';
import {getFieldErrors, getFormError} from '../../utils/formValidation';
import {getCurrentMonthDateRange} from '../../utils/dateRange';

const PAYMENT_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const PAYMENT_STATUSES = [
    {value: 'Complete', label: 'সম্পন্ন'},
    {value: 'Processing', label: 'প্রক্রিয়াধীন'},
    {value: 'Pending', label: 'অপেক্ষমাণ'},
    {value: 'Failed', label: 'ব্যর্থ'},
    {value: 'Canceled', label: 'বাতিল'},
    {value: 'Completed', label: 'সম্পন্ন (পুরনো)'},
];

function getPaymentPeriod(year, month) {
    const monthIndex = PAYMENT_MONTHS.indexOf(month);
    if (monthIndex < 0 || !year) return '';
    return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}`;
}

class Payment extends React.Component{
        state={
            dataTable : [],
            allDataTable: [],
            members: [],
            memberLoadError: '',
            token_no   : '',
            ...getCurrentMonthDateRange(),
            show : false,
            editID : '',
            token_no : '',
            payment_period : '',
            payment_status : '',
            amount : '',
            redirectStatus : false,
            modalTitle : 'নতুন পেমেন্ট করুন',
            btnText : 'সংরক্ষণ',
            redirectStatus : false,
            errors : {},
            formError : '',
            filterError : '',
        }

        componentDidMount=()=>{
            let user = localStorage.getItem('login');
            if(user==null)
            {
                this.setState({redirectStatus: true});
            }
            this.loadMembers();
             this.filterByDate();
     }

       loadMembers=()=>{
            Axios.get(API.AllMembers)
               .then(({data})=>{
                   if (!Array.isArray(data)) {
                       this.setState({members: [], memberLoadError: 'ক্যানটিনের সদস্য লোড করা যায়নি।'});
                       return;
                   }
                   const members = data.filter(member => member.role === 'user');
                   this.setState({
                       members,
                       memberLoadError: members.length ? '' : 'এই ক্যানটিনে কোনো সদস্য পাওয়া যায়নি।',
                   });
               })
               .catch(error=>{
                   this.setState({
                       members: [],
                       memberLoadError: getFormError(error, 'মসজিদের সদস্যদের তালিকা লোড করা যায়নি।'),
                   });
               });
        }

       resetForm=()=>{
            this.setState({...getCurrentMonthDateRange(), filterError: ''}, this.filterByDate);
        }

        clearForm=()=>{
                this.setState({token_no : '', editID : '', payment_period : '', payment_status : '', amount : '', errors: {}, formError: ''});
            this.componentDidMount();
        }
     
      filterByDate=()=>{
       const {from_date, to_date} = this.state;

       if (!from_date || !to_date) {
           this.setState({filterError: 'পেমেন্ট ফিল্টার করতে দুটি তারিখ নির্বাচন করুন।'});
           return;
       }
       if (from_date > to_date) {
           this.setState({filterError: 'শুরুর তারিখ শেষ তারিখের পরে হতে পারে না।'});
           return;
       }
       this.setState({filterError: ''});
       let myData = new FormData();
       myData.append('from_date', from_date);
       myData.append('to_date', to_date);

       Axios.post(API.GetAllPaymentByDate, myData)
         .then(response=>{
             this.setState({dataTable : response.data});
         })
         .catch(error=>{
            this.setState({filterError: getFormError(error)});
         });
     } 

     handleFilterDateChange=(field, value)=>{
         this.setState({[field]: value, filterError: ''}, this.filterByDate);
     }

    handleClose=()=>{
        this.setState({show:false});
        this.clearForm();
    }

    handleOpen=()=>{
        this.clearForm();
        this.setState({
            show:true,
            modalTitle: 'নতুন পেমেন্ট করুন',
            btnText: 'সংরক্ষণ',
        });
    }

    deleteIconOnClick=(id)=>{
                 Axios.delete(API.DeletePayment + id)
                 .then(response=>{
                    if(response.status == 200 && response.data == 1)
                    {
                             this.componentDidMount();
                             cogoToast.success('পেমেন্ট মুছে ফেলা হয়েছে');
                    }
                    else{
                         cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
                    }
                     
                 })
                 .catch(error=>{
                     cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
                 })
    }

    editIconOnClick=(id)=>{
       this.handleOpen();
       this.setState({editID:id, modalTitle : 'পেমেন্ট সম্পাদনা', btnText : 'হালনাগাদ'})
       Axios.get(API.GetPaymentById + id)
                 .then(response=>{
                         this.setState({
                            token_no: response.data.token_no,
                            payment_period: getPaymentPeriod(response.data.year, response.data.month),
                            payment_status: response.data.status,
                            amount: response.data.amount,
                        })
                 })
                 .catch(error=>{
                    
                 })

    }

    onSubmitHandler=()=>{
        const {token_no, editID, payment_period, payment_status, amount} = this.state;
        const errors = {};
        if (!token_no.trim()) errors.token_no = 'টোকেন নম্বর লিখুন।';
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(payment_period)) errors.payment_period = 'সঠিক পেমেন্ট মাস নির্বাচন করুন।';
        if (!payment_status) errors.payment_status = 'পেমেন্টের অবস্থা নির্বাচন করুন।';
        if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) errors.amount = 'শূন্যের বেশি পরিমাণ লিখুন।';
        this.setState({errors, formError: ''});
        if (Object.keys(errors).length) return;

        const [selected_year, monthNumber] = payment_period.split('-');
        const selected_month = PAYMENT_MONTHS[Number(monthNumber) - 1];
        this.setState({btnText: editID ? 'হালনাগাদ হচ্ছে...' : 'সংরক্ষণ হচ্ছে...'});
        let formData = new FormData;
        formData.append("token_no", token_no);
        formData.append("year", selected_year);
        formData.append("month", selected_month);
        formData.append("status", payment_status);
        formData.append("amount", amount);

        if(editID == "")
        {
            Axios.post(API.AddPayment, formData)
            .then(response=>{
                if(response.status == 200 && response.data == 1)
                {
                    this.clearForm();
                    this.handleClose();
                    cogoToast.success('নতুন পেমেন্ট সফলভাবে সংরক্ষণ হয়েছে');
                }

                else{
                    this.setState({btnText: 'সংরক্ষণ', formError: 'পেমেন্ট সংরক্ষণ করা যায়নি।'});
                }
            })
            .catch(error=>{
                const fieldErrors = getFieldErrors(error, {year: 'payment_period', month: 'payment_period', status: 'payment_status'});
                this.setState({
                    btnText: 'সংরক্ষণ',
                    errors: fieldErrors,
                    formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                });
            })
        }

        else {
             formData.append("payment_id", editID);
             Axios.post(API.EditPayment, formData)
                .then(response=>{
                    if(response.status == 200 && response.data == 1)
                    {
                        this.clearForm();
                        this.handleClose();
                        cogoToast.success('পেমেন্ট সফলভাবে হালনাগাদ হয়েছে');
                    }

                    else{
                        this.setState({btnText: 'হালনাগাদ', formError: 'পেমেন্ট হালনাগাদ করা যায়নি।'});
                    }
                })
                .catch(error=>{
                    const fieldErrors = getFieldErrors(error, {year: 'payment_period', month: 'payment_period', status: 'payment_status'});
                    this.setState({
                        btnText: 'হালনাগাদ',
                        errors: fieldErrors,
                        formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                    });
                });
        }   
    }

    RedirectToLogin=()=>{
        if(this.state.redirectStatus===true)
        {
            return(
                <Navigate to="/admin/login" />
            )
        }
    }

 render(){
    const {from_date, to_date, show, token_no , btnText, amount, payment_period, payment_status} = this.state;

     const payments = [
            {
                name: 'পেমেন্টের তারিখ',
                selector: 'payment_date',
                sortable: true,

            },  
            {
                name: 'পেমেন্টের সময়',
                selector: 'payment_time',
                sortable: true,

            }, 
            {
                name: 'টোকেন নম্বর',
                selector: 'token_no',
                sortable: false,
            },
            {
                name: 'নাম',
                selector: 'name',
                sortable: true,

            },
            {
                name: 'ফোন',
                selector: 'phone',
                sortable: true,

            },
            {
                name: 'পরিমাণ',
                selector: 'amount',
                sortable: true,
            },
            {
                name: 'TrxID',
                selector: 'transaction_id',
                sortable: true,
            }, 
            {
                name: 'অবস্থা',
                selector: 'status',
                sortable: true,
            }, 
            {
                name: 'কার্যক্রম',
                selector: 'id',
                sortable: false,
                width: '104px',
                minWidth: '104px',
                cell: row => (
                    <div className="table-action-group">
                        <button type="button" onClick={this.editIconOnClick.bind(this,row.id)} className="table-action-button table-action-success" title="পেমেন্ট সম্পাদনা" aria-label="পেমেন্ট সম্পাদনা">
                            <i className="fa fa-edit"/>
                        </button>
                        <button type="button" onClick={async()=>{
                            if(await confirmAction({title: 'এই পেমেন্ট মুছবেন?', text: 'এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।', confirmButtonText: 'পেমেন্ট মুছুন'})) {
                                this.deleteIconOnClick(row.id);
                            }
                        }} className="table-action-button table-action-danger" title="পেমেন্ট মুছুন" aria-label="পেমেন্ট মুছুন">
                            <i className="fa fa-trash-alt"/>
                        </button>
                    </div>
                )
            },
        ];

 	return(
 		<Fragment>
            <SideBar title="পেমেন্ট করুন">
 			  <div className="container-fluid animated zoomIn transaction-preview">
                   <button onClick={this.handleOpen} className="btn btn-info mb-3">নতুন পেমেন্ট যোগ করুন</button>
                    <h3 className="heading-title text-danger text-center m-3">সকল পেমেন্টের বিবরণ</h3><hr/>
                    <div className="report-date-filters">
                        <label>শুরু <input value={from_date} onChange={(e)=> this.handleFilterDateChange('from_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <label>শেষ <input value={to_date} onChange={(e)=> this.handleFilterDateChange('to_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <button onClick={this.resetForm} className="btn btn-sm btn-outline-secondary">তারিখ রিসেট করুন</button>
                        {this.state.filterError && <p className="field-error w-100" role="alert">{this.state.filterError}</p>}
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
            </SideBar>
            <Modal id="payment-form-modal" centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">{this.state.modalTitle}</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label" htmlFor="admin-payment-member"><b>সদস্য</b></label>
                        <MemberTokenSelect
                            id="admin-payment-member"
                            value={String(token_no || '')}
                            members={this.state.members}
                            onChange={(value)=> this.setState({
                                token_no: value,
                                errors: {...this.state.errors, token_no: ''},
                                formError: '',
                            })}
                            dropdownParent="#payment-form-modal .modal-content"
                            ariaLabel="নাম বা টোকেন দিয়ে সদস্য খুঁজুন"
                        />
                        {this.state.errors.token_no && <p className="field-error" role="alert">{this.state.errors.token_no}</p>}
                        {this.state.memberLoadError && <p className="field-error" role="alert">{this.state.memberLoadError}</p>}
                        <label className="form-label" htmlFor="payment-period"><b>পেমেন্টের মাস</b></label>
                            <input
                                id="payment-period"
                                type="month"
                                value={payment_period}
                                onChange={(event)=> this.setState({
                                    payment_period: event.target.value,
                                    errors: {...this.state.errors, payment_period: ''},
                                    formError: '',
                                })}
                                aria-label="পেমেন্টের মাস ও বছর"
                                aria-invalid={Boolean(this.state.errors.payment_period)}
                                className={`form-control form-control-sm ${this.state.errors.payment_period ? 'is-invalid' : ''}`}
                            />
                            {this.state.errors.payment_period && <p className="field-error" role="alert">{this.state.errors.payment_period}</p>}
                            <label className="form-label"><b>পেমেন্টের অবস্থা</b></label> <Select2Field dropdownParent="#payment-form-modal .modal-content" value={payment_status} onChange={(value)=> this.setState({payment_status : value, errors: {...this.state.errors, payment_status: ''}, formError: ''})} ariaLabel="পেমেন্টের অবস্থা">
                                <option value="" disabled>পেমেন্টের অবস্থা নির্বাচন করুন</option>
                                {PAYMENT_STATUSES.map(({value, label}) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </Select2Field>
                            {this.state.errors.payment_status && <p className="field-error" role="alert">{this.state.errors.payment_status}</p>}
                             <label className="form-label"><b>পরিশোধের পরিমাণ</b></label>
                        <input value={amount} aria-invalid={Boolean(this.state.errors.amount)} onChange={(e)=> {this.setState({amount:e.target.value, errors: {...this.state.errors, amount: ''}, formError: ''})}} className={`form-control form-control-sm ${this.state.errors.amount ? 'is-invalid' : ''}`} type="number" min="0" step="0.01"/>
                        {this.state.errors.amount && <p className="field-error" role="alert">{this.state.errors.amount}</p>}
                        {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleClose}>
                            Close
                        </Button>
                        <button  className="btn btn-sm btn-success"  onClick={this.onSubmitHandler}>
                            {btnText}
                        </button>
                    </Modal.Footer>
                </Modal>
          {this.RedirectToLogin()}
 		</Fragment>
 		)
 }
}
export default Payment;
import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from './ResponsiveDataTable';
import MealQuantityStepper from './MealQuantityStepper';
import Axios from 'axios';
import API from '../api/API';
import confirmAction from '../utils/confirmAction';
import {Navigate} from 'react-router-dom';
import cogoToast from '../utils/cogoToast';
import {getFieldErrors, getFormError} from '../utils/formValidation';
import {getCurrentMonthDateRange} from '../utils/dateRange';
import printMealInvoice from '../utils/printMealInvoice';
import MealOrderInvoice from './MealOrderInvoice';

function getNextMealDate() {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

class UserList extends React.Component{
        state={
            dataTable : [],
            meal_given_date: getNextMealDate(),
            ...getCurrentMonthDateRange(),
            filterError: '',
            lunch : '1',
            dinner : '1',
            notes : '',
            show:false,
            deleteID:"",
            editID:"",
            loadingOrder: false,
            lunchEditable: false,
            dinnerEditable: false,
            detailsEditable: false,
            undoOrderId: "",
            user_id : "",
            token_no : "",
            delivery_charge: '0',
            existingOrderIsParcel: false,
            defaultDeliveryCharge: null,
            deliveryConfigError: '',
            modalTitle : 'অর্ডার করুন',
            btnText : 'Save Order',
            undoBtn : 'd-none',
            yes : false,
            no  : true,
            errors : {},
            formError : '',
            saving : false,
            invoiceMember: null,
            invoiceBusiness: null,
            invoicePreview: null,
            invoice: null,
            isPrintingInvoice: false,

        }
    componentDidMount(){
         const user_id = localStorage.getItem('id');
         const token_no = localStorage.getItem('token_no');
         const name = localStorage.getItem('name');
         const invoiceMember = {
             name: name || '',
             phone: localStorage.getItem('phone') || '',
             address: localStorage.getItem('address') || '',
             token_no: token_no || '',
         };
         window.addEventListener('tenant-data-changed', this.handleTenantDataChanged);
         window.addEventListener('afterprint', this.handleAfterPrint);
         this.setState({user_id : user_id, token_no : token_no, name: name}, () => {
             this.loadOrdersByDateRange();
         });
         this.setState({invoiceMember});
         Axios.get(API.GetInvoiceBusinessProfile)
             .then(({data}) => this.setState({invoiceBusiness: data}))
             .catch(error => {
                 console.error('Unable to load invoice business details:', error);
                 cogoToast.error('চালানের জন্য প্রতিষ্ঠানের তথ্য লোড করা যায়নি।');
             });
         Axios.get(API.GetUserInvoiceProfile)
             .then(({data}) => this.setState(current => ({
                 invoiceMember: {
                     ...current.invoiceMember,
                     name: data.name || current.invoiceMember?.name || '',
                     phone: data.phone || current.invoiceMember?.phone || '',
                     address: data.address || current.invoiceMember?.address || '',
                     token_no: data.token_no || current.invoiceMember?.token_no || '',
                 },
             })))
             .catch(error => console.error('Unable to load member invoice details:', error));
         this.loadDeliveryConfig();
     }

    componentWillUnmount(){
        window.removeEventListener('tenant-data-changed', this.handleTenantDataChanged);
        window.removeEventListener('afterprint', this.handleAfterPrint);
        document.body.classList.remove('printing-day-meal-invoice');
        clearTimeout(this.undoTimer);
    }

    handleAfterPrint=()=>{
        document.body.classList.remove('printing-day-meal-invoice');
        this.setState({invoice: null, isPrintingInvoice: false});
    }

    previewInvoice=(order)=>{
        this.setState({invoicePreview: order});
    }

    closeInvoicePreview=()=>{
        this.setState({invoicePreview: null});
    }

    printInvoice=(order)=>{
        this.setState({invoice: order, isPrintingInvoice: true}, ()=>{
            printMealInvoice();
        });
    }

    handleTenantDataChanged=()=>{
        const {user_id, token_no} = this.state;
        if (!user_id || !token_no) return;
        this.loadOrdersByDateRange();
    }

    loadDeliveryConfig=()=>{
        Axios.get(API.GetDeliveryConfig)
            .then(({data})=>{
                const charge = Number(data.default_charge);
                if (!Number.isInteger(charge) || charge < 0) {
                    this.setState({deliveryConfigError: 'ডেলিভারি চার্জের সেটিংস সঠিক নয়।'});
                    return;
                }
                this.setState({defaultDeliveryCharge: charge, deliveryConfigError: ''});
            })
            .catch(error=>{
                this.setState({
                    deliveryConfigError: getFormError(error, 'ডেলিভারি চার্জ লোড করা যায়নি।'),
                });
            });
    }

    loadOrdersByDateRange=()=>{
         const {user_id, token_no, from_date, to_date} = this.state;
         if (!user_id || !token_no || !from_date || !to_date) return;
         if (from_date > to_date) {
             this.setState({filterError: 'শুরুর তারিখ শেষ তারিখের পরে হতে পারে না।'});
             return;
         }

         this.setState({filterError: ''});
         Axios.get(API.GetTodayOrderInfo + "/" + user_id + "/" + token_no, {
             params: {from_date, to_date, include_cancelled: 1},
         })
             .then(response=>{
                 if (this.state.from_date === from_date && this.state.to_date === to_date) {
                     this.setState({dataTable: response.data});
                 }
             })
             .catch(error=>{
                 if (this.state.from_date === from_date && this.state.to_date === to_date) {
                     this.setState({filterError: getFormError(error, 'খাবারের অর্ডার লোড করা যায়নি।')});
                 }
             });
     }

    handleOrderDateFilterChange=(field, value)=>{
        this.setState({[field]: value}, this.loadOrdersByDateRange);
    }

    resetOrderDateFilter=()=>{
        this.setState({...getCurrentMonthDateRange(), filterError: ''}, this.loadOrdersByDateRange);
    }

    onMealDateChange=(event)=>{
        const meal_given_date = event.target.value;
        this.setState({
            meal_given_date,
            errors: {...this.state.errors, meal_given_date: ''},
            formError: '',
        });
    }

    onSubmitHandler=()=>
    {
        const {lunch, dinner, notes, editID, yes, user_id, token_no, meal_given_date} = this.state;
        const errors = {};
        const lunchQuantity = Number(lunch);
        const dinnerQuantity = Number(dinner);
        if (yes && this.state.defaultDeliveryCharge === null && !(editID && this.state.existingOrderIsParcel)) {
            this.setState({formError: this.state.deliveryConfigError || 'ডেলিভারি চার্জ যাচাই করা যায়নি।'});
            return;
        }
        if (!meal_given_date) errors.meal_given_date = 'Choose a meal date.';
        else if (meal_given_date < getNextMealDate()) errors.meal_given_date = 'Choose tomorrow or a later date.';
        if (lunchQuantity === 0 && dinnerQuantity === 0) errors.meal = 'অন্তত একটি খাবারের পরিমাণ নির্বাচন করুন।';
        if (!Number.isInteger(lunchQuantity) || lunchQuantity < 0 || lunchQuantity > 5) errors.lunch = '০ থেকে ৫-এর মধ্যে একটি পূর্ণসংখ্যা লিখুন।';
        if (!Number.isInteger(dinnerQuantity) || dinnerQuantity < 0 || dinnerQuantity > 5) errors.dinner = '০ থেকে ৫-এর মধ্যে একটি পূর্ণসংখ্যা লিখুন।';
        this.setState({errors, formError: ''});
        if (Object.keys(errors).length) return;
        this.setState({saving: true});

        if(editID == ''){
            let myOrder = new FormData();
            myOrder.append('token_no', token_no);
            myOrder.append('lunch', Number(lunch));
            myOrder.append('dinner', Number(dinner));
            myOrder.append('parcel', Number(yes));
            myOrder.append('notes', notes);
            myOrder.append('meal_given_date', meal_given_date);
            Axios.post(API.OrderDailyMeal, myOrder)
            .then(response=>{
                    if(response.status==200 && response.data==1)
                    {
                         this.resetForm();
                         this.handleClose();
                         cogoToast.success('অর্ডার সফলভাবে দেওয়া হয়েছে।');
                         this.loadOrdersByDateRange();

                    }
                    else{
                         this.setState({saving: false, formError: String(response.data)});
                    }
                 })
                 .catch(error=>{
                    const fieldErrors = getFieldErrors(error);
                    const formError = Object.keys(fieldErrors).length ? '' : getFormError(error);
                    const isDuplicateOrder = error?.response?.status === 409;
                    if (isDuplicateOrder) cogoToast.error(formError);
                    this.setState({
                        errors: fieldErrors,
                        saving: false,
                        formError: isDuplicateOrder ? '' : formError,
                    });
                 })
        }
        else
        {
            let editOrder = new FormData();
            editOrder.append("order_id", editID);
            editOrder.append("token_no", token_no);
            editOrder.append("lunch", Number(lunch));
            editOrder.append("dinner", Number(dinner));
            editOrder.append('parcel', Number(yes));
            editOrder.append('notes', notes);
             Axios.post(API.ChangeOrderedMeal, editOrder)
                 .then(response=>{
                    if(response.status==200 && response.data==1)
                    {
                         this.handleClose();
                         cogoToast.success('খাবারের অর্ডার হালনাগাদ করা হয়েছে।');
                         this.loadOrdersByDateRange();

                    }
                    else{
                        this.setState({saving: false});
                        this.handleClose();
                         cogoToast.info('কোনো পরিবর্তন করা হয়নি।');
                    }
                 })
                 .catch(error=>{

                    const fieldErrors = getFieldErrors(error);
                    const formError = Object.keys(fieldErrors).length ? '' : getFormError(error);
                    const isDuplicateOrder = error?.response?.status === 409;
                    if (isDuplicateOrder) cogoToast.error(formError);
                    this.setState({
                        errors: fieldErrors,
                        saving: false,
                        formError: isDuplicateOrder ? '' : formError,
                    });
                 })
        
     }
    }
    resetForm=()=>{
        this.setState({
            lunch: '1',
            dinner: '1',
            yes: false,
            no: true,
            notes: '',
            delivery_charge: '0',
            existingOrderIsParcel: false,
            btnText: 'Save Order',
            modalTitle: 'অর্ডার করুন',
            editID: '',
            deleteID: '',
            loadingOrder: false,
            lunchEditable: false,
            dinnerEditable: false,
            detailsEditable: false,
            errors: {},
            formError: '',
            saving: false,
        });
    }

    handleClose=()=>{
        this.setState({show:false});
        this.resetForm();
    }

    handleOpen=()=>{
        this.resetForm();
        this.setState({ show:true});
    }

    cancelOrderOnClick=(id)=>{
        Axios.get(API.DeleteTodayOrder + id)
            .then(()=>{
                clearTimeout(this.undoTimer);
                this.setState({undoOrderId: id, undoBtn: ''});
                this.loadOrdersByDateRange();
                cogoToast.success('খাবারের অর্ডার বাতিল করা হয়েছে।');
                this.undoTimer = setTimeout(()=>{
                    this.setState({undoBtn: 'd-none', undoOrderId: ''});
                }, 4000);
            })
            .catch(error=>{
                this.loadOrdersByDateRange();
                cogoToast.error(getFormError(error, 'খাবারের অর্ডারটি বাতিল করা যায়নি।'));
            });
    }


    restoreOrder=()=>{
        const {undoOrderId} = this.state;
        if (!undoOrderId) return;
        Axios.get(API.RestoreTodayOrder + undoOrderId)
            .then(()=>{
                clearTimeout(this.undoTimer);
                this.setState({undoBtn: 'd-none', undoOrderId: ''});
                this.loadOrdersByDateRange();
                cogoToast.success('অর্ডারটি সফলভাবে ফিরিয়ে আনা হয়েছে।');
            })
            .catch(error=>{
                this.loadOrdersByDateRange();
                cogoToast.error(getFormError(error, 'অর্ডারটি ফিরিয়ে আনা যায়নি।'));
            });
    }

    parcelStatus=(status)=>{
        if(status === 'Yes')
        {
            this.setState({yes : true, no : false});
        }
        else
        {
            this.setState({yes : false, no : true});
        }
    }

    editIconOnClick=(order)=>{
       this.handleOpen();
       this.setState({
           editID: order.id,
           meal_given_date: order.meal_given_date,
           modalTitle: 'Update Meal Order',
           btnText: 'Update Order',
           loadingOrder: true,
       });
       const{user_id, token_no} = this.state;
       Axios.get(API.GetTodayOrderInfo + "/" + user_id + "/" + token_no, {params: {date: order.meal_given_date}})
                 .then(response=>{
                         const order = response.data[0];
                         if (!order) {
                            this.handleClose();
                            cogoToast.error('নির্বাচিত খাবারের অর্ডার লোড করা যায়নি।');
                            return;
                         }
                         if(order.is_parcel==="Yes")
                         {
                            this.setState({yes : true, no : false});
                         }
                         else {
                             this.setState({yes : false, no : true});
                         }
                         this.setState({
                            lunch: order.lunch,
                            dinner: order.dinner,
                            notes : order.notes || '',
                            delivery_charge: String(order.delivery_charge ?? 0),
                            existingOrderIsParcel: order.is_parcel === 'Yes',
                            meal_given_date: order.meal_given_date,
                            lunchEditable: Boolean(order.lunch_editable),
                            dinnerEditable: Boolean(order.dinner_editable),
                            detailsEditable: Boolean(order.details_editable),
                            loadingOrder: false,
                        })
                 })
                 .catch(error=>{
                    this.handleClose();
                    cogoToast.error(getFormError(error, 'নির্বাচিত খাবারের অর্ডার লোড করা যায়নি।'));
                 })

    }
 render(){
    const {lunch, dinner, notes, yes, no, btnText, show, name, token_no, undoBtn, meal_given_date, editID, from_date, to_date, filterError} = this.state;

 	const columns = [
            {
                name: 'Meal Take Date',
                selector: 'meal_given_date',
                sortable: true,

            },
            {
                name: 'Token No',
                selector: 'token_no',
                sortable: true,
            },
            {
                name: 'Lunch',
                selector: 'lunch',
                sortable: true,
            },
            {
                name: 'Dinner',
                selector: 'dinner',
                sortable: true,
            }, 
            {
                name: 'Total Meal',
                selector: 'total_meal',
                sortable: true,
            }, 
            {
                name: 'Total Amount',
                selector: 'total_amount',
                sortable: true,
            },
            {
                name: 'Home Delivery',
                selector: 'is_parcel',
                sortable: true,
            }, 
            {
                name: 'Delivery Charge',
                selector: 'delivery_charge',
                sortable: true,
            },
            {
                name: 'Delivery Partner',
                selector: row => row.delivery_partner?.name || 'Awaiting assignment',
                sortable: true,
            },
            {
                name: 'Status',
                selector: 'status',
                sortable: true,
                
            }, 
            {
                name: 'Action',
                selector: 'id',
                sortable: false,
                width: '210px',
                minWidth: '210px',
                cell: row => (
                    <div className="table-action-group">
                        <button
                            type="button"
                            onClick={()=>this.previewInvoice(row)}
                            className="table-action-button table-action-success"
                            title="অর্ডারের চালান দেখুন"
                            aria-label="অর্ডারের চালান দেখুন"
                        >
                            <i className="fa fa-eye"/>
                        </button>
                        <button
                            type="button"
                            onClick={()=>this.printInvoice(row)}
                            className="table-action-button table-action-danger"
                            title="অর্ডারের চালান প্রিন্ট করুন"
                            aria-label="অর্ডারের চালান প্রিন্ট করুন"
                        >
                            <i className="fa fa-print"/>
                        </button>
                        {row.status === 'Pending' && row.order_editable && (
                            <button type="button" onClick={this.editIconOnClick.bind(this,row)} className="table-action-button table-action-success" title="খাবারের অর্ডার সম্পাদনা করুন" aria-label="খাবারের অর্ডার সম্পাদনা করুন">
                                <i className="fa fa-edit"/>
                            </button>
                        )}
                        {row.status === 'Pending' && row.cancel_editable && (
                            <button type="button" onClick={async()=>{
                                if(await confirmAction({
                                    title: 'Cancel this meal order?',
                                    text: 'The cancelled order will remain in your history. You can place another order for this date.',
                                    confirmButtonText: 'Cancel order',
                                })) {
                                    this.cancelOrderOnClick(row.id);
                                }
                            }} className="table-action-button table-action-danger" title="খাবারের অর্ডার বাতিল করুন" aria-label="খাবারের অর্ডার বাতিল করুন">
                                <i className="fa fa-trash-alt"/>
                            </button>
                        )}
                        {row.status === 'Pending' && !row.order_editable && !row.cancel_editable && (
                            <span className="text-muted" title="খাবারের অর্ডার সম্পাদনার সময়সীমা পেরিয়ে গেছে">সময়সীমা পেরিয়ে গেছে</span>
                        )}
                    </div>
                )
            },
        ];
 	return(
 		<Fragment>
 			 <div className="container-fluid mt-3 animated zoomIn">
                                            <h3 className="text-danger text-center">খাবারের অর্ডার দিন</h3><br/>
                                           <p className={undoBtn + " text-center text-success"} role="status">
                                               <strong>অর্ডার বাতিল করা হয়েছে।</strong> <button type="button" className="btn btn-link btn-sm" onClick={this.restoreOrder}>পূর্বাবস্থায় ফেরান</button>
                                           </p>
                                            <center><button onClick={this.handleOpen} className="btn btn-info">অর্ডার করুন</button></center>
                                            <p className="text-center text-muted small mt-2">
                                                খাবারের তারিখের আগের দিন পর্যন্ত অর্ডার সম্পাদনা বা বাতিল করা যাবে। নতুন অর্ডার দেওয়া যাবে।
                                            </p>
                                            <hr className="bg-secondary"/>
                                            <div className="report-date-filters">
                                                <label>From <input value={from_date} onChange={(event)=>this.handleOrderDateFilterChange('from_date', event.target.value)} className="form-control form-control-sm" type="date"/></label>
                                                <label>To <input value={to_date} onChange={(event)=>this.handleOrderDateFilterChange('to_date', event.target.value)} className="form-control form-control-sm" type="date"/></label>
                                                <button type="button" onClick={this.resetOrderDateFilter} className="btn btn-sm btn-outline-secondary">তারিখ মুছুন</button>
                                                {filterError && <p className="field-error w-100" role="alert">{filterError}</p>}
                                            </div>
                                                <ResponsiveDataTable
                                                    noHeader={true}
                                                    paginationPerPage={5}
                                                    pagination={true}
                                                    columns={columns}
                                                    data={this.state.dataTable}
                                                />

                </div>
                <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">{this.state.modalTitle}</p></strong>
                    </Modal.Header>
                    <Modal.Body className="meal-order-modal">
                        <label className="form-label"><b>আপনার নাম</b></label>
                        <input value={name} disabled className="form-control form-control-sm member-order-readonly" type="text"/>
                        <label className="form-label "><b>আপনার টোকেন নম্বর</b></label>
                        <input value={token_no} disabled className="form-control form-control-sm member-order-readonly" type="text"/>
                        <label className="form-label"><b>খাবারের অর্ডারের তারিখ</b></label>
                        <input
                           value={meal_given_date}
                           onChange={this.onMealDateChange}
                           disabled={Boolean(editID)}
                           min={getNextMealDate()}
                           className={`form-control form-control-sm ${this.state.errors.meal_given_date ? 'is-invalid' : ''}`}
                           type="date"
                           required
                        />
                        {this.state.errors.meal_given_date && <p className="field-error" role="alert">{this.state.errors.meal_given_date}</p>}
                        <label className="form-label"><b>খাবারের পরিমাণ</b></label>
                        <div className="meal-quantity-grid">
                            <div className="meal-quantity-field">
                                <label className="form-label" htmlFor="member-order-lunch">দুপুরের খাবার</label>
                                <MealQuantityStepper
                                    id="member-order-lunch"
                                    label="lunch"
                                    value={lunch}
                                    invalid={Boolean(this.state.errors.lunch)}
                                    disabled={this.state.loadingOrder || (Boolean(editID) && !this.state.lunchEditable)}
                                    onChange={(value) => this.setState({
                                        lunch: value,
                                        errors: {...this.state.errors, lunch: '', meal: ''},
                                        formError: '',
                                    })}
                                />
                                {this.state.errors.lunch && <p id="member-order-lunch-error" className="field-error" role="alert">{this.state.errors.lunch}</p>}
                                {editID && !this.state.lunchEditable && <p className="text-muted small">খাবারের তারিখে বা তার পরে দুপুরের খাবারের অর্ডার সম্পাদনা করা যাবে না।</p>}
                            </div>
                            <div className="meal-quantity-field">
                                <label className="form-label" htmlFor="member-order-dinner">রাতের খাবার</label>
                                <MealQuantityStepper
                                    id="member-order-dinner"
                                    label="dinner"
                                    value={dinner}
                                    invalid={Boolean(this.state.errors.dinner)}
                                    disabled={this.state.loadingOrder || (Boolean(editID) && !this.state.dinnerEditable)}
                                    onChange={(value) => this.setState({
                                        dinner: value,
                                        errors: {...this.state.errors, dinner: '', meal: ''},
                                        formError: '',
                                    })}
                                />
                                {this.state.errors.dinner && <p id="member-order-dinner-error" className="field-error" role="alert">{this.state.errors.dinner}</p>}
                                {editID && !this.state.dinnerEditable && <p className="text-muted small">খাবারের তারিখে বা তার পরে রাতের খাবারের অর্ডার সম্পাদনা করা যাবে না।</p>}
                            </div>
                        </div>
                        {this.state.errors.meal && <p className="field-error" role="alert">{this.state.errors.meal}</p>}
                        <br/>
                        <label className="form-label"><b>আপনি কি হোম ডেলিভারি নিতে চান?</b></label><br/>
                        <label><input type="radio" name="parcel" onClick={(e)=>this.parcelStatus('Yes')} checked={yes} disabled={Boolean(editID) && !this.state.detailsEditable}/> Yes</label><br/>
                        <label><input type="radio" name="parcel" onClick={(e)=>this.parcelStatus('No')} checked={no} disabled={Boolean(editID) && !this.state.detailsEditable}/> No</label><br/>
                        {yes && (
                            <p className="mt-1 mb-3 text-muted" role={this.state.deliveryConfigError ? 'alert' : 'status'}>
                                {editID && this.state.existingOrderIsParcel
                                    ? `Delivery charge for this order: ${this.state.delivery_charge} TK`
                                    : this.state.defaultDeliveryCharge !== null
                                        ? `Delivery charge: ${this.state.defaultDeliveryCharge} TK`
                                        : this.state.deliveryConfigError || 'ডেলিভারি চার্জ লোড হচ্ছে...'}
                            </p>
                        )}
                        <label className="form-label"><b>নোট যোগ করুন (থাকলে)</b></label><br/>
                        <textarea className={`form-control form-control-sm ${this.state.errors.notes ? 'is-invalid' : ''}`} aria-invalid={Boolean(this.state.errors.notes)} onChange={(e)=> {this.setState({notes:e.target.value, errors: {...this.state.errors, notes: ''}, formError: ''})}} value={notes} placeholder="আপনার নোট লিখুন..." disabled={Boolean(editID) && !this.state.detailsEditable}/>
                        {editID && !this.state.detailsEditable && <p className="text-muted small">খাবারের তারিখে বা তার পরে ডেলিভারির তথ্য ও নোট পরিবর্তন করা যাবে না।</p>}
                        {this.state.errors.notes && <p className="field-error" role="alert">{this.state.errors.notes}</p>}
                        {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleClose}>
                            Close
                        </Button>
                        <button
                            className="btn btn-sm btn-success"
                            onClick={this.onSubmitHandler}
                            disabled={
                                this.state.saving
                                || this.state.loadingOrder
                                || (Boolean(editID) && !this.state.lunchEditable && !this.state.dinnerEditable && !this.state.detailsEditable)
                            }
                        >
                            {this.state.loadingOrder ? 'অর্ডার লোড হচ্ছে...' : this.state.saving ? 'সংরক্ষণ হচ্ছে...' : btnText}
                        </button>
                    </Modal.Footer>
                </Modal>
                <Modal
                    centered
                    scrollable
                    size="xl"
                    animation={false}
                    show={Boolean(this.state.invoicePreview) && !this.state.isPrintingInvoice}
                    onHide={this.closeInvoicePreview}
                    className="invoice-preview-modal"
                >
                    <Modal.Header closeButton>
                        <Modal.Title>অর্ডারের চালানের পূর্বরূপ</Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        {!this.state.isPrintingInvoice && (
                            <MealOrderInvoice
                                invoice={this.state.invoicePreview}
                                member={this.state.invoiceMember}
                                business={this.state.invoiceBusiness}
                                preview
                            />
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={this.closeInvoicePreview}>বন্ধ করুন</Button>
                        <Button
                            variant="primary"
                            onClick={()=>this.printInvoice(this.state.invoicePreview)}
                            disabled={!this.state.invoicePreview}
                        >
                            চালান প্রিন্ট করুন
                        </Button>
                    </Modal.Footer>
                </Modal>
                <MealOrderInvoice
                    invoice={this.state.invoice}
                    member={this.state.invoiceMember}
                    business={this.state.invoiceBusiness}
                />
 		</Fragment>
 		)
 }
}
export default UserList;
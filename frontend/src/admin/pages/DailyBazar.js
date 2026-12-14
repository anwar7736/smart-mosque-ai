import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import Axios from 'axios';
import API from './../api/api';
import cogoToast from '../../utils/cogoToast';
import {Navigate} from 'react-router-dom';
import SideBar from '../components/SideBar';
import confirmAction from '../../utils/confirmAction';
import {getFieldErrors, getFormError} from '../../utils/formValidation';
import {getCurrentMonthDateRange, getDhakaCurrentDate} from '../../utils/dateRange';


class DailyBazar extends React.Component{
        state={
            dataTable : [],
            allDataTable: [],
            token_no   : '',
            ...getCurrentMonthDateRange(),
            show : false,
            editID : '',
            date : getDhakaCurrentDate(),
            name : '',
            amount : '',
            redirectStatus : false,
            modalTitle : 'বাজার খরচ যোগ করুন',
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
             this.filterByDate();
     }

       resetForm=()=>{
            this.setState({...getCurrentMonthDateRange(), filterError: ''}, this.filterByDate);
        }

        clearForm=()=>{
            this.setState({modalTitle : 'বাজার খরচ যোগ করুন', btnText : 'সংরক্ষণ', editID : '', date: getDhakaCurrentDate(), name : '', amount : '', errors: {}, formError: ''});
            this.componentDidMount();
        }

      filterByDate=()=>{
       const {from_date, to_date} = this.state;
       if (!from_date || !to_date) {
           this.setState({filterError: 'বাজার খরচ ফিল্টার করতে দুটি তারিখ নির্বাচন করুন।'});
           return;
       }
       if (from_date > to_date) {
           this.setState({filterError: 'শুরুর তারিখ শেষ তারিখের আগে বা সমান হতে হবে।'});
           return;
       }
       this.setState({filterError: ''});
       let myData = new FormData();
       myData.append('from_date', from_date);
       myData.append('to_date', to_date);

       Axios.post(API.GetBazarCostByDate, myData)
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
        this.setState({show:true});
    }

    deleteIconOnClick=(id)=>{
                 Axios.get(API.DeleteDailyBazarCost + "/" + id)
                 .then(response=>{
                    if(response.status == 200 && response.data == 1)
                    {
                             this.componentDidMount();
                             cogoToast.success('বাজার খরচ মুছে ফেলা হয়েছে');
                    }
                    else{
                         cogoToast.error('বাজার খরচ মুছে ফেলা যাবে না!');
                    }
                     
                 })
                 .catch(error=>{
                     cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
                 })
    }

    editIconOnClick=(id)=>{
       this.handleOpen();
       this.setState({editID:id, modalTitle : 'বাজার খরচ সম্পাদনা', btnText : 'হালনাগাদ'})
       Axios.get(API.GetBazarCostById + "/" + id)
                 .then(response=>{
                         this.setState({
                             date: response.data.date,
                            name: response.data.name,
                            amount: response.data.amount,
                        })
                 })
                 .catch(error=>{
                    
                 })

    }

    onSubmitHandler=()=>{
        const {editID, date, name, amount} = this.state;
      const errors = {};
      if (!date) errors.date = 'বাজারের তারিখ নির্বাচন করুন।';
      if (!name.trim()) errors.name = 'বাজারের দ্রব্য বা বিবরণ লিখুন।';
      if (!amount) errors.amount = 'বাজার খরচ লিখুন।';
      this.setState({errors, formError: ''});
      if (Object.keys(errors).length) return;

        this.setState({btnText: editID ? 'হালনাগাদ হচ্ছে...' : 'সংরক্ষণ হচ্ছে...'});
          let formData = new FormData;
        formData.append("date", date);
        formData.append("name", name);
        formData.append("amount", amount);

        if(editID == "")
        {
            Axios.post(API.AddDailyBazarCost, formData)
            .then(response=>{
                if(response.status == 200 && response.data == 1)
                {
                    this.clearForm();
                    this.handleClose();
                    cogoToast.success('নতুন বাজার খরচ সফলভাবে সংরক্ষণ হয়েছে');
                }

                else{
                    this.setState({btnText: editID ? 'হালনাগাদ' : 'সংরক্ষণ', formError: 'বাজার খরচ সংরক্ষণ করা যায়নি।'});
                }
            })
            .catch(error=>{
                const fieldErrors = getFieldErrors(error);
                this.setState({
                    btnText: editID ? 'হালনাগাদ' : 'সংরক্ষণ',
                    errors: fieldErrors,
                    formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                });
            })
        }

        else {
             formData.append("cost_id", editID);
             Axios.post(API.EditDailyBazarCost, formData)
                .then(response=>{
                    if(response.status == 200 && response.data == 1)
                    {
                        this.clearForm();
                        this.handleClose();
                        cogoToast.success('বাজার খরচ সফলভাবে হালনাগাদ হয়েছে');
                    }

                    else{
                        this.setState({btnText: 'হালনাগাদ', formError: 'বাজার খরচ হালনাগাদ করা যায়নি।'});
                    }
                })
                .catch(error=>{
                    const fieldErrors = getFieldErrors(error);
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
    const {from_date, to_date, show, name , btnText, amount, isDisabled} = this.state;
  
     const costs = [
            {
                name: 'বাজারের তারিখ',
                selector: 'date',
                sortable: true,

            },  
            {
                name: 'বছর',
                selector: 'year',
                sortable: true,

            }, 
            {
                name: 'মাস',
                selector: 'month',
                sortable: false,
            },
            {
                name: 'দ্রব্য / বিবরণ',
                selector: 'name',
                sortable: true,

            },
            {
                name: 'পরিমাণ',
                selector: 'amount',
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
                        <button type="button" onClick={this.editIconOnClick.bind(this,row.id)} className="table-action-button table-action-success" title="বাজার খরচ সম্পাদনা" aria-label="বাজার খরচ সম্পাদনা">
                            <i className="fa fa-edit"/>
                        </button>
                        <button type="button" onClick={async()=>{
                            if(await confirmAction({title: 'এই বাজার খরচ মুছবেন?', text: 'এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।', confirmButtonText: 'খরচ মুছুন'})) {
                                this.deleteIconOnClick(row.id);
                            }
                        }} className="table-action-button table-action-danger" title="বাজার খরচ মুছুন" aria-label="বাজার খরচ মুছুন">
                            <i className="fa fa-trash-alt"/>
                        </button>
                    </div>
                )
            },
        ];

 	return(
 		<Fragment>
            <SideBar title="দৈনিক বাজার খরচ">
 			  <div className="container-fluid animated zoomIn transaction-preview">
                   <button onClick={this.handleOpen} className="btn btn-info mb-3">বাজার খরচ যোগ করুন</button>
                    <h3 className="heading-title text-danger text-center m-3">বাজার খরচের হিসাব</h3><hr/>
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
                        columns={costs}
                        data={this.state.dataTable}
                    />
                <br/>
                <br/>
                <br/>
            </SideBar>
            <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">{this.state.modalTitle}</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label" htmlFor="bazar-cost-date"><b>বাজারের তারিখ</b></label>
                        <input id="bazar-cost-date" value={this.state.date} aria-invalid={Boolean(this.state.errors.date)} onChange={(e)=> {this.setState({date:e.target.value, errors: {...this.state.errors, date: ''}, formError: ''})}} className={`form-control form-control-sm ${this.state.errors.date ? 'is-invalid' : ''}`} type="date"/>
                        {this.state.errors.date && <p className="field-error" role="alert">{this.state.errors.date}</p>}
                        <label className="form-label" htmlFor="bazar-cost-name"><b>বাজারের দ্রব্য / বিবরণ</b></label>
                        <input id="bazar-cost-name" value={name} aria-invalid={Boolean(this.state.errors.name)} onChange={(e)=> {this.setState({name:e.target.value, errors: {...this.state.errors, name: ''}, formError: ''})}} className={`form-control form-control-sm ${this.state.errors.name ? 'is-invalid' : ''}`} type="text" placeholder="যেমন: চাল, সবজি, তেল..."/>
                        {this.state.errors.name && <p className="field-error" role="alert">{this.state.errors.name}</p>}
                             <label className="form-label"><b>মোট বাজার খরচ</b></label>
                        <input value={amount} aria-invalid={Boolean(this.state.errors.amount)} onChange={(e)=> {this.setState({amount:e.target.value, errors: {...this.state.errors, amount: ''}, formError: ''})}} className={`form-control form-control-sm ${this.state.errors.amount ? 'is-invalid' : ''}`} type="number" min="0" step="0.01" placeholder="পরিমাণ লিখুন..."/>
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
export default DailyBazar;
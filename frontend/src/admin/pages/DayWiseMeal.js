import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import Axios from 'axios';
import API from './../api/api';
import cogoToast from '../../utils/cogoToast';
import SideBar from '../components/SideBar';
import Select2Field from '../../components/Select2Field';
import {getFieldErrors, getFormError} from '../../utils/formValidation';
import {getCurrentMonthDateRange} from '../../utils/dateRange';
import printMealInvoice from '../../utils/printMealInvoice';
import MealOrderInvoice from '../../components/MealOrderInvoice';

class DayWiseMeal extends React.Component{
        state={
            dataTable : [],
            allDataTable: [],
            user_id   : '',
            name      : '',
            order_id  : '',
            ...getCurrentMonthDateRange(),
            token_no  : '',
            invoice   : null,
            business  : null,
            lunch     : '',
            dinner    : '',
            notes     : '',
            show      : false,
            is_parcel : '',
            meal_status : '',
            currentMealStatus : '',
            mainDiv   : '',
            errors : {},
            formError : '',

        }

        componentDidMount=()=>{
         window.addEventListener('afterprint', this.handleAfterPrint);
         this.filterByDate();
         Axios.get(API.GetInvoiceBusinessProfile)
             .then(response => this.setState({business: response.data}))
             .catch(error => {
                 console.error('Unable to load invoice business details:', error);
                 cogoToast.error('ইনভয়েসের জন্য ব্যবসার বিবরণ লোড করা যায়নি।');
             });
     }

    componentWillUnmount=()=>{
        window.removeEventListener('afterprint', this.handleAfterPrint);
        document.body.classList.remove('printing-day-meal-invoice');
        clearTimeout(this.filterTimer);
    }

    handleAfterPrint=()=>{
        document.body.classList.remove('printing-day-meal-invoice');
        this.setState({mainDiv: '', invoice: null});
        this.resetForm();
    }

    changeStatus=()=>{
        const {meal_status, order_id} = this.state;
        if (!meal_status) {
            this.setState({errors: {meal_status: 'খাবারের অবস্থা নির্বাচন করুন।'}, formError: ''});
            return;
        }
        this.setState({errors: {}, formError: ''});
        Axios.post(API.ChangeMealStatus, {order_id:order_id, meal_status:meal_status})
         .then(response=>{
            if(response.status == 200 && response.data==1)
            {
                this.handleClose();
                this.resetForm();
                this.componentDidMount();
                cogoToast.success('খাবারের অবস্থা সফলভাবে পরিবর্তন হয়েছে');
            }
            else
            {
                cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
            }

         })
         .catch(error=>{
           const fieldErrors = getFieldErrors(error);
           this.setState({
               errors: fieldErrors,
               formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
           });
         })
    }

    handleClose=()=>{
        this.setState({show:false, order_id : '', notes : '', lunch:'', dinner:'', token_no:'', meal_status:'', currentMealStatus:'', errors:{}, formError:''});
     }

    handleOpen=()=>{
        this.setState({show:true, errors: {}, formError: ''});
    }

       resetForm=()=>{
            this.setState({...getCurrentMonthDateRange(), token_no: '', formError: ''}, this.filterByDate);
        }
     
      handleFilterChange=(field, value)=>{
          this.setState({[field]: value, formError: ''}, ()=>{
              const {from_date, to_date, token_no} = this.state;
              if (!from_date && !to_date && !token_no) {
                  this.setState({formError: 'খাবারের রেকর্ড ফিল্টার করতে তারিখ সীমা বা টোকেন নম্বর দিন।'});
                  return;
              }
              if ((from_date && !to_date) || (!from_date && to_date)) return;
              if (from_date && to_date && from_date > to_date) {
                  this.setState({formError: 'শুরুর তারিখ শেষ তারিখের আগে বা সমান হতে হবে।'});
                  return;
              }
              clearTimeout(this.filterTimer);
              this.filterTimer = setTimeout(this.filterByDate, 250);
          });
      }

      filterByDate=()=>{
          const {from_date, to_date, token_no} = this.state;
          if (!token_no && (!from_date || !to_date)) return;
          const myData = new FormData();
          myData.append('token_no', token_no);
          myData.append('from_date', from_date);
          myData.append('to_date', to_date);

          Axios.post(API.GetMealByFilter, myData)
              .then(response=>this.setState({dataTable : response.data}))
              .catch(error=>this.setState({formError: getFormError(error)}));
      }

       printIconOnClick=async(order_id)=>{
          try {
              const response = await Axios.get(API.GetMealByOrderId + order_id);
              const invoice = response.data && response.data[0];
              if (!invoice) {
                  cogoToast.error('প্রিন্ট করার জন্য এই অর্ডারটি পাওয়া যায়নি।');
                  return;
              }

              this.setState({
                  invoice,
                  mainDiv: 'd-none',
              }, ()=>{
                  printMealInvoice();
              });
          } catch (error) {
              cogoToast.error(getFormError(error) || 'অর্ডারের ইনভয়েস লোড করা যায়নি। আবার চেষ্টা করুন।');
          }
       }

       viewIconOnClick=(order_id)=>{
           this.handleOpen();
           this.setState({order_id:order_id});
           Axios.get(API.GetMealByOrderId + order_id)
                     .then(response=>{
                             if(response.data[0].is_parcel==="Yes")
                             {
                                 this.setState({is_parcel : "হোম ডেলিভারি"});
                             }
                             else
                             {
                                  this.setState({is_parcel : ""});
                             }
                             this.setState({
                                name: response.data[0].name,
                                token_no: response.data[0].token_no,
                                lunch: response.data[0].lunch,
                                dinner: response.data[0].dinner,
                                notes : response.data[0].notes,
                                currentMealStatus : response.data[0].status,
                                meal_status : '',
                            })
                     })
                     .catch(error=>{
                        cogoToast.error('কিছু একটা সমস্যা হয়েছে।');
                     })
        }

 render(){
    const {from_date, to_date, show, is_parcel, mainDiv, lunch, meal_status, currentMealStatus, dinner, notes, token_no, name, invoice} = this.state;
    const date = new Date();
    const order_date = date.getDate() + "-" + date.getMonth() + "-" + date.getFullYear();
    const columns = [
            {
                name: 'খাবার গ্রহণের তারিখ',
                selector: 'meal_given_date',
                sortable: true,

            },
            {
                name: 'টোকেন নম্বর',
                selector: 'token_no',
                sortable: false,
            },
            {
                name: 'দুপুরের খাবার',
                selector: 'lunch',
                sortable: true,
            },
            {
                name: 'রাতের খাবার',
                selector: 'dinner',
                sortable: true,
            }, 
            {
                name: 'মোট খাবার',
                selector: 'total_meal',
                sortable: true,
            }, 
            {
                name: 'মোট পরিমাণ',
                selector: 'total_amount',
                sortable: true,
            },
            {
                name: 'ডেলিভারি চার্জ',
                selector: 'delivery_charge',
                sortable: true,
            },
            {
                name: 'ডেলিভারি পার্টনার',
                selector: row => row.delivery_partner?.name || 'পার্টনার নির্ধারণ বাকি',
                sortable: true,
            },
            {
                name: 'হোম ডেলিভারি',
                selector: 'is_parcel',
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
                        <button type="button" onClick={this.viewIconOnClick.bind(this,row.id)} className="table-action-button table-action-success" title="খাবারের বিবরণ দেখুন" aria-label="খাবারের বিবরণ দেখুন">
                            <i className="fa fa-book"/>
                        </button>
                        <button type="button" onClick={this.printIconOnClick.bind(this,row.id)} className="table-action-button table-action-danger" title="খাবারের বিবরণ প্রিন্ট করুন" aria-label="খাবারের বিবরণ প্রিন্ট করুন">
                            <i className="fa fa-print"/>
                        </button>
                    </div>
                )
            },
        ];

 	return(
 		<Fragment>
            <SideBar title="দিনভিত্তিক খাবারের বিবরণ">
 			  <div className={mainDiv + " container-fluid animated zoomIn transaction-preview"}>
                    <h3 className="heading-title text-danger text-center m-3">দিনভিত্তিক খাবারের রিপোর্ট</h3><hr/>
                    <div className="report-date-filters">
                       <label>শুরু <input value={from_date} onChange={(e)=>this.handleFilterChange('from_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                       <label>শেষ <input value={to_date} onChange={(e)=>this.handleFilterChange('to_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                       <label>টোকেন নম্বর <input value={token_no} onChange={(e)=>this.handleFilterChange('token_no', e.target.value)} placeholder="যেকোনো টোকেন" className="form-control form-control-sm" type="text"/></label>
                       <button onClick={this.resetForm} className="btn btn-sm btn-outline-secondary">ফিল্টার রিসেট করুন</button>
                       {this.state.formError && <p className="field-error w-100" role="alert">{this.state.formError}</p>}
                    </div>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={columns}
                        data={this.state.dataTable}
                    />
                </div>
                <hr/>
                    
                <br/>
                <br/>
                <br/>
        </SideBar>
        <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">অর্ডারের বিবরণ দেখুন</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label"><b>সদস্যের নাম</b></label>
                        <input value={name} disabled className="form-control form-control-sm" type="text"/> 
                        <label className="form-label "><b>সদস্যের টোকেন নম্বর</b></label>
                        <input value={token_no} disabled className="form-control form-control-sm" type="text"/>
                         <label className="form-label"><b>খাবারের অর্ডারের তারিখ</b></label>
                        <input value={order_date} disabled className="form-control form-control-sm" type="text"/><br/>
                        <label className="form-label"><b>অর্ডার করা খাবারের পরিমাণ</b></label><br/>
                        <label className="form-label"><b>দুপুরের খাবার</b></label><br/>
                        <input type="text" disabled className="form-control" value={lunch}/><br/>
                        <label className="form-label"><b>রাতের খাবার</b></label><br/>
                        <input type="text" disabled className="form-control form-control-sm" value={dinner}/><br/><br/>
                        <label className="form-label"><b>খাবার গ্রহণের পদ্ধতি</b></label><br/>
                        <h5 className="text-danger">{is_parcel}</h5>
                        <label className="form-label"><b>নোট</b></label><br/>
                        <textarea value={notes} disabled className="form-control form-control-sm" placeholder="কোনো নোট নেই..."/>
                        <label className="form-label"><b>বর্তমান খাবারের অবস্থা</b></label>
                        <div className="form-control form-control-sm mb-2">{currentMealStatus || 'লোড হচ্ছে...'}</div>
                        {currentMealStatus === 'Completed' ? (
                            <p className="text-muted">সম্পন্ন অর্ডার লক আছে এবং পরিবর্তন করা যাবে না।</p>
                        ) : (
                            <>
                                <label className="form-label"><b>পরবর্তী অবস্থা</b></label>
                                <Select2Field value={meal_status} onChange={(value)=>this.setState({meal_status:value, errors:{}, formError:''})} ariaLabel="পরবর্তী খাবারের অবস্থা">
                                    <option value="">পরবর্তী অবস্থা নির্বাচন করুন</option>
                                    {currentMealStatus === 'Pending' && <option value="Processing">প্রক্রিয়াধীন</option>}
                                    {currentMealStatus === 'Processing' && <option value="Completed">সম্পন্ন</option>}
                                </Select2Field><br/>
                            </>
                        )}
                        {this.state.errors.meal_status && <p className="field-error" role="alert">{this.state.errors.meal_status}</p>}
                        {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleClose}>
                            বন্ধ করুন
                        </Button>
                        {currentMealStatus !== 'Completed' && (
                            <Button className="btn-sm btn-success" onClick={this.changeStatus} disabled={!meal_status}>
                                হালনাগাদ
                            </Button>
                        )}
                    </Modal.Footer>
                </Modal>
                <MealOrderInvoice invoice={invoice} business={this.state.business} />
 		</Fragment>
 		)
 }
}
export default DayWiseMeal;
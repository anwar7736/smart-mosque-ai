import React, {Component, Fragment} from 'react';
import {Button, Modal} from "react-bootstrap";
import ResponsiveDataTable from './ResponsiveDataTable';
import Axios from 'axios';
import API from '../api/API';
import cogoToast from '../utils/cogoToast';
import {getCurrentMonthDateRange} from '../utils/dateRange';
import printMealInvoice from '../utils/printMealInvoice';
import MealOrderInvoice from './MealOrderInvoice';

class DayWiseMeal extends React.Component{
        state={
            dataTable : [],
            allDataTable: [],
            user_id   : '',
            member    : null,
            business : null,
            selectedOrder: null,
            invoice   : null,
            isPrintingInvoice: false,
            ...getCurrentMonthDateRange(),
            filterError: '',
        }

        componentDidMount=()=>{
         const user_id = localStorage.getItem('id');
         const member = {
             name: localStorage.getItem('name') || '',
             phone: localStorage.getItem('phone') || '',
             address: localStorage.getItem('address') || '',
             token_no: localStorage.getItem('token_no') || '',
         };

         window.addEventListener('afterprint', this.handleAfterPrint);
         this.setState({user_id, member}, this.filterByDate);
         Axios.get(API.GetInvoiceBusinessProfile)
             .then(response => this.setState({business: response.data}))
             .catch(error => {
                 console.error('Unable to load invoice business details:', error);
                 cogoToast.error('চালানের জন্য প্রতিষ্ঠানের তথ্য লোড করা যায়নি।');
             });
         Axios.get(API.GetUserInvoiceProfile)
             .then(response => this.setState(current => ({
                 member: {
                     ...current.member,
                     name: response.data.name || current.member?.name || '',
                     phone: response.data.phone || current.member?.phone || '',
                     address: response.data.address || current.member?.address || '',
                     token_no: response.data.token_no || current.member?.token_no || '',
                 },
             })))
             .catch(error => console.error('Unable to load member invoice details:', error));
     }

    componentWillUnmount=()=>{
        window.removeEventListener('afterprint', this.handleAfterPrint);
        document.body.classList.remove('printing-day-meal-invoice');
    }

    handleAfterPrint=()=>{
        document.body.classList.remove('printing-day-meal-invoice');
        this.setState({invoice: null, isPrintingInvoice: false});
    }

    printOrder=(order)=>{
        this.setState({invoice: order, isPrintingInvoice: true}, ()=>{
            printMealInvoice();
        });
    }

    closeOrderDetails=()=>{
        this.setState({selectedOrder: null});
    }

       resetForm=()=>{
            this.setState({...getCurrentMonthDateRange(), filterError: ''}, this.filterByDate);
        }
     
      handleDateChange=(field, value)=>{
           this.setState({[field]: value}, ()=>{
               const {from_date, to_date} = this.state;
               if (!from_date || !to_date) {
                   this.setState({filterError: 'Choose both dates to filter meal records.'});
                   return;
               }
               this.filterByDate();
           });
        }

      filterByDate=()=>{
           const {user_id, from_date, to_date} = this.state;
           if (from_date > to_date) {
               this.setState({filterError: 'শুরুর তারিখ শেষ তারিখের পরে হতে পারে না।'});
               return;
           }
           this.setState({filterError: ''});
                let myData = new FormData();
                myData.append('user_id', user_id);
                myData.append('from_date', from_date);
                myData.append('to_date', to_date);

              Axios.post(API.GetMealFilterByDate, myData)
             .then(response=>{
                 this.setState({dataTable : response.data});
             })
             .catch(error=>{
                cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
             })
         } 

 render(){
    const {from_date, to_date, filterError} = this.state;
    const columns = [
            {
                name: 'Meal Take Date',
                selector: 'meal_given_date',
                sortable: true,

            },
            {
                name: 'Token No',
                selector: 'token_no',
                sortable: false,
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
                name: 'Home Delivery',
                selector: 'is_parcel',
                sortable: true,
            }, 
            {
                name: 'Status',
                selector: 'status',
                sortable: true,
            }, 
            {
                name: 'Action',
                selector: row => row.id,
                sortable: false,
                width: '104px',
                minWidth: '104px',
                cell: row => (
                    <div className="table-action-group">
                        <button
                            type="button"
                            onClick={()=>this.setState({selectedOrder: row})}
                            className="table-action-button table-action-success"
                            title="অর্ডারের চালান দেখুন"
                            aria-label="অর্ডারের চালান দেখুন"
                        >
                            <i className="fa fa-eye"/>
                        </button>
                        <button
                            type="button"
                            onClick={()=>this.printOrder(row)}
                            className="table-action-button table-action-danger"
                            title="অর্ডারের চালান প্রিন্ট করুন"
                            aria-label="অর্ডারের চালান প্রিন্ট করুন"
                        >
                            <i className="fa fa-print"/>
                        </button>
                    </div>
                )
            },
        ];

 	return(
 		<Fragment>
 			  <div className="container-fluid animated zoomIn transaction-preview">
                    <h3 className="heading-title text-danger text-center m-3">দিনভিত্তিক খাবারের প্রতিবেদন</h3><hr/>
                    <div className="report-date-filters">
                        <label>From <input value={from_date} onChange={(e)=> this.handleDateChange('from_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <label>To <input value={to_date} onChange={(e)=> this.handleDateChange('to_date', e.target.value)} className="form-control form-control-sm" type="date"/></label>
                        <button onClick={this.resetForm} className="btn btn-sm btn-outline-secondary">তারিখ মুছুন</button>
                        {filterError && <p className="field-error w-100" role="alert">{filterError}</p>}
                    </div>
                </div>
                <hr/>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={columns}
                        data={this.state.dataTable}
                    />
                    <Modal centered size="xl" scrollable animation={false} show={Boolean(this.state.selectedOrder) && !this.state.isPrintingInvoice} onHide={this.closeOrderDetails}>
                        <Modal.Header closeButton>
                            <Modal.Title>অর্ডারের চালানের পূর্বরূপ</Modal.Title>
                        </Modal.Header>
                        <Modal.Body>
                            {this.state.selectedOrder && !this.state.isPrintingInvoice && (
                                <MealOrderInvoice
                                    invoice={this.state.selectedOrder}
                                    member={this.state.member}
                                    business={this.state.business}
                                    preview
                                />
                            )}
                        </Modal.Body>
                        <Modal.Footer>
                            <Button variant="danger" onClick={this.closeOrderDetails}>বন্ধ করুন</Button>
                            <Button
                                variant="primary"
                                onClick={()=>this.printOrder(this.state.selectedOrder)}
                                disabled={!this.state.selectedOrder}
                            >
                                চালান প্রিন্ট করুন
                            </Button>
                        </Modal.Footer>
                    </Modal>
                    <MealOrderInvoice invoice={this.state.invoice} member={this.state.member} business={this.state.business} />
                <br/>
                <br/>
                <br/>

 		</Fragment>
 		)
 }
}
export default DayWiseMeal;
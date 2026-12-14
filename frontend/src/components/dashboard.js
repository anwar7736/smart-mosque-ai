import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import ResponsiveDataTable from './ResponsiveDataTable';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
    faBowlFood, faCalendarDays, faCoins, faEnvelope,
    faMoon, faMoneyBillWave, faUtensils, faWallet, faTruck,
} from '@fortawesome/free-solid-svg-icons';
import Axios from 'axios';
import API from '../api/API';
import cogoToast from '../utils/cogoToast';
import {getCurrentMonthPeriod} from '../utils/dateRange';
class Dashboard extends React.Component{
        state={
            LastSevenDaysMealReport : [],
            LastFivePaymentDetails : [],
            LastFiveMonthsStatements : [],
            meal_rate : [],
            total_lunch : '',
            total_dinner : '',
            total_meal : '',
            total_cost : '',
            total_delivery_charge: 0,
            total_payment : '',
            total_due : '',
            total_working_day : '',
            Remaining_working_day : '',
            unread_notification : '',
            total_sending_message : '',

        }

        componentDidMount=()=>{
         window.addEventListener('tenant-data-changed', this.loadDashboardData);
         this.loadDashboardData();
        }

        componentWillUnmount=()=>{
         window.removeEventListener('tenant-data-changed', this.loadDashboardData);
        }

        loadDashboardData=()=>{
         const user_id = localStorage.getItem('id');
         const token_no = localStorage.getItem('token_no');

         this.setState({user_id : user_id});

         Axios.get(API.CountDashboardSummary + user_id)
         .then(response=>{
             this.setState({ 
                        meal_rate : response.data['Meal_Rate'][0],
                        total_lunch : response.data["Lunch"],
                        total_dinner : response.data["Dinner"],
                        total_meal : response.data["Total_Meal"],
                        total_cost : response.data["Total_Cost"],
                        total_delivery_charge: response.data["Total_Delivery_Charge"] || 0,
                        total_payment : response.data["Total_Payment"],
                        total_due : response.data["Total_Due"],
                        total_working_day : response.data["Total_Working_Day"],
                        Remaining_working_day : response.data["Remaining_Working_Day"],
                        unread_notification : response.data["Unread_Notification"],
                        total_sending_message : response.data["Total_Sending_Message"],

                 });

         })
         .catch(error=>{
            
         });

         Axios.get(API.LastSevenDaysMealReport + user_id)
         .then(response=>{
             this.setState({LastSevenDaysMealReport : response.data});

         })
         .catch(error=>{
            
         }); 

         Axios.get(API.LastFivePaymentDetails + token_no)
         .then(response=>{
             this.setState({LastFivePaymentDetails : response.data});

         })
         .catch(error=>{
            
         });

         Axios.get(API.LastFiveMonthsStatements + token_no)
         .then(response=>{
             this.setState({LastFiveMonthsStatements : response.data});

         })
         .catch(error=>{
            
         });
     }


 render(){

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
        ]; 

        const payments = [
            {
                name: 'Date',
                selector: 'payment_date',
                sortable: true,

            }, 
            {
                name: 'Name',
                selector: 'name',
                sortable: true,

            },
            {
                name: 'Token No',
                selector: 'token_no',
                sortable: false,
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

         const statements = [
            {
                name: 'Year',
                selector: 'year',
                sortable: true,

            },  
            {
                name: 'Month',
                selector: 'month',
                sortable: true,

            }, 
            {
                name: 'Token No',
                selector: 'token_no',
                sortable: false,
            },
            {
                name: 'Total Lunch',
                selector: 'total_lunch',
                sortable: true,

            },
            {
                name: 'Lunch Cost',
                selector: 'lunch_cost',
                sortable: true,

            },
            {
                name: 'Total Dinner',
                selector: 'total_dinner',
                sortable: true,
            },
            {
                name: 'Dinner Cost',
                selector: 'dinner_cost',
                sortable: true,
            }, 
            {
                name: 'Delivery Charge',
                selector: 'total_delivery_charge',
                sortable: true,
            },
            {
                name: 'Total Meal',
                selector: 'total_meal',
                sortable: true,
            },  
            {
                name: 'Total Cost',
                selector: 'total_cost',
                sortable: true,
            },  
            {
                name: 'Total Payment',
                selector: 'total_payment',
                sortable: true,
            },  
            {
                name: 'Give',
                selector: 'give',
                sortable: true,
            },  
            {
                name: 'Take',
                selector: 'take',
                sortable: true,
            }, 
        ];

        const months = ["January", "February", "March", 
                        "April", "May", "June", 
                        "July", "August", "September", 
                        "October", "November", "December"];
        const [currentYear, currentMonth] = getCurrentMonthPeriod().split('-');
        const metrics = [
            {label: 'Lunches', value: this.state.total_lunch, icon: faBowlFood},
            {label: 'Dinners', value: this.state.total_dinner, icon: faMoon},
            {label: 'Meals This Month', value: this.state.total_meal, icon: faUtensils},
            {label: 'Meal Cost', value: `${Number(this.state.total_cost || 0) - Number(this.state.total_delivery_charge || 0)} TK`, icon: faCoins},
            {label: 'Delivery Charges', value: `${this.state.total_delivery_charge} TK`, icon: faTruck},
            {label: 'Payments Made', value: `${this.state.total_payment} TK`, icon: faMoneyBillWave},
            {label: 'Balance Due', value: `${this.state.total_due} TK`, icon: faWallet},
            {label: 'Unread Messages', value: this.state.unread_notification, icon: faEnvelope},
            {label: 'Messages Sent', value: this.state.total_sending_message, icon: faCalendarDays},
        ];
 	return(
 		<Fragment>
        <div className="container animated zoomIn" style={{marginBottom : '100px'}}>   
            <h4>আমার মসজিদের সারসংক্ষেপ</h4>
             <h3>{months[Number(currentMonth) - 1]} {currentYear} Summary</h3>
            <div className="row m-3">
                {metrics.map((metric) => (
                    <div className="col-md-3 mb-3" key={metric.label}>
                        <div className="card">
                            <div className="card-body">
                                <span className="dashboard-metric-icon" aria-hidden="true">
                                    <FontAwesomeIcon icon={metric.icon} />
                                </span>
                                <h1 className="card-item">{metric.value}</h1>
                                <p className="des-text"><b>{metric.label}</b></p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <section className="dashboard-table-section">
                <h5>এই মাস · সাম্প্রতিক খাবারের অর্ডার</h5>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={columns}
                        data={this.state.LastSevenDaysMealReport}
                    />
            </section>
            <section className="dashboard-table-section">
                    <h6>এই মাস · সাম্প্রতিক পেমেন্ট</h6>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={payments}
                        data={this.state.LastFivePaymentDetails}
                    />
            </section>
            <section className="dashboard-table-section">
                <h6>এই মাস · হিসাব বিবরণী</h6>
                    <ResponsiveDataTable
                        noHeader={true}
                        paginationPerPage={5}
                        pagination={true}
                        columns={statements}
                        data={this.state.LastFiveMonthsStatements}
                    />
            </section>
        </div>  
 		</Fragment>
 		)
 }
}
export default Dashboard;
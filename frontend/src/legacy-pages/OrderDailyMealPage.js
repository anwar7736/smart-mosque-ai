import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import OrderDailyMeal from '../components/OrderDailyMeal';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class OrderDailyMealPage extends React.Component{
		state = {
			redirectStatus : false,
		}

	componentDidMount(){
		   if(!localStorage.getItem('login'))
            {
                this.setState({redirectStatus : true});
            }
	}

		RedirectToLoginPage=()=>{
		if(this.state.redirectStatus==true)
		{
			return (
					<Navigate to="/login" />
					);
		}
	}
 render(){
    return(
        <Fragment>
            <title>দৈনিক খাবারের অর্ডার</title>
            <NavBar/>
			<div className="user-page-main">
                <OrderDailyMeal/>
            <Footer/>
			</div>
             {this.RedirectToLoginPage()}
        </Fragment>
        )
 }
}
export default OrderDailyMealPage;
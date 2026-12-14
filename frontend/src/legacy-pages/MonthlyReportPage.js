import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import MonthlyReport from '../components/MonthlyReport';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class MonthlyReportPage extends React.Component{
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
 			<title>মাসিক হিসাব</title>
 			<NavBar/>
			<div className="user-page-main">
 				<MonthlyReport/>
 			<Footer/>
			</div>
 			 {this.RedirectToLoginPage()}
 		</Fragment>
 		)
 }
}
export default MonthlyReportPage;
import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import Reset from '../components/reset';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class ResetPage extends React.Component{
	constructor(){
		super();
		this.state = {
			redirectStatus : false,
		}
		}

	componentDidMount(){
		   if(localStorage.getItem('otp_verified')==null)
            {
                this.setState({redirectStatus : true});
            }
	}

	RedirectToOTPVerifyPage=()=>{
		if(this.state.redirectStatus==true)
		{
			return (
					<Navigate to="/otp_verification" />
					);
		}
	}

 render(){
 	return(
 		<Fragment>
 			<title>পাসওয়ার্ড পুনরায় সেট করুন</title>
 			<NavBar/>
			<div className="user-page-main auth-page-main">
 			<Reset/>
 			<Footer/>
			</div>
			 {this.RedirectToOTPVerifyPage()}
 		</Fragment>
 		)
 }
}
export default ResetPage;
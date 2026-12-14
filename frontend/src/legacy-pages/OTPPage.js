
import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import OTPVerify from '../components/otp';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class OTPPage extends React.Component{
	constructor(){
		super();
		this.state = {
			redirectStatus : false,
		}
		}

	componentDidMount(){
		   if(localStorage.getItem('email_verified')==null)
            {
                this.setState({redirectStatus : true});
            }
	}
	RedirectToEmailVerifyPage=()=>{
		if(this.state.redirectStatus==true)
		{
			return (
					<Navigate to="/email_verification" />
					);
		}
	}

 render(){
 	return(
 		<Fragment>
 		    <title>OTP যাচাই</title>
 			<NavBar/>
			<div className="user-page-main auth-page-main">
 			<OTPVerify/>
 			<Footer/>
			</div>
			 {this.RedirectToEmailVerifyPage()}
 		</Fragment>
 		)
 }
}
export default OTPPage;
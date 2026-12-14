import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import EmailVerify from '../components/email';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class EmailPage extends React.Component{
	constructor(){
		super();
		this.state = {
			redirectStatus : false,
		}

		}


	componentDidMount(){
		if(localStorage.getItem('login')!=null)
		{
			this.setState({redirectStatus : true});
		}
		
		localStorage.removeItem('email_verified');
		localStorage.removeItem('otp_verified');

	}

	RedirectToHomePage=()=>{
		if(this.state.redirectStatus==true)
		{
			return (
					<Navigate to="/" />
					);
		}
	}

 render(){
 	return(
 		<Fragment>
 			<title>ইমেইল যাচাই</title>
 			<NavBar/>
			<div className="user-page-main auth-page-main">
 			<EmailVerify/>
 			<Footer/>  
			</div>
			{this.RedirectToHomePage()}
 		</Fragment>
 		)
 }
}
export default EmailPage;
import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import MyNotification from '../components/MyNotification';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class MyNotificationPage extends React.Component{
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
 			<title>আমার সব বার্তার তালিকা</title>
 			<NavBar/>
			<div className="user-page-main">
 				<MyNotification/>
 			<Footer/>
			</div>
 			 {this.RedirectToLoginPage()}
 		</Fragment>
 		)
 }
}
export default MyNotificationPage;
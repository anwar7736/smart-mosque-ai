import React, {Component, Fragment} from 'react';
import NavBar from '../components/Navbar';
import Profile from '../components/profile';
import Footer from '../components/footer';
import {Navigate} from 'react-router-dom';

class ProfilePage extends React.Component{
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
 			<title>আমার প্রোফাইল</title>
 			<NavBar/>
			<div className="user-page-main">
 			<Profile/>
 			<Footer/>
			</div>
		  {this.RedirectToLoginPage()}
 		</Fragment>
 		)
 }
}
export default ProfilePage;
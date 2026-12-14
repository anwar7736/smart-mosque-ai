import React, {Component, Fragment} from 'react';
import Loading from '../components/loadingDiv';
import Error from '../components/wentWrong';
import {Button, Container, Form} from 'react-bootstrap';
import SideBar from '../components/SideBar';
import Axios from 'axios';
import cogoToast from '../../utils/cogoToast';
import {Link} from "react-router-dom";
import {Navigate} from 'react-router-dom';
import API from './../api/api';
import {getFieldErrors, getFormError} from '../../utils/formValidation';


class OTPVerify extends Component {
	constructor(){
		super()
		this.state = {
			email : '',
            redirectStatus : false,
            status : false,
            redirectForget : false,
            isDisabled : true,
            totalSec : 300,
            verifyBtn : 'OTP যাচাই করুন',
            count_down : '',
            errors : {},
            formError : '',

		}
	}
	componentDidMount(){
        let user = localStorage.getItem('login');
        if(user!==null)
        {
            this.setState({redirectStatus: true});
        }
        let verified_email = localStorage.getItem('email_verified');
        if(verified_email==null)
        {
            this.setState({status:true});
        }
        else
        {
            this.setState({email : verified_email});
        }

        const timer = setInterval(this.countDown,1000); 
        Axios.post(API.GetOTPExpiration, {email : verified_email})
        .then(response=>{
            if(response.data < 0)
            {
                this.setState({status : true});
            }
            else{
                this.setState({totalSec : response.data});
            }
            
        })
        .catch(error=>{

        })    
        

    }

    componentWillUnmount()
    {
        clearInterval(this.timer);
    }

    countDown=()=>{
    var totalSec = this.state.totalSec;
     var min = Math.floor(totalSec / 60);
     var sec = (totalSec % 60);
     if(min < 10)
     {
         min = '0' + min;
     }

     if(sec < 10)
     {
         sec = '0' + sec;
     }
     if(totalSec==0)
     {
       clearInterval(totalSec);
       return this.setState({status : true, totalSec : ''});
     }
     else{
           this.setState({'count_down':  min + ':' + sec}); 
           this.state.totalSec--;
     }
   
     }

    OTPChange=(e)=>{
        let otp = e.target.value;
        this.setState({
            otp,
            errors: {...this.state.errors, otp: otp.length === 6 ? '' : (otp ? 'OTP must be 6 digits.' : '')},
            formError: '',
        });
        if(otp.length===6)
        {
            this.setState({isDisabled:false});
        }
        else
        {
            this.setState({isDisabled:true});
        }
    }
    OTPVerify=(e)=>{
        e.preventDefault();
        var email = this.state.email;
        var otp = this.state.otp;
        if (!/^\d{6}$/.test(otp || '')) {
            this.setState({errors: {...this.state.errors, otp: '৬ অঙ্কের OTP লিখুন।'}});
            return;
        }

            Axios.post(API.OTPVerification, {email:email, otp : otp})
            .then(response=>{
                if(response.status==200 && response.data.reset_token)
                {
                    cogoToast.success('OTP সফলভাবে যাচাই হয়েছে');
                    setTimeout(()=>{
                        localStorage.setItem('otp_verified', email);
                        sessionStorage.setItem('password_reset_token', response.data.reset_token);
                        localStorage.removeItem('email_verified');
                        this.setState({redirectForget:true});
                    },1000);
                }
                else
                {
                    this.setState({errors: {otp: 'OTP কোডটি সঠিক নয়।'}});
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
    
        RedirectToEmailVerify=()=>{
            if(this.state.status===true)
            {
                return(
                    <Navigate to="/admin/email_verification" />
                )
            }
        } 
        RedirectToForgetPassword=()=>{
            if(this.state.redirectForget===true)
            {
                return(
                    <Navigate to="/admin/forget_password" />
                )
            }
        } 
    RedirectToHome=()=>{
        if(this.state.redirectStatus===true)
        {
            return(
                <Navigate to="/admin" />
            )
        }
    }
    render(){
        return (
            <Fragment>
                <SideBar title="OTP যাচাই">
                    <Container className="login-page-card animated zoomIn">
                               <h2 className="text-center text-danger">ধাপ ০২ : OTP যাচাই</h2>
                             <p>এই ইমেইলে ৬ অঙ্কের OTP পাঠানো হয়েছে : {this.state.email}</p><hr/>
                             <p>এই OTP-এর মেয়াদ শেষ হবে <span id="count_down" className="text-danger">{this.state.count_down}</span>-এর মধ্যে</p>
                             <hr/>
                                <Form onSubmit={this.OTPVerify}>
                                    <Form.Group className="mb-3" controlId="formBasicEmail">
                                        <Form.Label>OTP কোড</Form.Label>
                                        <Form.Control type="text" inputMode="numeric" maxLength="6" isInvalid={Boolean(this.state.errors.otp)} aria-invalid={Boolean(this.state.errors.otp)} onChange={this.OTPChange} placeholder="আপনার সঠিক OTP কোড লিখুন...."/>
                                        {this.state.errors.otp && <Form.Control.Feedback type="invalid">{this.state.errors.otp}</Form.Control.Feedback>}
                                    </Form.Group>
                                    {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                                    <Button className="btn-block mb-2" variant="danger" type="submit" disabled={this.state.isDisabled}>
                                        NEXT
                                    </Button>
                                    <div className="text-center text-danger">
                                        <span ><Link to="/admin/login">লগইনে ফিরে যান</Link></span>
                                    </div>
                                </Form>
                    </Container>
                </SideBar>
                {this.RedirectToForgetPassword()}
                {this.RedirectToEmailVerify()}
                {this.RedirectToHome()}
            </Fragment>
        );
    	
     }
    
}

export default OTPVerify;

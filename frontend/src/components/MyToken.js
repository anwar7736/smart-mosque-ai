import React, {Component, Fragment} from 'react';
import {Container} from "react-bootstrap";
import API from '../api/API';
import Axios from 'axios';
import TokenCard from './TokenCard';

class Profile extends Component {
       state = {
            name : '',
            token_no : '',
            email : '',
            phone : '',
            previewImg : '',
            reg_date : '',
            btn : '',
        }
    componentDidMount(){
        let user_id= localStorage.getItem('id');
        Axios.get(API.GetUserProfile+"/"+user_id)
        .then(response=>{
            if(response.status===200)
            {
                this.setState({
                    name : response.data['name'],
                    token_no : response.data['token_no'],
                    email : response.data['email'],
                    phone : response.data['phone'],
                    previewImg : response.data['photo'],
                    reg_date : response.data['reg_date']
                })
            }
        })
        .catch(error=>{

        });
        
        Axios.get(API.GetShopName)
        .then(response=>{
            localStorage.setItem('shop_name', response.data[0]['shop_name']);
        })
        .catch(error=>{

        });
        
     }
     printToken=()=>{ 
     	this.setState({btn : 'd-none'})
     	window.print();
     	this.setState({btn : ''})
     }
    render() {
    	const {name, token_no, email, phone, previewImg, reg_date, btn} = this.state;
        return (
            <Fragment>
    	        <Container className="token-page animated zoomIn">
    	            <div className="token-page-heading">
    	                <div>
    	                    <p className="token-page-eyebrow">সদস্যতা</p>
    	                    <h1>আমার টোকেন</h1>
    	                    <p className="token-page-description">আপনার মসজিদ সদস্যতার বিবরণ।</p>
                        </div>
    	                <button onClick={this.printToken} className={`${btn} btn btn-success no-print`}>
    	                    টোকেন প্রিন্ট করুন
    	                </button>
    	            </div>

                    <TokenCard
                        shopName={localStorage.getItem('shop_name') || 'Smart MosqueAI'}
                        name={name}
                        tokenNo={token_no}
                        email={email}
                        phone={phone}
                        regDate={reg_date}
                        photo={previewImg}
                    />
    	        </Container>
            </Fragment>
        );
    }
}

export default Profile;
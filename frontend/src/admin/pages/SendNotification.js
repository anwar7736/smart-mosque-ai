import React, {Component, Fragment} from 'react';
import {Button, Card, Col, Container, Modal, Row} from "react-bootstrap";
import cogoToast from '../../utils/cogoToast';
import API from './../api/api';
import {Navigate} from 'react-router-dom';
import {Link} from "react-router-dom";
import Axios from 'axios';
import SideBar from '../components/SideBar';
import confirmAction from '../../utils/confirmAction';
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import RichTextEditor from '../../components/RichTextEditor';
import {getFieldErrors, getFormError} from '../../utils/formValidation';
import {getCurrentMonthDateRange} from '../../utils/dateRange';

function hasRichTextContent(value) {
	return value.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ' ').trim().length > 0;
}

class SendNotification extends React.Component{
	state = {
		showReceiver : 'd-none',
		activeTab : 'database',
		customChecked : false,
		allChecked : true,
		redirectStatus : false,
		name : '',
		author_name  : '',
		msg_title : '',
		msg_body : '',
		email_body : '',
		sender_mobile : '',
		sender_email : '',
		receivers : '',
		data : [],
		...getCurrentMonthDateRange(),
		filterError : '',
		showSendModal : false,
		show : false,
		editID : '',
		errors : {},
		formError : '',
	}

	componentDidMount()
	{
		 let user = localStorage.getItem('login');
		 let id = localStorage.getItem('id');
		 let email = localStorage.getItem('email');
		 let phone = localStorage.getItem('phone');
        if(user==null)
        {
            this.setState({redirectStatus: true});
        }
        else{
			this.setState({sender_email:email, sender_mobile:phone});
        }

        if (id) this.filterByDate();
	}

	filterByDate=()=>{
		const id = localStorage.getItem('id');
		const {from_date, to_date} = this.state;
		if (!from_date || !to_date) {
			this.setState({filterError: 'বার্তার ইতিহাস ফিল্টার করতে দুটি তারিখ নির্বাচন করুন।'});
			return;
		}
		if (from_date > to_date) {
			this.setState({filterError: 'শুরুর তারিখ শেষ তারিখের আগে বা সমান হতে হবে।'});
			return;
		}
		this.setState({filterError: ''});
		Axios.get(API.GetAllNotificationForAdmin + id, {params: {from_date, to_date}})
			.then((response) => this.setState({data: response.data}))
			.catch((error) => this.setState({filterError: getFormError(error, 'বার্তার ইতিহাস লোড করা যায়নি।')}));
	}

	handleDateFilterChange=(field, value)=>{
		this.setState({[field]: value}, this.filterByDate);
	}

	resetDateFilter=()=>{
		this.setState({...getCurrentMonthDateRange(), filterError: ''}, this.filterByDate);
	}

	SendMessage=(e)=>{
		e.preventDefault();
		const {msg_title, msg_body} = this.state;

		const errors = {};
		if (!msg_title.trim()) errors.msg_title = 'বার্তার শিরোনাম লিখুন।';
		if (!hasRichTextContent(msg_body)) errors.msg_body = 'আপনার বার্তা লিখুন।';
		this.setState({errors, formError: ''});
		if (Object.keys(errors).length) return;

			this.setState({submitBtn : 'পাঠানো হচ্ছে...', isDisabled : true});
			let MyForm = new FormData();
			MyForm.append('msg_title', msg_title);
			MyForm.append('msg_body', msg_body);
			Axios.post(API.SendMessage, MyForm)
	                 .then(response=>{
	                   if(response.status === 200 && response.data === 1)
	                   {
	                   		cogoToast.success('বার্তা পাঠানো হয়েছে।');
							this.closeSendModal();
							   this.filterByDate();
	                   }
	                   else
	                   {
							this.setState({
								submitBtn : 'Submit', 
								isDisabled : false,
								formError: 'বিজ্ঞপ্তি পাঠানো যায়নি। আবার চেষ্টা করুন।',
							});
	                   }
	                 })
	                 .catch(error=>{
						const fieldErrors = getFieldErrors(error);
						this.setState({
							submitBtn: 'Submit',
							isDisabled: false,
							errors: fieldErrors,
							formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
						});
	                 })
	}

	sendEmail=(e)=>{
		e.preventDefault();

		const {receivers, msg_title, email_body, customChecked} = this.state;
		const errors = {};
		if (!msg_title.trim()) errors.msg_title = 'বার্তার শিরোনাম লিখুন।';
		if (!hasRichTextContent(email_body)) errors.email_body = 'আপনার বার্তা লিখুন।';
		if (customChecked && !receivers.trim()) errors.receivers = 'কমপক্ষে একজন প্রাপকের ইমেইল লিখুন।';
		else if (customChecked && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(receivers)) errors.receivers = 'সঠিক ইমেইল ঠিকানা লিখুন।';
		this.setState({errors, formError: ''});
		if (Object.keys(errors).length) return;

			let myForm = new FormData();
		 	myForm.append('msg_title', msg_title);
			myForm.append('msg_body', email_body);
		 	myForm.append('receivers', 'ForAllUser');

			 // if(receivers.length==0)
			 // {
			 // 	myForm.append('receivers', 'ForAllUser');
			 // }

			 // else{
			 // 		myForm.append('receivers', receivers);
			 // }

			 Axios.post(API.SendEmailNotification, myForm)
			 	.then(res=>{
			 		if(res.status === 200 && res.data === 1)
			 		{
			 			cogoToast.success('বার্তা পাঠানো হয়েছে...');
						this.closeSendModal();
						this.filterByDate();
			 		}
			 		else {
						this.setState({formError: 'বিজ্ঞপ্তি পাঠানো যায়নি। আবার চেষ্টা করুন।'});
			 		}
			 	})
			 	.catch(err=>{
					const fieldErrors = getFieldErrors(err);
					this.setState({
						errors: fieldErrors,
						formError: Object.keys(fieldErrors).length ? '' : getFormError(err),
					});
			 	})



	}

	onshowReceivers=(action)=>
	{
		if(action==='custom')
	    {
	    	 this.setState({showReceiver : '', customChecked : true, allChecked : false});
	    }
	    else
	    {
	    	this.setState({showReceiver : 'd-none', customChecked : false, allChecked : true});
	    }
	}
    RedirectToLogin=()=>{
    if(this.state.redirectStatus===true)
    {
        return(
            <Navigate to="/admin/login" />
        )
    }
}

handleClose=()=>{
	this.setState({show:false});
	this.clearForm();
}

clearForm=()=>{
	this.setState({
		author_name : '',
		msg_title : '',
		msg_body : '',
		email_body: '',
		receivers : '',
		submitBtn: 'Submit',
		isDisabled: false,
		errors: {},
		formError: '',
	});
}

openSendModal=()=>{
	this.clearForm();
	this.setState({showSendModal: true, activeTab: 'database'});
}

closeSendModal=()=>{
	this.setState({showSendModal: false});
	this.clearForm();
}

editIconOnClick=(id)=>{
	this.setState({editID : id, errors: {}, formError: ''});
	Axios.get(API.GetNotification + id)
	.then(res=>{
		const notification = res.data?.[0];
		if (!notification) {
			cogoToast.error('বিজ্ঞপ্তি লোড করা যায়নি।');
			return;
		}
		this.setState({
			author_name : notification.author_name,
			msg_title : notification.msg_title,
			msg_body : notification.msg_body,
			show: true,
		});
	}).
	catch(error=>{
		cogoToast.error(getFormError(error, 'বিজ্ঞপ্তি লোড করা যায়নি।'));
	});
}

deleteIconOnClick=(id)=>{
	Axios.delete(API.DeleteNotification + id)
	.then(res=>{
		if(res.status == 200 && res.data == 1)
			{
				cogoToast.success('বিজ্ঞপ্তি মুছে ফেলা হয়েছে!');
				this.componentDidMount();
			}
			else{
				cogoToast.error('কিছু একটা সমস্যা হয়েছে!');
			}
	})
	.catch(err=>{
		cogoToast.error('কিছু একটা সমস্যা হয়েছে।');
	});
}

EditNotification=()=>{
	const{editID, author_name, msg_title, msg_body} = this.state;
	const errors = {};
	if (!author_name.trim()) errors.author_name = 'লেখকের নাম লিখুন।';
	if (!msg_title.trim()) errors.msg_title = 'বার্তার শিরোনাম লিখুন।';
	if (!hasRichTextContent(msg_body)) errors.msg_body = 'আপনার বার্তা লিখুন।';
	this.setState({errors, formError: ''});
	if (Object.keys(errors).length) return;

			let myForm = new FormData();
			myForm.append('notify_id', editID);
			myForm.append('author_name', author_name);
			myForm.append('msg_title', msg_title);
			myForm.append('msg_body', msg_body);
		Axios.post(API.EditNotification, myForm)
		.then(res=>{
			if(res.status == 200 && res.data == 1)
			{
				cogoToast.success('বিজ্ঞপ্তি হালনাগাদ করা হয়েছে');
				this.clearForm();
				this.handleClose();
				this.componentDidMount();
			}
			else{
				this.setState({formError: 'বিজ্ঞপ্তি হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।'});
			}
		})
		.catch(err=>{
			const fieldErrors = getFieldErrors(err);
			this.setState({
				errors: fieldErrors,
				formError: Object.keys(fieldErrors).length ? '' : getFormError(err),
			});
		})
}

 render(){
		const {data, show, showSendModal, showReceiver, customChecked, allChecked, author_name, msg_title, msg_body, sender_email, sender_mobile, receivers, from_date, to_date, filterError} = this.state;
 	const columns = [
            {
                name: 'লেখক',
                selector: 'author_name',
                sortable: true,

            },
            {
                name: 'শিরোনাম',
                selector: row => row.msg_title,
                sortable: true,
                cell: row => (
					<Link
						to={`/admin/notification/${row.id}`}
						state={{backTo: '/admin/send_notification'}}
						className="notification-table-title"
					>
						{row.msg_title}
					</Link>
				),
            },
            {
                name: 'তারিখ',
                selector: 'create_date',
                sortable: true,
            }, 
            {
                name: 'কার্যক্রম',
                selector: 'id',
                sortable: false,
                width: '104px',
                minWidth: '104px',
                cell: row => (
                    <div className="table-action-group">
                        <button type="button" onClick={this.editIconOnClick.bind(this,row.id)} className="table-action-button table-action-success" title="বিজ্ঞপ্তি সম্পাদনা" aria-label="বিজ্ঞপ্তি সম্পাদনা">
                            <i className="fa fa-edit"/>
                        </button>
                        <button type="button" onClick={async()=>{
                            if(await confirmAction({title: 'এই বার্তাটি মুছবেন?', text: 'এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।', confirmButtonText: 'বার্তা মুছুন'})) {
                                this.deleteIconOnClick(row.id);
                            }
                        }} className="table-action-button table-action-danger" title="বিজ্ঞপ্তি মুছুন" aria-label="বিজ্ঞপ্তি মুছুন">
                            <i className="fa fa-trash-alt"/>
                        </button>
                    </div>
                )
            },
        ];
 	return(
 		<Fragment>
		<SideBar title="বার্তা">
			<div className="animated zoomIn">
				<div className="container-fluid p-3 p-md-4">
			<div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2">
				<h4 className="text-danger mb-0">বার্তা</h4>
				<Button variant="primary" size="sm" className="message-send-trigger align-self-end" onClick={this.openSendModal}>বার্তা পাঠান</Button>
			</div>
			<hr/>
			<Modal centered scrollable animation={false} size="lg" show={showSendModal} onHide={this.closeSendModal}>
				<Modal.Header closeButton>
					<Modal.Title>বার্তা পাঠান</Modal.Title>
				</Modal.Header>
				<Modal.Body>
			  <div className="notification-tabs" role="tablist" aria-label="বিজ্ঞপ্তি পাঠানোর পদ্ধতি">
			    {[
					{key: 'database', label: 'অ্যাপের মধ্যে বার্তা'},
					{key: 'email', label: 'ইমেইল'},
					{key: 'sms', label: 'SMS'},
				].map(({key, label}) => (
					<button
						key={key}
						id={`notification-tab-${key}`}
						type="button"
						role="tab"
						aria-selected={this.state.activeTab === key}
						aria-controls={`notification-panel-${key}`}
						className={`notification-tab${this.state.activeTab === key ? ' active' : ''}`}
						onClick={() => this.setState({activeTab: key, errors: {}, formError: ''})}
					>
						{label}
					</button>
				))}
			  </div>

			{this.state.activeTab === 'database' && (
			<div id="notification-panel-database" className="notification-panel" role="tabpanel" aria-labelledby="notification-tab-database" tabIndex={0}>
				<br/>
			  <h5><center>ডেটাবেজ দিয়ে বিজ্ঞপ্তি পাঠান</center></h5>
			 <hr/>
			   <form id="database-notification-form" method="POST" onSubmit={this.SendMessage}>
			      <div className="form-group">
			        <label htmlFor="database-title">বার্তার শিরোনাম :</label>
			        <input type="text" className={`form-control ${this.state.errors.msg_title ? 'is-invalid' : ''}`} aria-invalid={Boolean(this.state.errors.msg_title)} value={msg_title} onChange={(e)=>this.setState({msg_title:e.target.value, errors: {...this.state.errors, msg_title: ''}, formError: ''})} placeholder="বার্তার শিরোনাম লিখুন..." id="database-title"/>
					{this.state.errors.msg_title && <p className="field-error" role="alert">{this.state.errors.msg_title}</p>}
			      </div>
			      <div className="form-group">
			        <label htmlFor="database-body">বার্তার মূল অংশ :</label>
					<RichTextEditor id="database-body" value={msg_body} invalid={Boolean(this.state.errors.msg_body)} onChange={(value)=>this.setState({msg_body:value, errors: {...this.state.errors, msg_body: ''}, formError: ''})}/>
					{this.state.errors.msg_body && <p className="field-error" role="alert">{this.state.errors.msg_body}</p>}
			      </div>
				  {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
			      <div className="notification-form-actions message-form-actions d-flex align-items-center gap-2 mt-3">
				    <button type="button" onClick={this.clearForm} className="btn btn-outline-secondary">মুছুন</button>
			      </div>
			    </form>   


			</div>
			)}

			{this.state.activeTab === 'email' && (
			<div id="notification-panel-email" className="notification-panel" role="tabpanel" aria-labelledby="notification-tab-email" tabIndex={0}>
					<br/>
			   <h5><center>ইমেইল দিয়ে বিজ্ঞপ্তি পাঠান</center></h5>
			    <hr/>
			  <form id="email-notification-form" method="POST" onSubmit={this.sendEmail}>
			      <div className="form-group">
			        <label htmlFor="email-sender">প্রেরক :</label>
			        <input type="email" className="form-control" value={sender_email}  disabled placeholder="প্রেরকের ইমেইল ঠিকানা..." id="email-sender"/>
			      </div>
			      {/*
			      	<div class="form-group">
			        <label for="name">To :</label>
			        <label>
			        	<input type="radio" className="ml-3" checked={customChecked} name="via" onClick={(e)=>this.onshowReceivers('custom')} id="custom" value=""/> নির্দিষ্ট
			        </label>
			        <label>
			        	<input type="radio" className="ml-3" checked={allChecked} name="via" onClick={(e)=>this.onshowReceivers('all')} id="all" value=""/> সবাই
			        </label>
			        <input type="text" className={showReceiver + " form-control"} value={receivers}  onChange={(e)=>this.setState({receivers:e.target.value})} placeholder="প্রাপকের ইমেইল ঠিকানা লিখুন..." id="name"/>
			      </div>
			      */}
			      <div className="form-group">
			        <label htmlFor="email-title">বার্তার শিরোনাম :</label>
			        <input type="text" className={`form-control ${this.state.errors.msg_title ? 'is-invalid' : ''}`} aria-invalid={Boolean(this.state.errors.msg_title)} value={msg_title} onChange={(e)=>this.setState({msg_title:e.target.value, errors: {...this.state.errors, msg_title: ''}, formError: ''})} placeholder="বার্তার শিরোনাম লিখুন..." id="email-title"/>
					{this.state.errors.msg_title && <p className="field-error" role="alert">{this.state.errors.msg_title}</p>}
			      </div>
			      <div className="form-group">
			        <label htmlFor="email-body">বার্তার মূল অংশ :</label>
			        <RichTextEditor id="email-body" value={this.state.email_body} invalid={Boolean(this.state.errors.email_body)} onChange={(value)=>this.setState({email_body:value, errors: {...this.state.errors, email_body: ''}, formError: ''})}/>
					{this.state.errors.email_body && <p className="field-error" role="alert">{this.state.errors.email_body}</p>}
			      </div>
				  {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
			      <div className="notification-form-actions message-form-actions d-flex align-items-center gap-2 mt-3">
			        <button type="button" onClick={this.clearForm} className="btn btn-outline-secondary">মুছুন</button>
			      </div>
			    </form> 
			</div>
			)}
		{this.state.activeTab === 'sms' && (
		<div id="notification-panel-sms" className="notification-panel" role="tabpanel" aria-labelledby="notification-tab-sms" tabIndex={0}>
					<br/>
			   <h5><center>SMS দিয়ে বিজ্ঞপ্তি পাঠান</center></h5>
			    <hr/>
			  <div className="notification-unavailable" role="status">
				  SMS delivery এখনও কনফিগার করা হয়নি। টেক্সট বার্তা পাঠানোর আগে SMS প্রদানকারী কনফিগার করুন।
			  </div>
			</div>
			)}
					</Modal.Body>
					<Modal.Footer>
						<Button variant="danger" onClick={this.closeSendModal}>বন্ধ করুন</Button>
						{this.state.activeTab === 'database' && (
                            <Button variant="success" type="submit" form="database-notification-form" disabled={this.state.isDisabled}>
                                পাঠান
                            </Button>
                        )}
                        {this.state.activeTab === 'email' && (
                            <Button variant="success" type="submit" form="email-notification-form" disabled={this.state.isDisabled}>
                                পাঠান
                            </Button>
                        )}
					</Modal.Footer>
				</Modal>
		<div>
			<div className="m-4">
				<h4 className="text-danger"><center>বার্তার ইতিহাস</center></h4><hr/>
				  <div className="report-date-filters">
					<label>শুরু <input value={from_date} onChange={(event)=>this.handleDateFilterChange('from_date', event.target.value)} className="form-control form-control-sm" type="date"/></label>
					<label>শেষ <input value={to_date} onChange={(event)=>this.handleDateFilterChange('to_date', event.target.value)} className="form-control form-control-sm" type="date"/></label>
					<button type="button" onClick={this.resetDateFilter} className="btn btn-sm btn-outline-secondary">তারিখ রিসেট করুন</button>
					{filterError && <p className="field-error w-100" role="alert">{filterError}</p>}
				  </div>
				  <ResponsiveDataTable
	                noHeader={true}
	                paginationPerPage={5}
	                pagination={true}
	                columns={columns}
	                data={data} />
			</div>
			</div>
			</div>
			</div>
 		</SideBar>
        <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">বিজ্ঞপ্তি সম্পাদনা</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label"><b>লেখকের নাম</b></label>
                        <input value={author_name} disabled className="form-control form-control-sm" type="text"/>
						{this.state.errors.author_name && <p className="field-error" role="alert">{this.state.errors.author_name}</p>}
                        <label className="form-label"><b>বার্তার শিরোনাম</b></label>
                        <textarea value={msg_title} aria-invalid={Boolean(this.state.errors.msg_title)} onChange={(e)=>this.setState({msg_title:e.target.value, errors: {...this.state.errors, msg_title: ''}, formError: ''})} className={`form-control form-control-sm ${this.state.errors.msg_title ? 'is-invalid' : ''}`} type="text"/>
						{this.state.errors.msg_title && <p className="field-error" role="alert">{this.state.errors.msg_title}</p>}
                         <label className="form-label"><b>বার্তার মূল অংশ</b></label>
                        <RichTextEditor id="notification-edit-body" value={msg_body} invalid={Boolean(this.state.errors.msg_body)} onChange={(value)=>this.setState({msg_body:value, errors: {...this.state.errors, msg_body: ''}, formError: ''})}/>
						{this.state.errors.msg_body && <p className="field-error" role="alert">{this.state.errors.msg_body}</p>}
						{this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                        
                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleClose}>
                            বন্ধ করুন
                        </Button>
                        <button  className="btn btn-sm btn-success"  onClick={this.EditNotification}>
                            হালনাগাদ
                        </button>
                    </Modal.Footer>
            </Modal>
 		 {this.RedirectToLogin()}
 		</Fragment>
 		)
 	
 }
}
export default SendNotification;
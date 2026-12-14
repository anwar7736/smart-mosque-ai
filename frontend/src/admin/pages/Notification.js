import React, {Component} from 'react';
import cogoToast from '../../utils/cogoToast';
import API from './../api/api';
import {Link, useNavigate} from 'react-router-dom';
import Axios from 'axios';
import SideBar from '../components/SideBar';
import {getFormError} from '../../utils/formValidation';
import confirmAction from '../../utils/confirmAction';

class NotificationContent extends React.Component{
	state = {
		user_id : '',
		notification_list : [],
		deletingNotificationId: null,
	}
	componentDidMount(){
		 const user_id = localStorage.getItem('id');
		 this.setState({user_id: user_id});
		 Axios.get(API.GetAdminNotificationByUser + user_id)
		 .then(res=>{
		 	this.setState({notification_list : res.data});
		 })
		 .catch(err=>{
		 	cogoToast.error('কিছু একটা সমস্যা হয়েছে।');
		 })
	}

	changeStatus=async (id, status)=>{
		const {user_id} = this.state;
		const notification_id = id;
		if(status !== 'Read')
		{
		 await Axios.get(API.SetReadStatus + user_id + "/" + notification_id);
			this.setState(({notification_list}) => ({
					notification_list: notification_list.map(notification =>
						notification.notification_id === id ? {...notification, status: 'Read'} : notification
					),
				}));
		}
	}

	openNotification=async (event, id, status)=>{
		if(status === 'Read') return;
		event.preventDefault();
		try {
			await this.changeStatus(id, status);
		} catch (error) {
			cogoToast.error('বিজ্ঞপ্তিটিকে পড়া হিসেবে চিহ্নিত করা যায়নি।');
		}
		this.props.navigate(`/admin/notification/${id}`);
	}

	removeNotification=async (id)=>{
		if (this.state.deletingNotificationId !== null) return;
		const confirmed = await confirmAction({
			title: 'এই বিজ্ঞপ্তি সরাতে চান?',
			text: 'এটি আপনার ইনবক্স থেকে বিজ্ঞপ্তিটি সরিয়ে দেবে।',
			confirmButtonText: 'বিজ্ঞপ্তি সরান',
		});
		if (!confirmed || this.state.deletingNotificationId !== null) return;
		this.setState({deletingNotificationId: id});
		try {
			const {data} = await Axios.delete(API.RemoveAdminInboxNotification + id);
			if (data?.deleted !== true) throw new Error('বিজ্ঞপ্তিটি সরানো যায়নি।');
			this.setState(({notification_list}) => ({
				notification_list: notification_list.filter(
					notification => notification.notification_id !== id
				),
			}));
			cogoToast.success('আপনার ইনবক্স থেকে বিজ্ঞপ্তিটি সরানো হয়েছে।');
		} catch (error) {
			cogoToast.error(getFormError(error, 'এই বিজ্ঞপ্তিটি সরানো যায়নি।'));
		} finally {
			this.setState({deletingNotificationId: null});
		}
	}
	render(){
		const {notification_list, deletingNotificationId} = this.state;
		const notification_item = notification_list.map((notification)=>{
			return (
					<div className="row m-2 animated zoomIn" key={notification.notification_id}>
						<div class="col-md-6 offset-md-3">
							<div className="card">
								<div className={notification.status === 'Unread' || notification.status === 'Latest' ? 'unread-msg' : ''}></div>
								<div className="card-body">
									<Link
										to={`/admin/notification/${notification.notification_id}`}
										className="notification-list-link"
										onClick={(event) => this.openNotification(
											event,
											notification.notification_id,
											notification.status
										)}
									>
										<p className="text-dark">অবস্থা : {notification.status}</p>
										<p className="text-success">লেখক : {notification.author_name}</p>
										<p className="text-danger">শিরোনাম : {notification.msg_title}</p>
										<p className="text-muted">প্রকাশের তারিখ ও সময় : {notification.create_date} | {notification.create_time}</p>
									</Link>
									<button
										type="button"
										onClick={() => this.removeNotification(notification.notification_id)}
										className="btn btn-sm btn-danger"
										disabled={deletingNotificationId !== null}
									>
										{deletingNotificationId === notification.notification_id ? 'সরানো হচ্ছে…' : 'সরান'}
									</button>
								</div>
							</div>
						</div>
					</div>
	

				);
		})
		return(
				<>
				<SideBar title="বিজ্ঞপ্তি">
					<h2 className="text-center m-3 text-danger">সদস্যদের সব বিজ্ঞপ্তি</h2>
					{notification_item}
				</SideBar>
				</>
			);
	}
}

export default function Notification() {
	const navigate = useNavigate();
	return <NotificationContent navigate={navigate}/>;
}
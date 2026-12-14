import React, {Component} from 'react';
import cogoToast from '../utils/cogoToast';
import API from '../api/API';
import {Link, useNavigate} from 'react-router-dom';
import Axios from 'axios';
import ResponsiveDataTable from './ResponsiveDataTable';

class AdminNotificationContent extends React.Component{
	state = {
		user_id : '',
		notification_list : [],
	}
	componentDidMount(){
		 const user_id = localStorage.getItem('id');
		 this.setState({user_id: user_id});
		 Axios.get(API.GetAdminNotification + "/" + user_id)
		 .then(res=>{
		 	this.setState({notification_list : res.data});
		 })
		 .catch(err=>{
		 	
		 })
	}

	changeStatus=async (id)=>{
		const {user_id} = this.state;
		const notification_id = id;
		await Axios.get(API.SetReadStatus + "/" + user_id + "/" + notification_id);
		this.setState(({notification_list}) => ({
			notification_list: notification_list.map(notification =>
				notification.notification_id === id ? {...notification, status: 'Read'} : notification
			),
		}));
	}

	openNotification=async (event, id)=>{
		event.preventDefault();
		if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
			cogoToast.error('এই বিজ্ঞপ্তিটি পাওয়া যায়নি।');
			return;
		}
		try {
			await this.changeStatus(id);
		} catch (error) {
			cogoToast.error('বিজ্ঞপ্তিটি পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।');
		}
		this.props.navigate(`/notification/${id}`, {state: {backTo: '/admin_notification'}});
	}

	render(){
		const {notification_list} = this.state;
		const getNotificationId = (notification) => {
			const id = Number(notification.notification_id);
			return Number.isSafeInteger(id) && id > 0 ? id : null;
		};
		const notificationLink = (notification, id, child) => id ? (
			<Link
				to={`/notification/${id}`}
				state={{backTo: '/admin_notification'}}
				className="notification-list-link"
				onClick={(event) => this.openNotification(event, id)}
			>
				{child}
			</Link>
		) : child;
		const columns = [
			{
				name: 'Status',
				selector: row => row.status || '',
				sortable: true,
				format: row => (
					<span className={`notification-status-badge ${row.status === 'Unread' || row.status === 'Latest' ? 'is-unread' : ''}`}>
						{row.status}
					</span>
				),
			},
			{
				name: 'Author',
				selector: row => row.author_name || '',
				sortable: true,
			},
			{
				name: 'Title',
				selector: row => row.msg_title || '',
				sortable: true,
				format: (row) => {
					const id = getNotificationId(row);
					return notificationLink(
						row,
						id,
						<span className="notification-table-title">{row.msg_title}</span>
					);
				},
			},
			{
				name: 'Published',
				selector: row => `${row.create_date || ''} ${row.create_time || ''}`.trim(),
				sortable: true,
			},
		];
		return(
				<>
					<h2 className="text-center m-3 text-danger">অ্যাডমিনের সব বিজ্ঞপ্তি</h2>
					<div className="notification-table-wrap">
						<ResponsiveDataTable
							columns={columns}
							data={notification_list}
							keyField="id"
							paginationPerPage={5}
							paginationRowsPerPageOptions={[5, 10, 20, 50]}
							noDataComponent="দেখানোর মতো কোনো বিজ্ঞপ্তি নেই।"
						/>
					</div>
				</>
			);
	}
}

export default function AdminNotification() {
	const navigate = useNavigate();
	return <AdminNotificationContent navigate={navigate}/>;
}
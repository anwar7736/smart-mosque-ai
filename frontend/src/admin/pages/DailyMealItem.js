import React, {Component, Fragment} from 'react';
import {Button, Modal} from 'react-bootstrap';
import cogoToast from '../../utils/cogoToast';
import API from './../api/api';
import {Navigate} from 'react-router-dom';
import Axios from 'axios';
import SideBar from '../components/SideBar';
import {getFieldErrors, getFormError} from '../../utils/formValidation';
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import formatBanglaTime from '../../utils/formatBanglaTime';
import confirmAction from '../../utils/confirmAction';

const WEEK_DAYS = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'];

class DailyMealItem extends React.Component{
	state = {
		data : [],
		loadError : '',
		btnText: 'সম্পাদনা',
		show : false,
		lunch_expiry_time : '',
		dinner_expiry_time : '',
		lunch_rate : '',
		lunch_rate_bangla : '',
		dinner_rate : '',
		dinner_rate_bangla : '',
		meal_rate_id : '',
		id : '',
		showMeal : '',
		itemAction: 'update',
		lunch_item : '',
		dinner_item : '',
		item_id : '',
		day : '',
		deletingItemId: null,
		redirectStatus : false,
		errors : {},
		formError : '',
		itemErrors : {},
		itemFormError : '',
		submittingRate : false,
		submittingItem : false,
	}
	componentDidMount(){
		this.setState({loadError: ''});
		let user = localStorage.getItem('login');
        if(user==null)
        {
            this.setState({redirectStatus: true});
        }

		this.loadMenus();

		Axios.get(API.GetMealRate)
		.then(res=>{
			if(res.status==200 && res.data!=0)
			{
				this.setState({
					lunch_expiry_time: res.data[0].lunch_expiry_time,
					dinner_expiry_time: res.data[0].dinner_expiry_time,
					lunch_rate: res.data[0].lunch_rate,
					lunch_rate_bangla: res.data[0].lunch_rate_bangla || '',
					dinner_rate: res.data[0].dinner_rate,
					dinner_rate_bangla: res.data[0].dinner_rate_bangla || '',
					meal_rate_id : res.data[0].id,
				});
			}
		})
		.catch(err=>{
			this.setState({loadError: err?.response?.data?.message || 'খাবারের মূল্য লোড করা যায়নি।'});
		});
	}

	loadMenus=()=>{
		this.setState({loadError: ''});
		Axios.get(API.TenantMealMenus)
		.then(res=>{
			this.setState({data: Array.isArray(res.data) ? res.data : []});
		})
		.catch(err=>{
			this.setState({loadError: err?.response?.data?.message || 'দৈনিক খাবারের মেনু লোড করা যায়নি।'});
		});
	}

	onMealEdit=()=>{
		const {lunch_expiry_time,dinner_expiry_time,lunch_rate, lunch_rate_bangla, dinner_rate, dinner_rate_bangla, meal_rate_id} = this.state;
		const errors = {};
		if (!lunch_expiry_time) errors.lunch_expiry_time = 'দুপুরের খাবারের সময়সীমা নির্বাচন করুন।';
		if (!dinner_expiry_time) errors.dinner_expiry_time = 'রাতের খাবারের সময়সীমা নির্বাচন করুন।';
		if (lunch_rate === '' || !Number.isFinite(Number(lunch_rate)) || Number(lunch_rate) < 0) {
			errors.lunch_rate = 'সঠিক দুপুরের খাবারের মূল্য লিখুন।';
		}
		if (dinner_rate === '' || !Number.isFinite(Number(dinner_rate)) || Number(dinner_rate) < 0) {
			errors.dinner_rate = 'সঠিক রাতের খাবারের মূল্য লিখুন।';
		}
		this.setState({errors, formError: ''});
		if (Object.keys(errors).length) return;
			this.setState({submittingRate: true});
			let myForm = new FormData();
			myForm.append('id', meal_rate_id);
			myForm.append('lunch_expiry_time', lunch_expiry_time);
			myForm.append('dinner_expiry_time', dinner_expiry_time);
			myForm.append('lunch_rate', lunch_rate);
			myForm.append('lunch_rate_bangla', lunch_rate_bangla);
			myForm.append('dinner_rate', dinner_rate);
			myForm.append('dinner_rate_bangla', dinner_rate_bangla);
			Axios.post(API.ChangeMealRate, myForm)
			.then(res=>{
				if(res.status==200 && res.data==1)
				{
					this.componentDidMount();
					cogoToast.success('মিল রেট পরিবর্তন করা হয়ে গেছে');
					this.handleClose();
				}
				else {
					this.setState({formError: 'খাবারের মূল্য হালনাগাদ করা যায়নি।'});
				}
				this.setState({submittingRate: false});
			})
			.catch(err=>{
				const fieldErrors = getFieldErrors(err);
				this.setState({
					errors: fieldErrors,
					formError: Object.keys(fieldErrors).length ? '' : getFormError(err),
					submittingRate: false,
				});
			})
	}
	onEditMealItem=()=>{
		const {item_id, itemAction, day, lunch_item, dinner_item} = this.state;
		const itemErrors = {};
		if (!day.trim()) itemErrors.day = 'সপ্তাহের দিন নির্বাচন করুন।';
		if (!lunch_item.trim()) itemErrors.lunch_item = 'দুপুরের খাবারের মেনু লিখুন।';
		if (!dinner_item.trim()) itemErrors.dinner_item = 'রাতের খাবারের মেনু লিখুন।';
		this.setState({itemErrors, itemFormError: ''});
		if (Object.keys(itemErrors).length) return;
			this.setState({submittingItem: true});
			const mealItem = {
				day: day.trim(),
				lunch_item: lunch_item.trim(),
				dinner_item: dinner_item.trim(),
			};
			const request = itemAction === 'create'
				? Axios.post(API.TenantMealMenus, mealItem)
				: Axios.put(`${API.TenantMealMenus}/${item_id}`, mealItem);
			request
			.then(res=>{
				if(res.status===200 || res.status===201)
				{
					this.loadMenus();
					cogoToast.success(itemAction === 'create' ? 'খাবারের মেন্যু যোগ করা হয়েছে' : 'খাবারের মেন্যু পরিবর্তন করা হয়েছে');
					this.handleItemClose();
				}
				else {
					this.setState({itemFormError: 'খাবারের মেনু হালনাগাদ করা যায়নি।'});
				}
				this.setState({submittingItem: false});
			}).catch(err=>{
				const fieldErrors = getFieldErrors(err);
				this.setState({
					itemErrors: fieldErrors,
					itemFormError: Object.keys(fieldErrors).length ? '' : getFormError(err),
					submittingItem: false,
				});
			})
	}

	handleClose=()=>{
        this.setState({show:false, errors: {}, formError: '', submittingRate: false});
    }

    handleOpen=()=>{
        this.setState({show:true, errors: {}, formError: ''});
    }

    handleItemOpen=(item)=>{
        this.setState({
			showMeal:true,
			itemAction: 'update',
			item_id: item.id,
			day: item.day,
			lunch_item: item.lunch_item,
			dinner_item: item.dinner_item,
			itemErrors: {},
			itemFormError: '',
		});
    }

	openCreateMenu=()=>{
		const {data} = this.state;
		const availableDays = WEEK_DAYS.filter((weekday) => (
			!data.some((item) => item.day.trim().toLowerCase() === weekday.toLowerCase())
		));
		this.setState({
			showMeal: true,
			itemAction: 'create',
			item_id: '',
			day: availableDays[0] || '',
			lunch_item: '',
			dinner_item: '',
			itemErrors: {},
			itemFormError: '',
		});
	}

	handleDeleteItem=async(item)=>{
		const confirmed = await confirmAction({
			title: 'খাবারের মেনু মুছবেন?',
			text: `The ${item.day} menu will be removed from this workspace.`,
			confirmButtonText: 'মেনু মুছুন',
		});
		if (!confirmed) return;

		this.setState({deletingItemId: item.id, itemFormError: ''});
		Axios.delete(`${API.TenantMealMenus}/${item.id}`)
		.then(()=>{
			this.loadMenus();
			cogoToast.success('খাবারের মেন্যু মুছে ফেলা হয়েছে');
		})
		.catch((err)=>{
			cogoToast.error(err?.response?.data?.message || 'খাবারের মেনু মুছে ফেলা যায়নি।');
		})
		.finally(()=>this.setState({deletingItemId: null}));
	}

    handleItemClose=()=>{
        this.setState({showMeal:false, itemErrors: {}, itemFormError: '', submittingItem: false, item_id: ''});
    }

   RedirectToLogin=()=>{
        if(this.state.redirectStatus===true)
        {
            return(
                <Navigate to="/admin/login" />
            )
        }
    }

 render(){
	const {data,btnText,show,lunch_expiry_time,dinner_expiry_time,lunch_rate, lunch_rate_bangla, dinner_rate, dinner_rate_bangla,showMeal, lunch_item, dinner_item, day, loadError, itemAction, submittingItem, itemErrors, itemFormError, deletingItemId} = this.state;
	const availableDays = WEEK_DAYS.filter((weekday) => (
		!data.some((item) => item.day.trim().toLowerCase() === weekday.toLowerCase())
	));
	const menuColumns = [
		{name: 'সিরিয়াল', selector: row => row.serial, sortable: true},
		{name: 'বার', selector: row => row.day, sortable: true},
		{name: 'দুপুরের মেন্যু', selector: row => row.lunch_item, sortable: true},
		{name: 'রাতের মেন্যু', selector: row => row.dinner_item, sortable: true},
		{
			name: 'একশন',
			selector: row => row.id,
			sortable: false,
			cell: row => (
				<div className="flex gap-2">
					<button type="button" onClick={()=>this.handleItemOpen(row)} className="btn btn-success btn-sm">পরিবর্তন</button>
					<button
						type="button"
						onClick={()=>this.handleDeleteItem(row)}
						disabled={deletingItemId === row.id}
						className="btn btn-danger btn-sm"
					>
						{deletingItemId === row.id ? 'মুছছে…' : 'মুছুন'}
					</button>
				</div>
			),
			exportable: false,
		},
	];
	const menuRows = data.map((item, index)=>({...item, serial: index + 1}));
	return(
		<Fragment>
		<SideBar title="দিনভিত্তিক খাবারের আইটেম">
			<div className="mt-3 animated zoomIn" style={{marginBottom:'100px'}}>
					{loadError && <div className="alert alert-danger" role="alert">{loadError}</div>}
					<center>
						<h6 className="text-muted">দুপুরের খাবার গ্রহণের শেষ সময়ঃ <span className="text-danger">{formatBanglaTime(lunch_expiry_time)}</span></h6><br/>
						<h6 className="text-muted">রাতের খাবার গ্রহণের শেষ সময়ঃ <span className="text-success">{formatBanglaTime(dinner_expiry_time)}</span></h6><br/>
						<h6 className="text-muted">দুপুরের খাবারের মূল্যঃ <span className="text-danger">{lunch_rate_bangla}</span></h6><br/>
						<h6 className="text-muted">রাতের খাবারের মূল্যঃ <span className="text-success">{dinner_rate_bangla}</span></h6><br/>
						<button className="btn btn-info btn-sm" onClick={this.handleOpen}>মিল রেট পরিবর্তন করুন</button>
					</center>
					<h4 className="text-center text-danger mt-4">প্রতিদিনের খাবারের মেন্যুসমূহ নিচে দেওয়া হলঃ-</h4><br/>
					<div className="mb-3 flex justify-end">
						<button
							type="button"
							onClick={this.openCreateMenu}
							disabled={availableDays.length === 0}
							className="btn btn-primary btn-sm"
						>
							মেন্যু যোগ করুন
						</button>
					</div>
					{availableDays.length === 0 && (
						<p className="text-end text-muted">সপ্তাহের সব দিনের মেন্যু তালিকায় আছে।</p>
					)}
					<div className="w-100">
						<ResponsiveDataTable columns={menuColumns} data={menuRows} keyField="id" paginationPerPage={7} />
					</div>
			</div>
		</SideBar>
        <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={show} onHide={this.handleClose}>
                    <Modal.Header>
                        <strong><p className="text-danger">মিলের সময়সীমা এবং মূল্য পরিবর্তন করুন</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label"><b>দুপুরের খাবারের শেষ সময়ঃ </b></label>
                        <input value={lunch_expiry_time} onChange={(e)=>this.setState({lunch_expiry_time:e.target.value, errors:{...this.state.errors,lunch_expiry_time:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.lunch_expiry_time ? 'is-invalid':''}`} type="time"/>
                        {this.state.errors.lunch_expiry_time && <p className="field-error" role="alert">{this.state.errors.lunch_expiry_time}</p>}
                        <label className="form-label"><b>রাতের খাবারের শেষ সময়ঃ</b></label>
                        <input value={dinner_expiry_time} onChange={(e)=>this.setState({dinner_expiry_time:e.target.value, errors:{...this.state.errors,dinner_expiry_time:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.dinner_expiry_time ? 'is-invalid':''}`} type="time"/>
                        {this.state.errors.dinner_expiry_time && <p className="field-error" role="alert">{this.state.errors.dinner_expiry_time}</p>}
                         <label className="form-label"><b>দুপুরের খাবারের মূল্যঃ</b></label>
                         <input value={lunch_rate} onChange={(e)=>this.setState({lunch_rate:e.target.value, errors:{...this.state.errors,lunch_rate:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.lunch_rate ? 'is-invalid':''}`} type="number" min="0" aria-invalid={Boolean(this.state.errors.lunch_rate)}/>
                         {this.state.errors.lunch_rate && <p className="field-error" role="alert">{this.state.errors.lunch_rate}</p>}
                         <label className="form-label"><b>দুপুরের খাবারের মূল্যঃ (বাংলা, ঐচ্ছিক)</b></label>
                         <input value={lunch_rate_bangla} onChange={(e)=>this.setState({lunch_rate_bangla:e.target.value, errors:{...this.state.errors,lunch_rate_bangla:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.lunch_rate_bangla ? 'is-invalid':''}`} type="text" aria-invalid={Boolean(this.state.errors.lunch_rate_bangla)}/>
                         {this.state.errors.lunch_rate_bangla && <p className="field-error" role="alert">{this.state.errors.lunch_rate_bangla}</p>}
                         <label className="form-label"><b>রাতের খাবারের মূল্যঃ</b></label>
                         <input value={dinner_rate} onChange={(e)=>this.setState({dinner_rate:e.target.value, errors:{...this.state.errors,dinner_rate:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.dinner_rate ? 'is-invalid':''}`} type="number" min="0" aria-invalid={Boolean(this.state.errors.dinner_rate)}/>
                         {this.state.errors.dinner_rate && <p className="field-error" role="alert">{this.state.errors.dinner_rate}</p>}
                         <label className="form-label"><b>রাতের খাবারের মূল্যঃ (বাংলা, ঐচ্ছিক)</b></label>
                         <input value={dinner_rate_bangla} onChange={(e)=>this.setState({dinner_rate_bangla:e.target.value, errors:{...this.state.errors,dinner_rate_bangla:''}, formError:''})} className={`form-control form-control-sm ${this.state.errors.dinner_rate_bangla ? 'is-invalid':''}`} type="text" aria-invalid={Boolean(this.state.errors.dinner_rate_bangla)}/>
                         {this.state.errors.dinner_rate_bangla && <p className="field-error" role="alert">{this.state.errors.dinner_rate_bangla}</p>}
                        {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleClose}>
                            বন্ধ করুন
                        </Button>
                        <button  className="btn btn-sm btn-success"  onClick={this.onMealEdit}>
                            {btnText}
                        </button>
                    </Modal.Footer>
            </Modal>
            <Modal centered scrollable={true} animation={false} className="animated zoomIn" show={showMeal} onHide={this.handleItemClose} backdrop="static">
                    <Modal.Header>
                        <strong><p className="text-danger">{itemAction === 'create' ? 'নতুন খাবারের মেন্যু যোগ করুন' : 'প্রতিদিনের খাবারের মেন্যু পরিবর্তন করুন'}</p></strong>
                    </Modal.Header>
                    <Modal.Body>
                        <label className="form-label"><b>বারের নামঃ</b></label>
						{itemAction === 'create' ? (
							<select
								value={day}
								onChange={(e)=>this.setState({day:e.target.value, itemErrors:{...this.state.itemErrors,day:''}, itemFormError:''})}
								className={`form-control form-control-sm ${itemErrors.day ? 'is-invalid':''}`}
							>
								{availableDays.map((weekday)=><option key={weekday} value={weekday}>{weekday}</option>)}
							</select>
						) : <input value={day} disabled className="form-control form-control-sm" type="text"/>}
						{itemErrors.day && <p className="field-error" role="alert">{itemErrors.day}</p>}
						<br/>
                        <label className="form-label"><b>দুপুরের খাবারের মেন্যুসমূহঃ</b></label>
                        <textarea value={lunch_item} onChange={(e)=>this.setState({lunch_item:e.target.value, itemErrors:{...this.state.itemErrors,lunch_item:''}, itemFormError:''})} className={`form-control form-control-sm ${itemErrors.lunch_item ? 'is-invalid':''}`}/><br/>
                        {itemErrors.lunch_item && <p className="field-error" role="alert">{itemErrors.lunch_item}</p>}
                         <label className="form-label"><b>রাতের খাবারের মেন্যুসমূহঃ</b></label>
                        <textarea value={dinner_item} onChange={(e)=>this.setState({dinner_item:e.target.value, itemErrors:{...this.state.itemErrors,dinner_item:''}, itemFormError:''})} className={`form-control form-control-sm ${itemErrors.dinner_item ? 'is-invalid':''}`}/><br/>
                        {itemErrors.dinner_item && <p className="field-error" role="alert">{itemErrors.dinner_item}</p>}
                        {itemFormError && <p className="field-error" role="alert">{itemFormError}</p>}

                    </Modal.Body>
                    <Modal.Footer>
                        <Button className="btn-sm btn-danger" onClick={this.handleItemClose}>
                            বাতিল
                        </Button>
                        <button type="button" className="btn btn-sm btn-success" onClick={this.onEditMealItem} disabled={submittingItem}>
                            {submittingItem ? 'সংরক্ষণ হচ্ছে…' : itemAction === 'create' ? 'যোগ করুন' : 'পরিবর্তন সংরক্ষণ'}
                        </button>
                    </Modal.Footer>
            </Modal>
             {this.RedirectToLogin()}
		</Fragment>
		)

 }
}
export default DailyMealItem;
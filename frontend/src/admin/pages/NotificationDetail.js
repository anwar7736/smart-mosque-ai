import React from 'react';
import {useLocation} from 'react-router-dom';
import SideBar from '../components/SideBar';
import NotificationDetailView from '../../components/NotificationDetailView';

export default function NotificationDetail() {
    const location = useLocation();
    return (
        <SideBar title="বিজ্ঞপ্তির বিবরণ">
            <NotificationDetailView backTo={location.state?.backTo || '/admin/notification'}/>
        </SideBar>
    );
}

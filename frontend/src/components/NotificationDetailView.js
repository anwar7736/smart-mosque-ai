import React, {useEffect, useMemo, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import Axios from 'axios';
import API from '../api/API';
import {getFormError} from '../utils/formValidation';
import sanitizeRichText from '../utils/sanitizeRichText';

export default function NotificationDetailView({backTo}) {
    const {notificationId} = useParams();
    const [notification, setNotification] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const safeBody = useMemo(
        () => sanitizeRichText(notification?.msg_body || ''),
        [notification?.msg_body]
    );

    useEffect(() => {
        let active = true;
        if (!/^[1-9]\d*$/.test(String(notificationId || ''))) {
            setNotification(null);
            setError('বিজ্ঞপ্তিটি পাওয়া যায়নি।');
            setLoading(false);
            return () => {
                active = false;
            };
        }
        setLoading(true);
        setNotification(null);
        setError('');

        Axios.get(`${API.GetNotificationDetail}${notificationId}`)
            .then((response) => {
                if (active) setNotification(response.data);
            })
            .catch((reason) => {
                if (active) setError(getFormError(reason));
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [notificationId]);

    if (loading) {
        return <p className="notification-detail-status" role="status">বিজ্ঞপ্তি লোড হচ্ছে…</p>;
    }

    if (error || !notification) {
        return (
            <section className="notification-detail-shell">
                <p className="field-error" role="alert">{error || 'বিজ্ঞপ্তিটি পাওয়া যায়নি।'}</p>
                <Link to={backTo} className="btn btn-outline-secondary">বিজ্ঞপ্তির তালিকায় ফিরুন</Link>
            </section>
        );
    }

    return (
        <section className="notification-detail-shell">
            <Link to={backTo} className="btn btn-sm btn-outline-secondary mb-3">
                বিজ্ঞপ্তির তালিকায় ফিরুন
            </Link>
            <article className="notification-detail-card">
                <header className="notification-detail-header">
                    <p className="notification-detail-eyebrow">বিজ্ঞপ্তির বিবরণ</p>
                    <h1>{notification.msg_title}</h1>
                    <div className="notification-detail-meta">
                        <span>প্রেরক: {notification.author_name}</span>
                        <time>
                            {notification.create_date} · {notification.create_time}
                        </time>
                        {notification.status && <span>অবস্থা: {notification.status}</span>}
                    </div>
                </header>
                <div
                    className="notification-detail-body"
                    dangerouslySetInnerHTML={{__html: safeBody}}
                />
            </article>
        </section>
    );
}

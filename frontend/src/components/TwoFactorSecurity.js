import React, {useEffect, useRef, useState} from 'react';
import {Button, Card, Form} from 'react-bootstrap';
import {QRCodeSVG} from 'qrcode.react';
import Axios from 'axios';
import API from '../api/API';
import cogoToast from '../utils/cogoToast';
import {getFormError} from '../utils/formValidation';

function TwoFactorSecurity() {
    const [enabled, setEnabled] = useState(false);
    const [secret, setSecret] = useState('');
    const [otpauthUrl, setOtpauthUrl] = useState('');
    const [code, setCode] = useState('');
    const [loading, setLoading] = useState(true);
    const [pending, setPending] = useState(false);
    const [secretCopied, setSecretCopied] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const copiedTimeout = useRef(null);

    useEffect(() => {
        Axios.get(API.TwoFactorStatus)
            .then((response) => setEnabled(Boolean(response.data?.enabled)))
            .catch((requestError) => setError(getFormError(requestError)))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => () => window.clearTimeout(copiedTimeout.current), []);

    async function beginSetup() {
        setPending(true);
        setError('');
        setNotice('');
        setSecretCopied(false);
        try {
            const response = await Axios.post(API.TwoFactorSetup);
            setSecret(response.data.secret);
            setOtpauthUrl(response.data.otpauth_url);
        } catch (requestError) {
            setError(getFormError(requestError));
        } finally {
            setPending(false);
        }
    }

    async function confirmSetup(event) {
        event.preventDefault();
        setPending(true);
        setError('');
        setNotice('');
        try {
            await Axios.post(API.TwoFactorConfirm, {code});
            setEnabled(true);
            setSecret('');
            setOtpauthUrl('');
            setCode('');
            setSecretCopied(false);
            setNotice('দুই ধাপের প্রমাণীকরণ চালু করা হয়েছে।');
        } catch (requestError) {
            setError(getFormError(requestError));
        } finally {
            setPending(false);
        }
    }

    async function disable(event) {
        event.preventDefault();
        setPending(true);
        setError('');
        setNotice('');
        try {
            await Axios.post(API.TwoFactorDisable, {code});
            setEnabled(false);
            setSecret('');
            setOtpauthUrl('');
            setCode('');
            setSecretCopied(false);
            setNotice('দুই ধাপের প্রমাণীকরণ বন্ধ করা হয়েছে।');
        } catch (requestError) {
            setError(getFormError(requestError));
        } finally {
            setPending(false);
        }
    }

    async function copySecret() {
        try {
            await navigator.clipboard.writeText(secret);
            setSecretCopied(true);
            cogoToast.success('সেটআপ কী ক্লিপবোর্ডে কপি করা হয়েছে।');
            window.clearTimeout(copiedTimeout.current);
            copiedTimeout.current = window.setTimeout(() => setSecretCopied(false), 2500);
        } catch (clipboardError) {
            console.error('Unable to copy the authenticator setup key:', clipboardError);
            setError('ক্লিপবোর্ড ব্যবহার করা যাচ্ছে না। সেটআপ কী নির্বাচন করে হাতে কপি করুন।');
        }
    }

    return (
        <div className="container animated zoomIn security-settings">
            <Card className="security-settings-card">
                <Card.Body>
                    <p className="security-eyebrow">অ্যাকাউন্টের নিরাপত্তা</p>
                    <h2>দুই ধাপের প্রমাণীকরণ</h2>
                    <p className="text-secondary">
                        অথেনটিকেটর অ্যাপের সময়ভিত্তিক কোড দিয়ে সাইন-ইন সুরক্ষিত রাখুন।
                    </p>
                    {loading ? <p>নিরাপত্তার সেটিংস লোড হচ্ছে…</p> : (
                        <>
                            <div className="security-status-row">
                                <div className={`security-status ${enabled ? 'is-enabled' : 'is-disabled'}`}>
                                    {enabled ? 'চালু' : 'চালু নেই'}
                                </div>
                                {!enabled && !secret && (
                                    <Button variant="success" onClick={beginSetup} disabled={pending}>
                                        {pending ? 'সেটআপ তৈরি হচ্ছে…' : 'অথেনটিকেটর সেটআপ করুন'}
                                    </Button>
                                )}
                            </div>
                            {!enabled && secret && (
                                <Form onSubmit={confirmSetup}>
                                    <div className="two-factor-setup">
                                        <div className="two-factor-qr">
                                            <QRCodeSVG value={otpauthUrl} size={200} includeMargin />
                                        </div>
                                        <div>
                                            <h3>QR কোড স্ক্যান করুন</h3>
                                            <p>অথেনটিকেটর অ্যাপ ব্যবহার করুন, অথবা সেটআপ কী-টি হাতে লিখুন।</p>
                                            <code className="two-factor-secret">{secret}</code>
                                            <Button type="button" variant="outline-secondary" size="sm" onClick={copySecret}>
                                                {secretCopied ? 'কপি হয়েছে' : 'সেটআপ কী কপি করুন'}
                                            </Button>
                                        </div>
                                    </div>
                                    <Form.Group className="mt-3">
                                        <Form.Label htmlFor="two-factor-confirm-code">৬ সংখ্যার অথেনটিকেটর কোড</Form.Label>
                                        <Form.Control
                                            id="two-factor-confirm-code"
                                            value={code}
                                            onChange={(event) => {
                                                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                                                setError('');
                                            }}
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            maxLength={6}
                                            isInvalid={Boolean(error)}
                                            aria-invalid={Boolean(error)}
                                        />
                                    </Form.Group>
                                    <Button className="mt-3" type="submit" variant="success" disabled={pending || code.length !== 6}>
                                        {pending ? 'যাচাই করা হচ্ছে…' : 'যাচাই করে চালু করুন'}
                                    </Button>
                                </Form>
                            )}
                            {enabled && (
                                <Form className="two-factor-disable" onSubmit={disable}>
                                    <p>এই সুবিধাটি বন্ধ করতে বর্তমান অথেনটিকেটর কোড লিখুন।</p>
                                    <Form.Group>
                                        <Form.Label htmlFor="two-factor-disable-code">অথেনটিকেটর কোড</Form.Label>
                                        <Form.Control
                                            id="two-factor-disable-code"
                                            value={code}
                                            onChange={(event) => {
                                                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                                                setError('');
                                            }}
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            maxLength={6}
                                            isInvalid={Boolean(error)}
                                            aria-invalid={Boolean(error)}
                                        />
                                    </Form.Group>
                                    <Button className="mt-3" type="submit" variant="outline-danger" disabled={pending || code.length !== 6}>
                                        {pending ? 'হালনাগাদ হচ্ছে…' : 'দুই ধাপের নিরাপত্তা বন্ধ করুন'}
                                    </Button>
                                </Form>
                            )}
                        </>
                    )}
                    {error && <p className="field-error mt-3" role="alert">{error}</p>}
                    {notice && <p className="text-success mt-3" role="status">{notice}</p>}
                </Card.Body>
            </Card>
        </div>
    );
}

export default TwoFactorSecurity;

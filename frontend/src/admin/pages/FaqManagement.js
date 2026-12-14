import React, {Component, Fragment} from 'react';
import {Alert, Button, Card, Form} from 'react-bootstrap';
import Axios from 'axios';
import API from './../api/api';
import SideBar from '../components/SideBar';
import confirmAction from '../../utils/confirmAction';
import cogoToast from '../../utils/cogoToast';
import {getFieldErrors, getFormError} from '../../utils/formValidation';

const emptyForm = {
    question: '',
    answer: '',
    is_active: true,
    sort_order: '0',
};

class FaqManagement extends Component {
    state = {
        faqs: [],
        form: {...emptyForm},
        editingId: null,
        loading: true,
        saving: false,
        errors: {},
        formError: '',
    };

    componentDidMount() {
        this.loadFaqs();
    }

    loadFaqs = () => {
        Axios.get(API.TenantFaqs)
            .then(({data}) => {
                if (!Array.isArray(data)) throw new Error('প্রশ্নোত্তরের তালিকার উত্তরটি সঠিক নয়।');
                this.setState({faqs: data, loading: false});
            })
            .catch((error) => {
                this.setState({loading: false});
                cogoToast.error(getFormError(error, 'প্রশ্নোত্তরের তালিকা লোড করা যায়নি।'));
            });
    };

    updateField = (field, value) => {
        this.setState((state) => ({
            form: {...state.form, [field]: value},
            errors: {...state.errors, [field]: ''},
            formError: '',
        }));
    };

    resetForm = () => {
        this.setState({
            form: {...emptyForm},
            editingId: null,
            errors: {},
            formError: '',
        });
    };

    saveFaq = (event) => {
        event.preventDefault();
        const {form, editingId} = this.state;
        const sortOrder = Number(form.sort_order);
        const errors = {};
        if (!form.question.trim()) errors.question = 'প্রশ্ন লিখুন।';
        if (form.question.trim().length > 255) errors.question = 'প্রশ্ন সর্বোচ্চ ২৫৫ অক্ষরের হতে হবে।';
        if (!form.answer.trim()) errors.answer = 'উত্তর লিখুন।';
        if (form.answer.trim().length > 2000) errors.answer = 'উত্তর সর্বোচ্চ ২,০০০ অক্ষরের হতে হবে।';
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 65535) {
            errors.sort_order = '০ থেকে ৬৫,৫৩৫-এর মধ্যে একটি পূর্ণসংখ্যা লিখুন।';
        }
        this.setState({errors, formError: ''});
        if (Object.keys(errors).length) return;

        const payload = {
            question: form.question.trim(),
            answer: form.answer.trim(),
            is_active: form.is_active,
            sort_order: sortOrder,
        };
        this.setState({saving: true});
        const request = editingId
            ? Axios.put(`${API.TenantFaqs}/${editingId}`, payload)
            : Axios.post(API.TenantFaqs, payload);

        request
            .then(() => {
                this.setState({saving: false});
                this.resetForm();
                cogoToast.success(editingId ? 'FAQ হালনাগাদ করা হয়েছে।' : 'FAQ যোগ করা হয়েছে।');
                this.loadFaqs();
            })
            .catch((error) => {
                const fieldErrors = getFieldErrors(error);
                this.setState({
                    errors: fieldErrors,
                    saving: false,
                    formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                });
            });
    };

    editFaq = (faq) => {
        this.setState({
            form: {
                question: faq.question,
                answer: faq.answer,
                is_active: faq.is_active,
                sort_order: String(faq.sort_order),
            },
            editingId: faq.id,
            errors: {},
            formError: '',
        });
    };

    toggleFaq = (faq) => {
        Axios.put(`${API.TenantFaqs}/${faq.id}`, {
            question: faq.question,
            answer: faq.answer,
            is_active: !faq.is_active,
            sort_order: faq.sort_order,
        })
            .then(() => {
                cogoToast.success(faq.is_active ? 'FAQ অপ্রকাশিত করা হয়েছে।' : 'FAQ প্রকাশ করা হয়েছে।');
                this.loadFaqs();
            })
            .catch((error) => cogoToast.error(getFormError(error, 'প্রশ্নোত্তরের অবস্থা হালনাগাদ করা যায়নি।')));
    };

    deleteFaq = async (faq) => {
        const confirmed = await confirmAction({
            title: 'এই FAQ মুছে ফেলবেন?',
            text: 'এটি সহায়ক অ্যাসিস্ট্যান্ট আর পাবে না।',
            confirmButtonText: 'FAQ মুছুন',
        });
        if (!confirmed) return;

        Axios.delete(`${API.TenantFaqs}/${faq.id}`)
            .then(() => {
                cogoToast.success('FAQ মুছে ফেলা হয়েছে।');
                if (this.state.editingId === faq.id) this.resetForm();
                this.loadFaqs();
            })
            .catch((error) => cogoToast.error(getFormError(error, 'প্রশ্নোত্তর মুছে ফেলা যায়নি।')));
    };

    render() {
        const {faqs, form, editingId, loading, saving, errors, formError} = this.state;
        const publishedCount = faqs.filter((faq) => faq.is_active).length;

        return (
            <Fragment>
                <SideBar title="ক্যানটিন FAQ">
                    <div className="container-fluid mt-4">
                        <h3 className="heading-title text-center">ক্যানটিন FAQ সংগ্রহ</h3>
                        <p className="text-center text-muted">
                            প্রকাশিত উত্তর n8n সহায়ক কর্মধারা দিয়ে Gemini-তে পাঠানো যেতে পারে।
                            সদস্যের তথ্য, পেমেন্ট তথ্য, পাসওয়ার্ড বা OTP অন্তর্ভুক্ত করবেন না।
                        </p>
                        <Alert variant="info">
                            ৩০টি FAQ-এর মধ্যে {publishedCount}টি প্রকাশিত। শুধু প্রকাশিত FAQ সদস্য ও সহায়ক অ্যাসিস্ট্যান্ট পাবে।
                        </Alert>

                        <Card className="mb-4">
                            <Card.Body>
                                <h5 className="mb-3">{editingId ? 'FAQ সম্পাদনা' : 'FAQ যোগ করুন'}</h5>
                                <Form noValidate onSubmit={this.saveFaq}>
                                    <Form.Group className="mb-3" controlId="faq-question">
                                        <Form.Label>প্রশ্ন</Form.Label>
                                        <Form.Control
                                            value={form.question}
                                            maxLength={255}
                                            isInvalid={Boolean(errors.question)}
                                            onChange={(event) => this.updateField('question', event.target.value)}
                                        />
                                        <Form.Control.Feedback type="invalid">{errors.question}</Form.Control.Feedback>
                                    </Form.Group>
                                    <Form.Group className="mb-3" controlId="faq-answer">
                                        <Form.Label>অনুমোদিত উত্তর</Form.Label>
                                        <Form.Control
                                            as="textarea"
                                            rows={4}
                                            value={form.answer}
                                            maxLength={2000}
                                            isInvalid={Boolean(errors.answer)}
                                            onChange={(event) => this.updateField('answer', event.target.value)}
                                        />
                                        <Form.Control.Feedback type="invalid">{errors.answer}</Form.Control.Feedback>
                                    </Form.Group>
                                    <div className="d-flex flex-wrap align-items-end gap-3">
                                        <Form.Group controlId="faq-sort-order">
                                            <Form.Label>প্রদর্শনের ক্রম</Form.Label>
                                            <Form.Control
                                                type="number"
                                                min="0"
                                                max="65535"
                                                step="1"
                                                value={form.sort_order}
                                                isInvalid={Boolean(errors.sort_order)}
                                                onChange={(event) => this.updateField('sort_order', event.target.value)}
                                            />
                                            <Form.Control.Feedback type="invalid">
                                                {errors.sort_order}
                                            </Form.Control.Feedback>
                                        </Form.Group>
                                        <Form.Check
                                            type="switch"
                                            id="faq-published"
                                            label="প্রকাশিত"
                                            checked={form.is_active}
                                            onChange={(event) => this.updateField('is_active', event.target.checked)}
                                        />
                                        <Button type="submit" variant="success" disabled={saving}>
                                            {saving ? 'সংরক্ষণ হচ্ছে…' : editingId ? 'পরিবর্তন সংরক্ষণ করুন' : 'FAQ যোগ করুন'}
                                        </Button>
                                        {editingId && (
                                            <Button type="button" variant="outline-secondary" onClick={this.resetForm}>
                                                সম্পাদনা বাতিল
                                            </Button>
                                        )}
                                    </div>
                                    {formError && <p className="field-error mt-3" role="alert">{formError}</p>}
                                </Form>
                            </Card.Body>
                        </Card>

                        <Card>
                            <Card.Body>
                                <h5 className="mb-3">সংরক্ষিত FAQ</h5>
                                {loading ? (
                                    <p role="status">FAQ লোড হচ্ছে…</p>
                                ) : faqs.length === 0 ? (
                                    <p className="mb-0 text-muted">এখনও কোনো FAQ যোগ করা হয়নি।</p>
                                ) : (
                                    <div className="d-grid gap-3">
                                        {faqs.map((faq) => (
                                            <article key={faq.id} className="rounded-3 border p-3">
                                                <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
                                                    <div className="min-w-0 flex-grow-1">
                                                        <div className="d-flex flex-wrap align-items-center gap-2">
                                                            <h6 className="mb-0">{faq.question}</h6>
                                                            <span className={`badge ${faq.is_active ? 'bg-success' : 'bg-secondary'}`}>
                                                                {faq.is_active ? 'Published' : 'Draft'}
                                                            </span>
                                                        </div>
                                                        <p className="mb-0 mt-2 text-muted" style={{whiteSpace: 'pre-wrap'}}>
                                                            {faq.answer}
                                                        </p>
                                                    </div>
                                                    <div className="d-flex flex-wrap gap-2">
                                                        <Button
                                                            size="sm"
                                                            variant="outline-secondary"
                                                            onClick={() => this.toggleFaq(faq)}
                                                        >
                                                            {faq.is_active ? 'Unpublish' : 'Publish'}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline-primary"
                                                            onClick={() => this.editFaq(faq)}
                                                        >
                                                            Edit
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline-danger"
                                                            onClick={() => this.deleteFaq(faq)}
                                                        >
                                                            Delete
                                                        </Button>
                                                    </div>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </Card.Body>
                        </Card>
                    </div>
                </SideBar>
            </Fragment>
        );
    }
}

export default FaqManagement;

import React, {Component, Fragment} from 'react';
import {Button, Card, Form, Modal} from 'react-bootstrap';
import Axios from 'axios';
import API from './../api/api';
import SideBar from '../components/SideBar';
import ResponsiveDataTable from '../../components/ResponsiveDataTable';
import cogoToast from '../../utils/cogoToast';
import {getFieldErrors, getFormError} from '../../utils/formValidation';

class DeliveryManagement extends Component {
    state = {
        defaultCharge: '10',
        partners: [],
        loading: true,
        savingCharge: false,
        showPartnerModal: false,
        editingPartnerId: '',
        partnerName: '',
        partnerPhone: '',
        partnerStatus: 'active',
        savingPartner: false,
        errors: {},
        formError: '',
    }

    componentDidMount() {
        this.loadManagement();
    }

    loadManagement = () => {
        Axios.get(API.GetDeliveryManagement)
            .then(({data}) => {
                this.setState({
                    defaultCharge: String(data.default_charge ?? 10),
                    partners: Array.isArray(data.partners) ? data.partners : [],
                    loading: false,
                });
            })
            .catch((error) => {
                this.setState({loading: false});
                cogoToast.error(getFormError(error, 'ডেলিভারি সেটিংস লোড করা যায়নি।'));
            });
    }

    saveDefaultCharge = (event) => {
        event.preventDefault();
        const charge = Number(this.state.defaultCharge);
        const errors = {};
        if (!Number.isInteger(charge) || charge < 0 || charge > 1000000) {
            errors.default_charge = '০ থেকে ১,০০০,০০০-এর মধ্যে একটি পূর্ণসংখ্যা লিখুন।';
        }
        this.setState({errors, formError: ''});
        if (Object.keys(errors).length) return;

        this.setState({savingCharge: true});
        Axios.put(API.SaveDeliverySettings, {default_charge: charge})
            .then(({data}) => {
                this.setState({
                    defaultCharge: String(data.default_charge),
                    savingCharge: false,
                });
                cogoToast.success('ডিফল্ট ডেলিভারি চার্জ হালনাগাদ হয়েছে।');
            })
            .catch((error) => {
                const fieldErrors = getFieldErrors(error);
                this.setState({
                    errors: fieldErrors,
                    savingCharge: false,
                    formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                });
            });
    }

    openPartnerModal = (partner = null) => {
        this.setState({
            showPartnerModal: true,
            editingPartnerId: partner ? partner.id : '',
            partnerName: partner ? partner.name : '',
            partnerPhone: partner ? partner.phone : '',
            partnerStatus: partner ? partner.status : 'active',
            errors: {},
            formError: '',
        });
    }

    closePartnerModal = () => {
        if (this.state.savingPartner) return;
        this.setState({showPartnerModal: false});
    }

    savePartner = (event) => {
        event.preventDefault();
        const {editingPartnerId, partnerName, partnerPhone, partnerStatus} = this.state;
        const errors = {};
        if (!partnerName.trim()) errors.name = 'ডেলিভারি পার্টনারের নাম লিখুন।';
        if (!partnerPhone.trim()) errors.phone = 'যোগাযোগ নম্বর লিখুন।';
        this.setState({errors, formError: ''});
        if (Object.keys(errors).length) return;

        const payload = {
            name: partnerName.trim(),
            phone: partnerPhone.trim(),
            status: partnerStatus,
        };
        this.setState({savingPartner: true});
        const request = editingPartnerId
            ? Axios.put(`${API.UpdateDeliveryPartner}${editingPartnerId}`, payload)
            : Axios.post(API.AddDeliveryPartner, payload);
        request
            .then(() => {
                this.setState({showPartnerModal: false, savingPartner: false});
                cogoToast.success(editingPartnerId ? 'Delivery partner updated.' : 'Delivery partner added.');
                this.loadManagement();
            })
            .catch((error) => {
                const fieldErrors = getFieldErrors(error);
                this.setState({
                    errors: fieldErrors,
                    savingPartner: false,
                    formError: Object.keys(fieldErrors).length ? '' : getFormError(error),
                });
            });
    }

    render() {
        const columns = [
            {name: 'Partner', selector: 'name', sortable: true},
            {name: 'Mobile', selector: 'phone', sortable: true},
            {name: 'অবস্থা', selector: 'status', sortable: true},
            {
                name: 'কার্যক্রম',
                selector: 'id',
                sortable: false,
                width: '72px',
                minWidth: '72px',
                cell: (partner) => (
                    <button
                        type="button"
                        className="table-action-button table-action-success"
                        onClick={() => this.openPartnerModal(partner)}
                        title={`Edit ${partner.name}`}
                        aria-label={`Edit ${partner.name}`}
                    >
                        <i className="fa fa-edit"/>
                    </button>
                ),
            },
        ];

        return (
            <Fragment>
                <SideBar title="ডেলিভারি ব্যবস্থাপনা">
                    <div className="container-fluid mt-4">
                        <h3 className="heading-title text-center">হোম ডেলিভারি</h3>
                        <p className="text-center text-muted">
                            মসজিদের ডেলিভারি চার্জ ও উপলব্ধ ডেলিভারি সহযোগীরা পরিচালনা করুন।
                        </p>
                        <Card className="mb-4">
                            <Card.Body>
                                <Form noValidate onSubmit={this.saveDefaultCharge}>
                                    <Form.Group className="mb-3" controlId="default-delivery-charge">
                                        <Form.Label><b>ডিফল্ট ডেলিভারি চার্জ (টাকা)</b></Form.Label>
                                        <Form.Control
                                            type="number"
                                            min="0"
                                            max="1000000"
                                            step="1"
                                            value={this.state.defaultCharge}
                                            isInvalid={Boolean(this.state.errors.default_charge)}
                                            onChange={(event) => this.setState({
                                                defaultCharge: event.target.value,
                                                errors: {...this.state.errors, default_charge: ''},
                                                formError: '',
                                            })}
                                        />
                                        <Form.Control.Feedback type="invalid">
                                            {this.state.errors.default_charge}
                                        </Form.Control.Feedback>
                                    </Form.Group>
                                    <Button type="submit" variant="success" disabled={this.state.savingCharge}>
                                        {this.state.savingCharge ? 'সংরক্ষণ হচ্ছে...' : 'চার্জ সংরক্ষণ করুন'}
                                    </Button>
                                    {this.state.formError && !this.state.showPartnerModal && (
                                        <p className="field-error" role="alert">{this.state.formError}</p>
                                    )}
                                </Form>
                            </Card.Body>
                        </Card>

                        <Card>
                            <Card.Body>
                                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                                    <div>
                                        <h5 className="mb-1">ডেলিভারি পার্টনার</h5>
                                        <p className="mb-0 text-muted">নিষ্ক্রিয় পার্টনার পুরনো অর্ডারে থাকে, নতুন অর্ডারে তাকে নির্বাচন করা যাবে না।</p>
                                    </div>
                                    <Button variant="primary" onClick={() => this.openPartnerModal()}>
                                        পার্টনার যোগ করুন
                                    </Button>
                                </div>
                                {this.state.loading ? (
                                    <p role="status">ডেলিভারি সেটিংস লোড হচ্ছে...</p>
                                ) : (
                                    <ResponsiveDataTable
                                        noHeader={true}
                                        pagination={true}
                                        paginationPerPage={5}
                                        columns={columns}
                                        data={this.state.partners}
                                    />
                                )}
                            </Card.Body>
                        </Card>
                    </div>

                    <Modal centered show={this.state.showPartnerModal} onHide={this.closePartnerModal}>
                        <Form noValidate onSubmit={this.savePartner}>
                            <Modal.Header closeButton>
                                <Modal.Title>{this.state.editingPartnerId ? 'ডেলিভারি পার্টনার সম্পাদনা' : 'ডেলিভারি পার্টনার যোগ করুন'}</Modal.Title>
                            </Modal.Header>
                            <Modal.Body>
                                <Form.Group className="mb-3" controlId="delivery-partner-name">
                                    <Form.Label>পার্টনারের নাম</Form.Label>
                                    <Form.Control
                                        value={this.state.partnerName}
                                        isInvalid={Boolean(this.state.errors.name)}
                                        onChange={(event) => this.setState({
                                            partnerName: event.target.value,
                                            errors: {...this.state.errors, name: ''},
                                            formError: '',
                                        })}
                                    />
                                    <Form.Control.Feedback type="invalid">{this.state.errors.name}</Form.Control.Feedback>
                                </Form.Group>
                                <Form.Group className="mb-3" controlId="delivery-partner-phone">
                                    <Form.Label>মোবাইল নম্বর</Form.Label>
                                    <Form.Control
                                        value={this.state.partnerPhone}
                                        isInvalid={Boolean(this.state.errors.phone)}
                                        onChange={(event) => this.setState({
                                            partnerPhone: event.target.value,
                                            errors: {...this.state.errors, phone: ''},
                                            formError: '',
                                        })}
                                    />
                                    <Form.Control.Feedback type="invalid">{this.state.errors.phone}</Form.Control.Feedback>
                                </Form.Group>
                                {this.state.editingPartnerId && (
                                    <Form.Group className="mb-3" controlId="delivery-partner-status">
                                        <Form.Label>অবস্থা</Form.Label>
                                        <Form.Select
                                            value={this.state.partnerStatus}
                                            onChange={(event) => this.setState({partnerStatus: event.target.value})}
                                        >
                                            <option value="active">সক্রিয়</option>
                                            <option value="inactive">নিষ্ক্রিয়</option>
                                        </Form.Select>
                                    </Form.Group>
                                )}
                                {this.state.formError && <p className="field-error" role="alert">{this.state.formError}</p>}
                            </Modal.Body>
                            <Modal.Footer>
                                <Button variant="danger" onClick={this.closePartnerModal} disabled={this.state.savingPartner}>
                                    বাতিল
                                </Button>
                                <Button type="submit" variant="success" disabled={this.state.savingPartner}>
                                    {this.state.savingPartner ? 'সংরক্ষণ হচ্ছে...' : 'পার্টনার সংরক্ষণ করুন'}
                                </Button>
                            </Modal.Footer>
                        </Form>
                    </Modal>
                </SideBar>
            </Fragment>
        );
    }
}

export default DeliveryManagement;

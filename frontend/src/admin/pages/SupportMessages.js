import React, {Component, useEffect} from 'react';
import Axios from 'axios';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faArrowDown, faChevronDown, faArrowLeft, faComments, faMagnifyingGlass, faPaperPlane, faPlus, faTrash} from '@fortawesome/free-solid-svg-icons';
import SideBar from '../components/SideBar';
import API from '../api/api';
import {getFormError} from '../../utils/formValidation';
import {useSupportRealtime} from '../../lib/support-realtime';
import TypingIndicator from '../../components/TypingIndicator';
import SupportMessageReceipt from '../../components/SupportMessageReceipt';
import SupportChatMobileViewport from '../../components/SupportChatMobileViewport';
import SupportVoiceInput from '../../components/SupportVoiceInput';
import SupportMessageActions from '../../components/SupportMessageActions';
import confirmAction from '../../utils/confirmAction';
import {formatChatTime, formatMessageDay, formatMessageTime, getChatInitials, getChatPreview} from '../../lib/support-chat-ui';

function SupportRealtimeListener({channels, onMessage, onTyping, onRead, onStatus}) {
    const status = useSupportRealtime(channels, onMessage, onTyping, onRead);
    useEffect(() => onStatus(status), [onStatus, status]);
    return null;
}

class SupportMessages extends Component {
    state = {
        conversations: [],
        activeConversation: null,
        selectedId: null,
        userId: null,
        subject: '',
        firstMessage: '',
        reply: '',
        loadingList: true,
        loadingConversation: false,
        saving: false,
        composing: false,
        voiceStopSignal: 0,
        editingMessageId: null,
        editingMessageBody: '',
        savingMessage: false,
        selectingMessages: false,
        selectedMessageIds: [],
        error: '',
        fieldErrors: {},
        typingByConversation: {},
        realtimeStatus: 'disabled',
        search: '',
        showScrollToBottom: false,
    };
    typingTimers = new Map();
    typingIdleTimer = null;
    lastTypingSentAt = 0;
    typingConversationId = null;
    conversationLoadRequestId = 0;
    threadRef = React.createRef();
    isAtBottom = true;

    componentDidMount() {
        const userId = Number(localStorage.getItem('id'));
        if (Number.isSafeInteger(userId) && userId > 0) this.setState({userId});
        this.loadConversations();
    }

    componentWillUnmount() {
        this.conversationLoadRequestId += 1;
        this.stopTyping();
        this.typingTimers.forEach((timer) => clearTimeout(timer));
        this.typingTimers.clear();
    }

    componentDidUpdate(previousProps, previousState) {
        const conversationChanged = previousState.activeConversation?.id !== this.state.activeConversation?.id;
        const messagesChanged = previousState.activeConversation?.messages?.length !== this.state.activeConversation?.messages?.length;
        if (conversationChanged) {
            this.isAtBottom = true;
            this.scrollToBottom();
        } else if (messagesChanged && this.isAtBottom) {
            this.scrollToBottom();
        } else if (messagesChanged && !this.state.showScrollToBottom) {
            this.setState({showScrollToBottom: true});
        }
    }

    handleRealtimeMessage = (event) => {
        if (event.conversation_id === this.state.selectedId) {
            const requestId = ++this.conversationLoadRequestId;
            Axios.get(`${API.SupportConversations}/${event.conversation_id}`)
                .then(({data}) => {
                    if (requestId !== this.conversationLoadRequestId || this.state.selectedId !== event.conversation_id) return;
                    this.setState({activeConversation: data}, () => {
                        this.markConversationRead(event.conversation_id)
                            .then(this.loadConversations)
                            .catch((error) => this.setState({
                                error: getFormError(error, 'এই কথোপকথনটি পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।'),
                            }));
                    });
                })
                .catch((error) => {
                    if (requestId === this.conversationLoadRequestId) {
                        this.setState({error: getFormError(error, 'এই কথোপকথনটি রিফ্রেশ করা যায়নি।')});
                    }
                });
        } else {
            this.loadConversations();
        }
    };

    handleRealtimeRead = (event) => {
        const {selectedId} = this.state;
        if (event.conversation_id !== selectedId || selectedId === null) return;

        const requestId = ++this.conversationLoadRequestId;
        Axios.get(`${API.SupportConversations}/${selectedId}`)
            .then(({data}) => {
                if (requestId !== this.conversationLoadRequestId || this.state.selectedId !== selectedId) return;
                this.setState({activeConversation: data});
            })
            .catch((error) => {
                if (requestId === this.conversationLoadRequestId) {
                    this.setState({error: getFormError(error, 'বার্তার প্রাপ্তির তথ্য রিফ্রেশ করা যায়নি।')});
                }
            });
    };

    handleRealtimeTyping = (event) => {
        if (event.author_role === 'admin') return;

        const existingTimer = this.typingTimers.get(event.conversation_id);
        if (existingTimer) clearTimeout(existingTimer);
        this.typingTimers.delete(event.conversation_id);
        if (!event.is_typing) {
            this.clearTypingIndicator(event.conversation_id);
            return;
        }

        this.setState((state) => ({
            typingByConversation: {...state.typingByConversation, [event.conversation_id]: true},
        }));
        this.typingTimers.set(event.conversation_id, setTimeout(
            () => this.clearTypingIndicator(event.conversation_id),
            5000
        ));
    };

    clearTypingIndicator = (conversationId) => {
        this.setState((state) => {
            const typingByConversation = {...state.typingByConversation};
            delete typingByConversation[conversationId];
            return {typingByConversation};
        });
        this.typingTimers.delete(conversationId);
    };

    setRealtimeStatus = (realtimeStatus) => {
        this.setState({realtimeStatus}, () => {
            if (realtimeStatus !== 'connected') this.stopTyping();
        });
    };

    sendTypingStatus = (conversationId, isTyping) => {
        if (!conversationId || this.state.realtimeStatus !== 'connected') return;
        Axios.post(`${API.SupportConversations}/${conversationId}/typing`, {is_typing: isTyping})
            .catch((error) => console.error('Unable to broadcast support typing status:', error));
    };

    markTyping = () => {
        const conversationId = this.state.selectedId;
        if (!conversationId || this.state.realtimeStatus !== 'connected') return;
        if (this.typingConversationId !== conversationId) {
            this.stopTyping();
            this.typingConversationId = conversationId;
            this.lastTypingSentAt = 0;
        }
        if (Date.now() - this.lastTypingSentAt >= 4000) {
            this.lastTypingSentAt = Date.now();
            this.sendTypingStatus(conversationId, true);
        }
        if (this.typingIdleTimer) clearTimeout(this.typingIdleTimer);
        this.typingIdleTimer = setTimeout(() => this.stopTyping(conversationId), 1400);
    };

    stopTyping = (conversationId = this.typingConversationId) => {
        if (this.typingIdleTimer) clearTimeout(this.typingIdleTimer);
        this.typingIdleTimer = null;
        if (this.lastTypingSentAt > 0 && conversationId) {
            this.sendTypingStatus(conversationId, false);
        }
        this.lastTypingSentAt = 0;
        this.typingConversationId = null;
    };

    loadConversations = () => {
        Axios.get(API.SupportConversations)
            .then(({data}) => this.setState({conversations: data.data || [], loadingList: false}))
            .catch((error) => this.setState({
                loadingList: false,
                error: getFormError(error, 'প্ল্যাটফর্ম সহায়তার বার্তা লোড করা যায়নি।'),
            }));
    };

    markConversationRead = (id) => Axios.post(`${API.SupportConversations}/${id}/read`)
        .then(({data}) => {
            if (!data || !Number.isInteger(data.unread_count)) {
                throw new Error('কথোপকথন পড়ার অবস্থার উত্তরটি সঠিক নয়।');
            }
            this.setState((state) => ({
                conversations: state.conversations.map((conversation) => conversation.id === id
                    ? {...conversation, unread_count: data.unread_count}
                    : conversation),
            }), () => window.dispatchEvent(new Event('support-unread-updated')));
        });

    openConversation = (id) => {
        this.stopTyping();
        const requestId = ++this.conversationLoadRequestId;
        this.isAtBottom = true;
        this.setState({showScrollToBottom: false});
        this.setState({
            selectedId: id,
            activeConversation: null,
            composing: false,
            loadingConversation: true,
            error: '',
            fieldErrors: {},
            editingMessageId: null,
            editingMessageBody: '',
            selectingMessages: false,
            selectedMessageIds: [],
        });
        Axios.get(`${API.SupportConversations}/${id}`)
            .then(({data}) => {
                if (requestId !== this.conversationLoadRequestId || this.state.selectedId !== id) return;
                this.setState({activeConversation: data, loadingConversation: false}, () => {
                    this.markConversationRead(id).catch((error) => this.setState({
                        error: getFormError(error, 'এই কথোপকথনটি পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।'),
                    }));
                });
            })
            .catch((error) => {
                if (requestId === this.conversationLoadRequestId) {
                    this.setState({
                        activeConversation: null,
                        loadingConversation: false,
                        error: getFormError(error, 'এই কথোপকথনটি লোড করা যায়নি।'),
                    });
                }
            });
    };

    scrollToBottom = (behavior = 'smooth') => {
        const thread = this.threadRef.current;
        if (!thread) return;
        thread.scrollTo({top: thread.scrollHeight, behavior});
        this.isAtBottom = true;
        if (this.state.showScrollToBottom) this.setState({showScrollToBottom: false});
    };

    handleThreadScroll = () => {
        const thread = this.threadRef.current;
        if (!thread) return;
        const atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight <= 80;
        this.isAtBottom = atBottom;
        if (this.state.showScrollToBottom !== !atBottom) {
            this.setState({showScrollToBottom: !atBottom});
        }
    };

    startConversation = () => {
        this.stopTyping();
        this.conversationLoadRequestId += 1;
        this.setState({
            activeConversation: null,
            selectedId: null,
            composing: true,
            subject: '',
            firstMessage: '',
            error: '',
            fieldErrors: {},
            editingMessageId: null,
            editingMessageBody: '',
            selectingMessages: false,
            selectedMessageIds: [],
        });
    };

    closeConversation = () => {
        this.conversationLoadRequestId += 1;
        this.setState({
            activeConversation: null,
            selectedId: null,
            loadingConversation: false,
            editingMessageId: null,
            editingMessageBody: '',
            selectingMessages: false,
            selectedMessageIds: [],
        });
    };

    createConversation = (event) => {
        event.preventDefault();
        const {subject, firstMessage} = this.state;
        const fieldErrors = {};
        if (!subject.trim()) fieldErrors.subject = 'বিষয় লিখুন।';
        if (!firstMessage.trim()) fieldErrors.firstMessage = 'বার্তা লিখুন।';
        this.setState({fieldErrors, error: ''});
        if (Object.keys(fieldErrors).length) return;

        this.setState((state) => ({saving: true, error: '', voiceStopSignal: state.voiceStopSignal + 1}));
        Axios.post(API.SupportConversations, {subject: subject.trim(), body: firstMessage.trim()})
            .then(({data}) => {
                this.setState({
                    activeConversation: data,
                    selectedId: data.id,
                    composing: false,
                    subject: '',
                    firstMessage: '',
                    saving: false,
                });
                this.loadConversations();
            })
            .catch((error) => this.setState({
                saving: false,
                error: getFormError(error, 'আপনার বার্তা পাঠানো যায়নি।'),
            }));
    };

    sendReply = (event) => {
        event.preventDefault();
        const {activeConversation, reply} = this.state;
        if (!activeConversation) return;
        const fieldErrors = reply.trim() ? {} : {reply: 'পাঠানোর আগে উত্তর লিখুন।'};
        this.setState({fieldErrors, error: ''});
        if (Object.keys(fieldErrors).length) return;

        this.setState((state) => ({saving: true, error: '', voiceStopSignal: state.voiceStopSignal + 1}));
        this.stopTyping();
        Axios.post(`${API.SupportConversations}/${activeConversation.id}/messages`, {body: reply.trim()})
            .then(({data}) => {
                this.setState({activeConversation: data, reply: '', saving: false});
                this.loadConversations();
            })
            .catch((error) => this.setState({
                saving: false,
                error: getFormError(error, 'আপনার উত্তর পাঠানো যায়নি।'),
            }));
    };

    saveEditedMessage = (messageId) => {
        const {activeConversation, editingMessageBody} = this.state;
        if (!activeConversation || !editingMessageBody.trim()) {
            this.setState({error: 'সংরক্ষণ করার আগে বার্তা লিখুন।'});
            return;
        }

        this.setState({savingMessage: true, error: ''});
        Axios.patch(`${API.SupportConversations}/${activeConversation.id}/messages/${messageId}`, {
            body: editingMessageBody.trim(),
        })
            .then(({data}) => this.setState({
                activeConversation: data,
                editingMessageId: null,
                editingMessageBody: '',
            }, this.loadConversations))
            .catch((error) => this.setState({
                error: getFormError(error, 'এই বার্তাটি হালনাগাদ করা যায়নি।'),
            }))
            .finally(() => this.setState({savingMessage: false}));
    };

    deleteSelectedMessages = async (deleteFor) => {
        const {activeConversation, selectedMessageIds} = this.state;
        if (!activeConversation || selectedMessageIds.length === 0) return;
        const confirmed = await confirmAction({
            title: deleteFor === 'everyone' ? 'সবার জন্য মুছবেন?' : 'আমার জন্য মুছবেন?',
            text: deleteFor === 'everyone'
                ? 'নির্বাচিত বার্তাগুলো এই কথোপকথনের সবার জন্য মুছে যাবে।'
                : 'নির্বাচিত বার্তাগুলো শুধু আপনার কথোপকথন থেকে লুকানো হবে।',
            confirmButtonText: deleteFor === 'everyone' ? 'সবার জন্য মুছুন' : 'আমার জন্য মুছুন',
        });
        if (!confirmed) return;

        this.setState({savingMessage: true, error: ''});
        Axios.delete(`${API.SupportConversations}/${activeConversation.id}/messages`, {
            data: {message_ids: selectedMessageIds, delete_for: deleteFor},
        })
            .then(({data}) => this.setState({
                activeConversation: data,
                selectingMessages: false,
                selectedMessageIds: [],
            }, this.loadConversations))
            .catch((error) => this.setState({
                error: getFormError(error, 'এই বার্তাগুলো মুছে ফেলা যায়নি।'),
            }))
            .finally(() => this.setState({savingMessage: false}));
    };

    saveEditedMessage = (messageId) => {
        const {activeConversation, editingMessageBody} = this.state;
        if (!activeConversation || !editingMessageBody.trim()) {
            this.setState({error: 'সংরক্ষণ করার আগে বার্তা লিখুন।'});
            return;
        }

        this.setState({savingMessage: true, error: ''});
        Axios.patch(`${API.SupportConversations}/${activeConversation.id}/messages/${messageId}`, {
            body: editingMessageBody.trim(),
        })
            .then(({data}) => this.setState({
                activeConversation: data,
                editingMessageId: null,
                editingMessageBody: '',
            }, this.loadConversations))
            .catch((error) => this.setState({
                error: getFormError(error, 'এই বার্তাটি হালনাগাদ করা যায়নি।'),
            }))
            .finally(() => this.setState({savingMessage: false}));
    };

    deleteSelectedMessages = async (deleteFor) => {
        const {activeConversation, selectedMessageIds} = this.state;
        if (!activeConversation || selectedMessageIds.length === 0) return;
        const confirmed = await confirmAction({
            title: deleteFor === 'everyone' ? 'সবার জন্য মুছবেন?' : 'আমার জন্য মুছবেন?',
            text: deleteFor === 'everyone'
                ? 'নির্বাচিত বার্তাগুলো এই কথোপকথনের সবার জন্য মুছে যাবে।'
                : 'নির্বাচিত বার্তাগুলো শুধু আপনার কথোপকথন থেকে লুকানো হবে।',
            confirmButtonText: deleteFor === 'everyone' ? 'সবার জন্য মুছুন' : 'আমার জন্য মুছুন',
        });
        if (!confirmed) return;

        this.setState({savingMessage: true, error: ''});
        Axios.delete(`${API.SupportConversations}/${activeConversation.id}/messages`, {
            data: {message_ids: selectedMessageIds, delete_for: deleteFor},
        })
            .then(({data}) => this.setState({
                activeConversation: data,
                selectingMessages: false,
                selectedMessageIds: [],
            }, this.loadConversations))
            .catch((error) => this.setState({
                error: getFormError(error, 'এই বার্তাগুলো মুছে ফেলা যায়নি।'),
            }))
            .finally(() => this.setState({savingMessage: false}));
    };

    appendVoiceTranscript = (target, transcript) => {
        this.setState((state) => ({
            [target]: `${state[target]}${state[target].trim() ? ' ' : ''}${transcript}`.slice(0, 20000),
            error: '',
            fieldErrors: {...state.fieldErrors, [target]: ''},
        }), () => {
            if (target === 'reply') this.markTyping();
        });
    };

    render() {
        const {
            conversations, activeConversation, selectedId, subject, firstMessage, reply,
            loadingList, loadingConversation, saving, composing, error, fieldErrors,
            typingByConversation, realtimeStatus, search, showScrollToBottom,
            editingMessageId, editingMessageBody, savingMessage, selectingMessages, selectedMessageIds, userId,
        } = this.state;
        const conversationIds = new Set(conversations.map((conversation) => conversation.id));
        if (selectedId !== null) conversationIds.add(selectedId);
        const realtimeChannels = [...conversationIds].map((id) => `support-conversations.${id}`);
        const query = search.trim().toLocaleLowerCase();
        const filteredConversations = conversations.filter((conversation) => (
            `${conversation.subject} ${conversation.latest_message?.body || ''}`.toLocaleLowerCase().includes(query)
        ));
        const statusLabel = {
            disabled: 'রিয়েলটাইম বন্ধ — বার্তা স্বাভাবিকভাবে সংরক্ষিত হবে।',
            connecting: 'সংযোগ হচ্ছে…',
            connected: 'লাইভ',
            disconnected: 'পুনরায় সংযোগ হচ্ছে…',
            error: 'লাইভ সংযোগ ব্যর্থ। বার্তা স্বাভাবিকভাবে সংরক্ষিত হবে।',
        }[realtimeStatus];
        const statusClass = realtimeStatus === 'connected'
            ? 'is-live'
            : realtimeStatus === 'error'
                ? 'is-error'
                : '';
        const messages = activeConversation?.messages || [];

        return (
            <SideBar title="প্ল্যাটফর্ম সহায়তা">
                <SupportRealtimeListener
                    channels={realtimeChannels}
                    onMessage={this.handleRealtimeMessage}
                    onTyping={this.handleRealtimeTyping}
                    onRead={this.handleRealtimeRead}
                    onStatus={this.setRealtimeStatus}
                />
                <section className="support-chat-page">
                    <SupportChatMobileViewport />
                    <header className="support-chat-heading">
                        <div className="support-chat-heading-copy">
                            <span className="support-chat-heading-mark" aria-hidden="true">
                                <FontAwesomeIcon icon={faComments} />
                            </span>
                            <div>
                                <p className="support-chat-eyebrow">প্ল্যাটফর্ম সহায়তা</p>
                                <h1 className="support-chat-title">প্ল্যাটফর্ম সহায়তায় যোগাযোগ করুন</h1>
                                <p className="support-chat-description">
                                    প্ল্যাটফর্ম টিমের সাথে কথোপকথন শুরু করুন বা আগেরটি চালিয়ে যান।
                                </p>
                            </div>
                        </div>
                        <span className={`support-chat-status ${statusClass}`} role="status">
                            <span className="support-chat-status-dot" />
                            {statusLabel}
                        </span>
                    </header>
                    {error && <p className="support-chat-alert" role="alert">{error}</p>}

                    <div className="support-messenger">
                        <aside className={`support-messenger-sidebar ${selectedId !== null || composing ? 'is-mobile-hidden' : ''}`}>
                            <div className="support-messenger-sidebar-head">
                                <div>
                                    <h2 className="support-messenger-sidebar-title">আপনার কথোপকথন</h2>
                                    <p className="support-messenger-sidebar-subtitle">
                                        {loadingList ? 'আপনার ইনবক্স লোড হচ্ছে…' : `${conversations.length}টি কথোপকথন`}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className="support-messenger-new"
                                    onClick={this.startConversation}
                                    aria-label="নতুন সহায়তা কথোপকথন শুরু করুন"
                                    title="নতুন সহায়তা কথোপকথন শুরু করুন"
                                >
                                    <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                </button>
                            </div>
                            <div className="support-messenger-search-wrap">
                                <label className="support-messenger-search">
                                    <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                                    <input
                                        type="search"
                                        value={search}
                                        onChange={(event) => this.setState({search: event.target.value})}
                                        placeholder="কথোপকথন খুঁজুন"
                                        aria-label="কথোপকথন খুঁজুন"
                                    />
                                </label>
                            </div>
                            <div className="support-messenger-list">
                                {loadingList ? (
                                    <p className="support-messenger-list-empty">কথোপকথন লোড হচ্ছে…</p>
                                ) : filteredConversations.length > 0 ? (
                                    filteredConversations.map((conversation) => {
                                        const unreadCount = conversation.unread_count || 0;
                                        return (
                                            <button
                                                type="button"
                                                key={conversation.id}
                                                onClick={() => this.openConversation(conversation.id)}
                                                className={`support-messenger-item ${selectedId === conversation.id ? 'is-active' : ''} ${unreadCount > 0 ? 'is-unread' : ''}`}
                                            >
                                                <span className="support-messenger-avatar is-platform">
                                                    {getChatInitials('প্ল্যাটফর্ম সহায়তা')}
                                                </span>
                                                <span className="support-messenger-item-copy">
                                                    <span className="support-messenger-item-top">
                                                        <span className="support-messenger-item-title">{conversation.subject}</span>
                                                        <time className="support-messenger-item-time">
                                                            {formatChatTime(conversation.latest_message?.created_at)}
                                                        </time>
                                                    </span>
                                                    <span className="support-messenger-item-preview">
                                                        {getChatPreview(conversation.latest_message, 'admin')}
                                                    </span>
                                                    <span className="support-messenger-item-meta">
                                                        প্ল্যাটফর্ম সহায়তা
                                                        <span aria-hidden="true">·</span>
                                                        {conversation.messages_count || 0}টি বার্তা
                                                        {unreadCount > 0 && (
                                                            <span className="support-messenger-unread-badge" aria-label={`${unreadCount}টি অপঠিত বার্তা`}>
                                                                {unreadCount > 99 ? '99+' : unreadCount}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {typingByConversation[conversation.id] && (
                                                        <TypingIndicator
                                                            label="প্ল্যাটফর্ম সহায়তা লিখছে"
                                                            className="mt-1 text-xs text-success"
                                                        />
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })
                                ) : (
                                    <div className="support-messenger-list-empty">
                                        {query ? 'আপনার অনুসন্ধানের সাথে কোনো কথোপকথন মেলে না।' : 'এখনও কোনো সহায়তা কথোপকথন নেই।'}
                                    </div>
                                )}
                            </div>
                        </aside>

                        <section className={`support-messenger-main ${selectedId === null && !composing ? 'is-mobile-hidden' : ''}`}>
                            {composing ? (
                                <>
                                    <header className="support-messenger-main-head">
                                        <button
                                            type="button"
                                            className="support-messenger-back"
                                            onClick={() => this.setState({composing: false})}
                                            aria-label="কথোপকথনে ফিরে যান"
                                        >
                                            <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                                        </button>
                                        <span className="support-messenger-avatar is-platform">
                                            {getChatInitials('প্ল্যাটফর্ম সহায়তা')}
                                        </span>
                                        <div>
                                            <h2 className="support-messenger-main-title">নতুন বার্তা</h2>
                                            <p className="support-messenger-main-subtitle">প্ল্যাটফর্ম সহায়তা টিম</p>
                                        </div>
                                    </header>
                                    <form noValidate onSubmit={this.createConversation} className="support-messenger-form">
                                        <div className="support-messenger-form-card">
                                            <h3>সহায়তা কথোপকথন শুরু করুন</h3>
                                            <p>কিসে সহায়তা চান তা লিখুন। প্ল্যাটফর্ম টিম এখানে উত্তর দেবে।</p>
                                            <label className="support-messenger-field" htmlFor="support-subject">
                                                বিষয়
                                                <input
                                                    id="support-subject"
                                                    maxLength={255}
                                                    value={subject}
                                                    onChange={(event) => this.setState({
                                                        subject: event.target.value,
                                                        error: '',
                                                        fieldErrors: {...this.state.fieldErrors, subject: ''},
                                                    })}
                                                    aria-invalid={Boolean(fieldErrors.subject)}
                                                    aria-describedby={fieldErrors.subject ? 'support-subject-error' : undefined}
                                                    required
                                                />
                                                {fieldErrors.subject && <span id="support-subject-error" className="field-error" role="alert">{fieldErrors.subject}</span>}
                                            </label>
                                            <div className="support-messenger-field">
                                                <label htmlFor="support-first-message">বার্তা</label>
                                                <div className="support-messenger-first-message-input">
                                                    <textarea
                                                        id="support-first-message"
                                                        rows={5}
                                                        maxLength={20000}
                                                        value={firstMessage}
                                                        onChange={(event) => this.setState({
                                                            firstMessage: event.target.value,
                                                            error: '',
                                                            fieldErrors: {...this.state.fieldErrors, firstMessage: ''},
                                                        })}
                                                        aria-invalid={Boolean(fieldErrors.firstMessage)}
                                                        aria-describedby={fieldErrors.firstMessage ? 'support-first-message-error' : undefined}
                                                        required
                                                    />
                                                    <SupportVoiceInput
                                                        onTranscript={(transcript) => this.appendVoiceTranscript('firstMessage', transcript)}
                                                        disabled={saving}
                                                        stopSignal={this.state.voiceStopSignal}
                                                    />
                                                </div>
                                                {fieldErrors.firstMessage && <span id="support-first-message-error" className="field-error" role="alert">{fieldErrors.firstMessage}</span>}
                                            </div>
                                            <div className="support-messenger-form-actions">
                                                <button type="submit" disabled={saving} className="support-messenger-send support-messenger-send-label">
                                                    <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
                                                    {saving ? 'পাঠানো হচ্ছে…' : 'সহায়তায় পাঠান'}
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                </>
                            ) : loadingConversation ? (
                                <div className="support-messenger-empty">
                                    <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                                    <h3>কথোপকথন লোড হচ্ছে</h3>
                                    <p>আপনার বার্তার ইতিহাস অল্প সময়ের মধ্যে এখানে দেখা যাবে।</p>
                                </div>
                            ) : activeConversation ? (
                                <>
                                    <header className="support-messenger-main-head">
                                        <button
                                            type="button"
                                            className="support-messenger-back"
                                            onClick={this.closeConversation}
                                            aria-label="কথোপকথনে ফিরে যান"
                                        >
                                            <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                                        </button>
                                        <span className="support-messenger-avatar is-platform">
                                            {getChatInitials('প্ল্যাটফর্ম সহায়তা')}
                                        </span>
                                        <div className="min-w-0">
                                            <h2 className="support-messenger-main-title">{activeConversation.subject}</h2>
                                            <p className="support-messenger-main-subtitle">
                                                প্ল্যাটফর্ম সহায়তা
                                            </p>
                                        </div>
                                        <span className={`support-messenger-status-pill ${activeConversation.status === 'open' ? 'is-open' : 'is-closed'}`}>
                                            {activeConversation.status === 'open' ? 'খোলা' : activeConversation.status === 'closed' ? 'বন্ধ' : activeConversation.status}
                                        </span>
                                        <button
                                            type="button"
                                            className="support-messenger-select-messages"
                                            disabled={savingMessage || editingMessageId !== null}
                                            onClick={() => this.setState((state) => ({
                                                selectingMessages: !state.selectingMessages,
                                                selectedMessageIds: [],
                                            }))}
                                            aria-pressed={selectingMessages}
                                        >
                                            {selectingMessages ? 'বাতিল' : <><FontAwesomeIcon icon={faTrash} aria-hidden="true" /> নির্বাচন</>}
                                        </button>
                                    </header>
                                    <div ref={this.threadRef} onScroll={this.handleThreadScroll} className="support-messenger-thread">
                                        {messages.length === 0 ? (
                                            <div className="support-messenger-empty">
                                                <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                                                <h3>এখনও কোনো বার্তা নেই</h3>
                                                <p>প্রথম বার্তাটি পাঠান, প্ল্যাটফর্ম টিম এই কথোপকথনে উত্তর দেবে।</p>
                                            </div>
                                        ) : messages.map((message, index) => {
                                            const mine = message.author_role === 'admin';
                                            const previousMessage = messages[index - 1];
                                            const showDay = !previousMessage
                                                || new Date(previousMessage.created_at).toDateString() !== new Date(message.created_at).toDateString();
                                            const author = mine ? 'আপনি' : message.author?.name || 'প্ল্যাটফর্ম সহায়তা';
                                            const deletedForEveryone = Boolean(message.deleted_for_everyone_at);
                                            const ownsMessage = userId !== null && message.author_id === userId;

                                            return (
                                                <React.Fragment key={message.id}>
                                                    {showDay && <span className="support-messenger-day">{formatMessageDay(message.created_at)}</span>}
                                                    <div className={`support-messenger-row ${mine ? 'is-mine' : ''}`}>
                                                        {selectingMessages && !deletedForEveryone && (
                                                            <input
                                                                type="checkbox"
                                                                className="support-messenger-message-select"
                                                                aria-label={`${author}-এর বার্তা নির্বাচন করুন`}
                                                                checked={selectedMessageIds.includes(message.id)}
                                                                onChange={(event) => this.setState((state) => ({
                                                                    selectedMessageIds: event.target.checked
                                                                        ? [...state.selectedMessageIds, message.id]
                                                                        : state.selectedMessageIds.filter((id) => id !== message.id),
                                                                }))}
                                                            />
                                                        )}
                                                        <article className={`support-messenger-bubble ${mine ? 'is-mine' : ''}`}>
                                                            <span className="support-messenger-bubble-author">{author}</span>
                                                            {editingMessageId === message.id ? (
                                                                <textarea
                                                                    className="support-messenger-edit-input"
                                                                    value={editingMessageBody}
                                                                    onChange={(event) => this.setState({editingMessageBody: event.target.value})}
                                                                    maxLength={20000}
                                                                    rows={3}
                                                                    aria-label="বার্তা সম্পাদনা"
                                                                />
                                                            ) : deletedForEveryone ? (
                                                                <p className="support-messenger-bubble-text is-deleted">এই বার্তাটি মুছে ফেলা হয়েছে।</p>
                                                            ) : (
                                                                <p className="support-messenger-bubble-text">{message.body}</p>
                                                            )}
                                                            <span className="support-messenger-bubble-meta">
                                                                <time className="support-messenger-bubble-time">{formatMessageTime(message.created_at)}</time>
                                                                {mine && !deletedForEveryone && <SupportMessageReceipt isRead={Boolean(message.is_read)} />}
                                                            </span>
                                                        </article>
                                                        {ownsMessage && !deletedForEveryone && !selectingMessages && (
                                                            <SupportMessageActions
                                                                editing={editingMessageId === message.id}
                                                                disabled={savingMessage}
                                                                onEdit={() => this.setState({
                                                                    editingMessageId: message.id,
                                                                    editingMessageBody: message.body,
                                                                    error: '',
                                                                })}
                                                                onSave={() => this.saveEditedMessage(message.id)}
                                                                onCancel={() => this.setState({
                                                                    editingMessageId: null,
                                                                    editingMessageBody: '',
                                                                })}
                                                            />
                                                        )}
                                                    </div>
                                                </React.Fragment>
                                            );
                                        })}
                                    </div>
                                    {showScrollToBottom && (
                                        <button
                                            type="button"
                                            className="support-messenger-scroll-bottom"
                                            onPointerDown={(event) => event.preventDefault()}
                                            onClick={() => this.scrollToBottom()}
                                            aria-label="সর্বশেষ বার্তায় যান"
                                            title="সর্বশেষ বার্তায় যান"
                                        >
                                            <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                                        </button>
                                    )}
                                    {typingByConversation[activeConversation.id] && (
                                        <div className="support-chat-typing">
                                            <TypingIndicator label="প্ল্যাটফর্ম সহায়তা লিখছে" />
                                        </div>
                                    )}
                                    {selectingMessages && (
                                        <div className="support-messenger-delete-toolbar">
                                            <span>{selectedMessageIds.length}টি নির্বাচিত</span>
                                            <button
                                                type="button"
                                                disabled={savingMessage || selectedMessageIds.length === 0}
                                                onClick={() => void this.deleteSelectedMessages('me')}
                                            >
                                                আমার জন্য মুছুন
                                            </button>
                                            <button
                                                type="button"
                                                disabled={savingMessage || selectedMessageIds.length === 0}
                                                onClick={() => void this.deleteSelectedMessages('everyone')}
                                            >
                                                সবার জন্য মুছুন
                                            </button>
                                        </div>
                                    )}
                                    {fieldErrors.reply && <p id="support-reply-error" className="field-error mx-3 mb-1" role="alert">{fieldErrors.reply}</p>}
                                    <form noValidate onSubmit={this.sendReply} className="support-messenger-composer">
                                        <div className="support-messenger-input-wrap">
                                            <textarea
                                                value={reply}
                                                onChange={(event) => {
                                                    const value = event.target.value;
                                                    this.setState({
                                                        reply: value,
                                                        error: '',
                                                        fieldErrors: {...this.state.fieldErrors, reply: ''},
                                                    }, () => value.trim() ? this.markTyping() : this.stopTyping());
                                                }}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter' && !event.shiftKey) {
                                                        event.preventDefault();
                                                        event.currentTarget.form?.requestSubmit();
                                                    }
                                                }}
                                                rows={1}
                                                maxLength={20000}
                                                aria-label="বার্তা লিখুন"
                                                aria-invalid={Boolean(fieldErrors.reply)}
                                                aria-describedby={fieldErrors.reply ? 'support-reply-error' : undefined}
                                                placeholder="বার্তা লিখুন…"
                                                required
                                                className="support-messenger-input"
                                            />
                                            <SupportVoiceInput
                                                onTranscript={(transcript) => this.appendVoiceTranscript('reply', transcript)}
                                                disabled={saving}
                                                stopSignal={this.state.voiceStopSignal}
                                            />
                                        </div>
                                        <button type="submit" disabled={saving || !reply.trim()} className="support-messenger-send" aria-label="উত্তর পাঠান" title="উত্তর পাঠান">
                                            <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
                                        </button>
                                    </form>
                                    <div className="support-messenger-hint">পাঠাতে Enter · নতুন লাইনে Shift + Enter</div>
                                </>
                            ) : (
                                <div className="support-messenger-empty">
                                    <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                                    <h3>আপনার সহায়তা কথোপকথন</h3>
                                    <p>পুরো বার্তার ইতিহাস দেখতে একটি কথোপকথন নির্বাচন করুন, অথবা প্ল্যাটফর্ম টিমের সাথে যোগাযোগ করতে নতুন বার্তা শুরু করুন।</p>
                                    {conversations.length === 0 && (
                                        <button type="button" className="support-messenger-empty-action" onClick={this.startConversation}>
                                            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                            কথোপকথন শুরু করুন
                                        </button>
                                    )}
                                </div>
                            )}
                        </section>
                    </div>
                </section>
            </SideBar>
        );
    }
}

export default SupportMessages;

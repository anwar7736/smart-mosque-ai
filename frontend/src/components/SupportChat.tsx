'use client';

import { FormEvent, Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Axios from 'axios';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faChevronDown, faComments, faMagnifyingGlass, faMicrophone, faPaperPlane, faPlus, faStop, faTrash } from '@fortawesome/free-solid-svg-icons';
import API from '../api/API';
import confirmAction from '../utils/confirmAction';
import { formatChatTime, formatMessageDay, formatMessageTime, getChatPreview } from '../lib/support-chat-ui';
import { useVoiceToText } from '../lib/use-voice-to-text';
import SupportAvatar from './SupportAvatar';
import TypingIndicator from './TypingIndicator';
import SupportChatMobileViewport from './SupportChatMobileViewport';
import { useSupportRealtime, useSupportTyping, useSupportTypingIndicators, type SupportConversationReadEvent } from '../lib/support-realtime';
import SupportMessageReceipt from './SupportMessageReceipt';
import SupportMessageActions from './SupportMessageActions';
import cogoToast from '../utils/cogoToast';

type ChatPanel = 'member' | 'tenant-admin';

type SupportMessage = {
  id: number;
  author_id: number | null;
  author_role: string;
  body: string;
  created_at: string;
  deleted_for_everyone_at?: string | null;
  is_read?: boolean;
  author: {name: string; username: string; photo?: string | null} | null;
};

type ConversationPreview = {
  author_role: string;
  body: string;
  created_at: string;
  deleted_for_everyone_at?: string | null;
};

type Conversation = {
  id: number;
  subject: string;
  status: string;
  messages_count?: number;
  unread_count?: number;
  messages?: SupportMessage[];
  creator?: {name: string; username: string; photo?: string | null} | null;
  latest_message?: ConversationPreview | null;
};

type ConversationPage = {
  data: Conversation[];
  current_page: number;
  last_page: number;
  total: number;
};

const EMPTY_PAGE: ConversationPage = {data: [], current_page: 1, last_page: 1, total: 0};

function isConversationPage(value: unknown): value is ConversationPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;

  return Array.isArray(page.data)
    && typeof page.current_page === 'number'
    && typeof page.last_page === 'number'
    && typeof page.total === 'number';
}

function isConversation(value: unknown): value is Conversation {
  return !!value
    && typeof value === 'object'
    && Number.isInteger((value as Conversation).id)
    && Array.isArray((value as Conversation).messages);
}

export default function SupportChat({panel}: {panel: ChatPanel}) {
  const isMember = panel === 'member';
  const [conversations, setConversations] = useState<ConversationPage>(EMPTY_PAGE);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [subject, setSubject] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [reply, setReply] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editingMessageBody, setEditingMessageBody] = useState('');
  const [savingMessage, setSavingMessage] = useState(false);
  const [selectingMessages, setSelectingMessages] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<number[]>([]);
  const [composing, setComposing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [conversationReloadKey, setConversationReloadKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tenantSlug, setTenantSlug] = useState('');
  const [tenantLogo, setTenantLogo] = useState('');
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const conversationLoadVersionRef = useRef(0);
  const {typingByConversation, handleTyping} = useSupportTypingIndicators(isMember ? 'user' : 'admin');

  const conversationsEndpoint = isMember
    ? API.MemberSupportConversations
    : API.TenantMemberConversations;

  const loadConversations = useCallback(async () => {
    const {data} = await Axios.get(conversationsEndpoint);
    if (!isConversationPage(data)) throw new Error('চ্যাট ইনবক্সের তথ্য সঠিক নয়।');
    setConversations(data);
    return data;
  }, [conversationsEndpoint]);

  const loadConversation = useCallback(async (id: number) => {
    const requestVersion = ++conversationLoadVersionRef.current;
    const endpoint = isMember
      ? `${API.MemberSupportConversations}/${id}`
      : `${API.TenantMemberConversations}/${id}`;
    const {data} = await Axios.get(endpoint);
    if (!isConversation(data)) throw new Error('কথোপকথনের তথ্য সঠিক নয়।');
    if (requestVersion === conversationLoadVersionRef.current) setActiveConversation(data);
  }, [isMember]);

  const markConversationRead = useCallback(async (id: number) => {
    const endpoint = isMember
      ? `${API.MemberSupportConversations}/${id}/read`
      : `${API.TenantMemberConversations}/${id}/read`;
    const {data} = await Axios.post(endpoint);
    if (!data || !Number.isInteger(data.unread_count)) {
      throw new Error('কথোপকথন পড়ার অবস্থা সঠিক নয়।');
    }
    setConversations((current) => ({
      ...current,
      data: current.data.map((conversation) => conversation.id === id
        ? {...conversation, unread_count: data.unread_count}
        : conversation),
    }));
    window.dispatchEvent(new Event('support-unread-updated'));
  }, [isMember]);

  useEffect(() => {
    const userId = Number(localStorage.getItem('id'));
    if (Number.isSafeInteger(userId) && userId > 0) setCurrentUserId(userId);

    const match = window.location.pathname.match(/^\/t\/([^/]+)/);
    setTenantSlug(match ? decodeURIComponent(match[1]) : localStorage.getItem('tenant_slug') || '');
  }, []);

  useEffect(() => {
    if (!isMember) return;

    setTenantLogo(localStorage.getItem('shop_logo') || '');
    Axios.get(API.GetShopLogo)
      .then(({data}) => {
        if (!Array.isArray(data)) throw new Error('মসজিদ প্রোফাইলের তথ্য সঠিক নয়।');
        const logo = data[0]?.shop_logo;
        if (typeof logo === 'string') {
          setTenantLogo(logo);
          if (logo) localStorage.setItem('shop_logo', logo);
        }
      })
      .catch((reason: unknown) => {
        console.error('Unable to load mosque support logo:', reason);
      });
  }, [isMember]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadConversations()
      .then((page) => {
        if (active && page.data.length > 0) setSelectedId((current) => current ?? page.data[0].id);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'চ্যাট লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadConversations]);

  useEffect(() => {
    if (selectedId === null) {
      setActiveConversation(null);
      setLoadingConversation(false);
      return;
    }

    let active = true;
    setLoadingConversation(true);
    setError('');
    loadConversation(selectedId)
      .then(() => active ? markConversationRead(selectedId) : undefined)
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'এই কথোপকথন লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoadingConversation(false);
      });
    return () => {
      active = false;
      conversationLoadVersionRef.current += 1;
    };
  }, [conversationReloadKey, loadConversation, markConversationRead, selectedId]);

  const realtimeChannels = useMemo(() => {
    const channels: string[] = [];
    if (!isMember && tenantSlug) channels.push(`tenant-support.${tenantSlug}`);
    const conversationIds = new Set(isMember ? conversations.data.map((conversation) => conversation.id) : []);
    if (selectedId !== null) conversationIds.add(selectedId);
    conversationIds.forEach((id) => channels.push(`support-conversations.${id}`));
    return channels;
  }, [conversations.data, isMember, selectedId, tenantSlug]);

  const handleRealtimeMessage = useCallback((event: {conversation_id: number}) => {
    if (event.conversation_id === selectedId) {
      void loadConversation(selectedId)
        .then(() => markConversationRead(selectedId))
        .then(() => loadConversations())
        .catch((reason: unknown) => {
          setError(reason instanceof Error ? reason.message : 'এই কথোপকথন হালনাগাদ করা যায়নি।');
        });
    } else {
      void loadConversations().catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : 'চ্যাটের তালিকা হালনাগাদ করা যায়নি।');
      });
    }
  }, [loadConversation, loadConversations, markConversationRead, selectedId]);

  const handleRealtimeRead = useCallback((event: SupportConversationReadEvent) => {
    if (event.conversation_id !== selectedId || selectedId === null) return;
    void loadConversation(selectedId).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'বার্তার প্রাপ্তি-স্বীকৃতি হালনাগাদ করা যায়নি।');
    });
  }, [loadConversation, selectedId]);

  const realtimeStatus = useSupportRealtime(realtimeChannels, handleRealtimeMessage, handleTyping, handleRealtimeRead);
  const typingEndpoint = selectedId === null
    ? null
    : `${isMember ? API.MemberSupportConversations : API.TenantMemberConversations}/${selectedId}/typing`;
  const [markTyping, stopTyping] = useSupportTyping(typingEndpoint, realtimeStatus === 'connected');
  const appendVoiceTranscript = useCallback((transcript: string) => {
    if (composing) {
      setFirstMessage((current) => `${current}${current.trim() ? ' ' : ''}${transcript}`.slice(0, 20000));
      setFieldErrors((current) => ({...current, firstMessage: ''}));
      return;
    }

    setReply((current) => `${current}${current.trim() ? ' ' : ''}${transcript}`.slice(0, 20000));
    setError('');
    setFieldErrors((current) => ({...current, reply: ''}));
    if (selectedId !== null) markTyping();
  }, [composing, markTyping, selectedId]);
  const {
    listening: voiceInputActive,
    error: voiceInputError,
    interimText: voiceInterimText,
    toggle: toggleVoiceInput,
    stop: stopVoiceInput,
    clearError: clearVoiceInputError,
  } = useVoiceToText(appendVoiceTranscript);
  const filteredConversations = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return conversations.data;
    return conversations.data.filter((conversation) => (
      `${conversation.subject} ${conversation.creator?.name || ''} ${conversation.latest_message?.body || ''}`
        .toLocaleLowerCase()
        .includes(query)
    ));
  }, [conversations.data, search]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const thread = threadRef.current;
    if (!thread) return;
    thread.scrollTo({top: thread.scrollHeight, behavior});
    isAtBottomRef.current = true;
    setShowScrollToBottom(false);
  }, []);

  const handleThreadScroll = () => {
    const thread = threadRef.current;
    if (!thread) return;
    const atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight <= 1;
    isAtBottomRef.current = atBottom;
    setShowScrollToBottom(!atBottom);
  };

  useLayoutEffect(() => {
    isAtBottomRef.current = true;
    setShowScrollToBottom(false);
  }, [selectedId]);

  useEffect(() => {
    setEditingMessageId(null);
    setEditingMessageBody('');
    setSelectingMessages(false);
    setSelectedMessageIds([]);
  }, [selectedId]);

  useLayoutEffect(() => {
    if (loadingConversation || !activeConversation) return;
    const thread = threadRef.current;
    if (!thread) return;
    if (!isAtBottomRef.current) {
      setShowScrollToBottom(true);
      return;
    }

    thread.scrollTo({top: thread.scrollHeight, behavior: 'smooth'});
    isAtBottomRef.current = true;
    setShowScrollToBottom(false);

    const frame = window.requestAnimationFrame(() => {
      thread.scrollTo({top: thread.scrollHeight, behavior: 'smooth'});
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeConversation?.id, activeConversation?.messages?.length, loadingConversation]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopVoiceInput();
    const nextFieldErrors: Record<string, string> = {};
    if (composing && isMember) {
      if (!subject.trim()) nextFieldErrors.subject = 'বার্তার বিষয় লিখুন।';
      if (!firstMessage.trim()) nextFieldErrors.firstMessage = 'বার্তা লিখুন।';
    } else if (!reply.trim()) {
      nextFieldErrors.reply = 'পাঠানোর আগে বার্তা লিখুন।';
    }

    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;

    stopTyping();
    setError('');
    setSending(true);

    try {
      if (composing && isMember) {
        const {data} = await Axios.post(API.MemberSupportConversations, {
          subject: subject.trim(),
          body: firstMessage.trim(),
        });
        if (!isConversation(data)) throw new Error('নতুন কথোপকথনের উত্তরটি সঠিক নয়।');
        setSubject('');
        setFirstMessage('');
        setComposing(false);
        setSelectedId(data.id);
        setActiveConversation(data);
        await loadConversations();
        cogoToast.success('সহায়তার কথোপকথন তৈরি করা হয়েছে।');
        return;
      }

      if (selectedId === null) throw new Error('বার্তা পাঠানোর আগে একটি কথোপকথন নির্বাচন করুন।');

      const endpoint = isMember
        ? `${API.MemberSupportConversations}/${selectedId}/messages`
        : `${API.TenantMemberConversations}/${selectedId}/messages`;
      const {data} = await Axios.post(endpoint, {body: reply.trim()});
      if (!isConversation(data)) throw new Error('বার্তার উত্তরটি সঠিক নয়।');
      setActiveConversation(data);
      setReply('');
      await loadConversations();
      cogoToast.success('বার্তা পাঠানো হয়েছে।');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'বার্তা পাঠানো যায়নি।';
      setError(message);
      cogoToast.error(message);
    } finally {
      setSending(false);
    }
  }

  async function saveEditedMessage(messageId: number) {
    if (selectedId === null || !editingMessageBody.trim()) {
      setError('সংরক্ষণের আগে একটি বার্তা লিখুন।');
      return;
    }

    setSavingMessage(true);
    setError('');
    try {
      const endpoint = isMember
        ? `${API.MemberSupportConversations}/${selectedId}/messages/${messageId}`
        : `${API.TenantMemberConversations}/${selectedId}/messages/${messageId}`;
      const {data} = await Axios.patch(endpoint, {body: editingMessageBody.trim()});
      if (!isConversation(data)) throw new Error('হালনাগাদ কথোপকথনের উত্তরটি সঠিক নয়।');
      setActiveConversation(data);
      setEditingMessageId(null);
      setEditingMessageBody('');
      await loadConversations();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'বার্তা হালনাগাদ করা যায়নি।');
    } finally {
      setSavingMessage(false);
    }
  }

  async function deleteSelectedMessages(deleteFor: 'me' | 'everyone') {
    if (selectedId === null || selectedMessageIds.length === 0) return;
    const confirmed = await confirmAction({
      title: deleteFor === 'everyone' ? 'সবার জন্য মুছবেন?' : 'শুধু আপনার জন্য মুছবেন?',
      text: deleteFor === 'everyone'
        ? 'নির্বাচিত বার্তাগুলো এই কথোপকথনের সবার জন্য মুছে যাবে।'
        : 'নির্বাচিত বার্তাগুলো শুধু আপনার কথোপকথন থেকে লুকানো হবে।',
      confirmButtonText: deleteFor === 'everyone' ? 'সবার জন্য মুছুন' : 'শুধু আমার জন্য মুছুন',
    });
    if (!confirmed) return;

    setSavingMessage(true);
    setError('');
    try {
      const endpoint = isMember
        ? `${API.MemberSupportConversations}/${selectedId}/messages`
        : `${API.TenantMemberConversations}/${selectedId}/messages`;
      const {data} = await Axios.delete(endpoint, {
        data: {message_ids: selectedMessageIds, delete_for: deleteFor},
      });
      if (!isConversation(data)) throw new Error('হালনাগাদ কথোপকথনের উত্তরটি সঠিক নয়।');
      setActiveConversation(data);
      setSelectedMessageIds([]);
      setSelectingMessages(false);
      await loadConversations();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'বার্তাগুলো মুছে ফেলা যায়নি।');
    } finally {
      setSavingMessage(false);
    }
  }

  const statusLabel = {
    disabled: 'লাইভ আপডেট বন্ধ—চালু করতে Pusher সেটিংস যোগ করুন।',
    connecting: 'সংযোগ স্থাপন হচ্ছে…',
    connected: 'সক্রিয়',
    disconnected: 'আবার সংযোগ হচ্ছে…',
    error: 'লাইভ সংযোগ বিচ্ছিন্ন হয়েছে। বার্তাগুলো স্বাভাবিকভাবেই সংরক্ষিত হবে।',
  }[realtimeStatus];
  const statusClass = realtimeStatus === 'connected'
    ? 'is-live'
    : realtimeStatus === 'error'
      ? 'is-error'
      : '';
  const messageList = activeConversation?.messages || [];

  return (
    <section className="support-chat-page">
      <header className="support-chat-heading">
        <div className="support-chat-heading-copy">
          <span className="support-chat-heading-mark" aria-hidden="true">
            <FontAwesomeIcon icon={faComments} />
          </span>
          <div>
            <p className="support-chat-eyebrow">{isMember ? 'মসজিদ সহায়তা' : 'সদস্যের ইনবক্স'}</p>
            <h1 className="support-chat-title">
              {isMember ? 'মসজিদ প্রশাসকের সঙ্গে কথা বলুন' : 'সদস্যদের কথোপকথন'}
            </h1>
            <p className="support-chat-description">
              {isMember
                ? 'আপনার প্রশ্ন করুন এবং সব কথোপকথন এক জায়গায় রাখুন।'
                : 'সদস্যদের প্রশ্নের উত্তর দিন এবং সব কথোপকথন এখানে দেখুন।'}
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
        <SupportChatMobileViewport />
        <aside className={`support-messenger-sidebar ${selectedId !== null || composing ? 'is-mobile-hidden' : ''}`}>
          <div className="support-messenger-sidebar-head">
            <div>
              <h2 className="support-messenger-sidebar-title">কথোপকথন</h2>
              <p className="support-messenger-sidebar-subtitle">
                {loading ? 'ইনবক্স লোড হচ্ছে…' : `${conversations.total}টি কথোপকথন`}
              </p>
            </div>
            {isMember && (
              <button
                type="button"
                className="support-messenger-new"
                onClick={() => {
                  stopVoiceInput();
                  setSelectedId(null);
                  setActiveConversation(null);
                  setComposing(true);
                  setFieldErrors({});
                  setError('');
                }}
                aria-label="নতুন চ্যাট শুরু করুন"
                title="নতুন চ্যাট শুরু করুন"
              >
                <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="support-messenger-search-wrap">
            <label className="support-messenger-search">
              <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
              <input
                name="subject"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="কথোপকথন খুঁজুন"
                aria-label="কথোপকথন খুঁজুন"
              />
            </label>
          </div>
          <div className="support-messenger-list">
            {loading ? (
              <p className="support-messenger-list-empty">চ্যাট লোড হচ্ছে…</p>
            ) : filteredConversations.length > 0 ? (
              filteredConversations.map((conversation) => {
                const contact = isMember ? 'মসজিদ প্রশাসক' : conversation.creator?.name || 'সদস্য';
                const unreadCount = conversation.unread_count || 0;
                return (
                  <button
                    type="button"
                    key={conversation.id}
                    onClick={() => {
                      stopVoiceInput();
                      setComposing(false);
                      setActiveConversation(null);
                      setLoadingConversation(true);
                      setSelectedId(conversation.id);
                      setConversationReloadKey((current) => current + 1);
                      setFieldErrors({});
                      setError('');
                    }}
                    className={`support-messenger-item ${selectedId === conversation.id ? 'is-active' : ''} ${unreadCount > 0 ? 'is-unread' : ''}`}
                  >
                    <SupportAvatar
                      name={contact}
                      photo={isMember ? tenantLogo : conversation.creator?.photo}
                      className={isMember ? 'is-admin' : 'is-member'}
                    />
                    <span className="support-messenger-item-copy">
                      <span className="support-messenger-item-top">
                        <span className="support-messenger-item-title">{conversation.subject}</span>
                        <time className="support-messenger-item-time">
                          {formatChatTime(conversation.latest_message?.created_at)}
                        </time>
                      </span>
                      <span className="support-messenger-item-preview">
                        {getChatPreview(conversation.latest_message, isMember ? 'user' : 'admin')}
                      </span>
                      <span className="support-messenger-item-meta">
                        {contact}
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
                          label={isMember ? 'মসজিদ প্রশাসক লিখছেন' : `${contact} লিখছেন`}
                          className="mt-1 text-xs"
                        />
                      )}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="support-messenger-list-empty">
                {search.trim()
                  ? 'আপনার খোঁজার সঙ্গে মেলে এমন কথোপকথন নেই।'
                  : isMember ? 'মসজিদ প্রশাসকের সঙ্গে নতুন কথোপকথন শুরু করুন।' : 'এখনও কোনো সদস্যের কথোপকথন নেই।'}
              </div>
            )}
          </div>
        </aside>

        <section className={`support-messenger-main ${selectedId === null && !composing ? 'is-mobile-hidden' : ''}`}>
          {composing && isMember ? (
            <>
              <header className="support-messenger-main-head">
                <button
                  type="button"
                  className="support-messenger-back"
                  onClick={() => {
                    stopVoiceInput();
                    setComposing(false);
                  }}
                  aria-label="কথোপকথনের তালিকায় ফিরে যান"
                >
                  <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                </button>
                <SupportAvatar name="মসজিদ প্রশাসক" photo={tenantLogo} className="is-admin" />
                <div>
                  <h2 className="support-messenger-main-title">নতুন বার্তা</h2>
                  <p className="support-messenger-main-subtitle">মসজিদ প্রশাসকের সহায়তা</p>
                </div>
              </header>
              <form noValidate onSubmit={sendMessage} className="support-messenger-form">
                <div className="support-messenger-form-card">
                  <h3>কথোপকথন শুরু করুন</h3>
                  <p>বার্তার বিষয় ও বিবরণ স্পষ্টভাবে লিখুন। মসজিদ প্রশাসক এখানেই উত্তর দেবেন।</p>
                  <label className="support-messenger-field">
                    বিষয়
                    <input
                      value={subject}
                      onChange={(event) => {
                        setSubject(event.target.value);
                        setFieldErrors((current) => ({...current, subject: ''}));
                      }}
                      aria-invalid={Boolean(fieldErrors.subject)}
                      aria-describedby={fieldErrors.subject ? 'support-subject-error' : undefined}
                      maxLength={255}
                      required
                    />
                    {fieldErrors.subject && <span id="support-subject-error" className="field-error" role="alert">{fieldErrors.subject}</span>}
                  </label>
                  <div className="support-messenger-field">
                    <label htmlFor="support-first-message">বার্তা</label>
                    <div className="support-messenger-first-message-input">
                    <textarea
                      id="support-first-message"
                      name="firstMessage"
                      value={firstMessage}
                      onChange={(event) => {
                        setFirstMessage(event.target.value);
                        clearVoiceInputError();
                        setFieldErrors((current) => ({...current, firstMessage: ''}));
                      }}
                      aria-invalid={Boolean(fieldErrors.firstMessage)}
                      aria-describedby={fieldErrors.firstMessage ? 'support-first-message-error' : undefined}
                      maxLength={20000}
                      required
                    />
                    <button
                      type="button"
                      className={`support-messenger-voice ${voiceInputActive ? 'is-listening' : ''}`}
                      onClick={toggleVoiceInput}
                      disabled={sending}
                      aria-label={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'ভয়েস ইনপুট চালু করুন'}
                      aria-pressed={voiceInputActive}
                      title={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'বাংলায় বলুন'}
                    >
                      <FontAwesomeIcon icon={voiceInputActive ? faStop : faMicrophone} aria-hidden="true" />
                    </button>
                    </div>
                    {(voiceInputActive || voiceInterimText) && (
                      <span className="support-messenger-voice-feedback" role="status">
                        {voiceInputActive ? 'শোনা হচ্ছে…' : 'লেখায় রূপান্তর হচ্ছে…'} {voiceInterimText}
                      </span>
                    )}
                    {voiceInputError && <span className="support-messenger-voice-error" role="alert">{voiceInputError}</span>}
                    {fieldErrors.firstMessage && <span id="support-first-message-error" className="field-error" role="alert">{fieldErrors.firstMessage}</span>}
                  </div>
                  <div className="support-messenger-form-actions">
                    <button type="submit" disabled={sending} className="support-messenger-send support-messenger-send-label">
                      <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
                      {sending ? 'পাঠানো হচ্ছে…' : 'বার্তা পাঠান'}
                    </button>
                  </div>
                </div>
              </form>
            </>
          ) : activeConversation ? (
            <>
              <header className="support-messenger-main-head">
                <button
                  type="button"
                  className="support-messenger-back"
                  onClick={() => {
                    setActiveConversation(null);
                    setSelectedId(null);
                  }}
                  aria-label="কথোপকথনের তালিকায় ফিরে যান"
                >
                  <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                </button>
                <SupportAvatar
                  name={isMember ? 'মসজিদ প্রশাসক' : activeConversation.creator?.name || 'সদস্য'}
                  photo={isMember ? tenantLogo : activeConversation.creator?.photo}
                  className={isMember ? 'is-admin' : 'is-member'}
                />
                <div className="min-w-0">
                  <h2 className="support-messenger-main-title">{activeConversation.subject}</h2>
                  <p className="support-messenger-main-subtitle">
                    {isMember ? 'মসজিদ প্রশাসক' : activeConversation.creator?.name || 'সদস্য'}
                  </p>
                </div>
                <span className={`support-messenger-status-pill ${activeConversation.status === 'open' ? 'is-open' : 'is-closed'}`}>
                  {activeConversation.status === 'open' ? 'চালু' : 'বন্ধ'}
                </span>
                <button
                  type="button"
                  className="support-messenger-select-messages"
                  disabled={savingMessage || editingMessageId !== null}
                  onClick={() => {
                    setSelectingMessages((current) => !current);
                    setSelectedMessageIds([]);
                  }}
                  aria-pressed={selectingMessages}
                >
                  {selectingMessages ? 'বাতিল' : <><FontAwesomeIcon icon={faTrash} aria-hidden="true" /> নির্বাচন করুন</>}
                </button>
              </header>
              <div ref={threadRef} onScroll={handleThreadScroll} className="support-messenger-thread">
                {messageList.length === 0 ? (
                  <div className="support-messenger-empty">
                    <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                    <h3>এখনও কোনো বার্তা নেই</h3>
                    <p>কথোপকথন শুরু করতে প্রথম বার্তাটি পাঠান।</p>
                  </div>
                ) : messageList.map((message, index) => {
                  const mine = isMember ? message.author_role === 'user' : message.author_role === 'admin';
                  const previousMessage = messageList[index - 1];
                  const showDay = !previousMessage
                    || new Date(previousMessage.created_at).toDateString() !== new Date(message.created_at).toDateString();
                  const author = mine ? 'আপনি' : isMember ? 'মসজিদ প্রশাসক' : message.author?.name || 'সদস্য';
                  const deletedForEveryone = Boolean(message.deleted_for_everyone_at);
                  const ownsMessage = currentUserId !== null && message.author_id === currentUserId;
                  const editing = editingMessageId === message.id;

                  return (
                    <Fragment key={message.id}>
                      {showDay && <span className="support-messenger-day">{formatMessageDay(message.created_at)}</span>}
                      <div className={`support-messenger-row ${mine ? 'is-mine' : ''}`}>
                        {selectingMessages && !deletedForEveryone && (
                          <input
                            type="checkbox"
                            className="support-messenger-message-select"
                            aria-label={`${author} থেকে বার্তা নির্বাচন করুন`}
                            checked={selectedMessageIds.includes(message.id)}
                            onChange={(event) => setSelectedMessageIds((current) => (
                              event.target.checked
                                ? [...current, message.id]
                                : current.filter((id) => id !== message.id)
                            ))}
                          />
                        )}
                        <article className={`support-messenger-bubble ${mine ? 'is-mine' : ''}`}>
                          <span className="support-messenger-bubble-author">{author}</span>
                          {editing ? (
                            <textarea
                              className="support-messenger-edit-input"
                              value={editingMessageBody}
                              onChange={(event) => setEditingMessageBody(event.target.value)}
                              maxLength={20000}
                              rows={3}
                              aria-label="বার্তা সম্পাদনা করুন"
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
                            editing={editing}
                            disabled={savingMessage}
                            onEdit={() => {
                              setEditingMessageId(message.id);
                              setEditingMessageBody(message.body);
                              setError('');
                            }}
                            onSave={() => void saveEditedMessage(message.id)}
                            onCancel={() => {
                              setEditingMessageId(null);
                              setEditingMessageBody('');
                            }}
                          />
                        )}
                      </div>
                    </Fragment>
                  );
                })}
              </div>
              {showScrollToBottom && (
                <button
                  type="button"
                  className="support-messenger-scroll-bottom"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => scrollToBottom()}
                  aria-label="সর্বশেষ বার্তায় যান"
                  title="সর্বশেষ বার্তায় যান"
                >
                  <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                </button>
              )}
              {typingByConversation[activeConversation.id] && (
                <div className="support-chat-typing">
                  <TypingIndicator
                    label={isMember ? 'মসজিদ প্রশাসক লিখছেন' : `${activeConversation.creator?.name || 'সদস্য'} লিখছেন`}
                  />
                </div>
              )}
              {selectingMessages && (
                <div className="support-messenger-delete-toolbar">
                  <span>{selectedMessageIds.length}টি নির্বাচিত</span>
                  <button
                    type="button"
                    disabled={savingMessage || selectedMessageIds.length === 0}
                    onClick={() => void deleteSelectedMessages('me')}
                  >
                    শুধু আমার জন্য মুছুন
                  </button>
                  <button
                    type="button"
                    disabled={savingMessage || selectedMessageIds.length === 0}
                    onClick={() => void deleteSelectedMessages('everyone')}
                  >
                    সবার জন্য মুছুন
                  </button>
                </div>
              )}
              {fieldErrors.reply && <p id="support-reply-error" className="field-error mx-3 mb-1" role="alert">{fieldErrors.reply}</p>}
              <form noValidate onSubmit={sendMessage} className="support-messenger-composer">
                <div className="support-messenger-input-wrap">
                  <textarea
                    name="reply"
                    value={reply}
                    onChange={(event) => {
                      setReply(event.target.value);
                      setError('');
                      clearVoiceInputError();
                      setFieldErrors((current) => ({...current, reply: ''}));
                      if (event.target.value.trim()) markTyping();
                      else stopTyping();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    rows={1}
                    maxLength={20000}
                    required
                    aria-label="বার্তা লিখুন"
                    aria-invalid={Boolean(fieldErrors.reply)}
                    aria-describedby={fieldErrors.reply ? 'support-reply-error' : undefined}
                    placeholder="বার্তা লিখুন…"
                    className="support-messenger-input"
                  />
                  <button
                    type="button"
                    className={`support-messenger-voice ${voiceInputActive ? 'is-listening' : ''}`}
                    onClick={toggleVoiceInput}
                    disabled={sending}
                    aria-label={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'ভয়েস ইনপুট চালু করুন'}
                    aria-pressed={voiceInputActive}
                    title={voiceInputActive ? 'ভয়েস ইনপুট বন্ধ করুন' : 'বাংলায় বলুন'}
                  >
                    <FontAwesomeIcon icon={voiceInputActive ? faStop : faMicrophone} aria-hidden="true" />
                  </button>
                </div>
                <button type="submit" disabled={sending || !reply.trim()} className="support-messenger-send" aria-label="বার্তা পাঠান" title="বার্তা পাঠান">
                  <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
                </button>
              </form>
              {(voiceInputActive || voiceInterimText) && (
                <p className="support-messenger-voice-feedback" role="status">
                  {voiceInputActive ? 'শোনা হচ্ছে…' : 'লেখায় রূপান্তর হচ্ছে…'} {voiceInterimText}
                </p>
              )}
              {voiceInputError && <p className="support-messenger-voice-error" role="alert">{voiceInputError}</p>}
              <div className="support-messenger-hint">পাঠাতে Enter চাপুন · নতুন লাইনের জন্য Shift + Enter চাপুন</div>
            </>
          ) : loadingConversation ? (
            <div className="support-messenger-empty" role="status">
              <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
              <h3>কথোপকথন লোড হচ্ছে</h3>
              <p>কিছুক্ষণের মধ্যেই আপনার বার্তাগুলো এখানে দেখা যাবে।</p>
            </div>
          ) : loading ? (
            <div className="support-messenger-empty">
              <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
              <h3>কথোপকথন লোড হচ্ছে</h3>
              <p>কিছুক্ষণের মধ্যেই আপনার বার্তাগুলো এখানে দেখা যাবে।</p>
            </div>
          ) : (
            <div className="support-messenger-empty">
              <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
              <h3>{isMember ? 'আপনার মসজিদের সহায়তা কথোপকথন এখান থেকে শুরু' : 'আপনার সদস্যদের কথোপকথন'}</h3>
              <p>
                {isMember
                  ? 'পুরো বার্তার ইতিহাস দেখতে একটি কথোপকথন বেছে নিন, অথবা মসজিদ প্রশাসকের সঙ্গে নতুন কথোপকথন শুরু করুন।'
                  : 'বার্তা পড়তে এবং সরাসরি উত্তর দিতে সদস্যের কথোপকথন বেছে নিন।'}
              </p>
              {isMember && conversations.data.length === 0 && (
                <button
                  type="button"
                  className="support-messenger-empty-action"
                  onClick={() => {
                    setComposing(true);
                    setFieldErrors({});
                    setError('');
                  }}
                >
                  <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                  নতুন কথোপকথন শুরু করুন
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

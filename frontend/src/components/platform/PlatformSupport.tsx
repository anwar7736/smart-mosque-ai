'use client';

import { Fragment, FormEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faChevronDown, faComments, faMagnifyingGlass, faMicrophone, faPaperPlane, faStop, faTrash } from '@fortawesome/free-solid-svg-icons';
import TypingIndicator from '../TypingIndicator';
import { useSupportRealtime, useSupportTyping, useSupportTypingIndicators, type SupportConversationReadEvent } from '../../lib/support-realtime';
import { formatChatTime, formatMessageDay, formatMessageTime, getChatPreview } from '../../lib/support-chat-ui';
import { useVoiceToText } from '../../lib/use-voice-to-text';
import SupportAvatar from '../SupportAvatar';
import SupportMessageReceipt from '../SupportMessageReceipt';
import SupportChatMobileViewport from '../SupportChatMobileViewport';
import SupportMessageActions from '../SupportMessageActions';
import confirmAction from '../../utils/confirmAction';
import cogoToast from '../../utils/cogoToast';

type SupportMessage = {
  id: number;
  author_id: number | null;
  author_role: string;
  body: string;
  created_at: string;
  deleted_for_everyone_at?: string | null;
  is_read?: boolean;
  author: { name: string; username: string; photo?: string | null } | null;
};

type SupportConversation = {
  id: number;
  subject: string;
  status: string;
  messages_count?: number;
  unread_count?: number;
  messages?: SupportMessage[];
  tenant?: {
    name: string;
    slug: string;
    admin_profile?: {shop_logo?: string | null} | null;
  } | null;
  creator?: { name: string; username: string; photo?: string | null } | null;
  latest_message?: {
    author_role: string;
    body: string;
    created_at: string;
    deleted_for_everyone_at?: string | null;
  } | null;
};

type ConversationPage = {
  data: SupportConversation[];
  current_page: number;
  last_page: number;
  total: number;
};

async function readJson(response: Response): Promise<unknown> {
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'message' in result
      ? String(result.message)
      : 'The support request failed.';
    throw new Error(message);
  }
  return result;
}

function isConversationPage(value: unknown): value is ConversationPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;
  return Array.isArray(page.data)
    && typeof page.current_page === 'number'
    && typeof page.last_page === 'number'
    && typeof page.total === 'number';
}

export default function PlatformSupport() {
  const [conversations, setConversations] = useState<ConversationPage>({
    data: [],
    current_page: 1,
    last_page: 1,
    total: 0,
  });
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeConversation, setActiveConversation] = useState<SupportConversation | null>(null);
  const [reply, setReply] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editingMessageBody, setEditingMessageBody] = useState('');
  const [savingMessage, setSavingMessage] = useState(false);
  const [selectingMessages, setSelectingMessages] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<number[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [conversationReloadKey, setConversationReloadKey] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [replyError, setReplyError] = useState('');
  const [search, setSearch] = useState('');
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const {typingByConversation, handleTyping} = useSupportTypingIndicators('platform_admin');
  const threadRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const forceScrollOnNextLoadRef = useRef(false);
  const conversationLoadVersionRef = useRef(0);

  useEffect(() => {
    const userId = Number(localStorage.getItem('id'));
    if (Number.isSafeInteger(userId) && userId > 0) setCurrentUserId(userId);
  }, []);

  const loadConversation = useCallback(async (conversationId: number) => {
    const requestVersion = ++conversationLoadVersionRef.current;
    const result = await readJson(await fetch(
      `/api/backend/platform/support/conversations/${conversationId}`,
      {cache: 'no-store'}
    ));
    if (!result || typeof result !== 'object' || !('messages' in result) || !Array.isArray(result.messages)) {
      throw new Error('The support conversation response was invalid.');
    }
    if (requestVersion === conversationLoadVersionRef.current) {
      setActiveConversation(result as SupportConversation);
    }
  }, []);

  const markConversationRead = useCallback(async (conversationId: number) => {
    const result = await readJson(await fetch(
      `/api/backend/platform/support/conversations/${conversationId}/read`,
      {
        method: 'POST',
        headers: {Accept: 'application/json'},
      }
    ));
    if (
      !result
      || typeof result !== 'object'
      || !('unread_count' in result)
      || typeof result.unread_count !== 'number'
      || !Number.isInteger(result.unread_count)
    ) {
      throw new Error('The conversation read status response was invalid.');
    }
    const unreadCount = result.unread_count;
    setConversations((current) => ({
      ...current,
      data: current.data.map((conversation) => conversation.id === conversationId
        ? {...conversation, unread_count: unreadCount}
        : conversation),
    }));
    window.dispatchEvent(new Event('support-unread-updated'));
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setError('');
    fetch(`/api/backend/platform/support/conversations?page=${page}`, { cache: 'no-store' })
      .then(readJson)
      .then((result) => {
        if (!isConversationPage(result)) throw new Error('The support inbox response was invalid.');
        if (active) setConversations(result);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load support messages.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [page, refreshKey]);

  useEffect(() => {
    isAtBottomRef.current = true;
    setShowScrollToBottom(false);

    if (selectedId === null) {
      setActiveConversation(null);
      return;
    }

    let active = true;
    setActiveConversation(null);
    setLoadingConversation(true);
    setError('');
    loadConversation(selectedId)
      .then(() => active ? markConversationRead(selectedId) : undefined)
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this conversation.');
      })
      .finally(() => {
        if (active) setLoadingConversation(false);
      });
    return () => {
      active = false;
      conversationLoadVersionRef.current += 1;
    };
  }, [conversationReloadKey, loadConversation, markConversationRead, selectedId]);

  const realtimeChannels = useMemo(() => [
    'platform-support',
    ...(selectedId === null ? [] : [`support-conversations.${selectedId}`]),
  ], [selectedId]);
  const handleRealtimeMessage = useCallback((event: {conversation_id: number}) => {
    if (event.conversation_id === selectedId) {
      void loadConversation(selectedId)
        .then(() => markConversationRead(selectedId))
        .then(() => setRefreshKey((current) => current + 1))
        .catch((reason: unknown) => {
          setError(reason instanceof Error ? reason.message : 'Unable to refresh this conversation.');
        });
    } else {
      setRefreshKey((current) => current + 1);
    }
  }, [loadConversation, markConversationRead, selectedId]);
  const handleRealtimeRead = useCallback((event: SupportConversationReadEvent) => {
    if (event.conversation_id !== selectedId || selectedId === null) return;
    void loadConversation(selectedId).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'Unable to refresh message receipts.');
    });
  }, [loadConversation, selectedId]);
  const realtimeStatus = useSupportRealtime(realtimeChannels, handleRealtimeMessage, handleTyping, handleRealtimeRead);
  const typingEndpoint = selectedId === null
    ? null
    : `/api/backend/platform/support/conversations/${selectedId}/typing`;
  const [markTyping, stopTyping] = useSupportTyping(typingEndpoint, realtimeStatus === 'connected');
  const appendVoiceTranscript = useCallback((transcript: string) => {
    setReply((current) => `${current}${current.trim() ? ' ' : ''}${transcript}`.slice(0, 20000));
    setError('');
    setReplyError('');
    if (selectedId !== null) markTyping();
  }, [markTyping, selectedId]);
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
      `${conversation.subject} ${conversation.tenant?.name || ''} ${conversation.latest_message?.body || ''}`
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

  useEffect(() => {
    isAtBottomRef.current = true;
    setShowScrollToBottom(false);
    setEditingMessageId(null);
    setEditingMessageBody('');
    setSelectingMessages(false);
    setSelectedMessageIds([]);
  }, [selectedId]);

  useLayoutEffect(() => {
    if (loadingConversation || !activeConversation) return;
    const thread = threadRef.current;
    if (!thread) return;
    const shouldForceScroll = forceScrollOnNextLoadRef.current;
    forceScrollOnNextLoadRef.current = false;
    if (!shouldForceScroll && !isAtBottomRef.current) {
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

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopVoiceInput();
    if (selectedId === null) return;
    if (!reply.trim()) {
      setReplyError('Enter a reply before sending.');
      return;
    }

    stopTyping();
    setSending(true);
    setError('');
    setReplyError('');
    try {
      const response = await fetch(`/api/backend/platform/support/conversations/${selectedId}/messages`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({body: reply.trim()}),
      });
      const result = await readJson(response);
      if (!result || typeof result !== 'object' || !('messages' in result) || !Array.isArray(result.messages)) {
        throw new Error('The support reply response was invalid.');
      }
      setActiveConversation(result as SupportConversation);
      setReply('');
      setRefreshKey((current) => current + 1);
      cogoToast.success('Reply sent.');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Unable to send your reply.';
      setError(message);
      cogoToast.error(message);
    } finally {
      setSending(false);
    }
  }

  async function saveEditedMessage(messageId: number) {
    if (selectedId === null || !editingMessageBody.trim()) {
      setError('Write a message before saving.');
      return;
    }

    setSavingMessage(true);
    setError('');
    try {
      const response = await fetch(
        `/api/backend/platform/support/conversations/${selectedId}/messages/${messageId}`,
        {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify({body: editingMessageBody.trim()}),
        }
      );
      const result = await readJson(response);
      if (!result || typeof result !== 'object' || !('messages' in result) || !Array.isArray(result.messages)) {
        throw new Error('The updated conversation response was invalid.');
      }
      setActiveConversation(result as SupportConversation);
      setEditingMessageId(null);
      setEditingMessageBody('');
      setRefreshKey((current) => current + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update this message.');
    } finally {
      setSavingMessage(false);
    }
  }

  async function deleteSelectedMessages(deleteFor: 'me' | 'everyone') {
    if (selectedId === null || selectedMessageIds.length === 0) return;
    const confirmed = await confirmAction({
      title: deleteFor === 'everyone' ? 'Delete for everyone?' : 'Delete for me?',
      text: deleteFor === 'everyone'
        ? 'Selected messages will be removed for everyone in this conversation.'
        : 'Selected messages will only be hidden from your conversation.',
      confirmButtonText: deleteFor === 'everyone' ? 'Delete for everyone' : 'Delete for me',
    });
    if (!confirmed) return;

    setSavingMessage(true);
    setError('');
    try {
      const response = await fetch(
        `/api/backend/platform/support/conversations/${selectedId}/messages`,
        {
          method: 'DELETE',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify({message_ids: selectedMessageIds, delete_for: deleteFor}),
        }
      );
      const result = await readJson(response);
      if (!result || typeof result !== 'object' || !('messages' in result) || !Array.isArray(result.messages)) {
        throw new Error('The updated conversation response was invalid.');
      }
      setActiveConversation(result as SupportConversation);
      setSelectedMessageIds([]);
      setSelectingMessages(false);
      setRefreshKey((current) => current + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete these messages.');
    } finally {
      setSavingMessage(false);
    }
  }

  const statusLabel = realtimeStatus === 'connected'
    ? 'Live updates connected'
    : realtimeStatus === 'disabled'
      ? 'Add Pusher keys to enable live updates'
      : realtimeStatus === 'error'
        ? 'Live connection failed; messages remain available'
        : realtimeStatus === 'disconnected'
          ? 'Reconnecting to live updates…'
          : 'Connecting to live updates…';
  const statusClass = realtimeStatus === 'connected'
    ? 'is-live'
    : realtimeStatus === 'error'
      ? 'is-error'
      : '';
  const messages = activeConversation?.messages || [];

  return (
    <section className="platform-page platform-support-page">
      <div>
        <div className="support-chat-page platform-support-chat-page">
          <header className="support-chat-heading">
            <div className="support-chat-heading-copy">
              <span className="support-chat-heading-mark" aria-hidden="true">
                <FontAwesomeIcon icon={faComments} />
              </span>
              <div>
                <p className="support-chat-eyebrow">Support</p>
                <h1 className="support-chat-title">Platform support inbox</h1>
                <p className="support-chat-description">
                  Read canteen admin requests and reply in the conversation thread.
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
            <aside className={`support-messenger-sidebar ${selectedId !== null ? 'is-mobile-hidden' : ''}`}>
              <div className="support-messenger-sidebar-head">
                <div>
                  <h2 className="support-messenger-sidebar-title">Canteen messages</h2>
                  <p className="support-messenger-sidebar-subtitle">
                    {loadingList ? 'Loading inbox…' : `${conversations.total} support conversation${conversations.total === 1 ? '' : 's'}`}
                  </p>
                </div>
              </div>
              <div className="support-messenger-search-wrap">
                <label className="support-messenger-search">
                  <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search canteens or messages"
                    aria-label="Search support conversations"
                  />
                </label>
              </div>
              <div className="support-messenger-list">
                {loadingList ? (
                  <p className="support-messenger-list-empty">Loading messages…</p>
                ) : filteredConversations.length > 0 ? (
                  filteredConversations.map((conversation) => {
                    const tenantName = conversation.tenant?.name || 'Unknown canteen';
                    const unreadCount = conversation.unread_count || 0;
                    return (
                      <button
                        type="button"
                        key={conversation.id}
                        onClick={() => {
                          stopVoiceInput();
                          forceScrollOnNextLoadRef.current = true;
                          setActiveConversation(null);
                          setLoadingConversation(true);
                          setSelectedId(conversation.id);
                          setConversationReloadKey((current) => current + 1);
                          setReplyError('');
                          setReply('');
                          setError('');
                        }}
                        className={`support-messenger-item ${selectedId === conversation.id ? 'is-active' : ''} ${unreadCount > 0 ? 'is-unread' : ''}`}
                      >
                        <SupportAvatar
                          name={tenantName}
                          photo={conversation.tenant?.admin_profile?.shop_logo}
                          className="is-member"
                        />
                        <span className="support-messenger-item-copy">
                          <span className="support-messenger-item-top">
                            <span className="support-messenger-item-title">{tenantName}</span>
                            <time className="support-messenger-item-time">
                              {formatChatTime(conversation.latest_message?.created_at)}
                            </time>
                          </span>
                          <span className="support-messenger-item-preview">{conversation.subject}</span>
                          <span className="support-messenger-item-preview">
                            {getChatPreview(conversation.latest_message, 'platform_admin')}
                          </span>
                          <span className="support-messenger-item-meta">
                            {conversation.messages_count || 0} messages
                            {unreadCount > 0 && (
                              <span className="support-messenger-unread-badge" aria-label={`${unreadCount} unread messages`}>
                                {unreadCount > 99 ? '99+' : unreadCount}
                              </span>
                            )}
                          </span>
                          {typingByConversation[conversation.id] && (
                            <TypingIndicator
                              label="Canteen admin is typing"
                              className="mt-1 text-xs text-emerald-700"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="support-messenger-list-empty">
                    {search.trim() ? 'No conversations match your search.' : 'No support requests yet.'}
                  </div>
                )}
              </div>
              <div className="support-messenger-pagination">
                <button
                  type="button"
                  disabled={loadingList || page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </button>
                <span>Page {conversations.current_page} of {conversations.last_page}</span>
                <button
                  type="button"
                  disabled={loadingList || page >= conversations.last_page}
                  onClick={() => setPage((current) => Math.min(conversations.last_page, current + 1))}
                >
                  Next
                </button>
              </div>
            </aside>

            <section className={`support-messenger-main ${selectedId === null ? 'is-mobile-hidden' : ''}`}>
              {loadingConversation ? (
                <div className="support-messenger-empty">
                  <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                  <h3>Loading conversation</h3>
                  <p>The message history will appear here in a moment.</p>
                </div>
              ) : activeConversation ? (
                <>
                  <header className="support-messenger-main-head">
                    <button
                      type="button"
                      className="support-messenger-back"
                      onClick={() => {
                        setSelectedId(null);
                        setActiveConversation(null);
                      }}
                      aria-label="Back to canteen messages"
                    >
                      <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                    </button>
                    <SupportAvatar
                      name={activeConversation.tenant?.name || 'Canteen'}
                      photo={activeConversation.tenant?.admin_profile?.shop_logo}
                      className="is-member"
                    />
                    <div className="min-w-0">
                      <h2 className="support-messenger-main-title">
                        {activeConversation.tenant?.name || 'Unknown canteen'}
                      </h2>
                      <p className="support-messenger-main-subtitle">
                        {activeConversation.subject} · {activeConversation.creator?.name || 'Deleted account'}
                      </p>
                    </div>
                    <span className={`support-messenger-status-pill ${activeConversation.status === 'open' ? 'is-open' : 'is-closed'}`}>
                      {activeConversation.status}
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
                      {selectingMessages ? 'Cancel' : <><FontAwesomeIcon icon={faTrash} aria-hidden="true" /> Select</>}
                    </button>
                  </header>
                  <div ref={threadRef} onScroll={handleThreadScroll} className="support-messenger-thread">
                    {messages.length === 0 ? (
                      <div className="support-messenger-empty">
                        <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                        <h3>No messages yet</h3>
                        <p>Send a reply to start helping this canteen.</p>
                      </div>
                    ) : messages.map((message, index) => {
                      const mine = message.author_role === 'platform_admin';
                      const previousMessage = messages[index - 1];
                      const showDay = !previousMessage
                        || new Date(previousMessage.created_at).toDateString() !== new Date(message.created_at).toDateString();
                      const author = mine ? 'You' : message.author?.name || 'Canteen admin';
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
                                aria-label={`Select message from ${author}`}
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
                                  name="reply"
                                  required
                                  className="support-messenger-edit-input"
                                  value={editingMessageBody}
                                  onChange={(event) => setEditingMessageBody(event.target.value)}
                                  maxLength={20000}
                                  rows={3}
                                  aria-label="Edit message"
                                />
                              ) : deletedForEveryone ? (
                                <p className="support-messenger-bubble-text is-deleted">This message was deleted.</p>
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
                      aria-label="Scroll to latest messages"
                      title="Scroll to latest messages"
                    >
                      <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                    </button>
                  )}
                  {typingByConversation[activeConversation.id] && (
                    <div className="support-chat-typing">
                      <TypingIndicator label="Canteen admin is typing" />
                    </div>
                  )}
                  {selectingMessages && (
                    <div className="support-messenger-delete-toolbar">
                      <span>{selectedMessageIds.length} selected</span>
                      <button
                        type="button"
                        disabled={savingMessage || selectedMessageIds.length === 0}
                        onClick={() => void deleteSelectedMessages('me')}
                      >
                        Delete for me
                      </button>
                      <button
                        type="button"
                        disabled={savingMessage || selectedMessageIds.length === 0}
                        onClick={() => void deleteSelectedMessages('everyone')}
                      >
                        Delete for everyone
                      </button>
                    </div>
                  )}
                  {replyError && <p id="platform-support-reply-error" className="field-error mx-3 mb-1" role="alert">{replyError}</p>}
                  <form noValidate onSubmit={sendReply} className="support-messenger-composer">
                    <div className="support-messenger-input-wrap">
                      <textarea
                        value={reply}
                        onChange={(event) => {
                          setReply(event.target.value);
                          setError('');
                          setReplyError('');
                          clearVoiceInputError();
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
                        aria-label="Write a reply"
                        aria-invalid={Boolean(replyError)}
                        aria-describedby={replyError ? 'platform-support-reply-error' : undefined}
                        placeholder="Write a reply…"
                        required
                        className="support-messenger-input"
                      />
                      <button
                        type="button"
                        className={`support-messenger-voice ${voiceInputActive ? 'is-listening' : ''}`}
                        onClick={toggleVoiceInput}
                        disabled={sending}
                        aria-label={voiceInputActive ? 'Stop voice input' : 'Start voice input'}
                        aria-pressed={voiceInputActive}
                        title={voiceInputActive ? 'Stop voice input' : 'Speak in Bangla'}
                      >
                        <FontAwesomeIcon icon={voiceInputActive ? faStop : faMicrophone} aria-hidden="true" />
                      </button>
                    </div>
                    <button type="submit" className="support-messenger-send" disabled={sending || !reply.trim()} aria-label="Send reply" title="Send reply">
                      <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
                    </button>
                  </form>
                  {(voiceInputActive || voiceInterimText) && (
                    <p className="support-messenger-voice-feedback" role="status">
                      {voiceInputActive ? 'Listening…' : 'Transcribing…'} {voiceInterimText}
                    </p>
                  )}
                  {voiceInputError && <p className="support-messenger-voice-error" role="alert">{voiceInputError}</p>}
                  <div className="support-messenger-hint">Enter to send · Shift + Enter for a new line</div>
                </>
              ) : (
                <div className="support-messenger-empty">
                  <span className="support-messenger-empty-mark"><FontAwesomeIcon icon={faComments} aria-hidden="true" /></span>
                  <h3>Support conversations</h3>
                  <p>Select a canteen to see its complete message history and reply directly to its admin.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}

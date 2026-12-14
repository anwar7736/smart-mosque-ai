'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';

export type SupportRealtimeEvent = {
  conversation_id: number;
  message_id: number;
  conversation_type: 'member' | 'platform';
  tenant_slug: string;
};

export type SupportTypingEvent = {
  conversation_id: number;
  author_role: 'user' | 'admin' | 'platform_admin';
  is_typing: boolean;
};

export type SupportConversationReadEvent = {
  conversation_id: number;
  reader_id: number;
  last_read_message_id: number;
};

type SupportRole = SupportTypingEvent['author_role'];

type RealtimeStatus = 'disabled' | 'connecting' | 'connected' | 'disconnected' | 'error';

type PusherClientConfiguration = {
  enabled: boolean;
  key: string | null;
  cluster: string | null;
};

function isPusherClientConfiguration(value: unknown): value is PusherClientConfiguration {
  if (!value || typeof value !== 'object') return false;
  const configuration = value as Record<string, unknown>;

  return typeof configuration.enabled === 'boolean'
    && (configuration.key === null || typeof configuration.key === 'string')
    && (configuration.cluster === null || typeof configuration.cluster === 'string');
}

export function useSupportRealtime(
  channels: string[],
  onMessage: (event: SupportRealtimeEvent) => void,
  onTyping?: (event: SupportTypingEvent) => void,
  onRead?: (event: SupportConversationReadEvent) => void
): RealtimeStatus {
  const [status, setStatus] = useState<RealtimeStatus>('disabled');
  const [configuration, setConfiguration] = useState<PusherClientConfiguration | null>(null);
  const onMessageRef = useRef(onMessage);
  const onTypingRef = useRef(onTyping);
  const onReadRef = useRef(onRead);
  const channelKey = channels.join('|');

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    onTypingRef.current = onTyping;
  }, [onTyping]);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  useEffect(() => {
    let active = true;
    setStatus('connecting');
    fetch('/api/backend/broadcasting/config', {cache: 'no-store'})
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'message' in result
            ? String(result.message)
            : 'রিয়েলটাইম সেটিংস লোড করা যায়নি।';
          throw new Error(message);
        }
        if (!isPusherClientConfiguration(result)) {
          throw new Error('রিয়েলটাইম সেটিংসের উত্তরটি সঠিক নয়।');
        }
        return result;
      })
      .then((result) => {
        if (active) setConfiguration(result);
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (configuration === null) return;
    const {enabled, key, cluster} = configuration;
    if (!enabled || !key || !cluster || !channelKey) {
      setStatus('disabled');
      return;
    }

    const pusher = new Pusher(key, {
      cluster,
      forceTLS: true,
      channelAuthorization: {
        endpoint: '/api/backend/broadcasting/auth',
        transport: 'ajax',
      },
    });
    const channelNames = channelKey.split('|');
    const eventHandler = (event: SupportRealtimeEvent) => onMessageRef.current(event);
    const typingHandler = (event: SupportTypingEvent) => onTypingRef.current?.(event);
    const readHandler = (event: SupportConversationReadEvent) => onReadRef.current?.(event);

    setStatus('connecting');
    pusher.connection.bind('state_change', ({current}: {current: string}) => {
      setStatus(current === 'connected' ? 'connected' : current === 'failed' ? 'error' : 'connecting');
    });

    channelNames.forEach((name) => {
      const channel = pusher.subscribe(`private-${name}`);
      channel.bind('SupportMessageSent', eventHandler);
      channel.bind('SupportTypingStatus', typingHandler);
      channel.bind('SupportConversationRead', readHandler);
      channel.bind('pusher:subscription_error', () => setStatus('error'));
    });

    return () => {
      channelNames.forEach((name) => {
        const channel = pusher.channel(`private-${name}`);
        channel?.unbind('SupportMessageSent', eventHandler);
        channel?.unbind('SupportTypingStatus', typingHandler);
        channel?.unbind('SupportConversationRead', readHandler);
        pusher.unsubscribe(`private-${name}`);
      });
      pusher.disconnect();
    };
  }, [channelKey, configuration]);

  return status;
}

export function useSupportTyping(
  endpoint: string | null,
  enabled: boolean
): [() => void, () => void] {
  const lastTypingSentAtRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendTypingStatus = useCallback((isTyping: boolean) => {
    if (!endpoint || !enabled) return;

    void fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({is_typing: isTyping}),
    }).then((response) => {
      if (!response.ok) throw new Error(`Typing status request failed (${response.status}).`);
    }).catch((error: unknown) => {
      console.error('Unable to broadcast support typing status:', error);
    });
  }, [enabled, endpoint]);

  const stopTyping = useCallback(() => {
    if (idleTimerRef.current !== null) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    if (lastTypingSentAtRef.current > 0) {
      lastTypingSentAtRef.current = 0;
      sendTypingStatus(false);
    }
  }, [sendTypingStatus]);

  const markTyping = useCallback(() => {
    if (!endpoint || !enabled) return;

    const now = Date.now();
    if (now - lastTypingSentAtRef.current >= 4000) {
      lastTypingSentAtRef.current = now;
      sendTypingStatus(true);
    }

    if (idleTimerRef.current !== null) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(stopTyping, 1400);
  }, [enabled, endpoint, sendTypingStatus, stopTyping]);

  useEffect(() => () => {
    if (idleTimerRef.current !== null) clearTimeout(idleTimerRef.current);
    if (lastTypingSentAtRef.current > 0) {
      lastTypingSentAtRef.current = 0;
      sendTypingStatus(false);
    }
  }, [sendTypingStatus]);

  return [markTyping, stopTyping];
}

export function useSupportTypingIndicators(currentRole: SupportRole) {
  const [typingByConversation, setTypingByConversation] = useState<Record<number, SupportRole>>({});
  const timersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const handleTyping = useCallback((event: SupportTypingEvent) => {
    if (event.author_role === currentRole) return;

    const existingTimer = timersRef.current.get(event.conversation_id);
    if (existingTimer) clearTimeout(existingTimer);
    timersRef.current.delete(event.conversation_id);

    if (!event.is_typing) {
      setTypingByConversation((current) => {
        const next = {...current};
        delete next[event.conversation_id];
        return next;
      });
      return;
    }

    setTypingByConversation((current) => ({
      ...current,
      [event.conversation_id]: event.author_role,
    }));
    timersRef.current.set(event.conversation_id, setTimeout(() => {
      setTypingByConversation((current) => {
        const next = {...current};
        delete next[event.conversation_id];
        return next;
      });
      timersRef.current.delete(event.conversation_id);
    }, 5000));
  }, [currentRole]);

  useEffect(() => () => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
  }, []);

  return {typingByConversation, handleTyping};
}

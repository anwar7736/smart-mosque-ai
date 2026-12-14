'use client';

import Pusher from 'pusher-js';

type PusherClientConfiguration = {
  enabled: boolean;
  key: string | null;
  cluster: string | null;
};

type AppRealtimeOptions = {
  tenantSlug: string | null;
  userId: string | null;
  onTenantDataChanged: () => void;
  onAccessRevoked: () => void;
  supportChannels?: string[];
  onSupportMessage?: () => void;
};

function isPusherClientConfiguration(value: unknown): value is PusherClientConfiguration {
  if (!value || typeof value !== 'object') return false;
  const configuration = value as Record<string, unknown>;

  return typeof configuration.enabled === 'boolean'
    && (configuration.key === null || typeof configuration.key === 'string')
    && (configuration.cluster === null || typeof configuration.cluster === 'string');
}

export function subscribeToAppRealtime(options: AppRealtimeOptions): () => void {
  let active = true;
  let pusher: Pusher | null = null;
  const bindings: Array<{
    channelName: string;
    eventName: string;
    handler: (event?: unknown) => void;
  }> = [];

  const connect = async () => {
    try {
      const onSupportMessage = options.onSupportMessage;
      const response = await fetch('/api/backend/broadcasting/config', {cache: 'no-store'});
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
      if (!active || !result.enabled || !result.key || !result.cluster) return;

      const channelNames = [
        options.tenantSlug ? `private-tenant-data.${options.tenantSlug}` : null,
        options.userId ? `private-user-status.${options.userId}` : null,
        ...(options.supportChannels || []).map((channel) => `private-${channel}`),
      ].filter((channelName): channelName is string => channelName !== null);
      if (!channelNames.length) return;

      pusher = new Pusher(result.key, {
        cluster: result.cluster,
        forceTLS: true,
        channelAuthorization: {
          endpoint: '/api/backend/broadcasting/auth',
          transport: 'ajax',
        },
      });

      const handlers = [
        {
          channelName: options.tenantSlug ? `private-tenant-data.${options.tenantSlug}` : null,
          eventName: 'TenantDataChanged',
          handler: options.onTenantDataChanged,
        },
        {
          channelName: options.userId ? `private-user-status.${options.userId}` : null,
          eventName: 'UserAccessRevoked',
          handler: options.onAccessRevoked,
        },
        ...(onSupportMessage
          ? (options.supportChannels || []).map((channelName) => ({
              channelName: `private-${channelName}`,
              eventName: 'SupportMessageSent',
              handler: () => onSupportMessage(),
            }))
          : []),
      ];

      handlers.forEach(({channelName, eventName, handler}) => {
        if (!channelName) return;
        const channel = pusher?.subscribe(channelName);
        if (!channel) return;
        channel.bind(eventName, handler);
        if (eventName === 'UserAccessRevoked') {
          channel.bind('pusher:subscription_error', (error: unknown) => {
            if (
              error
              && typeof error === 'object'
              && 'status' in error
              && (error.status === 401 || error.status === 403)
            ) {
              options.onAccessRevoked();
            }
          });
        }
        bindings.push({channelName, eventName, handler});
      });
    } catch (error) {
      if (active) console.error('Unable to connect realtime updates:', error);
    }
  };

  void connect();

  return () => {
    active = false;
    if (!pusher) return;
    bindings.forEach(({channelName, eventName, handler}) => {
      const channel = pusher?.channel(channelName);
      channel?.unbind(eventName, handler);
      if (eventName === 'UserAccessRevoked') {
        channel?.unbind('pusher:subscription_error');
      }
      pusher?.unsubscribe(channelName);
    });
    pusher.disconnect();
  };
}

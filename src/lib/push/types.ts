export interface PushPrefs {
  tasks: boolean;
  habits: boolean;
  water: boolean;
}

export const DEFAULT_PUSH_PREFS: PushPrefs = {
  tasks: true,
  habits: true,
  water: true,
};

export interface SerializedPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

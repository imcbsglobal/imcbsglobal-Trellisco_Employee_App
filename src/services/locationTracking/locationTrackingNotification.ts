import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getLocationTrackingDebug } from './locationTrackingStorage';

export const LOCATION_TRACKING_NOTIFICATION_TASK = 'trellisco-location-notification-action';
export const LOCATION_TRACKING_SEND_NOW_ACTION = 'trellisco-location-send-now';

const CHANNEL_ID = 'location-tracking-status';
const CATEGORY_ID = 'location-tracking-status';
const NOTIFICATION_ID = 'location-tracking-status';

let setupPromise: Promise<void> | null = null;

export function ensureLocationTrackingNotification(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (setupPromise) return setupPromise;

  setupPromise = (async () => {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Location tracking',
      description: 'Shows background location tracking status and actions.',
      importance: Notifications.AndroidImportance.LOW,
      vibrationPattern: [],
      lightColor: '#2563EB',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      showBadge: false,
      sound: null,
      enableLights: false,
      enableVibrate: false,
    });
    await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
      {
        identifier: LOCATION_TRACKING_SEND_NOW_ACTION,
        buttonTitle: 'Send now',
        options: { opensAppToForeground: false },
      },
    ]);
    await Notifications.registerTaskAsync(LOCATION_TRACKING_NOTIFICATION_TASK);
  })().catch((error: unknown) => {
    setupPromise = null;
    throw error;
  });

  return setupPromise;
}

function formatTime(value: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '-';
}

export async function updateLocationTrackingNotification(
  account: string,
  statusMessage?: string,
): Promise<void> {
  if (Platform.OS !== 'android') return;

  try {
    await ensureLocationTrackingNotification();
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    const debug = await getLocationTrackingDebug(account);
    const details = `Captured ${formatTime(debug.last_capture_at)} | sent ${formatTime(debug.last_sent_at)} | pending ${debug.queue_size}`;
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: statusMessage ?? 'Location tracking active',
        body: `${details}. Tap Send now for a fresh location.`,
        sticky: true,
        autoDismiss: false,
        categoryIdentifier: CATEGORY_ID,
      },
      trigger: { channelId: CHANNEL_ID },
    });
  } catch (error: unknown) {
    console.warn('[LocationTracking] Unable to update status notification:', error);
  }
}

export async function dismissLocationTrackingNotification(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
  } catch (error: unknown) {
    console.warn('[LocationTracking] Unable to dismiss status notification:', error);
  }
}

export async function requestLocationTrackingNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
  } catch (error: unknown) {
    console.warn('[LocationTracking] Unable to request notification permission:', error);
  }
}

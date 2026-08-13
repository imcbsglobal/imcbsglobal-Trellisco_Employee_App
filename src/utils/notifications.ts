import * as Notifications from 'expo-notifications';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PUSH_TOKEN_KEY = 'push_token';
const FCM_REGISTER_URL = 'https://trellisco.in/api/fcm-token/';

let _lastError: string | null = null;
let _lastDeviceId: string | null = null;
let _lastToken: string | null = null;
let _registrationAttempted = false;

export const PushNotifications = {
  async register(deviceId: string): Promise<string | null> {
    _lastDeviceId = deviceId;
    _registrationAttempted = true;
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        _lastError = 'Notification permission not granted';
        console.log('[PushNotifications] Permission not granted');
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: '38387079-233f-4b89-95ba-8b3682d7ebc3',
      });
      const token = tokenData.data;

      _lastToken = token;
      _lastError = null;

      await AsyncStorage.setItem(`${PUSH_TOKEN_KEY}_${deviceId}`, token);
      console.log('[PushNotifications] Token saved for device:', deviceId);

      this.sendToServer(token, deviceId);

      return token;
    } catch (e: any) {
      _lastError = e?.message ?? String(e);
      console.log('[PushNotifications] Registration error:', e?.message ?? e);
      return null;
    }
  },

  async getStoredToken(deviceId: string): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(`${PUSH_TOKEN_KEY}_${deviceId}`);
    } catch {
      return null;
    }
  },

  async sendToServer(token: string, _deviceId: string): Promise<void> {
    try {
      await fetch(FCM_REGISTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fcm_token: token }),
      });
      console.log('[PushNotifications] Sent to FCM server');
    } catch (e: any) {
      console.log('[PushNotifications] Server registration failed:', e?.message ?? e);
    }
  },

  async copyToClipboard(text: string): Promise<void> {
    await Clipboard.setStringAsync(text);
  },

  getDiagnostics() {
    return {
      lastDeviceId: _lastDeviceId,
      lastError: _lastError,
      lastToken: _lastToken,
      registrationAttempted: _registrationAttempted,
    };
  },

  resetDiagnostics() {
    _lastError = null;
    _lastDeviceId = null;
    _lastToken = null;
    _registrationAttempted = false;
  },
};

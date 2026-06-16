import * as Notifications from 'expo-notifications';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const PUSH_TOKEN_KEY = 'push_token';
const DUMMY_REGISTER_URL = 'https://trellisco.in/api/push-token/register/';

export const PushNotifications = {
  async register(deviceId: string): Promise<string | null> {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        console.log('[PushNotifications] Permission not granted');
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync();
      const token = tokenData.data;

      await AsyncStorage.setItem(`${PUSH_TOKEN_KEY}_${deviceId}`, token);
      console.log('[PushNotifications] Token saved for device:', deviceId);

      this.sendToServer(token, deviceId);

      return token;
    } catch (e) {
      console.log('[PushNotifications] Registration error:', e);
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

  async sendToServer(token: string, deviceId: string): Promise<void> {
    try {
      await fetch(DUMMY_REGISTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          device_id: deviceId,
          platform: Platform.OS,
        }),
      });
      console.log('[PushNotifications] Sent to dummy server');
    } catch (e) {
      console.log('[PushNotifications] Server registration (dummy) failed:', e);
    }
  },

  async copyToClipboard(text: string): Promise<void> {
    await Clipboard.setStringAsync(text);
  },
};

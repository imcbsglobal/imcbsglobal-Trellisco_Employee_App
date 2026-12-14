import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Device from 'expo-device';

const LICENSES_STORAGE_KEY = 'license_activations';

const BASE_API_URL  = 'https://activate.imcbs.com/mobileapp/api/project/trellisco/';
const REGISTER_URL  = `${BASE_API_URL}license/register/`;
const LOGOUT_URL    = `${BASE_API_URL}logout/`;

const DEMO_LICENSE_KEY = 'TRELLISCO-DEMO-2026';
const DEMO_CLIENT_ID   = 'TRELLISCO-DEMO';

export interface LicenseEntry {
  clientId: string;
  licenseKey: string;
  deviceId: string;
  deviceName?: string;
  userName?: string;
}

let _clientId:    string | null = null;
let _licenseKey:  string | null = null;
let _deviceId:    string | null = null;
let _deviceName:  string | null = null;
let _activated:   boolean = false;
let _licenses:    LicenseEntry[] = [];
let _activeIndex: number = -1;

export const License = {
  async initDeviceId(): Promise<string> {
    if (_deviceId) return _deviceId;

    try {
      if (Platform.OS === 'android') {
        _deviceId = Application.getAndroidId();
      } else if (Platform.OS === 'ios') {
        const id = await Application.getIosIdForVendorAsync();
        _deviceId = id ?? 'unknown-ios-device';
      } else {
        _deviceId = 'unknown-web-device';
      }
    } catch {
      _deviceId = 'unknown-device';
    }

    if (!_deviceId) _deviceId = 'unknown-device';
    return _deviceId;
  },

  getDeviceId(): string | null { return _deviceId; },
  getClientId(): string | null  { return _clientId; },
  getLicenseKey(): string | null { return _licenseKey; },
  isActivated(): boolean { return _activated; },

  getDemoLicenseKey(): string { return DEMO_LICENSE_KEY; },

  getDemoClientId(): string { return DEMO_CLIENT_ID; },

  registerDemoLicense(): void {
    _clientId   = DEMO_CLIENT_ID;
    _licenseKey = DEMO_LICENSE_KEY;
    _deviceId   = _deviceId || 'demo-device';
    _activated  = true;

    const entry: LicenseEntry = {
      clientId: DEMO_CLIENT_ID,
      licenseKey: DEMO_LICENSE_KEY,
      deviceId: _deviceId,
      deviceName: _deviceName || 'Demo Device',
    };
    _licenses.push(entry);
    _activeIndex = _licenses.length - 1;

    SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }))
      .catch(() => {});
  },

  isDemoLicense(): boolean {
    return _licenseKey === DEMO_LICENSE_KEY;
  },

  getAllLicenses(): LicenseEntry[] {
    return [..._licenses];
  },

  getActiveIndex(): number { return _activeIndex; },

  async checkDeviceRemoved(): Promise<'ok' | 'removed' | 'error'> {
    if (!_activated || !_licenseKey || this.isDemoLicense()) return 'ok';
    try {
      const deviceName = _deviceName || (await this.initDeviceName());
      const deviceId = _deviceId || (await this.initDeviceId());
      const res = await fetch(BASE_API_URL, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
      const data = await res.json().catch(() => null);
      const customers = data?.customers ?? [];
      const match = customers.find((c: any) => c.license_key === _licenseKey && (!_clientId || c.client_id === _clientId));
      if (!match) return 'error';
      const devices: any[] = Array.isArray(match.registered_devices) ? match.registered_devices : [];
      const found = devices.some((d: any) => {
        const nameMatch = typeof d?.device_name === 'string' && d.device_name.trim().toLowerCase() === deviceName.trim().toLowerCase();
        const idMatch = typeof d?.device_id === 'string' && deviceId && d.device_id === deviceId;
        return nameMatch || idMatch;
      });
      return found ? 'ok' : 'removed';
    } catch {
      return 'error';
    }
  },

  async removeActiveLicenseLocal(): Promise<void> {
    if (_activeIndex < 0 || _activeIndex >= _licenses.length) {
      _clientId = null; _licenseKey = null; _activated = false; _activeIndex = -1; _licenses = [];
      await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
      return;
    }
    _licenses.splice(_activeIndex, 1);
    if (_licenses.length === 0) {
      _clientId = null; _licenseKey = null; _activated = false; _activeIndex = -1;
      await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
    } else {
      const newIdx = Math.min(_activeIndex, _licenses.length - 1);
      _activeIndex = newIdx;
      const entry = _licenses[newIdx];
      _clientId = entry.clientId; _licenseKey = entry.licenseKey; _deviceId = entry.deviceId;
      _activated = true;
      await SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }));
    }
  },

  setActiveLicense(index: number): void {
    if (index < 0 || index >= _licenses.length) return;
    const entry = _licenses[index];
    _clientId    = entry.clientId;
    _licenseKey  = entry.licenseKey;
    _deviceId    = entry.deviceId;
    _activeIndex = index;
    SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }))
      .catch(() => {});
  },

  async restore(): Promise<void> {
    try {
      const raw = await SecureStore.getItemAsync(LICENSES_STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        const list: LicenseEntry[] = Array.isArray(data) ? data : (data.licenses ?? []);
        _licenses = list;
        _activeIndex = -1;
        if (list.length > 0) {
          const storedIdx = data?.activeIndex ?? list.length - 1;
          const idx = storedIdx >= 0 && storedIdx < list.length ? storedIdx : list.length - 1;
          const entry = list[idx];
          _clientId    = entry.clientId;
          _licenseKey  = entry.licenseKey;
          _deviceId    = entry.deviceId;
          _activeIndex = idx;
          _activated   = true;
        }
      }
    } catch {}
  },

  async initDeviceName(): Promise<string> {
    if (_deviceName) return _deviceName;
    _deviceName = Device.modelName ?? Device.deviceName ?? Platform.OS;
    return _deviceName;
  },

  async register(licenseKey: string, deviceId: string, userName?: string): Promise<{ success: boolean; message: string }> {
    const deviceName = _deviceName || (await this.initDeviceName());
    try {
      const lookupRes = await fetch(BASE_API_URL, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
      const lookupData = await lookupRes.json().catch(() => null);
      const customers = lookupData?.customers ?? [];
      const match = customers.find((c: any) => c.license_key === licenseKey);
      if (!match) {
        return { success: false, message: 'Invalid license key' };
      }

      if (userName && userName.trim()) {
        const registeredNames: string[] = (match.registered_devices ?? [])
          .map((d: any) => d?.user_name)
          .filter((n: any): n is string => typeof n === 'string');
        const alreadyRegistered = registeredNames.some(
          (n) => n.trim().toLowerCase() === userName.trim().toLowerCase()
        );
        if (alreadyRegistered) {
          return {
            success: false,
            message: 'You are already activated this license once, if you need again please contact HR.',
          };
        }
      }

      const res = await fetch(REGISTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: match.client_id,
          license_key: licenseKey,
          device_id: deviceId,
          device_name: deviceName,
          user_name: userName || '',
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg = data?.message || data?.detail || data?.error || `Registration failed (${res.status})`;
        return { success: false, message: msg };
      }

      _clientId    = match.client_id;
      _licenseKey  = licenseKey;
      _deviceId    = deviceId;
      _activated   = true;

      const entry: LicenseEntry = {
        clientId: match.client_id,
        licenseKey,
        deviceId,
        deviceName,
        userName,
      };
      _licenses.push(entry);
      _activeIndex = _licenses.length - 1;

      await SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }));

      return { success: true, message: data?.message || 'License activated successfully' };
    } catch (err: any) {
      return { success: false, message: 'Network error: ' + err.message };
    }
  },

  async removeLicense(index: number): Promise<{ success: boolean; message: string }> {
    if (index < 0 || index >= _licenses.length) {
      return { success: false, message: 'Invalid license index' };
    }
    const entry = _licenses[index];
    const isDemo = entry.licenseKey === DEMO_LICENSE_KEY;
    if (!isDemo) {
      const deviceName = entry.deviceName ?? _deviceName ?? 'unknown';
      try {
        const res = await fetch(LOGOUT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: entry.clientId,
            license_key: entry.licenseKey,
            device_id: entry.deviceId,
            device_name: deviceName,
          }),
        });
        const data = await res.json().catch(() => ({}));
        _licenses.splice(index, 1);
        if (_licenses.length === 0) {
          _clientId    = null;
          _licenseKey  = null;
          _activated   = false;
          _activeIndex = -1;
          await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
        } else {
          if (index === _activeIndex || _activeIndex >= _licenses.length) {
            const newIdx = Math.min(index, _licenses.length - 1);
            _activeIndex = newIdx;
            const newActive = _licenses[newIdx];
            _clientId   = newActive.clientId;
            _licenseKey = newActive.licenseKey;
          } else if (index < _activeIndex) {
            _activeIndex--;
          }
          await SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }));
        }
        return { success: true, message: data?.message || 'License removed successfully' };
      } catch (err: any) {
        return { success: false, message: 'Network error: ' + err.message };
      }
    }
    _licenses.splice(index, 1);
    if (_licenses.length === 0) {
      _clientId    = null;
      _licenseKey  = null;
      _activated   = false;
      _activeIndex = -1;
      await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
    } else {
      if (index === _activeIndex || _activeIndex >= _licenses.length) {
        const newIdx = Math.min(index, _licenses.length - 1);
        _activeIndex = newIdx;
        const newActive = _licenses[newIdx];
        _clientId   = newActive.clientId;
        _licenseKey = newActive.licenseKey;
      } else if (index < _activeIndex) {
        _activeIndex--;
      }
      await SecureStore.setItemAsync(LICENSES_STORAGE_KEY, JSON.stringify({ licenses: _licenses, activeIndex: _activeIndex }));
    }
    return { success: true, message: 'Demo license removed' };
  },

  async logout(): Promise<{ success: boolean; message: string }> {
    const isDemo = _licenseKey === DEMO_LICENSE_KEY;
    if (!isDemo) {
      try {
        const res = await fetch(LOGOUT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: _clientId,
            license_key: _licenseKey,
            device_id: _deviceId,
            device_name: _deviceName,
          }),
        });

        const data = await res.json().catch(() => ({}));

        _clientId    = null;
        _licenseKey  = null;
        _deviceId    = null;
        _activated   = false;
        _licenses    = [];
        _activeIndex = -1;
        await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);

        return { success: true, message: data?.message || 'Logged out successfully' };
      } catch (err: any) {
        _clientId    = null;
        _licenseKey  = null;
        _deviceId    = null;
        _activated   = false;
        _licenses    = [];
        _activeIndex = -1;
        await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
        return { success: false, message: 'Network error: ' + err.message };
      }
    }
    _clientId    = null;
    _licenseKey  = null;
    _deviceId    = null;
    _activated   = false;
    _licenses    = [];
    _activeIndex = -1;
    await SecureStore.deleteItemAsync(LICENSES_STORAGE_KEY);
    return { success: true, message: 'Demo session cleared' };
  },
};

import { Platform } from 'react-native';
import Constants from 'expo-constants';

const VERSION_URL = 'https://ship.imcbs.com/api/v1/trellisco/';

const CURRENT_VERSION = Constants.expoConfig?.version ?? '4.7.0';

interface PlatformConfig {
  latest_version: string;
  min_version: string;
  store_url: string;
}

interface APIResponse {
  status: string;
  message: string;
  data: {
    android: PlatformConfig;
    ios: PlatformConfig;
    release_notes: string;
  };
}

export interface UpdateResult {
  updateAvailable: boolean;
  latestVersion: string;
  storeUrl: string;
  releaseNotes: string;
}

function isNewer(latest: string, current: string): boolean {
  const latestParts = latest.split('.').map(Number);
  const currentParts = current.split('.').map(Number);

  for (let i = 0; i < 3; i++) {
    const l = latestParts[i] || 0;
    const c = currentParts[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}

export async function checkForUpdate(): Promise<UpdateResult | null> {
  try {
    const cacheBuster = `?t=${Date.now()}`;
    const response = await fetch(VERSION_URL + cacheBuster);
    if (!response.ok) return null;

    const json: APIResponse = await response.json();
    if (json.status !== 'success' || !json.data) return null;

    const platform = Platform.OS as 'android' | 'ios';
    const config = json.data[platform];
    if (!config) return null;

    if (!isNewer(config.latest_version, CURRENT_VERSION)) return null;

    return {
      updateAvailable: true,
      latestVersion: config.latest_version,
      storeUrl: config.store_url,
      releaseNotes: json.data.release_notes,
    };
  } catch {
    return null;
  }
}

export async function shouldShowTrellisConAnnouncement(): Promise<boolean> {
  try {
    const cacheBuster = `?t=${Date.now()}`;
    const response = await fetch(VERSION_URL + cacheBuster);
    if (!response.ok) return false;

    const json: APIResponse = await response.json();
    if (json.status !== 'success' || !json.data) return false;

    const notes = json.data.release_notes ?? '';
    return notes.toLowerCase().includes('trelliscon');
  } catch {
    return false;
  }
}

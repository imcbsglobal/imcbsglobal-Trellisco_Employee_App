import { fetchWithAuth } from './auth';

const BASE_URL = 'https://trellisco.in/api';

export interface AttendanceSettings {
  id: number;
  office_start_time: string;
  office_end_time: string;
  grace_period_minutes: number;
  minimum_hours_full_day: string;
  minimum_hours_half_day: string;
  office_latitude: string;
  office_longitude: string;
  office_radius_meters: number;
  face_punch_enabled: boolean;
  normal_checkin_enabled: boolean;
  created_at: string;
  updated_at: string;
}

let _cached: AttendanceSettings | null = null;

export function getCachedSettings(): AttendanceSettings | null {
  return _cached;
}

export async function fetchSettings(): Promise<AttendanceSettings | null> {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/settings/current/`);
    if (!res || !res.ok) return _cached;
    const data = await res.json();
    _cached = data;
    return data;
  } catch {
    return _cached;
  }
}

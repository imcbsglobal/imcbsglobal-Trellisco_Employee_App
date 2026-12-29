import React, { useState, useRef, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  Image,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  Animated,
  Dimensions,
  Platform,
  ActivityIndicator,
  FlatList,
  Modal,
  AppState,
  RefreshControl,
  Easing,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect, Defs, LinearGradient as SvgGradient, Stop, G } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import RequestScreen, { AttendanceCalendarModal } from './requestscreen';
import ProfileScreen from './profilescreen';
import CalendarScreen from './calendarscreen';
import LoopScreen from './loopscreen';
import OnboardingTour from './onboardingTour';
import IndependenceDayModal from '../components/IndependenceDayModal';
import OnamExperience from '../components/OnamExperience';
import TrellisConSheet from '../components/TrellisConSheet';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import BrandLoader from '../components/BrandLoader';
import { Auth, fetchWithAuth } from '../utils/auth';
import { filterOwnRecords, fetchAttendanceForDate, fetchMonthlyAttendanceMap } from '../utils/attendance';
import { fetchAllRequests, countByStatus, RequestCounts } from '../utils/requestStats';
import { REQUEST_STATS } from '../components/RequestStatsRow';
import { License } from '../utils/license';
import { shouldShowIndependenceDayPopup } from '../utils/independenceDay';
import { shouldShowOnamExperience } from '../utils/onam';
import { fetchSettings, AttendanceSettings } from '../utils/settings';
import { fetchCompanySettings, resolveCompanyLogo } from '../utils/companySettings';
import { shouldShowTrellisConAnnouncement } from '../utils/updateChecker';
import { PushNotifications } from '../utils/notifications';
import { reconcileLocationTracking } from '../services/locationTracking/locationTrackingService';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const BASE_URL = 'https://trellisco.in/api';

// Onam full-screen experience: show at most once per app session
let onamShownThisSession = false;

const { width } = Dimensions.get('window');

const formatTimeFromISO = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch { return null; }
};

const formatBreakElapsed = (ms: number): string => {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

type TodayAttendance = {
  inTime: string | null;
  outTime: string | null;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  totalBreakMinutes?: number | null;
};

type TodayShiftAssignment = {
  id: number;
  shift_name?: string;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
  is_expired?: boolean;
  employee_details?: {
    email?: string;
  };
  shift_details?: {
    name?: string;
    start_time?: string;
    end_time?: string;
    color?: string;
  };
};

const formatShiftTime = (value?: string): string | null => {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
};

const shiftAccentColor = (value?: string): string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : '#5D6ECC';

const shiftTint = (hex: string, opacity: number): string =>
  `${hex}${Math.round(Math.max(0, Math.min(1, opacity)) * 255).toString(16).padStart(2, '0')}`;

const normaliseEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
};

const fetchTodayShiftAssignments = async (employeeEmail: string | null): Promise<TodayShiftAssignment[]> => {
  if (!employeeEmail) return [];
  try {
    const res = await fetchWithAuth(`${BASE_URL}/shift/assignments/today/`);
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.results) ? data.results
      : Array.isArray(data?.data) ? data.data
      : [];
    return list.filter((assignment: unknown): assignment is TodayShiftAssignment =>
      !!assignment && typeof assignment === 'object' &&
      (assignment as TodayShiftAssignment).is_active !== false &&
      (assignment as TodayShiftAssignment).is_expired !== true &&
      normaliseEmail((assignment as TodayShiftAssignment).employee_details?.email) === employeeEmail
    );
  } catch {
    return [];
  }
};

const parseBreakMinutes = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return isNaN(value) ? null : Math.max(0, value);
  const raw = String(value).trim();
  if (!raw) return null;
  const n = Number(raw.replace(/[^0-9.]/g, ''));
  return isNaN(n) ? null : Math.max(0, n);
};

const breakMinutesFromRecord = (rec: any): number | null => {
  const direct = parseBreakMinutes(rec?.total_break_minutes ?? rec?.break_minutes ?? rec?.total_breaks_minutes);
  if (direct !== null) return direct;
  const records = Array.isArray(rec?.break_records) ? rec.break_records : null;
  if (!records) return null;
  let total = 0;
  let saw = false;
  for (const b of records) {
    const dur = parseBreakMinutes(b?.duration_minutes ?? b?.duration ?? b?.total_minutes);
    if (dur !== null) { total += dur; saw = true; continue; }
    if (b?.break_start && b?.break_end) {
      const s = new Date(b.break_start).getTime();
      const e = new Date(b.break_end).getTime();
      if (!isNaN(s) && !isNaN(e) && e > s) { total += (e - s) / 60000; saw = true; }
    }
  }
  return saw ? Math.round(total) : null;
};

const fetchAttendanceByDate = async (year: number, month: number, day: number, ownUsername: string | null): Promise<TodayAttendance | null> => {
  try {
    const rec = await fetchAttendanceForDate(year, month, day, ownUsername);
    if (!rec) return null;
    const hasOut = rec.has_checked_out === true || !!rec.check_out_time_formatted || !!rec.check_out_formatted || !!rec.check_out_time || !!rec.check_out;
    return {
      inTime: rec.check_in_time_formatted ?? rec.check_in_formatted ?? formatTimeFromISO(rec.check_in_time) ?? formatTimeFromISO(rec.check_in) ?? null,
      outTime: hasOut ? (rec.check_out_time_formatted ?? rec.check_out_formatted ?? formatTimeFromISO(rec.check_out_time) ?? formatTimeFromISO(rec.check_out) ?? null) : null,
      hasCheckedIn: rec.has_checked_in === true || rec.status === 'present' || rec.is_present === true || !!rec.check_in_time_formatted || !!rec.check_in_time,
      hasCheckedOut: hasOut,
      totalBreakMinutes: breakMinutesFromRecord(rec),
    };
  } catch { return null; }
};

const fetchTodayAttendance = async (ownUsername: string | null): Promise<TodayAttendance | null> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/today/`, { method: 'GET' });
    if (!res) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return null;
    let rec = (data.has_checked_in !== undefined)
      ? data : (data.attendance ?? (Array.isArray(data) ? data[0] : data));
    if (rec && (Array.isArray(data) || Array.isArray(data.attendance))) {
      const list: any[] = Array.isArray(data) ? data : data.attendance;
      rec = filterOwnRecords(list, ownUsername)[0] ?? null;
    }
    if (!rec) return null;
    const hasCheckedIn: boolean  = rec.has_checked_in  === true;
    const hasCheckedOut: boolean = rec.has_checked_out === true;
    const inTime: string | null =
      rec.check_in_time_formatted ?? rec.check_in_formatted ??
      formatTimeFromISO(rec.check_in_time) ?? formatTimeFromISO(rec.check_in) ?? null;
    const outTime: string | null =
      rec.check_out_time_formatted ?? rec.check_out_formatted ??
      formatTimeFromISO(rec.check_out_time) ?? formatTimeFromISO(rec.check_out) ?? null;
    return { inTime, outTime, hasCheckedIn, hasCheckedOut };
  } catch { return null; }
};

const fetchBreakStatus = async (ownUsername: string | null): Promise<boolean> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/breaks/status/`, {
      method: 'GET',
    });
    if (!res || !res.ok) {
      const res2 = await fetchWithAuth(`${BASE_URL}/attendance/today/`, {
        method: 'GET',
      });
      if (!res2) return false;
      const data2 = await res2.json().catch(() => null);
      if (!data2) return false;
      const list: any[] = Array.isArray(data2) ? data2 : (Array.isArray(data2.attendance) ? data2.attendance : []);
      const rec = list.length ? (filterOwnRecords(list, ownUsername)[0] ?? null) : (data2.attendance ?? data2);
      return rec?.on_break === true || rec?.is_on_break === true || false;
    }
    const data = await res.json().catch(() => null);
    if (!data) return false;
    return data.on_break === true || data.is_on_break === true ||
           data.status === 'on_break' || data.active === true || false;
  } catch { return false; }
};

const fetchBreaksToday = async (ownUsername: string | null): Promise<BreakRecord[]> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/breaks/today/`, { method: 'GET' });
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => []);
    let list: any[] = [];
    if (Array.isArray(data)) list = data;
    else if (Array.isArray(data.results)) list = data.results;
    else if (Array.isArray(data.breaks)) list = data.breaks;
    return filterOwnRecords(list, ownUsername);
  } catch { return []; }
};

type MonthAttendanceStats = {
  present: number;
  half: number;
  leave: number;
  absent: number;
  totalDays: number;
  weekdays: number;
};

const fetchMonthAttendance = async (year: number, month: number, ownUsername: string | null): Promise<MonthAttendanceStats> => {
  try {
    const map = await fetchMonthlyAttendanceMap(year, month, ownUsername);
    let present = 0, half = 0, leave = 0;
    for (const status of Object.values(map)) {
      if (status === 'present' || status === 'late') present++;
      else if (status === 'half') half++;
      else if (status === 'on_leave' || status === 'absent' || status === 'unpaid_leave') leave++;
    }
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let weekdays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(year, month, d).getDay();
      if (dow !== 0 && dow !== 6) weekdays++;
    }
    return { present, half, leave, absent: 0, totalDays: Object.keys(map).length, weekdays };
  } catch { return { present: 0, half: 0, leave: 0, absent: 0, totalDays: 0, weekdays: 0 }; }
};

type BreakRecord = {
  id: number;
  break_start: string | null;
  break_end: string | null;
  break_type: string;
  duration: string | null;
  status: string;
  break_start_formatted?: string;
  break_end_formatted?: string;
  date?: string;
};

type Announcement = { title: string; content: string };

function CollapsibleHeroText({ text, onExpand }: { text: string; onExpand: () => void }) {
  const [lineCount, setLineCount] = useState<number | null>(null);
  const isOverflow = lineCount !== null && lineCount > 2;
  return (
    <View>
      <Text
        style={[styles.heroSubtext, styles.heroSubtextMeasure]}
        onTextLayout={(e) => {
          const n = e.nativeEvent.lines.length;
          if (n !== lineCount) setLineCount(n);
        }}
        pointerEvents="none"
      >
        {text}
      </Text>
      <Text style={styles.heroSubtext} numberOfLines={2}>{text}</Text>
      {isOverflow && (
        <TouchableOpacity onPress={onExpand} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Text style={styles.heroViewMoreText}>View more</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

type Holiday = {
  date: string;
  name: string;
  description?: string;
};

const fetchUpcomingHolidays = async (): Promise<{ upcoming: Holiday[]; all: Holiday[] }> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/master/holidays/`);
    if (!res || !res.ok) return { upcoming: [], all: [] };
    const data = await res.json().catch(() => ({}));
    const mapItem = (h: any) => ({
      date: h.date ?? '',
      name: h.name ?? h.title ?? h.holiday_name ?? '',
      description: h.description ?? h.reason ?? '',
    });
    let raw: any[] = [];
    if (Array.isArray(data)) raw = data;
    else if (Array.isArray(data.results)) raw = data.results;
    else if (Array.isArray(data.holidays)) raw = data.holidays;
    const all = raw.map(mapItem);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = all.filter((h: Holiday) => {
      if (!h.date) return false;
      return new Date(h.date) >= today;
    });
    return { upcoming, all };
  } catch { return { upcoming: [], all: [] }; }
};

const findTodayHoliday = (holidays: Holiday[]): Holiday | null => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  for (const h of holidays) {
    if (!h.date) continue;
    const raw = h.date.slice(0, 10);
    const parts = raw.split('-').map((p) => Number(p));
    if (parts.length === 3 && parts[0] === y && parts[1] === m && parts[2] === d) {
      return h;
    }
    const dt = new Date(h.date);
    if (!isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
      return h;
    }
  }
  return null;
};

const fetchAnnouncements = async (): Promise<Announcement[]> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/master/announcements/`);
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => []);
    const mapItem = (a: any) => ({ title: a.title ?? a.heading ?? '', content: a.content ?? a.description ?? a.message ?? a.body ?? a.details ?? a.text ?? '' });
    if (Array.isArray(data)) return data.map(mapItem);
    if (Array.isArray(data.results)) return data.results.map(mapItem);
    return [];
  } catch { return []; }
};

const getGreeting = (): { text: string; emoji: string } => {
  const h = new Date().getHours();
  if (h < 12) return { text: 'Good Morning', emoji: '☀️' };
  if (h < 17) return { text: 'Good Afternoon', emoji: '🌤️' };
  return { text: 'Good Evening', emoji: '🌙' };
};

const getMotivation = (): string => {
  const h = new Date().getHours();
  if (h < 12) return 'Have a productive day ahead!';
  if (h < 17) return 'Keep up the great work!';
  return 'Almost there, finish strong!';
};

const calcTotalBreakMinutes = (breaks: BreakRecord[]): number => {
  let total = 0;
  for (const b of breaks) {
    if (!b.break_end || !b.break_start) continue;
    const start = new Date(b.break_start).getTime();
    const end = new Date(b.break_end).getTime();
    if (!isNaN(start) && !isNaN(end)) {
      total += Math.max(0, end - start) / 60000;
    }
  }
  return total;
};

const calcBreakDuration = (start: string | null | undefined, end: string | null | undefined): string => {
  if (!start) return '--';
  const parseDT = (val: string): number | null => {
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d.getTime();
    const cleaned = val.trim().toLowerCase().replace(/\s+/g, ' ');
    const isPM = cleaned.includes('pm');
    const isAM = cleaned.includes('am');
    const nums = cleaned.replace(/[^0-9:]/g, '').split(':').map(Number);
    let h = nums[0], m = nums[1] || 0;
    if (isNaN(h)) return null;
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m).getTime();
  };
  const startMs = parseDT(start);
  if (startMs === null) return '--';
  const endMs = end ? parseDT(end) : Date.now();
  if (endMs === null) return '--';
  const diffMs = Math.max(0, endMs - startMs);
  const totalMin = Math.floor(diffMs / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

const getTodayLabel = (): string => {
  const now = new Date();
  return now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

const getUser = () => {
  const u = Auth.getUser();
  const name = u?.username ?? 'User';
  const parts = name.split('.');
  const initials = parts.map((p: string) => p[0]?.toUpperCase() ?? '').join('').slice(0, 2);
  const displayName = parts.map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  return { name: displayName, role: u?.role ?? '', initials };
};

const getCompanyNameFontSize = (name: string): number => {
  const length = name.trim().length;
  if (length <= 14) return 18;
  if (length <= 20) return 16;
  if (length <= 28) return 14;
  return 12;
};

const C = {
  black: '#0F172A',
  charcoal: '#1E293B',
  graphite: '#334155',
  midGray: '#64748B',
  softGray: '#94A3B8',
  mist: '#E2E8F0',
  offWhite: '#F8FAFC',
  white: '#FFFFFF',
  blue: '#5D6ECC',
  blueLight: '#7B8ADB',
  blueBg: '#EEF2FF',
  blueDark: '#4B5BBF',
  green: '#2E9B6E',
  greenBg: '#D1FAE5',
  greenLight: '#4AB587',
  red: '#D96060',
  redBg: '#FEE2E2',
  amber: '#D9942E',
  amberBg: '#FEF3C7',
  orange: '#D97A3A',
  orangeBg: '#FFF7ED',
  rose: '#D96067',
  roseBg: '#FFE4E6',
  emerald: '#2E9B6E',
  emeraldBg: '#D1FAE5',
  indigo: '#5D6ECC',
  indigoBg: '#EEF2FF',
  teal: '#3E8F87',
  navBg: '#FFFFFF',
  shadow: '#000000',
};

const HomeIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"
      stroke={color} strokeWidth="1.8" fill={active ? color : 'none'} strokeLinejoin="round" />
    <Path d="M9 21V12h6v9" stroke={active ? '#fff' : color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const CalendarNavIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const RequestIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="3" width="18" height="18" rx="3" stroke={color} strokeWidth="1.8"
      fill={active ? color : 'none'} />
    <Path d="M12 8v8M8 12h8" stroke={active ? '#fff' : color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

const LoopIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill={active ? color : 'none'} />
    <Path d="M8 10.5h8M8 14h4" stroke={active ? '#fff' : color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ProfileIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" fill={active ? color : 'none'} />
    <Path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LogoutIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke={color} strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M16 17l5-5-5-5M21 12H9" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CloudSunIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.8" />
    <Path d="M12 2v2M4.22 4.22l1.42 1.42M2 12h2M20 12h2M18.36 5.64l1.42-1.42"
      stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    <Path d="M5 17a7 7 0 0 1 14 0" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const SunIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth="1.8" />
    <Path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 5.64l1.42-1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 18.36l1.42 1.42"
      stroke={color} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
);

const ClockIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
    <Path d="M12 7v5l3 3" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const FileInvoiceIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const CheckCircleIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M22 4L12 14.01l-3-3" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const XCircleIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth="1.8" />
    <Path d="M15 9l-6 6M9 9l6 6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const EditIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const PlusIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

const ArrowInIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="16" rx="2" stroke={color} strokeWidth="1.6" />
    <Path d="M11 8l4 4-4 4M15 12H5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ArrowOutIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="16" rx="2" stroke={color} strokeWidth="1.6" />
    <Path d="M13 8l4 4-4 4M17 12H7" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

// ── Date helpers ──────────────────────────────────────────────
const getMonthDates = (year: number, month: number) => {
  const dates: { day: number; dayName: string; isToday: boolean; isWeekend: boolean }[] = [];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dayName = date.toLocaleDateString('en-IN', { weekday: 'short' });
    dates.push({
      day: d,
      dayName: dayName.slice(0, 3),
      isToday: d === today.getDate() && month === today.getMonth() && year === today.getFullYear(),
      isWeekend: dayName === 'Sat' || dayName === 'Sun',
    });
  }
  return dates;
};

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ── Circular Progress ────────────────────────────────────────
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const CircularProgress = ({
  percentage, color, trackColor = '#F1F5F9', size = 60, strokeWidth = 6,
  centerText, centerTextColor,
}: {
  percentage: number; color: string; trackColor?: string; size?: number; strokeWidth?: number;
  centerText: string; centerTextColor: string;
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const animatedOffset = useRef(new Animated.Value(circumference)).current;
  const hasAnimated = useRef(false);

  useEffect(() => {
    const targetOffset = circumference - (percentage / 100) * circumference;
    if (hasAnimated.current) animatedOffset.setValue(circumference);
    hasAnimated.current = true;
    Animated.timing(animatedOffset, {
      toValue: targetOffset,
      duration: 1000,
      useNativeDriver: false,
    }).start();
  }, [percentage]);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <AnimatedCircle
            cx={size / 2} cy={size / 2} r={radius}
            stroke={color} strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={animatedOffset}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 10, fontWeight: '700', color: centerTextColor }}>{centerText}</Text>
      </View>
    </View>
  );
};

// ── Fetching GIF Animation ───────────────────────────────────
const FetchingGif = () => {
  const [loaded, setLoaded] = useState(false);
  return (
    <Animated.View style={{ opacity: loaded ? 1 : 0 }}>
      <Image
        source={require('../../assets/placeholder.gif')}
        style={{ width: 120, height: 120, borderRadius: 16 }}
        onLoad={() => setLoaded(true)}
      />
    </Animated.View>
  );
};

// Tinted backgrounds for the "My Requests" cards, in REQUEST_STATS order:
// total, approved, pending, rejected.
const REQUEST_CARD_BG = ['#f5f6ff', '#f0f9f4', '#fff8f0', '#fff1f1'];

// ── Home Screen ──────────────────────────────────────────────
const HomeScreen = () => {
  const navigation = useNavigation<any>();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const announceSheetWidth = Math.min(winWidth, 560);
  const announceSheetMaxHeight = winHeight * 0.8;
  const announceCloseSize = winWidth < 360 ? 28 : 34;
  const [activeTab, setActiveTab] = useState<'home' | 'calendar' | 'request' | 'loop' | 'profile'>('home');
  const [punchedIn, setPunchedIn] = useState(false);
  const [punchInTime, setPunchInTime] = useState<string | null>(null);
  const [punchOutTime, setPunchOutTime] = useState<string | null>(null);
  const [selectedDayBreakMinutes, setSelectedDayBreakMinutes] = useState<number>(0);
  const [punchLoading, setPunchLoading] = useState(false);
  const [showPunchSuccess, setShowPunchSuccess] = useState(false);
  const [punchSuccessMsg, setPunchSuccessMsg] = useState('');
  const [showFetching, setShowFetching] = useState(false);
  const [fetchingMsg, setFetchingMsg] = useState('');
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [errorTitle, setErrorTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const errorPopupAnim = useRef(new Animated.Value(0)).current;
  const [onBreak, setOnBreak] = useState(false);
  const [breakLoading, setBreakLoading] = useState(false);
  const [showPunchOutConfirm, setShowPunchOutConfirm] = useState(false);
  const [breakElapsedMs, setBreakElapsedMs] = useState(0);
  const breakStartRef = useRef<number | null>(null);
  const [requestInitialTab, setRequestInitialTab] = useState<'leave' | 'late' | 'early' | 'all'>('all');
  const [calVisible, setCalVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().getDate());
  const [requestCounts, setRequestCounts] = useState<RequestCounts>({ total: 0, approved: 0, rejected: 0, pending: 0 });
  const [monthStats, setMonthStats] = useState<MonthAttendanceStats>({ present: 0, half: 0, leave: 0, absent: 0, totalDays: 0, weekdays: 0 });
  const [todayShiftAssignments, setTodayShiftAssignments] = useState<TodayShiftAssignment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<{ title: string; content: string } | null>(null);
  const [upcomingHolidays, setUpcomingHolidays] = useState<Holiday[]>([]);
  const [allHolidays, setAllHolidays] = useState<Holiday[]>([]);
  const [showIndependenceModal, setShowIndependenceModal] = useState(false);
  const [isIndependenceDay, setIsIndependenceDay] = useState(false);
  const [showOnamExperience, setShowOnamExperience] = useState(false);
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);
  const [customPickedDate, setCustomPickedDate] = useState(new Date());
  const [bannerIndex, setBannerIndex] = useState(0);
  const [showTour, setShowTour] = useState(false);
  const [trellisConActive, setTrellisConActive] = useState(false);
  const [showTrellisConSheet, setShowTrellisConSheet] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showHolidayPopup, setShowHolidayPopup] = useState(false);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [companyName, setCompanyName] = useState('TrellisCo');
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [homeReady, setHomeReady] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerRef = useRef<FlatList>(null);
  const bannerIndexRef = useRef(0);
  const holidayListRef = useRef<Holiday[]>([]);
  const ownUsernameRef = useRef<string | null>(null);
  const ownEmailRef = useRef<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(15)).current;
  const bannerSlideCountRef = useRef(1);
  const popupAnim = useRef(new Animated.Value(0)).current;
  const [breakSheetVisible, setBreakSheetVisible] = useState(false);
  const [breaksToday, setBreaksToday] = useState<BreakRecord[]>([]);
  const [breaksLoading, setBreaksLoading] = useState(false);
  const breakSlideAnim = useRef(new Animated.Value(300)).current;
  const fetchingAnim = useRef(new Animated.Value(0)).current;
  const holidayPopupAnim = useRef(new Animated.Value(0)).current;
  const [showCelebration, setShowCelebration] = useState(false);
  const celebrationParticlesRef = useRef<Animated.Value[][]>([]);
  const [onamBurst, setOnamBurst] = useState<
    { progress: Animated.Value; targetX: number; targetY: number; size: number; color: string; spin: number }[]
  >([]);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const monthDates = getMonthDates(currentYear, currentMonth);

  const fetchOwnIdentity = useCallback(async () => {
    try {
      const loginUsername = Auth.getUser()?.username;
      if (loginUsername && String(loginUsername).trim()) {
        ownUsernameRef.current = String(loginUsername).trim();
      }
      const res = await fetchWithAuth(`${BASE_URL}/profile/`);
      if (!res || !res.ok) {
        ownEmailRef.current = null;
        return;
      }
      const json = await res.json().catch(() => null);
      ownEmailRef.current = normaliseEmail(json?.email);
    } catch {
      ownEmailRef.current = null;
    }
  }, []);

  const refreshData = useCallback(async () => {
    await fetchOwnIdentity();
    const own = ownUsernameRef.current;
    const todayKey = new Date().toISOString().slice(0, 10);
    const apiData = await fetchTodayAttendance(own);
    if (apiData !== null) {
      const { inTime, outTime, hasCheckedIn, hasCheckedOut } = apiData;
      setPunchInTime(inTime); setPunchOutTime(outTime);
      setPunchedIn(hasCheckedIn && !hasCheckedOut);
      try { await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime, hasCheckedIn, hasCheckedOut })); } catch {}
    } else {
      try {
        const cached = await AsyncStorage.getItem(`punch_${todayKey}`);
        if (cached) {
          const { inTime, outTime, hasCheckedIn, hasCheckedOut } = JSON.parse(cached);
          setPunchInTime(inTime ?? null); setPunchOutTime(outTime ?? null);
          setPunchedIn(hasCheckedIn !== undefined ? (hasCheckedIn && !hasCheckedOut) : (!!inTime && !outTime));
        }
      } catch {}
    }

    const [breakStatus, breaks, monthAtt, holidaysResult, announcements, shifts, company] = await Promise.all([
      fetchBreakStatus(own),
      fetchBreaksToday(own),
      fetchMonthAttendance(currentYear, currentMonth, own),
      fetchUpcomingHolidays(),
      fetchAnnouncements(),
      fetchTodayShiftAssignments(ownEmailRef.current),
      fetchCompanySettings(),
    ]);

    if (typeof company?.name === 'string' && company.name.trim()) setCompanyName(company.name.trim());
    setCompanyLogo(resolveCompanyLogo(company?.logo));
    setLogoLoadFailed(false);

    setOnBreak(breakStatus || breaks.some(b => !b.break_end));
    setBreaksToday(breaks);
    await fetchAllRequests().then(countByStatus).then(setRequestCounts).catch(() => {});
    setMonthStats(monthAtt);
    setTodayShiftAssignments(shifts);
    setUpcomingHolidays(holidaysResult.upcoming);
    setAllHolidays(holidaysResult.all);
    holidayListRef.current = holidaysResult.all;
    setAnnouncements(announcements);

    // Check for Independence Day announcement and show modal once per session
    const isIndDay = shouldShowIndependenceDayPopup(announcements);
    setIsIndependenceDay(isIndDay);
    if (isIndDay) {
      setShowIndependenceModal(true);
    }

    // Check for Onam announcement and play full-screen experience once per session
    if (shouldShowOnamExperience(announcements) && !onamShownThisSession) {
      onamShownThisSession = true;
      setShowOnamExperience(true);
    }
  }, [fetchOwnIdentity]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshData();
    setRefreshing(false);
  }, [refreshData]);

  useEffect(() => {
    let cancelled = false;
    let revealed = false;

    const clearRevealTimer = () => {
      if (revealTimerRef.current) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };

    const revealHome = () => {
      if (cancelled || revealed) return;
      revealed = true;
      clearRevealTimer();
      setHomeReady(true);
      if (findTodayHoliday(holidayListRef.current)) {
        showHolidayPopupFn();
      }
    };

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();

    AsyncStorage.getItem('onboarding_tour_done_v1').then(val => {
      if (val !== 'true') setShowTour(true);
    });

    revealTimerRef.current = setTimeout(revealHome, 8000);
    refreshData().then(revealHome, revealHome);

    shouldShowTrellisConAnnouncement().then(setTrellisConActive);

    const deviceId = License.getDeviceId();
    if (deviceId) {
      PushNotifications.register(deviceId);
    }

    const autoSlide = setInterval(() => {
      const count = bannerSlideCountRef.current;
      if (count <= 1) return;
      const next = (bannerIndexRef.current + 1) % count;
      bannerRef.current?.scrollToOffset({ offset: next * (width - 32), animated: true });
      bannerIndexRef.current = next;
      setBannerIndex(next);
    }, 4000);
    return () => {
      cancelled = true;
      clearRevealTimer();
      clearInterval(autoSlide);
    };
  }, [refreshData]);

  useEffect(() => {
    bannerSlideCountRef.current = 1 + announcements.length + (trellisConActive ? 1 : 0);
  }, [announcements, trellisConActive]);

  useEffect(() => {
    const isToday = selectedDate === new Date().getDate() &&
      currentMonth === new Date().getMonth() &&
      currentYear === new Date().getFullYear();
    if (isToday) {
      setSelectedDayBreakMinutes(0);
      fetchTodayAttendance(ownUsernameRef.current).then((data) => {
        if (data) {
          setPunchInTime(data.inTime);
          setPunchOutTime(data.outTime);
          setPunchedIn(data.hasCheckedIn && !data.hasCheckedOut);
        }
      });
    } else {
      setSelectedDayBreakMinutes(0);
      fetchAttendanceByDate(currentYear, currentMonth, selectedDate, ownUsernameRef.current).then((data) => {
        if (data) {
          setPunchInTime(data.inTime);
          setPunchOutTime(data.outTime);
          setPunchedIn(data.hasCheckedIn && !data.hasCheckedOut);
          setSelectedDayBreakMinutes(data.totalBreakMinutes ?? 0);
        } else {
          setPunchInTime(null);
          setPunchOutTime(null);
          setPunchedIn(false);
          setSelectedDayBreakMinutes(0);
        }
      });
    }
  }, [selectedDate]);

  useEffect(() => {
    if (breakSheetVisible) {
      setBreaksLoading(true);
      fetchBreaksToday(ownUsernameRef.current).then(data => {
        setBreaksToday(data);
        setBreaksLoading(false);
        setOnBreak(data.some(b => !b.break_end));
      });
    }
  }, [breakSheetVisible]);

  useEffect(() => {
    Animated.timing(fetchingAnim, {
      toValue: showFetching ? 1 : 0,
      duration: showFetching ? 300 : 200,
      useNativeDriver: true,
    }).start();
  }, [showFetching]);

  // ── Break elapsed timer (counts up while on break) ──
  useEffect(() => {
    if (!onBreak) {
      breakStartRef.current = null;
      setBreakElapsedMs(0);
      return;
    }
    const ongoing = breaksToday.find(b => !b.break_end);
    if (ongoing?.break_start && breakStartRef.current === null) {
      const t = new Date(ongoing.break_start).getTime();
      if (!Number.isNaN(t)) breakStartRef.current = t;
    }
    if (breakStartRef.current === null) breakStartRef.current = Date.now();
    const id = setInterval(() => {
      if (breakStartRef.current !== null) setBreakElapsedMs(Date.now() - breakStartRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [onBreak, breaksToday]);

  // ── Poll attendance settings ──
  const POLL_INTERVAL = 3_000;
  useEffect(() => {
    const poll = async () => {
      const s = await fetchSettings();
      if (s) setSettings(s);
    };
    poll();
    const id = setInterval(poll, POLL_INTERVAL);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') poll();
    });
    return () => { clearInterval(id); sub.remove(); };
  }, []);

  const doPunch = async (action: 'in' | 'out') => {
    const endpoint = action === 'in' ? `${BASE_URL}/attendance/check-in/` : `${BASE_URL}/attendance/check-out/`;
    const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    setPunchLoading(true);
    setFetchingMsg('Fetching location...');
    setShowFetching(true);
    try {
      console.log(`[doPunch] ${action} → ${endpoint}`);

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setShowFetching(false);
        showErrorAlert('Location Access Needed', 'Turn on location to punch in or out.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      console.log(`[doPunch] location: ${loc.coords.latitude}, ${loc.coords.longitude}`);

      setFetchingMsg(action === 'in' ? 'Punching in...' : 'Punching out...');
      const body = JSON.stringify({
        latitude: parseFloat(loc.coords.latitude.toFixed(6)),
        longitude: parseFloat(loc.coords.longitude.toFixed(6)),
      });
      const res = await fetchWithAuth(endpoint, { method: 'POST', body });
      if (!res) {
        setShowFetching(false);
        showErrorAlert('Session Expired', 'Please sign in again to continue.');
        Auth.clear();
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }
      const bodyText = await res.text();
      console.log(`[doPunch] response status: ${res.status} ${res.statusText}`);
      console.log(`[doPunch] response body:`, bodyText);
      const data = JSON.parse(bodyText);
      if (!res.ok) {
        const todayData = await fetchTodayAttendance(ownUsernameRef.current);
        if (todayData) {
          const { inTime, outTime, hasCheckedIn, hasCheckedOut } = todayData;
          setPunchInTime(inTime); setPunchOutTime(outTime);
          setPunchedIn(hasCheckedIn && !hasCheckedOut);
          const todayKey = new Date().toISOString().slice(0, 10);
          try { await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime, hasCheckedIn, hasCheckedOut })); } catch {}
        }
        const errors = data?.non_field_errors ?? [];
        const alreadyIn  = errors.some((e: string) => e.toLowerCase().includes('already checked in'));
        const alreadyOut = errors.some((e: string) => e.toLowerCase().includes('already checked out'));
        if (action === 'in' && alreadyIn) { setShowFetching(false); showErrorAlert('Already Checked In', 'Looks like you already checked in today!'); return; }
        if (action === 'out' && alreadyOut) { setShowFetching(false); showErrorAlert('Already Checked Out', 'You have already checked out for today!'); return; }
        if (action === 'out' && (data?.detail?.toLowerCase().includes('not checked in') || errors.some((e: string) => e.toLowerCase().includes('not checked in')))) { setShowFetching(false); showErrorAlert('Not Checked In Yet', 'Please check in first before checking out.'); return; }
        const msg = data?.error || data?.detail || data?.message || errors[0] || `Error ${res.status}`;
        setShowFetching(false);
        showErrorAlert('Heads Up', msg);
        return;
      }
      setShowFetching(false);
      // Start or stop live location now, before the employee minimizes the app.
      void reconcileLocationTracking(undefined, { allowPermissionPrompt: false });
      const rec = data.attendance ?? data;
      const todayKey = new Date().toISOString().slice(0, 10);
      if (action === 'in') {
        const inTime = rec.check_in_time_formatted ?? rec.check_in_formatted ?? rec.check_in ?? timeStr;
        setPunchedIn(true); setPunchInTime(inTime); setPunchOutTime(null);
        try { await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime: null })); } catch {}
        showSuccessPopup('Punched In Successfully!');
        Notifications.scheduleNotificationAsync({
          content: { title: 'Punched In', body: 'You have successfully checked in.' },
          trigger: null,
        });
      } else {
        const outTime = rec.check_out_time_formatted ?? rec.check_out_formatted ?? rec.check_out ?? timeStr;
        setPunchedIn(false); setPunchOutTime(outTime);
        try {
          const existing = await AsyncStorage.getItem(`punch_${todayKey}`);
          const prev = existing ? JSON.parse(existing) : {};
          await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime: prev.inTime, outTime }));
        } catch {}
        showSuccessPopup('Punched Out Successfully!');
        Notifications.scheduleNotificationAsync({
          content: { title: 'Punched Out', body: 'You have successfully checked out.' },
          trigger: null,
        });
      }
    } catch (e: any) {
      console.log(`[doPunch] exception:`, e.message, e);
      setShowFetching(false);
      showErrorAlert('Connection Issue', 'Please check your internet connection and try again.');
    } finally {
      setPunchLoading(false);
    }
  };

  const doBreak = async (action: 'start' | 'end') => {
    const endpoint = action === 'start'
      ? `${BASE_URL}/attendance/breaks/start/`
      : `${BASE_URL}/attendance/breaks/end/`;
    setBreakLoading(true);
    try {
      const res = await fetchWithAuth(endpoint, { method: 'POST', body: JSON.stringify({}) });
      if (!res) {
        showErrorAlert('Session Expired', 'Please sign in again to continue.');
        Auth.clear();
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errors = data?.non_field_errors ?? [];
        if (action === 'start' && errors.some((e: string) => e.toLowerCase().includes('already on break'))) {
          showErrorAlert('Already on Break', 'You are already on break! End it first to start a new one.');
          return;
        }
        if (action === 'end' && errors.some((e: string) => e.toLowerCase().includes('not on break'))) {
          showErrorAlert('Not on Break', 'You are not on break right now. Start one first!');
          return;
        }
        const errMsg = data?.error || data?.detail || data?.message || (Array.isArray(data?.non_field_errors) ? data.non_field_errors[0] : null) || 'Something went wrong. Please try again.';
        showErrorAlert('Oops!', errMsg);
        return;
      }
      setOnBreak(action === 'start');
      showSuccessPopup(action === 'start' ? 'Break In Started!' : 'Break Out Ended!');
      Notifications.scheduleNotificationAsync({
        content: {
          title: action === 'start' ? 'Break In Started' : 'Break Out Ended',
          body: action === 'start' ? 'Your break has started.' : 'Your break has ended.',
        },
        trigger: null,
      });
    } catch (e: any) {
      showErrorAlert('Connection Issue', 'Please check your internet connection and try again.');
    } finally {
      setBreakLoading(false);
    }
  };

  const showSuccessPopup = (msg: string) => {
    setPunchSuccessMsg(msg);
    setShowPunchSuccess(true);
    popupAnim.setValue(0);
    Animated.timing(popupAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    setTimeout(() => {
      Animated.timing(popupAnim, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => {
        setShowPunchSuccess(false);
      });
    }, 2000);
  };

  const showErrorAlert = (title: string, message: string) => {
    setErrorTitle(title);
    setErrorMsg(message);
    setShowErrorPopup(true);
    errorPopupAnim.setValue(0);
    Animated.timing(errorPopupAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  };

  const dismissErrorPopup = () => {
    Animated.timing(errorPopupAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setShowErrorPopup(false);
    });
  };

  const showHolidayPopupFn = () => {
    holidayPopupAnim.setValue(0);
    setShowHolidayPopup(true);
    Animated.timing(holidayPopupAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  };

  const dismissHolidayPopup = () => {
    Animated.timing(holidayPopupAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setShowHolidayPopup(false);
    });
  };

  const triggerCelebration = () => {
    const COLORS = ['#FF9933', '#FFFFFF', '#138808', '#000080', '#FFD700'];
    const PARTICLE_COUNT = 40;
    const particles: Animated.Value[][] = [];

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = (Math.PI * 2 * i) / PARTICLE_COUNT + (Math.random() - 0.5) * 0.5;
      const distance = 150 + Math.random() * 200;
      const targetX = Math.cos(angle) * distance;
      const targetY = -(Math.sin(angle) * distance + 100);

      const x = new Animated.Value(0);
      const y = new Animated.Value(0);
      const opacity = new Animated.Value(1);
      const rotate = new Animated.Value(0);
      const scale = new Animated.Value(0.5 + Math.random() * 0.5);

      particles.push([x, y, opacity, rotate, scale]);

      Animated.parallel([
        Animated.timing(x, { toValue: targetX, duration: 600, useNativeDriver: true }),
        Animated.timing(y, { toValue: targetY, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 800, delay: 200, useNativeDriver: true }),
        Animated.timing(rotate, { toValue: 3 + Math.random() * 4, duration: 800, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0, duration: 800, useNativeDriver: true }),
      ]).start();
    }

    celebrationParticlesRef.current = particles;
    setShowCelebration(true);

    setTimeout(() => {
      setShowCelebration(false);
      celebrationParticlesRef.current = [];
    }, 1000);
  };

  const ONAM_BURST_COLORS = ['#FF9933', '#FFD700', '#E53935', '#F06292', '#BA68C8', '#66BB6A'];

  const triggerOnamCelebration = () => {
    const COUNT = 22;
    const particles: {
      progress: Animated.Value;
      targetX: number;
      targetY: number;
      size: number;
      color: string;
      spin: number;
    }[] = [];

    for (let i = 0; i < COUNT; i++) {
      const angle = ((Math.PI * 2 * i) / COUNT) + (Math.random() - 0.5) * 0.4;
      const distance = 150 + Math.random() * 230;
      const progress = new Animated.Value(0);
      particles.push({
        progress,
        targetX: Math.cos(angle) * distance,
        targetY: -(Math.abs(Math.sin(angle)) * distance + 60),
        size: 15 + Math.random() * 13,
        color: ONAM_BURST_COLORS[i % ONAM_BURST_COLORS.length],
        spin: 180 + Math.random() * 360,
      });

      Animated.sequence([
        Animated.delay(i * 35),
        Animated.timing(progress, {
          toValue: 1,
          duration: 1300,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    }

    setOnamBurst(particles);
    setTimeout(() => setOnamBurst([]), 1750);
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    setShowLogoutModal(false);
    Auth.clear();
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const user = getUser();
  const { text: greetText, emoji: greetEmoji } = getGreeting();

  const calcHours = (inTime: string | null, outTime: string | null, breakMinutes: number = 0): string => {
    const parseTime = (t: string): number | null => {
      const cleaned = t.trim().toLowerCase().replace(/\s+/g, ' ');
      const isPM = cleaned.includes('pm');
      const isAM = cleaned.includes('am');
      const nums = cleaned.replace(/[^0-9:]/g, '').split(':').map(Number);
      let h = nums[0], m = nums[1] || 0;
      if (isNaN(h)) return null;
      if (isPM && h < 12) h += 12;
      if (isAM && h === 12) h = 0;
      return h * 60 + m;
    };
    if (!inTime) return '--h --m';
    const start = parseTime(inTime);
    if (start === null) return '--h --m';
    let endMinutes: number;
    if (outTime) {
      const parsed = parseTime(outTime);
      if (parsed === null) return '--h --m';
      endMinutes = parsed;
    } else {
      const now = new Date();
      endMinutes = now.getHours() * 60 + now.getMinutes();
    }
    const diff = Math.max(0, endMinutes - start - breakMinutes);
    const h = Math.floor(diff / 60);
    const m = Math.floor(diff % 60);
    return `${h}h ${m}m`;
  };

  const isViewingToday = selectedDate === new Date().getDate() &&
    currentMonth === new Date().getMonth() &&
    currentYear === new Date().getFullYear();
  const isDateLocked = !isViewingToday;
  const breakMinutes = isViewingToday ? calcTotalBreakMinutes(breaksToday) : selectedDayBreakMinutes;
  const totalHoursDisplay = calcHours(punchInTime, punchOutTime, breakMinutes);

  const NAV_ITEMS = [
    { key: 'home',     label: 'Home',     Icon: HomeIcon },
    { key: 'calendar', label: 'Calendar',  Icon: CalendarNavIcon },
    { key: 'request',  label: 'Request',   Icon: RequestIcon },
    { key: 'loop',     label: 'Loop',      Icon: LoopIcon },
    { key: 'profile',  label: 'Profile',   Icon: ProfileIcon },
  ] as const;

  if (!homeReady) {
    return <BrandLoader />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.offWhite} />

      {activeTab === 'request' ? (
        <RequestScreen key={requestInitialTab} initialTab={requestInitialTab} />
      ) : activeTab === 'profile' ? (
        <ProfileScreen />
      ) : activeTab === 'calendar' ? (
        <CalendarScreen />
      ) : activeTab === 'loop' ? (
        <LoopScreen />
      ) : (
        <>
        <AttendanceCalendarModal visible={calVisible} onClose={() => setCalVisible(false)} />
        <Animated.ScrollView
          style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.blue]} tintColor={C.blue} />}
        >
          {/* ── Header ── */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.brandLogoWrap}>
                <Image
                  source={companyLogo && !logoLoadFailed ? { uri: companyLogo } : require('../../assets/trelogin.png')}
                  style={styles.brandLogo}
                  resizeMode="contain"
                  onError={() => setLogoLoadFailed(true)}
                />
              </View>
              <Text style={[styles.companyName, { fontSize: getCompanyNameFontSize(companyName) }]} numberOfLines={1}>
                {companyName}
              </Text>
            </View>
            <View style={styles.headerRight}>
              <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} activeOpacity={0.7}>
                <LogoutIcon color={C.midGray} />
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Hero Banner (sliding) ── */}
          <View style={styles.heroBannerWrap}>
            <FlatList
              ref={bannerRef}
              data={(() => {
                const slides: { greeting: string; subtext: string; isTrellisCon?: boolean; isAnnouncement?: boolean }[] = [
                  { greeting: `Hello ${user.name.split(' ')[0]}`, subtext: getMotivation() },
                ];
                announcements.forEach(a => slides.push({ greeting: a.title, subtext: a.content, isAnnouncement: true }));
                if (trellisConActive) {
                  slides.push({
                    greeting: 'Happening TrellisCon 2026',
                    subtext: 'An event of vision',
                    isTrellisCon: true,
                  });
                }
                return slides;
              })()}
              keyExtractor={(_, i) => String(i)}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / (width - 32));
                bannerIndexRef.current = idx;
                setBannerIndex(idx);
              }}
              renderItem={({ item }) =>
                item.isTrellisCon ? (
                  <LinearGradient
                    colors={['#124cfd', '#DFE9FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.heroTrellisConBanner}
                  >
                    <View style={styles.heroTrellisConContent}>
                      <Text style={styles.heroGreetingLight}>{item.greeting}</Text>
                      <Text style={styles.heroSubtextLight} numberOfLines={2}>{item.subtext}</Text>
                      <TouchableOpacity style={styles.heroKnowMoreBtn} onPress={() => setShowTrellisConSheet(true)} activeOpacity={0.8}>
                        <Text style={styles.heroKnowMoreText}>Tap to know more</Text>
                        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                          <Path d="M9 6l6 6-6 6" stroke="#312E81" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                      </TouchableOpacity>
                    </View>
                    <Image source={require('../../assets/pers.png')} style={styles.heroImage} />
                  </LinearGradient>
                ) : isIndependenceDay ? (
                  <LinearGradient
                    colors={['#FF9933', '#FFFFFF', '#138808']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.heroBanner}
                  >
                    <View style={styles.heroContent}>
                      <Text style={styles.heroGreeting}>{item.greeting}</Text>
                      {item.isAnnouncement ? (
                        <CollapsibleHeroText
                          text={item.subtext}
                          onExpand={() => setSelectedAnnouncement({ title: item.greeting, content: item.subtext })}
                        />
                      ) : (
                        <Text style={styles.heroSubtext} numberOfLines={2}>{item.subtext}</Text>
                      )}
                    </View>
                    <Image source={require('../../assets/pers.png')} style={styles.heroImage} />
                  </LinearGradient>
                ) : (
                  <View style={styles.heroBanner}>
                    <View style={styles.heroContent}>
                      <Text style={styles.heroGreeting}>{item.greeting}</Text>
                      {item.isAnnouncement ? (
                        <CollapsibleHeroText
                          text={item.subtext}
                          onExpand={() => setSelectedAnnouncement({ title: item.greeting, content: item.subtext })}
                        />
                      ) : (
                        <Text style={styles.heroSubtext} numberOfLines={2}>{item.subtext}</Text>
                      )}
                    </View>
                    <Image source={require('../../assets/pers.png')} style={styles.heroImage} />
                  </View>
                )
              }
            />
            <View style={styles.bannerDots}>
              {(() => {
                const count = (announcements.length > 0 ? 1 + announcements.length : 1) + (trellisConActive ? 1 : 0);
                return Array.from({ length: count }, (_, i) => (
                  <View key={i} style={[styles.bannerDot, i === bannerIndex && styles.bannerDotActive]} />
                ));
              })()}
            </View>
          </View>

          {/* ── Punch Actions (always 2 equal buttons in a row) ── */}
          {(settings?.normal_checkin_enabled ?? true) && (
          <View style={styles.punchRow}>
            <TouchableOpacity
              onPress={() => {
                if (!punchedIn) doPunch('in');
                else doBreak(onBreak ? 'end' : 'start');
              }}
              activeOpacity={isDateLocked ? 1 : 0.85}
              disabled={punchLoading || breakLoading || isDateLocked}
              style={{ flex: 1 }}
            >
              <LinearGradient
                colors={
                  isDateLocked
                    ? (['#D1D5DB', '#E5E7EB'] as any)
                    : !punchedIn
                      ? (['#3E8F87', '#5EADA3'] as any)
                      : onBreak
                        ? (['#D97706', '#F59E0B'] as any)
                        : (['#2563EB', '#3B82F6'] as any)
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.punchInCard}
              >
                <View style={styles.punchCardIcon}>
                  <ArrowInIcon color={isDateLocked ? C.softGray : '#fff'} size={20} />
                </View>
                <View style={styles.punchCardTextWrap}>
                  <Text style={styles.punchCardLabel}>
                    {!punchedIn ? 'PUNCH IN' : onBreak ? 'RESUME WORK' : 'START BREAK'}
                  </Text>
                  {onBreak && (
                    <Text style={styles.punchCardTime}>{formatBreakElapsed(breakElapsedMs)}</Text>
                  )}
                </View>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowPunchOutConfirm(true)}
              activeOpacity={isDateLocked ? 1 : 0.85}
              disabled={punchLoading || isDateLocked}
              style={{ flex: 1 }}
            >
              <LinearGradient
                colors={isDateLocked ? (['#D1D5DB', '#E5E7EB'] as any) : (['#D96060', '#E6807F'] as any)}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.punchOutCard}
              >
                <View style={styles.punchCardIcon}>
                  <ArrowOutIcon color={isDateLocked ? C.softGray : '#fff'} size={20} />
                </View>
                <View style={styles.punchCardTextWrap}>
                  <Text style={styles.punchCardLabel}>PUNCH OUT</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
          )}

          {todayShiftAssignments.map((assignment, index) => {
            const accent = shiftAccentColor(assignment.shift_details?.color);
            const shiftName = assignment.shift_name || assignment.shift_details?.name || 'Assigned Shift';
            const startTime = formatShiftTime(assignment.shift_details?.start_time);
            const endTime = formatShiftTime(assignment.shift_details?.end_time);
            const timeRange = startTime && endTime
              ? `${startTime} – ${endTime}`
              : startTime || endTime || 'Time not available';
            return (
              <View key={assignment.id ?? `${shiftName}-${index}`} style={styles.shiftCard}>
                <LinearGradient
                  pointerEvents="none"
                  colors={['transparent', shiftTint(accent, 0.08), shiftTint(accent, 0.22)]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.shiftCardGradient}
                />
                <View style={styles.shiftCardContent}>
                  <Text style={styles.shiftCardLabel}>TODAY'S SHIFT</Text>
                  <View style={styles.shiftCardDetails}>
                    <View style={[styles.shiftCardDot, { backgroundColor: accent }]} />
                    <Text style={styles.shiftCardName} numberOfLines={1}>{shiftName}</Text>
                    <Text style={styles.shiftCardTime}>{timeRange}</Text>
                  </View>
                </View>
              </View>
            );
          })}

          {/* ── My Attendance ── */}
          <View style={styles.attendanceSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>My Attendance</Text>
              <View style={styles.monthPicker}>
                <TouchableOpacity onPress={() => { setBreakSheetVisible(true); Animated.timing(breakSlideAnim, { toValue: 0, duration: 350, useNativeDriver: true }).start(); }} style={styles.viewBreaksBtn}>
                  <Text style={styles.monthPickerText}>View Breaks</Text>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path d="M9 6l6 6-6 6" stroke={C.blue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </TouchableOpacity>
              </View>
            </View>

            {/* Date Picker Horizontal */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dateScrollContent}
            >
                {monthDates.map((item) => (
                  <TouchableOpacity
                    key={item.day}
                    onPress={() => setSelectedDate(item.day)}
                    activeOpacity={0.7}
                    style={[
                      styles.dateItem,
                      selectedDate === item.day && styles.dateItemActive,
                      item.isWeekend && selectedDate !== item.day && styles.dateItemWeekend,
                    ]}
                  >
                    <Text style={[
                      styles.dateItemDay,
                      selectedDate === item.day && styles.dateItemDayActive,
                      item.isWeekend && selectedDate !== item.day && styles.dateItemDayWeekend,
                    ]}>{item.day}</Text>
                    <Text style={[
                      styles.dateItemName,
                      selectedDate === item.day && styles.dateItemNameActive,
                    ]}>{item.dayName}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity onPress={() => setShowCustomDatePicker(true)} activeOpacity={0.7} style={styles.customDatePill}>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Rect x="3" y="4" width="18" height="16" rx="2" stroke={C.midGray} strokeWidth="1.6" />
                    <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.midGray} strokeWidth="1.6" strokeLinecap="round" />
                  </Svg>
                </TouchableOpacity>
            </ScrollView>

            {/* Attendance Status Grid */}
            <View style={styles.attendanceGrid}>
              {/* Check-in */}
              <View style={[styles.attCard, { backgroundColor: '#f4faf9' }]}>
                <View style={styles.attCardIconWrap}>
                  <CloudSunIcon color="#fff" size={16} />
                </View>
                <Text style={styles.attCardLabel}>Check-in</Text>
                <Text style={[styles.attCardValue, punchInTime ? styles.attCardValueActive : styles.attCardValueMuted]}>
                  {punchInTime || '--:-- --'}
                </Text>
              </View>

              {/* Check-out */}
              <View style={[styles.attCard, { backgroundColor: '#fdf3f2' }]}>
                <View style={[styles.attCardIconWrap, { backgroundColor: C.rose }]}>
                  <SunIcon color="#fff" size={16} />
                </View>
                <Text style={styles.attCardLabel}>Check-out</Text>
                <Text style={[styles.attCardValue, punchOutTime ? styles.attCardValueActive : styles.attCardValueMuted]}>
                  {punchOutTime || '--:-- --'}
                </Text>
              </View>

              {/* Total Hours */}
              <View style={[styles.attCard, { backgroundColor: '#eef2ff' }]}>
                <View style={[styles.attCardIconWrap, { backgroundColor: C.indigo }]}>
                  <ClockIcon color="#fff" size={16} />
                </View>
                <Text style={styles.attCardLabel}>Total Hours</Text>
                <Text style={[styles.attCardValue, totalHoursDisplay !== '--h --m' ? styles.attCardValueActive : styles.attCardValueMuted]}>
                  {totalHoursDisplay}
                </Text>
              </View>
            </View>
          </View>

          {/* ── Request Section ── */}
          <View style={styles.requestSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>My Requests</Text>
              <TouchableOpacity
                style={styles.addRequestBtn}
                onPress={() => { setRequestInitialTab('all'); setActiveTab('request'); }}
                activeOpacity={0.8}
              >
                <PlusIcon color="#fff" size={14} />
              </TouchableOpacity>
            </View>

            <View style={styles.requestGrid}>
              {REQUEST_STATS.map(({ key, label, color }, i) => {
                const Icon = [FileInvoiceIcon, CheckCircleIcon, EditIcon, XCircleIcon][i];
                return (
                  <View
                    key={key}
                    style={[styles.requestCard, { backgroundColor: REQUEST_CARD_BG[i] }]}
                  >
                    <View style={[styles.requestCardIcon, { backgroundColor: color }]}>
                      <Icon color="#fff" size={14} />
                    </View>
                    <Text style={[styles.requestCardCount, i > 0 && { color }]}>
                      {requestCounts[key]}
                    </Text>
                    <Text style={styles.requestCardLabel}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* ── Total Work Days ── */}
          <View style={styles.workDaysSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Total Work Days</Text>
              <View style={styles.yearPicker}>
                <Text style={styles.yearPickerText}>{currentYear}</Text>
              </View>
            </View>

            <View style={styles.progressRow}>
              {[
                { label: 'Present', value: monthStats.present, color: C.green },
                { label: 'Half Day', value: monthStats.half, color: C.blue },
                { label: 'Leave', value: monthStats.leave, color: C.orange },
              ].map((s, i) => (
                <View key={i} style={styles.progressItem}>
                  <Text style={styles.progressValue}>{s.value}</Text>
                  <View style={styles.progressLabelRow}>
                    <View style={[styles.progressDot, { backgroundColor: s.color }]} />
                    <Text style={styles.progressLabel}>{s.label}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* ── Upcoming Holidays ── */}
          <View style={styles.holidaySection}>
            <View style={styles.sectionHeader}>
              <View style={styles.holidayTitleRow}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Rect x="3" y="4" width="18" height="18" rx="2" stroke={C.charcoal} strokeWidth="1.8" />
                  <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.charcoal} strokeWidth="1.8" strokeLinecap="round" />
                  <Path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke={C.charcoal} strokeWidth="2" strokeLinecap="round" />
                </Svg>
                <Text style={styles.sectionTitle}>Upcoming Holidays</Text>
                {upcomingHolidays.length > 0 && (
                  <View style={styles.holidayCountBadge}>
                    <Text style={styles.holidayCountText}>{upcomingHolidays.length}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity activeOpacity={0.7} onPress={() => setShowHolidayModal(true)} style={styles.viewAllPill}>
                <Text style={styles.viewAllPillText}>View All</Text>
                <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                  <Path d="M9 6l6 6-6 6" stroke={C.blue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
            </View>

            {upcomingHolidays.length === 0 ? (
              <View style={styles.holidayEmpty}>
                <Svg width={40} height={40} viewBox="0 0 24 24" fill="none">
                  <Rect x="3" y="4" width="18" height="18" rx="2" stroke={C.mist} strokeWidth="1.5" />
                  <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.mist} strokeWidth="1.5" strokeLinecap="round" />
                  <Path d="M12 13v2M12 17h.01" stroke={C.softGray} strokeWidth="2" strokeLinecap="round" />
                </Svg>
                <Text style={styles.holidayEmptyText}>No upcoming holidays</Text>
              </View>
            ) : (
              <FlatList
                data={upcomingHolidays}
                keyExtractor={(_, i) => String(i)}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.holidayScrollContent}
                snapToInterval={width * 0.65 + 12}
                decelerationRate="fast"
                renderItem={({ item, index }) => {
                  const d = new Date(item.date);
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const diffDays = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                  const dayName = d.toLocaleDateString('en-IN', { weekday: 'short' });
                  const dayNum = d.getDate();
                  const monthName = d.toLocaleDateString('en-IN', { month: 'short' });
                  const isFirst = index === 0;

                  let badgeLabel: string;
                  let badgeColor: string;
                  let badgeBg: string;
                  if (diffDays <= 0) { badgeLabel = 'Today'; badgeColor = '#D96060'; badgeBg = '#FEE2E2'; }
                  else if (diffDays === 1) { badgeLabel = 'Tomorrow'; badgeColor = '#D97706'; badgeBg = '#FEF3C7'; }
                  else if (diffDays <= 7) { badgeLabel = `In ${diffDays} days`; badgeColor = '#D97706'; badgeBg = '#FEF3C7'; }
                  else { badgeLabel = monthName; badgeColor = C.midGray; badgeBg = '#F1F5F9'; }

                  return (
                    <View style={[styles.holidayCard, isFirst && styles.holidayCardFirst]}>
                      <View style={styles.holidayCardTop}>
                        <LinearGradient
                          colors={isFirst ? (['#5D6ECC', '#7B8ADB'] as any) : (['#E2E8F0', '#F1F5F9'] as any)}
                          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                          style={styles.holidayDateBoxSm}
                        >
                          <Text style={[styles.holidayDateDaySm, { color: isFirst ? '#fff' : C.midGray }]}>{dayNum}</Text>
                          <Text style={[styles.holidayDateMonthSm, { color: isFirst ? 'rgba(255,255,255,0.75)' : C.softGray }]}>{monthName}</Text>
                        </LinearGradient>
                        <View style={[styles.holidayBadgeSm, { backgroundColor: badgeBg }]}>
                          <Text style={[styles.holidayBadgeSmText, { color: badgeColor }]}>{badgeLabel}</Text>
                        </View>
                      </View>
                      <Text style={styles.holidayCardName} numberOfLines={2}>{item.name}</Text>
                      <View style={styles.holidayCardMeta}>
                        <Svg width={10} height={10} viewBox="0 0 24 24" fill="none">
                          <Rect x="3" y="4" width="18" height="18" rx="2" stroke={C.softGray} strokeWidth="1.5" />
                          <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.softGray} strokeWidth="1.5" strokeLinecap="round" />
                        </Svg>
                        <Text style={styles.holidayCardDay}>{dayName}, {monthName} {dayNum}</Text>
                      </View>
                    </View>
                  );
                }}
              />
            )}
          </View>

          <View style={{ height: 24 }} />
        </Animated.ScrollView>
        </>
      )}

      {/* ── Bottom Navigation (5 tabs) ── */}
      <View style={styles.bottomNavWrap}>
        <View style={styles.bottomNav}>
          {NAV_ITEMS.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <TouchableOpacity
                key={key}
                style={styles.navItem}
                onPress={() => setActiveTab(key)}
                activeOpacity={0.75}
              >
                {active ? (
                  <View style={styles.navIconWrapActive}>
                    <Icon color={C.blue} active />
                  </View>
                ) : (
                  <View style={styles.navIconPadding}>
                    <Icon color={C.softGray} />
                  </View>
                )}
                <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* ── Announcement Detail Modal ── */}
      <Modal transparent visible={!!selectedAnnouncement} animationType="slide" onRequestClose={() => setSelectedAnnouncement(null)}>
        <View style={styles.hmOverlay}>
          <TouchableOpacity style={styles.hmOverlayTouch} activeOpacity={1} onPress={() => setSelectedAnnouncement(null)} />
          <View style={[styles.amSheet, { width: announceSheetWidth, maxHeight: announceSheetMaxHeight, paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.hmHandle} />
            <View style={styles.hmHeader}>
              <View style={styles.hmHeaderLeft}>
                <View style={styles.hmIconWrap}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                    <Path d="M3 11l18-5v12L3 14v-3z" stroke="#5D6ECC" strokeWidth="1.8" strokeLinejoin="round" />
                    <Path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" stroke="#5D6ECC" strokeWidth="1.8" strokeLinecap="round" />
                  </Svg>
                </View>
                <View style={styles.amHeaderText}>
                  <Text style={styles.hmTitle} numberOfLines={2}>{selectedAnnouncement?.title || 'Announcement'}</Text>
                  <Text style={styles.hmSubtitle}>Announcement</Text>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.amCloseBtn, { width: announceCloseSize, height: announceCloseSize, borderRadius: announceCloseSize / 2 }]}
                onPress={() => setSelectedAnnouncement(null)}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Svg width={announceCloseSize * 0.5} height={announceCloseSize * 0.5} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke={C.midGray} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
            </View>
            <View style={styles.hmDivider} />
            <ScrollView style={styles.amScroll} contentContainerStyle={styles.amScrollContent} showsVerticalScrollIndicator={false}>
              <Text style={styles.amText}>{selectedAnnouncement?.content}</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Upcoming Holidays Modal ── */}
      <Modal transparent visible={showHolidayModal} animationType="slide" onRequestClose={() => setShowHolidayModal(false)}>
        <View style={styles.hmOverlay}>
          <TouchableOpacity style={styles.hmOverlayTouch} activeOpacity={1} onPress={() => setShowHolidayModal(false)} />
          <View style={styles.hmSheet}>
            <View style={styles.hmHandle} />
            <View style={styles.hmHeader}>
              <View style={styles.hmHeaderLeft}>
                <View style={styles.hmIconWrap}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                    <Rect x="3" y="4" width="18" height="18" rx="2" stroke="#5D6ECC" strokeWidth="1.8" />
                    <Path d="M16 2v4M8 2v4M3 10h18" stroke="#5D6ECC" strokeWidth="1.8" strokeLinecap="round" />
                    <Path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke="#5D6ECC" strokeWidth="2" strokeLinecap="round" />
                  </Svg>
                </View>
                <View>
                  <Text style={styles.hmTitle}>All Holidays</Text>
                  <Text style={styles.hmSubtitle}>{allHolidays.length} holiday{allHolidays.length !== 1 ? 's' : ''}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.hmCloseBtn} onPress={() => setShowHolidayModal(false)} activeOpacity={0.7}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke={C.midGray} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
            </View>
            <View style={styles.hmDivider} />
            {allHolidays.length === 0 ? (
              <View style={styles.hmEmpty}>
                <Svg width={48} height={48} viewBox="0 0 24 24" fill="none">
                  <Rect x="3" y="4" width="18" height="18" rx="2" stroke={C.mist} strokeWidth="1.5" />
                  <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.mist} strokeWidth="1.5" strokeLinecap="round" />
                  <Path d="M12 13v2M12 17h.01" stroke={C.softGray} strokeWidth="2" strokeLinecap="round" />
                </Svg>
                <Text style={styles.hmEmptyText}>No holidays found</Text>
              </View>
            ) : (
              <FlatList
                data={allHolidays}
                keyExtractor={(_, i) => String(i)}
                contentContainerStyle={{ paddingBottom: 16 }}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const d = new Date(item.date);
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const diffDays = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                  const dayName = d.toLocaleDateString('en-IN', { weekday: 'long' });
                  const dayNum = d.getDate();
                  const monthName = d.toLocaleDateString('en-IN', { month: 'short' });

                  let badgeLabel: string;
                  let badgeColor: string;
                  let badgeBg: string;
                  if (diffDays < 0) { badgeLabel = 'Ended'; badgeColor = C.midGray; badgeBg = '#F1F5F9'; }
                  else if (diffDays === 0) { badgeLabel = 'Today'; badgeColor = '#D96060'; badgeBg = '#FEE2E2'; }
                  else if (diffDays === 1) { badgeLabel = 'Tomorrow'; badgeColor = '#D97706'; badgeBg = '#FEF3C7'; }
                  else if (diffDays <= 7) { badgeLabel = `In ${diffDays} days`; badgeColor = '#D97706'; badgeBg = '#FEF3C7'; }
                  else { badgeLabel = `In ${diffDays} days`; badgeColor = C.midGray; badgeBg = '#F1F5F9'; }

                  return (
                    <View style={styles.hmItem}>
                      <LinearGradient colors={['#5D6ECC', '#7B8ADB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hmDateBox}>
                        <Text style={styles.hmDateDay}>{dayNum}</Text>
                        <Text style={styles.hmDateMonth}>{monthName}</Text>
                      </LinearGradient>
                      <View style={styles.hmItemInfo}>
                        <Text style={styles.hmItemName}>{item.name}</Text>
                        <Text style={styles.hmItemDay}>{dayName}</Text>
                      </View>
                      <View style={[styles.hmBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.hmBadgeText, { color: badgeColor }]}>{badgeLabel}</Text>
                      </View>
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* ── Punch Out Confirmation Modal ── */}
      <Modal transparent visible={showPunchOutConfirm} animationType="fade" onRequestClose={() => setShowPunchOutConfirm(false)}>
        <View style={styles.coOverlay}>
          <TouchableOpacity style={styles.cdOverlayTouch} activeOpacity={1} onPress={() => setShowPunchOutConfirm(false)} />
          <View style={styles.coCard}>
            <Text style={styles.coTitle}>Punch out for today?</Text>
            <Text style={styles.coDesc}>This will end your work shift.</Text>
            <View style={styles.coActions}>
              <TouchableOpacity style={styles.coCancelBtn} onPress={() => setShowPunchOutConfirm(false)} activeOpacity={0.8}>
                <Text style={styles.coCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.coConfirmBtn}
                onPress={() => { setShowPunchOutConfirm(false); doPunch('out'); }}
                activeOpacity={0.8}
              >
                <Text style={styles.coConfirmText}>Punch Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Custom Date Picker Modal ── */}
      <Modal transparent visible={showCustomDatePicker} animationType="fade" onRequestClose={() => setShowCustomDatePicker(false)}>
        <View style={styles.cdOverlay}>
          <TouchableOpacity style={styles.cdOverlayTouch} activeOpacity={1} onPress={() => setShowCustomDatePicker(false)} />
          <View style={styles.cdCard}>
            <Text style={styles.cdTitle}>Select Date</Text>
            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={customPickedDate}
                mode="date"
                display="spinner"
                onChange={(_e: DateTimePickerEvent, d?: Date) => {
                  if (d) setCustomPickedDate(d);
                }}
              />
            ) : (
              <DateTimePicker
                value={customPickedDate}
                mode="date"
                display="default"
                onChange={(_e: DateTimePickerEvent, d?: Date) => {
                  if (d) {
                    setCustomPickedDate(d);
                    setSelectedDate(d.getDate());
                    setShowCustomDatePicker(false);
                  } else {
                    setShowCustomDatePicker(false);
                  }
                }}
              />
            )}
            {Platform.OS === 'ios' && (
            <View style={styles.cdActions}>
              <TouchableOpacity style={styles.cdCancelBtn} onPress={() => setShowCustomDatePicker(false)}>
                <Text style={styles.cdCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cdDoneBtn} onPress={() => {
                setSelectedDate(customPickedDate.getDate());
                setShowCustomDatePicker(false);
              }}>
                <Text style={styles.cdDoneText}>Done</Text>
              </TouchableOpacity>
            </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Independence Day Modal ── */}
      <IndependenceDayModal
        visible={showIndependenceModal}
        onDismiss={() => setShowIndependenceModal(false)}
        onCelebrate={triggerCelebration}
      />

      {/* ── Onam Full-Screen Experience ── */}
      <OnamExperience
        visible={showOnamExperience}
        onContinue={() => {
          setShowOnamExperience(false);
          triggerOnamCelebration();
        }}
      />

      {/* ── TrellisCon 2026 Sheet ── */}
      <TrellisConSheet
        visible={showTrellisConSheet}
        onClose={() => setShowTrellisConSheet(false)}
      />

      {/* ── Onboarding Tour ── */}
      <OnboardingTour
        visible={showTour}
        onComplete={() => setShowTour(false)}
      />

      {/* ── Break History Bottom Sheet ── */}
      <Modal transparent visible={breakSheetVisible} animationType="none" onRequestClose={() => { Animated.timing(breakSlideAnim, { toValue: 300, duration: 250, useNativeDriver: true }).start(() => setBreakSheetVisible(false)); }}>
        <TouchableOpacity style={styles.bsOverlay} activeOpacity={1} onPress={() => { Animated.timing(breakSlideAnim, { toValue: 300, duration: 250, useNativeDriver: true }).start(() => setBreakSheetVisible(false)); }} />
        <Animated.View style={[styles.bsSheet, { transform: [{ translateY: breakSlideAnim }] }]}>
          <View style={styles.bsHandle} />
          <Text style={styles.bsTitle}>Break History</Text>
          {breaksLoading ? (
            <View style={styles.bsContent}>
              <ActivityIndicator size="large" color={C.blue} />
              <Text style={styles.bsPlaceholder}>Loading breaks...</Text>
            </View>
          ) : breaksToday.length === 0 ? (
            <View style={styles.bsContent}>
              <Svg width={48} height={48} viewBox="0 0 24 24" fill="none">
                <Circle cx="12" cy="12" r="10" stroke={C.softGray} strokeWidth="1.5" />
                <Path d="M12 8v5M12 16h.01" stroke={C.softGray} strokeWidth="2" strokeLinecap="round" />
              </Svg>
              <Text style={[styles.bsPlaceholder, { marginTop: 12 }]}>No breaks taken today</Text>
            </View>
          ) : (
            <FlatList
              data={breaksToday}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingBottom: 8 }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <View style={styles.breakItem}>
                  <View style={styles.breakItemLeft}>
                    <View style={styles.breakItemDot} />
                    <View style={styles.breakItemInfo}>
                      <Text style={styles.breakItemType}>{item.break_type || 'Break'}</Text>
                      <Text style={styles.breakItemTime}>
                        {item.break_start_formatted || item.break_start ? formatTimeFromISO(item.break_start) || item.break_start : '--:--'}
                        {' - '}
                        {item.break_end_formatted || item.break_end ? formatTimeFromISO(item.break_end) || item.break_end : 'Ongoing'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.breakItemRight}>
                    <Text style={styles.breakItemDuration}>{calcBreakDuration(item.break_start, item.break_end)}</Text>
                    <Text style={styles.breakItemDurationLabel}>duration</Text>
                  </View>
                </View>
              )}
            />
          )}
        </Animated.View>
      </Modal>

      {/* ── Punch Success Popup ── */}
      {showPunchSuccess && (
        <Animated.View style={[styles.successOverlay, { opacity: popupAnim }]}>
          <Animated.View style={[styles.successBox, { transform: [{ scale: popupAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
            <Svg width={40} height={40} viewBox="0 0 24 24" fill="none">
              <Circle cx="12" cy="12" r="10" stroke="#2E9B6E" strokeWidth="2" fill="#D1FAE5" />
              <Path d="M8 12l3 3 5-5" stroke="#2E9B6E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <Text style={styles.successText}>{punchSuccessMsg}</Text>
          </Animated.View>
        </Animated.View>
      )}

      {/* ── Fetching Popup ── */}
      <Animated.View
        pointerEvents={showFetching ? 'auto' : 'none'}
        style={[styles.successOverlay, { opacity: fetchingAnim }]}
      >
        <Animated.View
          style={[
            styles.fetchingBox,
            {
              transform: [
                {
                  scale: fetchingAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.7, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <FetchingGif />
          <Text style={styles.fetchingText}>{fetchingMsg}</Text>
          <Text style={styles.fetchingSubText}>Fetching your exact location...</Text>
        </Animated.View>
      </Animated.View>

      {/* ── Custom Error Popup ── */}
      {showErrorPopup && (
        <Animated.View style={[styles.successOverlay, { opacity: errorPopupAnim }]}>
          <Animated.View style={[styles.successBox, { transform: [{ scale: errorPopupAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
            <Svg width={40} height={40} viewBox="0 0 24 24" fill="none">
              <Circle cx="12" cy="12" r="10" stroke="#D96060" strokeWidth="2" fill="#FEE2E2" />
              <Path d="M15 9l-6 6M9 9l6 6" stroke="#D96060" strokeWidth="2" strokeLinecap="round" />
            </Svg>
            <Text style={styles.errorTitle}>{errorTitle}</Text>
            <Text style={styles.errorMsg}>{errorMsg}</Text>
            <TouchableOpacity style={styles.errorDismissBtn} onPress={dismissErrorPopup} activeOpacity={0.8}>
              <Text style={styles.errorDismissText}>OK</Text>
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>
      )}

      {/* ── Today is a Holiday Popup ── */}
      {showHolidayPopup && (
        <Animated.View style={[styles.hpOverlay, { opacity: holidayPopupAnim }]}>
          <Animated.View
            style={[
              styles.hpSheet,
              {
                transform: [
                  {
                    translateY: holidayPopupAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [320, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.hpHandle} />
            <View style={styles.hpImageWrap}>
              <Image source={require('../../assets/dundumosi.png')} style={styles.hpImage} resizeMode="contain" />
            </View>
            <Text style={styles.hpTitle}>Today is a Holiday! 🎉</Text>
            <Text style={styles.hpMsg}>Enjoy your day off.{'\n'}We'll see you on the next working day!</Text>
            <TouchableOpacity style={styles.hpBtn} onPress={dismissHolidayPopup} activeOpacity={0.8}>
              <Text style={styles.hpBtnText}>Got it</Text>
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>
      )}

      {/* ── Celebration Particles ── */}
      {showCelebration && (
        <View style={styles.celebrationContainer} pointerEvents="none">
          {celebrationParticlesRef.current.map((vals, i) => {
            const [x, y, opacity, rotate, scale] = vals;
            const color = ['#FF9933', '#FFFFFF', '#138808', '#000080', '#FFD700'][i % 5];
            const size = 6 + (i % 8);
            return (
              <Animated.View
                key={i}
                style={[
                  styles.celebrationParticle,
                  {
                    backgroundColor: color,
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    opacity,
                    transform: [
                      { translateX: x },
                      { translateY: y },
                      { rotate: rotate.interpolate({ inputRange: [0, 10], outputRange: ['0deg', '720deg'] }) },
                      { scale },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>
      )}

      {/* ── Onam Flower Burst ── */}
      {onamBurst.length > 0 && (
        <View style={styles.celebrationContainer} pointerEvents="none">
          {onamBurst.map((p, i) => (
            <Animated.View
              key={i}
              style={[
                styles.onamBurstFlower,
                {
                  transform: [
                    {
                      translateX: p.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, p.targetX],
                      }),
                    },
                    {
                      translateY: p.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, p.targetY],
                      }),
                    },
                    {
                      rotate: p.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', `${p.spin}deg`],
                      }),
                    },
                    {
                      scale: p.progress.interpolate({
                        inputRange: [0, 0.35, 1],
                        outputRange: [0, 1.25, 0.9],
                      }),
                    },
                  ],
                  opacity: p.progress.interpolate({
                    inputRange: [0, 0.12, 0.7, 1],
                    outputRange: [0, 1, 1, 0],
                  }),
                },
              ]}
            >
              <View
                style={{
                  width: p.size * 2.2,
                  height: p.size * 2.2,
                  marginLeft: -p.size * 1.1,
                  marginTop: -p.size * 1.1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {[0, 72, 144, 216, 288].map((a) => (
                  <View
                    key={a}
                    style={{
                      position: 'absolute',
                      transform: [{ rotate: `${a}deg` }, { translateY: -p.size * 0.55 }],
                    }}
                  >
                    <View
                      style={{
                        width: p.size * 0.72,
                        height: p.size * 1.1,
                        borderRadius: p.size * 0.36,
                        marginLeft: -p.size * 0.36,
                        marginTop: -p.size * 0.55,
                        backgroundColor: p.color,
                      }}
                    />
                  </View>
                ))}
                <View
                  style={{
                    width: p.size * 0.62,
                    height: p.size * 0.62,
                    borderRadius: p.size * 0.31,
                    backgroundColor: '#FFD700',
                  }}
                />
              </View>
            </Animated.View>
          ))}
        </View>
      )}
      <LogoutConfirmModal
        visible={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={confirmLogout}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.offWhite },
  scroll: { flex: 1, backgroundColor: C.offWhite },
  scrollContent: { paddingTop: 4, paddingBottom: 16 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  brandLogoWrap: {
    width: 52, height: 52, borderRadius: 12,
    backgroundColor: C.white,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  brandLogo: { width: '100%', height: '100%' },
  companyName: {
    fontWeight: '800', color: C.charcoal, letterSpacing: -0.3,
    flexShrink: 1, maxWidth: width * 0.55,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoutBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: C.white,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },

  // ── Hero Banner (sliding) ──
  heroBannerWrap: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 16,
    width: width - 32,
    paddingVertical: 1,
    paddingLeft: 20,
    paddingRight: 12,
    overflow: 'hidden',
  },
  heroTrellisConBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    width: width - 32,
    height: 108,
    paddingLeft: 20,
    paddingRight: 12,
    overflow: 'hidden',
  },
  heroTrellisConContent: { flex: 1, justifyContent: 'center' },
  heroContent: { flex: 1 },
  heroGreeting: { fontSize: 16, fontWeight: '700', color: C.charcoal },
  heroSubtext: { fontSize: 13, color: C.midGray, marginTop: 4 },
  heroSubtextMeasure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0, marginTop: 0 },
  heroViewMoreText: { fontSize: 12, fontWeight: '700', color: C.blue, marginTop: 4 },
  heroGreetingLight: { fontSize: 13, fontWeight: '700', color: '#fff' },
  heroSubtextLight: { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 3 },
  heroKnowMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  heroKnowMoreText: { fontSize: 11, fontWeight: '700', color: '#312E81' },
  heroImage: { width: 106, height: 106, resizeMode: 'contain', marginBottom: 0 },
  bannerDots: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    marginTop: 6, gap: 6,
  },
  bannerDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: C.mist,
  },
  bannerDotActive: {
    backgroundColor: C.blue, width: 18, borderRadius: 3,
  },

  // ── Punch Actions ──
  punchRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  punchInCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    shadowColor: '#3E8F87',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  punchOutCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    shadowColor: '#D96060',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  punchCardIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  punchCardTextWrap: {},
  punchCardLabel: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.5, textTransform: 'uppercase' },
  punchCardTime: { fontSize: 14, fontWeight: '700', color: '#fff', marginTop: 2 },
  shiftCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: C.mist,
    borderRadius: 12,
    backgroundColor: C.white,
    overflow: 'hidden',
  },
  shiftCardGradient: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 104 },
  shiftCardContent: { minWidth: 0 },
  shiftCardLabel: { fontSize: 10, fontWeight: '700', color: C.softGray, letterSpacing: 0.65 },
  shiftCardDetails: { flexDirection: 'row', alignItems: 'center', marginTop: 6, minWidth: 0 },
  shiftCardDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  shiftCardName: { flexShrink: 1, fontSize: 14, fontWeight: '700', fontStyle: 'italic', color: C.charcoal },
  shiftCardTime: { fontSize: 12, fontWeight: '600', color: C.midGray, marginLeft: 7 },

  // ── My Attendance ──
  attendanceSection: {
    marginHorizontal: 16,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.charcoal },
  monthPicker: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  viewBreaksBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 2,
  },
  monthPickerText: { fontSize: 13, fontWeight: '600', color: C.midGray },

  // ── Date Picker ──
  dateScrollContent: { gap: 8, paddingBottom: 4 },
  dateItem: {
    minWidth: 46,
    backgroundColor: C.white,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  dateItemActive: {
    borderColor: C.blue,
    borderWidth: 1.5,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  dateItemWeekend: {},

  dateItemDay: { fontSize: 14, fontWeight: '700', color: C.charcoal },
  dateItemDayActive: { color: C.blue },
  dateItemDayWeekend: {},
  dateItemName: { fontSize: 9, fontWeight: '500', color: C.softGray, marginTop: 2, textTransform: 'uppercase' },
  dateItemNameActive: { color: C.blue, fontWeight: '700' },

  // ── Attendance Grid ──
  attendanceGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  attCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  attCardIconWrap: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
  },
  attCardLabel: { fontSize: 10, fontWeight: '500', color: C.midGray },
  attCardValue: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  attCardValueActive: { color: C.charcoal },
  attCardValueMuted: { color: '#D1D5DB' },
  attCardBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.white,
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 20,
    borderWidth: 1, borderColor: '#F1F5F9',
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  attCardBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  attCardBadgeText: { fontSize: 8, fontWeight: '700' },

  // ── Request Section ──
  requestSection: {
    marginHorizontal: 16,
    marginBottom: 20,
  },
  addRequestBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: C.blue,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  requestGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  requestCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  requestCardIcon: {
    width: 24, height: 24, borderRadius: 6,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 10,
  },
  requestCardCount: { fontSize: 18, fontWeight: '700', color: C.charcoal },
  requestCardLabel: { fontSize: 9, fontWeight: '500', color: C.softGray, marginTop: 2 },

  // ── Work Days Progress ──
  workDaysSection: {
    marginHorizontal: 16,
    marginBottom: 20,
  },
  yearPicker: {
    backgroundColor: C.white,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  yearPickerText: { fontSize: 10, fontWeight: '700', color: C.midGray },
  progressRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#f9fafe',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  progressItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  progressValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#000',
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  progressDot: { width: 6, height: 6, borderRadius: 3 },
  progressLabel: { fontSize: 9, fontWeight: '700', color: C.charcoal },

  // ── Upcoming Holidays ──
  holidaySection: {
    marginHorizontal: 16,
    marginBottom: 20,
  },
  holidayTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holidayCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  holidayCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.blue,
  },
  viewAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  viewAllPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.midGray,
  },
  holidayEmpty: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f9fafe',
    borderRadius: 16,
    paddingVertical: 32,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  holidayEmptyText: {
    fontSize: 13,
    color: C.softGray,
  },
  holidayScrollContent: {
    gap: 12,
    paddingLeft: 4,
    paddingRight: 16,
    paddingBottom: 4,
  },
  holidayCard: {
    width: width * 0.72,
    backgroundColor: '#EEF2FF',
    borderRadius: 16,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  holidayCardFirst: {
    backgroundColor: '#DEE4FF',
    borderColor: '#C7D2FE',
  },
  holidayCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  holidayDateBoxSm: {
    width: 40,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holidayDateDaySm: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 16,
  },
  holidayDateMonthSm: {
    fontSize: 8,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginTop: 0,
  },
  holidayBadgeSm: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  holidayBadgeSmText: {
    fontSize: 10,
    fontWeight: '700',
  },
  holidayCardName: {
    fontSize: 13,
    fontWeight: '700',
    color: C.charcoal,
    lineHeight: 16,
  },
  holidayCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  holidayCardDay: {
    fontSize: 11,
    color: C.midGray,
  },

  // ── Holiday Modal ──
  hmOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  hmOverlayTouch: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  hmSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: '75%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 20,
  },
  hmHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  hmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  hmHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hmIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hmCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hmDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 4,
  },
  hmTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.charcoal,
  },
  hmSubtitle: {
    fontSize: 12,
    color: C.midGray,
    marginTop: 1,
  },
  amSheet: {
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 20,
  },
  amHeaderText: {
    flex: 1,
  },
  amCloseBtn: {
    marginLeft: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amScroll: {
    flexShrink: 1,
  },
  amScrollContent: {
    paddingVertical: 16,
  },
  amText: {
    fontSize: 14,
    lineHeight: 22,
    color: C.charcoal,
  },
  hmEmpty: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  hmEmptyText: {
    fontSize: 14,
    color: C.softGray,
  },
  hmItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  hmDateBox: {
    width: 54,
    height: 58,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hmDateDay: {
    fontSize: 19,
    fontWeight: '800',
    color: '#fff',
    lineHeight: 20,
  },
  hmDateMonth: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.75)',
    textTransform: 'uppercase',
    marginTop: 1,
  },
  hmItemInfo: {
    flex: 1,
  },
  hmItemName: {
    fontSize: 15,
    fontWeight: '700',
    color: C.charcoal,
  },
  hmItemDay: {
    fontSize: 12,
    color: C.midGray,
    marginTop: 2,
  },
  hmBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  hmBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // ── Bottom Nav ──
  bottomNavWrap: {
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 8 : 10,
    paddingTop: 8,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 8,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
  navIconWrapActive: {
    width: 44, height: 36, borderRadius: 18,
    backgroundColor: '#EEF2FF',
    alignItems: 'center', justifyContent: 'center',
  },
  navIconPadding: { paddingVertical: 6 },
  navLabel: { fontSize: 10, fontWeight: '500', color: C.softGray },
  navLabelActive: { color: C.blue, fontWeight: '700' },

  // ── Success Popup ──
  successOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
    zIndex: 999,
  },
  successBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 28,
    paddingHorizontal: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 10,
  },
  successText: { fontSize: 16, fontWeight: '700', color: C.charcoal, textAlign: 'center' },
  fetchingBox: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 32,
    paddingHorizontal: 40,
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  fetchingText: { fontSize: 16, fontWeight: '700', color: C.charcoal, textAlign: 'center' },
  fetchingSubText: { fontSize: 12, color: C.softGray, textAlign: 'center', marginTop: -8 },
  errorTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal, textAlign: 'center', marginTop: 8 },
  errorMsg: { fontSize: 13, color: C.midGray, textAlign: 'center', marginTop: 4, lineHeight: 18 },
  errorDismissBtn: {
    marginTop: 16,
    backgroundColor: C.blue,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderRadius: 20,
  },
  errorDismissText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  hpOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    zIndex: 999,
  },
  hpSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingBottom: 34,
    paddingHorizontal: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 12,
  },
  hpHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
    marginBottom: 10,
  },
  hpImageWrap: {
    width: '100%',
    alignItems: 'center',
    marginTop: 6,
  },
  hpImage: {
    width: 240,
    height: 190,
  },
  hpTitle: { fontSize: 20, fontWeight: '800', color: C.charcoal, textAlign: 'center', marginTop: 6 },
  hpMsg: { fontSize: 14, color: C.midGray, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  hpBtn: {
    marginTop: 22,
    backgroundColor: C.blue,
    paddingHorizontal: 48,
    paddingVertical: 13,
    borderRadius: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  hpBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },

  // ── Break History Bottom Sheet ──
  bsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  bsSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: '60%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 20,
  },
  bsHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  bsTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal, marginBottom: 12 },
  bsContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 30 },
  bsPlaceholder: { fontSize: 14, color: C.softGray },
  breakItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  breakItemLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  breakItemDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.blue,
  },
  breakItemInfo: { flex: 1 },
  breakItemType: { fontSize: 14, fontWeight: '600', color: C.charcoal },
  breakItemTime: { fontSize: 12, color: C.midGray, marginTop: 2 },
  breakItemRight: { alignItems: 'flex-end' },
  breakItemDuration: { fontSize: 14, fontWeight: '700', color: C.charcoal },
  breakItemDurationLabel: { fontSize: 10, color: C.softGray, marginTop: 1 },


  // ── Custom Date Picker ──
  customDatePill: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 46,
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cdOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  cdOverlayTouch: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  cdCard: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },
  cdTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal, marginBottom: 12 },
  cdActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    width: '100%',
  },
  cdCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.mist,
    alignItems: 'center',
  },
  cdCancelText: { fontSize: 14, fontWeight: '600', color: C.midGray },
  cdDoneBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.blue,
    alignItems: 'center',
  },
  cdDoneText: { fontSize: 14, fontWeight: '600', color: '#fff' },

  // ── Punch Out Confirmation Modal ──
  coOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  coCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
  },
  coTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal, textAlign: 'center' },
  coDesc: { fontSize: 14, color: C.midGray, textAlign: 'center', marginTop: 6 },
  coActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    width: '100%',
  },
  coCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: C.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coCancelText: { fontSize: 14, fontWeight: '600', color: C.midGray },
  coConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: C.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coConfirmText: { fontSize: 14, fontWeight: '600', color: '#fff' },

  // ── Placeholder / Construction ──
  placeholderScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.offWhite,
  },
  constructionImage: {
    width: 400,
    height: 400,
    resizeMode: 'contain',
  },
  celebrationContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  celebrationParticle: {
    position: 'absolute',
    bottom: '40%',
  },
  onamBurstFlower: {
    position: 'absolute',
  },
});

export default HomeScreen;

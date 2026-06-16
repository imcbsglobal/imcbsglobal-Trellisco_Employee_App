import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  StatusBar,
  Animated,
  Dimensions,
  Platform,
  Modal,
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Auth, fetchWithAuth } from '../utils/auth';
import * as Notifications from 'expo-notifications';

// ── API Base & Helpers ────────────────────────────────────────
const BASE_URL = 'https://trellisco.in/api';

const formatDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// ── API Calls ─────────────────────────────────────────────────
const api = {
  submitLeave: async (payload: {
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
    duration_type?: string;
  }) => {
    const url = `${BASE_URL}/attendance/leave-requests/`;
    const body = JSON.stringify(payload);
    console.log('── LEAVE REQUEST ──');
    console.log('URL:', url);
    console.log('Body:', body);
    try {
      const res = await fetchWithAuth(url, { method: 'POST', body });
      if (!res) throw new Error('Session expired. Please log in again.');
      const data = await res.json().catch(() => ({}));
      console.log('Status:', res.status, 'Data:', JSON.stringify(data, null, 2));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.detail || data?.message || `Error ${res.status}`);
      return data;
    } catch (e: any) {
      console.log('LEAVE FETCH ERROR:', e.message);
      throw e;
    }
  },

  submitLate: async (payload: {
    date: string;
    expected_arrival_time: string;
    reason: string;
  }) => {
    const url = `${BASE_URL}/attendance/late-arrival-requests/`;
    const body = JSON.stringify(payload);
    console.log('── LATE REQUEST ──');
    console.log('URL:', url);
    console.log('Body:', body);
    try {
      const res = await fetchWithAuth(url, { method: 'POST', body });
      if (!res) throw new Error('Session expired. Please log in again.');
      const data = await res.json().catch(() => ({}));
      console.log('Status:', res.status, 'Data:', JSON.stringify(data, null, 2));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.detail || data?.message || `Error ${res.status}`);
      return data;
    } catch (e: any) {
      console.log('LATE FETCH ERROR:', e.message);
      throw e;
    }
  },

 submitEarly: async (payload: {
  date: string;
  expected_departure_time: string;
  reason: string;
}) => {
    const url = `${BASE_URL}/attendance/early-departure-requests/`;
    const body = JSON.stringify(payload);
    console.log('── EARLY REQUEST ──');
    console.log('URL:', url);
    console.log('Body:', body);
    try {
      const res = await fetchWithAuth(url, { method: 'POST', body });
      if (!res) throw new Error('Session expired. Please log in again.');
      const data = await res.json().catch(() => ({}));
      console.log('Status:', res.status, 'Data:', JSON.stringify(data, null, 2));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.date?.[0] || data?.expected_departure_time?.[0] || data?.detail || data?.message || `Error ${res.status}`);      return data;
    } catch (e: any) {
      console.log('EARLY FETCH ERROR:', e.message);
      throw e;
    }
  },

  submitWfh: async (payload: {
    date: string;
    reason: string;
  }) => {
    const url = `${BASE_URL}/attendance/wfh-requests/`;
    const body = JSON.stringify(payload);
    console.log('── WFH REQUEST ──');
    console.log('URL:', url);
    console.log('Body:', body);
    try {
      const res = await fetchWithAuth(url, { method: 'POST', body });
      if (!res) throw new Error('Session expired. Please log in again.');
      const data = await res.json().catch(() => ({}));
      console.log('Status:', res.status, 'Data:', JSON.stringify(data, null, 2));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.detail || data?.message || `Error ${res.status}`);
      return data;
    } catch (e: any) {
      console.log('WFH FETCH ERROR:', e.message);
      throw e;
    }
  },

  fetchRequests: async () => {
    const [leaveRes, lateRes, earlyRes, wfhRes] = await Promise.all([
      fetchWithAuth(`${BASE_URL}/attendance/leave-requests/`),
      fetchWithAuth(`${BASE_URL}/attendance/late-arrival-requests/`),
      fetchWithAuth(`${BASE_URL}/attendance/early-departure-requests/`),
      fetchWithAuth(`${BASE_URL}/attendance/wfh-requests/`),
    ]);

    const toJson = async (r: Response | null, label: string) => {
      console.log(`── FETCH ${label} ── status:`, r?.status);
      if (!r || !r.ok) { console.log(`${label} not ok, skipping`); return []; }
      const data = await r.json();
      console.log(`${label} raw:`, JSON.stringify(data).slice(0, 300));
      // Handles: plain array, { results: [] }, { attendance: [] }, { data: [] }
      if (Array.isArray(data)) return data;
      if (Array.isArray(data.results)) return data.results;
      if (Array.isArray(data.data)) return data.data;
      if (Array.isArray(data.attendance)) return data.attendance;
      if (data.attendance && typeof data.attendance === 'object') return [data.attendance];
      // Last resort: if it looks like a single object with an id, wrap it
      if (data.id) return [data];
      return [];
    };

    const [leaves, lates, earlies, wfhs] = await Promise.all([
      toJson(leaveRes, 'LEAVE'),
      toJson(lateRes,  'LATE'),
      toJson(earlyRes, 'EARLY'),
      toJson(wfhRes,   'WFH'),
    ]);

    console.log('Parsed counts — leaves:', leaves.length, 'lates:', lates.length, 'earlies:', earlies.length, 'wfhs:', wfhs.length);

    // Normalise all into a unified shape
    const normalise = (items: any[], type: string) =>
      items.map((item: any, i: number) => ({
        id:         item.id ?? `${type[0]}${i + 1}`,
        type,
        subtype:
          type === 'Leave'
            ? item.leave_type_display ?? item.leave_type ?? 'Leave'
            : type === 'Late'
            ? 'Late Arrival'
            : type === 'WFH'
            ? 'Work From Home'
            : 'Early Departure',
status:
  type === 'Late'
    ? capitalise(item.late_request_status ?? item.status ?? 'Pending')
    : type === 'Early'
    ? capitalise(item.early_departure_status ?? item.status ?? 'Pending')
    : capitalise(item.status ?? 'Pending'),        from:       item.start_date ?? item.date ?? '',
        to:         item.end_date   ?? item.date ?? '',
        days:       item.total_days ?? item.days_count ?? null,
       reason:
  type === 'Late'
    ? item.late_request_reason ?? item.reason ?? ''
    : item.reason ?? '',
appliedOn:  item.applied_on ?? item.created_at?.split('T')[0] ?? '',
approvedBy:
  type === 'Late'
    ? item.late_approved_by_name ?? null
    : item.reviewed_by_name ?? item.approved_by ?? null,
      }));

    return [
      ...normalise(leaves,  'Leave'),
      ...normalise(lates,   'Late'),
      ...normalise(earlies, 'Early'),
      ...normalise(wfhs,    'WFH'),
    ];
  },
};

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

const { width } = Dimensions.get('window');

// ── Brand Tokens ──────────────────────────────────────────────
const C = {
  black:     '#0F172A',
  charcoal:  '#1E293B',
  graphite:  '#334155',
  midGray:   '#64748B',
  softGray:  '#94A3B8',
  mist:      '#E2E8F0',
  offWhite:  '#F8FAFC',
  white:     '#FFFFFF',
  blue:      '#5D6ECC',
  blueLight: '#7B8ADB',
  blueBg:    '#EEF2FF',
  blueDark:  '#4B5BBF',
  green:     '#2E9B6E',
  greenBg:   '#D1FAE5',
  red:       '#D96060',
  redBg:     '#FEE2E2',
  orange:    '#D97A3A',
  orangeBg:  '#FFF7ED',
  rose:      '#D96067',
  indigo:    '#5D6ECC',
};

const LEAVE_TYPES: { label: string; value: string }[] = [
  { label: 'Annual Leave',    value: 'annual' },
  { label: 'Sick Leave',      value: 'sick' },
  { label: 'Casual Leave',    value: 'casual' },
  { label: 'Maternity Leave', value: 'maternity' },
  { label: 'Paternity Leave', value: 'paternity' },
  { label: 'Unpaid Leave',    value: 'unpaid' },
];

// ── SVG Icons ─────────────────────────────────────────────────
const LeaveIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M8 14h4M8 18h6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LateIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
    <Path d="M12 7v5l3.5 3.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M16.5 2.5L19 5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const EarlyIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
    <Path d="M12 7v5l-3.5 3.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M7.5 2.5L5 5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ListIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 6h13M8 12h13M8 18h13" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Circle cx="3.5" cy="6" r="1" fill={color} />
    <Circle cx="3.5" cy="12" r="1" fill={color} />
    <Circle cx="3.5" cy="18" r="1" fill={color} />
  </Svg>
);

const WfhIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M9 21V12h6v9" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const SalaryIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z" stroke={color} strokeWidth="1.8" />
    <Path d="M14.5 9.5c-.5-.8-1.4-1.3-2.5-1.3s-2 .5-2.5 1.3c-.5.8-.5 1.7 0 2.5s1.4 1.3 2.5 1.3 2 .5 2.5 1.3.5 1.7 0 2.5-1.4 1.3-2.5 1.3-2-.5-2.5-1.3" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M12 7v1M12 16v1" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const CalendarIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ChevronDown = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 9l6 6 6-6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CheckIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M20 6L9 17l-5-5" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CloseIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M18 6L6 18M6 6l12 12" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

const FilterIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 6h16M7 12h10M10 18h4" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

// ── Status helpers ─────────────────────────────────────────────
const statusStyle = (status: string) => {
  if (status === 'Approved') return { color: C.blue,  bg: C.blueBg };
  if (status === 'Rejected') return { color: C.midGray, bg: C.offWhite };
  return                       { color: C.charcoal, bg: '#F0F0F0' };
};

const typeStyle = (_type: string) => {
  return { color: C.blue, bg: C.blueBg };
};

// ── Reusable form field ───────────────────────────────────────
const FormField = ({
  label, children,
}: { label: string; children: React.ReactNode }) => (
  <View style={styles.formField}>
    <Text style={styles.formLabel}>{label}</Text>
    {children}
  </View>
);

// ── Leave Type Picker Modal ───────────────────────────────────
const LeaveTypePicker = ({
  visible, selected, onSelect, onClose,
}: {
  visible: boolean;
  selected: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose}>
      <View style={styles.pickerSheet}>
        <View style={styles.pickerHandle} />
        <Text style={styles.pickerTitle}>Select Leave Type</Text>
        {LEAVE_TYPES.map(lt => (
          <TouchableOpacity
            key={lt.value}
            style={styles.pickerRow}
            onPress={() => { onSelect(lt.value); onClose(); }}
            activeOpacity={0.7}
          >
            <Text style={[styles.pickerRowText, selected === lt.value && { color: C.blue, fontWeight: '700' }]}>
              {lt.label}
            </Text>
            {selected === lt.value && <CheckIcon color={C.blue} />}
          </TouchableOpacity>
        ))}
      </View>
    </TouchableOpacity>
  </Modal>
);

// ── Request Detail Modal ──────────────────────────────────────
const RequestDetailModal = ({
  item, visible, onClose,
}: {
  item: any | null;
  visible: boolean;
  onClose: () => void;
}) => {
  if (!item) return null;
  const s = statusStyle(item.status);
  const t = typeStyle(item.type);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.detailSheet}>
          <View style={styles.pickerHandle} />

          {/* Header */}
          <View style={styles.detailHeader}>
            <View>
              <View style={[styles.typePill, { backgroundColor: t.bg }]}>
                <Text style={[styles.typePillText, { color: t.color }]}>{item.type.toUpperCase()}</Text>
              </View>
              <Text style={styles.detailSubtype}>{item.subtype}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <CloseIcon color={C.midGray} />
            </TouchableOpacity>
          </View>

          <View style={[styles.statusBanner, { backgroundColor: s.bg }]}>
            <Text style={[styles.statusBannerText, { color: s.color }]}>
              {item.status === 'Pending' ? '⏳ Pending Approval' : item.status === 'Approved' ? '✓ Approved' : '✕ Rejected'}
            </Text>
          </View>

          {/* Detail rows */}
          {[
            ['Request ID',   item.id],
            ['Applied On',   item.appliedOn],
            ['Date',         item.from === item.to ? item.from : `${item.from} → ${item.to}`],
            ...(item.days ? [['Duration', `${item.days} day${item.days > 1 ? 's' : ''}`]] : []),
            ['Approved By',  item.approvedBy ?? 'Awaiting'],
          ].map(([k, v], index) => (
            <View key={`${k}-${index}`} style={styles.detailRow}>
              <Text style={styles.detailKey}>{k}</Text>
              <Text style={styles.detailVal}>{v}</Text>
            </View>
          ))}

          <View style={styles.detailReasonBox}>
            <Text style={styles.detailReasonLabel}>REASON</Text>
            <Text style={styles.detailReasonText}>{item.reason}</Text>
          </View>

          <TouchableOpacity style={styles.closeFullBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.closeFullBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const DAYS_OF_WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const DatePickerField = ({ value, onChange }: { value: Date | null; onChange: (date: Date) => void }) => {
  const [show, setShow] = useState(false);
  const today = new Date();
  const [viewYear, setViewYear]   = useState((value ?? today).getFullYear());
  const [viewMonth, setViewMonth] = useState((value ?? today).getMonth());

  const display = value
    ? value.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\//g, '-')
    : 'DD-MM-YY';

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const selectDay = (day: number) => {
    onChange(new Date(viewYear, viewMonth, day));
    setShow(false);
  };

  const isSelected = (day: number) =>
    value &&
    value.getFullYear() === viewYear &&
    value.getMonth() === viewMonth &&
    value.getDate() === day;

  const isToday = (day: number) =>
    today.getFullYear() === viewYear &&
    today.getMonth() === viewMonth &&
    today.getDate() === day;

  return (
    <>
      <TouchableOpacity style={styles.inputBox} onPress={() => setShow(true)} activeOpacity={0.8}>
        <CalendarIcon color={C.softGray} />
        <Text style={[styles.inputText, { color: value ? C.black : C.softGray, fontSize: 12 }]}>
          {display}
        </Text>
      </TouchableOpacity>

      <Modal visible={show} transparent animationType="fade" onRequestClose={() => setShow(false)}>
        <TouchableOpacity
          style={dpStyles.overlay}
          activeOpacity={1}
          onPress={() => setShow(false)}
        >
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={dpStyles.card}>
              {/* Month / Year header */}
              <View style={dpStyles.monthHeader}>
                <TouchableOpacity onPress={prevMonth} style={dpStyles.navBtn} activeOpacity={0.7}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                    <Path d="M15 18l-6-6 6-6" stroke={C.midGray} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </TouchableOpacity>
                <Text style={dpStyles.monthTitle}>
                  {MONTHS[viewMonth]} {viewYear}
                </Text>
                <TouchableOpacity onPress={nextMonth} style={dpStyles.navBtn} activeOpacity={0.7}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                    <Path d="M9 18l6-6-6-6" stroke={C.midGray} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </TouchableOpacity>
              </View>

              {/* Day-of-week labels */}
              <View style={dpStyles.weekRow}>
                {DAYS_OF_WEEK.map(d => (
                  <Text key={d} style={dpStyles.weekLabel}>{d}</Text>
                ))}
              </View>

              {/* Calendar grid */}
              <View style={dpStyles.grid}>
                {cells.map((day, idx) => {
                  const selected = day !== null && isSelected(day);
                  const todayCell = day !== null && isToday(day);
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={dpStyles.cell}
                      onPress={() => day !== null && selectDay(day)}
                      activeOpacity={day !== null ? 0.6 : 1}
                      disabled={day === null}
                    >
                      {day !== null && (
                        <View style={[
                          dpStyles.dayCircle,
                          selected && dpStyles.dayCircleSelected,
                          todayCell && !selected && dpStyles.dayCircleToday,
                        ]}>
                          <Text style={[
                            dpStyles.dayText,
                            selected && dpStyles.dayTextSelected,
                            todayCell && !selected && dpStyles.dayTextToday,
                          ]}>
                            {day}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Footer */}
              <View style={dpStyles.footer}>
                <TouchableOpacity
                  style={dpStyles.resetBtn}
                  onPress={() => { onChange(new Date()); setShow(false); }}
                  activeOpacity={0.8}
                >
                  <Text style={dpStyles.resetBtnText}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={dpStyles.doneBtn}
                  onPress={() => setShow(false)}
                  activeOpacity={0.85}
                >
                  <Text style={dpStyles.doneBtnText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
};

// ── Time Picker Field ─────────────────────────────────────────
const formatTimeDisplay = (hour: number, minute: string, ampm: 'AM' | 'PM'): string => {
  let h = hour;
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${minute}`;
};

const formatTimeForDisplay = (value: string): string => {
  const match = value?.match(/^(\d{2}):(\d{2})$/);
  if (!match) return value || 'HH:MM';
  const h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${m} ${ampm}`;
};

const parseTimeDisplay = (value: string): { hour: number; minute: string; ampm: 'AM' | 'PM' } => {
  const match12 = value?.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) return { hour: parseInt(match12[1], 10), minute: match12[2], ampm: match12[3].toUpperCase() as 'AM' | 'PM' };
  const match24 = value?.match(/^(\d{2}):(\d{2})$/);
  if (match24) {
    const h = parseInt(match24[1], 10);
    return { hour: h % 12 || 12, minute: match24[2], ampm: h >= 12 ? 'PM' : 'AM' };
  }
  return { hour: 9, minute: '00', ampm: 'AM' };
};

const TimePickerField = ({ value, onChange }: { value: string; onChange: (time: string) => void }) => {
  const [show, setShow] = useState(false);
  const parsed = parseTimeDisplay(value);
  const pickerDate = useMemo(() => {
    const d = new Date();
    let h = parsed.hour;
    if (parsed.ampm === 'PM' && h !== 12) h += 12;
    if (parsed.ampm === 'AM' && h === 12) h = 0;
    d.setHours(h, parseInt(parsed.minute), 0, 0);
    return d;
  }, [value]);

  const handleChange = (_e: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS === 'android') setShow(false);
    if (!d) return;
    const h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    onChange(formatTimeDisplay(hour12, m, ampm));
  };

  const display = value ? formatTimeForDisplay(value) : 'HH:MM AM';

  return (
    <>
      <TouchableOpacity style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'center' }} onPress={() => setShow(true)} activeOpacity={0.8}>
        <Text style={{ fontSize: 12, color: value ? C.black : C.softGray }}>
          {display}
        </Text>
      </TouchableOpacity>

      {Platform.OS === 'ios' ? (
        <Modal visible={show} transparent animationType="fade" onRequestClose={() => setShow(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
            <View style={tpStyles.card}>
              <View style={tpStyles.headerRow}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Circle cx="12" cy="12" r="9" stroke={C.blue} strokeWidth="1.8" />
                  <Path d="M12 7v5l3.5 3.5" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
                </Svg>
                <Text style={tpStyles.title}>Select Time</Text>
                <TouchableOpacity onPress={() => setShow(false)} style={tpStyles.closeBtn}>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path d="M18 6L6 18M6 6l12 12" stroke={C.midGray} strokeWidth="2.5" strokeLinecap="round" />
                  </Svg>
                </TouchableOpacity>
              </View>
              <View style={tpStyles.divider} />
              <View style={{ alignItems: 'center', paddingVertical: 4 }}>
                <DateTimePicker
                  value={pickerDate}
                  mode="time"
                  display="spinner"
                  onChange={handleChange}
                />
              </View>
              <View style={tpStyles.divider} />
              <TouchableOpacity style={tpStyles.doneBtn} onPress={() => setShow(false)} activeOpacity={0.85}>
                <Text style={tpStyles.doneBtnText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      ) : (
        show && (
          <DateTimePicker
            value={pickerDate}
            mode="time"
            display="spinner"
            onChange={handleChange}
            is24Hour={false}
          />
        )
      )}
    </>
  );
};

const tpStyles = StyleSheet.create({
  card: {
    backgroundColor: C.white,
    borderRadius: 28,
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 24,
    width: width * 0.78,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 36,
    elevation: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  doneBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  doneBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: C.white,
    letterSpacing: 0.5,
  },
});

// ── Leave Request Form ────────────────────────────────────────
const LeaveForm = ({ onSubmit }: { onSubmit: () => void }) => {
  const [leaveType, setLeaveType]   = useState('annual');
  const [fromDate, setFromDate]     = useState<Date | null>(null);
  const [toDate, setToDate]         = useState<Date | null>(null);
  const [isHalfDay, setIsHalfDay]   = useState(false);
  const [reason, setReason]         = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!fromDate || !toDate) { setError('Please select from and to dates.'); return; }
    if (!reason.trim())       { setError('Please enter a reason.'); return; }
    setError(null);
    setLoading(true);
    try {
      await api.submitLeave({
        leave_type: leaveType,
        start_date: formatDate(fromDate),
        end_date:   formatDate(toDate),
        reason:     reason.trim(),
        duration_type: isHalfDay ? 'half_day' : 'full_day',
      });
      setSubmitted(true);
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Leave Request Submitted',
          body: 'Your leave request has been sent for approval.',
        },
        trigger: null,
      });
      setTimeout(() => { setSubmitted(false); onSubmit(); }, 1400);
    } catch (e: any) {
      setError(e.message ?? 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <View style={styles.successBox}>
        <View style={[styles.successIcon, { backgroundColor: C.blue }]}>
          <CheckIcon color={C.white} size={22} />
        </View>
        <Text style={styles.successTitle}>Request Submitted</Text>
        <Text style={styles.successSub}>Your leave request has been sent for approval.</Text>
      </View>
    );
  }

  return (
    <View>
      <LeaveTypePicker
        visible={pickerOpen}
        selected={leaveType}
        onSelect={setLeaveType}
        onClose={() => setPickerOpen(false)}
      />

      <FormField label="LEAVE TYPE">
        <TouchableOpacity
          style={styles.selectBox}
          onPress={() => setPickerOpen(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.selectBoxText}>
            {LEAVE_TYPES.find(lt => lt.value === leaveType)?.label ?? leaveType}
          </Text>
          <ChevronDown color={C.midGray} />
        </TouchableOpacity>
      </FormField>

      <View style={styles.dateRow}>
        <View style={{ flex: 1 }}>
          <FormField label="FROM DATE">
            <DatePickerField value={fromDate} onChange={setFromDate} />
          </FormField>
        </View>
        <View style={styles.dateSep} />
        <View style={{ flex: 1 }}>
          <FormField label="TO DATE">
            <DatePickerField value={toDate} onChange={setToDate} />
          </FormField>
        </View>
      </View>

      <FormField label="DAY TYPE">
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, !isHalfDay && styles.toggleBtnActive]}
            onPress={() => setIsHalfDay(false)}
            activeOpacity={0.8}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Circle cx="12" cy="12" r="9" stroke={!isHalfDay ? C.white : C.softGray} strokeWidth="1.8" />
              <Path d="M12 3v9l5 5" stroke={!isHalfDay ? C.white : C.softGray} strokeWidth="1.8" strokeLinecap="round" />
            </Svg>
            <Text style={[styles.toggleText, !isHalfDay && styles.toggleTextActive]}>Full Day</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, isHalfDay && styles.toggleBtnActive]}
            onPress={() => setIsHalfDay(true)}
            activeOpacity={0.8}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Circle cx="12" cy="12" r="9" stroke={isHalfDay ? C.white : C.softGray} strokeWidth="1.8" />
              <Path d="M12 12l5-5" stroke={isHalfDay ? C.white : C.softGray} strokeWidth="1.8" strokeLinecap="round" />
            </Svg>
            <Text style={[styles.toggleText, isHalfDay && styles.toggleTextActive]}>Half Day</Text>
          </TouchableOpacity>
        </View>
      </FormField>

      <FormField label="REASON">
        <TextInput
          style={styles.textArea}
          placeholder="Briefly describe the reason for your leave..."
          placeholderTextColor={C.softGray}
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
      </FormField>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <TouchableOpacity
        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color={C.white} size="small" />
          : <><LeaveIcon color={C.white} size={18} /><Text style={styles.submitBtnText}>Submit Leave Request</Text></>
        }
      </TouchableOpacity>
    </View>
  );
};

// ── Late Arrival Form ─────────────────────────────────────────
const LateForm = ({ onSubmit }: { onSubmit: () => void }) => {
  const [date, setDate]           = useState<Date | null>(null);
  const [arrivalTime, setArrival] = useState('');
  const [reason, setReason]       = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!date)              { setError('Please select a date.'); return; }
    if (!arrivalTime.trim()){ setError('Please enter your actual arrival time.'); return; }
    if (!reason.trim())     { setError('Please enter a reason.'); return; }
    setError(null);
    setLoading(true);
    try {
      await api.submitLate({
        date:         formatDate(date),
        expected_arrival_time: arrivalTime.trim(),
        reason:       reason.trim(),
      });
      setSubmitted(true);
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Late Arrival Request Submitted',
          body: 'Your late arrival request has been sent for approval.',
        },
        trigger: null,
      });
      setTimeout(() => { setSubmitted(false); onSubmit(); }, 1400);
    } catch (e: any) {
      setError(e.message ?? 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <View style={styles.successBox}>
        <View style={[styles.successIcon, { backgroundColor: C.blue }]}>
          <CheckIcon color={C.white} size={22} />
        </View>
        <Text style={styles.successTitle}>Request Submitted</Text>
        <Text style={styles.successSub}>Your late arrival request has been sent for approval.</Text>
      </View>
    );
  }

  return (
    <View>
      <FormField label="DATE">
        <DatePickerField value={date} onChange={setDate} />
      </FormField>

      <FormField label="ACTUAL ARRIVAL TIME">
        <View style={styles.inputBox}>
          <LateIcon color={C.softGray} size={16} />
          <TimePickerField value={arrivalTime} onChange={setArrival} />
        </View>
      </FormField>

      <FormField label="REASON FOR LATE ARRIVAL">
        <TextInput
          style={styles.textArea}
          placeholder="Briefly explain why you arrived late..."
          placeholderTextColor={C.softGray}
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
      </FormField>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <TouchableOpacity
        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color={C.white} size="small" />
          : <><LateIcon color={C.white} size={18} /><Text style={styles.submitBtnText}>Submit Late Request</Text></>
        }
      </TouchableOpacity>
    </View>
  );
};

// ── Early Departure Form ──────────────────────────────────────
const EarlyForm = ({ onSubmit }: { onSubmit: () => void }) => {
  const [date, setDate]             = useState<Date | null>(null);
  const [departTime, setDepartTime] = useState('');
  const [reason, setReason]         = useState('');
  const [submitted, setSubmitted]   = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!date)               { setError('Please select a date.'); return; }
    if (!departTime.trim())  { setError('Please enter your planned departure time.'); return; }
    if (!reason.trim())      { setError('Please enter a reason.'); return; }
    setError(null);
    setLoading(true);
    try {
      await api.submitEarly({
        date:                    formatDate(date),
        expected_departure_time: departTime.trim(),
        reason:                  reason.trim(),
      });
      setSubmitted(true);
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Early Departure Request Submitted',
          body: 'Your early departure request has been sent for approval.',
        },
        trigger: null,
      });
      setTimeout(() => { setSubmitted(false); onSubmit(); }, 1400);
    } catch (e: any) {
      setError(e.message ?? 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <View style={styles.successBox}>
        <View style={[styles.successIcon, { backgroundColor: C.blue }]}>
          <CheckIcon color={C.white} size={22} />
        </View>
        <Text style={styles.successTitle}>Request Submitted</Text>
        <Text style={styles.successSub}>Your early departure request has been sent for approval.</Text>
      </View>
    );
  }

  return (
    <View>
      <FormField label="DATE">
        <DatePickerField value={date} onChange={setDate} />
      </FormField>

      <FormField label="PLANNED DEPARTURE TIME">
        <View style={styles.inputBox}>
          <EarlyIcon color={C.softGray} size={16} />
          <TimePickerField value={departTime} onChange={setDepartTime} />
        </View>
      </FormField>

      <FormField label="REASON FOR EARLY DEPARTURE">
        <TextInput
          style={styles.textArea}
          placeholder="Briefly explain why you need to leave early..."
          placeholderTextColor={C.softGray}
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
      </FormField>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <TouchableOpacity
        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color={C.white} size="small" />
          : <><EarlyIcon color={C.white} size={18} /><Text style={styles.submitBtnText}>Submit Early Departure</Text></>
        }
      </TouchableOpacity>
    </View>
  );
};

// ── WFH Form ───────────────────────────────────────────────────
const WfhForm = ({ onSubmit }: { onSubmit: () => void }) => {
  const [date, setDate]             = useState<Date | null>(null);
  const [reason, setReason]         = useState('');
  const [submitted, setSubmitted]   = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!date)               { setError('Please select a date.'); return; }
    if (!reason.trim())      { setError('Please enter a reason.'); return; }
    setError(null);
    setLoading(true);
    try {
      await api.submitWfh({
        date:   formatDate(date),
        reason: reason.trim(),
      });
      setSubmitted(true);
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Work From Home Request Submitted',
          body: 'Your work from home request has been sent for approval.',
        },
        trigger: null,
      });
      setTimeout(() => { setSubmitted(false); onSubmit(); }, 1400);
    } catch (e: any) {
      setError(e.message ?? 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <View style={styles.successBox}>
        <View style={[styles.successIcon, { backgroundColor: C.blue }]}>
          <CheckIcon color={C.white} size={22} />
        </View>
        <Text style={styles.successTitle}>Request Submitted</Text>
        <Text style={styles.successSub}>Your work from home request has been sent for approval.</Text>
      </View>
    );
  }

  return (
    <View>
      <FormField label="DATE">
        <DatePickerField value={date} onChange={setDate} />
      </FormField>

      <FormField label="REASON FOR WFH">
        <TextInput
          style={styles.textArea}
          placeholder="Briefly explain why you need to work from home..."
          placeholderTextColor={C.softGray}
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
      </FormField>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <TouchableOpacity
        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color={C.white} size="small" />
          : <><WfhIcon color={C.white} size={18} /><Text style={styles.submitBtnText}>Submit WFH Request</Text></>
        }
      </TouchableOpacity>
    </View>
  );
};

// ── All Requests List ─────────────────────────────────────────
const AllRequestsList = ({ requests, setRequests }: { requests: any[]; setRequests: (r: any[]) => void }) => {
  const [filter, setFilter]             = useState<'All' | 'Leave' | 'Late/Early' | 'WFH'>('All');
  const [selected, setSelected]         = useState<any | null>(null);
  const [detailVisible, setDetail]      = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [fetchError, setFetchError]     = useState<string | null>(null);
  const [showFilter, setShowFilter]     = useState(false);

  const loadRequests = useCallback(async () => {
    setFetchLoading(true);
    setFetchError(null);
    try {
      const data = await api.fetchRequests();
      setRequests(data);
    } catch (e: any) {
      setFetchError(e.message ?? 'Failed to load requests.');
    } finally {
      setFetchLoading(false);
    }
  }, []);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const filtered = filter === 'All'
    ? requests
    : filter === 'Late/Early'
    ? requests.filter(r => r.type === 'Late' || r.type === 'Early')
    : requests.filter(r => r.type === filter);

  const counts = {
    All:        requests.length,
    Leave:      requests.filter(r => r.type === 'Leave').length,
    'Late/Early': requests.filter(r => r.type === 'Late' || r.type === 'Early').length,
    WFH:        requests.filter(r => r.type === 'WFH').length,
  };

  const FILTERS: Array<'All' | 'Leave' | 'Late/Early' | 'WFH'> = ['All', 'Leave', 'Late/Early', 'WFH'];

  return (
    <View>
      <RequestDetailModal
        item={selected}
        visible={detailVisible}
        onClose={() => setDetail(false)}
      />

      {fetchLoading && (
        <View style={{ alignItems: 'center', paddingVertical: 40 }}>
          <ActivityIndicator color={C.blue} size="large" />
          <Text style={{ color: C.midGray, marginTop: 12, fontSize: 13 }}>Loading requests…</Text>
        </View>
      )}
      {!fetchLoading && fetchError && (
        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
           <Text style={{ color: C.midGray, fontSize: 14, marginBottom: 12 }}>{fetchError}</Text>
          <TouchableOpacity
            style={{ backgroundColor: C.blue, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}
            onPress={loadRequests}
          >
            <Text style={{ color: C.white, fontWeight: '700', fontSize: 13 }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      {!fetchLoading && !fetchError && (
        <>
          {/* Summary stats */}
          <View style={styles.statsRow}>
            {[
              { label: 'Total',    value: requests.length,                                      color: C.charcoal },
              { label: 'Approved', value: requests.filter(r => r.status === 'Approved').length, color: C.blue     },
              { label: 'Pending',  value: requests.filter(r => r.status === 'Pending').length,  color: C.midGray  },
              { label: 'Rejected', value: requests.filter(r => r.status === 'Rejected').length, color: C.softGray },
            ].map(s => (
              <View key={s.label} style={styles.statCard}>
                <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Header with filter icon */}
          <View style={styles.listHeader}>
            <Text style={styles.listHeaderTitle}>My Requests</Text>
            <TouchableOpacity
              style={styles.filterIconBtn}
              onPress={() => setShowFilter(!showFilter)}
              activeOpacity={0.7}
            >
              <FilterIcon color={C.blue} size={16} />
              <Text style={styles.filterLabel}>Filter</Text>
            </TouchableOpacity>
          </View>

          {/* Filter dropdown */}
          {showFilter && (
            <View style={styles.filterDropdown}>
              {FILTERS.map(f => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterDropdownItem, filter === f && styles.filterDropdownItemActive]}
                  onPress={() => { setFilter(f); setShowFilter(false); }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.filterDropdownText, filter === f && styles.filterDropdownTextActive]}>
                    {f} ({counts[f]})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Empty state */}
          {requests.length === 0 && (
            <Text style={{ color: C.midGray, textAlign: 'center', paddingVertical: 30, fontSize: 13 }}>
              No requests found.
            </Text>
          )}

          {/* Request cards */}
          {filtered.map((req, idx) => {
            const s = statusStyle(req.status);
            const t = typeStyle(req.type);
            return (
              <TouchableOpacity
                key={`${req.type}-${req.id}`}
                style={[styles.reqCard, idx !== filtered.length - 1 && { marginBottom: 10 }]}
                onPress={() => { setSelected(req); setDetail(true); }}
                activeOpacity={0.85}
              >
                <View style={styles.reqContent}>
                  <View style={styles.reqTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.typePill, { backgroundColor: t.bg }]}>
                        <Text style={[styles.typePillText, { color: t.color }]}>{req.type.toUpperCase()}</Text>
                      </View>
                      <Text style={styles.reqId}>#{req.id}</Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: s.bg }]}>
                      <Text style={[styles.statusPillText, { color: s.color }]}>{req.status}</Text>
                    </View>
                  </View>
                  <Text style={styles.reqSubtype}>{req.subtype}</Text>
                  <Text style={styles.reqReason} numberOfLines={1}>{req.reason}</Text>
                  <View style={styles.reqMeta}>
                    <View style={styles.reqMetaItem}>
                      <CalendarIcon color={C.softGray} size={12} />
                      <Text style={styles.reqMetaText}>
                        {req.from === req.to ? req.from : `${req.from} – ${req.to}`}
                        {req.days ? ` · ${req.days}d` : ''}
                      </Text>
                    </View>
                    <Text style={styles.reqApplied}>Applied {req.appliedOn}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </>
      )}
    </View>
  );
};

// ── Salary Advance Section ────────────────────────────────────
const SalaryAdvanceSection = ({ hideHeader, onSubmit: onSubmitted }: { hideHeader?: boolean; onSubmit?: () => void }) => {
  const [expanded, setExpanded] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!amount.trim() || isNaN(Number(amount)) || Number(amount) <= 0) {
      setError('Please enter a valid amount.');
      return;
    }
    if (!reason.trim()) { setError('Please enter a reason.'); return; }
    setError(null);
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${BASE_URL}/attendance/salary-advance-requests/`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amount), reason: reason.trim() }),
      });
      if (!res) throw new Error('Session expired. Please log in again.');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.detail || data?.message || `Error ${res.status}`);
      setSubmitted(true);
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Salary Advance Request Submitted',
          body: 'Your salary advance request has been sent for approval.',
        },
        trigger: null,
      });
      setTimeout(() => {
        setSubmitted(false);
        setExpanded(false);
        setAmount('');
        setReason('');
        onSubmitted?.();
      }, 1400);
    } catch (e: any) {
      setError(e.message ?? 'Submission failed.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <View style={hideHeader ? undefined : styles.salaryCard}>
        {hideHeader ? (
          <View style={styles.successBox}>
            <View style={[styles.successIcon, { backgroundColor: C.green }]}>
              <CheckIcon color={C.white} size={22} />
            </View>
            <Text style={styles.successTitle}>Request Submitted</Text>
            <Text style={styles.successSub}>Your salary advance request has been sent for approval.</Text>
          </View>
        ) : (
          <View style={styles.salarySuccess}>
            <View style={[styles.salaryIconWrap, { backgroundColor: C.green }]}>
              <CheckIcon color={C.white} size={20} />
            </View>
            <Text style={styles.salarySuccessTitle}>Request Submitted</Text>
            <Text style={styles.salarySuccessSub}>Your salary advance request has been sent for approval.</Text>
          </View>
        )}
      </View>
    );
  }

  const formContent = (
    <>
      <View style={styles.formField}>
        <Text style={styles.formLabel}>AMOUNT (₹)</Text>
        <View style={styles.inputBox}>
          <TextInput
            style={styles.inputText}
            placeholder="Enter amount"
            placeholderTextColor={C.softGray}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
          />
        </View>
      </View>

      <View style={styles.formField}>
        <Text style={styles.formLabel}>REASON</Text>
        <TextInput
          style={styles.textArea}
          placeholder="Why do you need a salary advance?"
          placeholderTextColor={C.softGray}
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color={C.white} size="small" />
          : <Text style={styles.submitBtnText}>Submit Salary Advance Request</Text>
        }
      </TouchableOpacity>
    </>
  );

  if (hideHeader) return formContent;

  return (
    <View style={styles.salaryCard}>
      <TouchableOpacity style={styles.salaryHeader} onPress={() => setExpanded(!expanded)} activeOpacity={0.8}>
        <View style={styles.salaryHeaderLeft}>
          <View style={[styles.salaryIconWrap, { backgroundColor: C.blueBg }]}>
            <SalaryIcon color={C.blue} size={20} />
          </View>
          <View>
            <Text style={styles.salaryTitle}>Salary Advance</Text>
            <Text style={styles.salarySub}>Request an advance on your salary</Text>
          </View>
        </View>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
          <Path d="M6 9l6 6 6-6" stroke={C.midGray} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.salaryForm}>
          {formContent}
        </View>
      )}
    </View>
  );
};

// ── Main Request Screen ───────────────────────────────────────
type Tab = 'leave' | 'late' | 'early' | 'all' | 'wfh' | 'salary';

const TABS: Array<{ key: Tab; label: string; Icon: any; accent: string }> = [
  { key: 'all',   label: 'All',    Icon: ListIcon,  accent: C.blue  },
  { key: 'leave', label: 'Leave',  Icon: LeaveIcon, accent: C.blue  },
  { key: 'late',  label: 'Late',   Icon: LateIcon,  accent: C.blue  },
  { key: 'early', label: 'Early',  Icon: EarlyIcon, accent: C.blue  },
  { key: 'wfh',   label: 'WFH',    Icon: WfhIcon,   accent: C.blue  },
  { key: 'salary', label: 'Salary', Icon: SalaryIcon, accent: C.blue },
];
// ── Attendance Calendar Modal ─────────────────────────────────
const ATT_COLORS: Record<string, string> = {
  present:   '#2563EB',
  half:      '#93C5FD',
  late:      '#6B7280',
  on_leave:  '#1E3A5F',
  absent:    '#D1D5DB',
  weekend:   '#F3F4F6',
  not_marked: 'transparent',
};

const ATT_LEGEND = [
  { label: 'Present',    color: '#2563EB' },
  { label: 'Half Day',   color: '#93C5FD' },
  { label: 'Late',       color: '#6B7280' },
  { label: 'On Leave',   color: '#1E3A5F' },
  { label: 'Absent',     color: '#D1D5DB' },
  { label: 'Weekend',    color: '#F3F4F6' },
];

const WEEK_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const CAL_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Mock attendance data — replace with real API data as needed
const fetchMonthlyAttendance = async (year: number, month: number): Promise<Record<number, string>> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/?year=${year}&month=${month + 1}`);
    if (!res || !res.ok) return {};
    const data = await res.json();
    const days: Record<number, string> = {};
    const list: any[] = Array.isArray(data) ? data : (data.results ?? data.attendance ?? []);
    list.forEach((item: any) => {
      if (!item.date) return;
      const d = new Date(item.date).getDate();
      if (item.status === 'present' || item.is_present) days[d] = 'present';
      else if (item.status === 'half_day' || item.is_half_day) days[d] = 'half';
      else if (item.status === 'late') days[d] = 'late';
      else if (item.status === 'on_leave' || item.is_on_leave) days[d] = 'on_leave';
      else if (item.status === 'absent' || item.is_absent) days[d] = 'absent';
      else days[d] = 'present';
    });
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(year, month, d).getDay();
      if (dow === 0 || dow === 6 && !days[d]) days[d] = 'weekend';
      if (!days[d]) days[d] = 'not_marked';
    }
    return days;
  } catch { return {}; }
};

const AttendanceCalendarModal = ({ visible, onClose }: { visible: boolean; onClose: () => void }) => {
  const today = new Date();
  const [viewYear,  setViewYear]  = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [attendance, setAttendance] = useState<Record<number, string>>({});
  const [calLoading, setCalLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCalLoading(true);
    fetchMonthlyAttendance(viewYear, viewMonth).then(data => {
      if (Object.keys(data).length > 0) setAttendance(data);
      else {
        // fallback: mark weekdays as not_marked
        const days: Record<number, string> = {};
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
          const dow = new Date(viewYear, viewMonth, d).getDay();
          if (dow === 0 || dow === 6) days[d] = 'weekend';
          else days[d] = 'not_marked';
        }
        setAttendance(days);
      }
    }).finally(() => setCalLoading(false));
  }, [visible, viewYear, viewMonth]);

  const firstDay    = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const counts = {
    present:  Object.values(attendance).filter(v => v === 'present').length,
    half:     Object.values(attendance).filter(v => v === 'half').length,
    absent:   Object.values(attendance).filter(v => v === 'absent').length,
  };

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={calStyles.overlay}>
        <View style={calStyles.sheet}>
          {/* Handle */}
          <View style={calStyles.handle} />

          {/* Month nav */}
          <View style={calStyles.monthNav}>
            <TouchableOpacity onPress={prevMonth} style={calStyles.navBtn} activeOpacity={0.7}>
              <Text style={calStyles.navArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={calStyles.monthTitle}>
              {CAL_MONTHS[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity onPress={nextMonth} style={calStyles.navBtn} activeOpacity={0.7}>
              <Text style={calStyles.navArrow}>›</Text>
            </TouchableOpacity>
          </View>

          {/* Loading */}
          {calLoading && (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator color={C.blue} size="small" />
            </View>
          )}

          {/* Summary pills */}
          {!calLoading && (
            <View style={calStyles.summaryRow}>
              <View style={calStyles.summaryPill}>
                <View style={[calStyles.dot, { backgroundColor: '#2563EB' }]} />
                <Text style={calStyles.summaryText}>{counts.present} Present</Text>
              </View>
              <View style={calStyles.summaryPill}>
                <View style={[calStyles.dot, { backgroundColor: '#93C5FD' }]} />
                <Text style={calStyles.summaryText}>{counts.half} Half</Text>
              </View>
              <View style={calStyles.summaryPill}>
                <View style={[calStyles.dot, { backgroundColor: '#D1D5DB' }]} />
                <Text style={calStyles.summaryText}>{counts.absent} Absent</Text>
              </View>
            </View>
          )}

          {/* Day headers */}
          <View style={calStyles.weekRow}>
            {WEEK_DAYS.map(d => (
              <Text key={d} style={calStyles.weekDay}>{d}</Text>
            ))}
          </View>

          {/* Calendar grid */}
          <View style={calStyles.grid}>
            {cells.map((day, i) => {
              if (!day) return <View key={`e${i}`} style={calStyles.cell} />;
              const status = attendance[day] ?? 'not_marked';
              const bg     = ATT_COLORS[status];
              const isToday = day === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();
              const isWeekend   = status === 'weekend';
              const isNotMarked = status === 'not_marked';
              return (
                <View
                  key={day}
                  style={[
                    calStyles.cell,
                    { backgroundColor: isNotMarked ? 'transparent' : bg },
                    isNotMarked && calStyles.cellDashed,
                    isToday    && calStyles.cellToday,
                  ]}
                >
                  <Text style={[
                    calStyles.cellText,
                    { color: isWeekend || isNotMarked ? '#9CA3AF' : '#FFFFFF' },
                    isToday && { fontWeight: '900' },
                  ]}>
                    {day}
                  </Text>
                </View>
              );
            })}
          </View>

          {/* Legend */}
          <View style={calStyles.legendRow}>
            {ATT_LEGEND.map(l => (
              <View key={l.label} style={calStyles.legendItem}>
                <View style={[calStyles.legendDot, { backgroundColor: l.color, borderWidth: l.color === 'transparent' ? 1.5 : 0, borderColor: '#9CA3AF', borderStyle: 'dashed' }]} />
                <Text style={calStyles.legendLabel}>{l.label}</Text>
              </View>
            ))}
          </View>

          {/* Close */}
          <TouchableOpacity style={calStyles.closeBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={calStyles.closeBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const calStyles = StyleSheet.create({
  overlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet:       { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: Platform.OS === 'ios' ? 36 : 24 },
  handle:      { width: 40, height: 4, borderRadius: 2, backgroundColor: '#E8E8E8', alignSelf: 'center', marginBottom: 18 },
  monthNav:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  navBtn:      { width: 36, height: 36, borderRadius: 10, backgroundColor: '#F5F5F5', alignItems: 'center', justifyContent: 'center' },
  navArrow:    { fontSize: 22, color: '#1A1A1A', lineHeight: 26 },
  monthTitle:  { fontSize: 16, fontWeight: '800', color: '#0A0A0A', letterSpacing: -0.3 },
  summaryRow:  { flexDirection: 'row', gap: 8, marginBottom: 14 },
  summaryPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F5F5F5', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  dot:         { width: 8, height: 8, borderRadius: 4 },
  summaryText: { fontSize: 11, fontWeight: '600', color: '#2C2C2C' },
  weekRow:     { flexDirection: 'row', marginBottom: 6 },
  weekDay:     { flex: 1, textAlign: 'center', fontSize: 9, fontWeight: '700', color: '#9CA3AF', letterSpacing: 0.5 },
  grid:        { flexDirection: 'row', flexWrap: 'wrap' },
  cell:        { width: `${100 / 7}%` as any, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, padding: 2 },
  cellDashed:  { borderWidth: 1.5, borderColor: '#D1D5DB', borderStyle: 'dashed' },
  cellToday:   { borderWidth: 2, borderColor: '#0A0A0A' },
  cellText:    { fontSize: 12, fontWeight: '700' },
  legendRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 16 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:   { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 10, fontWeight: '600', color: '#6B6B6B' },
  closeBtn:    { backgroundColor: '#F5F5F5', borderRadius: 14, height: 50, alignItems: 'center', justifyContent: 'center' },
  closeBtnText:{ fontSize: 14, fontWeight: '700', color: '#2C2C2C' },
});
const RequestScreen = ({ initialTab }: { initialTab?: Tab }) => {
  const [activeTab, setActiveTab]           = useState<Tab>(initialTab ?? 'all');
  const fadeAnim                            = useRef(new Animated.Value(1)).current;
  const [sharedRequests, setSharedRequests] = useState<any[]>([]);
  const [calVisible, setCalVisible]         = useState(false);

  const switchTab = (tab: Tab) => {
    Animated.sequence([
      Animated.timing(fadeAnim, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
    setActiveTab(tab);
  };

  const current = TABS.find(t => t.key === activeTab)!;

  return (
    <View style={styles.flex}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />

     {/* Header */}
      <AttendanceCalendarModal visible={calVisible} onClose={() => setCalVisible(false)} />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={require('../../assets/Trellisco-home.png')}
            style={styles.headerLogo}
          />
          <View>
            <Text style={styles.headerTitle}>Requests</Text>
            <Text style={styles.headerSub}>Manage your requests</Text>
          </View>
        </View>
      </View>

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, isActive && { backgroundColor: tab.accent }]}
              onPress={() => switchTab(tab.key)}
              activeOpacity={0.75}
            >
              <tab.Icon color={isActive ? C.white : tab.accent} size={16} />
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Content */}
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: C.offWhite }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.ScrollView
          style={[styles.scroll, { opacity: fadeAnim }]}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Form card */}
          {activeTab !== 'all' && (
            <View style={styles.formCard}>
              <View style={styles.formCardInner}>
                <Text style={styles.formCardTitle}>
                  {activeTab === 'leave' ? 'Apply for Leave'
                    : activeTab === 'late' ? 'Report Late Arrival'
                    : activeTab === 'early' ? 'Request Early Departure'
                    : activeTab === 'wfh' ? 'Request Work From Home'
                    : 'Request Salary Advance'}
                </Text>
                <Text style={styles.formCardSub}>
                  {activeTab === 'leave' ? 'Fill in the details below and submit for manager approval.'
                    : activeTab === 'late' ? 'Log your late arrival with the date and reason.'
                    : activeTab === 'early' ? 'Notify your manager about your early departure.'
                    : activeTab === 'wfh' ? 'Request to work from home for the selected date.'
                    : 'Request an advance on your salary.'}
                </Text>

                {activeTab === 'leave' && <LeaveForm onSubmit={() => switchTab('all')} />}
                {activeTab === 'late'  && <LateForm  onSubmit={() => switchTab('all')} />}
                {activeTab === 'early' && <EarlyForm onSubmit={() => switchTab('all')} />}
                {activeTab === 'wfh'   && <WfhForm   onSubmit={() => switchTab('all')} />}
                {activeTab === 'salary' && <SalaryAdvanceSection hideHeader onSubmit={() => switchTab('all')} />}
              </View>
            </View>
          )}

            {/* All Requests */}
          {activeTab === 'all' && (
            <AllRequestsList requests={sharedRequests} setRequests={setSharedRequests} />
          )}

          {/* Recent requests preview under forms */}
          {activeTab !== 'all' && (
            <View style={{ marginTop: 20 }}>
              <View style={styles.recentHeader}>
                <Text style={styles.sectionTitle}>Recent Requests</Text>
                <TouchableOpacity onPress={() => switchTab('all')} activeOpacity={0.7}>
                  <Text style={styles.viewAllLink}>View all →</Text>
                </TouchableOpacity>
              </View>
              {sharedRequests.filter(r =>
                (activeTab === 'leave' && r.type === 'Leave') ||
                (activeTab === 'late'  && r.type === 'Late')  ||
                (activeTab === 'early' && r.type === 'Early') ||
                (activeTab === 'wfh'   && r.type === 'WFH')
              ).slice(0, 2).map((req, idx) => {
                const s = statusStyle(req.status);
                const t = typeStyle(req.type);
                return (
                  <View key={`${req.type}-${req.id}`} style={[styles.reqCard, { marginBottom: 10 }]}>
                    <View style={styles.reqContent}>
                      <View style={styles.reqTop}>
                        <Text style={styles.reqSubtype}>{req.subtype}</Text>
                        <View style={[styles.statusPill, { backgroundColor: s.bg }]}>
                          <Text style={[styles.statusPillText, { color: s.color }]}>{req.status}</Text>
                        </View>
                      </View>
                      <Text style={styles.reqReason} numberOfLines={1}>{req.reason}</Text>
                      <View style={styles.reqMeta}>
                        <CalendarIcon color={C.softGray} size={12} />
                        <Text style={styles.reqMetaText}>
                          {req.from === req.to ? req.from : `${req.from} – ${req.to}`}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <View style={{ height: 32 }} />
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.black },
  flex: { flex: 1 },
  scroll: { flex: 1, backgroundColor: C.offWhite },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerLogo: { width: 44, height: 44, resizeMode: 'contain' },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: C.charcoal,
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 11,
    color: C.softGray,
    marginTop: 1,
  },
  headerIcon: {
    width: 40, height: 40,
    borderRadius: 12,
    backgroundColor: C.white,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },

  /* Tab bar - pill style matching homescreen toggle */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: C.white,
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: C.offWhite,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.midGray,
  },
  tabLabelActive: {
    color: C.white,
    fontWeight: '700',
  },

  /* Section */
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllLink: {
    fontSize: 12,
    fontWeight: '700',
    color: C.blue,
  },

  /* Form card */
  formCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 4,
  },
  formCardInner: {
    padding: 20,
  },
  formCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.black,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  formCardSub: {
    fontSize: 12,
    color: C.midGray,
    marginBottom: 20,
    lineHeight: 17,
  },

  /* Form fields */
  formField: {
    marginBottom: 16,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.charcoal,
    marginBottom: 8,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.offWhite,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    height: 50,
  },
  selectBoxText: {
    fontSize: 14,
    color: C.charcoal,
    fontWeight: '500',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.offWhite,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    height: 50,
  },
  inputText: {
    flex: 1,
    fontSize: 14,
    color: C.charcoal,
    paddingVertical: 0,
  },
  textArea: {
    backgroundColor: C.offWhite,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: C.charcoal,
    fontWeight: '500',
    minHeight: 96,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 0,
  },
  dateSep: {
    width: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: C.offWhite,
  },
  toggleBtnActive: {
    backgroundColor: C.blue,
    borderColor: C.blue,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.midGray,
  },
  toggleTextActive: {
    color: C.white,
    fontWeight: '700',
  },
  errorText: {
    color: C.midGray,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 12,
    marginTop: -4,
  },

  /* Submit button */
  submitBtn: {
    backgroundColor: C.blue,
    borderRadius: 14,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  submitBtnText: {
    color: C.white,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
  },

  /* Success box */
  successBox: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  successIcon: {
    width: 56, height: 56,
    borderRadius: 28,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.black,
    marginBottom: 6,
  },
  successSub: {
    fontSize: 13,
    color: C.midGray,
    textAlign: 'center',
    lineHeight: 18,
  },

  /* Stats row */
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: C.softGray,
    letterSpacing: 0.5,
    marginTop: 2,
  },

  /* List header with filter */
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  listHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: -0.3,
  },
  filterIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: C.softGray,
  },
  filterDropdown: {
    backgroundColor: C.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 14,
    overflow: 'hidden',
  },
  filterDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  filterDropdownItemActive: {
    backgroundColor: C.blueBg,
  },
  filterDropdownText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.charcoal,
  },
  filterDropdownTextActive: {
    color: C.blue,
    fontWeight: '700',
  },

  /* Request card */
  reqCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
  },
  reqContent: {
    flex: 1,
  },
  reqTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  reqId: {
    fontSize: 10,
    fontWeight: '600',
    color: C.softGray,
    letterSpacing: 0.5,
  },
  reqSubtype: {
    fontSize: 13,
    fontWeight: '700',
    color: C.black,
    marginBottom: 3,
  },
  reqReason: {
    fontSize: 12,
    color: C.midGray,
    marginBottom: 8,
    lineHeight: 16,
  },
  reqMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },
  reqMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reqMetaText: {
    fontSize: 11,
    color: C.softGray,
    fontWeight: '500',
  },
  reqApplied: {
    fontSize: 10,
    color: C.softGray,
    fontWeight: '500',
  },

  /* Pills */
  typePill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  typePillText: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  statusPill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },

  /* Leave type picker */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: C.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  pickerHandle: {
    width: 40, height: 4,
    borderRadius: 2,
    backgroundColor: C.mist,
    alignSelf: 'center',
    marginBottom: 18,
  },
  pickerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.black,
    marginBottom: 14,
    letterSpacing: -0.3,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.mist,
  },
  pickerRowText: {
    fontSize: 14,
    color: C.charcoal,
    fontWeight: '500',
  },

  /* Detail sheet */
  detailSheet: {
    backgroundColor: C.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    marginTop: 'auto',
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  detailSubtype: {
    fontSize: 18,
    fontWeight: '700',
    color: C.black,
    marginTop: 6,
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 36, height: 36,
    borderRadius: 10,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBanner: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 16,
  },
  statusBannerText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.mist,
  },
  detailKey: {
    fontSize: 13,
    color: C.midGray,
    fontWeight: '500',
  },
  detailVal: {
    fontSize: 13,
    color: C.black,
    fontWeight: '700',
  },
  detailReasonBox: {
    backgroundColor: C.offWhite,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
    marginBottom: 20,
  },
  detailReasonLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: C.softGray,
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  detailReasonText: {
    fontSize: 13,
    color: C.charcoal,
    lineHeight: 19,
    fontWeight: '500',
  },
  closeFullBtn: {
    backgroundColor: C.offWhite,
    borderRadius: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeFullBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.charcoal,
  },

  /* Popup */
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  popupCard: {
    backgroundColor: C.white,
    borderRadius: 20,
    paddingVertical: 32,
    paddingHorizontal: 28,
    alignItems: 'center',
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
  },
  popupIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  popupTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.charcoal,
    marginBottom: 8,
    textAlign: 'center',
  },
  popupDesc: {
    fontSize: 13,
    color: C.midGray,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  popupBtn: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  popupBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.white,
  },

  // ── Salary Advance ──
  salaryCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
  },
  salaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  salaryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  salaryIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaryTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.charcoal,
  },
  salarySub: {
    fontSize: 11,
    color: C.midGray,
    marginTop: 1,
  },
  salaryForm: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  salarySuccess: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 10,
  },
  salarySuccessTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.charcoal,
  },
  salarySuccessSub: {
    fontSize: 12,
    color: C.midGray,
    textAlign: 'center',
  },
});

// ── Date Picker Styles ────────────────────────────────────────
const dpStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 20,
    width: width * 0.88,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: -0.3,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: C.softGray,
    letterSpacing: 0.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%` as any,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleSelected: {
    backgroundColor: C.blue,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  dayCircleToday: {
    borderWidth: 1.5,
    borderColor: C.blue,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '500',
    color: C.charcoal,
  },
  dayTextSelected: {
    color: C.white,
    fontWeight: '700',
  },
  dayTextToday: {
    color: C.blue,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  resetBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.midGray,
  },
  doneBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: C.white,
  },
});

export { AttendanceCalendarModal };
export default RequestScreen;
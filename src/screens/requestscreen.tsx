import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  StatusBar,
  Animated,
  Dimensions,
  Platform,
  Modal,
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth } from '../utils/auth';

// ── API Base & Helpers ────────────────────────────────────────
const BASE_URL = 'https://hrms.imcbs.com/api';

const getToken = (): string | null => Auth.getAccessToken();

const authHeaders = () => {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const formatDate = (date: Date): string =>
  date.toISOString().split('T')[0]; // YYYY-MM-DD

// ── API Calls ─────────────────────────────────────────────────
const api = {
  submitLeave: async (payload: {
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
  }) => {
    const url = `${BASE_URL}/attendance/leave-requests/`;
    const headers = authHeaders();
    const body = JSON.stringify(payload);
    console.log('── LEAVE REQUEST ──');
    console.log('URL:', url);
    console.log('Token:', headers.Authorization ?? 'MISSING');
    console.log('Body:', body);
    try {
      const res = await fetch(url, { method: 'POST', headers, body });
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
    const headers = authHeaders();
    const body = JSON.stringify(payload);
    console.log('── LATE REQUEST ──');
    console.log('URL:', url);
    console.log('Token:', headers.Authorization ?? 'MISSING');
    console.log('Body:', body);
    try {
      const res = await fetch(url, { method: 'POST', headers, body });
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
    const headers = authHeaders();
    const body = JSON.stringify(payload);
    console.log('── EARLY REQUEST ──');
    console.log('URL:', url);
    console.log('Token:', headers.Authorization ?? 'MISSING');
    console.log('Body:', body);
    try {
      const res = await fetch(url, { method: 'POST', headers, body });
      const data = await res.json().catch(() => ({}));
      console.log('Status:', res.status, 'Data:', JSON.stringify(data, null, 2));
      if (!res.ok) throw new Error(data?.non_field_errors?.[0] || data?.date?.[0] || data?.expected_departure_time?.[0] || data?.detail || data?.message || `Error ${res.status}`);      return data;
    } catch (e: any) {
      console.log('EARLY FETCH ERROR:', e.message);
      throw e;
    }
  },

  fetchRequests: async () => {
    const [leaveRes, lateRes, earlyRes] = await Promise.all([
      fetch(`${BASE_URL}/attendance/leave-requests/`, { headers: authHeaders() }),
      fetch(`${BASE_URL}/attendance/late-arrival-requests/`, { headers: authHeaders() }),
      fetch(`${BASE_URL}/attendance/early-departure-requests/`, { headers: authHeaders() }),
    ]);

    const toJson = async (r: Response, label: string) => {
      console.log(`── FETCH ${label} ── status:`, r.status);
      if (!r.ok) { console.log(`${label} not ok, skipping`); return []; }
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

    const [leaves, lates, earlies] = await Promise.all([
      toJson(leaveRes, 'LEAVE'),
      toJson(lateRes,  'LATE'),
      toJson(earlyRes, 'EARLY'),
    ]);

    console.log('Parsed counts — leaves:', leaves.length, 'lates:', lates.length, 'earlies:', earlies.length);

    // Normalise all three into a unified shape
    const normalise = (items: any[], type: string) =>
      items.map((item: any, i: number) => ({
        id:         item.id ?? `${type[0]}${i + 1}`,
        type,
        subtype:
          type === 'Leave'
            ? item.leave_type_display ?? item.leave_type ?? 'Leave'
            : type === 'Late'
            ? 'Late Arrival'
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
    ];
  },
};

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

const { width } = Dimensions.get('window');

// ── Brand Tokens ──────────────────────────────────────────────
const C = Platform.select({
  ios: {
    black:     '#0A0A0A',
    charcoal:  '#1A1A1A',
    graphite:  '#2C2C2C',
    midGray:   '#6B6B6B',
    softGray:  '#ADADAD',
    mist:      '#E8E8E8',
    offWhite:  '#F5F5F5',
    white:     '#FFFFFF',
    blue:      '#1B4FD8',
    blueLight: '#3B82F6',
    blueBg:    '#EBF1FD',
    green:     '#16A34A',
    greenBg:   '#DCFCE7',
    red:       '#DC2626',
    redBg:     '#FEE2E2',
    amber:     '#D97706',
    amberBg:   '#FEF3C7',
    purple:    '#7C3AED',
    purpleBg:  '#EDE9FE',
  },
  android: {
    black:     '#000000',
    charcoal:  '#212121',
    graphite:  '#424242',
    midGray:   '#757575',
    softGray:  '#BDBDBD',
    mist:      '#E0E0E0',
    offWhite:  '#F5F5F5',
    white:     '#FFFFFF',
    blue:      '#1976D2',
    blueLight: '#42A5F5',
    blueBg:    '#E3F2FD',
    green:     '#388E3C',
    greenBg:   '#E8F5E8',
    red:       '#D32F2F',
    redBg:     '#FFEBEE',
    amber:     '#F57C00',
    amberBg:   '#FFF8E1',
    purple:    '#7B1FA2',
    purpleBg:  '#F3E5F5',
  },
  default: {
    black:     '#0A0A0A',
    charcoal:  '#1A1A1A',
    graphite:  '#2C2C2C',
    midGray:   '#6B6B6B',
    softGray:  '#ADADAD',
    mist:      '#E8E8E8',
    offWhite:  '#F5F5F5',
    white:     '#FFFFFF',
    blue:      '#1B4FD8',
    blueLight: '#3B82F6',
    blueBg:    '#EBF1FD',
    green:     '#16A34A',
    greenBg:   '#DCFCE7',
    red:       '#DC2626',
    redBg:     '#FEE2E2',
    amber:     '#D97706',
    amberBg:   '#FEF3C7',
    purple:    '#7C3AED',
    purpleBg:  '#EDE9FE',
  },
});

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

// ── Status helpers ─────────────────────────────────────────────
const statusStyle = (status: string) => {
  if (status === 'Approved') return { color: C.green,  bg: C.greenBg };
  if (status === 'Rejected') return { color: C.red,    bg: C.redBg   };
  return                            { color: C.amber,  bg: C.amberBg };
};

const typeStyle = (type: string) => {
  if (type === 'Leave') return { color: C.blue,   bg: C.blueBg   };
  if (type === 'Late')  return { color: C.amber,  bg: C.amberBg  };
  return                       { color: C.purple, bg: C.purpleBg };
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
    ? value.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'DD / MM / YYYY';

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
        <Text style={[styles.inputText, { color: value ? C.black : C.softGray, paddingTop: 0 }]}>
          {display}
        </Text>
      </TouchableOpacity>

      <Modal visible={show} transparent animationType="fade" onRequestClose={() => setShow(false)}>
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' }}
          activeOpacity={1}
          onPress={() => setShow(false)}
        >
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={{
              backgroundColor: C.graphite,
              borderRadius: 20,
              padding: 18,
              width: width * 0.88,
            }}>
              {/* Month / Year header */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={{ color: C.white, fontSize: 16, fontWeight: '700' }}>
                  {MONTHS[viewMonth]} {viewYear}
                </Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <TouchableOpacity onPress={prevMonth} style={{ padding: 4 }}>
                    <Text style={{ color: C.blueLight, fontSize: 20, fontWeight: '600' }}>‹</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={nextMonth} style={{ padding: 4 }}>
                    <Text style={{ color: C.blueLight, fontSize: 20, fontWeight: '600' }}>›</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Day-of-week labels */}
              <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                {DAYS_OF_WEEK.map(d => (
                  <Text key={d} style={{ flex: 1, textAlign: 'center', color: C.softGray, fontSize: 11, fontWeight: '600' }}>
                    {d}
                  </Text>
                ))}
              </View>

              {/* Calendar grid */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {cells.map((day, idx) => {
                  const selected = day !== null && isSelected(day);
                  const todayCell = day !== null && isToday(day);
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={{
                        width: `${100 / 7}%`,
                        aspectRatio: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onPress={() => day !== null && selectDay(day)}
                      activeOpacity={day !== null ? 0.7 : 1}
                      disabled={day === null}
                    >
                      {day !== null && (
                        <View style={{
                          width: 34, height: 34,
                          borderRadius: 17,
                          backgroundColor: selected ? C.blueLight : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: todayCell && !selected ? 1.5 : 0,
                          borderColor: C.blueLight,
                        }}>
                          <Text style={{
                            color: C.white,
                            fontSize: 14,
                            fontWeight: selected ? '700' : '400',
                          }}>
                            {day}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Footer */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
                <TouchableOpacity onPress={() => { onChange(new Date()); setShow(false); }}>
                  <Text style={{ color: C.blueLight, fontWeight: '600', fontSize: 14 }}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShow(false)}>
                  <Text style={{ color: C.blueLight, fontWeight: '600', fontSize: 14 }}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
};

// ── Leave Request Form ────────────────────────────────────────
const LeaveForm = ({ onSubmit }: { onSubmit: () => void }) => {
  const [leaveType, setLeaveType]   = useState('annual');
  const [fromDate, setFromDate]     = useState<Date | null>(null);
  const [toDate, setToDate]         = useState<Date | null>(null);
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
      });
      setSubmitted(true);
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
        <View style={styles.successIcon}>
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
        <View style={[styles.successIcon, { backgroundColor: C.amber }]}>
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
          <TextInput
            style={styles.inputText}
            placeholder="e.g. 10:30 AM"
            placeholderTextColor={C.softGray}
            value={arrivalTime}
            onChangeText={setArrival}
          />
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
        style={[styles.submitBtn, { backgroundColor: C.amber }, loading && { opacity: 0.7 }]}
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
        <View style={[styles.successIcon, { backgroundColor: C.purple }]}>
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
          <TextInput
            style={styles.inputText}
            placeholder="e.g. 03:30 PM"
            placeholderTextColor={C.softGray}
            value={departTime}
            onChangeText={setDepartTime}
          />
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
        style={[styles.submitBtn, { backgroundColor: C.purple }, loading && { opacity: 0.7 }]}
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

// ── All Requests List ─────────────────────────────────────────
const AllRequestsList = ({ requests, setRequests }: { requests: any[]; setRequests: (r: any[]) => void }) => {
  const [filter, setFilter]             = useState<'All' | 'Leave' | 'Late' | 'Early'>('All');
  const [selected, setSelected]         = useState<any | null>(null);
  const [detailVisible, setDetail]      = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [fetchError, setFetchError]     = useState<string | null>(null);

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
    : requests.filter(r => r.type === filter);

  const counts = {
    All:   requests.length,
    Leave: requests.filter(r => r.type === 'Leave').length,
    Late:  requests.filter(r => r.type === 'Late').length,
    Early: requests.filter(r => r.type === 'Early').length,
  };

  const FILTERS: Array<'All' | 'Leave' | 'Late' | 'Early'> = ['All', 'Leave', 'Late', 'Early'];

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
          <Text style={{ color: C.red, fontSize: 14, marginBottom: 12 }}>{fetchError}</Text>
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
              { label: 'Total',    value: requests.length,                                      color: C.blue  },
              { label: 'Approved', value: requests.filter(r => r.status === 'Approved').length, color: C.green },
              { label: 'Pending',  value: requests.filter(r => r.status === 'Pending').length,  color: C.amber },
              { label: 'Rejected', value: requests.filter(r => r.status === 'Rejected').length, color: C.red   },
            ].map(s => (
              <View key={s.label} style={styles.statCard}>
                <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Filter pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            {FILTERS.map(f => (
              <TouchableOpacity
                key={f}
                style={[styles.filterPill, filter === f && styles.filterPillActive]}
                onPress={() => setFilter(f)}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterPillText, filter === f && styles.filterPillTextActive]}>
                  {f} ({counts[f]})
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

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
                <View style={[styles.reqBar, { backgroundColor: t.color }]} />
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

// ── Main Request Screen ───────────────────────────────────────
type Tab = 'leave' | 'late' | 'early' | 'all';

const TABS: Array<{ key: Tab; label: string; Icon: any; accent: string }> = [
  { key: 'leave', label: 'Leave',  Icon: LeaveIcon, accent: C.blue   },
  { key: 'late',  label: 'Late',   Icon: LateIcon,  accent: C.amber  },
  { key: 'early', label: 'Early',  Icon: EarlyIcon, accent: C.purple },
  { key: 'all',   label: 'All',    Icon: ListIcon,  accent: C.green  },
];
// ── Attendance Calendar Modal ─────────────────────────────────
const ATT_COLORS: Record<string, string> = {
  present:   '#22C55E',
  half:      '#3B82F6',
  late:      '#F59E0B',
  on_leave:  '#7C3AED',
  absent:    '#EF4444',
  weekend:   '#D1D5DB',
  not_marked: 'transparent',
};

const ATT_LEGEND = [
  { label: 'Present',    color: '#22C55E' },
  { label: 'Half Day',   color: '#3B82F6' },
  { label: 'Late',       color: '#F59E0B' },
  { label: 'On Leave',   color: '#7C3AED' },
  { label: 'Absent',     color: '#EF4444' },
  { label: 'Weekend',    color: '#D1D5DB' },
];

const WEEK_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const CAL_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Mock attendance data — replace with real API data as needed
const getMockAttendance = (year: number, month: number): Record<number, string> => {
  const days: Record<number, string> = {};
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month, d).getDay();
    if (dow === 0 || dow === 6) { days[d] = 'weekend'; continue; }
    const r = Math.random();
    if (r < 0.55)      days[d] = 'present';
    else if (r < 0.65) days[d] = 'half';
    else if (r < 0.75) days[d] = 'late';
    else if (r < 0.82) days[d] = 'on_leave';
    else if (r < 0.92) days[d] = 'absent';
    else               days[d] = 'not_marked';
  }
  return days;
};

const AttendanceCalendarModal = ({ visible, onClose }: { visible: boolean; onClose: () => void }) => {
  const today = new Date();
  const [viewYear,  setViewYear]  = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const attendance = getMockAttendance(viewYear, viewMonth);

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

          {/* Summary pills */}
          <View style={calStyles.summaryRow}>
            <View style={calStyles.summaryPill}>
              <View style={[calStyles.dot, { backgroundColor: '#22C55E' }]} />
              <Text style={calStyles.summaryText}>{counts.present} Present</Text>
            </View>
            <View style={calStyles.summaryPill}>
              <View style={[calStyles.dot, { backgroundColor: '#3B82F6' }]} />
              <Text style={calStyles.summaryText}>{counts.half} Half</Text>
            </View>
            <View style={calStyles.summaryPill}>
              <View style={[calStyles.dot, { backgroundColor: '#EF4444' }]} />
              <Text style={calStyles.summaryText}>{counts.absent} Absent</Text>
            </View>
          </View>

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
const RequestScreen = () => {
  const [activeTab, setActiveTab]           = useState<Tab>('leave');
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
      <StatusBar barStyle="light-content" backgroundColor={C.black} />

     {/* Header */}
      <AttendanceCalendarModal visible={calVisible} onClose={() => setCalVisible(false)} />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>REQUESTS</Text>
        </View>
        <TouchableOpacity
          style={[styles.headerIcon, { backgroundColor: C.blue + '18' }]}
          onPress={() => setCalVisible(true)}
          activeOpacity={0.75}
        >
          <CalendarIcon color={C.blue} size={22} />
        </TouchableOpacity>
      </View>

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, isActive && { borderBottomColor: tab.accent, borderBottomWidth: 2.5 }]}
              onPress={() => switchTab(tab.key)}
              activeOpacity={0.7}
            >
              <tab.Icon color={isActive ? tab.accent : C.softGray} size={18} />
              <Text style={[styles.tabLabel, isActive && { color: tab.accent, fontWeight: '700' }]}>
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
              <View style={[styles.formCardAccent, { backgroundColor: current.accent }]} />
              <View style={styles.formCardInner}>
                <Text style={styles.formCardTitle}>
                  {activeTab === 'leave' ? 'Apply for Leave'
                    : activeTab === 'late' ? 'Report Late Arrival'
                    : 'Request Early Departure'}
                </Text>
                <Text style={styles.formCardSub}>
                  {activeTab === 'leave' ? 'Fill in the details below and submit for manager approval.'
                    : activeTab === 'late' ? 'Log your late arrival with the date and reason.'
                    : 'Notify your manager about your early departure.'}
                </Text>

                {activeTab === 'leave' && <LeaveForm onSubmit={() => switchTab('all')} />}
                {activeTab === 'late'  && <LateForm  onSubmit={() => switchTab('all')} />}
                {activeTab === 'early' && <EarlyForm onSubmit={() => switchTab('all')} />}
              </View>
            </View>
          )}

          {/* All Requests */}
          {activeTab === 'all' && (
            <View>
              <Text style={styles.sectionTitle}>My Requests</Text>
              <AllRequestsList requests={sharedRequests} setRequests={setSharedRequests} />
            </View>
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
                (activeTab === 'early' && r.type === 'Early')
              ).slice(0, 2).map((req, idx) => {
                const s = statusStyle(req.status);
                const t = typeStyle(req.type);
                return (
                  <View key={`${req.type}-${req.id}`} style={[styles.reqCard, { marginBottom: 10 }]}>
                    <View style={[styles.reqBar, { backgroundColor: t.color }]} />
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, backgroundColor: C.offWhite },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
     backgroundColor: C.white,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 4 : 12,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
   color: C.black,
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    marginTop: 2,
  },
  headerIcon: {
    width: 44, height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Tab bar */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderBottomWidth: 0,
    elevation: 0,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 13,
    borderBottomWidth: 2.5,
    borderBottomColor: C.white,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.softGray,
    letterSpacing: 0.1,
  },

  /* Section */
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: C.black,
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
    borderRadius: Platform.OS === 'ios' ? 20 : 12,
    overflow: 'hidden',
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 3,
    marginBottom: 4,
  },
  formCardAccent: {
    height: 4,
  },
  formCardInner: {
    padding: 20,
  },
  formCardTitle: {
    fontSize: 18,
    fontWeight: '800',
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
    fontSize: 9,
    fontWeight: '800',
    color: C.softGray,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.offWhite,
    borderRadius: Platform.OS === 'ios' ? 12 : 8,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1.5,
    borderColor: C.mist,
  },
  selectBoxText: {
    fontSize: 14,
    color: C.black,
    fontWeight: '500',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.offWhite,
    borderRadius: Platform.OS === 'ios' ? 12 : 8,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1.5,
    borderColor: C.mist,
  },
  inputText: {
    flex: 1,
    fontSize: 14,
    color: C.black,
    fontWeight: '500',
    paddingTop: 1,
  },
  textArea: {
    backgroundColor: C.offWhite,
    borderRadius: Platform.OS === 'ios' ? 12 : 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: C.black,
    fontWeight: '500',
    minHeight: 96,
    borderWidth: 1.5,
    borderColor: C.mist,
    lineHeight: 20,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 0,
  },
  dateSep: {
    width: 12,
  },
  errorText: {
    color: C.red,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 12,
    marginTop: -4,
  },

  /* Submit button */
  submitBtn: {
    backgroundColor: C.blue,
    borderRadius: Platform.OS === 'ios' ? 14 : 8,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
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
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successTitle: {
    fontSize: 17,
    fontWeight: '800',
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
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: C.softGray,
    letterSpacing: 0.5,
    marginTop: 2,
  },

  /* Filter pills */
  filterScroll: { marginBottom: 14 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.mist,
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: C.blue,
    borderColor: C.blue,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.midGray,
  },
  filterPillTextActive: {
    color: C.white,
    fontWeight: '700',
  },

  /* Request card */
  reqCard: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderRadius: Platform.OS === 'ios' ? 16 : 8,
    overflow: 'hidden',
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  reqBar: {
    width: 4,
  },
  reqContent: {
    flex: 1,
    padding: 14,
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
    borderTopLeftRadius: Platform.OS === 'ios' ? 24 : 16,
    borderTopRightRadius: Platform.OS === 'ios' ? 24 : 16,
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
    fontWeight: '800',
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
    color: C.graphite,
    fontWeight: '500',
  },

  /* Detail sheet */
  detailSheet: {
    backgroundColor: C.white,
    borderTopLeftRadius: Platform.OS === 'ios' ? 24 : 16,
    borderTopRightRadius: Platform.OS === 'ios' ? 24 : 16,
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
    fontWeight: '800',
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
    color: C.graphite,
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
    color: C.graphite,
  },
});

export default RequestScreen;
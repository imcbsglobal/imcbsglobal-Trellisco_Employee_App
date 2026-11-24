import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  Dimensions,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';

import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth, fetchWithAuth } from '../utils/auth';
import {
  filterOwnRecords,
  fetchOwnUsername,
  fetchAttendanceForDate,
  fetchMonthlyAttendanceMap,
} from '../utils/attendance';
import ErrorState from '../components/ErrorState';
import Skeleton from '../components/Skeleton';

const BASE_URL = 'https://trellisco.in/api';

const { width } = Dimensions.get('window');

const C = {
  charcoal: '#1E293B',
  midGray: '#64748B',
  softGray: '#94A3B8',
  mist: '#E2E8F0',
  offWhite: '#F8FAFC',
  white: '#FFFFFF',
  blue: '#5D6ECC',
  blueLight: '#7B8ADB',
  blueBg: '#EEF2FF',
  green: '#2E9B6E',
  red: '#D96060',
  orange: '#D9942E',
  indigo: '#5D6ECC',
  rose: '#D96067',
  yellow: '#EAB308',
  violet: '#8B5CF6',
  pink: '#F472B6',
};

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const ATT_COLORS: Record<string, string> = {
  present: C.green,
  half: C.blue,
  late: C.yellow,
  on_leave: C.violet,
  unpaid_leave: C.red,
  absent: C.red,
  weekend: C.pink,
  not_marked: 'transparent',
};

const ATT_LEGEND = [
  { label: 'Present', color: C.green },
  { label: 'Half Day', color: C.blue },
  { label: 'Late', color: C.yellow },
  { label: 'Leave', color: C.violet },
  { label: 'Absent', color: C.red },
  { label: 'Unpaid Leave', color: C.red },
  { label: 'Holiday', color: C.pink },
];

const ChevronLeft = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M15 18l-6-6 6-6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronRight = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M9 18l6-6-6-6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CalendarIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ClockIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
    <Path d="M12 7v5l3 3" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const SunIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth="1.8" />
    <Path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 5.64l1.42-1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 18.36l1.42 1.42" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
);

const CloudSunIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.8" />
    <Path d="M12 2v2M4.22 4.22l1.42 1.42M2 12h2M20 12h2M18.36 5.64l1.42-1.42" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    <Path d="M5 17a7 7 0 0 1 14 0" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

type Holiday = {
  id: number;
  name: string;
  date: string;
  type: string;
  type_display: string;
  description: string;
  is_active: boolean;
  is_paid: boolean;
};


// ── Approved leave days ───────────────────────────────────────
// GET /attendance/leave-requests/ returns `leave_type_payment_status`
// ("paid" / "unpaid") on every request row, so the paid-vs-unpaid flag does not
// need a join against /master/leave-types/active/.
//
// This returns day-of-month -> 'on_leave' (paid) | 'unpaid_leave' (unpaid) for
// APPROVED requests only, so a day is never coloured before it is sanctioned.
//
// This list — not GET /attendance/?date= — is authoritative for which days
// are leave: the attendance endpoint reports an approved leave day as `absent`
// as often as `on_leave`, which is what painted paid leave red.
//
// Admin accounts receive every employee's leave requests from this endpoint,
// so scope the rows to the logged-in user before colouring. Rows only carry
// `user_username` on some backends, so filtering is applied only when the
// field is actually present (otherwise behaviour is unchanged).
const fetchLeaveDayStatus = async (year: number, month: number, ownUsername: string | null): Promise<Record<number, string>> => {
  const map: Record<number, string> = {};
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/leave-requests/`);
    if (!res || !res.ok) return map;
    const data = await res.json().catch(() => null);
    const raw: any[] = Array.isArray(data) ? data : (data?.results ?? data?.data ?? []);
    const hasOwner = raw.some((r: any) => r && typeof r.user_username === 'string' && r.user_username);
    const list = hasOwner ? filterOwnRecords(raw, ownUsername) : raw;
    for (const r of list) {
      if (String(r?.status ?? '').toLowerCase() !== 'approved') continue;
      const isUnpaid = String(r?.leave_type_payment_status ?? '').toLowerCase() === 'unpaid';
      // Anything that isn't explicitly "unpaid" counts as paid.
      const status = isUnpaid ? 'unpaid_leave' : 'on_leave';
      // Split YYYY-MM-DD into parts and rebuild as LOCAL dates. `new Date(str)`
      // parses as UTC midnight, which renders a day early on negative-UTC devices.
      const [sy, sm, sd] = String(r.start_date ?? '').slice(0, 10).split('-').map(Number);
      const [ey, em, ed] = String(r.end_date ?? '').slice(0, 10).split('-').map(Number);
      if (!sy || !ey || !sd || !ed) continue;
      const last = new Date(ey, em - 1, ed);
      // Expand start_date..end_date, clipped to the month being viewed, so a
      // request spanning a month boundary marks days in both months.
      for (let d = new Date(sy, sm - 1, sd); d <= last; d.setDate(d.getDate() + 1)) {
        if (d.getFullYear() !== year || d.getMonth() !== month) continue;
        const day = d.getDate();
        // On overlap an unpaid request wins, matching its red cell colour.
        if (map[day] === 'unpaid_leave') continue;
        map[day] = status;
      }
    }
  } catch {}
  console.log('[Cal] approved leave days', MONTHS[month], year, map);
  return map;
};

const fetchAttendanceByDate = async (year: number, month: number, day: number, ownUsername: string | null) => {
  try {
    const rec = await fetchAttendanceForDate(year, month, day, ownUsername);
    if (!rec) return null;
    const formatTime = (iso: string | null | undefined): string | null => {
      if (!iso) return null;
      try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return null;
        return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      } catch { return null; }
    };
    const hasOut = rec.has_checked_out === true || !!rec.check_out_time_formatted || !!rec.check_out_formatted || !!rec.check_out_time || !!rec.check_out;
    return {
      inTime: rec.check_in_time_formatted ?? rec.check_in_formatted ?? formatTime(rec.check_in_time) ?? formatTime(rec.check_in) ?? null,
      outTime: hasOut ? (rec.check_out_time_formatted ?? rec.check_out_formatted ?? formatTime(rec.check_out_time) ?? formatTime(rec.check_out) ?? null) : null,
      hasCheckedIn: rec.has_checked_in === true || rec.status === 'present' || rec.is_present === true || !!rec.check_in_time_formatted || !!rec.check_in_time,
      hasCheckedOut: hasOut,
      status: rec.status ?? null,
    };
  } catch { return null; }
};

const fetchHolidays = async (year: number, month: number): Promise<Holiday[]> => {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/master/holidays/`);
    if (!res || !res.ok) return [];
    const data = await res.json();
    const list: Holiday[] = Array.isArray(data) ? data : (data.results ?? data.holidays ?? []);
    return list.filter(h => {
      if (!h.date) return false;
      const d = new Date(h.date);
      return d.getFullYear() === year && d.getMonth() === month;
    });
  } catch { return []; }
};

const CalendarScreen = () => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(15)).current;

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [attendance, setAttendance] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [dayDetail, setDayDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [ownUsername, setOwnUsername] = useState<string | null>(null);

  const loadMonthData = useCallback(async (y: number, m: number) => {
    setLoading(true);
    setError(null);
    setSelectedDay(null);
    setDayDetail(null);
    try {
      const own = await fetchOwnUsername();
      const [att, hols, leaveDays] = await Promise.all([
        fetchMonthlyAttendanceMap(y, m, own),
        fetchHolidays(y, m),
        fetchLeaveDayStatus(y, m, own),
      ]);
      setOwnUsername(own);
      const merged = { ...att };
      // The `?date=` endpoint already reports leave as `leave` (violet) and
      // unpaid leave as `absent` (red). The leave-requests list only fills the
      // gaps it reports as absent / unmarked — it never recolours an explicit
      // `leave`, and never a real punch (present, half, late).
      Object.entries(leaveDays).forEach(([day, status]) => {
        const cur = merged[Number(day)];
        if (cur === undefined || cur === 'not_marked' || cur === 'absent') {
          merged[Number(day)] = status;
        }
      });
      // Holidays still win over attendance, as before.
      hols.forEach(h => {
        const d = new Date(h.date);
        merged[d.getDate()] = 'weekend';
      });
      setAttendance(merged);
      setHolidays(hols);
    } catch {
      setError('Failed to load calendar data');
    } finally {
      setLoading(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadMonthData(viewYear, viewMonth);
    setRefreshing(false);
  }, [viewYear, viewMonth, loadMonthData]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();
  }, []);

  useEffect(() => {
    loadMonthData(viewYear, viewMonth);
  }, [viewYear, viewMonth, loadMonthData]);

  useEffect(() => {
    if (selectedDay === null) { setDayDetail(null); return; }
    setDetailLoading(true);
    fetchAttendanceByDate(viewYear, viewMonth, selectedDay, ownUsername).then(data => {
      setDayDetail(data);
    }).finally(() => setDetailLoading(false));
  }, [selectedDay, viewYear, viewMonth, ownUsername]);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const resetToToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDay(today.getDate());
  };

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const counts = {
    present: Object.values(attendance).filter(v => v === 'present').length,
    half: Object.values(attendance).filter(v => v === 'half').length,
    late: Object.values(attendance).filter(v => v === 'late').length,
    // Unpaid leave is reported as absent, matching its red cell colour.
    absent: Object.values(attendance).filter(v => v === 'absent' || v === 'unpaid_leave').length,
    leave: Object.values(attendance).filter(v => v === 'on_leave').length,
  };

  const formatTime = (t: string | null) => t || '--:-- --';

  return (
    <View style={styles.safe}>
      <Animated.ScrollView
        style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.blue]} tintColor={C.blue} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.iconCircle}>
              <CalendarIcon color={C.blue} size={20} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Attendance Calendar</Text>
              <Text style={styles.headerSub}>Track your monthly attendance</Text>
            </View>
          </View>
          <TouchableOpacity onPress={resetToToday} style={styles.todayBtn} activeOpacity={0.7}>
            <Text style={styles.todayBtnText}>Today</Text>
          </TouchableOpacity>
        </View>

        {/* Month Navigation */}
        <View style={styles.monthNav}>
          <TouchableOpacity onPress={prevMonth} style={styles.navBtn} activeOpacity={0.7}>
            <ChevronLeft color={C.midGray} />
          </TouchableOpacity>
          <TouchableOpacity onPress={resetToToday} activeOpacity={0.7}>
            <Text style={styles.monthTitle}>{MONTHS[viewMonth]} {viewYear}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={nextMonth} style={styles.navBtn} activeOpacity={0.7}>
            <ChevronRight color={C.midGray} />
          </TouchableOpacity>
        </View>

        {/* Summary Pills */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryPill, { backgroundColor: '#ECFDF5' }]}>
            <View style={[styles.dot, { backgroundColor: C.green }]} />
            <Text style={styles.summaryText}>{counts.present} Present</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#EFF6FF' }]}>
            <View style={[styles.dot, { backgroundColor: C.blue }]} />
            <Text style={styles.summaryText}>{counts.half} Half</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#FEF3C7' }]}>
            <View style={[styles.dot, { backgroundColor: C.yellow }]} />
            <Text style={styles.summaryText}>{counts.late} Late</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#EDE9FE' }]}>
            <View style={[styles.dot, { backgroundColor: C.violet }]} />
            <Text style={styles.summaryText}>{counts.leave} Leave</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#FEF2F2' }]}>
            <View style={[styles.dot, { backgroundColor: C.red }]} />
            <Text style={styles.summaryText}>{counts.absent} Absent</Text>
          </View>
        </View>

        {/* Error state */}
        {error && !loading && (
          <ErrorState message={error} onRetry={() => loadMonthData(viewYear, viewMonth)} />
        )}

        {/* Calendar Card */}
        <View style={styles.calCard}>
          {/* Day headers */}
          <View style={styles.weekRow}>
            {WEEK_DAYS.map(d => (
              <Text key={d} style={styles.weekDay}>{d}</Text>
            ))}
          </View>

          {loading ? (
            <View style={styles.loadingWrap}>
              <View style={{ width: '100%', gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                  <View style={{ flex: 1 }}><Skeleton height={10} borderRadius={4} /></View>
                </View>
                {Array.from({ length: 4 }, (_, r) => (
                  <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
                    {Array.from({ length: 7 }, (_, c) => (
                      <View key={c} style={{ flex: 1, aspectRatio: 1 }}>
                        <Skeleton borderRadius={10} />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.grid}>
              {cells.map((day, i) => {
                if (!day) return <View key={`e${i}`} style={styles.cell} />;
                const status = attendance[day] ?? 'not_marked';
                const bg = ATT_COLORS[status];
                const isToday = day === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();
                const isSelected = day === selectedDay;
                const isWeekend = status === 'weekend';
                const isNotMarked = status === 'not_marked';
                const isHoliday = holidays.some(h => new Date(h.date).getDate() === day);
                return (
                  <TouchableOpacity
                    key={day}
                    style={[
                      styles.cell,
                      isSelected && styles.cellSelected,
                    ]}
                    onPress={() => setSelectedDay(day === selectedDay ? null : day)}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      styles.cellInner,
                      { backgroundColor: isSelected ? C.blueBg : isNotMarked ? 'transparent' : bg },
                      isToday && !isSelected && styles.cellToday,
                      isNotMarked && styles.cellDashed,
                    ]}>
                      <Text style={[
                        styles.cellText,
                        { color: isSelected ? C.blue : (isHoliday ? C.charcoal : (isWeekend || isNotMarked ? C.softGray : C.charcoal)) },
                        isSelected && { fontWeight: '800' },
                      ]}>
                        {day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Legend */}
          <View style={styles.legendRow}>
            {ATT_LEGEND.map(l => (
              <View key={l.label} style={styles.legendItem}>
                <View style={[
                  styles.legendDot,
                  { backgroundColor: l.color },
                  l.color === 'transparent' && { borderWidth: 1.5, borderColor: C.softGray, borderStyle: 'dashed', backgroundColor: 'transparent' },
                ]} />
                <Text style={styles.legendLabel}>{l.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Selected Day Detail */}
        {selectedDay !== null && (() => {
          const holidayInfo = holidays.find(h => new Date(h.date).getDate() === selectedDay);
          const isHoliday = !!holidayInfo;
          // The API's raw status can disagree with the cell — an approved leave day
          // often comes back as `absent` — so prefer the calendar map for leave.
          const cellStatus = attendance[selectedDay];
          const isUnpaidLeave = !isHoliday && cellStatus === 'unpaid_leave';
          const isPaidLeave = !isHoliday && cellStatus === 'on_leave';
          const isLeaveStatus = isUnpaidLeave || isPaidLeave || dayDetail?.status === 'on_leave';

          const badgeBg = isUnpaidLeave ? '#FEF2F2'
            : isLeaveStatus ? '#FFF7ED'
            : dayDetail?.status === 'present' ? '#ECFDF5'
            : dayDetail?.status === 'half_day' ? '#EFF6FF'
            : dayDetail?.status === 'absent' ? '#F1F5F9'
            : '#F8FAFC';
          const badgeFg = isUnpaidLeave ? C.red
            : isLeaveStatus ? C.orange
            : dayDetail?.status === 'present' ? C.green
            : dayDetail?.status === 'half_day' ? '#93C5FD'
            : C.softGray;
          const badgeLabel = detailLoading ? '...'
            : isUnpaidLeave ? 'unpaid leave'
            : isPaidLeave ? 'on leave'
            : dayDetail?.status ? dayDetail.status.replace('_', ' ')
            : 'Not marked';

          if (isHoliday) {
            return (
              <View style={styles.detailCard}>
                <View style={styles.detailHeader}>
                  <CalendarIcon color={C.pink} size={16} />
                  <Text style={styles.detailTitle}>
                    {selectedDay} {MONTHS[viewMonth]} {viewYear}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: '#FDF2F8' }]}>
                    <Text style={[styles.statusBadgeText, { color: C.pink }]}>Holiday</Text>
                  </View>
                </View>
                <View style={styles.holidayDetailBody}>
                  <Text style={styles.holidayDetailName}>{holidayInfo.name}</Text>
                  <View style={styles.holidayDetailMeta}>
                    <View style={[styles.holidayTypeBadge, { backgroundColor: holidayInfo.type_display === 'National' ? '#FEF3C7' : '#E0E7FF' }]}>
                      <Text style={[styles.holidayTypeBadgeText, { color: holidayInfo.type_display === 'National' ? '#D97706' : '#4F46E5' }]}>
                        {holidayInfo.type_display || holidayInfo.type}
                      </Text>
                    </View>
                    {holidayInfo.is_paid && (
                      <View style={[styles.holidayTypeBadge, { backgroundColor: '#D1FAE5' }]}>
                        <Text style={[styles.holidayTypeBadgeText, { color: C.green }]}>Paid</Text>
                      </View>
                    )}
                  </View>
                  {holidayInfo.description ? (
                    <Text style={styles.holidayDetailDesc}>{holidayInfo.description}</Text>
                  ) : null}
                </View>
              </View>
            );
          }

          return (
            <View style={styles.detailCard}>
              <View style={styles.detailHeader}>
                <CalendarIcon color={C.blue} size={16} />
                <Text style={styles.detailTitle}>
                  {selectedDay} {MONTHS[viewMonth]} {viewYear}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                  <Text style={[styles.statusBadgeText, { color: badgeFg }]}>
                    {badgeLabel}
                  </Text>
                </View>
              </View>

              {detailLoading ? (
                <View style={styles.detailLoading}>
                  <ActivityIndicator color={C.blue} size="small" />
                </View>
              ) : dayDetail ? (
                <View style={styles.detailGrid}>
                  <View style={[styles.detailItem, { backgroundColor: '#f4faf9' }]}>
                    <View style={[styles.detailIconWrap, { backgroundColor: C.green }]}>
                      <CloudSunIcon color="#fff" size={14} />
                    </View>
                    <Text style={styles.detailLabel}>Check-in</Text>
                    <Text style={[styles.detailValue, dayDetail.inTime && { color: C.charcoal }]}>
                      {formatTime(dayDetail.inTime)}
                    </Text>
                  </View>
                  <View style={[styles.detailItem, { backgroundColor: '#fdf3f2' }]}>
                    <View style={[styles.detailIconWrap, { backgroundColor: C.rose }]}>
                      <SunIcon color="#fff" size={14} />
                    </View>
                    <Text style={styles.detailLabel}>Check-out</Text>
                    <Text style={[styles.detailValue, dayDetail.outTime && { color: C.charcoal }]}>
                      {formatTime(dayDetail.outTime)}
                    </Text>
                  </View>
                  <View style={[styles.detailItem, { backgroundColor: '#eef2ff' }]}>
                    <View style={[styles.detailIconWrap, { backgroundColor: C.indigo }]}>
                      <ClockIcon color="#fff" size={14} />
                    </View>
                    <Text style={styles.detailLabel}>Status</Text>
                    <Text style={[styles.detailValue, dayDetail.status && { color: C.charcoal }]}>
                      {dayDetail.hasCheckedIn ? (dayDetail.hasCheckedOut ? 'Completed' : 'Active') : '—'}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.noDataWrap}>
                  <Text style={styles.noDataText}>No attendance data for this date</Text>
                </View>
              )}
            </View>
          );
        })()}

        <View style={{ height: 24 }} />
        </Animated.ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.offWhite },
  scroll: { flex: 1, backgroundColor: C.offWhite },
  scrollContent: { paddingTop: 8, paddingBottom: 16 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 8,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconCircle: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: C.blueBg,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal, letterSpacing: -0.3 },
  headerSub: { fontSize: 11, color: C.softGray, marginTop: 1 },
  todayBtn: {
    backgroundColor: C.blueBg,
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 10,
  },
  todayBtnText: { fontSize: 12, fontWeight: '700', color: C.blue },

  // Month Nav
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  navBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: C.offWhite,
    alignItems: 'center', justifyContent: 'center',
  },
  monthTitle: { fontSize: 16, fontWeight: '800', color: C.charcoal, letterSpacing: -0.3 },

  // Summary
  summaryRow: {
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 20,
    marginBottom: 10,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flex: 1,
    justifyContent: 'center',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  summaryText: { fontSize: 9, fontWeight: '700', color: C.charcoal },

  // Calendar Card
  calCard: {
    marginHorizontal: 20,
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    marginBottom: 14,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: C.softGray,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  loadingWrap: { paddingVertical: 40, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%` as any, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 2 },
  cellInner: {
    width: '100%', height: '100%',
    borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  cellDashed: { borderWidth: 1.5, borderColor: C.mist, borderStyle: 'dashed' },
  cellToday: { borderWidth: 2, borderColor: C.blue },
  cellSelected: {
    borderWidth: 2,
    borderColor: C.blue,
    backgroundColor: '#EFF4FF',
    shadowColor: C.blue,
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  cellText: { fontSize: 13, fontWeight: '600' },

  // Legend
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 4.5 },
  legendLabel: { fontSize: 10, fontWeight: '600', color: C.midGray },

  // Detail Card
  detailCard: {
    marginHorizontal: 20,
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  detailTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: C.charcoal,
  },
  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  detailLoading: { paddingVertical: 24, alignItems: 'center' },
  detailGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  detailItem: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  detailIconWrap: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 8,
  },
  detailLabel: { fontSize: 9, fontWeight: '600', color: C.midGray, marginBottom: 4 },
  detailValue: { fontSize: 12, fontWeight: '700', color: C.softGray },
  noDataWrap: { paddingVertical: 24, alignItems: 'center' },
  noDataText: { fontSize: 12, color: C.softGray },

  // Holiday Detail
  holidayDetailBody: {
    paddingVertical: 4,
  },
  holidayDetailName: {
    fontSize: 18,
    fontWeight: '800',
    color: C.charcoal,
    marginBottom: 10,
  },
  holidayDetailMeta: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  holidayTypeBadge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  holidayTypeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  holidayDetailDesc: {
    fontSize: 12,
    color: C.midGray,
    lineHeight: 18,
    marginTop: 4,
  },
});

export default CalendarScreen;

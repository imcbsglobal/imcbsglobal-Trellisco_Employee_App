import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  Animated, ActivityIndicator,
} from 'react-native';

import Svg, { Path, Rect } from 'react-native-svg';
import { fetchWithAuth } from '../utils/auth';

const BASE_URL = 'https://trellisco.in/api';

const C = {
  charcoal: '#1E293B',
  midGray: '#64748B',
  softGray: '#94A3B8',
  mist: '#E2E8F0',
  offWhite: '#F8FAFC',
  white: '#FFFFFF',
  blue: '#5D6ECC',
  blueLight: '#7B8ADB',
  green: '#2E9B6E',
  red: '#D96060',
  amber: '#D9942E',
  orange: '#D97A3A',
};

type MonthlyStats = {
  present: number;
  half_day: number;
  absent: number;
  leave: number;
  late: number;
  total_hours: string;
  average_hours: string;
};

type RequestCounts = { total: number; approved: number; deny: number; pending: number };

type Holiday = { date: string; name: string; description?: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const formatTimeFromISO = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch { return null; }
};

const AnimatedCount = ({ value, target, style }: { value: Animated.Value; target: number; style: any }) => {
  const [display, setDisplay] = useState('0');
  const animRef = useRef(value);
  animRef.current = value;
  useEffect(() => {
    const id = value.addListener(({ value: v }) => {
      setDisplay(String(Math.round(v)));
    });
    return () => value.removeListener(id);
  }, [value]);
  return <Text style={style}>{display}</Text>;
};

const ReportScreen = () => {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [stats, setStats] = useState<MonthlyStats | null>(null);
  const [reqCounts, setReqCounts] = useState<RequestCounts | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const fetchStats = async (y: number, m: number) => {
    try {
      const res = await fetchWithAuth(`${BASE_URL}/attendance/monthly-stats/?year=${y}&month=${m + 1}`, { method: 'GET' });
      if (res && res.ok) {
        const data = await res.json();
        setStats({
          present: data.present ?? 0,
          half_day: data.half_day ?? 0,
          absent: data.absent ?? 0,
          leave: data.leave ?? 0,
          late: data.late ?? 0,
          total_hours: data.total_hours ?? '0',
          average_hours: data.average_hours ?? '0',
        });
      } else {
        setStats(null);
      }
    } catch {
      setStats(null);
    }
  };

  const fetchRequestStats = async () => {
    try {
      const endpoints = [
        `${BASE_URL}/attendance/leave-requests/`,
        `${BASE_URL}/attendance/late-arrival-requests/`,
        `${BASE_URL}/attendance/early-departure-requests/`,
        `${BASE_URL}/attendance/wfh-requests/`,
      ];
      const results = await Promise.all(endpoints.map(url => fetchWithAuth(url, { method: 'GET' })));
      let total = 0, approved = 0, deny = 0, pending = 0;
      for (const res of results) {
        if (!res || !res.ok) continue;
        const data = await res.json();
        const list: any[] = Array.isArray(data) ? data : (data.results ?? []);
        total += list.length;
        for (const item of list) {
          const s = (item.status ?? '').toLowerCase();
          if (s === 'approved') approved++;
          else if (s === 'rejected' || s === 'denied') deny++;
          else if (s === 'pending') pending++;
        }
      }
      setReqCounts({ total, approved, deny, pending });
    } catch {
      setReqCounts(null);
    }
  };

  const fetchHolidays = async () => {
    try {
      const res = await fetchWithAuth(`${BASE_URL}/master/holidays/`, { method: 'GET' });
      if (res && res.ok) {
        const data = await res.json();
        const list: Holiday[] = Array.isArray(data) ? data : (data.results ?? data.holidays ?? []);
        setHolidays(list);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchStats(year, month), fetchRequestStats(), fetchHolidays()]).finally(() => {
      setLoading(false);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  }, [year, month]);

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  };
  const canGoNext = year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth());

  const barAnims = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0))).current;
  const countAnims = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0))).current;
  const reqCountAnims = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!stats) return;
    const denom = 30;
    const barTargets = [
      (stats.present / denom) * 100,
      (stats.late / denom) * 100,
      (stats.half_day / denom) * 100,
      (stats.leave / denom) * 100,
      (stats.absent / denom) * 100,
    ];
    const countTargets = [
      stats.present, stats.late, stats.half_day, stats.leave, stats.absent,
    ];
    barAnims.forEach((anim, i) => {
      anim.setValue(0);
      Animated.timing(anim, {
        toValue: barTargets[i],
        duration: 800,
        useNativeDriver: false,
      }).start();
    });
    countAnims.forEach((anim, i) => {
      anim.setValue(0);
      Animated.timing(anim, {
        toValue: countTargets[i],
        duration: 800,
        useNativeDriver: false,
      }).start();
    });
  }, [stats]);

  useEffect(() => {
    if (!reqCounts) return;
    const targets = [reqCounts.approved, reqCounts.pending, reqCounts.deny];
    reqCountAnims.forEach((anim, i) => {
      anim.setValue(0);
      Animated.timing(anim, {
        toValue: targets[i],
        duration: 800,
        useNativeDriver: false,
      }).start();
    });
  }, [reqCounts]);

  const upcomingHolidays = holidays
    .filter(h => new Date(h.date) >= new Date())
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 5);

  return (
    <View style={styles.safe}>
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* ── Header ── */}
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Reports</Text>
              <Text style={styles.headerSub}>Your attendance insights</Text>
            </View>
            <View style={styles.headerIconWrap}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                <Rect x="3" y="12" width="4" height="8" rx="1" fill={C.blue} opacity="0.6" />
                <Rect x="10" y="7" width="4" height="13" rx="1" fill={C.blue} opacity="0.8" />
                <Rect x="17" y="3" width="4" height="17" rx="1" fill={C.blue} />
              </Svg>
            </View>
          </View>

          {/* ── Month Picker ── */}
          <View style={styles.monthPicker}>
            <TouchableOpacity onPress={prevMonth} style={styles.arrowBtn} activeOpacity={0.7}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M15 18l-6-6 6-6" stroke={C.charcoal} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>
            <Text style={styles.monthPickerText}>{MONTHS[month]} {year}</Text>
            <TouchableOpacity onPress={nextMonth} style={[styles.arrowBtn, !canGoNext && { opacity: 0.3 }]} activeOpacity={0.7} disabled={!canGoNext}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M9 18l6-6-6-6" stroke={C.charcoal} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={C.blue} />
            </View>
          ) : (
            <>
              {/* ── Attendance Table ── */}
              <View style={styles.tableCard}>
                <View style={styles.tableRow}>
                  <Text style={[styles.tableHeaderCell, { flex: 2 }]}>Status</Text>
                  <Text style={[styles.tableHeaderCell, { flex: 3, textAlign: 'right' }]}>Days</Text>
                </View>
                <View style={styles.tableDivider} />
                {[
                  { label: 'Present', value: stats?.present ?? 0, color: '#2E9B6E' },
                  { label: 'Late', value: stats?.late ?? 0, color: '#D9942E' },
                  { label: 'Half Day', value: stats?.half_day ?? 0, color: '#D97A3A' },
                  { label: 'Leave', value: stats?.leave ?? 0, color: '#5D6ECC' },
                  { label: 'Absent', value: stats?.absent ?? 0, color: '#D96060' },
                ].map((s, i) => (
                    <View key={i} style={styles.tableRow}>
                      <View style={{ flex: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.tableDot, { backgroundColor: s.color }]} />
                        <Text style={styles.tableLabel}>{s.label}</Text>
                      </View>
                      <View style={{ flex: 3, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={styles.progressTrack}>
                          <Animated.View style={[styles.progressFill, { width: barAnims[i].interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }), backgroundColor: s.color }]} />
                        </View>
                        <AnimatedCount value={countAnims[i]} target={s.value} style={styles.tableValue} />
                      </View>
                    </View>
                  ))}
              </View>

              {/* ── Request Summary ── */}
              {reqCounts && (
                <View style={styles.reqSection}>
                  <Text style={styles.sectionTitle}>Request Summary</Text>
                  <View style={styles.reqRow}>
                    <View style={styles.reqPill}>
                      <AnimatedCount value={reqCountAnims[0]} target={reqCounts.approved} style={[styles.reqPillValue, { color: '#2E9B6E' }]} />
                      <Text style={[styles.reqPillLabel, { color: '#2E9B6E' }]}>Approved</Text>
                    </View>
                    <View style={styles.reqPill}>
                      <AnimatedCount value={reqCountAnims[1]} target={reqCounts.pending} style={[styles.reqPillValue, { color: '#D9942E' }]} />
                      <Text style={[styles.reqPillLabel, { color: '#D9942E' }]}>Pending</Text>
                    </View>
                    <View style={styles.reqPill}>
                      <AnimatedCount value={reqCountAnims[2]} target={reqCounts.deny} style={[styles.reqPillValue, { color: '#D96060' }]} />
                      <Text style={[styles.reqPillLabel, { color: '#D96060' }]}>Rejected</Text>
                    </View>
                  </View>
                </View>
              )}

              {/* ── Upcoming Holidays ── */}
              {upcomingHolidays.length > 0 && (
                <View style={styles.holidaySection}>
                  <Text style={styles.sectionTitle}>Upcoming Holidays</Text>
                  {upcomingHolidays.map((h, i) => {
                    const d = new Date(h.date);
                    const dayName = d.toLocaleDateString('en-IN', { weekday: 'short' });
                    const dayNum = d.getDate();
                    const monthName = d.toLocaleDateString('en-IN', { month: 'short' });
                    return (
                      <View key={i} style={styles.holidayItem}>
                        <View style={styles.holidayDateBox}>
                          <Text style={styles.holidayDateDay}>{dayNum}</Text>
                          <Text style={styles.holidayDateMonth}>{monthName}</Text>
                        </View>
                        <View style={styles.holidayInfo}>
                          <Text style={styles.holidayName} numberOfLines={1}>{h.name}</Text>
                          <Text style={styles.holidayDay}>{dayName}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {!stats && !reqCounts && upcomingHolidays.length === 0 && (
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>No data available for this month</Text>
                </View>
              )}

              <View style={{ height: 32 }} />
            </>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.offWhite },
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8 },

  // ── Header ──
  header: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: C.charcoal },
  headerSub: { fontSize: 13, color: C.midGray, marginTop: 2 },
  headerIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center', justifyContent: 'center',
  },

  // ── Month Picker ──
  monthPicker: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 16, marginBottom: 20,
    backgroundColor: C.white, borderRadius: 14,
    paddingVertical: 12, paddingHorizontal: 16,
    borderWidth: 1, borderColor: '#F1F5F9',
  },
  arrowBtn: { padding: 4 },
  monthPickerText: { fontSize: 15, fontWeight: '700', color: C.charcoal, minWidth: 140, textAlign: 'center' },

  // ── Loading ──
  loadingWrap: { paddingVertical: 60, alignItems: 'center' },

  // ── Attendance Table ──
  tableCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    marginBottom: 16,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  tableHeaderCell: {
    fontSize: 11,
    fontWeight: '700',
    color: C.softGray,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  tableDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tableLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
  },
  tableValue: {
    fontSize: 14,
    fontWeight: '700',
    color: C.charcoal,
    minWidth: 28,
    textAlign: 'right',
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },


  // ── Request Summary ──
  reqSection: {
    backgroundColor: C.white, borderRadius: 16,
    borderWidth: 1, borderColor: '#F1F5F9',
    padding: 16, marginBottom: 16,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.charcoal, marginBottom: 12 },
  reqRow: { flexDirection: 'row', gap: 10 },
  reqPill: {
    flex: 1, borderRadius: 12, paddingVertical: 12,
    alignItems: 'center', gap: 4,
    backgroundColor: '#fff',
    borderWidth: 1, borderColor: '#F1F5F9',
  },
  reqPillValue: { fontSize: 20, fontWeight: '800' },
  reqPillLabel: { fontSize: 9, fontWeight: '600' },

  // ── Holidays ──
  holidaySection: {
    backgroundColor: C.white, borderRadius: 16,
    borderWidth: 1, borderColor: '#F1F5F9',
    padding: 16, marginBottom: 16,
  },
  holidayItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#F8FAFC',
  },
  holidayDateBox: {
    width: 40, height: 44, borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center', justifyContent: 'center',
  },
  holidayDateDay: { fontSize: 14, fontWeight: '800', color: C.blue, lineHeight: 16 },
  holidayDateMonth: { fontSize: 8, fontWeight: '700', color: C.blue, textTransform: 'uppercase', marginTop: 0 },
  holidayInfo: { flex: 1 },
  holidayName: { fontSize: 13, fontWeight: '600', color: C.charcoal },
  holidayDay: { fontSize: 10, color: C.softGray, marginTop: 1 },

  // ── Empty ──
  emptyWrap: { paddingVertical: 40, alignItems: 'center' },
  emptyText: { fontSize: 13, color: C.midGray },
});

export default ReportScreen;

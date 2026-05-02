import React, { useState, useRef, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect, Line, LinearGradient, Defs, Stop } from 'react-native-svg';
import RequestScreen from './requestscreen';
import ProfileScreen from './profilescreen';
import { Auth } from '../utils/auth';
import { useNavigation } from '@react-navigation/native';

// ── API ──────────────────────────────────────────────────────
const BASE_URL = 'https://hrms.imcbs.com/api';

const authHeaders = () => {
  const token = Auth.getAccessToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};
const { width } = Dimensions.get('window');

// ── Format ISO timestamp → "HH:MM AM/PM" ─────────────────────
const formatTimeFromISO = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return null;
  }
};

type TodayAttendance = {
  inTime: string | null;
  outTime: string | null;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
};

const fetchTodayAttendance = async (): Promise<TodayAttendance | null> => {
  try {
    const res = await fetch(`${BASE_URL}/attendance/today/`, {
      method: 'GET',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return null;

    const rec = (data.has_checked_in !== undefined)
      ? data
      : (data.attendance ?? (Array.isArray(data) ? data[0] : data));
    if (!rec) return null;

    const hasCheckedIn: boolean  = rec.has_checked_in  === true;
    const hasCheckedOut: boolean = rec.has_checked_out === true;

    const inTime: string | null =
      rec.check_in_time_formatted ??
      rec.check_in_formatted ??
      formatTimeFromISO(rec.check_in_time) ??
      formatTimeFromISO(rec.check_in) ??
      null;

    const outTime: string | null =
      rec.check_out_time_formatted ??
      rec.check_out_formatted ??
      formatTimeFromISO(rec.check_out_time) ??
      formatTimeFromISO(rec.check_out) ??
      null;

    return { inTime, outTime, hasCheckedIn, hasCheckedOut };
  } catch (e: any) {
    return null;
  }
};

// ── Brand Tokens ─────────────────────────────────────────────
const C = Platform.select({
  ios: {
    black:      '#0A0A0A',
    charcoal:   '#1A1A1A',
    graphite:   '#2C2C2C',
    midGray:    '#6B6B6B',
    softGray:   '#ADADAD',
    mist:       '#E8E8E8',
    offWhite:   '#F5F5F5',
    white:      '#FFFFFF',
    blue:       '#1B4FD8',
    blueLight:  '#3B82F6',
    blueBg:     '#EBF1FD',
    blueDark:   '#0F2FA8',
    green:      '#16A34A',
    greenBg:    '#DCFCE7',
    red:        '#DC2626',
    redBg:      '#FEE2E2',
    amber:      '#D97706',
    amberBg:    '#FEF3C7',
  },
  android: {
    black:      '#000000',
    charcoal:   '#212121',
    graphite:   '#424242',
    midGray:    '#757575',
    softGray:   '#BDBDBD',
    mist:       '#E0E0E0',
    offWhite:   '#F5F5F5',
    white:      '#FFFFFF',
    blue:       '#1976D2',
    blueLight:  '#42A5F5',
    blueBg:     '#E3F2FD',
    blueDark:   '#1565C0',
    green:      '#388E3C',
    greenBg:    '#E8F5E8',
    red:        '#D32F2F',
    redBg:      '#FFEBEE',
    amber:      '#F57C00',
    amberBg:    '#FFF8E1',
  },
  default: {
    black:      '#0A0A0A',
    charcoal:   '#1A1A1A',
    graphite:   '#2C2C2C',
    midGray:    '#6B6B6B',
    softGray:   '#ADADAD',
    mist:       '#E8E8E8',
    offWhite:   '#F5F5F5',
    white:      '#FFFFFF',
    blue:       '#1B4FD8',
    blueLight:  '#3B82F6',
    blueBg:     '#EBF1FD',
    blueDark:   '#0F2FA8',
    green:      '#16A34A',
    greenBg:    '#DCFCE7',
    red:        '#DC2626',
    redBg:      '#FEE2E2',
    amber:      '#D97706',
    amberBg:    '#FEF3C7',
  },
});

// ── Greeting helper ───────────────────────────────────────────
const getGreeting = (): string => {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
};
// ── Math Italic Unicode converter ─────────────────────────────
const toMathItalic = (str: string): string => {
  const map: Record<string, string> = {
  A:'𝑨',B:'𝑩',C:'𝑪',D:'𝑫',E:'𝑬',F:'𝑭',G:'𝑮',H:'𝑯',I:'𝑰',
  J:'𝑱',K:'𝑲',L:'𝑳',M:'𝑴',N:'𝑵',O:'𝑶',P:'𝑷',Q:'𝑸',R:'𝑹',
  S:'𝑺',T:'𝑻',U:'𝑼',V:'𝑽',W:'𝑾',X:'𝑿',Y:'𝒀',Z:'𝒁',
  a:'𝒂',b:'𝒃',c:'𝒄',d:'𝒅',e:'𝒆',f:'𝒇',g:'𝒈',h:'𝒉',i:'𝒊',
  j:'𝒋',k:'𝒌',l:'𝒍',m:'𝒎',n:'𝒏',o:'𝒐',p:'𝒑',q:'𝒒',r:'𝒓',
  s:'𝒔',t:'𝒕',u:'𝒖',v:'𝒗',w:'𝒘',x:'𝒙',y:'𝒚',z:'𝒛',
};
  return str.split('').map(c => map[c] ?? c).join('');
};

// ── User helper ───────────────────────────────────────────────
const getUser = () => {
  const u = Auth.getUser();
  const name = u?.username ?? 'User';
  const initials = name.slice(0, 2).toUpperCase();
  return { name, role: u?.role ?? '', avatar: initials };
};

// ── Types ─────────────────────────────────────────────────────
type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  date: string;
  tag: string;
  tagColor: string;
  tagBg: string;
};

type HolidayItem = {
  id: string;
  name: string;
  date: string;
  day: string;
  type: string;
};

// ── Tag helper ────────────────────────────────────────────────
const resolveTag = (priority?: string, tag?: string): { tag: string; tagColor: string; tagBg: string } => {
  const raw = (priority ?? tag ?? 'info').toLowerCase();
  if (raw.includes('urgent') || raw.includes('high'))
    return { tag: 'URGENT', tagColor: C.white, tagBg: C.red };
  if (raw.includes('policy') || raw.includes('medium'))
    return { tag: 'POLICY', tagColor: C.white, tagBg: C.blue };
  return { tag: 'INFO', tagColor: C.white, tagBg: C.graphite };
};

// ── Relative date display ─────────────────────────────────────
const relativeDate = (raw: string): string => {
  try {
    const d = new Date(raw);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffH = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffH < 1) return 'Just now';
    if (diffH < 24) return `${diffH}h ago`;
    if (diffH < 48) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch { return raw; }
};

const formatDate = (raw: string): string => {
  try {
    const d = new Date(raw);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch { return raw; }
};

const getDayName = (raw: string): string => {
  try { return new Date(raw).toLocaleDateString('en-IN', { weekday: 'long' }); }
  catch { return ''; }
};

// ── API fetch: Announcements ──────────────────────────────────
const fetchAnnouncements = async (): Promise<AnnouncementItem[]> => {
  try {
    const res = await fetch(`${BASE_URL}/master/announcements/`, {
      method: 'GET', headers: authHeaders(),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: any[] = Array.isArray(data) ? data : (data.results ?? []);
    return list.map((item: any, idx: number) => ({
      id:    String(item.id ?? idx),
      title: item.title ?? item.name ?? 'Announcement',
      body:  item.description ?? item.body ?? item.content ?? '',
      date:  item.date ?? item.created_at ?? item.published_at ?? '',
      ...resolveTag(item.priority, item.tag),
    }));
  } catch { return []; }
};

// ── API fetch: Holidays ───────────────────────────────────────
const fetchHolidays = async (): Promise<HolidayItem[]> => {
  try {
    const res = await fetch(`${BASE_URL}/master/holidays/`, {
      method: 'GET', headers: authHeaders(),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: any[] = Array.isArray(data) ? data : (data.results ?? []);
    return list.map((item: any, idx: number) => {
      const raw = item.date ?? item.holiday_date ?? '';
      return {
        id:   String(item.id ?? idx),
        name: item.name ?? item.holiday_name ?? 'Holiday',
        date: formatDate(raw),
        day:  item.day ?? getDayName(raw),
        type: item.type ?? item.holiday_type ?? 'National',
      };
    });
  } catch { return []; }
};

// ── SVG Icons ─────────────────────────────────────────────────
const HomeIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill={active ? color : 'none'}>
    <Path
      d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"
      stroke={color}
      strokeWidth={active ? "0" : "1.8"}
      fill={active ? color : 'none'}
      strokeLinejoin="round"
    />
    <Path d="M9 21V12h6v9" stroke={active ? C.white : color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const PlusIcon = ({ color }: { color: string }) => (
  <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth="1.6" />
    <Path d="M12 8v8M8 12h8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ProfileIcon = ({ color, active }: { color: string; active?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" fill={active ? color : 'none'} />
    <Path d="M4 20c0-4 3.582-7 8-7s8 3 8 7"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LogoutIcon = ({ color }: { color: string }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M16 17l5-5-5-5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M21 12H9" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

// ── Greeting Banner Component ─────────────────────────────────
const GreetingBanner = ({ name, onLogout }: { name: string; onLogout: () => void }) => {
  const greeting = getGreeting();

  return (
    <View style={styles.greetingBanner}>
      <View style={styles.greetingTopRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
          <Image
            source={require('../../assets/Trellisco-home.png')}
            style={{ width: 70, height: 70, resizeMode: 'contain' }}
          />
          <View>
            <Text style={styles.greetingLabel}>{greeting.toUpperCase() + ','}</Text>
            <Text style={styles.greetingName} numberOfLines={1} adjustsFontSizeToFit>
              {toMathItalic(name.toUpperCase())}
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={onLogout} activeOpacity={0.7} style={styles.logoutBtn}>
          <LogoutIcon color={C.black} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// ── Main Screen ───────────────────────────────────────────────
const HomeScreen = () => {
  const navigation = useNavigation<any>();
  const [activeTab, setActiveTab]       = useState<'home' | 'request' | 'profile'>('home');
  const [infoTab, setInfoTab]           = useState<'announcements' | 'holidays'>('announcements');
  const [punchedIn, setPunchedIn]       = useState(false);
  const [punchInTime, setPunchInTime]   = useState<string | null>(null);
  const [punchOutTime, setPunchOutTime] = useState<string | null>(null);
  const [punchLoading, setPunchLoading] = useState(false);

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [holidays, setHolidays]           = useState<HolidayItem[]>([]);
  const [annoLoading, setAnnoLoading]     = useState(false);
  const [holLoading, setHolLoading]       = useState(false);
  const [annoError, setAnnoError]         = useState(false);
  const [holError, setHolError]           = useState(false);

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();

    const loadAttendance = async () => {
      const todayKey = new Date().toISOString().slice(0, 10);
      const apiData = await fetchTodayAttendance();
      if (apiData !== null) {
        const { inTime, outTime, hasCheckedIn, hasCheckedOut } = apiData;
        setPunchInTime(inTime);
        setPunchOutTime(outTime);
        setPunchedIn(hasCheckedIn && !hasCheckedOut);
        try {
          await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime, hasCheckedIn, hasCheckedOut }));
        } catch {}
        return;
      }
      try {
        const cached = await AsyncStorage.getItem(`punch_${todayKey}`);
        if (cached) {
          const { inTime, outTime, hasCheckedIn, hasCheckedOut } = JSON.parse(cached);
          setPunchInTime(inTime ?? null);
          setPunchOutTime(outTime ?? null);
          if (hasCheckedIn !== undefined) {
            setPunchedIn(hasCheckedIn && !hasCheckedOut);
          } else {
            setPunchedIn(!!inTime && !outTime);
          }
        }
      } catch {}
    };
    loadAttendance();

    setAnnoLoading(true);
    setAnnoError(false);
    fetchAnnouncements()
      .then(data => { setAnnouncements(data); if (data.length === 0) setAnnoError(true); })
      .catch(() => setAnnoError(true))
      .finally(() => setAnnoLoading(false));

    setHolLoading(true);
    setHolError(false);
    fetchHolidays()
      .then(data => { setHolidays(data); if (data.length === 0) setHolError(true); })
      .catch(() => setHolError(true))
      .finally(() => setHolLoading(false));
  }, []);

  const handlePunch = async () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const endpoint = punchedIn
      ? `${BASE_URL}/attendance/check-out/`
      : `${BASE_URL}/attendance/check-in/`;

    setPunchLoading(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errors = data?.non_field_errors ?? [];
        const alreadyIn  = errors.some((e: string) => e.toLowerCase().includes('already checked in'));
        const alreadyOut = errors.some((e: string) => e.toLowerCase().includes('already checked out'));
        if (alreadyIn || alreadyOut) {
          const todayData = await fetchTodayAttendance();
          if (todayData) {
            const { inTime, outTime, hasCheckedIn, hasCheckedOut } = todayData;
            setPunchInTime(inTime);
            setPunchOutTime(outTime);
            setPunchedIn(hasCheckedIn && !hasCheckedOut);
            const todayKey = new Date().toISOString().slice(0, 10);
            try {
              await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime, hasCheckedIn, hasCheckedOut }));
            } catch {}
          }
          return;
        }
        const msg = data?.detail || data?.message || (errors[0] ?? `Error ${res.status}`);
        Alert.alert('Error', msg);
        return;
      }

      const rec = data.attendance ?? data;
      const todayKey = new Date().toISOString().slice(0, 10);
      if (!punchedIn) {
        const inTime =
          rec.check_in_time_formatted ?? rec.check_in_formatted ?? rec.check_in ?? timeStr;
        setPunchedIn(true);
        setPunchInTime(inTime);
        setPunchOutTime(null);
        try {
          await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime, outTime: null }));
        } catch {}
      } else {
        const outTime =
          rec.check_out_time_formatted ?? rec.check_out_formatted ?? rec.check_out ?? timeStr;
        setPunchedIn(false);
        setPunchOutTime(outTime);
        try {
          const existing = await AsyncStorage.getItem(`punch_${todayKey}`);
          const prev = existing ? JSON.parse(existing) : {};
          await AsyncStorage.setItem(`punch_${todayKey}`, JSON.stringify({ inTime: prev.inTime, outTime }));
        } catch {}
      }
    } catch (e: any) {
      Alert.alert('Network Error', e.message);
    } finally {
      setPunchLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: () => {
            Auth.clear();
            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          },
        },
      ],
    );
  };

  const user = getUser();

  const NAV_ITEMS = [
    { key: 'home',    label: 'Home',    Icon: HomeIcon },
    { key: 'request', label: 'Request', Icon: PlusIcon },
    { key: 'profile', label: 'Profile', Icon: ProfileIcon },
  ] as const;

  // ── Render ────────────────────────────────────────────────
  return (
<SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
  <StatusBar barStyle="dark-content" backgroundColor={C.white} />

  {activeTab === 'request' ? (
    <RequestScreen />
  ) : activeTab === 'profile' ? (
    <ProfileScreen />
  ) : (
    <>
      {/* ── Greeting Banner outside ScrollView ── */}
      <GreetingBanner name={user.name} onLogout={handleLogout} />

      <Animated.ScrollView
        style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

          {/* ── Punch Card ── */}
          <View style={styles.punchCard}>
            <View style={styles.punchTimesRow}>
              <View style={styles.punchTimeCol}>
                <Text style={styles.punchTimeLabel}>PUNCH IN</Text>
                <Text style={[styles.punchTimeValue, { color: C.black }]}>
                  {punchInTime ?? '--:--'}
                </Text>
              </View>

              <View style={styles.punchDivider} />

              <View style={[styles.punchTimeCol, { alignItems: 'flex-end' }]}>
                <Text style={styles.punchTimeLabel}>PUNCH OUT</Text>
                <Text style={[styles.punchTimeValue, { color: C.softGray }]}>
                  {punchOutTime ?? '--:--'}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.punchBtn, punchedIn && styles.punchBtnOut]}
              onPress={handlePunch}
              activeOpacity={0.85}
              disabled={punchLoading}
            >
              {punchLoading ? (
                <ActivityIndicator color={C.white} />
              ) : (
                <Text style={styles.punchBtnText}>
                  {punchedIn ? 'Punch Out' : 'Punch In'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* ── Announcements / Holidays Toggle ── */}
          <View style={styles.infoSection}>
            <View style={styles.toggleBar}>
              <TouchableOpacity
                style={[styles.toggleBtn, infoTab === 'announcements' && styles.toggleBtnActive]}
                onPress={() => setInfoTab('announcements')}
                activeOpacity={0.8}
              >
                <Text style={[styles.toggleBtnText, infoTab === 'announcements' && styles.toggleBtnTextActive]}>
                  ANNOUNCEMENTS
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toggleBtn, infoTab === 'holidays' && styles.toggleBtnActive]}
                onPress={() => setInfoTab('holidays')}
                activeOpacity={0.8}
              >
                <Text style={[styles.toggleBtnText, infoTab === 'holidays' && styles.toggleBtnTextActive]}>
                  HOLIDAYS
                </Text>
              </TouchableOpacity>
            </View>

            {infoTab === 'announcements' && (
              <>
                {annoLoading ? (
                  <View style={styles.loadingWrap}>
                    <ActivityIndicator size="small" color={C.blue} />
                  </View>
                ) : annoError || announcements.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Text style={styles.emptyText}>No announcements available</Text>
                  </View>
                ) : (
                  announcements.map((item, idx) => (
                    <View
                      key={item.id}
                      style={[styles.annoCard, idx < announcements.length - 1 && styles.annoCardBorder]}
                    >
                      <View style={styles.annoMeta}>
                        <View style={[styles.annoTagPill, { backgroundColor: item.tagBg }]}>
                          <Text style={[styles.annoTagText, { color: item.tagColor }]}>{item.tag}</Text>
                        </View>
                        <Text style={styles.annoTime}>{relativeDate(item.date)}</Text>
                      </View>
                      <Text style={styles.annoTitle}>{item.title}</Text>
                      <Text style={styles.annoBody} numberOfLines={3}>{item.body}</Text>
                    </View>
                  ))
                )}
              </>
            )}

            {infoTab === 'holidays' && (
              <>
                {holLoading ? (
                  <View style={styles.loadingWrap}>
                    <ActivityIndicator size="small" color={C.blue} />
                  </View>
                ) : holError || holidays.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Text style={styles.emptyText}>No holidays available</Text>
                  </View>
                ) : (
                  holidays.map((item, idx) => (
                    <View
                      key={item.id}
                      style={[styles.holRow, idx < holidays.length - 1 && styles.holRowBorder]}
                    >
                      <View style={styles.holDateBadge}>
                        <Text style={styles.holDateDay}>
                          {item.date.split(' ')[1]?.replace(',', '') ?? '--'}
                        </Text>
                        <Text style={styles.holDateMonth}>
                          {item.date.split(' ')[0]?.toUpperCase() ?? ''}
                        </Text>
                      </View>
                      <View style={styles.holInfo}>
                        <Text style={styles.holName}>{item.name}</Text>
                        <Text style={styles.holDay}>{item.day}</Text>
                      </View>
                      <View style={[
                        styles.holTypePill,
                        { backgroundColor: item.type === 'National' ? C.blueBg : C.amberBg },
                      ]}>
                        <Text style={[
                          styles.holTypeText,
                          { color: item.type === 'National' ? C.blue : C.amber },
                        ]}>
                          {item.type}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </>
            )}
          </View>

          <View style={{ height: 24 }} />
        </Animated.ScrollView>
         </>
      )}

      {/* ── Enhanced Bottom Navigation ── */}
      <View style={styles.bottomNav}>
        {NAV_ITEMS.map(({ key, label, Icon }) => {
          const active = activeTab === key;
          const isCenter = key === 'request';

          if (isCenter) {
            return (
              <TouchableOpacity
                key={key}
                style={styles.navItem}
                onPress={() => setActiveTab(key)}
                activeOpacity={0.8}
              >
                {active && <View style={styles.navActiveIndicator} />}
                <Icon color={active ? C.black : C.softGray} />
                <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          }

          return (
            <TouchableOpacity
              key={key}
              style={styles.navItem}
              onPress={() => setActiveTab(key)}
              activeOpacity={0.8}
            >
              {active && <View style={styles.navActiveIndicator} />}
              <Icon color={active ? C.black : C.softGray} active={active} />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
};

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.white,
  },

  scroll: {
    flex: 1,
    backgroundColor: C.white,
  },
  scrollContent: {
    paddingBottom: 12,
     paddingTop: 22,
  },

  // ── Greeting Banner ──
 greetingBanner: {
  backgroundColor: C.white,
  paddingHorizontal: 12,
  paddingTop: Platform.OS === 'ios' ? 8 : 8,
  paddingBottom: 16,
  marginBottom: 0,
},
greetingTopRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: 6,
},
  greetingLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: C.midGray,
    letterSpacing: 1.5,
    marginBottom: 2,
  },
greetingName: {
  fontSize: 20,
  fontWeight: '900',
  color: C.blue,
  letterSpacing: 2,
  flexShrink: 1,
  marginTop: 0,
},
   logoutBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Punch Card ──
  punchCard: {
    backgroundColor: C.white,
    borderRadius: Platform.OS === 'ios' ? 16 : 8,
    borderWidth: 1,
    borderColor: C.mist,
    marginHorizontal: 16,
    marginTop: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    marginBottom: 14,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  punchTimesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  punchDivider: {
    width: 1,
    height: 34,
    backgroundColor: C.mist,
  },
  punchTimeCol: {
    alignItems: 'flex-start',
    gap: 3,
    flex: 1,
  },
  punchTimeLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: C.softGray,
    letterSpacing: 1.4,
  },
  punchTimeValue: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  punchBtn: {
    backgroundColor: C.blue,
    borderRadius: Platform.OS === 'ios' ? 10 : 8,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  punchBtnOut: {
    backgroundColor: C.red,
    shadowColor: C.red,
  },
  punchBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.white,
    letterSpacing: 0.3,
  },

  // ── Info Section ──
  infoSection: {
    paddingHorizontal: 16,
  },

  toggleBar: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderRadius: Platform.OS === 'ios' ? 50 : 24,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.mist,
  },
  toggleBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 50,
  },
  toggleBtnActive: {
    backgroundColor: C.black,
  },
  toggleBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.softGray,
    letterSpacing: 0.8,
  },
  toggleBtnTextActive: {
    color: C.white,
  },

  loadingWrap: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyWrap: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: C.softGray,
  },

  annoCard: {
    paddingVertical: 16,
    backgroundColor: C.white,
    borderRadius: Platform.OS === 'ios' ? 12 : 8,
    marginBottom: 8,
    paddingHorizontal: 16,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  annoCardBorder: {
    // using card style instead of border
  },
  annoMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  annoTagPill: {
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  annoTagText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  annoTime: {
    fontSize: 11,
    color: C.softGray,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  annoTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: C.black,
    lineHeight: 21,
    marginBottom: 5,
  },
  annoBody: {
    fontSize: 13,
    color: C.midGray,
    lineHeight: 19,
  },

  holRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 14,
    backgroundColor: C.white,
    borderRadius: Platform.OS === 'ios' ? 12 : 8,
    marginBottom: 8,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  holRowBorder: {
    // using card style
  },
  holDateBadge: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holDateDay: {
    fontSize: 15,
    fontWeight: '800',
    color: C.blue,
    lineHeight: 17,
  },
  holDateMonth: {
    fontSize: 8,
    fontWeight: '700',
    color: C.blueLight,
    letterSpacing: 0.5,
  },
  holInfo: {
    flex: 1,
  },
  holName: {
    fontSize: 13,
    fontWeight: '700',
    color: C.black,
    marginBottom: 2,
  },
  holDay: {
    fontSize: 11,
    color: C.midGray,
    fontWeight: '500',
  },
  holTypePill: {
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  holTypeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  // ── Bottom Navigation (Enhanced) ──
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.mist,
    paddingBottom: Platform.OS === 'ios' ? 1 : 6,
    paddingTop: 1,
    paddingHorizontal: 8,
    alignItems: 'flex-end',
     marginTop: 16,

  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingBottom: 2,
    gap: 3,
    position: 'relative',
  },
  navItemCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Platform.OS === 'ios' ? 2 : 2,
  },
  navCenterBtn: {
    width: 48,
    height: 48,
    borderRadius: Platform.OS === 'ios' ? 14 : 24,
    backgroundColor: C.charcoal,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  navCenterBtnActive: {
    backgroundColor: C.black,
    shadowColor: C.black,
    shadowOpacity: 0.25,
  },
  navActiveIndicator: {
    position: 'absolute',
    top: 0,
    width: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: C.black,
  },
  navLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: C.softGray,
    letterSpacing: 0.3,
  },
  navLabelActive: {
    color: C.black,
    fontWeight: '700',
  },
});

export default HomeScreen;
import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import Svg, { Path, Circle, Rect, Line } from 'react-native-svg';
import { Auth } from '../utils/auth';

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
  },
});

// ── API Types ─────────────────────────────────────────────────
interface ProfileData {
  username: string;
  email: string;
  role: string;
  profile_image: string | null;
  work_location: string;
}

// ── Work location label map ───────────────────────────────────
const WORK_LOCATION_LABELS: Record<string, string> = {
  IN_OFFICE: 'In Office',
  REMOTE:    'Remote',
  HYBRID:    'Hybrid',
};



// ── Icons ─────────────────────────────────────────────────────
const MailIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Rect x="2" y="4" width="20" height="16" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M2 8l10 6 10-6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);
const MapPinIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"
      stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Circle cx="12" cy="9" r="2.5" stroke={color} strokeWidth="1.8" />
  </Svg>
);
const UserIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" />
    <Path d="M4 20c0-4 3.58-7 8-7s8 3 8 7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);
const ShieldIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2l8 3v5c0 5-3.5 9.74-8 11-4.5-1.26-8-6-8-11V5l8-3z"
      stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
  </Svg>
);
const EditIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

// ── Sub-components ────────────────────────────────────────────
const SectionHeader = ({ title }: { title: string }) => (
  <View style={styles.sectionHeader}>
    <View style={styles.sectionAccent} />
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
);

const InfoRow = ({
  icon, label, value, last = false,
}: {
  icon: React.ReactNode; label: string; value: string; last?: boolean;
}) => (
  <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
    <View style={styles.infoRowLeft}>
      <View style={styles.infoIcon}>{icon}</View>
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

// ── Main Component ────────────────────────────────────────────
const ProfileScreen = () => {
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  const [profile, setProfile]   = useState<ProfileData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  // ── Fetch profile ──────────────────────────────────────────
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = Auth.getAccessToken();
        const response = await fetch('https://hrms.imcbs.com/api/profile/', {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (!response.ok) {
          throw new Error(`Server error: ${response.status}`);
        }

        const json = await response.json();

        // Pick only the fields we need
        setProfile({
          username:      json.username,
          email:         json.email,
          role:          json.role,
          profile_image: json.profile_image,
          work_location: json.work_location,
        });
      } catch (err: any) {
        setError(err.message ?? 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  // ── Entrance animation (runs after data loads) ─────────────
  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 480, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 460, useNativeDriver: true }),
      ]).start();
    }
  }, [loading]);

  // ── Loading state ──────────────────────────────────────────
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={C.blue} />
        <Text style={styles.loadingText}>Loading profile…</Text>
      </View>
    );
  }

  // ── Error state ────────────────────────────────────────────
  if (error || !profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error ?? 'Something went wrong'}</Text>
      </View>
    );
  }

  // ── Derived display values ─────────────────────────────────
  const displayName     = profile.username;
  const initials        = profile.username
    .split('.')
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('');
  const workLocationLabel = WORK_LOCATION_LABELS[profile.work_location] ?? profile.work_location;

  return (
    <Animated.ScrollView
      style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >

      {/* ── Hero Card ─────────────────────────────────── */}
      <View style={styles.heroCard}>

        {/* Black top */}
        <View style={styles.heroBlackTop}>
          <View style={styles.heroTopLine} />

          {/* Role badge — top right */}
          <View style={styles.empBadge}>
            <Text style={styles.empBadgeText}>{profile.role}</Text>
          </View>

          {/* Avatar — profile image or initials fallback */}
          <View style={styles.avatarOuter}>
            {profile.profile_image ? (
              <Image
                source={{ uri: profile.profile_image }}
                style={styles.avatarImage}
              />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            )}
            <View style={styles.onlineDot} />
          </View>

          <Text style={styles.heroName}>{displayName}</Text>
          <Text style={styles.heroRole}>{profile.email}</Text>

          {/* Work location pill */}
          <View style={styles.deptPill}>
            <Text style={styles.deptPillText}>{workLocationLabel}</Text>
          </View>
        </View>

        
      </View>

      {/* ── Profile Details ───────────────────────────── */}
      <View style={styles.card}>
        <SectionHeader title="Profile Details" />
        <InfoRow
          icon={<UserIcon color={C.blue} />}
          label="Username"
          value={profile.username}
        />
        <InfoRow
          icon={<MailIcon color={C.blue} />}
          label="Email"
          value={profile.email}
        />
        <InfoRow
          icon={<ShieldIcon color={C.blue} />}
          label="Role"
          value={profile.role}
        />
        <InfoRow
          icon={<MapPinIcon color={C.blue} />}
          label="Work Location"
          value={workLocationLabel}
          last
        />
      </View>

     
      <View style={{ height: 24 }} />
    </Animated.ScrollView>
  );
};

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({

  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.offWhite,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: C.midGray,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    color: C.red,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 24,
  },

  scroll: {
    flex: 1,
    backgroundColor: C.offWhite,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },

  // ── Hero ──
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 6,
  },
  heroBlackTop: {
    backgroundColor: C.black,
    alignItems: 'center',
    paddingTop: 22,
    paddingBottom: 28,
    paddingHorizontal: 16,
  },
  heroTopLine: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: 3,
    backgroundColor: C.blue,
  },
  empBadge: {
    position: 'absolute',
    top: 14, right: 14,
    backgroundColor: 'rgba(27,79,216,0.25)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(27,79,216,0.35)',
  },
  empBadgeText: {
    fontSize: 10,
    color: C.blueLight,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  avatarOuter: {
    width: 86, height: 86,
    borderRadius: 43,
    borderWidth: 2.5,
    borderColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 81,
    height: 81,
    borderRadius: 40.5,
  },
  avatarCircle: {
    width: 78, height: 78,
    borderRadius: 39,
    backgroundColor: C.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '800',
    color: C.white,
    letterSpacing: 1,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 3, right: 3,
    width: 15, height: 15,
    borderRadius: 7.5,
    backgroundColor: C.green,
    borderWidth: 2.5,
    borderColor: C.black,
  },
  heroName: {
    fontSize: 20,
    fontWeight: '800',
    color: C.white,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  heroRole: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    fontWeight: '500',
    marginBottom: 14,
  },
  deptPill: {
    backgroundColor: 'rgba(27,79,216,0.25)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(27,79,216,0.4)',
  },
  deptPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.blueLight,
    letterSpacing: 0.3,
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: C.white,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    gap: 5,
  },
  statCellBorder: {
    borderRightWidth: 1,
    borderRightColor: C.mist,
  },
  statValueWrap: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 9,
    color: C.softGray,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.2,
    lineHeight: 13,
  },

  // ── Info Cards ──
  card: {
    backgroundColor: C.white,
    borderRadius: 20,
    marginBottom: 16,
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 12,
    backgroundColor: C.black,
  },
  sectionAccent: {
    width: 3, height: 14,
    borderRadius: 2,
    backgroundColor: C.blue,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: C.white,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    backgroundColor: C.white,
  },
  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: C.mist,
  },
  infoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  infoIcon: {
    width: 30, height: 30,
    borderRadius: 9,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(27,79,216,0.12)',
  },
  infoLabel: {
    fontSize: 12,
    color: C.midGray,
    fontWeight: '500',
    flex: 1,
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '700',
    color: C.charcoal,
    textAlign: 'right',
    maxWidth: '52%',
    lineHeight: 17,
  },

  // ── Edit button ──
  editBtn: {
    backgroundColor: C.black,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 4,
    borderWidth: 1.5,
    borderColor: C.blue,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  editBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: C.white,
    letterSpacing: 0.4,
  },
});

export default ProfileScreen;
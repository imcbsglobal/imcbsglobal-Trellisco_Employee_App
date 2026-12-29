import React, { useRef, useEffect, useState, useCallback } from 'react';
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
  Alert,
  TextInput,
  Modal,
  RefreshControl,
  KeyboardAvoidingView,
} from 'react-native';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth, fetchWithAuth } from '../utils/auth';
import { License } from '../utils/license';
import { PushNotifications } from '../utils/notifications';
import { useNavigation } from '@react-navigation/native';
import Skeleton from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import { fetchLocationTrackingConsent } from '../services/locationTracking/locationTrackingApi';
import {
  flushLocationTrackingNow,
  getLocationTrackingStatus,
  hasRequiredLocationPermissions,
  reconcileLocationTracking,
} from '../services/locationTracking/locationTrackingService';
import { LocationTrackingConsent, LocationTrackingDebugState } from '../services/locationTracking/locationTrackingTypes';


const C = {
  charcoal:  '#1A1A1A',
  midGray:   '#6B7280',
  softGray:  '#9CA3AF',
  mist:      '#E5E7EB',
  offWhite:  '#F7F8FA',
  white:     '#FFFFFF',
  blue:      '#2563EB',
  blueBg:    '#EFF4FF',
};

interface ProfileData {
  username: string;
  email: string;
  role: string;
  profile_image: string | null;
  work_location: string;
}

interface LocationTrackingDetails {
  consent: LocationTrackingConsent;
  permissionsGranted: boolean;
  debug: LocationTrackingDebugState | null;
}

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: 'How do I check in and check out?',
    a: 'Tap "Punch In" when you arrive at the office and "Punch Out" when you leave, from the Home screen. Your times are recorded and shown on the attendance card.',
  },
  {
    q: 'Why does check-in need my location?',
    a: 'Punching in and out records your GPS location for office geo-tagging. Make sure location access is enabled for the app, otherwise punching will not work.',
  },
  {
    q: 'What if I get "Already checked in" or "Already checked out"?',
    a: 'You can only punch in and out once per day from the app, so duplicate punches are blocked automatically. If your admin has set the company to Normal punch mode (instead of Hybrid), this one-per-day rule applies for manual punches. If the recorded time looks incorrect, contact HR to fix it.',
  },
  {
    q: 'What if I forgot to punch in or out?',
    a: 'If you forgot to punch in or out, go to the Requests tab, tap More, and choose Regularize Attendance to submit the correction for approval. You can also submit a "Late / Early" request to explain a late arrival or early departure.',
  },
  {
    q: 'How do I apply for leave?',
    a: 'Open the Requests tab, choose "Leave", pick the leave type, select Full Day or Half Day, add a reason, and submit. The request will be reviewed by the approver.',
  },
  {
    q: 'What request types are available?',
    a: 'You can raise Leave, Late/Early, WFH, and Salary requests from the Requests tab.',
  },
  {
    q: 'How do I check my request status?',
    a: 'Open the Requests tab and filter by category. Each request shows its current status (Pending, Approved, or Rejected), and it updates as the approver takes action.',
  },
];

const WHATS_NEW: string[] = [
  'Holiday alerts: a popup now lets you know when holiday.',
  'New profile screen with a cleaner header and quick account actions.',
  'Faster loading and smoother animations across the app.',
  'Minor bug fixes and performance improvements.',
  'Company branding on the Home screen with your organization logo and name.',
];

const LockIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="5" y="11" width="14" height="10" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const EyeIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.8" />
  </Svg>
);

const EyeOffIcon = ({ color, size = 14 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M1 1l22 22" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const ChevronIcon = ({ color, open }: { color: string; open: boolean }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" style={open && { transform: [{ rotate: '180deg' }] }}>
    <Path d="M6 9l6 6 6-6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronRightIcon = ({ color }: { color: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path d="M9 6l6 6-6 6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CloseIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

const ShieldIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2l8 3.5v5.7c0 5-3.4 8.6-8 10.8-4.6-2.2-8-5.8-8-10.8V5.5L12 2z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M12 8v4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Circle cx="12" cy="15.5" r="0.5" fill={color} />
  </Svg>
);

const SparkleIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M19 15l.9 2.6L22.5 18.5l-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9L19 15z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
  </Svg>
);

const SignOutIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M16 17l5-5-5-5M21 12H9" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const TrashIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M10 11v6M14 11v6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LocationIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Circle cx="12" cy="10" r="2.5" stroke={color} strokeWidth="1.8" />
  </Svg>
);

const ProfileScreen = () => {
  const navigation = useNavigation<any>();
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const [profile, setProfile]   = useState<ProfileData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [logouting, setLogouting] = useState(false);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [openDevToken, setOpenDevToken] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [devTokenLoading, setDevTokenLoading] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [locationTrackingDetails, setLocationTrackingDetails] = useState<LocationTrackingDetails | null>(null);
  const [openLocationTracking, setOpenLocationTracking] = useState(false);
  const [locationActionLoading, setLocationActionLoading] = useState(false);
  const [showRemoveLicenseModal, setShowRemoveLicenseModal] = useState(false);

  const handleSavePassword = async () => {
    setPwError(null);
    setPwSuccess(null);
    if (!currentPassword) {
      setPwError('Current password is required');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPwError('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match');
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetchWithAuth('https://trellisco.in/api/change-password/', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });
      if (!res) {
        setPwError('Session expired. Please sign in again.');
        setTimeout(() => {
          Auth.clear();
          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        }, 1500);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.current_password?.[0] || data?.new_password?.[0] || data?.error || data?.detail || data?.message || 'Failed to update password';
        setPwError(msg);
        return;
      }
      setPwSuccess('Password updated successfully!');
      setTimeout(() => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setShowPasswordFields(false);
        setPwSuccess(null);
      }, 1200);
    } catch {
      setPwError('Connection issue. Please try again.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleRemoveLicense = () => {
    setShowRemoveLicenseModal(true);
  };

  const confirmRemoveLicense = async () => {
    setShowRemoveLicenseModal(false);
    setLogouting(true);
    try {
      await License.logout();
    } catch {}
    Auth.clear();
    navigation.reset({ index: 0, routes: [{ name: 'LicenseActivation' }] });
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    setShowLogoutModal(false);
    Auth.clear();
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const fetchProfile = useCallback(async () => {
    try {
      const response = await fetchWithAuth('https://trellisco.in/api/profile/', { method: 'GET' });
      if (!response) throw new Error('Session expired. Please log in again.');
      if (!response.ok) throw new Error(`Server error: ${response.status}`);
      const json = await response.json();
      const rawImage: string | null = json.employee_profile_image ?? json.profile_image ?? null;
      setProfile({
        username:      json.username,
        email:         json.email,
        role:          json.role,
        profile_image: rawImage
          ? (rawImage.startsWith('http')
              ? rawImage
              : `https://trellisco.in${rawImage.startsWith('/') ? '' : '/'}${rawImage}`)
          : null,
        work_location: json.work_location,
      });

      if (!Auth.isDemoUser()) {
        await reconcileLocationTracking();
        const trackingConsent = await fetchLocationTrackingConsent();
        if (
          trackingConsent &&
          trackingConsent.feature_enabled === true &&
          trackingConsent.is_marketing_employee === true &&
          trackingConsent.out_of_office === true &&
          trackingConsent.active_attendance === true
        ) {
          const permissionsGranted = await hasRequiredLocationPermissions();
          const debug = await getLocationTrackingStatus();
          setLocationTrackingDetails({
            consent: trackingConsent,
            permissionsGranted,
            debug,
          });
        } else {
          setLocationTrackingDetails(null);
        }
      } else {
        setLocationTrackingDetails(null);
      }
      setError(null);
    } catch (err: any) {
      setError(err.message ?? 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchProfile();
    setRefreshing(false);
  }, [fetchProfile]);

  const refreshLocationTracking = useCallback(async () => {
    if (locationActionLoading) return;
    setLocationActionLoading(true);
    try {
      await reconcileLocationTracking();
      await fetchProfile();
    } finally {
      setLocationActionLoading(false);
    }
  }, [fetchProfile, locationActionLoading]);

  const sendLocationNow = useCallback(async () => {
    if (locationActionLoading) return;
    setLocationActionLoading(true);
    try {
      await flushLocationTrackingNow();
      await fetchProfile();
    } finally {
      setLocationActionLoading(false);
    }
  }, [fetchProfile, locationActionLoading]);

  const toggleDevToken = useCallback(async () => {
    if (openDevToken) {
      setOpenDevToken(false);
      return;
    }
    setOpenDevToken(true);
    if (devToken) return;
    setDevTokenLoading(true);
    try {
      const deviceId = License.getDeviceId();
      let token = deviceId ? await PushNotifications.getStoredToken(deviceId) : null;
      if (!token && deviceId) {
        token = await PushNotifications.register(deviceId);
      }
      setDevToken(token);
    } catch {
      setDevToken(null);
    } finally {
      setDevTokenLoading(false);
    }
  }, [openDevToken, devToken]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]).start();
    }
  }, [loading]);
  const formatDebugText = (value?: string | null) => {
    if (!value) return null;
    const raw = value.trim();
    const jsonStart = raw.indexOf('{');
    const jsonEnd = raw.lastIndexOf('}');
    const maybeJson = jsonStart >= 0 && jsonEnd > jsonStart ? raw.slice(jsonStart, jsonEnd + 1) : raw;
    try {
      const parsed = JSON.parse(maybeJson);
      if (typeof parsed === 'string') return parsed;
      if (parsed && typeof parsed === 'object') {
        const parts: string[] = [];
        for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
          const label = key.replace(/_/g, ' ');
          if (Array.isArray(val)) {
            const msgs = val.filter((v) => typeof v === 'string').join(', ');
            if (msgs) parts.push(`${label}: ${msgs}`);
          } else if (typeof val === 'string' && val.trim()) {
            parts.push(`${label}: ${val}`);
          }
        }
        if (parts.length > 0) {
          const prefix = jsonStart > 0 ? raw.slice(0, jsonStart).trim() : '';
          return prefix ? `${prefix} ${parts.join('. ')}` : parts.join('. ');
        }
      }
    } catch {}
    return raw;
  };
  const formatPostDiagnostics = (
    attemptAt?: string | null,
    result?: string | null,
    status?: number | null,
    errorText?: string | null,
    nextUpdateAt?: string | null,
  ) => {
    if (!attemptAt && !result) return 'No POST attempt recorded';
    return [
      attemptAt ? new Date(attemptAt).toLocaleString() : null,
      result,
      status != null ? `HTTP ${status}` : null,
      nextUpdateAt ? `next update ${new Date(nextUpdateAt).toLocaleString()}` : null,
      errorText ? formatDebugText(errorText) : null,
    ].filter(Boolean).join(' · ');
  };
  if (loading) {
    return (
      <View style={styles.centered}>
        <Skeleton width={88} height={88} borderRadius={44} style={{ marginBottom: 16 }} />
        <Skeleton width={140} height={20} borderRadius={4} style={{ marginBottom: 8 }} />
        <Skeleton width={180} height={12} borderRadius={4} style={{ marginBottom: 14 }} />
        <Skeleton width={70} height={22} borderRadius={12} style={{ marginBottom: 28 }} />
        <Skeleton height={140} width="100%" borderRadius={16} style={{ marginBottom: 12 }} />
        <Skeleton height={50} width="100%" borderRadius={16} />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={styles.centered}>
        <ErrorState message={error ?? 'Something went wrong'} onRetry={fetchProfile} />
      </View>
    );
  }

  const initials = profile.username
    .split('.')
    .map((w: string) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <>
    <Animated.ScrollView
      style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.blue]} tintColor={C.blue} />}
    >
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.avatarCircle}>
          {profile.profile_image ? (
            <Image source={{ uri: profile.profile_image }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>{initials}</Text>
          )}
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{profile.username}</Text>
          <Text style={styles.headerEmail} numberOfLines={1}>{profile.email}</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={handleRemoveLicense} activeOpacity={0.7} disabled={logouting} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            {logouting ? (
              <ActivityIndicator color="#DC2626" size="small" />
            ) : (
              <TrashIcon color="#DC2626" size={18} />
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleLogout} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <SignOutIcon color="#DC2626" size={18} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Account ── */}
      <Text style={styles.sectionLabel}>Account</Text>
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => { setShowPasswordFields(true); setPwError(null); setPwSuccess(null); }}
          activeOpacity={0.6}
        >
          <View style={styles.menuLeft}>
            <View style={styles.menuIcon}><ShieldIcon color={C.blue} /></View>
            <View style={styles.menuText}>
              <Text style={styles.menuLabel}>Change Password</Text>
              <Text style={styles.menuSub}>Keep your account secure</Text>
            </View>
          </View>
          <ChevronRightIcon color={C.softGray} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => setShowWhatsNew(true)}
          activeOpacity={0.6}
        >
          <View style={styles.menuLeft}>
            <View style={styles.menuIcon}><SparkleIcon color={C.blue} /></View>
            <View style={styles.menuText}>
              <Text style={styles.menuLabel}>What's New?</Text>
              <Text style={styles.menuSub}>See the latest updates</Text>
            </View>
          </View>
          <ChevronRightIcon color={C.softGray} />
        </TouchableOpacity>
      </View>

      {locationTrackingDetails && (
        <>
          <Text style={styles.sectionLabel}>Location Tracking</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => setOpenLocationTracking((open) => !open)}
              activeOpacity={0.6}
            >
              <View style={styles.menuLeft}>
                <View style={styles.menuIcon}>
                  <LocationIcon color={C.blue} size={18} />
                </View>
                <View style={styles.menuText}>
                  <Text style={styles.menuLabel}>
                    {locationTrackingDetails.consent.consented
                      ? locationTrackingDetails.permissionsGranted
                        ? 'Tracking Active'
                        : 'Tracking Inactive'
                      : 'Consent Needed'}
                  </Text>
                  <Text style={styles.menuSub}>
                    {locationTrackingDetails.consent.consented
                      ? locationTrackingDetails.permissionsGranted
                        ? `Updates approximately every ${locationTrackingDetails.consent.interval_minutes} minutes`
                        : 'Location permission is missing'
                      : 'No location is collected until you consent'}
                  </Text>
                </View>
              </View>
              <ChevronIcon
                color={openLocationTracking ? C.blue : C.softGray}
                open={openLocationTracking}
              />
            </TouchableOpacity>
            {openLocationTracking && (
              <>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Employee Consent</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.consent.consented ? 'Granted' : 'Not granted'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Location Permission</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.permissionsGranted ? 'Foreground and background granted' : 'Foreground or background missing'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Tracking Task</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.debug?.task_registered ? 'Registered' : 'Not registered'} ({Math.max(1, locationTrackingDetails.consent.interval_minutes)} min interval)
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Last Background Task Invocation</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.debug?.last_background_task_invocation_at
                          ? new Date(locationTrackingDetails.debug.last_background_task_invocation_at).toLocaleString()
                          : 'No task invocation recorded'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Last Location Captured</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.debug?.last_capture_at
                          ? `${new Date(locationTrackingDetails.debug.last_capture_at).toLocaleString()}${locationTrackingDetails.debug.last_capture_latitude != null ? ` (${locationTrackingDetails.debug.last_capture_latitude.toFixed(5)}, ${locationTrackingDetails.debug.last_capture_longitude?.toFixed(5)})` : ''}`
                          : 'No capture yet'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Last Sent / Queue</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.debug?.last_sent_at ? new Date(locationTrackingDetails.debug.last_sent_at).toLocaleString() : 'Not sent yet'} · pending {locationTrackingDetails.debug?.queue_size ?? 0}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Last Upload Result</Text>
                      <Text style={styles.detailValue}>
                        {formatDebugText(locationTrackingDetails.debug?.last_flush_result) || 'No upload attempt yet'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Background POST</Text>
                      <Text style={styles.detailValue}>
                        {formatPostDiagnostics(
                          locationTrackingDetails.debug?.last_background_post_attempt_at,
                          locationTrackingDetails.debug?.last_background_post_result,
                          locationTrackingDetails.debug?.last_background_post_status,
                          locationTrackingDetails.debug?.last_background_post_error,
                          locationTrackingDetails.debug?.last_background_next_update_at,
                        )}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Foreground / Resume POST</Text>
                      <Text style={styles.detailValue}>
                        {formatPostDiagnostics(
                          locationTrackingDetails.debug?.last_foreground_post_attempt_at,
                          locationTrackingDetails.debug?.last_foreground_post_result,
                          locationTrackingDetails.debug?.last_foreground_post_status,
                          locationTrackingDetails.debug?.last_foreground_post_error,
                          locationTrackingDetails.debug?.last_foreground_next_update_at,
                        )}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.hairline} />
                <View style={styles.menuRow}>
                  <View style={styles.menuLeft}>
                    <View style={styles.menuText}>
                      <Text style={styles.detailLabel}>Last Consent Check</Text>
                      <Text style={styles.detailValue}>
                        {locationTrackingDetails.debug?.last_consent_checked_at ? `${new Date(locationTrackingDetails.debug.last_consent_checked_at).toLocaleString()} (${locationTrackingDetails.debug.consent_source})` : 'Not checked yet'}
                      </Text>
                    </View>
                  </View>
                </View>
                {!!locationTrackingDetails.debug?.last_error && (
                  <>
                    <View style={styles.hairline} />
                    <View style={styles.menuRow}>
                      <View style={styles.menuLeft}>
                        <View style={styles.menuText}>
                          <Text style={styles.detailLabel}>Last Error</Text>
                          <Text style={[styles.detailValue, { color: '#DC2626' }]}>{formatDebugText(locationTrackingDetails.debug.last_error) || locationTrackingDetails.debug.last_error}</Text>
                        </View>
                      </View>
                    </View>
                  </>
                )}
                <View style={styles.hairline} />
                <View style={styles.locationActions}>
                  <TouchableOpacity style={[styles.locationActionBtn, locationActionLoading && { opacity: 0.6 }]} onPress={refreshLocationTracking} disabled={locationActionLoading} activeOpacity={0.7}>
                    <Text style={styles.locationActionText}>{locationActionLoading ? 'Please wait...' : 'Refresh Status'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.locationActionBtn, styles.locationActionBtnPrimary, locationActionLoading && { opacity: 0.6 }]} onPress={sendLocationNow} disabled={locationActionLoading} activeOpacity={0.7}>
                    <Text style={[styles.locationActionText, styles.locationActionTextPrimary]}>Send Now</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </>
      )}

      {/* ── FAQ ── */}
      <Text style={styles.sectionLabel}>Help & Support</Text>
      <View style={styles.card}>
        {FAQ_ITEMS.map((item, index) => {
          const isOpen = openFaq === index;

  return (
            <View key={index}>
              <TouchableOpacity
                style={styles.faqItem}
                onPress={() => setOpenFaq(isOpen ? null : index)}
                activeOpacity={0.6}
              >
                <Text style={[styles.faqQuestion, isOpen && { color: C.blue }]}>{item.q}</Text>
                <ChevronIcon color={isOpen ? C.blue : C.softGray} open={isOpen} />
              </TouchableOpacity>
              {isOpen && (
                <View style={styles.faqAnswerWrap}>
                  <Text style={styles.faqAnswer}>{item.a}</Text>
                </View>
              )}
              {index < FAQ_ITEMS.length - 1 && <View style={styles.hairline} />}
            </View>
          );
        })}
      </View>

      {/* ── Developer Token ── */}
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.faqItem}
          onPress={toggleDevToken}
          activeOpacity={0.6}
        >
          <View style={styles.devTokenHeaderText}>
            <Text style={[styles.faqQuestion, openDevToken && { color: C.blue }]}>Developer Token</Text>
            <Text style={styles.devTokenSub}>Device push token sent to the server</Text>
          </View>
          <ChevronIcon color={openDevToken ? C.blue : C.softGray} open={openDevToken} />
        </TouchableOpacity>
        {openDevToken && (
          <View style={styles.faqAnswerWrap}>
            {devTokenLoading ? (
              <ActivityIndicator color={C.blue} size="small" />
            ) : devToken ? (
              <TouchableOpacity
                onPress={() => PushNotifications.copyToClipboard(devToken)}
                activeOpacity={0.7}
              >
                <Text style={styles.devTokenValue} selectable>{devToken}</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.faqAnswer}>No push token available for this device yet.</Text>
            )}
          </View>
        )}
      </View>

      <View style={styles.versionContainer}>
        <Image
          source={require('../../assets/trellisco_linear_logo.png')}
          style={styles.versionLogo}
          resizeMode="contain"
        />
              <Text style={styles.versionText}>5.3.0</Text>
        <Text style={styles.poweredByText}>Powered by trelliscoERP</Text>
      </View>
    </Animated.ScrollView>

      {/* ── Password Change Modal ── */}
      <Modal transparent visible={showPasswordFields} animationType="fade" onRequestClose={() => setShowPasswordFields(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.pwOverlay}>
          <TouchableOpacity style={styles.pwOverlayTouch} activeOpacity={1} onPress={() => setShowPasswordFields(false)} />
          <View style={styles.pwCard}>
            <View style={styles.pwHeader}>
              <View style={styles.pwHeaderIcon}><LockIcon color={C.blue} size={18} /></View>
              <Text style={styles.pwTitle}>Change Password</Text>
              <Text style={styles.pwSubtitle}>Choose a new password to keep your account secure</Text>
              <TouchableOpacity style={styles.pwCloseBtn} onPress={() => setShowPasswordFields(false)} activeOpacity={0.7}>
                <CloseIcon color={C.midGray} />
              </TouchableOpacity>
            </View>

            {pwError && (
              <View style={styles.pwBannerError}>
                <Text style={styles.pwBannerText}>{pwError}</Text>
              </View>
            )}
            {pwSuccess && (
              <View style={styles.pwBannerSuccess}>
                <Text style={styles.pwBannerText}>{pwSuccess}</Text>
              </View>
            )}

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>Current Password</Text>
              <View style={styles.passwordInputRow}>
                <View style={styles.passwordInputIcon}><LockIcon color={C.softGray} size={12} /></View>
                <TextInput
                  style={styles.passwordInput}
                  value={currentPassword}
                  onChangeText={(v) => { setCurrentPassword(v); setPwError(null); }}
                  secureTextEntry={!showCurrent}
                  placeholder="Enter current password"
                  placeholderTextColor={C.softGray}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowCurrent(!showCurrent)} style={styles.eyeBtn}>
                  {showCurrent ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>New Password</Text>
              <View style={styles.passwordInputRow}>
                <View style={styles.passwordInputIcon}><LockIcon color={C.softGray} size={12} /></View>
                <TextInput
                  style={styles.passwordInput}
                  value={newPassword}
                  onChangeText={(v) => { setNewPassword(v); setPwError(null); }}
                  secureTextEntry={!showNew}
                  placeholder="Enter new password"
                  placeholderTextColor={C.softGray}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowNew(!showNew)} style={styles.eyeBtn}>
                  {showNew ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>Confirm New Password</Text>
              <View style={styles.passwordInputRow}>
                <View style={styles.passwordInputIcon}><LockIcon color={C.softGray} size={12} /></View>
                <TextInput
                  style={styles.passwordInput}
                  value={confirmPassword}
                  onChangeText={(v) => { setConfirmPassword(v); setPwError(null); }}
                  secureTextEntry={!showConfirm}
                  placeholder="Confirm new password"
                  placeholderTextColor={C.softGray}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)} style={styles.eyeBtn}>
                  {showConfirm ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.pwSaveBtn, passwordSaving && styles.pwSaveBtnDisabled]}
              onPress={handleSavePassword}
              activeOpacity={0.8}
              disabled={passwordSaving}
            >
              {passwordSaving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.pwSaveText}>Update Password</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.pwCancelBtn} onPress={() => setShowPasswordFields(false)} activeOpacity={0.7}>
              <Text style={styles.pwCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── What's New Modal ── */}
      <Modal transparent visible={showWhatsNew} animationType="fade" onRequestClose={() => setShowWhatsNew(false)}>
        <View style={styles.pwOverlay}>
          <TouchableOpacity style={styles.pwOverlayTouch} activeOpacity={1} onPress={() => setShowWhatsNew(false)} />
          <View style={styles.wnCard}>
            <View style={styles.pwHeader}>
              <View style={styles.pwHeaderIcon}><SparkleIcon color={C.blue} size={18} /></View>
              <Text style={styles.pwTitle}>What's New?</Text>
              <Text style={styles.pwSubtitle}>Latest updates in TrellisCo</Text>
              <TouchableOpacity style={styles.pwCloseBtn} onPress={() => setShowWhatsNew(false)} activeOpacity={0.7}>
                <CloseIcon color={C.midGray} />
              </TouchableOpacity>
            </View>
            <View style={styles.wnBody}>
              {WHATS_NEW.map((item, index) => (
                <View key={index} style={styles.wnRow}>
                  <View style={styles.wnDot} />
                  <Text style={styles.wnText}>{item}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity style={styles.pwSaveBtn} onPress={() => setShowWhatsNew(false)} activeOpacity={0.8}>
              <Text style={styles.pwSaveText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <LogoutConfirmModal
        visible={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={confirmLogout}
      />

      {/* ── Remove License Confirmation Modal ── */}
      <Modal transparent visible={showRemoveLicenseModal} animationType="fade" onRequestClose={() => setShowRemoveLicenseModal(false)}>
        <View style={styles.loOverlay}>
          <TouchableOpacity style={styles.pwOverlayTouch} activeOpacity={1} onPress={() => setShowRemoveLicenseModal(false)} />
          <View style={styles.loSheet}>
            <TouchableOpacity style={styles.loCloseBtn} onPress={() => setShowRemoveLicenseModal(false)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <CloseIcon color={C.midGray} />
            </TouchableOpacity>
            <View style={styles.loHandle} />
            <Image source={require('../../assets/license.png')} style={styles.rlImage} resizeMode="contain" />
            <Text style={styles.loTitle}>Remove License?</Text>
            <Text style={styles.loMessage}>You will need to reactivate your license again. Continue?</Text>
            <TouchableOpacity
              style={styles.loCancelBtn}
              onPress={() => setShowRemoveLicenseModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.loCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.loConfirmBtn, logouting && styles.loConfirmBtnDisabled]}
              onPress={confirmRemoveLicense}
              activeOpacity={0.8}
              disabled={logouting}
            >
              {logouting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <TrashIcon color="#fff" size={16} />
                  <Text style={styles.loConfirmText}>Remove License</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </>
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.offWhite,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  scroll: {
    flex: 1,
    backgroundColor: C.offWhite,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: C.blue,
    letterSpacing: 1,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  headerInfo: {
    alignItems: 'flex-start',
    gap: 3,
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    color: C.charcoal,
    letterSpacing: -0.4,
  },
  headerEmail: {
    fontSize: 12,
    fontWeight: '500',
    color: C.midGray,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
  },

  // ── Cards ──
  card: {
    backgroundColor: C.white,
    borderRadius: 18,
    paddingVertical: 4,
    marginBottom: 16,
    borderWidth: 0.5,
    borderColor: C.mist,
  },
  hairline: {
    height: 0.5,
    backgroundColor: C.mist,
    marginLeft: 16,
  },

  // ── Menu ──
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  menuText: {
    flex: 1,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
  },
  menuSub: {
    fontSize: 11,
    color: C.softGray,
    marginTop: 2,
  },
  detailLabel: {
    fontSize: 12,
    color: C.midGray,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '600',
    color: C.charcoal,
    marginTop: 3,
  },

  // ── FAQ ──
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.midGray,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginHorizontal: 4,
    marginBottom: 10,
  },
  faqItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: C.charcoal,
  },
  faqAnswerWrap: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  faqAnswer: {
    fontSize: 12,
    lineHeight: 19,
    color: C.midGray,
  },

  // ── Developer Token ──
  devTokenHeaderText: {
    flex: 1,
  },
  devTokenSub: {
    fontSize: 11,
    color: C.softGray,
    marginTop: 2,
  },
  devTokenValue: {
    fontSize: 12,
    lineHeight: 18,
    color: C.charcoal,
    backgroundColor: C.offWhite,
    borderWidth: 1,
    borderColor: C.mist,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }),
  },

  passwordField: {
    marginBottom: 14,
  },
  passwordLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: C.charcoal,
    marginBottom: 6,
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.offWhite,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.mist,
  },
  passwordInputIcon: {
    paddingLeft: 12,
  },
  passwordInput: {
    flex: 1,
    fontSize: 13,
    color: C.charcoal,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    paddingHorizontal: 12,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },  locationActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  locationActionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.mist,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: C.white,
  },
  locationActionBtnPrimary: {
    backgroundColor: C.blueBg,
    borderColor: '#BFDBFE',
  },
  locationActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.charcoal,
  },
  locationActionTextPrimary: {
    color: C.blue,
  },

  // ── Password Modal ──
  pwOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  pwOverlayTouch: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  pwCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },
  pwHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  pwHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  pwTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: C.charcoal,
    textAlign: 'center',
    marginBottom: 4,
  },
  pwSubtitle: {
    fontSize: 12,
    color: C.midGray,
    textAlign: 'center',
    lineHeight: 18,
  },
  pwCloseBtn: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wnCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },
  wnBody: {
    marginBottom: 20,
  },
  wnRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 7,
  },
  wnDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.blue,
    marginTop: 6,
  },
  wnText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: C.charcoal,
  },
  pwCancelBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  pwCancelText: {
    fontSize: 13,
    fontWeight: '500',
    color: C.midGray,
  },
  pwSaveBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: C.blue,
    alignItems: 'center',
    marginTop: 6,
  },
  pwSaveBtnDisabled: {
    opacity: 0.6,
  },
  pwSaveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },

  // ── App Version ──
  versionContainer: {
    alignItems: 'center',
    marginTop: 8,
    paddingBottom: 12,
  },
  versionLogo: {
    width: 88,
    height: 88,
    marginBottom: 6,
  },
  versionText: {
    fontSize: 11,
    fontWeight: '400',
    color: C.softGray,
  },
  poweredByText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.softGray,
    marginTop: 2,
  },
  pwBannerError: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  pwBannerSuccess: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  pwBannerText: {
    fontSize: 12,
    fontWeight: '500',
    color: C.charcoal,
    textAlign: 'center',
  },

  // ── Logout Confirmation Modal ──
  loOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  loSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 34,
    alignItems: 'center',
  },
  loCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.offWhite,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  loHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.mist,
    marginBottom: 12,
  },
  rlImage: {
    width: 220,
    height: 220,
    marginVertical: 4,
  },
  loTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.charcoal,
    marginTop: 4,
  },
  loMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: C.midGray,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
  },
  loCancelBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.mist,
    alignItems: 'center',
    marginBottom: 10,
  },
  loCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
  },
  loConfirmBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#DC2626',
  },
  loConfirmText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  loConfirmBtnDisabled: {
    opacity: 0.6,
  },
});

export default ProfileScreen;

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
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth, fetchWithAuth } from '../utils/auth';
import { License } from '../utils/license';
import { PushNotifications } from '../utils/notifications';
import { useNavigation } from '@react-navigation/native';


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

const WORK_LOCATION_LABELS: Record<string, string> = {
  IN_OFFICE: 'In Office',
  REMOTE:    'Remote',
  HYBRID:    'Hybrid',
};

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
const ShieldIcon = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2l8 3v5c0 5-3.5 9.74-8 11-4.5-1.26-8-6-8-11V5l8-3z"
      stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
  </Svg>
);

const LogoutIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M16 17l5-5-5-5M21 12H9" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const TrashIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M10 11v6M14 11v6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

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

const ProfileScreen = () => {
  const navigation = useNavigation<any>();
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const [profile, setProfile]   = useState<ProfileData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [logouting, setLogouting] = useState(false);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [devTapCount, setDevTapCount] = useState(0);
  const [showDevPopup, setShowDevPopup] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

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
    Alert.alert(
      'Remove License',
      'This will log you out and clear the license. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove', style: 'destructive',
          onPress: async () => {
            setLogouting(true);
            try {
              await License.logout();
            } catch {}
            Auth.clear();
            navigation.reset({ index: 0, routes: [{ name: 'LicenseActivation' }] });
          },
        },
      ],
    );
  };

  const handleDevTap = async () => {
    const next = devTapCount + 1;
    setDevTapCount(next);
    if (next < 3) {
      setToastMsg(`${3 - next} more tap${3 - next === 1 ? '' : 's'} to enable developer options`);
    } else {
      const deviceId = License.getDeviceId();
      const token = deviceId ? await PushNotifications.getStoredToken(deviceId) : null;
      setDevToken(token ?? 'No Expo push token found. Try restarting the app.');
      setShowDevPopup(true);
      setDevTapCount(0);
    }
  };

  useEffect(() => {
    if (toastMsg) {
      const t = setTimeout(() => setToastMsg(null), 2000);
      return () => clearTimeout(t);
    }
  }, [toastMsg]);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await fetchWithAuth('https://trellisco.in/api/profile/', { method: 'GET' });
        if (!response) throw new Error('Session expired. Please log in again.');
        if (!response.ok) throw new Error(`Server error: ${response.status}`);
        const json = await response.json();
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

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]).start();
    }
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={C.blue} />
        <Text style={styles.loadingText}>Loading profile…</Text>
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error ?? 'Something went wrong'}</Text>
      </View>
    );
  }

  const initials = profile.username
    .split('.')
    .map((w: string) => w[0]?.toUpperCase() ?? '')
    .join('');
  const workLocationLabel = WORK_LOCATION_LABELS[profile.work_location] ?? profile.work_location;

  return (
    <>
    <Animated.ScrollView
      style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Avatar Section ── */}
      <View style={styles.avatarSection}>
        <View style={styles.avatarOuter}>
          {profile.profile_image ? (
            <Image source={{ uri: profile.profile_image }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          )}
        </View>
        <Text style={styles.name}>{profile.username}</Text>
        <Text style={styles.email}>{profile.email}</Text>
        <View style={styles.roleBadge}>
          <View style={styles.roleDot} />
          <Text style={styles.roleText}>{profile.role}</Text>
        </View>
      </View>

      {/* ── Details Card ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Details</Text>

        <View style={styles.detailRow}>
          <View style={styles.detailIcon}>
            <ShieldIcon color={C.blue} />
          </View>
          <View style={styles.detailContent}>
            <Text style={styles.detailLabel}>Role</Text>
            <Text style={styles.detailValue}>{profile.role}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.detailRow}>
          <View style={styles.detailIcon}>
            <MailIcon color={C.blue} />
          </View>
          <View style={styles.detailContent}>
            <Text style={styles.detailLabel}>Email</Text>
            <Text style={styles.detailValue}>{profile.email}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.detailRow}>
          <View style={styles.detailIcon}>
            <MapPinIcon color={C.blue} />
          </View>
          <View style={styles.detailContent}>
            <Text style={styles.detailLabel}>Work Location</Text>
            <Text style={styles.detailValue}>{workLocationLabel}</Text>
          </View>
        </View>
      </View>

      {/* ── Change Password ── */}
      <TouchableOpacity
        style={styles.card}
        onPress={() => { setShowPasswordFields(true); setPwError(null); setPwSuccess(null); }}
        activeOpacity={0.7}
      >
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}>
            <LockIcon color={C.blue} />
          </View>
          <View style={styles.detailContent}>
            <Text style={styles.detailLabel}>Password</Text>
            <Text style={styles.detailValue}>Change your password</Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* ── Developer Option ── */}
      <TouchableOpacity
        style={[styles.card, { marginTop: 12 }]}
        onPress={handleDevTap}
        activeOpacity={0.7}
      >
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}>
            <LockIcon color={C.blue} />
          </View>
          <View style={styles.detailContent}>
            <Text style={styles.detailLabel}>Developer Options</Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* ── Remove License ── */}
      <TouchableOpacity
        style={styles.removeBtn}
        onPress={handleRemoveLicense}
        activeOpacity={0.8}
        disabled={logouting}
      >
        {logouting ? (
          <ActivityIndicator color="#DC2626" size="small" />
        ) : (
          <>
            <TrashIcon color="#DC2626" />
            <Text style={styles.removeBtnText}>Remove License</Text>
          </>
        )}
      </TouchableOpacity>

      {/* ── App Version ── */}
      <View style={styles.versionContainer}>
        <Text style={styles.versionText}>
          TrellisCo 3.0.0
        </Text>
      </View>
      <View style={{ height: 24 }} />
    </Animated.ScrollView>

      {/* ── Password Change Modal ── */}
      <Modal transparent visible={showPasswordFields} animationType="fade" onRequestClose={() => setShowPasswordFields(false)}>
        <View style={styles.pwOverlay}>
          <TouchableOpacity style={styles.pwOverlayTouch} activeOpacity={1} onPress={() => setShowPasswordFields(false)} />
          <View style={styles.pwCard}>
            <Text style={styles.pwTitle}>Change Password</Text>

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
                  <TextInput
                    style={styles.passwordInput}
                    value={currentPassword}
                    onChangeText={(v) => { setCurrentPassword(v); setPwError(null); }}
                    secureTextEntry={!showCurrent}
                    placeholder="Enter current password"
                    placeholderTextColor={C.softGray}
                  />
                  <TouchableOpacity onPress={() => setShowCurrent(!showCurrent)} style={styles.eyeBtn}>
                    {showCurrent ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.passwordField}>
                <Text style={styles.passwordLabel}>New Password</Text>
                <View style={styles.passwordInputRow}>
                  <TextInput
                    style={styles.passwordInput}
                    value={newPassword}
                    onChangeText={(v) => { setNewPassword(v); setPwError(null); }}
                    secureTextEntry={!showNew}
                    placeholder="Enter new password"
                    placeholderTextColor={C.softGray}
                  />
                  <TouchableOpacity onPress={() => setShowNew(!showNew)} style={styles.eyeBtn}>
                    {showNew ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.passwordField}>
                <Text style={styles.passwordLabel}>Confirm New Password</Text>
                <View style={styles.passwordInputRow}>
                  <TextInput
                    style={styles.passwordInput}
                    value={confirmPassword}
                    onChangeText={(v) => { setConfirmPassword(v); setPwError(null); }}
                    secureTextEntry={!showConfirm}
                    placeholder="Confirm new password"
                    placeholderTextColor={C.softGray}
                  />
                  <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)} style={styles.eyeBtn}>
                    {showConfirm ? <EyeOffIcon color={C.midGray} /> : <EyeIcon color={C.midGray} />}
                  </TouchableOpacity>
                </View>
              </View>

            <View style={styles.pwActions}>
              <TouchableOpacity style={styles.pwCancelBtn} onPress={() => setShowPasswordFields(false)} activeOpacity={0.8}>
                <Text style={styles.pwCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.pwSaveBtn}
                onPress={handleSavePassword}
                activeOpacity={0.8}
                disabled={passwordSaving}
              >
                {passwordSaving ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.pwSaveText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Dev Options Popup ── */}
      <Modal transparent visible={showDevPopup} animationType="fade" onRequestClose={() => setShowDevPopup(false)}>
        <View style={styles.pwOverlay}>
          <TouchableOpacity style={styles.pwOverlayTouch} activeOpacity={1} onPress={() => setShowDevPopup(false)} />
          <View style={styles.pwCard}>
            <Text style={styles.pwTitle}>Developer Options</Text>
            <Text style={styles.devTokenLabel}>Expo Push Token</Text>
            <Text style={styles.devTokenText} selectable>{devToken ?? ''}</Text>
            <View style={styles.pwActions}>
              <TouchableOpacity style={styles.pwCancelBtn} onPress={() => { PushNotifications.copyToClipboard(devToken ?? ''); setToastMsg('Copied to clipboard!'); }} activeOpacity={0.8}>
                <Text style={styles.pwCancelText}>Copy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.pwSaveBtn} onPress={() => setShowDevPopup(false)} activeOpacity={0.8}>
                <Text style={styles.pwSaveText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Toast ── */}
      {toastMsg && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toastMsg}</Text>
        </View>
      )}
    </>
  );
};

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
    color: C.midGray,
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
    paddingTop: 24,
    paddingBottom: 8,
  },

  // ── Avatar ──
  avatarSection: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  avatarOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '800',
    color: C.blue,
    letterSpacing: 1,
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: C.charcoal,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  email: {
    fontSize: 13,
    color: C.midGray,
    fontWeight: '500',
    marginBottom: 12,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.blueBg,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.blue,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.blue,
  },

  // ── Details Card ──
  card: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: C.mist,
    padding: 16,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.charcoal,
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: C.softGray,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: C.charcoal,
  },
  divider: {
    height: 1,
    backgroundColor: C.mist,
    marginVertical: 14,
    marginLeft: 48,
  },

  passwordField: {
    marginBottom: 14,
  },
  passwordLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: C.softGray,
    marginBottom: 6,
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.offWhite,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.mist,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: C.charcoal,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    paddingHorizontal: 12,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  savePasswordBtn: {
    backgroundColor: C.blue,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  savePasswordText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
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
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },
  pwTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.charcoal,
    marginBottom: 20,
    textAlign: 'center',
  },
  pwActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  pwCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.mist,
    alignItems: 'center',
  },
  pwCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.midGray,
  },
  pwSaveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.blue,
    alignItems: 'center',
  },
  pwSaveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },

  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 16,
    marginTop: 20,
  },
  removeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },

  // ── App Version ──
  versionContainer: {
    alignItems: 'center',
    marginTop: 24,
  },
  versionText: {
    fontSize: 12,
    fontWeight: '500',
    color: C.softGray,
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
    fontSize: 13,
    fontWeight: '600',
    color: C.charcoal,
    textAlign: 'center',
  },
  devTokenLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: C.softGray,
    marginBottom: 6,
  },
  devTokenText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.charcoal,
    backgroundColor: C.offWhite,
    padding: 12,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 16,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  toast: {
    position: 'absolute',
    bottom: 100,
    left: 24,
    right: 24,
    backgroundColor: '#333',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  toastText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default ProfileScreen;

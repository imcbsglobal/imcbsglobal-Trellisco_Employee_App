import React, { useState, useReducer, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  StatusBar, KeyboardAvoidingView,
  ActivityIndicator, Animated, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth } from '../utils/auth';
import { License, LicenseEntry } from '../utils/license';
import QRScannerModal, { QRScanResult } from '../components/QRScannerModal';
import { playReactionSound } from '../utils/sounds';
import { reconcileLocationTracking } from '../services/locationTracking/locationTrackingService';

const STORAGE_KEY_CLIENT_ID = '@hrms_client_id';

interface LoginCredentials {
  username: string;
  password: string;
  clientId: string;
}

// ── Colors — same tokens as homescreen ───────────────────────
const C = {
  black:    '#0A0A0A',
  charcoal: '#1A1A1A',
  midGray:  '#6B7280',
  softGray: '#9CA3AF',
  mist:     '#E5E7EB',
  offWhite: '#F7F8FA',
  white:    '#FFFFFF',
  blue:     '#2563EB',
  blueBg:   '#EFF4FF',
  red:      '#DC2626',
};

// ── Icons ─────────────────────────────────────────────────────
const EyeIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z"
      stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx="12" cy="12" r="3" stroke={C.softGray} strokeWidth="1.8" />
  </Svg>
);

const EyeOffIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M17.94 17.94A10.07 10.07 0 0112 20C5 20 1 12 1 12A18.45 18.45 0 015.06 5.06M9.9 4.24A9.12 9.12 0 0112 4C19 4 23 12 23 12A18.5 18.5 0 0121.94 14.97M14.12 14.12A3 3 0 119.88 9.88"
      stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M1 1L23 23" stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const UserIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={C.softGray} strokeWidth="1.8" />
    <Path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LockIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="11" width="18" height="11" rx="2" stroke={C.softGray} strokeWidth="1.8" />
    <Path d="M7 11V7a5 5 0 0 1 10 0v4" stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const BuildingIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="3" width="18" height="18" rx="2" stroke={C.softGray} strokeWidth="1.8" />
    <Path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke={C.softGray} strokeWidth="1.5" strokeLinecap="round" />
  </Svg>
);

const EditIcon = () => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
      stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
      stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const QrIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="3" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Rect x="14" y="3" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Rect x="3" y="14" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Path d="M14 14h3M17 14v3M14 21h3.5M21 14v3M17.5 21h3.5M14 17.5h3" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

// ── Screen ────────────────────────────────────────────────────
const LoginScreen = ({ navigation }: { navigation?: any }) => {
  const [username, setUsername]         = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError]     = useState<string | null>(null);
  const [loading, setLoading]           = useState(false);
  const [clientId, setClientId]         = useState('');
  const [savedClientId, setSavedClientId] = useState<string | null>(null);
  const [showChangeClientId, setShowChangeClientId] = useState(false);
  const [licenses, setLicenses]                     = useState<LicenseEntry[]>([]);
  const [showLicensePicker, setShowLicensePicker]   = useState(false);
  const [showScanner, setShowScanner]               = useState(false);

  const focusedField = useRef<'clientId' | 'username' | 'password' | null>(null);
  const [, forceUpdate] = useReducer(x => x + 1, 0);
  const clientIdRef  = useRef<TextInput>(null);
  const usernameRef  = useRef<TextInput>(null);
  const passwordRef  = useRef<TextInput>(null);
  const scaleBtn     = useRef(new Animated.Value(1)).current;
  const fadeAnim     = useRef(new Animated.Value(0)).current;
  const slideAnim    = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY_CLIENT_ID);
        if (stored) setSavedClientId(stored);
      } catch {}
      const allLicenses = License.getAllLicenses();
      setLicenses(allLicenses);
      const activeIdx = License.getActiveIndex();
      if (allLicenses.length > 0 && activeIdx >= 0) {
        setSavedClientId(allLicenses[activeIdx].clientId);
        setShowChangeClientId(false);
      }
    })();
  }, []);

  const resolvedClientId = showChangeClientId
    ? clientId.trim()
    : (savedClientId ?? clientId.trim());

  const submitLogin = async ({
    username: loginUsername,
    password: loginPassword,
    clientId: loginClientId,
  }: LoginCredentials) => {
    if (loading || !loginUsername || !loginPassword || !loginClientId) return;
    Animated.sequence([
      Animated.timing(scaleBtn, { toValue: 0.97, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleBtn, { toValue: 1,    duration: 80, useNativeDriver: true }),
    ]).start();

    if (
      loginUsername === 'demo@trellisco.app' &&
      loginPassword === 'demo@2026' &&
      loginClientId.toUpperCase() === License.getDemoClientId()
    ) {
      setLoading(true);
      await new Promise(r => setTimeout(r, 600));
      Auth.setDemoMode();
      setLoading(false);
      navigation?.reset({ index: 0, routes: [{ name: 'Home' }] });
      return;
    }

    setLoading(true);
    setLoginError(null);
    try {
      const response = await fetch('https://trellisco.in/api/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword, client_id: loginClientId }),
      });
      const data = await response.json();
      if (!response.ok) {
        setLoginError(data?.detail || data?.message || data?.non_field_errors?.[0] || `Login failed (${response.status})`);
        return;
      }
      try {
        await AsyncStorage.setItem(STORAGE_KEY_CLIENT_ID, loginClientId);
        setSavedClientId(loginClientId);
        setShowChangeClientId(false);
      } catch {}
      const token = data?.access;
      if (token) {
        Auth.setTokens(token, data?.refresh ?? '', {
          username: data?.username ?? '',
          role: data?.role ?? '',
        });
        void reconcileLocationTracking();
      }
      navigation?.reset({ index: 0, routes: [{ name: 'Home' }] });
    } catch (err: any) {
      setLoginError('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => {
    submitLogin({ username, password, clientId: resolvedClientId });
  };

  const needsClientId = !savedClientId || showChangeClientId;
  const canLogin = username.length > 0 && password.length > 0 && resolvedClientId.length > 0;
  const isClientFocused = focusedField.current === 'clientId';
  const isUserFocused   = focusedField.current === 'username';
  const isPassFocused   = focusedField.current === 'password';

  const handleScanned = (result: QRScanResult) => {
    if (!result.username || !result.password) return;

    const scannedClientId = result.clientId?.trim() || resolvedClientId;
    setUsername(result.username);
    setPassword(result.password);
    if (scannedClientId) {
      setClientId(scannedClientId);
      setSavedClientId(scannedClientId);
      setShowChangeClientId(false);
    }
    setShowScanner(false);
    playReactionSound();
    submitLogin({
      username: result.username,
      password: result.password,
      clientId: scannedClientId,
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={styles.centeredContainer}>
          {/* ── Brand Header ── */}
          <Animated.View style={[styles.welcomeWrap, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
            <View style={styles.brandRow}>
              <Image source={require('../../assets/trelogin.png')} style={styles.logoImage} />
            </View>
            <Text style={styles.welcomeSub}>Enter your workspace credentials</Text>
          </Animated.View>

          {/* ── Form Card ── */}
          <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

            {/* ── Active License Selector ── */}
            {licenses.length > 1 ? (
              <View style={styles.licenseActiveWrap}>
                <TouchableOpacity style={styles.licenseActiveRow} onPress={() => setShowLicensePicker(!showLicensePicker)} activeOpacity={0.7}>
                  <View style={styles.licenseActiveLeft}>
                    <Text style={styles.licenseActiveLabel}>Active License</Text>
                    <Text style={styles.licenseActiveValue} numberOfLines={1}>
                      {License.getClientId() ?? 'Not set'}
                    </Text>
                  </View>
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path d={showLicensePicker ? "M18 15l-6-6-6 6" : "M6 9l6 6 6-6"} stroke={C.midGray} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </TouchableOpacity>
                {showLicensePicker && (
                  <View style={styles.licenseDropdown}>
                    {licenses.map((lic, idx) => {
                      const isActive = idx === License.getActiveIndex();
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[styles.licenseOption, isActive && styles.licenseOptionActive]}
                          onPress={() => {
                            License.setActiveLicense(idx);
                            setSavedClientId(lic.clientId);
                            setClientId(lic.clientId);
                            setShowLicensePicker(false);
                            setShowChangeClientId(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <View style={styles.licenseOptionLeft}>
                            <Text style={[styles.licenseOptionClientId, isActive && styles.licenseOptionClientIdActive]}>
                              {lic.clientId}
                            </Text>
                            <Text style={styles.licenseOptionKey} numberOfLines={1}>
                              {lic.licenseKey}
                            </Text>
                          </View>
                          {isActive && (
                            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                              <Path d="M20 6L9 17l-5-5" stroke={C.blue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </Svg>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            {/* Client ID */}
            {needsClientId ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Client ID</Text>
                <View style={[styles.inputWrap, isClientFocused && styles.inputWrapFocused]}>
                  <View style={styles.inputIcon}><BuildingIcon /></View>
                  <TextInput
                    ref={clientIdRef}
                    style={styles.input}
                    placeholder="e.g. TRELLIS-0001"
                    placeholderTextColor={C.softGray}
                    value={clientId}
                    onChangeText={setClientId}
                    onFocus={() => { focusedField.current = 'clientId'; forceUpdate(); }}
                    onBlur={() => { focusedField.current = null; forceUpdate(); }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => usernameRef.current?.focus()}
                    blurOnSubmit={false}
                  />
                </View>
                {showChangeClientId && (
                  <TouchableOpacity onPress={() => { setShowChangeClientId(false); setClientId(''); }} style={styles.cancelWrap}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Client ID</Text>
                <View style={styles.savedRow}>
                  <View style={styles.inputIcon}><BuildingIcon /></View>
                  <Text style={styles.savedValue}>{savedClientId}</Text>
                  <TouchableOpacity onPress={() => { setShowChangeClientId(true); setClientId(''); }} style={styles.editBtn}>
                    <EditIcon />
                    <Text style={styles.editText}>Change</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Username */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Username</Text>
              <View style={[styles.inputWrap, isUserFocused && styles.inputWrapFocused]}>
                <View style={styles.inputIcon}><UserIcon /></View>
                <TextInput
                  ref={usernameRef}
                  style={styles.input}
                  placeholder="name@company.com"
                  placeholderTextColor={C.softGray}
                  value={username}
                  onChangeText={setUsername}
                  onFocus={() => { focusedField.current = 'username'; forceUpdate(); }}
                  onBlur={() => { focusedField.current = null; forceUpdate(); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  blurOnSubmit={false}
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Password</Text>
                <TouchableOpacity activeOpacity={0.7}>
                  <Text style={styles.forgotText}></Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.inputWrap, isPassFocused && styles.inputWrapFocused]}>
                <View style={styles.inputIcon}><LockIcon /></View>
                <TextInput
                  ref={passwordRef}
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Enter your password"
                  placeholderTextColor={C.softGray}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => {
                    focusedField.current = 'password';
                    forceUpdate();
                  }}
                  onBlur={() => { focusedField.current = null; forceUpdate(); }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} activeOpacity={0.7} style={styles.eyeBtn}>
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </TouchableOpacity>
              </View>
            </View>

            {/* Error */}
            {loginError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{loginError}</Text>
              </View>
            ) : null}

            {/* Sign In Button + QR scan */}
            <View style={styles.signInRow}>
              <Animated.View style={[{ transform: [{ scale: scaleBtn }] }, styles.signInFlex]}>
                <TouchableOpacity
                  style={[styles.signInBtn, !canLogin && styles.signInBtnDisabled]}
                  onPress={handleLogin}
                  activeOpacity={0.88}
                  disabled={loading || !canLogin}
                >
                  {loading
                    ? <ActivityIndicator color={C.white} size="small" />
                    : <Text style={styles.signInText}>Sign In</Text>
                  }
                </TouchableOpacity>
              </Animated.View>
              <TouchableOpacity style={styles.qrBtn} onPress={() => setShowScanner(true)} activeOpacity={0.85}>
                <QrIcon />
              </TouchableOpacity>
            </View>

          </Animated.View>

          {/* ── License Buttons ── */}
          <View style={styles.licenseBtnRow}>
            <TouchableOpacity style={styles.licenseBtn} activeOpacity={0.7} onPress={() => navigation?.navigate('LicenseActivation')}>
              <Text style={styles.licenseBtnText}>Add License Key</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.licenseBtn} activeOpacity={0.7} onPress={() => navigation?.navigate('LicensesList')}>
              <Text style={styles.licenseBtnText}>View Licenses</Text>
            </TouchableOpacity>
          </View>

          {/* ── Footer ── */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              © 2026 TrellisCo. All rights reserved.
            </Text>
            <Text style={styles.footerText}>v5.3.0</Text>
          </View>
        </View>

        {/* ── QR Scanner ── */}
        <QRScannerModal
          visible={showScanner}
          onClose={() => setShowScanner(false)}
          onScanned={handleScanned}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: C.white },
  centeredContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: C.white,
  },

  // ── Header ──
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 8,
  },

  // ── Welcome ──
  welcomeWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  welcomeSub: {
    fontSize: 13, color: C.midGray, fontWeight: '400', lineHeight: 19, textAlign: 'center',
  },
  logoImage: {
    width: 200,
    height: 94,
    resizeMode: 'contain',
  },


  // ── Card ──
  card: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 20,
    borderWidth: 0.5,
    borderColor: C.mist,
  },

  // ── Active License Selector ──
  licenseActiveWrap: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.mist,
    borderRadius: 10,
    overflow: 'hidden',
  },
  licenseActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: C.blueBg,
  },
  licenseActiveLeft: {
    flex: 1,
    marginRight: 8,
  },
  licenseActiveLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.midGray,
    marginBottom: 2,
  },
  licenseActiveValue: {
    fontSize: 14,
    fontWeight: '700',
    color: C.blue,
  },
  licenseDropdown: {
    borderTopWidth: 1,
    borderTopColor: C.mist,
    backgroundColor: C.white,
  },
  licenseOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: C.mist,
  },
  licenseOptionActive: {
    backgroundColor: '#F0F5FF',
  },
  licenseOptionLeft: {
    flex: 1,
    marginRight: 8,
  },
  licenseOptionClientId: {
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
    marginBottom: 2,
  },
  licenseOptionClientIdActive: {
    color: C.blue,
  },
  licenseOptionKey: {
    fontSize: 11,
    color: C.softGray,
  },

  // ── Fields ──
  fieldGroup: { marginBottom: 14 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 12, fontWeight: '600', color: C.charcoal,
    marginBottom: 8,
  },
  forgotText: { fontSize: 12, fontWeight: '600', color: C.blue },

  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: C.mist,
    borderRadius: 10,
    height: 50,
    paddingRight: 12,
  },
  inputWrapFocused: {
    borderColor: C.blue,
    backgroundColor: C.white,
  },
  inputIcon: {
    width: 44, height: 50,
    alignItems: 'center', justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: C.charcoal,
    height: 50,
  },
  eyeBtn: {
    padding: 6,
  },

  // ── Saved Client ID row ──
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.blueBg,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 10,
    height: 50,
    paddingRight: 12,
  },
  savedValue: {
    flex: 1, fontSize: 14, fontWeight: '700', color: C.blue,
  },
  editBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  editText: { fontSize: 12, fontWeight: '600', color: C.blue },
  cancelWrap: { marginTop: 6 },
  cancelText: { fontSize: 12, fontWeight: '600', color: C.blue },

  // ── Error ──
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    color: C.red, fontSize: 12, fontWeight: '500', lineHeight: 17,
  },

  // ── Sign In Button + QR ──
  signInRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 4,
  },
  signInFlex: { flex: 1 },
  signInBtn: {
    backgroundColor: C.blue,
    borderRadius: 10,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtnDisabled: { backgroundColor: '#BFDBFE' },
  signInText: {
    fontSize: 15, fontWeight: '700', color: C.white, letterSpacing: 0.2,
  },
  qrBtn: {
    width: 50,
    height: 50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.blue,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── License Buttons ──
  licenseBtnRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 16,
  },
  licenseBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.blue,
    backgroundColor: C.white,
  },
  licenseBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.blue,
  },

  // ── Footer ──
  footer: {
    alignItems: 'center',
    marginTop: 10,
  },
  footerText: {
    fontSize: 11, color: C.softGray, textAlign: 'center', lineHeight: 16,
  },

});

export default LoginScreen;

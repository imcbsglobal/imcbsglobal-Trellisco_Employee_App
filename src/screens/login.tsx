import React, { useState, useReducer, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { Auth } from '../utils/auth';

const STORAGE_KEY_CLIENT_ID = '@hrms_client_id';

// ── Colors ───────────────────────────────────────────────────
const C = Platform.select({
  ios: {
    black:    '#0A0A0A',
    gray900:  '#111111',
    gray600:  '#6B7280',
    gray400:  '#9CA3AF',
    gray200:  '#E5E7EB',
    gray100:  '#F3F4F6',
    white:    '#FFFFFF',
    blue:     '#2563EB',
    blueDark: '#1D4ED8',
    red:      '#DC2626',
    border:   '#E5E7EB',
    bg:       '#F1F1F1',
  },
  android: {
    black:    '#000000',
    gray900:  '#212121',
    gray600:  '#757575',
    gray400:  '#BDBDBD',
    gray200:  '#EEEEEE',
    gray100:  '#F5F5F5',
    white:    '#FFFFFF',
    blue:     '#1976D2',
    blueDark: '#1565C0',
    red:      '#D32F2F',
    border:   '#E0E0E0',
    bg:       '#FAFAFA',
  },
  default: {
    black:    '#0A0A0A',
    gray900:  '#111111',
    gray600:  '#6B7280',
    gray400:  '#9CA3AF',
    gray200:  '#E5E7EB',
    gray100:  '#F3F4F6',
    white:    '#FFFFFF',
    blue:     '#2563EB',
    blueDark: '#1D4ED8',
    red:      '#DC2626',
    border:   '#E5E7EB',
    bg:       '#F1F1F1',
  },
});

// ── Eye Icons ─────────────────────────────────────────────────
const EyeIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z" stroke={C.gray600} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx="12" cy="12" r="3" stroke={C.gray600} strokeWidth="1.8" />
  </Svg>
);

const EyeOffIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M17.94 17.94A10.07 10.07 0 0112 20C5 20 1 12 1 12A18.45 18.45 0 015.06 5.06M9.9 4.24A9.12 9.12 0 0112 4C19 4 23 12 23 12A18.5 18.5 0 0121.94 14.97M14.12 14.12A3 3 0 119.88 9.88" stroke={C.gray600} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M1 1L23 23" stroke={C.gray600} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

// ── SSO Icon ─────────────────────────────────────────────────
const SsoIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="3" width="8" height="8" rx="1" stroke={C.black} strokeWidth="1.8" />
    <Rect x="13" y="3" width="8" height="8" rx="1" stroke={C.black} strokeWidth="1.8" />
    <Rect x="3" y="13" width="8" height="8" rx="1" stroke={C.black} strokeWidth="1.8" />
    <Rect x="13" y="13" width="8" height="8" rx="1" stroke={C.black} strokeWidth="1.8" />
  </Svg>
);

// ── Biometric Icon ────────────────────────────────────────────
const BiometricIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2C9.5 2 7.5 3 6 4.5" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M18 4.5C16.5 3 14.5 2 12 2" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M4 8.5C3.4 9.6 3 10.8 3 12" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M21 12c0-1.2-.4-2.4-1-3.5" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M7 12c0-2.8 2.2-5 5-5s5 2.2 5 5" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M9 12c0-1.7 1.3-3 3-3s3 1.3 3 3c0 2-1 4-3 6" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M12 12v2" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
    <Path d="M5 19.5C6.5 21.2 9 22 12 22c3 0 5.5-.8 7-2.5" stroke={C.black} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

// ── Screen ───────────────────────────────────────────────────
const LoginScreen = ({ navigation }: { navigation?: any }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [clientId, setClientId] = useState('');
  const [savedClientId, setSavedClientId] = useState<string | null>(null);
  const [showChangeClientId, setShowChangeClientId] = useState(false);

  // Ref-based focus — no setState on focus to prevent instant-blur bug
  const focusedField = useRef<'clientId' | 'username' | 'password' | null>(null);
  const [, forceUpdate] = useReducer(x => x + 1, 0);

  const clientIdRef = useRef<TextInput>(null);
  const usernameRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const scaleBtn = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY_CLIENT_ID);
        if (stored) setSavedClientId(stored);
      } catch (e) {
        console.warn('[ClientID] Failed to load:', e);
      }
    })();
  }, []);

  const resolvedClientId: string = showChangeClientId
    ? clientId.trim()
    : (savedClientId ?? clientId.trim());

  const handleLogin = async () => {
    if (!username || !password || !resolvedClientId) return;

    Animated.sequence([
      Animated.timing(scaleBtn, { toValue: 0.97, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleBtn, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start();

    setLoading(true);
    setLoginError(null);

    try {
      const response = await fetch('https://hrms.imcbs.com/api/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, client_id: resolvedClientId }),
      });
      const data = await response.json();

      if (!response.ok) {
        setLoginError(data?.detail || data?.message || data?.non_field_errors?.[0] || `Login failed (${response.status})`);
        return;
      }

      try {
        await AsyncStorage.setItem(STORAGE_KEY_CLIENT_ID, resolvedClientId);
        setSavedClientId(resolvedClientId);
        setShowChangeClientId(false);
      } catch (e) {
        console.warn('[ClientID] Failed to save:', e);
      }

      const token = data?.access;
      if (token) {
        Auth.setTokens(token, data?.refresh ?? '', {
          username: data?.username ?? '',
          role: data?.role ?? '',
        });
      }
      navigation?.navigate('Home');
    } catch (err: any) {
      setLoginError('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const needsClientId = !savedClientId || showChangeClientId;
  const canLogin = username.length > 0 && password.length > 0 && resolvedClientId.length > 0;

  const isClientFocused = focusedField.current === 'clientId';
  const isUserFocused   = focusedField.current === 'username';
  const isPassFocused   = focusedField.current === 'password';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* ── Top bar ── */}
          <View style={styles.topBar}>
            <Text style={styles.brandText}>
              Trellis<Text style={styles.brandTextBlue}>CO</Text>
            </Text>
          </View>

          {/* ── Card ── */}
          <View style={styles.card}>
            <Text style={styles.title}>Secure Sign In</Text>
            <Text style={styles.subtitle}>Enter your workspace credentials to continue.</Text>

            {/* ── Client ID ── */}
            {needsClientId ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>CLIENT ID</Text>
                <TextInput
                  ref={clientIdRef}
                  style={[styles.input, isClientFocused && styles.inputFocused]}
                  placeholder="TRELLIS-0000"
                  placeholderTextColor={C.gray400}
                  value={clientId}
                  onChangeText={t => setClientId(t.toUpperCase())}
                  onFocus={() => { focusedField.current = 'clientId'; }}
                  onBlur={() => { focusedField.current = null; forceUpdate(); }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => usernameRef.current?.focus()}
                  blurOnSubmit={false}
                />
                {showChangeClientId && (
                  <TouchableOpacity onPress={() => { setShowChangeClientId(false); setClientId(''); }}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>CLIENT ID</Text>
                <View style={styles.savedRow}>
                  <Text style={styles.savedValue}>{savedClientId}</Text>
                  <TouchableOpacity onPress={() => { setShowChangeClientId(true); setClientId(''); }}>
                    <Text style={styles.changeText}>Change</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ── Username ── */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>USERNAME</Text>
              <TextInput
                ref={usernameRef}
                style={[styles.input, isUserFocused && styles.inputFocused]}
                placeholder="name@company.com"
                placeholderTextColor={C.gray400}
                value={username}
                onChangeText={setUsername}
                onFocus={() => { focusedField.current = 'username'; }}
                onBlur={() => { focusedField.current = null; forceUpdate(); }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                blurOnSubmit={false}
              />
            </View>

            {/* ── Password ── */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>PASSWORD</Text>
                <TouchableOpacity activeOpacity={0.7}>
                  <Text style={styles.forgotText}>FORGOT?</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.input, styles.passwordBox, isPassFocused && styles.inputFocused]}>
                <TextInput
                  ref={passwordRef}
                  style={styles.passwordInput}
                  placeholder="••••••••"
                  placeholderTextColor={C.gray400}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => { focusedField.current = 'password'; }}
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

            {/* ── Error ── */}
            {loginError ? <Text style={styles.errorText}>{loginError}</Text> : null}

            {/* ── Sign In Button ── */}
            <Animated.View style={{ transform: [{ scale: scaleBtn }] }}>
              <TouchableOpacity
                style={[styles.signInBtn, !canLogin && styles.signInBtnDisabled]}
                onPress={handleLogin}
                activeOpacity={0.88}
                disabled={loading || !canLogin}
              >
                {loading
                  ? <ActivityIndicator color={C.white} size="small" />
                  : <Text style={styles.signInText}>Sign In to Dashboard</Text>
                }
              </TouchableOpacity>
            </Animated.View>

            {/* ── Divider ── */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR AUTHENTICATE WITH</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* ── SSO / Biometric ── */}
            <View style={styles.altRow}>
              <TouchableOpacity style={styles.altBtn} activeOpacity={0.7}>
                <SsoIcon />
                <Text style={styles.altBtnText}>SSO</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.altBtn} activeOpacity={0.7}>
                <BiometricIcon />
                <Text style={styles.altBtnText}>BIOMETRIC</Text>
              </TouchableOpacity>
            </View>

            {/* ── Divider ── */}
            <View style={styles.dividerLine2} />

            {/* ── Security Notice ── */}
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                This is a secure system authorized for TrellisCO clients only. All access is logged and monitored for architectural compliance.
              </Text>
            </View>
          </View>

          {/* ── Footer ── */}
          <View style={styles.footer}>
            <View style={styles.footerLinks}>
              <Text style={styles.footerLink}>PRIVACY{'\n'}POLICY</Text>
              <Text style={styles.footerLink}>SECURITY{'\n'}ARCHITECTURE</Text>
              <Text style={styles.footerLink}>TERMS OF{'\n'}SERVICE</Text>
            </View>
            <Text style={styles.footerCopy}>© 2024 TRELLISCO INTERNATIONAL. ALL RIGHTS RESERVED.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ── Styles ───────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: C.bg },
  flex:  { flex: 1 },
  scroll: { flexGrow: 1, backgroundColor: C.bg },

  topBar: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 16,
    backgroundColor: C.bg,
  },
  brandText: {
    fontSize: 30,
    fontWeight: '900',
    color: C.black,
    letterSpacing: -0.5,
  },

  brandTextBlue: {
    fontSize: 30,
    fontWeight: '900',
    color: C.blue,
    letterSpacing: -0.5,
  },

  card: {
    marginHorizontal: 16,
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },

  title: {
    fontSize: 22,
    fontWeight: '800',
    color: C.black,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: C.gray600,
    marginBottom: 24,
    lineHeight: 18,
  },

  fieldGroup: { marginBottom: 20 },

  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: C.gray600,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  forgotText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.blue,
    letterSpacing: 1,
  },

  input: {
    backgroundColor: C.gray100,
    borderWidth: 1.5,
    borderColor: C.gray100,
    borderRadius: 8,
    paddingHorizontal: 16,
    height: 52,
    fontSize: 15,
    color: C.black,
  },
  inputFocused: {
    borderColor: C.blue,
    backgroundColor: C.white,
  },

  passwordBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 0,
  },
  passwordInput: {
    flex: 1,
    height: 52,
    paddingHorizontal: 16,
    fontSize: 15,
    color: C.black,
  },
  eyeBtn: { paddingHorizontal: 14 },

  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.gray100,
    borderRadius: 8,
    paddingHorizontal: 16,
    height: 52,
    borderWidth: 1.5,
    borderColor: C.gray100,
  },
  savedValue: {
    fontSize: 15,
    fontWeight: '700',
    color: C.blue,
  },
  changeText: {
    fontSize: 13,
    fontWeight: '700',
    color: C.blue,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.blue,
    marginTop: 6,
  },

  errorText: {
    color: C.red,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },

  signInBtn: {
    backgroundColor: C.blue,
    borderRadius: 8,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  signInBtnDisabled: {
    backgroundColor: C.gray200,
  },
  signInText: {
    fontSize: 16,
    fontWeight: '700',
    color: C.white,
    letterSpacing: 0.2,
  },

  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: C.gray200,
  },
  dividerText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.gray400,
    letterSpacing: 1.2,
    marginHorizontal: 12,
  },

  altRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  altBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: C.gray200,
    borderRadius: 8,
    height: 52,
    backgroundColor: C.white,
  },
  altBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: C.black,
    letterSpacing: 1,
  },

  dividerLine2: {
    height: 1,
    backgroundColor: C.gray200,
    marginBottom: 20,
  },

  noticeBox: {
    borderLeftWidth: 3,
    borderLeftColor: C.blue,
    paddingLeft: 12,
  },
  noticeText: {
    fontSize: 12,
    color: C.gray600,
    lineHeight: 18,
  },

  footer: {
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  footerLink: {
    fontSize: 10,
    fontWeight: '700',
    color: C.gray400,
    letterSpacing: 0.8,
    lineHeight: 15,
  },
  footerCopy: {
    fontSize: 10,
    color: C.gray400,
    letterSpacing: 0.5,
    lineHeight: 15,
  },
});

export default LoginScreen;
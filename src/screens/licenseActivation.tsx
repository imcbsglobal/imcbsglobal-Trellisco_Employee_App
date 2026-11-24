import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  StatusBar, KeyboardAvoidingView,
  ActivityIndicator, Animated, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import QRScannerModal, { QRScanResult } from '../components/QRScannerModal';
import { License } from '../utils/license';
import { playReactionSound } from '../utils/sounds';

const C = {
  black:    '#0A0A0A',
  charcoal: '#1A1A1A',
  midGray:  '#6B7280',
  softGray: '#9CA3AF',
  mist:     '#E5E7EB',
  white:    '#FFFFFF',
  blue:     '#2563EB',
  blueBg:   '#EFF4FF',
  red:      '#DC2626',
  green:    '#16A34A',
};

const KeyIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"
      stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const UserIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={C.softGray} strokeWidth="1.8" />
    <Path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const DeviceIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Rect x="5" y="2" width="14" height="20" rx="2" stroke={C.softGray} strokeWidth="1.8" />
    <Path d="M12 18h.01" stroke={C.softGray} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const QrScanIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="3" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Rect x="14" y="3" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Rect x="3" y="14" width="7" height="7" rx="1" stroke={C.blue} strokeWidth="1.8" />
    <Path d="M14 14h3M17 14v3M14 21h3.5M21 14v3M17.5 21h3.5M14 17.5h3" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const LicenseActivationScreen = ({ navigation }: { navigation?: any }) => {
  const [licenseKey, setLicenseKey]   = useState('');
  const [userName, setUserName]       = useState('');
  const [deviceId, setDeviceId]       = useState('');
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [successMsg, setSuccessMsg]   = useState<string | null>(null);
  const [initLoading, setInitLoading] = useState(true);
  const [showLicenseScanner, setShowLicenseScanner] = useState(false);

  const licenseRef   = useRef<TextInput>(null);
  const userNameRef  = useRef<TextInput>(null);
  const fadeAnim     = useRef(new Animated.Value(0)).current;
  const slideAnim    = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();

    Promise.all([
      License.initDeviceId(),
      License.initDeviceName(),
    ]).then(([id]) => {
      setDeviceId(id);
      setInitLoading(false);
    });
  }, []);

  const handleActivate = async () => {
    if (!licenseKey.trim() || !deviceId) return;

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    if (licenseKey.trim() === License.getDemoLicenseKey()) {
      await new Promise(r => setTimeout(r, 500));
      License.registerDemoLicense();
      setLoading(false);
      setSuccessMsg('Demo license activated!');
      setTimeout(() => {
        navigation?.reset({ index: 0, routes: [{ name: 'Login' }] });
      }, 1200);
      return;
    }

    const result = await License.register(licenseKey.trim(), deviceId, userName.trim());
    setLoading(false);

    if (result.success) {
      setSuccessMsg(result.message);
      setTimeout(() => {
        navigation?.reset({ index: 0, routes: [{ name: 'Login' }] });
      }, 1200);
    } else {
      setError(result.message);
    }
  };

  const handleLicenseScanned = (result: QRScanResult) => {
    const scannedKey = result.licenseKey?.trim();
    if (!scannedKey) return;

    setLicenseKey(scannedKey);
    setError(null);
    setSuccessMsg(null);
    setShowLicenseScanner(false);
    playReactionSound();
  };

  if (initLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator color={C.blue} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  const canActivate = licenseKey.trim().length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={styles.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={styles.centered}>
            <Animated.View style={[styles.welcomeWrap, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
              <Image source={require('../../assets/trelogin.png')} style={styles.logoImage} />
              <Text style={styles.welcomeSub}>Activate your license to continue</Text>
            </Animated.View>

            <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
              <View style={styles.fieldGroup}>
                  <Text style={styles.label}>License Key</Text>
                  <View style={styles.inputWrap}>
                    <View style={styles.inputIcon}><KeyIcon /></View>
                    <TextInput
                      ref={licenseRef}
                      style={styles.input}
                      placeholder="Enter your license key"
                      placeholderTextColor={C.softGray}
                      value={licenseKey}
                      onChangeText={setLicenseKey}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleActivate}
                    />
                    <TouchableOpacity
                      style={styles.licenseQrBtn}
                      onPress={() => {
                        licenseRef.current?.blur();
                        setError(null);
                        setSuccessMsg(null);
                        setShowLicenseScanner(true);
                      }}
                      activeOpacity={0.8}
                      accessibilityLabel="Scan license key QR code"
                    >
                      <QrScanIcon />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Username</Text>
                  <View style={styles.inputWrap}>
                    <View style={styles.inputIcon}><UserIcon /></View>
                    <TextInput
                      ref={userNameRef}
                      style={styles.input}
                      placeholder="Enter your username"
                      placeholderTextColor={C.softGray}
                      value={userName}
                      onChangeText={setUserName}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      returnKeyType="next"
                      onSubmitEditing={() => licenseRef.current?.focus()}
                      blurOnSubmit={false}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Device ID</Text>
                  <View style={[styles.inputWrap, styles.deviceWrap]}>
                    <View style={styles.inputIcon}><DeviceIcon /></View>
                    <Text style={styles.deviceText} numberOfLines={1}>{deviceId}</Text>
                  </View>
                </View>

                {error ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                {successMsg ? (
                  <View style={styles.successBox}>
                    <Text style={styles.successText}>{successMsg}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.activateBtn, !canActivate && styles.activateBtnDisabled]}
                  onPress={handleActivate}
                  activeOpacity={0.88}
                  disabled={loading || !canActivate}
                >
                  {loading
                    ? <ActivityIndicator color={C.white} size="small" />
                    : <Text style={styles.activateText}>Activate License</Text>
                  }
                </TouchableOpacity>
            </Animated.View>
          </View>
        </KeyboardAvoidingView>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            © 2026 TrellisCo. All rights reserved.
          </Text>
        </View>
      </View>

      <QRScannerModal
        visible={showLicenseScanner}
        mode="license"
        onClose={() => setShowLicenseScanner(false)}
        onScanned={handleLicenseScanned}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: C.white },
  container: { flex: 1, backgroundColor: C.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { flex: 1, justifyContent: 'flex-start', paddingTop: 80 },

  welcomeWrap: {
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 16,
    alignItems: 'center',
  },
  welcomeTitle: {
    fontSize: 28, fontWeight: '800', color: C.charcoal,
    letterSpacing: -0.5, marginBottom: 2, textAlign: 'center',
  },
  welcomeSub: {
    fontSize: 12, color: C.midGray, fontWeight: '400', lineHeight: 17, textAlign: 'center',
    marginTop: 2,
  },
  logoImage: {
    width: 200,
    height: 94,
    resizeMode: 'contain',
  },

  card: {
    marginHorizontal: 16,
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 0.5,
    borderColor: C.mist,
  },

  fieldGroup: { marginBottom: 14 },
  label: {
    fontSize: 11, fontWeight: '600', color: C.charcoal,
    marginBottom: 5,
  },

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
  licenseQrBtn: {
    width: 40,
    height: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    backgroundColor: C.blueBg,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },

  deviceWrap: {
    backgroundColor: C.blueBg,
    borderColor: '#DBEAFE',
  },
  deviceText: {
    flex: 1, fontSize: 13, fontWeight: '600', color: C.blue,
  },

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

  successBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  successText: {
    color: C.green, fontSize: 12, fontWeight: '500', lineHeight: 17,
  },

  activateBtn: {
    backgroundColor: C.blue,
    borderRadius: 10,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  activateBtnDisabled: { backgroundColor: '#BFDBFE' },
  activateText: {
    fontSize: 15, fontWeight: '700', color: C.white, letterSpacing: 0.2,
  },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 11, color: C.softGray, textAlign: 'center', lineHeight: 16,
  },
});

export default LicenseActivationScreen;

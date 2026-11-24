import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Modal, StyleSheet, Text, TouchableOpacity,
  useWindowDimensions, View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg';

export interface QRScanResult {
  clientId?: string;
  username?: string;
  password?: string;
  licenseKey?: string;
}

export type QRScanMode = 'credentials' | 'license';

interface Props {
  visible: boolean;
  mode?: QRScanMode;
  onClose: () => void;
  onScanned: (result: QRScanResult) => void;
}

const C = {
  black:    '#0A0A0A',
  white:    '#FFFFFF',
  blue:     '#2563EB',
};

const EXTRACTION_RULES: Array<[keyof QRScanResult, RegExp]> = [
  ['clientId', /client\s*id\s*[:\-]\s*([^\n\r,;]+)/i],
  ['username', /username\s*[:\-]\s*([^\n\r,;]+)/i],
  ['password', /password\s*[:\-]\s*([^\n\r,;]+)/i],
];

function extractCredentials(qr: string): QRScanResult {
  const result: QRScanResult = {};
  for (const [key, re] of EXTRACTION_RULES) {
    const match = qr.match(re);
    if (match?.[1]) result[key] = match[1].trim();
  }
  return result;
}

function extractLicenseKey(qr: string): string | undefined {
  const value = qr.trim();
  if (!value) return undefined;

  if (value.startsWith('{')) {
    try {
      const parsed = JSON.parse(value);
      const key = parsed?.licenseKey ?? parsed?.license_key;
      if (typeof key === 'string' && key.trim()) return key.trim();
    } catch {}
  }

  const labeled = value.match(/license[\s_-]*key\s*[:=]\s*([^\n\r,;}&]+)/i);
  if (labeled?.[1]) return labeled[1].trim();

  const query = value.match(/[?&](?:license_key|licenseKey)=([^&#\s]+)/i);
  if (query?.[1]) {
    try {
      return decodeURIComponent(query[1]);
    } catch {
      return query[1];
    }
  }

  if (value.length <= 255 && !/[\s{}]/.test(value)) return value;
  return undefined;
}

const CloseIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M18 6L6 18M6 6l12 12" stroke={C.white} strokeWidth="2.2" strokeLinecap="round" />
  </Svg>
);

const ScanIcon = ({ color = C.blue }: { color?: string }) => (
  <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
    <Path d="M8 4H6a2 2 0 0 0-2 2v2M16 4h2a2 2 0 0 1 2 2v2M8 20H6a2 2 0 0 1-2-2v-2M16 20h2a2 2 0 0 0 2-2v-2" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
    <Path d="M8 12h8" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
  </Svg>
);

const ShieldIcon = () => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3l7 3v5c0 4.6-2.9 8.1-7 10-4.1-1.9-7-5.4-7-10V6l7-3z" stroke={C.white} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M9 12l2 2 4-4" stroke={C.white} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export default function QRScannerModal({ visible, mode = 'credentials', onClose, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const busyRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanAnimation = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 560;
  const frameSize = Math.min(width * 0.74, height * (compact ? 0.48 : 0.52), 320);
  const frameLeft = (width - frameSize) / 2;
  const frameTop = compact ? 74 : (height - frameSize) / 2;
  const showHeading = !compact && frameTop >= 180;
  const licenseMode = mode === 'license';
  const needsPermission = permission !== null && !permission.granted;

  useEffect(() => {
    if (visible) {
      setScanning(true);
      setNotice(null);
      busyRef.current = false;
    }

    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !scanning) {
      scanAnimation.stopAnimation();
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnimation, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(scanAnimation, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ]),
    );
    animation.start();

    return () => animation.stop();
  }, [scanAnimation, scanning, visible]);

  const handleBarcodeScanned = ({ data }: { type: string; data: string }) => {
    if (busyRef.current) return;
    busyRef.current = true;

    if (mode === 'license') {
      const licenseKey = extractLicenseKey(data);
      if (licenseKey) {
        setScanning(false);
        onScanned({ licenseKey });
        return;
      }
      setNotice('No license key found in this QR code.');
    } else {
      const creds = extractCredentials(data);
      if (creds.username && creds.password) {
        setScanning(false);
        onScanned(creds);
        return;
      }
      setNotice('No credentials found in this QR code.');
    }
    retryTimerRef.current = setTimeout(() => {
      busyRef.current = false;
    }, 1200);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
    }, 2800);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {needsPermission ? (
          <View style={styles.permissionWrap}>
            <View style={styles.permissionCard}>
              <View style={styles.permissionIcon}>
                <ScanIcon color={C.white} />
              </View>
              <Text style={styles.permissionEyebrow}>{licenseMode ? 'QR LICENSE ACTIVATION' : 'QR QUICK SIGN-IN'}</Text>
              <Text style={styles.permissionTitle}>Camera access needed</Text>
              <Text style={styles.permissionText}>
                {licenseMode
                  ? 'Allow camera access to scan your license QR code and fill the key automatically.'
                  : 'Allow camera access to scan your secure sign-in QR code and fill your credentials automatically.'}
              </Text>
              {permission?.canAskAgain ? (
                <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission} activeOpacity={0.85}>
                  <LinearGradient colors={['#2563EB', '#4F7DF3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.permissionBtnGradient}>
                    <Text style={styles.permissionBtnText}>Allow camera access</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ) : (
                <View style={styles.permissionDeniedBox}>
                  <Text style={styles.permissionDenied}>Camera access is disabled. Enable it in your device settings to continue.</Text>
                </View>
              )}
              <View style={styles.permissionPrivacy}>
                <ShieldIcon />
                <Text style={styles.permissionPrivacyText}>
                  {licenseMode ? 'Your license key remains on this device' : 'Your credentials remain on this device'}
                </Text>
              </View>
            </View>
          </View>
        ) : permission === null ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={C.white} />
            <Text style={styles.loadingText}>{licenseMode ? 'Preparing license scanner…' : 'Preparing secure scanner…'}</Text>
          </View>
        ) : (
          <>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              active={scanning}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanning ? handleBarcodeScanned : undefined}
            />

            <Svg pointerEvents="none" style={StyleSheet.absoluteFillObject} width={width} height={height}>
              <Defs>
                <Mask id="qrScanMask" x="0" y="0" width={width} height={height} maskUnits="userSpaceOnUse">
                  <Rect x="0" y="0" width={width} height={height} fill="black" />
                  <Rect x={frameLeft} y={frameTop} width={frameSize} height={frameSize} rx={28} fill="white" />
                </Mask>
              </Defs>
              <Rect x="0" y="0" width={width} height={height} fill="rgba(0,0,0,0.62)" mask="url(#qrScanMask)" />
            </Svg>

            {showHeading ? (
              <View pointerEvents="none" style={[styles.scanHeading, { top: frameTop - 54 }]}>
                <Text style={styles.scanTitle}>{licenseMode ? 'Scan license QR code' : 'Scan your QR code'}</Text>
              </View>
            ) : null}

            <View
              pointerEvents="none"
              style={[styles.scanFrame, { left: frameLeft, top: frameTop, width: frameSize, height: frameSize }]}
            >
              <View style={[styles.corner, styles.cornerTopLeft]} />
              <View style={[styles.corner, styles.cornerTopRight]} />
              <View style={[styles.corner, styles.cornerBottomLeft]} />
              <View style={[styles.corner, styles.cornerBottomRight]} />
              <Animated.View
                style={[
                  styles.scanLine,
                  {
                    transform: [{
                      translateY: scanAnimation.interpolate({
                        inputRange: [0, 1],
                        outputRange: [4, frameSize - 6],
                      }),
                    }],
                  },
                ]}
              />
            </View>

            {notice ? (
              <Text style={[styles.errorText, { bottom: Math.max(insets.bottom, 18) }]}>{notice}</Text>
            ) : null}
          </>
        )}

        <View style={[styles.topBar, { top: insets.top + 10 }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8} accessibilityLabel={licenseMode ? 'Close license QR scanner' : 'Close QR scanner'}>
            <CloseIcon />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.black,
  },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(10,15,25,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanHeading: {
    position: 'absolute',
    left: 28,
    right: 28,
    alignItems: 'center',
    zIndex: 2,
  },
  scanTitle: {
    color: C.white,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  scanFrame: {
    position: 'absolute',
    zIndex: 2,
  },
  corner: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderColor: C.white,
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 20,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 20,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 20,
  },
  cornerBottomRight: {
    right: 0,
    bottom: 0,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: 20,
  },
  scanLine: {
    position: 'absolute',
    left: 18,
    right: 18,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#60A5FA',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 7,
    elevation: 8,
  },
  errorText: {
    position: 'absolute',
    left: 24,
    right: 24,
    zIndex: 3,
    color: '#FF6B6B',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  permissionWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  permissionCard: {
    width: '100%',
    maxWidth: 440,
    alignItems: 'center',
    paddingHorizontal: 26,
    paddingVertical: 30,
    borderRadius: 26,
    backgroundColor: 'rgba(15,23,42,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  permissionIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.blue,
    shadowColor: C.blue,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
    elevation: 8,
  },
  permissionEyebrow: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 22,
  },
  permissionTitle: {
    color: C.white,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 8,
    textAlign: 'center',
  },
  permissionText: {
    color: 'rgba(255,255,255,0.66)',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 10,
  },
  permissionBtn: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 24,
  },
  permissionBtnGradient: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    paddingHorizontal: 24,
  },
  permissionBtnText: {
    color: C.white,
    fontSize: 15,
    fontWeight: '700',
  },
  permissionDeniedBox: {
    width: '100%',
    padding: 14,
    borderRadius: 13,
    marginTop: 24,
    backgroundColor: 'rgba(220,38,38,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.22)',
  },
  permissionDenied: {
    color: '#FCA5A5',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  permissionPrivacy: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    marginTop: 24,
    paddingTop: 18,
  },
  permissionPrivacyText: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 11,
    fontWeight: '500',
    marginLeft: 8,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 14,
  },
});
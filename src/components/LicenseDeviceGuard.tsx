import React, { useCallback, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { License } from '../utils/license';
import { Auth } from '../utils/auth';

export default function LicenseDeviceGuard() {
  const navigation = useNavigation<any>();
  const checkingRef = useRef(false);
  const alertedRef = useRef(false);

  const handleRemoved = useCallback(async () => {
    if (alertedRef.current) return;
    alertedRef.current = true;
    Alert.alert(
      'Device Removed',
      'Your device is removed from the license. Please re-login or contact admin.',
      [
        {
          text: 'OK',
          onPress: async () => {
            try { Auth.clear(); } catch {}
            try { await License.removeActiveLicenseLocal(); } catch {}
            alertedRef.current = false;
            const target = License.isActivated() ? 'Login' : 'LicenseActivation';
            navigation.reset({ index: 0, routes: [{ name: target }] });
          },
        },
      ],
      { cancelable: false }
    );
  }, [navigation]);

  const runCheck = useCallback(async () => {
    if (checkingRef.current || alertedRef.current) return;
    if (!License.isActivated() || License.isDemoLicense()) return;
    checkingRef.current = true;
    try {
      const status = await License.checkDeviceRemoved();
      if (status === 'removed') {
        await handleRemoved();
      }
    } finally {
      checkingRef.current = false;
    }
  }, [handleRemoved]);

  useEffect(() => {
    runCheck();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') runCheck();
    });
    return () => sub.remove();
  }, [runCheck]);

  return null;
}

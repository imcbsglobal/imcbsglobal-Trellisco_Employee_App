import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from './src/screens/login';
import HomeScreen  from './src/screens/homescreen';
import LicenseActivationScreen from './src/screens/licenseActivation';
import LicensesListScreen from './src/screens/licensesListScreen';
import { Auth } from './src/utils/auth';
import { License } from './src/utils/license';
import { checkForUpdate, UpdateResult } from './src/utils/updateChecker';
import OfflineBanner from './src/components/OfflineBanner';
import UpdateModal from './src/components/UpdateModal';
import BrandLoader from './src/components/BrandLoader';
import LicenseDeviceGuard from './src/components/LicenseDeviceGuard';
import { syncSeasonalAppIcon } from './src/utils/seasonalAppIcon';
import LocationTrackingConsentModal from './src/components/LocationTrackingConsentModal';
import {
  initializeLocationTracking,
  openLocationSettings,
  reconcileLocationTracking,
  requestLocationConsent,
  setLocationConsentPrompt,
} from './src/services/locationTracking/locationTrackingService';
import { LocationTrackingConsent } from './src/services/locationTracking/locationTrackingTypes';

type Route = 'LicenseActivation' | 'Login' | 'Home' | 'LicensesList';

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady]               = useState(false);
  const [initialRoute, setInitialRoute] = useState<Route>('LicenseActivation');
  const [showUpdate, setShowUpdate]     = useState(false);
  const [updateData, setUpdateData]     = useState<UpdateResult | null>(null);
  const [trackingConsent, setTrackingConsent] = useState<LocationTrackingConsent | null>(null);
  const [trackingConsentVisible, setTrackingConsentVisible] = useState(false);
  const [trackingConsentError, setTrackingConsentError] = useState<string | null>(null);
  const splashHiddenRef = useRef(false);

  const hideSplash = useCallback(() => {
    if (splashHiddenRef.current) return;
    splashHiddenRef.current = true;
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
    });
  }, []);

  useEffect(() => {
    void syncSeasonalAppIcon();
  }, []);

  useEffect(() => {
    setLocationConsentPrompt((consent) => {
      setTrackingConsent(consent);
      setTrackingConsentVisible(true);
    });
    initializeLocationTracking();
    return () => setLocationConsentPrompt(null);
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(hideSplash, 10000);

    Promise.all([
      Auth.restore(),
      License.restore(),
    ]).then(() => {
      let route: Route = 'LicenseActivation';
      if (License.isActivated()) {
        route = Auth.isLoggedIn() ? 'Home' : 'Login';
      }
      if (Auth.isLoggedIn()) {
        void reconcileLocationTracking();
      }
      setInitialRoute(route);
      setReady(true);
      hideSplash();

      checkForUpdate().then((result) => {
        if (result?.updateAvailable) {
          setUpdateData(result);
          setShowUpdate(true);
        }
      });
    }).catch(() => {
      setInitialRoute('LicenseActivation');
      setReady(true);
      hideSplash();
    });

    return () => clearTimeout(fallbackTimer);
  }, [hideSplash]);

  if (!ready) return <BrandLoader />;

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer>
        <LicenseDeviceGuard />
        <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
          <Stack.Screen name="LicenseActivation" component={LicenseActivationScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Home"  component={HomeScreen}  />
          <Stack.Screen name="LicensesList" component={LicensesListScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <OfflineBanner />
      <LocationTrackingConsentModal
        visible={trackingConsentVisible}
        errorMessage={trackingConsentError}
        onCancel={() => setTrackingConsentVisible(false)}
        onAllow={async () => {
          if (!trackingConsent) return;
          setTrackingConsentError(null);
          const result = await requestLocationConsent(trackingConsent);
          setTrackingConsentVisible(false);
          if (result === 'denied') {
            openLocationSettings();
          } else if (result === 'failed') {
            setTrackingConsentError('Consent could not be confirmed by the server. Tracking was not started.');
            setTrackingConsentVisible(true);
          } else {
            await reconcileLocationTracking();
          }
        }}
      />
      {updateData && (
        <UpdateModal
          visible={showUpdate}
          latestVersion={updateData.latestVersion}
          storeUrl={updateData.storeUrl}
          releaseNotes={updateData.releaseNotes}
          onUpdate={() => setShowUpdate(false)}
          onDismiss={() => setShowUpdate(false)}
        />
      )}
    </View>
  );
}
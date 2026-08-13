import { useEffect, useState } from 'react';
import { View } from 'react-native';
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

type Route = 'LicenseActivation' | 'Login' | 'Home' | 'LicensesList';

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady]               = useState(false);
  const [initialRoute, setInitialRoute] = useState<Route>('LicenseActivation');
  const [showUpdate, setShowUpdate]     = useState(false);
  const [updateData, setUpdateData]     = useState<UpdateResult | null>(null);

  useEffect(() => {
    Promise.all([
      Auth.restore(),
      License.restore(),
    ]).then(() => {
      if (!License.isActivated()) {
        setInitialRoute('LicenseActivation');
      } else if (!Auth.isLoggedIn()) {
        setInitialRoute('Login');
      } else {
        setInitialRoute('Home');
      }
      setReady(true);

      checkForUpdate().then((result) => {
        if (result?.updateAvailable) {
          setUpdateData(result);
          setShowUpdate(true);
        }
      });
    });
  }, []);

  if (!ready) return null;

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
          <Stack.Screen name="LicenseActivation" component={LicenseActivationScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Home"  component={HomeScreen}  />
          <Stack.Screen name="LicensesList" component={LicensesListScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <OfflineBanner />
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
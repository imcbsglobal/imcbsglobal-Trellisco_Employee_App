import { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from './src/screens/login';
import HomeScreen  from './src/screens/homescreen';
import LicenseActivationScreen from './src/screens/licenseActivation';
import LicensesListScreen from './src/screens/licensesListScreen';
import { Auth } from './src/utils/auth';
import { License } from './src/utils/license';

type Route = 'LicenseActivation' | 'Login' | 'Home' | 'LicensesList';

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady]               = useState(false);
  const [initialRoute, setInitialRoute] = useState<Route>('LicenseActivation');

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
    });
  }, []);

  if (!ready) return null;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
        <Stack.Screen name="LicenseActivation" component={LicenseActivationScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Home"  component={HomeScreen}  />
        <Stack.Screen name="LicensesList" component={LicensesListScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
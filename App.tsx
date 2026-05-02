import { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from './src/screens/login';
import HomeScreen  from './src/screens/homescreen';
import { Auth } from './src/utils/auth';

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady]               = useState(false);
  const [initialRoute, setInitialRoute] = useState<'Login' | 'Home'>('Login');

  useEffect(() => {
    // Restore persisted session before rendering any screen
    Auth.restore().then(() => {
      setInitialRoute(Auth.isLoggedIn() ? 'Home' : 'Login');
      setReady(true);
    });
  }, []);

  // Wait until session is restored — avoids login flash for logged-in users
  if (!ready) return null;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Home"  component={HomeScreen}  />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
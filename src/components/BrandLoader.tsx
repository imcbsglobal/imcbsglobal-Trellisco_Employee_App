import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StatusBar, StyleSheet, View } from 'react-native';

const GREETINGS = [
  'Welcome to TrellisCo HRMS',
  'Your workplace, simplified',
  'Attendance made easy',
  'Stay connected, stay productive',
];

const TRANSITION_DURATION = 1000;

const BrandLoader = () => {
  const breath = useRef(new Animated.Value(0)).current;
  const incomingOpacity = useRef(new Animated.Value(0)).current;
  const outgoingOpacity = useRef(new Animated.Value(0)).current;
  const greetingIndexRef = useRef(0);
  const crossfadeRef = useRef<Animated.CompositeAnimation | null>(null);
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();
    return () => animation.stop();
  }, [breath]);

  useEffect(() => {
    crossfadeRef.current?.stop();
    incomingOpacity.setValue(0);

    const timing = {
      duration: TRANSITION_DURATION,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    };

    if (previousIndex !== null) {
      outgoingOpacity.setValue(1);
      crossfadeRef.current = Animated.parallel([
        Animated.timing(incomingOpacity, { ...timing, toValue: 1 }),
        Animated.timing(outgoingOpacity, { ...timing, toValue: 0 }),
      ]);
    } else {
      crossfadeRef.current = Animated.timing(incomingOpacity, { ...timing, toValue: 1 });
    }

    crossfadeRef.current.start();
    return () => crossfadeRef.current?.stop();
  }, [greetingIndex, previousIndex, incomingOpacity, outgoingOpacity]);

  useEffect(() => {
    const timer = setInterval(() => {
      const current = greetingIndexRef.current;
      const next = (current + 1) % GREETINGS.length;
      greetingIndexRef.current = next;
      setPreviousIndex(current);
      setGreetingIndex(next);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const opacity = breath.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.logoWrap}>
        <Animated.Image
          source={require('../../assets/trellisco_linear_logo.png')}
          style={[styles.logo, { transform: [{ scale }], opacity }]}
          resizeMode="contain"
        />
        <View style={styles.greetingWrap}>
          {previousIndex !== null && (
            <Animated.Text
              style={[styles.greeting, styles.greetingStacked, { opacity: outgoingOpacity }]}
            >
              {GREETINGS[previousIndex]}
            </Animated.Text>
          )}
          <Animated.Text style={[styles.greeting, { opacity: incomingOpacity }]}>
            {GREETINGS[greetingIndex]}
          </Animated.Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  logoWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '50%', maxWidth: 180, aspectRatio: 1 },
  greetingWrap: {
    width: '100%',
    minHeight: 16,
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    fontSize: 12,
    fontWeight: '300',
    fontStyle: 'italic',
    color: '#94A3B8',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  greetingStacked: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});

export default BrandLoader;

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts } from 'expo-font';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';

interface Props {
  visible: boolean;
  onContinue: () => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const RINGS = [
  { size: 300, color: '#7B1FA2' },
  { size: 258, color: '#2E7D32' },
  { size: 216, color: '#FFFDE7' },
  { size: 174, color: '#E53935' },
  { size: 132, color: '#FF8F00' },
  { size: 90, color: '#FFD700' },
];

const PETAL_COLORS = ['#FF9933', '#FFD700', '#E53935', '#F06292', '#FFF176', '#BA68C8', '#66BB6A'];

type PetalConfig = {
  x: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  spin: number;
  color: string;
};

const buildPetals = (count: number): PetalConfig[] =>
  Array.from({ length: count }, (_, i) => ({
    x: Math.random() * 92,
    size: 10 + Math.random() * 8,
    duration: 2600 + Math.random() * 2200,
    delay: i * 260 + Math.random() * 400,
    drift: (Math.random() - 0.5) * 90,
    spin: 240 + Math.random() * 360,
    color: PETAL_COLORS[i % PETAL_COLORS.length],
  }));

export default function OnamExperience({ visible, onContinue }: Props) {
  const bgFade = useRef(new Animated.Value(0)).current;
  const ringAnims = useRef(RINGS.map(() => new Animated.Value(0))).current;
  const flowerPetalAnims = useRef(Array.from({ length: 8 }, () => new Animated.Value(0))).current;
  const flowerCenterAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const btnAnim = useRef(new Animated.Value(0)).current;

  const petals = useMemo(() => buildPetals(14), []);
  const petalAnims = useRef(petals.map(() => new Animated.Value(0))).current;
  const [btnReady, setBtnReady] = useState(false);
  const [fontsLoaded] = useFonts({ Pacifico_400Regular });

  useEffect(() => {
    if (!visible) return;

    bgFade.setValue(0);
    ringAnims.forEach((v) => v.setValue(0));
    flowerPetalAnims.forEach((v) => v.setValue(0));
    flowerCenterAnim.setValue(0);
    titleAnim.setValue(0);
    btnAnim.setValue(0);
    setBtnReady(false);

    Animated.parallel([
      Animated.timing(bgFade, { toValue: 1, duration: 400, useNativeDriver: true }),
      ...ringAnims.map((v, i) =>
        Animated.spring(v, { toValue: 1, friction: 6, delay: 350 + i * 170, useNativeDriver: true }),
      ),
      ...flowerPetalAnims.map((v, i) =>
        Animated.spring(v, {
          toValue: 1,
          friction: 6,
          delay: 1550 + i * 70,
          useNativeDriver: true,
        }),
      ),
      Animated.sequence([
        Animated.delay(2200),
        Animated.spring(flowerCenterAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(1500),
        Animated.spring(titleAnim, { toValue: 1, friction: 7, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(2900),
        Animated.timing(btnAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
    ]).start();

    petalAnims.forEach((v, i) => {
      v.setValue(0);
      Animated.sequence([
        Animated.delay(petals[i].delay),
        Animated.loop(
          Animated.timing(v, {
            toValue: 1,
            duration: petals[i].duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ),
      ]).start();
    });

    const btnTimer = setTimeout(() => setBtnReady(true), 3000);
    return () => clearTimeout(btnTimer);
  }, [visible, bgFade, ringAnims, flowerPetalAnims, flowerCenterAnim, titleAnim, btnAnim, petalAnims, petals]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onContinue}>
      <Animated.View style={[styles.fill, { opacity: bgFade }]}>
        <LinearGradient colors={['#FFF8E7', '#FFE9B8', '#FFD98A']} style={styles.fill}>
          {/* ── Falling petals layer ── */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {petals.map((p, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.petal,
                  {
                    left: `${p.x}%`,
                    width: p.size,
                    height: p.size * 1.5,
                    borderRadius: p.size / 2,
                    backgroundColor: p.color,
                    transform: [
                      {
                        translateX: petalAnims[i].interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, p.drift],
                        }),
                      },
                      {
                        translateY: petalAnims[i].interpolate({
                          inputRange: [0, 1],
                          outputRange: [-60, SCREEN_H + 80],
                        }),
                      },
                      {
                        rotate: petalAnims[i].interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', `${p.spin}deg`],
                        }),
                      },
                    ],
                    opacity: petalAnims[i].interpolate({
                      inputRange: [0, 0.08, 0.85, 1],
                      outputRange: [0, 1, 1, 0],
                    }),
                  },
                ]}
              />
            ))}
          </View>

          {/* ── Center scene ── */}
          <View style={styles.center}>
            <View style={styles.pookalamWrap}>
              {RINGS.map((r, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.ring,
                    {
                      width: r.size,
                      height: r.size,
                      borderRadius: r.size / 2,
                      backgroundColor: r.color,
                      transform: [{ scale: ringAnims[i] }],
                      opacity: ringAnims[i],
                    },
                  ]}
                />
              ))}

              {/* ── Center flower bloom ── */}
              {flowerPetalAnims.map((v, i) => (
                <Animated.View
                  key={`fp${i}`}
                  style={{
                    position: 'absolute',
                    transform: [
                      { rotate: `${i * 45}deg` },
                      { translateY: -26 },
                      { scale: v },
                    ],
                  }}
                >
                  <View
                    style={[
                      styles.flowerPetal,
                      { backgroundColor: i % 2 === 0 ? '#E53935' : '#FFFDE7' },
                    ]}
                  />
                </Animated.View>
              ))}
              <Animated.View
                style={[
                  styles.flowerCenter,
                  { transform: [{ scale: flowerCenterAnim }] },
                ]}
              />
            </View>

            <Animated.Text
              style={[styles.title, { opacity: titleAnim, transform: [{ scale: titleAnim }] }]}
            >
              Happy Onam
            </Animated.Text>

            {/* ── Continue button ── */}
            <Animated.View
              style={[styles.footer, { opacity: btnAnim }]}
              pointerEvents={btnReady ? 'auto' : 'none'}
            >
              <TouchableOpacity onPress={onContinue} activeOpacity={0.7} style={styles.btn}>
                <Text style={styles.btnText}>Continue</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </LinearGradient>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },

  // ── Petals ──
  petal: {
    position: 'absolute',
    top: 0,
  },

  // ── Center scene ──
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pookalamWrap: {
    width: RINGS[0].size,
    height: RINGS[0].size,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  ring: {
    position: 'absolute',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  flowerPetal: {
    width: 16,
    height: 26,
    borderRadius: 8,
    marginLeft: -8,
    marginTop: -13,
  },
  flowerCenter: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#7B1FA2',
  },
  title: {
    fontFamily: 'Pacifico_400Regular',
    fontSize: 44,
    color: '#4E342E',
    textShadowColor: 'rgba(230, 81, 0, 0.25)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 8,
  },

  // ── Continue ──
  footer: {
    marginTop: 28,
  },
  btn: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E65100',
    paddingVertical: 8,
    paddingHorizontal: 32,
  },
  btnText: {
    color: '#E65100',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

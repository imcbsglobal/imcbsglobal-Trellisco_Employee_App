import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

const STORAGE_KEY = 'onboarding_tour_done_v1';
const { width, height } = Dimensions.get('window');

const C = {
  charcoal: '#1E293B',
  midGray: '#64748B',
  softGray: '#94A3B8',
  blue: '#5D6ECC',
  white: '#FFFFFF',
};

type StepConfig = {
  icon: string;
  title: string;
  description: string;
  targetY: number;
  tooltipSide: 'top' | 'bottom';
};

const steps: StepConfig[] = [
  {
    icon: 'announce',
    title: 'Announcements',
    description: 'Stay updated with company announcements right at the top. Swipe through for more updates.',
    targetY: 100,
    tooltipSide: 'bottom',
  },
  {
    icon: 'fingerprint',
    title: 'Punch In / Out',
    description: 'Check in to start your day, take breaks when needed, and check out when you leave. Your location is captured for accuracy.',
    targetY: 360,
    tooltipSide: 'bottom',
  },
  {
    icon: 'calendar',
    title: 'Daily Attendance',
    description: 'View your check-in and check-out times, total hours worked, and browse attendance by date.',
    targetY: 500,
    tooltipSide: 'bottom',
  },
  {
    icon: 'nav',
    title: 'Bottom Navigation',
    description: 'Quickly switch between Home, Calendar, Request, Reports, and Profile screens.',
    targetY: height - 110,
    tooltipSide: 'top',
  },
];

const iconMap: Record<string, React.ReactNode> = {
  announce: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M13.73 21a2 2 0 0 1-3.46 0" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
      <Circle cx="18" cy="5" r="3" stroke={C.blue} strokeWidth="1.8" />
      <Path d="M21 3l1 1-1 1" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  ),
  fingerprint: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c-.15 1.38-.36 3.05-.56 4.58M8.63 16.42c.46 1.5.9 2.88 1.16 3.74" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
      <Circle cx="12" cy="8" r="3" stroke={C.blue} strokeWidth="1.8" />
      <Path d="M17.36 6.64A6.97 6.97 0 0 1 19 11c0 1.67-.16 3.6-.43 5.42-.14.94-.3 1.85-.49 2.7" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M6.63 6.64A6.97 6.97 0 0 0 5 11c0 1.67.16 3.6.43 5.42" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  ),
  calendar: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="4" width="18" height="18" rx="2" stroke={C.blue} strokeWidth="1.8" />
      <Path d="M16 2v4M8 2v4M3 10h18" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke={C.blue} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  ),
  file: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={C.blue} strokeWidth="1.8" strokeLinejoin="round" />
      <Path d="M14 2v6h6" stroke={C.blue} strokeWidth="1.8" />
      <Path d="M12 18v-4M9 16h6" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  ),
  chart: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M18 20V10M12 20V4M6 20v-6" stroke={C.blue} strokeWidth="1.8" strokeLinecap="round" />
      <Circle cx="18" cy="6" r="2" stroke={C.blue} strokeWidth="1.8" />
      <Circle cx="12" cy="2" r="2" stroke={C.blue} strokeWidth="1.8" />
      <Circle cx="6" cy="10" r="2" stroke={C.blue} strokeWidth="1.8" />
    </Svg>
  ),
  nav: (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Rect x="2" y="3" width="20" height="18" rx="3" stroke={C.blue} strokeWidth="1.8" />
      <Path d="M2 9h20M9 21V9M15 21V9" stroke={C.blue} strokeWidth="1.8" />
    </Svg>
  ),
};

type Props = {
  visible: boolean;
  onComplete: () => void;
};

export default function OnboardingTour({ visible, onComplete }: Props) {
  const [step, setStep] = useState(0);
  const cardAnim = useRef(new Animated.Value(0)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setStep(0);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    cardAnim.setValue(0);
    ringAnim.setValue(0.6);
    Animated.parallel([
      Animated.spring(cardAnim, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
      Animated.timing(ringAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [step, visible]);

  const handleNext = () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      complete();
    }
  };

  const complete = async () => {
    try { await AsyncStorage.setItem(STORAGE_KEY, 'true'); } catch {}
    onComplete();
  };

  if (!visible) return null;

  const s = steps[step];
  const tooltipWidth = width - 64;
  const tooltipX = (width - tooltipWidth) / 2;
  const arrowSize = 14;

  const tooltipTop = s.tooltipSide === 'bottom'
    ? s.targetY + 20
    : s.targetY - 220;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={StyleSheet.absoluteFill} pointerEvents="auto">
        <View style={styles.backdrop} />
      </View>

      {/* Highlight ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.highlightRing,
          {
            top: s.targetY - 24,
            opacity: ringAnim.interpolate({ inputRange: [0.6, 1], outputRange: [0.3, 0] }),
            transform: [{ scale: ringAnim.interpolate({ inputRange: [0.6, 1], outputRange: [0.9, 1.4] }) }],
          },
        ]}
      />

      {/* Tooltip card */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.tooltip,
          {
            left: tooltipX,
            top: tooltipTop,
            opacity: cardAnim,
            transform: [
              {
                translateY: cardAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [s.tooltipSide === 'bottom' ? 20 : -20, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={[styles.cardBody, s.tooltipSide === 'bottom' ? { marginTop: arrowSize - 1 } : { marginBottom: arrowSize - 1 }]}>
          {/* Arrow pointing at the target */}
          <View style={[
            styles.arrowOuter,
            s.tooltipSide === 'bottom'
              ? { top: -(arrowSize - 1), alignSelf: 'center' }
              : { bottom: -(arrowSize - 1), alignSelf: 'center' },
          ]}>
            <View style={[
              styles.arrowShape,
              s.tooltipSide === 'bottom'
                ? { borderLeftWidth: arrowSize / 2, borderRightWidth: arrowSize / 2, borderBottomWidth: arrowSize }
                : { borderLeftWidth: arrowSize / 2, borderRightWidth: arrowSize / 2, borderTopWidth: arrowSize },
            ]} />
          </View>
          <View style={styles.bodyRow}>
            <View style={styles.iconSmall}>{iconMap[s.icon]}</View>
            <View style={styles.textWrap}>
              <Text style={styles.title}>{s.title}</Text>
              <Text style={styles.description}>{s.description}</Text>
            </View>
          </View>

          <View style={styles.footer}>
            <View style={styles.dotRow}>
              {steps.map((_, i) => (
                <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
              ))}
            </View>

            <View style={styles.footerRight}>
              <TouchableOpacity onPress={complete} activeOpacity={0.7}>
                <Text style={styles.skipText}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleNext} activeOpacity={0.85} style={styles.nextBtn}>
                <Text style={styles.nextText}>{step < steps.length - 1 ? 'Next' : 'Done'}</Text>
                <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                  <Path d="M5 12h14M13 5l7 7-7 7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  highlightRing: {
    position: 'absolute',
    left: width / 2 - 28,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: C.blue,
  },
  tooltip: {
    position: 'absolute',
    width: width - 64,
  },
  arrowOuter: {
    position: 'absolute',
    zIndex: 2,
  },
  arrowShape: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#fff',
    borderTopColor: '#fff',
  },
  cardBody: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 12,
  },
  bodyRow: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  iconSmall: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: C.charcoal,
    marginBottom: 3,
  },
  description: {
    fontSize: 12.5,
    color: C.midGray,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  dotRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
  },
  dotActive: {
    width: 18,
    backgroundColor: C.blue,
    borderRadius: 3,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  skipText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.softGray,
  },
  nextBtn: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: C.blue,
    alignItems: 'center',
    gap: 4,
  },
  nextText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff',
  },
});

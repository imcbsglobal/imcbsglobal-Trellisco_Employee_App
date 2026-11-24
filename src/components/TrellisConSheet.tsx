import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts } from 'expo-font';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const { height } = Dimensions.get('window');

const IMAGE_SIZE = Math.min(height * 0.5, 400);
const TOP_PAD = Math.min(110, height * 0.16);
const DETAILS_MAX_H = Math.max(120, height - TOP_PAD - IMAGE_SIZE);

const DETAILS = [
  { text: 'An Event of Vision, Innovation & Togetherness', style: 'dHeading' as const },
  {
    text:
      'A meaningful gathering of connections, inspiring conversations, and memorable moments as we come together to explore, connect, and shape what\u2019s next.',
    style: 'dBody' as const,
  },
  { text: 'Trellisco AI-Powered HRMS', style: 'dFooter' as const },
];

const HERO_HOLD_MS = 3500;
const HERO_FADE_MS = 400;
const PARA_STAGGER_MS = 650;
const PARA_DURATION_MS = 700;

const TrellisConSheet = ({ visible, onClose }: Props) => {
  const slideAnim = useRef(new Animated.Value(height)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const heroFadeAnim = useRef(new Animated.Value(1)).current;
  const paraAnims = useRef(DETAILS.map(() => new Animated.Value(0))).current;
  const [fontsLoaded] = useFonts({ Pacifico_400Regular });

  useEffect(() => {
    if (!visible) return;

    slideAnim.setValue(height);
    overlayAnim.setValue(0);
    titleAnim.setValue(0);
    heroFadeAnim.setValue(1);
    paraAnims.forEach((v) => v.setValue(0));

    Animated.parallel([
      Animated.timing(overlayAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 9,
        tension: 70,
        useNativeDriver: true,
      }),
      Animated.timing(titleAnim, {
        toValue: 1,
        duration: 600,
        delay: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    const fadeHeroTimer = setTimeout(() => {
      Animated.timing(heroFadeAnim, {
        toValue: 0,
        duration: HERO_FADE_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start();
    }, HERO_HOLD_MS);

    const paraTimers = paraAnims.map((anim, i) =>
      setTimeout(() => {
        Animated.timing(anim, {
          toValue: 1,
          duration: PARA_DURATION_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start();
      }, HERO_HOLD_MS + HERO_FADE_MS + i * PARA_STAGGER_MS)
    );

    return () => {
      clearTimeout(fadeHeroTimer);
      paraTimers.forEach((t) => clearTimeout(t));
    };
  }, [visible, slideAnim, overlayAnim, titleAnim, heroFadeAnim, paraAnims]);

  const close = () => {
    Animated.parallel([
      Animated.timing(overlayAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(slideAnim, {
        toValue: height,
        duration: 260,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => onClose());
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close}>
      <View style={styles.container}>
        <TouchableWithoutFeedback onPress={close}>
          <Animated.View style={[styles.backdrop, { opacity: overlayAnim }]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}>
          <LinearGradient
            colors={['#124cfd', '#DFE9FF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sheetInner}
          >
            <View style={styles.handle} />
            <TouchableOpacity style={styles.closeBtn} onPress={close} activeOpacity={0.8}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>

            <View style={styles.contentWrap}>
              <Animated.View
                style={[styles.heroOverlay, { opacity: heroFadeAnim, paddingTop: TOP_PAD }]}
              >
                <View style={styles.content}>
                  <Animated.Text
                    style={[
                      styles.title,
                      fontsLoaded && { fontFamily: 'Pacifico_400Regular' },
                      {
                        opacity: titleAnim,
                        transform: [
                          {
                            translateY: titleAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [18, 0],
                            }),
                          },
                          {
                            scale: titleAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.85, 1],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    TrellisCon 2026
                  </Animated.Text>
                  <Animated.Text
                    style={[
                      styles.subtitle,
                      {
                        opacity: titleAnim,
                        transform: [
                          {
                            translateY: titleAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [10, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    An event of vision, Innovation & Togetherness
                  </Animated.Text>
                  <Animated.Text
                    style={[
                      styles.dateText,
                      {
                        opacity: titleAnim,
                        transform: [
                          {
                            translateY: titleAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [10, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    September 19
                  </Animated.Text>
                </View>
              </Animated.View>

              <ScrollView
                style={{
                  maxHeight: DETAILS_MAX_H,
                  width: '100%',
                }}
                contentContainerStyle={[
                  styles.detailsWrap,
                  { paddingTop: TOP_PAD },
                ]}
                showsVerticalScrollIndicator={false}
                bounces={false}
              >
                {DETAILS.map((p, i) => (
                  <Animated.Text
                    key={i}
                    style={[
                      styles[p.style],
                      {
                        opacity: paraAnims[i],
                        transform: [
                          {
                            translateY: paraAnims[i].interpolate({
                              inputRange: [0, 1],
                              outputRange: [16, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    {p.text}
                  </Animated.Text>
                ))}
              </ScrollView>

            <Animated.View
              style={[
                styles.imageWrap,
                {
                  opacity: titleAnim,
                  transform: [
                    {
                      translateY: titleAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [20, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Image
                source={require('../../assets/dundu.png')}
                style={[styles.image, { width: IMAGE_SIZE, height: IMAGE_SIZE }]}
                resizeMode="contain"
              />
            </Animated.View>
            </View>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 10,
    paddingBottom: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    flex: 1,
    borderRadius: 30,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 24,
  },
  sheetInner: {
    flex: 1,
    alignItems: 'center',
  },
  handle: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  closeBtn: {
    position: 'absolute',
    top: 24,
    right: 20,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 3,
  },
  closeText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#124cbf',
  },
  contentWrap: {
    flex: 1,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  heroOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  detailsWrap: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 26,
    paddingBottom: 24,
  },
  dHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
    lineHeight: 27,
    marginBottom: 12,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(18,76,253,0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  dBody: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  dFooter: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 40,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(18,76,191,0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 10,
    textAlign: 'center',
    lineHeight: 20,
  },
  dateText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginTop: 14,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  imageWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  image: {
    resizeMode: 'contain',
  },
});

export default TrellisConSheet;
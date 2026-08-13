import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View, Image } from 'react-native';
import { useEffect, useRef } from 'react';

interface Props {
  visible: boolean;
  onDismiss: () => void;
  onCelebrate?: () => void;
}

export default function IndependenceDayModal({ visible, onDismiss, onCelebrate }: Props) {
  const scaleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0);
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        useNativeDriver: true,
      }).start();
    } else {
      scaleAnim.setValue(0);
    }
  }, [visible]);

  const handleCelebrate = () => {
    onCelebrate?.();
    onDismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <Animated.View style={[styles.popup, { transform: [{ scale: scaleAnim }] }]}>
          <TouchableOpacity style={styles.closeButton} onPress={onDismiss} activeOpacity={0.7}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>

          <Image
            source={require('../../assets/ind.png')}
            style={styles.image}
            resizeMode="contain"
          />

          <Text style={styles.title}>Happy Independence Day</Text>

          <Text style={styles.message}>
            Celebrating the spirit of freedom and unity. Proud to serve our nation!
          </Text>

          <View style={styles.flagBar} />

          <TouchableOpacity style={styles.closeButtonPrimary} onPress={handleCelebrate} activeOpacity={0.7}>
            <Text style={styles.closeButtonText}>Celebrate</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  popup: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 30,
    paddingHorizontal: 24,
    width: '82%',
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  image: {
    width: 360,
    height: 360,
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1B5E20',
    marginBottom: 12,
    textAlign: 'center',
  },
  message: {
    fontSize: 13,
    color: '#555',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  flagBar: {
    height: 4,
    width: '100%',
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 2,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  closeButtonPrimary: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 10,
    backgroundColor: '#3B82F6',
  },
  closeButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  particlesContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  particle: {
    position: 'absolute',
    bottom: '40%',
  },
});

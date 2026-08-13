import { Animated, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useEffect, useRef } from 'react';

interface Props {
  visible: boolean;
  latestVersion: string;
  storeUrl: string;
  releaseNotes: string;
  onUpdate: () => void;
  onDismiss: () => void;
}

export default function UpdateModal({
  visible,
  latestVersion,
  storeUrl,
  releaseNotes,
  onUpdate,
  onDismiss,
}: Props) {
  const scaleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: visible ? 1 : 0,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [visible, scaleAnim]);

  const handleUpdate = async () => {
    onUpdate();
    try {
      await Linking.openURL(storeUrl);
    } catch {}
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <Animated.View style={[styles.popup, { transform: [{ scale: scaleAnim }] }]}>
          <TouchableOpacity style={styles.closeButton} onPress={onDismiss} activeOpacity={0.7}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
          <View style={styles.iconContainer}>
            <Text style={styles.icon}>⬆</Text>
          </View>
          <Text style={styles.title}>New Update Available</Text>
          <Text style={styles.version}>v{latestVersion}</Text>
          {releaseNotes ? (
            <Text style={styles.releaseNotes}>{releaseNotes}</Text>
          ) : null}
          <TouchableOpacity style={styles.updateButton} onPress={handleUpdate} activeOpacity={0.7}>
            <Text style={styles.updateText}>Update Now</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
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
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  icon: {
    color: '#fff',
    fontSize: 26,
    fontWeight: 'bold',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#222',
    marginBottom: 4,
  },
  version: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4CAF50',
    marginBottom: 12,
  },
  releaseNotes: {
    fontSize: 13,
    color: '#555',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  updateButton: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 10,
    backgroundColor: '#4CAF50',
  },
  updateText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
});

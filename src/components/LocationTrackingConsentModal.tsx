import React from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface Props {
  visible: boolean;
  errorMessage?: string | null;
  onAllow: () => void;
  onCancel: () => void;
}

export default function LocationTrackingConsentModal({ visible, errorMessage, onAllow, onCancel }: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Background Location Tracking</Text>
          <Text style={styles.message}>
            TrellisCo will collect this device&apos;s location while you are marked as an eligible
            marketing employee with out-of-office work and active attendance. Location is used for
            the company&apos;s employee location-tracking service and may continue while the app is
            minimized or the screen is locked.
            {Platform.OS === 'android'
              ? ' Android also shows a tracking notification with the last capture/send status and a Send now action when notifications are allowed.'
              : ''}
          </Text>
          {!!errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
          <TouchableOpacity style={styles.allow} onPress={onAllow} activeOpacity={0.8}>
            <Text style={styles.allowText}>Allow and Give Consent</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancel} onPress={onCancel} activeOpacity={0.8}>
            <Text style={styles.cancelText}>Not Now</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
  },
  title: {
    color: '#111827',
    fontSize: 19,
    fontWeight: '700',
  },
  message: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 20,
  },
  error: {
    color: '#DC2626',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  allow: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  allowText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancel: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 13,
    alignItems: 'center',
  },
  cancelText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
  },
});

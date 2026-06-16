import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  StatusBar, FlatList, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { License, LicenseEntry } from '../utils/license';

const C = {
  charcoal: '#1A1A1A',
  midGray:  '#6B7280',
  softGray: '#9CA3AF',
  mist:     '#E5E7EB',
  white:    '#FFFFFF',
  blue:     '#2563EB',
  blueBg:   '#EFF4FF',
  green:    '#16A34A',
  red:      '#DC2626',
};

const CheckIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M20 6L9 17l-5-5" stroke={C.green} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const TrashIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" stroke={C.red} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const LicensesListScreen = ({ navigation }: { navigation?: any }) => {
  const [licenses, setLicenses] = useState<LicenseEntry[]>([]);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);

  const refresh = useCallback(() => {
    setLicenses(License.getAllLicenses());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleDelete = (index: number) => {
    Alert.alert(
      'Remove License',
      'Are you sure you want to remove this license?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setDeletingIndex(index);
            const result = await License.removeLicense(index);
            setDeletingIndex(null);
            if (!result.success) {
              Alert.alert('Error', result.message);
            }
            refresh();
          },
        },
      ],
    );
  };

  const renderItem = ({ item, index }: { item: LicenseEntry; index: number }) => {
    const isDeleting = deletingIndex === index;
    return (
    <View style={[styles.card, isDeleting && styles.cardDeleting]}>
      <View style={styles.cardHeader}>
        <View style={styles.badge}>
          <CheckIcon />
          <Text style={styles.badgeText}>Activated</Text>
        </View>
        <TouchableOpacity
          style={styles.deleteBtn}
          onPress={() => handleDelete(index)}
          disabled={isDeleting}
          activeOpacity={0.6}
        >
          {isDeleting ? (
            <ActivityIndicator size="small" color={C.red} />
          ) : (
            <TrashIcon />
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Client ID</Text>
        <Text style={styles.value}>{item.clientId}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>License Key</Text>
        <Text style={styles.valueMono}>{item.licenseKey}</Text>
      </View>
      {item.deviceName ? (
        <View style={styles.row}>
          <Text style={styles.label}>Device</Text>
          <Text style={styles.value}>{item.deviceName}</Text>
        </View>
      ) : null}
    </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation?.goBack()} style={styles.backBtn}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path d="M19 12H5M12 19l-7-7 7-7" stroke={C.charcoal} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
          <Text style={styles.title}>Activated Licenses</Text>
          <View style={{ width: 22 }} />
        </View>

        {licenses.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No activated licenses yet</Text>
            <TouchableOpacity style={styles.addBtn} onPress={() => navigation?.navigate('LicenseActivation')}>
              <Text style={styles.addBtnText}>Add License Key</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={licenses}
            keyExtractor={(_, i) => i.toString()}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: C.white },
  container: { flex: 1, backgroundColor: C.white },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.mist,
  },
  backBtn: {
    padding: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: C.charcoal,
  },
  list: {
    padding: 16,
  },
  card: {
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: C.mist,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardDeleting: {
    opacity: 0.6,
  },
  deleteBtn: {
    padding: 6,
    marginLeft: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.green,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: C.midGray,
  },
  value: {
    fontSize: 13,
    fontWeight: '600',
    color: C.charcoal,
    maxWidth: '60%',
    textAlign: 'right',
  },
  valueMono: {
    fontSize: 12,
    fontWeight: '600',
    color: C.charcoal,
    maxWidth: '60%',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 14,
    color: C.softGray,
    marginBottom: 16,
  },
  addBtn: {
    backgroundColor: C.blue,
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.white,
  },
});

export default LicensesListScreen;
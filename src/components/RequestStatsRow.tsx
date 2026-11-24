// ── RequestStatsRow.tsx ────────────────────────────────────────
// Total / Approved / Pending / Rejected tiles for employee requests.
//
// The counts come from `countByStatus` in `utils/requestStats`, which is
// the same source the Home dashboard reads, so both screens always show
// identical numbers over all six request types.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { RequestCounts } from '../utils/requestStats';

const C = {
  charcoal: '#1E293B',
  green:    '#2E9B6E',
  orange:   '#D97A3A',
  red:      '#D96060',
  mist:     '#F1F5F9',
  white:    '#FFFFFF',
};

// Single definition of the four labels + their colour semantics, shared
// by this component and by the Home dashboard's "My Requests" cards.
export const REQUEST_STATS: Array<{ key: keyof RequestCounts; label: string; color: string }> = [
  { key: 'total',    label: 'Total',    color: C.charcoal },
  { key: 'approved', label: 'Approved', color: C.green    },
  { key: 'pending',  label: 'Pending',  color: C.orange   },
  { key: 'rejected', label: 'Rejected', color: C.red      },
];

const RequestStatsRow = ({ counts }: { counts: RequestCounts }) => (
  <View style={styles.statsRow}>
    {REQUEST_STATS.map((s) => (
      <View key={s.key} style={styles.statCard}>
        <Text style={[styles.statValue, { color: s.color }]}>{counts[s.key]}</Text>
        <Text style={styles.statLabel}>{s.label}</Text>
      </View>
    ))}
  </View>
);

export default RequestStatsRow;

const styles = StyleSheet.create({
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: C.white,
  },
  statCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.mist,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginTop: 2,
  },
});

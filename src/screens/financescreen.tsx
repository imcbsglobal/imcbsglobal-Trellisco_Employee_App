import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  Animated,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Linking,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import Skeleton from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import { Auth } from '../utils/auth';
import {
  getMockPayslips,
  getLatestPayslip,
  Payslip,
  PayslipRow,
  payslipPdfUrl,
  formatINR,
} from '../utils/finance';

const C = {
  charcoal:  '#1A1A1A',
  midGray:   '#6B7280',
  softGray:  '#9CA3AF',
  mist:      '#E5E7EB',
  offWhite:  '#F7F8FA',
  white:     '#FFFFFF',
  blue:      '#2563EB',
  blueBg:    '#EFF4FF',
  green:     '#16A34A',
  red:       '#DC2626',
};

const BackIcon = ({ color }: { color: string }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M15 6l-6 6 6 6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const WalletIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="2" y="5" width="20" height="14" rx="2" stroke={color} strokeWidth="1.8" />
    <Path d="M2 8h20" stroke={color} strokeWidth="1.8" />
    <Circle cx="16" cy="14" r="1" fill={color} />
  </Svg>
);

const DocumentIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    <Path d="M14 2v6h6M9 13h6M9 17h6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const DownloadIcon = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M7 10l5 5 5-5M12 15V3" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronRightIcon = ({ color }: { color: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path d="M9 6l6 6-6 6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const TableRow = ({ label, amount, sign, signColor, bold }: { label: string; amount: number; sign?: string; signColor?: string; bold?: boolean }) => (
  <View style={styles.tableRow}>
    <Text style={[styles.tableLabel, bold && styles.tableBold]}>{label}</Text>
    <View style={styles.tableValueRow}>
      {sign && <Text style={[styles.tableSign, { color: signColor }]}>{sign}</Text>}
      <Text style={[styles.tableAmount, bold && styles.tableBold]}>{formatINR(amount)}</Text>
    </View>
  </View>
);

const FinanceScreen = () => {
  const navigation = useNavigation<any>();
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const [payslips, setPayslips]       = useState<Payslip[]>([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [selected, setSelected]       = useState<Payslip | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showComingSoon, setShowComingSoon] = useState(false);
  const comingSoonScale = useRef(new Animated.Value(0)).current;

  const user = Auth.getUser();

  useEffect(() => {
    const t = setTimeout(() => {
      setShowComingSoon(true);
      Animated.spring(comingSoonScale, { toValue: 1, friction: 7, useNativeDriver: true }).start();
    }, 500);
    return () => clearTimeout(t);
  }, [comingSoonScale]);

  const dismissComingSoon = useCallback(() => {
    Animated.timing(comingSoonScale, { toValue: 0, duration: 180, useNativeDriver: true }).start(() =>
      setShowComingSoon(false),
    );
  }, [comingSoonScale]);

  const loadData = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    setTimeout(() => {
      setPayslips(getMockPayslips());
      setLoading(false);
      setRefreshing(false);
    }, silent ? 400 : 700);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]).start();
    }
  }, [loading]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(true);
  }, [loadData]);

  const handleDownload = (p: Payslip) => {
    const url = payslipPdfUrl(p);
    if (!url) {
      Alert.alert('Not Available', 'Payslip for this month is not generated yet.');
      return;
    }
    setDownloadingId(p.id);
    Linking.openURL(url)
      .catch(() => Alert.alert('Download Failed', 'Could not open the payslip PDF. Please try again.'))
      .finally(() => setDownloadingId(null));
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={C.offWhite} />
        <View style={styles.centered}>
          <Skeleton width={60} height={60} borderRadius={16} style={{ marginBottom: 16 }} />
          <Skeleton width={140} height={20} borderRadius={4} style={{ marginBottom: 8 }} />
          <Skeleton width={200} height={12} borderRadius={4} style={{ marginBottom: 28 }} />
          <Skeleton height={150} width="100%" borderRadius={18} style={{ marginBottom: 12 }} />
          <Skeleton height={60} width="100%" borderRadius={18} style={{ marginBottom: 12 }} />
          <Skeleton height={60} width="100%" borderRadius={18} />
        </View>
      </SafeAreaView>
    );
  }

  if (payslips.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={C.offWhite} />
        <ErrorState message="No payslips found" onRetry={() => loadData()} />
      </SafeAreaView>
    );
  }

  const latest = getLatestPayslip(payslips)!;

  if (selected) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={C.offWhite} />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSelected(null)} activeOpacity={0.7}>
            <BackIcon color={C.charcoal} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Payslip · {selected.payPeriod}</Text>
          </View>
          <View style={styles.headerIcon}><DocumentIcon color={C.blue} size={18} /></View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.empName}>{user?.username ?? 'Employee'}</Text>
            <Text style={styles.empMeta}>{user?.role ?? ''} · TrellisCo</Text>
            <View style={styles.hairline} />
            <TableRow label="Pay Period" amount={selected.netPay} />
            <View style={styles.hairline} />
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Payslip ID</Text>
              <Text style={styles.tableAmount}>{selected.id}</Text>
            </View>
          </View>

          <Text style={styles.sectionLabel}>Earnings</Text>
          <View style={styles.card}>
            {selected.earnings.map((r: PayslipRow) => (
              <TableRow key={r.label} label={r.label} amount={r.amount} sign="+" signColor={C.green} />
            ))}
            <View style={styles.hairline} />
            <TableRow label="Total Earnings" amount={selected.grossPay} sign="+" signColor={C.green} bold />
          </View>

          <Text style={styles.sectionLabel}>Deductions</Text>
          <View style={styles.card}>
            {selected.deductions.map((r: PayslipRow) => (
              <TableRow key={r.label} label={r.label} amount={r.amount} sign="-" signColor={C.red} />
            ))}
            <View style={styles.hairline} />
            <TableRow label="Total Deductions" amount={selected.totalDeductions} sign="-" signColor={C.red} bold />
          </View>

          <View style={styles.netCard}>
            <Text style={styles.netLabel}>Net Pay</Text>
            <Text style={styles.netValue}>{formatINR(selected.netPay)}</Text>
          </View>

          <TouchableOpacity
            style={[styles.downloadBtn, downloadingId === selected.id && styles.downloadBtnDisabled]}
            onPress={() => handleDownload(selected)}
            activeOpacity={0.8}
            disabled={downloadingId === selected.id}
          >
            {downloadingId === selected.id ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <DownloadIcon color="#fff" size={16} />
                <Text style={styles.downloadBtnText}>Download Payslip</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.offWhite} />

      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <BackIcon color={C.charcoal} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Finance</Text>
          <Text style={styles.headerSub}>Payroll & Payslips</Text>
        </View>
        <View style={styles.headerIcon}><WalletIcon color={C.blue} /></View>
      </View>

      <Animated.ScrollView
        style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.blue]} tintColor={C.blue} />}
      >
        {latest && (
          <View style={styles.summaryCard}>
            <View style={styles.summaryTopRow}>
              <View style={styles.summaryIconWrap}><DocumentIcon color={C.blue} /></View>
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>Latest Payslip · {latest.payPeriod}</Text>
                <Text style={styles.summaryNet}>{formatINR(latest.netPay)}</Text>
                <Text style={styles.summarySub}>Gross {formatINR(latest.grossPay)} · Deductions {formatINR(latest.totalDeductions)}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.downloadBtn, downloadingId === latest.id && styles.downloadBtnDisabled]}
              onPress={() => handleDownload(latest)}
              activeOpacity={0.8}
              disabled={downloadingId === latest.id}
            >
              {downloadingId === latest.id ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <DownloadIcon color="#fff" size={16} />
                  <Text style={styles.downloadBtnText}>Download Payslip</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.sectionLabel}>Earnings & Deductions</Text>
        <View style={styles.card}>
          <Text style={styles.subHeader}>Earnings</Text>
          {latest.earnings.map((r: PayslipRow) => (
            <TableRow key={r.label} label={r.label} amount={r.amount} sign="+" signColor={C.green} />
          ))}
          <View style={styles.hairline} />
          <Text style={styles.subHeader}>Deductions</Text>
          {latest.deductions.map((r: PayslipRow) => (
            <TableRow key={r.label} label={r.label} amount={r.amount} sign="-" signColor={C.red} />
          ))}
        </View>

        <Text style={styles.sectionLabel}>Payslip History</Text>
        {payslips.map((p) => (
          <View key={p.id} style={styles.historyRow}>
            <TouchableOpacity style={styles.historyMain} onPress={() => setSelected(p)} activeOpacity={0.6}>
              <View style={[styles.historyIcon, !p.generated && { backgroundColor: C.offWhite }]}>
                <DocumentIcon color={p.generated ? C.blue : C.softGray} size={18} />
              </View>
              <View style={styles.historyInfo}>
                <Text style={styles.historyMonth}>{p.payPeriod}</Text>
                <Text style={[styles.historySub, !p.generated && { color: C.softGray }]}>
                  {p.generated ? formatINR(p.netPay) : 'Not generated yet'}
                </Text>
              </View>
              <ChevronRightIcon color={C.softGray} />
            </TouchableOpacity>
            {p.generated && (
              <TouchableOpacity style={styles.historyDownload} onPress={() => handleDownload(p)} activeOpacity={0.6}>
                {downloadingId === p.id ? (
                  <ActivityIndicator color={C.blue} size="small" />
                ) : (
                  <DownloadIcon color={C.blue} size={16} />
                )}
              </TouchableOpacity>
            )}
          </View>
        ))}

        <View style={styles.footerNote}>
          <Text style={styles.footerNoteText}>Sample payroll data. Real payslips will appear once connected to the payroll system.</Text>
        </View>
      </Animated.ScrollView>

      {/* ── Coming Soon popup ── */}
      <Modal transparent visible={showComingSoon} animationType="fade" onRequestClose={dismissComingSoon}>
        <View style={styles.csOverlay}>
          <TouchableOpacity style={styles.csBackdrop} activeOpacity={1} onPress={dismissComingSoon} />
          <Animated.View style={[styles.csCard, { transform: [{ scale: comingSoonScale }] }]}>
            <Text style={styles.csTitle}>Coming Soon</Text>
            <Text style={styles.csMessage}>
              Finance & payslip features are coming soon — stay tuned!
            </Text>
            <TouchableOpacity onPress={dismissComingSoon} activeOpacity={0.85} style={styles.csButtonWrap}>
              <LinearGradient
                colors={['#2563EB', '#3B82F6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.csButton}
              >
                <Text style={styles.csButtonText}>OK</Text>
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.offWhite,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 32,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.white,
    borderWidth: 0.5,
    borderColor: C.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: C.charcoal,
  },
  headerSub: {
    fontSize: 11,
    color: C.softGray,
    marginTop: 1,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  summaryCard: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    borderWidth: 0.5,
    borderColor: C.mist,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
  },
  summaryIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryInfo: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: C.midGray,
  },
  summaryNet: {
    fontSize: 30,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: -0.6,
    marginTop: 4,
  },
  summarySub: {
    fontSize: 11,
    color: C.softGray,
    marginTop: 4,
  },

  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: C.blue,
  },
  downloadBtnDisabled: {
    opacity: 0.6,
  },
  downloadBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },

  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.midGray,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginHorizontal: 4,
    marginBottom: 10,
    marginTop: 4,
  },
  card: {
    backgroundColor: C.white,
    borderRadius: 18,
    paddingVertical: 6,
    marginBottom: 16,
    borderWidth: 0.5,
    borderColor: C.mist,
    paddingHorizontal: 16,
  },
  subHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: C.blue,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 4,
  },
  hairline: {
    height: 0.5,
    backgroundColor: C.mist,
    marginVertical: 4,
  },

  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  tableLabel: {
    flex: 1,
    fontSize: 13,
    color: C.charcoal,
  },
  tableValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tableSign: {
    fontSize: 13,
    fontWeight: '700',
  },
  tableAmount: {
    fontSize: 13,
    fontWeight: '500',
    color: C.charcoal,
  },
  tableBold: {
    fontWeight: '700',
  },

  empName: {
    fontSize: 16,
    fontWeight: '700',
    color: C.charcoal,
    marginTop: 10,
  },
  empMeta: {
    fontSize: 12,
    color: C.midGray,
    marginTop: 2,
    marginBottom: 6,
  },

  netCard: {
    backgroundColor: C.blueBg,
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 18,
    marginBottom: 16,
  },
  netLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: C.midGray,
  },
  netValue: {
    fontSize: 30,
    fontWeight: '700',
    color: C.blue,
    letterSpacing: -0.6,
    marginTop: 4,
  },

  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: C.mist,
    paddingLeft: 14,
    paddingRight: 6,
    marginBottom: 10,
  },
  historyMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  historyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  historyInfo: {
    flex: 1,
  },
  historyMonth: {
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
  },
  historySub: {
    fontSize: 12,
    color: C.midGray,
    marginTop: 2,
  },
  historyDownload: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  footerNote: {
    marginTop: 10,
    alignItems: 'center',
  },
  footerNoteText: {
    fontSize: 11,
    color: C.softGray,
    textAlign: 'center',
  },

  // ── Coming Soon popup ──
  csOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  csBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  csCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 30,
    elevation: 16,
  },
  csTitle: { fontSize: 20, fontWeight: '800', color: C.charcoal },
  csMessage: {
    fontSize: 13,
    color: C.midGray,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 20,
  },
  csButtonWrap: { width: '100%' },
  csButton: { borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  csButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

export default FinanceScreen;

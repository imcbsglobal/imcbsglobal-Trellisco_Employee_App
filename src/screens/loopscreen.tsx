import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import EmptyState from '../components/EmptyState';
import { playReactionSound } from '../utils/sounds';

const C = {
  charcoal: '#1E293B',
  midGray: '#64748B',
  softGray: '#94A3B8',
  mist: '#E2E8F0',
  offWhite: '#F8FAFC',
  white: '#FFFFFF',
  blue: '#5D6ECC',
  blueBg: '#EEF2FF',
  green: '#2E9B6E',
};

type LoopComment = {
  id: string;
  sender: string;
  role: string;
  text: string;
  timestamp: string;
  isMe: boolean;
  avatarColor: string;
};

type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

type ReactionCounts = Record<ReactionType, number>;

type LoopPost = {
  id: string;
  sender: string;
  role: string;
  text: string;
  timestamp: string;
  avatarColor: string;
  reactions: ReactionCounts;
  comments: LoopComment[];
};

const REACTIONS: { key: ReactionType; emoji: string; label: string }[] = [
  { key: 'like',  emoji: '👍', label: 'Like' },
  { key: 'love',  emoji: '❤️', label: 'Love' },
  { key: 'haha',  emoji: '😄', label: 'Haha' },
  { key: 'wow',   emoji: '😮', label: 'Wow' },
  { key: 'sad',   emoji: '😢', label: 'Sad' },
  { key: 'angry', emoji: '😠', label: 'Angry' },
];

const MOCK_POSTS: LoopPost[] = [
  {
    id: 'p1',
    sender: 'Admin',
    role: 'Administrator',
    text: 'Welcome to Loop! 🎉 Loop is our new engagement space where admins share updates, announcements, and important information with the whole team. This is just the beginning of a more connected workplace.',
    timestamp: '09:00 AM · Mon, 3 Aug',
    avatarColor: '#5D6ECC',
    reactions: { like: 9, love: 2, haha: 1, wow: 0, sad: 0, angry: 0 },
    comments: [
      {
        id: 'c1',
        sender: 'You',
        role: 'Employee',
        text: 'Great initiative! Looking forward to it.',
        timestamp: '09:12 AM',
        isMe: true,
        avatarColor: '#2E9B6E',
      },
    ],
  },
  {
    id: 'p2',
    sender: 'Admin',
    role: 'Administrator',
    text: 'You\u2019re currently viewing a preview of Loop. Features like live messaging, instant reactions, and richer interactions are coming soon \u2014 we\u2019re working hard to bring you the full experience. Thank you for your understanding!',
    timestamp: '09:05 AM · Mon, 3 Aug',
    avatarColor: '#5D6ECC',
    reactions: { like: 15, love: 5, haha: 2, wow: 2, sad: 0, angry: 0 },
    comments: [
      {
        id: 'c2',
        sender: 'Ravi Kumar',
        role: 'Team Lead',
        text: 'Excited for the full launch!',
        timestamp: '09:20 AM',
        isMe: false,
        avatarColor: '#D97A3A',
      },
      {
        id: 'c3',
        sender: 'Sneha Nair',
        role: 'Designer',
        text: 'This is going to be really useful for the team.',
        timestamp: '09:27 AM',
        isMe: false,
        avatarColor: '#3E8F87',
      },
    ],
  },
  {
    id: 'p3',
    sender: 'Admin',
    role: 'Administrator',
    text: 'Soon you\u2019ll be able to engage with every post using comments and reactions, just like your favorite social apps. For now, everything you see here is informative. Stay tuned for the full launch \u2014 thank you for being part of this journey!',
    timestamp: '08:40 AM · Mon, 3 Aug',
    avatarColor: '#5D6ECC',
    reactions: { like: 6, love: 2, haha: 0, wow: 0, sad: 0, angry: 0 },
    comments: [
      {
        id: 'c4',
        sender: 'Arun Das',
        role: 'Developer',
        text: 'Looking forward to it, thanks for the update!',
        timestamp: '08:55 AM',
        isMe: false,
        avatarColor: '#D9942E',
      },
    ],
  },
];

const getInitials = (name: string): string => {
  const parts = name === 'You' ? ['You'] : name.split(' ');
  return parts
    .map((p: string) => p[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
};

const getClockTime = (): string => {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const LoopIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M8 10.5h8M8 14h4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

const SendIcon = ({ color }: { color: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path d="M22 2L11 13" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M22 2l-7 20-4-9-9-4 20-7z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CommentIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const LoopScreen = () => {
  const [posts, setPosts] = useState<LoopPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [myReactions, setMyReactions] = useState<Record<string, ReactionType | null>>({});
  const [reactionPost, setReactionPost] = useState<string | null>(null);
  const [showReply, setShowReply] = useState<Record<string, boolean>>({});
  const [sentFeedback, setSentFeedback] = useState<Record<string, boolean>>({});
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [showComingSoon, setShowComingSoon] = useState(false);
  const comingSoonScale = useRef(new Animated.Value(0)).current;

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

  useEffect(() => {
    const t = setTimeout(() => {
      setPosts(MOCK_POSTS);
      setLoading(false);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    }, 450);
    return () => clearTimeout(t);
  }, [fadeAnim]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await new Promise((r) => setTimeout(r, 600));
    setPosts(MOCK_POSTS);
    setRefreshing(false);
  }, []);

  const setDraftFor = (postId: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [postId]: value }));
  };

  const sendComment = useCallback(
    (postId: string) => {
      const text = (drafts[postId] ?? '').trim();
      if (!text || sendingId) return;
      setSendingId(postId);
      setDrafts((prev) => ({ ...prev, [postId]: '' }));
      setShowReply((prev) => ({ ...prev, [postId]: true }));
      setExpanded((prev) => ({ ...prev, [postId]: true }));
      setSentFeedback((prev) => ({ ...prev, [postId]: true }));
      const comment: LoopComment = {
        id: `c_${Date.now()}`,
        sender: 'You',
        role: 'Employee',
        text,
        timestamp: getClockTime(),
        isMe: true,
        avatarColor: '#2E9B6E',
      };
      setTimeout(() => {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, comment] } : p)),
        );
        setSendingId(null);
        setSentFeedback((prev) => ({ ...prev, [postId]: false }));
      }, 250);
    },
    [drafts, sendingId],
  );

  const toggleReaction = useCallback((postId: string, key: ReactionType) => {
    setMyReactions((prev) => ({ ...prev, [postId]: prev[postId] === key ? null : key }));
    playReactionSound();
  }, []);

  const countFor = (item: LoopPost, key: ReactionType, mine: ReactionType | null): number => {
    return item.reactions[key] + (mine === key ? 1 : 0);
  };

  const totalReactions = (item: LoopPost, mine: ReactionType | null): number => {
    let total = 0;
    REACTIONS.forEach(({ key }) => {
      total += countFor(item, key, mine);
    });
    return total;
  };

  const renderComment = ({ item }: { item: LoopComment }) => (
    <View key={item.id} style={[styles.commentRow, item.isMe && styles.commentRowMe]}>
      <View style={[styles.commentAvatar, { backgroundColor: item.avatarColor }]}>
        <Text style={styles.commentAvatarText}>{getInitials(item.sender)}</Text>
      </View>
      <View style={styles.commentBody}>
        <Text style={styles.commentName}>
          {item.sender} <Text style={styles.commentRole}>· {item.role}</Text>
        </Text>
        <View style={[styles.commentBubble, item.isMe && styles.commentBubbleMe]}>
          <Text style={[styles.commentText, item.isMe && styles.commentTextMe]}>{item.text}</Text>
        </View>
        <Text style={styles.commentTime}>{item.timestamp}</Text>
      </View>
    </View>
  );

  const renderPost = ({ item }: { item: LoopPost }) => {
    const draft = drafts[item.id] ?? '';
    const canSend = !!draft.trim() && sendingId !== item.id;
    const isExpanded = expanded[item.id];
    const mine = myReactions[item.id] ?? null;
    const totalReacts = totalReactions(item, mine);
    const activeReaction = mine ? REACTIONS.find((r) => r.key === mine) : null;
    const hiddenCount = Math.max(0, item.comments.length - 2);
    const visibleComments = isExpanded ? item.comments : item.comments.slice(0, 2);

    return (
      <View style={styles.postCard}>
        {/* ── Post header ── */}
        <View style={styles.postHeader}>
          <View style={[styles.postAvatar, { backgroundColor: item.avatarColor }]}>
            <Text style={styles.postAvatarText}>{getInitials(item.sender)}</Text>
          </View>
          <View style={styles.postHeaderInfo}>
            <Text style={styles.postSender}>{item.sender}</Text>
            <Text style={styles.postMeta}>
              {item.role} · {item.timestamp}
            </Text>
          </View>
        </View>

        <Text style={styles.postText}>{item.text}</Text>

        <View style={styles.actionsDivider} />

        {/* ── React / Comment actions + inline reply ── */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, mine && styles.actionBtnActive]}
            onPress={() => toggleReaction(item.id, 'like')}
            onLongPress={() => setReactionPost(item.id)}
            delayLongPress={400}
            activeOpacity={0.7}
          >
            <Text style={styles.reactBtnEmoji}>{activeReaction ? activeReaction.emoji : '👍'}</Text>
            {totalReacts > 0 && <Text style={[styles.actionLabel, mine && styles.actionLabelActive]}>{totalReacts}</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, showReply[item.id] && styles.actionBtnActive]}
            onPress={() => setShowReply((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
            activeOpacity={0.7}
          >
            <CommentIcon color={showReply[item.id] ? C.blue : C.softGray} />
            <Text style={[styles.actionLabel, showReply[item.id] && styles.actionLabelActive]}>
              {item.comments.length}
            </Text>
          </TouchableOpacity>
          <View style={styles.inlineReplyWrap}>
            <TextInput
              style={styles.inlineReplyInput}
              value={draft}
              onChangeText={(v) => setDraftFor(item.id, v)}
              placeholder="Add a comment..."
              placeholderTextColor={C.softGray}
            />
            <TouchableOpacity
              style={[styles.inlineReplySendBtn, !canSend && styles.replySendBtnDisabled]}
              onPress={() => sendComment(item.id)}
              disabled={!canSend}
              activeOpacity={0.8}
            >
              {sendingId === item.id ? (
                <ActivityIndicator size="small" color={C.blue} />
              ) : (
                <SendIcon color={canSend ? '#fff' : C.softGray} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {sentFeedback[item.id] && <Text style={styles.sentHint}>Comment sent</Text>}

        {/* ── Comments (only when comment tapped) ── */}
        {showReply[item.id] && item.comments.length > 0 && (
          <>
            <View style={styles.postDivider} />
            {visibleComments.map((c) => renderComment({ item: c }))}
            {hiddenCount > 0 && (
              <TouchableOpacity
                style={styles.showMoreBtn}
                onPress={() => setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                activeOpacity={0.7}
              >
                <Text style={styles.showMoreText}>
                  {isExpanded ? 'Show less' : `View ${hiddenCount} more ${hiddenCount === 1 ? 'reply' : 'replies'}`}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <View style={styles.safe}>
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.headerIconWrap}>
              <LoopIcon color={C.blue} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Loop</Text>
              <Text style={styles.headerSub}>Engage with admin updates</Text>
            </View>
          </View>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Live</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={C.blue} />
            <Text style={styles.loadingText}>Loading your Loop...</Text>
          </View>
        ) : posts.length === 0 ? (
          <EmptyState
            icon="🔁"
            title="No updates yet"
            message="Admin messages will appear here. Comment on any post to join the conversation!"
          />
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.blue]} tintColor={C.blue} />
            }
            renderItem={renderPost}
            ListFooterComponent={<View style={{ height: 24 }} />}
          />
        )}
      </Animated.View>

      {/* ── Reaction picker modal ── */}
      <Modal transparent visible={!!reactionPost} animationType="fade" onRequestClose={() => setReactionPost(null)}>
        <View style={styles.pickerOverlay}>
          <TouchableOpacity style={styles.pickerOverlayTouch} activeOpacity={1} onPress={() => setReactionPost(null)} />
          <View style={styles.pickerCard}>
            {(() => {
              const target = posts.find((p) => p.id === reactionPost);
              if (!target) return null;
              const mine = myReactions[target.id] ?? null;
              return REACTIONS.map(({ key, emoji, label }) => {
                const active = mine === key;
                const count = countFor(target, key, mine);
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.pickerRow, active && styles.pickerRowActive]}
                    onPress={() => {
                      toggleReaction(target.id, key);
                      setReactionPost(null);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.pickerEmoji}>{emoji}</Text>
                    <Text style={styles.pickerLabel}>{label}</Text>
                    <Text style={styles.pickerCount}>{count}</Text>
                    {active && <Text style={styles.pickerCheck}>✓</Text>}
                  </TouchableOpacity>
                );
              });
            })()}
          </View>
        </View>
      </Modal>

      {/* ── Coming Soon popup ── */}
      <Modal transparent visible={showComingSoon} animationType="fade" onRequestClose={dismissComingSoon}>
        <View style={styles.csOverlay}>
          <TouchableOpacity style={styles.csBackdrop} activeOpacity={1} onPress={dismissComingSoon} />
          <Animated.View style={[styles.csCard, { transform: [{ scale: comingSoonScale }] }]}>
            <Text style={styles.csTitle}>Coming Soon</Text>
            <Text style={styles.csMessage}>
              We&apos;re crafting something exciting for Loop. This feature will be available soon — stay tuned!
            </Text>
            <TouchableOpacity onPress={dismissComingSoon} activeOpacity={0.85} style={styles.csButtonWrap}>
              <LinearGradient
                colors={['#5D6ECC', '#7B8AF0']}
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
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.offWhite },
  container: { flex: 1 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.blueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: C.charcoal },
  headerSub: { fontSize: 12, color: C.midGray, marginTop: 2 },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  liveText: { fontSize: 11, fontWeight: '700', color: C.green },

  // ── List ──
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 4 },

  // ── Post Card ──
  postCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    marginBottom: 14,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  postAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAvatarText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  postHeaderInfo: { flex: 1 },
  postSender: { fontSize: 14, fontWeight: '700', color: C.charcoal },
  postMeta: { fontSize: 11, color: C.softGray, marginTop: 1 },
  postText: { fontSize: 14, color: C.charcoal, lineHeight: 20 },

  actionsDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginTop: 14,
  },

  // ── Reaction picker modal ──
  pickerOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  pickerOverlayTouch: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  pickerCard: {
    width: '100%',
    maxWidth: 260,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 2,
  },
  pickerRowActive: {
    backgroundColor: C.blueBg,
  },
  pickerEmoji: { fontSize: 20 },
  pickerLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: C.charcoal,
  },
  pickerCount: {
    fontSize: 13,
    fontWeight: '600',
    color: C.midGray,
  },
  pickerCheck: {
    fontSize: 13,
    fontWeight: '700',
    color: C.blue,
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

  // ── React / Comment actions ──
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: C.offWhite,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  actionBtnActive: {
    backgroundColor: C.blueBg,
    borderColor: '#E0E7FF',
  },
  actionLabel: { fontSize: 13, fontWeight: '600', color: C.midGray },
  actionLabelActive: { color: C.blue },
  reactBtnEmoji: { fontSize: 15 },

  // ── Comments ──
  postDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginTop: 12,
    marginBottom: 4,
  },
  commentRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  commentRowMe: {},
  commentAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: { fontSize: 9, fontWeight: '700', color: '#fff' },
  commentBody: { flex: 1 },
  commentName: { fontSize: 11, fontWeight: '700', color: C.midGray, marginBottom: 3 },
  commentRole: { fontWeight: '500', color: C.softGray },
  commentBubble: {
    alignSelf: 'flex-start',
    backgroundColor: C.offWhite,
    borderRadius: 12,
    borderTopLeftRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  commentBubbleMe: {
    backgroundColor: '#EEF2FF',
    borderColor: '#E0E7FF',
  },
  commentText: { fontSize: 13, color: C.charcoal, lineHeight: 18 },
  commentTextMe: { color: C.charcoal },
  commentTime: { fontSize: 10, color: C.softGray, marginTop: 3 },

  // ── Show more ──
  showMoreBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  showMoreText: { fontSize: 12, fontWeight: '600', color: C.blue },

  sentHint: {
    fontSize: 11,
    color: C.green,
    marginTop: 8,
    marginLeft: 2,
    fontWeight: '600',
  },

  // ── Inline reply input ──
  inlineReplyWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.offWhite,
    borderRadius: 16,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  inlineReplyInput: {
    flex: 1,
    fontSize: 13,
    color: C.charcoal,
    paddingTop: 6,
    paddingBottom: 6,
  },
  inlineReplySendBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replySendBtnDisabled: {
    backgroundColor: '#EEF2FF',
  },

  // ── Loading ──
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: C.softGray },
});

export default LoopScreen;

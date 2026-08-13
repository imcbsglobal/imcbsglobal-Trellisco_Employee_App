import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Keyboard,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import EmptyState from '../components/EmptyState';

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

type LoopPost = {
  id: string;
  sender: string;
  role: string;
  text: string;
  timestamp: string;
  avatarColor: string;
  likes: number;
  comments: LoopComment[];
};

const MOCK_POSTS: LoopPost[] = [
  {
    id: 'p1',
    sender: 'Admin',
    role: 'Administrator',
    text: 'Welcome to Loop! 🎉 Loop is our new engagement space where admins share updates, announcements, and important information with the whole team. This is just the beginning of a more connected workplace.',
    timestamp: '09:00 AM · Mon, 3 Aug',
    avatarColor: '#5D6ECC',
    likes: 12,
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
    likes: 24,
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
    likes: 8,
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

const LikeIcon = ({ color, filled }: { color: string; filled?: boolean }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill={filled ? color : 'none'}>
    <Path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
      stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [showReply, setShowReply] = useState<Record<string, boolean>>({});
  const [sentFeedback, setSentFeedback] = useState<Record<string, boolean>>({});
  const fadeAnim = useRef(new Animated.Value(0)).current;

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
    const isLiked = liked[item.id] ?? false;
    const likeCount = item.likes + (isLiked ? 1 : 0);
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

        {/* ── Like / Comment actions + inline reply ── */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setLiked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
            activeOpacity={0.7}
          >
            <LikeIcon color={isLiked ? '#D96060' : C.softGray} filled={isLiked} />
            <Text style={[styles.actionLabel, isLiked && styles.actionLabelLiked]}>{likeCount}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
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

  // ── Like / Comment actions ──
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  actionLabel: { fontSize: 13, fontWeight: '600', color: C.softGray },
  actionLabelLiked: { color: '#D96060' },
  actionLabelActive: { color: C.blue },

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

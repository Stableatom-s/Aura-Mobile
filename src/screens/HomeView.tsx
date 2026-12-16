import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import {
  MessageSquare,
  Mic,
  BookOpen,
  Wind,
  Flame,
  TrendingUp,
  Bell,
} from 'lucide-react-native';
import { GlowingOrb } from '@/components/common/GlowingOrb';
import { ScreenState } from '@/types';
import { StorageService, DEFAULT_PROFILE } from '@/services/storage';
import { apiService } from '@/services/apiService';
import { useLanguage } from '@/context/LanguageContext';
import { useAppTheme } from '@/context/ThemeContext';

const { width } = Dimensions.get('window');
const EMOTION_GAP = 8;
const EMOTION_WIDTH = (width - 40 - EMOTION_GAP * 3) / 4;

const MOOD_LOGS_KEY = '@aura_mood_logs';
const INBOX_STORAGE_KEY = '@aura_notification_inbox';

export interface MoodLogEntry {
  emotion: string;
  score: number;
  timestamp: string;
}

export const EMOTION_SCORES: Record<string, number> = {
  Loved: 9.4,
  Happy: 9.0,
  Grateful: 8.8,
  Calm: 8.0,
  Tired: 6.0,
  Confused: 5.6,
  Anxious: 4.6,
  Sad: 4.0,
  Angry: 3.5,
};

interface EmotionItem {
  id: string;
  labelKey: string;
  emoji: string;
  color: string;
  glowBg: string;
}

const EMOTIONS: EmotionItem[] = [
  { id: 'Happy', labelKey: 'emotion_happy', emoji: '😊', color: '#10B981', glowBg: 'rgba(16, 185, 129, 0.16)' },
  { id: 'Sad', labelKey: 'emotion_sad', emoji: '😔', color: '#60A5FA', glowBg: 'rgba(96, 165, 250, 0.16)' },
  { id: 'Angry', labelKey: 'emotion_angry', emoji: '😡', color: '#EF4444', glowBg: 'rgba(239, 68, 68, 0.16)' },
  { id: 'Calm', labelKey: 'emotion_calm', emoji: '😌', color: '#38BDF8', glowBg: 'rgba(56, 189, 248, 0.16)' },
  { id: 'Anxious', labelKey: 'emotion_anxious', emoji: '😰', color: '#F59E0B', glowBg: 'rgba(245, 158, 11, 0.16)' },
  { id: 'Tired', labelKey: 'emotion_tired', emoji: '🥱', color: '#A78BFA', glowBg: 'rgba(167, 139, 250, 0.16)' },
  { id: 'Loved', labelKey: 'emotion_loved', emoji: '❤️', color: '#F43F5E', glowBg: 'rgba(244, 63, 94, 0.16)' },
  { id: 'Confused', labelKey: 'emotion_confused', emoji: '🤔', color: '#FBBF24', glowBg: 'rgba(251, 191, 36, 0.16)' },
];

interface HomeViewProps {
  userName?: string;
  streak?: number;
  selectedEmotion: string | null;
  onSelectEmotion: (emotion: string) => void;
  onNavigate: (screen: ScreenState | 'notifications') => void;
}

function getLast7DayLabels(): { key: string; label: string }[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const result: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    result.push({
      key: d.toISOString().slice(0, 10),
      label: days[d.getDay()],
    });
  }
  return result;
}

function buildSmoothWavePath(scores: number[]): { linePath: string; areaPath: string } {
  const xs = [0, 50, 100, 150, 200, 250, 300];
  const points = scores.map((score, i) => {
    const clamped = Math.max(1, Math.min(10, score));
    const y = Math.round(42 - ((clamped - 1) / 9) * 34);
    return { x: xs[i], y };
  });

  const linePath = points.reduce((acc, pt, idx, arr) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[idx - 1];
    const midX = (prev.x + pt.x) / 2;
    return `${acc} C ${midX} ${prev.y}, ${midX} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  return {
    linePath,
    areaPath: `${linePath} L 300 48 L 0 48 Z`,
  };
}

export function HomeView({
  userName = DEFAULT_PROFILE.name,
  streak = DEFAULT_PROFILE.streak ?? 0,
  selectedEmotion,
  onSelectEmotion,
  onNavigate,
}: HomeViewProps) {
  const { t } = useLanguage();
  const { colors, fonts, accentColor } = useAppTheme();

  const [moodLogs, setMoodLogs] = useState<MoodLogEntry[]>([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const loadDynamicSummary = useCallback(async () => {
    try {
      const [rawLogs, storedJournals, rawInbox] = await Promise.all([
        AsyncStorage.getItem(MOOD_LOGS_KEY),
        StorageService.getJournals(),
        AsyncStorage.getItem(INBOX_STORAGE_KEY),
      ]);

      const parsedLogs: MoodLogEntry[] = rawLogs ? JSON.parse(rawLogs) : [];
      const journalLogs: MoodLogEntry[] = (storedJournals || []).map((j) => ({
        emotion: j.mood || 'Calm',
        score: EMOTION_SCORES[j.mood] ?? 7.0,
        timestamp: j.createdAt || j.date || new Date().toISOString(),
      }));

      setMoodLogs([...parsedLogs, ...journalLogs]);

      if (rawInbox) {
        const inbox = JSON.parse(rawInbox);
        if (Array.isArray(inbox)) {
          setHasUnreadNotifications(inbox.some((item: any) => Boolean(item.unread)));
        }
      } else {
        setHasUnreadNotifications(true);
      }
    } catch {
      // Retain empty state offline
    }
  }, []);

  useEffect(() => {
    loadDynamicSummary();
  }, [loadDynamicSummary]);

  const handleEmotionPress = async (emotionId: string) => {
    onSelectEmotion(emotionId);
    await StorageService.saveSelectedEmotion(emotionId);

    const newEntry: MoodLogEntry = {
      emotion: emotionId,
      score: EMOTION_SCORES[emotionId] ?? 7.0,
      timestamp: new Date().toISOString(),
    };

    try {
      const raw = await AsyncStorage.getItem(MOOD_LOGS_KEY);
      const existing: MoodLogEntry[] = raw ? JSON.parse(raw) : [];
      const updated = [newEntry, ...existing].slice(0, 200);
      await AsyncStorage.setItem(MOOD_LOGS_KEY, JSON.stringify(updated));
      setMoodLogs((prev) => [newEntry, ...prev]);
    } catch {
      // Ignore storage error
    }

    apiService.logActivity('mood', `Checked in feeling ${emotionId}`, { mood: emotionId });
  };

  const hour = new Date().getHours();
  const greetingText =
    hour < 12
      ? t('Good morning') || 'Good morning'
      : hour < 17
        ? t('Good afternoon') || 'Good afternoon'
        : t('Good evening') || 'Good evening';

  const displayName = userName && userName !== 'User' ? userName : t('Friend') || 'Friend';

  const daySlots = getLast7DayLabels();
  const dailyScores = daySlots.map((slot) => {
    const matches = moodLogs.filter((l) => String(l.timestamp).startsWith(slot.key));
    if (matches.length === 0) return null;
    const sum = matches.reduce((acc, m) => acc + m.score, 0);
    return sum / matches.length;
  });

  const validScores = dailyScores.filter((s): s is number => s !== null);
  const computedAvgMood =
    validScores.length > 0
      ? (validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1)
      : '—';

  const baselineScore = validScores.length > 0 ? Number(computedAvgMood) : 5.5;
  const chartScores = dailyScores.map((s) => (s !== null ? s : baselineScore));
  const { linePath, areaPath } = buildSmoothWavePath(chartScores);

  const firstHalf = validScores.slice(0, Math.ceil(validScores.length / 2));
  const secondHalf = validScores.slice(Math.ceil(validScores.length / 2));
  const firstAvg = firstHalf.length ? firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length : 0;
  const secondAvg = secondHalf.length ? secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length : 0;

  const trendLabel =
    validScores.length === 0
      ? t('log mood to track') || 'log mood to track'
      : secondAvg >= firstAvg
        ? t('better this week') || '↑ trending positive'
        : t('steady check-ins') || '• steady check-ins';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topHeader}>
        <View style={styles.greetingContainer}>
          <Text style={[styles.subGreetingText, { fontSize: fonts.caption + 2, color: colors.textSecondary }]}>
            {greetingText}
          </Text>
          <View style={styles.nameRow}>
            <Text style={[styles.userNameText, { fontSize: fonts.header, color: colors.textPrimary }]}>
              {displayName}
            </Text>
            <Text style={styles.waveEmoji}>👋</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.bellButton,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          activeOpacity={0.75}
          onPress={() => onNavigate('notifications')}
        >
          <Bell size={20} color={colors.textPrimary} />
          {hasUnreadNotifications && (
            <View style={[styles.unreadDot, { backgroundColor: accentColor }]} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.orbCenterContainer}>
        <GlowingOrb size={68} />
      </View>

      <Text style={[styles.questionText, { fontSize: fonts.body, color: colors.textSecondary }]}>
        {t('how_feeling') || 'How are you feeling right now?'}
      </Text>

      <View style={styles.emotionsGrid}>
        {EMOTIONS.map((item) => {
          const isSelected = selectedEmotion === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => handleEmotionPress(item.id)}
              style={[
                styles.emotionCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                isSelected && {
                  borderColor: item.color,
                  backgroundColor: item.glowBg,
                  borderWidth: 1.5,
                },
              ]}
            >
              <Text style={styles.emotionEmoji}>{item.emoji}</Text>
              <Text
                style={[
                  styles.emotionLabel,
                  { fontSize: fonts.caption, color: isSelected ? item.color : colors.textSecondary },
                  isSelected && { fontWeight: '700' },
                ]}
              >
                {t(item.labelKey) || item.id}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.sectionTitle, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t('quick_actions') || 'QUICK ACTIONS'}
      </Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#818CF8' }]}
          onPress={() => onNavigate('chat')}
          activeOpacity={0.8}
        >
          <MessageSquare size={18} color="#FFFFFF" />
          <Text style={[styles.actionBtnText, { fontSize: fonts.caption }]}>
            {t('action_chat') || 'Chat'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#EC4899' }]}
          onPress={() => onNavigate('voice')}
          activeOpacity={0.8}
        >
          <Mic size={18} color="#FFFFFF" />
          <Text style={[styles.actionBtnText, { fontSize: fonts.caption }]}>
            {t('action_talk') || 'Talk'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#8B5CF6' }]}
          onPress={() => onNavigate('journal')}
          activeOpacity={0.8}
        >
          <BookOpen size={18} color="#FFFFFF" />
          <Text style={[styles.actionBtnText, { fontSize: fonts.caption }]}>
            {t('action_journal') || 'Journal'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#38BDF8' }]}
          onPress={() => onNavigate('meditate')}
          activeOpacity={0.8}
        >
          <Wind size={18} color="#FFFFFF" />
          <Text style={[styles.actionBtnText, { fontSize: fonts.caption }]}>
            {t('action_meditate') || 'Meditate'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsTwoColumnRow}>
        <View style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.statCardHeader}>
            <Flame size={15} color="#FBBF24" />
            <Text style={[styles.statCardTitle, { fontSize: fonts.caption, color: colors.textSecondary }]}>
              {t('streak') || 'Streak'}
            </Text>
          </View>
          <Text style={[styles.statCardNumber, { fontSize: fonts.header, color: colors.textPrimary }]}>
            {streak}
          </Text>
          <Text style={[styles.statCardSub, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
            {t('days_in_row') || 'days in a row'}
          </Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.statCardHeader}>
            <TrendingUp size={15} color="#34D399" />
            <Text style={[styles.statCardTitle, { fontSize: fonts.caption, color: colors.textSecondary }]}>
              {t('avg_mood') || 'Avg Mood'}
            </Text>
          </View>
          <Text style={[styles.statCardNumber, { fontSize: fonts.header, color: colors.textPrimary }]}>
            {computedAvgMood}
          </Text>
          <Text
            style={[
              styles.statCardTrend,
              {
                fontSize: Math.max(10, fonts.caption - 1),
                color: validScores.length > 0 ? '#34D399' : colors.textMuted,
              },
            ]}
          >
            {trendLabel}
          </Text>
        </View>
      </View>

      <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.summaryHeaderRow}>
          <Text style={[styles.summaryTitle, { fontSize: fonts.body, color: colors.textPrimary }]}>
            {t('weekly_summary') || 'Weekly Summary'}
          </Text>
          <TouchableOpacity onPress={() => onNavigate('insights')} activeOpacity={0.7}>
            <Text style={[styles.viewAllText, { fontSize: fonts.caption, color: accentColor }]}>
              {t('view_all') || 'View all'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryChartArea}>
          <Svg height="48" width="100%" viewBox="0 0 300 48" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="waveGlow" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={accentColor} stopOpacity="0.35" />
                <Stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
              </LinearGradient>
            </Defs>
            <Path d={areaPath} fill="url(#waveGlow)" />
            <Path d={linePath} fill="none" stroke={accentColor} strokeWidth="2.5" />
          </Svg>

          <View style={styles.summaryDaysRow}>
            {daySlots.map((slot) => (
              <Text
                key={slot.key}
                style={[styles.summaryDayText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}
              >
                {t(slot.label) || slot.label}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 110,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  greetingContainer: {
    flex: 1,
  },
  subGreetingText: {
    fontWeight: '500',
    marginBottom: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userNameText: {
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  waveEmoji: {
    fontSize: 22,
    marginLeft: 6,
  },
  bellButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  orbCenterContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  questionText: {
    textAlign: 'center',
    marginBottom: 16,
    fontWeight: '500',
  },
  emotionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: EMOTION_GAP,
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  emotionCard: {
    width: EMOTION_WIDTH,
    height: 72,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  emotionEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  emotionLabel: {
    fontWeight: '500',
  },
  sectionTitle: {
    letterSpacing: 1.5,
    fontWeight: '700',
    marginBottom: 12,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  actionBtn: {
    flex: 1,
    height: 60,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  statsTwoColumnRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
  },
  statCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  statCardTitle: {
    fontWeight: '600',
  },
  statCardNumber: {
    fontWeight: '900',
    marginBottom: 4,
  },
  statCardSub: {
    fontWeight: '500',
  },
  statCardTrend: {
    fontWeight: '600',
  },
  summaryCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  summaryTitle: {
    fontWeight: '700',
  },
  viewAllText: {
    fontWeight: '600',
  },
  summaryChartArea: {
    width: '100%',
  },
  summaryDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 8,
  },
  summaryDayText: {
    fontWeight: '500',
  },
});
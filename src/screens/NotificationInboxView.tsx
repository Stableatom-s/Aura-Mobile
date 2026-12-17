import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ChevronLeft,
  BellOff,
  Bell,
  BookOpen,
  Flame,
  TrendingUp,
  Wind,
  CheckCheck,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';
import { ScreenState } from '@/types';

const INBOX_STORAGE_KEY = '@aura_notification_inbox';
const DISMISSED_STORAGE_KEY = '@aura_notification_dismissed';
const PREFS_STORAGE_KEY = '@aura_notification_prefs';
const MOOD_LOGS_KEY = '@aura_mood_logs';

type NotificationKind = 'checkin' | 'journal' | 'streak' | 'insight' | 'mindfulness';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  targetScreen: ScreenState;
}

const DEFAULT_NOTIFICATION_PREFS: Record<string, boolean> = {
  daily_checkin: true,
  mood_reminders: true,
  achievements: true,
  weekly_insights: false,
  meditation_reminder: false,
  streak_alerts: true,
};

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getReflectionCopy(hour: number): { title: string; desc: string } {
  if (hour < 12) {
    return {
      title: 'Morning Reflection',
      desc: 'Start your day with a quick note in your Daily Journal for an AI reflection.',
    };
  }
  if (hour < 17) {
    return {
      title: 'Afternoon Reflection',
      desc: 'Take a quick pause and jot down how your day is going in your Daily Journal.',
    };
  }
  return {
    title: 'Evening Reflection',
    desc: 'Capture one win or thought in your Daily Journal before winding down.',
  };
}

function getTimestampDateKey(raw?: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw).slice(0, 10);
  return getLocalDateKey(parsed);
}

async function buildDynamicNotifications(): Promise<NotificationItem[]> {
  const [profile, journals, rawMoodLogs, rawPrefs] = await Promise.all([
    StorageService.getProfile(),
    StorageService.getJournals(),
    AsyncStorage.getItem(MOOD_LOGS_KEY),
    AsyncStorage.getItem(PREFS_STORAGE_KEY),
  ]);

  let prefs = DEFAULT_NOTIFICATION_PREFS;
  if (rawPrefs) {
    try {
      const parsedPrefs = JSON.parse(rawPrefs);
      if (parsedPrefs && typeof parsedPrefs === 'object') {
        prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...parsedPrefs };
      }
    } catch {
      // Keep default preferences
    }
  }

  let moodLogs: Array<{ timestamp?: string }> = [];
  if (rawMoodLogs) {
    try {
      const parsedLogs = JSON.parse(rawMoodLogs);
      if (Array.isArray(parsedLogs)) moodLogs = parsedLogs;
    } catch {
      // Ignore malformed cache
    }
  }

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const hour = now.getHours();

  const checkedInToday = moodLogs.some(
    (entry) => getTimestampDateKey(entry.timestamp) === todayKey
  );
  const journaledToday = journals.some(
    (entry) => getTimestampDateKey(entry.createdAt || entry.date) === todayKey
  );

  const items: NotificationItem[] = [];

  if (prefs.daily_checkin) {
    items.push({
      id: `daily-checkin-${todayKey}`,
      kind: 'checkin',
      title: 'Daily Check-in',
      desc: checkedInToday
        ? "You've logged your mood today. Tap anytime to update how you feel."
        : 'Tap an emotion on your Home screen to log how you feel today.',
      time: 'Today',
      unread: !checkedInToday,
      targetScreen: 'home',
    });
  }

  if (prefs.mood_reminders) {
    const copy = getReflectionCopy(hour);
    items.push({
      id: `journal-reminder-${todayKey}`,
      kind: 'journal',
      title: copy.title,
      desc: journaledToday
        ? 'Your reflection for today is saved. Tap to review or add more.'
        : copy.desc,
      time: 'Today',
      unread: !journaledToday,
      targetScreen: 'journal',
    });
  }

  if (prefs.streak_alerts && (profile.streak ?? 0) > 0) {
    const streakCount = profile.streak;
    items.push({
      id: `streak-${streakCount}-${todayKey}`,
      kind: 'streak',
      title: `${streakCount}-Day Streak Active`,
      desc: 'Keep your emotional wellness momentum going with a quick check-in.',
      time: 'Active',
      unread: false,
      targetScreen: 'insights',
    });
  }

  if (prefs.weekly_insights) {
    items.push({
      id: `weekly-insight-${todayKey}`,
      kind: 'insight',
      title: 'Weekly Insight Ready',
      desc: 'Review your recent mood patterns and personal growth trends in Insights.',
      time: 'This week',
      unread: false,
      targetScreen: 'insights',
    });
  }

  if (prefs.meditation_reminder) {
    items.push({
      id: `mindfulness-tip-${todayKey}`,
      kind: 'mindfulness',
      title: 'Mindfulness Tip',
      desc: 'Try the 4-4-6 breathing exercise in Meditate whenever you feel overwhelmed.',
      time: 'Wellness',
      unread: false,
      targetScreen: 'meditate',
    });
  }

  return items;
}

interface NotificationInboxViewProps {
  onBack: () => void;
  onNavigate?: (screen: ScreenState) => void;
}

export function NotificationInboxView({ onBack, onNavigate }: NotificationInboxViewProps) {
  const insets = useSafeAreaInsets();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const [rawSaved, rawDismissed, dynamicItems] = await Promise.all([
        AsyncStorage.getItem(INBOX_STORAGE_KEY),
        AsyncStorage.getItem(DISMISSED_STORAGE_KEY),
        buildDynamicNotifications(),
      ]);

      let readIds = new Set<string>();
      if (rawSaved) {
        try {
          const savedList = JSON.parse(rawSaved);
          if (Array.isArray(savedList)) {
            readIds = new Set(
              savedList
                .filter((item: any) => item?.id && !item.unread)
                .map((item: any) => String(item.id))
            );
          }
        } catch {
          // Ignore invalid cache
        }
      }

      let dismissedIds = new Set<string>();
      if (rawDismissed) {
        try {
          const parsedDismissed = JSON.parse(rawDismissed);
          if (Array.isArray(parsedDismissed)) {
            dismissedIds = new Set(parsedDismissed.map(String));
          }
        } catch {
          // Ignore invalid cache
        }
      }

      const merged = dynamicItems
        .filter((item) => !dismissedIds.has(item.id))
        .map((item) => ({
          ...item,
          unread: readIds.has(item.id) ? false : item.unread,
        }));

      setNotifications(merged);
      AsyncStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
    } catch {
      const fallback = await buildDynamicNotifications();
      setNotifications(fallback);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadNotifications();
    setRefreshing(false);
  };

  const persistNotifications = (next: NotificationItem[]) => {
    setNotifications(next);
    AsyncStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const persistDismissedIds = async (idsToAdd: string[]) => {
    try {
      const raw = await AsyncStorage.getItem(DISMISSED_STORAGE_KEY);
      const existing: string[] = raw ? JSON.parse(raw) : [];
      const merged = Array.from(new Set([...(Array.isArray(existing) ? existing : []), ...idsToAdd]));
      await AsyncStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(merged.slice(-100)));
    } catch {
      // Ignore storage error
    }
  };

  const markAllRead = () => {
    persistNotifications(notifications.map((n) => ({ ...n, unread: false })));
  };

  const clearAll = async () => {
    const ids = notifications.map((n) => n.id);
    persistNotifications([]);
    if (ids.length > 0) {
      await persistDismissedIds(ids);
    }
  };

  const handleDismissItem = async (id: string) => {
    persistNotifications(notifications.filter((n) => n.id !== id));
    await persistDismissedIds([id]);
  };

  const handlePressItem = (item: NotificationItem) => {
    if (item.unread) {
      persistNotifications(
        notifications.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
      );
    }
    onNavigate?.(item.targetScreen);
  };

  const getIconMeta = (kind: NotificationKind) => {
    switch (kind) {
      case 'checkin':
        return { Icon: Bell, color: accentColor, bg: `${accentColor}1F` };
      case 'journal':
        return { Icon: BookOpen, color: '#A78BFA', bg: 'rgba(167, 139, 250, 0.16)' };
      case 'streak':
        return { Icon: Flame, color: '#FBBF24', bg: 'rgba(251, 191, 36, 0.16)' };
      case 'insight':
        return { Icon: TrendingUp, color: '#34D399', bg: 'rgba(52, 211, 153, 0.16)' };
      case 'mindfulness':
        return { Icon: Wind, color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)' };
    }
  };

  const unreadItems = notifications.filter((n) => n.unread);
  const earlierItems = notifications.filter((n) => !n.unread);

  const renderCard = (item: NotificationItem) => {
    const { Icon, color, bg } = getIconMeta(item.kind);
    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.8}
        onPress={() => handlePressItem(item)}
        style={[
          styles.notifCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
          item.unread && {
            backgroundColor: `${accentColor}14`,
            borderColor: `${accentColor}4D`,
          },
        ]}
      >
        <View style={[styles.iconSquare, { backgroundColor: bg }]}>
          <Icon size={20} color={color} />
        </View>

        <View style={styles.textContainer}>
          <View style={styles.cardTopRow}>
            <Text
              style={[
                styles.cardTitle,
                { fontSize: fonts.body, color: colors.textPrimary },
              ]}
              numberOfLines={2}
            >
              {t(item.title) || item.title}
            </Text>

            <View style={styles.metaRight}>
              <Text
                style={[
                  styles.timeText,
                  { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted },
                ]}
              >
                {t(item.time) || item.time}
              </Text>
              {item.unread && (
                <View style={[styles.unreadDot, { backgroundColor: accentColor }]} />
              )}
              <TouchableOpacity
                onPress={() => handleDismissItem(item.id)}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                style={styles.dismissBtn}
              >
                <X size={14} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <Text
            style={[
              styles.cardDesc,
              { fontSize: fonts.caption, color: colors.textSecondary },
            ]}
          >
            {t(item.desc) || item.desc}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      <View style={styles.navBar}>
        <View style={styles.navLeft}>
          <TouchableOpacity
            style={[
              styles.backButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={onBack}
            activeOpacity={0.7}
          >
            <ChevronLeft size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.navTitle, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {t('Notifications') || 'Notifications'}
          </Text>
        </View>

        {unreadItems.length > 0 ? (
          <TouchableOpacity
            onPress={markAllRead}
            activeOpacity={0.7}
            style={styles.headerActionBtn}
          >
            <CheckCheck size={14} color={accentColor} />
            <Text style={[styles.headerActionText, { fontSize: fonts.caption, color: accentColor }]}>
              {t('Mark all read') || 'Mark all read'}
            </Text>
          </TouchableOpacity>
        ) : notifications.length > 0 ? (
          <TouchableOpacity
            onPress={clearAll}
            activeOpacity={0.7}
            style={styles.headerActionBtn}
          >
            <Text
              style={[
                styles.headerActionText,
                { fontSize: fonts.caption, color: colors.textSecondary },
              ]}
            >
              {t('Clear all') || 'Clear all'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={accentColor}
            colors={[accentColor]}
          />
        }
      >
        {notifications.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <BellOff size={28} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('All caught up') || 'All caught up'}
            </Text>
            <Text
              style={[
                styles.emptySubtitle,
                { fontSize: fonts.caption, color: colors.textSecondary },
              ]}
            >
              {t('New reminders and wellness updates will appear here.') ||
                'New reminders and wellness updates will appear here.'}
            </Text>
          </View>
        ) : (
          <>
            {unreadItems.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text
                  style={[
                    styles.sectionHeader,
                    { fontSize: fonts.caption, color: colors.textMuted },
                  ]}
                >
                  {t('NEW') || 'NEW'} · {unreadItems.length}
                </Text>
                <View style={styles.cardsStack}>{unreadItems.map(renderCard)}</View>
              </View>
            )}

            {earlierItems.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text
                  style={[
                    styles.sectionHeader,
                    { fontSize: fonts.caption, color: colors.textMuted },
                  ]}
                >
                  {t('EARLIER') || 'EARLIER'}
                </Text>
                <View style={styles.cardsStack}>{earlierItems.map(renderCard)}</View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navTitle: {
    fontWeight: '800',
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  headerActionText: {
    fontWeight: '600',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionHeader: {
    letterSpacing: 1.4,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 4,
    marginLeft: 2,
  },
  cardsStack: {
    gap: 10,
  },
  notifCard: {
    flexDirection: 'row',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    gap: 13,
    alignItems: 'flex-start',
  },
  iconSquare: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    flex: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 4,
  },
  cardTitle: {
    fontWeight: '700',
    flex: 1,
    lineHeight: 20,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    marginTop: 2,
  },
  timeText: {
    fontWeight: '500',
  },
  unreadDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  dismissBtn: {
    padding: 2,
    opacity: 0.75,
  },
  cardDesc: {
    lineHeight: 19,
  },
  emptyCard: {
    borderRadius: 20,
    padding: 36,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
    marginTop: 28,
  },
  emptyTitle: {
    fontWeight: '700',
    marginTop: 4,
  },
  emptySubtitle: {
    textAlign: 'center',
    lineHeight: 19,
  },
});
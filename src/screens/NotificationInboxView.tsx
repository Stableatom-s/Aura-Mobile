import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChevronLeft, BellOff } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';

const INBOX_STORAGE_KEY = '@aura_notification_inbox';

export interface NotificationItem {
  id: string;
  icon: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
}

async function buildDynamicNotifications(): Promise<NotificationItem[]> {
  const [profile, journals] = await Promise.all([
    StorageService.getProfile(),
    StorageService.getJournals(),
  ]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const journaledToday = journals.some((j) =>
    String(j.createdAt || j.date || '').startsWith(todayKey)
  );

  const firstName =
    profile.name && profile.name !== 'User' ? profile.name.split(' ')[0] : 'there';

  const items: NotificationItem[] = [
    {
      id: 'daily-checkin',
      icon: '🌱',
      title: `Hi ${firstName}, time for a check-in`,
      desc: 'Tap an emotion on your Home screen to log how you feel today.',
      time: 'Today',
      unread: true,
    },
  ];

  if (!journaledToday) {
    items.push({
      id: `journal-reminder-${todayKey}`,
      icon: '📝',
      title: 'Evening Reflection',
      desc: 'Capture one win or thought in your Daily Journal for an AI reflection.',
      time: 'Today',
      unread: true,
    });
  }

  if ((profile.streak ?? 0) > 0) {
    items.push({
      id: `streak-${profile.streak}`,
      icon: '🔥',
      title: `${profile.streak}-Day Streak Active`,
      desc: 'Keep your emotional wellness momentum going with a quick check-in.',
      time: 'Active',
      unread: false,
    });
  }

  items.push({
    id: 'breathing-tip',
    icon: '✨',
    title: 'Mindfulness Tip',
    desc: 'Try the 4-4-6 breathing exercise in Meditate whenever you feel overwhelmed.',
    time: 'Wellness',
    unread: false,
  });

  return items;
}

export function NotificationInboxView({ onBack }: { onBack: () => void }) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [rawSaved, dynamicItems] = await Promise.all([
          AsyncStorage.getItem(INBOX_STORAGE_KEY),
          buildDynamicNotifications(),
        ]);

        if (rawSaved) {
          const savedList: NotificationItem[] = JSON.parse(rawSaved);
          const readIds = new Set(
            savedList.filter((item) => !item.unread).map((item) => item.id)
          );
          const merged = dynamicItems.map((item) => ({
            ...item,
            unread: readIds.has(item.id) ? false : item.unread,
          }));
          setNotifications(merged);
          AsyncStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
        } else {
          setNotifications(dynamicItems);
          AsyncStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(dynamicItems)).catch(() => {});
        }
      } catch {
        const fallback = await buildDynamicNotifications();
        setNotifications(fallback);
      }
    })();
  }, []);

  const persistNotifications = (next: NotificationItem[]) => {
    setNotifications(next);
    AsyncStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    persistNotifications(notifications.map((n) => ({ ...n, unread: false })));
  };

  const handlePressItem = (id: string) => {
    persistNotifications(
      notifications.map((n) => (n.id === id ? { ...n, unread: false } : n))
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeContainer, { backgroundColor: colors.background }]}
    >
      <View style={styles.navBar}>
        <View style={styles.navLeft}>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={onBack}
            activeOpacity={0.7}
          >
            <ChevronLeft size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.navTitle, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {t('Notifications') || 'Notifications'}
          </Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity onPress={markAllRead} activeOpacity={0.7}>
            <Text style={[styles.markReadText, { fontSize: fonts.caption, color: accentColor }]}>
              {t('Mark all read') || 'Mark all read'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {unreadCount > 0 && (
          <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
            {t('NEW') || 'NEW'} · {unreadCount}
          </Text>
        )}

        {notifications.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <BellOff size={28} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              {t('All caught up') || 'All caught up'}
            </Text>
          </View>
        ) : (
          <View style={styles.cardsStack}>
            {notifications.map((item) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.8}
                onPress={() => handlePressItem(item.id)}
                style={[
                  styles.notifCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  item.unread && {
                    backgroundColor: `${accentColor}1A`,
                    borderColor: `${accentColor}4D`,
                  },
                ]}
              >
                <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
                  <Text style={styles.iconEmoji}>{item.icon}</Text>
                </View>

                <View style={styles.textContainer}>
                  <View style={styles.cardTopRow}>
                    <Text
                      style={[
                        styles.cardTitle,
                        { fontSize: fonts.body, color: colors.textPrimary, flex: 1, paddingRight: 8 },
                      ]}
                    >
                      {t(item.title) || item.title}
                    </Text>
                    <View style={styles.timeRow}>
                      <Text style={[styles.timeText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                        {t(item.time) || item.time}
                      </Text>
                      {item.unread && (
                        <View style={[styles.unreadDot, { backgroundColor: accentColor }]} />
                      )}
                    </View>
                  </View>

                  <Text style={[styles.cardDesc, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                    {t(item.desc) || item.desc}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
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
  markReadText: {
    fontWeight: '600',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  sectionHeader: {
    letterSpacing: 1.5,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 4,
  },
  emptyCard: {
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  emptyTitle: {
    fontWeight: '700',
    fontSize: 15,
  },
  cardsStack: {
    gap: 10,
  },
  notifCard: {
    flexDirection: 'row',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    gap: 14,
  },
  iconSquare: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconEmoji: {
    fontSize: 20,
  },
  textContainer: {
    flex: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontWeight: '700',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    fontWeight: '500',
  },
  unreadDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  cardDesc: {
    lineHeight: 18,
  },
});
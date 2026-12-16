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
import { ChevronLeft } from 'lucide-react-native';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';
import { apiService } from '@/services/apiService';
import { UserPreferences } from '@/types';

const STORAGE_KEY = '@aura_notification_prefs';

interface NotificationOption {
  id: string;
  title: string;
  subtitle: string;
  defaultEnabled: boolean;
}

const NOTIFICATION_OPTIONS: NotificationOption[] = [
  {
    id: 'daily_checkin',
    title: 'Daily Check-in',
    subtitle: 'Morning reminder to log your mood',
    defaultEnabled: true,
  },
  {
    id: 'mood_reminders',
    title: 'Mood Reminders',
    subtitle: 'Gentle nudges throughout the day',
    defaultEnabled: true,
  },
  {
    id: 'achievements',
    title: 'Achievements',
    subtitle: 'Celebrate your milestones',
    defaultEnabled: true,
  },
  {
    id: 'weekly_insights',
    title: 'Weekly Insights',
    subtitle: 'Summary of your emotional patterns',
    defaultEnabled: false,
  },
  {
    id: 'meditation_reminder',
    title: 'Meditation Reminder',
    subtitle: 'Daily mindfulness nudge',
    defaultEnabled: false,
  },
  {
    id: 'streak_alerts',
    title: 'Streak Alerts',
    subtitle: 'Keep your journaling streak alive',
    defaultEnabled: true,
  },
];

const DEFAULT_PREFS: Record<string, boolean> = NOTIFICATION_OPTIONS.reduce(
  (acc, curr) => ({ ...acc, [curr.id]: curr.defaultEnabled }),
  {}
);

export function NotificationsView({ onBack }: { onBack: () => void }) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t, language } = useLanguage();
  const [toggles, setToggles] = useState<Record<string, boolean>>(DEFAULT_PREFS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setToggles((prev) => ({ ...prev, ...parsed }));
        }
      })
      .catch(() => {});
  }, []);

  const handleToggle = (id: string) => {
    setToggles((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});

      const anyReminderEnabled =
        Boolean(next.daily_checkin) || Boolean(next.mood_reminders);

      StorageService.getProfile()
        .then(async (profile) => {
          const mergedPrefs: UserPreferences = {
            theme: profile.preferences?.theme || 'dark',
            accentColor: profile.preferences?.accentColor || accentColor,
            fontSize: profile.preferences?.fontSize || 'medium',
            language: profile.preferences?.language || language,
            dailyReminders: anyReminderEnabled,
            hapticFeedback: profile.preferences?.hapticFeedback ?? true,
          };
          await StorageService.saveProfile({ ...profile, preferences: mergedPrefs });
          if (profile.id) {
            await apiService.updateProfile(profile.id, { preferences: mergedPrefs });
          }
        })
        .catch(() => {});

      return next;
    });
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeContainer, { backgroundColor: colors.background }]}
    >
      <View style={styles.navBar}>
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

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {NOTIFICATION_OPTIONS.map((item, index) => {
            const isLast = index === NOTIFICATION_OPTIONS.length - 1;
            const isEnabled = Boolean(toggles[item.id]);

            return (
              <View
                key={item.id}
                style={[
                  styles.notificationRow,
                  !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border },
                ]}
              >
                <View style={styles.textContainer}>
                  <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                    {t(item.title) || item.title}
                  </Text>
                  <Text style={[styles.subtitleText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                    {t(item.subtitle) || item.subtitle}
                  </Text>
                </View>

                <ToggleSwitch
                  value={isEnabled}
                  onToggle={() => handleToggle(item.id)}
                />
              </View>
            );
          })}
        </View>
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
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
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
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  cardGroup: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  notificationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 18,
  },
  textContainer: {
    flex: 1,
    paddingRight: 16,
  },
  titleText: {
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitleText: {
    lineHeight: 18,
  },
});
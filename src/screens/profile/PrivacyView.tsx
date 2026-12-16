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

const STORAGE_KEY = '@aura_privacy_prefs';

interface PrivacyPrefs {
  shareUsage: boolean;
  analytics: boolean;
  personalizedAi: boolean;
  biometrics: boolean;
  twoFactor: boolean;
}

const DEFAULT_PRIVACY: PrivacyPrefs = {
  shareUsage: false,
  analytics: true,
  personalizedAi: true,
  biometrics: false,
  twoFactor: false,
};

export function PrivacyView({ onBack }: { onBack: () => void }) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [prefs, setPrefs] = useState<PrivacyPrefs>(DEFAULT_PRIVACY);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setPrefs((prev) => ({ ...prev, ...parsed }));
        }
      })
      .catch(() => {});
  }, []);

  const togglePref = (key: keyof PrivacyPrefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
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
          {t('Privacy Settings') || 'Privacy Settings'}
        </Text>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t('DATA & PRIVACY') || 'DATA & PRIVACY'}
        </Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
            <View style={styles.textContainer}>
              <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t('Share Usage Data') || 'Share Usage Data'}
              </Text>
              <Text style={[styles.subText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t('Help improve Aura with anonymous data') || 'Help improve Aura with anonymous data'}
              </Text>
            </View>
            <ToggleSwitch value={prefs.shareUsage} onToggle={() => togglePref('shareUsage')} />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
            <View style={styles.textContainer}>
              <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t('Analytics') || 'Analytics'}
              </Text>
              <Text style={[styles.subText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t('Allow crash reports and diagnostics') || 'Allow crash reports and diagnostics'}
              </Text>
            </View>
            <ToggleSwitch value={prefs.analytics} onToggle={() => togglePref('analytics')} />
          </View>

          <View style={[styles.settingRow, styles.noBorder]}>
            <View style={styles.textContainer}>
              <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t('Personalized AI') || 'Personalized AI'}
              </Text>
              <Text style={[styles.subText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t('Use your history to improve responses') || 'Use your history to improve responses'}
              </Text>
            </View>
            <ToggleSwitch value={prefs.personalizedAi} onToggle={() => togglePref('personalizedAi')} />
          </View>
        </View>

        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t('SECURITY') || 'SECURITY'}
        </Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.settingRow, { borderBottomColor: colors.border }]}>
            <View style={styles.textContainer}>
              <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t('Face ID / Biometric') || 'Face ID / Biometric'}
              </Text>
              <Text style={[styles.subText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t('Lock app with biometric authentication') || 'Lock app with biometric authentication'}
              </Text>
            </View>
            <ToggleSwitch value={prefs.biometrics} onToggle={() => togglePref('biometrics')} />
          </View>

          <View style={[styles.settingRow, styles.noBorder]}>
            <View style={styles.textContainer}>
              <Text style={[styles.titleText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t('Two-Factor Auth') || 'Two-Factor Auth'}
              </Text>
              <Text style={[styles.subText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t('Add an extra layer of security') || 'Add an extra layer of security'}
              </Text>
            </View>
            <ToggleSwitch value={prefs.twoFactor} onToggle={() => togglePref('twoFactor')} />
          </View>
        </View>

        <View
          style={[
            styles.disclaimerBox,
            {
              backgroundColor: `${accentColor}12`,
              borderColor: `${accentColor}33`,
            },
          ]}
        >
          <Text style={[styles.disclaimerText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {t('Your emotional data is encrypted end-to-end and stored locally on your device. We never sell your data.') ||
              'Your emotional data is encrypted end-to-end and stored locally on your device. We never sell your data.'}
          </Text>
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
    paddingBottom: 16,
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
  sectionHeader: {
    letterSpacing: 1.5,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 10,
    marginLeft: 4,
  },
  cardGroup: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  textContainer: {
    flex: 1,
    paddingRight: 14,
  },
  titleText: {
    fontWeight: '600',
    marginBottom: 3,
  },
  subText: {
    lineHeight: 17,
  },
  disclaimerBox: {
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 20,
    marginTop: 24,
  },
  disclaimerText: {
    lineHeight: 19,
    textAlign: 'center',
  },
});
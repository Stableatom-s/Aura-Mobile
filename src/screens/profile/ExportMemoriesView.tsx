import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  Share,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Download, Check } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';
import { apiService } from '@/services/apiService';

const MOOD_LOGS_KEY = '@aura_mood_logs';

const FORMATS = [
  { id: 'json', title: 'JSON', sub: 'Raw data' },
  { id: 'csv', title: 'CSV', sub: 'Spreadsheet' },
  { id: 'txt', title: 'TXT', sub: 'Plain text' },
];

const DATE_RANGES = [
  { id: 'Last 7 days', days: 7 },
  { id: 'Last 30 days', days: 30 },
  { id: 'Last 3 months', days: 90 },
  { id: 'All time', days: null },
] as const;

const INCLUDES_LIST = [
  'Journal entries',
  'Mood history',
  'Profile summary',
];

function isWithinRange(isoDate: string | undefined, maxDays: number | null): boolean {
  if (maxDays === null) return true;
  if (!isoDate) return true;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return true;
  const cutoff = Date.now() - maxDays * 24 * 60 * 60 * 1000;
  return ts >= cutoff;
}

export function ExportMemoriesView({ onBack }: { onBack: () => void }) {
  const [selectedFormat, setSelectedFormat] = useState('json');
  const [selectedRange, setSelectedRange] = useState<string>('All time');
  const [exporting, setExporting] = useState(false);
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const handleExport = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const [profile, localJournals, rawMoodLogs] = await Promise.all([
        StorageService.getProfile(),
        StorageService.getJournals(),
        AsyncStorage.getItem(MOOD_LOGS_KEY),
      ]);

      let mergedJournals = Array.isArray(localJournals) ? [...localJournals] : [];

      try {
        const res = await apiService.getJournalEntries();
        const cloudList = res?.entries || res?.journals || res?.data || [];
        if (Array.isArray(cloudList) && cloudList.length > 0) {
          mergedJournals = cloudList.map((entry: any) => ({
            id: String(entry._id || entry.id),
            date: entry.createdAt || entry.date || '',
            mood: entry.emotion || entry.mood || 'Calm',
            title: `${entry.emotion || 'Reflection'} Entry`,
            preview: entry.reflectionText || entry.preview || '',
            words: String(entry.reflectionText || entry.preview || '')
              .split(/\s+/)
              .filter(Boolean).length,
          }));
        }
      } catch {
        // Use local journals when offline
      }

      const rangeConfig = DATE_RANGES.find((r) => r.id === selectedRange);
      const maxDays = rangeConfig?.days ?? null;

      const filteredJournals = mergedJournals.filter((j) =>
        isWithinRange(j.createdAt || j.date, maxDays)
      );

      const parsedMoodLogs = rawMoodLogs ? JSON.parse(rawMoodLogs) : [];
      const filteredMoodLogs = Array.isArray(parsedMoodLogs)
        ? parsedMoodLogs.filter((m: any) => isWithinRange(m.timestamp, maxDays))
        : [];

      let payload = '';

      if (selectedFormat === 'csv') {
        const header = 'type,date,mood,title,words,content';
        const journalRows = filteredJournals.map((j) =>
          [
            '"journal"',
            `"${String(j.date || '').replace(/"/g, '""')}"`,
            `"${String(j.mood || '').replace(/"/g, '""')}"`,
            `"${String(j.title || '').replace(/"/g, '""')}"`,
            Number(j.words || 0),
            `"${String(j.preview || '').replace(/"/g, '""')}"`,
          ].join(',')
        );
        const moodRows = filteredMoodLogs.map((m: any) =>
          [
            '"mood_checkin"',
            `"${String(m.timestamp || '').replace(/"/g, '""')}"`,
            `"${String(m.emotion || '').replace(/"/g, '""')}"`,
            `"Mood Score: ${m.score ?? ''}"`,
            0,
            '""',
          ].join(',')
        );
        payload = [header, ...journalRows, ...moodRows].join('\n');
      } else if (selectedFormat === 'txt') {
        const journalText = filteredJournals
          .map(
            (j) =>
              `[${j.date}] (${j.mood || 'Calm'}) ${j.title}\n${j.preview || ''}`
          )
          .join('\n\n---\n\n');
        const moodText = filteredMoodLogs
          .map((m: any) => `• ${m.timestamp}: ${m.emotion} (${m.score}/10)`)
          .join('\n');

        payload = [
          `AURA MEMORIES EXPORT (${selectedRange})`,
          `User: ${profile?.name || 'Member'} | Streak: ${profile?.streak ?? 0} days`,
          `\n=== JOURNAL ENTRIES (${filteredJournals.length}) ===\n${journalText || 'None in range.'}`,
          `\n=== MOOD CHECK-INS (${filteredMoodLogs.length}) ===\n${moodText || 'None in range.'}`,
        ].join('\n');
      } else {
        payload = JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            range: selectedRange,
            profile: {
              name: profile?.name || '',
              email: profile?.email || '',
              streak: profile?.streak ?? 0,
            },
            journals: filteredJournals,
            moodHistory: filteredMoodLogs,
          },
          null,
          2
        );
      }

      await Share.share({
        title: `Aura Memories (${selectedRange})`,
        message: payload,
      });
    } catch {
      Alert.alert(
        t('Export Failed') || 'Export Failed',
        t('Unable to prepare your export right now.') || 'Unable to prepare your export right now.'
      );
    } finally {
      setExporting(false);
    }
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
          {t('Export Memories') || 'Export Memories'}
        </Text>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t('FORMAT') || 'FORMAT'}
        </Text>
        <View style={styles.formatRow}>
          {FORMATS.map((fmt) => {
            const isSelected = selectedFormat === fmt.id;
            return (
              <TouchableOpacity
                key={fmt.id}
                style={[
                  styles.formatCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  isSelected && {
                    borderColor: accentColor,
                    backgroundColor: `${accentColor}1A`,
                  },
                ]}
                onPress={() => setSelectedFormat(fmt.id)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.formatTitle,
                    { fontSize: fonts.subheading, color: isSelected ? accentColor : colors.textPrimary },
                  ]}
                >
                  {fmt.title}
                </Text>
                <Text style={[styles.formatSub, { fontSize: fonts.caption, color: colors.textMuted }]}>
                  {t(fmt.sub) || fmt.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t('DATE RANGE') || 'DATE RANGE'}
        </Text>
        <View style={[styles.rangeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {DATE_RANGES.map((range, idx) => {
            const isSelected = selectedRange === range.id;
            const isLast = idx === DATE_RANGES.length - 1;
            return (
              <TouchableOpacity
                key={range.id}
                style={[
                  styles.rangeRow,
                  isSelected && { backgroundColor: `${accentColor}14` },
                  !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border },
                ]}
                onPress={() => setSelectedRange(range.id)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.rangeText,
                    {
                      fontSize: fonts.body,
                      color: isSelected ? colors.textPrimary : colors.textSecondary,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}
                >
                  {t(range.id) || range.id}
                </Text>
                {isSelected && <Check size={16} color={accentColor} />}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.includesCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.includesHeading, { fontSize: fonts.caption, color: colors.textMuted }]}>
            {t('Includes') || 'Includes'}
          </Text>
          {INCLUDES_LIST.map((item, i) => (
            <View key={i} style={styles.includeItem}>
              <Check size={14} color="#10B981" />
              <Text style={[styles.includeText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t(item) || item}
              </Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleExport}
          disabled={exporting}
          style={[
            styles.ctaButton,
            { backgroundColor: accentColor, shadowColor: accentColor },
            exporting && { opacity: 0.65 },
          ]}
        >
          <Download size={18} color="#FFFFFF" />
          <Text style={[styles.ctaText, { fontSize: fonts.body }]}>
            {exporting ? t('Preparing...') || 'Preparing...' : t('Export Now') || 'Export Now'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: { flex: 1 },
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
  navTitle: { fontWeight: '800' },
  scrollArea: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },
  sectionHeader: {
    letterSpacing: 1.5,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 10,
  },
  formatRow: { flexDirection: 'row', gap: 10 },
  formatCard: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: 'center',
    borderWidth: 1,
    gap: 4,
  },
  formatTitle: { fontWeight: '700' },
  formatSub: { fontWeight: '500' },
  rangeCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  rangeText: {},
  includesCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    marginTop: 18,
    gap: 10,
  },
  includesHeading: { fontWeight: '700', marginBottom: 2, letterSpacing: 1 },
  includeItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  includeText: {},
  ctaButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
    paddingVertical: 16,
    marginTop: 24,
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700' },
});
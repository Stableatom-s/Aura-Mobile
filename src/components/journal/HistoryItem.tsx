import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { JournalRecord } from '@/types';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface HistoryItemProps {
  entry: JournalRecord;
}

export function HistoryItem({ entry }: HistoryItemProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  return (
    <View
      style={[
        styles.historyJournalCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text
          style={[
            styles.historyDateText,
            { color: accentColor || '#818CF8', fontSize: fonts.caption },
          ]}
        >
          {entry.date}
        </Text>
        <Text
          style={[
            styles.historyWordCount,
            { color: colors.textMuted, fontSize: fonts.caption },
          ]}
        >
          {entry.words} {t('words') || 'words'}
        </Text>
      </View>
      <Text
        style={[
          styles.historyCardTitle,
          { color: colors.textPrimary, fontSize: fonts.body + 2 },
        ]}
      >
        {entry.title}
      </Text>
      <Text
        style={[
          styles.historyCardPreview,
          { color: colors.textSecondary, fontSize: fonts.caption + 2 },
        ]}
        numberOfLines={2}
      >
        {entry.preview}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  historyJournalCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  historyDateText: {
    fontWeight: '600',
  },
  historyWordCount: {},
  historyCardTitle: {
    fontWeight: '700',
    marginBottom: 4,
  },
  historyCardPreview: {
    lineHeight: 18,
  },
});

import React from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface QuickChipsProps {
  chips?: string[];
  onSelectChip: (text: string) => void;
}

const DEFAULT_CHIPS = [
  "I'm feeling stressed",
  'Celebrate with me',
  'I need advice',
];

export function QuickChips({ chips = DEFAULT_CHIPS, onSelectChip }: QuickChipsProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  if (!chips.length) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {chips.map((chip) => {
          const label = t(chip) || chip;
          return (
            <TouchableOpacity
              key={chip}
              style={[
                styles.chipButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: accentColor,
                },
              ]}
              onPress={() => onSelectChip(label)}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipButtonText, { color: colors.textPrimary, fontSize: fonts.caption }]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  scrollContent: {
    gap: 8,
  },
  chipButton: {
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  chipButtonText: {
    fontWeight: '500',
  },
});

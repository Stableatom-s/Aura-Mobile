import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, useWindowDimensions } from 'react-native';
import { EMOTIONS } from '@/constants/emotions';
import { EmotionItem } from '@/types';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface EmotionGridProps {
  selectedEmotion: string | null;
  onSelectEmotion: (emotionLabel: string) => void;
}

export function EmotionGrid({ selectedEmotion, onSelectEmotion }: EmotionGridProps) {
  const { width } = useWindowDimensions();
  const { colors, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const cardWidth = (width - 64) / 4;

  return (
    <View style={styles.gridContainer}>
      {EMOTIONS.map((item: EmotionItem) => {
        const active = selectedEmotion === item.label;
        return (
          <TouchableOpacity
            key={item.label}
            onPress={() => onSelectEmotion(item.label)}
            style={[
              styles.emotionCard,
              {
                width: cardWidth,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              active && {
                borderColor: accentColor,
                borderWidth: 1.5,
              },
            ]}
            activeOpacity={0.75}
          >
            <Text style={{ fontSize: 24 }}>{item.emoji}</Text>
            <Text
              style={[
                styles.emotionLabel,
                { color: active ? accentColor : colors.textMuted },
                active && { fontWeight: '700' },
              ]}
            >
              {t(item.label) || item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 10,
  },
  emotionCard: {
    aspectRatio: 1,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  emotionLabel: {
    fontSize: 10,
    marginTop: 4,
  },
});

import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mic, MicOff, X } from 'lucide-react-native';
import { GlowingOrb } from '@/components/common/GlowingOrb';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface VoiceModalViewProps {
  onClose: () => void;
}

export function VoiceModalView({ onClose }: VoiceModalViewProps) {
  const [isListening, setIsListening] = useState(true);
  const insets = useSafeAreaInsets();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  return (
    <View
      style={[
        styles.overlay,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top + 12, Platform.OS === 'ios' ? 60 : 44),
          paddingBottom: Math.max(insets.bottom + 16, Platform.OS === 'ios' ? 44 : 32),
        },
      ]}
    >
      <TouchableOpacity
        style={[
          styles.closeBtn,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
        onPress={onClose}
        activeOpacity={0.7}
      >
        <X size={20} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.orbArea}>
        <GlowingOrb size={140} />
        <Text
          style={[
            styles.statusText,
            { fontSize: fonts.subheading, color: colors.textSecondary },
          ]}
        >
          {isListening
            ? t('Listening to your voice...') || 'Listening to your voice...'
            : t('Aura is speaking...') || 'Aura is speaking...'}
        </Text>
      </View>

      <View style={styles.bottomControls}>
        <TouchableOpacity
          style={[
            styles.micBtn,
            isListening
              ? { backgroundColor: accentColor, shadowColor: accentColor }
              : styles.micBtnMuted,
          ]}
          onPress={() => setIsListening(!isListening)}
          activeOpacity={0.85}
        >
          {isListening ? (
            <Mic size={26} color="#FFFFFF" />
          ) : (
            <MicOff size={26} color="#EF4444" />
          )}
        </TouchableOpacity>

        <Text
          style={[
            styles.caption,
            { fontSize: fonts.caption, color: colors.textMuted },
          ]}
        >
          {isListening
            ? t('Tap microphone to pause') || 'Tap microphone to pause'
            : t('Tap microphone to resume') || 'Tap microphone to resume'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  orbArea: {
    alignItems: 'center',
    gap: 24,
  },
  statusText: {
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomControls: {
    alignItems: 'center',
    gap: 12,
  },
  micBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 15,
    elevation: 8,
  },
  micBtnMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  caption: {
    textAlign: 'center',
  },
});
import React from 'react';
import { StyleSheet, View, TextInput, TouchableOpacity } from 'react-native';
import { Send, Smile, Mic } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface ChatInputBarProps {
  input: string;
  onChangeInput: (text: string) => void;
  onSend: () => void;
  onEmojiPress?: () => void;
  onMicPress?: () => void;
}

export function ChatInputBar({
  input,
  onChangeInput,
  onSend,
  onEmojiPress,
  onMicPress,
}: ChatInputBarProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  return (
    <View
      style={[
        styles.chatInputBar,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <TextInput
        value={input}
        onChangeText={onChangeInput}
        placeholder={t("What's on your mind?") || "What's on your mind?"}
        placeholderTextColor={colors.textMuted}
        style={[styles.chatTextInput, { color: colors.textPrimary, fontSize: fonts.body }]}
      />
      {onEmojiPress && (
        <TouchableOpacity style={styles.chatActionIcon} onPress={onEmojiPress} activeOpacity={0.75}>
          <Smile size={20} color={colors.textMuted} />
        </TouchableOpacity>
      )}
      {onMicPress && (
        <TouchableOpacity style={styles.chatActionIcon} onPress={onMicPress} activeOpacity={0.75}>
          <Mic size={20} color={colors.textMuted} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[styles.sendSquareBtn, { backgroundColor: accentColor }]}
        onPress={onSend}
        activeOpacity={0.8}
      >
        <Send size={16} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  chatTextInput: {
    flex: 1,
    paddingVertical: 6,
  },
  chatActionIcon: {
    padding: 4,
  },
  sendSquareBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

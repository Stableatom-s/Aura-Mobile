import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { apiService } from '@/services/apiService';
import { DEFAULT_PROFILE } from '@/services/storage';

const CHAT_HISTORY_KEY = '@aura_chat_messages';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
}

interface ChatViewProps {
  userMood?: string | null;
  credits?: number;
  onCreditsChange?: (credits: number) => void;
  onOpenTopUp?: () => void;
}

function buildWelcomeMessage(userMood?: string | null): Message {
  return {
    id: 'welcome-1',
    sender: 'ai',
    text: `Hi there. I'm Aura. ${
      userMood ? `I see you're feeling ${userMood.toLowerCase()} today. ` : ''
    }What's on your mind?`,
  };
}

export function ChatView({
  userMood,
  credits = DEFAULT_PROFILE.credits ?? 0,
  onCreditsChange,
  onOpenTopUp,
}: ChatViewProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [messages, setMessages] = useState<Message[]>([buildWelcomeMessage(userMood)]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [localCredits, setLocalCredits] = useState<number>(credits);
  const [outOfCredits, setOutOfCredits] = useState<boolean>(credits <= 0);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    AsyncStorage.getItem(CHAT_HISTORY_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-1') {
        return [buildWelcomeMessage(userMood)];
      }
      return prev;
    });
  }, [userMood]);

  useEffect(() => {
    setLocalCredits(credits);
    setOutOfCredits(credits <= 0);
  }, [credits]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const persistMessages = (next: Message[]) => {
    setMessages(next);
    AsyncStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(next.slice(-60))).catch(() => {});
  };

  const syncCredits = (nextCredits: number) => {
    setLocalCredits(nextCredits);
    setOutOfCredits(nextCredits <= 0);
    onCreditsChange?.(nextCredits);
  };

  const handleClearChat = () => {
    if (isStreaming) return;
    Alert.alert(
      t('New Conversation') || 'New Conversation',
      t('Clear current chat history and start fresh?') ||
        'Clear current chat history and start fresh?',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Clear') || 'Clear',
          style: 'destructive',
          onPress: () => {
            const fresh = [buildWelcomeMessage(userMood)];
            persistMessages(fresh);
          },
        },
      ]
    );
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || isStreaming) return;

    if (localCredits <= 0) {
      setOutOfCredits(true);
      onOpenTopUp?.();
      return;
    }

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };

    const aiMsgId = `ai-${Date.now() + 1}`;
    const aiPlaceholder: Message = {
      id: aiMsgId,
      sender: 'ai',
      text: '',
    };

    const historySnapshot = messages
      .filter((m) => m.text.trim().length > 0)
      .slice(-10)
      .map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

    const initialBatch = [...messages, userMsg, aiPlaceholder];
    setMessages(initialBatch);
    setInputText('');
    setIsStreaming(true);

    let finalReply = '';

    try {
      await apiService.streamChatMessage(
        {
          message: trimmed,
          moodContext: userMood,
          conversationHistory: historySnapshot,
        },
        (chunkText) => {
          finalReply += chunkText;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === aiMsgId ? { ...msg, text: msg.text + chunkText } : msg
            )
          );
        },
        (creditsRemaining) => {
          syncCredits(creditsRemaining);
        }
      );

      const completed = initialBatch.map((msg) =>
        msg.id === aiMsgId ? { ...msg, text: finalReply } : msg
      );
      persistMessages(completed);
    } catch (error: any) {
      if (error?.code === 'INSUFFICIENT_CREDITS' || error?.status === 402) {
        syncCredits(0);
        const outMsg =
          t('You have used all your Aura credits. Top up your balance to continue our conversation.') ||
          'You have used all your Aura credits. Top up your balance to continue our conversation.';
        persistMessages(
          initialBatch.map((msg) => (msg.id === aiMsgId ? { ...msg, text: outMsg } : msg))
        );
      } else {
        const errText = `${t('Connection issue') || 'Connection issue'}: ${
          error?.message || t('Unable to reach Aura server.') || 'Unable to reach Aura server.'
        }`;
        persistMessages(
          initialBatch.map((msg) =>
            msg.id === aiMsgId ? { ...msg, text: msg.text || errText } : msg
          )
        );
      }
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.textPrimary, fontSize: fonts.subheading }]}>
            {t('Aura Companion') || 'Aura Companion'}
          </Text>
          {userMood && (
            <View style={[styles.moodPill, { backgroundColor: `${accentColor}20` }]}>
              <Text style={[styles.moodText, { color: accentColor, fontSize: Math.max(10, fonts.caption - 1) }]}>
                {userMood}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.headerRight}>
          {messages.length > 1 && (
            <TouchableOpacity
              onPress={handleClearChat}
              activeOpacity={0.75}
              style={[styles.resetBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name="refresh-outline" size={15} color={colors.textSecondary} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onOpenTopUp}
            style={[
              styles.creditBadge,
              {
                backgroundColor: localCredits <= 3 ? 'rgba(239, 68, 68, 0.14)' : `${accentColor}20`,
                borderColor: localCredits <= 3 ? 'rgba(239, 68, 68, 0.4)' : `${accentColor}44`,
              },
            ]}
          >
            <Ionicons
              name="flash"
              size={13}
              color={localCredits <= 3 ? '#EF4444' : accentColor}
            />
            <Text
              style={[
                styles.creditText,
                {
                  color: localCredits <= 3 ? '#EF4444' : accentColor,
                  fontSize: fonts.caption,
                },
              ]}
            >
              {localCredits} {t('credits') || 'credits'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isUser = item.sender === 'user';
            return (
              <View
                style={[
                  styles.bubble,
                  isUser
                    ? [styles.userBubble, { backgroundColor: accentColor }]
                    : [
                        styles.aiBubble,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ],
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    { fontSize: fonts.body, color: isUser ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  {item.text || (isStreaming ? '...' : '')}
                </Text>
              </View>
            );
          }}
        />

        {outOfCredits && (
          <View
            style={[
              styles.topUpBanner,
              { backgroundColor: colors.surface, borderColor: `${accentColor}55` },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.topUpTitle, { color: colors.textPrimary, fontSize: fonts.caption + 1 }]}>
                {t('Out of AI chat credits') || 'Out of AI chat credits'}
              </Text>
              <Text style={[styles.topUpSub, { color: colors.textSecondary, fontSize: Math.max(10, fonts.caption - 1) }]}>
                {t('Add credits with UPI or Card via Razorpay') || 'Add credits with UPI or Card via Razorpay'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onOpenTopUp}
              style={[styles.topUpBtn, { backgroundColor: accentColor }]}
            >
              <Text style={styles.topUpBtnText}>{t('Top Up') || 'Top Up'}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View
          style={[
            styles.inputBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: keyboardVisible ? 10 : 88,
            },
          ]}
        >
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder={
              outOfCredits
                ? t('Top up credits to continue...') || 'Top up credits to continue...'
                : t("Share what you're feeling...") || "Share what you're feeling..."
            }
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.textPrimary, fontSize: fonts.body }]}
            multiline
          />
          <TouchableOpacity
            onPress={handleSend}
            disabled={isStreaming || !inputText.trim()}
            style={[
              styles.sendBtn,
              {
                backgroundColor:
                  isStreaming || !inputText.trim() ? colors.border : accentColor,
              },
            ]}
          >
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontWeight: '800' },
  moodPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  moodText: { fontWeight: '700' },
  resetBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  creditText: { fontWeight: '800' },
  listContent: { padding: 18, paddingBottom: 24, gap: 12 },
  bubble: { maxWidth: '82%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20 },
  userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  aiBubble: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1 },
  messageText: { lineHeight: 21 },
  topUpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  topUpTitle: { fontWeight: '700' },
  topUpSub: { marginTop: 2 },
  topUpBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  topUpBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  input: { flex: 1, maxHeight: 100, paddingVertical: 8, paddingHorizontal: 12 },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
import React, { useState, useRef, useEffect, useCallback, type ComponentRef } from 'react';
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
  type KeyboardEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { apiService } from '@/services/apiService';
import { DEFAULT_PROFILE } from '@/services/storage';

const CHAT_HISTORY_KEY = '@aura_chat_messages';
const ONLINE_GREEN = '#2ED598';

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
  const insets = useSafeAreaInsets();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const [messages, setMessages] = useState<Message[]>([buildWelcomeMessage(userMood)]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [androidKeyboardOffset, setAndroidKeyboardOffset] = useState(0);
  const [localCredits, setLocalCredits] = useState<number>(credits);
  const [outOfCredits, setOutOfCredits] = useState<boolean>(credits <= 0);

  const flatListRef = useRef<FlatList>(null);
  const bodyRef = useRef<ComponentRef<typeof View>>(null);
  const keyboardScreenYRef = useRef<number | null>(null);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const syncAndroidKeyboardOffset = useCallback(() => {
    if (Platform.OS !== 'android') return;
    const screenY = keyboardScreenYRef.current;
    if (screenY === null || !bodyRef.current) return;

    bodyRef.current.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const latestScreenY = keyboardScreenYRef.current;
      if (latestScreenY === null) return;
      const overlap = Math.max(0, Math.round(y + h - latestScreenY));
      setAndroidKeyboardOffset(overlap);
    });
  }, []);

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
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e: KeyboardEvent) => {
      setKeyboardVisible(true);

      if (Platform.OS === 'android') {
        const screenY = e?.endCoordinates?.screenY;
        if (typeof screenY === 'number' && screenY > 0) {
          keyboardScreenYRef.current = screenY;
          syncAndroidKeyboardOffset();
          if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
          rafRef.current = requestAnimationFrame(() => {
            syncAndroidKeyboardOffset();
          });
        } else if (typeof e?.endCoordinates?.height === 'number' && e.endCoordinates.height > 0) {
          keyboardScreenYRef.current = null;
          setAndroidKeyboardOffset(Math.round(e.endCoordinates.height));
        }
      }

      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      keyboardScreenYRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setAndroidKeyboardOffset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [syncAndroidKeyboardOffset]);

  const persistMessages = (next: Message[]) => {
    setMessages(next);
    AsyncStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(next.slice(-60))).catch(() => {});
  };

  const syncCredits = (nextCredits: number) => {
    setLocalCredits(nextCredits);
    setOutOfCredits(nextCredits <= 0);
    onCreditsChange?.(nextCredits);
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

  const isLowCredits = localCredits <= 3;

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={styles.avatarContainer}>
            <LinearGradient
              colors={['#6C7CFF', '#9D6BFF', '#CA6CE6']}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={styles.avatarGradient}
            >
              <Ionicons name="sparkles-outline" size={21} color="#FFFFFF" />
            </LinearGradient>
            <View style={[styles.avatarOnlineDot, { borderColor: colors.background }]} />
          </View>

          <View style={styles.headerTextBlock}>
            <Text
              style={[
                styles.headerTitle,
                { color: colors.textPrimary, fontSize: Math.max(17, fonts.subheading) },
              ]}
              numberOfLines={1}
            >
              Aura
            </Text>
            <View style={styles.statusRow}>
              <View style={styles.statusDot} />
              <Text
                style={[styles.statusText, { fontSize: fonts.caption }]}
                numberOfLines={1}
              >
                {t('Always here for you') || 'Always here for you'}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onOpenTopUp}
          style={[
            styles.creditBadge,
            {
              backgroundColor: isLowCredits ? 'rgba(239, 68, 68, 0.14)' : colors.surface,
              borderColor: isLowCredits ? 'rgba(239, 68, 68, 0.4)' : colors.border,
            },
          ]}
        >
          <Ionicons
            name="flash"
            size={14}
            color={isLowCredits ? '#EF4444' : accentColor}
          />
          <Text
            style={[
              styles.creditText,
              {
                color: isLowCredits ? '#EF4444' : colors.textPrimary,
                fontSize: fonts.caption,
              },
            ]}
          >
            {localCredits} {t('credits') || 'credits'}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        enabled={Platform.OS === 'ios'}
        behavior="padding"
        keyboardVerticalOffset={insets.top}
      >
        <View
          ref={bodyRef}
          style={[
            styles.flex,
            Platform.OS === 'android' && androidKeyboardOffset > 0
              ? { paddingBottom: androidKeyboardOffset }
              : null,
          ]}
          onLayout={syncAndroidKeyboardOffset}
        >
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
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
                <Text
                  style={[
                    styles.topUpTitle,
                    { color: colors.textPrimary, fontSize: fonts.caption + 1 },
                  ]}
                >
                  {t('Out of AI chat credits') || 'Out of AI chat credits'}
                </Text>
                <Text
                  style={[
                    styles.topUpSub,
                    { color: colors.textSecondary, fontSize: Math.max(10, fonts.caption - 1) },
                  ]}
                >
                  {t('Add credits with UPI or Card via Razorpay') ||
                    'Add credits with UPI or Card via Razorpay'}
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
                paddingBottom: keyboardVisible ? 12 : Math.max(88, insets.bottom + 76),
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
        </View>
      </KeyboardAvoidingView>
    </View>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  avatarContainer: {
    width: 44,
    height: 44,
    position: 'relative',
  },
  avatarGradient: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: ONLINE_GREEN,
    borderWidth: 2.5,
  },
  headerTextBlock: {
    flexShrink: 1,
  },
  headerTitle: {
    fontWeight: '800',
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ONLINE_GREEN,
  },
  statusText: {
    color: ONLINE_GREEN,
    fontWeight: '500',
  },
  creditBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    flexShrink: 0,
  },
  creditText: {
    fontWeight: '700',
  },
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
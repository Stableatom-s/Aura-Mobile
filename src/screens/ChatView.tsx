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
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/context/ThemeContext';
import { apiService } from '@/services/apiService';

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

export function ChatView({
  userMood,
  credits = 20,
  onCreditsChange,
  onOpenTopUp,
}: ChatViewProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome-1',
      sender: 'ai',
      text: `Hi there. I'm Aura. ${
        userMood ? `I see you're feeling ${userMood.toLowerCase()} today. ` : ''
      }What's on your mind?`,
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [localCredits, setLocalCredits] = useState<number>(credits);
  const [outOfCredits, setOutOfCredits] = useState<boolean>(credits <= 0);
  const flatListRef = useRef<FlatList>(null);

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

    setMessages((prev) => [...prev, userMsg, aiPlaceholder]);
    setInputText('');
    setIsStreaming(true);

    try {
      await apiService.streamChatMessage(
        {
          message: trimmed,
          moodContext: userMood,
          conversationHistory: historySnapshot,
        },
        (chunkText) => {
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
    } catch (error: any) {
      if (error?.code === 'INSUFFICIENT_CREDITS' || error?.status === 402) {
        syncCredits(0);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: 'You have used all your Aura credits. Top up your balance to continue our conversation.',
                }
              : msg
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text:
                    msg.text ||
                    `Connection issue: ${error.message || 'Unable to reach Aura server.'}`,
                }
              : msg
          )
        );
      }
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.textPrimary, fontSize: fonts.subheading }]}>
            Aura Companion
          </Text>
          {userMood && (
            <View style={[styles.moodPill, { backgroundColor: `${accentColor}20` }]}>
              <Text style={[styles.moodText, { color: accentColor, fontSize: fonts.caption - 1 }]}>
                {userMood}
              </Text>
            </View>
          )}
        </View>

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
            {localCredits} credits
          </Text>
        </TouchableOpacity>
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
                Out of AI chat credits
              </Text>
              <Text style={[styles.topUpSub, { color: colors.textSecondary, fontSize: fonts.caption - 1 }]}>
                Add credits with UPI or Card via Razorpay
              </Text>
            </View>
            <TouchableOpacity
              onPress={onOpenTopUp}
              style={[styles.topUpBtn, { backgroundColor: accentColor }]}
            >
              <Text style={styles.topUpBtnText}>Top Up</Text>
            </TouchableOpacity>
          </View>
        )}

        <View
          style={[
            styles.inputBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: keyboardVisible ? 12 : 95,
            },
          ]}
        >
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder={outOfCredits ? 'Top up credits to continue...' : "Share what you're feeling..."}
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
  headerTitle: { fontWeight: '800' },
  moodPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  moodText: { fontWeight: '700' },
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
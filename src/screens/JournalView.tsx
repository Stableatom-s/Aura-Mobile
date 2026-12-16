import React, { useState, useEffect, useMemo } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { apiService } from "@/services/apiService";
import { StorageService } from "@/services/storage";
import { useAppTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";

interface JournalViewProps {
  journals?: any[];
  initialMood?: string | null;
  onRefreshJournals?: () => Promise<void> | void;
}

interface MoodOption {
  id: string;
  label: string;
  emoji: string;
}

const MOOD_OPTIONS: MoodOption[] = [
  { id: "Happy", label: "Happy", emoji: "😊" },
  { id: "Sad", label: "Sad", emoji: "😔" },
  { id: "Angry", label: "Angry", emoji: "😡" },
  { id: "Calm", label: "Calm", emoji: "😌" },
  { id: "Anxious", label: "Anxious", emoji: "😰" },
  { id: "Grateful", label: "Grateful", emoji: "❤️" },
];

const PROMPT_FIELDS = [
  {
    key: "smile",
    emoji: "😊",
    title: "What made you smile today?",
    placeholder: "Write something...",
  },
  {
    key: "challenge",
    emoji: "💪",
    title: "What challenged you today?",
    placeholder: "Write something...",
  },
  {
    key: "grateful",
    emoji: "🙏",
    title: "What are you grateful for?",
    placeholder: "Write something...",
  },
  {
    key: "achievement",
    emoji: "🎯",
    title: "Today's achievement",
    placeholder: "Write something...",
  },
] as const;

type PromptKey = (typeof PROMPT_FIELDS)[number]["key"];

function formatHeaderDate(date = new Date()): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatEntryDate(iso?: string): string {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function JournalView({
  journals = [],
  initialMood,
  onRefreshJournals,
}: JournalViewProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<"today" | "history">("today");
  const [selectedMood, setSelectedMood] = useState<string>(initialMood || "Calm");
  const [answers, setAnswers] = useState<Record<PromptKey, string>>({
    smile: "",
    challenge: "",
    grateful: "",
    achievement: "",
  });
  const [freeWrite, setFreeWrite] = useState<string>("");

  const [aiReflection, setAiReflection] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<boolean>(false);

  const [cloudEntries, setCloudEntries] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  const headerDate = useMemo(() => formatHeaderDate(), []);

  useEffect(() => {
    if (initialMood && MOOD_OPTIONS.some((m) => m.id === initialMood)) {
      setSelectedMood(initialMood);
      return;
    }
    StorageService.getSelectedEmotion()
      .then((savedMood) => {
        if (savedMood && MOOD_OPTIONS.some((m) => m.id === savedMood)) {
          setSelectedMood(savedMood);
        }
      })
      .catch(() => {});
  }, [initialMood]);

  const fetchCloudJournals = async () => {
    setLoadingHistory(true);
    try {
      const res = await apiService.getJournalEntries();
      const list = res?.entries || res?.journals || res?.data || [];
      if (Array.isArray(list)) {
        setCloudEntries(list);
      }
    } catch {
      // Fall back to local journals prop when offline
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchCloudJournals();
  }, []);

  const handleAnswerChange = (key: PromptKey, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    if (savedBanner) setSavedBanner(false);
  };

  const hasAnyContent =
    Boolean(answers.smile.trim()) ||
    Boolean(answers.challenge.trim()) ||
    Boolean(answers.grateful.trim()) ||
    Boolean(answers.achievement.trim()) ||
    Boolean(freeWrite.trim());

  const buildReflectionPayloadText = () => {
    const sections: string[] = [];
    if (answers.smile.trim()) {
      sections.push(`😊 What made me smile: ${answers.smile.trim()}`);
    }
    if (answers.challenge.trim()) {
      sections.push(`💪 What challenged me: ${answers.challenge.trim()}`);
    }
    if (answers.grateful.trim()) {
      sections.push(`🙏 Grateful for: ${answers.grateful.trim()}`);
    }
    if (answers.achievement.trim()) {
      sections.push(`🎯 Today's achievement: ${answers.achievement.trim()}`);
    }
    if (freeWrite.trim()) {
      sections.push(`✏️ Free write: ${freeWrite.trim()}`);
    }
    return sections.join("\n\n");
  };

  const handleGenerateReflection = async () => {
    if (!hasAnyContent) {
      Alert.alert(
        t("Add a reflection first") || "Add a reflection first",
        t("Write in at least one prompt or the free write box before generating your AI reflection.") ||
          "Write in at least one prompt or the free write box before generating your AI reflection."
      );
      return;
    }

    if (isGenerating) return;

    setIsGenerating(true);
    setAiReflection("");
    setSavedBanner(false);

    const compiledText = buildReflectionPayloadText();
    let streamedInsight = "";

    try {
      await apiService.streamChatMessage(
        {
          moodContext: selectedMood,
          message: `Here is my daily journal entry for today (Mood: ${selectedMood}):\n\n${compiledText}\n\nPlease offer a warm, supportive 2-3 sentence emotional reflection on my day and one gentle encouraging takeaway.`,
        },
        (chunk) => {
          streamedInsight += chunk;
          setAiReflection(streamedInsight);
        }
      );
    } catch {
      streamedInsight = `Taking time to check in with your ${selectedMood.toLowerCase()} mood shows meaningful self-awareness. Hold onto the small wins you noted today and give yourself grace through the challenges.`;
      setAiReflection(streamedInsight);
    }

    const fullSavedText = streamedInsight
      ? `${compiledText}\n\n✨ Aura Reflection:\n${streamedInsight}`
      : compiledText;

    const nowIso = new Date().toISOString();
    const localRecord = {
      id: `local-${Date.now()}`,
      date: nowIso,
      createdAt: nowIso,
      mood: selectedMood,
      title: `${selectedMood} Reflection`,
      preview: fullSavedText,
      words: fullSavedText.split(/\s+/).filter(Boolean).length,
      tags: [selectedMood.toLowerCase(), "daily-journal"],
    };

    await StorageService.saveJournal(localRecord);

    try {
      await apiService.createJournalEntry({
        emotion: selectedMood,
        reflectionText: fullSavedText,
        tags: [selectedMood.toLowerCase(), "daily-journal"],
      });

      setSavedBanner(true);
      setAnswers({ smile: "", challenge: "", grateful: "", achievement: "" });
      setFreeWrite("");
      await fetchCloudJournals();
      await onRefreshJournals?.();
    } catch (err: any) {
      setSavedBanner(true);
      await onRefreshJournals?.();
      Alert.alert(
        t("Saved locally") || "Saved locally",
        err?.message || t("Could not sync journal to cloud.") || "Could not sync journal to cloud."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteEntry = (entryId: string) => {
    Alert.alert(
      t("Delete entry") || "Delete entry",
      t("Remove this journal entry from your history?") || "Remove this journal entry from your history?",
      [
        { text: t("Cancel") || "Cancel", style: "cancel" },
        {
          text: t("Delete") || "Delete",
          style: "destructive",
          onPress: async () => {
            await StorageService.deleteJournal(entryId);
            setCloudEntries((prev) =>
              prev.filter((item) => String(item._id || item.id) !== entryId)
            );
            try {
              if (!entryId.startsWith("local-")) {
                await apiService.deleteJournalEntry(entryId);
              }
            } catch {
              // Already removed locally
            }
            await onRefreshJournals?.();
          },
        },
      ]
    );
  };

  const mergedHistory = useMemo(() => {
    const source = cloudEntries.length > 0 ? cloudEntries : journals;
    return [...source].sort((a, b) => {
      const tA = new Date(a.createdAt || a.date || 0).getTime();
      const tB = new Date(b.createdAt || b.date || 0).getTime();
      return tB - tA;
    });
  }, [cloudEntries, journals]);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View
        style={[styles.topGlow, { backgroundColor: `${accentColor}24` }]}
        pointerEvents="none"
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.dateSubtitle, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {headerDate}
        </Text>
        <Text style={[styles.pageTitle, { fontSize: fonts.header, color: colors.textPrimary }]}>
          {t("Daily Journal") || "Daily Journal"}
        </Text>

        <View
          style={[
            styles.tabContainer,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setActiveTab("today")}
            style={[
              styles.tabPill,
              activeTab === "today" && { backgroundColor: accentColor },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { fontSize: fonts.body, color: activeTab === "today" ? "#FFFFFF" : colors.textSecondary },
                activeTab === "today" && { fontWeight: "700" },
              ]}
            >
              {t("Today") || "Today"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              setActiveTab("history");
              fetchCloudJournals();
            }}
            style={[
              styles.tabPill,
              activeTab === "history" && { backgroundColor: accentColor },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { fontSize: fonts.body, color: activeTab === "history" ? "#FFFFFF" : colors.textSecondary },
                activeTab === "history" && { fontWeight: "700" },
              ]}
            >
              {t("History") || "History"}
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === "today" ? (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardLabel, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                {t("How's your mood?") || "How's your mood?"}
              </Text>
              <View style={styles.moodRow}>
                {MOOD_OPTIONS.map((item) => {
                  const isSelected = selectedMood === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.8}
                      onPress={() => {
                        setSelectedMood(item.id);
                        StorageService.saveSelectedEmotion(item.id);
                        apiService.logActivity("mood", `Journal mood: ${item.id}`, {
                          mood: item.id,
                        });
                      }}
                      style={[
                        styles.moodButton,
                        { backgroundColor: colors.background, borderColor: colors.border },
                        isSelected && { borderColor: accentColor, backgroundColor: `${accentColor}1A` },
                      ]}
                    >
                      <Text style={styles.moodEmoji}>{item.emoji}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {PROMPT_FIELDS.map((field) => (
              <View
                key={field.key}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={styles.promptHeader}>
                  <Text style={styles.promptEmoji}>{field.emoji}</Text>
                  <Text style={[styles.promptTitle, { fontSize: fonts.caption + 1, color: colors.textSecondary }]}>
                    {t(field.title) || field.title}
                  </Text>
                </View>
                <TextInput
                  value={answers[field.key]}
                  onChangeText={(val) => handleAnswerChange(field.key, val)}
                  placeholder={t(field.placeholder) || field.placeholder}
                  placeholderTextColor={colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.promptInput, { fontSize: fonts.body, color: colors.textPrimary }]}
                />
              </View>
            ))}

            <View
              style={[
                styles.card,
                styles.freeWriteCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.promptHeader}>
                <Ionicons name="pencil-outline" size={15} color={colors.textMuted} />
                <Text style={[styles.promptTitle, { fontSize: fonts.caption + 1, color: colors.textSecondary }]}>
                  {t("Free write") || "Free write"}
                </Text>
              </View>
              <TextInput
                value={freeWrite}
                onChangeText={(val) => {
                  setFreeWrite(val);
                  if (savedBanner) setSavedBanner(false);
                }}
                placeholder={
                  t("Write freely about your day — no structure needed...") ||
                  "Write freely about your day — no structure needed..."
                }
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
                style={[styles.freeWriteInput, { fontSize: fonts.body, color: colors.textPrimary }]}
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handleGenerateReflection}
              disabled={isGenerating}
              style={[
                styles.generateButton,
                {
                  backgroundColor: hasAnyContent ? accentColor : `${accentColor}66`,
                  borderColor: accentColor,
                },
                isGenerating && styles.generateButtonDisabled,
              ]}
            >
              {isGenerating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="sparkles-outline" size={18} color="#FFFFFF" />
              )}
              <Text style={[styles.generateButtonText, { fontSize: fonts.body }]}>
                {isGenerating
                  ? t("Generating AI Reflection...") || "Generating AI Reflection..."
                  : t("Generate AI Reflection") || "Generate AI Reflection"}
              </Text>
            </TouchableOpacity>

            {aiReflection ? (
              <View
                style={[
                  styles.reflectionCard,
                  { backgroundColor: colors.surface, borderColor: `${accentColor}66` },
                ]}
              >
                <View style={styles.reflectionHeader}>
                  <View style={styles.reflectionTitleRow}>
                    <Ionicons name="sparkles" size={15} color={accentColor} />
                    <Text style={[styles.reflectionTitle, { fontSize: fonts.caption + 1, color: accentColor }]}>
                      {t("Aura AI Reflection") || "Aura AI Reflection"}
                    </Text>
                  </View>
                  {savedBanner && (
                    <View style={styles.savedBadge}>
                      <Ionicons name="checkmark-circle" size={13} color="#34D399" />
                      <Text style={styles.savedBadgeText}>{t("Saved") || "Saved"}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.reflectionBody, { fontSize: fonts.body, color: colors.textPrimary }]}>
                  {aiReflection}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.historyList}>
            {loadingHistory && mergedHistory.length === 0 ? (
              <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ActivityIndicator size="small" color={accentColor} />
                <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                  {t("Loading your journal entries...") || "Loading your journal entries..."}
                </Text>
              </View>
            ) : mergedHistory.length === 0 ? (
              <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Ionicons name="book-outline" size={32} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                  {t("No journal entries yet") || "No journal entries yet"}
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                  {t("Switch to Today to log your mood and generate your first AI reflection.") ||
                    "Switch to Today to log your mood and generate your first AI reflection."}
                </Text>
              </View>
            ) : (
              mergedHistory.map((entry, idx) => {
                const entryId = String(entry._id || entry.id || idx);
                const emotion = entry.emotion || entry.mood || "Calm";
                const moodObj = MOOD_OPTIONS.find(
                  (m) => m.id.toLowerCase() === String(emotion).toLowerCase()
                );
                const body =
                  entry.reflectionText || entry.preview || entry.content || entry.text || "";

                return (
                  <View
                    key={entryId}
                    style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <View style={styles.historyCardHeader}>
                      <View style={[styles.historyMoodBadge, { backgroundColor: colors.background }]}>
                        <Text style={styles.historyMoodEmoji}>{moodObj?.emoji || "✨"}</Text>
                        <Text style={[styles.historyMoodLabel, { color: colors.textPrimary }]}>
                          {t(emotion) || emotion}
                        </Text>
                      </View>

                      <View style={styles.historyRightRow}>
                        <Text style={[styles.historyDate, { color: colors.textMuted }]}>
                          {formatEntryDate(entry.createdAt || entry.date)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleDeleteEntry(entryId)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="trash-outline" size={15} color={colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text style={[styles.historyBody, { fontSize: fonts.body, color: colors.textSecondary }]}>
                      {body}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default JournalView;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topGlow: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 110,
  },
  dateSubtitle: {
    fontWeight: "500",
    marginBottom: 4,
  },
  pageTitle: {
    fontWeight: "800",
    letterSpacing: -0.4,
    marginBottom: 18,
  },
  tabContainer: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    marginBottom: 18,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  tabText: {
    fontWeight: "600",
  },
  card: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
  },
  cardLabel: {
    fontWeight: "600",
    marginBottom: 14,
  },
  moodRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  moodButton: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  moodEmoji: {
    fontSize: 22,
  },
  promptHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  promptEmoji: {
    fontSize: 15,
  },
  promptTitle: {
    fontWeight: "600",
  },
  promptInput: {
    minHeight: 38,
    padding: 0,
    lineHeight: 20,
  },
  freeWriteCard: {
    minHeight: 165,
  },
  freeWriteInput: {
    minHeight: 115,
    padding: 0,
    lineHeight: 21,
  },
  generateButton: {
    marginTop: 6,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderWidth: 1,
  },
  generateButtonDisabled: {
    opacity: 0.7,
  },
  generateButtonText: {
    fontWeight: "700",
    color: "#FFFFFF",
  },
  reflectionCard: {
    marginTop: 16,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
  },
  reflectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  reflectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reflectionTitle: {
    fontWeight: "700",
  },
  savedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(52, 211, 153, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  savedBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#34D399",
  },
  reflectionBody: {
    lineHeight: 21,
  },
  historyList: {
    paddingTop: 2,
  },
  historyCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  historyMoodBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  historyMoodEmoji: {
    fontSize: 14,
  },
  historyMoodLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
  historyRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  historyDate: {
    fontSize: 11.5,
  },
  historyBody: {
    lineHeight: 20,
  },
  emptyState: {
    borderRadius: 18,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
});
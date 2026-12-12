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

interface JournalViewProps {
  journals?: any[];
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

export function JournalView({ journals = [], onRefreshJournals }: JournalViewProps) {
  const [activeTab, setActiveTab] = useState<"today" | "history">("today");
  const [selectedMood, setSelectedMood] = useState<string>("Happy");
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
        "Add a reflection first",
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
      // 1. Stream personalized AI reflection from Gemini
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
      // Fallback reflection if offline or rate-limited
      streamedInsight = `Taking time to check in with your ${selectedMood.toLowerCase()} mood shows meaningful self-awareness. Hold onto the small wins you noted today and give yourself grace through the challenges.`;
      setAiReflection(streamedInsight);
    }

    // 2. Save entry to MongoDB (/api/journal) & trigger live telemetry / safety check
    try {
      const fullSavedText = streamedInsight
        ? `${compiledText}\n\n✨ Aura Reflection:\n${streamedInsight}`
        : compiledText;

      await apiService.createJournalEntry({
        emotion: selectedMood,
        reflectionText: fullSavedText,
        tags: [selectedMood.toLowerCase(), "daily-journal"],
      });

      setSavedBanner(true);
      await fetchCloudJournals();
      await onRefreshJournals?.();
    } catch (err: any) {
      Alert.alert("Saved locally", err?.message || "Could not sync journal to cloud.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteEntry = (entryId: string) => {
    Alert.alert("Delete entry", "Remove this journal entry from your history?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await apiService.deleteJournalEntry(entryId);
            setCloudEntries((prev) =>
              prev.filter((item) => String(item._id || item.id) !== entryId)
            );
            await onRefreshJournals?.();
          } catch {
            Alert.alert("Error", "Failed to delete journal entry.");
          }
        },
      },
    ]);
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
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Ambient Top Glow */}
      <View style={styles.topGlow} pointerEvents="none" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <Text style={styles.dateSubtitle}>{headerDate}</Text>
        <Text style={styles.pageTitle}>Daily Journal</Text>

        {/* Segmented Tab Control: Today | History */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setActiveTab("today")}
            style={[styles.tabPill, activeTab === "today" && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, activeTab === "today" && styles.tabTextActive]}>
              Today
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              setActiveTab("history");
              fetchCloudJournals();
            }}
            style={[styles.tabPill, activeTab === "history" && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, activeTab === "history" && styles.tabTextActive]}>
              History
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === "today" ? (
          <>
            {/* Mood Selector Card */}
            <View style={styles.card}>
              <Text style={styles.cardLabel}>How's your mood?</Text>
              <View style={styles.moodRow}>
                {MOOD_OPTIONS.map((item) => {
                  const isSelected = selectedMood === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.8}
                      onPress={() => {
                        setSelectedMood(item.id);
                        apiService.logActivity("mood", `Journal mood: ${item.id}`, {
                          mood: item.id,
                        });
                      }}
                      style={[styles.moodButton, isSelected && styles.moodButtonSelected]}
                    >
                      <Text style={styles.moodEmoji}>{item.emoji}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 4 Guided Reflection Cards */}
            {PROMPT_FIELDS.map((field) => (
              <View key={field.key} style={styles.card}>
                <View style={styles.promptHeader}>
                  <Text style={styles.promptEmoji}>{field.emoji}</Text>
                  <Text style={styles.promptTitle}>{field.title}</Text>
                </View>
                <TextInput
                  value={answers[field.key]}
                  onChangeText={(val) => handleAnswerChange(field.key, val)}
                  placeholder={field.placeholder}
                  placeholderTextColor="#6B728E"
                  multiline
                  textAlignVertical="top"
                  style={styles.promptInput}
                />
              </View>
            ))}

            {/* Free Write Card */}
            <View style={[styles.card, styles.freeWriteCard]}>
              <View style={styles.promptHeader}>
                <Ionicons name="pencil-outline" size={15} color="#8E95B2" />
                <Text style={styles.promptTitle}>Free write</Text>
              </View>
              <TextInput
                value={freeWrite}
                onChangeText={(val) => {
                  setFreeWrite(val);
                  if (savedBanner) setSavedBanner(false);
                }}
                placeholder="Write freely about your day — no structure needed..."
                placeholderTextColor="#6B728E"
                multiline
                textAlignVertical="top"
                style={styles.freeWriteInput}
              />
            </View>

            {/* Generate AI Reflection Button */}
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handleGenerateReflection}
              disabled={isGenerating}
              style={[
                styles.generateButton,
                hasAnyContent && styles.generateButtonReady,
                isGenerating && styles.generateButtonDisabled,
              ]}
            >
              {isGenerating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="sparkles-outline" size={18} color="#FFFFFF" />
              )}
              <Text style={styles.generateButtonText}>
                {isGenerating ? "Generating AI Reflection..." : "Generate AI Reflection"}
              </Text>
            </TouchableOpacity>

            {/* Streamed AI Reflection Result Card */}
            {aiReflection ? (
              <View style={styles.reflectionCard}>
                <View style={styles.reflectionHeader}>
                  <View style={styles.reflectionTitleRow}>
                    <Ionicons name="sparkles" size={15} color="#A78BFA" />
                    <Text style={styles.reflectionTitle}>Aura AI Reflection</Text>
                  </View>
                  {savedBanner && (
                    <View style={styles.savedBadge}>
                      <Ionicons name="checkmark-circle" size={13} color="#34D399" />
                      <Text style={styles.savedBadgeText}>Saved</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.reflectionBody}>{aiReflection}</Text>
              </View>
            ) : null}
          </>
        ) : (
          /* History Tab */
          <View style={styles.historyList}>
            {loadingHistory && mergedHistory.length === 0 ? (
              <View style={styles.emptyState}>
                <ActivityIndicator size="small" color="#7C6BFF" />
                <Text style={styles.emptySubtitle}>Loading your journal entries...</Text>
              </View>
            ) : mergedHistory.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="book-outline" size={32} color="#6B728E" />
                <Text style={styles.emptyTitle}>No journal entries yet</Text>
                <Text style={styles.emptySubtitle}>
                  Switch to Today to log your mood and generate your first AI reflection.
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
                  entry.reflectionText || entry.content || entry.text || "";

                return (
                  <View key={entryId} style={styles.card}>
                    <View style={styles.historyCardHeader}>
                      <View style={styles.historyMoodBadge}>
                        <Text style={styles.historyMoodEmoji}>
                          {moodObj?.emoji || "✨"}
                        </Text>
                        <Text style={styles.historyMoodLabel}>{emotion}</Text>
                      </View>

                      <View style={styles.historyRightRow}>
                        <Text style={styles.historyDate}>
                          {formatEntryDate(entry.createdAt || entry.date)}
                        </Text>
                        {entry._id ? (
                          <TouchableOpacity
                            onPress={() => handleDeleteEntry(String(entry._id))}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons name="trash-outline" size={15} color="#6B728E" />
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>

                    <Text style={styles.historyBody}>{body}</Text>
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
    backgroundColor: "#090B1A",
  },
  topGlow: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(124, 107, 255, 0.14)",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 110,
  },
  dateSubtitle: {
    fontSize: 13,
    fontWeight: "500",
    color: "#8E95B2",
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.4,
    marginBottom: 18,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#14172E",
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    marginBottom: 18,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPillActive: {
    backgroundColor: "#7C6BFF",
    shadowColor: "#7C6BFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#8E95B2",
  },
  tabTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  card: {
    backgroundColor: "#14172E",
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#9AA1BE",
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
    backgroundColor: "#1C203B",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.05)",
  },
  moodButtonSelected: {
    backgroundColor: "#252A4E",
    borderColor: "#7C6BFF",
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
    fontSize: 13.5,
    fontWeight: "600",
    color: "#9AA1BE",
  },
  promptInput: {
    fontSize: 14.5,
    color: "#F3F4F6",
    minHeight: 38,
    padding: 0,
    lineHeight: 20,
  },
  freeWriteCard: {
    minHeight: 165,
  },
  freeWriteInput: {
    fontSize: 14.5,
    color: "#F3F4F6",
    minHeight: 115,
    padding: 0,
    lineHeight: 21,
  },
  generateButton: {
    marginTop: 6,
    backgroundColor: "#3B387E",
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(124, 107, 255, 0.35)",
  },
  generateButtonReady: {
    backgroundColor: "#5E54D6",
    borderColor: "#8C7EFF",
  },
  generateButtonDisabled: {
    opacity: 0.7,
  },
  generateButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  reflectionCard: {
    marginTop: 16,
    backgroundColor: "#191D3A",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(124, 107, 255, 0.35)",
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
    fontSize: 13.5,
    fontWeight: "700",
    color: "#C4B5FD",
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
    fontSize: 14,
    color: "#E5E7EB",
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
    backgroundColor: "#1E2342",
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
    color: "#E5E7EB",
  },
  historyRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  historyDate: {
    fontSize: 11.5,
    color: "#8E95B2",
  },
  historyBody: {
    fontSize: 13.5,
    color: "#D1D5DB",
    lineHeight: 20,
  },
  emptyState: {
    backgroundColor: "#14172E",
    borderRadius: 18,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#E5E7EB",
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#8E95B2",
    textAlign: "center",
    lineHeight: 19,
  },
});
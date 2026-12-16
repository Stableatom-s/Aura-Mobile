import React, { useState, useEffect } from "react";
import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Play, Pause } from "lucide-react-native";
import { BackHeader } from "@/components/common/BackHeader";
import { useAppTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { apiService } from "@/services/apiService";

interface MeditateViewProps {
  onBack: () => void;
}

const MEDITATE_SESSIONS = [
  { emoji: "🌿", title: "Forest Calm", duration: "5 min", category: "Anxiety", color: "#34D399" },
  { emoji: "🌊", title: "Ocean Breath", duration: "10 min", category: "Stress", color: "#60A5FA" },
  { emoji: "🌙", title: "Sleep Prep", duration: "15 min", category: "Sleep", color: "#818CF8" },
  { emoji: "☀️", title: "Morning Energy", duration: "7 min", category: "Focus", color: "#FBBF24" },
  { emoji: "💜", title: "Self-Compassion", duration: "12 min", category: "Anxiety", color: "#C4B5FD" },
];

const PHASES = [
  { label: "Inhale...", seconds: 4 },
  { label: "Hold...", seconds: 4 },
  { label: "Exhale...", seconds: 6 },
];

export function MeditateView({ onBack }: MeditateViewProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PHASES[0].seconds);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isPlaying) {
      setPhaseIdx(0);
      setSecondsLeft(PHASES[0].seconds);
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((currIdx) => {
          const nextIdx = (currIdx + 1) % PHASES.length;
          setSecondsLeft(PHASES[nextIdx].seconds);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          return nextIdx;
        });
        return 0;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying]);

  const handleTogglePlay = () => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        apiService.logActivity(
          "meditate",
          `Started ${selectedSession || "4-4-6 Breathing"} meditation`
        );
      }
      return next;
    });
  };

  const currentPhase = PHASES[phaseIdx];

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <BackHeader title={t("Meditate") || "Meditate"} onBack={onBack} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
        <View style={styles.circleContainer}>
          <View style={[styles.breathOuter, { backgroundColor: `${accentColor}1A` }]}>
            <View style={[styles.breathInner, { backgroundColor: accentColor }]}>
              <Text style={[styles.statusText, { fontSize: fonts.body }]}>
                {isPlaying ? `${t(currentPhase.label) || currentPhase.label} ${secondsLeft}s` : t("Ready") || "Ready"}
              </Text>
            </View>
          </View>
          <Text style={[styles.subPrompt, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {selectedSession
              ? `${t("Session") || "Session"}: ${t(selectedSession) || selectedSession}`
              : t("Start your breathing exercise") || "Start your breathing exercise"}
          </Text>

          <TouchableOpacity
            style={[styles.playBtn, { backgroundColor: accentColor }]}
            onPress={handleTogglePlay}
            activeOpacity={0.8}
          >
            {isPlaying ? (
              <Pause size={24} color="#fff" />
            ) : (
              <Play size={24} color="#fff" fill="#fff" />
            )}
          </TouchableOpacity>

          <View style={styles.phaseRow}>
            <View style={{ alignItems: "center" }}>
              <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>4s</Text>
              <Text style={[styles.phaseLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                {t("In") || "In"}
              </Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>4s</Text>
              <Text style={[styles.phaseLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                {t("Hold") || "Hold"}
              </Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>6s</Text>
              <Text style={[styles.phaseLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                {t("Out") || "Out"}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t("GUIDED SESSIONS") || "GUIDED SESSIONS"}
        </Text>
        {MEDITATE_SESSIONS.map((sess) => {
          const active = selectedSession === sess.title;
          return (
            <TouchableOpacity
              key={sess.title}
              style={[
                styles.cardItem,
                {
                  backgroundColor: active ? `${accentColor}14` : colors.surface,
                  borderColor: active ? accentColor : colors.border,
                },
              ]}
              onPress={() => {
                setSelectedSession(sess.title);
                setIsPlaying(true);
                apiService.logActivity("meditate", `Started ${sess.title} session`);
              }}
              activeOpacity={0.75}
            >
              <View style={[styles.emojiSquare, { backgroundColor: colors.background }]}>
                <Text style={{ fontSize: 20 }}>{sess.emoji}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { fontSize: fonts.body, color: colors.textPrimary }]}>
                  {t(sess.title) || sess.title}
                </Text>
                <Text style={[styles.cardSub, { fontSize: fonts.caption, color: colors.textMuted }]}>
                  {sess.duration} · <Text style={{ color: sess.color }}>{t(sess.category) || sess.category}</Text>
                </Text>
              </View>
              <Play size={18} color={active ? accentColor : colors.textMuted} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20 },
  circleContainer: { alignItems: "center", marginVertical: 24 },
  breathOuter: {
    width: 170,
    height: 170,
    borderRadius: 85,
    justifyContent: "center",
    alignItems: "center",
  },
  breathInner: {
    width: 104,
    height: 104,
    borderRadius: 52,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  statusText: { color: "#fff", fontWeight: "700", textAlign: "center" },
  subPrompt: { marginTop: 18, marginBottom: 20 },
  playBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: "center",
    alignItems: "center",
  },
  phaseRow: { flexDirection: "row", gap: 36, marginTop: 18 },
  phaseNumber: { fontWeight: "800" },
  phaseLabel: {},
  sectionHeader: {
    textTransform: "uppercase",
    letterSpacing: 1.5,
    fontWeight: "700",
    marginTop: 14,
    marginBottom: 8,
  },
  cardItem: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  emojiSquare: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  cardTitle: { fontWeight: "600" },
  cardSub: { marginTop: 2 },
});
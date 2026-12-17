import React, { useState, useEffect, useRef, useCallback } from "react";
import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Play, Pause, Volume2, VolumeX, RotateCcw } from "lucide-react-native";
import { BackHeader } from "@/components/common/BackHeader";
import { useAppTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { apiService } from "@/services/apiService";

interface MeditateViewProps {
  onBack: () => void;
}

interface MeditateSession {
  emoji: string;
  title: string;
  duration: string;
  durationSeconds: number;
  category: string;
  color: string;
  source: number;
}

const MEDITATE_SESSIONS: MeditateSession[] = [
  {
    emoji: "🌿",
    title: "Forest Calm",
    duration: "5 min",
    durationSeconds: 5 * 60,
    category: "Anxiety",
    color: "#34D399",
    source: require("../../assets/audio/forest-calm.mp3"),
  },
  {
    emoji: "🌊",
    title: "Ocean Breath",
    duration: "10 min",
    durationSeconds: 10 * 60,
    category: "Stress",
    color: "#60A5FA",
    source: require("../../assets/audio/ocean-breath.mp3"),
  },
  {
    emoji: "🌙",
    title: "Sleep Prep",
    duration: "15 min",
    durationSeconds: 15 * 60,
    category: "Sleep",
    color: "#818CF8",
    source: require("../../assets/audio/sleep-prep.mp3"),
  },
  {
    emoji: "☀️",
    title: "Morning Energy",
    duration: "7 min",
    durationSeconds: 7 * 60,
    category: "Focus",
    color: "#FBBF24",
    source: require("../../assets/audio/morning-energy.mp3"),
  },
  {
    emoji: "💜",
    title: "Self-Compassion",
    duration: "12 min",
    durationSeconds: 12 * 60,
    category: "Anxiety",
    color: "#C4B5FD",
    source: require("../../assets/audio/self-compassion.mp3"),
  },
];

const PHASES = [
  { label: "Inhale...", seconds: 4 },
  { label: "Hold...", seconds: 4 },
  { label: "Exhale...", seconds: 6 },
];

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function MeditateView({ onBack }: MeditateViewProps) {
  const insets = useSafeAreaInsets();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PHASES[0].seconds);
  const [selectedSession, setSelectedSession] = useState<MeditateSession | null>(null);
  const [sessionSecondsLeft, setSessionSecondsLeft] = useState<number | null>(null);

  const player = useAudioPlayer(MEDITATE_SESSIONS[0].source);

  const loadedTitleRef = useRef<string>(MEDITATE_SESSIONS[0].title);
  const isMutedRef = useRef(false);
  const selectedSessionRef = useRef<MeditateSession | null>(null);
  const phaseIdxRef = useRef(0);
  const phaseSecondsRef = useRef(PHASES[0].seconds);
  const sessionSecondsRef = useRef<number | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    selectedSessionRef.current = selectedSession;
  }, [selectedSession]);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  useEffect(() => {
    try {
      player.loop = true;
      player.volume = 0.85;
      player.muted = isMuted;
    } catch {
      // Ignore if player is already released
    }
  }, [player, isMuted]);

  useEffect(() => {
    return () => {
      try {
        player.pause();
      } catch {
        // Ignore if player was already disposed
      }
    };
  }, [player]);

  const resetBreathingPhase = useCallback(() => {
    phaseIdxRef.current = 0;
    phaseSecondsRef.current = PHASES[0].seconds;
    setPhaseIdx(0);
    setSecondsLeft(PHASES[0].seconds);
  }, []);

  const ensureTrackLoaded = useCallback(
    (session: MeditateSession) => {
      if (loadedTitleRef.current !== session.title) {
        try {
          player.replace(session.source);
          loadedTitleRef.current = session.title;
          player.loop = true;
          player.volume = 0.85;
          player.muted = isMutedRef.current;
        } catch {
          // Keep breathing timer functional even if audio fails to load
        }
      }
    },
    [player]
  );

  const safePlay = useCallback(() => {
    try {
      player.loop = true;
      player.volume = 0.85;
      player.muted = isMutedRef.current;
      player.play();
    } catch {
      // Ignore audio errors so breathing UI keeps working
    }
  }, [player]);

  const safePause = useCallback(() => {
    try {
      player.pause();
    } catch {
      // Ignore
    }
  }, [player]);

  const safeSeekStart = useCallback(() => {
    try {
      Promise.resolve(player.seekTo(0)).catch(() => {});
    } catch {
      // Ignore
    }
  }, [player]);

  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      if (phaseSecondsRef.current > 1) {
        phaseSecondsRef.current -= 1;
        setSecondsLeft(phaseSecondsRef.current);
      } else {
        const nextIdx = (phaseIdxRef.current + 1) % PHASES.length;
        phaseIdxRef.current = nextIdx;
        phaseSecondsRef.current = PHASES[nextIdx].seconds;
        setPhaseIdx(nextIdx);
        setSecondsLeft(PHASES[nextIdx].seconds);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }

      if (sessionSecondsRef.current !== null) {
        if (sessionSecondsRef.current > 1) {
          sessionSecondsRef.current -= 1;
          setSessionSecondsLeft(sessionSecondsRef.current);
        } else {
          sessionSecondsRef.current = 0;
          setSessionSecondsLeft(0);
          setIsPlaying(false);
          safePause();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          if (selectedSessionRef.current) {
            apiService.logActivity(
              "meditate",
              `Completed ${selectedSessionRef.current.title} session`
            );
          }
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying, safePause]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      safePause();
      setIsPlaying(false);
      return;
    }

    const active = selectedSession || MEDITATE_SESSIONS[0];
    if (!selectedSession) {
      setSelectedSession(active);
      selectedSessionRef.current = active;
      sessionSecondsRef.current = active.durationSeconds;
      setSessionSecondsLeft(active.durationSeconds);
      resetBreathingPhase();
      apiService.logActivity("meditate", `Started ${active.title} session`);
    } else if (sessionSecondsRef.current === 0) {
      sessionSecondsRef.current = active.durationSeconds;
      setSessionSecondsLeft(active.durationSeconds);
      resetBreathingPhase();
      safeSeekStart();
    }

    ensureTrackLoaded(active);
    safePlay();
    setIsPlaying(true);
  };

  const handleSelectSession = (session: MeditateSession) => {
    if (selectedSession?.title === session.title) {
      handleTogglePlay();
      return;
    }

    setSelectedSession(session);
    selectedSessionRef.current = session;
    sessionSecondsRef.current = session.durationSeconds;
    setSessionSecondsLeft(session.durationSeconds);
    resetBreathingPhase();

    ensureTrackLoaded(session);
    safeSeekStart();
    safePlay();
    setIsPlaying(true);
    apiService.logActivity("meditate", `Started ${session.title} session`);
  };

  const handleRestart = () => {
    resetBreathingPhase();
    if (selectedSession) {
      sessionSecondsRef.current = selectedSession.durationSeconds;
      setSessionSecondsLeft(selectedSession.durationSeconds);
    }
    safeSeekStart();
    if (isPlaying) {
      safePlay();
    }
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleBack = () => {
    safePause();
    setIsPlaying(false);
    onBack();
  };

  const currentPhase = PHASES[phaseIdx];
  const isCompleted = sessionSecondsLeft === 0 && !isPlaying;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <BackHeader title={t("Meditate") || "Meditate"} onBack={handleBack} />

      {/* Fixed breathing orb & controls */}
      <View style={styles.circleContainer}>
        <View style={[styles.breathOuter, { backgroundColor: `${accentColor}1A` }]}>
          <View style={[styles.breathInner, { backgroundColor: accentColor }]}>
            <Text style={[styles.statusText, { fontSize: fonts.body }]}>
              {isPlaying
                ? `${t(currentPhase.label) || currentPhase.label}\n${secondsLeft}s`
                : isCompleted
                  ? t("Done") || "Done"
                  : t("Ready") || "Ready"}
            </Text>
          </View>
        </View>

        <Text style={[styles.subPrompt, { fontSize: fonts.caption, color: colors.textSecondary }]}>
          {selectedSession
            ? `${t("Session") || "Session"}: ${t(selectedSession.title) || selectedSession.title}`
            : t("Start your breathing exercise") || "Start your breathing exercise"}
        </Text>

        {sessionSecondsLeft !== null && (
          <Text style={[styles.timerText, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {formatCountdown(sessionSecondsLeft)}
          </Text>
        )}

        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={handleToggleMute}
            activeOpacity={0.75}
          >
            {isMuted ? (
              <VolumeX size={20} color="#F87171" />
            ) : (
              <Volume2 size={20} color={colors.textPrimary} />
            )}
          </TouchableOpacity>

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

          <TouchableOpacity
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
              !selectedSession && { opacity: 0.45 },
            ]}
            onPress={handleRestart}
            disabled={!selectedSession}
            activeOpacity={0.75}
          >
            <RotateCcw size={18} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.phaseRow}>
          <View style={styles.phaseItem}>
            <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>4s</Text>
            <Text
              style={[
                styles.phaseLabel,
                { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted },
              ]}
            >
              {t("In") || "In"}
            </Text>
          </View>
          <View style={styles.phaseItem}>
            <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>4s</Text>
            <Text
              style={[
                styles.phaseLabel,
                { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted },
              ]}
            >
              {t("Hold") || "Hold"}
            </Text>
          </View>
          <View style={styles.phaseItem}>
            <Text style={[styles.phaseNumber, { fontSize: fonts.title, color: accentColor }]}>6s</Text>
            <Text
              style={[
                styles.phaseLabel,
                { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted },
              ]}
            >
              {t("Out") || "Out"}
            </Text>
          </View>
        </View>
      </View>

      {/* Fixed section header */}
      <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t("GUIDED SESSIONS") || "GUIDED SESSIONS"}
      </Text>

      {/* Scrollable track list only */}
      <ScrollView
        style={styles.sessionsScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.sessionsContent,
          { paddingBottom: Math.max(insets.bottom + 20, 28) },
        ]}
      >
        {MEDITATE_SESSIONS.map((sess) => {
          const isSelected = selectedSession?.title === sess.title;
          const isThisPlaying = isSelected && isPlaying;

          return (
            <TouchableOpacity
              key={sess.title}
              style={[
                styles.cardItem,
                {
                  backgroundColor: isSelected ? `${accentColor}14` : colors.surface,
                  borderColor: isSelected ? accentColor : colors.border,
                },
              ]}
              onPress={() => handleSelectSession(sess)}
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
                  {sess.duration} ·{" "}
                  <Text style={{ color: sess.color }}>{t(sess.category) || sess.category}</Text>
                  {isSelected
                    ? ` · ${isThisPlaying ? t("Playing") || "Playing" : t("Paused") || "Paused"}`
                    : ""}
                </Text>
              </View>
              {isThisPlaying ? (
                <Pause size={18} color={accentColor} />
              ) : (
                <Play size={18} color={isSelected ? accentColor : colors.textMuted} />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20 },
  circleContainer: { alignItems: "center", marginTop: 8, marginBottom: 14 },
  breathOuter: {
    width: 158,
    height: 158,
    borderRadius: 79,
    justifyContent: "center",
    alignItems: "center",
  },
  breathInner: {
    width: 102,
    height: 102,
    borderRadius: 51,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  statusText: { color: "#fff", fontWeight: "700", textAlign: "center", lineHeight: 20 },
  subPrompt: { marginTop: 12, marginBottom: 4 },
  timerText: { fontWeight: "800", letterSpacing: 0.8, marginBottom: 10 },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    marginTop: 6,
  },
  secondaryBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  playBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  phaseRow: { flexDirection: "row", gap: 36, marginTop: 14 },
  phaseItem: { alignItems: "center" },
  phaseNumber: { fontWeight: "800" },
  phaseLabel: {},
  sectionHeader: {
    textTransform: "uppercase",
    letterSpacing: 1.5,
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 10,
  },
  sessionsScroll: {
    flex: 1,
  },
  sessionsContent: {
    paddingTop: 2,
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
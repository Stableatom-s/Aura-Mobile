import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, {
  Path,
  Defs,
  LinearGradient,
  Stop,
  Circle as SvgCircle,
} from 'react-native-svg';
import { Award, TrendingUp, Flame, MessageCircle } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';
import { apiService } from '@/services/apiService';
import { EMOTION_SCORES, MoodLogEntry } from '@/screens/HomeView';

const MOOD_LOGS_KEY = '@aura_mood_logs';
const VB_WIDTH = 600;
const VB_HEIGHT = 180;
const X_COORDS = [30, 120, 210, 300, 390, 480, 570];

const createCurvedPath = (points: { x: number; y: number }[]) => {
  return points.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cp1x = prev.x + (pt.x - prev.x) / 2;
    const cp1y = prev.y;
    const cp2x = prev.x + (pt.x - prev.x) / 2;
    const cp2y = pt.y;
    return `${acc} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${pt.x} ${pt.y}`;
  }, '');
};

function getLast7Days(): { key: string; label: string }[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const list: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    list.push({
      key: d.toISOString().slice(0, 10),
      label: days[d.getDay()],
    });
  }
  return list;
}

function scoreToSvgY(score: number): number {
  const clamped = Math.max(1, Math.min(10, score));
  return Math.round(155 - ((clamped - 1) / 9) * 120);
}

export function InsightsView() {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const [entries, setEntries] = useState<MoodLogEntry[]>([]);
  const [streak, setStreak] = useState<number>(0);
  const [totalSessions, setTotalSessions] = useState<number>(0);

  const loadInsights = useCallback(async () => {
    try {
      const [profile, rawLogs, localJournals] = await Promise.all([
        StorageService.getProfile(),
        AsyncStorage.getItem(MOOD_LOGS_KEY),
        StorageService.getJournals(),
      ]);

      setStreak(profile.streak ?? 0);

      const parsedLogs: MoodLogEntry[] = rawLogs ? JSON.parse(rawLogs) : [];
      let allJournals = localJournals || [];

      try {
        const res = await apiService.getJournalEntries();
        const remote = res?.entries || res?.journals || res?.data;
        if (Array.isArray(remote) && remote.length > 0) {
          allJournals = remote;
        }
      } catch {
        // Use local journals when offline
      }

      const journalEntries: MoodLogEntry[] = allJournals.map((j: any) => {
        const moodName = j.emotion || j.mood || 'Calm';
        return {
          emotion: moodName,
          score: EMOTION_SCORES[moodName] ?? 7.2,
          timestamp: j.createdAt || j.date || new Date().toISOString(),
        };
      });

      const combined = [...parsedLogs, ...journalEntries];
      setEntries(combined);
      setTotalSessions(Math.max(profile.sessions ?? 0, combined.length));
    } catch {
      // Keep default empty state
    }
  }, []);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const daySlots = getLast7Days();

  const dailyMetrics = daySlots.map((slot) => {
    const dayItems = entries.filter((e) => String(e.timestamp).startsWith(slot.key));
    if (dayItems.length === 0) {
      return { mood: null, energy: null, stressHeight: 20, stressColor: colors.border };
    }
    const avgMood = dayItems.reduce((sum, item) => sum + item.score, 0) / dayItems.length;
    const energy = Math.min(10, Math.max(1, avgMood * 0.85 + Math.min(2, dayItems.length * 0.6)));
    const stressPct = Math.max(0.18, Math.min(1, (10.5 - avgMood) / 7));
    const stressHeight = Math.round(stressPct * 96);
    const stressColor =
      stressPct > 0.65 ? '#F87171' : stressPct > 0.42 ? '#FBBF24' : '#34D399';

    return { mood: avgMood, energy, stressHeight, stressColor };
  });

  const validMoods = dailyMetrics
    .map((m) => m.mood)
    .filter((v): v is number => v !== null);

  const overallAvgMood =
    validMoods.length > 0
      ? (validMoods.reduce((a, b) => a + b, 0) / validMoods.length).toFixed(1)
      : '—';

  const fallbackMood = validMoods.length > 0 ? Number(overallAvgMood) : 5.5;

  const moodPoints = X_COORDS.map((x, idx) => ({
    x,
    y: scoreToSvgY(dailyMetrics[idx].mood ?? fallbackMood),
  }));

  const energyPoints = X_COORDS.map((x, idx) => ({
    x,
    y: scoreToSvgY(dailyMetrics[idx].energy ?? Math.max(1, fallbackMood - 0.5)),
  }));

  const moodPath = createCurvedPath(moodPoints);
  const energyPath = createCurvedPath(energyPoints);
  const filledAreaPath = `${moodPath} L 570 ${VB_HEIGHT} L 30 ${VB_HEIGHT} Z`;

  const growthScore =
    entries.length === 0 && streak === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            40 +
              Math.min(25, streak * 2) +
              Math.min(20, entries.length * 2) +
              (validMoods.length > 0 ? Number(overallAvgMood) * 1.5 : 0)
          )
        );

  const growthSubtext =
    entries.length === 0
      ? t('Complete a mood check-in or journal to build your score') ||
        'Complete a mood check-in or journal to build your score'
      : `${t('Based on') || 'Based on'} ${entries.length} ${
          t('logged reflections') || 'logged reflections'
        }`;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.screenHeading, { fontSize: fonts.header, color: colors.textPrimary }]}>
        {t('Mood Insights') || 'Mood Insights'}
      </Text>
      <Text style={[styles.screenSub, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t('Review your emotional trends and personal growth') ||
          'Review your emotional trends and personal growth'}
      </Text>

      <View style={styles.statsRow}>
        <View style={[styles.statMetricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TrendingUp size={16} color="#34D399" />
          <Text style={[styles.statMetricValue, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {overallAvgMood}
          </Text>
          <Text style={[styles.statMetricLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
            {t('Avg Mood') || 'Avg Mood'}
          </Text>
        </View>
        <View style={[styles.statMetricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Flame size={16} color="#FBBF24" />
          <Text style={[styles.statMetricValue, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {streak}d
          </Text>
          <Text style={[styles.statMetricLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
            {t('Streak') || 'Streak'}
          </Text>
        </View>
        <View style={[styles.statMetricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MessageCircle size={16} color={accentColor} />
          <Text style={[styles.statMetricValue, { fontSize: fonts.title, color: colors.textPrimary }]}>
            {totalSessions}
          </Text>
          <Text style={[styles.statMetricLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
            {t('Sessions') || 'Sessions'}
          </Text>
        </View>
      </View>

      <View style={[styles.cardBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardHeaderTitle, { fontSize: fonts.subheading, color: colors.textPrimary }]}>
          {t('Weekly Mood Trend') || 'Weekly Mood Trend'}
        </Text>

        <View style={styles.chartWrapper}>
          <View style={styles.yAxisLabels}>
            <Text style={[styles.axisText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>10</Text>
            <Text style={[styles.axisText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>6</Text>
            <Text style={[styles.axisText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>3</Text>
            <Text style={[styles.axisText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>0</Text>
          </View>

          <View style={styles.svgContainer}>
            <Svg
              height="150"
              width="100%"
              viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
              preserveAspectRatio="none"
            >
              <Defs>
                <LinearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={accentColor} stopOpacity="0.35" />
                  <Stop offset="55%" stopColor={accentColor} stopOpacity="0.12" />
                  <Stop offset="100%" stopColor={colors.background} stopOpacity="0" />
                </LinearGradient>
              </Defs>

              <Path d={filledAreaPath} fill="url(#chartGradient)" />
              <Path d={energyPath} fill="none" stroke="#34D399" strokeWidth="3.2" />
              <Path d={moodPath} fill="none" stroke={accentColor} strokeWidth="3.8" />

              {moodPoints.map((pt, idx) => (
                <SvgCircle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="7.5"
                  fill="#FFFFFF"
                  stroke={accentColor}
                  strokeWidth="3.5"
                />
              ))}
            </Svg>

            <View style={styles.xAxisRow}>
              {daySlots.map((slot) => (
                <View key={slot.key} style={styles.xDayCol}>
                  <Text style={[styles.xDayLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                    {t(slot.label) || slot.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: accentColor }]} />
            <Text style={[styles.legendText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
              {t('Mood') || 'Mood'}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#34D399' }]} />
            <Text style={[styles.legendText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
              {t('Energy') || 'Energy'}
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.cardBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardHeaderTitle, { fontSize: fonts.subheading, color: colors.textPrimary }]}>
          {t('Stress Levels') || 'Stress Levels'}
        </Text>
        <View style={styles.barChartContainer}>
          {daySlots.map((slot, idx) => {
            const metric = dailyMetrics[idx];
            return (
              <View key={slot.key} style={styles.barColumn}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: metric.stressHeight, backgroundColor: metric.stressColor },
                    ]}
                  />
                </View>
                <Text style={[styles.barDayText, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
                  {t(slot.label) || slot.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.growthCardBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.growthTitle, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {t('Personal Growth Score') || 'Personal Growth Score'}
          </Text>
          <Text style={[styles.growthScoreBig, { fontSize: fonts.header + 12, color: accentColor }]}>
            {growthScore}
          </Text>
          <Text style={[styles.growthDelta, { fontSize: fonts.caption }]}>
            {growthSubtext}
          </Text>
        </View>
        <View style={[styles.awardCircleOuter, { backgroundColor: `${accentColor}1A` }]}>
          <View style={[styles.awardCircleInner, { backgroundColor: `${accentColor}2A`, borderColor: accentColor }]}>
            <Award size={26} color={accentColor} strokeWidth={2.2} />
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 110,
  },
  screenHeading: {
    fontWeight: '800',
  },
  screenSub: {
    marginBottom: 16,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statMetricCard: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 4,
  },
  statMetricValue: {
    fontWeight: '800',
  },
  statMetricLabel: {},
  cardBox: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  cardHeaderTitle: {
    fontWeight: '700',
    marginBottom: 12,
  },
  chartWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  yAxisLabels: {
    justifyContent: 'space-between',
    height: 120,
    paddingRight: 8,
    paddingTop: 4,
  },
  axisText: {
    fontWeight: '500',
  },
  svgContainer: {
    flex: 1,
  },
  xAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginTop: 6,
  },
  xDayCol: {
    alignItems: 'center',
    width: 32,
  },
  xDayLabel: {
    fontWeight: '500',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginTop: 18,
    paddingLeft: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontWeight: '500',
  },
  barChartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 130,
    paddingTop: 10,
    paddingHorizontal: 6,
  },
  barColumn: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    height: 100,
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  barFill: {
    width: 28,
    borderRadius: 8,
  },
  barDayText: {
    marginTop: 8,
    fontWeight: '500',
  },
  growthCardBox: {
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  growthTitle: {
    fontWeight: '600',
    marginBottom: 6,
  },
  growthScoreBig: {
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  growthDelta: {
    color: '#34D399',
    fontWeight: '600',
    marginTop: 4,
  },
  awardCircleOuter: {
    width: 66,
    height: 66,
    borderRadius: 33,
    justifyContent: 'center',
    alignItems: 'center',
  },
  awardCircleInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
});
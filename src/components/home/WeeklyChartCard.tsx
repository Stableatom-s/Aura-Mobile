import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, LayoutChangeEvent } from 'react-native';
import Svg, { Polyline, Circle } from 'react-native-svg';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface WeeklyChartCardProps {
  scores?: number[];
  days?: string[];
  onViewAll: () => void;
}

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function WeeklyChartCard({
  scores = [],
  days = DEFAULT_DAYS,
  onViewAll,
}: WeeklyChartCardProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [chartWidth, setChartWidth] = useState<number>(300);

  const chartHeight = 64;
  const verticalPad = 10;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setChartWidth(w);
  };

  const hasData = scores.length > 0;
  const pointsList = hasData
    ? scores.map((rawVal, idx) => {
        const clamped = Math.max(0, Math.min(10, rawVal));
        const x =
          scores.length === 1
            ? chartWidth / 2
            : (idx / (scores.length - 1)) * chartWidth;
        const usableH = chartHeight - verticalPad * 2;
        const y = verticalPad + usableH - (clamped / 10) * usableH;
        return { x, y };
      })
    : [];

  const polylinePoints = pointsList.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <View
      style={[
        styles.weeklySummaryCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.summaryTitle,
            { color: colors.textPrimary, fontSize: fonts.body },
          ]}
        >
          {t('Weekly Summary') || 'Weekly Summary'}
        </Text>
        <TouchableOpacity onPress={onViewAll} activeOpacity={0.7}>
          <Text
            style={[
              styles.viewAllText,
              { color: accentColor, fontSize: fonts.caption },
            ]}
          >
            {t('View All') || 'View All'}
          </Text>
        </TouchableOpacity>
      </View>

      <View onLayout={handleLayout} style={{ width: '100%', height: chartHeight }}>
        {hasData ? (
          <Svg height={chartHeight} width={chartWidth}>
            {pointsList.length > 1 && (
              <Polyline
                fill="none"
                points={polylinePoints}
                stroke={accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {pointsList.map((pt, i) => (
              <Circle
                key={i}
                cx={pt.x}
                cy={pt.y}
                r={3.5}
                fill={accentColor}
              />
            ))}
          </Svg>
        ) : (
          <View style={styles.emptyChartState}>
            <Text style={[styles.emptyText, { color: colors.textMuted, fontSize: fonts.caption }]}>
              {t('No mood entries this week yet') || 'No mood entries this week yet'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.weekDaysRow}>
        {days.map((day) => (
          <Text
            key={day}
            style={[styles.weekDayText, { color: colors.textMuted, fontSize: fonts.caption - 2 }]}
          >
            {t(day) || day}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  weeklySummaryCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginTop: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryTitle: {
    fontWeight: '700',
  },
  viewAllText: {
    fontWeight: '600',
  },
  emptyChartState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    opacity: 0.8,
  },
  weekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  weekDayText: {
    letterSpacing: 0.2,
  },
});

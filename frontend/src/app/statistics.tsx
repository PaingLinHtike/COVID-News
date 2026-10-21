import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon, AppText, palette, Screen, TopicRule, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { CasesLineChart } from '@/components/cases-line-chart';
import { GradientBackground } from '@/components/gradient-background';
import { periodSamples, type StatisticsPeriod } from '@/constants/statistics';
import { useThemedStyles } from '@/context/theme';

const summary = [
  { label: 'Total cases', value: '704.1M', color: palette.navy },
  { label: 'Recovered', value: '673.8M', color: palette.teal },
  { label: 'Active', value: '23.2M', color: palette.blue },
];

export default function StatisticsScreen() {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const commonStyles = useCommonStyles();
  const [period, setPeriod] = useState<StatisticsPeriod>('30D');
  const sample = periodSamples[period];
  const latest = sample.values[sample.values.length - 1];
  const change = ((latest - sample.values[0]) / sample.values[0] * 100).toFixed(1);
  return (
    <Screen activeTab="explore">
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><AppIcon name="chevronLeft" size={30} /></Pressable>
        <AppText weight="extraBold" style={[commonStyles.pageTitle, styles.title]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>Statistics</AppText>
        <View style={styles.samplePill}>
          <AppIcon name="info" color="#8A4B04" size={17} />
          <AppText weight="semibold" color="#8A4B04" style={styles.sampleText}>Sample data</AppText>
        </View>
      </View>
      <AppText color={palette.muted} style={styles.disclaimer}>
        Illustrative figures for design purposes. Not real-time and not official counts.
      </AppText>
      <TopicRule />

      <View style={styles.periods}>
        {(Object.keys(periodSamples) as StatisticsPeriod[]).map((item) => (
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: item === period }} accessibilityLabel={`${item} sample statistics`} onPress={() => setPeriod(item)} key={item} style={[styles.period, item === period && styles.periodActive]}>
            <AppText weight="bold" color={item === period ? palette.navy : palette.muted} style={styles.periodText}>{item}</AppText>
          </Pressable>
        ))}
      </View>

      <View style={styles.chartCard}>
        <GradientBackground colors={['#142D4E', '#1D4474']} radius={26} />
        <AppText color="#C6D7F2" style={styles.chartLabel}>New cases · 7-day average</AppText>
        <View style={styles.chartHeading}>
          <View>
            <View style={styles.valueRow}>
              <AppText weight="extraBold" color={palette.onAccent} style={styles.bigValue}>{latest}K</AppText>
              <AppText color="#C6D7F2" style={styles.perDay}>per day</AppText>
            </View>
          </View>
          <View style={styles.downPill}><AppText weight="bold" color="#55E7D6">{Number(change) < 0 ? '↘' : '↗'} {change}%</AppText></View>
        </View>
        <AppText color="#C6D7F2" style={styles.range}>Global · {sample.label} · Sample ending Oct 17, 2026</AppText>
        <CasesLineChart period={period} />
      </View>

      <View style={styles.summaryRow}>
        {summary.map((item) => (
          <View key={item.label} style={styles.summaryCard}>
            <View style={styles.summaryLabel}>
              <View style={[styles.summaryDot, { backgroundColor: item.color }]} />
              <AppText weight="semibold" color={palette.muted} style={styles.summaryName}>{item.label}</AppText>
            </View>
            <AppText weight="extraBold" style={styles.summaryValue}>{item.value}</AppText>
          </View>
        ))}
      </View>

      <View style={[commonStyles.card, styles.recoveryCard]}>
        <AppText weight="bold" style={commonStyles.heading}>Recovery overview</AppText>
        <View style={styles.recoveryContent}>
          <View style={styles.ring}><View style={styles.ringInner} /></View>
          <View style={styles.recoveryLegend}>
            <View style={styles.legendRow}>
              <View style={[styles.summaryDot, { backgroundColor: palette.teal }]} />
              <AppText color={palette.muted} style={styles.legendLabel}>Recovered</AppText>
              <AppText weight="bold" style={styles.legendValue}>95.7%</AppText>
            </View>
            <View style={styles.legendRow}>
              <View style={[styles.summaryDot, { backgroundColor: palette.blue }]} />
              <AppText color={palette.muted} style={styles.legendLabel}>Active</AppText>
              <AppText weight="bold" style={styles.legendValue}>3.3%</AppText>
            </View>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  back: { width: 36, alignItems: 'flex-start' },
  title: { flex: 1 },
  samplePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: palette.amberTint, borderRadius: 20, paddingHorizontal: 12, height: 35 },
  sampleText: { fontSize: 12 },
  disclaimer: { fontSize: 14, lineHeight: 19 },
  periods: { height: 52, borderRadius: 18, backgroundColor: '#E8EEF7', flexDirection: 'row', padding: 4 },
  period: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  periodActive: { backgroundColor: palette.surface, shadowColor: palette.navy, shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  periodText: { fontSize: 15 },
  chartCard: { minHeight: 302, borderRadius: 26, backgroundColor: '#193C69', experimental_backgroundImage: 'linear-gradient(145deg, #142D4E, #1D4474)', padding: 18, shadowColor: palette.navy, shadowOpacity: 0.17, shadowRadius: 16, shadowOffset: { width: 0, height: 9 }, elevation: 5 },
  chartHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chartLabel: { fontSize: 14 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  bigValue: { fontSize: 36, lineHeight: 45 },
  perDay: { fontSize: 14 },
  downPill: { height: 31, borderRadius: 16, backgroundColor: '#FFFFFF14', paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
  range: { fontSize: 14, marginTop: 9 },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: { flex: 1, minHeight: 78, backgroundColor: palette.surface, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: palette.line, shadowColor: palette.navy, shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  summaryLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryDot: { width: 8, height: 8, borderRadius: 4 },
  summaryName: { fontSize: 10, lineHeight: 14 },
  summaryValue: { fontSize: 20, lineHeight: 27, marginTop: 8 },
  recoveryCard: { padding: 16, minHeight: 170 },
  recoveryContent: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  ring: { width: 105, height: 105, borderRadius: 53, borderWidth: 20, borderColor: palette.teal, borderRightColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
  ringInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: palette.surface },
  recoveryLegend: { flex: 1, gap: 16, marginLeft: 20 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendLabel: { flex: 1, fontSize: 13 },
  legendValue: { fontSize: 14 },
});


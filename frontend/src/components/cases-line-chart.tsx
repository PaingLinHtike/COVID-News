import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text } from 'react-native-svg';

import { periodSamples, type StatisticsPeriod } from '@/constants/statistics';
const plot = { left: 32, right: 302, top: 28, bottom: 163 };
const yFor = (value: number) => plot.top + ((70 - value) / 30) * (plot.bottom - plot.top);
export function CasesLineChart({ period = '30D' }: { period?: StatisticsPeriod }) {
const sample = periodSamples[period];
const dailyAverages = sample.values;
const latest = dailyAverages[dailyAverages.length - 1];
const points = dailyAverages.map((value, index) => ({
  x: plot.left + (index / (dailyAverages.length - 1)) * (plot.right - plot.left),
  y: yFor(value),
}));

// Horizontal tangents give a continuous curve without overshooting sample values.
const linePath = points.reduce((path, point, index) => {
  if (index === 0) return `M ${point.x} ${point.y}`;
  const previous = points[index - 1];
  const middleX = (previous.x + point.x) / 2;
  return `${path} C ${middleX} ${previous.y}, ${middleX} ${point.y}, ${point.x} ${point.y}`;
}, '');
const areaPath = `${linePath} L ${plot.right} ${plot.bottom} L ${plot.left} ${plot.bottom} Z`;
const latestY = yFor(latest);
  const gradientId = `cases-area-${useId().replace(/:/g, '')}`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Sample new cases, seven-day average. ${sample.label}: ${dailyAverages[0]} thousand to ${latest} thousand cases per day.`}
      style={styles.chart}>
      <Svg width="100%" height="100%" viewBox="0 0 320 204" preserveAspectRatio="xMidYMid meet">
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor="#55E7D6" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#55E7D6" stopOpacity={0.015} />
          </LinearGradient>
        </Defs>

        {[70, 60, 50, 40].map((value) => (
          <G key={value}>
            <Line x1={plot.left} x2={plot.right} y1={yFor(value)} y2={yFor(value)} stroke="#FFFFFF" strokeOpacity={0.1} strokeDasharray="3 5" />
            <Text x={0} y={yFor(value) + 3} fontSize={10} fill="#A5BCD9">{value}K</Text>
          </G>
        ))}

        <Path d={areaPath} fill={`url(#${gradientId})`} />
        <Path d={linePath} fill="none" stroke="#55E7D6" strokeWidth={9} strokeOpacity={0.07} strokeLinecap="round" />
        <Path d={linePath} fill="none" stroke="#55E7D6" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />

        <Line x1={plot.right} x2={plot.right} y1={latestY + 9} y2={plot.bottom} stroke="#55E7D6" strokeOpacity={0.4} strokeDasharray="3 4" />
        <Circle cx={plot.right} cy={latestY} r={10} fill="#55E7D6" fillOpacity={0.16} />
        <Circle cx={plot.right} cy={latestY} r={4.5} fill="#FFFFFF" stroke="#14B8A6" strokeWidth={2.5} />

        <Rect x={254} y={latestY - 38} width={58} height={23} rx={8} fill="#55E7D6" />
        <Text x={283} y={latestY - 22} textAnchor="middle" fontSize={11} fontWeight="700" fill="#142D4E">{latest}K</Text>

        {[
          { label: sample.labels[0], x: plot.left, anchor: 'start' as const },
          { label: sample.labels[1], x: 122, anchor: 'middle' as const },
          { label: sample.labels[2], x: 212, anchor: 'middle' as const },
          { label: sample.labels[3], x: plot.right, anchor: 'end' as const },
        ].map(({ label, x, anchor }) => (
          <Text key={label} x={x} y={190} textAnchor={anchor} fontSize={10} fill="#A5BCD9">{label}</Text>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { width: '100%', aspectRatio: 320 / 204, marginTop: 8 },
});


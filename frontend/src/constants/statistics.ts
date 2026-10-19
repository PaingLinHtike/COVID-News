export const periodSamples = {
  '7D': { label: 'Last 7 days', labels: ['Oct 11', 'Oct 13', 'Oct 15', 'Oct 17'], values: [49, 44, 41, 40.5, 42, 43, 44.2] },
  '30D': { label: 'Last 30 days', labels: ['Sep 17', 'Sep 27', 'Oct 7', 'Oct 17'], values: [61.05, 63, 64, 62.5, 58, 53, 49, 48, 49.5, 52, 54, 53, 49, 44, 41, 40.5, 42, 44.2] },
  '90D': { label: 'Last 90 days', labels: ['Jul 19', 'Aug 18', 'Sep 17', 'Oct 17'], values: [65, 62, 58, 56, 62, 67, 64, 61.05, 58, 53, 49, 44.2] },
  '1Y': { label: 'Last year', labels: ['Oct 2025', 'Feb 2026', 'Jun 2026', 'Oct 2026'], values: [56, 58, 66, 69, 63, 59, 51, 46, 55, 65, 61.05, 44.2] },
};
export type StatisticsPeriod = keyof typeof periodSamples;

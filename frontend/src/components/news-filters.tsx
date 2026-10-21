import { Pressable, View } from 'react-native';
import { AppText, useAppTheme } from './covid-ui';
import { FormSelect } from './account-form';

export type NewsScope = 'all' | 'latest' | 'historical';
export function PublicationYearFilter({ year, onYear }: { year: string; onYear: (year: string) => void }) {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: Math.max(1, currentYear - 2019) }, (_, i) => String(currentYear - i));
  return <FormSelect label="Publication year" icon="sliders" value={year} options={['All years', ...years]} onChange={onYear} />;
}
export function NewsFilters({ scope, year, onScope, onYear }: {
  scope: NewsScope; year: string; onScope: (scope: NewsScope) => void; onYear: (year: string) => void;
}) {
  const { palette } = useAppTheme();
  return <View style={{ gap: 12 }}>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(['all', 'latest', 'historical'] as const).map((value) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: scope === value }} onPress={() => onScope(value)}
        style={{ minHeight: 44, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: scope === value ? palette.blue : palette.line, backgroundColor: scope === value ? palette.blue : palette.surface }}>
        <AppText weight="bold" color={scope === value ? 'white' : palette.navy}>{value === 'all' ? 'All' : value === 'latest' ? 'Latest' : 'Historical'}</AppText>
      </Pressable>)}
    </View>
    <AppText color={palette.muted}>{scope === 'latest' ? 'Published in the last 90 days.' : scope === 'historical' ? 'Older articles and historical coverage. Not current guidance.' : 'Recent and historical articles, newest first.'}</AppText>
    <PublicationYearFilter year={year} onYear={onYear} />
  </View>;
}
export const newsScopeQuery = (scope: NewsScope, year: string) => 'scope=' + scope + (/^\d{4}$/.test(year) ? '&year=' + year : '');

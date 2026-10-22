import { StyleSheet, View } from 'react-native';
import { AppIcon, type IconName } from './app-icon';
import { GradientBackground } from './gradient-background';

type CategoryVisual = { icon: IconName; colors: readonly [string, string] };

const visuals: Record<string, CategoryVisual> = {
  vaccines: { icon: 'syringe', colors: ['#2563EB', '#38BDF8'] },
  variants: { icon: 'virus', colors: ['#7C3AED', '#EC4899'] },
  treatments: { icon: 'pill', colors: ['#059669', '#2DD4BF'] },
  research: { icon: 'microscope', colors: ['#D97706', '#FBBF24'] },
  'public-health': { icon: 'building', colors: ['#0F4C81', '#22D3EE'] },
  'long-covid': { icon: 'heart', colors: ['#BE123C', '#FB7185'] },
  prevention: { icon: 'shield', colors: ['#0F766E', '#84CC16'] },
};

const fallback: CategoryVisual = { icon: 'article', colors: ['#334155', '#64748B'] };

export function CategoryArtwork({ slug }: { slug: string }) {
  const visual = visuals[slug] ?? fallback;
  return (
    <View accessibilityLabel={`${slug.replace(/-/g, ' ')} category image`} style={styles.artwork}>
      <GradientBackground colors={visual.colors} radius={18} />
      <View style={[styles.orb, styles.orbLarge]} />
      <View style={[styles.orb, styles.orbSmall]} />
      <View style={styles.iconFrame}><AppIcon name={visual.icon} color="#FFFFFF" size={46} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  artwork: { height: 112, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  iconFrame: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF24', borderWidth: 1, borderColor: '#FFFFFF45' },
  orb: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF18' },
  orbLarge: { width: 116, height: 116, left: -42, top: -48 },
  orbSmall: { width: 76, height: 76, right: -18, bottom: -28 },
});

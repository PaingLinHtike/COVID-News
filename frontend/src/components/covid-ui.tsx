import { AppIcon, type IconName } from './app-icon';
import { Thumbnail, type ThumbVariant } from './news-artwork';
import { GradientBackground } from './gradient-background';
import { router, type Href } from 'expo-router';
import { useChat } from '@/context/chat';
import { Image } from 'expo-image';
import type { PropsWithChildren, ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextProps,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightPalette, resolveThemeColor, useAppTheme, useThemedStyles } from '@/context/theme';

export const palette = lightPalette;
export { useAppTheme } from '@/context/theme';

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extraBold: 'Inter_800ExtraBold',
} as const;

type AppTextProps = TextProps & {
  weight?: keyof typeof fonts;
  color?: string;
};

export function AppText({ style, weight = 'regular', color = palette.navy, ...props }: AppTextProps) {
  const theme = useAppTheme();
  return <Text {...props} style={[{ color: resolveThemeColor(color, theme.palette), fontFamily: fonts[weight] }, style]} />;
}

export { AppIcon, type IconName } from './app-icon';
export { Thumbnail } from './news-artwork';

export function Screen({
  children,
  activeTab,
  scroll = true,
  contentStyle,
  header,
  footer,
  floatingFooter = false,
  edgeToEdge = false,
  headerTopSpacing,
}: PropsWithChildren<{
  activeTab?: NavKey;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  header?: ReactNode;
  footer?: ReactNode;
  floatingFooter?: boolean;
  edgeToEdge?: boolean;
  headerTopSpacing?: number;
}>) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const insets = useSafeAreaInsets();
  const content = (
    <View
      style={[
        styles.screenContent,
        {
          // SafeAreaView already clears the status bar, so screens without a
          // separate header only need a small visual inset here.
          paddingTop: header ? 22 : 8,
          paddingBottom:
            activeTab && footer
              ? 218 + insets.bottom
              : activeTab || footer
                ? 104 + insets.bottom
                : Math.max(24, insets.bottom),
        },
        contentStyle,
      ]}>
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={edgeToEdge ? ['left', 'right'] : ['top', 'left', 'right']}>
      {header ? (
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', flexShrink: 0, paddingTop: headerTopSpacing ?? Math.max(16, 60 - insets.top), backgroundColor: palette.bg }}>
          {header}
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {content}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{content}</View>
      )}
      {activeTab ? <BottomNav active={activeTab} /> : null}
      {footer ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.footer,
            floatingFooter && { backgroundColor: 'transparent', borderTopWidth: 0 },
            {
              bottom: activeTab ? 63 + Math.max(24, insets.bottom) : 0,
              paddingBottom: activeTab ? 10 : Math.max(12, insets.bottom),
            },
          ]}>
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const navItems = [
  { key: 'home', label: 'Home', icon: 'home', href: '/home' },
  { key: 'explore', label: 'Explore', icon: 'compass', href: '/explore' },
  { key: 'ask', label: 'Ask AI', icon: 'sparkle', href: '/ask' },
  { key: 'saved', label: 'Saved', icon: 'bookmark', href: '/saved' },
  { key: 'profile', label: 'Profile', icon: 'user', href: '/profile' },
] as const satisfies readonly { key: string; label: string; icon: IconName; href: Href }[];

export type NavKey = (typeof navItems)[number]['key'];

export function BottomNav({ active }: { active: NavKey }) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const insets = useSafeAreaInsets();
  const { sendingConversationId } = useChat();
  return (
    <View style={[styles.bottomNav, { paddingBottom: Math.max(24, insets.bottom) }]}>
      <View style={styles.bottomNavInner}>
        {navItems.map((item) => {
          const selected = item.key === active;
          const isAsk = item.key === 'ask';
          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={item.key}
              onPress={() => router.replace(item.href)}
              style={({ pressed }) => [styles.navItem, pressed && styles.pressed]}>
              <View
                style={[
                  styles.navIcon,
                  selected && styles.navIconSelected,
                  isAsk && styles.askIcon,
                ]}>
                {isAsk ? <GradientBackground colors={['#2563EB', '#0F9A95']} radius={18} /> : null}
                <AppIcon
                  name={item.icon}
                  size={isAsk ? 26 : 25}
                  color={isAsk ? palette.surface : selected ? palette.blue : palette.muted}
                />
                {isAsk && sendingConversationId ? (
                  <View accessibilityLabel="Ask AI is working in the background" style={styles.aiWorkingBadge}>
                    <ActivityIndicator color={palette.onAccent} size="small" />
                  </View>
                ) : null}
              </View>
              <AppText
                weight={selected ? 'bold' : 'medium'}
                color={selected ? palette.blue : palette.muted}
                style={styles.navLabel}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SearchField({ placeholder, controls = false }: { placeholder: string; controls?: boolean }) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const [query, setQuery] = useState('');
  const search = () => router.push({ pathname: '/search', params: { q: query.trim() } });
  return (
    <View style={[styles.searchField, controls && { height: 40 }]}>
      <AppIcon name="search" size={25} color={controls ? palette.muted : palette.blue} />
      <TextInput accessibilityLabel="Search news" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" placeholder={placeholder} placeholderTextColor={palette.muted} style={[styles.searchPlaceholder, { fontFamily: fonts.regular, color: palette.navy }]} />
      {controls ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Search and filter articles" onPress={search} style={styles.searchControls}>
          <AppIcon name="sliders" color={palette.blue} size={23} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function TopicRule() {
  const styles = useThemedStyles(baseStyles);
  return (
    <View style={styles.topicRule}>
      <View style={styles.topicRuleActive} />
      <View style={styles.topicRuleLine} />
      <View style={styles.topicRuleLine} />
      <View style={styles.topicRuleLine} />
    </View>
  );
}

export function SparkleMark({ small = false }: { small?: boolean }) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  return (
    <View style={[styles.sparkleMark, small && styles.sparkleMarkSmall]}>
      <GradientBackground colors={['#2563EB', '#0F9A95']} radius={small ? 16 : 15} />
      <AppIcon name="sparkle" color={palette.onAccent} size={small ? 20 : 28} />
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  const styles = useThemedStyles(baseStyles);
  return (
    <View style={styles.sectionTitleRow}>
      <AppText weight="bold" style={styles.sectionTitle}>
        {title}
      </AppText>
      {action}
    </View>
  );
}

export function NewsCard({
  variant,
  imageUrl,
  category,
  title,
  meta,
  saved,
  onPress,
}: {
  variant: ThumbVariant;
  imageUrl?: string | null;
  category: string;
  title: string;
  meta: string;
  saved?: string;
  onPress?: () => void;
}) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.newsCard, pressed && styles.pressed]}>
      {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.newsThumb} contentFit="cover" /> : <Thumbnail variant={variant} style={styles.newsThumb} />}
      <View style={styles.newsCopy}>
        <AppText weight="bold" color={palette.tealText} style={styles.overline}>
          {category.toUpperCase()}
        </AppText>
        <AppText weight="semibold" style={styles.newsTitle}>
          {title}
        </AppText>
        <AppText color={palette.muted} style={styles.caption} numberOfLines={2}>
          {meta}
        </AppText>
        {saved ? (
          <AppText weight="bold" color={palette.blue} style={styles.savedLabel}>
            {saved}
          </AppText>
        ) : null}
      </View>
      {saved ? (
        <View style={styles.savedIcon}>
          <AppIcon name="bookmark" color={palette.blue} size={22} filled />
        </View>
      ) : null}
    </Pressable>
  );
}

export const commonStyles = StyleSheet.create({
  pageTitle: {
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -1.2,
  },
  heading: {
    fontSize: 20,
    lineHeight: 26,
  },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderWidth: 1,
    borderRadius: 22,
    shadowColor: palette.navy,
    shadowOpacity: 0.09,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  pressed: {
    opacity: 0.72,
  },
});
export function useCommonStyles() { return useThemedStyles(commonStyles); }

const baseStyles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: palette.bg },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  screenContent: { width: '100%', maxWidth: 440, paddingHorizontal: 20, paddingTop: 22, gap: 22 },
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.surface,
    borderTopColor: palette.line,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  bottomNavInner: { width: '100%', maxWidth: 440, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 86, backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.line, paddingHorizontal: 16, paddingTop: 12, alignItems: 'center' },
  navItem: { flex: 1, alignItems: 'center', gap: 4 },
  navIcon: { width: 56, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  navIconSelected: { backgroundColor: palette.blueTint },
  askIcon: {
    width: 58,
    backgroundColor: palette.blue,
    experimental_backgroundImage: 'linear-gradient(120deg, #2563EB 15%, #0F9A95 90%)',
    shadowColor: palette.blue,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  navLabel: { fontSize: 12, lineHeight: 17 },
  aiWorkingBadge: { position: 'absolute', width: 22, height: 22, right: -8, top: -8, borderRadius: 11, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center', transform: [{ scale: 0.72 }] },
  pressed: { opacity: 0.68 },
  searchField: {
    height: 56,
    borderRadius: 19,
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderWidth: 1,
    paddingLeft: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: palette.navy,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
  searchPlaceholder: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  searchControls: { width: 38, alignSelf: 'stretch', borderRadius: 14, marginRight: 8, backgroundColor: palette.blueTint, alignItems: 'center', justifyContent: 'center' },
  topicRule: { flexDirection: 'row', gap: 38, overflow: 'hidden', height: 6, alignItems: 'flex-end', marginHorizontal: 12 },
  topicRuleLine: { width: 82, borderTopWidth: 1, borderColor: palette.line },
  topicRuleActive: { width: 34, borderTopWidth: 2, borderColor: palette.navy },
  sparkleMark: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: palette.blue,
    experimental_backgroundImage: 'linear-gradient(135deg, #2563EB, #0F9A95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleMarkSmall: { width: 32, height: 32, borderRadius: 16 },
  sectionTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 20, lineHeight: 26 },
  newsCard: {
    minHeight: 158,
    padding: 12,
    borderRadius: 22,
    borderColor: palette.line,
    borderWidth: 1,
    backgroundColor: palette.surface,
    flexDirection: 'row',
    gap: 14,
    shadowColor: palette.navy,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
  newsThumb: { width: 96, height: 112, borderRadius: 16 },
  newsCopy: { flex: 1, paddingVertical: 2 },
  overline: { fontSize: 12, lineHeight: 16, letterSpacing: 0.5 },
  newsTitle: { fontSize: 15, lineHeight: 20, marginTop: 5 },
  caption: { fontSize: 13, lineHeight: 16, marginTop: 5, paddingRight: 16 },
  savedLabel: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  savedIcon: { position: 'absolute', right: 16, bottom: 25 },
});



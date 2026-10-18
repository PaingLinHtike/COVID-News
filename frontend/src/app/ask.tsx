import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { GradientBackground } from '@/components/gradient-background';

import { AppIcon, AppText, fonts, palette, Screen, SparkleMark } from '@/components/covid-ui';

export default function AskScreen() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  return (
    <Screen
      activeTab="ask"
      floatingFooter
      header={
        <View style={styles.header}>
          <SparkleMark />
          <View style={styles.headerCopy}>
            <AppText weight="extraBold" style={styles.title}>Ask COVID AI</AppText>
            <View style={styles.sourceRow}>
              <View style={styles.onlineDot} />
              <AppText weight="medium" color={palette.muted} style={styles.source}>Answers cite trusted sources</AppText>
            </View>
          </View>
          <Pressable style={({ pressed }) => [styles.newChat, pressed && styles.pressed]}>
            <AppIcon name="plus" size={24} />
          </Pressable>
        </View>
      }
      footer={
        <View style={styles.composerArea}>
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel="Message to Ask COVID AI"
              placeholder={topic ? `Ask about ${topic.toLowerCase()}…` : 'Type a message'}
              placeholderTextColor={palette.muted}
              selectionColor={palette.blue}
              underlineColorAndroid="transparent"
              style={styles.messageInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]}>
              <GradientBackground colors={['#2563EB', '#0F9A95']} radius={22} />
              <AppIcon name="send" color={palette.surface} size={22} />
            </Pressable>
          </View>
          <View style={styles.disclaimer}>
            <AppIcon name="info" color={palette.muted} size={15} />
            <AppText color={palette.muted} style={styles.disclaimerText}>General information only, not medical advice.</AppText>
          </View>
        </View>
      }>
      <View style={styles.today}><AppText weight="semibold" color={palette.muted} style={styles.todayText}>Today</AppText></View>

      <View style={styles.aiRow}>
        <SparkleMark small />
        <View style={styles.aiBubble}>
          <AppText style={styles.message}>Hi Sarah, I&apos;m Ask COVID AI. I can explain news, vaccines and public-health guidance, with sources you can check.</AppText>
        </View>
      </View>

      <AppText weight="semibold" color={palette.muted} style={styles.tryTitle}>Try asking</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.edgeScroll} contentContainerStyle={styles.suggestions}>
        <View style={styles.suggestion}>
          <View style={[styles.suggestionIcon, { backgroundColor: palette.blueTint }]}><AppIcon name="syringe" color={palette.blue} /></View>
          <AppText weight="bold" style={styles.suggestionText}>Who should get the autumn booster?</AppText>
        </View>
        <View style={styles.suggestion}>
          <View style={[styles.suggestionIcon, { backgroundColor: palette.tealTint }]}><AppIcon name="heart" color={palette.tealText} /></View>
          <AppText weight="bold" style={styles.suggestionText}>What are common long COVID symptoms?</AppText>
        </View>
      </ScrollView>

      <View style={styles.userWrap}>
        <View style={styles.userBubble}>
          <AppText color={palette.surface} style={styles.message}>Who should consider the updated booster this autumn?</AppText>
        </View>
        <AppText color={palette.muted} style={styles.time}>9:24 PM</AppText>
      </View>

      <View style={styles.aiRow}>
        <SparkleMark small />
        <View style={styles.aiBubble}>
          <AppText style={styles.message}>Eligibility depends on where you live, but most programs prioritise:</AppText>
          <View style={styles.answerList}>
            <AppText style={styles.answerItem}>• Adults aged 60 and over</AppText>
            <AppText style={styles.answerItem}>• People at higher clinical risk</AppText>
            <AppText style={styles.answerItem}>• Frontline health and care workers</AppText>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderColor: palette.line },
  headerCopy: { flex: 1 },
  title: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.teal },
  source: { fontSize: 11, lineHeight: 15 },
  newChat: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: '#D7E2F1', alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface, shadowColor: palette.navy, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  today: { alignSelf: 'center', backgroundColor: '#E8EEF7', paddingHorizontal: 13, paddingVertical: 3, borderRadius: 12 },
  todayText: { fontSize: 12 },
  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  aiBubble: { flex: 1, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, borderRadius: 18, borderTopLeftRadius: 5, paddingHorizontal: 14, paddingVertical: 12, shadowColor: palette.navy, shadowOpacity: 0.05, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  message: { fontSize: 14, lineHeight: 21 },
  tryTitle: { fontSize: 14 },
  edgeScroll: { marginHorizontal: -20 },
  suggestions: { gap: 12, paddingHorizontal: 20 },
  suggestion: { width: 188, minHeight: 115, borderRadius: 20, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, padding: 14, gap: 12, shadowColor: palette.navy, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  suggestionIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  suggestionText: { fontSize: 14, lineHeight: 19 },
  userWrap: { alignItems: 'flex-end' },
  userBubble: { maxWidth: '84%', alignSelf: 'flex-end', borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: palette.blue, shadowColor: palette.blue, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  time: { fontSize: 12, marginTop: 5 },
  answerList: { gap: 5, marginTop: 10 },
  answerItem: { fontSize: 14, lineHeight: 20 },
  composerArea: { width: '100%', maxWidth: 408 },
  composer: { height: 56, borderWidth: 1, borderColor: palette.line, borderRadius: 28, backgroundColor: palette.surface, flexDirection: 'row', alignItems: 'center', paddingRight: 5, shadowColor: palette.navy, shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  messageInput: { flex: 1, minWidth: 0, height: '100%', paddingLeft: 20, paddingRight: 12, paddingVertical: 0, fontFamily: fonts.regular, fontSize: 14, color: palette.navy, textAlignVertical: 'center', includeFontPadding: false },
  sendButton: { width: 44, height: 44, borderRadius: 22, flexShrink: 0, backgroundColor: palette.blue, experimental_backgroundImage: 'linear-gradient(135deg, #2563EB, #0F9A95)', alignItems: 'center', justifyContent: 'center' },
  disclaimer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 8 },
  disclaimerText: { fontSize: 10 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});

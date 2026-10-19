import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppIcon, AppText, fonts, palette, Screen } from '@/components/covid-ui';
import { GradientBackground } from '@/components/gradient-background';
import { useProfilePreview } from '@/context/profile-preview';
import { clearChatSession, sendChatMessage } from '@/services/chat-api';
import { newConversationId, useChat, type ChatMessage, type Conversation } from '@/context/chat';
import { OfflineBanner } from '@/components/status-panel';

const suggestions = ['What are the symptoms?', 'How can I reduce my infection risk?', 'What does the dataset say about testing?'];

function makeGreeting(firstName: string): ChatMessage {
  return {
    id: `greeting-${Date.now()}`,
    role: 'assistant',
    text: `Hi ${firstName}! How can I help you with COVID-19 today?`,
  };
}

export default function AskScreen() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useProfilePreview();
  const firstName = profile.name.trim().split(/\s+/)[0] || 'there';
  const { conversations, setConversations, activeId, setActiveId } = useChat();
  const [draft, setDraft] = useState(topic ? `Tell me about ${topic.toLowerCase()}` : '');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [sendingConversationId, setSendingConversationId] = useState<string | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) ?? conversations[0],
    [activeId, conversations],
  );
  const hasPendingRequest = sendingConversationId !== null;
  const isSending = sendingConversationId === activeConversation?.id;

  const requestRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const alive = useRef(true);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; requestRef.current?.abort(); };
  }, []);

  function createNewChat() {
    const id = newConversationId();
    const conversation: Conversation = {
      id,
      title: 'New chat',
      preview: 'Start a conversation with Ask COVID AI',
      updatedAt: 'Now',
      messages: [makeGreeting(firstName)],
    };
    setConversations((current) => [conversation, ...current]);
    setActiveId(id);
    setDraft('');
    setHistoryOpen(false);
  }

  function openConversation(id: string) {
    setActiveId(id);
    setDraft('');
    setHistoryOpen(false);
  }

  async function sendMessage(value = draft, retryId?: string) {
    const message = value.trim();
    if (!message || !activeConversation || requestRef.current) return;
    if (message.length > 2000) { setOperationError('Please keep messages under 2,000 characters.'); return; }
    setOperationError(null);
    const controller = new AbortController();
    requestRef.current = controller;

    const conversationId = activeConversation.id;
    const timestamp = Date.now();
    const userMessage: ChatMessage = { id: `user-${timestamp}`, role: 'user', text: message };
    setConversations((current) => current.map((conversation) => {
      if (conversation.id !== conversationId) return conversation;
      const title = conversation.title === 'New chat'
        ? message.split(/\s+/).slice(0, 6).join(' ')
        : conversation.title;
      return {
        ...conversation,
        title,
        preview: message,
        updatedAt: 'Now',
        messages: retryId ? conversation.messages.filter((item) => item.id !== retryId) : [...conversation.messages, userMessage],
      };
    }));
    setDraft('');
    setSendingConversationId(conversationId);

    try {
      const response = await sendChatMessage(message, conversationId, controller.signal);
      if (!alive.current) throw new Error('The request was interrupted when you left this screen. Please retry.');
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: response.answer,
        sources: response.sources,
      };
      setConversations((current) => current.map((conversation) => (
        conversation.id === conversationId
          ? {
              ...conversation,
              preview: response.answer,
              updatedAt: 'Now',
              messages: [...conversation.messages, assistantMessage],
            }
          : conversation
      )));
    } catch (error) {
      // The provider survives tab navigation. Keep a retry action for aborted
      // requests; after logout the provider is unmounted and discards this update.
      const text = error instanceof Error
        ? error.message
        : 'The AI service is unavailable. Please try again.';
      setConversations((current) => current.map((conversation) => (
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: [...conversation.messages, {
                id: `assistant-error-${Date.now()}`,
                role: 'assistant',
                text,
                retryMessage: message,
              }],
            }
          : conversation
      )));
    } finally {
      requestRef.current = null;
      if (alive.current) setSendingConversationId(null);
    }
  }

  function beginRename(conversation: Conversation) {
    setRenameId(conversation.id);
    setRenameValue(conversation.title);
    setHistoryOpen(false);
  }

  function saveRename() {
    const title = renameValue.trim();
    if (!renameId || !title) return;
    setConversations((current) => current.map((conversation) => (
      conversation.id === renameId ? { ...conversation, title } : conversation
    )));
    setRenameId(null);
    setRenameValue('');
    setHistoryOpen(true);
  }

  function requestDelete(id: string) {
    if (hasPendingRequest) return;
    setOperationError(null);
    setDeleteId(id);
    setHistoryOpen(false);
  }

  async function confirmDelete() {
    if (!deleteId || deleting || hasPendingRequest) return;
    setDeleting(true); setOperationError(null);
    try { await clearChatSession(deleteId); }
    catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Could not delete conversation. Retry.');
      setDeleting(false); return;
    }
    if (!alive.current) return;
    let remaining = conversations.filter((conversation) => conversation.id !== deleteId);
    if (remaining.length === 0) {
      remaining = [{
        id: newConversationId(),
        title: 'New chat',
        preview: 'Start a conversation with Ask COVID AI',
        updatedAt: 'Now',
        messages: [makeGreeting(firstName)],
      }];
    }
    setConversations(remaining);
    if (activeId === deleteId) setActiveId(remaining[0].id);
    setDeleteId(null);
    setHistoryOpen(true);
    setDeleting(false);
  }

  return (
    <Screen
      scroll={false}
      contentStyle={styles.screenContent}
      headerTopSpacing={2}
      header={
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/home')}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <AppIcon name="chevronLeft" size={29} />
          </Pressable>
          <View style={styles.headerCopy}>
            <AppText weight="extraBold" style={styles.title}>Ask COVID AI</AppText>
            <View style={styles.statusRow}>
              <View style={styles.onlineDot} />
              <AppText color={palette.muted} style={styles.status} numberOfLines={1}>
                {isSending ? 'Thinking…' : activeConversation?.title ?? 'New chat'}
              </AppText>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open conversation history"
            onPress={() => setHistoryOpen(true)}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <AppIcon name="menu" size={28} />
          </Pressable>
        </View>
      }
      footer={
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.composerArea}>
          <View style={styles.composerRow}>
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel="Message to Ask COVID AI"
                placeholder="Type a message"
                placeholderTextColor={palette.muted}
                selectionColor={palette.blue}
                underlineColorAndroid="transparent"
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => { void sendMessage(); }}
                returnKeyType="send"
                editable={!hasPendingRequest}
                style={styles.messageInput}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !draft.trim() || hasPendingRequest, busy: hasPendingRequest }}
              disabled={!draft.trim() || hasPendingRequest}
              onPress={() => { void sendMessage(); }}
              style={({ pressed }) => [styles.sendButton, (!draft.trim() || hasPendingRequest) && styles.sendButtonDisabled, pressed && styles.pressed]}>
              {hasPendingRequest
                ? <ActivityIndicator color={palette.muted} size="small" />
                : <AppIcon name="send" color={draft.trim() ? palette.surface : palette.muted} size={22} />}
            </Pressable>
          </View>
          <View style={styles.disclaimer}>
            <AppIcon name="info" color={palette.muted} size={16} />
            <AppText color={palette.muted} style={styles.disclaimerText}>
              General information only, not medical advice. In an emergency, call your local emergency number.
            </AppText>
          </View>
        </KeyboardAvoidingView>
      }>
      <OfflineBanner />
      {operationError ? <AppText accessibilityRole="alert" color={palette.danger}>{operationError}</AppText> : null}
      <View pointerEvents="none" style={styles.blueGlow} />
      <View pointerEvents="none" style={styles.tealGlow} />
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.chatContent}>
        <View style={styles.messages}>
          {activeConversation?.messages.map((message) => message.role === 'assistant' ? (
            <View key={message.id} style={styles.aiRow}>
              <View style={styles.aiAvatar}>
                <GradientBackground colors={['#2563EB', '#0F9A95']} radius={24} />
                <AppIcon name="sparkle" color={palette.surface} size={24} />
              </View>
              <View style={styles.aiBubble}>
                <AppText accessibilityRole={message.retryMessage ? 'alert' : undefined} style={styles.message}>{message.text}</AppText>
                {message.retryMessage ? <Pressable accessibilityRole="button" disabled={hasPendingRequest} onPress={() => { void sendMessage(message.retryMessage, message.id); }}><AppText weight="bold" color={palette.blue}>Retry message</AppText></Pressable> : null}
                {message.sources?.length ? (
                  <View style={styles.sourceList}>
                    <AppText weight="bold" color={palette.muted} style={styles.sourceHeading}>Sources</AppText>
                    {message.sources.map((source, index) => (
                      <Pressable
                        key={`${source.title}-${index}`}
                        accessibilityRole={source.url ? 'link' : 'text'}
                        disabled={!source.url}
                        onPress={() => { if (source.url) void Linking.openURL(source.url).catch(() => setOperationError('Could not open this source link.')); }}
                        style={({ pressed }) => [styles.sourceItem, pressed && styles.pressed]}>
                        <AppText color={source.url ? palette.blueText : palette.muted} style={styles.sourceText} numberOfLines={2}>
                          [{index + 1}] {source.title}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <View key={message.id} style={styles.userBubble}>
              <AppText color={palette.surface} style={styles.message}>{message.text}</AppText>
            </View>
          ))}
        </View>

        {isSending ? <ActivityIndicator accessibilityLabel="AI is thinking" color={palette.blue} /> : null}
        {activeConversation?.messages.length === 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.suggestionScroll}
            contentContainerStyle={styles.suggestions}>
            {suggestions.map((suggestion) => (
              <Pressable
                key={suggestion}
                accessibilityRole="button"
                disabled={!!sendingConversationId}
                onPress={() => { void sendMessage(suggestion); }}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                <AppIcon name="sparkle" color={palette.blue} size={21} />
                <AppText weight="bold" style={styles.suggestionText}>{suggestion}</AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </ScrollView>

      <Modal visible={historyOpen} transparent animationType="fade" onRequestClose={() => setHistoryOpen(false)} statusBarTranslucent>
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Close conversation history" onPress={() => setHistoryOpen(false)} style={styles.scrim} />
          <View style={styles.historyPanel}>
            <View style={styles.historyHeader}>
              <View>
                <AppText weight="extraBold" style={styles.historyTitle}>Conversations</AppText>
                <AppText color={palette.muted} style={styles.historyCount}>{conversations.length} chats</AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setHistoryOpen(false)} style={styles.smallButton}>
                <AppIcon name="close" size={23} />
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={createNewChat} style={({ pressed }) => [styles.newChatButton, pressed && styles.pressed]}>
              <AppIcon name="plus" color="white" size={22} />
              <AppText weight="bold" color="white" style={styles.newChatText}>New chat</AppText>
            </Pressable>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.historyList}>
              {conversations.map((conversation) => {
                const selected = conversation.id === activeId;
                return (
                  <View key={conversation.id} style={[styles.historyItem, selected && styles.historyItemActive]}>
                    <Pressable accessibilityRole="button" onPress={() => openConversation(conversation.id)} style={styles.historyMain}>
                      <AppText weight="bold" style={styles.conversationTitle} numberOfLines={1}>{conversation.title}</AppText>
                      <AppText color={palette.muted} style={styles.conversationPreview} numberOfLines={2}>{conversation.preview}</AppText>
                      <AppText color={palette.muted} style={styles.conversationTime}>{conversation.updatedAt}</AppText>
                    </Pressable>
                    <View style={styles.historyActions}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${conversation.title}`} onPress={() => beginRename(conversation)} style={styles.actionButton}>
                        <AppIcon name="edit" color={palette.blue} size={19} />
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${conversation.title}`} disabled={hasPendingRequest} onPress={() => requestDelete(conversation.id)} style={styles.actionButton}>
                        <AppIcon name="trash" color={palette.danger} size={19} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={!!renameId} transparent animationType="fade" onRequestClose={() => setRenameId(null)}>
        <View style={styles.dialogScrim}>
          <View style={styles.dialog}>
            <AppText weight="extraBold" style={styles.dialogTitle}>Rename conversation</AppText>
            <TextInput
              autoFocus
              accessibilityLabel="Conversation name"
              value={renameValue}
              onChangeText={setRenameValue}
              onSubmitEditing={saveRename}
              returnKeyType="done"
              maxLength={60}
              selectionColor={palette.blue}
              style={styles.renameInput}
            />
            <View style={styles.dialogActions}>
              <Pressable onPress={() => { setRenameId(null); setHistoryOpen(true); }} style={styles.secondaryDialogButton}>
                <AppText weight="bold">Cancel</AppText>
              </Pressable>
              <Pressable disabled={!renameValue.trim()} onPress={saveRename} style={[styles.primaryDialogButton, !renameValue.trim() && styles.disabledButton]}>
                <AppText weight="bold" color="white">Save</AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!deleteId} transparent animationType="fade" onRequestClose={() => { if (!deleting) setDeleteId(null); }}>
        <View style={styles.dialogScrim}>
          <View style={styles.dialog}>
            <View style={styles.deleteIcon}><AppIcon name="trash" color={palette.danger} size={25} /></View>
            <AppText weight="extraBold" style={styles.dialogTitle}>Delete conversation?</AppText>
            <AppText color={palette.muted} style={styles.dialogBody}>This clears the conversation here and its server session. This cannot be undone.</AppText>
            {operationError ? <AppText accessibilityRole="alert" color={palette.danger}>{operationError}</AppText> : null}
            <View style={styles.dialogActions}>
              <Pressable disabled={deleting} onPress={() => { setDeleteId(null); setHistoryOpen(true); }} style={styles.secondaryDialogButton}>
                <AppText weight="bold">Cancel</AppText>
              </Pressable>
              <Pressable disabled={deleting} onPress={() => { void confirmDelete(); }} style={styles.deleteButton}>
                <AppText weight="bold" color="white">{deleting ? 'Deleting…' : 'Delete'}</AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { flex: 1, paddingHorizontal: 0, paddingTop: 0, gap: 0, overflow: 'hidden' },
  header: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 8 },
  headerButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.surface, borderWidth: 1, borderColor: '#E5EDF7', alignItems: 'center', justifyContent: 'center', shadowColor: palette.navy, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  headerCopy: { flex: 1, alignItems: 'center', minWidth: 0, paddingHorizontal: 8 },
  title: { fontSize: 18, lineHeight: 23, letterSpacing: -0.25 },
  statusRow: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.teal },
  status: { maxWidth: 170, fontSize: 12, lineHeight: 16 },
  blueGlow: { position: 'absolute', width: 320, height: 320, borderRadius: 160, backgroundColor: '#DCE8FF80', left: -170, top: -130 },
  tealGlow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, backgroundColor: '#D5F7F180', right: -190, bottom: 10 },
  chatContent: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 26 },
  messages: { gap: 18 },
  aiRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  aiAvatar: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0, shadowColor: palette.blue, shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 7 }, elevation: 4 },
  aiBubble: { flex: 1, backgroundColor: palette.surface, borderRadius: 22, borderBottomLeftRadius: 7, paddingHorizontal: 18, paddingVertical: 16, shadowColor: palette.navy, shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  userBubble: { maxWidth: '84%', alignSelf: 'flex-end', borderRadius: 22, borderBottomRightRadius: 7, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: palette.blue, shadowColor: palette.blue, shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  message: { fontSize: 16, lineHeight: 24 },
  sourceList: { gap: 6, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.line },
  sourceHeading: { fontSize: 12, lineHeight: 16 },
  sourceItem: { alignSelf: 'flex-start' },
  sourceText: { fontSize: 12, lineHeight: 17 },
  suggestionScroll: { marginHorizontal: -20, marginTop: 20, flexGrow: 0 },
  suggestions: { gap: 12, paddingHorizontal: 20 },
  suggestion: { minHeight: 48, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, backgroundColor: palette.surface, borderWidth: 1, borderColor: '#E2EAF5', shadowColor: palette.navy, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  suggestionText: { fontSize: 15, lineHeight: 20 },
  composerArea: { width: '100%', maxWidth: 440 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  composer: { flex: 1, minHeight: 48, borderWidth: 1, borderColor: '#D9E3F099', borderRadius: 24, backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'center', padding: 3 },
  messageInput: { flex: 1, minWidth: 0, height: 42, paddingHorizontal: 16, paddingVertical: 0, fontFamily: fonts.regular, fontSize: 15, color: palette.navy, textAlignVertical: 'center', includeFontPadding: false },
  sendButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center', shadowColor: palette.blue, shadowOpacity: 0.16, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sendButtonDisabled: { backgroundColor: '#DFE7F2', shadowOpacity: 0, elevation: 0 },
  disclaimer: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 7, marginTop: 10, paddingHorizontal: 8 },
  disclaimerText: { flex: 1, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  pressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
  modalRoot: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#142D4E70' },
  historyPanel: { width: '88%', maxWidth: 390, height: '100%', backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? 62 : 34, paddingHorizontal: 20, paddingBottom: 24, shadowColor: '#000', shadowOpacity: 0.24, shadowRadius: 24, shadowOffset: { width: -10, height: 0 }, elevation: 18 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyTitle: { fontSize: 26, lineHeight: 32 },
  historyCount: { fontSize: 13, marginTop: 3 },
  smallButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  newChatButton: { minHeight: 54, borderRadius: 18, backgroundColor: palette.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 24 },
  newChatText: { fontSize: 16 },
  historyList: { gap: 12, paddingTop: 18, paddingBottom: 32 },
  historyItem: { borderRadius: 20, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, padding: 14 },
  historyItemActive: { borderColor: '#B9CFFF', backgroundColor: palette.blueTint },
  historyMain: { paddingRight: 4 },
  conversationTitle: { fontSize: 15, lineHeight: 20, paddingRight: 72 },
  conversationPreview: { fontSize: 13, lineHeight: 18, marginTop: 5, paddingRight: 72 },
  conversationTime: { fontSize: 11, marginTop: 8 },
  historyActions: { position: 'absolute', right: 10, top: 10, flexDirection: 'row', gap: 4 },
  actionButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#FFFFFFB8', alignItems: 'center', justifyContent: 'center' },
  dialogScrim: { flex: 1, backgroundColor: '#142D4E70', justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 360, borderRadius: 24, backgroundColor: palette.surface, padding: 22, gap: 18 },
  dialogTitle: { fontSize: 21, lineHeight: 27 },
  dialogBody: { fontSize: 14, lineHeight: 21 },
  renameInput: { height: 54, borderRadius: 16, borderWidth: 1, borderColor: '#B9CFFF', backgroundColor: palette.bg, paddingHorizontal: 16, fontFamily: fonts.regular, fontSize: 16, color: palette.navy },
  dialogActions: { flexDirection: 'row', gap: 10 },
  secondaryDialogButton: { flex: 1, height: 50, borderRadius: 16, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  primaryDialogButton: { flex: 1, height: 50, borderRadius: 16, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
  deleteButton: { flex: 1, height: 50, borderRadius: 16, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { opacity: 0.45 },
  deleteIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FDEAEA', alignItems: 'center', justifyContent: 'center' },
});


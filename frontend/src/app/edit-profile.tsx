import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackButton, FormButton, FormField, FormNotice, FormScreen, FormSelect, isEmail } from '@/components/account-form';
import { AppIcon, AppText, palette } from '@/components/covid-ui';
import { GradientBackground } from '@/components/gradient-background';
import { profileInitials, useProfilePreview } from '@/context/profile-preview';
import { useAppTheme, useThemedStyles } from '@/context/theme';

export default function EditProfileScreen() {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const { profile, saveProfile } = useProfilePreview();
  const [draft, setDraft] = useState({ ...profile });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const verified = profile.verified && draft.email.trim() === profile.email;
  const leave = () => router.canGoBack() ? router.back() : router.replace('/profile');

  async function choosePhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.3, base64: true });
      if (!result.canceled && result.assets[0]) {
        const image = result.assets[0];
        if (!image.base64 || image.base64.length > 1_500_000) { setPhotoError('Choose a smaller image (under 1 MB).'); return; }
        setDraft((current) => ({ ...current, photoUri: `data:${image.mimeType || 'image/jpeg'};base64,${image.base64}` }));
      }
    } catch {
      setPhotoError('The photo library could not be opened. Please try again.');
    }
  }

  async function save() {
    if (saving) return;
    setSubmitted(true);
    if (!draft.name.trim() || !isEmail(draft.email)) return;
    setSaving(true); setSaveError(null);
    try {
      await saveProfile({ ...draft, name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim(), verified });
      leave();
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not save changes. Please retry.'); }
    finally { setSaving(false); }
  }

  return (
    <FormScreen top={54} inset={20} footer={
      <>
        <FormButton title="Cancel" secondary disabled={saving} onPress={leave} style={styles.cancel} />
        <FormButton title="Save changes" icon="check" loading={saving} onPress={() => { void save(); }} style={styles.save} />
      </>
    }>
      <View style={styles.header}>
        <BackButton onPress={leave} />
        <AppText weight="extraBold" style={styles.title}>Edit profile</AppText>
      </View>

      <View style={styles.avatarArea}>
        <View style={styles.avatar}>
          <GradientBackground colors={['#2563EB', '#0F9A95']} radius={60} />
          {draft.photoUri ? <Image source={{ uri: draft.photoUri }} contentFit="cover" style={styles.avatarImage} /> : <AppText weight="bold" color="white" style={styles.initials}>{profileInitials(draft.name)}</AppText>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose profile photo" onPress={choosePhoto} style={styles.camera}><AppIcon name="camera" color="white" size={22} /></Pressable>
      </View>
      <View style={styles.photoActions}>
        <Pressable accessibilityRole="button" onPress={choosePhoto}><AppText weight="semibold" color={palette.blue} style={styles.photoAction}>Change photo</AppText></Pressable>
        <View style={styles.separator} />
        <Pressable accessibilityRole="button" onPress={() => setDraft((current) => ({ ...current, photoUri: null }))}><AppText weight="semibold" color={palette.muted} style={styles.photoAction}>Remove</AppText></Pressable>
      </View>

      <AppText weight="bold" color={palette.muted} style={styles.sectionLabel}>PERSONAL INFORMATION</AppText>
      {saveError ? <AppText accessibilityRole="alert" color={palette.danger}>{saveError}</AppText> : null}
      <AppText color={palette.muted}>Name and email update your account. Photo, phone, region and language preferences stay on this device. Language selection does not translate this preview.</AppText>
      <View style={styles.fields}>
        <FormField label="Full name" icon="user" value={draft.name} onChangeText={(name) => setDraft((current) => ({ ...current, name }))} autoComplete="name" autoCapitalize="words" error={submitted && !draft.name.trim() ? 'Enter your full name.' : undefined} />
        <FormField label="Email" icon="mail" value={draft.email} onChangeText={(email) => setDraft((current) => ({ ...current, email }))} autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={submitted && !isEmail(draft.email) ? 'Enter a valid email address.' : undefined} note={verified ? <View style={styles.verified}><AppIcon name="check" color={palette.tealText} size={15} /><AppText weight="bold" color={palette.tealText} style={styles.note}>Verified</AppText></View> : undefined} />
        <FormField label="Phone" icon="bell" placeholder="Add a phone number" value={draft.phone} onChangeText={(phone) => setDraft((current) => ({ ...current, phone }))} keyboardType="phone-pad" autoComplete="tel" note={<AppText color={palette.muted} style={styles.note}>Optional</AppText>} />
        <FormSelect label="Region for statistics" value={draft.region} icon="location" options={['Global', 'Africa', 'Americas', 'Asia', 'Europe', 'Oceania']} onChange={(region) => setDraft((current) => ({ ...current, region }))} />
        <FormSelect label="Language" value={draft.language} icon="globe" options={['English', 'Myanmar', 'Spanish', 'French', 'Chinese']} onChange={(language) => setDraft((current) => ({ ...current, language }))} />
      </View>
      {photoError ? <FormNotice title="Photo unavailable" message={photoError} onClose={() => setPhotoError(null)} /> : null}
    </FormScreen>
  );
}

const baseStyles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  avatarArea: { width: 120, height: 120, alignSelf: 'center', marginTop: 16 },
  avatar: { width: 120, height: 120, borderRadius: 60, borderWidth: 5, borderColor: palette.blueTint, alignItems: 'center', justifyContent: 'center', shadowColor: palette.blue, shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  avatarImage: { width: 110, height: 110, borderRadius: 55 },
  initials: { fontSize: 38, lineHeight: 46 },
  camera: { position: 'absolute', bottom: 2, right: 0, width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'white', backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  photoActions: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 14, marginTop: 18 },
  photoAction: { fontSize: 14, lineHeight: 20 },
  separator: { width: 1, height: 18, backgroundColor: '#D8E3F2' },
  sectionLabel: { fontSize: 12, lineHeight: 18, letterSpacing: 0.5, marginTop: 30, marginLeft: 4, marginBottom: 16 },
  fields: { gap: 16 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  note: { fontSize: 12, lineHeight: 18 },
  cancel: { flex: 1 },
  save: { flex: 2 },
});


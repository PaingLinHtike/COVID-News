import { useState, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  TextInput, View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { AppIcon, AppText, commonStyles, fonts, palette, type IconName } from './covid-ui';
import { useAppTheme, useThemedStyles } from '@/context/theme';

export function FormScreen({ children, decoration, footer, top = 60, inset = 24 }: PropsWithChildren<{
  decoration?: 'signin' | 'signup'; footer?: ReactNode; top?: number; inset?: number;
}>) {
  const { palette, resolvedMode } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {decoration ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height={440} viewBox="0 0 393 440" preserveAspectRatio="xMidYMin slice">
          <Defs>
            <RadialGradient id="account-blue"><Stop offset="0" stopColor={resolvedMode === 'dark' ? '#172A4A' : '#DCE8FF'} /><Stop offset="1" stopColor={palette.blueTint} stopOpacity={0.45} /></RadialGradient>
            <RadialGradient id="account-teal"><Stop offset="0" stopColor={resolvedMode === 'dark' ? '#123A37' : '#CBF1EA'} /><Stop offset="1" stopColor={palette.tealTint} stopOpacity={0.55} /></RadialGradient>
          </Defs>
          <Circle cx={decoration === 'signin' ? 320 : 360} cy={40} r={190} fill="url(#account-blue)" />
          <Circle cx={decoration === 'signin' ? -10 : 65} cy={decoration === 'signin' ? 250 : 30} r={decoration === 'signin' ? 130 : 190} fill="url(#account-teal)" />
        </Svg>
      </View> : null}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={insets.top}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <View style={[styles.content, { paddingTop: Math.max(16, top - insets.top), paddingHorizontal: inset, paddingBottom: Math.max(40, insets.bottom + 16) }]}>
            {children}
          </View>
        </ScrollView>
        {footer ? <View style={[styles.footer, { paddingBottom: Math.max(26, insets.bottom) }]}><View style={styles.footerInner}>{footer}</View></View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function FormField({ label, icon, note, password = false, error, ...input }: TextInputProps & {
  label: string; icon: IconName; note?: ReactNode; password?: boolean; error?: string;
}) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}><AppText weight="semibold" style={styles.label}>{label}</AppText>{note}</View>
      <View style={[styles.inputBox, focused && styles.inputFocused, !!error && styles.inputError]}>
        <AppIcon name={icon} size={21} color={palette.muted} />
        <TextInput
          {...input}
          accessibilityLabel={label}
          secureTextEntry={password && !visible}
          autoCapitalize={password ? 'none' : input.autoCapitalize}
          autoCorrect={password ? false : input.autoCorrect}
          placeholderTextColor="#708199"
          selectionColor={palette.blue}
          underlineColorAndroid="transparent"
          onFocus={(event) => { setFocused(true); input.onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); input.onBlur?.(event); }}
          style={[styles.input, input.style]}
        />
        {password ? <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'} onPress={() => setVisible(!visible)} style={styles.eye}>
          <AppIcon name={visible ? 'eyeOff' : 'eye'} color={palette.muted} size={22} />
        </Pressable> : null}
      </View>
      {error ? <AppText accessibilityLiveRegion="polite" color={palette.danger} style={styles.error}>{error}</AppText> : null}
    </View>
  );
}

export function FormButton({ title, onPress, secondary = false, icon, style, loading = false, disabled = false }: {
  title: string; onPress: () => void; secondary?: boolean; icon?: IconName; style?: ViewStyle; loading?: boolean; disabled?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  return <Pressable accessibilityRole="button" disabled={loading || disabled} accessibilityState={{ disabled: loading || disabled, busy: loading }} onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, style, (loading || disabled) && { opacity: 0.6 }, pressed && commonStyles.pressed]}>
    {loading ? <ActivityIndicator color={secondary ? palette.blue : 'white'} /> : null}
    {icon ? <AppIcon name={icon} color={secondary ? palette.navy : 'white'} size={21} /> : null}
    <AppText weight="bold" color={secondary ? palette.navy : 'white'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.buttonLabel}>{title}</AppText>
  </Pressable>;
}

export function FormCheckbox({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) {
  const styles = useThemedStyles(baseStyles);
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={onChange} hitSlop={6} style={[styles.checkbox, value && styles.checkboxChecked]}>
    {value ? <AppIcon name="check" color="white" size={18} /> : null}
  </Pressable>;
}

export function BackButton({ onPress }: { onPress: () => void }) {
  const styles = useThemedStyles(baseStyles);
  return <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} style={styles.back}><AppIcon name="chevronLeft" size={26} /></Pressable>;
}

export function FormNotice({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  return <Modal transparent visible animationType="fade" onRequestClose={onClose}>
    <View style={styles.scrim}>
      <View accessibilityViewIsModal style={styles.dialog}>
        <AppText weight="bold" style={styles.dialogTitle}>{title}</AppText>
        <AppText color={palette.muted} style={styles.dialogMessage}>{message}</AppText>
        <FormButton title="Got it" onPress={onClose} />
      </View>
    </View>
  </Modal>;
}

export function FormSelect({ label, value, icon, options, onChange }: {
  label: string; value: string; icon: IconName; options: string[]; onChange: (value: string) => void;
}) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const [open, setOpen] = useState(false);
  return <View style={styles.field}>
    <AppText weight="semibold" style={styles.label}>{label}</AppText>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={styles.inputBox}>
      <AppIcon name={icon} color={palette.muted} size={21} />
      <AppText style={styles.selectText}>{value}</AppText>
      <AppIcon name="chevronDown" color={palette.muted} size={21} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <AppText weight="bold" style={styles.dialogTitle}>{label}</AppText>
          <ScrollView style={{ maxHeight: 320 }}>
            {options.map((option) => <Pressable key={option} accessibilityRole="radio" accessibilityLabel={option} accessibilityState={{ checked: value === option }} onPress={() => { onChange(option); setOpen(false); }} style={styles.option}>
              <AppText weight={value === option ? 'bold' : 'regular'} style={styles.selectText}>{option}</AppText>
              {value === option ? <AppIcon name="check" color={palette.blue} size={20} /> : null}
            </Pressable>)}
          </ScrollView>
          <FormButton title="Cancel" secondary onPress={() => setOpen(false)} />
        </View>
      </View>
    </Modal>
  </View>;
}

export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const baseStyles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: palette.bg },
  scroll: { flexGrow: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 440, alignSelf: 'center' },
  footer: { borderTopWidth: 1, borderColor: palette.line, backgroundColor: 'white', paddingTop: 12, paddingHorizontal: 20 },
  footerInner: { width: '100%', maxWidth: 400, alignSelf: 'center', flexDirection: 'row', gap: 12 },
  field: { gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 14, lineHeight: 20 },
  inputBox: { minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: '#D8E3F2', borderRadius: 16, backgroundColor: 'white', shadowColor: palette.navy, shadowOpacity: 0.025, shadowRadius: 3, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  inputFocused: { borderColor: palette.blue },
  inputError: { borderColor: palette.danger },
  input: { flex: 1, minWidth: 0, height: 55, paddingVertical: 0, paddingHorizontal: 0, color: palette.navy, fontFamily: fonts.regular, fontSize: 16, includeFontPadding: false },
  eye: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 12, lineHeight: 17 },
  button: { minHeight: 56, borderRadius: 18, backgroundColor: palette.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, shadowColor: palette.blue, shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 9 }, elevation: 4 },
  buttonLabel: { fontSize: 18, lineHeight: 24, flexShrink: 1, textAlign: 'center' },
  secondaryButton: { backgroundColor: 'white', borderWidth: 1, borderColor: '#D8E3F2', shadowOpacity: 0, elevation: 0 },
  checkbox: { width: 24, height: 24, borderWidth: 1, borderColor: '#8395AD', backgroundColor: 'white', borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: palette.blue, borderColor: palette.blue },
  back: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'white', borderWidth: 1, borderColor: '#E5EDF7', alignItems: 'center', justifyContent: 'center', shadowColor: palette.navy, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  scrim: { flex: 1, backgroundColor: '#142D4E66', justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 360, maxHeight: '85%', padding: 24, borderRadius: 24, backgroundColor: 'white', gap: 20 },
  dialogTitle: { fontSize: 20, lineHeight: 26 },
  dialogMessage: { fontSize: 15, lineHeight: 23 },
  selectText: { flex: 1, fontSize: 16, lineHeight: 22 },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderColor: palette.line },
});


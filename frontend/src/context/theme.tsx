import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';

export const lightPalette = {
  navy: '#142D4E', accentNavy: '#142D4E', blue: '#2563EB', blueText: '#1D4ED8', teal: '#14B8A6', tealText: '#0F766E',
  bg: '#F8FAFC', surface: '#FFFFFF', onAccent: '#FFFFFF', line: '#E2E8F0', blueTint: '#EAF1FF', tealTint: '#E6F8F5',
  ink: '#2B3B52', muted: '#5B6B82', danger: '#C81E1E', dangerTint: '#FDEAEA', amberTint: '#FEF3C7',
  amberText: '#784A00', overlay: '#142D4E70', inputLine: '#D8E3F2', disabled: '#DFE7F2',
} as const;

export const darkPalette: AppPalette = {
  navy: '#EAF2FF', accentNavy: '#142D4E', blue: '#7AA7FF', blueText: '#9DBBFF', teal: '#36D6C5', tealText: '#70E3D6',
  bg: '#09111F', surface: '#111C2E', onAccent: '#FFFFFF', line: '#2A3A52', blueTint: '#172A4A', tealTint: '#123A37',
  ink: '#D5E0EF', muted: '#9FB0C8', danger: '#FB7185', dangerTint: '#3A1C28', amberTint: '#3B2F16',
  amberText: '#F5C26B', overlay: '#020617B8', inputLine: '#344761', disabled: '#334155',
};

export type AppPalette = { [K in keyof typeof lightPalette]: string };

const storageKey = 'covid.theme.v1';
const ThemeContext = createContext<{
  mode: ThemeMode; resolvedMode: 'light' | 'dark'; palette: AppPalette; setMode: (mode: ThemeMode) => Promise<void>;
} | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then((saved) => {
      if (active && (saved === 'system' || saved === 'light' || saved === 'dark')) setModeState(saved);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const setMode = useCallback(async (next: ThemeMode) => {
    const previous = mode;
    setModeState(next);
    try { await AsyncStorage.setItem(storageKey, next); }
    catch (error) { setModeState(previous); throw error; }
  }, [mode]);
  const resolvedMode = mode === 'system' ? system : mode;
  const value = useMemo(() => ({ mode, resolvedMode, palette: resolvedMode === 'dark' ? darkPalette : lightPalette, setMode }), [mode, resolvedMode, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('ThemeProvider is required');
  return value;
}

// Some semantic tokens intentionally share a light-mode value. Keep the first
// match so text navy remains readable; background navy is handled separately.
const colorKeys = new Map<string, keyof AppPalette>();
Object.entries(lightPalette).forEach(([key, value]) => {
  const normalized = value.toUpperCase();
  if (!colorKeys.has(normalized)) colorKeys.set(normalized, key as keyof AppPalette);
});
const aliases: Record<string, keyof AppPalette> = {
  '#D8E3F2': 'inputLine', '#E5EDF7': 'line', '#E2EAF5': 'line', '#DAE4F0': 'line', '#C6D3E7': 'muted',
  '#E8EEF7': 'blueTint', '#FDEAEA': 'dangerTint', '#FFF0D6': 'amberTint', '#784A00': 'amberText',
  '#B9CFFF': 'blue', '#DFE7F2': 'disabled', '#8395AD': 'muted', '#8192AA': 'muted',
};

export function resolveThemeColor(value: string | undefined, palette: AppPalette, property = 'color') {
  if (!value) return value;
  if (property === 'color' && (value.toLowerCase() === 'white' || value.toUpperCase() === '#FFFFFF')) return '#FFFFFF';
  if (property === 'backgroundColor' && (value.toLowerCase() === 'white' || value.toUpperCase() === '#FFFFFF')) return palette.surface;
  const key = colorKeys.get(value.toUpperCase()) ?? aliases[value.toUpperCase()];
  if (property === 'backgroundColor' && key === 'navy') return palette.accentNavy;
  return key ? palette[key] : value;
}

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };
export function useThemedStyles<T extends NamedStyles<T>>(base: T): T {
  const { palette, resolvedMode } = useAppTheme();
  return useMemo(() => {
    if (resolvedMode === 'light') return base;
    return Object.fromEntries(Object.entries(base).map(([name, registered]) => {
      const style = StyleSheet.flatten(registered) ?? {};
      const mapped = Object.fromEntries(Object.entries(style).map(([property, value]) => {
        if (typeof value === 'string' && /color$/i.test(property)) return [property, resolveThemeColor(value, palette, property)];
        return [property, value];
      }));
      return [name, mapped];
    })) as T;
  }, [base, palette, resolvedMode]);
}

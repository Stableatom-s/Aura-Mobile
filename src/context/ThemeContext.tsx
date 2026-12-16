import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'dark' | 'light' | 'auto';
export type FontSizeKey = 'small' | 'medium' | 'large';

export interface FontScaleConfig {
  scale: number;
  caption: number;
  body: number;
  subheading: number;
  title: number;
  header: number;
}

const FONT_PRESETS: Record<FontSizeKey, FontScaleConfig> = {
  small: { scale: 0.88, caption: 11, body: 13, subheading: 14, title: 18, header: 22 },
  medium: { scale: 1.0, caption: 12, body: 15, subheading: 16, title: 20, header: 26 },
  large: { scale: 1.15, caption: 14, body: 17, subheading: 18, title: 23, header: 30 },
};

export const ACCENT_PRESETS = [
  { id: 'indigo', color: '#6366F1' },
  { id: 'purple', color: '#9333EA' },
  { id: 'pink', color: '#EC4899' },
  { id: 'blue', color: '#3B82F6' },
  { id: 'teal', color: '#10B981' },
  { id: 'orange', color: '#F59E0B' },
];

const VALID_THEMES: ThemeMode[] = ['dark', 'light', 'auto'];
const VALID_FONTS: FontSizeKey[] = ['small', 'medium', 'large'];

const STORAGE_KEYS = {
  THEME: '@aura_theme_mode',
  ACCENT: '@aura_accent_color',
  FONT_SIZE: '@aura_font_size',
};

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  fontSize: FontSizeKey;
  setFontSize: (size: FontSizeKey) => void;
  hydratePreferences: (prefs?: {
    theme?: string;
    accentColor?: string;
    fontSize?: string;
  }) => void;
  fonts: FontScaleConfig;
  colors: {
    background: string;
    surface: string;
    surfaceSecondary: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentTint: string;
  };
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [accentColor, setAccentColorState] = useState<string>('#6366F1');
  const [fontSize, setFontSizeState] = useState<FontSizeKey>('medium');

  useEffect(() => {
    (async () => {
      try {
        const [savedTheme, savedAccent, savedFont] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.THEME),
          AsyncStorage.getItem(STORAGE_KEYS.ACCENT),
          AsyncStorage.getItem(STORAGE_KEYS.FONT_SIZE),
        ]);

        if (savedTheme && VALID_THEMES.includes(savedTheme as ThemeMode)) {
          setThemeState(savedTheme as ThemeMode);
        }
        if (savedAccent && typeof savedAccent === 'string' && savedAccent.trim().length > 0) {
          setAccentColorState(savedAccent);
        }
        if (savedFont && VALID_FONTS.includes(savedFont as FontSizeKey)) {
          setFontSizeState(savedFont as FontSizeKey);
        }
      } catch (err) {
        console.warn('Failed to load theme preferences from storage:', err);
      }
    })();
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    if (!VALID_THEMES.includes(mode)) return;
    setThemeState(mode);
    AsyncStorage.setItem(STORAGE_KEYS.THEME, mode).catch(() => {});
  }, []);

  const setAccentColor = useCallback((color: string) => {
    if (!color) return;
    setAccentColorState(color);
    AsyncStorage.setItem(STORAGE_KEYS.ACCENT, color).catch(() => {});
  }, []);

  const setFontSize = useCallback((size: FontSizeKey) => {
    if (!VALID_FONTS.includes(size)) return;
    setFontSizeState(size);
    AsyncStorage.setItem(STORAGE_KEYS.FONT_SIZE, size).catch(() => {});
  }, []);

  const hydratePreferences = useCallback(
    (prefs?: { theme?: string; accentColor?: string; fontSize?: string }) => {
      if (!prefs) return;
      if (prefs.theme && VALID_THEMES.includes(prefs.theme as ThemeMode)) {
        setTheme(prefs.theme as ThemeMode);
      }
      if (prefs.accentColor && prefs.accentColor.trim().length > 0) {
        setAccentColor(prefs.accentColor);
      }
      if (prefs.fontSize && VALID_FONTS.includes(prefs.fontSize as FontSizeKey)) {
        setFontSize(prefs.fontSize as FontSizeKey);
      }
    },
    [setTheme, setAccentColor, setFontSize]
  );

  const colors = useMemo(() => {
    const isDark = theme === 'auto' ? systemScheme !== 'light' : theme === 'dark';
    return {
      background: isDark ? '#070914' : '#F8FAFC',
      surface: isDark ? '#0E1325' : '#FFFFFF',
      surfaceSecondary: isDark ? '#161C36' : '#F1F5F9',
      border: isDark ? '#181F3B' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#8A8FAD' : '#475569',
      textMuted: isDark ? '#5C6587' : '#94A3B8',
      accent: accentColor,
      accentTint: `${accentColor}1A`,
    };
  }, [theme, systemScheme, accentColor]);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      accentColor,
      setAccentColor,
      fontSize,
      setFontSize,
      hydratePreferences,
      fonts: FONT_PRESETS[fontSize],
      colors,
    }),
    [theme, setTheme, accentColor, setAccentColor, fontSize, setFontSize, hydratePreferences, colors]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used within a ThemeProvider');
  }
  return context;
}
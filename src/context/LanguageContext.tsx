import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TRANSLATIONS, SupportedLanguage, LANGUAGES_LIST } from '@/constants/translations';

interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  hydrateLanguage: (lang?: string) => void;
  t: (key: string) => string;
}

const STORAGE_KEY = '@aura_selected_language';
const VALID_CODES: string[] = LANGUAGES_LIST.map((l) => l.code);

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  hydrateLanguage: () => {},
  t: (key: string) => key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<SupportedLanguage>('en');

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved && VALID_CODES.includes(saved)) {
          setLanguageState(saved as SupportedLanguage);
        }
      } catch (e) {
        console.warn('AsyncStorage load language error:', e);
      }
    })();
  }, []);

  const setLanguage = useCallback((newLang: SupportedLanguage) => {
    const resolvedLang: SupportedLanguage = VALID_CODES.includes(newLang) ? newLang : 'en';
    setLanguageState(resolvedLang);
    AsyncStorage.setItem(STORAGE_KEY, resolvedLang).catch((err) =>
      console.warn('AsyncStorage save error:', err)
    );
  }, []);

  const hydrateLanguage = useCallback(
    (lang?: string) => {
      if (lang && VALID_CODES.includes(lang)) {
        setLanguage(lang as SupportedLanguage);
      }
    },
    [setLanguage]
  );

  const t = useCallback(
    (key: string): string => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      if (dict && Object.prototype.hasOwnProperty.call(dict, key) && dict[key]) {
        return dict[key];
      }
      return TRANSLATIONS.en[key] || key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, hydrateLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext); 
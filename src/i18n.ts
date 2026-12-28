import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import ne from '../locales/ne.json';
import hi from '../locales/hi.json';
import type { Language } from './types';

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('dokan-bill-lang') : null;
const initialLang: Language =
  savedLang === 'en' || savedLang === 'hi' || savedLang === 'ne' ? savedLang : 'ne';

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ne: { translation: ne },
    hi: { translation: hi }
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false
  }
});

export function setAppLanguage(lang: Language): void {
  void i18n.changeLanguage(lang);
  try {
    localStorage.setItem('dokan-bill-lang', lang);
    document.documentElement.lang = lang;
  } catch {
    // ignore storage errors
  }
}

export default i18n;

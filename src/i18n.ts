import en from '@/locales/en.json'
import zh from '@/locales/zh-CN.json'
import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import { readAppearance } from '@/lib/appearance'

const initial = readAppearance()

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      'zh-CN': { translation: zh },
      en: { translation: en },
    },
    lng: initial.locale,
    fallbackLng: 'zh-CN',
    interpolation: { escapeValue: false },
    detection: { order: [], caches: [] },
  })

export default i18n

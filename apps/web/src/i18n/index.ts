import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en.json'
import ptBR from '../locales/pt-BR.json'

// Idiomas disponíveis. O padrão é pt-BR.
export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const

void i18n.use(initReactI18next).init({
  resources: {
    'pt-BR': { translation: ptBR },
    en: { translation: en },
  },
  lng: 'pt-BR',
  fallbackLng: 'pt-BR',
  interpolation: {
    // O React já escapa o HTML, não precisa escapar de novo
    escapeValue: false,
  },
})

// Mantém o atributo lang do <html> igual ao idioma ativo (leitores de tela usam isso)
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
})

export default i18n

import type { LessonLanguage } from '@chessforall/shared'

/** Language of the lesson texts for the site's current language. */
export function lessonLanguage(language: string): LessonLanguage {
  return language.startsWith('pt') ? 'pt-BR' : 'en'
}

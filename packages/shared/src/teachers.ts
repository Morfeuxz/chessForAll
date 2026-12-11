import type { TeacherStats } from './classroom.ts'

/** Languages a volunteer teacher can give classes in. */
export const TEACHER_LANGUAGES = ['pt', 'en', 'es'] as const
export type TeacherLanguage = (typeof TEACHER_LANGUAGES)[number]

export const TEACHER_BIO_MIN_LENGTH = 30
export const TEACHER_BIO_MAX_LENGTH = 500

/** pending: waiting for a moderator; approved: is a teacher; rejected: may apply again. */
export type TeacherStatus = 'pending' | 'approved' | 'rejected'

/** The signed-in member's own application to teach. */
export interface TeacherApplication {
  status: TeacherStatus
  bio: string
  languages: TeacherLanguage[]
  /** ISO 8601. */
  createdAt: string
  /** When a moderator decided (ISO 8601), or null. */
  decidedAt: string | null
  /** Moderator's note to the applicant (why it was rejected), or null. */
  note: string | null
}

/** GET /api/teachers/application */
export interface TeacherApplicationResponse {
  application: TeacherApplication | null
}

/** POST /api/teachers/application */
export interface TeacherApplicationRequest {
  bio: string
  languages: TeacherLanguage[]
}

/** An approved teacher, as everyone sees them. */
export interface TeacherInfo {
  username: string
  bio: string
  languages: TeacherLanguage[]
  /** Teacher since (ISO 8601). */
  since: string
  stats: TeacherStats
}

/** GET /api/teachers */
export interface TeachersResponse {
  teachers: TeacherInfo[]
}

/** Checks an application before sending it; null when it is fine. */
export function teacherApplicationError(request: Partial<TeacherApplicationRequest>): 'bio' | 'languages' | null {
  const bio = typeof request.bio === 'string' ? request.bio.trim() : ''
  if (bio.length < TEACHER_BIO_MIN_LENGTH || bio.length > TEACHER_BIO_MAX_LENGTH) return 'bio'
  const languages = request.languages
  if (
    !Array.isArray(languages) ||
    languages.length === 0 ||
    new Set(languages).size !== languages.length ||
    !languages.every((l) => (TEACHER_LANGUAGES as readonly string[]).includes(l))
  ) {
    return 'languages'
  }
  return null
}

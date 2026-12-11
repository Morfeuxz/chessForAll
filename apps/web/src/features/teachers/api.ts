import type { AgeResponse, ErrorResponse, TeacherApplication, TeacherApplicationRequest, TeacherApplicationResponse, TeachersResponse } from '@chessforall/shared'

export async function fetchApplication(): Promise<TeacherApplication | null | undefined> {
  const response = await fetch('/api/teachers/application').catch(() => null)
  if (!response?.ok) return undefined
  return ((await response.json()) as TeacherApplicationResponse).application
}

/** Sends the application; answers it, or the error code (needs_birth_year, adult_only...). */
export async function sendApplication(request: TeacherApplicationRequest): Promise<TeacherApplication | string> {
  const response = await fetch('/api/teachers/application', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  }).catch(() => null)
  if (!response) return 'failed'
  if (response.ok) return ((await response.json()) as TeacherApplicationResponse).application ?? 'failed'
  const body = (await response.json().catch(() => null)) as ErrorResponse | null
  return body?.error.code ?? 'failed'
}

export async function fetchAge(): Promise<AgeResponse | null> {
  const response = await fetch('/api/me/age').catch(() => null)
  return response?.ok ? ((await response.json()) as AgeResponse) : null
}

/** Saves the birth year (only once); answers the new age, or the error code. */
export async function sendBirthYear(birthYear: number): Promise<AgeResponse | string> {
  const response = await fetch('/api/me/age', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ birthYear }),
  }).catch(() => null)
  if (!response) return 'failed'
  if (response.ok) return (await response.json()) as AgeResponse
  const body = (await response.json().catch(() => null)) as ErrorResponse | null
  return body?.error.code ?? 'failed'
}

export async function fetchTeachers(): Promise<TeachersResponse['teachers'] | null> {
  const response = await fetch('/api/teachers').catch(() => null)
  return response?.ok ? ((await response.json()) as TeachersResponse).teachers : null
}

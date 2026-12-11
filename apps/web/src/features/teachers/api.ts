import type { TeacherApplication, TeacherApplicationRequest, TeacherApplicationResponse, TeachersResponse } from '@chessforall/shared'

export async function fetchApplication(): Promise<TeacherApplication | null | undefined> {
  const response = await fetch('/api/teachers/application').catch(() => null)
  if (!response?.ok) return undefined
  return ((await response.json()) as TeacherApplicationResponse).application
}

export async function sendApplication(request: TeacherApplicationRequest): Promise<TeacherApplication | null> {
  const response = await fetch('/api/teachers/application', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  }).catch(() => null)
  return response?.ok ? ((await response.json()) as TeacherApplicationResponse).application : null
}

export async function fetchTeachers(): Promise<TeachersResponse['teachers'] | null> {
  const response = await fetch('/api/teachers').catch(() => null)
  return response?.ok ? ((await response.json()) as TeachersResponse).teachers : null
}

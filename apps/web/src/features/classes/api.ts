import type { ClassesResponse, ClassReview, ClassReviewRequest, ClassReviewsResponse, CreateClassRequest, ErrorResponse } from '@chessforall/shared'

export async function fetchClasses(): Promise<ClassesResponse['classes'] | null> {
  const response = await fetch('/api/classes').catch(() => null)
  return response?.ok ? ((await response.json()) as ClassesResponse).classes : null
}

/** Opens a class; answers its id, or an error message from the server. */
export async function createClass(request: CreateClassRequest): Promise<{ id: string } | { error: string }> {
  const response = await fetch('/api/classes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  }).catch(() => null)
  if (!response) return { error: 'failed' }
  if (response.ok) return (await response.json()) as { id: string }
  const body = (await response.json().catch(() => null)) as ErrorResponse | null
  return { error: body?.error.code ?? 'failed' }
}

/** Answers null when it worked, or the error code. */
async function action(url: string, method: string, body?: object): Promise<string | null> {
  const response = await fetch(url, {
    method,
    ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  }).catch(() => null)
  if (!response) return 'failed'
  if (response.ok) return null
  const error = (await response.json().catch(() => null)) as ErrorResponse | null
  return error?.error.code ?? 'failed'
}

export const signUpForClass = (id: string, signUp: boolean) => action(`/api/classes/${encodeURIComponent(id)}/signup`, signUp ? 'POST' : 'DELETE')

export const startClass = (id: string) => action(`/api/classes/${encodeURIComponent(id)}/start`, 'POST')

export const reviewClass = (id: string, review: ClassReviewRequest) => action(`/api/classes/${encodeURIComponent(id)}/review`, 'POST', review)

export async function fetchTeacherReviews(username: string): Promise<ClassReview[] | null> {
  const response = await fetch(`/api/teachers/${encodeURIComponent(username)}/reviews`).catch(() => null)
  return response?.ok ? ((await response.json()) as ClassReviewsResponse).reviews : null
}

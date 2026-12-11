import type { ClassesResponse, CreateClassRequest, ErrorResponse } from '@chessforall/shared'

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

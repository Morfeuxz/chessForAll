/** Blocks or unblocks a member; answers whether it worked. */
export async function setBlocked(username: string, blocked: boolean): Promise<boolean> {
  const response = await fetch(`/api/blocks/${encodeURIComponent(username)}`, { method: blocked ? 'POST' : 'DELETE' }).catch(
    () => null,
  )
  return response?.ok ?? false
}

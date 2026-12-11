/** A chat message between the two players of a game. */
export interface ChatMessage {
  id: string
  gameId: string
  userId: string
  username: string
  /** Text after the filter (offensive words replaced by asterisks). */
  text: string
  /** Epoch ms of the server. */
  at: number
}

export interface ChatSendPayload {
  gameId: string
  text: string
}

export const CHAT_MAX_LENGTH = 200
/** At most this many messages per user and game in CHAT_RATE_WINDOW_MS. */
export const CHAT_RATE_LIMIT = 5
export const CHAT_RATE_WINDOW_MS = 10_000
/** Messages kept and sent when a player opens the game. */
export const CHAT_HISTORY_SIZE = 50

/**
 * Words hidden by the chat filter, in lower case and without accents. A starter
 * list; task G2.2 completes it (pt-BR and English).
 */
export const BLOCKED_WORDS: readonly string[] = [
  'arrombado',
  'caralho',
  'cuzao',
  'fdp',
  'foda',
  'porra',
  'puta',
  'viado',
  'vsf',
  'asshole',
  'bitch',
  'cunt',
  'fuck',
  'fucking',
  'shit',
]

/** Lower case without accents, so "Caralhô" and "caralho" are the same word. */
export const normalizeWord = (word: string) =>
  word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/**
 * Replaces each blocked word (a whole word, ignoring case and accents) with
 * asterisks of the same length. Other text is kept as typed.
 */
export function censorChat(text: string, words: readonly string[] = BLOCKED_WORDS): string {
  const blocked = new Set(words.map(normalizeWord))
  return text.replace(/[\p{L}\p{N}]+/gu, (word) => (blocked.has(normalizeWord(word)) ? '*'.repeat(word.length) : word))
}

/**
 * Cleans a message before sending: trims it and collapses runs of spaces and
 * line breaks. Answers null when nothing is left or it is too long.
 */
export function cleanChatText(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 0 && clean.length <= CHAT_MAX_LENGTH ? clean : null
}

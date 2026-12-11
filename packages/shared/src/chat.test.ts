import { describe, expect, it } from 'vitest'
import { censorChat, CHAT_MAX_LENGTH, cleanChatText } from './chat.ts'

describe('censorChat', () => {
  it('hides blocked words, ignoring case and accents', () => {
    expect(censorChat('que PORRA é essa')).toBe('que ***** é essa')
    expect(censorChat('Caralhô!')).toBe('*******!')
    expect(censorChat('fuck, shit')).toBe('****, ****')
  })

  it('only hides whole words', () => {
    expect(censorChat('computador e disputa')).toBe('computador e disputa')
    expect(censorChat('Shitake')).toBe('Shitake')
  })

  it('keeps everything else as typed', () => {
    expect(censorChat('Boa partida! gg 🙂')).toBe('Boa partida! gg 🙂')
  })

  it('takes another word list', () => {
    expect(censorChat('bad move', ['bad'])).toBe('*** move')
  })
})

describe('cleanChatText', () => {
  it('trims and collapses spaces', () => {
    expect(cleanChatText('  boa \n\n partida  ')).toBe('boa partida')
  })

  it('refuses empty, too long or non-text', () => {
    expect(cleanChatText('   ')).toBeNull()
    expect(cleanChatText('a'.repeat(CHAT_MAX_LENGTH + 1))).toBeNull()
    expect(cleanChatText(42)).toBeNull()
    expect(cleanChatText('a'.repeat(CHAT_MAX_LENGTH))).toHaveLength(CHAT_MAX_LENGTH)
  })
})

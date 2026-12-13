import { type ApiError, CHAT_MAX_LENGTH, type ChatMessage } from '@chessforall/shared'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'

const HIDDEN_KEY = 'chessforall.chatHidden'

type Props = {
  messages: ChatMessage[]
  myId: string
  /** Guests read the chat but cannot write. */
  canWrite: boolean
  send: (text: string) => Promise<ApiError | null>
}

/** Chat between the two players of an online game. Each player can hide it. */
export function GameChat({ messages, myId, canWrite, send }: Props) {
  const { t } = useTranslation()
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, hidden])

  function toggle() {
    setHidden((h) => {
      localStorage.setItem(HIDDEN_KEY, h ? '0' : '1')
      return !h
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    const failure = await send(text)
    setSending(false)
    if (failure) {
      setError(t(failure.code === 'rate_limited' ? 'chat.rateLimited' : failure.code === 'unauthorized' ? 'chat.off' : 'chat.failed'))
      return
    }
    setError(null)
    setText('')
  }

  return (
    <section aria-labelledby="chat-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 id="chat-title" className="text-sm font-semibold text-text-muted">
          {t('chat.title')}
        </h2>
        <button type="button" className="text-xs text-text-muted hover:underline" onClick={toggle}>
          {hidden ? t('chat.show') : t('chat.hide')}
        </button>
      </div>
      {!hidden && (
        <>
          <ol
            ref={listRef}
            aria-live="polite"
            className="flex max-h-48 min-h-16 flex-col gap-1 overflow-y-auto rounded-lg bg-surface-muted p-2 text-sm"
          >
            {messages.length === 0 && <li className="text-text-muted">{t('chat.empty')}</li>}
            {messages.map((m) => (
              <li key={m.id} className="break-words">
                <span className={`font-semibold ${m.userId === myId ? 'text-primary' : ''}`}>{m.username}:</span> {m.text}
              </li>
            ))}
          </ol>
          {canWrite ? (
            <form onSubmit={(e) => void submit(e)} className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={CHAT_MAX_LENGTH}
                aria-label={t('chat.placeholder')}
                placeholder={t('chat.placeholder')}
                className="min-h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-sm"
              />
              <Button type="submit" size="sm" disabled={sending || !text.trim()}>
                {t('chat.send')}
              </Button>
            </form>
          ) : (
            <p className="text-xs text-text-muted">{t('chat.guest')}</p>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}

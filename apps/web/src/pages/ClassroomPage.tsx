import { CHAT_MAX_LENGTH, CLASS_REVIEW_MAX_LENGTH, STANDARD_START_FEN } from '@chessforall/shared'
import { validateFen } from 'chess.js'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'
import { reviewClass } from '../features/classes/api'
import { ClassMedia } from '../features/classes/ClassMedia'
import { useClassroom } from '../features/classes/useClassroom'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { ReportDialog } from '../features/moderation/ReportDialog'

/** /aulas/:id: the class room. */
export function ClassroomPage() {
  const { id = '' } = useParams()
  const { user, loading } = useCurrentUser()
  const { t } = useTranslation()
  if (loading) return <Container className="py-10 text-center text-text-muted">{t('online.loading')}</Container>
  return <Room key={id} classId={id} username={user && !user.isGuest ? user.username : null} />
}

function Room({ classId, username }: { classId: string; username: string | null }) {
  const { t } = useTranslation()
  const room = useClassroom(classId, username)
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [reporting, setReporting] = useState<string | null>(null)
  const { state, status } = room

  if (status.kind === 'refused' || status.kind === 'closed') {
    const key = status.kind === 'closed' ? status.reason : status.code
    return (
      <Container className="py-10 sm:py-16">
        <Card className="mx-auto flex max-w-xl flex-col gap-3 text-center">
          <h1 className="text-2xl font-extrabold">{key === 'ended' ? t('classes.endedTitle') : t('classes.cannotEnter')}</h1>
          <p className="text-text-muted">{t(`classes.refused.${key}`, { defaultValue: t('classes.refused.other') })}</p>
          {key === 'ended' && state && !room.teacher && <ReviewForm classId={classId} />}
          <div className="flex justify-center gap-2">
            {key === 'needs_birth_year' && <Button to="/perfil">{t('classes.goProfile')}</Button>}
            {key === 'unauthorized' && <Button to="/entrar">{t('auth.signIn.title')}</Button>}
            <Button to="/aulas" variant="secondary">
              {t('classes.backToList')}
            </Button>
          </div>
        </Card>
      </Container>
    )
  }
  if (!state) return <Container className="py-10 text-center text-text-muted">{t('online.loading')}</Container>

  const arrows = state.arrows.map(([startSquare, endSquare]) => ({ startSquare, endSquare, color: 'rgba(34, 139, 34, 0.8)' }))

  return (
    <Container className="py-6 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="mx-auto flex w-full max-w-[min(100%,78vh)] flex-col gap-2">
          <ChessBoard
            game={room.board}
            orientation={orientation}
            disabled={!room.myTurn}
            arrows={arrows}
            {...(room.teacher ? { onArrowsChange: (drawn: [string, string][]) => void room.setArrows(drawn) } : {})}
          />
          <p className="text-center text-sm text-text-muted" role="status">
            {room.teacher ? t('classes.youLead') : room.myTurn ? t('classes.yourTurn') : t('classes.watching')}
          </p>
        </div>

        <Card className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              {t(`classes.visibility.${state.info.visibility}`)} · {t('classes.teacherIs', { teacher: state.info.teacher })}
            </p>
            <h1 className="text-xl font-extrabold">{state.info.title}</h1>
            {state.info.visibility === 'open' && <p className="mt-1 text-xs text-text-muted">{t('classes.recorded')}</p>}
          </div>

          <ClassMedia
            requestMedia={room.requestMedia}
            open={state.info.visibility === 'open'}
            canSpeakNow={room.teacher || (state.info.visibility === 'closed' && username !== null && state.turn === username)}
          />

          {room.teacher && <TeacherTools room={room} />}

          <section aria-label={t('classes.present')} className="flex flex-col gap-1 text-sm">
            <h2 className="font-semibold text-text-muted">{t('classes.presentCount', { count: state.present.length })}</h2>
            <ul className="flex flex-col gap-1">
              {state.present.map((name) => (
                <li key={name} className="flex items-center justify-between gap-2">
                  <span>
                    {name}
                    {name === state.info.teacher && <span className="ml-1 text-xs text-primary">({t('classes.teacher')})</span>}
                    {name === state.turn && <span className="ml-1 text-xs">♟ {t('classes.hasTurn')}</span>}
                  </span>
                  <span className="flex gap-1">
                    {room.teacher && name !== state.info.teacher && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => void room.giveTurn(name === state.turn ? null : name)}>
                          {name === state.turn ? t('classes.takeTurn') : t('classes.giveTurn')}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void room.kick(name)}>
                          {t('classes.remove')}
                        </Button>
                      </>
                    )}
                    {!room.teacher && name !== username && (
                      <Button size="sm" variant="secondary" onClick={() => setReporting(name)}>
                        {t('classes.report')}
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <ClassChat messages={state.chat} send={room.chat} />

          <Button size="sm" variant="secondary" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
            ⇅ {t('game.actions.flip')}
          </Button>
        </Card>
      </div>
      {reporting && <ReportDialog username={reporting} classId={classId} onClose={() => setReporting(null)} />}
    </Container>
  )
}

function TeacherTools({ room }: { room: ReturnType<typeof useClassroom> }) {
  const { t } = useTranslation()
  const [fen, setFen] = useState('')
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = fen.trim()
    if (!validateFen(value).ok) return setInvalid(true)
    setInvalid(false)
    void room.setPosition(value)
    setFen('')
  }

  return (
    <section aria-label={t('classes.tools')} className="flex flex-col gap-2 rounded-lg bg-surface-muted p-3 text-sm">
      <p className="text-xs text-text-muted">{t('classes.toolsHelp')}</p>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={fen}
          onChange={(e) => setFen(e.target.value)}
          aria-label={t('classes.fenLabel')}
          placeholder="FEN"
          className="min-h-9 flex-1 rounded-md border border-border bg-surface px-2 font-mono text-xs"
        />
        <Button type="submit" size="sm">
          {t('classes.setPosition')}
        </Button>
      </form>
      {invalid && <p role="alert" className="text-red-600 dark:text-red-400">{t('classes.invalidFen')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => void room.setPosition(STANDARD_START_FEN)}>
          {t('classes.startPosition')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void room.setArrows([])}>
          {t('classes.clearArrows')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void room.end()}>
          {t('classes.end')}
        </Button>
      </div>
    </section>
  )
}

function ClassChat({ messages, send }: { messages: { id: string; username: string; text: string; teacher: boolean }[]; send: (text: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    const failure = (await send(text)) as { code: string } | null
    if (failure) setError(failure.code === 'rate_limited' ? t('chat.rateLimited') : t('chat.failed'))
    else {
      setError(null)
      setText('')
    }
  }

  return (
    <section aria-label={t('classes.chat')} className="flex flex-col gap-2 text-sm">
      <h2 className="font-semibold text-text-muted">{t('classes.chat')}</h2>
      <ol ref={listRef} className="flex max-h-56 min-h-16 flex-col gap-1 overflow-y-auto rounded-md border border-border p-2">
        {messages.length === 0 && <li className="text-text-muted">{t('classes.chatEmpty')}</li>}
        {messages.map((m) => (
          <li key={m.id}>
            <strong className={m.teacher ? 'text-primary' : undefined}>{m.username}:</strong> {m.text}
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          aria-label={t('classes.chatLabel')}
          placeholder={t('classes.chatPlaceholder')}
          className="min-h-9 flex-1 rounded-md border border-border bg-surface px-2"
        />
        <Button type="submit" size="sm">
          {t('chat.send')}
        </Button>
      </form>
      {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
    </section>
  )
}

/** After the class ends, a student rates it from 1 to 5, with an optional comment. */
function ReviewForm({ classId }: { classId: string }) {
  const { t } = useTranslation()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [result, setResult] = useState<'sent' | 'failed' | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (rating < 1) return
    const error = await reviewClass(classId, { rating, ...(comment.trim() ? { comment } : {}) })
    setResult(error ? 'failed' : 'sent')
  }

  if (result === 'sent') return <p className="text-sm text-primary">{t('classes.review.thanks')}</p>
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 text-left text-sm">
      <fieldset className="flex flex-col items-center gap-1">
        <legend className="mb-1 w-full text-center font-semibold">{t('classes.review.title')}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer text-2xl" title={t('classes.review.stars', { count: n })}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <span aria-hidden="true" className={n <= rating ? 'text-amber-500' : 'text-text-muted'}>
                ★
              </span>
              <span className="sr-only">{t('classes.review.stars', { count: n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={CLASS_REVIEW_MAX_LENGTH}
        rows={3}
        aria-label={t('classes.review.commentLabel')}
        placeholder={t('classes.review.commentPlaceholder')}
        className="rounded-md border border-border bg-surface px-3 py-2"
      />
      {result === 'failed' && (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {t('classes.review.failed')}
        </p>
      )}
      <Button type="submit" size="sm" disabled={rating < 1}>
        {t('classes.review.send')}
      </Button>
    </form>
  )
}

import type { ChallengeEvent, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { io, type Socket } from 'socket.io-client'
import { Button } from '../../components/ui'
import { useCurrentUser } from '../auth/session'

type PresenceSocket = Socket<ServerToClientEvents, ClientToServerEvents>

/**
 * While a member has the site open, one connection tells the server they are
 * online (friends see it) and brings challenges from friends, shown here.
 */
export function ChallengeNotices() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const [challenges, setChallenges] = useState<ChallengeEvent[]>([])
  const memberId = user && !user.isGuest ? user.id : null

  useEffect(() => {
    if (!memberId) return
    const socket: PresenceSocket = io({ transports: ['websocket'] })
    socket.on('friend:challenge', (event) =>
      setChallenges((current) => [...current.filter((c) => c.gameId !== event.gameId), event]),
    )
    return () => {
      socket.disconnect()
      setChallenges([])
    }
  }, [memberId])

  if (challenges.length === 0) return null
  const dismiss = (gameId: string) => setChallenges((current) => current.filter((c) => c.gameId !== gameId))

  return (
    <div aria-live="polite" className="fixed right-4 bottom-4 z-40 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {challenges.map((c) => (
        <div key={c.gameId} role="alert" className="rounded-xl border border-border bg-surface p-4 shadow-lg">
          <p className="font-semibold">
            {t('friends.challenged', {
              name: c.from.username,
              tc: `${c.timeControl.initialSeconds / 60}+${c.timeControl.incrementSeconds}`,
            })}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              size="sm"
              onClick={() => {
                dismiss(c.gameId)
                void navigate(`/jogar/${c.gameId}`)
              }}
            >
              {t('friends.accept')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => dismiss(c.gameId)}>
              {t('friends.decline')}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}

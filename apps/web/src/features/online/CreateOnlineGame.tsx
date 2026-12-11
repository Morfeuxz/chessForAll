import { type Color, type CreateGameRequest, type CreateGameResponse, SEEK_POOLS } from '@chessforall/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui'
import { authClient } from '../auth/client'
import { useCurrentUser } from '../auth/session'

/** Form to create a game by link. Signs in as a guest first when needed. */
export function CreateOnlineGame() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const [preset, setPreset] = useState(() => SEEK_POOLS.findIndex((p) => p.id === '3+2'))
  const [color, setColor] = useState<Color | 'random'>('random')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function create() {
    setBusy(true)
    setFailed(false)
    try {
      if (!user) {
        const { error } = await authClient.signIn.anonymous()
        if (error) throw new Error(error.message)
      }
      const body: CreateGameRequest = { timeControl: SEEK_POOLS[preset]!.timeControl, color }
      const response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error(String(response.status))
      const { id } = (await response.json()) as CreateGameResponse
      void navigate(`/jogar/${id}`)
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <fieldset>
        <legend className="mb-1 font-semibold text-text-muted">{t('online.timeControl')}</legend>
        <div className="grid grid-cols-5 gap-1">
          {SEEK_POOLS.map((pool, index) => (
            <button
              key={pool.id}
              type="button"
              aria-pressed={preset === index}
              onClick={() => setPreset(index)}
              className={`min-h-9 rounded-md border font-semibold ${
                preset === index ? 'border-primary bg-primary text-primary-contrast' : 'border-border hover:bg-surface-muted'
              }`}
            >
              {pool.id}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-text-muted">{t('game.bot.color')}</span>
        <select
          value={color}
          onChange={(e) => setColor(e.target.value as Color | 'random')}
          className="min-h-9 rounded-md border border-border bg-surface px-2"
        >
          <option value="random">{t('game.bot.random')}</option>
          <option value="white">{t('game.side.white')}</option>
          <option value="black">{t('game.side.black')}</option>
        </select>
      </label>
      {!user && <p className="text-xs text-text-muted">{t('online.guestNote')}</p>}
      {failed && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('online.createFailed')}
        </p>
      )}
      <Button onClick={() => void create()} disabled={busy}>
        {t('online.create')}
      </Button>
    </div>
  )
}

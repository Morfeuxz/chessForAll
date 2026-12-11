import type { Color, CreateGameRequest, CreateGameResponse } from '@chessforall/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui'
import { authClient } from '../auth/client'
import { useCurrentUser } from '../auth/session'
import { useServerConfig } from '../auth/useServerConfig'

/** Time controls offered when creating a game: [minutes, increment seconds]. */
const PRESETS = [
  [1, 0],
  [3, 0],
  [3, 2],
  [5, 0],
  [10, 0],
  [15, 10],
  [30, 0],
] as const

/** Form to create a game by link. Signs in as a guest first when needed. */
export function CreateOnlineGame() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { config, loading } = useServerConfig()
  const { user } = useCurrentUser()
  const [preset, setPreset] = useState(3)
  const [color, setColor] = useState<Color | 'random'>('random')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  if (loading) return null
  if (!config?.accounts.enabled) return <p className="rounded-lg bg-surface-muted p-3 text-sm">{t('online.unavailable')}</p>

  async function create() {
    setBusy(true)
    setFailed(false)
    try {
      if (!user) {
        const { error } = await authClient.signIn.anonymous()
        if (error) throw new Error(error.message)
      }
      const [minutes, increment] = PRESETS[preset]!
      const body: CreateGameRequest = {
        timeControl: { initialSeconds: minutes * 60, incrementSeconds: increment },
        color,
      }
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
        <div className="grid grid-cols-4 gap-1">
          {PRESETS.map(([minutes, increment], index) => (
            <button
              key={`${minutes}+${increment}`}
              type="button"
              aria-pressed={preset === index}
              onClick={() => setPreset(index)}
              className={`min-h-9 rounded-md border font-semibold ${
                preset === index ? 'border-primary bg-primary text-primary-contrast' : 'border-border hover:bg-surface-muted'
              }`}
            >
              {minutes}+{increment}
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

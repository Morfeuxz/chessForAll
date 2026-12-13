import { useTranslation } from 'react-i18next'
import { useSoundEnabled } from './settings'

/** Header button that turns board sounds on and off. */
export function SoundToggle() {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useSoundEnabled()
  const label = enabled ? t('sound.turnOff') : t('sound.turnOn')

  return (
    <button
      type="button"
      onClick={() => setEnabled(!enabled)}
      aria-label={label}
      aria-pressed={!enabled}
      title={label}
      className="inline-flex size-11 items-center justify-center rounded-lg text-text hover:bg-surface-muted"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H2v6h4l5 4V5z" />
        {enabled ? <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" /> : <path d="m22 9-6 6M16 9l6 6" />}
      </svg>
    </button>
  )
}

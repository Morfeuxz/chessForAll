import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { setBlocked } from './api'

/** Blocks or unblocks a member. */
export function BlockButton({
  username,
  initial,
  onChange,
}: {
  username: string
  initial: boolean
  onChange?: (blocked: boolean) => void
}) {
  const { t } = useTranslation()
  const [blocked, setState] = useState(initial)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!blocked && !window.confirm(t('block.confirm', { name: username }))) return
    setBusy(true)
    const ok = await setBlocked(username, !blocked)
    setBusy(false)
    if (!ok) return
    setState(!blocked)
    onChange?.(!blocked)
  }

  return (
    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggle()}>
      {t(blocked ? 'block.unblock' : 'block.block')}
    </Button>
  )
}

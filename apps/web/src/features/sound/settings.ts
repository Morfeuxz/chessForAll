import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'chessforall-sound'
const listeners = new Set<() => void>()

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true // localStorage blocked (private mode): sound stays on
  }
}

let enabled = typeof localStorage === 'undefined' ? true : readEnabled()

export function isSoundEnabled(): boolean {
  return enabled
}

export function setSoundEnabled(next: boolean) {
  enabled = next
  try {
    localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
  } catch {
    // Ignored: the choice just is not saved
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether board sounds are on, and a setter; the choice is saved in localStorage. */
export function useSoundEnabled() {
  const value = useSyncExternalStore(subscribe, isSoundEnabled, () => true)
  return [value, setSoundEnabled] as const
}

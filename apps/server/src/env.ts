import { existsSync } from 'node:fs'

/**
 * Loads the repository's root .env (made from .env.example) when it exists.
 * Variables already set in the environment win. Production sets them directly.
 */
export function loadRootEnv(): void {
  const path = new URL('../../../.env', import.meta.url)
  if (existsSync(path)) process.loadEnvFile(path)
}

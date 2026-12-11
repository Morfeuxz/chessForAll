import { limitsFor, type BotLevel } from './levels'
import { parseBestMoveLine } from './uci'

const ENGINE_URL = '/engine/stockfish-19-lite-single.js'

/**
 * Stockfish running in a Web Worker, spoken to over UCI.
 * Searches run one after another; cancel() stops the current one.
 */
export class StockfishEngine {
  private worker: Worker
  private listeners = new Set<(line: string) => void>()
  private queue: Promise<unknown>
  private current: { cancelled: boolean } | null = null

  constructor(url: string = ENGINE_URL) {
    this.worker = new Worker(url)
    this.worker.onmessage = (event: MessageEvent<string>) => {
      const line = String(event.data)
      for (const listener of [...this.listeners]) listener(line)
    }
    this.queue = this.command('uci', (line) => line === 'uciok')
  }

  /** Best move for the position, in UCI notation; null when there is none or the search was cancelled. */
  bestMove(fen: string, level: BotLevel): Promise<string | null> {
    const run = this.queue.then(() => this.search(fen, level))
    this.queue = run.catch(() => undefined)
    return run
  }

  /** Stops the search that is running now; its promise resolves with null. */
  cancel(): void {
    if (!this.current || this.current.cancelled) return
    this.current.cancelled = true
    this.worker.postMessage('stop')
  }

  terminate(): void {
    this.cancel()
    this.worker.terminate()
    this.listeners.clear()
  }

  private async search(fen: string, level: BotLevel): Promise<string | null> {
    const { skill, depth, movetimeMs } = limitsFor(level)
    const token = { cancelled: false }
    this.current = token
    this.worker.postMessage(`setoption name Skill Level value ${skill}`)
    this.worker.postMessage('ucinewgame')
    await this.command('isready', (line) => line === 'readyok')
    this.worker.postMessage(`position fen ${fen}`)
    // Always wait for "bestmove", even after "stop", so no answer leaks into the next search.
    const line = await this.command(`go depth ${depth} movetime ${movetimeMs}`, (l) => parseBestMoveLine(l) !== null)
    this.current = null
    const move = parseBestMoveLine(line)
    return token.cancelled || move === '(none)' ? null : move
  }

  /** Sends a command and resolves with the first output line that matches. */
  private command(command: string, matches: (line: string) => boolean): Promise<string> {
    return new Promise((resolve) => {
      const onLine = (line: string) => {
        if (!matches(line.trim())) return
        this.listeners.delete(onLine)
        resolve(line.trim())
      }
      this.listeners.add(onLine)
      this.worker.postMessage(command)
    })
  }
}

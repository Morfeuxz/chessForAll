import { useEffect, useState } from 'react'
import { type AnalysisLimits, StockfishEngine } from '../engine/stockfish'
import type { AnalyzedPosition } from './game'
import type { Evaluation } from './types'

export const ANALYSIS_LIMITS: AnalysisLimits = { depth: 14, movetimeMs: 800 }

export interface GameAnalysis {
  evaluations: (Evaluation | null)[]
  bestMoves: (string | null)[]
  /** Positions analysed so far. */
  done: number
}

const empty = (length: number): GameAnalysis => ({
  evaluations: Array(length).fill(null),
  bestMoves: Array(length).fill(null),
  done: 0,
})

/** Evaluates every position of the game, one after another, in the browser. */
export function useGameAnalysis(positions: readonly AnalyzedPosition[]): GameAnalysis {
  const [analysis, setAnalysis] = useState(() => ({ key: positions, value: empty(positions.length) }))

  useEffect(() => {
    let cancelled = false
    const engine = new StockfishEngine()
    void (async () => {
      for (const [index, position] of positions.entries()) {
        const result = position.terminal
          ? { evaluation: position.terminal.evaluation, bestMove: null }
          : await engine.analyze(position.fen, ANALYSIS_LIMITS)
        if (cancelled || !result) return
        setAnalysis((current) => {
          const base = current.key === positions ? current.value : empty(positions.length)
          const evaluations = [...base.evaluations]
          const bestMoves = [...base.bestMoves]
          evaluations[index] = result.evaluation
          bestMoves[index] = result.bestMove
          return { key: positions, value: { evaluations, bestMoves, done: index + 1 } }
        })
      }
    })()
    return () => {
      cancelled = true
      engine.terminate()
    }
  }, [positions])

  return analysis.key === positions ? analysis.value : empty(positions.length)
}

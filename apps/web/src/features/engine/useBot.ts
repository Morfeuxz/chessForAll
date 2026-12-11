import { useEffect, useRef, useState } from 'react'
import type { useLocalGame } from '../local-game/useLocalGame'
import type { BotLevel } from './levels'
import { StockfishEngine } from './stockfish'
import { parseUciMove } from './uci'

type Game = ReturnType<typeof useLocalGame>

/**
 * Plays the bot's moves: whenever it is `botSide`'s turn, asks Stockfish for a move
 * and plays it. Pass botSide null to switch the bot off.
 */
export function useBot(game: Game, botSide: 'white' | 'black' | null, level: BotLevel) {
  const engineRef = useRef<StockfishEngine | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => () => engineRef.current?.terminate(), [])

  const botToMove = botSide !== null && !game.outcome && game.turn === botSide
  const { fen, play } = game

  useEffect(() => {
    if (!botToMove) return
    let cancelled = false
    Promise.resolve()
      .then(() => (engineRef.current ??= new StockfishEngine()))
      .then((engine) => (cancelled ? null : engine.bestMove(fen, level)))
      .then((uci) => {
        if (cancelled || uci === null) return
        const move = parseUciMove(uci)
        if (move) play(move)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
      engineRef.current?.cancel()
    }
  }, [botToMove, fen, level, play])

  // While it is the bot's turn, it is thinking (the engine answers in at most about a second).
  return { thinking: botToMove && !error, error }
}

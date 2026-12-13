import { useEffect, useRef } from 'react'
import { moveSoundFor } from './moveSound'
import { playSound } from './player'

/**
 * Plays the move sound when the board shows the next position after a move,
 * and the game-end sound when the game finishes while it is on screen.
 */
export function useBoardSounds(fen: string, lastMove: { from: string; to: string } | undefined, over: boolean) {
  const previous = useRef({ fen, over })

  useEffect(() => {
    const before = previous.current
    previous.current = { fen, over }
    if (before.fen !== fen && lastMove) {
      const kind = moveSoundFor(before.fen, fen, lastMove)
      if (kind) playSound(kind)
    }
    if (over && !before.over) playSound('gameEnd', 0.15)
  }, [fen, lastMove, over])
}

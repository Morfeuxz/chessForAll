import type { Square } from 'chess.js'
import { type CSSProperties, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Chessboard } from 'react-chessboard'
import { useBoardSounds } from '../sound/useBoardSounds'
import type { MoveRequest, PromotionPiece } from './useLocalGame'

/** What the board needs from a game: local, against the computer or online. */
export interface BoardGame {
  fen: string
  turn: 'white' | 'black'
  inCheck: boolean
  /** Moves played, for the last-move highlight. */
  history: readonly { from: string; to: string }[]
  /** Truthy when the game is over. */
  outcome: unknown
  play(request: MoveRequest): boolean
  needsPromotion(from: Square, to: Square): boolean
  legalTargets(from: Square): Square[]
  pieceAt(square: Square): { type: string; color: 'w' | 'b' } | undefined
}

type Game = BoardGame

type Props = {
  game: Game
  orientation: 'white' | 'black'
  /** Only this side can be moved by the user; null lets both sides move (local game). */
  playerSide?: 'white' | 'black' | null
  /** Shows the position without letting anyone move. */
  disabled?: boolean
  /** Arrows drawn on the board (e.g. the engine's best move). */
  arrows?: { startSquare: string; endSquare: string; color: string }[]
  /** Squares to point out (e.g. the piece to move in a puzzle hint). */
  highlights?: readonly string[]
  /** Called with the arrows the user draws (right click and drag), e.g. a teacher in a class. */
  onArrowsChange?: (arrows: [string, string][]) => void
}

const PROMOTION_PIECES: PromotionPiece[] = ['q', 'r', 'b', 'n']

const lastMoveStyle: CSSProperties = { backgroundColor: 'var(--color-board-last-move)' }
const selectedStyle: CSSProperties = { backgroundColor: 'var(--color-board-selected)' }
const targetStyle: CSSProperties = {
  background: 'radial-gradient(circle, var(--color-board-target) 24%, transparent 26%)',
}
const captureStyle: CSSProperties = {
  background: 'radial-gradient(circle, transparent 58%, var(--color-board-target) 60%)',
}
const hintStyle: CSSProperties = { boxShadow: 'inset 0 0 0 4px var(--color-board-target)' }
const checkStyle: CSSProperties = {
  background: 'radial-gradient(circle, var(--color-board-check) 40%, transparent 75%)',
}

/** Board for local games: drag and drop or click-to-move, with a promotion picker. */
export function ChessBoard({ game, orientation, playerSide = null, disabled = false, arrows, highlights, onArrowsChange }: Props) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Square | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  useBoardSounds(game.fen, game.history.at(-1), Boolean(game.outcome))

  function tryMove(from: Square, to: Square): boolean {
    setSelected(null)
    if (game.needsPromotion(from, to)) {
      setPendingPromotion({ from, to })
      return false
    }
    return game.play({ from, to })
  }

  const canMove = !disabled && !game.outcome && (playerSide === null || playerSide === game.turn)

  function isOwnPiece(square: Square) {
    const piece = game.pieceAt(square)
    return piece !== undefined && piece.color === game.turn[0]
  }

  function onSquareClick(square: Square) {
    if (!canMove) return
    if (selected && selected !== square && game.legalTargets(selected).includes(square)) {
      tryMove(selected, square)
      return
    }
    setSelected(isOwnPiece(square) && selected !== square ? square : null)
  }

  const squareStyles: Record<string, CSSProperties> = {}
  const lastMove = game.history.at(-1)
  if (lastMove) {
    squareStyles[lastMove.from] = lastMoveStyle
    squareStyles[lastMove.to] = lastMoveStyle
  }
  if (game.inCheck) {
    const kingSquare = findKing(game)
    if (kingSquare) squareStyles[kingSquare] = checkStyle
  }
  for (const square of highlights ?? []) squareStyles[square] = hintStyle
  if (selected && canMove) {
    squareStyles[selected] = selectedStyle
    for (const target of game.legalTargets(selected)) {
      squareStyles[target] = game.pieceAt(target) ? captureStyle : targetStyle
    }
  }

  return (
    <div className="relative">
      <Chessboard
        options={{
          id: 'local-game',
          position: game.fen,
          boardOrientation: orientation,
          allowDragging: canMove && !pendingPromotion,
          canDragPiece: ({ square }) => canMove && square !== null && isOwnPiece(square as Square),
          onPieceDrop: ({ sourceSquare, targetSquare }) =>
            targetSquare !== null && tryMove(sourceSquare as Square, targetSquare as Square),
          onSquareClick: ({ square }) => onSquareClick(square as Square),
          squareStyles,
          lightSquareStyle: { backgroundColor: 'var(--color-board-light)' },
          darkSquareStyle: { backgroundColor: 'var(--color-board-dark)' },
          boardStyle: { borderRadius: '0.5rem', overflow: 'hidden' },
          allowDrawingArrows: true,
          ...(arrows ? { arrows } : {}),
          ...(onArrowsChange
            ? { onArrowsChange: ({ arrows: drawn }) => onArrowsChange(drawn.map((a) => [a.startSquare, a.endSquare] as [string, string])) }
            : {}),
        }}
      />

      {pendingPromotion && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('game.promotion.title')}
          className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50"
        >
          <div className="rounded-xl border border-border bg-surface p-4 shadow-lg">
            <p className="mb-3 text-center font-semibold">{t('game.promotion.title')}</p>
            <div className="flex gap-2">
              {PROMOTION_PIECES.map((piece) => (
                <button
                  key={piece}
                  type="button"
                  className="flex size-14 items-center justify-center rounded-lg border border-border text-4xl hover:bg-surface-muted"
                  aria-label={t(`game.promotion.${piece}`)}
                  onClick={() => {
                    game.play({ ...pendingPromotion, promotion: piece })
                    setPendingPromotion(null)
                  }}
                >
                  <span aria-hidden="true">{pieceSymbol(piece, game.turn)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mt-3 w-full text-sm text-text-muted hover:underline"
              onClick={() => setPendingPromotion(null)}
            >
              {t('game.promotion.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function findKing(game: Game): Square | null {
  const color = game.turn[0]
  for (const file of 'abcdefgh') {
    for (let rank = 1; rank <= 8; rank++) {
      const square = `${file}${rank}` as Square
      const piece = game.pieceAt(square)
      if (piece?.type === 'k' && piece.color === color) return square
    }
  }
  return null
}

function pieceSymbol(piece: PromotionPiece, side: 'white' | 'black') {
  const white = { q: '♕', r: '♖', b: '♗', n: '♘' }
  const black = { q: '♛', r: '♜', b: '♝', n: '♞' }
  return side === 'white' ? white[piece] : black[piece]
}

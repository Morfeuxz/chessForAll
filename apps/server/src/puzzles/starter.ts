/**
 * Small starter set written for chessForAll (all checkmates, checked by
 * starter.test.ts), so puzzles work before the Lichess database is imported.
 * Same format as the Lichess database: the first move is the opponent's.
 */
export interface StarterPuzzle {
  id: string
  fen: string
  moves: string[]
  rating: number
  themes: string[]
}

export const STARTER_PUZZLES: readonly StarterPuzzle[] = [
  { id: 'cfa-01', fen: '6k1/5ppp/8/8/8/8/r4PPP/3R2K1 b - - 0 1', moves: ['a2b2', 'd1d8'], rating: 800, themes: ['mate', 'mateIn1', 'backRankMate'] },
  { id: 'cfa-02', fen: '3r2k1/5ppp/8/8/8/8/P4PPP/6K1 w - - 0 1', moves: ['a2a3', 'd8d1'], rating: 820, themes: ['mate', 'mateIn1', 'backRankMate'] },
  { id: 'cfa-03', fen: '7k/8/6K1/1p6/8/8/8/R7 b - - 0 1', moves: ['b5b4', 'a1a8'], rating: 850, themes: ['mate', 'mateIn1', 'endgame'] },
  { id: 'cfa-04', fen: 'k7/2K5/8/7p/8/8/7Q/8 b - - 0 1', moves: ['h5h4', 'h2a2'], rating: 900, themes: ['mate', 'mateIn1', 'endgame'] },
  { id: 'cfa-05', fen: '5rk1/p4pp1/8/7Q/8/3B4/5PPP/6K1 b - - 0 1', moves: ['a7a6', 'h5h7'], rating: 1000, themes: ['mate', 'mateIn1', 'kingsideAttack'] },
  { id: 'cfa-06', fen: '6rk/p5pp/8/4N3/8/8/5PPP/6K1 b - - 0 1', moves: ['a7a6', 'e5f7'], rating: 1100, themes: ['mate', 'mateIn1', 'smotheredMate'] },
  { id: 'cfa-07', fen: '7k/1R6/p4N2/8/8/8/5PPP/6K1 b - - 0 1', moves: ['a6a5', 'b7h7'], rating: 1200, themes: ['mate', 'mateIn1', 'arabianMate'] },
  { id: 'cfa-08', fen: '2r3k1/p4ppp/8/8/8/8/3R1PPP/3R2K1 b - - 0 1', moves: ['a7a6', 'd2d8', 'c8d8', 'd1d8'], rating: 1350, themes: ['mate', 'mateIn2', 'backRankMate', 'sacrifice'] },
  { id: 'cfa-09', fen: 'r3r1k1/2q2ppp/8/8/8/8/4QPPP/4R1K1 b - - 0 1', moves: ['c7c2', 'e2e8', 'a8e8', 'e1e8'], rating: 1450, themes: ['mate', 'mateIn2', 'backRankMate', 'sacrifice'] },
  { id: 'cfa-10', fen: 'r6k/p5pp/7N/8/2Q5/8/5PPP/6K1 b - - 0 1', moves: ['a7a6', 'c4g8', 'a8g8', 'h6f7'], rating: 1600, themes: ['mate', 'mateIn2', 'smotheredMate', 'sacrifice'] },
  { id: 'cfa-11', fen: '2kr4/pp1n3p/2n5/8/5B2/5Q2/4BPPP/6K1 b - - 0 1', moves: ['h7h6', 'f3c6', 'b7c6', 'e2a6'], rating: 1750, themes: ['mate', 'mateIn2', 'bodenMate', 'sacrifice'] },
]

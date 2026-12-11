/**
 * Glicko-2 (Mark Glickman, "Example of the Glicko-2 system", 2022 revision).
 * http://www.glicko.net/glicko/glicko2.pdf
 *
 * Ratings are updated after every game (each game is its own rating period),
 * as most chess sites do.
 */

export interface Glicko {
  rating: number
  deviation: number
  volatility: number
}

export interface GameScore {
  opponent: Glicko
  /** 1 win, 0.5 draw, 0 loss. */
  score: number
}

export const DEFAULT_GLICKO: Glicko = { rating: 1500, deviation: 350, volatility: 0.06 }

/** System constant: how much the volatility can change (Glickman suggests 0.3 to 1.2). */
export const TAU = 0.5
export const MIN_DEVIATION = 45
export const MAX_DEVIATION = 350
/** Above this deviation the rating is still unreliable ("provisional", shown with a "?"). */
export const PROVISIONAL_DEVIATION = 110

const SCALE = 173.7178
const EPSILON = 0.000001

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI))
const expected = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)))

/** New rating after a rating period with these games (none: only the deviation grows). */
export function glicko2(player: Glicko, games: readonly GameScore[], tau = TAU): Glicko {
  const mu = (player.rating - 1500) / SCALE
  const phi = player.deviation / SCALE
  const sigma = player.volatility

  if (games.length === 0) {
    return { ...player, deviation: Math.min(MAX_DEVIATION, Math.sqrt(phi * phi + sigma * sigma) * SCALE) }
  }

  let vInverse = 0
  let sum = 0
  for (const { opponent, score } of games) {
    const muJ = (opponent.rating - 1500) / SCALE
    const phiJ = opponent.deviation / SCALE
    const gJ = g(phiJ)
    const e = expected(mu, muJ, phiJ)
    vInverse += gJ * gJ * e * (1 - e)
    sum += gJ * (score - e)
  }
  const v = 1 / vInverse
  const delta = v * sum

  // Step 5: new volatility, by the Illinois algorithm.
  const a = Math.log(sigma * sigma)
  const f = (x: number) => {
    const ex = Math.exp(x)
    const d = phi * phi + v + ex
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (tau * tau)
  }
  let A = a
  let B: number
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v)
  } else {
    let k = 1
    while (f(a - k * tau) < 0) k++
    B = a - k * tau
  }
  let fA = f(A)
  let fB = f(B)
  while (Math.abs(B - A) > EPSILON) {
    const C = A + ((A - B) * fA) / (fB - fA)
    const fC = f(C)
    if (fC * fB <= 0) {
      A = B
      fA = fB
    } else {
      fA /= 2
    }
    B = C
    fB = fC
  }
  const newSigma = Math.exp(A / 2)

  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma)
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v)
  const newMu = mu + newPhi * newPhi * sum

  return {
    rating: newMu * SCALE + 1500,
    deviation: newPhi * SCALE,
    volatility: newSigma,
  }
}

/** Rating after one game, with the deviation kept within the site's limits. */
export function rateGame(player: Glicko, opponent: Glicko, score: number): Glicko {
  const next = glicko2(player, [{ opponent, score }])
  return { ...next, deviation: Math.min(MAX_DEVIATION, Math.max(MIN_DEVIATION, next.deviation)) }
}

export const isProvisional = (deviation: number) => deviation > PROVISIONAL_DEVIATION

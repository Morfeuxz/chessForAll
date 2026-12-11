import { COLORS, GAME_RESULTS, GAME_STATUSES, SPEEDS, STANDARD_START_FEN } from '@chessforall/shared'
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

// Enums come from packages/shared so the database and the API contract never drift apart.
export const colorEnum = pgEnum('color', COLORS)
export const speedEnum = pgEnum('speed', SPEEDS)
export const gameStatusEnum = pgEnum('game_status', GAME_STATUSES)
export const gameResultEnum = pgEnum('game_result', GAME_RESULTS)

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

// ---------------------------------------------------------------------------
// Accounts. Shaped for Better Auth (task C1.3) with its "username" and
// "anonymous" plugins: guests are anonymous users, so every game has user ids.
// ---------------------------------------------------------------------------

export const users = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  username: text('username').unique(),
  displayUsername: text('display_username'),
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  ...timestamps,
})

export const sessions = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
)

export const accounts = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    /** Password hash, only for e-mail accounts. Never store plain text. */
    password: text('password'),
    ...timestamps,
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
)

export const verifications = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

// ---------------------------------------------------------------------------
// Chess
// ---------------------------------------------------------------------------

export const games = pgTable(
  'game',
  {
    /** Short random id, used in the game link (/jogar/:id). */
    id: text('id').primaryKey(),
    whiteId: text('white_id').references(() => users.id, { onDelete: 'set null' }),
    blackId: text('black_id').references(() => users.id, { onDelete: 'set null' }),
    initialSeconds: integer('initial_seconds').notNull(),
    incrementSeconds: integer('increment_seconds').notNull(),
    speed: speedEnum('speed').notNull(),
    rated: boolean('rated').notNull().default(false),
    initialFen: text('initial_fen').notNull().default(STANDARD_START_FEN),
    /** Moves in UCI notation, in order. The current position is rebuilt from them. */
    moves: text('moves').array().notNull().default([]),
    status: gameStatusEnum('status').notNull().default('waiting'),
    result: gameResultEnum('result').notNull().default('*'),
    winner: colorEnum('winner'),
    /** Rating of each player when the game started (null for unrated games). */
    whiteRating: integer('white_rating'),
    blackRating: integer('black_rating'),
    /** Rating change applied when the game ended. */
    whiteRatingDiff: integer('white_rating_diff'),
    blackRatingDiff: integer('black_rating_diff'),
    /** Clock at the last move, so a game survives a server restart. */
    whiteMs: integer('white_ms'),
    blackMs: integer('black_ms'),
    lastMoveAt: timestamp('last_move_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('game_white_id_created_at_idx').on(t.whiteId, t.createdAt),
    index('game_black_id_created_at_idx').on(t.blackId, t.createdAt),
    index('game_status_idx').on(t.status),
  ],
)

/** Glicko-2 rating of a user in one speed (task C1.8). */
export const ratings = pgTable(
  'rating',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    speed: speedEnum('speed').notNull(),
    rating: real('rating').notNull().default(1500),
    deviation: real('deviation').notNull().default(350),
    volatility: real('volatility').notNull().default(0.06),
    games: integer('games').notNull().default(0),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.speed] })],
)

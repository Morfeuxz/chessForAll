import { COLORS, GAME_RESULTS, GAME_STATUSES, SPEEDS, STANDARD_START_FEN } from '@chessforall/shared'
import {
  boolean,
  index,
  integer,
  jsonb,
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

// ---------------------------------------------------------------------------
// Puzzles (task C2.1). Imported from the open Lichess puzzle database (CC0)
// or from the small starter set written for chessForAll.
// ---------------------------------------------------------------------------

export const puzzles = pgTable(
  'puzzle',
  {
    id: text('id').primaryKey(),
    /** Position before the opponent's move (Lichess format). */
    fen: text('fen').notNull(),
    /** UCI: the opponent's move, then the solution alternating with replies. */
    moves: text('moves').array().notNull(),
    rating: integer('rating').notNull(),
    ratingDeviation: integer('rating_deviation').notNull(),
    /** rating / 50, rounded down: puzzles are drawn from one bucket at a time. */
    ratingBucket: integer('rating_bucket').notNull(),
    popularity: integer('popularity').notNull().default(0),
    plays: integer('plays').notNull().default(0),
    themes: text('themes').array().notNull().default([]),
    gameUrl: text('game_url'),
    openingTags: text('opening_tags').array().notNull().default([]),
    /** "lichess" or "chessforall" (starter set). */
    source: text('source').notNull(),
    ...timestamps,
  },
  (t) => [index('puzzle_bucket_id_idx').on(t.ratingBucket, t.id)],
)

/** First attempt of a user at a puzzle; later attempts are not stored and do not count. */
export const puzzleAttempts = pgTable(
  'puzzle_attempt',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    puzzleId: text('puzzle_id')
      .notNull()
      .references(() => puzzles.id, { onDelete: 'cascade' }),
    solved: boolean('solved').notNull(),
    /** Change of the rounded puzzle rating (null for guests). */
    ratingDiff: integer('rating_diff'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.puzzleId] }), index('puzzle_attempt_user_created_idx').on(t.userId, t.createdAt)],
)

/** Glicko-2 puzzle rating of a member. */
export const puzzleRatings = pgTable('puzzle_rating', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  rating: real('rating').notNull().default(1500),
  deviation: real('deviation').notNull().default(350),
  volatility: real('volatility').notNull().default(0.06),
  attempts: integer('attempts').notNull().default(0),
  ...timestamps,
})

/** Chat between the two players of a game (task C2.3), kept for moderation. */
export const chatMessages = pgTable(
  'chat_message',
  {
    id: text('id').primaryKey(),
    gameId: text('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Text after the filter. */
    text: text('text').notNull(),
    /** Text as typed, for moderation (reports, task C2.6). Never sent to clients. */
    original: text('original').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('chat_message_game_created_idx').on(t.gameId, t.createdAt)],
)

/**
 * Friendship between two members (task C2.5). One row per pair: `userId` asked
 * `friendId`; `acceptedAt` is null while the request is pending.
 */
export const friendships = pgTable(
  'friendship',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    friendId: text('friend_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] }), index('friendship_friend_id_idx').on(t.friendId)],
)

/** `userId` blocked `blockedId` (task C2.6): no chat, friendship, challenges or pairing between them. */
export const blocks = pgTable(
  'block',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.blockedId] }), index('block_blocked_id_idx').on(t.blockedId)],
)

/** A report about a player, for the moderators (task C2.6). */
export const reports = pgTable(
  'report',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reportedId: text('reported_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The game it is about, when there is one. */
    gameId: text('game_id').references(() => games.id, { onDelete: 'set null' }),
    /** The class it is about, when there is one (task C3.6). */
    classId: text('class_id').references(() => classes.id, { onDelete: 'set null' }),
    /** One of REPORT_REASONS. */
    reason: text('reason').notNull(),
    details: text('details').notNull().default(''),
    /** "open" until a moderator handles it ("closed"). */
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('report_status_created_idx').on(t.status, t.createdAt),
    index('report_reporter_created_idx').on(t.reporterId, t.createdAt),
  ],
)

// ---------------------------------------------------------------------------
// Opening explorer (task C3.1)
// ---------------------------------------------------------------------------

/**
 * How often each move was played from each position in the platform's games,
 * and how those games ended. Only the first EXPLORER_MAX_PLIES plies count.
 */
export const openingMoves = pgTable(
  'opening_move',
  {
    /** positionKey() of the position before the move. */
    position: text('position').notNull(),
    uci: text('uci').notNull(),
    san: text('san').notNull(),
    white: integer('white').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    black: integer('black').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.position, t.uci] })],
)

/** Games already counted in the explorer, so a rebuild or a retry never counts one twice. */
export const openingGames = pgTable('opening_game', {
  gameId: text('game_id')
    .primaryKey()
    .references(() => games.id, { onDelete: 'cascade' }),
})

// ---------------------------------------------------------------------------
// Lessons (task C3.2)
// ---------------------------------------------------------------------------

/** How far each user got in each lesson; the lessons themselves live in packages/shared. */
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').notNull(),
    /** Steps finished. */
    step: integer('step').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
)

// ---------------------------------------------------------------------------
// Volunteer teachers (task C3.4)
// ---------------------------------------------------------------------------

/** A member's application to teach; status "approved" makes them a teacher. */
export const teachers = pgTable(
  'teacher',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** pending, approved or rejected (TeacherStatus). */
    status: text('status').notNull().default('pending'),
    bio: text('bio').notNull(),
    languages: text('languages').array().notNull(),
    /** Moderator's note to the applicant. */
    note: text('note'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('teacher_status_idx').on(t.status, t.decidedAt)],
)

// ---------------------------------------------------------------------------
// Class safety (task C3.5)
// ---------------------------------------------------------------------------

/**
 * Birth year of a member, asked only for live classes and teaching
 * (docs/aulas-seguranca.md). Only the year: the least data that answers
 * "child, minor or adult". Set once by the member.
 */
export const memberAges = pgTable('member_age', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  birthYear: integer('birth_year').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ---------------------------------------------------------------------------
// Live classes (task C3.6)
// ---------------------------------------------------------------------------

export const classes = pgTable(
  'class',
  {
    id: text('id').primaryKey(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** open or closed (ClassVisibility). */
    visibility: text('visibility').notNull(),
    /** scheduled, live or ended (ClassStatus). */
    status: text('status').notNull().default('live'),
    /** Planned start of a scheduled class (task C3.7). */
    startsAt: timestamp('starts_at', { withTimezone: true }),
    durationMinutes: integer('duration_minutes'),
    /** When the teacher opened the room; with endedAt it gives the hours taught. */
    startedAt: timestamp('started_at', { withTimezone: true }),
    /** Members invited to a closed class. */
    invited: text('invited').array().notNull().default([]),
    /** Members removed by the teacher: they cannot come back. */
    removed: text('removed').array().notNull().default([]),
    /** Board position, saved on each change so a restart keeps it. */
    fen: text('fen').notNull().default(STANDARD_START_FEN),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('class_status_idx').on(t.status, t.createdAt)],
)

/**
 * Everything that happened in a class, for moderation (docs/aulas-seguranca.md):
 * joins, moves, positions, chat (with the text before the filter), removals.
 */
export const classEvents = pgTable(
  'class_event',
  {
    id: text('id').primaryKey(),
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** join, leave, move, position, arrows, turn, chat, kick, end. */
    kind: text('kind').notNull(),
    data: jsonb('data').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('class_event_class_idx').on(t.classId, t.createdAt)],
)

/** Students signed up for a scheduled class. */
export const classSignups = pgTable(
  'class_signup',
  {
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] })],
)

/** A student's review of a class that ended: 1 to 5 stars and a short comment. */
export const classReviews = pgTable(
  'class_review',
  {
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    /** After the chat filter. */
    comment: text('comment').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index('class_review_teacher_idx').on(t.teacherId, t.createdAt)],
)

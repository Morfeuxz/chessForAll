import type { ChatMessage, ChatSendPayload } from './chat.ts'
import type { ChallengeEvent } from './friends.ts'
import type {
  ClassArrowsPayload,
  ClassChatPayload,
  ClassIdPayload,
  ClassMediaAccess,
  ClassKickPayload,
  ClassMovePayload,
  ClassPositionPayload,
  ClassroomState,
  ClassTurnPayload,
} from './classroom.ts'
import type { ClockState, Color, GameResult, GameState, GameStatus } from './game.ts'

/**
 * Socket.IO events. The server is the authority: the client only sends
 * intentions (a move, a resignation), the server validates them and broadcasts
 * the result to everyone in the game room.
 *
 * Use these maps to type both ends:
 *   new Server<ClientToServerEvents, ServerToClientEvents>()
 *   io() as Socket<ServerToClientEvents, ClientToServerEvents>
 */

/** Answer to every client request that takes an acknowledgement callback. */
export type Ack<T = undefined> = (response: { ok: true; data: T } | { ok: false; error: ApiError }) => void

export interface ApiError {
  code: ErrorCode
  message: string
}

export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'not_found'
  | 'not_your_turn'
  | 'illegal_move'
  | 'game_over'
  | 'rate_limited'
  | 'internal'
  /** Classes (docs/aulas-seguranca.md): */
  | 'forbidden'
  | 'needs_birth_year'
  | 'too_young'
  | 'open_only'
  | 'not_invited'
  | 'removed'
  | 'class_ended'
  | 'not_started'
  | 'media_unavailable'

export interface JoinGamePayload {
  gameId: string
}

export interface MovePayload {
  gameId: string
  /** Move in UCI notation, e.g. "e2e4" or "e7e8q". */
  uci: string
  /** Number of half-moves already played before this move; guards against duplicates. */
  ply: number
}

export interface GameIdPayload {
  gameId: string
}

export interface MovePlayedEvent {
  gameId: string
  uci: string
  san: string
  fen: string
  /** Number of half-moves after this move. */
  ply: number
  clock: ClockState | null
}

export interface GameOverEvent {
  gameId: string
  status: GameStatus
  result: GameResult
  winner: Color | null
}

export interface SeekPayload {
  /** Pool id from SEEK_POOLS, e.g. "3+2". */
  pool: string
}

export interface SeekMatchedEvent {
  pool: string
  gameId: string
}

export interface DrawOfferEvent {
  gameId: string
  by: Color
}

export interface ClientToServerEvents {
  /** Enter the game room (as player or spectator). Answers with the full state. */
  'game:join': (payload: JoinGamePayload, ack: Ack<GameState>) => void
  'game:move': (payload: MovePayload, ack: Ack) => void
  'game:resign': (payload: GameIdPayload, ack: Ack) => void
  /** Offers a draw, or accepts the opponent's pending offer. */
  'game:draw-offer': (payload: GameIdPayload, ack: Ack) => void
  'game:draw-decline': (payload: GameIdPayload, ack: Ack) => void
  /** Only allowed before each side has made a move. */
  'game:abort': (payload: GameIdPayload, ack: Ack) => void
  /**
   * Enters a matchmaking pool (leaving any other). Needs a session (a guest is fine).
   * The pairing arrives later as 'seek:matched', possibly right after the ack.
   */
  'seek:start': (payload: SeekPayload, ack: Ack) => void
  /** Leaves the pool. Closing every connection of the user also leaves it. */
  'seek:cancel': (payload: Record<string, never>, ack: Ack) => void
  /**
   * Chat between the two players (members only: a guest reads but does not
   * write). The text is filtered; at most CHAT_RATE_LIMIT messages per
   * CHAT_RATE_WINDOW_MS, otherwise "rate_limited".
   */
  'chat:send': (payload: ChatSendPayload, ack: Ack) => void
  /** The last CHAT_HISTORY_SIZE messages of the game, oldest first. Players only. */
  'chat:history': (payload: GameIdPayload, ack: Ack<ChatMessage[]>) => void
  /**
   * Enter a class room. Members only, following classAccess (age and
   * visibility), invitation for closed classes, not after being removed.
   */
  'class:join': (payload: ClassIdPayload, ack: Ack<ClassroomState>) => void
  'class:leave': (payload: ClassIdPayload, ack: Ack) => void
  /** The teacher, or the student holding the turn, plays a legal move. */
  'class:move': (payload: ClassMovePayload, ack: Ack) => void
  /** Teacher only: sets up any legal position. */
  'class:position': (payload: ClassPositionPayload, ack: Ack) => void
  /** Teacher only: replaces the arrows on the board. */
  'class:arrows': (payload: ClassArrowsPayload, ack: Ack) => void
  /** Teacher only: lets a student in the room move (or takes the turn back). */
  'class:turn': (payload: ClassTurnPayload, ack: Ack) => void
  /** Room chat, filtered, same limit as the game chat. */
  'class:chat': (payload: ClassChatPayload, ack: Ack) => void
  /** Teacher only: removes a student, who cannot come back to this class. */
  'class:kick': (payload: ClassKickPayload, ack: Ack) => void
  /** Teacher only: ends the class for everyone. */
  'class:end': (payload: ClassIdPayload, ack: Ack) => void
  /** Voice and video: a LiveKit token for someone in the room (v0.21). */
  'class:media': (payload: ClassIdPayload, ack: Ack<ClassMediaAccess>) => void
}

export interface ServerToClientEvents {
  /** Full state, sent after a change that is not a single move (e.g. the opponent joined). */
  'game:state': (state: GameState) => void
  'game:move': (event: MovePlayedEvent) => void
  'game:draw-offer': (event: DrawOfferEvent) => void
  'game:over': (event: GameOverEvent) => void
  /** Sent to every connection of both paired players; open the game. */
  'seek:matched': (event: SeekMatchedEvent) => void
  /** Sent to every connection of both players of the game. */
  'chat:message': (message: ChatMessage) => void
  /** A friend challenged this user (every connection of the user gets it). */
  'friend:challenge': (event: ChallengeEvent) => void
  /** New state of a class room, to everyone in it. */
  'class:state': (state: ClassroomState) => void
  /** This connection was removed from the class (or the class ended). */
  'class:closed': (event: ClassIdPayload & { reason: 'removed' | 'ended' }) => void
}

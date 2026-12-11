/** Why a player is reported. */
export const REPORT_REASONS = ['cheating', 'abuse', 'spam', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export const REPORT_DETAILS_MAX_LENGTH = 500
/** Reports a member can send per day. */
export const REPORTS_PER_DAY = 10

/** POST /api/reports */
export interface ReportRequest {
  username: string
  reason: ReportReason
  /** The game it is about, when there is one. */
  gameId?: string
  /** The class it is about, when there is one (the member must have been in it). */
  classId?: string
  details?: string
}

export interface BlockedUser {
  id: string
  username: string
  /** ISO 8601. */
  at: string
}

/** GET /api/blocks: members the signed-in member blocked. */
export interface BlocksResponse {
  blocked: BlockedUser[]
}

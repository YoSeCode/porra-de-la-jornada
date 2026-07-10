// ─── Pool Settings ────────────────────────────────────────────────────────────

export type RoundMode = "PREDEFINED" | "SEQUENTIAL";

interface BasePoolSettings {
  round_mode: RoundMode;
  require_phone_to_join: boolean;
  max_accounts_per_user: number; // default 1
  pick_deadline_hours: number;   // default 24
}

export interface SurvivorPoolSettings extends BasePoolSettings {
  max_survivors_to_split: number; // 0 = hasta 1 ganador
  allow_continue_if_single: boolean;
  reveal_picks_after_lock: boolean;
}

export interface ExactScorePoolSettings extends BasePoolSettings {
  points_1x2: number;        // default 1
  points_exact: number;      // default 3
  exact_includes_1x2: boolean; // default true
}

export type PoolSettings = SurvivorPoolSettings | ExactScorePoolSettings;

// ─── Pool Types ────────────────────────────────────────────────────────────

export type PoolType       = "SURVIVOR" | "EXACT_SCORE";
export type PoolStatus     = "DRAFT" | "OPEN" | "IN_PROGRESS" | "FINISHED" | "CANCELLED";
export type PoolVisibility = "PUBLIC" | "PRIVATE";
export type RoundStatus    = "PENDING" | "OPEN" | "LOCKED" | "PARTIALLY_FINISHED" | "FINISHED";
export type MatchStatus    = "TIMED" | "SCHEDULED" | "IN_PLAY" | "PAUSED" | "FINISHED" | "POSTPONED" | "CANCELLED" | "AWARDED";
export type MatchResult    = "H" | "A" | "D";
export type ParticipantRole   = "participant" | "moderator" | "creator";
export type ParticipantStatus = "active" | "eliminated" | "left" | "banned";
export type FriendshipStatus  = "pending" | "accepted" | "rejected" | "blocked";
export type InvitationStatus  = "pending" | "accepted" | "rejected" | "expired";
export type SurvivorPickStatus = "PENDING" | "WIN" | "LOSS" | "DRAW" | "POSTPONED" | "NO_RESULT";
export type UserRole       = "user" | "admin";
export type SubscriptionTier = "free" | "premium";
export type JoinRequestStatus = "pending" | "approved" | "rejected";
export type MakeupObligationStatus = "pending" | "fulfilled" | "cancelled";

export type NotificationType =
  | "pool_invite" | "pool_join_request" | "pool_join_approved" | "pool_join_rejected"
  | "pool_joined" | "pool_started" | "pool_finished"
  | "round_open" | "round_closing_soon" | "round_locked" | "round_finished"
  | "elimination" | "survivor_winner" | "result_graded" | "makeup_required"
  | "friend_request" | "friend_accepted" | "achievement_unlocked" | "system";

// ─── Domain entities ────────────────────────────────────────────────────────

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone_number?: string | null; // solo visible a sí mismo / managers / admins
  role: UserRole;
  subscription_tier: SubscriptionTier;
  subscription_expires_at: string | null;
  points_balance: number;
  total_points_earned: number;
  onboarding_completed: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Competition {
  id: number;
  name: string;
  code: string;
  country: string | null;
  emblem_url: string | null;
  type: string | null;
  plan: string | null;
  is_active: boolean;
  current_season_id: number | null;
  synced_at: string | null;
}

export interface Season {
  id: number;
  competition_id: number;
  start_date: string;
  end_date: string;
  year: string;
  current_matchday: number | null;
  winner_id: number | null;
}

export interface Team {
  id: number;
  name: string;
  short_name: string | null;
  tla: string | null;
  crest_url: string | null;
  country: string | null;
  founded: number | null;
  venue: string | null;
}

export interface Matchday {
  id: number;
  season_id: number;
  competition_id: number;
  matchday_number: number;
  name: string | null;
  status: RoundStatus;
  first_match_at: string | null;
  last_match_at: string | null;
}

export interface Match {
  id: number;
  matchday_id: number;
  season_id: number;
  home_team_id: number;
  away_team_id: number;
  status: MatchStatus;
  utc_date: string;
  home_score: number | null;
  away_score: number | null;
  result: MatchResult | null;
  minute: number | null;
  stage: string | null;
  // Joins
  home_team?: Team;
  away_team?: Team;
}

export interface Pool<T extends PoolSettings = PoolSettings> {
  id: string;
  creator_id: string;
  name: string;
  slug: string | null;
  description: string | null;
  type: PoolType;
  competition_id: number | null;
  season_id: number | null;
  status: PoolStatus;
  visibility: PoolVisibility;
  max_participants: number | null;
  invite_code: string | null;
  invite_link_enabled: boolean;
  entry_points_cost: number;
  prize_points: number;
  settings: T;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
  // Joins opcionales
  competition?: Competition;
  season?: Season;
  creator?: Profile;
  participants_count?: number;
  active_count?: number;
  user_participant?: PoolParticipant | null;
}

export type SurvivorPool    = Pool<SurvivorPoolSettings>;
export type ExactScorePool  = Pool<ExactScorePoolSettings>;

export interface PoolRound {
  id: number;
  pool_id: string;
  matchday_id: number;
  round_number: number;
  status: RoundStatus;
  opens_at: string | null;
  closes_at: string | null;
  graded_at: string | null;
  has_postponed: boolean;
  // Joins
  matchday?: Matchday;
  matches?: Match[];
}

export interface PoolParticipant {
  id: number;
  pool_id: string;
  user_id: string;
  account_number: number;
  display_name: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  total_points: number;
  rounds_survived: number;
  joined_at: string;
  eliminated_at: string | null;
  elimination_reason: string | null;
  // Joins
  profile?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface PoolJoinRequest {
  id: string;
  pool_id: string;
  user_id: string;
  phone_number: string | null;
  message: string | null;
  accounts_requested: number;
  accounts_granted: number | null;
  status: JoinRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  // Joins
  profile?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  pool?: Pick<Pool, "id" | "name" | "type">;
}

export interface SurvivorPick {
  id: number;
  pool_id: string;
  pool_participant_id: number;
  user_id: string;
  pool_round_id: number;
  team_id: number | null;
  match_id: number | null;
  status: SurvivorPickStatus;
  is_visible: boolean;
  no_pick: boolean;
  is_makeup_pick: boolean;
  locked_at: string | null;
  // Joins
  team?: Team;
  match?: Match;
}

export interface SurvivorUsedTeam {
  pool_participant_id: number;
  pool_id: string;
  user_id: string;
  team_id: number;
  used_in_round_id: number | null;
  team?: Team;
}

export interface SurvivorMakeupObligation {
  id: number;
  pool_id: string;
  pool_participant_id: number;
  user_id: string;
  original_round_id: number;
  original_pick_id: number | null;
  makeup_round_id: number | null;
  makeup_pick_id: number | null;
  status: MakeupObligationStatus;
}

export interface ExactScorePrediction {
  id: number;
  pool_id: string;
  pool_participant_id: number;
  user_id: string;
  pool_round_id: number;
  match_id: number;
  predicted_home: number;
  predicted_away: number;
  predicted_result: MatchResult;
  points_earned: number | null;
  is_exact: boolean | null;
  is_1x2_correct: boolean | null;
  graded_at: string | null;
  // Joins
  match?: Match;
}

export interface RoundRanking {
  id: number;
  pool_id: string;
  pool_round_id: number;
  pool_participant_id: number;
  user_id: string;
  rank: number | null;
  points: number;
  exact_scores: number;
  goals_in_exact_scores: number;
  draws_correct: number;
  matches_predicted: number;
  calculated_at: string;
  // Joins
  participant?: PoolParticipant;
}

export interface PoolRanking {
  id: number;
  pool_id: string;
  pool_participant_id: number;
  user_id: string;
  rank: number | null;
  total_points: number;
  rounds_played: number;
  rounds_won: number;
  total_exact_scores: number;
  calculated_at: string;
  // Joins
  participant?: PoolParticipant;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface PoolMessage {
  id: string;
  pool_id: string;
  user_id: string;
  content: string;
  is_deleted: boolean;
  deleted_by: string | null;
  reply_to_id: string | null;
  created_at: string;
  updated_at: string;
  // Joins
  author?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  reply_to?: Pick<PoolMessage, "id" | "content" | "author">;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_deleted: boolean;
  read_at: string | null;
  created_at: string;
  sender?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface Conversation {
  id: string;
  last_message_at: string | null;
  created_at: string;
  participants?: ConversationParticipant[];
  last_message?: DirectMessage;
  unread_count?: number;
}

export interface ConversationParticipant {
  conversation_id: string;
  user_id: string;
  last_read_at: string | null;
  profile?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface Friendship {
  id: number;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  updated_at: string;
  requester?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  addressee?: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface Achievement {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  category: "survivor" | "exact_score" | "social" | "general";
  trigger_type: "automatic" | "manual";
  trigger_condition: Record<string, unknown> | null;
  points_reward: number;
  is_active: boolean;
}

export interface UserAchievement {
  id: number;
  user_id: string;
  achievement_id: number;
  pool_id: string | null;
  unlocked_at: string;
  achievement?: Achievement;
}

export interface PointsLedgerEntry {
  id: string;
  user_id: string;
  amount: number;
  type: "pool_prize" | "pool_entry" | "achievement" | "welcome_bonus" | "admin_grant" | "admin_deduct" | "refund";
  description: string | null;
  related_pool_id: string | null;
  related_achievement_id: number | null;
  created_at: string;
}

// ─── Create/Update DTOs ────────────────────────────────────────────────────

export interface CreatePoolDto {
  name: string;
  description?: string;
  type: PoolType;
  competition_id: number;
  season_id: number;
  visibility: PoolVisibility;
  max_participants?: number;
  entry_points_cost?: number;
  prize_points?: number;
  settings: Partial<PoolSettings>;
  // Para PREDEFINED: array de matchday_ids
  // Para SEQUENTIAL: solo se añaden automáticamente
  matchday_ids?: number[];
}

export interface SendJoinRequestDto {
  pool_id: string;
  phone_number?: string;
  message?: string;
  accounts_requested?: number;
}

export interface SurvivorPickDto {
  pool_participant_id: number;
  pool_round_id: number;
  team_id: number;
  is_makeup_pick?: boolean;
}

export interface ExactScorePredictionDto {
  pool_participant_id: number;
  pool_round_id: number;
  predictions: Array<{
    match_id: number;
    predicted_home: number;
    predicted_away: number;
  }>;
}

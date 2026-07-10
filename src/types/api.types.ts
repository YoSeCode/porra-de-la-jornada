// ─── API Response Types ────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface FootballDataMatch {
  id: number;
  utcDate: string;
  status: string;
  matchday: number;
  stage: string;
  homeTeam: { id: number; name: string; shortName: string; tla: string; crest: string };
  awayTeam: { id: number; name: string; shortName: string; tla: string; crest: string };
  score: {
    winner: "HOME_TEAM" | "AWAY_TEAM" | "DRAW" | null;
    fullTime: { home: number | null; away: number | null };
    halfTime: { home: number | null; away: number | null };
  };
  referees: Array<{ name: string; type: string }>;
}

export interface FootballDataCompetition {
  id: number;
  name: string;
  code: string;
  type: string;
  emblem: string;
  plan: string;
  currentSeason: {
    id: number;
    startDate: string;
    endDate: string;
    currentMatchday: number;
    winner: { id: number; name: string } | null;
  };
}

export interface FootballDataTeam {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  crest: string;
  address: string;
  website: string;
  founded: number;
  clubColors: string;
  venue: string;
}

// ─── Supabase Realtime Payloads ────────────────────────────────────────────

export interface RealtimePoolMessage {
  id: string;
  pool_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author_username: string;
  author_avatar_url: string | null;
}

export interface RealtimeNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export interface PresenceUser {
  user_id: string;
  username: string;
  avatar_url: string | null;
  online_at: string;
}

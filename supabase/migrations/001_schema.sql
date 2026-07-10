-- ============================================================
-- MIGRACIÓN 001: SCHEMA COMPLETO
-- Porra de la Jornada
-- Versión: 1.0.0 — incorpora todas las decisiones de diseño
-- ============================================================

-- ─── Extensiones ─────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ─── Enum Types ───────────────────────────────────────────────
CREATE TYPE pool_type AS ENUM ('SURVIVOR', 'EXACT_SCORE');

CREATE TYPE pool_status AS ENUM (
  'DRAFT', 'OPEN', 'IN_PROGRESS', 'FINISHED', 'CANCELLED'
);

CREATE TYPE pool_visibility AS ENUM ('PUBLIC', 'PRIVATE');

-- PARTIALLY_FINISHED: matchday tiene partidos aplazados aún por jugarse
CREATE TYPE pool_round_status AS ENUM (
  'PENDING', 'OPEN', 'LOCKED', 'PARTIALLY_FINISHED', 'FINISHED'
);

CREATE TYPE match_status AS ENUM (
  'TIMED', 'SCHEDULED', 'IN_PLAY', 'PAUSED',
  'FINISHED', 'POSTPONED', 'CANCELLED', 'AWARDED'
);

CREATE TYPE match_result AS ENUM ('H', 'A', 'D');

CREATE TYPE participant_role AS ENUM ('participant', 'moderator', 'creator');

CREATE TYPE participant_status AS ENUM (
  'active', 'eliminated', 'left', 'banned'
);

CREATE TYPE friendship_status AS ENUM (
  'pending', 'accepted', 'rejected', 'blocked'
);

CREATE TYPE invitation_status AS ENUM (
  'pending', 'accepted', 'rejected', 'expired'
);

-- POSTPONED: equipo elegido no jugó (partido aplazado)
CREATE TYPE survivor_pick_status AS ENUM (
  'PENDING', 'WIN', 'LOSS', 'DRAW', 'POSTPONED', 'NO_RESULT'
);

CREATE TYPE user_role AS ENUM ('user', 'admin');

CREATE TYPE subscription_tier AS ENUM ('free', 'premium');

CREATE TYPE notification_type AS ENUM (
  'pool_invite',
  'pool_join_request',       -- admin recibe solicitud de unión
  'pool_join_approved',      -- usuario: solicitud aceptada
  'pool_join_rejected',      -- usuario: solicitud rechazada
  'pool_joined',             -- creator: alguien se unió
  'pool_started',
  'pool_finished',
  'round_open',
  'round_closing_soon',      -- recordatorio 2h antes
  'round_locked',
  'round_finished',
  'elimination',             -- usuario eliminado en supervivencia
  'survivor_winner',
  'result_graded',
  'makeup_required',         -- usuario debe hacer pick de recuperación
  'friend_request',
  'friend_accepted',
  'achievement_unlocked',
  'system'
);

-- ─── PROFILES ─────────────────────────────────────────────────
-- Extiende auth.users de Supabase
CREATE TABLE public.profiles (
  id                      UUID        PRIMARY KEY
                            REFERENCES auth.users(id) ON DELETE CASCADE,
  username                TEXT        UNIQUE NOT NULL
                            CHECK (length(username) BETWEEN 3 AND 30)
                            CHECK (username ~ '^[a-zA-Z0-9_-]+$'),
  display_name            TEXT        CHECK (length(display_name) <= 50),
  avatar_url              TEXT,
  bio                     TEXT        CHECK (length(bio) <= 300),
  -- Teléfono opcional; visible solo a sí mismo, creadores de sus porras, admins
  phone_number            TEXT,
  role                    user_role   NOT NULL DEFAULT 'user',
  -- Suscripción premium (Stripe para futuro)
  subscription_tier       subscription_tier NOT NULL DEFAULT 'free',
  subscription_expires_at TIMESTAMPTZ,
  stripe_customer_id      TEXT,
  -- Puntos internos (Coronas)
  points_balance          INTEGER     NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  total_points_earned     INTEGER     NOT NULL DEFAULT 0,
  -- Estado cuenta
  onboarding_completed    BOOLEAN     NOT NULL DEFAULT false,
  is_active               BOOLEAN     NOT NULL DEFAULT true,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── COMPETITIONS (football-data.org) ─────────────────────────
CREATE TABLE public.competitions (
  id                INTEGER     PRIMARY KEY,   -- ID football-data.org
  name              TEXT        NOT NULL,
  code              TEXT        UNIQUE NOT NULL, -- PD, PL, CL...
  country           TEXT,
  emblem_url        TEXT,
  type              TEXT,                       -- LEAGUE | CUP
  plan              TEXT,                       -- TIER_ONE, TIER_TWO...
  is_active         BOOLEAN     NOT NULL DEFAULT true,
  current_season_id INTEGER,                    -- FK añadida tras seasons
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  synced_at         TIMESTAMPTZ
);

-- ─── SEASONS ──────────────────────────────────────────────────
CREATE TABLE public.seasons (
  id                INTEGER     PRIMARY KEY,
  competition_id    INTEGER     NOT NULL REFERENCES public.competitions(id),
  start_date        DATE        NOT NULL,
  end_date          DATE        NOT NULL,
  year              TEXT        NOT NULL,       -- "2024/25"
  current_matchday  INTEGER,
  winner_id         INTEGER,                    -- FK a teams (diferida)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.competitions
  ADD CONSTRAINT competitions_current_season_fk
  FOREIGN KEY (current_season_id) REFERENCES public.seasons(id);

-- ─── TEAMS ────────────────────────────────────────────────────
CREATE TABLE public.teams (
  id          INTEGER     PRIMARY KEY,
  name        TEXT        NOT NULL,
  short_name  TEXT,
  tla         TEXT,        -- 3 letras: FCB, RMA...
  crest_url   TEXT,
  country     TEXT,
  founded     INTEGER,
  venue       TEXT,
  website     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.seasons
  ADD CONSTRAINT seasons_winner_id_fk
  FOREIGN KEY (winner_id) REFERENCES public.teams(id);

-- Equipos por competición y temporada
CREATE TABLE public.competition_teams (
  competition_id  INTEGER NOT NULL REFERENCES public.competitions(id),
  season_id       INTEGER NOT NULL REFERENCES public.seasons(id),
  team_id         INTEGER NOT NULL REFERENCES public.teams(id),
  PRIMARY KEY (competition_id, season_id, team_id)
);

-- ─── MATCHDAYS (Jornadas) ──────────────────────────────────────
CREATE TABLE public.matchdays (
  id                SERIAL      PRIMARY KEY,
  season_id         INTEGER     NOT NULL REFERENCES public.seasons(id),
  competition_id    INTEGER     NOT NULL REFERENCES public.competitions(id),
  matchday_number   INTEGER     NOT NULL,
  name              TEXT,       -- "Jornada 1", "Cuartos de Final"...
  status            pool_round_status NOT NULL DEFAULT 'PENDING',
  first_match_at    TIMESTAMPTZ,
  last_match_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (season_id, matchday_number)
);

-- ─── MATCHES (Partidos) ───────────────────────────────────────
CREATE TABLE public.matches (
  id              INTEGER       PRIMARY KEY,
  matchday_id     INTEGER       NOT NULL REFERENCES public.matchdays(id),
  season_id       INTEGER       NOT NULL REFERENCES public.seasons(id),
  home_team_id    INTEGER       NOT NULL REFERENCES public.teams(id),
  away_team_id    INTEGER       NOT NULL REFERENCES public.teams(id),
  status          match_status  NOT NULL DEFAULT 'SCHEDULED',
  utc_date        TIMESTAMPTZ   NOT NULL,
  home_score      INTEGER,
  away_score      INTEGER,
  result          match_result,  -- calculado al finalizar
  minute          INTEGER,       -- si está en juego
  stage           TEXT,          -- REGULAR_SEASON, ROUND_OF_16...
  referee         TEXT,
  last_updated_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ─── POOLS (Porras) ───────────────────────────────────────────
-- settings JSONB schema:
-- {
--   round_mode: 'PREDEFINED' | 'SEQUENTIAL',
--   require_phone_to_join: boolean,
--   max_accounts_per_user: number (default 1),
--   pick_deadline_hours: number (default 24),
--   -- SURVIVOR:
--   max_survivors_to_split: number (0 = sin límite hasta 1 ganador),
--   allow_continue_if_single: boolean,
--   reveal_picks_after_lock: boolean,
--   -- EXACT_SCORE:
--   points_1x2: number (default 1),
--   points_exact: number (default 3),
--   exact_includes_1x2: boolean (default true),
-- }
CREATE TABLE public.pools (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id            UUID          NOT NULL REFERENCES public.profiles(id),
  name                  TEXT          NOT NULL CHECK (length(name) BETWEEN 3 AND 80),
  slug                  TEXT          UNIQUE,
  description           TEXT          CHECK (length(description) <= 500),
  type                  pool_type     NOT NULL,
  competition_id        INTEGER       REFERENCES public.competitions(id),
  season_id             INTEGER       REFERENCES public.seasons(id),
  status                pool_status   NOT NULL DEFAULT 'DRAFT',
  visibility            pool_visibility NOT NULL DEFAULT 'PRIVATE',
  max_participants      INTEGER       CHECK (max_participants > 0),
  invite_code           TEXT          UNIQUE,
  invite_link_enabled   BOOLEAN       NOT NULL DEFAULT true,
  entry_points_cost     INTEGER       NOT NULL DEFAULT 0 CHECK (entry_points_cost >= 0),
  prize_points          INTEGER       NOT NULL DEFAULT 0 CHECK (prize_points >= 0),
  settings              JSONB         NOT NULL DEFAULT '{}',
  starts_at             TIMESTAMPTZ,
  ends_at               TIMESTAMPTZ,
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ─── POOL ROUNDS (Jornadas dentro de una porra) ───────────────
CREATE TABLE public.pool_rounds (
  id              SERIAL            PRIMARY KEY,
  pool_id         UUID              NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  matchday_id     INTEGER           NOT NULL REFERENCES public.matchdays(id),
  round_number    INTEGER           NOT NULL,
  status          pool_round_status NOT NULL DEFAULT 'PENDING',
  opens_at        TIMESTAMPTZ,
  closes_at       TIMESTAMPTZ,    -- Cierre automático: 24h antes del primer partido
  graded_at       TIMESTAMPTZ,
  has_postponed   BOOLEAN           NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  UNIQUE (pool_id, matchday_id),
  UNIQUE (pool_id, round_number)
);

-- ─── POOL PARTICIPANTS (Multi-cuenta por usuario) ─────────────
-- Un mismo usuario puede tener N cuentas en la misma porra.
-- Cada cuenta es un jugador independiente: picks, ranking, puntos.
-- account_number=1 es la primera cuenta; display_name='username' si solo tiene una.
-- Si tiene múltiples: 'username#1', 'username#2', etc.
CREATE TABLE public.pool_participants (
  id                  SERIAL            PRIMARY KEY,
  pool_id             UUID              NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  user_id             UUID              NOT NULL REFERENCES public.profiles(id),
  account_number      INTEGER           NOT NULL DEFAULT 1 CHECK (account_number > 0),
  display_name        TEXT              NOT NULL,
  role                participant_role  NOT NULL DEFAULT 'participant',
  status              participant_status NOT NULL DEFAULT 'active',
  total_points        INTEGER           NOT NULL DEFAULT 0,
  rounds_survived     INTEGER           NOT NULL DEFAULT 0,
  joined_at           TIMESTAMPTZ       NOT NULL DEFAULT now(),
  eliminated_at       TIMESTAMPTZ,
  elimination_reason  TEXT,
  last_activity_at    TIMESTAMPTZ,
  UNIQUE (pool_id, user_id, account_number)
);

-- ─── POOL JOIN REQUESTS (Solicitudes de entrada) ──────────────
-- Solo para porras privadas. El creator/moderadores aprueban o rechazan.
-- El usuario indica cuántas cuentas quiere; el admin concede <= solicitadas.
CREATE TABLE public.pool_join_requests (
  id                  UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id             UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  user_id             UUID    NOT NULL REFERENCES public.profiles(id),
  -- Teléfono si el pool lo exige (pools.settings->>'require_phone_to_join')
  phone_number        TEXT,
  message             TEXT    CHECK (length(message) <= 500),
  accounts_requested  INTEGER NOT NULL DEFAULT 1 CHECK (accounts_requested BETWEEN 1 AND 10),
  accounts_granted    INTEGER CHECK (accounts_granted BETWEEN 1 AND accounts_requested),
  status              TEXT    NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by         UUID    REFERENCES public.profiles(id),
  reviewed_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Solo 1 solicitud pendiente por usuario por porra
  UNIQUE (pool_id, user_id)
);

-- ─── POOL INVITATIONS (Invitaciones directas) ─────────────────
CREATE TABLE public.pool_invitations (
  id              UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id         UUID              NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  invited_by      UUID              NOT NULL REFERENCES public.profiles(id),
  invited_email   TEXT,
  invited_user_id UUID              REFERENCES public.profiles(id),
  status          invitation_status NOT NULL DEFAULT 'pending',
  expires_at      TIMESTAMPTZ       NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  created_at      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  CONSTRAINT invitation_has_target
    CHECK (invited_email IS NOT NULL OR invited_user_id IS NOT NULL)
);

-- ─── SURVIVOR PICKS ───────────────────────────────────────────
-- Referenciado por pool_participant_id para soporte multi-cuenta.
-- is_makeup_pick=true: pick de recuperación por partido aplazado.
CREATE TABLE public.survivor_picks (
  id                  SERIAL              PRIMARY KEY,
  pool_id             UUID                NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  pool_participant_id INTEGER             NOT NULL
                        REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  user_id             UUID                NOT NULL REFERENCES public.profiles(id),
  pool_round_id       INTEGER             NOT NULL REFERENCES public.pool_rounds(id),
  team_id             INTEGER             REFERENCES public.teams(id),
  match_id            INTEGER             REFERENCES public.matches(id),
  status              survivor_pick_status NOT NULL DEFAULT 'PENDING',
  is_visible          BOOLEAN             NOT NULL DEFAULT false,
  no_pick             BOOLEAN             NOT NULL DEFAULT false,
  is_makeup_pick      BOOLEAN             NOT NULL DEFAULT false,
  locked_at           TIMESTAMPTZ,
  created_at          TIMESTAMPTZ         NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ         NOT NULL DEFAULT now(),
  UNIQUE (pool_participant_id, pool_round_id, is_makeup_pick),
  CONSTRAINT survivor_pick_valid CHECK (
    (team_id IS NOT NULL AND no_pick = false) OR
    (team_id IS NULL AND no_pick = true)
  )
);

-- ─── SURVIVOR USED TEAMS (por cuenta, no por usuario) ─────────
-- Cada cuenta tiene su propio historial independiente.
CREATE TABLE public.survivor_used_teams (
  pool_participant_id INTEGER NOT NULL
                        REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  pool_id             UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  user_id             UUID    NOT NULL REFERENCES public.profiles(id),
  team_id             INTEGER NOT NULL REFERENCES public.teams(id),
  used_in_round_id    INTEGER REFERENCES public.pool_rounds(id),
  PRIMARY KEY (pool_participant_id, team_id)
);

-- ─── SURVIVOR MAKEUP OBLIGATIONS ──────────────────────────────
-- Registra la obligación de hacer pick de recuperación en la siguiente jornada
-- cuando el partido del equipo elegido fue aplazado.
CREATE TABLE public.survivor_makeup_obligations (
  id                    SERIAL  PRIMARY KEY,
  pool_id               UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  pool_participant_id   INTEGER NOT NULL
                          REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  user_id               UUID    NOT NULL REFERENCES public.profiles(id),
  original_round_id     INTEGER NOT NULL REFERENCES public.pool_rounds(id),
  original_pick_id      INTEGER REFERENCES public.survivor_picks(id),
  -- La jornada en la que cumple la obligación
  makeup_round_id       INTEGER REFERENCES public.pool_rounds(id),
  makeup_pick_id        INTEGER REFERENCES public.survivor_picks(id),
  -- 'pending': aún no hecho | 'fulfilled': completado | 'cancelled': partido no se jugará
  status                TEXT    NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'fulfilled', 'cancelled')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pool_participant_id, original_round_id)
);

-- ─── EXACT SCORE PREDICTIONS ──────────────────────────────────
CREATE TABLE public.exact_score_predictions (
  id                  SERIAL        PRIMARY KEY,
  pool_id             UUID          NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  pool_participant_id INTEGER       NOT NULL
                        REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  user_id             UUID          NOT NULL REFERENCES public.profiles(id),
  pool_round_id       INTEGER       NOT NULL REFERENCES public.pool_rounds(id),
  match_id            INTEGER       NOT NULL REFERENCES public.matches(id),
  predicted_home      INTEGER       NOT NULL CHECK (predicted_home >= 0),
  predicted_away      INTEGER       NOT NULL CHECK (predicted_away >= 0),
  predicted_result    match_result  NOT NULL,
  points_earned       INTEGER,      -- NULL hasta calificación
  is_exact            BOOLEAN,      -- NULL hasta calificación
  is_1x2_correct      BOOLEAN,      -- NULL hasta calificación
  graded_at           TIMESTAMPTZ,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
  UNIQUE (pool_participant_id, match_id)
);

-- ─── ROUND RANKINGS (precalculado por jornada, por cuenta) ────
CREATE TABLE public.round_rankings (
  id                      SERIAL  PRIMARY KEY,
  pool_id                 UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  pool_round_id           INTEGER NOT NULL REFERENCES public.pool_rounds(id),
  pool_participant_id     INTEGER NOT NULL
                            REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  user_id                 UUID    NOT NULL REFERENCES public.profiles(id),
  rank                    INTEGER,
  points                  INTEGER NOT NULL DEFAULT 0,
  exact_scores            INTEGER NOT NULL DEFAULT 0,
  goals_in_exact_scores   INTEGER NOT NULL DEFAULT 0,
  draws_correct           INTEGER NOT NULL DEFAULT 0,
  matches_predicted       INTEGER NOT NULL DEFAULT 0,
  calculated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pool_id, pool_round_id, pool_participant_id)
);

-- ─── POOL RANKINGS (global acumulado por porra, por cuenta) ───
CREATE TABLE public.pool_rankings (
  id                  SERIAL  PRIMARY KEY,
  pool_id             UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  pool_participant_id INTEGER NOT NULL
                        REFERENCES public.pool_participants(id) ON DELETE CASCADE,
  user_id             UUID    NOT NULL REFERENCES public.profiles(id),
  rank                INTEGER,
  total_points        INTEGER NOT NULL DEFAULT 0,
  rounds_played       INTEGER NOT NULL DEFAULT 0,
  rounds_won          INTEGER NOT NULL DEFAULT 0,
  total_exact_scores  INTEGER NOT NULL DEFAULT 0,
  calculated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pool_id, pool_participant_id)
);

-- ─── NOTIFICATIONS ─────────────────────────────────────────────
CREATE TABLE public.notifications (
  id          UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID              NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type        notification_type NOT NULL,
  title       TEXT              NOT NULL,
  body        TEXT              NOT NULL,
  data        JSONB             NOT NULL DEFAULT '{}',
  is_read     BOOLEAN           NOT NULL DEFAULT false,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ       NOT NULL DEFAULT now()
);

-- ─── POOL MESSAGES (Chat de porra) ───────────────────────────
CREATE TABLE public.pool_messages (
  id            UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id       UUID    NOT NULL REFERENCES public.pools(id) ON DELETE CASCADE,
  user_id       UUID    NOT NULL REFERENCES public.profiles(id),
  content       TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 1000),
  is_deleted    BOOLEAN NOT NULL DEFAULT false,
  deleted_by    UUID    REFERENCES public.profiles(id),
  reply_to_id   UUID    REFERENCES public.pool_messages(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── CONVERSATIONS & DIRECT MESSAGES ─────────────────────────
CREATE TABLE public.conversations (
  id                UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  last_message_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.conversation_participants (
  conversation_id   UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES public.profiles(id),
  last_read_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE public.direct_messages (
  id                UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id   UUID    NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id         UUID    NOT NULL REFERENCES public.profiles(id),
  content           TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 1000),
  is_deleted        BOOLEAN NOT NULL DEFAULT false,
  read_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── FRIENDSHIPS ──────────────────────────────────────────────
CREATE TABLE public.friendships (
  id              SERIAL            PRIMARY KEY,
  requester_id    UUID              NOT NULL REFERENCES public.profiles(id),
  addressee_id    UUID              NOT NULL REFERENCES public.profiles(id),
  status          friendship_status NOT NULL DEFAULT 'pending',
  created_at      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  CONSTRAINT no_self_friendship CHECK (requester_id <> addressee_id),
  UNIQUE (requester_id, addressee_id)
);

-- ─── ACHIEVEMENTS ─────────────────────────────────────────────
CREATE TABLE public.achievements (
  id                SERIAL  PRIMARY KEY,
  code              TEXT    UNIQUE NOT NULL,
  name              TEXT    NOT NULL,
  description       TEXT    NOT NULL,
  icon              TEXT    NOT NULL,
  category          TEXT    NOT NULL,
  trigger_type      TEXT    NOT NULL DEFAULT 'automatic',
  -- JSON: {type: 'survivor_wins', count: 1}
  trigger_condition JSONB,
  points_reward     INTEGER NOT NULL DEFAULT 0,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_achievements (
  id                SERIAL  PRIMARY KEY,
  user_id           UUID    NOT NULL REFERENCES public.profiles(id),
  achievement_id    INTEGER NOT NULL REFERENCES public.achievements(id),
  pool_id           UUID    REFERENCES public.pools(id),
  unlocked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, achievement_id)
);

-- ─── POINTS LEDGER (registro contable) ───────────────────────
CREATE TABLE public.points_ledger (
  id                      UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID    NOT NULL REFERENCES public.profiles(id),
  amount                  INTEGER NOT NULL,
  type                    TEXT    NOT NULL
    CHECK (type IN (
      'pool_prize', 'pool_entry', 'achievement',
      'welcome_bonus', 'admin_grant', 'admin_deduct', 'refund'
    )),
  description             TEXT,
  related_pool_id         UUID    REFERENCES public.pools(id),
  related_achievement_id  INTEGER REFERENCES public.achievements(id),
  created_by              UUID    REFERENCES public.profiles(id),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── API SYNC LOGS ────────────────────────────────────────────
CREATE TABLE public.api_sync_logs (
  id                SERIAL  PRIMARY KEY,
  sync_type         TEXT    NOT NULL,
  competition_id    INTEGER REFERENCES public.competitions(id),
  season_id         INTEGER REFERENCES public.seasons(id),
  matchday_number   INTEGER,
  status            TEXT    NOT NULL DEFAULT 'running',
  records_synced    INTEGER NOT NULL DEFAULT 0,
  api_calls_used    INTEGER NOT NULL DEFAULT 0,
  error_message     TEXT,
  started_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at      TIMESTAMPTZ
);

-- ─── ADMIN AUDIT LOGS ────────────────────────────────────────
CREATE TABLE public.admin_audit_logs (
  id            SERIAL  PRIMARY KEY,
  admin_id      UUID    NOT NULL REFERENCES public.profiles(id),
  action        TEXT    NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  old_data      JSONB,
  new_data      JSONB,
  ip_address    INET,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── ÍNDICES ─────────────────────────────────────────────────
CREATE INDEX idx_profiles_username        ON public.profiles (username);
CREATE INDEX idx_profiles_role            ON public.profiles (role) WHERE role = 'admin';
CREATE INDEX idx_profiles_subscription    ON public.profiles (subscription_tier) WHERE subscription_tier = 'premium';

CREATE INDEX idx_matchdays_season         ON public.matchdays (season_id, matchday_number);
CREATE INDEX idx_matches_matchday         ON public.matches (matchday_id);
CREATE INDEX idx_matches_status           ON public.matches (status) WHERE status IN ('SCHEDULED','IN_PLAY','PAUSED');
CREATE INDEX idx_matches_utc_date         ON public.matches (utc_date);
CREATE INDEX idx_matches_home_team        ON public.matches (home_team_id);
CREATE INDEX idx_matches_away_team        ON public.matches (away_team_id);

CREATE INDEX idx_pools_creator            ON public.pools (creator_id);
CREATE INDEX idx_pools_visibility_status  ON public.pools (visibility, status);
CREATE INDEX idx_pools_slug               ON public.pools (slug) WHERE slug IS NOT NULL;
CREATE INDEX idx_pools_invite_code        ON public.pools (invite_code) WHERE invite_code IS NOT NULL;
CREATE INDEX idx_pools_competition        ON public.pools (competition_id);

CREATE INDEX idx_pool_rounds_pool         ON public.pool_rounds (pool_id);
CREATE INDEX idx_pool_rounds_closes_at    ON public.pool_rounds (closes_at) WHERE status = 'OPEN';
CREATE INDEX idx_pool_rounds_matchday     ON public.pool_rounds (matchday_id);

CREATE INDEX idx_pool_participants_pool   ON public.pool_participants (pool_id);
CREATE INDEX idx_pool_participants_user   ON public.pool_participants (user_id);
CREATE INDEX idx_pool_participants_active ON public.pool_participants (pool_id, status) WHERE status = 'active';

CREATE INDEX idx_join_requests_pool       ON public.pool_join_requests (pool_id, status) WHERE status = 'pending';
CREATE INDEX idx_join_requests_user       ON public.pool_join_requests (user_id);

CREATE INDEX idx_survivor_picks_participant ON public.survivor_picks (pool_participant_id, pool_round_id);
CREATE INDEX idx_survivor_picks_user        ON public.survivor_picks (user_id, pool_id);
CREATE INDEX idx_survivor_picks_pending     ON public.survivor_picks (pool_round_id, status) WHERE status = 'PENDING';
CREATE INDEX idx_survivor_picks_postponed   ON public.survivor_picks (pool_id) WHERE status = 'POSTPONED';
CREATE INDEX idx_survivor_used_participant  ON public.survivor_used_teams (pool_participant_id);
CREATE INDEX idx_makeup_obligations_pending ON public.survivor_makeup_obligations (pool_participant_id) WHERE status = 'pending';

CREATE INDEX idx_exact_predictions_round    ON public.exact_score_predictions (pool_round_id);
CREATE INDEX idx_exact_predictions_user     ON public.exact_score_predictions (user_id, pool_id);
CREATE INDEX idx_exact_predictions_ungraded ON public.exact_score_predictions (pool_round_id) WHERE graded_at IS NULL;

CREATE INDEX idx_round_rankings_pool_round  ON public.round_rankings (pool_id, pool_round_id, rank);
CREATE INDEX idx_pool_rankings_pool         ON public.pool_rankings (pool_id, rank);

CREATE INDEX idx_notifications_user_unread  ON public.notifications (user_id, created_at DESC) WHERE is_read = false;
CREATE INDEX idx_notifications_user         ON public.notifications (user_id, created_at DESC);

CREATE INDEX idx_pool_messages_pool         ON public.pool_messages (pool_id, created_at);
CREATE INDEX idx_direct_messages_conv       ON public.direct_messages (conversation_id, created_at);
CREATE INDEX idx_conv_participants_user     ON public.conversation_participants (user_id);

CREATE INDEX idx_friendships_requester      ON public.friendships (requester_id);
CREATE INDEX idx_friendships_addressee      ON public.friendships (addressee_id);

CREATE INDEX idx_points_ledger_user         ON public.points_ledger (user_id, created_at DESC);
CREATE INDEX idx_api_sync_logs_type         ON public.api_sync_logs (sync_type, started_at DESC);

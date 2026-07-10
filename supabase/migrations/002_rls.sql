-- ============================================================
-- MIGRACIÓN 002: ROW LEVEL SECURITY (RLS)
-- Porra de la Jornada
-- ============================================================

-- ─── Funciones helper (SECURITY DEFINER para bypass RLS) ─────

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

-- Comprueba si el usuario es participante activo/eliminado de la porra (cualquier cuenta)
CREATE OR REPLACE FUNCTION public.is_pool_participant(p_pool_id UUID)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pool_participants
    WHERE pool_id = p_pool_id
      AND user_id = auth.uid()
      AND status IN ('active', 'eliminated')
  );
$$;

-- Comprueba si el usuario es creator o moderador (cualquier cuenta)
CREATE OR REPLACE FUNCTION public.is_pool_manager(p_pool_id UUID)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pool_participants
    WHERE pool_id = p_pool_id
      AND user_id = auth.uid()
      AND role IN ('creator', 'moderator')
  );
$$;

-- Comprueba si el usuario es premium
CREATE OR REPLACE FUNCTION public.is_premium()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND subscription_tier = 'premium'
      AND (subscription_expires_at IS NULL OR subscription_expires_at > now())
  );
$$;

-- ─── Activar RLS en todas las tablas ─────────────────────────
ALTER TABLE public.profiles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competitions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_teams      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matchdays              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pools                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_rounds            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_participants      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_join_requests     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_invitations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survivor_picks         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survivor_used_teams    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survivor_makeup_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exact_score_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.round_rankings         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_rankings          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pool_messages          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.points_ledger          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs       ENABLE ROW LEVEL SECURITY;

-- ─── PROFILES ─────────────────────────────────────────────────
-- Lectura pública limitada (username, display_name, avatar_url)
-- La columna phone_number es sensible → políticas separadas
CREATE POLICY "profiles_select_basic" ON public.profiles
  FOR SELECT TO authenticated
  USING (true);
-- Nota: el phone_number se filtra a nivel de query en la app,
-- no a nivel de columna aquí. Se usa SELECT específico de columnas.
-- Para el servicio público (anon), la app usa service_role con restricción de columnas.

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    -- No permitir cambio de rol ni stripe_customer_id desde cliente
    -- En RLS, WITH CHECK usa el nombre de columna directamente (= valor nuevo)
    -- y una subconsulta para leer el valor actual almacenado
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND stripe_customer_id IS NOT DISTINCT FROM (
      SELECT p.stripe_customer_id FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND subscription_tier IS NOT DISTINCT FROM (
      SELECT p.subscription_tier FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ─── DATOS DEPORTIVOS (solo lectura para autenticados) ─────────
CREATE POLICY "competitions_select" ON public.competitions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "seasons_select" ON public.seasons
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "teams_select" ON public.teams
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "competition_teams_select" ON public.competition_teams
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "matchdays_select" ON public.matchdays
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "matches_select" ON public.matches
  FOR SELECT TO authenticated USING (true);

-- ─── POOLS ─────────────────────────────────────────────────────
CREATE POLICY "pools_select_public" ON public.pools
  FOR SELECT TO authenticated
  USING (visibility = 'PUBLIC' AND status <> 'CANCELLED');

CREATE POLICY "pools_select_participant" ON public.pools
  FOR SELECT TO authenticated
  USING (public.is_pool_participant(id));

CREATE POLICY "pools_select_creator" ON public.pools
  FOR SELECT TO authenticated
  USING (creator_id = auth.uid());

CREATE POLICY "pools_select_admin" ON public.pools
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- Crear porra: verificar límite según tier
CREATE POLICY "pools_insert" ON public.pools
  FOR INSERT TO authenticated
  WITH CHECK (
    creator_id = auth.uid()
    AND (
      -- Premium: sin límite
      public.is_premium()
      OR
      -- Free: máximo 1 porra activa
      (SELECT COUNT(*) FROM public.pools
       WHERE creator_id = auth.uid()
         AND status IN ('DRAFT','OPEN','IN_PROGRESS')) < 1
    )
  );

CREATE POLICY "pools_update_manager" ON public.pools
  FOR UPDATE TO authenticated
  USING (public.is_pool_manager(id) OR public.is_admin())
  WITH CHECK (public.is_pool_manager(id) OR public.is_admin());

CREATE POLICY "pools_delete_admin" ON public.pools
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ─── POOL ROUNDS ───────────────────────────────────────────────
CREATE POLICY "pool_rounds_select" ON public.pool_rounds
  FOR SELECT TO authenticated
  USING (
    public.is_pool_participant(pool_id)
    OR (SELECT creator_id FROM public.pools WHERE id = pool_id) = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "pool_rounds_insert_manager" ON public.pool_rounds
  FOR INSERT TO authenticated
  WITH CHECK (public.is_pool_manager(pool_id) OR public.is_admin());

CREATE POLICY "pool_rounds_update_manager" ON public.pool_rounds
  FOR UPDATE TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin());

-- ─── POOL PARTICIPANTS ─────────────────────────────────────────
CREATE POLICY "pool_participants_select" ON public.pool_participants
  FOR SELECT TO authenticated
  USING (public.is_pool_participant(pool_id) OR public.is_admin());

-- Insertar propio: solo desde approve_join_request function (SECURITY DEFINER)
-- Desde el cliente nunca se inserta directamente → solo vía function
CREATE POLICY "pool_participants_insert_system" ON public.pool_participants
  FOR INSERT TO service_role
  WITH CHECK (true);

CREATE POLICY "pool_participants_update_manager" ON public.pool_participants
  FOR UPDATE TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin());

-- ─── POOL JOIN REQUESTS ────────────────────────────────────────
-- El usuario puede ver sus propias solicitudes
CREATE POLICY "join_requests_select_own" ON public.pool_join_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- El manager puede ver las solicitudes de su porra
CREATE POLICY "join_requests_select_manager" ON public.pool_join_requests
  FOR SELECT TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin());

-- El usuario envía su propia solicitud
CREATE POLICY "join_requests_insert_own" ON public.pool_join_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    -- Verificar que la porra existe y acepta solicitudes
    AND EXISTS (
      SELECT 1 FROM public.pools
      WHERE id = pool_id
        AND status IN ('OPEN','IN_PROGRESS')
        AND (
          max_participants IS NULL
          OR (
            SELECT COUNT(*) FROM public.pool_participants pp
            WHERE pp.pool_id = pool_id AND pp.status = 'active'
          ) < max_participants
        )
    )
    -- El usuario no debe ser ya participante
    AND NOT public.is_pool_participant(pool_id)
    -- Verificar límite de participantes premium/free
    AND (
      public.is_premium()
      OR (
        SELECT COUNT(*) FROM public.pool_participants pp2
        WHERE pp2.pool_id = pool_id
      ) < 20
    )
  );

-- Manager/admin pueden actualizar solicitudes (aprobar/rechazar)
CREATE POLICY "join_requests_update_manager" ON public.pool_join_requests
  FOR UPDATE TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin())
  WITH CHECK (public.is_pool_manager(pool_id) OR public.is_admin());

-- ─── POOL INVITATIONS ──────────────────────────────────────────
CREATE POLICY "invitations_select" ON public.pool_invitations
  FOR SELECT TO authenticated
  USING (
    invited_by = auth.uid()
    OR invited_user_id = auth.uid()
    OR public.is_pool_manager(pool_id)
    OR public.is_admin()
  );

CREATE POLICY "invitations_insert_participant" ON public.pool_invitations
  FOR INSERT TO authenticated
  WITH CHECK (invited_by = auth.uid() AND public.is_pool_participant(pool_id));

CREATE POLICY "invitations_update_invited" ON public.pool_invitations
  FOR UPDATE TO authenticated
  USING (
    invited_user_id = auth.uid()
    OR public.is_pool_manager(pool_id)
    OR public.is_admin()
  );

-- ─── SURVIVOR PICKS (clave: secreto hasta el cierre) ───────────
-- Siempre puedes ver tus propios picks
CREATE POLICY "survivor_picks_select_own" ON public.survivor_picks
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Picks ajenos: solo si is_visible = true (tras cierre de ronda)
CREATE POLICY "survivor_picks_select_others_after_lock" ON public.survivor_picks
  FOR SELECT TO authenticated
  USING (
    is_visible = true
    AND public.is_pool_participant(pool_id)
  );

-- Manager/admin puede ver todos los picks
CREATE POLICY "survivor_picks_select_manager" ON public.survivor_picks
  FOR SELECT TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin());

-- Insertar pick: solo en ronda OPEN, como participante activo de esa cuenta
CREATE POLICY "survivor_picks_insert_own" ON public.survivor_picks
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.pool_participants pp
      WHERE pp.id = pool_participant_id
        AND pp.user_id = auth.uid()
        AND pp.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.pool_rounds pr
      WHERE pr.id = pool_round_id AND pr.status = 'OPEN'
    )
  );

-- Actualizar pick: solo en ronda OPEN y propio
CREATE POLICY "survivor_picks_update_own" ON public.survivor_picks
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.pool_rounds pr
      WHERE pr.id = pool_round_id AND pr.status = 'OPEN'
    )
  );

-- ─── SURVIVOR USED TEAMS ───────────────────────────────────────
CREATE POLICY "survivor_used_teams_select" ON public.survivor_used_teams
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_pool_manager(pool_id)
    OR public.is_admin()
  );

-- ─── SURVIVOR MAKEUP OBLIGATIONS ───────────────────────────────
CREATE POLICY "makeup_obligations_select" ON public.survivor_makeup_obligations
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_pool_manager(pool_id)
    OR public.is_admin()
  );

-- ─── EXACT SCORE PREDICTIONS (secreto hasta cierre) ────────────
CREATE POLICY "predictions_select_own" ON public.exact_score_predictions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "predictions_select_others_after_lock" ON public.exact_score_predictions
  FOR SELECT TO authenticated
  USING (
    public.is_pool_participant(pool_id)
    AND EXISTS (
      SELECT 1 FROM public.pool_rounds pr
      WHERE pr.id = pool_round_id
        AND pr.status IN ('LOCKED', 'PARTIALLY_FINISHED', 'FINISHED')
    )
  );

CREATE POLICY "predictions_select_manager" ON public.exact_score_predictions
  FOR SELECT TO authenticated
  USING (public.is_pool_manager(pool_id) OR public.is_admin());

CREATE POLICY "predictions_insert_own" ON public.exact_score_predictions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.pool_participants pp
      WHERE pp.id = pool_participant_id
        AND pp.user_id = auth.uid()
        AND pp.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.pool_rounds pr
      WHERE pr.id = pool_round_id AND pr.status = 'OPEN'
    )
  );

CREATE POLICY "predictions_update_own" ON public.exact_score_predictions
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.pool_rounds pr
      WHERE pr.id = pool_round_id AND pr.status = 'OPEN'
    )
  );

-- ─── RANKINGS (visibles para participantes) ────────────────────
CREATE POLICY "round_rankings_select" ON public.round_rankings
  FOR SELECT TO authenticated
  USING (public.is_pool_participant(pool_id) OR public.is_admin());

CREATE POLICY "pool_rankings_select" ON public.pool_rankings
  FOR SELECT TO authenticated
  USING (public.is_pool_participant(pool_id) OR public.is_admin());

-- ─── NOTIFICATIONS ─────────────────────────────────────────────
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "notifications_admin" ON public.notifications
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ─── POOL MESSAGES (Chat) ──────────────────────────────────────
CREATE POLICY "pool_messages_select" ON public.pool_messages
  FOR SELECT TO authenticated
  USING (public.is_pool_participant(pool_id));

CREATE POLICY "pool_messages_insert" ON public.pool_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_pool_participant(pool_id)
  );

CREATE POLICY "pool_messages_update_delete" ON public.pool_messages
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_pool_manager(pool_id)
    OR public.is_admin()
  );

-- ─── CONVERSATIONS & DIRECT MESSAGES ──────────────────────────
CREATE POLICY "conversations_select" ON public.conversations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = id AND cp.user_id = auth.uid()
    )
  );

CREATE POLICY "conv_participants_select" ON public.conversation_participants
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR conversation_id IN (
      SELECT conversation_id FROM public.conversation_participants
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "conv_participants_insert" ON public.conversation_participants
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "conv_participants_update" ON public.conversation_participants
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "direct_messages_select" ON public.direct_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = conversation_id AND cp.user_id = auth.uid()
    )
  );

CREATE POLICY "direct_messages_insert" ON public.direct_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = conversation_id AND cp.user_id = auth.uid()
    )
  );

-- ─── FRIENDSHIPS ───────────────────────────────────────────────
CREATE POLICY "friendships_select" ON public.friendships
  FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR addressee_id = auth.uid());

CREATE POLICY "friendships_insert" ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = auth.uid()
    -- No crear duplicado invertido
    -- En WITH CHECK, "addressee_id" sin prefijo = valor nuevo de la fila que se inserta
    AND NOT EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE (f.requester_id = auth.uid() AND f.addressee_id = addressee_id)
         OR (f.requester_id = addressee_id AND f.addressee_id = auth.uid())
    )
  );

CREATE POLICY "friendships_update" ON public.friendships
  FOR UPDATE TO authenticated
  USING (requester_id = auth.uid() OR addressee_id = auth.uid());

-- ─── ACHIEVEMENTS ──────────────────────────────────────────────
CREATE POLICY "achievements_select" ON public.achievements
  FOR SELECT TO authenticated USING (is_active = true);

CREATE POLICY "achievements_admin" ON public.achievements
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "user_achievements_select" ON public.user_achievements
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ─── POINTS LEDGER ─────────────────────────────────────────────
CREATE POLICY "points_ledger_select_own" ON public.points_ledger
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ─── ADMIN AUDIT LOGS ──────────────────────────────────────────
CREATE POLICY "audit_logs_admin_only" ON public.admin_audit_logs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

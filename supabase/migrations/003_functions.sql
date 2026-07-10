-- ============================================================
-- MIGRACIÓN 003: FUNCIONES SQL
-- Porra de la Jornada
-- ============================================================

-- ─── 1. Crear perfil al registrarse ──────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base_username TEXT;
  final_username TEXT;
  suffix        INTEGER := 0;
BEGIN
  -- Intentar username desde metadata del proveedor social
  base_username := COALESCE(
    NEW.raw_user_meta_data->>'preferred_username',
    LOWER(REGEXP_REPLACE(SPLIT_PART(NEW.email, '@', 1), '[^a-zA-Z0-9_-]', '', 'g'))
  );

  -- Asegurar longitud mínima
  IF length(base_username) < 3 THEN
    base_username := 'user_' || base_username;
  END IF;

  -- Truncar a 27 chars para dejar espacio al sufijo numérico
  base_username := LEFT(base_username, 27);
  final_username := base_username;

  -- Resolver colisiones añadiendo sufijo numérico
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = final_username) LOOP
    suffix := suffix + 1;
    final_username := base_username || suffix::TEXT;
  END LOOP;

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    final_username,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name'
    ),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Bono de bienvenida
  INSERT INTO public.points_ledger (user_id, amount, type, description)
  VALUES (NEW.id, 100, 'welcome_bonus', 'Bono de bienvenida');

  RETURN NEW;
END;
$$;

-- ─── 2. Actualizar balance al insertar en ledger ──────────────
CREATE OR REPLACE FUNCTION public.update_points_balance()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles
  SET
    points_balance      = points_balance + NEW.amount,
    total_points_earned = CASE
      WHEN NEW.amount > 0 THEN total_points_earned + NEW.amount
      ELSE total_points_earned
    END,
    updated_at = now()
  WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$;

-- ─── 3. Añadir creator como participante al crear porra ───────
CREATE OR REPLACE FUNCTION public.handle_pool_created()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  creator_username TEXT;
BEGIN
  SELECT username INTO creator_username
  FROM public.profiles WHERE id = NEW.creator_id;

  INSERT INTO public.pool_participants (
    pool_id, user_id, account_number, display_name, role, status
  ) VALUES (
    NEW.id, NEW.creator_id, 1, creator_username, 'creator', 'active'
  );

  RETURN NEW;
END;
$$;

-- ─── 4. Aprobar solicitud de unión (crea N cuentas) ──────────
CREATE OR REPLACE FUNCTION public.approve_join_request(
  p_request_id UUID,
  p_accounts_granted INTEGER,
  p_reviewer_id UUID
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  req             RECORD;
  requester_name  TEXT;
  existing_count  INTEGER;
  display         TEXT;
  i               INTEGER;
  total_in_pool   INTEGER;
  pool_max        INTEGER;
BEGIN
  -- Cargar solicitud
  SELECT * INTO req FROM public.pool_join_requests
  WHERE id = p_request_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitud no encontrada o ya procesada';
  END IF;

  -- Validar cuentas concedidas
  IF p_accounts_granted < 1 OR p_accounts_granted > req.accounts_requested THEN
    RAISE EXCEPTION 'accounts_granted debe estar entre 1 y %', req.accounts_requested;
  END IF;

  -- Verificar límite de participantes (free tier: 20)
  SELECT
    COUNT(*),
    p.max_participants,
    (SELECT subscription_tier FROM public.profiles WHERE id = req.user_id)
  INTO total_in_pool, pool_max
  FROM public.pool_participants pp
  JOIN public.pools p ON p.id = pp.pool_id
  WHERE pp.pool_id = req.pool_id AND pp.status = 'active'
  GROUP BY p.max_participants;

  IF pool_max IS NOT NULL AND (total_in_pool + p_accounts_granted) > pool_max THEN
    RAISE EXCEPTION 'La porra está llena (máximo % participantes)', pool_max;
  END IF;

  -- Obtener username del solicitante
  SELECT username INTO requester_name
  FROM public.profiles WHERE id = req.user_id;

  -- Calcular account_number inicial (por si ya tiene cuentas, aunque raro)
  SELECT COALESCE(MAX(account_number), 0) INTO existing_count
  FROM public.pool_participants
  WHERE pool_id = req.pool_id AND user_id = req.user_id;

  -- Crear las N cuentas
  FOR i IN 1..p_accounts_granted LOOP
    IF (existing_count + i) = 1 AND p_accounts_granted = 1 THEN
      display := requester_name;
    ELSE
      display := requester_name || '#' || (existing_count + i)::TEXT;
    END IF;

    INSERT INTO public.pool_participants (
      pool_id, user_id, account_number, display_name, role, status
    ) VALUES (
      req.pool_id, req.user_id, existing_count + i, display, 'participant', 'active'
    );
  END LOOP;

  -- Actualizar solicitud
  UPDATE public.pool_join_requests
  SET
    status = 'approved',
    accounts_granted = p_accounts_granted,
    reviewed_by = p_reviewer_id,
    reviewed_at = now()
  WHERE id = p_request_id;

  -- Notificación al usuario
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT
    req.user_id,
    'pool_join_approved',
    'Solicitud aceptada',
    'Tu solicitud para ' || p.name || ' ha sido aceptada. Tienes ' ||
    p_accounts_granted::TEXT || ' cuenta(s).',
    jsonb_build_object('pool_id', req.pool_id, 'accounts_granted', p_accounts_granted)
  FROM public.pools p WHERE p.id = req.pool_id;

  -- Notificación al creator
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT
    p.creator_id,
    'pool_joined',
    'Nuevo participante',
    requester_name || ' se ha unido a ' || p.name || ' con ' ||
    p_accounts_granted::TEXT || ' cuenta(s).',
    jsonb_build_object('pool_id', req.pool_id, 'user_id', req.user_id)
  FROM public.pools p WHERE p.id = req.pool_id;
END;
$$;

-- ─── 5. Rechazar solicitud de unión ───────────────────────────
CREATE OR REPLACE FUNCTION public.reject_join_request(
  p_request_id UUID,
  p_reviewer_id UUID
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  req RECORD;
BEGIN
  SELECT * INTO req FROM public.pool_join_requests
  WHERE id = p_request_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitud no encontrada o ya procesada';
  END IF;

  UPDATE public.pool_join_requests
  SET status = 'rejected', reviewed_by = p_reviewer_id, reviewed_at = now()
  WHERE id = p_request_id;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT
    req.user_id,
    'pool_join_rejected',
    'Solicitud rechazada',
    'Tu solicitud para ' || p.name || ' no ha sido aceptada.',
    jsonb_build_object('pool_id', req.pool_id)
  FROM public.pools p WHERE p.id = req.pool_id;
END;
$$;

-- ─── 6. Calcular resultado del partido ────────────────────────
CREATE OR REPLACE FUNCTION public.compute_match_result(
  home INTEGER, away INTEGER
)
RETURNS match_result LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN home > away THEN 'H'::match_result
    WHEN away > home THEN 'A'::match_result
    ELSE 'D'::match_result
  END;
$$;

-- ─── 7. Calificar predicciones exact_score de un partido ─────
CREATE OR REPLACE FUNCTION public.grade_match_predictions(p_match_id INTEGER)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  match_rec   RECORD;
  pred        RECORD;
  pts         INTEGER;
  exact       BOOLEAN;
  correct_1x2 BOOLEAN;
  pool_cfg    JSONB;
  pts_1x2     INTEGER;
  pts_exact   INTEGER;
  inc_1x2     BOOLEAN;
  graded_count INTEGER := 0;
BEGIN
  SELECT * INTO match_rec FROM public.matches WHERE id = p_match_id;

  IF match_rec.status <> 'FINISHED' OR match_rec.result IS NULL THEN
    RAISE EXCEPTION 'El partido % no está finalizado', p_match_id;
  END IF;

  FOR pred IN
    SELECT esp.*, p.settings
    FROM public.exact_score_predictions esp
    JOIN public.pools p ON p.id = esp.pool_id
    WHERE esp.match_id = p_match_id AND esp.graded_at IS NULL
  LOOP
    pool_cfg   := pred.settings;
    pts_1x2    := COALESCE((pool_cfg->>'points_1x2')::INTEGER, 1);
    pts_exact  := COALESCE((pool_cfg->>'points_exact')::INTEGER, 3);
    inc_1x2    := COALESCE((pool_cfg->>'exact_includes_1x2')::BOOLEAN, true);

    exact       := pred.predicted_home = match_rec.home_score
                    AND pred.predicted_away = match_rec.away_score;
    correct_1x2 := pred.predicted_result = match_rec.result;

    IF exact THEN
      pts := pts_exact + (CASE WHEN inc_1x2 THEN pts_1x2 ELSE 0 END);
    ELSIF correct_1x2 THEN
      pts := pts_1x2;
    ELSE
      pts := 0;
    END IF;

    UPDATE public.exact_score_predictions
    SET
      points_earned  = pts,
      is_exact       = exact,
      is_1x2_correct = correct_1x2,
      graded_at      = now(),
      updated_at     = now()
    WHERE id = pred.id;

    graded_count := graded_count + 1;
  END LOOP;

  RETURN graded_count;
END;
$$;

-- ─── 8. Recalcular ranking por jornada (EXACT_SCORE) ─────────
CREATE OR REPLACE FUNCTION public.recalculate_round_ranking(p_pool_round_id INTEGER)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  round_rec RECORD;
BEGIN
  SELECT pr.*, p.id as pool_id
  INTO round_rec
  FROM public.pool_rounds pr
  JOIN public.pools p ON p.id = pr.pool_id
  WHERE pr.id = p_pool_round_id;

  -- Insertar/actualizar ranking por jornada
  INSERT INTO public.round_rankings (
    pool_id, pool_round_id, pool_participant_id, user_id,
    points, exact_scores, goals_in_exact_scores, draws_correct, matches_predicted
  )
  SELECT
    round_rec.pool_id,
    p_pool_round_id,
    esp.pool_participant_id,
    esp.user_id,
    COALESCE(SUM(esp.points_earned), 0),
    COUNT(*) FILTER (WHERE esp.is_exact = true),
    COALESCE(SUM(CASE WHEN esp.is_exact = true
      THEN esp.predicted_home + esp.predicted_away ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE esp.predicted_result = 'D' AND esp.is_1x2_correct = true),
    COUNT(*)
  FROM public.exact_score_predictions esp
  WHERE esp.pool_round_id = p_pool_round_id
    AND esp.graded_at IS NOT NULL
  GROUP BY esp.pool_participant_id, esp.user_id
  ON CONFLICT (pool_id, pool_round_id, pool_participant_id) DO UPDATE SET
    points                = EXCLUDED.points,
    exact_scores          = EXCLUDED.exact_scores,
    goals_in_exact_scores = EXCLUDED.goals_in_exact_scores,
    draws_correct         = EXCLUDED.draws_correct,
    matches_predicted     = EXCLUDED.matches_predicted,
    calculated_at         = now();

  -- Asignar ranks con desempate
  WITH ranked AS (
    SELECT
      id,
      ROW_NUMBER() OVER (
        ORDER BY points DESC, exact_scores DESC,
                 goals_in_exact_scores DESC, draws_correct DESC
      ) AS rk
    FROM public.round_rankings
    WHERE pool_id = round_rec.pool_id AND pool_round_id = p_pool_round_id
  )
  UPDATE public.round_rankings rr
  SET rank = ranked.rk
  FROM ranked
  WHERE rr.id = ranked.id;
END;
$$;

-- ─── 9. Recalcular ranking global de porra (EXACT_SCORE) ─────
CREATE OR REPLACE FUNCTION public.recalculate_pool_ranking(p_pool_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.pool_rankings (
    pool_id, pool_participant_id, user_id,
    total_points, rounds_played, rounds_won, total_exact_scores
  )
  SELECT
    p_pool_id,
    rr.pool_participant_id,
    rr.user_id,
    COALESCE(SUM(rr.points), 0),
    COUNT(DISTINCT rr.pool_round_id),
    COUNT(*) FILTER (WHERE rr.rank = 1),
    COALESCE(SUM(rr.exact_scores), 0)
  FROM public.round_rankings rr
  WHERE rr.pool_id = p_pool_id
  GROUP BY rr.pool_participant_id, rr.user_id
  ON CONFLICT (pool_id, pool_participant_id) DO UPDATE SET
    total_points       = EXCLUDED.total_points,
    rounds_played      = EXCLUDED.rounds_played,
    rounds_won         = EXCLUDED.rounds_won,
    total_exact_scores = EXCLUDED.total_exact_scores,
    calculated_at      = now();

  -- Asignar ranks globales
  WITH ranked AS (
    SELECT id,
      ROW_NUMBER() OVER (
        ORDER BY total_points DESC, total_exact_scores DESC, rounds_won DESC
      ) AS rk
    FROM public.pool_rankings WHERE pool_id = p_pool_id
  )
  UPDATE public.pool_rankings pr
  SET rank = ranked.rk
  FROM ranked
  WHERE pr.id = ranked.id;

  -- Actualizar total_points en pool_participants
  UPDATE public.pool_participants pp
  SET total_points = pr.total_points
  FROM public.pool_rankings pr
  WHERE pr.pool_id = p_pool_id AND pr.pool_participant_id = pp.id;
END;
$$;

-- ─── 10. Procesar resultados survivor de una ronda ────────────
CREATE OR REPLACE FUNCTION public.process_survivor_round(p_pool_round_id INTEGER)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  round_rec     RECORD;
  pick_rec      RECORD;
  match_rec     RECORD;
  pick_result   survivor_pick_status;
  active_count  INTEGER;
  max_surv      INTEGER;
  pool_settings JSONB;
BEGIN
  SELECT pr.*, p.settings, p.id as pool_uuid, p.prize_points, p.creator_id
  INTO round_rec
  FROM public.pool_rounds pr
  JOIN public.pools p ON p.id = pr.pool_id
  WHERE pr.id = p_pool_round_id;

  pool_settings := round_rec.settings;
  max_surv := COALESCE((pool_settings->>'max_survivors_to_split')::INTEGER, 0);

  -- Evaluar cada pick activo de esta ronda
  FOR pick_rec IN
    SELECT sp.*, pp.pool_id
    FROM public.survivor_picks sp
    JOIN public.pool_participants pp ON pp.id = sp.pool_participant_id
    WHERE sp.pool_round_id = p_pool_round_id
      AND sp.status = 'PENDING'
      AND pp.status = 'active'
      AND sp.is_makeup_pick = false
  LOOP
    -- Si no eligió equipo: eliminado
    IF pick_rec.no_pick THEN
      pick_result := 'LOSS';
    ELSE
      -- Buscar resultado del partido del equipo elegido
      SELECT * INTO match_rec
      FROM public.matches m
      WHERE m.id = pick_rec.match_id;

      IF match_rec IS NULL THEN
        -- El partido no existe o fue aplazado
        pick_result := 'POSTPONED';
      ELSIF match_rec.status = 'POSTPONED' THEN
        pick_result := 'POSTPONED';
      ELSIF match_rec.status <> 'FINISHED' THEN
        -- Partido aún no terminado: no procesar todavía
        CONTINUE;
      ELSE
        -- Evaluar resultado
        IF match_rec.result = 'H' AND
           match_rec.home_team_id = pick_rec.team_id THEN
          pick_result := 'WIN';
        ELSIF match_rec.result = 'A' AND
              match_rec.away_team_id = pick_rec.team_id THEN
          pick_result := 'WIN';
        ELSIF match_rec.result = 'D' THEN
          pick_result := 'DRAW';
        ELSE
          pick_result := 'LOSS';
        END IF;
      END IF;
    END IF;

    -- Actualizar pick
    UPDATE public.survivor_picks
    SET status = pick_result, updated_at = now()
    WHERE id = pick_rec.id;

    IF pick_result = 'WIN' THEN
      -- Marcar equipo como usado
      INSERT INTO public.survivor_used_teams
        (pool_participant_id, pool_id, user_id, team_id, used_in_round_id)
      VALUES
        (pick_rec.pool_participant_id, round_rec.pool_uuid,
         pick_rec.user_id, pick_rec.team_id, p_pool_round_id)
      ON CONFLICT DO NOTHING;

      -- Incrementar rounds_survived
      UPDATE public.pool_participants
      SET rounds_survived = rounds_survived + 1
      WHERE id = pick_rec.pool_participant_id;

    ELSIF pick_result IN ('LOSS', 'DRAW') THEN
      -- Eliminar participante
      UPDATE public.pool_participants
      SET status = 'eliminated',
          eliminated_at = now(),
          elimination_reason = CASE pick_result
            WHEN 'LOSS' THEN 'Equipo derrotado en jornada ' || round_rec.round_number::TEXT
            WHEN 'DRAW' THEN 'Equipo empatado en jornada ' || round_rec.round_number::TEXT
          END
      WHERE id = pick_rec.pool_participant_id;

      -- Notificación de eliminación
      INSERT INTO public.notifications (user_id, type, title, body, data)
      VALUES (
        pick_rec.user_id,
        'elimination',
        'Has sido eliminado',
        'Tu cuenta ha quedado eliminada en la jornada ' || round_rec.round_number::TEXT,
        jsonb_build_object(
          'pool_id', round_rec.pool_uuid,
          'round_number', round_rec.round_number,
          'pick_status', pick_result
        )
      );

    ELSIF pick_result = 'POSTPONED' THEN
      -- Crear obligación de makeup en siguiente jornada
      INSERT INTO public.survivor_makeup_obligations
        (pool_id, pool_participant_id, user_id, original_round_id, original_pick_id)
      VALUES
        (round_rec.pool_uuid, pick_rec.pool_participant_id,
         pick_rec.user_id, p_pool_round_id, pick_rec.id)
      ON CONFLICT DO NOTHING;

      UPDATE public.pool_rounds
      SET has_postponed = true WHERE id = p_pool_round_id;

      -- Notificación de partido aplazado
      INSERT INTO public.notifications (user_id, type, title, body, data)
      VALUES (
        pick_rec.user_id,
        'makeup_required',
        'Partido aplazado — elige en la siguiente jornada',
        'El partido de tu equipo fue aplazado. Deberás elegir 2 equipos en la siguiente jornada.',
        jsonb_build_object(
          'pool_id', round_rec.pool_uuid,
          'original_round_id', p_pool_round_id
        )
      );
    END IF;
  END LOOP;

  -- Contar activos
  SELECT COUNT(*) INTO active_count
  FROM public.pool_participants
  WHERE pool_id = round_rec.pool_uuid AND status = 'active';

  -- Verificar condición de finalización
  IF max_surv > 0 AND active_count <= max_surv AND active_count > 0 THEN
    -- Repartir premio entre supervivientes
    PERFORM public.distribute_survivor_prize(round_rec.pool_uuid);
  ELSIF active_count = 0 THEN
    -- Todos eliminados: no hay ganadores en esta ronda; el premio queda sin repartir
    UPDATE public.pools SET status = 'FINISHED', updated_at = now()
    WHERE id = round_rec.pool_uuid;
  END IF;
END;
$$;

-- ─── 11. Distribuir premio supervivencia ──────────────────────
CREATE OR REPLACE FUNCTION public.distribute_survivor_prize(p_pool_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pool_rec     RECORD;
  winner_rec   RECORD;
  winner_count INTEGER;
  prize_each   INTEGER;
  remainder    INTEGER;
  first_winner UUID;
BEGIN
  SELECT * INTO pool_rec FROM public.pools WHERE id = p_pool_id;

  IF pool_rec.prize_points = 0 THEN
    UPDATE public.pools SET status = 'FINISHED', updated_at = now()
    WHERE id = p_pool_id;
    RETURN;
  END IF;

  SELECT COUNT(*) INTO winner_count
  FROM public.pool_participants
  WHERE pool_id = p_pool_id AND status = 'active';

  IF winner_count = 0 THEN
    UPDATE public.pools SET status = 'FINISHED', updated_at = now()
    WHERE id = p_pool_id;
    RETURN;
  END IF;

  prize_each := pool_rec.prize_points / winner_count;
  remainder  := pool_rec.prize_points MOD winner_count;
  first_winner := NULL;

  FOR winner_rec IN
    SELECT user_id, id as participant_id
    FROM public.pool_participants
    WHERE pool_id = p_pool_id AND status = 'active'
    ORDER BY rounds_survived DESC, joined_at ASC
  LOOP
    IF first_winner IS NULL THEN
      first_winner := winner_rec.user_id;
    END IF;

    INSERT INTO public.points_ledger (user_id, amount, type, description, related_pool_id)
    VALUES (
      winner_rec.user_id,
      prize_each + (CASE WHEN winner_rec.user_id = first_winner THEN remainder ELSE 0 END),
      'pool_prize',
      'Premio por ganar porra ' || pool_rec.name,
      p_pool_id
    );

    -- Notificación
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      winner_rec.user_id,
      'survivor_winner',
      '¡Enhorabuena, superviviente!',
      'Has sobrevivido en ' || pool_rec.name || '. Premio: ' ||
      (prize_each + (CASE WHEN winner_rec.user_id = first_winner THEN remainder ELSE 0 END))::TEXT || ' Coronas.',
      jsonb_build_object('pool_id', p_pool_id, 'prize', prize_each)
    );
  END LOOP;

  UPDATE public.pools SET status = 'FINISHED', updated_at = now()
  WHERE id = p_pool_id;
END;
$$;

-- ─── 12. Generar código de invitación único ───────────────────
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  chars  TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  code   TEXT := '';
  i      INTEGER;
BEGIN
  FOR i IN 1..8 LOOP
    code := code || substr(chars, floor(random() * length(chars) + 1)::INTEGER, 1);
  END LOOP;

  -- Verificar unicidad
  IF EXISTS (SELECT 1 FROM public.pools WHERE invite_code = code) THEN
    RETURN public.generate_invite_code();
  END IF;

  RETURN code;
END;
$$;

-- ─── 13. Desbloquear logros automáticos ───────────────────────
CREATE OR REPLACE FUNCTION public.check_and_grant_achievements(
  p_user_id UUID,
  p_pool_id UUID DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ach          RECORD;
  condition    JSONB;
  count_val    INTEGER;
  already_has  BOOLEAN;
BEGIN
  FOR ach IN
    SELECT * FROM public.achievements
    WHERE trigger_type = 'automatic' AND is_active = true
  LOOP
    -- Verificar si ya tiene el logro
    SELECT EXISTS (
      SELECT 1 FROM public.user_achievements
      WHERE user_id = p_user_id AND achievement_id = ach.id
    ) INTO already_has;

    IF already_has THEN CONTINUE; END IF;

    condition := ach.trigger_condition;

    CASE condition->>'type'
      WHEN 'pools_joined' THEN
        SELECT COUNT(DISTINCT pool_id) INTO count_val
        FROM public.pool_participants WHERE user_id = p_user_id;
      WHEN 'pools_won' THEN
        SELECT COUNT(*) INTO count_val
        FROM public.points_ledger
        WHERE user_id = p_user_id AND type = 'pool_prize';
      WHEN 'survivor_wins' THEN
        SELECT COUNT(*) INTO count_val
        FROM public.points_ledger
        WHERE user_id = p_user_id AND type = 'pool_prize'
          AND related_pool_id IN (
            SELECT id FROM public.pools WHERE type = 'SURVIVOR'
          );
      WHEN 'rounds_survived' THEN
        SELECT COALESCE(MAX(rounds_survived), 0) INTO count_val
        FROM public.pool_participants
        WHERE user_id = p_user_id;
      WHEN 'total_exact_scores' THEN
        SELECT COALESCE(SUM(exact_scores), 0) INTO count_val
        FROM public.pool_rankings WHERE user_id = p_user_id;
      WHEN 'friends_count' THEN
        SELECT COUNT(*) INTO count_val
        FROM public.friendships
        WHERE (requester_id = p_user_id OR addressee_id = p_user_id)
          AND status = 'accepted';
      WHEN 'messages_sent' THEN
        SELECT COUNT(*) INTO count_val
        FROM public.pool_messages WHERE user_id = p_user_id AND is_deleted = false;
      WHEN 'pools_created' THEN
        SELECT COUNT(*) INTO count_val
        FROM public.pools WHERE creator_id = p_user_id;
      ELSE
        CONTINUE;
    END CASE;

    IF count_val >= (condition->>'count')::INTEGER THEN
      INSERT INTO public.user_achievements (user_id, achievement_id, pool_id)
      VALUES (p_user_id, ach.id, p_pool_id)
      ON CONFLICT DO NOTHING;

      -- Puntos por logro
      IF ach.points_reward > 0 THEN
        INSERT INTO public.points_ledger (user_id, amount, type, description, related_achievement_id)
        VALUES (p_user_id, ach.points_reward, 'achievement', 'Logro: ' || ach.name, ach.id);
      END IF;

      -- Notificación
      INSERT INTO public.notifications (user_id, type, title, body, data)
      VALUES (
        p_user_id,
        'achievement_unlocked',
        '¡Nuevo logro desbloqueado!',
        'Has conseguido: ' || ach.name,
        jsonb_build_object('achievement_id', ach.id, 'achievement_code', ach.code)
      );
    END IF;
  END LOOP;
END;
$$;

-- ─── 14. Obtener perfil con teléfono (solo para managers) ─────
-- Función que expone phone_number solo si el caller es manager/admin
CREATE OR REPLACE FUNCTION public.get_participant_profile_with_phone(
  p_pool_id UUID,
  p_user_id UUID
)
RETURNS TABLE(
  id UUID, username TEXT, display_name TEXT, avatar_url TEXT,
  phone_number TEXT, role user_role
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Solo managers o admin pueden ver el teléfono
  IF NOT (public.is_pool_manager(p_pool_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Acceso denegado';
  END IF;

  RETURN QUERY
  SELECT p.id, p.username, p.display_name, p.avatar_url, p.phone_number, p.role
  FROM public.profiles p
  WHERE p.id = p_user_id;
END;
$$;

-- ─── 15. Actualizar display_names cuando hay multicuenta ─────
-- Se llama al aprobar una solicitud cuando el usuario ya tiene 1 cuenta
-- y el nombre era 'username' (sin sufijo), para añadirle '#1'
CREATE OR REPLACE FUNCTION public.refresh_participant_display_names(
  p_pool_id UUID, p_user_id UUID
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  username_val TEXT;
  total_accounts INTEGER;
BEGIN
  SELECT username INTO username_val FROM public.profiles WHERE id = p_user_id;
  SELECT COUNT(*) INTO total_accounts
  FROM public.pool_participants
  WHERE pool_id = p_pool_id AND user_id = p_user_id;

  IF total_accounts > 1 THEN
    -- Actualizar todos los display_names con sufijo
    UPDATE public.pool_participants
    SET display_name = username_val || '#' || account_number::TEXT
    WHERE pool_id = p_pool_id AND user_id = p_user_id;
  END IF;
END;
$$;

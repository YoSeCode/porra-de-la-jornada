-- ============================================================
-- MIGRACIÓN 004: TRIGGERS
-- Porra de la Jornada
-- ============================================================

-- ─── 1. Nuevo usuario → crear perfil + bono bienvenida ────────
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─── 2. Pool creada → añadir creator como participante ────────
CREATE TRIGGER on_pool_created
  AFTER INSERT ON public.pools
  FOR EACH ROW EXECUTE FUNCTION public.handle_pool_created();

-- ─── 3. Puntos en ledger → actualizar balance en profiles ────
CREATE TRIGGER on_points_ledger_insert
  AFTER INSERT ON public.points_ledger
  FOR EACH ROW EXECUTE FUNCTION public.update_points_balance();

-- ─── 4. Actualizar updated_at automáticamente ─────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER pools_updated_at
  BEFORE UPDATE ON public.pools
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER pool_rounds_updated_at
  BEFORE UPDATE ON public.pool_rounds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER survivor_picks_updated_at
  BEFORE UPDATE ON public.survivor_picks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER exact_predictions_updated_at
  BEFORE UPDATE ON public.exact_score_predictions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER pool_messages_updated_at
  BEFORE UPDATE ON public.pool_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER friendships_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER matchdays_updated_at
  BEFORE UPDATE ON public.matchdays
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER makeup_obligations_updated_at
  BEFORE UPDATE ON public.survivor_makeup_obligations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── 5. Al insertar mensaje directo → actualizar last_message_at
CREATE OR REPLACE FUNCTION public.handle_new_direct_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.conversations
  SET last_message_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_direct_message_inserted
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_direct_message();

-- ─── 6. Al crear porra → generar invite_code e slug automático
CREATE OR REPLACE FUNCTION public.handle_pool_before_insert()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Generar código de invitación si no viene
  IF NEW.invite_code IS NULL THEN
    NEW.invite_code := public.generate_invite_code();
  END IF;

  -- Generar slug para porras públicas
  IF NEW.visibility = 'PUBLIC' AND NEW.slug IS NULL THEN
    DECLARE
      base_slug TEXT;
      final_slug TEXT;
      suffix INTEGER := 0;
    BEGIN
      -- Slug: nombre limpio + id corto
      base_slug := LOWER(REGEXP_REPLACE(NEW.name, '[^a-zA-Z0-9\s-]', '', 'g'));
      base_slug := REGEXP_REPLACE(TRIM(base_slug), '\s+', '-', 'g');
      base_slug := LEFT(base_slug, 50);
      final_slug := base_slug;

      WHILE EXISTS (SELECT 1 FROM public.pools WHERE slug = final_slug) LOOP
        suffix := suffix + 1;
        final_slug := base_slug || '-' || suffix::TEXT;
      END LOOP;

      NEW.slug := final_slug;
    END;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_pool_before_insert
  BEFORE INSERT ON public.pools
  FOR EACH ROW EXECUTE FUNCTION public.handle_pool_before_insert();

-- ─── 7. Al calificar predicción → verificar si la ronda acabó
CREATE OR REPLACE FUNCTION public.handle_prediction_graded()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pending_count INTEGER;
  round_rec     RECORD;
BEGIN
  -- Solo actuar cuando se graded por primera vez
  IF OLD.graded_at IS NOT NULL OR NEW.graded_at IS NULL THEN
    RETURN NEW;
  END IF;

  -- Contar predicciones sin calificar en esta ronda
  SELECT COUNT(*) INTO pending_count
  FROM public.exact_score_predictions
  WHERE pool_round_id = NEW.pool_round_id AND graded_at IS NULL;

  -- Si todas calificadas, recalcular rankings
  IF pending_count = 0 THEN
    SELECT * INTO round_rec FROM public.pool_rounds WHERE id = NEW.pool_round_id;

    PERFORM public.recalculate_round_ranking(NEW.pool_round_id);
    PERFORM public.recalculate_pool_ranking(round_rec.pool_id);

    UPDATE public.pool_rounds
    SET status = 'FINISHED', graded_at = now(), updated_at = now()
    WHERE id = NEW.pool_round_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_prediction_graded
  AFTER UPDATE OF graded_at ON public.exact_score_predictions
  FOR EACH ROW EXECUTE FUNCTION public.handle_prediction_graded();

-- ─── 8. Al actualizar survivor_pick a WIN/LOSS/DRAW → checar logros
CREATE OR REPLACE FUNCTION public.handle_survivor_pick_result()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'PENDING' AND NEW.status IN ('WIN', 'LOSS', 'DRAW') THEN
    -- Lanzar verificación de logros de forma asíncrona
    PERFORM public.check_and_grant_achievements(NEW.user_id, NEW.pool_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_survivor_pick_result
  AFTER UPDATE OF status ON public.survivor_picks
  FOR EACH ROW EXECUTE FUNCTION public.handle_survivor_pick_result();

-- ─── 9. Al finalizar pool → lanzar check de logros ──────────
CREATE OR REPLACE FUNCTION public.handle_pool_finished()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  participant RECORD;
BEGIN
  IF OLD.status <> 'FINISHED' AND NEW.status = 'FINISHED' THEN
    FOR participant IN
      SELECT DISTINCT user_id FROM public.pool_participants WHERE pool_id = NEW.id
    LOOP
      PERFORM public.check_and_grant_achievements(participant.user_id, NEW.id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_pool_finished
  AFTER UPDATE OF status ON public.pools
  FOR EACH ROW EXECUTE FUNCTION public.handle_pool_finished();

-- ─── 10. Al aprobar join_request → crear participantes ────────
CREATE OR REPLACE FUNCTION public.handle_join_request_approved()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'approved' AND NEW.accounts_granted IS NOT NULL THEN
    PERFORM public.approve_join_request(NEW.id, NEW.accounts_granted, NEW.reviewed_by);
    -- refresh display names si el usuario ya tenía cuentas
    PERFORM public.refresh_participant_display_names(NEW.pool_id, NEW.user_id);
  END IF;
  RETURN NEW;
END;
$$;

-- NOTA: Este trigger no se activa en la función approve_join_request
-- porque ya hace los inserts directamente. El trigger aquí es para
-- el caso en que el manager actualice el status directamente via UPDATE.
-- Para evitar doble ejecución, approve_join_request actualiza el status
-- al final sin disparar de nuevo el trigger (se usa SECURITY DEFINER y
-- la transacción ya está en progreso).
-- Por tanto NO registramos este trigger sobre pool_join_requests.
-- La lógica vive completamente en approve_join_request().

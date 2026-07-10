-- ============================================================
-- MIGRACIÓN 005: SEED DATA
-- Porra de la Jornada
-- ============================================================

-- ─── Logros predefinidos ─────────────────────────────────────
INSERT INTO public.achievements
  (code, name, description, icon, category, trigger_type, trigger_condition, points_reward)
VALUES
  -- General
  ('FIRST_POOL',      'Iniciación',       'Únete a tu primera porra',                        'trophy',        'general',     'automatic', '{"type":"pools_joined","count":1}',      10),
  ('VETERAN',         'Veterano',          'Participa en 10 porras diferentes',               'award',         'general',     'automatic', '{"type":"pools_joined","count":10}',     30),
  ('FIRST_WIN',       'Primera victoria', 'Gana tu primera porra',                            'star',          'general',     'automatic', '{"type":"pools_won","count":1}',         50),
  ('CREATOR',         'Organizador',      'Crea tu primera porra',                            'plus-circle',   'general',     'automatic', '{"type":"pools_created","count":1}',     20),
  ('SERIAL_CREATOR',  'El Promotor',      'Crea 5 porras',                                    'layers',        'general',     'automatic', '{"type":"pools_created","count":5}',     40),

  -- Supervivencia
  ('SURVIVOR_5',      'Superviviente',    'Sobrevive 5 jornadas consecutivas',                'shield',        'survivor',    'automatic', '{"type":"rounds_survived","count":5}',   25),
  ('SURVIVOR_10',     'Resistente',       'Sobrevive 10 jornadas consecutivas',               'shield-check',  'survivor',    'automatic', '{"type":"rounds_survived","count":10}',  60),
  ('SURVIVOR_WINNER', 'Indestructible',   'Gana una porra de supervivencia',                  'crown',         'survivor',    'automatic', '{"type":"survivor_wins","count":1}',    100),
  ('SURVIVOR_2WINS',  'Leyenda',          'Gana 2 porras de supervivencia',                   'gem',           'survivor',    'automatic', '{"type":"survivor_wins","count":2}',    200),

  -- Exact Score
  ('EXACT_FIRST',     'Ojo Clínico',      'Acierta tu primer marcador exacto',                'crosshair',     'exact_score', 'automatic', '{"type":"total_exact_scores","count":1}',  15),
  ('EXACT_10',        'Ojo de Halcón',    'Acierta 10 marcadores exactos en total',           'eye',           'exact_score', 'automatic', '{"type":"total_exact_scores","count":10}',  75),
  ('EXACT_50',        'Oráculo',          'Acierta 50 marcadores exactos en total',           'zap',           'exact_score', 'automatic', '{"type":"total_exact_scores","count":50}', 200),

  -- Social
  ('FIRST_FRIEND',    'Compañero',        'Consigue tu primer amigo en la plataforma',        'user-plus',     'social',      'automatic', '{"type":"friends_count","count":1}',     10),
  ('SOCIAL',          'Alma de la Fiesta','Consigue 5 amigos en la plataforma',               'users',         'social',      'automatic', '{"type":"friends_count","count":5}',     20),
  ('CHATTY',          'Bocazas',          'Envía 100 mensajes en chats de porra',             'message-circle','social',      'automatic', '{"type":"messages_sent","count":100}',   15),
  ('INFLUENCER',      'Influencer',       'Consigue 20 amigos en la plataforma',              'user-check',    'social',      'automatic', '{"type":"friends_count","count":20}',    50);

-- ─── Competiciones de ejemplo (se actualizan con sync real) ──
-- Football-data.org IDs reales
INSERT INTO public.competitions (id, name, code, country, type, plan, is_active) VALUES
  (2014, 'Primera División',     'PD',  'Spain',     'LEAGUE', 'TIER_ONE', true),
  (2021, 'Premier League',       'PL',  'England',   'LEAGUE', 'TIER_ONE', true),
  (2002, 'Bundesliga',           'BL1', 'Germany',   'LEAGUE', 'TIER_ONE', true),
  (2019, 'Serie A',              'SA',  'Italy',     'LEAGUE', 'TIER_ONE', true),
  (2015, 'Ligue 1',              'FL1', 'France',    'LEAGUE', 'TIER_ONE', true),
  (2001, 'UEFA Champions League','CL',  'Europe',    'CUP',    'TIER_ONE', true)
ON CONFLICT (id) DO NOTHING;

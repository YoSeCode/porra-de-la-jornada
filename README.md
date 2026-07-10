# Porra de la Jornada

Plataforma SaaS de porras deportivas con modalidades de Supervivencia y Marcador Exacto.

## Stack

- **Frontend**: Next.js 14+ (App Router), TypeScript strict, Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth + Realtime + Storage + Edge Functions Deno)
- **State**: TanStack Query v5 + Zustand
- **Forms**: React Hook Form + Zod
- **Email**: Resend + React Email
- **Data**: football-data.org (free tier, rate-limited)

## Estructura del proyecto

```
src/
  app/
    (public)/       # Landing, explorar porras
    (auth)/         # Login, registro
    (app)/          # Dashboard, porras, perfil
    (admin)/        # Panel administración
    api/            # OG image, cron endpoints
    auth/callback/  # OAuth callback
  components/
    ui/             # Átomos: Button, Input, Card, Badge, Avatar, Dialog...
    layout/         # PublicHeader, AppSidebar, AppTopbar, AdminSidebar
    auth/           # LoginForm, RegisterForm
    pools/          # PoolCard, JoinRequestModal, JoinRequestsTable
    survivor/       # PickSelector
    exact-score/    # ScoreForm
    ranking/        # RankingTable
    chat/           # PoolChat
    notifications/  # NotificationsPanel
  emails/           # React Email templates
  hooks/            # useAuth, useRealtimeChat, useRealtimeRanking...
  lib/
    supabase/       # client.ts, server.ts
    query/          # TanStack Query client
    football-data/  # Rate-limited API client
  store/            # Zustand: ui, auth, notifications
  types/            # pool.types.ts, api.types.ts
  utils/            # date, string, score, invite

supabase/
  migrations/
    001_schema.sql    # Schema completo con ENUMs, tablas, índices
    002_rls.sql       # Row Level Security + helper functions
    003_functions.sql # Funciones PL/pgSQL (approve_join_request, etc.)
    004_triggers.sql  # Triggers automáticos
    005_seed.sql      # Competiciones y logros iniciales
  functions/
    sync-competitions/  # Sincroniza equipos de football-data.org
    sync-matches/       # Sincroniza partidos de la temporada
    sync-results/       # Actualiza resultados (cada 5 min en partido)
    grade-predictions/  # Puntúa predicciones de marcador exacto
    process-survivor/   # Procesa jornada de supervivencia
    calculate-rankings/ # Recalcula clasificaciones
    close-rounds/       # Cierra jornadas antes del primer partido
    send-email/         # Envía emails vía Resend
    send-notifications/ # Crea notificaciones internas
  config.toml
```

## Configuración

1. **Copiar variables de entorno:**
   ```bash
   cp .env.example .env.local
   ```

2. **Rellenar en `.env.local`:**
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` → desde Supabase Dashboard
   - `SUPABASE_SERVICE_ROLE_KEY` → desde Supabase Dashboard
   - `FOOTBALL_DATA_API_KEY` → desde football-data.org
   - `RESEND_API_KEY` → desde resend.com
   - `CRON_SECRET` → cadena aleatoria segura

3. **Aplicar migraciones en Supabase:**
   ```bash
   supabase db push
   # o manualmente en el SQL Editor de Supabase
   ```

4. **Deploy Edge Functions:**
   ```bash
   supabase functions deploy sync-competitions
   supabase functions deploy sync-matches
   supabase functions deploy sync-results
   supabase functions deploy grade-predictions
   supabase functions deploy process-survivor
   supabase functions deploy calculate-rankings
   supabase functions deploy close-rounds
   supabase functions deploy send-email
   supabase functions deploy send-notifications
   ```

5. **Instalar dependencias y ejecutar:**
   ```bash
   npm install
   npm run dev
   ```

## Cron jobs recomendados (Supabase Cron o externo)

| Endpoint | Frecuencia | Descripción |
|----------|-----------|-------------|
| `/api/cron/sync-matches` | Diario 06:00 | Sincroniza partidos de la temporada |
| `/api/cron/sync-results` | Cada 5 min | Actualiza resultados en curso |
| `/api/cron/close-rounds` | Cada hora | Cierra jornadas a tiempo |

Todos requieren header: `x-cron-secret: <CRON_SECRET>`

## Lógica de negocio clave

### Supervivencia
- Cada participante elige un equipo ganador por jornada
- No puede repetir equipo durante toda la porra (`survivor_used_teams`)
- Si el equipo gana → sobrevive; empate o derrota → eliminado
- Si el equipo no jugó (POSTPONED) → elección doble obligatoria en la siguiente jornada
- Cuando quedan ≤ N supervivientes → se reparte el premio
- Múltiples cuentas: cada cuenta es independiente

### Marcador Exacto
- Predice el resultado exacto de cada partido
- Puntos por 1X2 correcto + puntos extra por marcador exacto
- Clasificación por: total_points → exact_scores → goals_in_exact → draws_correct
- Las predicciones se gradúan automáticamente al finalizar cada partido

### Sistema de cuentas múltiples
- El usuario solicita N cuentas al pedir unirse
- El admin/creador aprueba ≤ N cuentas
- Cada cuenta tiene `display_name = 'username'` (1 cuenta) o `'username#1'`, `'username#2'`...
- Todas las picks/rankings/obligaciones referencian `pool_participant_id`

### Privacidad del teléfono
- Solo visible para creador, moderadores y admins de la porra
- Acceso vía función SQL `get_participant_profile_with_phone()` (SECURITY DEFINER)
- Puede ser requerido por el creador para aprobar solicitudes

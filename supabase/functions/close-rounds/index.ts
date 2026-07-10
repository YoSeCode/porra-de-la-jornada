import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse, verifyCronSecret } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!verifyCronSecret(req)) return errorResponse("Unauthorized", 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const now = new Date();
  let closed = 0;

  // Find pool_rounds that should be LOCKED:
  // - status = OPEN
  // - closes_at <= now
  const { data: roundsToClose } = await supabase
    .from("pool_rounds")
    .select("id, pool_id, closes_at, pools(settings)")
    .eq("status", "OPEN")
    .lte("closes_at", now.toISOString());

  for (const round of roundsToClose ?? []) {
    const { error } = await supabase
      .from("pool_rounds")
      .update({ status: "LOCKED" })
      .eq("id", round.id);

    if (!error) {
      closed++;

      // Notify all active participants about round lock
      const { data: participants } = await supabase
        .from("pool_participants")
        .select("user_id")
        .eq("pool_id", round.pool_id)
        .eq("status", "ACTIVE");

      if (participants?.length) {
        const notifications = participants.map((p) => ({
          user_id: p.user_id,
          type: "round_started",
          title: "Jornada cerrada",
          body: "Las elecciones ya están cerradas. ¡Que empiece el partido!",
          pool_id: round.pool_id,
          pool_round_id: round.id,
        }));

        await supabase.from("notifications").insert(notifications);
      }
    }
  }

  // Also find OPEN rounds whose picks_close_at is in the future
  // but whose first match starts in less than the deadline window
  // → auto-set closes_at if not set
  const { data: poolRoundsNeedingClose } = await supabase
    .from("pool_rounds")
    .select(
      "id, pool_id, closes_at, pool_round_matches(matches(match_date)), pools(settings)"
    )
    .eq("status", "OPEN")
    .is("closes_at", null);

  for (const round of poolRoundsNeedingClose ?? []) {
    const matches = (round as Record<string, unknown>).pool_round_matches as Array<{
      matches: { match_date: string } | null;
    }>;

    const validDates = matches
      .map((m) => m.matches?.match_date)
      .filter(Boolean) as string[];

    if (!validDates.length) continue;

    const firstMatch = validDates
      .map((d) => new Date(d).getTime())
      .reduce((a, b) => Math.min(a, b), Infinity);

    const pool = (round as Record<string, unknown>).pools as {
      settings: { pick_deadline_hours?: number };
    };
    const deadlineHours = pool?.settings?.pick_deadline_hours ?? 24;
    const closesAt = new Date(firstMatch - deadlineHours * 60 * 60 * 1000);

    await supabase.from("pool_rounds").update({ closes_at: closesAt.toISOString() }).eq("id", round.id);
  }

  return jsonResponse({ closed, deadline_set: poolRoundsNeedingClose?.length ?? 0 });
});

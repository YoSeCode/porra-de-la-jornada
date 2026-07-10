import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse, verifyCronSecret } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!verifyCronSecret(req)) return errorResponse("Unauthorized", 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json().catch(() => ({}));
  const { pool_round_id } = body as { pool_round_id?: string };

  if (!pool_round_id) return errorResponse("pool_round_id required");

  // Get round + pool details
  const { data: round } = await supabase
    .from("pool_rounds")
    .select("id, pool_id, status, pools(settings, status)")
    .eq("id", pool_round_id)
    .single();

  if (!round) return errorResponse("Round not found");

  const pool = (round as Record<string, unknown>).pools as {
    settings: Record<string, unknown>;
    status: string;
  };
  if (!pool || pool.status !== "ACTIVE") {
    return errorResponse("Pool is not active");
  }

  const settings = pool.settings as {
    max_survivors_to_split?: number;
    allow_continue_if_single?: boolean;
  };

  // Get all active participants in this pool
  const { data: participants } = await supabase
    .from("pool_participants")
    .select("id, user_id, status")
    .eq("pool_id", round.pool_id)
    .eq("status", "ACTIVE");

  if (!participants?.length) {
    return jsonResponse({ message: "No active participants" });
  }

  // Get all picks for this round
  const { data: picks } = await supabase
    .from("survivor_picks")
    .select("id, pool_participant_id, team_id, status, is_makeup_pick")
    .eq("pool_round_id", pool_round_id);

  // Get matches for this round
  const { data: roundMatches } = await supabase
    .from("pool_round_matches")
    .select("match_id, matches(id, status, home_team_id, away_team_id, result)")
    .eq("pool_round_id", pool_round_id);

  const matchMap = new Map<number, {
    id: number; status: string; home_team_id: number; away_team_id: number; result: string | null;
  }>();
  for (const rm of roundMatches ?? []) {
    const m = (rm as Record<string, unknown>).matches as typeof matchMap extends Map<unknown, infer V> ? V : never;
    if (m) matchMap.set(m.id, m);
  }

  const picksByParticipant = new Map<number, typeof picks>();
  for (const pick of picks ?? []) {
    const arr = picksByParticipant.get(pick.pool_participant_id) ?? [];
    arr.push(pick);
    picksByParticipant.set(pick.pool_participant_id, arr);
  }

  let eliminated = 0;
  let survived = 0;
  let postponed = 0;
  const makeup_obligations: Array<{ participant_id: number; obligation: unknown }> = [];

  for (const participant of participants) {
    const participantPicks = picksByParticipant.get(participant.id) ?? [];
    const normalPick = participantPicks.find((p) => !p.is_makeup_pick);

    // No pick = eliminated
    if (!normalPick) {
      await supabase.from("pool_participants").update({ status: "ELIMINATED" }).eq("id", participant.id);
      await supabase.from("notifications").insert({
        user_id: participant.user_id,
        type: "pool_update",
        title: "Eliminado por no elegir",
        body: "No realizaste tu elección a tiempo. Has sido eliminado.",
        pool_id: round.pool_id,
      });
      eliminated++;
      continue;
    }

    // Find the match involving the picked team
    const teamMatch = Array.from(matchMap.values()).find(
      (m) => m.home_team_id === normalPick.team_id || m.away_team_id === normalPick.team_id
    );

    if (!teamMatch) {
      // Team not found in any match this round - skip
      continue;
    }

    if (teamMatch.status === "POSTPONED") {
      // Mark pick as POSTPONED, create makeup obligation
      await supabase.from("survivor_picks").update({ status: "POSTPONED" }).eq("id", normalPick.id);
      await supabase.from("pool_rounds").update({ has_postponed: true }).eq("id", pool_round_id);

      // Create makeup obligation for next round
      makeup_obligations.push({ participant_id: participant.id, obligation: { pool_participant_id: participant.id, original_round_id: pool_round_id } });
      postponed++;
      continue;
    }

    if (teamMatch.status !== "FINISHED" || !teamMatch.result) {
      // Match not finished yet
      continue;
    }

    // Determine if the picked team won
    const pickedHome = teamMatch.home_team_id === normalPick.team_id;
    const teamResult = pickedHome ? (teamMatch.result === "H" ? "WIN" : teamMatch.result === "D" ? "DRAW" : "LOSS")
                                  : (teamMatch.result === "A" ? "WIN" : teamMatch.result === "D" ? "DRAW" : "LOSS");

    await supabase.from("survivor_picks").update({ status: teamResult }).eq("id", normalPick.id);
    await supabase.from("survivor_used_teams").upsert({
      pool_participant_id: participant.id,
      team_id: normalPick.team_id,
    }, { onConflict: "pool_participant_id,team_id" });

    if (teamResult === "LOSS" || teamResult === "DRAW") {
      await supabase.from("pool_participants").update({ status: "ELIMINATED" }).eq("id", participant.id);
      await supabase.from("notifications").insert({
        user_id: participant.user_id,
        type: "pool_update",
        title: "Has sido eliminado",
        body: teamResult === "LOSS" ? "Tu equipo perdió este partido." : "Tu equipo empató y quedas eliminado.",
        pool_id: round.pool_id,
      });
      eliminated++;
    } else {
      survived++;
      // Update rounds_survived
      await supabase.rpc("increment_rounds_survived", { p_participant_id: participant.id });
    }
  }

  // Create makeup obligations in the DB (next round will be set when synced)
  for (const { participant_id, obligation } of makeup_obligations) {
    await supabase.from("survivor_makeup_obligations").insert({
      ...obligation,
      status: "PENDING",
    });
    await supabase.from("notifications").insert({
      user_id: participants.find((p) => p.id === participant_id)?.user_id,
      type: "makeup_required",
      title: "Elección doble requerida",
      body: "Tu equipo no jugó esta jornada. En la siguiente jornada debes elegir 2 equipos.",
      pool_id: round.pool_id,
    });
  }

  // Check if only 0 or 1 survivor left → end pool or split prize
  const { data: remainingActive } = await supabase
    .from("pool_participants")
    .select("id", { count: "exact" })
    .eq("pool_id", round.pool_id)
    .eq("status", "ACTIVE");

  const remainingCount = (remainingActive as unknown as { count?: number })?.count ?? 0;

  const maxSplit = settings.max_survivors_to_split ?? 1;
  if (remainingCount <= maxSplit && remainingCount > 0) {
    // Distribute prize
    await supabase.rpc("distribute_survivor_prize", { p_pool_id: round.pool_id });
    await supabase.from("pools").update({ status: "FINISHED" }).eq("id", round.pool_id);
  } else if (remainingCount === 0) {
    // Everyone eliminated in same round → split among last round survivors
    await supabase.from("pools").update({ status: "FINISHED" }).eq("id", round.pool_id);
  }

  await supabase.from("pool_rounds").update({ status: "FINISHED" }).eq("id", pool_round_id);

  return jsonResponse({ eliminated, survived, postponed, makeup_obligations: makeup_obligations.length });
});

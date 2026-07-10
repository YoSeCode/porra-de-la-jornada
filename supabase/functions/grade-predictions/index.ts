import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Can be called by cron (with secret) or internally (service role)
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json().catch(() => ({}));
  const { match_id } = body as { match_id?: string };

  if (!match_id) return errorResponse("match_id required");

  // Fetch match with result
  const { data: match } = await supabase
    .from("matches")
    .select("id, status, home_score, away_score, result")
    .eq("id", match_id)
    .single();

  if (!match || match.status !== "FINISHED" || match.result === null) {
    return errorResponse("Match not finished or result missing");
  }

  // Get all pool_rounds that include this match
  const { data: poolRoundMatches } = await supabase
    .from("pool_round_matches")
    .select("pool_round_id")
    .eq("match_id", match_id);

  if (!poolRoundMatches?.length) {
    return jsonResponse({ message: "No pool rounds reference this match", graded: 0 });
  }

  let totalGraded = 0;

  for (const { pool_round_id } of poolRoundMatches) {
    // Get pool settings
    const { data: poolRound } = await supabase
      .from("pool_rounds")
      .select("id, pool_id, pools(type, settings)")
      .eq("id", pool_round_id)
      .single();

    if (!poolRound) continue;
    const pool = (poolRound as Record<string, unknown>).pools as {
      type: string;
      settings: Record<string, unknown>;
    } | null;
    if (!pool || pool.type !== "EXACT_SCORE") continue;

    const settings = pool.settings as {
      points_1x2: number;
      points_exact: number;
      exact_includes_1x2: boolean;
    };

    // Get all ungraded predictions for this match in this pool
    const { data: predictions } = await supabase
      .from("exact_score_predictions")
      .select("id, pool_participant_id, predicted_home, predicted_away")
      .eq("match_id", match_id)
      .eq("pool_round_id", pool_round_id)
      .is("graded_at", null);

    if (!predictions?.length) continue;

    const actualHome = match.home_score!;
    const actualAway = match.away_score!;
    const actualResult = match.result;

    for (const pred of predictions) {
      const predictedResult =
        pred.predicted_home > pred.predicted_away ? "H" :
        pred.predicted_home < pred.predicted_away ? "A" : "D";

      const isExact = pred.predicted_home === actualHome && pred.predicted_away === actualAway;
      const is1x2 = predictedResult === actualResult;

      let points = 0;
      if (isExact) {
        points = settings.points_exact + (settings.exact_includes_1x2 ? settings.points_1x2 : 0);
      } else if (is1x2) {
        points = settings.points_1x2;
      }

      await supabase.from("exact_score_predictions").update({
        points_earned: points,
        is_exact: isExact,
        is_1x2_correct: is1x2,
        graded_at: new Date().toISOString(),
      }).eq("id", pred.id);

      totalGraded++;
    }

    // Check if all predictions in this round are graded → trigger ranking recalc
    const { data: remainingUngraded, count } = await supabase
      .from("exact_score_predictions")
      .select("id", { count: "exact", head: true })
      .eq("pool_round_id", pool_round_id)
      .is("graded_at", null);

    if ((count ?? 0) === 0) {
      // Trigger ranking recalculation for this round
      await supabase.functions.invoke("calculate-rankings", {
        body: { pool_round_id },
      }).catch(console.error);
    }
  }

  return jsonResponse({ graded: totalGraded, match_id });
});

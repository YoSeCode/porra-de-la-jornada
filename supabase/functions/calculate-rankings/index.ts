import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse, verifyCronSecret } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json().catch(() => ({}));
  const { pool_round_id, pool_id } = body as { pool_round_id?: string; pool_id?: string };

  if (!pool_round_id && !pool_id) return errorResponse("pool_round_id or pool_id required");

  // If pool_round_id provided, recalculate that round's ranking
  if (pool_round_id) {
    const { data: predictions } = await supabase
      .from("exact_score_predictions")
      .select(
        "pool_participant_id, points_earned, is_exact, predicted_home, predicted_away, matches(home_score, away_score, result)"
      )
      .eq("pool_round_id", pool_round_id)
      .not("graded_at", "is", null);

    if (!predictions) return errorResponse("No predictions found");

    // Aggregate per participant
    const participantStats = new Map<
      number,
      { total_points: number; exact_scores: number; goals_in_exact: number; draws_correct: number }
    >();

    for (const pred of predictions) {
      const stats = participantStats.get(pred.pool_participant_id) ?? {
        total_points: 0, exact_scores: 0, goals_in_exact: 0, draws_correct: 0,
      };

      stats.total_points += pred.points_earned ?? 0;

      if (pred.is_exact) {
        stats.exact_scores += 1;
        stats.goals_in_exact += (pred.predicted_home ?? 0) + (pred.predicted_away ?? 0);
      }

      const match = (pred as Record<string, unknown>).matches as {
        result: string | null;
      } | null;
      if (match?.result === "D" && pred.predicted_home === pred.predicted_away) {
        stats.draws_correct += 1;
      }

      participantStats.set(pred.pool_participant_id, stats);
    }

    // Sort and assign positions
    const sorted = [...participantStats.entries()].sort(([, a], [, b]) => {
      if (b.total_points !== a.total_points) return b.total_points - a.total_points;
      if (b.exact_scores !== a.exact_scores) return b.exact_scores - a.exact_scores;
      if (b.goals_in_exact !== a.goals_in_exact) return b.goals_in_exact - a.goals_in_exact;
      return b.draws_correct - a.draws_correct;
    });

    for (let i = 0; i < sorted.length; i++) {
      const [participant_id, stats] = sorted[i];
      await supabase.from("round_rankings").upsert(
        {
          pool_round_id,
          pool_participant_id: participant_id,
          position: i + 1,
          points: stats.total_points,
          exact_scores: stats.exact_scores,
          goals_in_exact_scores: stats.goals_in_exact,
          draws_correct: stats.draws_correct,
        },
        { onConflict: "pool_round_id,pool_participant_id" }
      );
    }
  }

  // Recalculate overall pool ranking
  const targetPoolId = pool_id ?? (await supabase
    .from("pool_rounds")
    .select("pool_id")
    .eq("id", pool_round_id)
    .single()
    .then((r) => r.data?.pool_id));

  if (!targetPoolId) return errorResponse("Could not determine pool_id");

  const { data: allRoundRankings } = await supabase
    .from("round_rankings")
    .select("pool_participant_id, points, exact_scores, goals_in_exact_scores, draws_correct, pool_rounds!inner(pool_id)")
    .eq("pool_rounds.pool_id", targetPoolId);

  const poolStats = new Map<
    number,
    { total_points: number; total_exact: number; total_goals_exact: number; total_draws: number; rounds_played: number }
  >();

  for (const rr of allRoundRankings ?? []) {
    const s = poolStats.get(rr.pool_participant_id) ?? {
      total_points: 0, total_exact: 0, total_goals_exact: 0, total_draws: 0, rounds_played: 0,
    };
    s.total_points += rr.points ?? 0;
    s.total_exact += rr.exact_scores ?? 0;
    s.total_goals_exact += rr.goals_in_exact_scores ?? 0;
    s.total_draws += rr.draws_correct ?? 0;
    s.rounds_played += 1;
    poolStats.set(rr.pool_participant_id, s);
  }

  const poolSorted = [...poolStats.entries()].sort(([, a], [, b]) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.total_exact !== a.total_exact) return b.total_exact - a.total_exact;
    if (b.total_goals_exact !== a.total_goals_exact) return b.total_goals_exact - a.total_goals_exact;
    return b.total_draws - a.total_draws;
  });

  for (let i = 0; i < poolSorted.length; i++) {
    const [participant_id, stats] = poolSorted[i];
    await supabase.from("pool_rankings").upsert(
      {
        pool_id: targetPoolId,
        pool_participant_id: participant_id,
        position: i + 1,
        total_points: stats.total_points,
        rounds_played: stats.rounds_played,
      },
      { onConflict: "pool_id,pool_participant_id" }
    );
  }

  return jsonResponse({ pool_id: targetPoolId, participants: poolSorted.length });
});

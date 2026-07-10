import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse, verifyCronSecret } from "../_shared/cors.ts";

const FOOTBALL_DATA_BASE = "https://api.football-data.org/v4";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!verifyCronSecret(req)) return errorResponse("Unauthorized", 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const apiKey = Deno.env.get("FOOTBALL_DATA_API_KEY")!;

  // Find matches that should be live or recently finished
  const now = new Date();
  const lookbackHours = 3;
  const lookbackDate = new Date(now.getTime() - lookbackHours * 60 * 60 * 1000);

  const { data: matchesToCheck } = await supabase
    .from("matches")
    .select("id, external_id")
    .in("status", ["SCHEDULED", "IN_PLAY"])
    .gte("match_date", lookbackDate.toISOString())
    .lte("match_date", now.toISOString());

  if (!matchesToCheck?.length) {
    return jsonResponse({ message: "No matches to check", updated: 0 });
  }

  let updated = 0;
  const matchIds = [...new Set(matchesToCheck.map((m) => m.external_id))];

  // Batch by chunks of 10 to minimize API calls
  const chunkSize = 10;
  for (let i = 0; i < matchIds.length; i += chunkSize) {
    const chunk = matchIds.slice(i, i + chunkSize);
    const ids = chunk.join(",");

    const res = await fetch(`${FOOTBALL_DATA_BASE}/matches?ids=${ids}`, {
      headers: { "X-Auth-Token": apiKey },
    });

    if (res.status === 429) {
      console.warn("Rate limited fetching results");
      await new Promise((r) => setTimeout(r, 65000));
      continue;
    }

    if (!res.ok) continue;

    const data = await res.json();
    const fdMatches = data.matches ?? [];

    for (const m of fdMatches) {
      const toStatus = (s: string) => {
        if (["LIVE", "IN_PLAY", "PAUSED"].includes(s)) return "IN_PLAY";
        if (s === "FINISHED") return "FINISHED";
        if (s === "POSTPONED") return "POSTPONED";
        return "SCHEDULED";
      };

      const toResult = (home: number | null, away: number | null) => {
        if (home === null || away === null) return null;
        if (home > away) return "H";
        if (away > home) return "A";
        return "D";
      };

      const { error } = await supabase
        .from("matches")
        .update({
          status: toStatus(m.status),
          home_score: m.score.fullTime.home,
          away_score: m.score.fullTime.away,
          home_score_ht: m.score.halfTime?.home ?? null,
          away_score_ht: m.score.halfTime?.away ?? null,
          result: toResult(m.score.fullTime.home, m.score.fullTime.away),
        })
        .eq("external_id", m.id);

      if (!error) updated++;

      // If a match just finished, trigger grading
      if (m.status === "FINISHED") {
        const { data: match } = await supabase
          .from("matches")
          .select("id")
          .eq("external_id", m.id)
          .single();

        if (match) {
          // Fire-and-forget grade predictions
          supabase.functions.invoke("grade-predictions", {
            body: { match_id: match.id },
          }).catch(console.error);
        }
      }
    }

    if (i + chunkSize < matchIds.length) {
      await new Promise((r) => setTimeout(r, 6200));
    }
  }

  return jsonResponse({ updated, checked: matchIds.length });
});

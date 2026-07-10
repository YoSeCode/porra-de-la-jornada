import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse, verifyCronSecret } from "../_shared/cors.ts";

const FOOTBALL_DATA_BASE = "https://api.football-data.org/v4";

interface FDMatch {
  id: number;
  matchday: number;
  utcDate: string;
  status: string;
  homeTeam: { id: number; name: string; crest: string };
  awayTeam: { id: number; name: string; crest: string };
  score: {
    fullTime: { home: number | null; away: number | null };
    halfTime: { home: number | null; away: number | null };
  };
}

const toMatchStatus = (fdStatus: string): string => {
  switch (fdStatus) {
    case "SCHEDULED":  return "SCHEDULED";
    case "LIVE":
    case "IN_PLAY":
    case "PAUSED":     return "IN_PLAY";
    case "FINISHED":   return "FINISHED";
    case "POSTPONED":  return "POSTPONED";
    case "SUSPENDED":
    case "CANCELLED":  return "CANCELLED";
    default:           return "SCHEDULED";
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!verifyCronSecret(req)) return errorResponse("Unauthorized", 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const apiKey = Deno.env.get("FOOTBALL_DATA_API_KEY")!;

  // Get all active competitions
  const { data: competitions, error: compErr } = await supabase
    .from("competitions")
    .select("id, external_id, code");

  if (compErr || !competitions?.length) {
    return errorResponse("No competitions found");
  }

  const results: Array<{ code: string; status: string; rounds?: number; matches?: number }> = [];

  for (const comp of competitions) {
    try {
      const currentYear = new Date().getFullYear();
      const res = await fetch(
        `${FOOTBALL_DATA_BASE}/competitions/${comp.external_id}/matches?season=${currentYear}`,
        { headers: { "X-Auth-Token": apiKey } }
      );

      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After") ?? "60";
        await new Promise((r) => setTimeout(r, parseInt(retryAfter) * 1000));
        results.push({ code: comp.code, status: "Rate limited, skipped" });
        continue;
      }

      if (!res.ok) {
        results.push({ code: comp.code, status: `API error ${res.status}` });
        await new Promise((r) => setTimeout(r, 6200));
        continue;
      }

      const data = await res.json();
      const fdMatches: FDMatch[] = data.matches ?? [];

      // Group by matchday
      const byMatchday = new Map<number, FDMatch[]>();
      for (const m of fdMatches) {
        const arr = byMatchday.get(m.matchday) ?? [];
        arr.push(m);
        byMatchday.set(m.matchday, arr);
      }

      let roundsCreated = 0;
      let matchesUpserted = 0;

      for (const [matchday, matches] of byMatchday) {
        const dates = matches.map((m) => new Date(m.utcDate).getTime());
        const firstMatch = new Date(Math.min(...dates));

        // Upsert pool_round (template rounds at competition level)
        const roundName = `Jornada ${matchday}`;
        const { data: roundRow, error: roundErr } = await supabase
          .from("competition_rounds")
          .upsert(
            {
              competition_id: comp.id,
              matchday,
              name: roundName,
              first_match_at: firstMatch.toISOString(),
              season: currentYear,
            },
            { onConflict: "competition_id,matchday,season" }
          )
          .select("id")
          .single();

        if (roundErr || !roundRow) continue;
        roundsCreated++;

        // Upsert matches
        for (const m of matches) {
          const { data: homeTeam } = await supabase
            .from("teams")
            .select("id")
            .eq("external_id", m.homeTeam.id)
            .single();
          const { data: awayTeam } = await supabase
            .from("teams")
            .select("id")
            .eq("external_id", m.awayTeam.id)
            .single();

          if (!homeTeam || !awayTeam) continue;

          const { error: matchErr } = await supabase.from("matches").upsert(
            {
              external_id: m.id,
              competition_id: comp.id,
              competition_round_id: roundRow.id,
              home_team_id: homeTeam.id,
              away_team_id: awayTeam.id,
              match_date: m.utcDate,
              status: toMatchStatus(m.status),
              home_score: m.score.fullTime.home,
              away_score: m.score.fullTime.away,
              home_score_ht: m.score.halfTime.home,
              away_score_ht: m.score.halfTime.away,
            },
            { onConflict: "external_id" }
          );

          if (!matchErr) matchesUpserted++;
        }
      }

      results.push({
        code: comp.code,
        status: "OK",
        rounds: roundsCreated,
        matches: matchesUpserted,
      });
    } catch (err) {
      results.push({ code: comp.code, status: `Exception: ${String(err)}` });
    }

    await new Promise((r) => setTimeout(r, 6200));
  }

  return jsonResponse({ synced: results });
});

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

  const competitions = [
    { code: "PD",  name: "LaLiga",          country: "Spain",   external_id: 2014 },
    { code: "PL",  name: "Premier League",   country: "England", external_id: 2021 },
    { code: "BL1", name: "Bundesliga",       country: "Germany", external_id: 2002 },
    { code: "SA",  name: "Serie A",          country: "Italy",   external_id: 2019 },
    { code: "FL1", name: "Ligue 1",          country: "France",  external_id: 2015 },
    { code: "CL",  name: "Champions League", country: "Europe",  external_id: 2001 },
  ];

  const results: Array<{ code: string; status: string }> = [];

  for (const comp of competitions) {
    try {
      const res = await fetch(`${FOOTBALL_DATA_BASE}/competitions/${comp.external_id}/teams`, {
        headers: { "X-Auth-Token": apiKey },
      });

      if (!res.ok) {
        results.push({ code: comp.code, status: `API error ${res.status}` });
        await new Promise((r) => setTimeout(r, 6200));
        continue;
      }

      const data = await res.json();
      const teams = data.teams as Array<{
        id: number;
        name: string;
        shortName: string;
        tla: string;
        crest: string;
      }>;

      // Upsert competition
      const { error: compError } = await supabase.from("competitions").upsert(
        {
          external_id: comp.external_id,
          name: comp.name,
          code: comp.code,
          country: comp.country,
        },
        { onConflict: "external_id" }
      );

      if (compError) {
        results.push({ code: comp.code, status: `DB competition error: ${compError.message}` });
        await new Promise((r) => setTimeout(r, 6200));
        continue;
      }

      // Upsert teams
      const teamRows = teams.map((t) => ({
        external_id: t.id,
        name: t.name,
        short_name: t.shortName,
        tla: t.tla,
        crest_url: t.crest,
      }));

      const { error: teamError } = await supabase
        .from("teams")
        .upsert(teamRows, { onConflict: "external_id" });

      if (teamError) {
        results.push({ code: comp.code, status: `DB teams error: ${teamError.message}` });
        await new Promise((r) => setTimeout(r, 6200));
        continue;
      }

      // Get competition DB id
      const { data: compRow } = await supabase
        .from("competitions")
        .select("id")
        .eq("external_id", comp.external_id)
        .single();

      if (!compRow) {
        results.push({ code: comp.code, status: "Competition not found after upsert" });
        await new Promise((r) => setTimeout(r, 6200));
        continue;
      }

      // Link teams to competition
      const { data: teamRows2 } = await supabase
        .from("teams")
        .select("id, external_id")
        .in("external_id", teams.map((t) => t.id));

      if (teamRows2) {
        const links = teamRows2.map((t) => ({
          competition_id: compRow.id,
          team_id: t.id,
          season: new Date().getFullYear(),
        }));

        await supabase.from("competition_teams").upsert(links, {
          onConflict: "competition_id,team_id,season",
        });
      }

      results.push({ code: comp.code, status: `OK (${teams.length} teams)` });
      // Rate limit: 10 req/min → 6.2s between calls
      await new Promise((r) => setTimeout(r, 6200));
    } catch (err) {
      results.push({ code: comp.code, status: `Exception: ${String(err)}` });
    }
  }

  return jsonResponse({ synced: results });
});

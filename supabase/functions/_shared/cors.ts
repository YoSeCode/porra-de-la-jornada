export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

export const errorResponse = (message: string, status = 400) =>
  jsonResponse({ error: message }, status);

export const verifyCronSecret = (req: Request): boolean => {
  const secret = req.headers.get("x-cron-secret");
  return secret === Deno.env.get("CRON_SECRET");
};

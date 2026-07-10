import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";

interface NotificationPayload {
  user_id: string;
  type: string;
  title: string;
  body: string;
  pool_id?: string;
  pool_round_id?: string;
  action_url?: string;
  send_email?: boolean;
  email_template?: string;
  email_data?: Record<string, unknown>;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json().catch(() => ({}));
  const payload = body as NotificationPayload | { notifications: NotificationPayload[] };

  const notifications: NotificationPayload[] = "notifications" in payload
    ? payload.notifications
    : [payload as NotificationPayload];

  if (!notifications.length) return errorResponse("No notifications to send");

  const results: Array<{ user_id: string; db: boolean; email?: boolean }> = [];

  for (const notif of notifications) {
    if (!notif.user_id || !notif.type || !notif.title) {
      results.push({ user_id: notif.user_id ?? "unknown", db: false });
      continue;
    }

    // Insert DB notification
    const { error: dbError } = await supabase.from("notifications").insert({
      user_id: notif.user_id,
      type: notif.type,
      title: notif.title,
      body: notif.body,
      pool_id: notif.pool_id ?? null,
      pool_round_id: notif.pool_round_id ?? null,
      action_url: notif.action_url ?? null,
    });

    const result: (typeof results)[number] = { user_id: notif.user_id, db: !dbError };

    // Optionally send email
    if (notif.send_email && notif.email_template && notif.email_data) {
      // Get user email
      const { data: profile } = await supabase
        .from("profiles")
        .select("email:id")
        .eq("id", notif.user_id)
        .single();

      // Actually get email from auth.users via service role
      const { data: authUser } = await supabase.auth.admin.getUserById(notif.user_id);

      if (authUser?.user?.email) {
        const emailRes = await supabase.functions.invoke("send-email", {
          body: {
            to: authUser.user.email,
            template: notif.email_template,
            data: notif.email_data,
          },
        });
        result.email = !emailRes.error;
      }
    }

    results.push(result);
  }

  const successful = results.filter((r) => r.db).length;
  return jsonResponse({ sent: successful, total: notifications.length, results });
});

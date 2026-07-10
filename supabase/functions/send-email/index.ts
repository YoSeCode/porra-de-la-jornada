import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";

const RESEND_API = "https://api.resend.com/emails";

interface EmailPayload {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  reply_to?: string;
}

const templates = {
  welcome: (data: { username: string; loginUrl: string }) => ({
    subject: "¡Bienvenido a Porra de la Jornada! 🏆",
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h1 style="color:#f97316;margin-bottom:8px;">¡Bienvenido, ${data.username}!</h1>
        <p style="color:#9ca3af;margin-bottom:24px;">Ya eres parte de Porra de la Jornada. Has recibido <strong style="color:#f97316;">100 Coronas (CR)</strong> de bienvenida.</p>
        <a href="${data.loginUrl}" style="background:#f97316;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
          Entrar a mi cuenta
        </a>
        <p style="color:#6b7280;font-size:12px;margin-top:32px;">Si no creaste esta cuenta, ignora este mensaje.</p>
      </div>
    `,
  }),

  join_request_received: (data: { username: string; poolName: string; appUrl: string }) => ({
    subject: `Nueva solicitud de unión a "${data.poolName}"`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h2 style="color:#f97316;">Nueva solicitud de unión</h2>
        <p style="color:#9ca3af;"><strong style="color:#fff;">${data.username}</strong> quiere unirse a tu porra <strong style="color:#fff;">"${data.poolName}"</strong>.</p>
        <a href="${data.appUrl}/admin/porras" style="background:#f97316;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;margin-top:16px;">
          Gestionar solicitudes
        </a>
      </div>
    `,
  }),

  join_approved: (data: { username: string; poolName: string; poolUrl: string; accounts: number }) => ({
    subject: `¡Tu solicitud a "${data.poolName}" fue aprobada! 🎉`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h2 style="color:#22c55e;">¡Solicitud aprobada!</h2>
        <p style="color:#9ca3af;">Hola <strong style="color:#fff;">${data.username}</strong>, tu solicitud para unirte a <strong style="color:#fff;">"${data.poolName}"</strong> ha sido aprobada.</p>
        ${data.accounts > 1 ? `<p style="color:#9ca3af;">Se te han asignado <strong style="color:#f97316;">${data.accounts} cuentas</strong>.</p>` : ""}
        <a href="${data.poolUrl}" style="background:#22c55e;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;margin-top:16px;">
          Ir a la porra
        </a>
      </div>
    `,
  }),

  join_rejected: (data: { username: string; poolName: string }) => ({
    subject: `Tu solicitud a "${data.poolName}" no fue aceptada`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h2 style="color:#ef4444;">Solicitud no aceptada</h2>
        <p style="color:#9ca3af;">Hola <strong style="color:#fff;">${data.username}</strong>, lamentablemente tu solicitud para unirte a <strong style="color:#fff;">"${data.poolName}"</strong> no ha sido aceptada.</p>
        <p style="color:#6b7280;font-size:14px;">Puedes contactar al creador de la porra si crees que se trata de un error.</p>
      </div>
    `,
  }),

  round_reminder: (data: { username: string; poolName: string; roundName: string; closesAt: string; pickUrl: string }) => ({
    subject: `⏰ Recuerda hacer tu elección en "${data.poolName}"`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h2 style="color:#f97316;">¡Las elecciones cierran pronto!</h2>
        <p style="color:#9ca3af;">Hola <strong style="color:#fff;">${data.username}</strong>, aún no has realizado tu elección para <strong style="color:#fff;">${data.roundName}</strong> en la porra <strong style="color:#fff;">"${data.poolName}"</strong>.</p>
        <p style="color:#ef4444;font-weight:600;">Cierre: ${data.closesAt}</p>
        <a href="${data.pickUrl}" style="background:#f97316;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;margin-top:16px;">
          Hacer mi elección ahora
        </a>
      </div>
    `,
  }),

  eliminated: (data: { username: string; poolName: string; reason: string }) => ({
    subject: `Has sido eliminado de "${data.poolName}"`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0f1117;color:#fff;padding:32px;border-radius:12px;">
        <h2 style="color:#ef4444;">Eliminado 😔</h2>
        <p style="color:#9ca3af;">Hola <strong style="color:#fff;">${data.username}</strong>, has sido eliminado de la porra <strong style="color:#fff;">"${data.poolName}"</strong>.</p>
        <p style="color:#9ca3af;">${data.reason}</p>
      </div>
    `,
  }),
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json().catch(() => ({}));
  const { template, data, to, subject, html } = body as {
    template?: keyof typeof templates;
    data?: Record<string, unknown>;
    to?: string | string[];
    subject?: string;
    html?: string;
  };

  if (!to) return errorResponse("to is required");

  let emailPayload: EmailPayload;

  if (template && data && template in templates) {
    const tmpl = templates[template](data as never);
    emailPayload = {
      to,
      subject: tmpl.subject,
      html: tmpl.html,
    };
  } else if (subject && html) {
    emailPayload = { to, subject, html };
  } else {
    return errorResponse("Either template+data or subject+html required");
  }

  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "noreply@porradelajornada.es";

  const res = await fetch(RESEND_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: emailPayload.from ?? `Porra de la Jornada <${fromEmail}>`,
      to: emailPayload.to,
      subject: emailPayload.subject,
      html: emailPayload.html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Resend error:", err);
    return errorResponse(`Email sending failed: ${err}`, 500);
  }

  const result = await res.json();
  return jsonResponse({ sent: true, id: result.id });
});

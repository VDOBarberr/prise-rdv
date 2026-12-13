import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const env = (name: string) => Deno.env.get(name) || "";
const url = env("SUPABASE_URL");
const key = env("SUPABASE_SERVICE_ROLE_KEY");
const origin = env("LOYALTY_SITE_ORIGIN") || "https://vdobarber.vercel.app";
const sender = "vdobarber1@gmail.com";

function encode(value: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

Deno.serve(async (request: Request) => {
  const headers = {
    "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store", Vary: "Origin",
  };
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  const reply = (status: number) => Response.json({ accepted: status === 202 }, { status, headers });

  try {
    const body = await request.text();
    if (body.length > 1024) return reply(400);
    const input = JSON.parse(body)?.email;
    const email = typeof input === "string" ? input.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return reply(400);
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const allowed = await client.rpc("loyalty_allow_otp", { p_email: email });
    if (allowed.error) throw new Error("Access check failed");
    if (!allowed.data) return reply(202);
    const access = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: env("GMAIL_CLIENT_ID"), client_secret: env("GMAIL_CLIENT_SECRET"),
        refresh_token: env("GMAIL_REFRESH_TOKEN"), grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!access.ok) throw new Error("Email provider unavailable");
    const { access_token } = await access.json();
    if (!access_token) throw new Error("Email provider unavailable");
    const generated = await client.auth.admin.generateLink({ type: "magiclink", email });
    const token = generated.data?.properties?.email_otp;
    if (generated.error || !token || !/^\d{6,10}$/.test(token)) throw new Error("Code generation failed");
    const msg = [
      `From: VDO Barber <${sender}>`, `To: ${email}`,
      `Subject: =?UTF-8?B?${encode("Votre code de connexion · VDO Barber")}?=`,
      "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
      encode(`Votre code VDO Barber : ${token}\r\n\r\nSaisissez ce code dans Mon espace sur le site. Ce code est à usage unique. Si vous n’avez pas demandé ce code, ignorez cet e-mail.`).match(/.{1,76}/g)!.join("\r\n"),
      "",
    ].join("\r\n");
    const sent = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: encode(msg).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }),
      signal: AbortSignal.timeout(8000),
    });
    if (!sent.ok) throw new Error("Email delivery failed");
  } catch {
    // Réponse identique pour éviter de révéler quelles adresses ont réservé.
    console.error("Échec du traitement du code client");
  }
  return reply(202);
});

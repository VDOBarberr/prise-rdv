import webPush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";
import { formatPush } from "./message.mjs";

type Delivery = {
  event_id: string;
  device_id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
  kind: string;
  client_name: string | null;
  service: string | null;
  booking_date: string | null;
  booking_time: string | null;
};

const encoder = new TextEncoder();
const cronSecret = Deno.env.get("BOOKING_PUSH_CRON_SECRET") ?? "";
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const legacyServiceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const serviceRole = legacyServiceRole ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
const subject = Deno.env.get("PUSH_VAPID_SUBJECT");
const publicKey = Deno.env.get("PUSH_VAPID_PUBLIC_KEY");
const privateKey = Deno.env.get("PUSH_VAPID_PRIVATE_KEY");

async function rpc(name: string, args: Record<string, string> = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: serviceRole!,
      ...(legacyServiceRole ? { Authorization: `Bearer ${legacyServiceRole}` } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("Push database request failed");
  return response.status === 204 ? null : response.json();
}

async function deliver(job: Delivery, vapidDetails: { subject: string; publicKey: string; privateKey: string }, customer: boolean) {
  try {
    const url = new URL(job.endpoint);
    const allowed = /^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^updates\.push\.services\.mozilla\.com$|^(?:[a-z0-9-]+\.)+notify\.windows\.com$/;
    if (url.protocol !== "https:" || url.port || url.username || url.password || !allowed.test(url.hostname)) return false;
    const request = webPush.generateRequestDetails({
      endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth_key },
    }, JSON.stringify(formatPush(job, customer)), { vapidDetails, TTL: 900, urgency: "high" });

    const headers = new Headers(request.headers);
    headers.delete("Content-Length");
    const response = await fetch(job.endpoint, {
      method: "POST",
      headers,
      body: Uint8Array.from(request.body!),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) {
      await rpc(customer ? "loyalty_push_expire" : "booking_push_expire", { p_device_id: job.device_id, p_endpoint: job.endpoint, p_auth: job.auth_key });
    }
    return response.ok;
  } catch {
    return false;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const provided = encoder.encode(request.headers.get("x-booking-push-secret") ?? "");
  const expected = encoder.encode(cronSecret);
  if (expected.length < 32 || provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return new Response(null, { status: 401 });
  }
  if (!subject || !publicKey || !privateKey || !supabaseUrl || !serviceRole) {
    return new Response("Configuration Push incomplète", { status: 503 });
  }
  try {
    webPush.setVapidDetails(subject, publicKey, privateKey);
    const customer = new URL(request.url).searchParams.get("audience") === "client";
    const jobs: Delivery[] = await rpc(customer ? "loyalty_push_claim" : "booking_push_claim");
    let accepted = 0;
    for (let offset = 0; offset < jobs.length; offset += 10) {
      const results = await Promise.all(jobs.slice(offset, offset + 10)
        .map((job) => deliver(job, { subject, publicKey, privateKey }, customer)));
      accepted += results.filter(Boolean).length;
    }
    if (accepted !== jobs.length) console.warn("Web Push refusés ou indéterminés", jobs.length - accepted);
    return Response.json({ attempted: jobs.length, accepted });
  } catch {
    console.error("Échec du traitement de la file Web Push");
    return new Response(null, { status: 502 });
  }
});

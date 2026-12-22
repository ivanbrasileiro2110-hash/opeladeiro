import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const PUB = "BKQlIsvlNM_wrJauHrF5M4BsMTB-JdYva50F9gkOtzQJBG0d4J9pVzVwQGQBcvwexvCLKwa4PuJ-VFQYG1ojO70";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
/* ---- FCM (app nativo Android e iOS) ---- */
const b64u = (b: ArrayBuffer | string) => {
  const bin = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ""; bin.forEach((c) => (s += String.fromCharCode(c)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let fcmCache: { tok: string; exp: number } | null = null;
async function fcmToken(sa: any): Promise<string> {
  if (fcmCache && fcmCache.exp > Date.now() + 60000) return fcmCache.tok;
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = String(sa.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64u(sig) }) });
  const d = await r.json();
  if (!d.access_token) throw new Error("fcm_auth");
  fcmCache = { tok: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return d.access_token;
}
const TYPES = new Set(["vespera", "lista", "times", "resenha", "camp", "caixinha", "pedidos"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const priv = Deno.env.get("VAPID_PRIVATE_KEY");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const { data: u } = await admin.auth.getUser(token);
  const uid = u?.user?.id;
  if (!uid) return j({ error: "unauthorized" }, 401);
  let b: any; try { b = await req.json(); } catch { return j({ error: "bad_json" }, 400); }
  const code = String(b.code || ""), title = String(b.title || "Opeladeiro").slice(0, 80), body = String(b.body || "").slice(0, 160);
  const type = TYPES.has(String(b.type)) ? String(b.type) : "lista";
  if (!code || !body) return j({ error: "bad_request" }, 400);
  const { data: p } = await admin.from("peladas").select("owner,doc").eq("code", code).maybeSingle();
  if (!p) return j({ error: "not_found" }, 404);
  const players: any[] = p.doc?.state?.players || [];
  const members = new Set<string>([p.owner, ...players.map((x) => x.uid).filter(Boolean)]);
  if (!members.has(uid)) return j({ error: "forbidden" }, 403);
  members.delete(uid);
  if (!members.size) return j({ sent: 0 });
  // respeita as preferências de cada pessoa (perfil.doc.notif[tipo] === false desliga)
  const { data: profs } = await admin.from("profiles").select("id,doc").in("id", [...members]);
  const want = (profs || []).filter((r: any) => r.doc?.notif?.[type] !== false).map((r: any) => r.id as string);
  if (!want.length) return j({ sent: 0 });
  // caixa de avisos dentro do app (aparece no sino)
  await admin.from("notifications").insert(want.map((id) => ({ user_id: id, pelada_code: code, type, title, body })));
  if (!priv && !Deno.env.get("FCM_SERVICE_ACCOUNT")) return j({ sent: 0, inbox: want.length });
  const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,kind").in("user_id", want);
  if (priv) webpush.setVapidDetails("mailto:contato@opeladeiro.com.br", PUB, priv);
  const payload = JSON.stringify({ title, body, url: "/" });
  let sent = 0; const dead: string[] = [];
  const saRaw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (saRaw) {
    try {
      const sa = JSON.parse(saRaw); const at = await fcmToken(sa);
      await Promise.all((subs || []).filter((s: any) => s.kind === "fcm").map(async (s: any) => {
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: "POST", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { token: String(s.endpoint).replace(/^fcm:/, ""), notification: { title, body }, data: { code }, android: { priority: "HIGH" }, apns: { payload: { aps: { sound: "default" } } } } }) });
        if (r.ok) sent++; else if (r.status === 404 || r.status === 400) dead.push(s.endpoint);
      }));
    } catch (_e) { /* sem FCM configurado ou credencial inválida: segue só com web push */ }
  }
  await Promise.all((priv ? (subs || []) : []).filter((s: any) => s.kind !== "fcm").map(async (s: any) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint); }
  }));
  if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
  return j({ sent, inbox: want.length });
});

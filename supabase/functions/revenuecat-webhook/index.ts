import { createClient } from "jsr:@supabase/supabase-js@2";

// Recebe os eventos do RevenueCat (assinaturas da App Store e do Google Play).
// Cada pelada tem a sua assinatura: o produto da loja é uma "vaga" (opeladeiro_pro_s1 ... s10, mensal ou anual).
// A vaga fica ativa/inativa em public.pelada_subs; o dono liga a vaga a uma pelada pelo app (rpc attach_pelada_sub).
// Configure no RevenueCat: URL desta função e o cabeçalho Authorization igual ao segredo RC_WEBHOOK_SECRET.
const ON = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT", "NON_RENEWING_PURCHASE"]);
const OFF = new Set(["EXPIRATION"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLOT = /opeladeiro_pro_s(\d{1,2})/i;
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("RC_WEBHOOK_SECRET");
  if (!secret) return j({ error: "not_configured" }, 503);
  const auth = req.headers.get("Authorization");
  if (auth !== secret && auth !== "Bearer " + secret) return j({ error: "unauthorized" }, 401);
  let b: any; try { b = await req.json(); } catch { return j({ error: "bad_json" }, 400); }
  const e = b?.event; if (!e?.type) return j({ ok: true, ignored: "no_event" });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const ids: string[] = [e.app_user_id, e.original_app_user_id, ...(e.aliases || [])].filter((x: string) => typeof x === "string" && UUID.test(x));
  const uid = ids[0];
  if (!uid) return j({ ok: true, ignored: "no_user" });
  // campeonato avulso (compra única): vira 1 crédito na conta
  const pid = String(e.product_id || e.new_product_id || "");
  if (/opeladeiro_campeonato_avulso/i.test(pid)) {
    const tx = String(e.transaction_id || e.original_transaction_id || e.id || "");
    if (!tx) return j({ ok: true, ignored: "no_tx" });
    if (e.type === "NON_RENEWING_PURCHASE" || e.type === "INITIAL_PURCHASE") {
      const { error } = await admin.from("camp_credits").upsert({ user_id: uid, tx_id: tx, product_id: pid }, { onConflict: "tx_id", ignoreDuplicates: true });
      if (error) return j({ error: error.message }, 500);
      return j({ ok: true, uid, camp_credit: "added" });
    }
    if (e.type === "CANCELLATION" && e.cancel_reason === "CUSTOMER_SUPPORT") {
      const { error } = await admin.from("camp_credits").update({ refunded: true }).eq("tx_id", tx);
      if (error) return j({ error: error.message }, 500);
      return j({ ok: true, uid, camp_credit: "refunded" });
    }
    return j({ ok: true, ignored: e.type });
  }
  const m = SLOT.exec(String(e.product_id || e.new_product_id || ""));
  const slot = m ? parseInt(m[1], 10) : 0;
  if (slot < 1 || slot > 10) return j({ ok: true, ignored: "no_slot" });
  // reembolso: o acesso cai na hora
  const refund = e.type === "CANCELLATION" && e.cancel_reason === "CUSTOMER_SUPPORT";
  const active = ON.has(e.type) ? true : OFF.has(e.type) || refund ? false : null;
  if (active === null) return j({ ok: true, ignored: e.type });
  const exp = typeof e.expiration_at_ms === "number" ? new Date(e.expiration_at_ms).toISOString() : null;
  const period = /anual|annual|year/i.test(String(e.product_id || "")) ? "anual" : "mensal";
  const { data: cur } = await admin.from("pelada_subs").select("user_id").eq("user_id", uid).eq("slot", slot).maybeSingle();
  const row: Record<string, unknown> = { active, period, updated_at: new Date().toISOString() };
  if (exp) row.expires_at = exp;
  const q = cur ? admin.from("pelada_subs").update(row).eq("user_id", uid).eq("slot", slot) : admin.from("pelada_subs").insert({ user_id: uid, slot, ...row });
  const { error } = await q;
  if (error) return j({ error: error.message }, 500);
  return j({ ok: true, uid, slot, active });
});

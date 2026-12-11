// POST /api/checkout  -> cria a sessão de pagamento no Stripe e devolve { url }.
// O valor é recalculado AQUI (tabela em ../lib/precos.mjs); o navegador não define preço.
import { PRECOS } from "../lib/precos.mjs";

const CUPONS = { DICASTST: 0.1, HSE10: 0.1, SST10: 0.1, LR10: 0.1, PRIMEIRACOMPRA: 0.15 };
const FORMAS = { PIX: "pix", "Cartão": "card", Boleto: "boleto" };
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

export default async (req) => {
  if (req.method !== "POST") return json({ erro: "metodo" }, 405);
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return json({ erro: "stripe nao configurado" }, 503);

  let b;
  try { b = await req.json(); } catch { return json({ erro: "json" }, 400); }

  const item = PRECOS[b.pid];
  if (!item) return json({ erro: "produto" }, 400);
  const email = String(b.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ erro: "email" }, 400);

  const forma = FORMAS[b.pay] ? b.pay : "PIX";
  const desc = CUPONS[String(b.coupon || "").trim().toUpperCase()] || 0;
  let valor = item.p * (1 - desc);
  if (forma === "PIX") valor *= 0.95; // desconto PIX de 5%, igual ao site
  const centavos = Math.round(valor * 100);
  if (centavos < 500) return json({ erro: "valor" }, 400);

  const site = (process.env.SITE_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, "");
  const p = new URLSearchParams();
  p.set("mode", "payment");
  p.set("locale", "pt-BR");
  p.set("success_url", `${site}/?pagamento=ok&session_id={CHECKOUT_SESSION_ID}`);
  p.set("cancel_url", `${site}/?pagamento=cancelado`);
  p.set("customer_email", email);
  p.set("client_reference_id", b.pid);
  p.set("line_items[0][quantity]", "1");
  p.set("line_items[0][price_data][currency]", "brl");
  p.set("line_items[0][price_data][unit_amount]", String(centavos));
  p.set("line_items[0][price_data][product_data][name]", item.t.slice(0, 250));
  p.set("payment_method_types[0]", FORMAS[forma]);
  if (forma === "PIX") p.set("payment_method_options[pix][expires_after_seconds]", "3600");
  if (forma === "Boleto") p.set("payment_method_options[boleto][expires_after_days]", "3");
  if (forma === "Cartão") p.set("payment_method_options[card][installments][enabled]", "true");
  p.set("metadata[pid]", b.pid);
  p.set("metadata[pay]", forma);
  p.set("metadata[coupon]", String(b.coupon || "").trim().toUpperCase().slice(0, 40));
  p.set("metadata[nome]", String(b.nome || "").slice(0, 200));
  p.set("metadata[wa]", String(b.wa || "").replace(/\D/g, "").slice(0, 20));

  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" },
    body: p,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) {
    console.error("Stripe:", d?.error?.message || r.status);
    return json({ erro: "stripe" }, 502); // o site cai no fluxo manual (PIX/WhatsApp)
  }
  return json({ url: d.url });
};

export const config = { path: "/api/checkout" };

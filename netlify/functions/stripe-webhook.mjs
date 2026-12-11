// POST /api/stripe-webhook  (cadastrar no Stripe: https://SEUSITE/api/stripe-webhook)
// Quando o pagamento é confirmado: registra a compra no e-mail do cliente (Supabase) e envia
// "compra realizada com sucesso, o arquivo já está chegando" por e-mail (Resend) e WhatsApp (Meta).
import { createHmac, timingSafeEqual } from "node:crypto";
import { PRECOS } from "../lib/precos.mjs";

const TODOS = Array.from({ length: 21 }, (_, i) => "m" + String(i + 1).padStart(2, "0"));
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const digits = (v) => { const d = String(v || "").replace(/\D/g, ""); return !d ? "" : d.length <= 11 ? "55" + d : d; };

function assinaturaOk(raw, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((x) => x.split("=")));
  const t = parts.t, v1 = header.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
  if (!t || !v1.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // tolerância de 5 min
  const esperado = createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  return v1.some((s) => s.length === esperado.length && timingSafeEqual(Buffer.from(s), Buffer.from(esperado)));
}

async function enviarEmail(para, nome, produto, site) {
  const key = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM;
  if (!key || !from) return;
  const link = site ? `<p><a href="${esc(site)}">Acessar minha área</a> (entre com este e-mail: você recebe um código de acesso).</p>` : "";
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from, to: [para],
      subject: "Sua compra foi realizada com sucesso - LR Consultoria HSE",
      html: `<p>Olá, ${esc(nome)}!</p><p>Sua compra de <b>${esc(produto)}</b> foi realizada com sucesso. O arquivo já está chegando.</p>${link}<p>Qualquer dúvida é só responder este e-mail.<br>LR Consultoria HSE</p>`,
    }),
  });
}

async function enviarWhatsApp(telefone, nome) {
  const token = process.env.WA_TOKEN, phoneId = process.env.WA_PHONE_ID, template = process.env.WA_TEMPLATE;
  if (!token || !phoneId || !template || !telefone) return;
  const v = process.env.WA_API_VERSION || "v21.0";
  await fetch(`https://graph.facebook.com/${v}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to: telefone, type: "template",
      template: { name: template, language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: nome || "cliente" }] }] },
    }),
  });
}

async function registrar(s) {
  const md = s.metadata || {};
  const pid = md.pid || s.client_reference_id || "";
  const email = String(s.customer_details?.email || s.customer_email || "").toLowerCase();
  if (!PRECOS[pid] || !email) { console.error("sessao sem produto/e-mail", s.id); return; }
  const nome = md.nome || s.customer_details?.name || "";
  const linhas = (pid === "m21" ? TODOS : [pid]).map((p) => ({
    email, pid: p, stripe_session_id: s.id, valor: p === pid ? (s.amount_total || 0) / 100 : null, nome_cliente: nome,
  }));
  const base = process.env.SUPABASE_URL, sk = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${base}/rest/v1/compras?on_conflict=stripe_session_id,pid`, {
    method: "POST",
    headers: { apikey: sk, Authorization: `Bearer ${sk}`, "content-type": "application/json", Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(linhas),
  });
  if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()));
  const novas = await r.json();
  if (!novas.length) return; // o Stripe reenviou o aviso: não manda a mensagem duas vezes
  const site = (process.env.SITE_URL || process.env.URL || "").replace(/\/$/, "");
  await Promise.allSettled([enviarEmail(email, nome, PRECOS[pid].t, site), enviarWhatsApp(digits(md.wa || s.customer_details?.phone), nome)]);
}

export default async (req) => {
  if (req.method !== "POST") return new Response("metodo", { status: 405 });
  const raw = await req.text();
  if (!assinaturaOk(raw, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET))
    return new Response("assinatura invalida", { status: 400 });
  const ev = JSON.parse(raw);
  try {
    if (ev.type === "checkout.session.completed") {
      if (ev.data.object.payment_status === "paid") await registrar(ev.data.object); // boleto "unpaid" espera o evento abaixo
    } else if (ev.type === "checkout.session.async_payment_succeeded") {
      await registrar(ev.data.object);
    }
  } catch (e) {
    console.error(e);
    return new Response("erro", { status: 500 }); // o Stripe tenta de novo
  }
  return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
};

export const config = { path: "/api/stripe-webhook" };

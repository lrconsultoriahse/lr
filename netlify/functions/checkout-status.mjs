// GET /api/checkout/status?session_id=cs_...  -> dados para a tela "compra realizada".
import { PRECOS } from "../lib/precos.mjs";

const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req) => {
  const key = process.env.STRIPE_SECRET_KEY;
  const id = new URL(req.url).searchParams.get("session_id") || "";
  if (!key || !/^cs_[A-Za-z0-9_]+$/.test(id)) return json({ erro: "invalido" }, 400);

  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const s = await r.json().catch(() => ({}));
  if (!r.ok) return json({ erro: "nao encontrado" }, 404);

  const pid = s.metadata?.pid;
  return json({
    status: s.payment_status === "paid" ? "paid" : "pending",
    produto: PRECOS[pid]?.t || "",
    total: (s.amount_total || 0) / 100,
    email: s.customer_details?.email || s.customer_email || "",
    forma: s.metadata?.pay || "",
  });
};

export const config = { path: "/api/checkout/status" };

// TemploWeb · webhook de Mercado Pago (Fase 1: planes de la plataforma).
//
// Recibe la notificación, verifica la firma x-signature si hay
// secreto configurado (MP_WEBHOOK_SECRET) y, sobre todo, RE-CONSULTA
// el pago a la API de MP con el token propio: la pantalla de éxito y
// el cuerpo de la notificación no prueban nada. Si el pago está
// aprobado y el monto coincide con la solicitud, la aprueba vía
// resolver_solicitud_plan_mp (idempotente, con lock de fila).
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

module.exports = async function (req, res) {
  const tokenMP = process.env.MP_ACCESS_TOKEN;
  if (!tokenMP) return res.status(503).json({ error: "MP no configurado" });
  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);

  let cuerpo = req.body || {};
  if (typeof cuerpo === "string") {
    try { cuerpo = JSON.parse(cuerpo || "{}"); } catch (e) { cuerpo = {}; }
  }
  const q = req.query || {};
  let pagoId = null;
  if (cuerpo && cuerpo.data && cuerpo.data.id) pagoId = String(cuerpo.data.id);
  if (!pagoId && (q.id || q["data.id"])) pagoId = String(q.id || q["data.id"]);
  const tipo = (cuerpo && (cuerpo.type || cuerpo.topic)) || q.topic || "";
  if (!pagoId || (tipo && tipo !== "payment")) {
    return res.status(200).json({ ok: true, ignorado: true });
  }

  // Firma (capa extra; la verdad la da la re-consulta a la API).
  const secreto = process.env.MP_WEBHOOK_SECRET;
  if (secreto) {
    const xsig = req.headers["x-signature"] || "";
    const xreq = req.headers["x-request-id"] || "";
    const partes = {};
    xsig.split(",").forEach(function (p) {
      const kv = p.split("=");
      if (kv.length === 2) partes[kv[0].trim()] = kv[1].trim();
    });
    if (!partes.ts || !partes.v1) return res.status(401).json({ error: "Firma ausente" });
    const manifiesto = "id:" + pagoId.toLowerCase() + ";request-id:" + xreq + ";ts:" + partes.ts + ";";
    const firma = crypto.createHmac("sha256", secreto).update(manifiesto).digest("hex");
    const a = Buffer.from(firma), b = Buffer.from(partes.v1);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: "Firma invalida" });
    }
  }

  let pago = null;
  try {
    const r = await fetch("https://api.mercadopago.com/v1/payments/" + encodeURIComponent(pagoId), {
      headers: { "Authorization": "Bearer " + tokenMP }
    });
    if (!r.ok) return res.status(200).json({ ok: true, sin_datos: true });
    pago = await r.json();
  } catch (e) {
    return res.status(500).json({ error: "Sin conexion con MP" });
  }

  const solId = pago.external_reference || (pago.metadata && pago.metadata.solicitud_id) || null;
  if (!solId) return res.status(200).json({ ok: true, sin_referencia: true });

  if (pago.status === "approved") {
    const rv = await admin.rpc("resolver_solicitud_plan_mp", {
      p_id: solId, p_pago_id: String(pago.id), p_monto: pago.transaction_amount
    });
    if (rv.error) return res.status(500).json({ error: rv.error.message });
    return res.status(200).json({ ok: true, resultado: rv.data });
  }
  // Otros estados (pendiente, rechazado, reembolsado): quedan
  // registrados en la solicitud sin cambiar su estado.
  await admin.from("solicitudes_planes")
    .update({ mp_pago_id: String(pago.id), mp_estado: String(pago.status || "") })
    .eq("id", solId).eq("estado", "pendiente");
  return res.status(200).json({ ok: true, estado: pago.status });
};

// TemploWeb · webhook de Mercado Pago (Fase 1: planes de la
// plataforma; Fase 2: ventas de las tiendas con su propio MP).
//
// Recibe la notificación, verifica la firma x-signature (secreto
// de producción o, si está cargado, el de prueba) y, sobre todo,
// RE-CONSULTA el pago a la API de MP: la pantalla de éxito y el
// cuerpo de la notificación no prueban nada. El pago se consulta
// con el token que corresponde: el aviso trae el user_id del
// vendedor (conexión de su tienda); los planes se consultan con el
// token de la plataforma. Si el pago está aprobado y el monto
// coincide, se aprueba vía el resolver que corresponda
// (idempotente, con lock de fila).
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");
const lib = require("./_lib");

function firmaValida(req, pagoId, secretos) {
  const xsig = req.headers["x-signature"] || "";
  const xreq = req.headers["x-request-id"] || "";
  const partes = {};
  xsig.split(",").forEach(function (p) {
    const kv = p.split("=");
    if (kv.length === 2) partes[kv[0].trim()] = kv[1].trim();
  });
  if (!partes.ts || !partes.v1) return "ausente";
  const manifiesto = "id:" + pagoId.toLowerCase() + ";request-id:" + xreq + ";ts:" + partes.ts + ";";
  for (let i = 0; i < secretos.length; i++) {
    const firma = crypto.createHmac("sha256", secretos[i]).update(manifiesto).digest("hex");
    const a = Buffer.from(firma), b = Buffer.from(partes.v1);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return "ok";
  }
  return "invalida";
}

async function consultarPago(pagoId, token) {
  try {
    const r = await fetch("https://api.mercadopago.com/v1/payments/" + encodeURIComponent(pagoId), {
      headers: { "Authorization": "Bearer " + token }
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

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
  const secretos = [process.env.MP_WEBHOOK_SECRET, process.env.MP_WEBHOOK_SECRET_TEST]
    .filter(function (s) { return !!s; });
  if (secretos.length) {
    const v = firmaValida(req, pagoId, secretos);
    if (v === "ausente") return res.status(401).json({ error: "Firma ausente" });
    if (v === "invalida") return res.status(401).json({ error: "Firma invalida" });
  }

  // Re-consulta con el token correcto: primero el del vendedor que
  // indica el aviso, después el de la plataforma; último recurso,
  // las conexiones guardadas (son pocas tiendas).
  let pago = null;
  const probados = [];
  const userIdNotif = cuerpo && cuerpo.user_id ? Number(cuerpo.user_id) : null;
  if (userIdNotif) {
    const con = await lib.conexionPorUsuarioMP(admin, userIdNotif);
    if (con) {
      const fresca = await lib.tokenVigente(admin, con);
      probados.push(fresca.access_token);
      pago = await consultarPago(pagoId, fresca.access_token);
    }
  }
  if (!pago) {
    probados.push(tokenMP);
    pago = await consultarPago(pagoId, tokenMP);
  }
  if (!pago) {
    const { data: todas } = await admin.from("mp_conexiones").select("*").limit(50);
    const lista = todas || [];
    for (let i = 0; i < lista.length && !pago; i++) {
      if (probados.indexOf(lista[i].access_token) >= 0) continue;
      probados.push(lista[i].access_token);
      pago = await consultarPago(pagoId, lista[i].access_token);
    }
  }
  if (!pago) return res.status(200).json({ ok: true, sin_datos: true });

  const meta = pago.metadata || {};
  const esItem = meta.tipo === "item" || !!meta.comprobante_id;
  const refId = esItem
    ? (meta.comprobante_id || pago.external_reference || null)
    : (pago.external_reference || meta.solicitud_id || null);
  if (!refId) return res.status(200).json({ ok: true, sin_referencia: true });

  if (pago.status === "approved") {
    const rv = esItem
      ? await admin.rpc("resolver_comprobante_mp", {
          p_id: refId, p_pago_id: String(pago.id), p_monto: pago.transaction_amount
        })
      : await admin.rpc("resolver_solicitud_plan_mp", {
          p_id: refId, p_pago_id: String(pago.id), p_monto: pago.transaction_amount
        });
    if (rv.error) return res.status(500).json({ error: rv.error.message });
    return res.status(200).json({ ok: true, resultado: rv.data });
  }
  // Otros estados (pendiente, rechazado, reembolsado): quedan
  // registrados sin cambiar el estado de la orden.
  const tabla = esItem ? "comprobantes" : "solicitudes_planes";
  await admin.from(tabla)
    .update({ mp_pago_id: String(pago.id), mp_estado: String(pago.status || "") })
    .eq("id", refId).eq("estado", "pendiente");
  return res.status(200).json({ ok: true, estado: pago.status });
};

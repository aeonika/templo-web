// TemploWeb · pagos automáticos con PayPal (Fase 3).
//
// UNA sola función serverless para todo PayPal (tope de 12 del plan
// Hobby): las acciones se eligen con el parámetro ?a=.
//
//  POST /api/paypal?a=crear-orden-plan  (JWT del cliente)
//    Crea la solicitud (origen 'paypal') y la orden de PayPal en USD
//    (PayPal no procesa ARS: el precio sale de config
//    planes_precios_usd; el campo monto guarda el equivalente ARS de
//    lista para estadísticas y comisiones). Devuelve la URL de
//    aprobación de PayPal.
//  POST /api/paypal?a=capturar         (JWT del cliente)
//    Al volver el comprador, captura la orden, la RE-CONSULTA contra
//    PayPal y, si está COMPLETED por el monto exacto, activa el plan
//    con resolver_solicitud_plan_pp (mismo circuito que MP).
//  POST /api/paypal?a=webhook          (avisos de PayPal)
//    Red de seguridad para el comprador que no vuelve: nunca confía
//    en el cuerpo; re-consulta la orden y resuelve igual. Si está
//    cargado PAYPAL_WEBHOOK_ID(_SANDBOX), además verifica la firma.
//
// Credenciales: las carga Cristian en Vercel. Sandbox por defecto
// (PAYPAL_CLIENT_ID_SANDBOX / PAYPAL_SECRET_SANDBOX); producción
// cuando existan PAYPAL_CLIENT_ID / PAYPAL_SECRET y PAYPAL_MODO=live.
const { BASE, clienteAdmin, usuarioDesdeJWT, cuerpoJSON } = require("./mp/_lib.js");

const NOMBRES = { basico: "Básico", premium: "Premium", pro: "Pro" };
const PLANES_DEF = { basico: 8000, premium: 16000, pro: 40000 };

function credenciales() {
  if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET &&
      String(process.env.PAYPAL_MODO || "").toLowerCase() === "live") {
    return { id: process.env.PAYPAL_CLIENT_ID, secret: process.env.PAYPAL_SECRET, base: "https://api-m.paypal.com", modo: "live" };
  }
  if (process.env.PAYPAL_CLIENT_ID_SANDBOX && process.env.PAYPAL_SECRET_SANDBOX) {
    return { id: process.env.PAYPAL_CLIENT_ID_SANDBOX, secret: process.env.PAYPAL_SECRET_SANDBOX, base: "https://api-m.sandbox.paypal.com", modo: "sandbox" };
  }
  if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET) {
    return { id: process.env.PAYPAL_CLIENT_ID, secret: process.env.PAYPAL_SECRET, base: "https://api-m.paypal.com", modo: "live" };
  }
  return null;
}

let cacheToken = { valor: null, vence: 0, modo: null };
async function tokenPP(cred) {
  if (cacheToken.valor && cacheToken.modo === cred.modo && cacheToken.vence > Date.now() + 60000) return cacheToken.valor;
  const r = await fetch(cred.base + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      "Authorization": "Basic " + Buffer.from(cred.id + ":" + cred.secret).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });
  const d = await r.json().catch(function () { return {}; });
  if (!r.ok || !d.access_token) throw new Error("PayPal auth respondio " + r.status);
  cacheToken = { valor: d.access_token, vence: Date.now() + (Number(d.expires_in) || 3600) * 1000, modo: cred.modo };
  return cacheToken.valor;
}

async function ppFetch(cred, metodo, ruta, cuerpo) {
  const tk = await tokenPP(cred);
  const r = await fetch(cred.base + ruta, {
    method: metodo,
    headers: { "Authorization": "Bearer " + tk, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const d = await r.json().catch(function () { return {}; });
  return { ok: r.ok, status: r.status, data: d };
}

// Lee la orden y devuelve { completa, monto, capturaId } si hay una
// captura COMPLETED; si no, { completa:false, estado }.
function leerCaptura(orden) {
  const pu = (orden && orden.purchase_units && orden.purchase_units[0]) || {};
  const caps = (pu.payments && pu.payments.captures) || [];
  for (let i = 0; i < caps.length; i++) {
    if (caps[i].status === "COMPLETED") {
      return { completa: true, monto: Number(caps[i].amount && caps[i].amount.value), capturaId: caps[i].id, customId: caps[i].custom_id || pu.custom_id || null };
    }
  }
  return { completa: false, estado: (caps[0] && caps[0].status) || (orden && orden.status) || "SIN_CAPTURA", customId: pu.custom_id || null };
}

async function resolverSiCompleta(admin, cred, sol) {
  const o = await ppFetch(cred, "GET", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id));
  if (!o.ok) return { ok: false, error: "No se pudo consultar la orden en PayPal" };
  const cap = leerCaptura(o.data);
  if (!cap.completa) {
    await admin.from("solicitudes_planes").update({ pp_estado: String(cap.estado || "").toLowerCase() }).eq("id", sol.id);
    return { ok: false, estado: cap.estado };
  }
  const { data, error } = await admin.rpc("resolver_solicitud_plan_pp", {
    p_id: sol.id, p_orden_id: sol.pp_orden_id, p_monto_usd: cap.monto
  });
  if (error) return { ok: false, error: error.message };
  return data || { ok: true };
}

async function crearOrdenPlan(req, res, admin, cred) {
  const uid = await usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });

  try {
    const { data: cfgPp } = await admin.from("config_plataforma").select("valor").eq("clave", "paypal_planes_activo").maybeSingle();
    if (cfgPp && String(cfgPp.valor).trim() === "false") {
      return res.status(403).json({ error: "El pago automático con PayPal está desactivado en este momento." });
    }
  } catch (e) {}

  const cuerpo = cuerpoJSON(req);
  const plan = String(cuerpo.plan || "");
  if (!NOMBRES[plan]) return res.status(400).json({ error: "Plan invalido" });
  const codigoTxt = (cuerpo.codigo || "").trim();

  // Precios: ARS de lista (para monto/estadísticas) y USD (el cobro).
  let precio = PLANES_DEF[plan], precioUSD = 0;
  try {
    const { data: filas } = await admin.from("config_plataforma").select("clave, valor").in("clave", ["planes_config", "planes_precios", "planes_precios_usd"]);
    const mapa = {};
    (filas || []).forEach(function (f) { mapa[f.clave] = f.valor; });
    let guardada = null, viejos = null, usd = null;
    try { guardada = JSON.parse(mapa.planes_config || "null"); } catch (e) {}
    try { viejos = JSON.parse(mapa.planes_precios || "null"); } catch (e) {}
    try { usd = JSON.parse(mapa.planes_precios_usd || "null"); } catch (e) {}
    const g = (guardada && guardada[plan]) || {};
    if (typeof g.precio === "number") precio = g.precio;
    else if (viejos && typeof viejos[plan] === "number") precio = viejos[plan];
    if (usd && typeof usd[plan] === "number") precioUSD = usd[plan];
  } catch (e) {}
  if (!(precio > 0)) return res.status(400).json({ error: "El plan no tiene precio cargado" });
  if (!(precioUSD > 0)) return res.status(400).json({ error: "El plan no tiene precio en USD cargado" });

  // Un solo beneficio por pago (mismo criterio que Mercado Pago).
  let monto = precio, codPlat = null, referidoId = null;
  const { data: perfil } = await admin.from("perfiles").select("referido_afiliado_id").eq("id", uid).maybeSingle();
  if (perfil && perfil.referido_afiliado_id) referidoId = perfil.referido_afiliado_id;

  if (codigoTxt) {
    if (!process.env.SUPABASE_ANON_KEY) {
      return res.status(503).json({ error: "La validación de códigos no está configurada en el servidor." });
    }
    const { createClient } = require("@supabase/supabase-js");
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const comoUsuario = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: "Bearer " + token } }
    });
    const rv = await comoUsuario.rpc("validar_codigo_plan", { p_codigo: codigoTxt, p_plan: plan });
    const dv = (!rv.error && rv.data) || null;
    if (dv && dv.ok) {
      codPlat = { id: dv.codigo_id, txt: dv.codigo, pct: Number(dv.pct) || 0 };
      monto = Math.round(precio * (1 - codPlat.pct / 100));
    } else if (dv && dv.motivo && dv.motivo !== "no_existe") {
      return res.status(400).json({ error: dv.error || "Ese código no se pudo aplicar." });
    }
  }
  if (!codPlat && referidoId) {
    const { data: prev } = await admin.from("solicitudes_planes").select("id").eq("usuario_id", uid).eq("estado", "aprobado").limit(1);
    if (!prev || !prev.length) {
      const { data: prog } = await admin.from("programas_afiliados").select("descuento_pct").eq("scope", "plataforma").maybeSingle();
      const pct = prog ? (Number(prog.descuento_pct) || 0) : 0;
      if (pct > 0) monto = Math.round(precio * (1 - pct / 100));
    }
  }
  if (!(monto > 0)) return res.status(400).json({ error: "El monto a pagar no es válido" });
  const montoUSD = Math.round(precioUSD * (monto / precio) * 100) / 100;
  if (!(montoUSD > 0)) return res.status(400).json({ error: "El monto en USD no es válido" });

  await admin.from("solicitudes_planes").delete()
    .eq("usuario_id", uid).eq("origen", "paypal").eq("estado", "pendiente");

  const { data: sol, error: eSol } = await admin.from("solicitudes_planes").insert({
    usuario_id: uid, plan: plan, monto: monto, monto_usd: montoUSD, origen: "paypal",
    afiliado_id: referidoId,
    codigo_id: codPlat ? codPlat.id : null,
    codigo_pct: codPlat ? codPlat.pct : null,
    codigo_txt: codPlat ? codPlat.txt : null
  }).select("id").single();
  if (eSol || !sol) return res.status(500).json({ error: "No se pudo crear la solicitud" });

  let orden = null;
  try {
    const r = await ppFetch(cred, "POST", "/v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: sol.id,
        custom_id: sol.id,
        description: "Plan " + NOMBRES[plan] + " — Emprendika",
        amount: { currency_code: "USD", value: montoUSD.toFixed(2) }
      }],
      application_context: {
        brand_name: "Emprendika",
        landing_page: "LOGIN",
        user_action: "PAY_NOW",
        return_url: BASE + "/panel.html?pp=retorno&sol=" + sol.id + "#sitio",
        cancel_url: BASE + "/panel.html?pp=cancelado#sitio"
      }
    });
    if (!r.ok || !r.data.id) throw new Error("PayPal respondio " + r.status);
    orden = r.data;
  } catch (e) {
    await admin.from("solicitudes_planes").delete().eq("id", sol.id);
    return res.status(502).json({ error: "PayPal no respondió. Probá de nuevo en un momento." });
  }
  await admin.from("solicitudes_planes").update({ pp_orden_id: orden.id, pp_estado: "created" }).eq("id", sol.id);
  const link = (orden.links || []).find(function (l) { return l.rel === "approve" || l.rel === "payer-action"; });
  if (!link) return res.status(502).json({ error: "PayPal no devolvió el enlace de pago." });
  return res.status(200).json({ ok: true, approve_url: link.href, solicitud_id: sol.id, monto_usd: montoUSD, modo: cred.modo });
}

async function capturar(req, res, admin, cred) {
  const uid = await usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = cuerpoJSON(req);
  const solId = String(cuerpo.solicitud_id || "");
  if (!solId) return res.status(400).json({ error: "Falta la solicitud" });
  const { data: sol } = await admin.from("solicitudes_planes").select("*").eq("id", solId).maybeSingle();
  if (!sol || sol.usuario_id !== uid || sol.origen !== "paypal") return res.status(404).json({ error: "Solicitud no encontrada" });
  if (sol.estado === "aprobado") return res.status(200).json({ ok: true, ya: true });
  if (sol.estado !== "pendiente" || !sol.pp_orden_id) return res.status(400).json({ error: "La solicitud no está pendiente de pago" });
  try {
    await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id) + "/capture", {});
  } catch (e) {}
  const r = await resolverSiCompleta(admin, cred, sol);
  if (r && r.ok) return res.status(200).json({ ok: true });
  return res.status(200).json({ ok: false, estado: (r && r.estado) || null, error: (r && r.error) || "El pago todavía no figura acreditado." });
}

async function webhook(req, res, admin, cred) {
  const cuerpo = cuerpoJSON(req);
  const tipo = String(cuerpo.event_type || "");
  if (tipo !== "PAYMENT.CAPTURE.COMPLETED" && tipo !== "CHECKOUT.ORDER.APPROVED" && tipo !== "CHECKOUT.ORDER.COMPLETED") {
    return res.status(200).json({ ok: true, ignorado: true });
  }
  // Verificación de firma si el webhook está registrado en la app.
  const whId = cred.modo === "live" ? process.env.PAYPAL_WEBHOOK_ID : (process.env.PAYPAL_WEBHOOK_ID_SANDBOX || process.env.PAYPAL_WEBHOOK_ID);
  if (whId) {
    try {
      const v = await ppFetch(cred, "POST", "/v1/notifications/verify-webhook-signature", {
        auth_algo: req.headers["paypal-auth-algo"],
        cert_url: req.headers["paypal-cert-url"],
        transmission_id: req.headers["paypal-transmission-id"],
        transmission_sig: req.headers["paypal-transmission-sig"],
        transmission_time: req.headers["paypal-transmission-time"],
        webhook_id: whId,
        webhook_event: cuerpo
      });
      if (!v.ok || !v.data || v.data.verification_status !== "SUCCESS") {
        return res.status(401).json({ error: "Firma invalida" });
      }
    } catch (e) {
      return res.status(401).json({ error: "No se pudo verificar la firma" });
    }
  }
  const recurso = cuerpo.resource || {};
  let ordenId = null, solId = null;
  if (tipo === "PAYMENT.CAPTURE.COMPLETED") {
    ordenId = recurso.supplementary_data && recurso.supplementary_data.related_ids && recurso.supplementary_data.related_ids.order_id;
    solId = recurso.custom_id || null;
  } else {
    ordenId = recurso.id || null;
    const pu = (recurso.purchase_units && recurso.purchase_units[0]) || {};
    solId = pu.custom_id || null;
  }
  let sol = null;
  if (ordenId) {
    const { data } = await admin.from("solicitudes_planes").select("*").eq("pp_orden_id", ordenId).maybeSingle();
    sol = data || null;
  }
  if (!sol && solId) {
    const { data } = await admin.from("solicitudes_planes").select("*").eq("id", solId).maybeSingle();
    if (data && data.origen === "paypal") sol = data;
  }
  if (!sol || sol.estado !== "pendiente" || !sol.pp_orden_id) return res.status(200).json({ ok: true, sin_solicitud: true });
  // Si el aviso es de aprobación sin captura, intentamos capturar.
  if (tipo === "CHECKOUT.ORDER.APPROVED") {
    try { await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id) + "/capture", {}); } catch (e) {}
  }
  const r = await resolverSiCompleta(admin, cred, sol);
  return res.status(200).json({ ok: !!(r && r.ok) });
}

module.exports = async function (req, res) {
  const accion = String((req.query && req.query.a) || "");
  const cred = credenciales();
  if (!cred) return res.status(503).json({ error: "Los pagos con PayPal todavía no están configurados." });
  const admin = clienteAdmin();
  try {
    if (accion === "crear-orden-plan") {
      if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
      return await crearOrdenPlan(req, res, admin, cred);
    }
    if (accion === "capturar") {
      if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
      return await capturar(req, res, admin, cred);
    }
    if (accion === "webhook") {
      if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
      return await webhook(req, res, admin, cred);
    }
    return res.status(404).json({ error: "Accion invalida" });
  } catch (e) {
    return res.status(500).json({ error: "Error interno" });
  }
};

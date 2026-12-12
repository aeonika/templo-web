// TemploWeb · conexión OAuth de una tienda con Mercado Pago.
//
// POST { sitio_id, accion } con JWT. Acciones:
//  - "conectar": solo el dueño. Devuelve la URL de autorización de
//    MP: el dueño entra con SU cuenta, autoriza a Emprendika y MP
//    lo devuelve a /api/mp/callback con un código.
//  - "estado": dueño o editor activo. Solo dice si está conectado
//    y qué cuenta es; nunca devuelve tokens.
//  - "desconectar": solo el dueño. Borra los tokens del servidor y
//    apaga la marca pública: la tienda vuelve a cobrar solo con
//    sus medios manuales (comprobante / WhatsApp).
// Vive en un solo archivo por el límite de funciones del plan
// Hobby de Vercel (12 por deployment).
const crypto = require("crypto");
const lib = require("./_lib");

// ============================================================
// PayPal (Fase 3) — vive en este archivo por el tope de 12
// funciones del plan Hobby: Vercel cuenta CADA .js bajo api/
// (incluidos los _lib), así que no puede existir api/paypal.js.
// Se despacha con ?prov=paypal&a=<accion>:
//   crear-orden-plan (JWT) · capturar (JWT) · webhook (PayPal).
// Credenciales: las carga Cristian en Vercel. Sandbox por
// defecto (PAYPAL_CLIENT_ID_SANDBOX / PAYPAL_SECRET_SANDBOX);
// producción con PAYPAL_CLIENT_ID / PAYPAL_SECRET y
// PAYPAL_MODO=live. PayPal no procesa ARS: el cobro va en USD
// (config planes_precios_usd) y monto guarda el equivalente ARS.
const PP_NOMBRES = { basico: "Básico", premium: "Premium", pro: "Pro" };
const PP_PLANES_DEF = { basico: 8000, premium: 16000, pro: 40000 };

function ppCredenciales() {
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

let ppCacheToken = { valor: null, vence: 0, modo: null };
async function ppToken(cred) {
  if (ppCacheToken.valor && ppCacheToken.modo === cred.modo && ppCacheToken.vence > Date.now() + 60000) return ppCacheToken.valor;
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
  ppCacheToken = { valor: d.access_token, vence: Date.now() + (Number(d.expires_in) || 3600) * 1000, modo: cred.modo };
  return ppCacheToken.valor;
}

async function ppFetch(cred, metodo, ruta, cuerpo) {
  const tk = await ppToken(cred);
  const r = await fetch(cred.base + ruta, {
    method: metodo,
    headers: { "Authorization": "Bearer " + tk, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const d = await r.json().catch(function () { return {}; });
  return { ok: r.ok, status: r.status, data: d };
}

function ppLeerCaptura(orden) {
  const pu = (orden && orden.purchase_units && orden.purchase_units[0]) || {};
  const caps = (pu.payments && pu.payments.captures) || [];
  for (let i = 0; i < caps.length; i++) {
    if (caps[i].status === "COMPLETED") {
      return { completa: true, monto: Number(caps[i].amount && caps[i].amount.value), capturaId: caps[i].id };
    }
  }
  return { completa: false, estado: (caps[0] && caps[0].status) || (orden && orden.status) || "SIN_CAPTURA" };
}

async function ppResolverSiCompleta(admin, cred, sol) {
  const o = await ppFetch(cred, "GET", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id));
  if (!o.ok) return { ok: false, error: "No se pudo consultar la orden en PayPal" };
  const cap = ppLeerCaptura(o.data);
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

async function ppCrearOrdenPlan(req, res, admin, cred) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  try {
    const { data: cfgPp } = await admin.from("config_plataforma").select("valor").eq("clave", "paypal_planes_activo").maybeSingle();
    if (cfgPp && String(cfgPp.valor).trim() === "false") {
      return res.status(403).json({ error: "El pago automático con PayPal está desactivado en este momento." });
    }
  } catch (e) {}
  const cuerpo = lib.cuerpoJSON(req);
  const plan = String(cuerpo.plan || "");
  if (!/^[a-z0-9-]{2,40}$/.test(plan)) return res.status(400).json({ error: "Plan invalido" });
  const codigoTxt = (cuerpo.codigo || "").trim();
  const periodo = [1, 3, 6, 12].indexOf(Number(cuerpo.periodo)) >= 0 ? Number(cuerpo.periodo) : 1;

  let precio = PP_PLANES_DEF[plan], precioUSD = 0;
  let nombrePlanPp = PP_NOMBRES[plan] || plan;
  let planConocidoPp = !!PP_NOMBRES[plan];
  let mapaCfg = {};
  try {
    const { data: filas } = await admin.from("config_plataforma").select("clave, valor").in("clave", ["planes_config", "planes_precios", "planes_precios_usd", "planes_periodos"]);
    const mapa = {};
    (filas || []).forEach(function (f) { mapa[f.clave] = f.valor; });
    mapaCfg = mapa;
    let guardada = null, viejos = null, usd = null;
    try { guardada = JSON.parse(mapa.planes_config || "null"); } catch (e) {}
    try { viejos = JSON.parse(mapa.planes_precios || "null"); } catch (e) {}
    try { usd = JSON.parse(mapa.planes_precios_usd || "null"); } catch (e) {}
    if (guardada && guardada[plan]) { planConocidoPp = true; if (guardada[plan].nombre) nombrePlanPp = guardada[plan].nombre; }
    const g = (guardada && guardada[plan]) || {};
    if (typeof g.precio === "number") precio = g.precio;
    else if (viejos && typeof viejos[plan] === "number") precio = viejos[plan];
    if (usd && typeof usd[plan] === "number") precioUSD = usd[plan];
  } catch (e) {}
  if (!planConocidoPp) return res.status(400).json({ error: "Plan invalido" });
  if (!(precio > 0)) return res.status(400).json({ error: "El plan no tiene precio cargado" });
  if (periodo > 1) {
    let periodos = null;
    try { periodos = JSON.parse(mapaCfg.planes_periodos || "null"); } catch (e) {}
    const per = periodos && periodos[plan] && periodos[plan][String(periodo)];
    if (per && Number(per.ars) > 0) { precio = Number(per.ars); precioUSD = Number(per.usd) || 0; }
    else return res.status(400).json({ error: "Ese período no está disponible para este plan" });
  }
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
    usuario_id: uid, plan: plan, monto: monto, monto_usd: montoUSD, dias: periodo * 30, origen: "paypal",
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
        description: "Plan " + nombrePlanPp + (periodo > 1 ? " (" + periodo + " meses)" : "") + " — Emprendika",
        amount: { currency_code: "USD", value: montoUSD.toFixed(2) }
      }],
      application_context: {
        brand_name: "Emprendika",
        landing_page: "LOGIN",
        user_action: "PAY_NOW",
        return_url: lib.BASE + "/panel.html?pp=retorno&sol=" + sol.id + "#sitio",
        cancel_url: lib.BASE + "/panel.html?pp=cancelado#sitio"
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

async function ppCapturar(req, res, admin, cred) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const solId = String(cuerpo.solicitud_id || "");
  if (!solId) return res.status(400).json({ error: "Falta la solicitud" });
  const { data: sol } = await admin.from("solicitudes_planes").select("*").eq("id", solId).maybeSingle();
  if (!sol || sol.usuario_id !== uid || sol.origen !== "paypal") return res.status(404).json({ error: "Solicitud no encontrada" });
  if (sol.estado === "aprobado") return res.status(200).json({ ok: true, ya: true });
  if (sol.estado !== "pendiente" || !sol.pp_orden_id) return res.status(400).json({ error: "La solicitud no está pendiente de pago" });
  try {
    await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id) + "/capture", {});
  } catch (e) {}
  const r = await ppResolverSiCompleta(admin, cred, sol);
  if (r && r.ok) return res.status(200).json({ ok: true });
  return res.status(200).json({ ok: false, estado: (r && r.estado) || null, error: (r && r.error) || "El pago todavía no figura acreditado." });
}

async function ppWebhook(req, res, admin, cred) {
  const cuerpo = lib.cuerpoJSON(req);
  const tipo = String(cuerpo.event_type || "");
  if (tipo !== "PAYMENT.CAPTURE.COMPLETED" && tipo !== "CHECKOUT.ORDER.APPROVED" && tipo !== "CHECKOUT.ORDER.COMPLETED") {
    return res.status(200).json({ ok: true, ignorado: true });
  }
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
  if (!sol) {
    // Puede ser una venta de tienda (Fase 3b): se busca el
    // comprobante por la orden o por el custom_id.
    let comp = null;
    if (ordenId) {
      const { data } = await admin.from("comprobantes").select("*").eq("pp_orden_id", ordenId).maybeSingle();
      comp = data || null;
    }
    if (!comp && solId) {
      const { data } = await admin.from("comprobantes").select("*").eq("id", solId).maybeSingle();
      if (data && data.origen === "paypal") comp = data;
    }
    if (comp && comp.estado === "pendiente" && comp.pp_orden_id) {
      if (tipo === "CHECKOUT.ORDER.APPROVED") {
        try { await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(comp.pp_orden_id) + "/capture", {}); } catch (e) {}
      }
      const ri = await ppResolverItemSiCompleta(admin, cred, comp);
      return res.status(200).json({ ok: !!(ri && ri.ok) });
    }
    return res.status(200).json({ ok: true, sin_solicitud: true });
  }
  if (sol.estado !== "pendiente" || !sol.pp_orden_id) return res.status(200).json({ ok: true, sin_solicitud: true });
  if (tipo === "CHECKOUT.ORDER.APPROVED") {
    try { await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(sol.pp_orden_id) + "/capture", {}); } catch (e) {}
  }
  const r = await ppResolverSiCompleta(admin, cred, sol);
  return res.status(200).json({ ok: !!(r && r.ok) });
}

// ============================================================
// Fase 3b: PayPal para TIENDAS. La tienda conecta su cuenta
// (partner referrals; el retorno trae merchantIdInPayPal) o la
// vincula a mano con su ID de comerciante. Las ventas crean
// comprobantes origen 'paypal' que se aprueban solos; la orden
// se crea con las credenciales de la PLATAFORMA y payee = la
// tienda (la plata va directo a su PayPal, sin comisión).
// PayPal no procesa ARS: si la moneda del sitio no está
// soportada, el cobro sale en USD según la cotización cargada.
const PP_MONEDAS_SOPORTADAS = ["USD", "EUR", "GBP", "MXN", "CAD", "AUD", "BRL", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "ILS", "PHP", "THB", "SGD", "HKD", "NZD", "TWD"];

function ppMonedaCobro(cfg, montoNativo) {
  cfg = cfg || {};
  const nat = String(cfg.moneda || "ARS").toUpperCase();
  if (PP_MONEDAS_SOPORTADAS.indexOf(nat) >= 0) {
    return { moneda: nat, monto: Math.round(Number(montoNativo) * 100) / 100 };
  }
  const aceptadas = Array.isArray(cfg.monedas) && cfg.monedas.length ? cfg.monedas : [nat];
  const cot = cfg.cotizaciones ? Number(cfg.cotizaciones.USD) : 0;
  if (aceptadas.indexOf("USD") >= 0 && cot > 0) {
    return { moneda: "USD", monto: Math.round((Number(montoNativo) / cot) * 100) / 100 };
  }
  return null;
}

function ppPrecioVigente(p) {
  if (p.precio_oferta != null && Number(p.precio_oferta) > 0) {
    if (!p.oferta_hasta || new Date(p.oferta_hasta).getTime() >= Date.now()) {
      return Number(p.precio_oferta);
    }
  }
  return p.precio != null ? Number(p.precio) : 0;
}

function ppEsCobrable(p, cfg) {
  if (!p) return false;
  if (p.tipo === "servicio") return (p.turnos_modo || "pago") === "pago";
  if (p.pago_anticipado) return true;
  if (p.tipo === "fisico") return !!(cfg && cfg.pago_anticipado_fisicos);
  return true;
}

async function ppSitioYPermiso(admin, uid, sitioId, soloDueno) {
  const { data: sitio } = await admin.from("sitios").select("id, dueno_id").eq("id", sitioId).maybeSingle();
  if (!sitio) return { error: 404, msg: "Sitio inexistente" };
  const esDueno = sitio.dueno_id === uid;
  if (esDueno) return { sitio: sitio, esDueno: true };
  if (soloDueno) return { error: 403, msg: "Solo el dueño del sitio puede gestionar la cuenta de cobro." };
  const { data: ed } = await admin.from("sitio_editores").select("id")
    .eq("sitio_id", sitioId).eq("usuario_id", uid).eq("estado", "activo").maybeSingle();
  if (!ed) return { error: 403, msg: "Sin permiso sobre este sitio" };
  return { sitio: sitio, esDueno: false };
}

async function ppConectarTienda(req, res, admin, cred) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const perm = await ppSitioYPermiso(admin, uid, sitioId, true);
  if (perm.error) return res.status(perm.error).json({ error: perm.msg });
  const tracking = crypto.randomBytes(18).toString("hex");
  await admin.from("pp_referidos").delete().eq("sitio_id", sitioId);
  const { error: eRef } = await admin.from("pp_referidos").insert({ tracking_id: tracking, sitio_id: sitioId, usuario_id: uid });
  if (eRef) return res.status(500).json({ error: "No se pudo iniciar la conexión" });
  try {
    const r = await ppFetch(cred, "POST", "/v2/customer/partner-referrals", {
      tracking_id: tracking,
      operations: [{
        operation: "API_INTEGRATION",
        api_integration_preference: {
          rest_api_integration: {
            integration_method: "PAYPAL",
            integration_type: "THIRD_PARTY",
            third_party_details: { features: ["PAYMENT", "REFUND"] }
          }
        }
      }],
      products: ["EXPRESS_CHECKOUT"],
      legal_consents: [{ type: "SHARE_DATA_CONSENT", granted: true }],
      partner_config_override: {
        return_url: lib.BASE + "/panel.html?ppx=retorno&trk=" + tracking + "#sitio",
        return_url_description: "Volver a Emprendika"
      }
    });
    if (!r.ok) {
      try {
        await admin.from("mp_debug").insert({ datos: { paso: "pp_referral_error", estado_http: r.status, detalle: r.data } });
      } catch (e) {}
      const det = (r.data && r.data.details && r.data.details[0]) || {};
      throw new Error("PayPal respondio " + r.status + (det.issue ? ": " + det.issue : "") + (r.data && r.data.message ? " (" + r.data.message + ")" : ""));
    }
    const link = (r.data.links || []).find(function (l) { return l.rel === "action_url"; });
    if (!link) throw new Error("PayPal no devolvió el enlace de conexión");
    return res.status(200).json({ ok: true, url: link.href });
  } catch (e) {
    await admin.from("pp_referidos").delete().eq("tracking_id", tracking);
    return res.status(502).json({ error: "PayPal no pudo iniciar la conexión (" + e.message + "). Podés vincular tu cuenta con tu ID de comerciante." });
  }
}

async function ppConfirmarConexion(req, res, admin) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const merchantId = String(cuerpo.merchant_id || "").trim();
  if (!/^[A-Za-z0-9]{8,32}$/.test(merchantId)) {
    return res.status(400).json({ error: "El ID de comerciante no tiene un formato válido." });
  }
  let sitioId = String(cuerpo.sitio_id || "");
  const tracking = String(cuerpo.tracking_id || "");
  if (tracking) {
    const { data: ref } = await admin.from("pp_referidos").select("*").eq("tracking_id", tracking).maybeSingle();
    if (!ref || ref.usuario_id !== uid) return res.status(404).json({ error: "La conexión no se encontró o ya venció." });
    sitioId = ref.sitio_id;
  }
  if (!sitioId) return res.status(400).json({ error: "Falta el sitio" });
  const perm = await ppSitioYPermiso(admin, uid, sitioId, true);
  if (perm.error) return res.status(perm.error).json({ error: perm.msg });
  const { error } = await admin.from("pp_conexiones")
    .upsert({ sitio_id: sitioId, merchant_id: merchantId, actualizado: new Date().toISOString() }, { onConflict: "sitio_id" });
  if (error) return res.status(500).json({ error: "No se pudo guardar la conexión" });
  await admin.from("sitios").update({ pp_conectado: true }).eq("id", sitioId);
  await admin.from("pp_referidos").delete().eq("sitio_id", sitioId);
  return res.status(200).json({ ok: true });
}

async function ppEstadoConexion(req, res, admin) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const perm = await ppSitioYPermiso(admin, uid, sitioId, false);
  if (perm.error) return res.status(perm.error).json({ error: perm.msg });
  const { data: con } = await admin.from("pp_conexiones").select("merchant_id").eq("sitio_id", sitioId).maybeSingle();
  return res.status(200).json({ ok: true, conectado: !!con, merchant_id: con ? con.merchant_id : null, es_dueno: perm.esDueno });
}

async function ppDesconectarTienda(req, res, admin) {
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const perm = await ppSitioYPermiso(admin, uid, sitioId, true);
  if (perm.error) return res.status(perm.error).json({ error: perm.msg });
  await admin.from("pp_conexiones").delete().eq("sitio_id", sitioId);
  await admin.from("sitios").update({ pp_conectado: false }).eq("id", sitioId);
  return res.status(200).json({ ok: true });
}

async function ppResolverItemSiCompleta(admin, cred, comp) {
  const o = await ppFetch(cred, "GET", "/v2/checkout/orders/" + encodeURIComponent(comp.pp_orden_id));
  if (!o.ok) return { ok: false, error: "No se pudo consultar la orden en PayPal" };
  const cap = ppLeerCaptura(o.data);
  if (!cap.completa) {
    await admin.from("comprobantes").update({ pp_estado: String(cap.estado || "").toLowerCase() }).eq("id", comp.id);
    return { ok: false, estado: cap.estado };
  }
  const { data, error } = await admin.rpc("resolver_comprobante_pp", {
    p_id: comp.id, p_orden_id: comp.pp_orden_id, p_monto: cap.monto
  });
  if (error) return { ok: false, error: error.message };
  return data || { ok: true };
}

async function ppCrearPagoItem(req, res, admin, cred) {
  const uid = await lib.usuarioDesdeJWT(req);
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const tipo = String(cuerpo.tipo || "");
  const itemId = String(cuerpo.item_id || "");
  const turnoId = cuerpo.turno_id ? String(cuerpo.turno_id) : null;
  const whatsapp = (cuerpo.whatsapp || "").toString().trim();
  const contactoNombre = (cuerpo.nombre || "").toString().trim().slice(0, 80);
  const contactoEmail = (cuerpo.email || "").toString().trim().toLowerCase().slice(0, 160);
  if (!uid && !(turnoId && contactoNombre && (whatsapp.replace(/\D/g, "").length >= 8 || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactoEmail)))) {
    return res.status(401).json({ error: "Sin sesion" });
  }
  const codigoTxt = (cuerpo.codigo || "").toString().trim();
  if (["producto", "curso", "documento"].indexOf(tipo) < 0 || !itemId) {
    return res.status(400).json({ error: "Pedido invalido" });
  }
  const { data: sitio } = await admin.from("sitios")
    .select("id, nombre, slug, dueno_id, config, pp_conectado")
    .eq("id", sitioId).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio inexistente" });
  if (sitio.dueno_id === uid) return res.status(400).json({ error: "Es tu propia tienda" });
  if (!sitio.pp_conectado) {
    return res.status(400).json({ error: "Esta tienda todavía no acepta PayPal." });
  }
  const { data: con } = await admin.from("pp_conexiones").select("merchant_id").eq("sitio_id", sitioId).maybeSingle();
  if (!con || !con.merchant_id) {
    return res.status(400).json({ error: "Esta tienda todavía no acepta PayPal." });
  }

  const cfg = sitio.config || {};
  let precio = 0, titulo = "", itemSlug = itemId, columna = null, precioUsdItem = 0;
  if (tipo === "producto") {
    const { data: p } = await admin.from("productos").select("*")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!p) return res.status(404).json({ error: "Producto inexistente" });
    if (!ppEsCobrable(p, cfg)) {
      return res.status(400).json({ error: "Este ítem no se paga por anticipado." });
    }
    if (p.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    if (p.pp_activo === false) {
      return res.status(400).json({ error: "Este ítem no acepta PayPal." });
    }
    precioUsdItem = Number(p.precio_usd) || 0;
    
    if (turnoId) {
      if (p.tipo !== "servicio") return res.status(400).json({ error: "Este ítem no usa turnos" });
      const { data: t } = await admin.from("turnos").select("id, estado")
        .eq("id", turnoId).eq("producto_id", itemId).maybeSingle();
      if (!t) return res.status(404).json({ error: "Turno inexistente" });
      if (t.estado !== "disponible") {
        return res.status(400).json({ error: "Ese turno ya no está disponible. Elegí otro." });
      }
      if (whatsapp.replace(/\D/g, "").length < 8 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactoEmail)) {
        return res.status(400).json({ error: "Dejá tu WhatsApp o tu correo para que te confirmen el turno." });
      }
    }
    precio = ppPrecioVigente(p);
    titulo = p.nombre || "Producto";
    itemSlug = p.slug || p.id;
    columna = "producto_id";
  } else if (tipo === "curso") {
    const { data: c } = await admin.from("cursos").select("id, titulo, precio, slug, pago_auto, precio_usd")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!c) return res.status(404).json({ error: "Curso inexistente" });
    if (c.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    
    precio = c.precio != null ? Number(c.precio) : 0;
    precioUsdItem = Number(c.precio_usd) || 0;
    titulo = c.titulo || "Curso";
    itemSlug = c.slug || c.id;
    columna = "curso_id";
  } else {
    const { data: d } = await admin.from("documentos").select("id, titulo, precio, slug, pago_auto, precio_usd")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!d) return res.status(404).json({ error: "Documento inexistente" });
    if (d.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    
    precio = d.precio != null ? Number(d.precio) : 0;
    precioUsdItem = Number(d.precio_usd) || 0;
    titulo = d.titulo || "Documento";
    itemSlug = d.slug || d.id;
    columna = "documento_id";
  }
  if (!(precio > 0)) return res.status(400).json({ error: "Este ítem no tiene precio de pago anticipado" });

  // Un solo beneficio: el descuento de afiliado de ESTA tienda.
  let monto = precio, afiliadoId = null, afiliadoDescuento = null;
  if (codigoTxt) {
    const { data: prog } = await admin.from("programas_afiliados")
      .select("id, descuento_pct").eq("sitio_id", sitioId).eq("activo", true).maybeSingle();
    let af = null;
    if (prog) {
      const r = await admin.from("afiliados").select("id, usuario_id")
        .eq("programa_id", prog.id).eq("codigo", codigoTxt).eq("estado", "aprobado").maybeSingle();
      af = r.data;
    }
    if (!af) return res.status(400).json({ error: "Ese código de afiliado no es válido para esta tienda." });
    if (af.usuario_id && af.usuario_id === uid) {
      return res.status(400).json({ error: "No podés usar tu propio código de afiliado." });
    }
    const pct = prog ? (Number(prog.descuento_pct) || 0) : 0;
    if (pct > 0) {
      monto = Math.round(precio * (1 - pct / 100));
      afiliadoDescuento = precio - monto;
    }
    afiliadoId = af.id;
  }
  if (!(monto > 0)) return res.status(400).json({ error: "El monto a pagar no es válido" });

  let cobro = ppMonedaCobro(cfg, monto);
  if (precioUsdItem > 0 && PP_MONEDAS_SOPORTADAS.indexOf(String(cfg.moneda || "ARS").toUpperCase()) < 0) {
    // Precio internacional cargado a mano por el dueño: ese es el
    // cobro EXACTO en dólares (con el mismo descuento de afiliado,
    // si lo hay), sin pasar por la cotización de la tienda.
    const ratioUsd = precio > 0 ? monto / precio : 1;
    cobro = { moneda: "USD", monto: Math.round(precioUsdItem * ratioUsd * 100) / 100 };
  }
  if (!cobro || !(cobro.monto > 0)) {
    return res.status(400).json({ error: "Esta tienda todavía no puede cobrar con PayPal: su moneda no es compatible y no tiene cotización en dólares cargada." });
  }

  if (uid) {
    await admin.from("comprobantes").delete()
      .eq("alumno_id", uid).eq("origen", "paypal").eq("estado", "pendiente")
      .eq(columna, itemId);
  }

  const fila = {
    sitio_id: sitioId, alumno_id: uid, archivo_url: null,
    nota: turnoId ? "Turno — pago con PayPal" : "Pago con PayPal",
    estado: "pendiente", monto: monto, origen: "paypal",
    monto_moneda: cobro.monto, moneda_cobro: cobro.moneda,
    afiliado_id: afiliadoId, afiliado_descuento: afiliadoDescuento
  };
  fila[columna] = itemId;
  if (turnoId) { fila.turno_id = turnoId; fila.whatsapp = whatsapp || null; fila.contacto_nombre = contactoNombre || null; fila.contacto_email = contactoEmail || null; }
  const { data: comp, error: eComp } = await admin.from("comprobantes")
    .insert(fila).select("id").single();
  if (eComp || !comp) return res.status(500).json({ error: "No se pudo crear la orden de pago" });

  const ruta = tipo + "/" + sitio.slug + "/" + itemSlug;
  let orden = null;
  try {
    const r = await ppFetch(cred, "POST", "/v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: comp.id,
        custom_id: comp.id,
        description: (titulo + " — " + (sitio.nombre || "Tienda")).slice(0, 127),
        amount: { currency_code: cobro.moneda, value: cobro.monto.toFixed(2) },
        payee: { merchant_id: con.merchant_id }
      }],
      application_context: {
        brand_name: "Emprendika",
        landing_page: "LOGIN",
        user_action: "PAY_NOW",
        return_url: lib.BASE + "/" + ruta + "?pp=retorno&comp=" + comp.id,
        cancel_url: lib.BASE + "/" + ruta + "?pp=cancelado"
      }
    });
    if (!r.ok || !r.data.id) throw new Error("PayPal respondio " + r.status + (r.data && r.data.message ? ": " + r.data.message : ""));
    orden = r.data;
  } catch (e) {
    await admin.from("comprobantes").delete().eq("id", comp.id);
    return res.status(502).json({ error: "PayPal no respondió. Probá de nuevo en un momento." });
  }
  await admin.from("comprobantes").update({ pp_orden_id: orden.id, pp_estado: "created" }).eq("id", comp.id);
  const link = (orden.links || []).find(function (l) { return l.rel === "approve" || l.rel === "payer-action"; });
  if (!link) return res.status(502).json({ error: "PayPal no devolvió el enlace de pago." });
  return res.status(200).json({ ok: true, approve_url: link.href, comprobante_id: comp.id, monto_moneda: cobro.monto, moneda: cobro.moneda, modo: cred.modo });
}

async function ppCapturarItem(req, res, admin, cred) {
  const uid = await lib.usuarioDesdeJWT(req);
  const cuerpo = lib.cuerpoJSON(req);
  const compId = String(cuerpo.comprobante_id || "");
  if (!compId) return res.status(400).json({ error: "Falta el comprobante" });
  const { data: comp } = await admin.from("comprobantes").select("*").eq("id", compId).maybeSingle();
  if (!comp || (comp.alumno_id && comp.alumno_id !== uid) || comp.origen !== "paypal") return res.status(404).json({ error: "Comprobante no encontrado" });
  if (comp.estado === "aprobado") return res.status(200).json({ ok: true, ya: true });
  if (comp.estado !== "pendiente" || !comp.pp_orden_id) return res.status(400).json({ error: "El comprobante no está pendiente de pago" });
  try {
    await ppFetch(cred, "POST", "/v2/checkout/orders/" + encodeURIComponent(comp.pp_orden_id) + "/capture", {});
  } catch (e) {}
  const r = await ppResolverItemSiCompleta(admin, cred, comp);
  if (r && r.ok) return res.status(200).json({ ok: true });
  return res.status(200).json({ ok: false, estado: (r && r.estado) || null, error: (r && r.error) || "El pago todavía no figura acreditado." });
}

async function manejarPayPal(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const accion = String((req.query && req.query.a) || "");
  const cred = ppCredenciales();
  if (!cred) return res.status(503).json({ error: "Los pagos con PayPal todavía no están configurados." });
  const admin = lib.clienteAdmin();
  try {
    if (accion === "crear-orden-plan") return await ppCrearOrdenPlan(req, res, admin, cred);
    if (accion === "capturar") return await ppCapturar(req, res, admin, cred);
    if (accion === "webhook") return await ppWebhook(req, res, admin, cred);
    if (accion === "conectar-tienda") return await ppConectarTienda(req, res, admin, cred);
    if (accion === "confirmar-conexion") return await ppConfirmarConexion(req, res, admin);
    if (accion === "estado-conexion") return await ppEstadoConexion(req, res, admin);
    if (accion === "desconectar-tienda") return await ppDesconectarTienda(req, res, admin);
    if (accion === "crear-pago-item") return await ppCrearPagoItem(req, res, admin, cred);
    if (accion === "capturar-item") return await ppCapturarItem(req, res, admin, cred);
    return res.status(404).json({ error: "Accion invalida" });
  } catch (e) {
    return res.status(500).json({ error: "Error interno" });
  }
}

module.exports = async function (req, res) {
  if (req.query && String(req.query.prov || "") === "paypal") return manejarPayPal(req, res);
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const accion = String(cuerpo.accion || "estado");
  const admin = lib.clienteAdmin();
  const { data: sitio } = await admin.from("sitios").select("id, dueno_id").eq("id", sitioId).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio inexistente" });
  const esDueno = sitio.dueno_id === uid;

  if (accion === "estado") {
    let permiso = esDueno;
    if (!permiso) {
      const { data: ed } = await admin.from("sitio_editores").select("id")
        .eq("sitio_id", sitioId).eq("usuario_id", uid).eq("estado", "activo").maybeSingle();
      permiso = !!ed;
    }
    if (!permiso) return res.status(403).json({ error: "Sin permiso sobre este sitio" });
    const con = await lib.conexionDeSitio(admin, sitioId);
    return res.status(200).json({
      ok: true, conectado: !!con,
      mp_user_id: con ? con.mp_user_id : null,
      expira: con ? con.expira : null,
      es_dueno: esDueno
    });
  }

  if (!esDueno) {
    return res.status(403).json({ error: "Solo el dueño del sitio puede gestionar la cuenta de cobro." });
  }

  if (accion === "conectar") {
    if (!process.env.MP_CLIENT_SECRET) {
      return res.status(503).json({ error: "La conexión con Mercado Pago todavía no está configurada en el servidor." });
    }
    const state = crypto.randomBytes(24).toString("hex");
    await admin.from("mp_oauth_states").delete().eq("usuario_id", uid);
    const { error } = await admin.from("mp_oauth_states")
      .insert({ state: state, usuario_id: uid, sitio_id: sitioId });
    if (error) return res.status(500).json({ error: "No se pudo iniciar la conexión" });
    const url = "https://auth.mercadopago.com/authorization?client_id=" + lib.CLIENT_ID +
      "&response_type=code&platform_id=mp" +
      "&scope=" + encodeURIComponent("offline_access read write") +
      "&state=" + state +
      "&redirect_uri=" + encodeURIComponent(lib.REDIRECT_URI);
    return res.status(200).json({ ok: true, url: url });
  }

  if (accion === "desconectar") {
    await admin.from("mp_conexiones").delete().eq("sitio_id", sitioId);
    await admin.from("sitios").update({ mp_conectado: false }).eq("id", sitioId);
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "Accion invalida" });
};

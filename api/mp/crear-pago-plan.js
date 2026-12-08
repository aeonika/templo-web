// TemploWeb · pago automático de planes con Mercado Pago (Checkout Pro).
//
// POST { plan, codigo? } con el JWT de Supabase del cliente.
// El servidor calcula el precio REAL (config de planes + un solo
// beneficio: código de descuento de la plataforma o descuento de
// afiliado), crea la solicitud en estado pendiente con origen
// 'mercadopago' y la preferencia de Checkout Pro. El cliente paga
// en la página de MP y la activación llega por el webhook
// (api/mp/webhook): la pantalla de éxito no prueba nada.
const { createClient } = require("@supabase/supabase-js");

const BASE = process.env.APP_BASE_URL || "https://emprendika.vercel.app";
const PLANES_DEF = { basico: 8000, premium: 16000, pro: 40000 };
const NOMBRES = { basico: "Básico", premium: "Premium", pro: "Pro" };

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const tokenMP = process.env.MP_ACCESS_TOKEN;
  if (!tokenMP) return res.status(503).json({ error: "Los pagos con Mercado Pago todavía no están configurados." });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Sin sesion" });

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
  const { data: ud, error: eUser } = await admin.auth.getUser(token);
  if (eUser || !ud.user) return res.status(401).json({ error: "Sesion invalida" });
  const uid = ud.user.id;

  // Interruptor del admin (config_plataforma mp_planes_activo):
  // apagado, el botón no aparece en el panel y acá se rechaza igual.
  try {
    const { data: cfgMp } = await admin.from("config_plataforma").select("valor").eq("clave", "mp_planes_activo").maybeSingle();
    if (cfgMp && String(cfgMp.valor).trim() === "false") {
      return res.status(403).json({ error: "El pago automático con Mercado Pago está desactivado en este momento." });
    }
  } catch (e) {}

  const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const plan = String(cuerpo.plan || "");
  if (!/^[a-z0-9-]{2,40}$/.test(plan)) return res.status(400).json({ error: "Plan invalido" });
  const codigoTxt = (cuerpo.codigo || "").trim();
  const periodo = [1, 3, 6, 12].indexOf(Number(cuerpo.periodo)) >= 0 ? Number(cuerpo.periodo) : 1;

  // Precio de lista: misma lógica que TW.cargarPlanes del frontend.
  // Un plan es válido si es uno de los base o existe en planes_config
  // (planes personalizados creados desde el admin).
  let precio = PLANES_DEF[plan];
  let nombrePlan = NOMBRES[plan] || plan;
  let planConocido = !!NOMBRES[plan];
  let mapaCfg = {};
  try {
    const { data: filas } = await admin.from("config_plataforma").select("clave, valor").in("clave", ["planes_config", "planes_precios", "planes_periodos"]);
    const mapa = {};
    (filas || []).forEach(function (f) { mapa[f.clave] = f.valor; });
    mapaCfg = mapa;
    let guardada = null, viejos = null;
    try { guardada = JSON.parse(mapa.planes_config || "null"); } catch (e) {}
    try { viejos = JSON.parse(mapa.planes_precios || "null"); } catch (e) {}
    if (guardada && guardada[plan]) { planConocido = true; if (guardada[plan].nombre) nombrePlan = guardada[plan].nombre; }
    const g = (guardada && guardada[plan]) || {};
    if (typeof g.precio === "number") precio = g.precio;
    else if (viejos && typeof viejos[plan] === "number") precio = viejos[plan];
  } catch (e) {}
  if (!planConocido) return res.status(400).json({ error: "Plan invalido" });
  if (!(precio > 0)) return res.status(400).json({ error: "El plan no tiene precio cargado" });
  if (periodo > 1) {
    let periodos = null;
    try { periodos = JSON.parse(mapaCfg.planes_periodos || "null"); } catch (e) {}
    const per = periodos && periodos[plan] && periodos[plan][String(periodo)];
    if (per && Number(per.ars) > 0) precio = Number(per.ars);
    else return res.status(400).json({ error: "Ese período no está disponible para este plan" });
  }

  // Un solo beneficio por pago: código de plataforma o afiliado.
  let monto = precio, codPlat = null, referidoId = null;
  const { data: perfil } = await admin.from("perfiles").select("referido_afiliado_id").eq("id", uid).maybeSingle();
  if (perfil && perfil.referido_afiliado_id) referidoId = perfil.referido_afiliado_id;

  if (codigoTxt) {
    if (!process.env.SUPABASE_ANON_KEY) {
      return res.status(503).json({ error: "La validación de códigos no está configurada en el servidor." });
    }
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
    // motivo 'no_existe': puede ser código de afiliado; si el cliente
    // ya quedó referido en la ventana, el descuento sale de referidoId.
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

  // Limpieza: solicitudes MP anteriores del mismo usuario sin pagar.
  await admin.from("solicitudes_planes").delete()
    .eq("usuario_id", uid).eq("origen", "mercadopago").eq("estado", "pendiente");

  const { data: sol, error: eSol } = await admin.from("solicitudes_planes").insert({
    usuario_id: uid, plan: plan, monto: monto, dias: periodo * 30, origen: "mercadopago",
    afiliado_id: referidoId,
    codigo_id: codPlat ? codPlat.id : null,
    codigo_pct: codPlat ? codPlat.pct : null,
    codigo_txt: codPlat ? codPlat.txt : null
  }).select("id").single();
  if (eSol || !sol) return res.status(500).json({ error: "No se pudo crear la solicitud" });

  const esPrueba = tokenMP.indexOf("TEST-") === 0;
  let pref = null;
  try {
    const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { "Authorization": "Bearer " + tokenMP, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{
          id: plan,
          title: "Plan " + nombrePlan + (periodo > 1 ? " (" + periodo + " meses)" : "") + " — Emprendika",
          quantity: 1, currency_id: "ARS", unit_price: monto
        }],
        external_reference: sol.id,
        metadata: { solicitud_id: sol.id, usuario_id: uid },
        notification_url: BASE + "/api/mp/webhook",
        back_urls: {
          success: BASE + "/panel.html?mp=success#sitio",
          pending: BASE + "/panel.html?mp=pending#sitio",
          failure: BASE + "/panel.html?mp=failure#sitio"
        },
        auto_return: "approved",
        statement_descriptor: "EMPRENDIKA"
      })
    });
    pref = await r.json();
    if (!r.ok || !pref.id) throw new Error("MP respondio " + r.status);
  } catch (e) {
    await admin.from("solicitudes_planes").delete().eq("id", sol.id);
    return res.status(502).json({ error: "Mercado Pago no respondió. Probá de nuevo en un momento." });
  }
  await admin.from("solicitudes_planes").update({ mp_preferencia_id: pref.id }).eq("id", sol.id);
  // Siempre init_point (dominio principal): con credenciales de
  // prueba MP abre ahí el checkout en modo Test, que es el que
  // funcionó en esta misma Fase 1. El sandbox_init_point
  // (subdominio sandbox) está roto para usuarios de prueba.
  const url = pref.init_point;
  return res.status(200).json({ ok: true, init_point: url, solicitud_id: sol.id, monto: monto });
};

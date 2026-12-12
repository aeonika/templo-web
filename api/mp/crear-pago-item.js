// TemploWeb · pago automático de un ítem de una tienda con el
// Mercado Pago DE ESA TIENDA (Checkout Pro, Fase 2).
//
// POST { sitio_id, tipo, item_id, turno_id?, whatsapp?, codigo? }
// con el JWT del comprador. El servidor calcula el precio real del
// ítem (con el descuento de afiliado si el código es válido, un
// solo beneficio), crea el comprobante pendiente con origen
// 'mercadopago' y la preferencia con el token del vendedor. La
// plata cae directo en la cuenta de la tienda (comisión de
// plataforma = 0). La activación llega por el webhook.
const lib = require("./_lib");

function precioVigente(p) {
  if (p.precio_oferta != null && Number(p.precio_oferta) > 0) {
    if (!p.oferta_hasta || new Date(p.oferta_hasta).getTime() >= Date.now()) {
      return Number(p.precio_oferta);
    }
  }
  return p.precio != null ? Number(p.precio) : 0;
}

// Misma regla que TW.cobrable del frontend.
function esCobrable(p, cfg) {
  if (!p) return false;
  if (p.tipo === "servicio") return (p.turnos_modo || "pago") === "pago";
  if (p.pago_anticipado) return true;
  if (p.tipo === "fisico") return !!(cfg && cfg.pago_anticipado_fisicos);
  return true;
}

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const uid = await lib.usuarioDesdeJWT(req);
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const tipo = String(cuerpo.tipo || "");
  const itemId = String(cuerpo.item_id || "");
  const turnoId = cuerpo.turno_id ? String(cuerpo.turno_id) : null;
  const whatsapp = (cuerpo.whatsapp || "").toString().trim();
  const contactoNombre = (cuerpo.nombre || "").toString().trim().slice(0, 80);
  const contactoEmail = (cuerpo.email || "").toString().trim().toLowerCase().slice(0, 160);
  // Invitado: solo para reservar turno, con nombre y WhatsApp o correo.
  if (!uid && !(turnoId && contactoNombre && (whatsapp.replace(/\D/g, "").length >= 8 || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactoEmail)))) {
    return res.status(401).json({ error: "Sin sesion" });
  }
  const codigoTxt = (cuerpo.codigo || "").toString().trim();
  if (["producto", "curso", "documento"].indexOf(tipo) < 0 || !itemId) {
    return res.status(400).json({ error: "Pedido invalido" });
  }

  const admin = lib.clienteAdmin();
  const { data: sitio } = await admin.from("sitios")
    .select("id, nombre, slug, dueno_id, config, mp_conectado")
    .eq("id", sitioId).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio inexistente" });
  if (sitio.dueno_id === uid) return res.status(400).json({ error: "Es tu propia tienda" });
  if (!sitio.mp_conectado) {
    return res.status(400).json({ error: "Esta tienda todavía no acepta Mercado Pago." });
  }
  let con = await lib.conexionDeSitio(admin, sitioId);
  if (!con) return res.status(400).json({ error: "Esta tienda todavía no acepta Mercado Pago." });
  con = await lib.tokenVigente(admin, con);

  const cfg = sitio.config || {};
  let precio = 0, titulo = "", itemSlug = itemId, columna = null;
  if (tipo === "producto") {
    const { data: p } = await admin.from("productos").select("*")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!p) return res.status(404).json({ error: "Producto inexistente" });
    if (!esCobrable(p, cfg)) {
      return res.status(400).json({ error: "Este ítem no se paga por anticipado." });
    }
    if (p.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    if (p.mp_activo === false) {
      return res.status(400).json({ error: "Este ítem no acepta Mercado Pago." });
    }
    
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
    precio = precioVigente(p);
    titulo = p.nombre || "Producto";
    itemSlug = p.slug || p.id;
    columna = "producto_id";
  } else if (tipo === "curso") {
    const { data: c } = await admin.from("cursos").select("id, titulo, precio, slug, pago_auto")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!c) return res.status(404).json({ error: "Curso inexistente" });
    if (c.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    
    precio = c.precio != null ? Number(c.precio) : 0;
    titulo = c.titulo || "Curso";
    itemSlug = c.slug || c.id;
    columna = "curso_id";
  } else {
    const { data: d } = await admin.from("documentos").select("id, titulo, precio, slug, pago_auto")
      .eq("id", itemId).eq("sitio_id", sitioId).maybeSingle();
    if (!d) return res.status(404).json({ error: "Documento inexistente" });
    if (d.pago_auto === false) {
      return res.status(400).json({ error: "Este ítem no acepta pago automático: pagalo con los métodos de la tienda." });
    }
    
    precio = d.precio != null ? Number(d.precio) : 0;
    titulo = d.titulo || "Documento";
    itemSlug = d.slug || d.id;
    columna = "documento_id";
  }
  if (!(precio > 0)) return res.status(400).json({ error: "Este ítem no tiene precio de pago anticipado" });

  // Un solo beneficio: el descuento de afiliado de ESTA tienda, si
  // el código que trae el comprador es de un afiliado aprobado.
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

  // Limpieza: intentos MP anteriores del mismo comprador e ítem.
  if (uid) {
    await admin.from("comprobantes").delete()
      .eq("alumno_id", uid).eq("origen", "mercadopago").eq("estado", "pendiente")
      .eq(columna, itemId);
  }

  const fila = {
    sitio_id: sitioId, alumno_id: uid, archivo_url: null,
    nota: turnoId ? "Turno — pago con Mercado Pago" : "Pago con Mercado Pago",
    estado: "pendiente", monto: monto, origen: "mercadopago",
    afiliado_id: afiliadoId, afiliado_descuento: afiliadoDescuento
  };
  fila[columna] = itemId;
  if (turnoId) { fila.turno_id = turnoId; fila.whatsapp = whatsapp || null; fila.contacto_nombre = contactoNombre || null; fila.contacto_email = contactoEmail || null; }
  const { data: comp, error: eComp } = await admin.from("comprobantes")
    .insert(fila).select("id").single();
  if (eComp || !comp) return res.status(500).json({ error: "No se pudo crear la orden de pago" });

  const moneda = (cfg.moneda || "ARS").toString().toUpperCase();
  const ruta = tipo + "/" + sitio.slug + "/" + itemSlug;
  let pref = null;
  try {
    const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { "Authorization": "Bearer " + con.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{
          id: itemId,
          title: (titulo + " — " + (sitio.nombre || "Tienda")).slice(0, 250),
          quantity: 1, currency_id: moneda, unit_price: monto
        }],
        external_reference: comp.id,
        metadata: { tipo: "item", comprobante_id: comp.id, sitio_id: sitioId },
        notification_url: lib.BASE + "/api/mp/webhook",
        back_urls: {
          success: lib.BASE + "/" + ruta + "?mp=success",
          pending: lib.BASE + "/" + ruta + "?mp=pending",
          failure: lib.BASE + "/" + ruta + "?mp=failure"
        },
        auto_return: "approved",
        statement_descriptor: "EMPRENDIKA"
      })
    });
    pref = await r.json();
    if (!r.ok || !pref.id) throw new Error("MP respondio " + r.status);
  } catch (e) {
    await admin.from("comprobantes").delete().eq("id", comp.id);
    return res.status(502).json({ error: "Mercado Pago no respondió. Probá de nuevo en un momento." });
  }
  await admin.from("comprobantes").update({ mp_preferencia_id: pref.id }).eq("id", comp.id);
  // Diagnóstico: se registran SOLO los dominios que MP devolvió
  // para esta preferencia (ningún dato sensible) — así se sabe si
  // el checkout va al sandbox porque MP lo manda o por otra causa.
  try {
    const host = function (u) { try { return new URL(u).host; } catch (e) { return null; } };
    await admin.from("mp_debug").insert({ datos: {
      paso: "preferencia",
      init_point_host: host(pref.init_point),
      sandbox_init_point_host: host(pref.sandbox_init_point),
      collector_id: pref.collector_id || null
    } });
  } catch (e) {}
  // Siempre init_point (dominio principal): con credenciales de
  // prueba MP abre ahí el checkout en modo Test, que es el que
  // funcionó en la Fase 1. El sandbox_init_point (subdominio
  // sandbox) está roto: no deja iniciar sesión a los usuarios de
  // prueba y corta el pago.
  const url = pref.init_point;
  return res.status(200).json({ ok: true, init_point: url, comprobante_id: comp.id, monto: monto });
};

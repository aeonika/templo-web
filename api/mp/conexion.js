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

module.exports = async function (req, res) {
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

// TemploWeb · inicio de la conexión de una tienda con Mercado Pago.
//
// POST { sitio_id } con el JWT del DUEÑO (conectar la cuenta de
// cobro es del dueño, no de un editor). Devuelve la URL de
// autorización de MP: el dueño entra con SU cuenta de MP, autoriza
// a Emprendika y MP lo devuelve a /api/mp/callback con un código.
const crypto = require("crypto");
const lib = require("./_lib");

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  if (!process.env.MP_CLIENT_SECRET) {
    return res.status(503).json({ error: "La conexión con Mercado Pago todavía no está configurada en el servidor." });
  }
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const admin = lib.clienteAdmin();
  const { data: sitio } = await admin.from("sitios").select("id, dueno_id").eq("id", sitioId).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio inexistente" });
  if (sitio.dueno_id !== uid) {
    return res.status(403).json({ error: "Solo el dueño del sitio puede conectar la cuenta de cobro." });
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
};

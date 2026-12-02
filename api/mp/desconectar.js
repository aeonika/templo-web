// TemploWeb · desconexión de Mercado Pago de una tienda.
// POST { sitio_id } con el JWT del DUEÑO. Borra los tokens del
// servidor y apaga la marca pública: la tienda vuelve a cobrar
// solo con sus medios manuales (comprobante / WhatsApp).
const lib = require("./_lib");

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const uid = await lib.usuarioDesdeJWT(req);
  if (!uid) return res.status(401).json({ error: "Sin sesion" });
  const cuerpo = lib.cuerpoJSON(req);
  const sitioId = String(cuerpo.sitio_id || "");
  const admin = lib.clienteAdmin();
  const { data: sitio } = await admin.from("sitios").select("id, dueno_id").eq("id", sitioId).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio inexistente" });
  if (sitio.dueno_id !== uid) {
    return res.status(403).json({ error: "Solo el dueño del sitio puede desconectar la cuenta de cobro." });
  }
  await admin.from("mp_conexiones").delete().eq("sitio_id", sitioId);
  await admin.from("sitios").update({ mp_conectado: false }).eq("id", sitioId);
  return res.status(200).json({ ok: true });
};

// TemploWeb · estado de la conexión de MP de un sitio, para el
// panel. POST { sitio_id } con JWT de dueño o editor activo.
// Nunca devuelve tokens: solo si está conectado y qué cuenta es.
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
  let permiso = sitio.dueno_id === uid;
  if (!permiso) {
    const { data: ed } = await admin.from("sitio_editores").select("id")
      .eq("sitio_id", sitioId).eq("usuario_id", uid).eq("estado", "activo").maybeSingle();
    permiso = !!ed;
  }
  if (!permiso) return res.status(403).json({ error: "Sin permiso sobre este sitio" });
  const con = await lib.conexionDeSitio(admin, sitioId);
  return res.status(200).json({
    ok: true,
    conectado: !!con,
    mp_user_id: con ? con.mp_user_id : null,
    expira: con ? con.expira : null,
    es_dueno: sitio.dueno_id === uid
  });
};

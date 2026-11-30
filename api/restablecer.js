// Emprendika · enlace de restablecimiento de contraseña (Vercel Function).
//
// Desde Administracion, un administrador genera el enlace para que un
// cliente cree una contraseña nueva. El enlace se GENERA con la clave
// maestra, sin enviar ningun correo: el administrador se lo pasa al
// cliente por el medio que ya este usando (WhatsApp, en la practica),
// asi no depende del servicio de correo ni de sus limites.
// Condiciones:
//   1. Sesion valida de Supabase (JWT en Authorization).
//   2. Quien llama es administrador de la plataforma (perfiles.es_admin).
// El enlace vence en 1 hora y sirve una sola vez; al abrirlo, la web
// muestra el formulario de nueva contraseña (TW.dialogoRecuperacion).
const { createClient } = require("@supabase/supabase-js");

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Sin sesion" });

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
  const { data: ud, error: eUser } = await admin.auth.getUser(token);
  if (eUser || !ud.user) return res.status(401).json({ error: "Sesion invalida" });

  const { data: yo } = await admin.from("perfiles").select("es_admin").eq("id", ud.user.id).maybeSingle();
  if (!yo || !yo.es_admin) return res.status(403).json({ error: "Solo un administrador puede generar enlaces" });

  const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (!cuerpo.usuario_id) return res.status(400).json({ error: "Falta el usuario" });

  const { data: u, error: eU } = await admin.auth.admin.getUserById(cuerpo.usuario_id);
  if (eU || !u || !u.user) return res.status(404).json({ error: "Usuario no encontrado" });

  const { data: link, error: eLink } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: u.user.email,
    options: { redirectTo: "https://emprendika.vercel.app/panel.html" }
  });
  if (eLink || !link || !link.properties) return res.status(500).json({ error: "No se pudo generar el enlace" });
  return res.status(200).json({ enlace: link.properties.action_link });
};

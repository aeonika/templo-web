// Emprendika · borrar cuentas de usuario (Vercel Function).
//
// Borrar una cuenta de Auth exige la clave maestra (service role), que
// nunca puede estar en el navegador: por eso el boton de Administracion
// llama a esta funcion. Solo actua si se cumplen TODAS estas condiciones:
//   1. Hay una sesion valida de Supabase (JWT en Authorization).
//   2. Quien llama es administrador de la plataforma (perfiles.es_admin).
//   3. No es su propia cuenta.
//   4. La cuenta no tiene sitios: el borrado es en cascada y se llevaria
//      el sitio, sus productos, cursos y documentos.
const { createClient } = require("@supabase/supabase-js");

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Sin sesion" });

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
  const { data: ud, error: eUser } = await admin.auth.getUser(token);
  if (eUser || !ud.user) return res.status(401).json({ error: "Sesion invalida" });
  const uid = ud.user.id;

  const { data: yo } = await admin.from("perfiles").select("es_admin").eq("id", uid).maybeSingle();
  if (!yo || !yo.es_admin) return res.status(403).json({ error: "Solo un administrador puede borrar cuentas" });

  const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const objetivo = cuerpo.usuario_id;
  if (!objetivo) return res.status(400).json({ error: "Falta el usuario" });
  if (objetivo === uid) return res.status(400).json({ error: "No podés borrar tu propia cuenta" });

  const { data: sitios } = await admin.from("sitios").select("nombre").eq("dueno_id", objetivo);
  if (sitios && sitios.length) {
    return res.status(409).json({ error: "Ese usuario tiene sitios (" + sitios.map(function (s) { return s.nombre; }).join(", ") + ") y el borrado se los llevaría puestos. Primero habría que borrar o transferir sus sitios." });
  }

  const { error: eDel } = await admin.auth.admin.deleteUser(objetivo);
  if (eDel) return res.status(500).json({ error: "No se pudo borrar: " + eDel.message });
  return res.status(200).json({ ok: true });
};

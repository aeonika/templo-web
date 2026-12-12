// TemploWeb · firma de subidas de comprobantes de pago (Vercel Function).
//
// Un alumno (cualquier usuario con sesion, tenga o no sitio propio)
// sube su comprobante directo del navegador a Cloudinary; la firma se
// genera aca con sesion valida y el API secret nunca sale del servidor.
// La carpeta lleva el id del usuario: templo-web-comprobantes/<uid>.
const { createClient } = require("@supabase/supabase-js");
const cloudinary = require("cloudinary").v2;

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
  let carpetaDueno = null;
  if (token) {
    const { data: ud, error: eUser } = await admin.auth.getUser(token);
    if (eUser || !ud.user) return res.status(401).json({ error: "Sesion invalida" });
    carpetaDueno = ud.user.id;
  } else if (cuerpo.turno_invitado_id) {
    // Invitado reservando turno: solo si el turno sigue disponible.
    const { data: t } = await admin.from("turnos").select("id, estado")
      .eq("id", String(cuerpo.turno_invitado_id)).maybeSingle();
    if (!t || t.estado !== "disponible") return res.status(400).json({ error: "Ese turno ya no esta disponible" });
    carpetaDueno = "invitados/" + t.id;
  } else {
    return res.status(401).json({ error: "Sin sesion" });
  }
  const resourceType = ["image", "raw"].indexOf(cuerpo.resource_type) >= 0 ? cuerpo.resource_type : "raw";
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "templo-web-comprobantes/" + carpetaDueno;

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
  const aFirmar = { timestamp: timestamp, folder: folder };
  const signature = cloudinary.utils.api_sign_request(aFirmar, process.env.CLOUDINARY_API_SECRET);

  return res.status(200).json({
    cloud: process.env.CLOUDINARY_CLOUD,
    api_key: process.env.CLOUDINARY_API_KEY,
    timestamp: timestamp,
    signature: signature,
    folder: folder
  });
};

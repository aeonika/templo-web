// TemploWeb · entrega segura de contenido pago (Vercel Function).
//
// El navegador pide una URL temporal para una leccion o documento.
// Esta funcion es la unica que conoce el API secret de Cloudinary y
// solo firma si se cumplen TODAS estas condiciones:
//   1. Hay una sesion valida de Supabase (JWT en Authorization).
//   2. El usuario tiene acceso: es el dueno del sitio, la leccion es
//      preview, tiene suscripcion activa al curso, compro el documento
//      o el documento es gratis.
//   3. Si el contenido es pago, el sitio esta en plan premium.
// La URL generada vence en 15 minutos (expires_at de Cloudinary).
const { createClient } = require("@supabase/supabase-js");
const cloudinary = require("cloudinary").v2;

const MINUTOS = 15;

module.exports = async function (req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo no permitido" });
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Sin sesion" });

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
  const { data: ud, error: eUser } = await admin.auth.getUser(token);
  if (eUser || !ud.user) return res.status(401).json({ error: "Sesion invalida" });
  const uid = ud.user.id;

  const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  // Comprobante de una solicitud de plan: lo ve su dueno o el admin.
  if (cuerpo.solicitud_plan_id) {
    const { data: sol } = await admin.from("solicitudes_planes").select("*").eq("id", cuerpo.solicitud_plan_id).maybeSingle();
    if (!sol || !sol.archivo_cloudinary_id) return res.status(404).json({ error: "Contenido no encontrado" });
    let okSol = sol.usuario_id === uid;
    if (!okSol) {
      const { data: pf } = await admin.from("perfiles").select("es_admin").eq("id", uid).maybeSingle();
      okSol = !!(pf && pf.es_admin);
    }
    if (!okSol) return res.status(403).json({ error: "Sin acceso a este contenido" });
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD,
      api_key: process.env["CLOUDINARY_" + "API_KEY"],
      api_secret: process.env["CLOUDINARY_" + "API_SECRET"],
      secure: true
    });
    const rtSol = sol.archivo_tipo || "image";
    let pidSol = sol.archivo_cloudinary_id, fmtSol = "";
    if (rtSol !== "raw") {
      const pSol = pidSol.lastIndexOf(".");
      if (pSol > 0) { fmtSol = pidSol.slice(pSol + 1); pidSol = pidSol.slice(0, pSol); }
    }
    const urlSol = cloudinary.utils.private_download_url(pidSol, fmtSol, {
      type: "authenticated",
      resource_type: rtSol,
      expires_at: Math.floor(Date.now() / 1000) + MINUTOS * 60,
      attachment: rtSol === "raw"
    });
    return res.status(200).json({ url: urlSol, vence_en_minutos: MINUTOS });
  }
  const esLeccion = !!cuerpo.leccion_id;
  const esProducto = !!cuerpo.producto_id;
  const id = cuerpo.leccion_id || cuerpo.documento_id || cuerpo.producto_id;
  if (!id) return res.status(400).json({ error: "Falta el contenido" });
  const tabla = esLeccion ? "lecciones" : (esProducto ? "productos" : "documentos");

  const { data: item } = await admin.from(tabla).select("*").eq("id", id).maybeSingle();
  if (!item) return res.status(404).json({ error: "Contenido no encontrado" });
  const esAdjunto = esLeccion && !!cuerpo.adjunto;
  const cloudId = esAdjunto ? item.adjunto_cloudinary_id : (esProducto ? item.entrega_cloudinary_id : item.cloudinary_id);
  if (!cloudId) return res.status(404).json({ error: "Contenido no encontrado" });

  const { data: sitio } = await admin.from("sitios").select("dueno_id, plan").eq("id", item.sitio_id).maybeSingle();
  if (!sitio) return res.status(404).json({ error: "Sitio no encontrado" });

  let acceso = sitio.dueno_id === uid;
  if (!acceso) {
    const { data: ed } = await admin.from("sitio_editores").select("id")
      .eq("sitio_id", item.sitio_id).eq("usuario_id", uid).eq("estado", "activo").maybeSingle();
    acceso = !!ed;
  }
  let esPago = false;
  if (!acceso && esLeccion) {
    esPago = !item.es_preview;
    if (item.es_preview) acceso = true;
    else {
      const { data: su } = await admin.from("suscripciones").select("id")
        .eq("alumno_id", uid).eq("curso_id", item.curso_id).eq("estado", "activa")
        .or("vence.is.null,vence.gt." + new Date().toISOString()).maybeSingle();
      acceso = !!su;
    }
  }
  if (!acceso && !esLeccion && !esProducto) {
    esPago = Number(item.precio) > 0;
    if (!esPago) acceso = true;
    else {
      const { data: ac } = await admin.from("accesos_documentos").select("id")
        .eq("alumno_id", uid).eq("documento_id", item.id).eq("estado", "activa").maybeSingle();
      acceso = !!ac;
    }
  }
  if (!acceso && esProducto) {
    esPago = Number(item.precio) > 0;
    if (!esPago) acceso = true;
    else {
      const { data: ap } = await admin.from("accesos_productos").select("id")
        .eq("alumno_id", uid).eq("producto_id", item.id).eq("estado", "activa").maybeSingle();
      acceso = !!ap;
    }
  }
  if (!acceso) return res.status(403).json({ error: "Sin acceso a este contenido" });
  if (esPago && sitio.plan !== "premium") {
    return res.status(403).json({ error: "El sitio no tiene activo el plan premium" });
  }

  const resourceType = esAdjunto
    ? (item.adjunto_tipo || "raw")
    : (esLeccion
      ? (item.tipo === "documento" ? "raw" : "video")
      : "raw");
  // En Cloudinary, el public_id de un archivo RAW incluye la extension
  // ("carpeta/archivo.pdf") y la descarga privada lo pide completo y
  // sin formato aparte; quitarle la extension da «Resource not found».
  // En video/imagen el id va sin extension y el formato va separado.
  let publicId, formato;
  if (resourceType === "raw") {
    publicId = cloudId;
    formato = "";
  } else {
    const punto = cloudId.lastIndexOf(".");
    publicId = punto > 0 ? cloudId.slice(0, punto) : cloudId;
    formato = punto > 0 ? cloudId.slice(punto + 1) : "";
    // El audio se entrega siempre convertido a MP3: Cloudinary
    // transcodifica el archivo original al entregar, asi el docente
    // sube lo que tenga (nota de voz, WAV, OGG) y el alumno recibe un
    // formato liviano que reproduce cualquier navegador.
    if (esLeccion && !esAdjunto && item.tipo === "audio") formato = "mp3";
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
  const url = cloudinary.utils.private_download_url(publicId, formato, {
    type: "authenticated",
    resource_type: resourceType,
    expires_at: Math.floor(Date.now() / 1000) + MINUTOS * 60,
    attachment: resourceType === "raw"
  });
  return res.status(200).json({ url: url, vence_en_minutos: MINUTOS });
};

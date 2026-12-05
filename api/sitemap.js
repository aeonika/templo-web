// ============================================================
// Sitemap dinamico de Emprendika: la portada, cada sitio
// publicado y cada producto, curso, documento y articulo publicado, con
// sus direcciones lindas. Se sirve como /sitemap.xml gracias al
// rewrite de vercel.json. Solo datos publicos (clave anon).
// ============================================================

const SUPA = "https://zmzvrtojrvgqsummglxh.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptenZydG9qcnZncXN1bW1nbHhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0OTE1OTUsImV4cCI6MjExMTA2NzU5NX0.BA_xEO37h5LgC8hauQ0kjXTY4mocf-MuNODGj4H88SQ";

async function filas(tabla, query) {
  const r = await fetch(SUPA + "/rest/v1/" + tabla + "?" + query, {
    headers: { apikey: ANON, Authorization: "Bearer " + ANON }
  });
  if (!r.ok) return [];
  const d = await r.json();
  return Array.isArray(d) ? d : [];
}

function escXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

module.exports = async (req, res) => {
  try {
    const base = "https://" + (req.headers.host || "emprendika.vercel.app");
    const [sitios, productos, cursos, documentos, articulos] = await Promise.all([
      filas("sitios", "select=id,slug,creado&publicado=eq.true&order=creado.asc&limit=5000"),
      filas("productos", "select=id,slug,sitio_id,creado&publicado=eq.true&limit=5000"),
      filas("cursos", "select=id,slug,sitio_id,creado&publicado=eq.true&limit=5000"),
      filas("documentos_indice", "select=id,slug,sitio_id,creado&limit=5000"),
      filas("articulos", "select=id,slug,sitio_id,creado&publicado=eq.true&limit=5000")
    ]);
    const slugPorId = {};
    sitios.forEach(function (s) { slugPorId[s.id] = s.slug; });
    const urls = [{ loc: base + "/", pri: "1.0", mod: null }];
    urls.push({ loc: base + "/alternativa-a-mercado-shops", pri: "0.9", mod: null });
    urls.push({ loc: base + "/emprendika-vs-tiendanube", pri: "0.9", mod: null });
    urls.push({ loc: base + "/cuanto-cuesta-una-tienda-online", pri: "0.9", mod: null });
    urls.push({ loc: base + "/explorar", pri: "0.7", mod: null });
    sitios.forEach(function (s) {
      urls.push({ loc: base + "/" + s.slug, pri: "0.8", mod: s.creado });
    });
    const agregar = function (lista, seccion) {
      lista.forEach(function (it) {
        const slug = slugPorId[it.sitio_id];
        if (slug) urls.push({ loc: base + "/" + seccion + "/" + slug + "/" + (it.slug || it.id), pri: "0.6", mod: it.creado });
      });
    };
    agregar(productos, "producto");
    agregar(cursos, "curso");
    agregar(documentos, "documento");
    agregar(articulos, "articulo");
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(function (u) {
        return "  <url><loc>" + escXml(u.loc) + "</loc>" +
          (u.mod ? "<lastmod>" + String(u.mod).slice(0, 10) + "</lastmod>" : "") +
          "<priority>" + u.pri + "</priority></url>";
      }).join("\n") +
      "\n</urlset>\n";
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(xml);
  } catch (e) {
    res.status(500).send("sitemap no disponible");
  }
};

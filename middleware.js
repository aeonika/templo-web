// ============================================================
// SEO en el borde (Edge Middleware de Vercel)
//
// Las direcciones lindas (/sitio/<slug>, /producto/<slug>/<id>,
// /curso/... y /documento/...) sirven un HTML estatico que se
// completa con JavaScript. Los buscadores y las vistas previas de
// WhatsApp/Facebook no ejecutan ese JS: sin esto, cada sitio y cada
// producto se compartia con el titulo generico "Sitio"/"Producto".
//
// Aca interceptamos SOLO esas rutas, buscamos los datos reales en
// Supabase (lectura publica; la clave anon es publica por diseno,
// es la misma que ya viaja en config.js) e inyectamos en el <head>
// el titulo, la descripcion, Open Graph, Twitter Card, la URL
// canonica y el JSON-LD que corresponde. Si cualquier paso falla,
// devolvemos undefined y la pagina sale tal cual estaba: el SEO
// nunca puede romper un sitio.
// ============================================================

const SUPA = "https://zmzvrtojrvgqsummglxh.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptenZydG9qcnZncXN1bW1nbHhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0OTE1OTUsImV4cCI6MjExMTA2NzU5NX0.BA_xEO37h5LgC8hauQ0kjXTY4mocf-MuNODGj4H88SQ";

// Palabras que nunca pueden ser la direccion de un sitio: rutas de la
// plataforma y paginas futuras. La misma lista vive en la base (trigger
// sobre sitios.slug) y en el panel (TW.SLUGS_RESERVADOS).
var RESERVADOS = ["panel", "admin", "sitio", "producto", "curso", "documento", "articulo", "s", "api", "assets", "sitemap", "index", "inicio", "home", "ingresar", "login", "registro", "cuenta", "salir", "crear", "planes", "precios", "ayuda", "soporte", "contacto", "blog", "novedades", "afiliados", "explorar", "buscar", "directorio", "comunidad", "terminos", "privacidad", "pagos", "app", "oficial", "emprendika", "tienda", "nosotros", "www", "mail"];

export const config = {
  matcher: ["/", "/sitio/:path*", "/s/:path*", "/producto/:path*", "/curso/:path*", "/documento/:path*", "/articulo/:path*", "/:slug"]
};

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plano(html) {
  return String(html == null ? "" : html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ").trim();
}

function cortar(s, n) {
  if (s.length <= n) return s;
  var c = s.slice(0, n - 1);
  var i = c.lastIndexOf(" ");
  return (i > 40 ? c.slice(0, i) : c).trim() + "…";
}

async function fila(tabla, query) {
  try {
    var r = await fetch(SUPA + "/rest/v1/" + tabla + "?" + query, {
      headers: { apikey: ANON, Authorization: "Bearer " + ANON }
    });
    if (!r.ok) return null;
    var datos = await r.json();
    return Array.isArray(datos) && datos.length ? datos[0] : null;
  } catch (e) { return null; }
}

function inyectar(html, m) {
  var salida = html;
  // La plantilla trae data-tema="dorado" quemado: sin esto, todo sitio
  // que no sea dorado pinta oscuro hasta que el JS lee la base (el
  // parpadeo que se ve al entrar, sobre todo con paletas claras).
  // Aca la etiqueta <html> ya sale con la paleta real del sitio y la
  // marca data-tema-fijo, para que el script de cache del <head> no la
  // pise con un tema viejo guardado.
  if (m.tema) {
    var attrs = 'data-tema="' + esc(m.tema) + '"' +
      (m.maqueta ? ' data-maqueta="' + esc(m.maqueta) + '"' : "") + ' data-tema-fijo="1"';
    salida = salida.replace(/<html[^>]*>/, function (tag) {
      var t = tag.replace(/\sdata-tema="[^"]*"/, "").replace(/\sdata-maqueta="[^"]*"/, "");
      return t.replace(/>$/, " " + attrs + ">");
    });
  }
  salida = salida.replace(/<title>[\s\S]*?<\/title>/, "<title>" + esc(m.titulo) + "</title>");
  salida = salida.replace(/<meta name="description" content="[^"]*">/,
    '<meta name="description" content="' + esc(m.desc) + '">');
  var tags = [
    '<link rel="canonical" href="' + esc(m.canon) + '">',
    '<meta property="og:type" content="' + m.tipoOg + '">',
    '<meta property="og:site_name" content="' + esc(m.marca) + '">',
    '<meta property="og:title" content="' + esc(m.titulo) + '">',
    '<meta property="og:description" content="' + esc(m.desc) + '">',
    '<meta property="og:url" content="' + esc(m.canon) + '">'
  ];
  if (m.imagen) {
    tags.push('<meta property="og:image" content="' + esc(m.imagen) + '">');
    tags.push('<meta name="twitter:card" content="summary_large_image">');
  } else {
    tags.push('<meta name="twitter:card" content="summary">');
  }
  tags.push('<meta name="twitter:title" content="' + esc(m.titulo) + '">');
  tags.push('<meta name="twitter:description" content="' + esc(m.desc) + '">');
  if (m.imagen) tags.push('<meta name="twitter:image" content="' + esc(m.imagen) + '">');
  if (m.jsonld) tags.push('<script type="application/ld+json">' +
    JSON.stringify(m.jsonld).replace(/</g, "\\u003c") + "</script>");
  return salida.replace("</head>", tags.join("\n") + "\n</head>");
}

export default async function middleware(req) {
  try {
    var url = new URL(req.url);
    // Pais del visitante segun su IP (header que inyecta Vercel): el
    // navegador lo consulta para decidir la pestana inicial del modal
    // de pago y si muestra la linea en dolares. Una VPN SI cambia
    // este pais; la zona horaria del dispositivo, no. Sin cache: el
    // pais es del visitante, nunca de la pagina.
    if (url.pathname === "/__pais") {
      var paisIp = (req.headers.get("x-vercel-ip-country") || "").toUpperCase();
      return new Response(JSON.stringify({ pais: paisIp }), {
        headers: { "content-type": "application/json", "cache-control": "private, no-store" }
      });
    }
    // La portada ("/"): su SEO se edita desde Administracion ->
    // Portada (clave seo_landing). Se reemplazan las etiquetas que
    // ya trae el HTML — nada de duplicarlas — y si algo falla, la
    // pagina sale tal cual esta escrita.
    if (url.pathname === "/") {
      var seoF = await fila("config_plataforma", "clave=eq.seo_landing&select=valor");
      var seoL = null;
      try { seoL = JSON.parse((seoF && seoF.valor) || "null"); } catch (e) { seoL = null; }
      var htmlL = await fetch(new URL("/index.html", url.origin)).then(function (r) {
        return r.ok ? r.text() : null;
      }).catch(function () { return null; });
      if (!htmlL) return;
      var titL = (seoL && plano(seoL.titulo)) || "Emprendika: tu proyecto, en tu propio sitio";
      var desL = (seoL && cortar(plano(seoL.descripcion), 200)) ||
        "Cada negocio con su propio sitio web: tiendas, productos, cursos en video protegidos, servicios, blog y documentos. Sin saber programar.";
      var imgL = (seoL && seoL.imagen_url) ||
        "https://zmzvrtojrvgqsummglxh.supabase.co/storage/v1/object/public/fondos/emprendika-og.jpg";
      htmlL = htmlL.replace(/<title>[\s\S]*?<\/title>/, "<title>" + esc(titL) + "</title>");
      htmlL = htmlL.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(desL) + '">');
      htmlL = htmlL.replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(titL) + '">');
      htmlL = htmlL.replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(desL) + '">');
      htmlL = htmlL.replace(/<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + esc(imgL) + '">');
      htmlL = htmlL.replace(/<meta name="twitter:title" content="[^"]*">/, '<meta name="twitter:title" content="' + esc(titL) + '">');
      htmlL = htmlL.replace(/<meta name="twitter:description" content="[^"]*">/, '<meta name="twitter:description" content="' + esc(desL) + '">');
      htmlL = htmlL.replace(/<meta name="twitter:image" content="[^"]*">/, '<meta name="twitter:image" content="' + esc(imgL) + '">');
      var hh = new Headers();
      hh.set("content-type", "text/html; charset=utf-8");
      hh.set("cache-control", "public, s-maxage=600, stale-while-revalidate=86400");
      return new Response(htmlL, { status: 200, headers: hh });
    }
    var partes = url.pathname.split("/").filter(Boolean).map(function (p) {
      try { return decodeURIComponent(p); } catch (e) { return p; }
    });
    var seccion = partes[0], slug = partes[1], itemId = partes[2];
    var esSitio = (seccion === "sitio" || seccion === "s") && !!slug && partes.length === 2;
    // La direccion raiz /<slug>: un solo segmento, sin punto (los
    // archivos como panel.html o favicon.ico no son sitios) y fuera de
    // la lista de reservados.
    var esRaiz = partes.length === 1 && !!seccion && seccion.indexOf(".") === -1 &&
      RESERVADOS.indexOf(seccion.toLowerCase()) === -1;
    if (esRaiz) { slug = seccion; esSitio = true; }
    var esItem = ["producto", "curso", "documento", "articulo"].indexOf(seccion) >= 0 && !!slug && !!itemId && partes.length === 3;
    if (!esSitio && !esItem) return;

    var marcaFila = fila("config_plataforma", "clave=eq.marca_nombre&select=valor");
    var sitioFila = fila("sitios", "slug=eq." + encodeURIComponent(slug) +
      "&select=id,nombre,descripcion,logo_url,avatar_url,foto_url,rubro,seo_titulo,seo_descripcion,og_imagen_url,og_usar_portada,tema,maqueta");
    var destino = esSitio ? "/sitio.html?s=" + encodeURIComponent(slug)
      : "/" + seccion + ".html?s=" + encodeURIComponent(slug) + "&" +
        (seccion === "producto" ? "p" : seccion === "curso" ? "c" : seccion === "documento" ? "d" : "a") + "=" + encodeURIComponent(itemId);
    var htmlProm = fetch(new URL(destino, url.origin)).then(function (r) {
      return r.ok ? r.text() : null;
    }).catch(function () { return null; });

    var res = await Promise.all([marcaFila, sitioFila, htmlProm]);
    var marca = (res[0] && res[0].valor) || "Emprendika";
    var sitio = res[1], html = res[2];
    if (!sitio || !html) return;

    // El item se busca dentro del sitio, por su direccion con nombre
    // (slug) o por el UUID de los enlaces viejos. La canonica siempre
    // sale con el slug cuando el item tiene uno.
    var item = null;
    if (esItem) {
      var tablaItem = seccion === "producto" ? "productos" : seccion === "curso" ? "cursos" : seccion === "articulo" ? "articulos" : "documentos_indice";
      var colsItem = seccion === "producto"
        ? "sitio_id,slug,nombre,descripcion,imagen_url,precio,precio_oferta,oferta_hasta,moneda,tipo,stock,seo_titulo,seo_descripcion,og_imagen_url"
        : seccion === "articulo"
        ? "sitio_id,slug,titulo,extracto,cuerpo,imagen_url,creado,seo_titulo,seo_descripcion,og_imagen_url"
        : "sitio_id,slug,titulo,descripcion,imagen_url,precio,moneda,seo_titulo,seo_descripcion,og_imagen_url";
      item = await fila(tablaItem, "sitio_id=eq." + encodeURIComponent(sitio.id) +
        "&slug=eq." + encodeURIComponent(itemId) + "&select=" + colsItem);
      if (!item && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId)) {
        item = await fila(tablaItem, "sitio_id=eq." + encodeURIComponent(sitio.id) +
          "&id=eq." + encodeURIComponent(itemId) + "&select=" + colsItem);
      }
      if (!item) return;
    }

    var canon = url.origin + (esSitio ? "/" + slug
      : "/" + seccion + "/" + slug + "/" + ((item && item.slug) || itemId));
    var m = { marca: marca, canon: canon, tipoOg: "website", titulo: "", desc: "", imagen: "", jsonld: null,
      tema: sitio.tema || "", maqueta: sitio.maqueta || "" };
    var imgSitio = (sitio.og_usar_portada === false && sitio.og_imagen_url) ? sitio.og_imagen_url
      : (sitio.foto_url || sitio.avatar_url || sitio.logo_url || "");

    if (esSitio) {
      m.titulo = plano(sitio.seo_titulo) || (sitio.nombre + " · " + marca);
      m.desc = sitio.seo_descripcion ? cortar(plano(sitio.seo_descripcion), 200)
        : cortar(plano(sitio.descripcion) ||
          ("Productos, cursos, artículos y documentos de " + sitio.nombre + "."), 170);
      m.imagen = imgSitio;
      m.jsonld = { "@context": "https://schema.org", "@type": "Store",
        name: sitio.nombre, description: m.desc, url: canon };
      if (m.imagen) m.jsonld.image = m.imagen;
    } else if (seccion === "producto") {
      var precio = item.precio;
      if (item.precio_oferta != null && item.precio != null &&
          Number(item.precio_oferta) < Number(item.precio) &&
          (!item.oferta_hasta || new Date(item.oferta_hasta).getTime() > Date.now())) {
        precio = item.precio_oferta;
      }
      m.titulo = plano(item.seo_titulo) || (item.nombre + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 200)
        : cortar(plano(item.descripcion) || (item.nombre + " en " + sitio.nombre + "."), 170);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.tipoOg = "product";
      m.jsonld = { "@context": "https://schema.org", "@type": "Product",
        name: item.nombre, description: m.desc, url: canon };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (precio != null) m.jsonld.offers = { "@type": "Offer", url: canon,
        price: Number(precio), priceCurrency: item.moneda || "ARS",
        availability: (item.tipo === "fisico" && item.stock != null && Number(item.stock) <= 0)
          ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" };
    } else if (seccion === "curso") {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 200)
        : cortar(plano(item.descripcion) || (item.titulo + " — un curso de " + sitio.nombre + "."), 170);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.jsonld = { "@context": "https://schema.org", "@type": "Course",
        name: item.titulo, description: m.desc, url: canon,
        provider: { "@type": "Organization", name: sitio.nombre } };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (item.precio != null) m.jsonld.offers = { "@type": "Offer",
        price: Number(item.precio), priceCurrency: item.moneda || "ARS",
        availability: "https://schema.org/InStock" };
    } else if (seccion === "articulo") {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 200)
        : cortar(plano(item.extracto) || plano(item.cuerpo) || (item.titulo + " — un artículo de " + sitio.nombre + "."), 170);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.tipoOg = "article";
      m.jsonld = { "@context": "https://schema.org", "@type": "Article",
        headline: item.titulo, description: m.desc, url: canon,
        author: { "@type": "Organization", name: sitio.nombre } };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (item.creado) m.jsonld.datePublished = item.creado;
    } else {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 200)
        : cortar(plano(item.descripcion) || (item.titulo + " — un documento de " + sitio.nombre + "."), 170);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.tipoOg = "product";
      m.jsonld = { "@context": "https://schema.org", "@type": "Product",
        name: item.titulo, description: m.desc, url: canon };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (item.precio != null) m.jsonld.offers = { "@type": "Offer", url: canon,
        price: Number(item.precio), priceCurrency: item.moneda || "ARS",
        availability: "https://schema.org/InStock" };
    }

    var headers = new Headers();
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("cache-control", "public, s-maxage=600, stale-while-revalidate=86400");
    return new Response(inyectar(html, m), { status: 200, headers: headers });
  } catch (e) {
    return;
  }
}

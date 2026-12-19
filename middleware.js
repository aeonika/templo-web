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
// canonica y el JSON-LD que corresponde. Ademas inyecta el
// contenido principal (nombre, descripcion y enlaces a los items)
// como HTML semantico dentro de <main> — prerender liviano: el
// mismo contenido para todos, sin deteccion de bots; el JS de cada
// pagina lo reemplaza al montar la vista real. Si cualquier paso
// falla, devolvemos undefined y la pagina sale tal cual estaba: el
// SEO nunca puede romper un sitio.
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
    // Markdown crudo de las descripciones viejas: el prerender y los
    // metadatos salen en texto limpio, sin ** ni [texto](url).
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/(^|\s)#{1,6}\s+/g, "$1").replace(/^\s*[-*]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "").replace(/^\s*-{3,}\s*$/gm, " ")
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

async function filas(tabla, query) {
  try {
    var r = await fetch(SUPA + "/rest/v1/" + tabla + "?" + query, {
      headers: { apikey: ANON, Authorization: "Bearer " + ANON }
    });
    if (!r.ok) return [];
    var datos = await r.json();
    return Array.isArray(datos) ? datos : [];
  } catch (e) { return []; }
}

function precioTxt(precio, moneda) {
  if (precio == null || isNaN(Number(precio))) return "";
  return " \u2014 $" + Number(precio).toLocaleString("es-AR") + (moneda ? " " + moneda : "");
}

function itemLi(href, nombre, precio, moneda) {
  var t = plano(nombre);
  if (!t) return "";
  return '<li><a href="' + esc(href) + '">' + esc(t + precioTxt(precio, moneda)) + "</a></li>";
}

function seccionLinks(titulo, lis) {
  if (!lis) return "";
  return "<h2>" + esc(titulo) + "</h2><ul>" + lis + "</ul>";
}

// Precio que realmente paga el visitante: la oferta vigente manda
// sobre el precio de lista (JSON-LD, prerender y relacionados).
function precioEfectivo(p) {
  if (!p) return null;
  if (p.precio_oferta != null && p.precio != null &&
      Number(p.precio_oferta) < Number(p.precio) &&
      (!p.oferta_hasta || new Date(p.oferta_hasta).getTime() > Date.now())) {
    return p.precio_oferta;
  }
  return p.precio;
}

// Texto de un parrafo con sus enlaces internos/externos vivos: el
// enlazado interno de las descripciones tambien cuenta para bots e
// IA, no solo el texto pelado. Solo http(s) y rutas propias.
function ricoEnLinea(texto) {
  var enlaces = [];
  var guardar = function (href, txt) {
    var destino = String(href || "").trim();
    if (!/^(https?:\/\/|\/)/i.test(destino)) return plano(txt);
    enlaces.push('<a href="' + esc(destino) + '">' + esc(plano(txt) || destino) + "</a>");
    return "\u0001" + (enlaces.length - 1) + "\u0002";
  };
  var t = String(texto == null ? "" : texto)
    .replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      function (mm, href, txt) { return guardar(href, txt); })
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
      function (mm, txt, href) { return guardar(href, txt); });
  return esc(plano(t)).replace(/\u0001(\d+)\u0002/g, function (mm, i) {
    return enlaces[Number(i)] || "";
  });
}

function parrafos(texto, tope) {
  // HTML del editor y Markdown viejo conviven: se normalizan los
  // cierres de bloque a lineas en blanco y cada bloque sale como
  // parrafo, titulo o lista segun su marca.
  var crudo = String(texto == null ? "" : texto)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h2|h3|blockquote)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<\/li>/gi, "")
    .replace(/<h[23][^>]*>/gi, "\n\n## ");
  var partes = crudo.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(function (p) { return plano(p); });
  var salida = "", total = 0;
  for (var i = 0; i < partes.length; i++) {
    var limpio = plano(partes[i]);
    total += limpio.length;
    if (total > tope) {
      salida += "<p>" + esc(cortar(limpio, Math.max(200, tope - (total - limpio.length)))) + "</p>";
      break;
    }
    // Linea por linea: un titulo o una lista pueden compartir
    // bloque con el parrafo siguiente en el Markdown viejo.
    var lineas = partes[i].split("\n").map(function (l) { return l.trim(); }).filter(function (l) { return plano(l); });
    var enLista = false, buffer = [];
    var cerrarBuffer = function () {
      if (buffer.length) { salida += "<p>" + ricoEnLinea(buffer.join(" ")) + "</p>"; buffer = []; }
    };
    lineas.forEach(function (l) {
      if (/^#{2,3}\s+/.test(l)) {
        cerrarBuffer();
        if (enLista) { salida += "</ul>"; enLista = false; }
        salida += "<h2>" + ricoEnLinea(l.replace(/^#{2,3}\s+/, "")) + "</h2>";
      } else if (/^[-*]\s+/.test(l)) {
        cerrarBuffer();
        if (!enLista) { salida += "<ul>"; enLista = true; }
        salida += "<li>" + ricoEnLinea(l.replace(/^[-*]\s+/, "")) + "</li>";
      } else {
        if (enLista) { salida += "</ul>"; enLista = false; }
        buffer.push(l);
      }
    });
    cerrarBuffer();
    if (enLista) salida += "</ul>";
  }
  return salida;
}

// FAQ de la landing (landing_faq: pregunta y respuesta por bloque,
// separados por linea en blanco), solo si el dueno la muestra.
function faqDe(item) {
  if (!item || item.landing_ver_faq === false || !item.landing_faq) return [];
  return String(item.landing_faq).split(/\n\s*\n/).map(function (b) {
    var ls = b.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    return { preg: plano(ls[0] || ""), resp: plano(ls.slice(1).join(" ")) };
  }).filter(function (f) { return f.preg && f.resp; });
}

// Bloques de la landing de ventas en el prerender: promesa,
// beneficios, que incluye, garantia y FAQ. Antes el bot solo veia
// la descripcion y la FAQ (la parte mas citable) quedaba invisible.
function bloquesPrerender(item) {
  if (!item) return "";
  var lineas = function (t) {
    return String(t || "").split("\n").map(function (x) { return plano(x); }).filter(Boolean);
  };
  var h = "";
  if (plano(item.landing_promesa)) h += "<p>" + esc(plano(item.landing_promesa)) + "</p>";
  var ben = lineas(item.landing_beneficios);
  if (item.landing_ver_beneficios !== false && ben.length) {
    h += "<h2>Beneficios</h2><ul>" + ben.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }
  var inc = lineas(item.landing_incluye);
  if (item.landing_ver_incluye !== false && inc.length) {
    h += "<h2>Qué incluye</h2><ul>" + inc.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }
  if (item.landing_ver_garantia !== false && plano(item.landing_garantia)) {
    h += "<h2>Garantía</h2>" + parrafos(item.landing_garantia, 2000);
  }
  var faq = faqDe(item);
  if (faq.length) {
    h += "<h2>Preguntas frecuentes</h2>" + faq.map(function (f) {
      return "<h3>" + esc(f.preg) + "</h3><p>" + esc(f.resp) + "</p>";
    }).join("");
  }
  return h;
}

// Redes cargadas del sitio (sitios.redes) como sameAs de la entidad.
function sameAsDe(sitio) {
  var redes = (sitio && sitio.redes) || {};
  return Object.keys(redes).map(function (k) { return redes[k]; })
    .filter(function (u) { return typeof u === "string" && /^https?:\/\//i.test(u); });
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
    // Alt y dimensiones solo cuando se conocen: el alt del item y
    // el w_/h_ que la propia URL de Cloudinary declara. Nada de
    // inventar un 1200x630 que la imagen puede no tener.
    if (m.imagenAlt) tags.push('<meta property="og:image:alt" content="' + esc(m.imagenAlt) + '">');
    var dimW = /[,/]w_(\d+)[,/]/.exec(m.imagen), dimH = /[,/]h_(\d+)[,/]/.exec(m.imagen);
    if (dimW) tags.push('<meta property="og:image:width" content="' + dimW[1] + '">');
    if (dimH) tags.push('<meta property="og:image:height" content="' + dimH[1] + '">');
    tags.push('<meta name="twitter:card" content="summary_large_image">');
  } else {
    tags.push('<meta name="twitter:card" content="summary">');
  }
  tags.push('<meta name="twitter:title" content="' + esc(m.titulo) + '">');
  tags.push('<meta name="twitter:description" content="' + esc(m.desc) + '">');
  if (m.imagen) {
    tags.push('<meta name="twitter:image" content="' + esc(m.imagen) + '">');
    if (m.imagenAlt) tags.push('<meta name="twitter:image:alt" content="' + esc(m.imagenAlt) + '">');
  }
  // Favicon para bots: el del sitio (con tamanos si los genero el
  // constructor) o su logo; si no hay ninguno, queda el set de la
  // plataforma que ya declara el HTML. Las etiquetas de plataforma
  // se retiran para no duplicar.
  if (m.iconos && m.iconos.length) {
    salida = salida.replace(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>\n?/g, "");
    m.iconos.forEach(function (ic) {
      tags.push('<link rel="' + ic.rel + '"' + (ic.sizes ? ' sizes="' + ic.sizes + '"' : "") +
        ' href="' + esc(ic.href) + '">');
    });
  }
  if (m.noindex) tags.push('<meta name="robots" content="noindex, nofollow">');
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
      // En paralelo: la consulta del SEO y el HTML no dependen entre
      // si; en serie sumaban dos viajes al TTFB de la portada.
      var parL = await Promise.all([
        fila("config_plataforma", "clave=eq.seo_landing&select=valor"),
        fetch(new URL("/index.html", url.origin)).then(function (r) {
          return r.ok ? r.text() : null;
        }).catch(function () { return null; })
      ]);
      var seoF = parL[0], htmlL = parL[1];
      var seoL = null;
      try { seoL = JSON.parse((seoF && seoF.valor) || "null"); } catch (e) { seoL = null; }
      if (!htmlL) return;
      var titL = (seoL && plano(seoL.titulo)) || "Emprendika: tu proyecto, en tu propio sitio";
      var desL = (seoL && cortar(plano(seoL.descripcion), 160)) ||
        "Cada negocio con su propio sitio web: tiendas, productos, cursos en video protegidos, servicios, blog y documentos. Sin saber programar.";
      var imgL = (seoL && seoL.imagen_url) ||
        "https://emprendika.vercel.app/emprendika-og.jpg";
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
      "&select=id,nombre,descripcion,quienes_somos,logo_url,avatar_url,foto_url,rubro,redes,seo_titulo,seo_descripcion,og_imagen_url,og_usar_portada,tema,maqueta,config");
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
      var colsLanding = ",imagen_alt,landing_promesa,landing_beneficios,landing_incluye,landing_garantia,landing_faq,landing_ver_beneficios,landing_ver_incluye,landing_ver_garantia,landing_ver_faq";
      var colsItem = seccion === "producto"
        ? "sitio_id,slug,nombre,descripcion,imagen_url,precio,precio_oferta,oferta_hasta,moneda,tipo,stock,seo_titulo,seo_descripcion,og_imagen_url" + colsLanding
        : seccion === "articulo"
        ? "sitio_id,slug,titulo,extracto,cuerpo,imagen_url,creado,seo_titulo,seo_descripcion,og_imagen_url,imagen_alt"
        : "sitio_id,slug,titulo,descripcion,imagen_url,precio,moneda,seo_titulo,seo_descripcion,og_imagen_url" + colsLanding;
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
    var cfgSitio = sitio.config || {};
    // Sitios de ejemplo y sitios que el dueno apaga: noindex en toda
    // pagina del sitio (portada e items). Robots.txt NO los bloquea:
    // Google tiene que poder entrar y leer el noindex para sacarlos.
    m.noindex = cfgSitio.indexable === false || cfgSitio.es_ejemplo === true;
    m.esEjemplo = cfgSitio.es_ejemplo === true;
    var tamsSitio = cfgSitio.favicon_tamanos || {};
    var urlFavSitio = cfgSitio.favicon_url || sitio.logo_url || "";
    m.iconos = [];
    if (tamsSitio["32"] || tamsSitio["16"]) {
      [["icon", tamsSitio["32"], "32x32"], ["icon", tamsSitio["16"], "16x16"],
       ["icon", tamsSitio["48"], "48x48"], ["icon", tamsSitio["192"], "192x192"],
       ["apple-touch-icon", tamsSitio["180"] || urlFavSitio, "180x180"]].forEach(function (ic) {
        if (ic[1]) m.iconos.push({ rel: ic[0], href: ic[1], sizes: ic[2] });
      });
    } else if (urlFavSitio) {
      m.iconos.push({ rel: "icon", href: urlFavSitio });
      m.iconos.push({ rel: "apple-touch-icon", href: urlFavSitio });
    }

    // Entidad del sitio para el JSON-LD: sameAs desde sus redes y,
    // si el sitio se declara de una persona (config.seo_entidad =
    // "persona"), autor/proveedor Person en vez de Organization.
    var redesSitio = sameAsDe(sitio);
    var esPersona = cfgSitio.seo_entidad === "persona";
    var entidadSitio = { "@type": esPersona ? "Person" : "Organization",
      name: sitio.nombre, url: url.origin + "/" + slug };
    if (redesSitio.length) entidadSitio.sameAs = redesSitio;
    if (esPersona && (sitio.avatar_url || sitio.foto_url)) {
      entidadSitio.image = sitio.avatar_url || sitio.foto_url;
    }
    if (esSitio) {
      m.titulo = plano(sitio.seo_titulo) || (sitio.nombre + " · " + marca);
      m.desc = sitio.seo_descripcion ? cortar(plano(sitio.seo_descripcion), 160)
        : cortar(plano(sitio.descripcion) ||
          ("Productos, cursos, artículos y documentos de " + sitio.nombre + "."), 160);
      m.imagen = imgSitio;
      m.imagenAlt = sitio.nombre;
      m.jsonld = { "@context": "https://schema.org", "@type": "Store",
        name: sitio.nombre, description: m.desc, url: canon,
        parentOrganization: { "@type": "Organization", name: marca, url: url.origin + "/" } };
      if (redesSitio.length) m.jsonld.sameAs = redesSitio;
      if (esPersona) m.jsonld.founder = entidadSitio;
      if (m.imagen) m.jsonld.image = m.imagen;
      if (sitio.logo_url) m.jsonld.logo = sitio.logo_url;
    } else if (seccion === "producto") {
      var precio = precioEfectivo(item);
      m.titulo = plano(item.seo_titulo) || (item.nombre + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 160)
        : cortar(plano(item.descripcion) || (item.nombre + " en " + sitio.nombre + "."), 160);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.imagenAlt = plano(item.imagen_alt) || plano(item.nombre || item.titulo) || sitio.nombre;
      m.tipoOg = "product";
      // Sin precio no hay offers: un Product sin offers/review/
      // aggregateRating es error critico en Search Console, asi que
      // directamente no emitimos JSON-LD (la pagina conserva igual
      // su titulo, descripcion y Open Graph).
      if (item.tipo === "servicio") {
        m.jsonld = { "@context": "https://schema.org", "@type": "Service",
          name: item.nombre, description: m.desc, url: canon,
          provider: entidadSitio };
        if (m.imagen) m.jsonld.image = m.imagen;
        if (precio != null) m.jsonld.offers = { "@type": "Offer", url: canon,
          price: Number(precio), priceCurrency: item.moneda || "ARS",
          availability: "https://schema.org/InStock" };
      } else if (precio != null) {
        m.jsonld = { "@context": "https://schema.org", "@type": "Product",
          name: item.nombre, description: m.desc, url: canon,
          brand: { "@type": "Brand", name: sitio.nombre } };
        if (m.imagen) m.jsonld.image = m.imagen;
        m.jsonld.offers = { "@type": "Offer", url: canon,
          price: Number(precio), priceCurrency: item.moneda || "ARS",
          seller: entidadSitio,
          availability: (item.tipo === "fisico" && item.stock != null && Number(item.stock) <= 0)
            ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" };
      }
    } else if (seccion === "curso") {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 160)
        : cortar(plano(item.descripcion) || (item.titulo + " — un curso de " + sitio.nombre + "."), 160);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.imagenAlt = plano(item.imagen_alt) || plano(item.nombre || item.titulo) || sitio.nombre;
      m.jsonld = { "@context": "https://schema.org", "@type": "Course",
        name: item.titulo, description: m.desc, url: canon,
        provider: { "@type": "Organization", name: sitio.nombre, url: url.origin + "/" + slug, sameAs: redesSitio.length ? redesSitio : undefined },
        hasCourseInstance: { "@type": "CourseInstance", courseMode: "online" } };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (item.precio != null) m.jsonld.offers = { "@type": "Offer", url: canon,
        price: Number(item.precio), priceCurrency: item.moneda || "ARS",
        availability: "https://schema.org/InStock" };
    } else if (seccion === "articulo") {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 160)
        : cortar(plano(item.extracto) || plano(item.cuerpo) || (item.titulo + " — un artículo de " + sitio.nombre + "."), 160);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.imagenAlt = plano(item.imagen_alt) || plano(item.nombre || item.titulo) || sitio.nombre;
      m.tipoOg = "article";
      m.jsonld = { "@context": "https://schema.org", "@type": "Article",
        headline: item.titulo, description: m.desc, url: canon,
        author: entidadSitio,
        publisher: entidadSitio,
        mainEntityOfPage: { "@type": "WebPage", "@id": canon }, inLanguage: "es" };
      if (m.imagen) m.jsonld.image = m.imagen;
      if (item.creado) m.jsonld.datePublished = item.creado;
    } else {
      m.titulo = plano(item.seo_titulo) || (item.titulo + " · " + sitio.nombre);
      m.desc = item.seo_descripcion ? cortar(plano(item.seo_descripcion), 160)
        : cortar(plano(item.descripcion) || (item.titulo + " — un documento de " + sitio.nombre + "."), 160);
      m.imagen = item.og_imagen_url || item.imagen_url || imgSitio;
      m.imagenAlt = plano(item.imagen_alt) || plano(item.nombre || item.titulo) || sitio.nombre;
      m.tipoOg = "product";
      // Igual que en productos: sin precio no emitimos el Product
      // (quedaria sin offers y Search Console lo marca critico).
      if (item.precio != null) {
        m.jsonld = { "@context": "https://schema.org", "@type": "Product",
          name: item.titulo, description: m.desc, url: canon,
          brand: { "@type": "Brand", name: sitio.nombre } };
        if (m.imagen) m.jsonld.image = m.imagen;
        m.jsonld.offers = { "@type": "Offer", url: canon,
          price: Number(item.precio), priceCurrency: item.moneda || "ARS",
          seller: entidadSitio,
          availability: "https://schema.org/InStock" };
      }
    }


    // BreadcrumbList + FAQPage: ayudan a buscadores e IA a ubicar
    // cada pagina y a citar sus respuestas directas. La FAQ sale
    // del mismo campo que ve el visitante en la pagina.
    var grafo = m.jsonld ? [m.jsonld] : [];
    var faqItem = esSitio ? [] : faqDe(item);
    if (faqItem.length) {
      grafo.push({ "@context": "https://schema.org", "@type": "FAQPage",
        mainEntity: faqItem.map(function (f) {
          return { "@type": "Question", name: f.preg,
            acceptedAnswer: { "@type": "Answer", text: f.resp } };
        }) });
    }
    if (grafo.length) {
      var migas = [{ "@type": "ListItem", position: 1, name: marca, item: url.origin + "/" },
        { "@type": "ListItem", position: 2, name: sitio.nombre, item: url.origin + "/" + slug }];
      if (!esSitio) migas.push({ "@type": "ListItem", position: 3,
        name: item.nombre || item.titulo || "", item: canon });
      grafo.push({ "@context": "https://schema.org",
        "@type": "BreadcrumbList", itemListElement: migas });
      m.jsonld = grafo;
    }

    async function armarPrerender() {
      var origen = url.origin;
      if (esSitio) {
        var listas = await Promise.all([
          filas("productos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,nombre,precio,precio_oferta,oferta_hasta,moneda,tipo&order=orden&limit=100"),
          filas("cursos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,titulo,precio,moneda&limit=100"),
          filas("documentos_indice", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&select=id,slug,titulo,precio&limit=100"),
          filas("articulos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,titulo&order=creado.desc&limit=50")
        ]);
        var lisProd = "", lisServ = "";
        listas[0].forEach(function (p) {
          var li = itemLi(origen + "/producto/" + slug + "/" + (p.slug || p.id || ""), p.nombre, precioEfectivo(p), p.moneda);
          if (p.tipo === "servicio") lisServ += li; else lisProd += li;
        });
        var lisCur = "", lisDoc = "", lisArt = "";
        listas[1].forEach(function (c) { lisCur += itemLi(origen + "/curso/" + slug + "/" + (c.slug || c.id || ""), c.titulo, c.precio, c.moneda); });
        listas[2].forEach(function (d) { lisDoc += itemLi(origen + "/documento/" + slug + "/" + (d.slug || d.id || ""), d.titulo, d.precio, null); });
        listas[3].forEach(function (a) { lisArt += itemLi(origen + "/articulo/" + slug + "/" + (a.slug || a.id || ""), a.titulo, null, null); });
        var b = '<div id="prerender-seo"><h1>' + esc(plano(sitio.nombre)) + "</h1>";
        if (plano(sitio.descripcion)) b += "<p>" + esc(cortar(plano(sitio.descripcion), 1200)) + "</p>";
        if (plano(sitio.quienes_somos)) b += parrafos(sitio.quienes_somos, 2000);
        b += seccionLinks("Productos", lisProd);
        b += seccionLinks("Servicios", lisServ);
        b += seccionLinks("Cursos", lisCur);
        b += seccionLinks("Documentos", lisDoc);
        b += seccionLinks("Art\u00edculos", lisArt);
        b += '<p><a href="' + origen + '/explorar">M\u00e1s tiendas y proyectos en Emprendika</a></p></div>';
        return b;
      }
      // Detalle: el item completo (descripcion + bloques de la
      // landing + FAQ) y enlaces cruzados a todo el sitio, con el
      // precio de oferta vigente, no el de lista.
      var listasRel = await Promise.all([
        filas("productos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,nombre,precio,precio_oferta,oferta_hasta,moneda,tipo&order=orden&limit=30"),
        filas("cursos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,titulo,precio,moneda&limit=30"),
        filas("documentos_indice", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&select=id,slug,titulo,precio,moneda&limit=30"),
        filas("articulos", "sitio_id=eq." + encodeURIComponent(sitio.id) + "&publicado=eq.true&select=id,slug,titulo&order=creado.desc&limit=30")
      ]);
      var esActual = function (sec, r) {
        return sec === seccion && item && r.slug && r.slug === item.slug;
      };
      var lisProdR = "", lisServR = "", lisCurR = "", lisDocR = "", lisArtR = "";
      listasRel[0].forEach(function (p) {
        if (esActual("producto", p)) return;
        var li = itemLi(origen + "/producto/" + slug + "/" + (p.slug || p.id || ""), p.nombre, precioEfectivo(p), p.moneda);
        if (p.tipo === "servicio") lisServR += li; else lisProdR += li;
      });
      listasRel[1].forEach(function (c) { if (!esActual("curso", c)) lisCurR += itemLi(origen + "/curso/" + slug + "/" + (c.slug || c.id || ""), c.titulo, c.precio, c.moneda); });
      listasRel[2].forEach(function (d) { if (!esActual("documento", d)) lisDocR += itemLi(origen + "/documento/" + slug + "/" + (d.slug || d.id || ""), d.titulo, d.precio, d.moneda); });
      listasRel[3].forEach(function (a) { if (!esActual("articulo", a)) lisArtR += itemLi(origen + "/articulo/" + slug + "/" + (a.slug || a.id || ""), a.titulo, null, null); });
      var nombreItem = item.nombre || item.titulo || "";
      var d2 = '<div id="prerender-seo"><p><a href="' + origen + "/" + esc(slug) + '">\u2190 ' + esc(plano(sitio.nombre)) + "</a></p>";
      d2 += "<h1>" + esc(plano(nombreItem)) + "</h1>";
      var precioItem = seccion === "producto" ? precio : item.precio;
      if (precioItem != null && !isNaN(Number(precioItem))) d2 += "<p>" + esc(precioTxt(precioItem, item.moneda || "ARS").replace(/^ \u2014 /, "")) + "</p>";
      if (seccion === "articulo") d2 += parrafos(item.cuerpo || item.extracto || "", 9000);
      else {
        if (item.descripcion || item.extracto) d2 += parrafos(item.descripcion || item.extracto, 6000);
        d2 += bloquesPrerender(item);
      }
      d2 += seccionLinks("Productos", lisProdR);
      d2 += seccionLinks("Servicios", lisServR);
      d2 += seccionLinks("Cursos", lisCurR);
      d2 += seccionLinks("Documentos", lisDocR);
      d2 += seccionLinks("Art\u00edculos", lisArtR);
      d2 += "</div>";
      return d2;
    }

    // ---------- prerender liviano del contenido principal
    // Se arma con las mismas tablas publicas que ya consulta el
    // sitemap; si algo falla, la pagina sale solo con los metadatos.
    var preHtml = "";
    try { preHtml = await armarPrerender(); } catch (e) { preHtml = ""; }

    var headers = new Headers();
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("cache-control", "public, s-maxage=600, stale-while-revalidate=86400");
    var htmlFinal = inyectar(html, m);
    if (m.esEjemplo) {
      var banda = '<div style="position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#211e68;color:#fff;text-align:center;padding:8px 12px;font:500 13px/1.4 system-ui,sans-serif">Sitio de ejemplo creado con <a href="/" style="color:#fff;text-decoration:underline">Emprendika</a></div>';
      htmlFinal = htmlFinal.replace("</body>", banda + "</body>");
    }
    if (preHtml) {
      htmlFinal = htmlFinal.replace(/(<main id="s-main">)[\s\S]*?(<\/main>)/,
        function (mm, abre, cierra) { return abre + preHtml + cierra; });
    }
    return new Response(htmlFinal, { status: 200, headers: headers });
  } catch (e) {
    return;
  }
}

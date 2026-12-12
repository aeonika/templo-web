// TemploWeb · cliente compartido de Supabase y utilidades.
// Requiere config.js cargado antes y el CDN de supabase-js.
(function () {
  var cfg = window.TW_CONFIG || {};
  var sb = null;
  if (cfg.SUPABASE_URL && window.supabase) {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON);
  }
  window.TW = {
    cfg: cfg,
    sb: sb,
    // Direcciones que ningun sitio puede usar: rutas de la plataforma
    // (los sitios viven en la raiz, /<slug>) y paginas futuras. La base
    // lo impone con un trigger; esto es el aviso amable en el panel.
    SLUGS_RESERVADOS: ["panel", "admin", "sitio", "producto", "curso", "documento", "articulo", "s", "api", "assets", "sitemap", "index", "inicio", "home", "ingresar", "login", "registro", "cuenta", "salir", "crear", "planes", "precios", "ayuda", "soporte", "contacto", "blog", "novedades", "afiliados", "explorar", "buscar", "directorio", "comunidad", "terminos", "privacidad", "pagos", "app", "oficial", "emprendika", "tienda", "nosotros", "www", "mail"],
    slugReservado: function (s) { return this.SLUGS_RESERVADOS.indexOf(String(s || "").toLowerCase()) !== -1; },
    // IndexNow: avisa a Bing/Yandex (y a las IA que los usan) que una
    // pagina se publico o cambio. Silencioso: nunca frena el guardado.
    avisarIndexNow: function (urls) {
      try {
        fetch("/api/sitemap?indexnow=1", { method: "POST", keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls: urls }) }).catch(function () {});
      } catch (e) {}
    },
    // Catalogo de monedas: simbolo y formato regional de cada una.
    // El sitio elige sus monedas en config (moneda = la nativa, en la
    // que viven los precios; monedas = las que acepta; cotizaciones =
    // cuanto vale 1 unidad de cada moneda extra en la nativa, cargado
    // a mano por el dueno). Cada metodo de pago declara su moneda.
    MONEDAS: {
      ARS: { nombre: "Peso argentino", simbolo: "$", locale: "es-AR" },
      MXN: { nombre: "Peso mexicano", simbolo: "$", locale: "es-MX" },
      BOB: { nombre: "Boliviano", simbolo: "Bs", locale: "es-BO" },
      CLP: { nombre: "Peso chileno", simbolo: "$", locale: "es-CL" },
      COP: { nombre: "Peso colombiano", simbolo: "$", locale: "es-CO" },
      PEN: { nombre: "Sol peruano", simbolo: "S/", locale: "es-PE" },
      UYU: { nombre: "Peso uruguayo", simbolo: "$", locale: "es-UY" },
      PYG: { nombre: "Guaraní paraguayo", simbolo: "₲", locale: "es-PY" },
      VES: { nombre: "Bolívar venezolano", simbolo: "Bs", locale: "es-VE" },
      CRC: { nombre: "Colón costarricense", simbolo: "₡", locale: "es-CR" },
      USD: { nombre: "Dólar estadounidense", simbolo: "US$", locale: "en-US" },
      EUR: { nombre: "Euro", simbolo: "€", locale: "es-ES" },
      USDT: { nombre: "USDT (Tether)", simbolo: "USDT", locale: "en-US" }
    },
    MONEDA_POR_PAIS: { AR: "ARS", CL: "CLP", CO: "COP", MX: "MXN", PE: "PEN", UY: "UYU", ES: "EUR", VE: "VES", BO: "BOB", PY: "PYG", EC: "USD", CR: "CRC" },
    // Moneda de un metodo: la declarada o la que se deduce de su pais
    // (Internacional: Binance cobra en USDT, el resto en USD).
    monedaDeMetodo: function (m) {
      if (!m) return "ARS";
      if (m.moneda && TW.MONEDAS[m.moneda]) return m.moneda;
      var pais = m.pais || (m.ambito === "internacional" ? "INT" : "AR");
      if (pais === "INT") return m.servicio === "Binance" ? "USDT" : "USD";
      return TW.MONEDA_POR_PAIS[pais] || "ARS";
    },
    // Moneda nativa del sitio: la de sus precios.
    monedaNativa: function (cfg) {
      cfg = cfg || {};
      if (cfg.moneda && TW.MONEDAS[cfg.moneda]) return cfg.moneda;
      return TW.MONEDA_POR_PAIS[cfg.pais || "AR"] || "ARS";
    },
    // Monedas que el sitio acepta: las tildadas en su configuracion;
    // la nativa siempre esta.
    monedasAceptadas: function (cfg) {
      var nat = TW.monedaNativa(cfg);
      var lista = (cfg && Array.isArray(cfg.monedas)) ? cfg.monedas.filter(function (c) { return TW.MONEDAS[c]; }) : [];
      if (lista.indexOf(nat) < 0) lista.unshift(nat);
      return lista.length ? lista : [nat];
    },
    // Equivalente de un monto nativo en otra moneda, segun la
    // cotizacion manual del dueno. Devuelve "" si no hay cotizacion.
    equivalente: function (montoNativo, monedaDestino, cfg) {
      var nat = TW.monedaNativa(cfg);
      if (!monedaDestino || monedaDestino === nat) return "";
      var cot = cfg && cfg.cotizaciones ? Number(cfg.cotizaciones[monedaDestino]) : 0;
      if (!cot || !(Number(montoNativo) > 0)) return "";
      return TW.precio(Number(montoNativo) / cot, monedaDestino);
    },
    // Precio con el simbolo y el formato de su moneda; vacio si no
    // hay precio cargado.
    precio: function (valor, moneda) {
      if (valor === null || valor === undefined || valor === "") return "";
      var n = Number(valor);
      if (isNaN(n)) return "";
      if (n === 0) return "Gratis";
      var info = TW.MONEDAS[moneda] || TW.MONEDAS.ARS;
      if (!TW.MONEDAS[moneda]) moneda = "ARS";
      var dec = Number.isInteger(n) ? 0 : 2;
      var txt = n.toLocaleString(info.locale, { minimumFractionDigits: dec, maximumFractionDigits: dec });
      // Prueba pedida por Cristian (2026-12-04): las monedas cuyo
      // simbolo es un "$" pelado llevan su codigo al lado, para TODOS
      // los visitantes ($ 12.000 ARS): el argentino tambien merece
      // saber sin dudar que son pesos de su pais, y el extranjero
      // deja de adivinar. Si el ruido visual no convence, la vuelta
      // es condicionarlo a TW.paisVisitante() en esta misma linea.
      return moneda === "USDT" ? txt + " USDT" : info.simbolo + " " + txt + (info.simbolo === "$" ? " " + moneda : "");
    },
    // Escape basico para interpolar datos de usuarios en HTML.
    // Version liviana de una imagen publica de Cloudinary: pide el
    // ancho justo para donde se muestra, con calidad y formato
    // automaticos. Estira el ancho de banda del plan gratuito (las
    // tarjetas no necesitan la foto a 1200px). Las URL que no son de
    // Cloudinary, y las que ya traen transformacion, van sin tocar.
    // El tercer parametro (calidad) es opcional: permite pedir una
    // calidad puntual (ej. "auto:good") en imagenes grandes, como la portada.
    imgUrl: function (url, ancho, calidad) {
      if (!url || typeof url !== "string") return url;
      if (url.indexOf("res.cloudinary.com") < 0 || url.indexOf("/image/upload/") < 0) return url;
      if (url.indexOf("/image/upload/w_") >= 0) return url;
      return url.replace("/image/upload/", "/image/upload/w_" + ancho + ",q_" + (calidad || "auto") + ",f_auto/");
    },
    esc: function (s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    },
    // Markdown minimo y seguro para articulos y textos largos:
    // parrafos, negritas, italicas, enlaces y listas simples.
    md: function (texto) {
      var t = TW.esc(texto || "");
      t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+|[^\s/@:)]+(\.[^\s/@:)]+)*\.[a-z]{2,}([/?#][^\s)]*)?)\)/g, function (m, txt, url) {
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        return '<a href="' + url + '" target="_blank" rel="noopener">' + txt + "</a>";
      });
      // URLs sueltas en el texto (sin formato markdown): se vuelven
      // enlaces. No toca las que ya quedaron dentro de un <a> recien
      // creado (href="..." o el texto del enlace tras ">).
      t = t.replace(/(?<!href=")(?<!">)(https?:\/\/[^\s<>"']+)/g, function (m, url) {
        var cola = "";
        while (/[.,;:!?]$/.test(url)) { cola = url.slice(-1) + cola; url = url.slice(0, -1); }
        if (url.endsWith(")") && url.indexOf("(") < 0) { cola = ")" + cola; url = url.slice(0, -1); }
        return '<a href="' + url + '" target="_blank" rel="noopener">' + url + "</a>" + cola;
      });
      t = t.replace(/(^|\n)###\s+([^\n]+)/g, "\n\n<h3>$2</h3>\n\n");
      t = t.replace(/(^|\n)##\s+([^\n]+)/g, "\n\n<h2>$2</h2>\n\n");
      t = t.replace(/(^|\n)---[ \t]*(?=\n|$)/g, "\n\n<hr>\n\n");
      return t.split(/\n\s*\n/).filter(function (b) { return b.trim(); }).map(function (bloque) {
        if (/^<h[23]>/.test(bloque.trim()) || bloque.trim() === "<hr>") return bloque.trim();
        var lineasCita = bloque.split("\n");
        if (lineasCita.every(function (l) { return /^\s*&gt;\s?/.test(l); })) {
          return "<blockquote><p>" + lineasCita.map(function (l) { return l.replace(/^\s*&gt;\s?/, ""); }).join("<br>") + "</p></blockquote>";
        }
        var lineas = bloque.split("\n");
        var esLista = lineas.every(function (l) { return /^\s*-\s+/.test(l); });
        if (esLista) {
          return "<ul>" + lineas.map(function (l) {
            return "<li>" + l.replace(/^\s*-\s+/, "") + "</li>";
          }).join("") + "</ul>";
        }
        return "<p>" + lineas.join("<br>") + "</p>";
      }).join("");
    },
    usuario: async function () {
      if (!sb) return null;
      var r = await sb.auth.getUser();
      return r.data ? r.data.user : null;
    },
    // Sesion completa: usuario + perfil (nombre y si es Master de la
    // plataforma). Devuelve null si no hay sesion iniciada.
    sesion: async function () {
      if (!sb) return null;
      var r = await sb.auth.getUser();
      var user = r.data ? r.data.user : null;
      if (!user) return null;
      var rp = await sb.from("perfiles").select("nombre, es_admin").eq("id", user.id).maybeSingle();
      var perfil = rp.data || {};
      return { usuario: user, perfil: perfil, esMaster: !!perfil.es_admin };
    },
    // Pinta el estado de sesion en #s-sesion dentro de un sitio (o aula):
    // sin sesion, el enlace Ingresar; con sesion, nombre + rol en ESE
    // sitio (Master, Admin si es el dueno, Miembro, Usuario), el acceso
    // que corresponda (Administrar sitio para el dueno) y Salir.
    // Identidad visual del sitio que debe verse en TODAS sus paginas
    // (portada y detalles de producto, curso y documento): el icono
    // de la pestana (su logo), la imagen de fondo fija y el boton
    // flotante de WhatsApp. Antes cada detalle se armaba solo en la
    // portada y al entrar a un producto las tres cosas desaparecian.
    // Es idempotente: si algo ya esta puesto, no lo duplica.
    identidadSitio: function (sitio) {
      if (!sitio) return;
      // Favicon del sitio, estandar de constructores: el propio si lo
      // cargo en el constructor (con sus tamanos generados), si no su
      // logo, y si tampoco hay logo queda el set de la plataforma que
      // ya trae el HTML. Reemplaza las etiquetas de plataforma.
      var cfgFav = sitio.config || {};
      var tamsFav = cfgFav.favicon_tamanos || {};
      var urlFav = cfgFav.favicon_url || sitio.logo_url || "";
      if (urlFav) {
        document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(function (el) { el.remove(); });
        var ponerIcono = function (rel, href, sizes) {
          if (!href) return;
          var l = document.createElement("link");
          l.rel = rel; l.href = href;
          if (sizes) l.setAttribute("sizes", sizes);
          document.head.appendChild(l);
        };
        if (tamsFav["32"] || tamsFav["16"]) {
          ponerIcono("icon", tamsFav["32"], "32x32");
          ponerIcono("icon", tamsFav["16"], "16x16");
          ponerIcono("icon", tamsFav["48"], "48x48");
          ponerIcono("icon", tamsFav["192"], "192x192");
          ponerIcono("apple-touch-icon", tamsFav["180"] || urlFav, "180x180");
        } else {
          ponerIcono("icon", urlFav);
          ponerIcono("apple-touch-icon", urlFav);
        }
      }
      if (sitio.fondo_url && !document.querySelector(".s-fondo-fijo")) {
        var fondoHex = "";
        try { fondoHex = getComputedStyle(document.documentElement).getPropertyValue("--fondo").trim(); } catch (e) {}
        if (!fondoHex || fondoHex.indexOf("var(") === 0) fondoHex = "#0a0c11";
        var mq = document.documentElement.dataset.maqueta || "";
        var veloA = (mq === "premium" || mq === "aurora") ? "58%" : "84%";
        var veloB = (mq === "premium" || mq === "aurora") ? "74%" : "90%";
        var capa = document.createElement("div");
        capa.className = "s-fondo-fijo";
        capa.setAttribute("aria-hidden", "true");
        capa.style.backgroundImage = "linear-gradient(color-mix(in srgb, " + fondoHex + " " + veloA + ", transparent), color-mix(in srgb, " + fondoHex + " " + veloB + ", transparent)), url(\"" + String(TW.imgUrl(sitio.fondo_url, 1600)).replace(/"/g, "") + "\")";
        document.body.insertBefore(capa, document.body.firstChild);
      }
      if (sitio.whatsapp && !document.querySelector(".s-wa-flotante")) {
        var flot = document.createElement("a");
        flot.className = "s-wa-flotante";
        flot.href = "https://wa.me/" + String(sitio.whatsapp).replace(/[^0-9]/g, "");
        flot.target = "_blank";
        flot.rel = "noopener";
        flot.setAttribute("aria-label", "Escribir por WhatsApp");
        flot.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path fill="currentColor" stroke="none" transform="translate(6.4 6.4) scale(0.48)" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>';
        document.body.appendChild(flot);
      }
    },
    pintarSesionSitio: async function (sitio) {
      var zona = document.getElementById("s-sesion");
      if (!zona || !sb) return;
      var ses = await TW.sesion();
      if (!ses) { zona.innerHTML = '<a href="/panel.html' + (sitio && sitio.slug ? "?s=" + encodeURIComponent(sitio.slug) : "") + '" data-tw-auth>Ingresar</a>'; return; }
      var u = ses.usuario;
      var esDueno = !!(sitio && sitio.dueno_id && sitio.dueno_id === u.id);
      var rol, rolTxt;
      if (ses.esMaster) { rol = "master"; rolTxt = "Master"; }
      else if (esDueno) { rol = "admin"; rolTxt = "Admin"; }
      else {
        var rm = sitio ? await sb.from("miembros").select("usuario_id").eq("sitio_id", sitio.id).eq("usuario_id", u.id).maybeSingle() : { data: null };
        if (rm.data) { rol = "miembro"; rolTxt = "Miembro"; }
        else { rol = "usuario"; rolTxt = "Usuario"; }
      }
      var html = '<span class="s-sesion-datos"><span class="s-rol s-rol--' + rol + '">' + rolTxt + "</span></span>";
      var icoLlave = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="16" r="4.2"/><path d="M11.2 12.8L20 4"/><path d="M16.4 7.6l2.4 2.4"/><path d="M13.9 10.1l2 2"/></svg>';
      var icoUsuario = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5"/></svg>';
      if (esDueno) html += '<a class="s-sesion-ico es-llave" href="/panel.html" title="Administrar sitio" aria-label="Administrar sitio">' + icoLlave + "</a>";
      else if (ses.esMaster) html += '<a class="s-sesion-ico es-llave" href="/admin.html" title="Administración" aria-label="Administración">' + icoLlave + "</a>";
      else html += '<a class="s-sesion-ico" href="/panel.html" title="Mi panel" aria-label="Mi panel">' + icoUsuario + "</a>";
      html += '<button class="s-salir" id="s-salir-nav" type="button">Salir</button>';
      zona.innerHTML = html;
      var b = document.getElementById("s-salir-nav");
      if (b) b.addEventListener("click", async function () { await sb.auth.signOut(); location.reload(); });
    },
    // Marca de la plataforma (nombre y logo) que el Master guarda en
    // config_plataforma: pinta el nombre en .marca-nombre, reemplaza el
    // signo de fabrica (.marca-signo) por el logo si hay uno cargado y lo
    // usa como icono de la pestaña. La marca se cachea en el navegador:
    // al entrar se pinta al instante la ultima conocida (sin esperar a
    // la base) y despues se refresca con la guardada, asi ningun valor
    // de fabrica llega a verse en pantalla.
    marcaNombre: function () {
      try { var c = JSON.parse(localStorage.getItem("tw_marca") || "{}"); return (c.nombre || "").trim(); } catch (e) { return ""; }
    },
    // Contacto y redes del sitio para el pie de pagina (indice y
    // paginas de detalle): enlaces de WhatsApp y email mas los iconos
    // de las redes cargadas en sitios.redes. Devuelve "" si no hay nada.
    pieContacto: function (sitio) {
      if (!sitio) return "";
      var REDES = {
        instagram: { nombre: "Instagram", svg: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor"/>' },
        facebook: { nombre: "Facebook", svg: '<path d="M15.5 3.5H14a4 4 0 0 0-4 4V10H7.5v3.5H10v7h3.5v-7h2.6l.6-3.5h-3.2V7.8c0-.7.5-1.3 1.3-1.3h1.7z"/>' },
        tiktok: { nombre: "TikTok", svg: '<path d="M14.5 3.5v10.8a3.9 3.9 0 1 1-3.15-3.85"/><path d="M14.5 3.5c.35 2.3 1.85 3.9 4.2 4.2"/>' },
        youtube: { nombre: "YouTube", svg: '<rect x="2.8" y="6" width="18.4" height="12.5" rx="3.5"/><path d="M10.2 9.6l4.8 2.65-4.8 2.65z" fill="currentColor" stroke="none"/>' }
      };
      var ICO_WA = '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path fill="currentColor" stroke="none" transform="translate(6.4 6.4) scale(0.48)" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>';
      var ICO_MAIL = '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>';
      function chip(href, svg, texto, mail) {
        return '<a class="s-pie-link" href="' + href + '"' + (mail ? "" : ' target="_blank" rel="noopener"') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + svg + "</svg><span>" + texto + "</span></a>";
      }
      var grupos = [];
      var contacto = [];
      if (sitio.whatsapp) contacto.push(chip("https://wa.me/" + String(sitio.whatsapp).replace(/\D/g, ""), ICO_WA, "WhatsApp"));
      if (sitio.email) contacto.push(chip("mailto:" + TW.esc(sitio.email), ICO_MAIL, TW.esc(sitio.email), true));
      if (contacto.length) grupos.push('<div class="s-pie-grupo"><span class="s-pie-titulo">Contacto</span><div class="s-pie-links">' + contacto.join("") + "</div></div>");
      var redes = sitio.redes || {};
      var sociales = Object.keys(REDES).filter(function (k) { return redes[k]; }).map(function (k) {
        return chip(TW.esc(redes[k]), REDES[k].svg, REDES[k].nombre);
      }).join("");
      if (sociales) grupos.push('<div class="s-pie-grupo"><span class="s-pie-titulo">Seguinos</span><div class="s-pie-links">' + sociales + "</div></div>");
      return grupos.length ? '<div class="s-pie-bloques">' + grupos.join("") + "</div>" : "";
    },
    // Pie completo de las tiendas (indice y paginas de detalle): el
    // MISMO componente en todas — marca con descripcion y redes,
    // columna de secciones del sitio, columna de contacto y barra
    // final con legales y credito. Estandar de pie corporativo:
    // 3 columnas maximo, grilla estricta, un solo acento.
    pieSitio: function (sitio) {
      if (!sitio) return "";
      var REDES = {
        instagram: { nombre: "Instagram", svg: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor"/>' },
        facebook: { nombre: "Facebook", svg: '<path d="M15.5 3.5H14a4 4 0 0 0-4 4V10H7.5v3.5H10v7h3.5v-7h2.6l.6-3.5h-3.2V7.8c0-.7.5-1.3 1.3-1.3h1.7z"/>' },
        tiktok: { nombre: "TikTok", svg: '<path d="M14.5 3.5v10.8a3.9 3.9 0 1 1-3.15-3.85"/><path d="M14.5 3.5c.35 2.3 1.85 3.9 4.2 4.2"/>' },
        youtube: { nombre: "YouTube", svg: '<rect x="2.8" y="6" width="18.4" height="12.5" rx="3.5"/><path d="M10.2 9.6l4.8 2.65-4.8 2.65z" fill="currentColor" stroke="none"/>' }
      };
      var ICO_WA = '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path fill="currentColor" stroke="none" transform="translate(6.4 6.4) scale(0.48)" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>';
      var ICO_MAIL = '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>';
      function ico(svg) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + svg + "</svg>"; }
      var base = "/" + encodeURIComponent(sitio.slug || "");
      var redes = sitio.redes || {};
      var social = Object.keys(REDES).filter(function (k) { return redes[k]; }).map(function (k) {
        return '<a class="s-pie-soc" href="' + TW.esc(redes[k]) + '" target="_blank" rel="noopener" aria-label="' + REDES[k].nombre + '">' + ico(REDES[k].svg) + "</a>";
      }).join("");
      var desc = sitio.footer_texto || sitio.descripcion || "";
      var marca = '<div class="s-pie-marca">' +
        '<a class="s-pie-marca-cab" href="' + base + '">' +
        (sitio.logo_url ? '<img src="' + TW.esc(TW.imgUrl(sitio.logo_url, 200)) + '" alt="' + TW.esc(sitio.nombre) + '">' : "") +
        "<span>" + TW.esc(sitio.nombre) + "</span></a>" +
        (desc ? '<p class="s-pie-desc">' + TW.esc(desc.length > 180 ? desc.slice(0, 177).trim() + "…" : desc) + "</p>" : "") +
        (social ? '<div class="s-pie-social">' + social + "</div>" : "") + "</div>";
      var mod = sitio.modulos || {};
      var secs = [];
      if (mod.quienes !== false) secs.push(["Quién soy", "#quienes"]);
      if (mod.destacados) secs.push(["Destacados", "#destacados"]);
      if (mod.productos !== false) secs.push(["Productos", "#productos"]);
      if (mod.cursos !== false) secs.push(["Cursos", "#cursos"]);
      if (mod.articulos !== false) secs.push(["Artículos", "#articulos"]);
      if (mod.documentos) secs.push(["Documentos", "#documentos"]);
      if (mod.feed) secs.push(["Novedades", "#novedades"]);
      var testis = (Array.isArray(sitio.testimonios) ? sitio.testimonios : []).filter(function (t) { return t && t.imagen_url; });
      if (mod.testimonios && testis.length) secs.push(["Testimonios", "#testimonios"]);
      if (mod.contacto) secs.push(["Contacto", "#contacto"]);
      var colSecs = secs.length ? '<nav class="s-pie-col" aria-label="Secciones del sitio"><span class="s-pie-titulo">Secciones</span>' +
        '<div class="s-pie-sec-links' + (secs.length > 5 ? " es-doble" : "") + '">' +
        secs.map(function (e) { return '<a href="' + base + e[1] + '">' + e[0] + "</a>"; }).join("") + "</div></nav>" : "";
      var contacto = [];
      if (sitio.whatsapp) contacto.push('<a href="https://wa.me/' + String(sitio.whatsapp).replace(/[^0-9]/g, "") + '" target="_blank" rel="noopener">' + ico(ICO_WA) + "<span>WhatsApp</span></a>");
      if (sitio.email) contacto.push('<a href="mailto:' + TW.esc(sitio.email) + '">' + ico(ICO_MAIL) + "<span>" + TW.esc(sitio.email) + "</span></a>");
      var colContacto = contacto.length ? '<div class="s-pie-col"><span class="s-pie-titulo">Contacto</span>' + contacto.join("") + "</div>" : "";
      var anio = new Date().getFullYear();
      // Sin cursos publicados, el enlace «Cursos» del pie apunta a
      // una seccion que no existe: se retira al confirmar el dato.
      if (mod.cursos !== false && sitio.id && TW.sb) {
        TW.sb.from("cursos").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("publicado", true).then(function (r) {
          if (!r.error && !r.count) document.querySelectorAll('a[href$="#cursos"]').forEach(function (a) { a.remove(); });
        }).catch(function () {});
      }
      return '<div class="contenedor"><div class="s-pie-grid">' + marca + colSecs + colContacto + "</div>" +
        '<div class="s-pie-base"><span class="s-pie-copy">© ' + anio + " " + TW.esc(sitio.nombre) + "</span>" +
        '<span class="s-pie-legal"><a href="/terminos.html">Condiciones</a><a href="/privacidad.html">Privacidad</a></span>' +
        '<span class="s-pie-credito">Sitio creado con <a href="/index.html">' + TW.esc((TW.marcaNombre && TW.marcaNombre()) || "esta plataforma") + "</a></span></div></div>";
    },
    pintarMarca: function (nombre, logo, anterior) {
      if (nombre) {
        document.querySelectorAll(".marca-nombre").forEach(function (el) { el.textContent = nombre; });
        var viejos = ["TemploWeb", (anterior || "").trim()];
        for (var i = 0; i < viejos.length; i++) {
          if (viejos[i] && document.title.indexOf(viejos[i]) >= 0) { document.title = document.title.replace(viejos[i], nombre); break; }
        }
      }
      if (logo) {
        document.querySelectorAll(".marca-signo").forEach(function (el) {
          var img = document.createElement("img");
          img.src = logo;
          img.alt = nombre || "Emprendika";
          img.className = "marca-logo";
          el.replaceWith(img);
        });
        document.querySelectorAll(".p-marca").forEach(function (el) {
          if (el.querySelector(".marca-logo")) return;
          var img2 = document.createElement("img");
          img2.src = logo;
          img2.alt = nombre || "Emprendika";
          img2.className = "marca-logo";
          el.prepend(img2);
        });
        // El favicon de la plataforma ya va declarado en el HTML con
        // su set completo de tamanos: no se pisa con el logo suelto.
        // El splash ya trae el icono liviano de la marca: no se reemplaza por el logo completo.
      }
    },
    aplicarMarca: async function () {
      var cache = {};
      try { cache = JSON.parse(localStorage.getItem("tw_marca") || "{}"); } catch (e) { cache = {}; }
      if (cache.nombre || cache.logo) TW.pintarMarca((cache.nombre || "").trim(), (cache.logo || "").trim(), "");
      if (!sb) return;
      try {
        var r = await sb.from("config_plataforma").select("clave, valor").in("clave", ["marca_nombre", "marca_logo_url"]);
        var datos = {};
        (r.data || []).forEach(function (x) { datos[x.clave] = x.valor; });
        var nombre = (datos.marca_nombre || "").trim();
        var logo = (datos.marca_logo_url || "").trim();
        TW.pintarMarca(nombre, logo, (cache.nombre || "").trim());
        try { localStorage.setItem("tw_marca", JSON.stringify({ nombre: nombre, logo: logo })); } catch (e) {}
      } catch (e) { /* sin conexion: queda la marca cacheada */ }
    },
    // Pantalla de carga: cada pagina trae un #splash visible desde el
    // primer pintado, que tapa el destello de los valores de fabrica
    // mientras llegan los datos reales; estos helpers lo retiran cuando
    // la pagina ya pinto su contenido verdadero.
    finSplash: function () { if (window.__finSplash) window.__finSplash(); },
    // Como finSplash, pero espera a que las fuentes de la pagina esten
    // cargadas: si el splash se levanta antes, los titulos se pintan con
    // la fuente de reserva y al llegar la verdadera el contenido salta.
    // Espera maxima 1,5 s para no demorar la entrada.
    finSplashFuentes: function () {
      var listo = false;
      var levantar = function () { if (!listo) { listo = true; TW.finSplash(); } };
      try {
        // Forzar el primer calculo de estilos: recien con la pagina
        // maquetada el navegador empieza a descargar las fuentes que
        // usa; sin esto, fonts.ready puede resolverse antes de que
        // arranque ninguna descarga y el cambio de fuente (que mueve
        // titulos, botones y tarjetas) queda a la vista del visitante.
        void document.body.offsetHeight;
        if (document.fonts && document.fonts.load) {
          var cs = getComputedStyle(document.documentElement);
          var fams = [];
          ["--fuente-titulos", "--fuente-cuerpo"].forEach(function (v) {
            var f = (cs.getPropertyValue(v) || "").split(",")[0].trim();
            if (f && fams.indexOf(f) < 0) fams.push(f);
          });
          var cargas = [document.fonts.ready];
          fams.forEach(function (f) {
            [400, 500, 600, 700].forEach(function (w) {
              cargas.push(document.fonts.load(w + " 24px " + f, "Ag").catch(function () {}));
            });
            cargas.push(document.fonts.load("italic 400 16px " + f, "Ag").catch(function () {}));
          });
          Promise.all(cargas).then(levantar);
          setTimeout(levantar, 1500);
        } else levantar();
      } catch (e) { levantar(); }
    },
    // En las paginas de un sitio, la pantalla de carga adopta la
    // identidad del sitio (el fondo de su tema, su logo y su nombre)
    // apenas se lo lee de la base.
    splashSitio: function (sitio) {
      var s = document.getElementById("splash");
      if (!s || !sitio) return;
      var img = document.getElementById("splash-logo");
      if (img && sitio.logo_url) {
        // El logo se muestra recien cuando la imagen termino de cargar:
        // mostrarla a mitad de carga la pinta deformada por un instante.
        img.hidden = false;
        if (img.getAttribute("src") !== sitio.logo_url) { img.classList.remove("listo"); img.src = sitio.logo_url; }
        if (img.complete && img.naturalWidth > 0) img.classList.add("listo");
        else { img.onload = function () { img.classList.add("listo"); }; img.onerror = function () {}; }
      }
      var nom = document.getElementById("splash-nombre");
      if (nom) nom.textContent = sitio.nombre || "";
    },
    PP_MONEDAS: ["USD", "EUR", "GBP", "MXN", "CAD", "AUD", "BRL", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "ILS", "PHP", "THB", "SGD", "HKD", "NZD", "TWD"],
    paisVisitante: function () {
      // La ZONA HORARIA manda y el idioma es solo respaldo: muchisimos
      // argentinos tienen el telefono o el navegador en ingles (en-US)
      // o en "es-419" generico, y con el idioma primero un argentino
      // era detectado como extranjero y el modal le abria en PayPal
      // (reportado por Cristian el 2026-12-04). La zona horaria del
      // dispositivo, en cambio, sigue al pais real de la persona.
      try {
        var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "");
        // Argentina tiene DOCE zonas canonicas (America/Argentina/*:
        // Buenos Aires, Cordoba, Mendoza, Salta, Tucuman, Ushuaia,
        // Rio Gallegos...) y nombres heredados (America/Buenos_Aires,
        // America/Cordoba, America/Mendoza, America/Rosario): se
        // cubren todos buscando "Argentina" en el nombre + la lista.
        if (tz.indexOf("Argentina") >= 0 || tz === "America/Buenos_Aires" || tz === "America/Cordoba" || tz === "America/Mendoza" || tz === "America/Rosario") return "AR";
        var mapa = { "America/Mexico_City": "MX", "America/Bogota": "CO", "America/Santiago": "CL", "America/Lima": "PE", "America/La_Paz": "BO", "America/Asuncion": "PY", "America/Montevideo": "UY", "America/Caracas": "VE", "America/Guayaquil": "EC", "America/Panama": "PA", "America/Guatemala": "GT", "America/Tegucigalpa": "HN", "America/Managua": "NI", "America/Havana": "CU", "America/Santo_Domingo": "DO", "America/Puerto_Rico": "PR", "Europe/Madrid": "ES", "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Sao_Paulo": "BR" };
        if (mapa[tz]) return mapa[tz];
        var l = (navigator.language || "").toUpperCase().replace("_", "-");
        var partes = l.split("-");
        var reg = partes[partes.length - 1];
        if (/^[A-Z]{2}$/.test(reg)) return reg;
        return "";
      } catch (e) { return ""; }
    },
    // Pais resuelto: si ya llego el pais por IP (via /__pais), manda
    // ese; mientras tanto, la aproximacion por zona horaria.
    _paisIp: null,
    _paisTienda: "",
    paisActual: function () {
      return TW._paisIp ? TW._paisIp : TW.paisVisitante();
    },
    _consultarPaisIp: function () {
      if (TW._paisIp !== null || TW._paisConsultando) return;
      TW._paisConsultando = true;
      try {
        fetch("/__pais", { headers: { "accept": "application/json" } })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            TW._paisIp = (d && d.pais) ? String(d.pais).toUpperCase() : "";
            TW._reconciliarLineasUsd();
          })
          .catch(function () { TW._paisIp = ""; });
      } catch (e) { TW._paisIp = ""; }
    },
    _reconciliarLineasUsd: function () {
      var pais = TW.paisActual(), tienda = TW._paisTienda;
      var visible = !!pais && !!tienda && pais !== tienda;
      var lineas = document.querySelectorAll(".s-precio-usd");
      for (var i = 0; i < lineas.length; i++) lineas[i].style.display = visible ? "" : "none";
    },
    // Para el visitante extranjero: el equivalente en dolares bajo el
    // precio, como ancla en su moneda. El precio principal NO se toca
    // (es el de la tienda); esto solo aparece si el visitante es de
    // otro pais, la tienda tiene PayPal conectado y cotizacion.
    precioDolarHtml: function (sitio, monto, precioUsd, precioBase) {
      if (!sitio || !sitio.pp_conectado || !(Number(monto) > 0)) return "";
      var paisSitio = ((sitio.config || {}).pais || "").toUpperCase();
      TW._paisTienda = paisSitio;
      TW._consultarPaisIp();
      var eq = "", exacto = false;
      if (Number(precioUsd) > 0) {
        // Precio internacional cargado a mano por el dueño: es el
        // cobro exacto en dolares (sin signo de aproximado), con el
        // mismo descuento proporcional que tenga el precio local.
        var pu = Number(precioUsd);
        if (Number(precioBase) > 0) pu = pu * Number(monto) / Number(precioBase);
        eq = TW.precio(Math.round(pu * 100) / 100, "USD");
        exacto = true;
      } else {
        eq = TW.equivalente(monto, "USD", sitio.config || {});
      }
      if (!eq) return "";
      var pv = TW.paisActual();
      var visible = !!pv && paisSitio && pv !== paisSitio;
      return '<p class="s-precio-usd"' + (visible ? "" : ' style="display:none"') + '>' + (exacto ? "" : "\u2248 ") + eq + ' pagando con <img class="s-precio-usd-logo" src="https://www.google.com/s2/favicons?domain=paypal.com&sz=128" alt="" loading="lazy" onerror="this.remove()"> PayPal</p>';
    },
    // Comprime una imagen en el navegador antes de subirla: la achica al
    // maximo indicado (lado mayor) y la pasa a WebP con calidad 0.82, que
    // se ve igual y pesa mucho menos. Si el resultado pesara mas que el
    // original, o el archivo no es JPEG/PNG/WebP (un GIF animado o un SVG
    // se respetan), devuelve el archivo tal cual. Nunca lanza error.
    comprimirImagen: async function (archivo, maximo) {
      if (!archivo || !/^image\/(jpeg|png|webp)$/.test(archivo.type)) return archivo;
      var max = maximo || 1600;
      try {
        var bmp = await createImageBitmap(archivo);
        var escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
        var w = Math.max(1, Math.round(bmp.width * escala));
        var h = Math.max(1, Math.round(bmp.height * escala));
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
        if (bmp.close) bmp.close();
        var blob = await new Promise(function (res) { canvas.toBlob(res, "image/webp", 0.82); });
        var ext = ".webp";
        if (!blob) {
          blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", 0.85); });
          ext = ".jpg";
        }
        if (!blob || blob.size >= archivo.size) return archivo;
        var nombre = (archivo.name || "imagen").replace(/\.[^.]+$/, "") + ext;
        return new File([blob], nombre, { type: blob.type });
      } catch (e) { return archivo; }
    },
    // Sube un comprobante de pago a Cloudinary (ver api/firmar-comprobante.js).
    // Vale para cualquier usuario con sesion, tenga o no sitio propio.
    // Devuelve los datos de Cloudinary ({ secure_url, ... }).
    subirComprobante: async function (archivo, turnoInvitadoId) {
      if (!sb) throw new Error("Sin conexion");
      var sesion = await sb.auth.getSession();
      var token = sesion.data && sesion.data.session ? sesion.data.session.access_token : null;
      if (!token && !turnoInvitadoId) throw new Error("Sin sesion");
      var tipoRes = archivo.type.indexOf("image/") === 0 ? "image" : "raw";
      if (tipoRes === "image" && TW.comprimirImagen) archivo = await TW.comprimirImagen(archivo, 1600);
      var r = await fetch("/api/firmar-comprobante", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, token ? { "Authorization": "Bearer " + token } : {}),
        body: JSON.stringify({ resource_type: tipoRes, turno_invitado_id: turnoInvitadoId || null })
      });
      if (!r.ok) throw new Error("El servidor no firmó la subida");
      var firma = await r.json();
      var fd = new FormData();
      fd.append("file", archivo);
      fd.append("api_key", firma.api_key);
      fd.append("timestamp", firma.timestamp);
      fd.append("signature", firma.signature);
      fd.append("folder", firma.folder);
      var up = await fetch("https://api.cloudinary.com/v1_1/" + firma.cloud + "/" + tipoRes + "/upload", { method: "POST", body: fd });
      var datos = await up.json();
      if (!up.ok) throw new Error(datos.error ? datos.error.message : "La subida falló");
      return datos;
    },
    // ---- Metodos de pago ----------------------------------------------
    // Un metodo: { servicio, pais, tipo: "link"|"qr", url }. El pais es
    // un codigo de PAISES o "INT" (internacional). El sitio define su
    // pais general en sitios.config.pais. Los metodos viejos guardaban
    // ambito ("local"|"internacional") en vez de pais: normalizarMetodo
    // los convierte (local -> pais del sitio, internacional -> "INT").
    // Los generales viven en sitios.config.metodos_pago; cada producto,
    // curso o documento puede tener los suyos (columna metodos_pago) y
    // elegir con pagos_modo: "sitio" (default), "propios" o "ambos".
    PAISES: {
      AR: { nombre: "Argentina", servicios: [
        { n: "Mercado Pago", t: ["link", "qr", "datos"], c: ["CVU", "Alias", "Titular"] },
        { n: "Ualá", t: ["qr", "datos"], c: ["CVU", "Alias", "Titular"] },
        { n: "Brubank", t: ["qr", "datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Naranja X", t: ["datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Cuenta DNI", t: ["qr", "datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "BNA+", t: ["qr", "datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Personal Pay", t: ["qr", "datos"], c: ["CVU", "Alias", "Titular"] },
        { n: "Modo", t: ["qr", "datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Banco Galicia", t: ["datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Banco Macro", t: ["datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Santander", t: ["datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "BBVA", t: ["datos"], c: ["CBU", "Alias", "Titular"] },
        { n: "Transferencia / CBU", t: ["datos"], c: ["CBU o CVU", "Alias", "Titular"] }
      ] },
      CL: { nombre: "Chile", servicios: [
        { n: "Cuenta RUT / BancoEstado", t: ["datos"], c: ["RUT", "N° de cuenta", "Titular"] },
        { n: "Mach", t: ["datos"], c: ["N° de cuenta", "RUT", "Titular"] },
        { n: "Tenpo", t: ["datos"], c: ["N° de cuenta", "RUT", "Titular"] },
        { n: "Mercado Pago", t: ["link", "qr"] },
        { n: "Webpay / Transbank", t: ["link"] },
        { n: "Banco de Chile", t: ["datos"], c: ["N° de cuenta", "RUT", "Titular"] },
        { n: "Santander", t: ["datos"], c: ["N° de cuenta", "RUT", "Titular"] },
        { n: "Khipu", t: ["link"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "RUT", "Titular"] }
      ] },
      CO: { nombre: "Colombia", servicios: [
        { n: "Nequi", t: ["qr", "datos"], c: ["Número Nequi (celular)", "Titular"] },
        { n: "Daviplata", t: ["datos"], c: ["Número Daviplata (celular)", "Titular"] },
        { n: "Bancolombia", t: ["qr", "datos"], c: ["N° de cuenta", "Titular"] },
        { n: "PSE", t: ["link"] },
        { n: "Mercado Pago", t: ["link", "qr"] },
        { n: "Banco de Bogotá", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "BBVA", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      MX: { nombre: "México", servicios: [
        { n: "SPEI / Transferencia", t: ["datos"], c: ["CLABE (18 dígitos)", "Banco", "Titular"] },
        { n: "Mercado Pago", t: ["link", "qr"] },
        { n: "OXXO", t: ["link"] },
        { n: "BBVA México", t: ["datos"], c: ["CLABE", "Titular"] },
        { n: "Santander México", t: ["datos"], c: ["CLABE", "Titular"] },
        { n: "Banco Azteca", t: ["datos"], c: ["CLABE", "Titular"] },
        { n: "Clip", t: ["link"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["CLABE", "Banco", "Titular"] }
      ] },
      PE: { nombre: "Perú", servicios: [
        { n: "Yape", t: ["qr", "datos"], c: ["Número Yape (celular)", "Titular"] },
        { n: "Plin", t: ["qr", "datos"], c: ["Número Plin (celular)", "Titular"] },
        { n: "BCP", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Interbank", t: ["datos"], c: ["N° de cuenta / CCI", "Titular"] },
        { n: "BBVA Perú", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Mercado Pago", t: ["link", "qr"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta / CCI", "Titular"] }
      ] },
      UY: { nombre: "Uruguay", servicios: [
        { n: "Mercado Pago", t: ["link", "qr"] },
        { n: "Prex", t: ["datos"], c: ["N° de cuenta Prex", "Titular"] },
        { n: "OCA", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Banco República (BROU)", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Santander", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      ES: { nombre: "España", servicios: [
        { n: "Bizum", t: ["datos"], c: ["Teléfono Bizum", "Titular"] },
        { n: "Transferencia SEPA", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "BBVA", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "Santander", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "CaixaBank", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "Revolut", t: ["link", "datos"], c: ["Revtag o teléfono", "Titular"] }
      ] },
      VE: { nombre: "Venezuela", servicios: [
        { n: "Pago Móvil", t: ["datos"], c: ["Teléfono", "Banco", "Cédula", "Titular"] },
        { n: "Banco de Venezuela", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Banesco", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Mercantil", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Zelle", t: ["datos"], c: ["Correo o teléfono Zelle", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      BO: { nombre: "Bolivia", servicios: [
        { n: "Banco Unión", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "BCP Bolivia", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Tigo Money", t: ["datos"], c: ["Número Tigo Money", "Titular"] },
        { n: "QR Simple", t: ["qr"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      PY: { nombre: "Paraguay", servicios: [
        { n: "Banco Itaú", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Visión Banco", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Tigo Money", t: ["datos"], c: ["Número Tigo Money", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      EC: { nombre: "Ecuador", servicios: [
        { n: "Banco Pichincha", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Banco Guayaquil", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Produbanco", t: ["datos"], c: ["N° de cuenta", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "N° de cuenta", "Titular"] }
      ] },
      CR: { nombre: "Costa Rica", servicios: [
        { n: "SINPE Móvil", t: ["datos"], c: ["Número SINPE (teléfono)", "Titular"] },
        { n: "Banco Nacional", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "Banco de Costa Rica", t: ["datos"], c: ["IBAN", "Titular"] },
        { n: "Transferencia bancaria", t: ["datos"], c: ["Banco", "IBAN", "Titular"] }
      ] },
      INT: { nombre: "Internacional", servicios: [
        { n: "PayPal", t: ["link", "datos"], c: ["Correo de PayPal"] },
        { n: "Binance", t: ["link", "qr", "datos"], c: ["Email o UID de Binance"] },
        { n: "Wise", t: ["link", "datos"], c: ["Correo de Wise"] },
        { n: "Payoneer", t: ["datos"], c: ["Correo de Payoneer"] },
        { n: "Skrill", t: ["datos"], c: ["Correo de Skrill"] }
      ] }
    },
    // Ficha de un servicio: que formas de cobro admite (t) y, si cobra
    // por datos, que campos pedir (c). Servicios fuera del catalogo
    // («Otro» o nombres libres) admiten las tres formas.
    servicioInfo: function (cod, nombre) {
      var p = TW.PAISES[cod];
      if (p) {
        for (var i = 0; i < p.servicios.length; i++) {
          if (p.servicios[i].n === nombre) return p.servicios[i];
        }
      }
      return { n: nombre, t: ["link", "qr", "datos"], c: ["Detalle de pago", "Titular"] };
    },
    nombrePais: function (cod) {
      if (cod === "INT") return "Internacional";
      return TW.PAISES[cod] ? TW.PAISES[cod].nombre : (cod || "");
    },
    normalizarMetodo: function (m, paisSitio) {
      if (!m) return null;
      var pais = m.pais || (m.ambito === "internacional" ? "INT" : (paisSitio || "AR"));
      var tipo = m.tipo === "qr" ? "qr" : (m.tipo === "datos" ? "datos" : "link");
      var monedaM = TW.monedaDeMetodo({ moneda: m.moneda, pais: pais, servicio: m.servicio });
      if (tipo === "datos") {
        var datos = Array.isArray(m.datos) ? m.datos.filter(function (d) { return d && d.valor; }).map(function (d) { return { etiqueta: d.etiqueta || "Dato", valor: String(d.valor) }; }) : [];
        if (!datos.length) return null;
        return { servicio: m.servicio || "Otro", pais: pais, tipo: "datos", url: "", datos: datos, nota: m.nota || "", moneda: monedaM };
      }
      if (!m.url) return null;
      return { servicio: m.servicio || "Otro", pais: pais, tipo: tipo, url: m.url, nota: m.nota || "", moneda: monedaM };
    },
    metodosDeSitio: function (cfg) {
      cfg = cfg || {};
      var paisSitio = cfg.pais || "AR";
      if (Array.isArray(cfg.metodos_pago) && cfg.metodos_pago.length) {
        return cfg.metodos_pago.map(function (m) { return TW.normalizarMetodo(m, paisSitio); }).filter(Boolean);
      }
      // Legado: campos sueltos anteriores a metodos_pago.
      var out = [];
      if (cfg.pago_mp) out.push({ servicio: "Mercado Pago", ambito: "local", tipo: "link", url: cfg.pago_mp });
      if (cfg.pago_paypal) out.push({ servicio: "PayPal", ambito: "internacional", tipo: "link", url: cfg.pago_paypal });
      var qrs = Array.isArray(cfg.pagos_qr) ? cfg.pagos_qr : (cfg.pago_qr ? [{ servicio: "", url: cfg.pago_qr }] : []);
      qrs.forEach(function (q) {
        if (!q || !q.url) return;
        var inter = ["Binance", "PayPal", "Wise"].indexOf(q.servicio) >= 0;
        out.push({ servicio: q.servicio || "QR", ambito: inter ? "internacional" : "local", tipo: "qr", url: q.url });
      });
      return out.map(function (m) { return TW.normalizarMetodo(m, paisSitio); }).filter(Boolean);
    },
    metodosEfectivos: function (item, cfg) {
      cfg = cfg || {};
      var paisSitio = cfg.pais || "AR";
      var propios = item && Array.isArray(item.metodos_pago) ? item.metodos_pago.map(function (m) { return TW.normalizarMetodo(m, paisSitio); }).filter(Boolean) : [];
      var modo = (item && item.pagos_modo) || "sitio";
      if (modo === "propios") return propios;
      if (modo === "ambos") return TW.metodosDeSitio(cfg).concat(propios);
      return TW.metodosDeSitio(cfg);
    },
    // Un producto se puede pagar por adelantado si es digital, si el
    // sitio habilito el pago anticipado para su tipo (config
    // pago_anticipado_fisicos / pago_anticipado_servicios) o si el
    // producto mismo lo permite (pago_anticipado). Los demas se venden
    // por WhatsApp: el vendedor confirma el stock o pasa el presupuesto
    // antes de cobrar, y nadie paga por algo que no esta o no se cotizo.
    // Registro de visitas para las estadisticas del sitio: sin
    // datos del visitante (ni IP ni navegador), una vez por sesion
    // y por pagina. keepalive para que el registro salga aunque el
    // visitante cierre o siga a otra pagina.
    registrarVisita: function (sitioId, tipo, itemId) {
      try {
        if (sitioId === undefined || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON) return;
        var claveEv = "tw_ev_" + (sitioId || "plataforma") + "_" + tipo + "_" + (itemId || "");
        if (sessionStorage.getItem(claveEv)) return;
        sessionStorage.setItem(claveEv, "1");
        fetch(cfg.SUPABASE_URL + "/rest/v1/eventos", {
          method: "POST", keepalive: true,
          headers: { "apikey": cfg.SUPABASE_ANON, "Authorization": "Bearer " + cfg.SUPABASE_ANON, "Content-Type": "application/json", "Prefer": "return=minimal" },
          body: JSON.stringify({ sitio_id: sitioId, tipo: tipo, item_id: itemId || null })
        }).catch(function () {});
      } catch (e) {}
    },
    // ---------- Afiliados: captura del ?ref= y resolucion ----------
    // El codigo viaja en el enlace (?ref=); se guarda 30 dias en el
    // navegador (ultimo click) y se resuelve contra la base: solo
    // afiliados aprobados de programas activos. El click se cuenta
    // como evento 'ref' (una vez por sesion).
    refGuardado: function () {
      try {
        var raw = localStorage.getItem("tw_ref");
        if (!raw) return null;
        var d = JSON.parse(raw);
        if (!d || !d.codigo || !d.ts || (Date.now() - d.ts) > 30 * 24 * 3600 * 1000) return null;
        return d;
      } catch (e) { return null; }
    },
    capturarRef: function () {
      try {
        var codigo = new URLSearchParams(location.search).get("ref");
        if (!codigo) return;
        codigo = String(codigo).trim().slice(0, 60);
        if (!codigo) return;
        var previo = TW.refGuardado();
        if (!previo || previo.codigo !== codigo) {
          localStorage.setItem("tw_ref", JSON.stringify({ codigo: codigo, ts: Date.now() }));
          localStorage.removeItem("tw_ref_data");
        }
        TW.resolverRefActual();
      } catch (e) {}
    },
    refCacheSync: function () {
      try {
        var g = TW.refGuardado();
        if (!g) return null;
        var raw = localStorage.getItem("tw_ref_data");
        if (!raw) return null;
        var c = JSON.parse(raw);
        return c && c.codigo === g.codigo ? c.data : null;
      } catch (e) { return null; }
    },
    resolverRefActual: function () {
      var g = TW.refGuardado();
      if (!g) return Promise.resolve(null);
      var cache = TW.refCacheSync();
      if (cache) return Promise.resolve(cache);
      if (!TW.sb) return Promise.resolve(null);
      return TW.sb.rpc("resolver_ref", { p_codigo: g.codigo }).then(function (r) {
        var d = r && r.data && r.data.ok ? r.data : null;
        if (d) {
          d.codigo = g.codigo;
          try { localStorage.setItem("tw_ref_data", JSON.stringify({ codigo: g.codigo, data: d })); } catch (e) {}
          if (TW.registrarVisita) TW.registrarVisita(d.scope === "sitio" ? d.sitio_id : null, "ref", d.afiliado_id);
        }
        return d;
      }, function () { return null; });
    },
    // Aplica un codigo de afiliado escrito a mano por el comprador:
    // equivale a haber llegado por el enlace (queda guardado 30 dias).
    aplicarCodigoManual: function (codigo) {
      codigo = String(codigo || "").trim().toLowerCase();
      if (!codigo) return Promise.resolve(null);
      return TW.sb.rpc("resolver_ref", { p_codigo: codigo }).then(function (r) {
        var d = r.data;
        if (!d || !d.ok) return null;
        d.codigo = codigo;
        try {
          localStorage.setItem("tw_ref", JSON.stringify({ codigo: codigo, ts: Date.now() }));
          localStorage.setItem("tw_ref_data", JSON.stringify(d));
        } catch (e) {}
        return d;
      }).catch(function () { return null; });
    },
    campoCodigoHtml: function (sitioId) {
      return '<div class="s-codigo-af"><button type="button" class="s-codigo-toggle" onclick="var c = this.nextElementSibling; c.hidden = !c.hidden;">¿Tenés un código de afiliado?</button>' +
        '<div class="s-codigo-cuerpo" hidden><div class="s-codigo-fila"><input type="text" id="cod-af" placeholder="Escribí el código" autocomplete="off">' +
        '<button type="button" class="btn btn-fantasma" onclick="TW.aplicarCodigoDesdePagina(this, \'' + sitioId + '\')">Aplicar</button></div>' +
        '<p class="s-codigo-msg"></p></div></div>';
    },
    aplicarCodigoDesdePagina: function (btn, sitioId) {
      var wrap = btn.closest(".s-codigo-af");
      var msg = wrap.querySelector(".s-codigo-msg");
      return TW.aplicarCodigoManual(wrap.querySelector("input").value).then(function (d) {
        if (!d) { msg.textContent = "Ese código no es válido."; return; }
        if (d.scope !== "sitio" || d.sitio_id !== sitioId) { msg.textContent = "Ese código no aplica en este sitio."; return; }
        msg.textContent = Number(d.descuento_pct) > 0 ? "¡Código aplicado! Tenés " + d.descuento_pct + "% de descuento." : "¡Código aplicado!";
        setTimeout(function () { location.reload(); }, 900);
      });
    },
    refParaSitio: function (sitioId) {
      var d = TW.refCacheSync();
      return d && d.scope === "sitio" && d.sitio_id === sitioId ? d : null;
    },
    // Al iniciar sesion, si el usuario llego por un afiliado de la
    // plataforma, su cuenta queda referida para siempre.
    vincularReferido: function (usuarioId) {
      return TW.resolverRefActual().then(function (d) {
        if (!d || d.scope !== "plataforma" || !usuarioId || !TW.sb) return;
        return TW.sb.from("perfiles").update({ referido_afiliado_id: d.afiliado_id })
          .eq("id", usuarioId).is("referido_afiliado_id", null)
          .then(function () {}, function () {});
      });
    },
    // Planes de la plataforma. El Basico limita modulos (cursos,
    // documentos y articulos); las plantillas son todas en todos los
    // planes. plan_vence en el pasado = sitio en pausa.
    PLANES: {
      basico: { nombre: "Básico", excluye: ["cursos", "documentos", "articulos"] },
      premium: { nombre: "Premium", excluye: [] },
      pro: { nombre: "Pro", excluye: [] }
    },
    planDe: function (sitio) {
      return TW.PLANES[(sitio && sitio.plan) || "premium"] || TW.PLANES.premium;
    },
    // Configuracion completa de cada plan, editable desde el admin
    // (clave «planes_config» de config_plataforma): precio, modulos,
    // productos digitales y limites por seccion. Estos son los
    // valores de fabrica; lo guardado en la base manda.
    PLANES_DEF: {
      basico: { nombre: "Básico", precio: 8000, modulos: { productos: true, servicios: true, cursos: false, documentos: false, articulos: false, promociones: true, feed: true }, digitales: false, landing: false, limites: { productos: null, servicios: null, cursos: null, documentos: null, articulos: null, promociones: null, feed: null, alumnos: 0, manuales: 0 } },
      premium: { nombre: "Premium", precio: 16000, modulos: { productos: true, servicios: true, cursos: true, documentos: true, articulos: true, promociones: true, feed: true }, digitales: true, landing: true, limites: { productos: null, servicios: null, cursos: null, documentos: null, articulos: null, promociones: null, feed: null, alumnos: 500, manuales: 20 } },
      pro: { nombre: "Pro", precio: 40000, modulos: { productos: true, servicios: true, cursos: true, documentos: true, articulos: true, promociones: true, feed: true }, digitales: true, landing: true, limites: { productos: null, servicios: null, cursos: null, documentos: null, articulos: null, promociones: null, feed: null, alumnos: 5000, manuales: 100 } }
    },
    // Claves de módulos con interruptor por plan y de límites por plan.
    MODULOS_PLAN: ["productos", "servicios", "cursos", "documentos", "articulos", "promociones", "feed"],
    LIMITES_PLAN: ["productos", "servicios", "cursos", "documentos", "articulos", "promociones", "feed", "alumnos", "manuales"],
    PLANES_BASE: ["basico", "premium", "pro"],
    // Plantilla de un plan personalizado recién creado desde el admin.
    PLAN_NUEVO_DEF: { nombre: "", precio: 0, modulos: { productos: true, servicios: true, cursos: true, documentos: true, articulos: true, promociones: true, feed: true }, digitales: true, landing: false, limites: { productos: null, servicios: null, cursos: null, documentos: null, articulos: null, promociones: null, feed: null, alumnos: null, manuales: null } },
    listaPlanes: function () {
      return TW.planesLista || TW.PLANES_BASE.slice();
    },
    nombrePlan: function (plan) {
      var c = (TW.planesCfg && TW.planesCfg[plan]) || TW.PLANES_DEF[plan];
      return (c && c.nombre) || (TW.PLANES[plan] && TW.PLANES[plan].nombre) || plan || "";
    },
    planesCfg: null,
    cargarPlanes: async function () {
      if (TW.planesCfg) return TW.planesCfg;
      var def = JSON.parse(JSON.stringify(TW.PLANES_DEF));
      try {
        var r = await TW.sb.from("config_plataforma").select("clave, valor").in("clave", ["planes_config", "planes_precios", "mp_planes_activo", "paypal_planes_activo", "planes_precios_usd", "planes_periodos"]);
        var filasC = {};
        (r.data || []).forEach(function (f) { filasC[f.clave] = f.valor; });
        TW.mpPlanesActivo = String(filasC.mp_planes_activo || "true").trim() !== "false";
        TW.paypalPlanesActivo = String(filasC.paypal_planes_activo || "true").trim() !== "false";
        TW.planesUSD = {};
        try { TW.planesUSD = JSON.parse(filasC.planes_precios_usd || "{}") || {}; } catch (e4) {}
        TW.planesPeriodos = {};
        try { TW.planesPeriodos = JSON.parse(filasC.planes_periodos || "{}") || {}; } catch (e5) {}
        var guardada = null, preciosViejos = null;
        try { guardada = JSON.parse(filasC.planes_config || "null"); } catch (e) {}
        try { preciosViejos = JSON.parse(filasC.planes_precios || "null"); } catch (e2) {}
        var claves = TW.PLANES_BASE.slice();
        if (guardada) Object.keys(guardada).forEach(function (k) { if (claves.indexOf(k) < 0) claves.push(k); });
        claves.forEach(function (pk) {
          var g = (guardada && guardada[pk]) || {};
          var d = def[pk] || (def[pk] = JSON.parse(JSON.stringify(TW.PLAN_NUEVO_DEF)));
          if (typeof g.nombre === "string" && g.nombre.trim()) d.nombre = g.nombre.trim();
          if (typeof g.precio === "number") d.precio = g.precio;
          else if (preciosViejos && typeof preciosViejos[pk] === "number") d.precio = preciosViejos[pk];
          if (g.modulos) TW.MODULOS_PLAN.forEach(function (m) { if (typeof g.modulos[m] === "boolean") d.modulos[m] = g.modulos[m]; });
          if (typeof g.digitales === "boolean") d.digitales = g.digitales;
          if (typeof g.landing === "boolean") d.landing = g.landing;
          if (g.limites) TW.LIMITES_PLAN.forEach(function (m) {
            var v = g.limites[m];
            d.limites[m] = (v === null || v === undefined || v === "") ? null : Math.max(0, Number(v) || 0);
          });
          // Registro público de planes (nombre visible y módulos
          // excluidos) para planDe, planDelSitio y las etiquetas.
          TW.PLANES[pk] = { nombre: d.nombre || pk, excluye: TW.MODULOS_PLAN.filter(function (m) { return !d.modulos[m]; }) };
        });
        TW.planesLista = claves;
      } catch (e3) {}
      TW.planesCfg = def;
      return def;
    },
    cfgPlan: function (plan) {
      var base = TW.planesCfg || TW.PLANES_DEF;
      return base[plan] || base.premium;
    },
    // Precio de un plan para un período en meses (1, 3, 6 o 12).
    // Devuelve { ars, usd, meses, dias, dto } o null si ese período
    // no está cargado para el plan (no se ofrece).
    precioPlanPeriodo: function (plan, meses) {
      meses = Number(meses) || 1;
      var d = TW.cfgPlan(plan);
      var arsMes = Number(d.precio) || 0;
      var usdMes = Number((TW.planesUSD || {})[plan]) || 0;
      if (meses === 1) {
        if (!(arsMes > 0)) return null;
        return { ars: arsMes, usd: usdMes, meses: 1, dias: 30, dto: 0 };
      }
      var per = ((TW.planesPeriodos || {})[plan] || {})[String(meses)];
      if (!per || !(Number(per.ars) > 0)) return null;
      var dto = arsMes > 0 ? Math.max(0, Math.round((1 - Number(per.ars) / (arsMes * meses)) * 100)) : 0;
      return { ars: Number(per.ars), usd: Number(per.usd) || 0, meses: meses, dias: meses * 30, dto: dto };
    },
    etiquetaPeriodo: function (meses) {
      meses = Number(meses) || 1;
      return meses === 1 ? "Mensual" : meses === 3 ? "Trimestral" : meses === 6 ? "Semestral" : meses === 12 ? "Anual" : (meses + " meses");
    },
    etiquetaPeriodoCorta: function (meses) {
      meses = Number(meses) || 1;
      return meses === 1 ? " /mes" : meses === 12 ? " /año" : (" / " + meses + " meses");
    },
    // ---------- Landing de ventas por ítem (Opción B, 2026-12-04) ----------
    // Página larga de alta conversión ELEGIBLE por ítem en el panel
    // («Estilo de página: Landing de ventas»); solo se aplica en
    // sitios Premium/Pro y nunca reemplaza a la clásica por defecto.
    esLandingItem: function (sitio, item) {
      if (!(item && item.estilo_pagina === "landing" && sitio)) return false;
      // Con la config de planes cargada manda el interruptor «landing»
      // del plan del sitio (incluye planes personalizados); sin cargar,
      // vale la regla histórica Premium/Pro.
      if (TW.planesCfg) return !!TW.cfgPlan(sitio.plan || "premium").landing;
      return sitio.plan === "premium" || sitio.plan === "pro";
    },
    promesaLandingHtml: function (item) {
      return item && item.landing_promesa ? '<p class="ld-promesa">' + TW.esc(item.landing_promesa) + "</p>" : "";
    },
    // Titulo y descripcion SEO en la vista humana: el JS no pisa
    // con el generico lo que el dueno cargo en seo_titulo /
    // seo_descripcion (lo mismo que ya inyecta el middleware).
    aplicarSeo: function (titulo, descripcion) {
      if (titulo) document.title = titulo;
      if (!descripcion) return;
      var poner = function (sel, attr) {
        var el = document.head.querySelector(sel);
        if (el) el.setAttribute(attr, descripcion);
      };
      poner('meta[name="description"]', "content");
      poner('meta[property="og:description"]', "content");
      poner('meta[name="twitter:description"]', "content");
      if (titulo) {
        var ogT = document.head.querySelector('meta[property="og:title"]');
        if (ogT) ogT.setAttribute("content", titulo);
        var twT = document.head.querySelector('meta[name="twitter:title"]');
        if (twT) twT.setAttribute("content", titulo);
      }
    },
    // FAQ sola, para la pagina clasica: si el dueno cargo preguntas
    // frecuentes se ven igual, no solo en la landing de ventas
    // (y el FAQPage del middleware refleja contenido visible).
    faqLandingHtml: function (item) {
      if (!item || item.landing_ver_faq === false || !item.landing_faq) return "";
      var faq = String(item.landing_faq).split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
      if (!faq.length) return "";
      return '<section class="ld-sec"><h2>Preguntas frecuentes</h2>' + faq.map(function (b) {
        var ls = b.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        var preg = ls[0] || "";
        var resp = ls.slice(1).join("\n");
        return '<details class="ld-faq"><summary>' + TW.esc(preg) + "</summary>" + (resp ? '<div class="ld-faq-r">' + TW.textoRico(resp) + "</div>" : "") + "</details>";
      }).join("") + "</section>";
    },
    // Testimonios de la landing: acepta el JSON estructurado
    // [{texto, nombre, foto}] que guarda el editor nuevo y el
    // formato texto legado (bloques separados por linea en blanco,
    // nombre en la ultima linea).
    testimoniosDe: function (valor) {
      var norm = function (t) {
        t = t || {};
        return { texto: String(t.texto || "").trim(), nombre: String(t.nombre || "").trim(), foto: String(t.foto || "").trim() };
      };
      if (Array.isArray(valor)) return valor.map(norm).filter(function (t) { return t.texto; });
      var txt = String(valor || "").trim();
      if (!txt) return [];
      if (txt.charAt(0) === "[") {
        try { var arr = JSON.parse(txt); if (Array.isArray(arr)) return arr.map(norm).filter(function (t) { return t.texto; }); } catch (e) {}
      }
      return txt.split(/\n\s*\n/).map(function (b) {
        var ls = b.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        if (!ls.length) return null;
        return { texto: ls.length > 1 ? ls.slice(0, -1).join(" ") : ls[0], nombre: ls.length > 1 ? ls[ls.length - 1] : "", foto: "" };
      }).filter(Boolean);
    },
    bloquesLandingHtml: function (item) {
      if (!item) return "";
      var lineas = function (t) { return String(t || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean); };
      var h = "";
      var ben = lineas(item.landing_beneficios);
      if (item.landing_ver_beneficios !== false && ben.length) h += '<section class="ld-sec"><h2>Beneficios</h2><ul class="ld-checks">' + ben.map(function (x) { return "<li>" + TW.esc(x) + "</li>"; }).join("") + "</ul></section>";
      var inc = lineas(item.landing_incluye);
      if (item.landing_ver_incluye !== false && inc.length) h += '<section class="ld-sec"><h2>Qué incluye</h2><ul class="ld-checks">' + inc.map(function (x) { return "<li>" + TW.esc(x) + "</li>"; }).join("") + "</ul></section>";
      var tes = TW.testimoniosDe(item.landing_testimonios);
      if (item.landing_ver_testimonios !== false && tes.length) h += '<section class="ld-sec"><h2>Lo que dicen quienes ya lo probaron</h2><div class="ld-testis">' + tes.map(function (t) {
        var ini = t.nombre ? t.nombre.split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join("").toUpperCase() : "\u201D";
        var avatar = t.foto ? '<img class="ld-testi-foto" src="' + TW.esc(t.foto) + '" alt="' + TW.esc(t.nombre || "") + '">' : '<span class="ld-testi-ini" aria-hidden="true">' + TW.esc(ini) + "</span>";
        return '<figure class="ld-testi"><div class="ld-testi-cab">' + avatar + (t.nombre ? "<figcaption>" + TW.esc(t.nombre) + "</figcaption>" : "") + "</div><blockquote>" + TW.esc(t.texto) + "</blockquote></figure>";
      }).join("") + "</div></section>";
      if (item.landing_ver_garantia !== false && item.landing_garantia) h += '<section class="ld-sec ld-garantia"><h2>\u{1F6E1}️ Garantía</h2><div class="ld-garantia-txt">' + TW.textoRico(item.landing_garantia) + "</div></section>";
      h += TW.faqLandingHtml(item);
      return h;
    },
    ctaFinalLandingHtml: function (precioTxt) {
      return '<section class="ld-cta">' + (precioTxt ? '<p class="ld-cta-precio">' + TW.esc(precioTxt) + "</p>" : "") + '<button type="button" class="btn btn-acento ld-ir-arriba">Quiero empezar ahora</button><p class="ld-cta-nota">Acceso inmediato al confirmarse el pago.</p></section>';
    },
    planLimite: function (sitio, tabla) {
      var l = TW.cfgPlan((sitio && sitio.plan) || "premium").limites || {};
      var v = l[tabla];
      return (v === null || v === undefined) ? null : Number(v);
    },
    sitioPausado: function (sitio) {
      return !!(sitio && sitio.plan_vence && new Date(sitio.plan_vence).getTime() < Date.now());
    },
    cobrable: function (p, cfg) {
      if (!p) return true;
      if (p.tipo === "servicio") {
        // En servicios manda SOLO el modo del boton: «pago» cobra
        // (con turnos: reservar y pagar; sin turnos: pago anticipado
        // en la pagina). Los modos de WhatsApp no cobran. Ya no
        // intervienen el pago_anticipado del item ni el del sitio.
        return (p.turnos_modo || "pago") === "pago";
      }
      if (p.pago_anticipado) return true;
      if (p.tipo === "fisico") return !!(cfg && cfg.pago_anticipado_fisicos);
      return true;
    },
    // El link de pago propio del item solo manda si el item usa
    // metodos personalizados (pagos_modo «propios» o «ambos»). Con
    // «los del sitio», el cobro va por los metodos generales del
    // sitio y el link del item no aparece en ninguna pantalla.
    linkPagoEfectivo: function (p) {
      if (!p || !p.link_pago) return null;
      var modo = p.pagos_modo || "sitio";
      return (modo === "propios" || modo === "ambos") ? p.link_pago : null;
    },
    // Texto del boton principal de un servicio: el del item si lo tiene,
    // si no el del sitio, si no el de siempre. Ese boton abre WhatsApp.
    textoBotonServicio: function (sitio, prod) {
      var t = (prod && prod.boton_texto) || (sitio && sitio.config && sitio.config.texto_boton_servicio) || "";
      if (String(t).trim()) return String(t).trim();
      // Servicio cobrable (modo «pago»): el camino es reservar/pagar,
      // nunca WhatsApp. Con turnos abre la reserva; sin turnos, el
      // pago anticipado en la pagina.
      if (prod && (prod.turnos_modo || "pago") === "pago") return prod.turnos ? "Reservar turno" : "Pagar";
      return "Consultar por WhatsApp";
    },
    // Campo de telefono internacional con selector de pais (bandera +
    // codigo automatico), sin librerias. Hispanohablantes primero.
    PAISES_TEL: [["AR","Argentina","54","\u{1F1E6}\u{1F1F7}","11 5555-5555"],["MX","México","52","\u{1F1F2}\u{1F1FD}","55 5555 5555"],["ES","España","34","\u{1F1EA}\u{1F1F8}","612 34 56 78"],["CO","Colombia","57","\u{1F1E8}\u{1F1F4}","300 1234567"],["CL","Chile","56","\u{1F1E8}\u{1F1F1}","9 1234 5678"],["PE","Perú","51","\u{1F1F5}\u{1F1EA}","987 654 321"],["UY","Uruguay","598","\u{1F1FA}\u{1F1FE}","99 123 456"],["PY","Paraguay","595","\u{1F1F5}\u{1F1FE}","981 123456"],["BO","Bolivia","591","\u{1F1E7}\u{1F1F4}","70123456"],["VE","Venezuela","58","\u{1F1FB}\u{1F1EA}","412 1234567"],["EC","Ecuador","593","\u{1F1EA}\u{1F1E8}","99 123 4567"],["GT","Guatemala","502","\u{1F1EC}\u{1F1F9}","5555 5555"],["CU","Cuba","53","\u{1F1E8}\u{1F1FA}","5 1234567"],["DO","Rep. Dominicana","1","\u{1F1E9}\u{1F1F4}","809 555 5555"],["PA","Panamá","507","\u{1F1F5}\u{1F1E6}","6123-4567"],["CR","Costa Rica","506","\u{1F1E8}\u{1F1F7}","8888 8888"],["SV","El Salvador","503","\u{1F1F8}\u{1F1FB}","7012 3456"],["HN","Honduras","504","\u{1F1ED}\u{1F1F3}","9999-9999"],["NI","Nicaragua","505","\u{1F1F3}\u{1F1EE}","8888 8888"],["PR","Puerto Rico","1","\u{1F1F5}\u{1F1F7}","787 555 5555"],["BR","Brasil","55","\u{1F1E7}\u{1F1F7}","11 95555-5555"],["US","Estados Unidos","1","\u{1F1FA}\u{1F1F8}","555 555 5555"],["CA","Canadá","1","\u{1F1E8}\u{1F1E6}","555 555 5555"],["PT","Portugal","351","\u{1F1F5}\u{1F1F9}","912 345 678"],["IT","Italia","39","\u{1F1EE}\u{1F1F9}","312 345 6789"],["FR","Francia","33","\u{1F1EB}\u{1F1F7}","6 12 34 56 78"],["DE","Alemania","49","\u{1F1E9}\u{1F1EA}","151 23456789"],["GB","Reino Unido","44","\u{1F1EC}\u{1F1E7}","7400 123456"]],
    _telCache: {},
    campoTelefonoHtml: function (id, paisSitio, etiqueta, ayuda) {
      var def = "AR";
      TW.PAISES_TEL.forEach(function (p) { if (p[0] === paisSitio) def = p[0]; });
      var cache = TW._telCache[id] || {};
      var sel = cache.pais || def;
      var ej = "";
      var opciones = TW.PAISES_TEL.map(function (p) {
        if (p[0] === sel) ej = p[4];
        return '<option value="' + p[0] + '" data-codigo="' + p[2] + '" data-ejemplo="' + p[4] + '"' + (p[0] === sel ? " selected" : "") + ">" + p[3] + " +" + p[2] + " · " + p[1] + "</option>";
      }).join("");
      return '<div class="tw-tel-zona"><label class="tw-tel-et" for="' + id + '">' + TW.esc(etiqueta || "Tu WhatsApp") + "</label>" +
        '<div class="tw-tel"><select class="tw-tel-pais" id="' + id + '-pais" aria-label="País y código de área">' + opciones + "</select>" +
        '<input type="tel" class="tw-tel-num" id="' + id + '" inputmode="tel" autocomplete="tel-national" placeholder="' + TW.esc(ej) + '" value="' + TW.esc(cache.numero || "") + '"></div>' +
        '<p class="tw-tel-ayuda">' + TW.esc(ayuda || "Elegí tu país y escribí tu número sin el código: lo agregamos solo.") + "</p></div>";
    },
    conectarCampoTelefono: function (raiz) {
      if (!raiz) return;
      raiz.querySelectorAll(".tw-tel").forEach(function (zona) {
        var sel = zona.querySelector(".tw-tel-pais"), num = zona.querySelector(".tw-tel-num");
        if (!sel || !num) return;
        function guardar() { TW._telCache[num.id] = { pais: sel.value, numero: num.value }; }
        sel.addEventListener("change", function () {
          var op = sel.options[sel.selectedIndex];
          if (op) num.placeholder = op.dataset.ejemplo || "";
          guardar(); num.focus();
        });
        num.addEventListener("input", guardar);
      });
    },
    // Devuelve { ok, valor: "+54911...", error } con el numero
    // internacional completo listo para guardar.
    telefonoInternacional: function (raiz, id) {
      var sel = raiz.querySelector("#" + id + "-pais"), num = raiz.querySelector("#" + id);
      if (!sel || !num) return { ok: false, error: "Dejá tu WhatsApp para que te confirmen el turno." };
      var op = sel.options[sel.selectedIndex];
      var codigo = op ? op.dataset.codigo : "54";
      var digitos = num.value.replace(/\D/g, "");
      if (digitos.indexOf("00") === 0) digitos = digitos.slice(2);
      if (digitos.indexOf(codigo) === 0 && digitos.length >= codigo.length + 8) digitos = digitos.slice(codigo.length);
      if (digitos.charAt(0) === "0") digitos = digitos.replace(/^0+/, "");
      if (sel.value === "AR") {
        // Formato movil con 15: 0 + area + 15 + abonado (12 digitos tras sacar el 0).
        // El 15 va tras el area (2 a 4 digitos); sin el quedan los 10 del numero nacional.
        if (digitos.length === 13 && digitos.charAt(0) === "9") digitos = digitos.slice(1);
        if (digitos.length === 12) {
          for (var pos = 2; pos <= 4; pos++) {
            if (digitos.slice(pos, pos + 2) === "15") { digitos = digitos.slice(0, pos) + digitos.slice(pos + 2); break; }
          }
        }
        // WhatsApp argentino: el movil internacional lleva 9 tras el 54.
        if (digitos.length === 10 && digitos.charAt(0) !== "9") digitos = "9" + digitos;
      }
      if (digitos.length < 7) return { ok: false, error: "Ese número parece incompleto: revisá tu WhatsApp, sin el código de país." };
      if (digitos.length > 12 || codigo.length + digitos.length > 15) return { ok: false, error: "Ese número parece demasiado largo: escribilo sin el código de país." };
      TW._telCache[id] = { pais: sel.value, numero: num.value };
      return { ok: true, valor: "+" + codigo + digitos };
    },
    // Dominio de cada servicio para traer su icono (favicon). Si el
    // servicio no esta en el mapa, se muestra la inicial como icono.
    LOGOS_METODO: { "Mercado Pago": "mercadopago.com.ar", "Cuenta DNI": "bancoprovincia.com.ar", "BNA+": "bna.com.ar", "Ualá": "uala.com.ar", "Brubank": "brubank.com", "Naranja X": "naranjax.com", "Personal Pay": "personalpay.com.ar", "Banco Galicia": "galicia.com.ar", "Banco Macro": "macro.com.ar", "Santander": "santander.com.ar", "BBVA": "bbva.com.ar", "Modo": "modo.com.ar", "Binance": "binance.com", "PayPal": "paypal.com", "Wise": "wise.com", "Payoneer": "payoneer.com", "Skrill": "skrill.com", "Cuenta RUT / BancoEstado": "bancoestado.cl", "Mach": "somosmach.cl", "Tenpo": "tenpo.cl", "Webpay / Transbank": "transbank.cl", "Banco de Chile": "bancochile.cl", "Khipu": "khipu.com", "Nequi": "nequi.com.co", "Daviplata": "daviplata.com", "Bancolombia": "bancolombia.com", "PSE": "pse.com.co", "Banco de Bogotá": "bancodebogota.com", "OXXO": "oxxo.com", "BBVA México": "bbva.mx", "Santander México": "santander.com.mx", "Banco Azteca": "bancoazteca.com.mx", "Clip": "clip.mx", "Yape": "yape.com.pe", "Plin": "plin.pe", "BCP": "viabcp.com", "Interbank": "interbank.pe", "BBVA Perú": "bbva.pe", "Prex": "prexcard.com", "OCA": "oca.com.uy", "Banco República (BROU)": "brou.com.uy", "Bizum": "bizum.es", "CaixaBank": "caixabank.es", "Revolut": "revolut.com", "Banco de Venezuela": "banvenez.com", "Banesco": "banesco.com", "Mercantil": "mercantilbanco.com", "Zelle": "zellepay.com", "Banco Unión": "bancounion.com.bo", "Tigo Money": "tigo.com", "Banco Itaú": "itau.com.py", "Visión Banco": "visionbanco.com", "Banco Pichincha": "pichincha.com", "Banco Guayaquil": "bancoguayaquil.com", "Produbanco": "produbanco.com.ec", "Banco Nacional": "bncr.fi.cr", "Banco de Costa Rica": "bancobcr.com" },
    logoMetodoHtml: function (servicio) {
      var dom = TW.LOGOS_METODO[servicio || ""];
      return '<span class="s-pago-ico"><span class="s-pago-letra">' + TW.esc((servicio || "?").trim().charAt(0).toUpperCase() || "?") + "</span>" +
        (dom ? '<img src="https://www.google.com/s2/favicons?domain=' + dom + '&sz=128" alt="" loading="lazy" onerror="this.remove()">' : "") + "</span>";
    },
    // HTML de un grupo de metodos: botones para los links y figuras con
    // el nombre del servicio para los QR. Cada metodo lleva su icono.
    htmlMetodosGrupo: function (metodos, ctx) {
      var notasDe = function (lista) {
        return lista.filter(function (m) { return m.nota; }).map(function (m) {
          return '<p class="s-metodo-nota"><strong>' + TW.esc(m.servicio || "Nota") + ":</strong> " + TW.esc(m.nota) + "</p>";
        }).join("");
      };
      // Chip con la moneda del metodo y, si el dueno cargo cotizacion
      // y hay un monto en juego, el equivalente a pagar en esa moneda.
      var chipDe = function (m) {
        var cod = TW.monedaDeMetodo(m);
        return ' <span class="s-pago-moneda">' + TW.esc(cod) + "</span>";
      };
      var eqDe = function (m) {
        if (!ctx || !ctx.cfg) return "";
        var eq = TW.equivalente(ctx.monto, TW.monedaDeMetodo(m), ctx.cfg);
        return eq ? '<p class="s-metodo-eq">Pagás ≈ <strong>' + TW.esc(eq) + "</strong></p>" : "";
      };
      var links = metodos.filter(function (m) { return m.tipo !== "qr" && m.tipo !== "datos"; });
      var qrs = metodos.filter(function (m) { return m.tipo === "qr"; });
      var conDatos = metodos.filter(function (m) { return m.tipo === "datos"; });
      return (links.length ? '<div class="s-pagos-btns">' + links.map(function (m) {
        return '<a class="btn s-pago-btn" href="' + TW.esc(m.url) + '" target="_blank" rel="noopener">' + TW.logoMetodoHtml(m.servicio) + "<span>" + TW.esc(m.servicio || "Pagar") + "</span>" + chipDe(m) + "</a>" + eqDe(m);
      }).join("") + "</div>" + notasDe(links) : "") +
      (qrs.length ? '<div class="s-qrs">' + qrs.map(function (m) {
        return '<figure class="s-qr-item"><figcaption>' + TW.logoMetodoHtml(m.servicio) + "<span>" + TW.esc(m.servicio || "QR") + "</span>" + chipDe(m) + '</figcaption>' +
          '<img class="s-qr" src="' + TW.esc(m.url) + '" alt="Código QR de ' + TW.esc(m.servicio || "pago") + '">' + eqDe(m) + "</figure>";
      }).join("") + "</div>" + notasDe(qrs) : "") +
      (conDatos.length ? '<div class="s-datos-lista">' + conDatos.map(function (m) {
        return '<div class="s-datos-item"><button type="button" class="btn s-pago-btn s-datos-abrir">' + TW.logoMetodoHtml(m.servicio) + "<span>" + TW.esc(m.servicio || "Transferencia") + "</span>" + chipDe(m) + '<span class="s-datos-flecha" aria-hidden="true">▾</span></button>' +
          '<div class="s-datos s-datos-detalle" hidden>' +
          '<p class="s-datos-proc"><strong>Cómo pagar con ' + TW.esc(m.servicio || "transferencia") + ":</strong></p>" +
          '<ol class="s-datos-pasos"><li>Transferí <strong>' + (Number(ctx && ctx.monto) > 0 ? TW.precio(ctx.monto, TW.monedaNativa(ctx.cfg)) : "el monto") + '</strong> a los datos de acá abajo, desde tu banco o billetera.</li><li>Guardá el comprobante de la transferencia (una captura o el PDF).</li><li>Subilo con el botón «Enviar comprobante» de esta misma ventana: el vendedor lo verifica y tu compra se activa.</li></ol>' +
          (m.datos || []).map(function (d) {
            return '<p class="s-datos-fila"><span>' + TW.esc(d.etiqueta) + ":</span> <strong>" + TW.esc(d.valor) + '</strong><button type="button" class="s-datos-copiar" data-copiar="' + TW.esc(d.valor) + '">Copiar</button></p>';
          }).join("") + eqDe(m) + "</div></div>";
      }).join("") + "</div>" + notasDe(conDatos) : "");
    },
    // HTML completo: agrupa por pais si hay mas de uno (primero el del
    // sitio, Internacional al final), con el nombre del pais como
    // encabezado de cada grupo.
    htmlMetodos: function (metodos, paisSitio, ctx) {
      if (!metodos || !metodos.length) return "";
      var orden = [];
      var grupos = {};
      metodos.forEach(function (m) {
        var p = m.pais || "INT";
        if (!grupos[p]) { grupos[p] = []; orden.push(p); }
        grupos[p].push(m);
      });
      if (orden.length <= 1) return TW.htmlMetodosGrupo(metodos, ctx);
      orden.sort(function (a, b) {
        var pa = a === (paisSitio || "AR") ? 0 : (a === "INT" ? 2 : 1);
        var pb = b === (paisSitio || "AR") ? 0 : (b === "INT" ? 2 : 1);
        return pa - pb;
      });
      return orden.map(function (p) {
        return '<p class="s-pagos-sub">' + TW.esc(TW.nombrePais(p)) + "</p>" + TW.htmlMetodosGrupo(grupos[p], ctx);
      }).join("");
    },
    // Flujo de pago en MODAL: los metodos NO se muestran al entrar a
    // la pantalla. El visitante toca «Pagar» y se abre un modal al
    // centro con los paises disponibles (o Internacional); elige el
    // suyo y recien ahi ve los metodos de ese pais, cada uno con su
    // icono, junto con las instrucciones del item.
    htmlPagosInteractivo: function (metodos, paisSitio, instrucciones, ctx) {
      metodos = metodos || [];
      var auto = (ctx && ctx.auto) || null;
      var hayAuto = !!(auto && (auto.mp || auto.pp));
      if (!metodos.length && !instrucciones && !hayAuto && !(ctx && ctx.comprobante)) return "";
      TW._pagos = TW._pagos || {};
      TW._pgN = (TW._pgN || 0) + 1;
      var clave = "pg" + TW._pgN;
      TW._pagos[clave] = { metodos: metodos, ctx: ctx || null, auto: auto };
      var paises = [];
      metodos.forEach(function (m) { var p = m.pais || "INT"; if (paises.indexOf(p) === -1) paises.push(p); });
      if (auto && auto.mp) { var pMp = auto.pais || "AR"; if (paises.indexOf(pMp) === -1) paises.push(pMp); }
      if (auto && auto.pp && paises.indexOf("INT") === -1) paises.push("INT");
      paises.sort(function (a, b) {
        var pa = a === (paisSitio || "AR") ? 0 : (a === "INT" ? 2 : 1);
        var pb = b === (paisSitio || "AR") ? 0 : (b === "INT" ? 2 : 1);
        return pa - pb;
      });
      return '<div class="s-pagos pg" data-pg="' + clave + '">' +
        '<button class="btn btn-acento pg-abrir" type="button">' + ((metodos.length || hayAuto) ? (ctx && Number(ctx.monto) > 0 ? "Pagar " + TW.precio(ctx.monto, TW.monedaNativa(ctx.cfg)) : "Pagar") : "Cómo pagar") + "</button>" +
        (ctx && ctx.auto && (ctx.auto.mp || ctx.auto.pp) ? '<p class="pg-cta-nota">⚡ Acceso al instante pagando con ' + (ctx.auto.mp && ctx.auto.pp ? "Mercado Pago o PayPal" : (ctx.auto.mp ? "Mercado Pago" : "PayPal")) + " · 🔒 Pago seguro</p>" : "") +
        '<div class="pg-modal-fondo" hidden><div class="pg-modal" role="dialog" aria-modal="true" aria-label="Métodos de pago">' +
        '<div class="pg-modal-cab"><p class="s-pagos-t">Cómo pagar</p>' +
        '<button class="pg-cerrar" type="button" aria-label="Cerrar">✕</button></div>' +
        (paises.length > 1 ? '<p class="pg-modal-sub">Elegí desde dónde pagás:</p><div class="pg-paises">' +
          paises.map(function (p) { return '<button class="pg-pais" type="button" data-pais="' + TW.esc(p) + '">' + TW.esc(TW.nombrePais(p)) + "</button>"; }).join("") + "</div>"
          : (paises.length === 1 ? '<p class="pg-modal-sub">Pagás desde ' + TW.esc(TW.nombrePais(paises[0])) + ":</p>" : "")) +
        (ctx && Number(ctx.monto) > 0 ? '<p class="pg-total"><span>Total a pagar</span><strong>' + TW.precio(ctx.monto, TW.monedaNativa(ctx.cfg)) + "</strong></p>" : "") +
        '<div class="pg-metodos"></div>' +
        (instrucciones ? '<div class="s-pagos-nota">' + TW.textoRico(instrucciones) + "</div>" : "") +
        (ctx && ctx.comprobante ? '<div class="pg-comp">' + ctx.comprobante + "</div>" : "") +
        "</div></div>" +
        (ctx && Number(ctx.monto) > 0 ? '<div class="pg-sticky"><span class="pg-sticky-precio">' + TW.precio(ctx.monto, TW.monedaNativa(ctx.cfg)) + '</span><button class="btn btn-acento pg-sticky-btn" type="button">Pagar ' + TW.precio(ctx.monto, TW.monedaNativa(ctx.cfg)) + "</button></div>" : "") +
        "</div>";
    },
    // Festejo con confeti LOCALIZADO junto al aviso de pago
    // aprobado (no ocupa toda la pantalla): un lienzo fijo sobre
    // el aviso, ~80 papelitos que suben, caen y se desvanecen.
    // Lo prende o apaga cada sitio (config.confeti_compras).
    festejarSi: function (sitio) {
      var cfg = (sitio && sitio.config) || {};
      if (cfg.confeti_compras === false) return;
      setTimeout(function () {
        var el = document.querySelector(".mp-aviso-ok");
        if (el) TW.festejo(el);
      }, 450);
    },
    festejo: function (el) {
      if (!el || !el.getBoundingClientRect) return;
      try {
        var r = el.getBoundingClientRect();
        var W = Math.max(220, Math.min(Math.round(r.width), 560));
        var H = 240;
        var cv = document.createElement("canvas");
        cv.width = W; cv.height = H;
        cv.style.cssText = "position:fixed;left:" + Math.round(r.left + r.width / 2 - W / 2) + "px;top:" + Math.max(0, Math.round(r.top - 30)) + "px;pointer-events:none;z-index:9999";
        document.body.appendChild(cv);
        var ctx = cv.getContext("2d");
        if (!ctx) { cv.remove(); return; }
        var colores = ["#f59e0b", "#8b5cf6", "#22c55e", "#3b82f6", "#ec4899", "#f43f5e"];
        var ps = [];
        for (var i = 0; i < 80; i++) {
          ps.push({
            x: W / 2 + (Math.random() - 0.5) * W * 0.55,
            y: H * 0.42 + (Math.random() - 0.5) * 24,
            vx: (Math.random() - 0.5) * 5.4,
            vy: -(2.4 + Math.random() * 4.4),
            s: 4 + Math.random() * 5,
            rot: Math.random() * 3.2,
            vr: (Math.random() - 0.5) * 0.3,
            c: colores[i % colores.length],
            circ: Math.random() < 0.35
          });
        }
        var cuadros = 0;
        (function paso() {
          cuadros++;
          ctx.clearRect(0, 0, W, H);
          var vida = 1 - cuadros / 115;
          if (vida <= 0) { cv.remove(); return; }
          ctx.globalAlpha = Math.max(0, Math.min(1, vida * 1.7));
          for (var j = 0; j < ps.length; j++) {
            var p = ps[j];
            p.vy += 0.12; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.rot += p.vr;
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
            if (p.circ) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); }
            else ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
            ctx.restore();
          }
          requestAnimationFrame(paso);
        })();
      } catch (e) {}
    },
    // Pago automático con el Mercado Pago de la tienda (Fase 2):
    // bloque que se suma a la zona de pago de los ítems cobrables
    // cuando la tienda conectó su cuenta. El pago lo crea el
    // servidor con el precio real; la activación llega por webhook.
    bloqueMP: function (sitio) {
      if (!sitio || !sitio.mp_conectado) return "";
      return '<div class="mp-pago"><button type="button" class="btn btn-primario mp-pagar">Pagar con Mercado Pago</button>' +
        '<p class="mp-msg s-pagos-nota" hidden></p>' +
        '<p class="nota-premium"><span class="nota-premium-ico" aria-hidden="true">⚡</span><span class="nota-dorada">Tu pago se acredita en el momento y tu acceso se activa al instante: sin esperas y sin enviar comprobantes.</span></p>' + '</div>';
    },
    avisoRetornoMP: function (sitio) {
      var v = "";
      try { v = new URLSearchParams(location.search).get("mp") || ""; } catch (e) {}
      if (v === "success") { TW.festejarSi(sitio); return '<p class="mp-aviso mp-aviso-ok">Recibimos tu pago de Mercado Pago. La activación es automática: en unos segundos tu acceso queda activo en esta página.</p>'; }
      if (v === "pending") return '<p class="mp-aviso mp-aviso-esp">Tu pago quedó pendiente en Mercado Pago. Apenas se acredite, tu acceso se activa solo: no tenés que hacer nada más.</p>';
      if (v === "failure") return '<p class="mp-aviso mp-aviso-mal">El pago con Mercado Pago no se completó. Podés reintentar o pagar con los métodos de la tienda y subir el comprobante.</p>';
      return "";
    },
    abrirPagoMP: function (url) {
      // En Android se intenta abrir el pago en la app de Mercado
      // Pago (donde la sesión ya está iniciada); si la app no está
      // instalada, el navegador sigue solo con el checkout web. En
      // PC y en iPhone se abre el checkout web de siempre. El
      // lanzamiento se hace con un clic programático en un enlace:
      // así Chrome lo trata como gesto directo del usuario y suele
      // abrir la app sin la pregunta intermedia del navegador.
      try {
        if (/Android/i.test(navigator.userAgent || "")) {
          var u = new URL(url);
          var intent = "intent://" + u.host + u.pathname + u.search +
            "#Intent;scheme=https;package=com.mercadopago.wallet;S.browser_fallback_url=" +
            encodeURIComponent(url) + ";end";
          var a = document.createElement("a");
          a.href = intent;
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { try { a.remove(); } catch (e) {} }, 1000);
          return;
        }
      } catch (e) {}
      location.href = url;
    },
    pagarConMP: async function (datos) {
      var ses = await TW.sb.auth.getSession();
      var jwt = ses && ses.data && ses.data.session ? ses.data.session.access_token : "";
      if (!jwt && !(datos && datos.invitado)) throw new Error("Ingresá a tu cuenta para pagar con Mercado Pago.");
      var r = await fetch("/api/mp/crear-pago-item", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, jwt ? { "Authorization": "Bearer " + jwt } : {}),
        body: JSON.stringify(datos)
      });
      var d = {};
      try { d = await r.json(); } catch (e) {}
      if (!r.ok || !d.init_point) throw new Error(d.error || "No se pudo iniciar el pago.");
      TW.abrirPagoMP(d.init_point);
    },
    conectarBloqueMP: function (raiz, armarDatos) {
      if (!raiz || !raiz.querySelector) return;
      var btn = raiz.querySelector(".mp-pagar");
      if (!btn) return;
      var msg = raiz.querySelector(".mp-msg");
      btn.addEventListener("click", async function () {
        btn.disabled = true; btn.textContent = "Abriendo Mercado Pago…";
        if (msg) { msg.hidden = true; msg.textContent = ""; }
        try {
          await TW.pagarConMP(armarDatos());
        } catch (e) {
          if (msg) { msg.hidden = false; msg.textContent = e.message; }
          btn.disabled = false; btn.textContent = "Pagar con Mercado Pago";
        }
      });
    },
    // Pago automático con el PayPal de la tienda (Fase 3b): mismo
    // patrón que Mercado Pago. La orden la crea el servidor con el
    // precio real y la plata va directo al PayPal de la tienda; la
    // activación llega por la captura al volver (o por webhook).
    bloquePP: function (sitio) {
      if (!sitio || !sitio.pp_conectado) return "";
      return '<div class="mp-pago"><button type="button" class="btn btn-primario pp-pagar">Pagar con PayPal</button>' +
        '<p class="pp-msg s-pagos-nota" hidden></p>' +
        '<p class="nota-premium"><span class="nota-premium-ico" aria-hidden="true">⚡</span><span class="nota-dorada">Tu pago se acredita en el momento y tu acceso se activa al instante: sin esperas y sin enviar comprobantes.</span></p>' + '</div>';
    },
    avisoRetornoPP: function (sitio) {
      var q = null;
      try { q = new URLSearchParams(location.search); } catch (e) { return ""; }
      var v = q.get("pp") || "";
      if (v === "ok") { TW.festejarSi(sitio); return '<p class="mp-aviso mp-aviso-ok">Recibimos tu pago de PayPal. Tu acceso ya está activo en esta página.</p>'; }
      if (v === "cancelado") return '<p class="mp-aviso mp-aviso-mal">El pago con PayPal no se completó. Podés reintentar o pagar con los métodos de la tienda y subir el comprobante.</p>';
      if (v !== "retorno") return "";
      var comp = q.get("comp") || "";
      if (!comp) return '<p class="mp-aviso mp-aviso-esp">Tu pago de PayPal está en confirmación. Apenas se acredite, tu acceso se activa solo: no tenés que hacer nada más.</p>';
      setTimeout(async function () {
        try {
          var ses = await TW.sb.auth.getSession();
          var jwt = ses && ses.data && ses.data.session ? ses.data.session.access_token : "";
          var r = await fetch("/api/mp/conexion?prov=paypal&a=capturar-item", {
            method: "POST",
            headers: Object.assign({ "Content-Type": "application/json" }, jwt ? { "Authorization": "Bearer " + jwt } : {}),
            body: JSON.stringify({ comprobante_id: comp })
          });
          var d = {};
          try { d = await r.json(); } catch (e) {}
          if (d.ok) location.href = location.pathname + "?pp=ok";
        } catch (e) {}
      }, 300);
      return '<p class="mp-aviso mp-aviso-esp">Confirmando tu pago con PayPal…</p>';
    },
    pagarConPP: async function (datos) {
      var ses = await TW.sb.auth.getSession();
      var jwt = ses && ses.data && ses.data.session ? ses.data.session.access_token : "";
      if (!jwt && !(datos && datos.invitado)) throw new Error("Ingresá a tu cuenta para pagar con PayPal.");
      var r = await fetch("/api/mp/conexion?prov=paypal&a=crear-pago-item", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, jwt ? { "Authorization": "Bearer " + jwt } : {}),
        body: JSON.stringify(datos)
      });
      var d = {};
      try { d = await r.json(); } catch (e) {}
      if (!r.ok || !d.approve_url) throw new Error(d.error || "No se pudo iniciar el pago.");
      location.href = d.approve_url;
    },
    conectarBloquePP: function (raiz, armarDatos) {
      if (!raiz || !raiz.querySelector) return;
      var btn = raiz.querySelector(".pp-pagar");
      if (!btn) return;
      var msg = raiz.querySelector(".pp-msg");
      btn.addEventListener("click", async function () {
        btn.disabled = true; btn.textContent = "Abriendo PayPal…";
        if (msg) { msg.hidden = true; msg.textContent = ""; }
        try {
          await TW.pagarConPP(armarDatos());
        } catch (e) {
          if (msg) { msg.hidden = false; msg.textContent = e.message; }
          btn.disabled = false; btn.textContent = "Pagar con PayPal";
        }
      });
    },
    // Botones de pago automatico dentro del modal de pago, en el
    // grupo del pais que corresponde: Mercado Pago en el pais de la
    // tienda (su cuenta es de ese pais) y PayPal en Internacional.
    autoHtmlPara: function (entrada, pais) {
      var auto = entrada && entrada.auto;
      if (!auto) return "";
      var h = "";
      var baseAuto = (entrada && entrada.ctx) || entrada || {};
      var montoAuto = Number(baseAuto.monto) > 0 ? baseAuto.monto : 0;
      var monedaAuto = TW.monedaNativa(baseAuto.cfg);
      if (auto.mp && pais === (auto.pais || "AR")) {
        h += '<p class="s-pagos-sub">Pago automático</p><div class="mp-pago"><button type="button" class="btn s-pago-btn mp-pagar">' + TW.logoMetodoHtml("Mercado Pago") + "<span>Pagar " + (montoAuto ? "<strong>" + TW.precio(montoAuto, monedaAuto) + "</strong> " : "") + "con Mercado Pago</span></button>" +
          '<p class="mp-msg s-pagos-nota" hidden></p>' +
          '<p class="nota-premium"><span class="nota-premium-ico" aria-hidden="true">⚡</span><span class="nota-dorada">Tu pago se acredita en el momento y tu acceso se activa al instante: sin esperas y sin enviar comprobantes.</span></p>' +
          '<p class="mp-seg">🔒 Pago seguro procesado por Mercado Pago: no vemos ni guardamos los datos de tu tarjeta.</p></div>';
      }
      if (auto.pp && pais === "INT") {
        var eqUsd = Number(baseAuto.precioUsd) > 0 ? TW.precio(Number(baseAuto.precioUsd), "USD") : (montoAuto ? TW.equivalente(montoAuto, "USD", baseAuto.cfg) : "");
        var ppEnUsd = TW.PP_MONEDAS.indexOf(monedaAuto) < 0;
        var ppBloqueado = ppEnUsd && !eqUsd;
        h += '<p class="s-pagos-sub">Pago automático</p><div class="mp-pago"><button type="button" class="btn s-pago-btn pp-pagar"' + (ppBloqueado ? " disabled" : "") + '>' + TW.logoMetodoHtml("PayPal") + "<span>Pagar " + (eqUsd ? "<strong>" + eqUsd + "</strong> " : "") + "con PayPal</span></button>" +
          '<p class="pp-msg s-pagos-nota" hidden></p>' +
          (ppEnUsd ? '<p class="pp-moneda">💵 PayPal cobra en dólares: ' + (eqUsd ? "el cargo será de <strong>" + eqUsd + "</strong>." : "esta tienda todavía no cargó su cotización en dólares, así que este medio no está disponible por ahora.") + "</p>" : "") +
          (ppBloqueado ? "" : '<p class="nota-premium"><span class="nota-premium-ico" aria-hidden="true">⚡</span><span class="nota-dorada">Tu pago se acredita en el momento y tu acceso se activa al instante: sin esperas y sin enviar comprobantes.</span></p>' +
          '<p class="mp-seg">🔒 Pago seguro procesado por PayPal: no vemos ni guardamos los datos de tu tarjeta.</p>') + "</div>";
      }
      return h;
    },
    // Cablea una zona de pago unificada: el modal (paises y metodos)
    // mas los botones automaticos que se pintan dentro de el. Los
    // botones automaticos se escuchan por delegacion porque el modal
    // los vuelve a pintar cada vez que cambia el pais elegido.
    conectarZonaPago: function (contenedor, paisSitio, armarDatos, opciones) {
      if (!contenedor) return;
      TW.conectarPagosInteractivo(contenedor, paisSitio);
      if (!armarDatos || contenedor.dataset.zp) return;
      contenedor.dataset.zp = "1";
      contenedor.addEventListener("click", async function (ev) {
        var bMp = ev.target.closest ? ev.target.closest(".mp-pagar") : null;
        var bPp = ev.target.closest ? ev.target.closest(".pp-pagar") : null;
        var btn = bMp || bPp;
        if (!btn || btn.disabled) return;
        var wrap = btn.closest(".mp-pago");
        var msg = wrap ? wrap.querySelector(bMp ? ".mp-msg" : ".pp-msg") : null;
        var original = btn.innerHTML;
        // Sin sesion no hay pago automatico posible (el acceso tiene
        // que quedar guardado a nombre de alguien): apenas el
        // visitante toca pagar, se abre el modal de cuenta en el
        // lugar y, al ingresar o registrarse, el pago continua solo.
        var ses = null;
        try { ses = await TW.sb.auth.getSession(); } catch (e) {}
        if (!(ses && ses.data && ses.data.session) && !(opciones && opciones.invitado)) {
          TW.modalAuth({ motivo: "pago", alExito: function () { btn.click(); } });
          return;
        }
        btn.disabled = true;
        btn.innerHTML = "<span>" + (bMp ? "Abriendo Mercado Pago…" : "Abriendo PayPal…") + "</span>";
        if (msg) { msg.hidden = true; msg.textContent = ""; }
        try {
          if (bMp) await TW.pagarConMP(armarDatos());
          else await TW.pagarConPP(armarDatos());
        } catch (e) {
          if (/Ingresá a tu cuenta/.test(e.message || "")) {
            btn.disabled = false;
            btn.innerHTML = original;
            TW.modalAuth({ motivo: "pago", alExito: function () { btn.click(); } });
            return;
          }
          if (msg) { msg.hidden = false; msg.textContent = e.message; }
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    },
    // Modal de cuenta para las paginas publicas de las tiendas:
    // ingreso y registro con email o con Google, sin salir de la
    // pagina. Hereda el aspecto de la tienda porque se pinta con las
    // mismas variables visuales (--acento, --tarjeta, --borde) que la
    // pagina ya trae segun su tema. Su texto vende el registro: la
    // cuenta es la biblioteca donde quedan cursos, libros, documentos
    // y turnos del comprador. opciones.alExito se llama tras ingresar
    // (si no viene, se recarga la pagina); opciones.motivo "pago"
    // muestra la invitacion a completar la compra.
    modalAuth: function (opciones) {
      opciones = opciones || {};
      var fondo = document.getElementById("tw-auth-fondo");
      if (!fondo) {
        var marca = document.querySelector(".s-marca");
        var tienda = marca ? marca.textContent.trim() : "";
        var gSvg = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.2 3.7-9z"/><path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5l-3.9 3C3.3 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-3.9-3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l3.9-3z"/><path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l3.9 3c.9-2.8 3.6-4.9 6.8-4.9z"/></svg>';
        fondo = document.createElement("div");
        fondo.id = "tw-auth-fondo";
        fondo.className = "auth-fondo";
        fondo.hidden = true;
        fondo.innerHTML =
          '<div class="auth-modal" role="dialog" aria-modal="true" aria-label="Tu cuenta">' +
          '<div class="pg-modal-cab"><p class="s-pagos-t">Tu cuenta' + (tienda ? " en " + TW.esc(tienda) : "") + '</p>' +
          '<button class="pg-cerrar" type="button" id="auth-cerrar" aria-label="Cerrar">✕</button></div>' +
          '<p class="auth-intro" id="auth-intro" hidden></p>' +
          '<div class="auth-beneficios"><p class="auth-benef-t">Tu cuenta es tu biblioteca personal:</p><ul>' +
          "<li>🎓 <span>Tus <strong>cursos</strong>, con tu progreso guardado</span></li>" +
          "<li>📚 <span>Tus <strong>libros y documentos</strong> comprados, siempre a mano</span></li>" +
          "<li>🗓️ <span>Tus <strong>turnos y compras</strong>, todo en un solo lugar</span></li>" +
          "<li>🔒 <span><strong>Nunca perdés el acceso</strong> a lo que compraste</span></li>" +
          "</ul></div>" +
          '<div class="auth-tabs"><button type="button" id="auth-tab-in" class="activo">Ingresar</button><button type="button" id="auth-tab-reg">Crear cuenta</button></div>' +
          '<form id="auth-form" novalidate>' +
          '<label class="auth-campo" id="auth-campo-nombre" hidden><span>Tu nombre</span><input type="text" name="nombre" autocomplete="name"></label>' +
          '<label class="auth-campo"><span>Email</span><input type="email" name="email" required autocomplete="email" placeholder="tu@email.com"></label>' +
          '<label class="auth-campo"><span>Contraseña</span><input type="password" name="password" required autocomplete="current-password" placeholder="Mínimo 10 caracteres"></label>' +
          '<p class="auth-error" id="auth-error" hidden></p>' +
          '<button class="btn btn-acento auth-submit" type="submit" id="auth-submit">Ingresar</button>' +
          "</form>" +
          '<div class="auth-sep"><span>o</span></div>' +
          '<button class="btn auth-google" type="button" id="auth-google">' + gSvg + "<span>Continuar con Google</span></button>" +
          '<p class="auth-nota">Es gratis y lleva un minuto. Sin cuenta no podemos guardarte el acceso a tus compras.</p>' +
          "</div>";
        document.body.appendChild(fondo);
        var modo = "in";
        var err = fondo.querySelector("#auth-error");
        var btnSubmit = fondo.querySelector("#auth-submit");
        var campoNombre = fondo.querySelector("#auth-campo-nombre");
        var inputPass = fondo.querySelector('input[name="password"]');
        function mostrarError(t) { err.hidden = !t; err.textContent = t || ""; }
        function fijarModo(m) {
          modo = m;
          fondo.querySelector("#auth-tab-in").classList.toggle("activo", m === "in");
          fondo.querySelector("#auth-tab-reg").classList.toggle("activo", m === "reg");
          campoNombre.hidden = m === "in";
          inputPass.setAttribute("autocomplete", m === "in" ? "current-password" : "new-password");
          btnSubmit.textContent = m === "in" ? "Ingresar" : "Crear mi cuenta";
          mostrarError("");
        }
        fondo.querySelector("#auth-tab-in").addEventListener("click", function () { fijarModo("in"); });
        fondo.querySelector("#auth-tab-reg").addEventListener("click", function () { fijarModo("reg"); });
        function cerrar() {
          fondo.hidden = true;
          if (!document.querySelector(".pg-modal-fondo:not([hidden])")) document.body.style.overflow = "";
        }
        fondo.querySelector("#auth-cerrar").addEventListener("click", cerrar);
        fondo.addEventListener("click", function (ev) { if (ev.target === fondo) cerrar(); });
        function exito() {
          var cb = TW._authAlExito;
          TW._authAlExito = null;
          cerrar();
          if (cb) { try { cb(); } catch (e) {} }
          else location.reload();
        }
        fondo.querySelector("#auth-form").addEventListener("submit", async function (ev) {
          ev.preventDefault();
          var f = new FormData(ev.target);
          var email = String(f.get("email") || "").trim();
          var password = String(f.get("password") || "");
          if (!email || email.indexOf("@") < 1) { mostrarError("Escribí un email válido."); return; }
          btnSubmit.disabled = true;
          mostrarError("");
          try {
            if (modo === "in") {
              var rIn = await TW.sb.auth.signInWithPassword({ email: email, password: password });
              if (rIn.error) { mostrarError("Email o contraseña incorrectos. Si todavía no tenés cuenta, tocá «Crear cuenta»."); return; }
              exito();
            } else {
              if (password.length < 10) { mostrarError("La contraseña necesita al menos 10 caracteres."); return; }
              var rUp = await TW.sb.auth.signUp({ email: email, password: password, options: { data: { nombre: String(f.get("nombre") || "").trim() } } });
              if (rUp.error) {
                if (/already|registered|exists/i.test(rUp.error.message || "")) { mostrarError("Ese email ya tiene una cuenta: tocá «Ingresar»."); fijarModo("in"); }
                else mostrarError("No se pudo crear la cuenta: " + (rUp.error.message || "probá de nuevo"));
                return;
              }
              if (rUp.data && rUp.data.session) { exito(); return; }
              var rIn2 = await TW.sb.auth.signInWithPassword({ email: email, password: password });
              if (!rIn2.error) { exito(); return; }
              mostrarError("Ese email ya tiene una cuenta: ingresá con tu contraseña.");
              fijarModo("in");
            }
          } catch (e) {
            mostrarError("Hubo un problema de conexión. Probá de nuevo.");
          } finally {
            btnSubmit.disabled = false;
          }
        });
        fondo.querySelector("#auth-google").addEventListener("click", async function () {
          var b = fondo.querySelector("#auth-google");
          b.disabled = true;
          mostrarError("");
          var r = await TW.sb.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } }
          });
          if (r.error) { b.disabled = false; mostrarError("El ingreso con Google todavía no está activo."); }
        });
      }
      TW._authAlExito = opciones.alExito || null;
      var intro = fondo.querySelector("#auth-intro");
      if (opciones.motivo === "pago") {
        intro.hidden = false;
        intro.textContent = "Estás a un paso de completar tu compra: ingresá o creá tu cuenta y seguimos con el pago sin salir de esta página.";
      } else {
        intro.hidden = true;
        intro.textContent = "";
      }
      fondo.hidden = false;
      document.body.style.overflow = "hidden";
      var em = fondo.querySelector('input[name="email"]');
      if (em) setTimeout(function () { try { em.focus(); } catch (e) {} }, 60);
    },
    conectarPagosInteractivo: function (contenedor, paisSitio) {
      if (!contenedor) return;
      var abrir = contenedor.querySelector(".pg-abrir");
      var sticky = contenedor.querySelector(".pg-sticky");
      if (sticky) {
        var bSticky = sticky.querySelector(".pg-sticky-btn");
        if (bSticky) bSticky.addEventListener("click", function () { abrir.click(); });
        if (window.IntersectionObserver) {
          var ioSticky = new IntersectionObserver(function (en) {
            sticky.classList.toggle("visible", !en[0].isIntersecting);
          }, { rootMargin: "-70px 0px" });
          ioSticky.observe(abrir);
        } else {
          sticky.classList.add("visible");
        }
      }
      var fondo = contenedor.querySelector(".pg-modal-fondo");
      if (!abrir || !fondo) return;
      var entrada = (TW._pagos || {})[contenedor.dataset.pg] || {};
      var metodos = entrada.metodos || [];
      var ctx = entrada.ctx || null;
      var destino = fondo.querySelector(".pg-metodos");
      var botones = fondo.querySelectorAll(".pg-pais");
      var compZona = fondo.querySelector(".pg-comp");
      if (compZona && (metodos.length || (entrada.auto && (entrada.auto.mp || entrada.auto.pp)))) {
        compZona.hidden = true;
        fondo.addEventListener("click", function (ev) {
          if (ev.target.closest && (ev.target.closest(".s-datos-abrir") || ev.target.closest("a.s-pago-btn") || ev.target.closest(".s-qr-item"))) compZona.hidden = false;
        });
      }
      function elegir(p) {
        botones.forEach(function (b) { b.classList.toggle("activo", b.dataset.pais === p); });
        if (destino) {
          var delPais = metodos.filter(function (m) { return (m.pais || "INT") === p; });
          var autoH = TW.autoHtmlPara(entrada, p);
          destino.innerHTML = autoH +
            (autoH && delPais.length ? '<p class="s-pagos-sub">O con los métodos de la tienda</p>' : "") +
            TW.htmlMetodosGrupo(delPais, ctx);
        }
      }
      function cerrar() { fondo.hidden = true; document.body.style.overflow = ""; }
      abrir.addEventListener("click", function () {
        fondo.hidden = false;
        document.body.style.overflow = "hidden";
        if (destino && !destino.innerHTML) {
          var hayAuto = !!(entrada.auto && (entrada.auto.mp || entrada.auto.pp));
          if (metodos.length || hayAuto) {
            var def;
            if (botones.length) def = botones[0].dataset.pais;
            else if (metodos.length && paisSitio && metodos.some(function (m) { return (m.pais || "INT") === paisSitio; })) def = paisSitio;
            else if (metodos.length) def = metodos[0].pais || "INT";
            else if (entrada.auto.mp) def = entrada.auto.pais || "AR";
            else def = "INT";
            if (paisSitio && (metodos.some(function (m) { return (m.pais || "INT") === paisSitio; }) || (entrada.auto && entrada.auto.mp && (entrada.auto.pais || "AR") === paisSitio))) def = paisSitio;
            TW._consultarPaisIp();
            var pv = TW.paisActual();
            if (pv && paisSitio && pv !== paisSitio) {
              if (metodos.some(function (m) { return (m.pais || "INT") === pv; })) def = pv;
              else if (entrada.auto && entrada.auto.pp) def = "INT";
            }
            elegir(def);
          }
        }
      });
      var btnCerrar = fondo.querySelector(".pg-cerrar");
      if (btnCerrar) btnCerrar.addEventListener("click", cerrar);
      fondo.addEventListener("click", function (ev) { if (ev.target === fondo) cerrar(); });
      document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !fondo.hidden) cerrar(); });
      botones.forEach(function (b) { b.addEventListener("click", function () { elegir(b.dataset.pais); }); });
    },
    // Carrito de pedidos por WhatsApp: el visitante junta productos
    // (con talle y cantidad), ve el total ya sumado y envia el pedido
    // como un solo mensaje al WhatsApp del sitio. El estado vive en
    // localStorage, por sitio. `catalogo`: mapa id -> {nombre, precio
    // efectivo, moneda, imagen, variantes, stock}.
    // Stock de una combinacion color/talle de un producto del catalogo
    // del carrito (o de una fila de productos). Prioridad: talles del
    // color, stock del color, talles generales, stock general.
    // Devuelve null cuando no hay control de stock.
    stockVariante: function (prod, color, talle) {
      if (!prod) return 0;
      var cols = Array.isArray(prod.colores) ? prod.colores : [];
      if (color && cols.length) {
        var c = null;
        cols.forEach(function (x) { if (x.nombre === color) c = x; });
        if (c) {
          if (Array.isArray(c.talles) && c.talles.length) {
            if (!talle) return c.talles.reduce(function (a, v) { return a + (Number(v.s) || 0); }, 0);
            for (var i = 0; i < c.talles.length; i++) if (c.talles[i].t === talle) return Number(c.talles[i].s) || 0;
            return 0;
          }
          if (c.stock !== null && c.stock !== undefined) return Number(c.stock) || 0;
        }
      }
      if (talle && Array.isArray(prod.variantes)) {
        for (var j = 0; j < prod.variantes.length; j++) if (prod.variantes[j].t === talle) return Number(prod.variantes[j].s) || 0;
        return 0;
      }
      return prod.stock === null || prod.stock === undefined ? null : Number(prod.stock);
    },
    stockTotalProd: function (prod) {
      if (!prod) return null;
      var cols = Array.isArray(prod.colores) ? prod.colores : [];
      if (cols.length) {
        var hay = false, tot = 0;
        cols.forEach(function (c) {
          if (Array.isArray(c.talles) && c.talles.length) { hay = true; c.talles.forEach(function (v) { tot += Number(v.s) || 0; }); }
          else if (c.stock !== null && c.stock !== undefined) { hay = true; tot += Number(c.stock) || 0; }
        });
        if (hay) return tot;
      }
      if (Array.isArray(prod.variantes) && prod.variantes.length) return prod.variantes.reduce(function (a, v) { return a + (Number(v.s) || 0); }, 0);
      return prod.stock === null || prod.stock === undefined ? null : Number(prod.stock);
    },
    // Visor de imagen en tamano completo (lightbox) con zoom, compartido
    // por los detalles de producto y de documento. urls: lista de URLs en
    // alta; indice: con cual abrir. Click en la foto alterna el zoom,
    // arrastrar desplaza cuando esta ampliada, rueda del mouse ajusta.
    lightbox: function (urls, indice) {
      if (!urls || !urls.length) return;
      var lb = document.getElementById("tw-lb");
      if (!lb) {
        lb = document.createElement("div");
        lb.className = "tw-lb"; lb.id = "tw-lb"; lb.hidden = true;
        lb.innerHTML = '<button type="button" class="tw-lb-x" aria-label="Cerrar">&times;</button>' +
          '<button type="button" class="tw-lb-nav tw-lb-prev" aria-label="Anterior">&#8249;</button>' +
          '<img class="tw-lb-img" alt="">' +
          '<button type="button" class="tw-lb-nav tw-lb-next" aria-label="Siguiente">&#8250;</button>' +
          '<div class="tw-lb-bar"><button type="button" class="tw-lb-z" data-z="-" aria-label="Alejar">&minus;</button><span class="tw-lb-count"></span><button type="button" class="tw-lb-z" data-z="+" aria-label="Acercar">+</button></div>';
        document.body.appendChild(lb);
        var img = lb.querySelector(".tw-lb-img");
        var st = { urls: [], i: 0, esc: 1, tx: 0, ty: 0 };
        lb._st = st;
        function aplicar() { img.style.transform = "translate(" + st.tx + "px," + st.ty + "px) scale(" + st.esc + ")"; img.classList.toggle("zoom", st.esc > 1); }
        function mostrar() {
          img.src = st.urls[st.i]; st.esc = 1; st.tx = 0; st.ty = 0; aplicar();
          lb.querySelector(".tw-lb-count").textContent = st.urls.length > 1 ? (st.i + 1) + " / " + st.urls.length : "";
          lb.querySelector(".tw-lb-prev").style.display = st.urls.length > 1 ? "" : "none";
          lb.querySelector(".tw-lb-next").style.display = st.urls.length > 1 ? "" : "none";
        }
        lb._mostrar = mostrar;
        function cerrar() { lb.hidden = true; document.body.style.overflow = ""; document.removeEventListener("keydown", teclas); }
        lb._cerrar = cerrar;
        function teclas(e) {
          if (e.key === "Escape") cerrar();
          else if (e.key === "ArrowRight" && st.urls.length > 1) { st.i = (st.i + 1) % st.urls.length; mostrar(); }
          else if (e.key === "ArrowLeft" && st.urls.length > 1) { st.i = (st.i - 1 + st.urls.length) % st.urls.length; mostrar(); }
        }
        lb._teclas = teclas;
        lb.querySelector(".tw-lb-x").addEventListener("click", cerrar);
        lb.querySelector(".tw-lb-prev").addEventListener("click", function () { st.i = (st.i - 1 + st.urls.length) % st.urls.length; mostrar(); });
        lb.querySelector(".tw-lb-next").addEventListener("click", function () { st.i = (st.i + 1) % st.urls.length; mostrar(); });
        lb.querySelectorAll(".tw-lb-z").forEach(function (b) {
          b.addEventListener("click", function () {
            st.esc = Math.min(4, Math.max(1, st.esc + (b.dataset.z === "+" ? 0.5 : -0.5)));
            if (st.esc === 1) { st.tx = 0; st.ty = 0; }
            aplicar();
          });
        });
        lb.addEventListener("click", function (e) { if (e.target === lb) cerrar(); });
        img.addEventListener("click", function () {
          st.esc = st.esc > 1 ? 1 : 2.3;
          if (st.esc === 1) { st.tx = 0; st.ty = 0; }
          aplicar();
        });
        var arr = null;
        img.addEventListener("pointerdown", function (e) { if (st.esc > 1) { arr = { x: e.clientX - st.tx, y: e.clientY - st.ty }; img.setPointerCapture(e.pointerId); } });
        img.addEventListener("pointermove", function (e) { if (arr) { st.tx = e.clientX - arr.x; st.ty = e.clientY - arr.y; aplicar(); } });
        img.addEventListener("pointerup", function () { arr = null; });
        img.addEventListener("pointercancel", function () { arr = null; });
        lb.addEventListener("wheel", function (e) {
          e.preventDefault();
          st.esc = Math.min(4, Math.max(1, st.esc + (e.deltaY < 0 ? 0.25 : -0.25)));
          if (st.esc === 1) { st.tx = 0; st.ty = 0; }
          aplicar();
        }, { passive: false });
      }
      lb._st.urls = urls;
      lb._st.i = Math.min(Math.max(indice || 0, 0), urls.length - 1);
      lb.hidden = false;
      document.body.style.overflow = "hidden";
      document.addEventListener("keydown", lb._teclas);
      lb._mostrar();
    },
    iniciarCarrito: function (sitio, catalogo) {
      if (!sitio || !sitio.whatsapp || !catalogo) return;
      if (document.querySelector(".car-fab")) return;
      var TW = this;
      var numero = String(sitio.whatsapp).replace(/[^0-9]/g, "");
      var clave = "tw_carrito_" + sitio.slug;
      var items = [];
      try { items = JSON.parse(localStorage.getItem(clave) || "[]"); } catch (e) { items = []; }
      if (!Array.isArray(items)) items = [];
      items = items.filter(function (it) { return it && catalogo[it.id] && it.cant > 0; });

      function stockDe(it) {
        var prod = catalogo[it.id]; if (!prod) return 0;
        return TW.stockVariante(prod, it.color || null, it.talle || null);
      }
      function guardar() { try { localStorage.setItem(clave, JSON.stringify(items)); } catch (e) {} }
      function unidades() { return items.reduce(function (a, it) { return a + it.cant; }, 0); }
      function total() { return items.reduce(function (a, it) { var prod = catalogo[it.id]; return a + (prod && prod.precio != null ? Number(prod.precio) * it.cant : 0); }, 0); }
      function sinPrecio() { return items.some(function (it) { var prod = catalogo[it.id]; return !prod || prod.precio == null; }); }
      function moneda() { for (var i = 0; i < items.length; i++) { var prod = catalogo[items[i].id]; if (prod && prod.precio != null) return prod.moneda; } return "ARS"; }

      var fab = document.createElement("button");
      fab.type = "button";
      fab.className = "car-fab";
      fab.setAttribute("aria-label", "Ver mi pedido");
      fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 3h2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20 7H6"/></svg><span class="car-count" hidden></span>';
      document.body.appendChild(fab);

      var metodosGen = TW.metodosEfectivos(null, sitio.config);
      var fondo = document.createElement("div");
      fondo.className = "car-fondo";
      fondo.hidden = true;
      fondo.innerHTML = '<aside class="car-drawer" role="dialog" aria-modal="true" aria-label="Tu pedido">' +
        '<div class="car-cab"><h2>Tu pedido</h2><button type="button" class="car-cerrar" aria-label="Cerrar">✕</button></div>' +
        '<div class="car-items"></div>' +
        '<div class="car-pie"><div class="car-total"><span>Total</span><strong></strong></div>' +
        '<button type="button" class="btn btn-acento car-enviar">Pedir por WhatsApp</button>' +
        (metodosGen.length ? TW.htmlPagosInteractivo(metodosGen, sitio.config && sitio.config.pais) : "") +
        '<button type="button" class="car-vaciar">Vaciar el pedido</button></div></aside>';
      document.body.appendChild(fondo);
      if (metodosGen.length) TW.conectarPagosInteractivo(fondo.querySelector(".pg"), sitio.config && sitio.config.pais);
      var contItems = fondo.querySelector(".car-items");
      var badge = fab.querySelector(".car-count");

      function pintar() {
        var n = unidades();
        badge.hidden = n === 0;
        badge.textContent = n;
        if (!items.length) {
          contItems.innerHTML = '<p class="car-vacio">Todavía no agregaste productos.<br>Cuando agregues, tu pedido aparece acá con el total listo para enviar.</p>';
        } else {
          contItems.innerHTML = items.map(function (it, idx) {
            var prod = catalogo[it.id];
            return '<div class="car-item">' +
              (prod.imagen ? '<img src="' + TW.esc(TW.imgUrl(prod.imagen, 200)) + '" alt="' + TW.esc(prod.nombre) + '">' : "") +
              '<div class="car-item-info"><p class="car-item-nombre">' + TW.esc(prod.nombre) + "</p>" +
              '<p class="car-item-meta">' + (it.color ? "Color " + TW.esc(it.color) + " · " : "") + (it.talle ? "Talle " + TW.esc(it.talle) + " · " : "") + (prod.precio != null ? TW.esc(TW.precio(prod.precio, prod.moneda)) + " c/u" : "Precio a consultar") + "</p>" +
              '<div class="car-cant"><button type="button" data-car-menos="' + idx + '" aria-label="Quitar uno">−</button><span>' + it.cant + '</span><button type="button" data-car-mas="' + idx + '" aria-label="Agregar uno">+</button></div></div>' +
              '<div class="car-item-der"><strong>' + (prod.precio != null ? TW.esc(TW.precio(Number(prod.precio) * it.cant, prod.moneda)) : "") + "</strong>" +
              '<button type="button" class="car-quitar" data-car-quitar="' + idx + '" aria-label="Quitar del pedido">✕</button></div></div>';
          }).join("");
        }
        fondo.querySelector(".car-total strong").textContent = TW.precio(total(), moneda());
        fondo.querySelector(".car-total span").textContent = sinPrecio() ? "Total parcial" : "Total";
        fondo.querySelector(".car-pie").style.display = items.length ? "" : "none";
        guardar();
      }
      function abrir() {
        pintar();
        fondo.hidden = false;
        document.body.style.overflow = "hidden";
        requestAnimationFrame(function () { requestAnimationFrame(function () { fondo.classList.add("abierto"); }); });
      }
      function cerrar() {
        fondo.classList.remove("abierto");
        document.body.style.overflow = "";
        setTimeout(function () { fondo.hidden = true; }, 320);
      }
      fab.addEventListener("click", abrir);
      fondo.querySelector(".car-cerrar").addEventListener("click", cerrar);
      fondo.addEventListener("click", function (ev) { if (ev.target === fondo) cerrar(); });
      document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !fondo.hidden) cerrar(); });
      contItems.addEventListener("click", function (ev) {
        var bMenos = ev.target.closest("[data-car-menos]");
        var bMas = ev.target.closest("[data-car-mas]");
        var bQuitar = ev.target.closest("[data-car-quitar]");
        if (bMenos) { var i1 = Number(bMenos.dataset.carMenos); items[i1].cant--; if (items[i1].cant <= 0) items.splice(i1, 1); pintar(); }
        if (bMas) { var i2 = Number(bMas.dataset.carMas); var tope = stockDe(items[i2]); if (tope === null || items[i2].cant < tope) items[i2].cant++; pintar(); }
        if (bQuitar) { items.splice(Number(bQuitar.dataset.carQuitar), 1); pintar(); }
      });
      fondo.querySelector(".car-vaciar").addEventListener("click", function () { items = []; pintar(); });
      fondo.querySelector(".car-enviar").addEventListener("click", function () {
        if (!items.length) return;
        var lineas = ["Hola, quiero hacer un pedido en *" + sitio.nombre + "*:", ""];
        items.forEach(function (it) {
          var prod = catalogo[it.id]; if (!prod) return;
          var det = [];
          if (it.color) det.push("Color " + it.color);
          if (it.talle) det.push("Talle " + it.talle);
          lineas.push("• " + prod.nombre + (det.length ? " (" + det.join(", ") + ")" : "") + " × " + it.cant + (prod.precio != null ? " — " + TW.precio(Number(prod.precio) * it.cant, prod.moneda) : " — a consultar"));
        });
        lineas.push("");
        lineas.push("*Total" + (sinPrecio() ? " parcial" : "") + ": " + TW.precio(total(), moneda()) + "*");
        var refCar = TW.refCacheSync ? TW.refCacheSync() : null;
        var refSitio = refCar && refCar.scope === "sitio" && refCar.sitio_id === sitio.id ? refCar : null;
        if (refSitio) {
          if (Number(refSitio.descuento_pct) > 0 && !sinPrecio()) {
            var totDesc = Math.round(total() * (1 - Number(refSitio.descuento_pct) / 100));
            lineas.push("Tengo un descuento de afiliado del " + refSitio.descuento_pct + "%: *total con descuento " + TW.precio(totDesc, moneda()) + "*");
          } else {
            lineas.push("Vengo por el enlace de un afiliado.");
          }
        }
        if (metodosGen.length) {
          var nombresPago = [];
          metodosGen.forEach(function (m) { if (m.servicio && nombresPago.indexOf(m.servicio) === -1) nombresPago.push(m.servicio); });
          if (nombresPago.length) lineas.push("Pago: " + nombresPago.slice(0, 4).join(", "));
        }
        if (refSitio) {
          try {
            fetch(cfg.SUPABASE_URL + "/rest/v1/pedidos_ref", {
              method: "POST", keepalive: true,
              headers: { "apikey": cfg.SUPABASE_ANON, "Authorization": "Bearer " + cfg.SUPABASE_ANON, "Content-Type": "application/json", "Prefer": "return=minimal" },
              body: JSON.stringify({ sitio_id: sitio.id, afiliado_id: refSitio.afiliado_id, detalle: items.map(function (it) { var pr = catalogo[it.id]; return pr ? pr.nombre + " x" + it.cant : ""; }).filter(Boolean).join(", ").slice(0, 300), monto: total() })
            }).catch(function () {});
          } catch (e) {}
        }
        window.open("https://wa.me/" + numero + "?text=" + encodeURIComponent(lineas.join("\n")), "_blank", "noopener");
      });

      TW._carritoAgregar = function (id, talle, cant, abrirDespues, color) {
        if (!catalogo[id]) return;
        cant = Math.max(1, Number(cant) || 1);
        var existe = null;
        items.forEach(function (it) { if (it.id === id && (it.talle || null) === (talle || null) && (it.color || null) === (color || null)) existe = it; });
        if (existe) existe.cant += cant; else { existe = { id: id, talle: talle || null, color: color || null, cant: cant }; items.push(existe); }
        var tope = stockDe(existe);
        if (tope !== null && existe.cant > tope) existe.cant = Math.max(1, tope);
        pintar();
        fab.classList.remove("car-pulso"); void fab.offsetWidth; fab.classList.add("car-pulso");
        if (abrirDespues) abrir();
      };
      TW._carritoAbrir = abrir;
      pintar();
    },
    // Texto plano sin marcas de formato: para las tarjetas del indice,
    // donde la descripcion se muestra como resumen de una linea.
    // Acepta HTML (editor visual) o Markdown (contenido viejo).
    textoPlano: function (texto) {
      var t = String(texto || "");
      if (/<\/?[a-z][^>]*>/i.test(t)) {
        var d = document.createElement("div");
        d.innerHTML = t;
        t = d.textContent || "";
      }
      return t
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/^#{2,3}\s+/gm, "")
        .replace(/^\s*-\s+/gm, "")
        .replace(/\s+/g, " ")
        .trim();
    },
    // Texto con formato para las pantallas publicas: si el contenido
    // es HTML (del editor visual del panel) se sanitiza con una lista
    // blanca de etiquetas; si es texto viejo en Markdown, se convierte
    // con TW.md().
    textoRico: function (texto) {
      if (!texto) return "";
      if (!/<\/?[a-z][^>]*>/i.test(texto)) return TW.md(texto);
      var PERMITIDAS = { P: 1, BR: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, UL: 1, OL: 1, LI: 1, H2: 1, H3: 1, A: 1, DIV: 1, SPAN: 1, BLOCKQUOTE: 1 };
      var PELIGROSAS = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, FORM: 1, INPUT: 1, BUTTON: 1, IMG: 1, VIDEO: 1, AUDIO: 1, LINK: 1, META: 1 };
      // Se parsea en un documento inerte (DOMParser): nada se carga ni
      // se ejecuta durante la limpieza (auditoria 2026-12-01).
      var raiz = new DOMParser().parseFromString(String(texto), "text/html").body;
      function limpiar(nodo) {
        Array.prototype.slice.call(nodo.childNodes).forEach(function (h) {
          if (h.nodeType === 3) return;
          if (h.nodeType !== 1) { h.remove(); return; }
          if (PELIGROSAS[h.tagName]) { h.remove(); return; }
          if (!PERMITIDAS[h.tagName]) {
            limpiar(h);
            while (h.firstChild) nodo.insertBefore(h.firstChild, h);
            h.remove();
            return;
          }
          var href = h.tagName === "A" ? (h.getAttribute("href") || "") : "";
          var esPleca = h.tagName === "DIV" && h.classList && h.classList.contains("s-pleca");
          var estiloPleca = esPleca ? (h.getAttribute("data-estilo") || "") : "";
          Array.prototype.slice.call(h.attributes || []).forEach(function (at) { h.removeAttribute(at.name); });
          if (esPleca) {
            h.setAttribute("class", "s-pleca");
            if (["linea", "simple", "doble", "puntos", "pastilla", "barrita", "rombo"].indexOf(estiloPleca) >= 0) h.setAttribute("data-estilo", estiloPleca);
          }
          if (h.tagName === "A") {
            var destino = href.trim();
            // Un enlace escrito a mano sin https:// (www.ejemplo.com)
            // se corrige solo si tiene forma de dominio.
            if (!/^https?:\/\//i.test(destino) && /^[^\s/@:]+(\.[^\s/@:]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(destino)) destino = "https://" + destino;
            if (/^https?:\/\//i.test(destino)) { h.setAttribute("href", destino); h.setAttribute("target", "_blank"); h.setAttribute("rel", "noopener"); }
            else { h.removeAttribute("href"); }
          }
          limpiar(h);
        });
      }
      limpiar(raiz);
      // URLs sueltas en nodos de texto (fuera de enlaces existentes)
      // se vuelven enlaces clickeables.
      (function enlazar(nodo) {
        Array.prototype.slice.call(nodo.childNodes).forEach(function (h) {
          if (h.nodeType === 1 && h.tagName !== "A") { enlazar(h); return; }
          if (h.nodeType !== 3) return;
          var partes = h.nodeValue.split(/(https?:\/\/[^\s<>"']+)/g);
          if (partes.length < 2) return;
          var frag = document.createDocumentFragment();
          partes.forEach(function (parte) {
            if (!/^https?:\/\//i.test(parte)) { frag.appendChild(document.createTextNode(parte)); return; }
            var url = parte, cola = "";
            while (/[.,;:!?]$/.test(url)) { cola = url.slice(-1) + cola; url = url.slice(0, -1); }
            if (url.endsWith(")") && url.indexOf("(") < 0) { cola = ")" + cola; url = url.slice(0, -1); }
            var a = document.createElement("a");
            a.setAttribute("href", url); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener");
            a.textContent = url;
            frag.appendChild(a);
            if (cola) frag.appendChild(document.createTextNode(cola));
          });
          nodo.replaceChild(frag, h);
        });
      })(raiz);
      return raiz.innerHTML;
    },
    // Pide al servidor una URL firmada de Cloudinary (ver api/firmar.js).
    // Devuelve la URL temporal o null si el usuario no tiene acceso.
    // Sin `detallado` devuelve la URL o null. Con detallado=true
    // devuelve { url, estado }: el estado HTTP separa «sin acceso»
    // (403) de «la tienda no cargo el archivo» (404).
    urlFirmada: async function (datos, detallado) {
      if (!sb) return detallado ? { url: null, estado: 0 } : null;
      var sesion = await sb.auth.getSession();
      var token = sesion.data && sesion.data.session ? sesion.data.session.access_token : null;
      if (!token) return detallado ? { url: null, estado: 401 } : null;
      var resp;
      try {
        resp = await fetch("/api/firmar", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
          body: JSON.stringify(datos)
        });
      } catch (e) { return detallado ? { url: null, estado: 0 } : null; }
      if (!resp.ok) return detallado ? { url: null, estado: resp.status } : null;
      var json = await resp.json();
      return detallado ? { url: json.url || null, estado: 200 } : (json.url || null);
    },
    // Inyecta una sola vez los estilos del modal propio (viajan con
    // supabase.js para que el modal funcione en cualquier pagina).
    cssModal: function () {
      if (document.getElementById("tw-modal-css")) return;
      var st = document.createElement("style");
      st.id = "tw-modal-css";
      st.textContent = ".tw-modal{border:1px solid var(--color-rule,#d8d8de);background:var(--color-paper-3,#fff);color:var(--color-ink,#22222c);border-radius:16px;padding:24px;width:min(420px,calc(100vw - 40px));box-shadow:0 24px 60px -20px rgba(15,15,30,.35)}.tw-modal::backdrop{background:var(--scrim,rgba(18,18,28,.45))}.tw-modal[open]{animation:tw-modal-in .18s ease}@keyframes tw-modal-in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.tw-modal[open]{animation:none}}.tw-modal-titulo{margin:0 0 8px;font-size:19px;line-height:1.25}.tw-modal-texto{margin:0 0 22px;color:var(--color-muted,#5a5a66);line-height:1.55;white-space:pre-line}.tw-modal-acciones{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}.tw-modal-btn{display:inline-flex;align-items:center;justify-content:center;padding:9px 18px;border-radius:999px;font:600 14px inherit;border:1px solid var(--color-rule,#d8d8de);background:transparent;color:inherit;cursor:pointer}.tw-modal-btn.es-peligro{background:var(--color-dusk,#c22f2f);border-color:transparent;color:#fff}.tw-modal-btn.es-primario{background:var(--color-accent,#2f6bd8);border-color:transparent;color:#fff}.tw-modal-btn{text-decoration:none}.tw-modal-campo{display:block;margin:0 0 12px;font-weight:600;font-size:13px}.tw-modal-campo input{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px 12px;border:1px solid var(--color-rule,#d8d8de);border-radius:10px;font:400 15px inherit;background:var(--color-paper-3,#fff);color:inherit}.tw-modal-error{color:var(--color-dusk,#c22f2f);margin:2px 0 10px;min-height:1.1em;font-size:14px}.tw-modal-enlace{width:100%;box-sizing:border-box;margin:0 0 18px;padding:9px 12px;border:1px solid var(--color-rule,#d8d8de);border-radius:10px;font:12px ui-monospace,Menlo,monospace;background:var(--color-paper-2,#f4f4f7);color:inherit}";
      document.head.appendChild(st);
    },
    // Modal de confirmacion propio (dialog nativo), reutilizable en
    // toda la plataforma: TW.confirmar({ titulo, texto, botonOk,
    // botonCancelar, peligro }) devuelve true si el usuario confirma.
    // Con peligro, el boton de accion va en rojo semantico y el foco
    // arranca en Cancelar. Los estilos viajan con la funcion para que
    // funcione en cualquier pagina que cargue supabase.js.
    confirmar: function (opciones) {
      var op = opciones || {};
      return new Promise(function (resolve) {
        TW.cssModal();
        var dlg = document.createElement("dialog");
        dlg.className = "tw-modal";
        dlg.innerHTML =
          (op.titulo ? '<h3 class="tw-modal-titulo">' + TW.esc(op.titulo) + "</h3>" : "") +
          (op.texto ? '<p class="tw-modal-texto">' + TW.esc(op.texto) + "</p>" : "") +
          '<div class="tw-modal-acciones">' +
          '<button type="button" class="tw-modal-btn" data-r="0">' + TW.esc(op.botonCancelar || "Cancelar") + "</button>" +
          '<button type="button" class="tw-modal-btn ' + (op.peligro ? "es-peligro" : "es-primario") + '" data-r="1">' + TW.esc(op.botonOk || "Confirmar") + "</button>" +
          "</div>";
        document.body.appendChild(dlg);
        var listo = false;
        function cerrar(v) {
          if (listo) return;
          listo = true;
          try { dlg.close(); } catch (e) {}
          dlg.remove();
          resolve(v);
        }
        dlg.addEventListener("click", function (ev) {
          var b = ev.target.closest ? ev.target.closest("[data-r]") : null;
          if (b) { cerrar(b.getAttribute("data-r") === "1"); return; }
          if (ev.target === dlg) cerrar(false);
        });
        dlg.addEventListener("cancel", function (ev) { ev.preventDefault(); cerrar(false); });
        dlg.showModal();
        var foco = dlg.querySelector(op.peligro ? '[data-r="0"]' : '[data-r="1"]');
        if (foco) foco.focus();
      });
    },
    // Formulario de nueva contraseña: se abre solo cuando la pagina
    // recibe una sesion de recuperacion (evento PASSWORD_RECOVERY,
    // registrado al final de este archivo). Lo usa el enlace que el
    // administrador genera desde Administracion -> Usuarios.
    dialogoRecuperacion: function () {
      if (document.querySelector(".tw-modal-rec")) return;
      TW.cssModal();
      var dlg = document.createElement("dialog");
      dlg.className = "tw-modal tw-modal-rec";
      dlg.innerHTML =
        '<h3 class="tw-modal-titulo">Restablecer contraseña</h3>' +
        '<p class="tw-modal-texto">Creá tu nueva contraseña para volver a entrar.</p>' +
        '<label class="tw-modal-campo">Nueva contraseña<input type="password" id="tw-rec-p1" autocomplete="new-password"></label>' +
        '<label class="tw-modal-campo">Repetir contraseña<input type="password" id="tw-rec-p2" autocomplete="new-password"></label>' +
        '<p class="tw-modal-error" id="tw-rec-error"></p>' +
        '<div class="tw-modal-acciones"><button type="button" class="tw-modal-btn es-primario" id="tw-rec-ok">Guardar contraseña</button></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener("cancel", function (ev) { ev.preventDefault(); });
      dlg.showModal();
      var btn = dlg.querySelector("#tw-rec-ok");
      btn.addEventListener("click", async function () {
        var p1 = dlg.querySelector("#tw-rec-p1").value;
        var p2 = dlg.querySelector("#tw-rec-p2").value;
        var err = dlg.querySelector("#tw-rec-error");
        if (p1.length < 6) { err.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
        if (p1 !== p2) { err.textContent = "Las contraseñas no coinciden."; return; }
        btn.disabled = true; btn.textContent = "Guardando…";
        var r = await sb.auth.updateUser({ password: p1 });
        if (r.error) { err.textContent = "No se pudo guardar: " + r.error.message; btn.disabled = false; btn.textContent = "Guardar contraseña"; return; }
        dlg.innerHTML =
          '<h3 class="tw-modal-titulo">Contraseña actualizada</h3>' +
          '<p class="tw-modal-texto">Ya quedó guardada tu nueva contraseña y tu sesión quedó iniciada.</p>' +
          '<div class="tw-modal-acciones"><button type="button" class="tw-modal-btn es-primario" id="tw-rec-cerrar">Listo</button></div>';
        dlg.querySelector("#tw-rec-cerrar").addEventListener("click", function () { dlg.close(); dlg.remove(); });
      });
    }
  };
  // Si la pagina recibe una sesion de recuperacion (el enlace de
  // restablecimiento), se abre el formulario de nueva contraseña.
  if (sb) {
    sb.auth.onAuthStateChange(function (ev) {
      if (ev === "PASSWORD_RECOVERY") window.TW.dialogoRecuperacion();
    });
  }
  // Red de seguridad de imgUrl: si una version liviana de Cloudinary
  // fallara (por ejemplo, transformaciones restringidas en la cuenta),
  // la imagen reintenta una sola vez con su URL original.
  document.addEventListener("error", function (ev) {
    var t = ev.target;
    if (!t || t.tagName !== "IMG" || t.dataset.sinLiviana) return;
    var src = t.getAttribute("src") || "";
    if (src.indexOf("/image/upload/w_") < 0) return;
    t.dataset.sinLiviana = "1";
    t.src = src.replace(/\/image\/upload\/w_[^/]+\//, "/image/upload/");
  }, true);
  // Los enlaces de ingreso de las paginas publicas abren el modal
  // de cuenta en el lugar (sin ir al panel y perder la compra).
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("[data-tw-auth]") : null;
    if (!a) return;
    ev.preventDefault();
    if (window.TW && TW.modalAuth) TW.modalAuth();
  });
  // Los metodos de transferencia muestran sus datos solo al
  // tocar su boton (no quedan expuestos en la lista de metodos).
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest(".s-datos-abrir") : null;
    if (!b) return;
    var item = b.closest(".s-datos-item");
    var det = item ? item.querySelector(".s-datos-detalle") : null;
    if (det) { det.hidden = !det.hidden; b.classList.toggle("abierto", !det.hidden); }
  });
  // Copiar un dato bancario (alias/CBU) con un toque.
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest(".s-datos-copiar") : null;
    if (!b) return;
    var txt = b.getAttribute("data-copiar") || "";
    function listo() {
      var antes = b.textContent;
      b.textContent = "¡Copiado!";
      setTimeout(function () { b.textContent = antes; }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(listo, function () {});
    } else {
      var ta = document.createElement("textarea");
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); listo(); } catch (e) {}
      ta.remove();
    }
  });
  try { window.TW.capturarRef(); } catch (e) {}
})();

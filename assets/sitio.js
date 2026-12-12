// TemploWeb · render del sitio publico de un maestro.
// Una sola plantilla para todos los tenants: lee el slug (?s= o /s/slug)
// y arma la pagina con los datos de Supabase.
(async function () {
  var main = document.getElementById("s-main");
  var preSeo = document.getElementById("prerender-seo");
  if (preSeo) preSeo.remove(); // el prerender del middleware ya cumplio: la vista real lo reemplaza
  var nav = document.getElementById("s-nav");
  var footer = document.getElementById("s-footer");
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  if (!slug) { var mRuta = location.pathname.match(/^\/(?:sitio|s)\/([^/?#]+)/) || location.pathname.match(/^\/([a-z0-9][a-z0-9-]*)\/?$/i); if (mRuta) slug = decodeURIComponent(mRuta[1]); }
  var artSlug = params.get("a");

  function error(msg) {
    main.innerHTML = '<p class="s-error">' + TW.esc(msg) + "</p>";
    if (window.__finSplash) window.__finSplash();
  }
  if (!window.TW || !TW.sb) { error("Este sitio todavia no esta conectado a la plataforma."); return; }
  if (!slug) { error("Falta indicar el sitio."); return; }

  var rs = await TW.sb.from("sitios").select("*").eq("slug", slug).eq("publicado", true).maybeSingle();
  if (rs.error || !rs.data) {
    // El sitio pudo haber cambiado de dirección: la anterior redirige a la nueva.
    var ra = await TW.sb.from("sitios").select("slug").eq("slug_anterior", slug).eq("publicado", true).maybeSingle();
    if (ra.data && ra.data.slug) { location.replace("/" + encodeURIComponent(ra.data.slug) + (artSlug ? "?a=" + encodeURIComponent(artSlug) : "")); return; }
    error("Este sitio no existe o no esta publicado."); return;
  }
  var sitio = rs.data;
  if (TW.sitioPausado && TW.sitioPausado(sitio)) {
    document.title = sitio.nombre;
    error("Este sitio está en pausa por el momento.");
    return;
  }
  var mod = sitio.modulos || {};
  if (TW.planDe) (TW.planDe(sitio).excluye || []).forEach(function (k) { mod[k] = false; });
  // Pintados tardios que deben terminar ANTES de levantar la pantalla
  // de carga (la sesion de la barra y el boton de membresia del hero):
  // si llegaran despues, la barra y el hero se moverian a la vista.
  var pendientes = [];
  if (TW.aplicarSeo) TW.aplicarSeo(sitio.seo_titulo || (sitio.nombre + (TW.marcaNombre && TW.marcaNombre() ? " · " + TW.marcaNombre() : "")), sitio.seo_descripcion);
  else document.title = sitio.nombre;
  document.documentElement.dataset.tema = sitio.tema || "dorado";
  var MAQUETA_PREMIUM = ["dorado", "medianoche", "violeta", "esmeralda", "terracota"];
  var esPremium = sitio.maqueta ? sitio.maqueta === "premium" : MAQUETA_PREMIUM.indexOf(sitio.tema || "dorado") !== -1;
  var esAurora = sitio.maqueta === "aurora";
  var esCorporativa = sitio.maqueta === "corporativa";
  var esUrbana = sitio.maqueta === "urbana";
  var esAbismo = sitio.maqueta === "abismo";
  var esBoutique = sitio.maqueta === "boutique";
  var esEditorial = sitio.maqueta === "editorial";
  document.documentElement.dataset.maqueta = esPremium ? "premium" : esAurora ? "aurora" : esCorporativa ? "corporativa" : esUrbana ? "urbana" : esAbismo ? "abismo" : esBoutique ? "boutique" : esEditorial ? "editorial" : "corporativa";
  try { localStorage.setItem("tw_tema_" + sitio.slug, JSON.stringify({ tema: document.documentElement.dataset.tema, maqueta: document.documentElement.dataset.maqueta, logo: sitio.logo_url || "", nombre: sitio.nombre || "" })); } catch (e) {}
  // Fondo fijo, favicon y (mas abajo) flotante de WhatsApp salen de
  // TW.identidadSitio, compartido con las paginas de detalle.
  if (TW.identidadSitio) TW.identidadSitio(sitio);
  if (sitio.acento) {
    document.documentElement.style.setProperty("--acento", sitio.acento);
    var hexA = sitio.acento.replace("#", "");
    if (hexA.length === 3) hexA = hexA.split("").map(function (c) { return c + c; }).join("");
    var lumA = (0.2126 * parseInt(hexA.substr(0, 2), 16) + 0.7152 * parseInt(hexA.substr(2, 2), 16) + 0.0722 * parseInt(hexA.substr(4, 2), 16)) / 255;
    document.documentElement.style.setProperty("--acento-texto", lumA > 0.6 ? "#191407" : "#ffffff");
  }
  TW.splashSitio(sitio);
  var base = "/" + encodeURIComponent(slug);
  var wa = sitio.whatsapp ? "https://wa.me/" + String(sitio.whatsapp).replace(/[^0-9]/g, "") : null;

  // ---------- navegacion
  var enlaces = [];
  if (mod.quienes !== false) enlaces.push(["Quién soy", "#quienes"]);
  if (mod.destacados) enlaces.push(["Destacados", "#destacados"]);
  if (mod.productos !== false) enlaces.push(["Productos", "#productos"]);
  if (mod.cursos !== false) enlaces.push(["Cursos", "#cursos"]);
  if (mod.articulos !== false) enlaces.push(["Artículos", "#articulos"]);
  if (mod.documentos) enlaces.push(["Documentos", "#documentos"]);
  if (mod.feed) enlaces.push(["Novedades", "#novedades"]);
  var testisNav = (Array.isArray(sitio.testimonios) ? sitio.testimonios : []).filter(function (t) { return t && t.imagen_url; });
  if (mod.testimonios && testisNav.length) enlaces.push(["Testimonios", "#testimonios"]);
  if (mod.contacto) enlaces.push(["Contacto", "#contacto"]);
  nav.innerHTML = '<div class="s-nav-in"><a class="s-marca" href="' + base + '">' +
    (sitio.logo_url ? '<img src="' + TW.esc(TW.imgUrl(sitio.logo_url, 200)) + '" alt="' + TW.esc(sitio.nombre) + '">' : "") +
    "<span>" + TW.esc(sitio.nombre) + '</span></a>' +
    '<button class="s-burger" id="s-burger" type="button" aria-label="Abrir el menú" aria-expanded="false"><span></span><span></span><span></span></button>' +
    (sitio.whatsapp ? '<a class="s-wa-movil" href="https://wa.me/' + String(sitio.whatsapp).replace(/[^0-9]/g, "") + '" target="_blank" rel="noopener" aria-label="Escribir por WhatsApp"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg></a>' : "") +
    '<nav class="s-links" id="s-links">' +
    enlaces.map(function (e) { return '<a href="' + e[1] + '">' + e[0] + "</a>"; }).join("") +
    (sitio.whatsapp ? '<a class="s-nav-cta" href="https://wa.me/' + String(sitio.whatsapp).replace(/[^0-9]/g, "") + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>WhatsApp</a>' : "") +
    '<span class="s-sesion" id="s-sesion"><a href="/panel.html">Ingresar</a></span></nav></div>';
  pendientes.push(TW.pintarSesionSitio(sitio));
  var burger = document.getElementById("s-burger");
  if (burger) burger.addEventListener("click", function () {
    burger.setAttribute("aria-expanded", nav.classList.toggle("abierta") ? "true" : "false");
  });
  nav.querySelectorAll(".s-links a").forEach(function (a) {
    a.addEventListener("click", function () { nav.classList.remove("abierta"); if (burger) burger.setAttribute("aria-expanded", "false"); });
  });
  window.addEventListener("scroll", function () { nav.classList.toggle("con-sombra", window.scrollY > 8); }, { passive: true });

  // ---------- footer
  footer.innerHTML = TW.pieSitio(sitio);
  // Afiliados: banner si el visitante llego por un enlace de este
  // sitio, y enlace para postularse si el sitio tiene programa.
  (async function () {
    try {
      var rProgSitio = await TW.sb.from("programas_afiliados").select("id, activo, comision_pct, descuento_pct, publicitado").eq("sitio_id", sitio.id).eq("scope", "sitio").maybeSingle();
      if (rProgSitio.data && rProgSitio.data.activo && rProgSitio.data.publicitado !== false && !artSlug) {
        var pieLegal = footer.querySelector(".s-pie-legal");
        if (pieLegal) pieLegal.insertAdjacentHTML("beforeend", '<a href="/panel.html?s=' + encodeURIComponent(slug) + '#afiliaciones">Sumate como afiliado</a>');
        footer.insertAdjacentHTML("beforebegin", '<section class="s-afiliados"><div class="contenedor"><h2>Vendé nuestros productos y ganá el ' + rProgSitio.data.comision_pct + '% de cada venta</h2><p>Recomendá esta tienda con tu enlace personal: por cada venta que traigas, te pagamos el ' + rProgSitio.data.comision_pct + '% de comisión' + (Number(rProgSitio.data.descuento_pct) > 0 ? ' y tu comprador tiene ' + rProgSitio.data.descuento_pct + '% de descuento' : '') + '. Sin stock, sin inversión.</p><a class="btn btn-acento" href="/panel.html?s=' + encodeURIComponent(slug) + '#afiliaciones">Quiero ser afiliado</a></div></section>');
      }
      if (TW.resolverRefActual) {
        var rdSitio = await TW.resolverRefActual();
        if (rdSitio && rdSitio.scope === "sitio" && rdSitio.sitio_id === sitio.id && Number(rdSitio.descuento_pct) > 0) {
          var navSitio = document.getElementById("s-nav");
          if (navSitio) navSitio.insertAdjacentHTML("afterend", '<div class="contenedor"><p class="s-ref-banner">Llegaste por el enlace de ' + TW.esc(rdSitio.nombre || "un afiliado") + ": tenés <strong>" + rdSitio.descuento_pct + "% de descuento</strong> en tus compras con comprobante en este sitio.</p></div>");
        }
      }
    } catch (e) {}
  })();
  // ---------- vista de un articulo
  if (artSlug) {
    var ra = await TW.sb.from("articulos").select("*")
      .eq("sitio_id", sitio.id).eq("slug", artSlug).eq("publicado", true).maybeSingle();
    if (!ra.data) { error("Ese artículo no existe."); return; }
    var a = ra.data;
    if (TW.registrarVisita) TW.registrarVisita(sitio.id, "articulo", a.id);
    if (TW.aplicarSeo) TW.aplicarSeo(a.seo_titulo || (a.titulo + " · " + sitio.nombre), a.seo_descripcion || a.extracto);
    else document.title = a.titulo + " · " + sitio.nombre;
    main.innerHTML = '<section class="s-articulo-portada' + (a.imagen_url ? "" : " sin-imagen") + '">' +
      (a.imagen_url ? '<img class="s-articulo-portada-img" src="' + TW.esc(TW.imgUrl(a.imagen_url, 1920)) + '" alt="' + TW.esc(a.imagen_alt || a.titulo) + '" fetchpriority="high"><div class="s-articulo-portada-velo"></div>' : "") +
      '<div class="s-articulo-portada-in"><a class="s-articulo-volver" href="' + base + '#articulos">← Volver</a>' +
      '<p class="fecha">' + new Date(a.creado).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" }) + "</p>" +
      "<h1>" + TW.esc(a.titulo) + "</h1></div></section>" +
      '<section class="s-articulo-cuerpo-seccion"><div class="contenedor s-cuerpo-articulo">' +
      TW.textoRico(a.cuerpo) + "</div></section>";
    return;
  }

  // ---------- portada del sitio
  if (TW.registrarVisita) TW.registrarVisita(sitio.id, "visita", null);
  var [rProd, rArt, rPromo, rCursos, rDocs, rFeed] = await Promise.all([
    TW.sb.from("productos").select("*").eq("sitio_id", sitio.id).eq("publicado", true).order("orden"),
    TW.sb.from("articulos").select("id, titulo, slug, extracto, imagen_url, creado").eq("sitio_id", sitio.id).eq("publicado", true).order("creado", { ascending: false }),
    TW.sb.from("promociones").select("*").eq("sitio_id", sitio.id).eq("activa", true).order("orden"),
    TW.sb.from("cursos").select("*").eq("sitio_id", sitio.id).eq("publicado", true).order("creado"),
    TW.sb.from("documentos_indice").select("*").eq("sitio_id", sitio.id).order("creado", { ascending: false }),
    TW.sb.from("publicaciones").select("*").eq("sitio_id", sitio.id).eq("alcance", "publico").order("creada", { ascending: false }).limit(20)
  ]);
  var productos = rProd.data || [];
  var destacados = productos.filter(function (p) { return p.destacado; });

  function stockTotal(p) { return TW.stockTotalProd(p); }
  function coloresDe(p) { return (Array.isArray(p.colores) ? p.colores : []).filter(function (c) { return c && c.nombre; }); }
  function tallesDeColor(p, colorNombre) {
    var cols = coloresDe(p);
    if (colorNombre) for (var i = 0; i < cols.length; i++) if (cols[i].nombre === colorNombre && Array.isArray(cols[i].talles) && cols[i].talles.length) return cols[i].talles;
    return Array.isArray(p.variantes) ? p.variantes : [];
  }
  function colorInicial(p) {
    var cols = coloresDe(p);
    for (var i = 0; i < cols.length; i++) if (TW.stockVariante(p, cols[i].nombre, null) !== 0) return cols[i].nombre;
    return cols.length ? cols[0].nombre : null;
  }
  function chipsTallesHtml(p, colorNombre, elegible) {
    var lista = tallesDeColor(p, colorNombre);
    if (!lista.length) return "";
    var mostrarStock = !!(sitio.config && sitio.config.mostrar_stock);
    var yaSel = false;
    return '<div class="s-talles' + (elegible ? " s-talles-sel" : "") + '" aria-label="Talles">' + lista.map(function (v) {
      var conStock = Number(v.s) > 0;
      var sel = elegible && conStock && !yaSel; if (sel) yaSel = true;
      return '<span class="s-talle' + (conStock ? "" : " s-talle-sin") + (sel ? " sel" : "") + '" data-talle="' + TW.esc(v.t) + '">' + TW.esc(v.t) + (mostrarStock && conStock ? " (" + Number(v.s) + ")" : "") + "</span>";
    }).join("") + "</div>";
  }
  function chipsColoresHtml(p, elegible) {
    var cols = coloresDe(p);
    if (!cols.length) return "";
    var ini = colorInicial(p);
    return '<p class="s-color-et">Color: <strong data-color-nombre>' + TW.esc(ini || "") + '</strong></p>' +
      '<div class="s-colores" aria-label="Colores">' + cols.map(function (c) {
        var sinStock = TW.stockVariante(p, c.nombre, null) === 0;
        return '<button type="button" class="s-color' + (c.nombre === ini ? " sel" : "") + (sinStock ? " s-color-sin" : "") + '" data-color="' + TW.esc(c.nombre) + '" style="--c:' + TW.esc(c.hex || "#999999") + '" title="' + TW.esc(c.nombre) + '" aria-label="Color ' + TW.esc(c.nombre) + '"' + (elegible ? "" : " disabled") + "></button>";
      }).join("") + "</div>";
  }
  function tarjetaProducto(p) {
    var tipo = { fisico: "Producto físico", digital: "Producto digital", servicio: "Servicio" }[p.tipo] || "";
    var ahora = Date.now();
    var finOferta = p.oferta_hasta ? new Date(p.oferta_hasta).getTime() : null;
    var enOferta = p.precio != null && p.precio_oferta != null && Number(p.precio_oferta) < Number(p.precio) && (!finOferta || finOferta > ahora);
    var precioHtml = "";
    if (p.precio != null) {
      if (enOferta) {
        var dto = Math.round((1 - Number(p.precio_oferta) / Number(p.precio)) * 100);
        precioHtml = '<p class="s-precio"><span class="s-tachado">' + TW.precio(p.precio, TW.monedaNativa(sitio.config)) + '</span> <span class="s-oferta">' + TW.precio(p.precio_oferta, TW.monedaNativa(sitio.config)) + '</span> <span class="s-badge s-badge-oferta">−' + dto + '%</span></p>' +
          (finOferta ? '<p class="s-cuenta" data-hasta="' + TW.esc(p.oferta_hasta) + '">Oferta flash</p>' : "");
      } else {
        precioHtml = '<p class="s-precio">' + TW.precio(p.precio, TW.monedaNativa(sitio.config)) + "</p>";
      }
    }
    var st = stockTotal(p);
    var umbral = (sitio.config && Number(sitio.config.stock_bajo)) || 3;
    var agotado = st !== null && st <= 0;
    var stockHtml = "";
    if (agotado) stockHtml = '<p><span class="s-badge s-badge-agotado">Agotado</span></p>';
    else if (st !== null && st <= umbral) stockHtml = '<p><span class="s-badge s-badge-ultimas">¡Últimas ' + st + '!</span></p>';
    var mostrarStock = !!(sitio.config && sitio.config.mostrar_stock);
    var stockLineaHtml = (mostrarStock && st !== null && st > 0) ? '<p class="s-stock">' + (Array.isArray(p.variantes) && p.variantes.length ? "Stock total: " : "Stock: ") + st + "</p>" : "";
    var elegible = !!wa && !agotado;
    var coloresHtml = chipsColoresHtml(p, elegible);
    var tallesHtml = '<div class="s-talles-zona">' + chipsTallesHtml(p, colorInicial(p), elegible) + "</div>";
    var urlDetalle = "/producto/" + encodeURIComponent(sitio.slug) + "/" + encodeURIComponent(p.slug || p.id);
    var linkPago = (TW.cobrable ? TW.cobrable(p, sitio.config) : true) ? (TW.linkPagoEfectivo ? TW.linkPagoEfectivo(p) : null) : null;
    var boton = agotado
      ? '<span class="btn s-btn-agotado">Sin stock</span>'
      : (linkPago
        ? '<a class="btn btn-acento" href="' + TW.esc(linkPago) + '" target="_blank" rel="noopener">Comprar</a>'
        : (p.tipo === "servicio" && (TW.cobrable ? TW.cobrable(p, sitio.config) : true)
          ? '<a class="btn btn-acento" href="' + urlDetalle + '">' + TW.esc(TW.textoBotonServicio(sitio, p)) + "</a>"
          : (wa ? '<a class="btn' + (p.tipo === "servicio" ? " btn-acento" : "") + '" href="' + wa + '" target="_blank" rel="noopener">' + (p.tipo === "servicio" ? TW.esc(TW.textoBotonServicio(sitio, p)) : "Consultar") + "</a>" : "")));
    var btnCarrito = (wa && !agotado && p.tipo === "fisico") ? '<button type="button" class="btn car-add' + (linkPago ? "" : " btn-acento") + '" data-car-add="' + p.id + '">Agregar al carrito</button>' : "";
    var stepper = btnCarrito ? '<div class="car-cant s-cant" aria-label="Cantidad"><button type="button" data-cant-menos aria-label="Quitar uno">−</button><span data-cant-n>1</span><button type="button" data-cant-mas aria-label="Agregar uno">+</button></div>' : "";
    var acciones = btnCarrito
      ? (linkPago ? boton + stepper + btnCarrito : stepper + btnCarrito + '<a class="btn" href="' + urlDetalle + '">Ver detalle</a>')
      : boton + '<a class="btn" href="' + urlDetalle + '">Ver detalle</a>';
    var servicioADetalle = p.tipo === "servicio" && !agotado && ((p.turnos && (p.turnos_modo || "pago") !== "directo") || (!p.turnos && (p.turnos_modo || "pago") === "pago" && Number(p.precio) > 0 && (TW.cobrable ? TW.cobrable(p, sitio.config) : true)));
    var etiquetaDetalle = servicioADetalle ? TW.textoBotonServicio(sitio, p) : (p.tipo === "digital" && !agotado ? ((sitio.config && sitio.config.texto_boton_digital) || "Adquiérelo ya") : null);
    if (etiquetaDetalle !== null) {
      acciones = '<a class="btn btn-acento" href="' + urlDetalle + '">' + TW.esc(etiquetaDetalle) + "</a>" + '<a class="btn" href="' + urlDetalle + '">Ver detalle</a>';
    }
    return '<article class="s-tarjeta' + (agotado ? " s-agotada" : "") + '" data-categoria="' + TW.esc(p.categoria || "") + '">' +
      (p.imagen_url ? '<a href="' + urlDetalle + '"><img src="' + TW.esc(TW.imgUrl(p.imagen_url, 600)) + '" alt="' + TW.esc(p.imagen_alt || p.nombre) + '"></a>' : "") +
      '<div class="s-tarjeta-cuerpo"><p class="s-tipo">' + tipo + "</p><h3>" + TW.esc(p.nombre) + "</h3>" +
      "<p class=\"s-desc\">" + TW.esc(TW.textoPlano(p.descripcion)) + "</p>" +
      precioHtml + stockHtml + coloresHtml + tallesHtml + stockLineaHtml +
      '<div class="s-tarjeta-acciones">' + acciones + '</div></div></article>';
  }
  var TEXTOS_SEC = (sitio.config && sitio.config.secciones_textos) || {};
  function seccion(id, titulo, bajada, contenido) {
    // Textos personalizados del dueno (panel > Mi sitio > Textos de las
    // secciones). Si un campo quedo vacio, vale el texto por defecto de
    // la llamada: no se distingue "vacio a proposito" de "sin editar".
    var tx = TEXTOS_SEC[id];
    if (tx) { if (tx.titulo) titulo = TW.esc(tx.titulo); if (tx.bajada !== undefined && tx.bajada !== null && tx.bajada !== "") bajada = TW.esc(tx.bajada); }
    if (!contenido) return "";
    return '<section class="s-seccion" id="' + id + '"><div class="contenedor"><h2>' +
      titulo + "</h2>" + (bajada ? '<p class="bajada">' + bajada + "</p>" : "") + contenido + "</div></section>";
  }

  var ICONOS = {
    vela: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1.2 1.6 2 2.7 2 4a2 2 0 1 1-4 0c0-1.3.8-2.4 2-4z"/><path d="M7 21v-5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v5"/><path d="M4.5 21h15"/></svg>',
    luna: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5z"/></svg>',
    estrella: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
    carta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M12 8.2l.9 1.9 2.1.3-1.5 1.5.35 2.1L12 13l-1.85 1-.35-2.1-1.5-1.5 2.1-.3z"/></svg>',
    libro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2z"/><path d="M12 6.5v13"/></svg>',
    cristal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10l3 5-8 11L4 9z"/><path d="M4 9h16"/><path d="M12 20L9.2 9 12 4l2.8 5z"/></svg>',
    ojo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    llave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="14.5" r="4.5"/><path d="M11.3 11.2L20 2.5"/><path d="M16.8 5.7l2.7 2.7"/></svg>',
    pocion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4"/><path d="M11 3v5.2L6.6 15a3 3 0 0 0 2.7 4.5h5.4a3 3 0 0 0 2.7-4.5L13 8.2V3"/><path d="M8.2 15h7.6"/></svg>',
    planta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-7"/><path d="M12 14c0-3.8 2.8-5.8 6.5-5.8 0 3.8-2.3 6-6.5 5.8z"/><path d="M12 11.5c0-3.2-2.4-4.9-5.5-4.9 0 3.2 2 5.1 5.5 4.9z"/></svg>',
    camion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h12v10H2z"/><path d="M14 10h3.6L21 13.4V16h-7z"/><circle cx="6.5" cy="17.8" r="1.9"/><circle cx="16.8" cy="17.8" r="1.9"/><path d="M8.4 17.8h6.5"/></svg>',
    paquete: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8L12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/><path d="M7.5 5.6l9 5"/></svg>',
    remera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.2 3.5L3 7l1.8 3.4L7 9v11.5h10V9l2.2 1.4L21 7l-5.2-3.5a3.9 3.9 0 0 1-7.6 0z"/></svg>',
    comida: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 2.8v6.4M4 2.8v3.6a2.5 2.5 0 0 0 5 0V2.8"/><path d="M6.5 9.2v12"/><path d="M17.5 2.8c-1.7 1.3-2.6 3.5-2.6 5.9 0 1.9 1 3.1 2.6 3.1v9.4"/><path d="M17.5 2.8v18.4" opacity="0"/></svg>',
    tarjeta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/></svg>',
    billete: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M5.8 9.8h.01M18.2 14.2h.01"/></svg>',
    reloj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21.2S5.4 15.9 5.4 10.2a6.6 6.6 0 0 1 13.2 0c0 5.7-6.6 11-6.6 11z"/><circle cx="12" cy="10.2" r="2.4"/></svg>',
    escudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8l7.2 2.8v5.6c0 4.8-3.4 7.9-7.2 9.8C8.2 19.1 4.8 16 4.8 11.2V5.6z"/><path d="M8.8 11.8l2.2 2.2 4.2-4.4"/></svg>',
    etiqueta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4L13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.6" cy="7.6" r="1.3"/></svg>',
    regalo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8s-4.2.2-4.2-2A1.9 1.9 0 0 1 11.5 5C12.3 6 12 8 12 8zM12 8s4.2.2 4.2-2A1.9 1.9 0 0 0 12.5 5C11.7 6 12 8 12 8z"/></svg>',
    calendario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4M16 3v4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.6l5.2 5L20 6.8"/></svg>',
    corazon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4C6.8 16.4 3.4 13.2 3.4 9.7A4.5 4.5 0 0 1 7.9 5.2c1.7 0 3.2.9 4.1 2.3a5.2 5.2 0 0 1 4.1-2.3 4.5 4.5 0 0 1 4.5 4.5c0 3.5-3.4 6.7-8.6 10.7z"/></svg>',
    casa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11L12 3.5 20.5 11"/><path d="M5.8 9.3V20.5h12.4V9.3"/><path d="M9.8 20.5v-5.6h4.4v5.6"/></svg>'
  };
  var rasgosSitio = Array.isArray(sitio.rasgos) ? sitio.rasgos : [];
  var html = "";
  var BLOQUES = {};

  // Quien soy: con foto, el hero es una portada a pantalla completa
  if (mod.quienes !== false) {
    var botonesContacto =
      '<div class="s-contacto">' +
      (wa ? '<a class="btn btn-acento" href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a>' : "") +
      (sitio.email ? '<a class="btn" href="mailto:' + TW.esc(sitio.email) + '">Email</a>' : "") +
      '<span id="s-miembro"><a class="btn" href="/panel.html?s=' + encodeURIComponent(slug) + '">Unirse al sitio</a></span>' +
      "</div>";
    var avatarHtml = (sitio.avatar_url && !(sitio.config && sitio.config.avatar_visible === false)) ? '<img class="s-avatar" src="' + TW.esc(TW.imgUrl(sitio.avatar_url, 400)) + '" alt="' + TW.esc(sitio.nombre) + '">' : "";
    if (sitio.foto_url) {
      html += '<section class="s-hero s-hero--portada" id="quienes">' +
        '<img class="s-portada-img" src="' + TW.esc(TW.imgUrl(sitio.foto_url, 1920, "auto:good")) + '" alt="">' +
        '<div class="contenedor s-hero-in"><div class="s-hero-texto">' +
        avatarHtml +
        "<h1>" + TW.esc(sitio.nombre) + "</h1>" +
        "<p>" + TW.esc(sitio.descripcion) + "</p>" +
        botonesContacto +
        "</div></div></section>" +
        (sitio.quienes_somos ? '<div class="contenedor s-quienes"><div class="s-cuerpo-articulo">' + TW.textoRico(sitio.quienes_somos) + "</div></div>" : "");
    } else {
      html += '<section class="s-hero" id="quienes"><div class="contenedor s-hero-in"><div>' +
        avatarHtml +
        "<h1>" + TW.esc(sitio.nombre) + "</h1>" +
        "<p>" + TW.esc(sitio.descripcion) + "</p>" +
        (sitio.quienes_somos ? '<div class="s-cuerpo-articulo">' + TW.textoRico(sitio.quienes_somos) + "</div>" : "") +
        botonesContacto +
        "</div></div></section>";
    }
  }

  // Rasgos con iconos, bajo la presentacion
  if (rasgosSitio.length) {
    html += '<div class="contenedor"><div class="s-rasgos">' + rasgosSitio.map(function (r) {
      return '<div class="s-rasgo"><span class="s-rasgo-ico">' + (ICONOS[r.icono] || ICONOS.estrella) + '</span><span class="s-rasgo-titulo">' + TW.esc(r.titulo || "") + "</span>" +
        (r.descripcion ? '<span class="s-rasgo-desc">' + TW.esc(r.descripcion) + "</span>" : "") + "</div>";
    }).join("") + "</div></div>";
  }

  // Testimonios: carrusel horizontal de fotos 9:16 que avanza solo
  if (mod.testimonios && testisNav.length) {
    BLOQUES.testimonios = seccion("testimonios", TW.esc(sitio.testimonios_titulo || "Testimonios"), "",
      '<div class="s-testis"><div class="s-testis-track">' + testisNav.map(function (t) {
        return '<figure class="s-testi"><img src="' + TW.esc(TW.imgUrl(t.imagen_url, 700)) + '" alt="' + TW.esc(t.texto || "Testimonio") + '" loading="lazy">' +
          (t.texto && t.pie !== false ? "<figcaption>" + TW.esc(t.texto) + "</figcaption>" : "") + "</figure>";
      }).join("") + '</div>' +
      (testisNav.length > 1 ? '<button type="button" class="s-testis-flecha s-testis-ant" aria-label="Testimonios anteriores"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5 8 12l6.5 7"/></svg></button><button type="button" class="s-testis-flecha s-testis-sig" aria-label="Testimonios siguientes"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 5 16 12l-6.5 7"/></svg></button>' : "") +
      (testisNav.length > 1 ? '<div class="s-testis-dots">' + testisNav.map(function (t, i) {
        return '<button type="button" aria-label="Ir a la foto ' + (i + 1) + '"></button>';
      }).join("") + "</div>" : "") + "</div>");
  }

  // Equipo: fotos del equipo o de como se trabaja; el nombre de la
  // seccion lo elige el dueno (sitios.equipo_titulo).
  var equipoSitio = Array.isArray(sitio.equipo) ? sitio.equipo.filter(function (e) { return e && e.imagen_url; }) : [];
  if (mod.equipo && equipoSitio.length) {
    BLOQUES.equipo = seccion("equipo", TW.esc(sitio.equipo_titulo || "Equipo"), "",
      '<div class="s-equipo">' + equipoSitio.map(function (e) {
        return '<figure class="s-equipo-card"><img src="' + TW.esc(TW.imgUrl(e.imagen_url, 700)) + '" alt="' + TW.esc(e.titulo || "Equipo") + '" loading="lazy">' +
          ((e.titulo || e.texto) ? "<figcaption>" + (e.titulo ? "<h3>" + TW.esc(e.titulo) + "</h3>" : "") +
          (e.texto ? "<p>" + TW.esc(e.texto) + "</p>" : "") + "</figcaption>" : "") + "</figure>";
      }).join("") + "</div>");
  }

  // Contacto: direccion, telefono, WhatsApp, email, horario, redes y
  // mapa de Google. El mapa sale de mapa_url (enlace de insercion) o se
  // genera desde la direccion.
  var redesSitio = sitio.redes || {};
  var REDES_ICO = {
    instagram: ["Instagram", '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor"/>'],
    facebook: ["Facebook", '<path d="M15.5 3.5H14a4 4 0 0 0-4 4V10H7.5v3.5H10v7h3.5v-7h2.6l.6-3.5h-3.2V7.8c0-.7.5-1.3 1.3-1.3h1.7z"/>'],
    tiktok: ["TikTok", '<path d="M14.5 3.5v10.8a3.9 3.9 0 1 1-3.15-3.85"/><path d="M14.5 3.5c.35 2.3 1.85 3.9 4.2 4.2"/>'],
    youtube: ["YouTube", '<rect x="2.8" y="6" width="18.4" height="12.5" rx="3.5"/><path d="M10.2 9.6l4.8 2.65-4.8 2.65z" fill="currentColor" stroke="none"/>']
  };
  var hayRedes = Object.keys(REDES_ICO).some(function (k) { return redesSitio[k]; });
  if (mod.contacto && (sitio.direccion || sitio.telefono || sitio.whatsapp || sitio.email || sitio.horario || sitio.mapa_url || hayRedes)) {
    function dato(ico, etiqueta, valorHtml) {
      return '<div class="s-dato s-contacto-anim"><span class="s-dato-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ico + '</svg></span><div><span class="s-dato-et">' + etiqueta + '</span>' + valorHtml + "</div></div>";
    }
    var ICO_PIN = '<path d="M12 21s-6.5-5.4-6.5-10.4A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.6C18.5 15.6 12 21 12 21z"/><circle cx="12" cy="10.4" r="2.3"/>';
    var ICO_TEL = '<path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.8 1.8 0 0 1-2 2A15 15 0 0 1 3 6a1.8 1.8 0 0 1 2-2z"/>';
    var ICO_WA = '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path fill="currentColor" stroke="none" transform="translate(6.4 6.4) scale(0.48)" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>';
    var ICO_MAIL = '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>';
    var ICO_RELOJ = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
    var filas = "";
    if (sitio.direccion) filas += dato(ICO_PIN, "Dirección", '<span class="s-dato-val">' + TW.esc(sitio.direccion) + "</span>");
    if (sitio.telefono) filas += dato(ICO_TEL, "Teléfono", '<a class="s-dato-val" href="tel:' + TW.esc(String(sitio.telefono).replace(/[^0-9+]/g, "")) + '">' + TW.esc(sitio.telefono) + "</a>");
    if (sitio.whatsapp) filas += dato(ICO_WA, "WhatsApp", '<a class="s-dato-val" href="https://wa.me/' + String(sitio.whatsapp).replace(/\D/g, "") + '" target="_blank" rel="noopener">Escribinos ahora</a>');
    if (sitio.email) filas += dato(ICO_MAIL, "Email", '<a class="s-dato-val" href="mailto:' + TW.esc(sitio.email) + '">' + TW.esc(sitio.email) + "</a>");
    if (sitio.horario) filas += dato(ICO_RELOJ, "Horario", '<span class="s-dato-val">' + TW.esc(sitio.horario) + "</span>");
    var chipsRedes = Object.keys(REDES_ICO).filter(function (k) { return redesSitio[k]; }).map(function (k) {
      return '<a class="s-pie-link" href="' + TW.esc(redesSitio[k]) + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + REDES_ICO[k][1] + "</svg><span>" + REDES_ICO[k][0] + "</span></a>";
    }).join("");
    var mapaSrc = "";
    if (sitio.mapa_url && /^https?:\/\//i.test(sitio.mapa_url)) mapaSrc = sitio.mapa_url;
    else if (sitio.direccion) mapaSrc = "https://www.google.com/maps?q=" + encodeURIComponent(sitio.direccion) + "&output=embed";
    BLOQUES.contacto = seccion("contacto", "Contacto", "",
      '<div class="s-contacto' + (mapaSrc ? "" : " sin-mapa") + '"><div class="s-contacto-info">' + filas +
      (chipsRedes ? '<div class="s-contacto-redes s-contacto-anim">' + chipsRedes + "</div>" : "") + "</div>" +
      (mapaSrc ? '<div class="s-contacto-mapa s-contacto-anim"><iframe src="' + TW.esc(mapaSrc) + '" loading="lazy" title="Mapa" referrerpolicy="no-referrer-when-downgrade"></iframe></div>' : "") + "</div>" +
      '<form class="s-form s-contacto-anim" id="s-form-contacto" novalidate><h3 class="s-form-tit">Escribinos un mensaje</h3>' +
      '<div class="s-form-fila"><input type="text" name="nombre" maxlength="80" placeholder="Tu nombre" autocomplete="name">' +
      '<input type="email" name="email" maxlength="120" placeholder="Tu email" autocomplete="email"></div>' +
      '<textarea name="mensaje" rows="4" maxlength="2000" placeholder="¿En qué te ayudamos?"></textarea>' +
      '<input type="text" name="empresa" class="s-hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="submit" class="s-form-btn">Enviar mensaje</button>' +
      '<p class="s-form-aviso" role="status" hidden></p></form>');
  }

  // Promociones
  if (mod.promociones && (rPromo.data || []).length) {
    BLOQUES.promociones = seccion("promociones", "Promociones", "", '<div class="s-promos">' +
      rPromo.data.map(function (pr) {
        return '<div class="s-promo">' +
          (pr.imagen_url ? '<img src="' + TW.esc(TW.imgUrl(pr.imagen_url, 600)) + '" alt="' + TW.esc(pr.imagen_alt || pr.titulo) + '">' : "") +
          "<div><h3>" + TW.esc(pr.titulo) + "</h3><p>" + TW.esc(TW.textoPlano(pr.descripcion)) + "</p></div>" +
          (pr.link ? '<a class="btn btn-acento" href="' + TW.esc(pr.link) + '" target="_blank" rel="noopener">Ver</a>' : "") +
          "</div>";
      }).join("") + "</div>");
  }

  // Destacados
  if (mod.destacados && destacados.length) {
    BLOQUES.destacados = seccion("destacados", "Destacados", "", '<div class="s-grilla">' + destacados.map(tarjetaProducto).join("") + "</div>");
  }

  // Productos y servicios
  if (mod.productos !== false && productos.length) {
    var cats = [];
    productos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) < 0) cats.push(p.categoria); });
    var filtrosHtml = cats.length > 1
      ? '<div class="s-filtros"><button type="button" class="s-filtro activo" data-filtro="">Todas</button>' +
        cats.map(function (c) { return '<button type="button" class="s-filtro" data-filtro="' + TW.esc(c) + '">' + TW.esc(c) + "</button>"; }).join("") + "</div>"
      : "";
    BLOQUES.productos = seccion("productos", "Productos y servicios", "", filtrosHtml + '<div class="s-grilla">' + productos.map(tarjetaProducto).join("") + "</div>");
  }

  // Cursos
  if (mod.cursos !== false && (rCursos.data || []).length) {
    BLOQUES.cursos = seccion("cursos", "Cursos y talleres", "Clases en video y audio, para mirar a tu ritmo.", '<div class="s-grilla">' +
      rCursos.data.map(function (c) {
        return '<article class="s-tarjeta">' +
          (c.imagen_url ? '<img src="' + TW.esc(TW.imgUrl(c.imagen_url, 600)) + '" alt="' + TW.esc(c.imagen_alt || c.titulo || c.nombre || "") + '">' : "") +
          '<div class="s-tarjeta-cuerpo"><h3>' + TW.esc(c.titulo) + '</h3><p class="s-desc">' + TW.esc(TW.textoPlano(c.descripcion)) + "</p>" +
          (c.precio != null ? '<p class="s-precio">' + TW.precio(c.precio, TW.monedaNativa(sitio.config)) + "</p>" : "") +
          '<a class="btn btn-acento" href="/curso/' + encodeURIComponent(slug) + "/" + encodeURIComponent(c.slug || c.id) + '">Ver el curso</a>' +
          "</div></article>";
      }).join("") + "</div>");
  }

  // Articulos
  if (mod.articulos !== false && (rArt.data || []).length) {
    BLOQUES.articulos = seccion("articulos", "Artículos", "", '<div class="s-lista">' +
      rArt.data.map(function (a2) {
        return '<article class="s-articulo">' +
          (a2.imagen_url ? '<img class="s-articulo-img" src="' + TW.esc(TW.imgUrl(a2.imagen_url, 600)) + '" alt="' + TW.esc(a2.imagen_alt || a2.titulo) + '">' : "") +
          '<div class="s-articulo-cuerpo"><p class="fecha">' +
          new Date(a2.creado).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) + "</p>" +
          '<h3><a href="/articulo/' + encodeURIComponent(slug) + "/" + encodeURIComponent(a2.slug) + '">' + TW.esc(a2.titulo) + "</a></h3>" +
          "<p>" + TW.esc(TW.textoPlano(a2.extracto)) + "</p></div></article>";
      }).join("") + "</div>");
  }

  // Documentos (catalogo publico; el archivo se entrega segun acceso)
  var docs = rDocs.data || [];
  if (mod.documentos && docs.length) {
    var usuario = await TW.usuario();
    var misAccesos = {};
    if (usuario) {
      var racc = await TW.sb.from("accesos_documentos").select("documento_id").eq("alumno_id", usuario.id).eq("estado", "activa");
      (racc.data || []).forEach(function (x) { misAccesos[x.documento_id] = true; });
    }
    // En el indice NO se muestran medios de pago: cada documento abre
    // su pantalla de detalle (/documento/<slug>/<id>) con el precio,
    // los medios e instrucciones y el envio de comprobante.
    BLOQUES.documentos = seccion("documentos", "Documentos", "Material de estudio del maestro.", '<div class="s-libros">' +
      docs.map(function (d) {
        var gratis = Number(d.precio) === 0;
        var urlDetalle = "/documento/" + encodeURIComponent(sitio.slug) + "/" + encodeURIComponent(d.slug || d.id);
        var estado = !gratis && misAccesos[d.id] ? '<span class="s-badge">Tuyo</span>' : "";
        var portada = d.imagen_url
          ? '<img class="s-libro-portada" src="' + TW.esc(TW.imgUrl(d.imagen_url, 400)) + '" alt="' + TW.esc(d.imagen_alt || d.titulo) + '">'
          : '<span class="s-libro-portada s-libro-tapa"><span>' + TW.esc(d.titulo) + "</span></span>";
        return '<article class="s-libro"><a class="s-libro-escena" href="' + urlDetalle + '" aria-label="' + TW.esc(d.titulo) + '"><span class="s-libro-3d"><span class="s-libro-atras"></span><span class="s-libro-lomo"></span><span class="s-libro-paginas"></span>' + portada + '<span class="s-libro-brillo"></span></span></a>' +
          '<div class="s-libro-info"><h3><a href="' + urlDetalle + '">' + TW.esc(d.titulo) + "</a></h3>" +
          (d.descripcion ? "<p class=\"s-desc\">" + TW.esc(TW.textoPlano(d.descripcion)) + "</p>" : "") +
          '<p class="s-libro-precio"><span class="s-precio">' + TW.precio(d.precio, TW.monedaNativa(sitio.config)) + "</span>" + estado + "</p>" +
          '<a class="btn" href="' + urlDetalle + '">Ver detalle</a></div></article>';
      }).join("") + "</div>");
  }

  // Feed publico del maestro
  if (mod.feed && (rFeed.data || []).length) {
    BLOQUES.novedades = seccion("novedades", "Novedades", "", '<div class="s-feed">' +
      rFeed.data.map(function (p) {
        return '<article class="s-feed-item"><p class="fecha">' +
          new Date(p.creada).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) + "</p>" +
          "<p>" + TW.esc(p.texto) + "</p>" +
          (p.imagen_url ? '<img src="' + TW.esc(TW.imgUrl(p.imagen_url, 700)) + '" alt="' + TW.esc(p.imagen_alt || p.nombre) + '">' : "") + "</article>";
      }).join("") + "</div>");
  }

  // Las secciones se pegan en el orden que el dueno eligio
  // arrastrando los modulos en su panel (config.orden); las que no
  // figuran van despues, en el orden de siempre.
  var ORDEN_DEF = ["testimonios", "promociones", "destacados", "productos", "cursos", "articulos", "documentos", "equipo", "contacto", "novedades"];
  var ordenSitio = (sitio.config && Array.isArray(sitio.config.orden)) ? sitio.config.orden : [];
  ordenSitio.filter(function (k) { return ORDEN_DEF.indexOf(k) >= 0; })
    .concat(ORDEN_DEF.filter(function (k) { return ordenSitio.indexOf(k) < 0; }))
    .forEach(function (k) { if (BLOQUES[k]) html += BLOQUES[k]; });
  // Enlaces a secciones que este sitio no tiene (ej. Cursos sin
  // cursos publicados) no se muestran: ancla muerta = friccion.
  setTimeout(function () {
    document.querySelectorAll('a[href^="#"], a[href*="#"]').forEach(function (a) {
      var h = a.getAttribute("href") || "";
      var id = h.split("#")[1];
      if (!id) return;
      var enEstaPagina = h.charAt(0) === "#" || h.indexOf(base + "#") === 0;
      if (enEstaPagina && !document.getElementById(id)) a.remove();
    });
  }, 0);

  // Carrusel de testimonios: avanza solo cada 4 s, se pausa al
  // tocarlo o pasar el cursor, los puntos saltan a cada foto, las
  // flechas (escritorio, solo si desborda) van y vienen, y la pista
  // se arrastra con el dedo o el mouse y encaja en la foto cercana.
  function iniciarTestis() {
    var caja = document.querySelector(".s-testis");
    if (!caja) return;
    var track = caja.querySelector(".s-testis-track");
    var total = track ? track.children.length : 0;
    if (!track || total < 2) return;
    if (track.scrollWidth <= caja.clientWidth + 2) { caja.classList.add("estatico"); return; }
    var dots = Array.prototype.slice.call(caja.querySelectorAll(".s-testis-dots button"));
    var idx = 0, timer = null, reanudar = null, sincronizando = null;
    var reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function paso() { return track.children[0].offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 14); }
    function maximo() { return Math.max(0, track.scrollWidth - track.clientWidth); }
    function pintarDots() { dots.forEach(function (d, j) { d.classList.toggle("activo", j === idx); }); }
    function ir(i) {
      idx = ((i % total) + total) % total;
      track.scrollTo({ left: Math.min(paso() * idx, maximo()), behavior: reducido ? "auto" : "smooth" });
      pintarDots();
    }
    function auto() { if (!reducido && !timer) timer = setInterval(function () { ir(idx + 1); }, 4000); }
    function pausa() { if (timer) { clearInterval(timer); timer = null; } }
    function reanudarLuego() {
      if (reanudar) clearTimeout(reanudar);
      reanudar = setTimeout(auto, 5000);
    }
    caja.addEventListener("pointerenter", pausa);
    caja.addEventListener("pointerleave", auto);
    dots.forEach(function (d, j) { d.addEventListener("click", function () { ir(j); }); });
    var ant = caja.querySelector(".s-testis-ant"), sig = caja.querySelector(".s-testis-sig");
    if (ant) ant.addEventListener("click", function () { ir(idx - 1); });
    if (sig) sig.addEventListener("click", function () { ir(idx + 1); });
    // El desplazamiento tactil es el nativo del navegador (overflow-x +
    // scroll-snap): ningun intermediario puede romper el gesto. El JS
    // solo sigue el indice para los puntos y el autoplay, y con el
    // mouse arrastra moviendo el scroll (sin snap mientras dura).
    track.addEventListener("scroll", function () {
      if (sincronizando) return;
      sincronizando = setTimeout(function () {
        sincronizando = null;
        var nuevo = Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / paso())));
        if (nuevo !== idx) { idx = nuevo; pintarDots(); }
      }, 80);
    }, { passive: true });
    track.addEventListener("pointerdown", function (ev) {
      pausa();
      if (ev.pointerType !== "mouse" || ev.button !== 0) return;
      ev.preventDefault();
      var inicioX = ev.clientX, baseScroll = track.scrollLeft;
      caja.classList.add("arrastrando");
      try { track.setPointerCapture(ev.pointerId); } catch (e) {}
      function mover(e2) { track.scrollLeft = baseScroll - (e2.clientX - inicioX); }
      function soltar() {
        track.removeEventListener("pointermove", mover);
        track.removeEventListener("pointerup", soltar);
        track.removeEventListener("pointercancel", soltar);
        caja.classList.remove("arrastrando");
        reanudarLuego();
      }
      track.addEventListener("pointermove", mover);
      track.addEventListener("pointerup", soltar);
      track.addEventListener("pointercancel", soltar);
    });
    track.addEventListener("touchstart", pausa, { passive: true });
    track.addEventListener("touchend", reanudarLuego, { passive: true });
    ir(0);
    auto();
  }

  main.innerHTML = html || '<p class="s-error">Este sitio todavia no publico contenido.</p>';

  // ---------- carrito de pedidos por WhatsApp
  if (wa && productos.length && TW.iniciarCarrito) {
    var catalogoCarrito = {};
    productos.forEach(function (p) {
      if (p.tipo !== "fisico") return;
      var finC = p.oferta_hasta ? new Date(p.oferta_hasta).getTime() : null;
      var enOf = p.precio != null && p.precio_oferta != null && Number(p.precio_oferta) < Number(p.precio) && (!finC || finC > Date.now());
      catalogoCarrito[p.id] = { nombre: p.nombre, precio: p.precio == null ? null : Number(enOf ? p.precio_oferta : p.precio), moneda: TW.monedaNativa(sitio.config), imagen: p.imagen_url || "", variantes: Array.isArray(p.variantes) ? p.variantes : null, colores: coloresDe(p), stock: stockTotal(p) };
    });
    TW.iniciarCarrito(sitio, catalogoCarrito);
    function tarjetaDe(el) { return el ? el.closest("article") : null; }
    function prodDe(card) { var b = card ? card.querySelector("[data-car-add]") : null; return b ? catalogoCarrito[b.dataset.carAdd] : null; }
    function selDe(card, clase) { var x = card ? card.querySelector(clase + ".sel") : null; return x ? (x.dataset.color || x.dataset.talle) : null; }
    function topeDe(card) {
      var prod = prodDe(card); if (!prod) return 99;
      var t = TW.stockVariante(prod, selDe(card, ".s-color"), selDe(card, ".s-talle"));
      return t === null ? 99 : Math.max(1, t);
    }
    function fijarCant(card, n) {
      var span = card ? card.querySelector("[data-cant-n]") : null;
      if (span) span.textContent = Math.max(1, Math.min(topeDe(card), n));
    }
    main.addEventListener("click", function (ev) {
      var chipColor = ev.target.closest(".s-color:not(.s-color-sin)");
      if (chipColor) {
        var cardC = tarjetaDe(chipColor);
        chipColor.parentElement.querySelectorAll(".s-color").forEach(function (x) { x.classList.remove("sel"); });
        chipColor.classList.add("sel");
        var nom = cardC ? cardC.querySelector("[data-color-nombre]") : null;
        if (nom) nom.textContent = chipColor.dataset.color;
        var prodC = prodDe(cardC);
        var zona = cardC ? cardC.querySelector(".s-talles-zona") : null;
        if (zona && prodC) zona.innerHTML = chipsTallesHtml(prodC, chipColor.dataset.color, true);
        fijarCant(cardC, 1);
        return;
      }
      var chip = ev.target.closest(".s-talles-sel .s-talle:not(.s-talle-sin)");
      if (chip) {
        chip.parentElement.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
        chip.classList.add("sel");
        var cardT = tarjetaDe(chip);
        var spanT = cardT ? cardT.querySelector("[data-cant-n]") : null;
        if (spanT) fijarCant(cardT, Number(spanT.textContent) || 1);
        return;
      }
      var bMenos = ev.target.closest("[data-cant-menos]");
      var bMas = ev.target.closest("[data-cant-mas]");
      if (bMenos || bMas) {
        var cardN = tarjetaDe(bMenos || bMas);
        var spanN = cardN ? cardN.querySelector("[data-cant-n]") : null;
        if (spanN) fijarCant(cardN, (Number(spanN.textContent) || 1) + (bMas ? 1 : -1));
        return;
      }
      var btnAdd = ev.target.closest("[data-car-add]");
      if (btnAdd && TW._carritoAgregar) {
        var card = tarjetaDe(btnAdd);
        var spanA = card ? card.querySelector("[data-cant-n]") : null;
        TW._carritoAgregar(btnAdd.dataset.carAdd, selDe(card, ".s-talle"), spanA ? Number(spanA.textContent) || 1 : 1, false, selDe(card, ".s-color"));
        var original = btnAdd.textContent;
        btnAdd.textContent = "¡Agregado!";
        setTimeout(function () { btnAdd.textContent = original; }, 1200);
      }
    });
  }
  iniciarTestis();
  // La barra solo enlaza a secciones que existen de verdad: si un modulo
  // esta desactivado o quedo vacio, su seccion no se renderiza y el
  // enlace sobra. «Quien soy» cuenta como vacio si el sitio no tiene
  // descripcion ni texto de presentacion.
  nav.querySelectorAll('.s-links a[href^="#"]').forEach(function (a) {
    var id = a.getAttribute("href").slice(1);
    var sec = document.getElementById(id);
    if (!sec || (id === "quienes" && !sitio.descripcion && !sitio.quienes_somos)) a.remove();
  });
  // Membresia del sitio: unirse, o chip de miembro (la membresia es de
  // este sitio solamente; no conecta con otros sitios de la plataforma)
  var zonaMiembro = document.getElementById("s-miembro");
  if (zonaMiembro) {
    pendientes.push((async function () {
      var u = await TW.usuario();
      if (!u) {
        zonaMiembro.innerHTML = '<a class="btn" href="/panel.html?s=' + encodeURIComponent(slug) + '">Unirse al sitio</a>';
        return;
      }
      if (sitio.dueno_id && u.id === sitio.dueno_id) { zonaMiembro.innerHTML = ""; return; }
      var pintarMiembro = async function () {
        var rm = await TW.sb.from("miembros").select("origen").eq("sitio_id", sitio.id).eq("usuario_id", u.id).maybeSingle();
        if (rm.data) {
          zonaMiembro.innerHTML = '<span class="s-miembro-chip">Sos miembro de este sitio</span>' +
            (rm.data.origen === "manual" ? ' <button class="btn btn-chico" id="s-salir" type="button">Dejar de serlo</button>' : "");
          var bs = document.getElementById("s-salir");
          if (bs) bs.addEventListener("click", async function () {
            await TW.sb.from("miembros").delete().eq("sitio_id", sitio.id).eq("usuario_id", u.id);
            pintarMiembro();
          });
        } else {
          zonaMiembro.innerHTML = '<button class="btn" id="s-unirse" type="button">Unirse al sitio</button>';
          document.getElementById("s-unirse").addEventListener("click", async function () {
            await TW.sb.from("miembros").insert({ sitio_id: sitio.id, usuario_id: u.id, origen: "manual" });
            pintarMiembro();
          });
        }
      };
      pintarMiembro();
    })());
  }
  // Filtros por categoria del catalogo
  main.querySelectorAll(".s-filtro").forEach(function (b) {
    b.addEventListener("click", function () {
      main.querySelectorAll(".s-filtro").forEach(function (x) { x.classList.remove("activo"); });
      b.classList.add("activo");
      var f = b.dataset.filtro;
      main.querySelectorAll("#productos .s-tarjeta").forEach(function (t) {
        t.style.display = !f || t.dataset.categoria === f ? "" : "none";
      });
    });
  });
  // Cuenta regresiva de ofertas flash
  var cuentas = main.querySelectorAll(".s-cuenta[data-hasta]");
  if (cuentas.length) {
    var tick = function () {
      var quedan = false;
      cuentas.forEach(function (el) {
        var falta = new Date(el.dataset.hasta).getTime() - Date.now();
        if (falta <= 0) { el.textContent = "Oferta terminada"; return; }
        quedan = true;
        var s = Math.floor(falta / 1000);
        var d = Math.floor(s / 86400); s -= d * 86400;
        var h = Math.floor(s / 3600); s -= h * 3600;
        var m = Math.floor(s / 60); s -= m * 60;
        var pad = function (n) { return (n < 10 ? "0" : "") + n; };
        el.textContent = "Oferta flash · termina en " + (d > 0 ? d + " d " : "") + pad(h) + ":" + pad(m) + ":" + pad(s);
      });
      if (!quedan) clearInterval(reloj);
    };
    var reloj = setInterval(tick, 1000);
    tick();
  }
  if ((esPremium || esAurora || esCorporativa) && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var revelables = main.querySelectorAll(".s-tarjeta, .s-articulo, .s-doc, .s-feed-item, .s-libro");
    var io = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    revelables.forEach(function (el, i) { el.classList.add("revelar"); el.style.transitionDelay = (i % 3) * 70 + "ms"; io.observe(el); });
    setTimeout(function () { revelables.forEach(function (el) { el.classList.add("visible"); }); }, 3000);
  }
  // Animacion del modulo Contacto: sus piezas entran escalonadas al
  // aparecer en pantalla, en todos los temas.
  var animContacto = main.querySelectorAll(".s-contacto-anim");
  if (animContacto.length) {
    if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var cajaContacto = main.querySelector(".s-contacto");
      if (cajaContacto) cajaContacto.classList.add("prep");
      var ioC = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visible"); ioC.unobserve(e.target); } });
      }, { threshold: 0.15 });
      animContacto.forEach(function (el, i) { el.style.transitionDelay = (i * 90) + "ms"; ioC.observe(el); });
      setTimeout(function () { animContacto.forEach(function (el) { el.classList.add("visible"); }); }, 3500);
    } else {
      animContacto.forEach(function (el) { el.classList.add("visible"); });
    }
  }
  // Formulario de contacto: defensas invisibles anti-spam (campo trampa
  // y tiempo minimo) y aviso siempre visible de exito o de error.
  var formC = document.getElementById("s-form-contacto");
  if (formC) {
    var tForm = Date.now();
    formC.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var aviso = formC.querySelector(".s-form-aviso");
      var btn = formC.querySelector(".s-form-btn");
      function exito() { formC.innerHTML = '<p class="s-form-ok">¡Mensaje enviado! Gracias por escribirnos; te respondemos a la brevedad.</p>'; }
      var fd = new FormData(formC);
      if ((fd.get("empresa") || "").toString().trim() || Date.now() - tForm < 2000) { exito(); return; }
      var nombre = (fd.get("nombre") || "").toString().trim();
      var email = (fd.get("email") || "").toString().trim();
      var mensaje = (fd.get("mensaje") || "").toString().trim();
      function error(txt) { aviso.hidden = false; aviso.textContent = txt; btn.disabled = false; btn.textContent = "Enviar mensaje"; }
      if (!nombre || !email || !mensaje) { error("Completá tu nombre, tu email y el mensaje, por favor."); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { error("Revisá el email: parece incompleto."); return; }
      btn.disabled = true; btn.textContent = "Enviando…"; aviso.hidden = true;
      var rIns = await TW.sb.from("mensajes").insert({ sitio_id: sitio.id, nombre: nombre.slice(0, 80), email: email.slice(0, 120), mensaje: mensaje.slice(0, 2000) });
      if (rIns.error) { error("No se pudo enviar el mensaje. Probá de nuevo en un momento" + (sitio.whatsapp ? " o escribinos por WhatsApp." : ".")); return; }
      exito();
    });
  }
  if ("IntersectionObserver" in window) {
    var porId = {};
    nav.querySelectorAll('.s-links a[href^="#"]').forEach(function (a) { porId[a.getAttribute("href").slice(1)] = a; });
    var spy = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting && porId[e.target.id]) {
          Object.keys(porId).forEach(function (k) { porId[k].classList.remove("activo"); });
          porId[e.target.id].classList.add("activo");
        }
      });
    }, { rootMargin: "-38% 0px -55% 0px" });
    Object.keys(porId).forEach(function (id) { var sec = document.getElementById(id); if (sec) spy.observe(sec); });
  }

  try { await Promise.race([Promise.all(pendientes), new Promise(function (r) { setTimeout(r, 900); })]); } catch (e) {}
  TW.finSplashFuentes();
})();

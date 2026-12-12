// TemploWeb · pantalla de detalle de un producto o servicio.
// Galeria de imagenes, descripcion completa, precio, talles y stock,
// medios de pago efectivos (del sitio, propios o ambos) con las
// instrucciones de pago, y envio de comprobante para clientes.
(async function () {
  var main = document.getElementById("s-main");
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  var prodId = params.get("p");
  if (!slug || !prodId) { var mRuta = location.pathname.match(/^\/producto\/([^/?#]+)\/([^/?#]+)/); if (mRuta) { slug = slug || decodeURIComponent(mRuta[1]); prodId = prodId || decodeURIComponent(mRuta[2]); } }
  function error(msg) { main.innerHTML = '<p class="s-error">' + TW.esc(msg) + "</p>"; if (window.__finSplash) window.__finSplash(); }
  if (!window.TW || !TW.sb) { error("La plataforma todavia no esta conectada."); return; }
  if (!slug || !prodId) { error("Falta indicar el producto."); return; }

  var rs = await TW.sb.from("sitios").select("*").eq("slug", slug).eq("publicado", true).maybeSingle();
  if (!rs.data) {
    var ra = await TW.sb.from("sitios").select("slug").eq("slug_anterior", slug).eq("publicado", true).maybeSingle();
    if (ra.data && ra.data.slug) { location.replace("/producto/" + encodeURIComponent(ra.data.slug) + "/" + encodeURIComponent(prodId)); return; }
    error("Este sitio no existe."); return;
  }
  var sitio = rs.data;
  if (TW.sitioPausado && TW.sitioPausado(sitio)) { error("Este sitio está en pausa por el momento."); return; }
  document.documentElement.dataset.tema = sitio.tema || "dorado";
  document.documentElement.dataset.maqueta = sitio.maqueta ? (sitio.maqueta === "premium" ? "premium" : sitio.maqueta === "aurora" ? "aurora" : sitio.maqueta === "corporativa" ? "corporativa" : sitio.maqueta === "urbana" ? "urbana" : sitio.maqueta === "abismo" ? "abismo" : sitio.maqueta === "boutique" ? "boutique" : sitio.maqueta === "editorial" ? "editorial" : "corporativa") : (["dorado", "medianoche", "violeta", "esmeralda", "terracota"].indexOf(sitio.tema || "dorado") !== -1 ? "premium" : "corporativa");
  try { localStorage.setItem("tw_tema_" + sitio.slug, JSON.stringify({ tema: document.documentElement.dataset.tema, maqueta: document.documentElement.dataset.maqueta })); } catch (e) {}
  if (sitio.acento) {
    document.documentElement.style.setProperty("--acento", sitio.acento);
    var hexA = sitio.acento.replace("#", "");
    if (hexA.length === 3) hexA = hexA.split("").map(function (c) { return c + c; }).join("");
    var lumA = (0.2126 * parseInt(hexA.substr(0, 2), 16) + 0.7152 * parseInt(hexA.substr(2, 2), 16) + 0.0722 * parseInt(hexA.substr(4, 2), 16)) / 255;
    document.documentElement.style.setProperty("--acento-texto", lumA > 0.6 ? "#191407" : "#ffffff");
  }
  if (window.TW && TW.splashSitio) TW.splashSitio(sitio);
  if (TW.identidadSitio) TW.identidadSitio(sitio);
  document.getElementById("s-nav").innerHTML =
    '<div class="s-nav-in es-detalle"><a class="s-marca" href="/' + encodeURIComponent(slug) + '">' +
    TW.esc(sitio.nombre) + '</a><span class="s-sesion" id="s-sesion"><a href="/panel.html">Ingresar</a></span></div>';
  var pSesionSitio = TW.pintarSesionSitio(sitio);
  document.getElementById("s-footer").innerHTML = TW.pieSitio(sitio);

  // La direccion puede traer el slug del item o su UUID (los enlaces
  // viejos): se busca por slug primero y por id como respaldo.
  var rp = await TW.sb.from("productos").select("*").eq("slug", prodId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  if (!rp.data && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(prodId)) {
    rp = await TW.sb.from("productos").select("*").eq("id", prodId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  }
  if (!rp.data) { error("Este producto no existe."); return; }
  var p = rp.data;
  if (p && TW.registrarVisita) TW.registrarVisita(sitio.id, "producto", p.id);
  if (TW.aplicarSeo) TW.aplicarSeo(p.seo_titulo || (p.nombre + " · " + sitio.nombre), p.seo_descripcion);
  else document.title = p.nombre + " · " + sitio.nombre;

  var usuario = await TW.usuario();
  var wa = sitio.whatsapp ? "https://wa.me/" + String(sitio.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola, me interesa: " + p.nombre) : "";
  var MON = TW.monedaNativa(sitio.config);

  var tipo = { fisico: "Producto físico", digital: "Producto digital", servicio: "Servicio" }[p.tipo] || "";
  var ahora = Date.now();
  var finOferta = p.oferta_hasta ? new Date(p.oferta_hasta).getTime() : null;
  var enOferta = p.precio != null && p.precio_oferta != null && Number(p.precio_oferta) < Number(p.precio) && (!finOferta || finOferta > ahora);
  var precioHtml = "";
  if (p.precio != null) {
    if (enOferta) {
      var dto = Math.round((1 - Number(p.precio_oferta) / Number(p.precio)) * 100);
      precioHtml = '<p class="s-precio s-precio-grande"><span class="s-tachado">' + TW.precio(p.precio, MON) + '</span> <span class="s-oferta">' + TW.precio(p.precio_oferta, MON) + '</span> <span class="s-badge s-badge-oferta">−' + dto + "%</span></p>" +
        (finOferta ? '<p class="s-pagos-nota">Oferta flash hasta el ' + new Date(p.oferta_hasta).toLocaleDateString("es") + ".</p>" : "");
    } else {
      precioHtml = '<p class="s-precio s-precio-grande">' + TW.precio(p.precio, MON) + "</p>";
    }
  }
  var refDet = null, precioRef = null, descRef = 0;
  if (TW.resolverRefActual) {
    var rdRef = await TW.resolverRefActual();
    if (rdRef && rdRef.scope === "sitio" && rdRef.sitio_id === sitio.id) {
      refDet = rdRef;
      var baseRef = (enOferta ? Number(p.precio_oferta) : (p.precio != null ? Number(p.precio) : null));
      if (Number(rdRef.descuento_pct) > 0 && baseRef != null && Number(baseRef) > 0) {
        precioRef = Math.round(Number(baseRef) * (1 - Number(rdRef.descuento_pct) / 100));
        descRef = Number(baseRef) - precioRef;
      }
    }
  }
  var campoCodigoHtml = "";
  if (!refDet && TW.campoCodigoHtml) {
    try {
      var rProgDet = await TW.sb.from("programas_afiliados").select("id").eq("sitio_id", sitio.id).eq("scope", "sitio").eq("activo", true).maybeSingle();
      if (rProgDet.data) campoCodigoHtml = TW.campoCodigoHtml(sitio.id);
    } catch (e) {}
  }
  if (precioRef != null) precioHtml += '<p class="s-ref-dto">Con tu descuento de afiliado (' + refDet.descuento_pct + '%): <strong>' + TW.precio(precioRef, MON) + '</strong></p>';
  precioHtml += p.pp_activo === false ? "" : TW.precioDolarHtml(sitio, precioRef != null ? precioRef : (enOferta ? p.precio_oferta : p.precio), p.precio_usd, enOferta ? p.precio_oferta : p.precio);
  precioHtml += campoCodigoHtml;
  var st = TW.stockTotalProd(p);
  var umbral = (sitio.config && Number(sitio.config.stock_bajo)) || 3;
  var agotado = st !== null && st <= 0;
  var stockHtml = "";
  if (agotado) stockHtml = '<p><span class="s-badge s-badge-agotado">Agotado</span></p>';
  else if (st !== null && st <= umbral) stockHtml = '<p><span class="s-badge s-badge-ultimas">¡Últimas ' + st + "!</span></p>";
  var mostrarStockDet = !!(sitio.config && sitio.config.mostrar_stock);
  var stockLineaDet = (mostrarStockDet && st !== null && st > 0) ? '<p class="s-stock">' + (Array.isArray(p.variantes) && p.variantes.length ? "Stock total: " : "Stock: ") + st + "</p>" : "";
  var colsDet = (Array.isArray(p.colores) ? p.colores : []).filter(function (c) { return c && c.nombre; });
  function tallesDeColorDet(colorNombre) {
    if (colorNombre) for (var ci = 0; ci < colsDet.length; ci++) if (colsDet[ci].nombre === colorNombre && Array.isArray(colsDet[ci].talles) && colsDet[ci].talles.length) return colsDet[ci].talles;
    return Array.isArray(p.variantes) ? p.variantes : [];
  }
  function colorInicialDet() {
    for (var ci2 = 0; ci2 < colsDet.length; ci2++) if (TW.stockVariante(p, colsDet[ci2].nombre, null) !== 0) return colsDet[ci2].nombre;
    return colsDet.length ? colsDet[0].nombre : null;
  }
  function chipsTallesDet(colorNombre, elegibleDet) {
    var lista = tallesDeColorDet(colorNombre);
    if (!lista.length) return "";
    var yaSelDet = false;
    return '<div class="s-talles' + (elegibleDet ? " s-talles-sel" : "") + '" aria-label="Talles">' + lista.map(function (v) {
      var conStock = Number(v.s) > 0;
      var sel = elegibleDet && conStock && !yaSelDet; if (sel) yaSelDet = true;
      return '<span class="s-talle' + (conStock ? "" : " s-talle-sin") + (sel ? " sel" : "") + '" data-talle="' + TW.esc(v.t) + '">' + TW.esc(v.t) + (mostrarStockDet && conStock ? " (" + Number(v.s) + ")" : "") + "</span>";
    }).join("") + "</div>";
  }
  var elegibleDet = !!wa && !agotado;
  var coloresHtml = "";
  if (colsDet.length) {
    var iniDet = colorInicialDet();
    coloresHtml = '<p class="s-color-et">Color: <strong data-color-nombre>' + TW.esc(iniDet || "") + '</strong></p>' +
      '<div class="s-colores" aria-label="Colores">' + colsDet.map(function (c) {
        var sinStock = TW.stockVariante(p, c.nombre, null) === 0;
        return '<button type="button" class="s-color' + (c.nombre === iniDet ? " sel" : "") + (sinStock ? " s-color-sin" : "") + '" data-color="' + TW.esc(c.nombre) + '" style="--c:' + TW.esc(c.hex || "#999999") + '" title="' + TW.esc(c.nombre) + '" aria-label="Color ' + TW.esc(c.nombre) + '"' + (elegibleDet ? "" : " disabled") + "></button>";
      }).join("") + "</div>";
  }
  var tallesHtml = '<div class="s-talles-zona">' + chipsTallesDet(colorInicialDet(), elegibleDet) + "</div>";

  // Servicios: una sola imagen. Productos: principal + galeria, con un
  // maximo de 10 imagenes en total.
  var imagenes = [];
  if (p.imagen_url) imagenes.push(p.imagen_url);
  if (p.tipo !== "servicio" && Array.isArray(p.galeria)) p.galeria.forEach(function (u) { if (u && imagenes.indexOf(u) < 0) imagenes.push(u); });
  imagenes = imagenes.slice(0, 10);
  var galeriaHtml = "";
  if (imagenes.length) {
    galeriaHtml = '<div class="s-detalle-media"><div class="s-detalle-marco"><div class="s-detalle-fondo" id="dprod-fondo"></div><img class="s-detalle-img" id="dprod-img" title="Click para ver en tamano completo" src="' + TW.esc(TW.imgUrl(imagenes[0], 1100)) + '" alt="' + TW.esc(p.imagen_alt || p.nombre) + '"></div>' +
      (imagenes.length > 1 ? '<div class="s-galeria">' + imagenes.map(function (u, i) {
        return '<button type="button" class="s-galeria-btn' + (i === 0 ? " activa" : "") + '" data-dprod-src="' + TW.esc(TW.imgUrl(u, 1100)) + '"><img src="' + TW.esc(TW.imgUrl(u, 200)) + '" alt="' + TW.esc(p.imagen_alt || p.nombre) + '"></button>';
      }).join("") + "</div>" : "") + '<button type="button" class="s-lupa" id="dprod-lupa" aria-label="Ver imagen en tamano completo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21"/><path d="M10.5 7.5v6M7.5 10.5h6"/></svg></button></div>';
  }

  var cobrable = TW.cobrable ? TW.cobrable(p, sitio.config) : true;
  var linkPago = cobrable ? TW.linkPagoEfectivo(p) : null;
  var metodos = TW.metodosEfectivos(p, sitio.config);
  var esDigitalPago = p.tipo === "digital" && Number(p.precio) > 0;
  var accesoCompra = false;
  if (usuario && esDigitalPago) {
    if (usuario.id === sitio.dueno_id) accesoCompra = true;
    else {
      var raccP = await TW.sb.from("accesos_productos").select("id").eq("alumno_id", usuario.id).eq("producto_id", p.id).eq("estado", "activa").maybeSingle();
      accesoCompra = !!(raccP && raccP.data);
    }
  }
  // El comprobante (o su variante por WhatsApp) cierra el modal de
  // pago como paso de la opcion manual; las opciones automaticas
  // (MP / PayPal) viven en los grupos de pais del mismo modal.
  var compProdHtml = "";
  if (Number(p.precio) > 0 && cobrable) {
    if (usuario) {
      compProdHtml = '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste? Enviá tu comprobante:</p>' +
        '<div class="s-comp-fila"><input type="file" id="comp-file" accept="image/*,.pdf">' +
        '<input type="text" id="comp-nota" placeholder="Nota (opcional): servicio, monto…">' +
        '<button class="btn btn-acento" id="comp-enviar" type="button">Enviar comprobante</button></div>' +
        (esDigitalPago ? '<p class="s-pagos-nota">La aprobación puede tardar: el vendedor verifica cada comprobante a mano. Cuando se apruebe, tu descarga se habilita en esta misma página.</p>' : "") +
        '<p class="s-comp-estado" id="comp-estado"></p></div>';
    } else {
      compProdHtml = '<p class="s-pagos-nota">Si ya pagaste, <a href="/panel.html?s=' + encodeURIComponent(slug) + '" data-tw-auth>ingresá a tu cuenta</a> para enviar el comprobante.</p>';
    }
  }
  var gestionWa = esDigitalPago && !accesoCompra && !!(sitio.config && sitio.config.gestion_whatsapp) && !!sitio.whatsapp;
  var comprobanteFinal = gestionWa
    ? '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste?</p>' +
      '<a class="btn btn-acento" href="https://wa.me/' + String(sitio.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola, pagué el producto digital «" + p.nombre + "». Te envío el comprobante.") + '" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a>' +
      '<p class="s-pagos-nota">El vendedor verifica tu pago y te entrega el producto por WhatsApp.</p></div>'
    : compProdHtml;
  var precioUsdP = Number(p.precio_usd) > 0 ? Math.round(Number(p.precio_usd) * (precioRef != null ? precioRef : (enOferta ? Number(p.precio_oferta) : Number(p.precio))) / (enOferta ? Number(p.precio_oferta) : Number(p.precio)) * 100) / 100 : null;
  var pagosHtml = "";
  if (Number(p.precio) > 0 && cobrable) {
    pagosHtml = TW.htmlPagosInteractivo(metodos, sitio.config && sitio.config.pais, p.instrucciones_pago, {
      monto: precioRef != null ? precioRef : (enOferta ? Number(p.precio_oferta) : Number(p.precio)), cfg: sitio.config, precioUsd: precioUsdP,
      auto: {
        mp: !!sitio.mp_conectado && p.pago_auto !== false && p.mp_activo !== false,
        pp: !!sitio.pp_conectado && p.pago_auto !== false && p.pp_activo !== false,
        pais: (sitio.config && sitio.config.pais) || "AR"
      },
      comprobante: comprobanteFinal
    });
  }
  var modoTurnos = p.turnos_modo || "pago";
  var conTurnos = p.tipo === "servicio" && !!p.turnos && modoTurnos !== "directo";
  var pagoEnModal = conTurnos && modoTurnos === "pago" && Number(p.precio) > 0 && cobrable;
  var accionHtml = agotado
    ? '<span class="btn s-btn-agotado">Sin stock</span>'
    : (linkPago
      ? '<a class="btn' + (esDigitalPago ? "" : " btn-acento") + '" href="' + TW.esc(linkPago) + '" target="_blank" rel="noopener">Comprar ahora</a>'
      : (wa && !esDigitalPago && !(p.tipo === "servicio" && cobrable) ? '<a class="btn btn-acento" href="' + wa + '" target="_blank" rel="noopener">' + (p.tipo === "servicio" ? TW.esc(TW.textoBotonServicio(sitio, p)) : "Consultar por WhatsApp") + "</a>" : ""));

  if (conTurnos && !agotado) {
    accionHtml = '<button class="btn btn-acento" id="p-reservar" type="button">' + TW.esc(TW.textoBotonServicio(sitio, p)) + "</button>";
  }
  var compraHtml = (wa && !agotado && p.tipo === "fisico")
    ? '<div class="car-compra"><div class="car-cant" aria-label="Cantidad"><button type="button" id="car-menos" aria-label="Quitar uno">−</button><span id="car-n">1</span><button type="button" id="car-mas" aria-label="Agregar uno">+</button></div>' +
      '<button type="button" class="btn' + (linkPago ? "" : " btn-acento") + '" id="car-add-detalle">Agregar al carrito</button></div>'
    : "";
  var descargaHtml = "";
  if (p.tipo === "digital" && (Number(p.precio) === 0 ? !!p.entrega_url : accesoCompra)) {
    descargaHtml = (Number(p.precio) > 0 ? '<p><span class="s-badge">Ya es tuyo</span></p>' : "") +
      '<div class="s-detalle-acciones"><button class="btn btn-acento" id="prod-descargar" type="button">Descargar</button></div>';
  }
  var bloqueCompra = conTurnos
    ? '<div class="s-detalle-acciones">' + accionHtml + "</div>"
    : descargaHtml
    ? descargaHtml
    : esDigitalPago
      ? pagosHtml + (accionHtml ? '<div class="s-detalle-acciones">' + accionHtml + "</div>" : "")
      : '<div class="s-detalle-acciones">' + accionHtml + "</div>" + compraHtml + pagosHtml;
  var turnosHtml = "";
  main.innerHTML =
    '<section class="s-seccion"><div class="contenedor">' +
    '<p><a href="/' + encodeURIComponent(slug) + '#productos">← Todos los productos</a></p>' +
    '<div class="s-detalle">' + galeriaHtml +
    '<div class="s-detalle-info"><p class="s-tipo">' + tipo + "</p><h1>" + TW.esc(p.nombre) + "</h1>" +
    (p.descripcion ? '<div class="s-detalle-desc">' + TW.textoRico(p.descripcion) + "</div>" : "") +
    precioHtml + stockHtml + stockLineaDet + coloresHtml + tallesHtml +
    bloqueCompra +
    "</div></div></div></section>" + turnosHtml;
  TW.conectarZonaPago(main.querySelector(".pg"), sitio.config && sitio.config.pais, function () {
    return {
      sitio_id: sitio.id, tipo: "producto", item_id: p.id,
      codigo: (refDet && refDet.scope === "sitio" && refDet.sitio_id === sitio.id && refDet.codigo) ? refDet.codigo : ""
    };
  });
  // Landing de ventas (Opción B): promesa bajo el título, bloques
  // largos tras el detalle clásico y CTA final que vuelve a la compra
  // (con turnos, abre el calendario directamente).
  await TW.cargarPlanes();
  if (TW.esLandingItem(sitio, p)) {
    var infoP = main.querySelector(".s-detalle-info");
    var h1P = infoP ? infoP.querySelector("h1") : null;
    var promP = TW.promesaLandingHtml(p);
    if (h1P && promP) h1P.insertAdjacentHTML("afterend", promP);
    var detP = main.querySelector(".s-detalle");
    var bloquesP = TW.bloquesLandingHtml(p);
    if (detP && bloquesP) detP.insertAdjacentHTML("afterend", '<div class="ld-wrap">' + bloquesP + "</div>");
    if (detP && !agotado) {
      var precioTxtP = Number(p.precio) > 0 ? TW.precio(precioRef != null ? precioRef : (enOferta ? Number(p.precio_oferta) : Number(p.precio)), TW.monedaNativa(sitio.config)) : "";
      var wrapP = main.querySelector(".ld-wrap");
      (wrapP || detP).insertAdjacentHTML("afterend", TW.ctaFinalLandingHtml(precioTxtP));
      var btnCtaP = main.querySelector(".ld-ir-arriba");
      if (btnCtaP) btnCtaP.addEventListener("click", function () {
        if (conTurnos) { abrirModalTurnos(); return; }
        if (infoP) infoP.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  } else if (TW.faqLandingHtml) {
    // Pagina clasica con FAQ cargada: se muestra igual (AEO).
    var faqP = TW.faqLandingHtml(p);
    var detPF = main.querySelector(".s-detalle");
    if (detPF && faqP) detPF.insertAdjacentHTML("afterend", '<div class="ld-wrap">' + faqP + "</div>");
  }
  var btnDesc = document.getElementById("prod-descargar");
  if (btnDesc) {
    btnDesc.addEventListener("click", async function () {
      btnDesc.textContent = "Abriendo…";
      if (p.entrega_url) { window.open(p.entrega_url, "_blank"); btnDesc.textContent = "Descargar"; return; }
      var urlD = await TW.urlFirmada({ producto_id: p.id });
      if (urlD) { window.open(urlD, "_blank"); btnDesc.textContent = "Descargar"; }
      else btnDesc.textContent = "Sin acceso";
    });
  }

  // ---------- turnos: el boton principal abre un modal con el calendario
  var btnReservar = document.getElementById("p-reservar");
  if (btnReservar) btnReservar.addEventListener("click", abrirModalTurnos);
  if (btnReservar && conTurnos) {
    var barraR = document.createElement("div");
    barraR.className = "pg-sticky";
    barraR.innerHTML = (Number(p.precio) > 0 ? '<span class="pg-sticky-precio">' + TW.precio(precioRef != null ? precioRef : (enOferta ? Number(p.precio_oferta) : Number(p.precio)), TW.monedaNativa(sitio.config)) + "</span>" : "") +
      '<button class="btn btn-acento pg-sticky-btn" type="button">' + TW.esc(btnReservar.textContent.trim() || "Reservar") + "</button>";
    document.body.appendChild(barraR);
    barraR.querySelector(".pg-sticky-btn").addEventListener("click", abrirModalTurnos);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (en) { barraR.classList.toggle("visible", !en[0].isIntersecting); }, { rootMargin: "-70px 0px 0px 0px" }).observe(btnReservar);
    }
  }

  async function abrirModalTurnos() {
    var viejo = document.getElementById("t-modal");
    if (viejo) viejo.remove();
    var modal = document.createElement("div");
    modal.className = "t-modal";
    modal.id = "t-modal";
    modal.innerHTML = "<div class='t-modal-caja'><button type='button' class='t-modal-x' aria-label='Cerrar'>×</button>" +
      "<h3>" + TW.esc(p.nombre) + "</h3><div id='t-modal-cuerpo'><p>Cargando turnos…</p></div></div>";
    document.body.appendChild(modal);
    document.body.style.overflow = "hidden";
    function cerrar() { modal.remove(); document.body.style.overflow = ""; }
    modal.querySelector(".t-modal-x").addEventListener("click", cerrar);
    modal.addEventListener("click", function (ev) { if (ev.target === modal) cerrar(); });
    var cuerpo = modal.querySelector("#t-modal-cuerpo");
    function isoF(f) { return f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0"); }
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var rT = await TW.sb.from("turnos_publicos").select("*").eq("producto_id", p.id).gte("fecha", isoF(hoy)).order("fecha", { ascending: true }).order("hora", { ascending: true }).limit(120);
    var turnos = rT.data || [];
    if (!turnos.length) {
      cuerpo.innerHTML = "<p>No hay turnos disponibles por ahora." + (sitio.whatsapp ? " Consultá por WhatsApp." : "") + "</p>";
      return;
    }
    var porFecha = {};
    turnos.forEach(function (t) { (porFecha[t.fecha] = porFecha[t.fecha] || []).push(t); });
    var fechas = Object.keys(porFecha).sort();
    var selTurno = null, selFecha = null;
    var mesVista = fechas[0].slice(0, 7);
    var mesMin = isoF(hoy).slice(0, 7), mesMax = fechas[fechas.length - 1].slice(0, 7);
    var ZONAS_TURNO = { AR: ["America/Argentina/Buenos_Aires", "Argentina"], MX: ["America/Mexico_City", "México"], CL: ["America/Santiago", "Chile"], CO: ["America/Bogota", "Colombia"], PE: ["America/Lima", "Perú"], UY: ["America/Montevideo", "Uruguay"], PY: ["America/Asuncion", "Paraguay"], BO: ["America/La_Paz", "Bolivia"], VE: ["America/Caracas", "Venezuela"], CR: ["America/Costa_Rica", "Costa Rica"], EC: ["America/Guayaquil", "Ecuador"], PA: ["America/Panama", "Panamá"], BR: ["America/Sao_Paulo", "Brasil"], ES: ["Europe/Madrid", "España"], US: ["America/New_York", "Estados Unidos"] };
    var zonaSitio = ZONAS_TURNO[(sitio.config && sitio.config.pais) || "AR"] || ZONAS_TURNO.AR;
    var tzVisitante = (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || zonaSitio[0];
    function desfaseEn(tz, ms) {
      var partes = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms));
      var v = {};
      partes.forEach(function (x) { v[x.type] = x.value; });
      return Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour % 24, +v.minute, +v.second) - ms;
    }
    function instanteZona(fec, hor) {
      var fp = fec.split("-"), hp = hor.split(":");
      var utc = Date.UTC(+fp[0], +fp[1] - 1, +fp[2], +hp[0], +hp[1]);
      var inst = utc - desfaseEn(zonaSitio[0], utc);
      return new Date(utc - desfaseEn(zonaSitio[0], inst));
    }
    var tzDistintoHead = Math.round(desfaseEn(zonaSitio[0], Date.now()) / 60000) !== Math.round(desfaseEn(tzVisitante, Date.now()) / 60000);
    var autoMpT = !!sitio.mp_conectado && p.pago_auto !== false && p.mp_activo !== false;
    var autoPpT = !!sitio.pp_conectado && p.pago_auto !== false && p.pp_activo !== false;
    var hayAuto = pagoEnModal && (autoMpT || autoPpT);
    var nombresAuto = [autoMpT ? "Mercado Pago" : null, autoPpT ? "PayPal" : null].filter(Boolean).join(" o ");
    var flujoTxt = modoTurnos === "whatsapp"
      ? "Elegí el día y la hora y terminás de coordinarlo por WhatsApp."
      : (pagoEnModal
        ? (hayAuto
          ? "Elegí el día y la hora. Con " + nombresAuto + ", tu turno se confirma al instante; con transferencia, cuando se aprueba tu comprobante. Sin registrarte: solo tu nombre y tu WhatsApp o tu correo."
          : "Elegí el día y la hora, pagá y subí el comprobante: tu turno se confirma cuando el dueño lo aprueba.")
        : "Elegí el día y la hora: el dueño confirma tu reserva.");
    cuerpo.innerHTML =
      (Number(p.precio) > 0 ? "<p class='t-modal-precio'>" + TW.precio(precioRef != null ? precioRef : (enOferta ? Number(p.precio_oferta) : Number(p.precio)), TW.monedaNativa(sitio.config)) + "</p>" : "") +
      "<p class='t-nota'>" + flujoTxt + "</p>" +
      (tzDistintoHead ? "<p class='t-nota t-leyenda'>🕐 Los horarios son de " + zonaSitio[1] + "; al elegir un turno, ves el equivalente en tu horario.</p>" : "") +
      "<div class='t-cal'><div class='t-cal-cab'><button type='button' class='t-cal-nav' id='m-cal-prev' aria-label='Mes anterior'>‹</button><strong id='m-cal-mes'></strong><button type='button' class='t-cal-nav' id='m-cal-next' aria-label='Mes siguiente'>›</button></div>" +
      "<div class='t-cal-sem'><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>" +
      "<div class='t-cal-dias' id='m-cal-dias'></div></div>" +
      "<div class='t-horas-zona'><h3 id='m-horas-t' hidden>Horarios</h3><div class='s-talles-sel t-horas'></div></div>" +
      "<div id='m-accion'></div>";
    var cDias = cuerpo.querySelector("#m-cal-dias"), cMes = cuerpo.querySelector("#m-cal-mes");
    var cHoras = cuerpo.querySelector(".t-horas"), hTit = cuerpo.querySelector("#m-horas-t"), zonaAccion = cuerpo.querySelector("#m-accion");
    var btnPrev = cuerpo.querySelector("#m-cal-prev"), btnNext = cuerpo.querySelector("#m-cal-next");
    function fechaLinda(fec) {
      var f = new Date(fec + "T12:00:00");
      return f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
    }
    function pintarAccion() {
      if (!selTurno) { zonaAccion.innerHTML = ""; return; }
      var cuando = fechaLinda(selTurno.fecha) + " a las " + selTurno.hora;
      var instT = instanteZona(selTurno.fecha, selTurno.hora);
      var pvT = new Intl.DateTimeFormat("en-US", { timeZone: tzVisitante, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(instT);
      var vvT = {};
      pvT.forEach(function (x) { vvT[x.type] = x.value; });
      var fechaTuya = vvT.year + "-" + vvT.month + "-" + vvT.day;
      var horaTuya = ("0" + (vvT.hour % 24)).slice(-2) + ":" + vvT.minute;
      var tzDistinto = fechaTuya !== selTurno.fecha || horaTuya !== selTurno.hora.slice(0, 5);
      var sufijoTz = tzDistinto ? " (hora de " + zonaSitio[1] + ")" : "";
      var lineaTuya = tzDistinto ? "<p class='t-nota'>🕐 En tu horario: <strong>" + fechaLinda(fechaTuya) + " a las " + horaTuya + "</strong></p>" : "";
      var beneficiosHtml = usuario ? "" :
        "<div class='t-beneficios'><p><strong>Reservás sin registrarte.</strong> Si creás tu cuenta gratis, además ves tus turnos reservados, tu historial de compras y tus descargas en un solo lugar. <button type='button' class='t-crear-cuenta'>Crear cuenta (opcional)</button></p></div>";
      function conectarBeneficios() {
        var b = zonaAccion.querySelector(".t-crear-cuenta") || cuerpo.querySelector(".t-crear-cuenta");
        if (b) b.addEventListener("click", function () { TW.modalAuth({ motivo: "pago", alExito: async function () { usuario = await TW.usuario(); if (TW.pintarSesionSitio) TW.pintarSesionSitio(sitio); } }); });
      }
      function leerContacto(idTel) {
        var nombre = ((zonaAccion.querySelector("#m-nombre") || {}).value || "").trim();
        var email = ((zonaAccion.querySelector("#m-email") || {}).value || "").trim().toLowerCase();
        var num = zonaAccion.querySelector("#" + idTel);
        var wa = "";
        if (num && num.value.trim()) {
          var tel = TW.telefonoInternacional(zonaAccion, idTel);
          if (!tel.ok) throw new Error(tel.error);
          wa = tel.valor;
        }
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Ese correo no parece válido: revisalo o dejá tu WhatsApp.");
        if (!nombre) throw new Error("Completá tu nombre.");
        if (!wa && !email) throw new Error("Dejá tu WhatsApp o tu correo para que te confirmen el turno.");
        return { nombre: nombre, whatsapp: wa, email: email };
      }
      var contactoHtml = "<div class='t-contacto'><label class='tw-tel-et' for='m-nombre'>Tu nombre</label>" +
        "<input type='text' id='m-nombre' class='t-input' placeholder='¿Cómo te llamás?' autocomplete='name'>" +
        TW.campoTelefonoHtml("m-comp-wa", sitio.config && sitio.config.pais, "Tu WhatsApp", "Te escribimos ahí para confirmar tu turno. Elegí tu país y escribí tu número sin el código.") +
        "<label class='tw-tel-et' for='m-email'>O tu correo <span class='t-opcional'>(si preferís, en vez del WhatsApp)</span></label>" +
        "<input type='email' id='m-email' class='t-input' placeholder='tu@email.com' autocomplete='email'></div>";
      if (modoTurnos === "whatsapp") {
        var msg = "Hola, quiero coordinar el turno de «" + p.nombre + "» para el " + cuando + sufijoTz + ".";
        zonaAccion.innerHTML = "<p class='t-nota'>Tu turno: <strong>" + cuando + sufijoTz + "</strong></p>" + lineaTuya +
          "<a class='btn btn-acento' target='_blank' rel='noopener' href='https://wa.me/" + String(sitio.whatsapp || "").replace(/\D/g, "") + "?text=" + encodeURIComponent(msg) + "'>Coordinar por WhatsApp</a>";
        return;
      }
      if (pagoEnModal) {
        zonaAccion.innerHTML = "<p class='t-nota'>Tu turno: <strong>" + cuando + sufijoTz + "</strong></p>" + lineaTuya +
          "<p><strong>Cómo se reserva:</strong> " + (hayAuto ? "1) Dejá tu nombre y tu WhatsApp o correo. 2) Pagá con los métodos de abajo: con " + nombresAuto + " tu turno queda ocupado al instante; por transferencia, cuando el dueño apruebe tu comprobante." : "1) Dejá tu nombre y tu WhatsApp o correo. 2) Pagá y subí el comprobante: el turno queda ocupado cuando el dueño apruebe tu pago; si no se aprueba, el turno sigue libre.") + "</p>" +
          contactoHtml + beneficiosHtml +
          "<div id='m-pagos'></div>" +
          "<div class='s-comp'>" +
          "<div id='m-comp-zona'" + ((metodos.length || hayAuto) ? " hidden" : "") + "><p class='t-nota'><strong>¿Pagaste con un método manual?</strong> Subí el comprobante para solicitar el turno.</p>" +
          "<div class='s-comp-fila'><input type='file' id='m-comp-file' accept='image/*,.pdf'>" +
          "<button class='btn btn-acento' id='m-comp-enviar' type='button'>Enviar comprobante y solicitar el turno</button></div>" +
          "<p class='s-comp-estado' id='m-comp-estado'></p></div></div>";
        zonaAccion.addEventListener("click", function (ev) {
          if (ev.target.closest && (ev.target.closest(".s-datos-abrir") || ev.target.closest("a.s-pago-btn") || ev.target.closest(".s-qr-item"))) {
            var cz = zonaAccion.querySelector("#m-comp-zona");
            if (cz) cz.hidden = false;
          }
        });
        var zonaPagos = zonaAccion.querySelector("#m-pagos");
        zonaPagos.innerHTML = TW.htmlPagosInteractivo(metodos, sitio.config && sitio.config.pais, p.instrucciones_pago, {
          monto: Number(p.precio), cfg: sitio.config, precioUsd: Number(p.precio_usd) > 0 ? Number(p.precio_usd) : null,
          auto: {
            mp: !!sitio.mp_conectado && p.pago_auto !== false && p.mp_activo !== false,
            pp: !!sitio.pp_conectado && p.pago_auto !== false && p.pp_activo !== false,
            pais: (sitio.config && sitio.config.pais) || "AR"
          }
        });
        TW.conectarCampoTelefono(zonaAccion);
        conectarBeneficios();
        TW.conectarZonaPago(zonaPagos.querySelector(".pg"), sitio.config && sitio.config.pais, function () {
          var cT = leerContacto("m-comp-wa");
          return {
            sitio_id: sitio.id, tipo: "producto", item_id: p.id, invitado: !usuario,
            turno_id: selTurno ? selTurno.id : null, whatsapp: cT.whatsapp, nombre: cT.nombre, email: cT.email,
            codigo: (refDet && refDet.scope === "sitio" && refDet.sitio_id === sitio.id && refDet.codigo) ? refDet.codigo : ""
          };
        }, { invitado: true });
        zonaAccion.querySelector("#m-comp-enviar").addEventListener("click", async function () {
          var est = zonaAccion.querySelector("#m-comp-estado");
          var arch = zonaAccion.querySelector("#m-comp-file").files[0];
          if (!arch) { est.textContent = "Elegí el archivo del comprobante (foto o PDF)."; return; }
          var cVal;
          try { cVal = leerContacto("m-comp-wa"); } catch (e) { est.textContent = e.message; return; }
          var btn = zonaAccion.querySelector("#m-comp-enviar");
          btn.disabled = true; est.textContent = "Subiendo el comprobante…";
          try {
            var datos = await TW.subirComprobante(arch, usuario ? null : selTurno.id);
            if (usuario) {
              var r = await TW.sb.from("comprobantes").insert({
                sitio_id: sitio.id, alumno_id: usuario.id, producto_id: p.id,
                afiliado_id: refDet ? refDet.afiliado_id : null, afiliado_descuento: refDet ? descRef : null, monto: (refDet && precioRef != null) ? precioRef : null,
                archivo_url: datos.secure_url, nota: "Turno: " + cuando,
                turno_id: selTurno.id, whatsapp: cVal.whatsapp || null, contacto_nombre: cVal.nombre, contacto_email: cVal.email || null
              });
              if (r.error) throw new Error(r.error.message);
            } else {
              var ri = await TW.sb.rpc("enviar_comprobante_turno_invitado", {
                p_sitio: sitio.id, p_producto: p.id, p_turno: selTurno.id, p_nombre: cVal.nombre,
                p_whatsapp: cVal.whatsapp, p_email: cVal.email, p_archivo_url: datos.secure_url, p_nota: "Turno: " + cuando
              });
              if (ri.error) throw new Error(ri.error.message);
            }
            cuerpo.innerHTML = "<h3>¡Solicitud enviada!</h3><p>Pediste el turno del <strong>" + cuando + "</strong>. Cuando el dueño apruebe tu pago, ese turno queda ocupado para vos y te escribe " + (cVal.whatsapp ? "por WhatsApp" : "a tu correo") + ".</p>" + beneficiosHtml +
              "<button class='btn btn-acento' id='m-ok' type='button'>Listo</button>";
            conectarBeneficios();
            cuerpo.querySelector("#m-ok").addEventListener("click", cerrar);
          } catch (e) {
            est.textContent = "No se pudo enviar: " + e.message;
            btn.disabled = false;
          }
        });
        return;
      }
      // Sin pago (servicio gratis o venta solo por WhatsApp): solicitud directa,
      // el turno queda apartado y el dueno lo confirma desde su agenda.
      zonaAccion.innerHTML = "<p class='t-nota'>Tu turno: <strong>" + cuando + sufijoTz + "</strong></p>" + lineaTuya +
        "<form class='t-form' id='m-form-directo'>" + contactoHtml.split("m-comp-wa").join("m-wa") + beneficiosHtml +
        "<input type='text' id='m-nota' placeholder='Nota (opcional)'>" +
        "<input type='text' id='m-empresa' tabindex='-1' autocomplete='off' style='display:none'>" +
        "<button class='btn btn-acento' type='submit'>Reservar este turno</button>" +
        "<p class='t-estado'></p></form>";
      TW.conectarCampoTelefono(zonaAccion);
      conectarBeneficios();
      zonaAccion.querySelector("#m-form-directo").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var est = zonaAccion.querySelector(".t-estado");
        if (zonaAccion.querySelector("#m-empresa").value) { cerrar(); return; }
        var cIn;
        try { cIn = leerContacto("m-wa"); } catch (e) { est.textContent = e.message; return; }
        var btn = ev.target.querySelector("button[type='submit']");
        btn.disabled = true; btn.textContent = "Reservando…";
        var r = await TW.sb.rpc("reservar_turno", { p_turno: selTurno.id, p_nombre: cIn.nombre, p_whatsapp: cIn.whatsapp, p_nota: zonaAccion.querySelector("#m-nota").value.trim(), p_email: cIn.email });
        if (r.error || r.data !== true) {
          est.textContent = "Ese turno se acaba de ocupar. Elegí otro horario.";
          btn.disabled = false; btn.textContent = "Reservar este turno";
          return;
        }
        cuerpo.innerHTML = "<h3>¡Turno reservado!</h3><p>Tu turno del <strong>" + cuando + "</strong> quedó apartado para vos. Te van a escribir " + (cIn.whatsapp ? "por WhatsApp" : "a tu correo") + " para confirmarlo.</p>" + beneficiosHtml +
          "<button class='btn btn-acento' id='m-ok' type='button'>Listo</button>";
        conectarBeneficios();
        cuerpo.querySelector("#m-ok").addEventListener("click", cerrar);
      });
    }
    function pintarHoras(fecha) {
      selTurno = null;
      pintarAccion();
      hTit.hidden = false;
      hTit.textContent = "Horarios · " + fechaLinda(fecha);
      cHoras.innerHTML = (porFecha[fecha] || []).map(function (t) {
        return "<button type='button' class='s-talle' data-turno='" + t.id + "' data-hora='" + String(t.hora).slice(0, 5) + "'>" + String(t.hora).slice(0, 5) + "</button>";
      }).join("");
      cHoras.querySelectorAll("[data-turno]").forEach(function (b) {
        b.addEventListener("click", function () {
          cHoras.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
          b.classList.add("sel");
          selTurno = { id: b.dataset.turno, hora: b.dataset.hora, fecha: fecha };
          pintarAccion();
        });
      });
    }
    function pintarMes() {
      var partes = mesVista.split("-");
      var anio = Number(partes[0]), mes = Number(partes[1]) - 1;
      var primero = new Date(anio, mes, 1);
      cMes.textContent = primero.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
      btnPrev.disabled = mesVista <= mesMin;
      btnNext.disabled = mesVista >= mesMax;
      var offset = (primero.getDay() + 6) % 7;
      var diasMes = new Date(anio, mes + 1, 0).getDate();
      var html = "";
      for (var i = 0; i < offset; i++) html += "<span class='t-cal-vacio'></span>";
      for (var d = 1; d <= diasMes; d++) {
        var fec = mesVista + "-" + String(d).padStart(2, "0");
        var tiene = !!porFecha[fec] && fec >= isoF(hoy);
        var esHoy = fec === isoF(hoy);
        if (tiene) html += "<button type='button' class='t-cal-dia" + (fec === selFecha ? " sel" : "") + (esHoy ? " hoy" : "") + "' data-fecha='" + fec + "'>" + d + "</button>";
        else html += "<span class='t-cal-dia off'>" + d + "</span>";
      }
      cDias.innerHTML = html;
      cDias.querySelectorAll("[data-fecha]").forEach(function (b) {
        b.addEventListener("click", function () {
          selFecha = b.dataset.fecha;
          pintarMes();
          pintarHoras(selFecha);
        });
      });
    }
    function moverMes(delta) {
      var partes = mesVista.split("-");
      var f = new Date(Number(partes[0]), Number(partes[1]) - 1 + delta, 1);
      mesVista = isoF(f).slice(0, 7);
      pintarMes();
    }
    btnPrev.addEventListener("click", function () { moverMes(-1); });
    btnNext.addEventListener("click", function () { moverMes(1); });
    pintarMes();
  }

  // ---------- carrito: cantidad, talle y agregar
  if (wa && !agotado && p.tipo === "fisico" && TW.iniciarCarrito) {
    var catDet = {};
    catDet[p.id] = { nombre: p.nombre, precio: p.precio == null ? null : Number(enOferta ? p.precio_oferta : p.precio), moneda: MON, imagen: p.imagen_url || "", variantes: Array.isArray(p.variantes) ? p.variantes : null, colores: colsDet, stock: st };
    TW.iniciarCarrito(sitio, catDet);
    var cantDet = 1;
    var nDet = document.getElementById("car-n");
    function talleSelDet() { var selT = main.querySelector(".s-talle.sel"); return selT ? selT.dataset.talle : null; }
    function colorSelDet() { var selC = main.querySelector(".s-color.sel"); return selC ? selC.dataset.color : null; }
    function topeDet() {
      var t = TW.stockVariante(p, colorSelDet(), talleSelDet());
      return t === null ? 99 : Math.max(1, t);
    }
    function pintarCant() { if (nDet) nDet.textContent = cantDet; }
    var bMenosDet = document.getElementById("car-menos");
    var bMasDet = document.getElementById("car-mas");
    if (bMenosDet) bMenosDet.addEventListener("click", function () { cantDet = Math.max(1, cantDet - 1); pintarCant(); });
    if (bMasDet) bMasDet.addEventListener("click", function () { cantDet = Math.min(topeDet(), cantDet + 1); pintarCant(); });
    function conectarChipsTalle() {
      main.querySelectorAll(".s-talles-sel .s-talle:not(.s-talle-sin)").forEach(function (chip) {
        chip.addEventListener("click", function () {
          main.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
          chip.classList.add("sel");
          if (cantDet > topeDet()) cantDet = Math.max(1, topeDet());
          pintarCant();
        });
      });
    }
    conectarChipsTalle();
    main.querySelectorAll(".s-color:not(.s-color-sin)").forEach(function (chipC) {
      chipC.addEventListener("click", function () {
        main.querySelectorAll(".s-color").forEach(function (x) { x.classList.remove("sel"); });
        chipC.classList.add("sel");
        var nomD = main.querySelector("[data-color-nombre]");
        if (nomD) nomD.textContent = chipC.dataset.color;
        var zonaD = main.querySelector(".s-talles-zona");
        if (zonaD) { zonaD.innerHTML = chipsTallesDet(chipC.dataset.color, true); conectarChipsTalle(); }
        cantDet = 1;
        pintarCant();
      });
    });
    var bAddDet = document.getElementById("car-add-detalle");
    if (bAddDet) bAddDet.addEventListener("click", function () { if (TW._carritoAgregar) TW._carritoAgregar(p.id, talleSelDet(), cantDet, true, colorSelDet()); });
  }
  try { await Promise.race([pSesionSitio, new Promise(function (r) { setTimeout(r, 900); })]); } catch (e) {}
  TW.finSplashFuentes();

  var imgGrande = document.getElementById("dprod-img");
  var fondoGrande = document.getElementById("dprod-fondo");
  if (fondoGrande && imagenes[0]) fondoGrande.style.backgroundImage = "url(\"" + TW.imgUrl(imagenes[0], 300) + "\")";
  var idxGrande = 0;
  main.querySelectorAll("[data-dprod-src]").forEach(function (b, bi) {
    b.addEventListener("click", function () {
      if (imgGrande) imgGrande.src = b.dataset.dprodSrc;
      if (fondoGrande) fondoGrande.style.backgroundImage = "url(\"" + TW.imgUrl(imagenes[bi], 300) + "\")";
      idxGrande = bi;
      main.querySelectorAll("[data-dprod-src]").forEach(function (x) { x.classList.toggle("activa", x === b); });
    });
  });
  function abrirVisor() {
    if (TW.lightbox) TW.lightbox(imagenes.map(function (u) { return TW.imgUrl(u, 1600); }), idxGrande);
  }
  if (imgGrande) imgGrande.addEventListener("click", abrirVisor);
  var btnLupa = document.getElementById("dprod-lupa");
  if (btnLupa) btnLupa.addEventListener("click", abrirVisor);

  var btnComp = document.getElementById("comp-enviar");
  if (btnComp) {
    btnComp.addEventListener("click", async function () {
      var est = document.getElementById("comp-estado");
      var arch = document.getElementById("comp-file").files[0];
      if (!arch) { est.textContent = "Elegí el archivo del comprobante (foto o PDF)."; return; }
      btnComp.disabled = true;
      est.textContent = "Subiendo el comprobante…";
      try {
        var datos = await TW.subirComprobante(arch);
        var r = await TW.sb.from("comprobantes").insert({
          sitio_id: sitio.id, alumno_id: usuario.id, producto_id: p.id,
          afiliado_id: refDet ? refDet.afiliado_id : null, afiliado_descuento: refDet ? descRef : null, monto: (refDet && precioRef != null) ? precioRef : null, 
          archivo_url: datos.secure_url,
          nota: document.getElementById("comp-nota").value.trim()
        });
        if (r.error) throw new Error(r.error.message);
        est.textContent = "Comprobante enviado. La verificación puede tardar porque es manual: cuando se apruebe, tu compra se habilita en esta página. Seguí el estado en tu panel, en «Mis compras».";
        btnComp.textContent = "Enviado";
      } catch (e) {
        est.textContent = "No se pudo enviar: " + e.message;
        btnComp.disabled = false;
      }
    });
  }
  var avisoMpP = TW.avisoRetornoMP(sitio);
  if (avisoMpP) main.insertAdjacentHTML("afterbegin", avisoMpP);
  var avisoPpP = TW.avisoRetornoPP(sitio);
  if (avisoPpP) main.insertAdjacentHTML("afterbegin", avisoPpP);
})();

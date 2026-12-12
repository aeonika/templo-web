// TemploWeb · pantalla de detalle de un documento.
// Descripcion completa, precio, entrega segun acceso (gratis o
// comprado), medios de pago efectivos con instrucciones y envio de
// comprobante. En el indice del sitio los pagos NO se muestran: todo
// vive en esta pantalla.
(async function () {
  var main = document.getElementById("s-main");
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  var docId = params.get("d");
  if (!slug || !docId) { var mRuta = location.pathname.match(/^\/documento\/([^/?#]+)\/([^/?#]+)/); if (mRuta) { slug = slug || decodeURIComponent(mRuta[1]); docId = docId || decodeURIComponent(mRuta[2]); } }
  function error(msg) { main.innerHTML = '<p class="s-error">' + TW.esc(msg) + "</p>"; if (window.__finSplash) window.__finSplash(); }
  if (!window.TW || !TW.sb) { error("La plataforma todavia no esta conectada."); return; }
  if (!slug || !docId) { error("Falta indicar el documento."); return; }

  var rs = await TW.sb.from("sitios").select("*").eq("slug", slug).eq("publicado", true).maybeSingle();
  if (!rs.data) {
    var ra = await TW.sb.from("sitios").select("slug").eq("slug_anterior", slug).eq("publicado", true).maybeSingle();
    if (ra.data && ra.data.slug) { location.replace("/documento/" + encodeURIComponent(ra.data.slug) + "/" + encodeURIComponent(docId)); return; }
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

  var rd = await TW.sb.from("documentos_indice").select("*").eq("slug", docId).eq("sitio_id", sitio.id).maybeSingle();
  if (!rd.data && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(docId)) {
    rd = await TW.sb.from("documentos_indice").select("*").eq("id", docId).eq("sitio_id", sitio.id).maybeSingle();
  }
  if (!rd.data) { error("Este documento no existe."); return; }
  var doc = rd.data;
  if (doc && TW.registrarVisita) TW.registrarVisita(sitio.id, "documento", doc.id);
  var refDet = null, precioRef = null, descRef = 0;
  if (TW.resolverRefActual) {
    var rdRef = await TW.resolverRefActual();
    if (rdRef && rdRef.scope === "sitio" && rdRef.sitio_id === sitio.id) {
      refDet = rdRef;
      var baseRef = (doc.precio != null ? Number(doc.precio) : null);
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

  if (TW.aplicarSeo) TW.aplicarSeo(doc.seo_titulo || (doc.titulo + " · " + sitio.nombre), doc.seo_descripcion);
  else document.title = doc.titulo + " · " + sitio.nombre;

  var usuario = await TW.usuario();
  var esDueno = usuario && usuario.id === sitio.dueno_id;
  var acceso = !!esDueno;
  if (usuario && !esDueno) {
    var racc = await TW.sb.from("accesos_documentos").select("id").eq("alumno_id", usuario.id).eq("documento_id", doc.id).eq("estado", "activa").maybeSingle();
    acceso = !!racc.data;
  }
  var gratis = Number(doc.precio) === 0;
  var wa = sitio.whatsapp ? "https://wa.me/" + String(sitio.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola, me interesa el documento: " + doc.titulo) : "";

  var accionesHtml = "";
  if (gratis) {
    accionesHtml = '<button class="btn btn-acento" id="dd-leer" type="button">Leer / Descargar</button>';
  } else if (acceso) {
    accionesHtml = '<button class="btn btn-acento" id="dd-abrir" type="button">Abrir documento</button>';
  } else if (TW.linkPagoEfectivo(doc)) {
    accionesHtml = '<a class="btn btn-acento" href="' + TW.esc(TW.linkPagoEfectivo(doc)) + '" target="_blank" rel="noopener">Comprar ahora</a>' +
      (wa ? ' <a class="btn" href="' + wa + '" target="_blank" rel="noopener">Consultar por WhatsApp</a>' : "");
  } else if (wa) {
    accionesHtml = '<a class="btn btn-acento" href="' + wa + '" target="_blank" rel="noopener">Consultar por WhatsApp</a>';
  }

  var pagosHtml = "";
  if (!gratis && !acceso) {
    var metodos = TW.metodosEfectivos(doc, sitio.config);
    // Un solo boton «Pagar»: dentro del modal van las opciones
    // automaticas (MP en el pais de la tienda, PayPal en
    // Internacional), los metodos manuales y el comprobante.
    var compDocHtml = usuario
      ? '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste? Enviá tu comprobante:</p>' +
        '<div class="s-comp-fila"><input type="file" id="comp-file" accept="image/*,.pdf">' +
        '<input type="text" id="comp-nota" placeholder="Nota (opcional): servicio, monto…">' +
        '<button class="btn btn-acento" id="comp-enviar" type="button">Enviar comprobante</button></div>' +
        '<p class="s-comp-estado" id="comp-estado"></p></div>'
      : '<p class="s-pagos-nota">Si ya pagaste, <a href="/panel.html?s=' + encodeURIComponent(slug) + '" data-tw-auth>ingresá a tu cuenta</a> para enviar el comprobante.</p>';
    pagosHtml = TW.htmlPagosInteractivo(metodos, sitio.config && sitio.config.pais, doc.instrucciones_pago, {
      monto: precioRef != null ? precioRef : Number(doc.precio), cfg: sitio.config, precioUsd: Number(doc.precio_usd) > 0 && Number(doc.precio) > 0 ? Math.round(Number(doc.precio_usd) * (precioRef != null ? precioRef : Number(doc.precio)) / Number(doc.precio) * 100) / 100 : null,
      auto: {
        mp: !!sitio.mp_conectado && doc.pago_auto !== false,
        pp: !!sitio.pp_conectado && doc.pago_auto !== false,
        pais: (sitio.config && sitio.config.pais) || "AR"
      },
      comprobante: compDocHtml
    });
  }

  var infoDoc =
    '<p class="s-tipo">Documento</p><h1>' + TW.esc(doc.titulo) + "</h1>" +
    (doc.descripcion ? '<div class="s-detalle-desc">' + TW.textoRico(doc.descripcion) + "</div>" : "") +
    '<p class="s-precio s-precio-grande">' + (gratis ? "Gratis" : TW.precio(doc.precio, TW.monedaNativa(sitio.config))) + "</p>" +
    (precioRef != null && !gratis ? '<p class="s-ref-dto">Con tu descuento de afiliado (' + refDet.descuento_pct + '%): <strong>' + TW.precio(precioRef, TW.monedaNativa(sitio.config)) + '</strong></p>' : "") + (gratis ? "" : TW.precioDolarHtml(sitio, precioRef != null ? precioRef : doc.precio, doc.precio_usd, doc.precio)) + campoCodigoHtml +
    (acceso && !gratis ? '<p><span class="s-badge">Ya es tuyo</span></p>' : "") +
    '<div class="s-detalle-acciones">' + accionesHtml + "</div>" +
    pagosHtml;
  main.innerHTML =
    '<section class="s-seccion"><div class="contenedor">' +
    '<p><a href="/' + encodeURIComponent(slug) + '#documentos">← Todos los documentos</a></p>' +
    (doc.imagen_url
      ? '<div class="s-detalle"><div class="s-detalle-media"><div class="s-detalle-marco"><div class="s-detalle-fondo" id="ddoc-fondo"></div><img class="s-detalle-img" id="ddoc-img" title="Click para ver en tamano completo" src="' + TW.esc(TW.imgUrl(doc.imagen_url, 900)) + '" alt="' + TW.esc(doc.imagen_alt || doc.titulo) + '"></div><button type="button" class="s-lupa" id="ddoc-lupa" aria-label="Ver imagen en tamano completo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21"/><path d="M10.5 7.5v6M7.5 10.5h6"/></svg></button></div><div class="s-detalle-info">' + infoDoc + "</div></div>"
      : infoDoc) +
    "</div></section>";
  TW.conectarZonaPago(main.querySelector(".pg"), sitio.config && sitio.config.pais, function () {
    return {
      sitio_id: sitio.id, tipo: "documento", item_id: doc.id,
      codigo: (refDet && refDet.scope === "sitio" && refDet.sitio_id === sitio.id && refDet.codigo) ? refDet.codigo : ""
    };
  });
  // Landing de ventas (Opción B): promesa bajo el título, bloques
  // largos al final de la ficha y CTA final hacia la compra (solo
  // para quien todavia no compro).
  await TW.cargarPlanes();
  if (TW.esLandingItem(sitio, doc)) {
    var h1D = main.querySelector("h1");
    var promD = TW.promesaLandingHtml(doc);
    if (h1D && promD) h1D.insertAdjacentHTML("afterend", promD);
    var contD = main.querySelector("section .contenedor");
    var bloquesD = TW.bloquesLandingHtml(doc);
    if (contD && bloquesD) contD.insertAdjacentHTML("beforeend", '<div class="ld-wrap">' + bloquesD + "</div>");
    if (contD && !gratis && !acceso) {
      contD.insertAdjacentHTML("beforeend", TW.ctaFinalLandingHtml(TW.precio(precioRef != null ? precioRef : doc.precio, TW.monedaNativa(sitio.config))));
      var btnCtaD = main.querySelector(".ld-ir-arriba");
      if (btnCtaD) btnCtaD.addEventListener("click", function () { var z = main.querySelector(".s-detalle-info") || main.querySelector("section"); if (z) z.scrollIntoView({ behavior: "smooth", block: "start" }); });
    }
  }
  if (!TW.esLandingItem(sitio, doc) && TW.faqLandingHtml) {
    var faqD = TW.faqLandingHtml(doc);
    var contDF = main.querySelector("section .contenedor");
    if (contDF && faqD) contDF.insertAdjacentHTML("beforeend", '<div class="ld-wrap">' + faqD + "</div>");
  }
  var avisoMpD = TW.avisoRetornoMP(sitio);
  if (avisoMpD) main.insertAdjacentHTML("afterbegin", avisoMpD);
  var avisoPpD = TW.avisoRetornoPP(sitio);
  if (avisoPpD) main.insertAdjacentHTML("afterbegin", avisoPpD);
  try { await Promise.race([pSesionSitio, new Promise(function (r) { setTimeout(r, 900); })]); } catch (e) {}
  TW.finSplashFuentes();
  function abrirVisorDoc() { if (TW.lightbox) TW.lightbox([TW.imgUrl(doc.imagen_url, 1600)], 0); }
  var fondoDoc = document.getElementById("ddoc-fondo");
  if (fondoDoc && doc.imagen_url) fondoDoc.style.backgroundImage = "url(\"" + TW.imgUrl(doc.imagen_url, 300) + "\")";
  var imgDoc = document.getElementById("ddoc-img");
  if (imgDoc) imgDoc.addEventListener("click", abrirVisorDoc);
  var btnLupaDoc = document.getElementById("ddoc-lupa");
  if (btnLupaDoc) btnLupaDoc.addEventListener("click", abrirVisorDoc);

  var btnLeer = document.getElementById("dd-leer");
  if (btnLeer) {
    btnLeer.addEventListener("click", async function () {
      btnLeer.textContent = "Abriendo…";
      var r = await TW.sb.from("documentos").select("url_publica").eq("id", doc.id).maybeSingle();
      if (r.data && r.data.url_publica) { window.open(r.data.url_publica, "_blank"); btnLeer.textContent = "Leer / Descargar"; }
      else btnLeer.textContent = "El archivo todavía no está cargado";
    });
  }
  var btnAbrir = document.getElementById("dd-abrir");
  if (btnAbrir) {
    btnAbrir.addEventListener("click", async function () {
      btnAbrir.textContent = "Abriendo…";
      var rf = await TW.urlFirmada({ documento_id: doc.id }, true);
      if (rf.url) { window.open(rf.url, "_blank"); btnAbrir.textContent = "Abrir documento"; }
      else btnAbrir.textContent = rf.estado === 404 ? "El archivo todavía no está cargado" : rf.estado === 403 ? "Sin acceso" : "No se pudo abrir";
    });
  }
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
          sitio_id: sitio.id, alumno_id: usuario.id, documento_id: doc.id,
          afiliado_id: refDet ? refDet.afiliado_id : null, afiliado_descuento: refDet ? descRef : null, monto: (refDet && precioRef != null) ? precioRef : null, 
          archivo_url: datos.secure_url,
          nota: document.getElementById("comp-nota").value.trim()
        });
        if (r.error) throw new Error(r.error.message);
        est.textContent = "Comprobante enviado. El maestro lo revisa y te da el acceso. Seguí el estado en tu panel, en «Mis compras».";
        btnComp.textContent = "Enviado";
      } catch (e) {
        est.textContent = "No se pudo enviar: " + e.message;
        btnComp.disabled = false;
      }
    });
  }
})();

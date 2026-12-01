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
  document.getElementById("s-nav").innerHTML =
    '<div class="s-nav-in"><a class="s-marca" href="/sitio/' + encodeURIComponent(slug) + '">' +
    TW.esc(sitio.nombre) + '</a><nav class="s-links"><span class="s-sesion" id="s-sesion"><a href="/panel.html">Ingresar</a></span></nav></div>';
  var pSesionSitio = TW.pintarSesionSitio(sitio);
  document.getElementById("s-footer").innerHTML =
    '<div class="contenedor"><p><strong>' + TW.esc(sitio.nombre) + '</strong></p>' + TW.pieContacto(sitio) +
    '<p class="credito">Sitio creado con <a href="/index.html">' + TW.esc((TW.marcaNombre && TW.marcaNombre()) || "esta plataforma") + '</a></p></div>';

  var rp = await TW.sb.from("productos").select("*").eq("id", prodId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  if (!rp.data) { error("Este producto no existe."); return; }
  var p = rp.data;
  if (p && TW.registrarVisita) TW.registrarVisita(sitio.id, "producto", p.id);
  document.title = p.nombre + " · " + sitio.nombre;

  var usuario = await TW.usuario();
  var wa = sitio.whatsapp ? "https://wa.me/" + String(sitio.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola, me interesa: " + p.nombre) : "";

  var tipo = { fisico: "Producto físico", digital: "Producto digital", servicio: "Servicio" }[p.tipo] || "";
  var ahora = Date.now();
  var finOferta = p.oferta_hasta ? new Date(p.oferta_hasta).getTime() : null;
  var enOferta = p.precio != null && p.precio_oferta != null && Number(p.precio_oferta) < Number(p.precio) && (!finOferta || finOferta > ahora);
  var precioHtml = "";
  if (p.precio != null) {
    if (enOferta) {
      var dto = Math.round((1 - Number(p.precio_oferta) / Number(p.precio)) * 100);
      precioHtml = '<p class="s-precio s-precio-grande"><span class="s-tachado">' + TW.precio(p.precio, p.moneda) + '</span> <span class="s-oferta">' + TW.precio(p.precio_oferta, p.moneda) + '</span> <span class="s-badge s-badge-oferta">−' + dto + "%</span></p>" +
        (finOferta ? '<p class="s-pagos-nota">Oferta flash hasta el ' + new Date(p.oferta_hasta).toLocaleDateString("es") + ".</p>" : "");
    } else {
      precioHtml = '<p class="s-precio s-precio-grande">' + TW.precio(p.precio, p.moneda) + "</p>";
    }
  }
  var st = null;
  if (Array.isArray(p.variantes) && p.variantes.length) st = p.variantes.reduce(function (a, v) { return a + (Number(v.s) || 0); }, 0);
  else if (p.stock !== null && p.stock !== undefined) st = Number(p.stock);
  var umbral = (sitio.config && Number(sitio.config.stock_bajo)) || 3;
  var agotado = st !== null && st <= 0;
  var stockHtml = "";
  if (agotado) stockHtml = '<p><span class="s-badge s-badge-agotado">Agotado</span></p>';
  else if (st !== null && st <= umbral) stockHtml = '<p><span class="s-badge s-badge-ultimas">¡Últimas ' + st + "!</span></p>";
  var mostrarStockDet = !!(sitio.config && sitio.config.mostrar_stock);
  var stockLineaDet = (mostrarStockDet && st !== null && st > 0) ? '<p class="s-stock">' + (Array.isArray(p.variantes) && p.variantes.length ? "Stock total: " : "Stock: ") + st + "</p>" : "";
  var tallesHtml = "";
  if (Array.isArray(p.variantes) && p.variantes.length) {
    var elegibleDet = !!wa && !agotado;
    var yaSelDet = false;
    tallesHtml = '<div class="s-talles' + (elegibleDet ? " s-talles-sel" : "") + '" aria-label="Talles">' + p.variantes.map(function (v) {
      var conStock = Number(v.s) > 0;
      var sel = elegibleDet && conStock && !yaSelDet; if (sel) yaSelDet = true;
      return '<span class="s-talle' + (conStock ? "" : " s-talle-sin") + (sel ? " sel" : "") + '" data-talle="' + TW.esc(v.t) + '">' + TW.esc(v.t) + (mostrarStockDet && conStock ? " (" + Number(v.s) + ")" : "") + "</span>";
    }).join("") + "</div>";
  }

  // Servicios: una sola imagen. Productos: principal + galeria, con un
  // maximo de 3 imagenes en total.
  var imagenes = [];
  if (p.imagen_url) imagenes.push(p.imagen_url);
  if (p.tipo !== "servicio" && Array.isArray(p.galeria)) p.galeria.forEach(function (u) { if (u && imagenes.indexOf(u) < 0) imagenes.push(u); });
  imagenes = imagenes.slice(0, 3);
  var galeriaHtml = "";
  if (imagenes.length) {
    galeriaHtml = '<div class="s-detalle-media"><img class="s-detalle-img" id="dprod-img" src="' + TW.esc(TW.imgUrl(imagenes[0], 1100)) + '" alt="">' +
      (imagenes.length > 1 ? '<div class="s-galeria">' + imagenes.map(function (u, i) {
        return '<button type="button" class="s-galeria-btn' + (i === 0 ? " activa" : "") + '" data-dprod-src="' + TW.esc(TW.imgUrl(u, 1100)) + '"><img src="' + TW.esc(TW.imgUrl(u, 200)) + '" alt=""></button>';
      }).join("") + "</div>" : "") + "</div>";
  }

  var cobrable = TW.cobrable ? TW.cobrable(p, sitio.config) : true;
  var linkPago = cobrable ? p.link_pago : null;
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
  var pagosHtml = "";
  if (Number(p.precio) > 0 && cobrable) {
    pagosHtml = TW.htmlPagosInteractivo(metodos, sitio.config && sitio.config.pais, p.instrucciones_pago);
  }
  var comprobanteHtml = "";
  if (Number(p.precio) > 0 && cobrable) {
    if (usuario) {
      comprobanteHtml = '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste? Enviá tu comprobante:</p>' +
        '<div class="s-comp-fila"><input type="file" id="comp-file" accept="image/*,.pdf">' +
        '<input type="text" id="comp-nota" placeholder="Nota (opcional): servicio, monto…">' +
        '<button class="btn btn-acento" id="comp-enviar" type="button">Enviar comprobante</button></div>' +
        (esDigitalPago ? '<p class="s-pagos-nota">La aprobación puede tardar: el vendedor verifica cada comprobante a mano. Cuando se apruebe, tu descarga se habilita en esta misma página.</p>' : "") +
        '<p class="s-comp-estado" id="comp-estado"></p></div>';
    } else {
      comprobanteHtml = '<p class="s-pagos-nota">Si ya pagaste, <a href="/panel.html?s=' + encodeURIComponent(slug) + '">ingresá a tu cuenta</a> para enviar el comprobante.</p>';
    }
  }
  var accionHtml = agotado
    ? '<span class="btn s-btn-agotado">Sin stock</span>'
    : (linkPago
      ? '<a class="btn' + (esDigitalPago ? "" : " btn-acento") + '" href="' + TW.esc(linkPago) + '" target="_blank" rel="noopener">Comprar ahora</a>'
      : (wa && !esDigitalPago ? '<a class="btn btn-acento" href="' + wa + '" target="_blank" rel="noopener">' + (p.tipo === "servicio" ? TW.esc(TW.textoBotonServicio(sitio, p)) : "Consultar por WhatsApp") + "</a>" : ""));

  var compraHtml = (wa && !agotado && p.tipo === "fisico")
    ? '<div class="car-compra"><div class="car-cant" aria-label="Cantidad"><button type="button" id="car-menos" aria-label="Quitar uno">−</button><span id="car-n">1</span><button type="button" id="car-mas" aria-label="Agregar uno">+</button></div>' +
      '<button type="button" class="btn' + (linkPago ? "" : " btn-acento") + '" id="car-add-detalle">Agregar al carrito</button></div>'
    : "";
  var descargaHtml = "";
  if (p.tipo === "digital" && (Number(p.precio) === 0 ? !!p.entrega_url : accesoCompra)) {
    descargaHtml = (Number(p.precio) > 0 ? '<p><span class="s-badge">Ya es tuyo</span></p>' : "") +
      '<div class="s-detalle-acciones"><button class="btn btn-acento" id="prod-descargar" type="button">Descargar</button></div>';
  }
  var gestionWa = esDigitalPago && !accesoCompra && !!(sitio.config && sitio.config.gestion_whatsapp) && !!sitio.whatsapp;
  var comprobanteFinal = gestionWa
    ? '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste?</p>' +
      '<a class="btn btn-acento" href="https://wa.me/' + String(sitio.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola, pagué el producto digital «" + p.nombre + "». Te envío el comprobante.") + '" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a>' +
      '<p class="s-pagos-nota">El vendedor verifica tu pago y te entrega el producto por WhatsApp.</p></div>'
    : comprobanteHtml;
  var bloqueCompra = descargaHtml
    ? descargaHtml
    : esDigitalPago
      ? pagosHtml + (accionHtml ? '<div class="s-detalle-acciones">' + accionHtml + "</div>" : "") + comprobanteFinal
      : '<div class="s-detalle-acciones">' + accionHtml + "</div>" + compraHtml + pagosHtml + comprobanteHtml;
  var turnosHtml = (p.tipo === "servicio" && p.turnos)
    ? '<section class="s-seccion"><div class="contenedor"><div class="t-reserva" id="p-turnos"></div></div></section>'
    : "";
  main.innerHTML =
    '<section class="s-seccion"><div class="contenedor">' +
    '<p><a href="/sitio/' + encodeURIComponent(slug) + '#productos">← Todos los productos</a></p>' +
    '<div class="s-detalle">' + galeriaHtml +
    '<div class="s-detalle-info"><p class="s-tipo">' + tipo + "</p><h1>" + TW.esc(p.nombre) + "</h1>" +
    (p.descripcion ? '<div class="s-detalle-desc">' + TW.textoRico(p.descripcion) + "</div>" : "") +
    precioHtml + stockHtml + stockLineaDet + tallesHtml +
    bloqueCompra +
    "</div></div></div></section>" + turnosHtml;
  TW.conectarPagosInteractivo(main.querySelector(".pg"), sitio.config && sitio.config.pais);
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

  // ---------- turnos: reserva en la pagina del servicio
  var zonaTurnos = document.getElementById("p-turnos");
  if (zonaTurnos) iniciarTurnos();
  async function iniciarTurnos() {
    var propia = (p.turnos_cfg && typeof p.turnos_cfg === "object") ? p.turnos_cfg : null;
    var cfgS = sitio.config || {};
    var horarios = (propia && propia.horarios) || cfgS.horarios || {};
    var excArr = (propia && Array.isArray(propia.excepciones)) ? propia.excepciones : (Array.isArray(cfgS.turnos_excepciones) ? cfgS.turnos_excepciones : []);
    var excepciones = {};
    excArr.forEach(function (e) { if (e && e.fecha) excepciones[e.fecha] = e; });
    function numCfg(vPropio, vSitio, def) {
      var n = Number(vPropio);
      if (isFinite(n) && n > 0) return n;
      n = Number(vSitio);
      if (isFinite(n) && n > 0) return n;
      return def;
    }
    var ventana = Math.min(60, Math.round(numCfg(propia && propia.ventana, cfgS.turnos_ventana_dias, 14)));
    var antelMin = numCfg(propia && propia.antelacion, cfgS.turnos_antelacion_hs, 0) * 60;
    var buffer = numCfg(propia && propia.buffer, cfgS.turnos_buffer_min, 0);
    var cupos = Math.round(numCfg(propia && propia.cupos, null, 1));
    var dur = numCfg(propia && propia.duracion, null, 0) || (Number(p.duracion_min) > 0 ? Number(p.duracion_min) : 60);
    function iso(f) { return f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0"); }
    function aMin(h) { var x = String(h).split(":"); return Number(x[0]) * 60 + Number(x[1] || 0); }
    function aHora(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
    function rangosDe(v) {
      if (!Array.isArray(v)) return [];
      if (typeof v[0] === "string") return [v];
      return v.filter(function (r) { return Array.isArray(r) && r[0] && r[1]; });
    }
    var diasSem = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var dias = [];
    for (var i = 0; i < ventana; i++) {
      var f = new Date(hoy); f.setDate(f.getDate() + i);
      var fechaI = iso(f);
      var ex = excepciones[fechaI];
      var rangos = null;
      if (ex) { if (ex.tipo === "especial") rangos = rangosDe(ex.rangos); }
      else rangos = rangosDe(horarios[f.getDay()]);
      if (rangos && rangos.length) dias.push({ fecha: fechaI, rangos: rangos, etiqueta: diasSem[f.getDay()] + " " + f.getDate(), idx: i });
    }
    if (!dias.length) {
      zonaTurnos.innerHTML = "<h2>Reservar turno</h2><p>Los horarios de atención se consultan por WhatsApp.</p>";
      return;
    }
    var ocupados = {};
    var rOc = await TW.sb.rpc("turnos_ocupados", { p_sitio: sitio.id, p_producto: p.id, p_desde: dias[0].fecha, p_hasta: dias[dias.length - 1].fecha });
    (rOc.data || []).forEach(function (o) {
      var k = o.fecha;
      if (!ocupados[k]) ocupados[k] = [];
      ocupados[k].push(aMin(o.hora));
    });
    var ahoraAbs = Math.floor((new Date() - hoy) / 60000) + antelMin;
    var selFecha = null, selHora = null;
    zonaTurnos.innerHTML = "<h2>Reservar turno</h2>" +
      "<p class='t-nota'>Elegí el día y el horario. La reserva queda pendiente hasta que te la confirmen por WhatsApp.</p>" +
      "<div class='s-talles-sel t-dias'></div><div class='s-talles-sel t-horas'></div>" +
      "<form class='t-form' hidden>" +
      "<input type='text' id='t-nombre' placeholder='Tu nombre' autocomplete='name'>" +
      "<input type='tel' id='t-wa' placeholder='Tu WhatsApp (con código de área)' autocomplete='tel'>" +
      "<input type='text' id='t-nota' placeholder='Nota (opcional)'>" +
      "<input type='text' id='t-empresa' tabindex='-1' autocomplete='off' style='display:none'>" +
      "<button class='btn btn-acento' id='t-confirmar' type='submit'>Confirmar reserva</button>" +
      "<p class='t-estado'></p></form>";
    var cDias = zonaTurnos.querySelector(".t-dias"), cHoras = zonaTurnos.querySelector(".t-horas"), form = zonaTurnos.querySelector(".t-form");
    function pintarHoras() {
      selHora = null;
      form.hidden = true;
      var d = dias.filter(function (x) { return x.fecha === selFecha; })[0];
      if (!d) { cHoras.innerHTML = ""; return; }
      var ocup = ocupados[selFecha] || [];
      var vistos = {};
      var slots = [];
      d.rangos.forEach(function (r) {
        var ini = aMin(r[0]), fin = aMin(r[1]);
        for (var m = ini; m + dur <= fin; m += dur) {
          if (d.idx * 1440 + m < ahoraAbs) continue;
          var hh = aHora(m);
          if (vistos[hh]) continue;
          vistos[hh] = true;
          var usados = ocup.filter(function (o) { return m < o + dur + buffer && o < m + dur; }).length;
          slots.push({ hora: hh, restantes: Math.max(0, cupos - usados) });
        }
      });
      slots.sort(function (a, b) { return a.hora < b.hora ? -1 : 1; });
      cHoras.innerHTML = slots.length ? slots.map(function (sl) {
        if (sl.restantes <= 0) return "<button type='button' class='s-talle t-completo' disabled>" + sl.hora + " · Completo</button>";
        return "<button type='button' class='s-talle' data-hora='" + sl.hora + "'>" + sl.hora + (cupos > 1 ? " · quedan " + sl.restantes : "") + "</button>";
      }).join("") : "<p class='t-nota'>No quedan horarios este día.</p>";
      cHoras.querySelectorAll("[data-hora]").forEach(function (b) {
        b.addEventListener("click", function () {
          cHoras.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
          b.classList.add("sel");
          selHora = b.dataset.hora;
          form.hidden = false;
        });
      });
    }
    cDias.innerHTML = dias.map(function (d) { return "<button type='button' class='s-talle' data-fecha='" + d.fecha + "'>" + d.etiqueta + "</button>"; }).join("");
    cDias.querySelectorAll("[data-fecha]").forEach(function (b) {
      b.addEventListener("click", function () {
        cDias.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
        b.classList.add("sel");
        selFecha = b.dataset.fecha;
        pintarHoras();
      });
    });
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var est = form.querySelector(".t-estado");
      if (document.getElementById("t-empresa").value) { zonaTurnos.innerHTML = "<h2>¡Reserva recibida!</h2><p>Te van a escribir por WhatsApp para confirmarla.</p>"; return; }
      var nombre = document.getElementById("t-nombre").value.trim();
      var waIn = document.getElementById("t-wa").value.trim();
      if (!selFecha || !selHora) { est.textContent = "Elegí día y horario."; return; }
      if (!nombre || waIn.replace(/\D/g, "").length < 8) { est.textContent = "Completá tu nombre y un WhatsApp válido."; return; }
      var btn = document.getElementById("t-confirmar");
      btn.disabled = true; btn.textContent = "Reservando…";
      var r = await TW.sb.from("reservas").insert({ sitio_id: sitio.id, producto_id: p.id, nombre: nombre, whatsapp: waIn, fecha: selFecha, hora: selHora, nota: document.getElementById("t-nota").value.trim() || null });
      if (r.error) { est.textContent = "No se pudo registrar la reserva. Probá de nuevo o escribí por WhatsApp."; btn.disabled = false; btn.textContent = "Confirmar reserva"; return; }
      zonaTurnos.innerHTML = "<h2>¡Reserva recibida!</h2><p>Tu turno de <strong>" + TW.esc(p.nombre) + "</strong> para el <strong>" + selFecha.split("-").reverse().join("/") + " a las " + selHora + "</strong> quedó pendiente de confirmación. Te van a escribir por WhatsApp para confirmarlo.</p>";
    });
  }

  // ---------- carrito: cantidad, talle y agregar
  if (wa && !agotado && p.tipo === "fisico" && TW.iniciarCarrito) {
    var catDet = {};
    catDet[p.id] = { nombre: p.nombre, precio: p.precio == null ? null : Number(enOferta ? p.precio_oferta : p.precio), moneda: p.moneda, imagen: p.imagen_url || "", variantes: Array.isArray(p.variantes) ? p.variantes : null, stock: st };
    TW.iniciarCarrito(sitio, catDet);
    var cantDet = 1;
    var nDet = document.getElementById("car-n");
    function talleSelDet() { var selT = main.querySelector(".s-talle.sel"); return selT ? selT.dataset.talle : null; }
    function topeDet() {
      var t = talleSelDet();
      if (t && Array.isArray(p.variantes)) { var v = p.variantes.filter(function (x) { return x.t === t; })[0]; return v ? Number(v.s) || 0 : 99; }
      return st === null ? 99 : st;
    }
    function pintarCant() { if (nDet) nDet.textContent = cantDet; }
    var bMenosDet = document.getElementById("car-menos");
    var bMasDet = document.getElementById("car-mas");
    if (bMenosDet) bMenosDet.addEventListener("click", function () { cantDet = Math.max(1, cantDet - 1); pintarCant(); });
    if (bMasDet) bMasDet.addEventListener("click", function () { cantDet = Math.min(topeDet(), cantDet + 1); pintarCant(); });
    main.querySelectorAll(".s-talles-sel .s-talle:not(.s-talle-sin)").forEach(function (chip) {
      chip.addEventListener("click", function () {
        main.querySelectorAll(".s-talle").forEach(function (x) { x.classList.remove("sel"); });
        chip.classList.add("sel");
        if (cantDet > topeDet()) cantDet = Math.max(1, topeDet());
        pintarCant();
      });
    });
    var bAddDet = document.getElementById("car-add-detalle");
    if (bAddDet) bAddDet.addEventListener("click", function () { if (TW._carritoAgregar) TW._carritoAgregar(p.id, talleSelDet(), cantDet, true); });
  }
  try { await Promise.race([pSesionSitio, new Promise(function (r) { setTimeout(r, 900); })]); } catch (e) {}
  TW.finSplashFuentes();

  var imgGrande = document.getElementById("dprod-img");
  main.querySelectorAll("[data-dprod-src]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (imgGrande) imgGrande.src = b.dataset.dprodSrc;
      main.querySelectorAll("[data-dprod-src]").forEach(function (x) { x.classList.toggle("activa", x === b); });
    });
  });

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
})();

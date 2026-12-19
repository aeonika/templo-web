// TemploWeb · panel del maestro y del alumno.
// Auth con Supabase, CRUD generico por modulo y subida firmada a
// Cloudinary. La seguridad real la pone RLS: este panel solo puede
// tocar las filas del usuario conectado.
(function () {
  "use strict";
  var user = null;
  var sitio = null;
  var sitioPropio = null;
  var sitiosEditados = [];
  var soyDueno = true;
  var invitacionesPend = [];
  var miPerfil = null;
  var tabActual = "inicio";
  // Si el ingreso con Google corto el viaje (vuelve a panel.html a
  // secas), se restaura el destino guardado: ?s=...#afiliaciones.
  try {
    var volverA = localStorage.getItem("tw_volver_a");
    if (volverA) { localStorage.removeItem("tw_volver_a"); history.replaceState(null, "", "/panel.html" + volverA); }
  } catch (e) {}
  // Enlace directo a una pestaña: panel.html#compras, #turnos, etc.
  (function () {
    var h = (location.hash || "").replace("#", "");
    if (h && document.querySelector('#p-tabs button[data-tab="' + h + '"]')) tabActual = h;
  })();
  var SERVICIOS_QR = ["Mercado Pago", "Cuenta DNI", "BNA+", "Ualá", "Brubank", "Naranja X", "Personal Pay", "Banco Galicia", "Banco Macro", "Santander", "BBVA", "Binance", "PayPal", "Wise", "Otro"];
  function ambitoDeServicio(s) { return ["Binance", "PayPal", "Wise"].indexOf(s) >= 0 ? "internacional" : "local"; }
  // Editor de metodos de pago como TARJETAS con logo del servicio.
  // El estado vive en el elemento editor (el._metodos); «+ Agregar
  // metodo» y «Editar» abren un modal compartido para llenar la
  // tarjeta. Lo usan Medios de cobro del sitio y los formularios de
  // productos, cursos y documentos (metodos personalizados).
  var LOGOS_METODO = { "Mercado Pago": "mercadopago.com.ar", "Cuenta DNI": "bancoprovincia.com.ar", "BNA+": "bna.com.ar", "Ualá": "uala.com.ar", "Brubank": "brubank.com", "Naranja X": "naranjax.com", "Personal Pay": "personalpay.com.ar", "Banco Galicia": "galicia.com.ar", "Banco Macro": "macro.com.ar", "Santander": "santander.com.ar", "BBVA": "bbva.com.ar", "Modo": "modo.com.ar", "Binance": "binance.com", "PayPal": "paypal.com", "Wise": "wise.com", "Payoneer": "payoneer.com", "Skrill": "skrill.com", "Cuenta RUT / BancoEstado": "bancoestado.cl", "Mach": "somosmach.cl", "Tenpo": "tenpo.cl", "Webpay / Transbank": "transbank.cl", "Banco de Chile": "bancochile.cl", "Khipu": "khipu.com", "Nequi": "nequi.com.co", "Daviplata": "daviplata.com", "Bancolombia": "bancolombia.com", "PSE": "pse.com.co", "Banco de Bogotá": "bancodebogota.com", "OXXO": "oxxo.com", "BBVA México": "bbva.mx", "Santander México": "santander.com.mx", "Banco Azteca": "bancoazteca.com.mx", "Clip": "clip.mx", "Yape": "yape.com.pe", "Plin": "plin.pe", "BCP": "viabcp.com", "Interbank": "interbank.pe", "BBVA Perú": "bbva.pe", "Prex": "prexcard.com", "OCA": "oca.com.uy", "Banco República (BROU)": "brou.com.uy", "Bizum": "bizum.es", "CaixaBank": "caixabank.es", "Revolut": "revolut.com", "Banco de Venezuela": "banvenez.com", "Banesco": "banesco.com", "Mercantil": "mercantilbanco.com", "Zelle": "zellepay.com", "Banco Unión": "bancounion.com.bo", "Tigo Money": "tigo.com", "Banco Itaú": "itau.com.py", "Visión Banco": "visionbanco.com", "Banco Pichincha": "pichincha.com", "Banco Guayaquil": "bancoguayaquil.com", "Produbanco": "produbanco.com.ec", "Banco Nacional": "bncr.fi.cr", "Banco de Costa Rica": "bancobcr.com" };
  function logoMetodoHtml(servicio) {
    var dom = LOGOS_METODO[servicio];
    return "<span class='mt-logo'><span class='mt-logo-letra'>" + esc((servicio || "?").trim().charAt(0).toUpperCase() || "?") + "</span>" +
      (dom ? "<img src='https://www.google.com/s2/favicons?domain=" + dom + "&sz=128' alt='' loading='lazy' onerror='this.remove()'>" : "") + "</span>";
  }
  function tarjetaMetodoHtml(m, i) {
    var tipoTxt = m.tipo === "qr" ? "Código QR" : (m.tipo === "datos" ? "Datos para transferir" : "Link de pago");
    var resumen = m.tipo === "datos" ? (m.datos || []).map(function (d) { return d.etiqueta + ": " + d.valor; }).join(" · ") : (m.url || "");
    return "<div class='mt-card'>" + logoMetodoHtml(m.servicio) +
      "<div class='mt-card-info'><strong>" + esc(m.servicio || "Método") + "</strong>" +
      "<span class='mt-card-meta'>" + esc(TW.nombrePais(m.pais || "INT")) + " · " + tipoTxt + " · " + esc(TW.monedaDeMetodo(m)) + "</span>" +
      "<span class='mt-card-url'>" + esc(resumen) + "</span></div>" +
      (m.tipo === "qr" && m.url ? "<img class='mt-card-qr' src='" + esc(m.url) + "' alt=''>" : "") +
      "<div class='mt-card-acciones'><button type='button' class='btn btn-fantasma btn-chico' data-mt-edit='" + i + "'>Editar</button>" +
      "<button type='button' class='btn btn-fantasma btn-chico' data-mt-del='" + i + "'>Quitar</button></div></div>";
  }
  function crearEditorMetodos(el, iniciales) {
    if (!el) return;
    el._metodos = (iniciales || []).map(function (m) { return TW.normalizarMetodo(m, paisDelSitio()); }).filter(Boolean);
    el._pintar = function () {
      var caja = el.querySelector(".mt-cards");
      if (caja) caja.innerHTML = el._metodos.length ? el._metodos.map(tarjetaMetodoHtml).join("") : "<p class='p-nota'>Todavía no hay métodos cargados.</p>";
    };
    el._pintar();
    if (!el._conectado) {
      el._conectado = true;
      el.addEventListener("click", function (ev) {
        if (ev.target.closest("[data-mt-add]")) { abrirModalMetodo(el, -1); return; }
        var ed = ev.target.closest("[data-mt-edit]");
        if (ed) { abrirModalMetodo(el, Number(ed.getAttribute("data-mt-edit"))); return; }
        var del = ev.target.closest("[data-mt-del]");
        if (del) { el._metodos.splice(Number(del.getAttribute("data-mt-del")), 1); el._pintar(); }
      });
    }
  }
  function leerMetodosDe(el) {
    if (!el || !el._metodos) return [];
    return el._metodos.map(function (m) {
      var o = { servicio: m.servicio, pais: m.pais, tipo: m.tipo, url: m.url || "" };
      if (m.tipo === "datos") o.datos = m.datos;
      if (m.nota) o.nota = m.nota;
      o.moneda = TW.monedaDeMetodo(m);
      return o;
    });
  }
  // Editor de testimonios de la landing de ventas: filas con
  // texto, nombre y foto opcional (subida o URL). Se lee del DOM,
  // como la galeria, y se guarda como JSON en landing_testimonios.
  function filaTestimonioHtml(t) {
    t = t || {};
    return '<div class="tm-fila">' +
      '<div class="tm-fila-top"><span class="tm-fila-tit">Testimonio</span><button type="button" class="btn btn-fantasma btn-chico" data-tm-del>Quitar</button></div>' +
      '<label>Texto<textarea class="tm-texto" rows="2" placeholder="Lo que dijo el cliente\u2026">' + esc(t.texto || "") + '</textarea></label>' +
      '<label>Nombre<input type="text" class="tm-nombre" value="' + esc(t.nombre || "") + '" placeholder="Ej.: Mar\u00EDa G."></label>' +
      '<div class="c-campo">Foto (opcional)<span class="c-img"><img class="c-mini c-img-prev tm-foto-prev" src="' + esc(t.foto || "") + '" alt=""' + (t.foto ? "" : " hidden") + '>' +
      '<label class="btn btn-fantasma c-subir">Subir foto<input type="file" class="c-img-file tm-foto-file" data-max="400" accept="image/*" hidden></label>' +
      '<input type="text" class="tm-foto-url" value="' + esc(t.foto || "") + '" placeholder="o peg\u00E1 la URL de la foto"></span>' +
      '<span class="c-ayuda tm-foto-estado"></span></div>' +
      "</div>";
  }
  function crearEditorTestimonios(el, iniciales) {
    if (!el) return;
    var filas = el.querySelector(".tm-filas");
    function agregar(t) {
      var d = document.createElement("div");
      d.innerHTML = filaTestimonioHtml(t);
      var fila = d.firstChild;
      filas.appendChild(fila);
      var file = fila.querySelector(".tm-foto-file");
      file.addEventListener("change", function () {
        var arch = file.files[0];
        if (!arch) return;
        var est = fila.querySelector(".tm-foto-estado");
        if (est) est.textContent = "Comprimiendo y subiendo\u2026";
        subirCloudinary(arch, false, { max: 400 }).then(function (datos) {
          fila.querySelector(".tm-foto-url").value = datos.secure_url;
          var prev = fila.querySelector(".tm-foto-prev");
          prev.src = datos.secure_url; prev.hidden = false;
          if (est) est.textContent = "Foto subida \u2713";
        }).catch(function (e2) { if (est) est.textContent = "No se pudo subir: " + e2.message; });
      });
      fila.querySelector(".tm-foto-url").addEventListener("input", function () {
        var prev = fila.querySelector(".tm-foto-prev");
        prev.src = this.value; prev.hidden = !this.value;
      });
    }
    (iniciales || []).forEach(agregar);
    if (!el._tmConectado) {
      el._tmConectado = true;
      el.addEventListener("click", function (ev) {
        if (ev.target.closest("[data-tm-add]")) { agregar({}); return; }
        var del = ev.target.closest("[data-tm-del]");
        if (del) { var f = del.closest(".tm-fila"); if (f) f.remove(); }
      });
    }
  }
  function leerTestimoniosDe(el) {
    if (!el) return [];
    return Array.prototype.map.call(el.querySelectorAll(".tm-fila"), function (f) {
      return {
        texto: f.querySelector(".tm-texto").value.trim(),
        nombre: f.querySelector(".tm-nombre").value.trim(),
        foto: f.querySelector(".tm-foto-url").value.trim()
      };
    }).filter(function (t) { return t.texto; });
  }
  // Modal compartido para crear y editar una tarjeta de metodo.
  // Paso 1: el pais (los servicios que se ofrecen son los de ese
  // pais). Paso 2: el servicio de ese pais (u «Otro» con nombre
  // libre). Paso 3: link de pago o codigo QR.
  var mtModalEstado = null;
  function paisDelSitio() { return (sitio && sitio.config && sitio.config.pais) || "AR"; }
  function monSitio() { return TW.monedaNativa(sitio && sitio.config); }
  function monedasSitio() { return TW.monedasAceptadas(sitio && sitio.config); }
  function serviciosDePais(cod) {
    var p = TW.PAISES[cod];
    return (p ? p.servicios.map(function (s) { return s.n; }) : []).concat(["Otro"]);
  }
  function asegurarModalMetodo() {
    var modal = document.getElementById("mt-modal");
    if (modal) return modal;
    document.body.insertAdjacentHTML("beforeend",
      "<div class='mt-modal-fondo' id='mt-modal' hidden><div class='mt-modal' role='dialog' aria-modal='true'>" +
      "<h3 id='mtm-titulo'>Método de pago</h3>" +
      "<label>1 · País del método <select id='mtm-pais'></select></label>" +
      "<p class='mtm-paso'>2 · Servicio</p><div class='mt-chips' id='mtm-chips'></div>" +
      "<label id='mtm-otro-wrap' hidden>Nombre del servicio <input type='text' id='mtm-otro' placeholder='Ej.: Banco Nación'></label>" +
      "<p class='mtm-paso'>3 · ¿Cómo cobra?</p><div class='mt-toggle' id='mtm-tipo'></div>" +
      "<div id='mtm-link-wrap'><label>Link de pago <input type='text' id='mtm-url' placeholder='https://…'></label></div>" +
      "<div id='mtm-datos-wrap' class='mt-datos' hidden></div>" +
      "<div id='mtm-qr-wrap' hidden><div class='c-fondo-fila'><img class='c-mini' id='mtm-qr-prev' alt='' hidden>" +
      "<label class='btn btn-fantasma c-subir'>Subir imagen del QR<input type='file' id='mtm-qr-file' accept='image/*' hidden></label></div>" +
      "<label>o pegá la URL del QR <input type='text' id='mtm-url-qr' placeholder='https://…'></label><p class='c-ayuda' id='mtm-qr-estado'></p></div>" +
      "<label>Moneda de este método <select id='mtm-moneda'></select></label>" +
      "<p class='c-ayuda'>La moneda en la que cobrás con este método. Se propone sola según el país y el servicio; cambiala si cobrás en otra.</p>" +
      "<label>Instrucciones de pago (opcional) <input type='text' id='mtm-nota' placeholder='Ej.: enviá el pago como donación y subí el comprobante'></label>" +
      "<p class='p-error' id='mtm-error'></p>" +
      "<div class='p-acciones'><button type='button' class='btn btn-primario' id='mtm-guardar'>Guardar método</button>" +
      "<button type='button' class='btn btn-fantasma' id='mtm-cancelar'>Cancelar</button></div>" +
      "</div></div>");
    modal = document.getElementById("mt-modal");
    document.querySelector("#mtm-pais").addEventListener("change", function () {
      if (!mtModalEstado) return;
      mtModalEstado.pais = this.value;
      var servs = serviciosDePais(mtModalEstado.pais);
      if (servs.indexOf(mtModalEstado.servicio) < 0) { mtModalEstado.servicio = servs[0]; mtModalEstado.valores = {}; }
      pintarModalMetodo();
    });
    document.querySelector("#mtm-chips").addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-serv]");
      if (!chip || !mtModalEstado) return;
      var nuevoServ = chip.getAttribute("data-serv");
      if (nuevoServ !== mtModalEstado.servicio) { mtModalEstado.servicio = nuevoServ; mtModalEstado.valores = {}; }
      pintarModalMetodo();
    });
    document.querySelector("#mtm-datos-wrap").addEventListener("input", function (ev) {
      var inp = ev.target.closest("[data-campo]");
      if (inp && mtModalEstado) mtModalEstado.valores[inp.getAttribute("data-campo")] = inp.value;
    });
    document.querySelector("#mtm-tipo").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-tipo]");
      if (!b || !mtModalEstado) return;
      mtModalEstado.tipo = b.getAttribute("data-tipo");
      pintarModalMetodo();
    });
    document.querySelector("#mtm-url-qr").addEventListener("input", function () {
      var prev = document.querySelector("#mtm-qr-prev");
      prev.src = this.value;
      prev.hidden = !this.value;
    });
    document.querySelector("#mtm-qr-file").addEventListener("change", function () {
      var arch = this.files[0];
      if (!arch) return;
      var est = document.querySelector("#mtm-qr-estado");
      est.textContent = "Subiendo el QR…";
      subirCloudinary(arch, false, { max: 800 }).then(function (datos) {
        document.querySelector("#mtm-url-qr").value = datos.secure_url;
        var prev = document.querySelector("#mtm-qr-prev");
        prev.src = datos.secure_url;
        prev.hidden = false;
        est.textContent = "QR subido.";
      }).catch(function (e2) { est.textContent = "No se pudo subir: " + e2.message; });
    });
    document.querySelector("#mtm-moneda").addEventListener("change", function () {
      if (!mtModalEstado) return;
      mtModalEstado.moneda = this.value;
      mtModalEstado.monedaManual = true;
    });
    document.querySelector("#mtm-guardar").addEventListener("click", function () {
      var st = mtModalEstado;
      if (!st) return;
      var servicio = st.servicio === "Otro" ? document.querySelector("#mtm-otro").value.trim() : st.servicio;
      var err = document.querySelector("#mtm-error");
      if (!servicio) { err.textContent = "Escribí el nombre del servicio."; return; }
      var nuevo;
      if (st.tipo === "datos") {
        var info = TW.servicioInfo(st.pais, servicio);
        var datos = info.c.map(function (et) { return { etiqueta: et, valor: (st.valores[et] || "").trim() }; }).filter(function (d) { return d.valor; });
        if (!datos.length) { err.textContent = "Completá al menos el primer dato (el CBU, el número o el correo, según el servicio)."; return; }
        nuevo = { servicio: servicio, pais: st.pais, tipo: "datos", url: "", datos: datos };
      } else {
        var url = (st.tipo === "qr" ? document.querySelector("#mtm-url-qr").value : document.querySelector("#mtm-url").value).trim();
        if (!url) { err.textContent = st.tipo === "qr" ? "Subí la imagen del QR o pegá su URL." : "Pegá el link de pago."; return; }
        nuevo = { servicio: servicio, pais: st.pais, tipo: st.tipo, url: url };
      }
      nuevo.moneda = (document.querySelector("#mtm-moneda") || {}).value || TW.monedaDeMetodo(nuevo);
      var notaTx = document.querySelector("#mtm-nota").value.trim();
      if (notaTx) nuevo.nota = notaTx;
      if (st.indice < 0) {
        if (st.editor._metodos.length >= 10) { err.textContent = "Máximo 10 métodos por editor."; return; }
        st.editor._metodos.push(nuevo);
      } else {
        st.editor._metodos[st.indice] = nuevo;
      }
      st.editor._pintar();
      cerrarModalMetodo();
    });
    document.querySelector("#mtm-cancelar").addEventListener("click", cerrarModalMetodo);
    modal.addEventListener("click", function (ev) { if (ev.target === modal) cerrarModalMetodo(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") cerrarModalMetodo(); });
    return modal;
  }
  function pintarModalMetodo() {
    var st = mtModalEstado;
    if (!st) return;
    document.querySelector("#mtm-titulo").textContent = st.indice < 0 ? "Agregar método de pago" : "Editar método de pago";
    var ps = paisDelSitio();
    document.querySelector("#mtm-pais").innerHTML = Object.keys(TW.PAISES).map(function (cod) {
      return "<option value='" + cod + "'" + (st.pais === cod ? " selected" : "") + ">" + esc(TW.PAISES[cod].nombre) + (cod === ps ? " (tu sitio)" : "") + "</option>";
    }).join("");
    document.querySelector("#mtm-chips").innerHTML = serviciosDePais(st.pais).map(function (s) {
      return "<button type='button' class='mt-chip" + (st.servicio === s ? " sel" : "") + "' data-serv='" + esc(s) + "'>" + logoMetodoHtml(s) + "<span>" + esc(s) + "</span></button>";
    }).join("");
    document.querySelector("#mtm-otro-wrap").hidden = st.servicio !== "Otro";
    // Las formas de cobro dependen del servicio: un CBU pide datos,
    // Mercado Pago admite link, QR o datos, Webpay solo link, etc.
    var info = TW.servicioInfo(st.pais, st.servicio);
    if (info.t.indexOf(st.tipo) < 0) st.tipo = info.t[0];
    var etiquetas = { link: "Link de pago", qr: "Código QR", datos: "Datos para transferir" };
    document.querySelector("#mtm-tipo").innerHTML = info.t.map(function (t) {
      return "<button type='button' data-tipo='" + t + "'" + (st.tipo === t ? " class='sel'" : "") + ">" + etiquetas[t] + "</button>";
    }).join("");
    document.querySelector("#mtm-link-wrap").hidden = st.tipo !== "link";
    document.querySelector("#mtm-qr-wrap").hidden = st.tipo !== "qr";
    var wrapDatos = document.querySelector("#mtm-datos-wrap");
    wrapDatos.hidden = st.tipo !== "datos";
    if (st.tipo === "datos") {
      wrapDatos.innerHTML = info.c.map(function (et) {
        return "<label>" + esc(et) + " <input type='text' data-campo='" + esc(et) + "' value='" + esc(st.valores[et] || "") + "'></label>";
      }).join("") + "<p class='c-ayuda'>Estos datos se muestran tal cual en tu página para que el cliente te transfiera.</p>";
    }
    var prev = document.querySelector("#mtm-qr-prev");
    var urlQr = document.querySelector("#mtm-url-qr").value;
    prev.src = urlQr || "";
    prev.hidden = !urlQr;
    // Moneda del metodo: la elegida a mano o la que se deduce del
    // pais y el servicio. Las opciones son las monedas del sitio.
    if (!st.monedaManual) st.moneda = TW.monedaDeMetodo({ pais: st.pais, servicio: st.servicio });
    var aceptadas = monedasSitio();
    if (aceptadas.indexOf(st.moneda) < 0) aceptadas = aceptadas.concat([st.moneda]);
    document.querySelector("#mtm-moneda").innerHTML = aceptadas.map(function (cod) {
      var inf = TW.MONEDAS[cod];
      return "<option value='" + cod + "'" + (st.moneda === cod ? " selected" : "") + ">" + cod + " · " + esc(inf ? inf.nombre : cod) + "</option>";
    }).join("");
    document.querySelector("#mtm-error").textContent = "";
  }
  function abrirModalMetodo(editor, indice) {
    asegurarModalMetodo();
    var base = indice >= 0 ? editor._metodos[indice] : null;
    var pais = base ? (base.pais || paisDelSitio()) : paisDelSitio();
    var servs = serviciosDePais(pais);
    var serv = base ? base.servicio : servs[0];
    var esConocido = servs.indexOf(serv) >= 0;
    var valores = {};
    if (base && base.tipo === "datos" && Array.isArray(base.datos)) {
      base.datos.forEach(function (d) { valores[d.etiqueta] = d.valor; });
    }
    mtModalEstado = {
      editor: editor,
      indice: indice,
      pais: pais,
      servicio: esConocido ? serv : "Otro",
      tipo: base ? base.tipo : "link",
      valores: valores,
      moneda: base ? TW.monedaDeMetodo(base) : null,
      monedaManual: !!base
    };
    document.querySelector("#mtm-otro").value = esConocido ? "" : serv;
    document.querySelector("#mtm-url").value = base && base.tipo === "link" ? base.url : "";
    document.querySelector("#mtm-url-qr").value = base && base.tipo === "qr" ? base.url : "";
    document.querySelector("#mtm-nota").value = base && base.nota ? base.nota : "";
    document.querySelector("#mtm-qr-estado").textContent = "";
    pintarModalMetodo();
    document.getElementById("mt-modal").hidden = false;
  }
  function cerrarModalMetodo() {
    var m = document.getElementById("mt-modal");
    if (m) m.hidden = true;
    mtModalEstado = null;
  }
  function filaGaleriaHtml(url) {
    return "<div class='g-fila'><img class='c-mini g-mini' alt='' src='" + esc(url || "") + "'" + (url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir imagen<input type='file' class='g-file' accept='image/*' hidden></label>" +
      "<input type='text' class='g-url' value='" + esc(url || "") + "' placeholder='https://… (o subí la imagen)'>" +
      "<button type='button' class='btn btn-fantasma g-quitar'>Quitar</button></div>";
  }
  function leerFilasGaleria(contenedor) {
    var out = [];
    if (!contenedor) return out;
    contenedor.querySelectorAll(".g-fila").forEach(function (fila) {
      var u = fila.querySelector(".g-url").value.trim();
      if (u) out.push(u);
    });
    return out;
  }
  function conectarGaleria(contenedor, botonAgregar, maximo) {
    if (botonAgregar) botonAgregar.addEventListener("click", function () {
      if (contenedor.querySelectorAll(".g-fila").length >= (maximo || 8)) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = filaGaleriaHtml("");
      contenedor.appendChild(tmp.firstChild);
    });
    contenedor.addEventListener("click", function (ev) {
      if (ev.target.classList.contains("g-quitar")) ev.target.closest(".g-fila").remove();
    });
    contenedor.addEventListener("change", function (ev) {
      var inp = ev.target.closest(".g-file");
      if (!inp || !inp.files || !inp.files[0]) return;
      var fila = inp.closest(".g-fila");
      subirCloudinary(inp.files[0], false, { max: 1600 }).then(function (datos) {
        fila.querySelector(".g-url").value = datos.secure_url;
        var mini = fila.querySelector(".g-mini");
        if (mini) { mini.src = datos.secure_url; mini.hidden = false; }
      });
    });
    contenedor.addEventListener("input", function (ev) {
      if (ev.target.classList.contains("g-url")) {
        var mini = ev.target.closest(".g-fila").querySelector(".g-mini");
        if (mini) { mini.src = ev.target.value; mini.hidden = !ev.target.value; }
      }
    });
  }
  function $(s) { return document.querySelector(s); }
  function esc(s) { return TW.esc(s); }

  // Botones «o pegar una URL»: los campos de imagen muestran por defecto
  // solo el boton de subir; el campo para pegar una direccion queda
  // oculto hasta que el usuario lo pide con ese boton.
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-url-toggle]");
    if (!b) return;
    var id = b.getAttribute("data-url-toggle");
    var inp = id ? document.getElementById(id) : null;
    if (!inp) { var z = b.closest(".c-img, .c-imgbloque"); if (z) inp = z.querySelector("input[type='text']"); }
    if (inp) { inp.hidden = !inp.hidden; if (!inp.hidden) inp.focus(); }
  });

  // Ojito para mostrar u ocultar la contraseña (login y registro).
  document.querySelectorAll(".p-ojo").forEach(function (b) {
    b.addEventListener("click", function () {
      var inp = b.parentElement.querySelector("input");
      var ver = inp.type === "password";
      inp.type = ver ? "text" : "password";
      b.classList.toggle("viendo", ver);
      b.setAttribute("aria-pressed", ver ? "true" : "false");
      b.setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña");
      inp.focus();
    });
  });

  // ============================================================ ingreso desde un sitio
  // Registro contextual: quien llega desde un sitio (?s=slug) se une a
  // ese sitio al autenticarse y vuelve a el, en vez de caer en el panel
  // generico. Si el registro exige confirmar el email, el sitio queda
  // pendiente en este navegador y la union se completa al primer ingreso.
  var slugUrl = new URLSearchParams(location.search).get("s") || "";
  var ctxSitio = null;
  async function cargarCtxSitio() {
    if (!slugUrl) return;
    var r = await TW.sb.from("sitios").select("id, slug, nombre, logo_url, dueno_id").eq("slug", slugUrl).maybeSingle();
    if (!r.data) return;
    ctxSitio = r.data;
    var caja = $("#auth-sitio");
    if (caja) {
      caja.hidden = false;
      $("#auth-sitio-titulo").textContent = ctxSitio.nombre;
      var lg = $("#auth-sitio-logo");
      if (lg && ctxSitio.logo_url) { lg.src = ctxSitio.logo_url; lg.hidden = false; }
    }
    var btnReg = document.querySelector("#form-registro button[type='submit']");
    if (btnReg) btnReg.textContent = "Crear mi cuenta y unirme";
    var nota = document.querySelector("#tarjeta-registro .p-nota");
    if (nota) nota.textContent = "Al crear tu cuenta quedás unido a " + ctxSitio.nombre + " automáticamente.";
  }
  async function unirseYVolver(userId) {
    // Si el enlace pide una pestaña concreta del panel (ej.:
    // #afiliaciones desde la banda de afiliados), el usuario quiere
    // quedarse en el panel: no se rebota de vuelta al sitio.
    if ((location.hash || "").length > 1) return false;
    var slug = slugUrl || localStorage.getItem("tw_ctx_sitio") || "";
    if (!slug) return false;
    var r = await TW.sb.from("sitios").select("id, slug, dueno_id").eq("slug", slug).maybeSingle();
    localStorage.removeItem("tw_ctx_sitio");
    if (!r.data) return false;
    if (r.data.dueno_id !== userId) {
      await TW.sb.from("miembros").upsert(
        { sitio_id: r.data.id, usuario_id: userId, origen: "registro" },
        { onConflict: "sitio_id,usuario_id", ignoreDuplicates: true });
    }
    location.replace("/" + encodeURIComponent(r.data.slug));
    return true;
  }
  cargarCtxSitio();

  // ============================================================ auth
  async function refrescar() {
    user = await TW.usuario();
    if (user && TW.vincularReferido) { try { TW.vincularReferido(user.id); } catch (e) {} }
    $("#p-cargando").hidden = true;
    await TW.aplicarMarca();
    $("#btn-salir").hidden = !user;
    $("#p-burger").hidden = !user;
    $("#p-usuario").textContent = user ? user.email : "";
    $("#vista-auth").hidden = !!user;
    $("#vista-panel").hidden = !user;
    if (user) {
      if (await unirseYVolver(user.id)) return;
      var r = await TW.sb.from("sitios").select("*").eq("dueno_id", user.id).maybeSingle();
      sitioPropio = r.data || null;
      var rEd = await TW.sb.from("sitio_editores").select("sitio_id, sitios:sitio_id(*)").eq("usuario_id", user.id).eq("estado", "activo");
      sitiosEditados = (rEd.data || []).map(function (x) { return x.sitios; }).filter(Boolean);
      var rInv = await TW.sb.from("sitio_editores").select("id, sitio_id, creado, sitios:sitio_id(nombre)").eq("usuario_id", user.id).eq("estado", "pendiente");
      invitacionesPend = rInv.data || [];
      var candidatos = (sitioPropio ? [sitioPropio] : []).concat(sitiosEditados);
      var selId = null; try { selId = sessionStorage.getItem("tw_sitio_activo"); } catch (e) {}
      sitio = null;
      for (var ci = 0; ci < candidatos.length; ci++) { if (candidatos[ci].id === selId) sitio = candidatos[ci]; }
      if (!sitio) sitio = sitioPropio || sitiosEditados[0] || null;
      soyDueno = !!(sitio && sitio.dueno_id === user.id);
      var rpf = await TW.sb.from("perfiles").select("es_admin, nombre, foto_url, codigo, puede_crear_sitio, referido_afiliado_id, plan_pendiente").eq("id", user.id).maybeSingle();
      miPerfil = rpf.data || null;
      if (miPerfil && miPerfil.plan_pendiente && sitioPropio) {
        var rApl = await TW.sb.rpc("aplicar_plan_pendiente");
        if (rApl.data && rApl.data.ok && !rApl.data.sin_pendiente) {
          var rSit2 = await TW.sb.from("sitios").select("*").eq("dueno_id", user.id).maybeSingle();
          if (rSit2.data) { sitioPropio = rSit2.data; if (sitio && sitio.id === rSit2.data.id) sitio = rSit2.data; }
          miPerfil.plan_pendiente = null;
        }
      }
      var vs = $("#p-ver-sitio");
      if (vs) { vs.hidden = !sitio; if (sitio) vs.href = "/" + sitio.slug; }
      document.querySelectorAll(".p-tab-sitio").forEach(function (b) { b.hidden = !sitio; });
      document.querySelectorAll(".p-solo-dueno").forEach(function (b) { b.hidden = !soyDueno; });
      document.querySelectorAll(".p-grupo").forEach(function (g) {
        var vis = false, nx = g.nextElementSibling;
        while (nx && !nx.classList.contains("p-grupo")) { if (nx.tagName === "BUTTON" && !nx.hidden) vis = true; nx = nx.nextElementSibling; }
        g.hidden = !vis;
      });
      aplicarCandadosPlan();
      var dn = $("#p-drawer-nombre"), dp = $("#p-drawer-plan"), dl = $("#p-drawer-logo"), da = $("#p-drawer-avatar");
      if (dn) dn.textContent = sitio ? sitio.nombre : "Todavía no creaste tu sitio";
      if (dp) dp.textContent = sitio ? ((soyDueno ? "Plan " : "Editando · Plan ") + TW.planDe(sitio).nombre + " · /" + sitio.slug) : "";
      var selS = $("#p-sitio-sel");
      if (selS) {
        selS.hidden = candidatos.length < 2;
        if (candidatos.length >= 2) {
          selS.innerHTML = candidatos.map(function (s) {
            return "<option value='" + s.id + "'" + (sitio && s.id === sitio.id ? " selected" : "") + ">" +
              esc((s.dueno_id === user.id ? "Mi sitio: " : "Editando: ") + s.nombre) + "</option>";
          }).join("");
          selS.onchange = function () { try { sessionStorage.setItem("tw_sitio_activo", selS.value); } catch (e) {} location.reload(); };
        }
      }
      if (dl && da) {
        var imgD = sitio ? (sitio.avatar_url || sitio.logo_url)
          : ((miPerfil && miPerfil.foto_url) || (user.user_metadata && (user.user_metadata.avatar_url || user.user_metadata.picture)) || null);
        dl.hidden = !imgD; da.hidden = !!imgD;
        if (imgD) dl.src = imgD;
        else da.textContent = (sitio ? (sitio.nombre || "?") : ((miPerfil && miPerfil.nombre) || user.email || "?")).trim().charAt(0).toUpperCase();
      }
      var la = $("#link-admin");
      if (la) la.hidden = !(miPerfil && miPerfil.es_admin);
      if (miPerfil && miPerfil.es_admin) $("#p-usuario").textContent = (user.email || "") + " · Master";
      refrescarBadgePagos(); refrescarBadgeMensajes(); refrescarBadgeNotif(); refrescarBadgeTurnos();
      try { await pintarTab(tabActual); } catch (e) {}
    }
    // El splash se levanta recien con la primera pantalla ya armada:
    // antes de este punto, detras solo habria piezas a mitad de camino.
    if (window.TW && TW.finSplash) TW.finSplash();
  }

  // Ingreso/registro con Google (OAuth): la primera vez crea la
  // cuenta; despues entra directo. No usa correo ni contraseña.
  document.querySelectorAll("[data-google]").forEach(function (b) {
    b.addEventListener("click", async function () {
      b.disabled = true;
      try { localStorage.setItem("tw_volver_a", location.search + location.hash); } catch (e) {}
      var r = await TW.sb.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/panel.html",
          queryParams: { prompt: "select_account" }
        }
      });
      if (r.error) {
        b.disabled = false;
        var err = b.closest(".p-tarjeta").querySelector(".p-error");
        if (err) err.textContent = "El ingreso con Google todavía no está activo.";
      }
    });
  });

  $("#form-login").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var f = new FormData(ev.target);
    var r = await TW.sb.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
    $("#error-login").textContent = r.error ? "Email o contraseña incorrectos." : "";
    if (!r.error) refrescar();
  });
  $("#form-registro").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var f = new FormData(ev.target);
    var r = await TW.sb.auth.signUp({
      email: f.get("email"), password: f.get("password"),
      options: { data: { nombre: f.get("nombre") } }
    });
    if (r.error) { $("#error-registro").textContent = "No se pudo crear la cuenta: " + r.error.message; return; }
    if (!r.data.session) {
      $("#error-registro").textContent = "";
      if (ctxSitio) localStorage.setItem("tw_ctx_sitio", ctxSitio.slug);
      ev.target.innerHTML = '<p class="p-ok">Cuenta creada. Revisá tu email para confirmarla' +
        (ctxSitio ? ": cuando ingreses, quedás unido a " + esc(ctxSitio.nombre) + " automáticamente." : " y después ingresá.") + "</p>";
      return;
    }
    refrescar();
  });
  $("#btn-salir").addEventListener("click", async function () {
    await TW.sb.auth.signOut();
    location.reload();
  });
  // Cajon de navegacion: el menu hamburguesa abre el panel lateral
  // con todas las secciones (en escritorio y en movil).
  var burgerNav = $("#p-burger"), drawer = $("#p-drawer"), drawerFondo = $("#p-drawer-fondo");
  function cerrarDrawer() {
    if (drawer) { drawer.classList.remove("abierto"); drawer.setAttribute("aria-hidden", "true"); }
    if (drawerFondo) drawerFondo.hidden = true;
    if (burgerNav) { burgerNav.classList.remove("abierta"); burgerNav.setAttribute("aria-expanded", "false"); }
    document.body.classList.remove("con-drawer");
  }
  function abrirDrawer() {
    if (drawer) { drawer.classList.add("abierto"); drawer.setAttribute("aria-hidden", "false"); }
    if (drawerFondo) drawerFondo.hidden = false;
    if (burgerNav) { burgerNav.classList.add("abierta"); burgerNav.setAttribute("aria-expanded", "true"); }
    document.body.classList.add("con-drawer");
  }
  if (burgerNav && drawer) {
    burgerNav.addEventListener("click", function () {
      if (drawer.classList.contains("abierto")) cerrarDrawer(); else abrirDrawer();
    });
    if (drawerFondo) drawerFondo.addEventListener("click", cerrarDrawer);
    var dx = $("#p-drawer-x");
    if (dx) dx.addEventListener("click", cerrarDrawer);
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") cerrarDrawer(); });
    var pie = drawer.querySelector(".p-drawer-pie");
    if (pie) pie.addEventListener("click", function (ev) { if (ev.target.closest("a, button")) cerrarDrawer(); });
  }
  document.querySelectorAll("#p-tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      tabActual = b.dataset.tab;
      document.querySelectorAll("#p-tabs button").forEach(function (x) { x.classList.toggle("activa", x === b); });
      cerrarDrawer();
      pintarTab(tabActual);
    });
  });
  // ============================================================ inicio (dashboard)
  function irA(tab) {
    var b = document.querySelector('#p-tabs button[data-tab="' + tab + '"]');
    if (b) b.click();
    else { tabActual = tab; pintarTab(tab); }
  }
  function contar(tabla, extra) {
    var q = TW.sb.from(tabla).select("*", { count: "exact", head: true }).eq("sitio_id", sitio.id);
    if (extra) q = extra(q);
    return q.then(function (r) { return r.count || 0; }, function () { return 0; });
  }
  function animarNumero(el, valor) {
    if (!el) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !valor) { el.textContent = valor; return; }
    var t0 = null;
    function paso(ts) {
      if (!t0) t0 = ts;
      var k = Math.min(1, (ts - t0) / 650);
      el.textContent = Math.round(valor * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(paso);
    }
    requestAnimationFrame(paso);
  }

  function svgIco(p) { return "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + p + "</svg>"; }
  var ICO_STAT = {
    user: svgIco("<circle cx='12' cy='8' r='3.6'/><path d='M5 19.2c1.1-3.1 3.8-4.7 7-4.7s5.9 1.6 7 4.7'/>"),
    globe: svgIco("<circle cx='12' cy='12' r='8.6'/><path d='M3.4 12h17.2'/><path d='M12 3.4c2.3 2.3 3.5 5.2 3.5 8.6s-1.2 6.3-3.5 8.6c-2.3-2.3-3.5-5.2-3.5-8.6s1.2-6.3 3.5-8.6z'/>"),
    crown: svgIco("<path d='M4 16.5L3 8l5.2 3.8L12 5.5l3.8 6.3L21 8l-1 8.5z'/><path d='M4.5 20h15'/>"),
    box: svgIco("<path d='M4 7.8L12 3.6l8 4.2v8.4l-8 4.2-8-4.2z'/><path d='M4 7.8l8 4.2 8-4.2'/><path d='M12 12v8.4'/>"),
    monitor: svgIco("<rect x='3' y='5' width='18' height='12' rx='2'/><path d='M10.2 8.8l5 3.2-5 3.2z' fill='currentColor' stroke='none'/><path d='M9 20.5h6'/>"),
    doc: svgIco("<path d='M7 3.5h7l4 4v13H7z'/><path d='M14 3.5v4h4'/><path d='M9.6 12.5h4.8M9.6 16h4.8'/>"),
    folder: svgIco("<path d='M3.5 7a2 2 0 012-2h4l2 2.2h7a2 2 0 012 2V18a2 2 0 01-2 2h-13a2 2 0 01-2-2z'/>"),
    check: svgIco("<circle cx='12' cy='12' r='8.6'/><path d='M8.4 12.4l2.5 2.5 4.7-5.2'/>"),
    clock: svgIco("<circle cx='12' cy='12' r='8.6'/><path d='M12 7.2V12l3.4 2'/>"),
    plane: svgIco("<path d='M20.5 3.5L10.8 13.2'/><path d='M20.5 3.5L13.8 20.5l-3-7.3-7.3-3z'/>"),
    eye: svgIco("<path d='M2.8 12S6 5.9 12 5.9 21.2 12 21.2 12 18 18.1 12 18.1 2.8 12 2.8 12z'/><circle cx='12' cy='12' r='3'/>"),
    home: svgIco("<path d='M4 11l8-7 8 7'/><path d='M6.2 9.4V20h11.6V9.4'/>"),
    cart: svgIco("<path d='M3 4h2.2l2.3 11h10.6l1.9-7H7'/><circle cx='10' cy='20' r='1.4'/><circle cx='17.5' cy='20' r='1.4'/>"),
    bag: svgIco("<path d='M5.8 8h12.4l-1.1 12H6.9z'/><path d='M9 10V6.5a3 3 0 016 0V10'/>"),
    trend: svgIco("<path d='M4 4v15.5h16'/><path d='M7.5 14.5l3.6-4.6 3 2.6 4.4-5.6'/><path d='M14.8 6.7h3.9v3.9'/>"),
    plus: svgIco("<circle cx='12' cy='12' r='8.6'/><path d='M12 8.2v7.6M8.2 12h7.6'/>"),
    layers: svgIco("<path d='M12 3.5l9 4.7-9 4.7-9-4.7z'/><path d='M3.6 13.2L12 17.6l8.4-4.4'/>"),
    book: svgIco("<path d='M12 6.5C10 4.8 6.8 4.3 4 4.8v13c2.8-.5 6 .1 8 1.7 2-1.6 5.2-2.2 8-1.7v-13c-2.8-.5-6 0-8 1.7z'/><path d='M12 6.5v13'/>"),
    calendar: svgIco("<rect x='4' y='5.5' width='16' height='15' rx='2'/><path d='M4 10h16M8.5 3.5v4M15.5 3.5v4'/>"),
    refresh: svgIco("<path d='M19.5 4.5v4h-4'/><path d='M19.7 8.5A8 8 0 104.5 13'/>")
  };
  function icoStatSpan(k) { return "<span class='d-stat-ico'>" + (ICO_STAT[k] || ICO_STAT.globe) + "</span>"; }
  // ============================================================ editores del sitio
  function htmlInvitaciones() {
    if (!invitacionesPend.length) return "";
    return "<div class='p-bloque d-anim'><h3>Te invitaron a editar un sitio</h3>" +
      invitacionesPend.map(function (iv) {
        var nom = (iv.sitios && iv.sitios.nombre) || "Un sitio";
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(nom) + "</span>" +
          "<div class='detalle'>Si aceptás, vas a poder construir y gestionar esta tienda desde tu panel, con tu propia cuenta.</div></div>" +
          "<button class='btn btn-primario btn-chico' data-inv-aceptar='" + iv.id + "'>Aceptar</button>" +
          "<button class='btn btn-fantasma btn-chico' data-inv-rechazar='" + iv.id + "'>Rechazar</button></div>";
      }).join("") + "</div>";
  }
  function cablearInvitaciones(cont) {
    cont.querySelectorAll("[data-inv-aceptar]").forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        await TW.sb.from("sitio_editores").update({ estado: "activo" }).eq("id", b.getAttribute("data-inv-aceptar"));
        location.reload();
      };
    });
    cont.querySelectorAll("[data-inv-rechazar]").forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        await TW.sb.from("sitio_editores").delete().eq("id", b.getAttribute("data-inv-rechazar"));
        location.reload();
      };
    });
  }

  async function vistaEditores(cont) {
    cont.innerHTML = "<h2>Editores de tu sitio</h2>" +
      "<p class='bajada'>Un editor trabaja tu tienda desde su propio panel, con su propia cuenta: puede cargar productos, servicios, cursos, documentos y artículos, armar la apariencia, gestionar turnos, aprobar comprobantes y ver las estadísticas. No puede cambiar tu plan, la dirección de tu sitio, ni invitar o quitar editores.</p>" +
      "<div class='p-bloque'><h3>Invitar a un editor</h3>" +
      "<p class='p-ayuda'>Escribí el email de su cuenta de Emprendika y la invitación le llega a su panel: entra cuando la acepta. Si todavía no tiene cuenta, pedile que se registre primero.</p>" +
      "<div class='c-dir-fila'><input type='email' id='ed-email' placeholder='email@ejemplo.com' autocomplete='off'>" +
      "<button class='btn btn-primario' type='button' id='ed-invitar'>Invitar</button></div>" +
      "<p class='p-error' id='ed-msg'></p><p class='p-ok' id='ed-ok'></p></div>" +
      "<div id='ed-lista'><p class='p-vacio'>Cargando…</p></div>";
    var msg = $("#ed-msg"), ok = $("#ed-ok");
    $("#ed-invitar").onclick = async function () {
      var em = $("#ed-email").value.trim();
      msg.textContent = ""; ok.textContent = "";
      if (!em) { msg.textContent = "Escribí un email."; return; }
      var b = this; b.disabled = true;
      var r = await TW.sb.rpc("invitar_editor", { p_email: em });
      b.disabled = false;
      if (r.error) { msg.textContent = "No se pudo enviar la invitación."; return; }
      if (r.data && r.data.ok) { ok.textContent = "Invitación enviada: le llega a su panel."; $("#ed-email").value = ""; pintarListaEditores(); }
      else msg.textContent = (r.data && r.data.error) || "No se pudo enviar la invitación.";
    };
    pintarListaEditores();
    async function pintarListaEditores() {
      var lista = $("#ed-lista"); if (!lista) return;
      var r = await TW.sb.from("sitio_editores").select("*").eq("sitio_id", sitio.id).order("creado");
      var eds = r.data || [];
      if (!eds.length) { lista.innerHTML = "<p class='p-vacio'>Todavía no invitaste a ningún editor.</p>"; return; }
      var ids = eds.map(function (e) { return e.usuario_id; });
      var rp = await TW.sb.from("perfiles").select("id, nombre").in("id", ids);
      var nombres = {}; (rp.data || []).forEach(function (p) { nombres[p.id] = p.nombre; });
      lista.innerHTML = eds.map(function (e) {
        var nom = nombres[e.usuario_id] || e.email;
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(nom) + "</span>" +
          "<div class='detalle'>" + esc(e.email) + (e.estado === "activo" ? " · Editor activo" : " · Invitación pendiente") + "</div></div>" +
          "<button class='btn btn-fantasma btn-chico' data-ed-quitar='" + e.id + "'>" + (e.estado === "activo" ? "Quitar acceso" : "Cancelar invitación") + "</button></div>";
      }).join("");
      lista.querySelectorAll("[data-ed-quitar]").forEach(function (b) {
        b.onclick = async function () {
          if (!(await TW.confirmar({ titulo: "Quitar editor", texto: "¿Seguro? Esa persona deja de poder editar tu sitio.", botonOk: "Quitar acceso", peligro: true }))) return;
          await TW.sb.from("sitio_editores").delete().eq("id", b.getAttribute("data-ed-quitar"));
          pintarListaEditores();
        };
      });
    }
  }

  async function vistaInicio(cont) {
    if (!sitio) {
      var nComp = await TW.sb.from("comprobantes").select("id", { count: "exact", head: true }).eq("alumno_id", user.id);
      var nPend = await TW.sb.from("comprobantes").select("id", { count: "exact", head: true }).eq("alumno_id", user.id).eq("estado", "pendiente").or("origen.not.in.(mercadopago,paypal),and(origen.eq.paypal,pp_estado.not.is.null,pp_estado.not.eq.created),and(origen.eq.mercadopago,mp_estado.not.is.null)");
      var nDoc = await TW.sb.from("accesos_documentos").select("id", { count: "exact", head: true }).eq("alumno_id", user.id).eq("estado", "activa");
      var nProd = await TW.sb.from("accesos_productos").select("id", { count: "exact", head: true }).eq("alumno_id", user.id).eq("estado", "activa");
      var nCur = await TW.sb.from("suscripciones").select("id", { count: "exact", head: true }).eq("alumno_id", user.id).eq("estado", "activa");
      var esComprador = (nComp.count || 0) + (nDoc.count || 0) + (nProd.count || 0) + (nCur.count || 0) > 0;
      if (esComprador) {
        var nAprob = await TW.sb.from("comprobantes").select("id", { count: "exact", head: true }).eq("alumno_id", user.id).eq("estado", "aprobado");
        var rNotif = await TW.sb.from("notificaciones").select("*").eq("usuario_id", user.id).order("creado", { ascending: false }).limit(4);
        var nombre1 = ((miPerfil && miPerfil.nombre) || "").trim().split(" ")[0];
        var recientes = (rNotif.data || []).map(function (n) {
          return "<div class='p-fila-lista'><span class='nt-punto " + ntClase(n.tipo) + "'></span>" +
            "<div class='crece'><span class='titulo'>" + esc(n.titulo) + "</span>" +
            "<div class='detalle'>" + esc(n.texto) + " · " +
            new Date(n.creado).toLocaleDateString("es-AR", { day: "numeric", month: "short" }) + "</div></div></div>";
        }).join("");
        cont.innerHTML = "<div class='d-bienvenida d-anim'>" +
          "<h2>" + (nombre1 ? "Hola, " + esc(nombre1) : "Bienvenido a tu panel") + "</h2>" +
          "<p class='bajada'>Tu actividad en las tiendas de la plataforma, de un vistazo: solicitudes, accesos y tu biblioteca.</p>" +
          "<div class='p-acciones'><button class='btn btn-primario' id='d-compras'>Mis compras</button>" +
          "<button class='btn btn-fantasma' id='d-aprender'>Mis cursos</button>" +
          "<button class='btn btn-fantasma' id='d-perfil'>Mi perfil</button></div></div>" +
          "<div class='d-stats'>" +
          "<button type='button' class='d-stat d-anim' style='--i:1' data-ir='compras'>" + icoStatSpan('clock') + "<span class='d-stat-num'>" + (nPend.count || 0) + "</span><span class='d-stat-et'>En espera</span></button>" +
          "<button type='button' class='d-stat d-anim' style='--i:2' data-ir='compras'>" + icoStatSpan('check') + "<span class='d-stat-num'>" + (nAprob.count || 0) + "</span><span class='d-stat-et'>Aprobadas</span></button>" +
          "<button type='button' class='d-stat d-anim' style='--i:3' data-ir='compras'>" + icoStatSpan('book') + "<span class='d-stat-num'>" + (nDoc.count || 0) + "</span><span class='d-stat-et'>Libros en tu biblioteca</span></button>" +
          "<button type='button' class='d-stat d-anim' style='--i:4' data-ir='aprendizaje'>" + icoStatSpan('monitor') + "<span class='d-stat-num'>" + (nCur.count || 0) + "</span><span class='d-stat-et'>Cursos activos</span></button>" +
          "</div>" +
          "<div class='p-bloque d-anim' style='--i:2'><h3>Actividad reciente</h3>" +
          (recientes || "<p class='p-vacio'>Todavía no tenés actividad: cuando una tienda apruebe una compra tuya o te dé un acceso, el aviso aparece acá.</p>") +
          "<div class='p-acciones'><button class='btn btn-fantasma btn-chico' id='d-notif'>Ver todas las notificaciones</button></div></div>" +
          "<div class='p-bloque d-anim' style='--i:3'><h3>¿También vendés?</h3>" +
          "<p class='bajada'>Si además de comprar querés tu propia tienda, podés crear tu sitio en Emprendika.</p>" +
          "<div class='p-acciones'><button class='btn btn-fantasma' id='d-crear'>Crear mi sitio</button></div></div>";
        cont.querySelectorAll("[data-ir]").forEach(function (b) {
          b.addEventListener("click", function () { b.blur(); irA(b.getAttribute("data-ir")); });
        });
        $("#d-compras").addEventListener("click", function () { irA("compras"); });
        $("#d-aprender").addEventListener("click", function () { irA("aprendizaje"); });
        $("#d-perfil").addEventListener("click", function () { irA("perfil"); });
        $("#d-notif").addEventListener("click", function () { irA("notificaciones"); });
        $("#d-crear").addEventListener("click", function () { irA("sitio"); });
        return;
      }
      cont.innerHTML = "<div class='d-bienvenida d-anim'>" +
        "<h2>Bienvenido a tu panel</h2>" +
        "<p class='bajada'>Todavía no creaste tu sitio. Cuando lo crees, este panel se convierte en tu tablero: contenido, alumnos y actividad en un solo lugar.</p>" +
        "<div class='p-acciones'><button class='btn btn-primario' id='d-crear'>Crear mi sitio</button>" +
        "<button class='btn btn-fantasma' id='d-aprender'>Ver mi aprendizaje</button></div></div>";
      $("#d-crear").addEventListener("click", function () { irA("sitio"); });
      $("#d-aprender").addEventListener("click", function () { irA("aprendizaje"); });
      return;
    }
    var urlSitio = "/" + sitio.slug;
    var urlAbs = new URL(urlSitio, location.href).href;
    var stats = [
      ["productos", "Productos"], ["servicios", "Servicios"], ["cursos", "Cursos"], ["articulos", "Artículos"],
      ["documentos", "Documentos"], ["alumnos", "Alumnos"]
    ];
    cont.innerHTML =
      "<div class='d-cab d-anim' style='--i:0'><div>" +
      "<h2>" + esc(sitio.nombre) + "</h2>" +
      "<p class='bajada'>Plan " + TW.planDe(sitio).nombre + " · Así va tu sitio hoy.</p></div>" +
      (sitio.avatar_url || sitio.logo_url ? "<img class='d-cab-img' src='" + esc(sitio.avatar_url || sitio.logo_url) + "' alt=''>" : "") +
      "</div>" +
      "<div id='d-hoy'></div>" +
      "<div class='d-stats d-stats--fina'>" + stats.map(function (s, i) {
        var P_ICO_D = { productos: "box", servicios: "calendar", cursos: "monitor", articulos: "doc", documentos: "folder", alumnos: "user" };
        return "<button type='button' class='d-stat d-anim' style='--i:" + (i + 1) + "' data-ir='" + (s[0] === "suscripciones" ? "alumnos" : s[0] === "miembros" ? "alumnos" : s[0]) + "'>" + icoStatSpan(P_ICO_D[s[0]] || "globe") + "<span class='d-stat-num' id='d-n-" + s[0] + "'>…</span><span class='d-stat-et'>" + s[1] + "</span></button>";
      }).join("") + "</div>" +
      "<div class='d-cols'>" +
      "<div class='p-bloque d-anim' style='--i:7'><h3>Tu sitio</h3>" +
      "<p class='d-url'>" + esc(urlAbs) + "</p>" +
      "<div class='p-acciones'><a class='btn btn-primario' href='" + urlSitio + "' target='_blank' rel='noopener'>Abrir mi sitio</a>" +
      "<button class='btn btn-fantasma' id='d-copiar'>Copiar dirección</button>" +
      "<button class='btn btn-fantasma' id='d-editar'>Editar sitio</button></div>" +
      "<h3 class='d-sub'>Acciones rápidas</h3>" +
      "<div class='d-rapidas'>" +
      "<button class='btn btn-fantasma' data-ir='productos'>Nuevo producto</button>" +
      "<button class='btn btn-fantasma' data-ir='articulos'>Nuevo artículo</button>" +
      "<button class='btn btn-fantasma' data-ir='cursos'>Nuevo curso</button>" +
      "<button class='btn btn-fantasma' data-ir='feed'>Publicar una novedad</button>" +
      "<button class='btn btn-fantasma' data-ir='estadisticas'>Ver estadísticas</button>" +
      "</div></div>" +
      "<div id='d-plan'></div>" +
      "</div>";
    cont.querySelectorAll("[data-ir]").forEach(function (b) {
      b.addEventListener("click", function () { b.blur(); irA(b.getAttribute("data-ir")); });
    });
    $("#d-editar").addEventListener("click", function () { irA("sitio"); });
    $("#d-copiar").addEventListener("click", async function () {
      try { await navigator.clipboard.writeText(urlAbs); $("#d-copiar").textContent = "Copiado"; }
      catch (e) { $("#d-copiar").textContent = "No se pudo copiar"; }
    });
    pintarTarjetaPlan();
    var promesas = {
      productos: contar("productos", function (q) { return q.in("tipo", ["fisico", "digital"]); }),
      servicios: contar("productos", function (q) { return q.eq("tipo", "servicio"); }),
      cursos: contar("cursos"), articulos: contar("articulos"),
      documentos: contar("documentos"), alumnos: contar("miembros")
    };
    Object.keys(promesas).forEach(function (k) {
      promesas[k].then(function (n) { animarNumero(document.getElementById("d-n-" + k), n); });
    });
    // Fila «Hoy»: lo que espera accion del dueno, con los mismos
    // conteos que usan los badges del menu. El historial completo
    // vive en Notificaciones, su unica casa.
    var hoy = document.getElementById("d-hoy");
    if (hoy) {
      var hHoy = new Date();
      var isoHoy2 = hHoy.getFullYear() + "-" + String(hHoy.getMonth() + 1).padStart(2, "0") + "-" + String(hHoy.getDate()).padStart(2, "0");
      var rPend = await TW.sb.from("comprobantes").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("estado", "pendiente").or("origen.not.in.(mercadopago,paypal),and(origen.eq.paypal,pp_estado.not.is.null,pp_estado.not.eq.created),and(origen.eq.mercadopago,mp_estado.not.is.null)");
      var rTur = await TW.sb.from("turnos").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("estado", "pendiente").gte("fecha", isoHoy2);
      var rMen = await TW.sb.from("mensajes").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("leido", false);
      var itemsHoy = [
        { n: rPend.count || 0, et: "comprobante(s) por revisar", ir: "pagos" },
        { n: rTur.count || 0, et: "turno(s) por confirmar", ir: "turnos" },
        { n: rMen.count || 0, et: "mensaje(s) sin leer", ir: "mensajes" }
      ].filter(function (x) { return x.n > 0; });
      if (itemsHoy.length) {
        hoy.innerHTML = "<div class='d-hoy'>" + itemsHoy.map(function (x) {
          return "<button type='button' class='d-hoy-btn' data-hoy='" + x.ir + "'><span class='d-hoy-num'>" + x.n + "</span> " + x.et + "</button>";
        }).join("") + "</div>";
        hoy.querySelectorAll("[data-hoy]").forEach(function (b) {
          b.addEventListener("click", function () { irA(b.getAttribute("data-hoy")); });
        });
      } else {
        hoy.innerHTML = "<p class='d-hoy-ok'>Hoy estás al día: no tenés comprobantes, turnos ni mensajes pendientes.</p>";
      }
    }
  }

  // Guardar desde la barra superior: visible solo en «Mi sitio» y
  // envia el mismo formulario que el boton del final de la pagina.
  var ultimaTabSitio = "identidad";
  var btnGuardarNav = document.getElementById("p-guardar-sitio");
  if (btnGuardarNav) btnGuardarNav.addEventListener("click", function () {
    var fSitio = document.querySelector("#f-sitio");
    if (fSitio) fSitio.requestSubmit();
  });
  function avisarGuardadoNav(ok) {
    if (ok) document.querySelectorAll(".p-sucio").forEach(function (b) { b.classList.remove("p-sucio"); });
    if (!btnGuardarNav) return;
    btnGuardarNav.textContent = ok ? "¡Guardado!" : "Error — revisá el formulario";
    setTimeout(function () { btnGuardarNav.textContent = "Guardar cambios"; }, 3000);
  }

  function planDelSitio() {
    return sitio && TW.PLANES && TW.PLANES[sitio.plan] ? sitio.plan : "premium";
  }
  var TABS_PLAN = ["productos", "servicios", "cursos", "articulos", "documentos", "promociones", "feed"];
  function aplicarCandadosPlan() {
    var cfgP = TW.cfgPlan ? TW.cfgPlan(planDelSitio()) : null;
    TABS_PLAN.forEach(function (t) {
      var b = document.querySelector("#p-tabs [data-tab='" + t + "']");
      if (!b) return;
      var bloqueado = !!cfgP && !(cfgP.modulos && cfgP.modulos[t]);
      var pill = b.querySelector(".p-pill-plan");
      if (bloqueado && !pill) {
        pill = document.createElement("span");
        pill.className = "p-pill-plan";
        pill.textContent = "No incluido";
        b.appendChild(pill);
      }
      if (!bloqueado && pill) pill.remove();
    });
  }
  if (TW.cargarPlanes) TW.cargarPlanes().then(function () { aplicarCandadosPlan(); });
  function vistaPlanBloqueado(cont, tab) {
    var nombres = { productos: "Productos", servicios: "Servicios", articulos: "Artículos", cursos: "Cursos", documentos: "Documentos", promociones: "Promociones", feed: "Feed de novedades" };
    cont.innerHTML = "<h2>" + (nombres[tab] || "Este módulo") + "</h2>" +
      "<div class='p-bloque'><h3>Este módulo no está incluido en tu plan</h3>" +
      "<p class='bajada'>Tu sitio está en el plan " + esc(((TW.PLANES[planDelSitio()] || {}).nombre || planDelSitio())) + ": incluye la landing completa, todas las plantillas y la tienda de WhatsApp. Este módulo se activa subiendo de plan.</p>" +
      "<p class='bajada'>Si tenés un código de la plataforma, canjealo en tu Inicio y el plan se actualiza solo.</p>" +
      "<div class='p-acciones'><button class='btn btn-primario' id='pb-inicio'>Ir a mi Inicio</button></div></div>";
    $("#pb-inicio").addEventListener("click", function () { irA("inicio"); });
  }
  function pintarTarjetaPlan() {
    var cajaP = document.getElementById("d-plan");
    if (!cajaP || !sitio) return;
    var plan = TW.planDe(sitio);
    var pausado = TW.sitioPausado(sitio);
    var venceTxt = sitio.plan_vence
      ? (pausado ? "Venció el " : "Vence el ") + new Date(sitio.plan_vence).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" })
      : "Sin vencimiento";
    cajaP.innerHTML = "<div class='p-bloque d-anim' style='--i:8'><h3>Mi plan</h3>" +
      "<p class='bajada'>Plan <strong>" + esc(plan.nombre) + "</strong> · " + venceTxt + ".</p>" +
      (pausado ? "<p class='bajada'><strong>Tu sitio está en pausa</strong> porque el plan venció. Canjeá un código o escribinos para renovarlo.</p>" : "") +
      (function () {
        var cp = TW.cfgPlan ? TW.cfgPlan(planDelSitio()) : null;
        if (!cp) return "";
        var faltan = [];
        var etMod = { productos: "los productos", servicios: "los servicios", articulos: "los artículos", cursos: "los cursos", documentos: "los documentos", promociones: "las promociones", feed: "el feed de novedades" };
        TABS_PLAN.forEach(function (t) { if (cp.modulos && !cp.modulos[t]) faltan.push(etMod[t]); });
        if (!cp.digitales) faltan.push("los productos digitales");
        return faltan.length ? "<p class='bajada'>Tu plan no incluye " + faltan.join(", ") + ": se activan subiendo de plan o canjeando un código.</p>" : "";
      })() +
      "<label>¿Tenés un código? <input type='text' id='d-codigo' placeholder='Ej.: PRUEBA14' autocomplete='off'></label>" +
      "<div class='p-acciones'><button class='btn btn-primario' id='d-canjear'>Canjear código</button><button class='btn' id='d-renovar' type='button'>Renovar o cambiar de plan</button></div>" +
      "<p class='bajada' id='d-canje-msg'></p></div>";
    $("#d-canjear").addEventListener("click", async function () {
      var cod = ($("#d-codigo").value || "").trim();
      var msg = $("#d-canje-msg");
      if (!cod) { msg.textContent = "Escribí el código primero."; return; }
      msg.textContent = "Canjeando…";
      var r = await TW.sb.rpc("canjear_codigo", { p_codigo: cod });
      if (r.error) { msg.textContent = "No se pudo canjear: " + r.error.message; return; }
      var d = r.data || {};
      if (!d.ok) { msg.textContent = d.error || "El código no se pudo canjear."; return; }
      await refrescar();
      var msg2 = $("#d-canje-msg");
      if (msg2) msg2.textContent = "¡Listo! Tu plan ahora es " + ((TW.PLANES[d.plan] || {}).nombre || d.plan) + ".";
    });
    var btnRen = $("#d-renovar");
    if (btnRen) btnRen.addEventListener("click", function () { forzarContratar = true; irA("sitio"); });
  }

  function pintarTab(tab) {
    if (btnGuardarNav) btnGuardarNav.hidden = tab !== "sitio";
    var barraVolver = document.getElementById("p-volver");
    if (barraVolver) {
      barraVolver.hidden = tab === "inicio";
      var etiquetaTab = document.querySelector("#p-tabs [data-tab='" + tab + "'] span");
      var titVolver = document.getElementById("p-volver-titulo");
      if (titVolver) titVolver.textContent = etiquetaTab ? etiquetaTab.textContent : (tab === "analiticas" ? "Analíticas avanzadas" : "");
      document.getElementById("p-volver-btn").onclick = function () { irA("inicio"); };
    }
    var cont = $("#p-contenido");
    cont.innerHTML = "";
    cont.classList.remove("entra");
    void cont.offsetWidth;
    cont.classList.add("entra");
    if (tab === "inicio") {
      var pIni = vistaInicio(cont);
      if (invitacionesPend.length) {
        Promise.resolve(pIni).then(function () {
          cont.insertAdjacentHTML("afterbegin", htmlInvitaciones());
          cablearInvitaciones(cont);
        });
      }
      return pIni;
    }
    if (tab === "sitio") {
      var rSitio = vistaSitio(cont);
      if (sitio && !soyDueno) {
        var bSlug = cont.querySelector("#c-slug-revisar");
        if (bSlug) bSlug.hidden = true;
        cont.querySelectorAll("[data-slug-lapiz]").forEach(function (x) { if (x.getAttribute("data-slug-info") === "sitio") x.hidden = true; });
      }
      return rSitio;
    }
    if (tab === "aprendizaje") return vistaAprendizaje(cont);
    if (tab === "compras") return vistaCompras(cont);
    if (tab === "notificaciones") return vistaNotificaciones(cont);
    if (tab === "perfil") return vistaPerfil(cont);
    if (tab === "afiliaciones") return vistaAfiliaciones(cont);
    if (!sitio) {
      cont.innerHTML = "<h2>Primero creá tu sitio</h2><p class='bajada'>Los módulos se activan cuando tu sitio existe. Andá a la pestaña Mi sitio.</p>";
      return;
    }
    if (TABS_PLAN.indexOf(tab) !== -1 && TW.cfgPlan && !(TW.cfgPlan(planDelSitio()).modulos || {})[tab]) return vistaPlanBloqueado(cont, tab);
    if (tab === "editores") {
      if (!soyDueno) { cont.innerHTML = "<h2>Editores</h2><p class='bajada'>Solo el dueño del sitio gestiona a sus editores.</p>"; return; }
      return vistaEditores(cont);
    }
    if (tab === "productos") return crud(cont, CFG.productos);
    if (tab === "servicios") return vistaServicios(cont);
    if (tab === "turnos") return vistaTurnos(cont);
    if (tab === "articulos") return crud(cont, CFG.articulos);
    if (tab === "promociones") return crud(cont, CFG.promociones);
    if (tab === "documentos") return crud(cont, CFG.documentos);
    if (tab === "cursos") return vistaCursos(cont);
    if (tab === "feed") return vistaFeed(cont);
    if (tab === "alumnos") return vistaAlumnos(cont);
    if (tab === "pagos") return vistaComprobantes(cont);
    if (tab === "mensajes") return vistaMensajes(cont);
    if (tab === "qr") return vistaQR(cont);
    if (tab === "estadisticas") return vistaEstadisticas(cont);
    if (tab === "analiticas") return vistaAnaliticas(cont);
    if (tab === "afiliados") return vistaAfiliados(cont);
  }


  // ============================================================ estadisticas
  function graficoBarras(serie) {
    if (!serie || !serie.length) return "<p class='p-vacio'>Sin datos todavía.</p>";
    var max = 1;
    serie.forEach(function (d) { if (d.visitas > max) max = d.visitas; });
    var W = 640, H = 150, BASE = 122, bw = W / serie.length;
    var paso = Math.max(1, Math.ceil(serie.length / 8));
    var partes = serie.map(function (d, i) {
      var alto = Math.max(d.visitas > 0 ? 3 : 0, Math.round((d.visitas / max) * 94));
      var x = Math.round(i * bw + bw * 0.18), ancho = Math.max(2, Math.round(bw * 0.64));
      var f = String(d.dia).slice(8, 10) + "/" + String(d.dia).slice(5, 7);
      return "<rect x='" + x + "' y='" + (BASE - alto) + "' width='" + ancho + "' height='" + alto + "' rx='2' class='g-barra'><title>" + f + ": " + d.visitas + " visitas</title></rect>" +
        (i % paso === 0 ? "<text x='" + (x + ancho / 2) + "' y='" + (BASE + 15) + "' class='g-eje' text-anchor='middle'>" + f + "</text>" : "");
    }).join("");
    return "<svg viewBox='0 0 " + W + " " + H + "' class='g-svg' role='img' aria-label='Visitas por día'>" + partes + "</svg>";
  }

  async function vistaEstadisticas(cont) {
    var diasSel = 30;
    cont.innerHTML = "<h2>Estadísticas</h2>" +
      "<div class='p-subnav'><button type='button' class='activa' data-ss='estadisticas'>Resumen</button><button type='button' data-ss='analiticas'>Detalle por ítem</button></div>" +
      "<p class='bajada'>Se cuenta una visita por persona y por página en cada sesión, sin guardar datos del visitante. Las ventas son los comprobantes aprobados y los ingresos se estiman al precio actual de cada ítem.</p>" +
      "<div class='p-acciones e-periodos'>" +
      [7, 30, 90].map(function (n) { return "<button type='button' class='btn " + (n === 30 ? "btn-primario" : "btn-fantasma") + "' data-dias='" + n + "'>Últimos " + n + " días</button>"; }).join("") +
      "</div><div id='e-cuerpo'><p class='p-vacio'>Cargando…</p></div>";
    cont.querySelectorAll("[data-dias]").forEach(function (b) {
      b.addEventListener("click", function () {
        diasSel = Number(b.dataset.dias);
        cont.querySelectorAll("[data-dias]").forEach(function (x) {
          x.className = "btn " + (Number(x.dataset.dias) === diasSel ? "btn-primario" : "btn-fantasma");
        });
        cargarStats();
      });
    });
    cont.querySelectorAll("[data-ss]").forEach(function (b) {
      b.addEventListener("click", function () { if (b.dataset.ss !== "estadisticas") irA(b.dataset.ss); });
    });
    async function cargarStats() {
      var cuerpo = document.getElementById("e-cuerpo");
      if (!cuerpo) return;
      cuerpo.innerHTML = "<p class='p-vacio'>Cargando…</p>";
      var r = await TW.sb.rpc("estadisticas_sitio", { p_dias: diasSel, p_sitio: sitio.id });
      if (r.error || !r.data) { cuerpo.innerHTML = "<p class='p-error'>No se pudieron cargar las estadísticas.</p>"; return; }
      var d = r.data;
      var pt = d.por_tipo || {};
      var secciones = [["visita", "Landing"], ["producto", "Productos y servicios"], ["curso", "Cursos"], ["documento", "Documentos"], ["articulo", "Artículos"]];
      var maxSec = 1;
      secciones.forEach(function (s2) { if ((pt[s2[0]] || 0) > maxSec) maxSec = pt[s2[0]] || 0; });
      var tipoNom = { producto: "Producto", curso: "Curso", documento: "Documento", articulo: "Artículo" };
      function filaTop(t, detalle) {
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(t.nombre) + "</span>" +
          "<div class='detalle'>" + (tipoNom[t.tipo] || t.tipo) + " · " + detalle + "</div></div></div>";
      }
      cuerpo.innerHTML =
        "<div class='d-stats'>" +
        "<div class='d-stat'>" + icoStatSpan('eye') + "<span class='d-stat-num'>" + d.visitas_total + "</span><span class='d-stat-et'>Visitas totales</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('home') + "<span class='d-stat-num'>" + d.visitas_landing + "</span><span class='d-stat-et'>A la landing</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('cart') + "<span class='d-stat-num'>" + d.ventas_cantidad + "</span><span class='d-stat-et'>Ventas</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('trend') + "<span class='d-stat-num'>" + esc(TW.precio(d.ingresos) || "$ 0") + "</span><span class='d-stat-et'>Ingresos estimados</span></div>" +
        "</div>" +
        (d.ventas_pendientes > 0 ? "<p class='bajada'>Tenés <strong>" + d.ventas_pendientes + "</strong> comprobante(s) esperando revisión en Ventas y comprobantes.</p>" : "") +
        "<div class='p-bloque'><h3>Visitas por día</h3>" + graficoBarras(d.serie) + "</div>" +
        "<div class='p-bloque'><h3>Visitas por sección</h3>" +
        secciones.map(function (s2) {
          var n = pt[s2[0]] || 0;
          return "<div class='e-sec'><span class='e-sec-nom'>" + s2[1] + "</span><span class='e-sec-barra'><span style='width:" + Math.round((n / maxSec) * 100) + "%'></span></span><span class='e-sec-num'>" + n + "</span></div>";
        }).join("") + "</div>" +
        "<div class='d-cols'>" +
        "<div class='p-bloque'><h3>Lo más visitado</h3>" +
        ((d.top_visitados || []).length ? d.top_visitados.map(function (t) { return filaTop(t, t.visitas + " visitas"); }).join("") : "<p class='p-vacio'>Todavía no hay visitas a ítems en este período.</p>") +
        "</div>" +
        "<div class='p-bloque'><h3>Lo más vendido</h3>" +
        ((d.top_vendidos || []).length ? d.top_vendidos.map(function (t) { return filaTop(t, t.cantidad + " venta(s) · " + (TW.precio(t.ingresos) || "$ 0")); }).join("") : "<p class='p-vacio'>Todavía no hay ventas en este período.</p>") +
        "</div></div>" +
        "";
    }
    cargarStats();
  }

  // ============================================================ analiticas avanzadas
  async function vistaAnaliticas(cont) {
    var diasSel = 30, filtro = "todos", orden = "visitas", datos = null;
    var TIPOS = [["todos", "Todos"], ["producto", "Productos"], ["servicio", "Servicios"], ["curso", "Cursos"], ["documento", "Documentos"], ["articulo", "Artículos"]];
    var tipoNom = { producto: "Producto", servicio: "Servicio", curso: "Curso", documento: "Documento", articulo: "Artículo" };
    cont.innerHTML = "<h2>Analíticas avanzadas</h2>" +
      "<div class='p-subnav'><button type='button' data-ss='estadisticas'>Resumen</button><button type='button' class='activa' data-ss='analiticas'>Detalle por ítem</button></div>" +
      "<p class='bajada'>El detalle por ítem de tu tienda. Las visitas cuentan una por persona y página en cada sesión; las ventas son comprobantes aprobados y los ingresos usan el monto registrado en cada venta. La conversión es ventas ÷ visitas a la ficha.</p>" +
      "<div class='p-acciones e-periodos'>" +
      [7, 30, 90].map(function (n) { return "<button type='button' class='btn " + (n === 30 ? "btn-primario" : "btn-fantasma") + "' data-dias='" + n + "'>Últimos " + n + " días</button>"; }).join("") +
      "</div>" +
      "<div class='an-chips'>" + TIPOS.map(function (t) { return "<button type='button' class='an-chip" + (t[0] === "todos" ? " activa" : "") + "' data-filtro='" + t[0] + "'>" + t[1] + "</button>"; }).join("") + "</div>" +
      "<div id='an-cuerpo'><p class='p-vacio'>Cargando…</p></div>";
    cont.querySelectorAll("[data-dias]").forEach(function (b) {
      b.addEventListener("click", function () {
        diasSel = Number(b.dataset.dias);
        cont.querySelectorAll("[data-dias]").forEach(function (x) { x.className = "btn " + (Number(x.dataset.dias) === diasSel ? "btn-primario" : "btn-fantasma"); });
        cargarAn();
      });
    });
    cont.querySelectorAll("[data-ss]").forEach(function (b) {
      b.addEventListener("click", function () { if (b.dataset.ss !== "analiticas") irA(b.dataset.ss); });
    });
    cont.querySelectorAll("[data-filtro]").forEach(function (b) {
      b.addEventListener("click", function () {
        filtro = b.dataset.filtro;
        cont.querySelectorAll("[data-filtro]").forEach(function (x) { x.classList.toggle("activa", x === b); });
        pintarAn();
      });
    });
    function conv(it) { return it.visitas > 0 && it.tipo !== "articulo" ? (it.ventas / it.visitas) * 100 : null; }
    function precioAn(n) { return n > 0 ? (TW.precio(n) || "$ 0") : "$ 0"; }
    function itemsFiltrados() {
      var lista = (datos.items || []).filter(function (it) { return filtro === "todos" || it.tipo === filtro; });
      lista.sort(function (a, b) {
        if (orden === "nombre") return String(a.nombre).localeCompare(String(b.nombre));
        if (orden === "conversion") return (conv(b) || -1) - (conv(a) || -1);
        return (b[orden] || 0) - (a[orden] || 0) || (b.visitas || 0) - (a.visitas || 0);
      });
      return lista;
    }
    function pintarAn() {
      var cuerpo = document.getElementById("an-cuerpo");
      if (!cuerpo || !datos) return;
      var lista = itemsFiltrados();
      var ticket = datos.ventas > 0 ? Math.round(datos.ingresos / datos.ventas) : 0;
      var topV = (datos.items || []).slice().sort(function (a, b) { return b.visitas - a.visitas; }).filter(function (it) { return it.visitas > 0; }).slice(0, 5);
      var topI = (datos.items || []).slice().sort(function (a, b) { return b.ingresos - a.ingresos; }).filter(function (it) { return it.ingresos > 0; }).slice(0, 5);
      var maxV = topV.length ? topV[0].visitas : 1;
      var maxI = topI.length ? topI[0].ingresos : 1;
      function filaTop(it, valor, max, txt) {
        return "<div class='an-top'><span class='an-top-nom'>" + esc(it.nombre) + "</span><span class='an-top-barra'><span style='width:" + Math.max(4, Math.round((valor / max) * 100)) + "%'></span></span><span class='an-top-num'>" + txt + "</span></div>";
      }
      function th(clave, txt) {
        return "<th class='an-ord" + (orden === clave ? " activa" : "") + "' data-orden='" + clave + "'>" + txt + (orden === clave ? " ↓" : "") + "</th>";
      }
      cuerpo.innerHTML =
        "<div class='d-stats'>" +
        "<div class='d-stat'>" + icoStatSpan('home') + "<span class='d-stat-num'>" + datos.visitas_landing + "</span><span class='d-stat-et'>Visitas a la landing</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('eye') + "<span class='d-stat-num'>" + datos.visitas_fichas + "</span><span class='d-stat-et'>Visitas a fichas</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('cart') + "<span class='d-stat-num'>" + datos.ventas + "</span><span class='d-stat-et'>Ventas</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('trend') + "<span class='d-stat-num'>" + esc(precioAn(datos.ingresos)) + "</span><span class='d-stat-et'>Ingresos</span></div>" +
        "<div class='d-stat'>" + icoStatSpan('box') + "<span class='d-stat-num'>" + esc(precioAn(ticket)) + "</span><span class='d-stat-et'>Ticket promedio</span></div>" +
        "</div>" +
        "<div class='d-cols'>" +
        "<div class='p-bloque'><h3>Top 5 más visitados</h3>" +
        (topV.length ? topV.map(function (it) { return filaTop(it, it.visitas, maxV, it.visitas + ""); }).join("") : "<p class='p-vacio'>Todavía no hay visitas a fichas en este período.</p>") +
        "</div>" +
        "<div class='p-bloque'><h3>Top 5 por ingresos</h3>" +
        (topI.length ? topI.map(function (it) { return filaTop(it, it.ingresos, maxI, precioAn(it.ingresos)); }).join("") : "<p class='p-vacio'>Todavía no hay ingresos en este período.</p>") +
        "</div></div>" +
        "<div class='p-bloque'><h3>Detalle por ítem</h3>" +
        (lista.length ?
          "<div class='an-tabla-wrap'><table class='an-tabla'><thead><tr><th class='an-ord" + (orden === "nombre" ? " activa" : "") + "' data-orden='nombre'>Ítem" + (orden === "nombre" ? " ↓" : "") + "</th><th>Tipo</th>" +
          th("visitas", "Visitas") + th("ventas", "Ventas") + "<th>Turnos conf.</th>" + th("ingresos", "Ingresos") + th("conversion", "Conversión") +
          "</tr></thead><tbody>" +
          lista.map(function (it) {
            var cv = conv(it);
            return "<tr><td class='an-nom'>" + esc(it.nombre) + "</td><td>" + (tipoNom[it.tipo] || it.tipo) + "</td><td>" + it.visitas + "</td><td>" + it.ventas + "</td><td>" + (it.turnos === null || it.turnos === undefined ? "—" : it.turnos) + "</td><td>" + precioAn(it.ingresos) + "</td><td>" + (cv === null ? "—" : cv.toFixed(1).replace(".", ",") + " %") + "</td></tr>";
          }).join("") +
          "</tbody></table></div><p class='bajada'>Tocá el título de una columna para ordenar. «Turnos conf.» cuenta las reservas confirmadas de cada servicio en el período.</p>"
          : "<p class='p-vacio'>No hay ítems de este tipo en tu tienda.</p>") +
        "</div>";
      cuerpo.querySelectorAll("[data-orden]").forEach(function (t) {
        t.addEventListener("click", function () { orden = t.dataset.orden; pintarAn(); });
      });
    }
    async function cargarAn() {
      var cuerpo = document.getElementById("an-cuerpo");
      if (!cuerpo) return;
      cuerpo.innerHTML = "<p class='p-vacio'>Cargando…</p>";
      var r = await TW.sb.rpc("analiticas_sitio", { p_dias: diasSel, p_sitio: sitio.id });
      if (r.error || !r.data) { cuerpo.innerHTML = "<p class='p-error'>No se pudieron cargar las analíticas.</p>"; return; }
      datos = r.data;
      pintarAn();
    }
    cargarAn();
  }


  // ============================================================ afiliados
  function afPrecio(n) { return Number(n) > 0 ? TW.precio(n) : "$ 0"; }
  function afFecha(f) {
    try { return new Date(f).toLocaleDateString("es", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch (e) { return ""; }
  }
  function afChipEstado(e) {
    var mapa = { confirmada: ["Confirmada", "nt-ok"], pagada: ["Pagada", "nt-ok"], a_confirmar: ["A confirmar", "nt-esp"], anulada: ["Anulada", "nt-mal"], pendiente: ["Pendiente", "nt-esp"], aprobado: ["Aprobado", "nt-ok"], rechazado: ["Rechazado", "nt-mal"] };
    var m = mapa[e] || [e, "nt-esp"];
    return "<span class='nt-chip " + m[1] + "'>" + m[0] + "</span>";
  }

  // ---------- El afiliado: sus programas, enlaces, ventas y saldos ----------
  async function vistaAfiliaciones(cont) {
    cont.innerHTML = "<h2>Programas que promociono</h2><p class='bajada'>Tus programas de afiliado: enlaces para compartir, lo que vendiste, lo que te corresponde y lo que ya te pagaron.</p><div id='af-cuerpo'><p class='p-vacio'>Cargando…</p></div>";
    var cuerpo = cont.querySelector("#af-cuerpo");
    var rA = await TW.sb.from("afiliados").select("*, programas_afiliados(*, sitios:sitio_id(nombre, slug))").eq("usuario_id", user.id).order("creado", { ascending: false });
    var mis = rA.data || [];
    var ids = mis.map(function (a) { return a.id; });
    var comisiones = [], liquidaciones = [];
    if (ids.length) {
      var rC = await TW.sb.from("comisiones").select("*").in("afiliado_id", ids).order("creado", { ascending: false }).limit(80);
      comisiones = rC.data || [];
      var rL = await TW.sb.from("liquidaciones").select("*").in("afiliado_id", ids).order("creado", { ascending: false }).limit(20);
      liquidaciones = rL.data || [];
    }
    var rPlat = await TW.sb.from("programas_afiliados").select("*").eq("scope", "plataforma").maybeSingle();
    var progPlat = rPlat.data || null;
    var yaPlat = mis.some(function (a) { return a.programas_afiliados && a.programas_afiliados.scope === "plataforma"; });
    var slugPre = "";
    try { slugPre = new URLSearchParams(location.search).get("s") || ""; } catch (e) {}

    function nombreProg(a) {
      var pr = a.programas_afiliados || {};
      return pr.scope === "plataforma" ? "Emprendika (planes)" : ((pr.sitios && pr.sitios.nombre) || "Sitio");
    }
    function enlaceDe(a) {
      var pr = a.programas_afiliados || {};
      if (pr.scope === "plataforma") return location.origin + "/?ref=" + a.codigo;
      return location.origin + "/" + ((pr.sitios && pr.sitios.slug) || "") + "?ref=" + a.codigo;
    }
    var html = "";
    mis.forEach(function (a) {
      var pr = a.programas_afiliados || {};
      var propias = comisiones.filter(function (c) { return c.afiliado_id === a.id; });
      var mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
      var delMes = propias.filter(function (c) { return new Date(c.creado) >= mes && (c.estado === "confirmada" || c.estado === "pagada"); });
      var aCobrar = propias.filter(function (c) { return c.estado === "confirmada"; }).reduce(function (s, c) { return s + Number(c.monto_comision || 0); }, 0);
      var cobrado = propias.filter(function (c) { return c.estado === "pagada"; }).reduce(function (s, c) { return s + Number(c.monto_comision || 0); }, 0);
      html += "<div class='p-bloque'><h3>" + esc(nombreProg(a)) + " " + afChipEstado(a.estado) + "</h3>";
      if (a.estado === "pendiente") {
        html += "<p class='bajada'>Tu postulación está en revisión. Cuando te aprueben, acá aparece tu enlace para vender.</p>";
      } else if (a.estado === "aprobado") {
        html += "<p class='bajada'>Tu enlace de afiliado (comisión " + pr.comision_pct + "%" + (pr.scope === "plataforma" && pr.comision_recurrente_pct ? ", " + pr.comision_recurrente_pct + "% en renovaciones" : "") + (Number(pr.descuento_pct) > 0 ? " · tu comprador tiene " + pr.descuento_pct + "% de descuento" : "") + "):</p>" +
          "<div class='af-enlace'><input type='text' readonly value='" + esc(enlaceDe(a)) + "'><button type='button' class='btn btn-fantasma' data-copiar='" + esc(enlaceDe(a)) + "'>Copiar</button></div>" +
          "<p class='bajada'>Tu código: <span class='af-codigo'>" + esc(a.codigo) + "</span> — un comprador puede escribirlo en la página del producto y obtiene el descuento igual que con tu enlace.</p>" +
          (pr.scope === "sitio" ? "<div class='af-links-prod' data-sitio='" + pr.sitio_id + "' data-slug='" + esc((pr.sitios && pr.sitios.slug) || "") + "' data-codigo='" + esc(a.codigo) + "'></div>" : "") +
          "<div class='d-stats'>" +
          "<div class='d-stat'>" + icoStatSpan('cart') + "<span class='d-stat-num'>" + delMes.length + "</span><span class='d-stat-et'>Ventas este mes</span></div>" +
          "<div class='d-stat'>" + icoStatSpan('trend') + "<span class='d-stat-num'>" + esc(afPrecio(delMes.reduce(function (s, c) { return s + Number(c.monto_comision || 0); }, 0)) || "$ 0") + "</span><span class='d-stat-et'>Comisiones del mes</span></div>" +
          "<div class='d-stat'>" + icoStatSpan('clock') + "<span class='d-stat-num'>" + esc(afPrecio(aCobrar) || "$ 0") + "</span><span class='d-stat-et'>A cobrar</span></div>" +
          "<div class='d-stat'>" + icoStatSpan('box') + "<span class='d-stat-num'>" + esc(afPrecio(cobrado) || "$ 0") + "</span><span class='d-stat-et'>Ya cobrado</span></div>" +
          "</div>" +
          (propias.length ? "<h4 class='af-sub'>Tus movimientos</h4>" + propias.slice(0, 15).map(function (c) {
            return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(c.descripcion || "Venta") + "</span><div class='detalle'>" + afFecha(c.creado) + " · venta de " + (afPrecio(c.monto_base) || "$ 0") + " · comisión " + c.pct + "%</div></div><strong>" + (afPrecio(c.monto_comision) || "$ 0") + "</strong> " + afChipEstado(c.estado) + "</div>";
          }).join("") : "<p class='p-vacio'>Todavía no tenés ventas con este programa. Compartí tu enlace.</p>");
      }
      html += "</div>";
    });
    var liqMias = liquidaciones.length ? "<div class='p-bloque'><h3>Liquidaciones recibidas</h3>" + liquidaciones.map(function (l) {
      var a = mis.find(function (x) { return x.id === l.afiliado_id; });
      return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + (afPrecio(l.monto) || "$ 0") + "</span><div class='detalle'>" + afFecha(l.creado) + " · " + esc(a ? nombreProg(a) : "") + (l.medio ? " · " + esc(l.medio) : "") + (l.nota ? " · " + esc(l.nota) : "") + "</div></div></div>";
    }).join("") + "</div>" : "";
    html += liqMias;
    // Postulaciones
    html += "<div class='p-bloque'><h3>Sumate a un programa</h3>" +
      (!yaPlat && progPlat && progPlat.activo && progPlat.publicitado !== false ? "<p class='bajada'><strong>Emprendika:</strong> vendé planes de la plataforma y cobrá " + progPlat.comision_pct + "% del primer pago" + (progPlat.comision_recurrente_pct ? " y " + progPlat.comision_recurrente_pct + "% de cada renovación, mientras el cliente siga pagando" : "") + ".</p><button type='button' class='btn btn-primario' id='af-post-plat'>Quiero vender Emprendika</button><div id='af-form-plat'></div>" : "") +
      "<div id='af-directorio'></div>" +
      "<p class='bajada' style='margin-top:14px'><strong>El programa de un sitio:</strong> escribí la dirección del sitio (por ejemplo «amatista») y postulate a su programa.</p>" +
      "<div class='af-enlace'><input type='text' id='af-slug' placeholder='Dirección del sitio' value='" + esc(slugPre) + "'><button type='button' class='btn btn-fantasma' id='af-buscar-sitio'>Buscar programa</button></div><div id='af-form-sitio'></div>" +
      "</div>";
    cuerpo.innerHTML = html || "<p class='p-vacio'>Cargando…</p>";
    cuerpo.querySelectorAll("[data-copiar]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copiar);
        b.textContent = "¡Copiado!";
        setTimeout(function () { b.textContent = "Copiar"; }, 1600);
      });
    });
    // Directorio: todos los programas de sitios activos, para
    // descubrirlos sin saber la direccion de memoria.
    (async function () {
      var zonaDir = cuerpo.querySelector("#af-directorio");
      if (!zonaDir) return;
      var rDir = await TW.sb.from("programas_afiliados").select("id, comision_pct, descuento_pct, sitios:sitio_id(nombre, slug, dueno_id)").eq("scope", "sitio").eq("activo", true).eq("publicitado", true);
      var progs = (rDir.data || []).filter(function (pr) { return pr.sitios && pr.sitios.dueno_id !== user.id && !mis.some(function (a) { return a.programa_id === pr.id; }); });
      if (!progs.length) return;
      zonaDir.innerHTML = "<h4 class='af-sub'>Programas abiertos para sumarte</h4>" + progs.map(function (pr) {
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(pr.sitios.nombre) + "</span><div class='detalle'>Comisión " + pr.comision_pct + "% por venta" + (Number(pr.descuento_pct) > 0 ? " · tu comprador tiene " + pr.descuento_pct + "% de descuento" : "") + "</div></div><button type='button' class='btn btn-primario' data-dir-post='" + pr.id + "' data-dir-nombre='" + esc(pr.sitios.nombre) + "'>Postularme</button></div><div id='dir-form-" + pr.id + "'></div>";
      }).join("");
      zonaDir.querySelectorAll("[data-dir-post]").forEach(function (b) {
        b.addEventListener("click", function () {
          formPost(zonaDir.querySelector("#dir-form-" + b.dataset.dirPost), b.dataset.dirPost, b.dataset.dirNombre);
          b.hidden = true;
        });
      });
    })();
    // Enlaces por producto para cada afiliacion de sitio aprobada.
    cuerpo.querySelectorAll(".af-links-prod").forEach(function (cont) {
      (async function () {
        var sid = cont.dataset.sitio, slugS = cont.dataset.slug, cod = cont.dataset.codigo;
        var items = [];
        function txtPlano(h) { var d = document.createElement("div"); d.innerHTML = h || ""; return (d.textContent || "").replace(/\s+/g, " ").trim(); }
        var rp = await TW.sb.from("productos").select("nombre, slug, tipo, precio, precio_oferta, descripcion, imagen_url, moneda").eq("sitio_id", sid).order("nombre");
        (rp.data || []).forEach(function (x) { if (x.slug) items.push({ t: "producto", n: (x.tipo === "servicio" ? "Servicio · " : "Producto · ") + x.nombre, s: x.slug, titulo: x.nombre, desc: txtPlano(x.descripcion), precio: x.precio, oferta: x.precio_oferta, img: x.imagen_url, moneda: x.moneda }); });
        var rc2 = await TW.sb.from("cursos").select("titulo, slug, precio, descripcion, imagen_url, moneda").eq("sitio_id", sid).order("titulo");
        (rc2.data || []).forEach(function (x) { if (x.slug) items.push({ t: "curso", n: "Curso · " + x.titulo, s: x.slug, titulo: x.titulo, desc: txtPlano(x.descripcion), precio: x.precio, oferta: null, img: x.imagen_url, moneda: x.moneda }); });
        var rd2 = await TW.sb.from("documentos").select("titulo, slug, precio, descripcion, imagen_url, moneda").eq("sitio_id", sid).order("titulo");
        (rd2.data || []).forEach(function (x) { if (x.slug) items.push({ t: "documento", n: "Documento · " + x.titulo, s: x.slug, titulo: x.titulo, desc: txtPlano(x.descripcion), precio: x.precio, oferta: null, img: x.imagen_url, moneda: x.moneda }); });
        if (!items.length) { cont.innerHTML = "<p class='bajada'>Esta tienda todavía no tiene productos, cursos ni documentos para compartir.</p>"; return; }
        function urlDe(it) { return location.origin + "/" + it.t + "/" + slugS + "/" + it.s + "?ref=" + cod; }
        cont.innerHTML = "<div class='af-panel'><p class='af-panel-t'>Enlaces para compartir y ganar</p>" +
          "<p class='bajada'>Cada enlace ya lleva tu código: quien compre desde ahí te genera la comisión.</p>" +
          "<label class='af-et' for=''>1 · Elegí qué compartir</label>" +
          "<div class='af-enlace'><select class='af-sel-prod' aria-label='Elegí qué compartir'>" + items.map(function (it, i) { return "<option value='" + i + "'>" + esc(it.n) + "</option>"; }).join("") + "</select></div>" +
          "<label class='af-et'>2 · Copiá tu enlace</label>" +
          "<div class='af-enlace'><input type='text' readonly class='af-link-prod' value='" + esc(urlDe(items[0])) + "'><button type='button' class='btn btn-primario' data-copiar-prod>Copiar enlace</button></div>" +
          "<div class='af-prev'></div></div>";
        var sel = cont.querySelector(".af-sel-prod"), inp = cont.querySelector(".af-link-prod");
        var prev = cont.querySelector(".af-prev");
        function pintarPrev(it) {
          var precioHtml = "";
          if (it.oferta != null && it.precio != null && Number(it.oferta) < Number(it.precio)) precioHtml = "<s>" + esc(TW.precio(it.precio, monSitio())) + "</s> <strong>" + esc(TW.precio(it.oferta, monSitio())) + "</strong>";
          else precioHtml = "<strong>" + esc(TW.precio(it.precio, monSitio())) + "</strong>";
          prev.innerHTML = (it.img ? "<img class='af-prev-img' src='" + esc(TW.imgUrl(it.img, 200)) + "' alt=''>" : "<span class='af-prev-img af-prev-vacia'></span>") +
            "<div class='af-prev-info'><p class='af-prev-t'>" + esc(it.titulo) + "</p>" +
            (it.desc ? "<p class='af-prev-d'>" + esc(it.desc) + "</p>" : "") +
            "<p class='af-prev-p'>" + precioHtml + "</p></div>";
        }
        pintarPrev(items[0]);
        sel.addEventListener("change", function () { var it = items[Number(sel.value)]; inp.value = urlDe(it); pintarPrev(it); });
        cont.querySelector("[data-copiar-prod]").addEventListener("click", function () { copiarTexto(inp.value); });
      })();
    });
    function formPost(contenedor, programaId, nombreProg2) {
      contenedor.innerHTML = contenedor.innerHTML + "<form class='af-form'><h4>Postulación — " + esc(nombreProg2) + "</h4>" +
        "<label>Tu nombre<input type='text' name='nombre' required value='" + esc((miPerfil && miPerfil.nombre) || "") + "'></label>" +
        "<label>Tu WhatsApp<input type='text' name='whatsapp' placeholder='Ej: 11 5555-5555'></label>" +
        "<label>¿Dónde vas a promocionar?<textarea name='mensaje' rows='2' placeholder='Tus redes, tu comunidad, tu tienda…'></textarea></label>" +
        "<button type='submit' class='btn btn-primario'>Enviar postulación</button><p class='bajada af-estado'></p></form>";
      var f = contenedor.querySelector("form");
      f.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var est = f.querySelector(".af-estado");
        est.textContent = "Enviando…";
        var r = await TW.sb.rpc("postular_afiliado", { p_programa: programaId, p_nombre: f.nombre.value.trim(), p_whatsapp: f.whatsapp.value.trim(), p_mensaje: f.mensaje.value.trim() });
        if (r.error || !r.data || !r.data.ok) { est.textContent = "No se pudo: " + ((r.data && r.data.error) || (r.error && r.error.message) || "error"); return; }
        est.textContent = r.data.estado === "aprobado" ? "¡Listo! Ya sos afiliado: recargá la página para ver tu enlace." : "Postulación enviada. Te avisamos cuando te aprueben.";
      });
    }
    var bPlat = cuerpo.querySelector("#af-post-plat");
    if (bPlat) bPlat.addEventListener("click", function () { formPost(cuerpo.querySelector("#af-form-plat"), progPlat.id, "Emprendika"); bPlat.hidden = true; });
    var bBuscar = cuerpo.querySelector("#af-buscar-sitio");
    if (bBuscar) bBuscar.addEventListener("click", async function () {
      var zona = cuerpo.querySelector("#af-form-sitio");
      var slug = cuerpo.querySelector("#af-slug").value.trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/.*\//, "");
      if (!slug) { zona.innerHTML = "<p class='bajada'>Escribí la dirección del sitio.</p>"; return; }
      zona.innerHTML = "<p class='bajada'>Buscando…</p>";
      var rS = await TW.sb.from("sitios").select("id, nombre, slug").eq("slug", slug).maybeSingle();
      if (!rS.data) { zona.innerHTML = "<p class='bajada'>No encontré un sitio con esa dirección.</p>"; return; }
      if (sitio && rS.data.id === sitio.id) { zona.innerHTML = "<p class='bajada'>Es tu propio sitio: no necesitás postularte. Tu programa se maneja desde tu pestaña «Afiliados».</p>"; return; }
      var rP = await TW.sb.from("programas_afiliados").select("*").eq("sitio_id", rS.data.id).eq("scope", "sitio").maybeSingle();
      if (!rP.data || !rP.data.activo) { zona.innerHTML = "<p class='bajada'>«" + esc(rS.data.nombre) + "» todavía no tiene un programa de afiliados activo.</p>"; return; }
      if (mis.some(function (a) { return a.programa_id === rP.data.id; })) { zona.innerHTML = "<p class='bajada'>Ya estás postulado en el programa de «" + esc(rS.data.nombre) + "».</p>"; return; }
      zona.innerHTML = "<p class='bajada'>«" + esc(rS.data.nombre) + "» paga " + rP.data.comision_pct + "% de comisión por venta" + (Number(rP.data.descuento_pct) > 0 ? " y tu comprador tiene " + rP.data.descuento_pct + "% de descuento" : "") + ".</p>";
      formPost(zona, rP.data.id, rS.data.nombre);
    });
    if (slugPre && bBuscar) bBuscar.click();
  }

  // ---------- El dueno (sitio o plataforma): programa, metricas y liquidaciones ----------
  async function vistaAfiliadosProg(cont, prog, esPlataforma) {
    var rAf = await TW.sb.from("afiliados").select("*").eq("programa_id", prog.id).order("creado", { ascending: true });
    var afiliados = rAf.data || [];
    var pendientes = afiliados.filter(function (a) { return a.estado === "pendiente"; });
    var rM = await TW.sb.rpc("metricas_afiliados", { p_programa: prog.id });
    var mets = rM.data || [];
    var rL = await TW.sb.from("liquidaciones").select("*, afiliados:afiliado_id(nombre)").eq("programa_id", prog.id).order("creado", { ascending: false }).limit(20);
    var liqs = rL.data || [];
    var nomAf = function (id) { var a = afiliados.find(function (x) { return x.id === id; }); return a ? a.nombre : "Afiliado"; };
    var html = "";
    // Configuracion
    html += "<div class='p-bloque'><h3>Tu programa de afiliados</h3>" +
      "<form id='afp-form' class='c-form'><div class='c-grid'>" +
      "<label>Comisión al afiliado (%)<input type='number' id='afp-com' min='0' max='90' step='0.5' value='" + prog.comision_pct + "'></label>" +
      (esPlataforma ? "<label>Comisión en renovaciones (%)<input type='number' id='afp-comr' min='0' max='90' step='0.5' value='" + (prog.comision_recurrente_pct != null ? prog.comision_recurrente_pct : "") + "' placeholder='Igual a la primera'></label>" : "") +
      "<label>Descuento al comprador (%)<input type='number' id='afp-dto' min='0' max='90' step='0.5' value='" + prog.descuento_pct + "'></label>" +
      "<label>Mínimo para liquidar ($)<input type='number' id='afp-min' min='0' step='500' value='" + prog.minimo_liquidacion + "'></label>" +
      "</div>" +
      "<label class='check'><input type='checkbox' id='afp-apr' " + (prog.requiere_aprobacion ? "checked" : "") + "> Los afiliados deben ser aprobados por mí antes de vender</label>" +
      "<label class='check'><input type='checkbox' id='afp-act' " + (prog.activo ? "checked" : "") + "> Programa activo</label>" +
      "<label class='check'><input type='checkbox' id='afp-pub' " + (prog.publicitado !== false ? "checked" : "") + "> Publicitar el programa (banda en el sitio, directorio y postulaciones abiertas). Sin publicidad, tus afiliados actuales siguen vendiendo.</label>" +
      "<div class='p-acciones'><button type='submit' class='btn btn-primario'>Guardar programa</button><span class='bajada' id='afp-estado'></span></div></form></div>";
    // Postulaciones
    if (pendientes.length) {
      html += "<div class='p-bloque'><h3>Postulaciones en espera (" + pendientes.length + ")</h3>" + pendientes.map(function (a) {
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(a.nombre) + "</span><div class='detalle'>" + (a.whatsapp ? "WhatsApp " + esc(a.whatsapp) + " · " : "") + afFecha(a.creado) + (a.mensaje ? " · «" + esc(a.mensaje) + "»" : "") + "</div></div>" +
          "<button type='button' class='btn btn-primario' data-af-aprobar='" + a.id + "'>Aprobar</button><button type='button' class='btn btn-fantasma' data-af-rechazar='" + a.id + "'>Rechazar</button></div>";
      }).join("") + "</div>";
    }
    // Metricas y ranking
    var totClicks = mets.reduce(function (s, m) { return s + Number(m.clicks || 0); }, 0);
    var totVentas = mets.reduce(function (s, m) { return s + Number(m.ventas || 0); }, 0);
    var totIng = mets.reduce(function (s, m) { return s + Number(m.ingresos || 0); }, 0);
    var totCom = mets.reduce(function (s, m) { return s + Number(m.comisiones || 0); }, 0);
    var totPagar = mets.reduce(function (s, m) { return s + Number(m.a_pagar || 0); }, 0);
    html += "<div class='d-stats'>" +
      "<div class='d-stat'>" + icoStatSpan('eye') + "<span class='d-stat-num'>" + totClicks + "</span><span class='d-stat-et'>Clicks a enlaces</span></div>" +
      "<div class='d-stat'>" + icoStatSpan('cart') + "<span class='d-stat-num'>" + totVentas + "</span><span class='d-stat-et'>Ventas de afiliados</span></div>" +
      "<div class='d-stat'>" + icoStatSpan('trend') + "<span class='d-stat-num'>" + esc(afPrecio(totIng) || "$ 0") + "</span><span class='d-stat-et'>Ingresos generados</span></div>" +
      "<div class='d-stat'>" + icoStatSpan('box') + "<span class='d-stat-num'>" + esc(afPrecio(totCom) || "$ 0") + "</span><span class='d-stat-et'>Comisiones generadas</span></div>" +
      "<div class='d-stat'>" + icoStatSpan('clock') + "<span class='d-stat-num'>" + esc(afPrecio(totPagar) || "$ 0") + "</span><span class='d-stat-et'>A pagar (ciclo)</span></div>" +
      "</div>";
    html += "<div class='p-bloque'><h3>Afiliados y liquidación del ciclo</h3>" +
      (mets.length ? "<div class='an-tabla-wrap'><table class='an-tabla'><thead><tr><th>Afiliado</th><th>Clicks</th><th>Ventas</th><th>Conversión</th><th>Ingresos</th><th>Comisiones</th><th>A pagar</th><th></th></tr></thead><tbody>" +
        mets.map(function (m) {
          var conv2 = Number(m.clicks) > 0 ? (Number(m.ventas) / Number(m.clicks) * 100).toFixed(1).replace(".", ",") + " %" : "—";
          var bajoMin = Number(m.a_pagar) > 0 && Number(m.a_pagar) < Number(prog.minimo_liquidacion);
          return "<tr><td class='an-nom'>" + esc(m.nombre) + "<div class='detalle'>?ref=" + esc(m.codigo) + "</div></td><td>" + m.clicks + "</td><td>" + m.ventas + "</td><td>" + conv2 + "</td><td>" + (afPrecio(m.ingresos) || "$ 0") + "</td><td>" + (afPrecio(m.comisiones) || "$ 0") + "</td><td><strong>" + (afPrecio(m.a_pagar) || "$ 0") + "</strong>" + (bajoMin ? "<div class='detalle'>bajo el mínimo</div>" : "") + "</td>" +
            "<td>" + (Number(m.a_pagar) > 0 ? "<button type='button' class='btn btn-primario' data-af-liquidar='" + m.afiliado_id + "' data-af-monto='" + m.a_pagar + "'>Marcar pagado</button>" : "") + "</td></tr>";
        }).join("") + "</tbody></table></div><p class='bajada'>La conversión es ventas ÷ clicks. Al liquidar, pagás por fuera (como todo en la plataforma) y acá queda registrado.</p>"
        : "<p class='p-vacio'>Todavía no hay afiliados en tu programa.</p>") + "</div>";
    // Liquidaciones hechas
    if (liqs.length) {
      html += "<div class='p-bloque'><h3>Liquidaciones hechas</h3>" + liqs.map(function (l) {
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc((l.afiliados && l.afiliados.nombre) || nomAf(l.afiliado_id)) + " — " + (afPrecio(l.monto) || "$ 0") + "</span><div class='detalle'>" + afFecha(l.creado) + (l.medio ? " · " + esc(l.medio) : "") + (l.nota ? " · " + esc(l.nota) : "") + "</div></div></div>";
      }).join("") + "</div>";
    }
    return html;
  }

  async function vistaAfiliados(cont) {
    cont.innerHTML = "<h2>Mi programa de afiliados</h2><p class='bajada'>Tu programa de afiliados: terceros venden tus productos con su enlace y ganan una comisión por cada venta aprobada. Vos elegís los porcentajes.</p><div id='afo-cuerpo'><p class='p-vacio'>Cargando…</p></div>";
    var cuerpo = cont.querySelector("#afo-cuerpo");
    var rP = await TW.sb.from("programas_afiliados").select("*").eq("sitio_id", sitio.id).maybeSingle();
    var prog = rP.data;
    if (!prog) {
      cuerpo.innerHTML = "<div class='p-bloque'><h3>Creá tu programa de afiliados</h3>" +
        "<p class='bajada'>Definí cuánto gana el afiliado por venta y cuánto descuento tiene su comprador. La comisión se acredita sola cuando aprobás el comprobante de la venta.</p>" +
        "<form id='afo-crear' class='c-form'><div class='c-grid'>" +
        "<label>Comisión al afiliado (%)<input type='number' id='afo-com' min='0' max='90' step='0.5' value='10'></label>" +
        "<label>Descuento al comprador (%)<input type='number' id='afo-dto' min='0' max='90' step='0.5' value='5'></label>" +
        "<label>Mínimo para liquidar ($)<input type='number' id='afo-min' min='0' step='500' value='10000'></label></div>" +
        "<label class='check'><input type='checkbox' id='afo-apr' checked> Los afiliados deben ser aprobados por mí antes de vender</label>" +
        "<label class='check'><input type='checkbox' id='afo-pub' checked> Publicitar el programa (banda en mi sitio y lugar en el directorio de programas)</label>" +
        "<div class='p-acciones'><button type='submit' class='btn btn-primario'>Crear programa</button></div></form></div>";
      cuerpo.querySelector("#afo-crear").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var r = await TW.sb.from("programas_afiliados").insert({
          scope: "sitio", sitio_id: sitio.id,
          comision_pct: Number(cuerpo.querySelector("#afo-com").value) || 0,
          descuento_pct: Number(cuerpo.querySelector("#afo-dto").value) || 0,
          minimo_liquidacion: Number(cuerpo.querySelector("#afo-min").value) || 0,
          requiere_aprobacion: cuerpo.querySelector("#afo-apr").checked, activo: true,
          publicitado: cuerpo.querySelector("#afo-pub").checked
        });
        if (r.error) { TW.confirmar({ titulo: "No se pudo crear", texto: r.error.message, botonOk: "Entendido" }); return; }
        vistaAfiliados(cont);
      });
      return;
    }
    // Pedidos de WhatsApp a confirmar + movimientos
    var extra = "";
    var rPed = await TW.sb.from("pedidos_ref").select("*, afiliados:afiliado_id(nombre)").eq("sitio_id", sitio.id).eq("estado", "pendiente").order("creado", { ascending: false });
    var peds = rPed.data || [];
    if (peds.length) {
      extra += "<div class='p-bloque'><h3>Pedidos por WhatsApp a confirmar (" + peds.length + ")</h3><p class='bajada'>Estos pedidos llegaron por WhatsApp con el enlace de un afiliado. Si la venta se concretó, confirmala y la comisión se acredita.</p>" +
        peds.map(function (pd) {
          return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc((pd.afiliados && pd.afiliados.nombre) || "Afiliado") + " — " + (afPrecio(pd.monto) || "$ 0") + "</span><div class='detalle'>" + afFecha(pd.creado) + " · " + esc(pd.detalle || "") + "</div></div>" +
            "<button type='button' class='btn btn-primario' data-ped-ok='" + pd.id + "'>Se vendió</button><button type='button' class='btn btn-fantasma' data-ped-no='" + pd.id + "'>No se vendió</button></div>";
        }).join("") + "</div>";
    }
    var rC = await TW.sb.from("comisiones").select("*, afiliados:afiliado_id(nombre)").eq("sitio_id", sitio.id).order("creado", { ascending: false }).limit(30);
    var coms = rC.data || [];
    if (coms.length) {
      extra += "<div class='p-bloque'><h3>Movimientos</h3>" + coms.map(function (c) {
        return "<div class='p-fila-lista'><div class='crece'><span class='titulo'>" + esc(c.descripcion || "Venta") + "</span><div class='detalle'>" + afFecha(c.creado) + " · " + esc((c.afiliados && c.afiliados.nombre) || "") + " · venta de " + (afPrecio(c.monto_base) || "$ 0") + " · " + c.pct + "%</div></div><strong>" + (afPrecio(c.monto_comision) || "$ 0") + "</strong> " + afChipEstado(c.estado) +
          (c.estado === "confirmada" ? " <button type='button' class='btn btn-fantasma' data-com-anular='" + c.id + "'>Anular</button>" : "") + "</div>";
      }).join("") + "</div>";
    }
    cuerpo.innerHTML = await vistaAfiliadosProg(cont, prog, false) + extra;
    enlazarAfiliadosProg(cont, prog, function () { vistaAfiliados(cont); });
    cuerpo.querySelectorAll("[data-ped-ok]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var r = await TW.sb.rpc("confirmar_pedido_ref", { p_id: b.dataset.pedOk, p_confirmar: true });
        if (r.data && r.data.ok) vistaAfiliados(cont); else TW.confirmar({ titulo: "No se pudo", texto: (r.data && r.data.error) || "Error", botonOk: "Entendido" });
      });
    });
    cuerpo.querySelectorAll("[data-ped-no]").forEach(function (b) {
      b.addEventListener("click", async function () { await TW.sb.rpc("confirmar_pedido_ref", { p_id: b.dataset.pedNo, p_confirmar: false }); vistaAfiliados(cont); });
    });
    cuerpo.querySelectorAll("[data-com-anular]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!(await TW.confirmar({ titulo: "Anular comisión", texto: "Esta comisión deja de estar a pagar. ¿Seguro?", botonOk: "Anular", peligro: true }))) return;
        await TW.sb.from("comisiones").update({ estado: "anulada" }).eq("id", b.dataset.comAnular);
        vistaAfiliados(cont);
      });
    });
  }

  function enlazarAfiliadosProg(cont, prog, recargar) {
    var f = cont.querySelector("#afp-form");
    if (f) f.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var datos = {
        comision_pct: Number(cont.querySelector("#afp-com").value) || 0,
        descuento_pct: Number(cont.querySelector("#afp-dto").value) || 0,
        minimo_liquidacion: Number(cont.querySelector("#afp-min").value) || 0,
        requiere_aprobacion: cont.querySelector("#afp-apr").checked,
        activo: cont.querySelector("#afp-act").checked,
        publicitado: cont.querySelector("#afp-pub").checked
      };
      var comr = cont.querySelector("#afp-comr");
      if (comr) datos.comision_recurrente_pct = comr.value === "" ? null : Number(comr.value);
      var r = await TW.sb.from("programas_afiliados").update(datos).eq("id", prog.id);
      var est = cont.querySelector("#afp-estado");
      if (est) est.textContent = r.error ? "Error: " + r.error.message : "Guardado ✓";
    });
    cont.querySelectorAll("[data-af-aprobar]").forEach(function (b) {
      b.addEventListener("click", async function () { await TW.sb.from("afiliados").update({ estado: "aprobado" }).eq("id", b.dataset.afAprobar); recargar(); });
    });
    cont.querySelectorAll("[data-af-rechazar]").forEach(function (b) {
      b.addEventListener("click", async function () { await TW.sb.from("afiliados").update({ estado: "rechazado" }).eq("id", b.dataset.afRechazar); recargar(); });
    });
    cont.querySelectorAll("[data-af-liquidar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!(await TW.confirmar({ titulo: "Marcar pagado", texto: "Vas a liquidar " + (afPrecio(Number(b.dataset.afMonto)) || "$ 0") + " a este afiliado. Se entiende que ya le pagaste por fuera (transferencia, efectivo, etc.).", botonOk: "Ya le pagué" }))) return;
        var r = await TW.sb.rpc("liquidar_afiliado", { p_afiliado: b.dataset.afLiquidar, p_medio: "", p_nota: "" });
        if (r.data && r.data.ok) recargar();
        else TW.confirmar({ titulo: "No se pudo liquidar", texto: (r.data && r.data.error) || "Error", botonOk: "Entendido" });
      });
    });
  }

  // Contador de comprobantes pendientes en el botón del menú.
  // Color semantico de cada aviso: verde = acceso/aprobado,
  // rojo = rechazado, ambar = solicitud que espera revision.
  function ntClase(tipo) {
    return (tipo === "compra_aprobada" || tipo === "acceso") ? "nt-ok"
      : tipo === "compra_rechazada" ? "nt-mal" : "nt-esp";
  }
  function textoFalloFirma(estado) {
    return estado === 404 ? "Archivo no cargado" : estado === 403 ? "Sin acceso" : "No se pudo abrir";
  }

  async function refrescarBadgeNotif() {
    var badge = document.getElementById("p-badge-notif");
    if (!badge || !user) return;
    var r = await TW.sb.from("notificaciones").select("id", { count: "exact", head: true })
      .eq("usuario_id", user.id).eq("leida", false);
    var n = r.count || 0;
    badge.hidden = !n;
    badge.textContent = n;
  }

  async function refrescarBadgePagos() {
    var badge = document.getElementById("p-badge-pagos");
    if (!badge) return;
    if (!sitio) { badge.hidden = true; return; }
    var r = await TW.sb.from("comprobantes").select("id", { count: "exact", head: true })
      .eq("sitio_id", sitio.id).eq("estado", "pendiente").or("origen.not.in.(mercadopago,paypal),and(origen.eq.paypal,pp_estado.not.is.null,pp_estado.not.eq.created),and(origen.eq.mercadopago,mp_estado.not.is.null)");
    var n = r.count || 0;
    badge.hidden = !n;
    badge.textContent = n;
  }

  // Contador de mensajes sin leer en el botón del menú.
  async function refrescarBadgeMensajes() {
    var badge = document.getElementById("p-badge-mensajes");
    if (!badge) return;
    if (!sitio) { badge.hidden = true; return; }
    var r = await TW.sb.from("mensajes").select("id", { count: "exact", head: true })
      .eq("sitio_id", sitio.id).eq("leido", false);
    var n = r.count || 0;
    badge.hidden = !n;
    badge.textContent = n;
  }

  async function refrescarBadgeTurnos() {
    var badge = document.getElementById("p-badge-turnos");
    if (!badge) return;
    if (!sitio) { badge.hidden = true; return; }
    var h = new Date();
    var isoHoy = h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0") + "-" + String(h.getDate()).padStart(2, "0");
    var r = await TW.sb.from("turnos").select("id", { count: "exact", head: true })
      .eq("sitio_id", sitio.id).eq("estado", "pendiente").gte("fecha", isoHoy);
    var n = r.count || 0;
    badge.hidden = !n;
    badge.textContent = n;
  }

  // ============================================================ turnos (agenda)
  async function vistaTurnos(cont) {
    cont.innerHTML = "<h2>Turnos</h2>" +
      "<p class='bajada'>Las reservas que llegaron. Cada turno lo creaste vos en <strong>Servicios → botón «Turnos»</strong> de cada servicio: cuando un cliente lo reserva, aparece acá y deja de ofrecerse en la web. Confirmás la reserva o la liberás para que el turno vuelva a estar disponible.</p>" +
      "<div class='p-bloque'><h3>Crear y gestionar turnos</h3><p class='bajada'>Elegí el servicio y creá sus turnos disponibles: día, horas y listo. Cada turno creado se ofrece en la página de ese servicio.</p><div id='t-crear-lista'><p class='bajada'>Cargando…</p></div></div>" +
      "<div class='p-bloque'><div class='t-agenda-cab'><h3>Reservas</h3><label class='t-filtro-l'>Servicio <select id='t-filtro'><option value=''>Todos</option></select></label></div><p class='p-error' id='t-aviso'></p><div id='t-reservas'><p class='bajada'>Cargando…</p></div></div>";
    var rServ = await TW.sb.from("productos").select("id, nombre").eq("sitio_id", sitio.id).eq("tipo", "servicio").order("nombre");
    var sel = document.getElementById("t-filtro");
    (rServ.data || []).forEach(function (sv) {
      var o = document.createElement("option");
      o.value = sv.id; o.textContent = sv.nombre;
      sel.appendChild(o);
    });
    sel.addEventListener("change", pintarReservas);
    var crearCaja = document.getElementById("t-crear-lista");
    if (!(rServ.data || []).length) {
      crearCaja.innerHTML = "<p class='bajada'>Todavía no tenés servicios. Creá uno desde la pestaña Servicios y acá vas a poder cargarle los turnos.</p>";
    } else {
      crearCaja.innerHTML = rServ.data.map(function (sv) {
        return "<div class='t-res-fila'><div class='t-res-info'><strong>" + esc(sv.nombre) + "</strong></div>" +
          "<div class='t-res-acciones'><button class='btn btn-primario btn-chico' data-t-crear='" + sv.id + "' type='button'>Crear turnos</button></div></div>";
      }).join("");
      crearCaja.querySelectorAll("[data-t-crear]").forEach(function (b) {
        b.addEventListener("click", function () { vistaTurnosServicio(cont, b.dataset.tCrear); });
      });
    }
    async function pintarReservas() {
      var caja = document.getElementById("t-reservas");
      if (!caja) return;
      var q = TW.sb.from("turnos").select("*, productos(nombre)").eq("sitio_id", sitio.id).in("estado", ["pendiente", "confirmado"]).order("fecha", { ascending: true }).order("hora", { ascending: true }).limit(300);
      if (sel.value) q = q.eq("producto_id", sel.value);
      var r = await q;
      if (r.error) { caja.innerHTML = "<p class='bajada'>No se pudieron cargar las reservas.</p>"; return; }
      var h = new Date();
      var isoHoy = h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0") + "-" + String(h.getDate()).padStart(2, "0");
      var filas = r.data || [];
      var pend = filas.filter(function (x) { return x.estado === "pendiente" && x.fecha >= isoHoy; });
      var conf = filas.filter(function (x) { return x.estado === "confirmado" && x.fecha >= isoHoy; });
      var hist = filas.filter(function (x) { return pend.indexOf(x) < 0 && conf.indexOf(x) < 0; }).reverse();
      function filaHtml(x) {
        var f = new Date(x.fecha + "T12:00:00");
        var fechaTxt = f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
        var dig = String(x.cliente_whatsapp || "").replace(/\D/g, "");
        var msgWa = "Hola " + x.cliente_nombre + ", te confirmo tu turno de " + ((x.productos && x.productos.nombre) || "el servicio") + " el " + fechaTxt + " a las " + String(x.hora).slice(0, 5) + ".";
        return "<div class='t-res-fila'>" +
          "<div class='t-res-info'><strong>" + esc(fechaTxt) + " · " + esc(String(x.hora).slice(0, 5)) + "</strong>" +
          "<span>" + esc((x.productos && x.productos.nombre) || "Servicio") + " — " + esc(x.cliente_nombre || "") + "</span>" +
          (x.nota ? "<span class='t-res-nota'>«" + esc(x.nota) + "»</span>" : "") + "</div>" +
          "<div class='t-res-acciones'>" +
          (dig.length >= 8 ? "<a class='btn btn-fantasma btn-chico' target='_blank' rel='noopener' href='https://wa.me/" + dig + "?text=" + encodeURIComponent(msgWa) + "'>WhatsApp</a>" : "") +
          (x.estado === "pendiente" ? "<button class='btn btn-primario btn-chico' data-t-conf='" + x.id + "' type='button'>Confirmar</button>" : "") +
          (x.fecha >= isoHoy ? "<button class='btn btn-peligro btn-chico' data-t-lib='" + x.id + "' type='button'>Cancelar y liberar</button>" : "") +
          "</div></div>";
      }
      function grupo(titulo, arr, vacio) {
        return "<h4 class='t-grupo'>" + titulo + "</h4>" + (arr.length ? arr.map(filaHtml).join("") : "<p class='bajada'>" + vacio + "</p>");
      }
      caja.innerHTML = grupo("Reservados · a confirmar", pend, "No hay reservas esperando confirmación.") +
        grupo("Reservados · confirmados", conf, "Todavía no hay turnos confirmados próximos.") +
        (hist.length ? grupo("Historial", hist, "") : "");
      caja.querySelectorAll("[data-t-conf]").forEach(function (b) { b.addEventListener("click", async function () { await TW.sb.from("turnos").update({ estado: "confirmado" }).eq("id", b.dataset.tConf); pintarReservas(); refrescarBadgeTurnos(); }); });
      caja.querySelectorAll("[data-t-lib]").forEach(function (b) { b.addEventListener("click", async function () { await TW.sb.from("turnos").update({ estado: "disponible", cliente_nombre: null, cliente_whatsapp: null, nota: null }).eq("id", b.dataset.tLib); pintarReservas(); refrescarBadgeTurnos(); }); });
    }
    pintarReservas();
  }

  // ============================================================ mensajes
  async function vistaMensajes(cont) {
    cont.innerHTML = "<div class='p-encab'><div><h2>Mensajes</h2>" +
      "<p class='bajada'>Lo que te escriben desde el formulario de contacto de tu sitio. Respondé por email con un toque.</p></div></div><div id='msj-lista'><p class='bajada'>Cargando…</p></div>";
    var r = await TW.sb.from("mensajes").select("*").eq("sitio_id", sitio.id).order("creado", { ascending: false }).limit(100);
    var lista = document.getElementById("msj-lista");
    if (!lista) return;
    if (r.error) { lista.innerHTML = "<p class='bajada'>No se pudieron cargar los mensajes.</p>"; return; }
    if (!r.data.length) { lista.innerHTML = "<p class='bajada'>Todavía no llegó ningún mensaje. Cuando alguien escriba desde la sección Contacto de tu sitio, aparece acá.</p>"; return; }
    lista.innerHTML = r.data.map(function (m) {
      return "<article class='msj-card" + (m.leido ? "" : " msj-nuevo") + "'>" +
        "<header><strong>" + esc(m.nombre) + "</strong> <a href='mailto:" + esc(m.email) + "'>" + esc(m.email) + "</a> <time>" + new Date(m.creado).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + "</time></header>" +
        "<p>" + esc(m.mensaje) + "</p>" +
        "<div class='msj-acciones'><button type='button' class='btn btn-fantasma' data-msj-leido='" + m.id + "' data-valor='" + (m.leido ? "0" : "1") + "'>" + (m.leido ? "Marcar no leído" : "Marcar leído") + "</button>" +
        "<a class='btn btn-fantasma' href='mailto:" + esc(m.email) + "?subject=" + encodeURIComponent("Re: tu mensaje en " + sitio.nombre) + "'>Responder por email</a>" +
        "<button type='button' class='btn btn-fantasma' data-msj-borrar='" + m.id + "'>Borrar</button></div></article>";
    }).join("");
    lista.querySelectorAll("[data-msj-leido]").forEach(function (b) {
      b.addEventListener("click", async function () {
        await TW.sb.from("mensajes").update({ leido: b.getAttribute("data-valor") === "1" }).eq("id", b.getAttribute("data-msj-leido"));
        vistaMensajes(cont); refrescarBadgeMensajes();
      });
    });
    lista.querySelectorAll("[data-msj-borrar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!(await TW.confirmar({ titulo: "Borrar mensaje", texto: "¿Borrar este mensaje?", botonOk: "Borrar", peligro: true }))) return;
        await TW.sb.from("mensajes").delete().eq("id", b.getAttribute("data-msj-borrar"));
        vistaMensajes(cont); refrescarBadgeMensajes();
      });
    });
  }

  // Un intento de pago sin completar: la orden se creo en la
  // pasarela pero nunca se reporto un pago (PayPal quedo en
  // "created"; Mercado Pago sin estado). NO es una venta en
  // revision: no se aprueba, no se cuenta, no se anuncia.
  function esIntentoPago(c) {
    return (c.origen === "paypal" && (c.pp_estado || "created") === "created") || (c.origen === "mercadopago" && !c.mp_estado);
  }

  // ============================================================ comprobantes
  async function vistaComprobantes(cont) {
    cont.innerHTML = "<div class='p-encab'><div><h2>Ventas y comprobantes</h2>" +
      "<p class='p-bajada'>Los comprobantes que te envían tus alumnos desde el aula y desde los documentos. Al aprobar uno de un curso o un documento, el acceso se activa solo.</p></div></div>" +
      "<div id='cp-lista'><p class='p-vacio'>Cargando…</p></div>";
    var lista = document.getElementById("cp-lista");
    var r = await TW.sb.from("comprobantes")
      .select("*, perfiles:alumno_id ( nombre ), cursos:curso_id ( titulo ), documentos:documento_id ( titulo ), productos:producto_id ( nombre ), turnos:turno_id ( fecha, hora )")
      .eq("sitio_id", sitio.id).order("creado", { ascending: false }).limit(100);
    if (r.error) { lista.innerHTML = "<p class='p-error'>No se pudieron cargar: " + esc(r.error.message) + "</p>"; return; }
    var filas = r.data || [];
    if (!filas.length) {
      lista.innerHTML = "<p class='p-vacio'>Todavía no te enviaron comprobantes. Cuando un alumno pague y suba el suyo desde el aula, aparece acá.</p>";
      return;
    }
    var orden = { pendiente: 0, aprobado: 1, rechazado: 2 };
    filas.sort(function (a, b) { return (orden[a.estado] - orden[b.estado]) || (a.creado < b.creado ? 1 : -1); });
    lista.innerHTML = "<div class='p-bloque'><div class='p-lista'>" + filas.map(function (c) {
      var que = c.cursos ? "Curso: " + c.cursos.titulo : (c.documentos ? "Documento: " + c.documentos.titulo : (c.productos ? "Producto: " + c.productos.nombre : "Pago"));
      var intento = esIntentoPago(c);
      var pill = intento && c.estado === "pendiente" ? "<span class='p-pill'>Intento sin pago</span>"
        : c.estado === "pendiente" ? "<span class='p-pill p-pill-pend'>Pendiente</span>"
        : c.estado === "aprobado" ? "<span class='p-pill p-pill-ok'>Aprobado</span>" : "<span class='p-pill p-pill-mal'>Rechazado</span>";
      return "<div class='p-fila-lista'><div class='crece'><strong>" + esc(c.perfiles ? c.perfiles.nombre : (c.contacto_nombre || "Invitado")) + "</strong> " + pill +
        "<div class='detalle'>" + esc(que + " — " + new Date(c.creado).toLocaleDateString("es")) + (c.nota ? " — «" + esc(c.nota) + "»" : "") +
        (c.turnos ? " · <strong>Turno: " + esc(new Date(c.turnos.fecha + "T12:00:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" })) + " " + esc(String(c.turnos.hora).slice(0, 5)) + "</strong>" : "") +
        (c.whatsapp ? " · WhatsApp: " + esc(c.whatsapp) : "") + (c.contacto_email ? " · Correo: " + esc(c.contacto_email) : "") + "</div></div>" +
        (c.origen === "mercadopago"
          ? "<span class='p-pill'>Mercado Pago" + (c.mp_estado ? " · " + esc(c.mp_estado) : "") + "</span>"
          : c.origen === "paypal"
            ? "<span class='p-pill'>PayPal" + (c.pp_estado ? " · " + esc(c.pp_estado) : "") + "</span>"
            : "<a class='btn btn-fantasma' href='" + esc(c.archivo_url || "") + "' target='_blank' rel='noopener'>Ver</a>") +
        (intento && c.estado === "pendiente" ? "<span class='p-pill'>Este intento de pago no se completó: no hay nada que aprobar</span>"
          : c.estado === "pendiente" ? "<button class='btn btn-primario' data-cp-aprobar='" + c.id + "'>Aprobar</button><button class='btn btn-fantasma' data-cp-rechazar='" + c.id + "'>Rechazar</button>" : "") +
        "<button class='btn btn-fantasma' data-cp-quitar='" + c.id + "'>Quitar</button></div>";
    }).join("") + "</div></div>";
    lista.querySelectorAll("[data-cp-aprobar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        b.disabled = true; b.textContent = "Aprobando…";
        var c = filas.find(function (x) { return x.id === b.dataset.cpAprobar; });
        if (esIntentoPago(c)) {
          b.disabled = false; b.textContent = "Aprobar";
          TW.confirmar({ titulo: "Este pago no se completó", texto: "La pasarela nunca reportó un pago para este intento, así que no hay acceso para aprobar. Si el cliente paga, el acceso se activa solo.", botonOk: "Entendido" });
          return;
        }
        if (c.curso_id) {
          var rs = await TW.sb.from("suscripciones").select("id").eq("alumno_id", c.alumno_id).eq("curso_id", c.curso_id).maybeSingle();
          if (rs.data) {
            await TW.sb.from("suscripciones").update({ estado: "activa" }).eq("id", rs.data.id);
            await TW.sb.from("miembros").upsert({ sitio_id: sitio.id, usuario_id: c.alumno_id, origen: "suscripcion" }, { onConflict: "sitio_id,usuario_id", ignoreDuplicates: true });
          } else {
            await TW.sb.from("suscripciones").insert({ sitio_id: sitio.id, alumno_id: c.alumno_id, curso_id: c.curso_id, estado: "activa" });
          }
        }
        if (c.documento_id) {
          await TW.sb.from("accesos_documentos").insert({ sitio_id: sitio.id, alumno_id: c.alumno_id, documento_id: c.documento_id, estado: "activa" });
        }
        if (c.producto_id && !c.turno_id) {
          var rp2 = await TW.sb.from("accesos_productos").select("id").eq("alumno_id", c.alumno_id).eq("producto_id", c.producto_id).maybeSingle();
          if (rp2.data) await TW.sb.from("accesos_productos").update({ estado: "activa" }).eq("id", rp2.data.id);
          else await TW.sb.from("accesos_productos").insert({ sitio_id: sitio.id, alumno_id: c.alumno_id, producto_id: c.producto_id, estado: "activa" });
        }
        var turnoPerdido = false;
        if (c.turno_id) {
          var rt = await TW.sb.from("turnos").select("estado").eq("id", c.turno_id).maybeSingle();
          if (rt.data && rt.data.estado === "disponible") {
            await TW.sb.from("turnos").update({ estado: "confirmado", cliente_nombre: (c.perfiles && c.perfiles.nombre) || c.contacto_nombre || "Cliente", cliente_whatsapp: c.whatsapp || null, cliente_email: c.contacto_email || null, nota: "Reserva con pago aprobado" }).eq("id", c.turno_id);
          } else { turnoPerdido = true; }
        }
        await TW.sb.from("comprobantes").update({ estado: "aprobado" }).eq("id", c.id);
        vistaComprobantes(cont); refrescarBadgePagos();
        if (turnoPerdido) TW.confirmar({ titulo: "El turno ya no está disponible", texto: "El pago quedó aprobado, pero el turno que había elegido este cliente ya lo ocupó otra reserva aprobada antes. Escribile por WhatsApp para ofrecerle otro horario.", botonOk: "Entendido" });
      });
    });
    lista.querySelectorAll("[data-cp-rechazar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        await TW.sb.from("comprobantes").update({ estado: "rechazado" }).eq("id", b.dataset.cpRechazar);
        vistaComprobantes(cont); refrescarBadgePagos();
      });
    });
    lista.querySelectorAll("[data-cp-quitar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        await TW.sb.from("comprobantes").delete().eq("id", b.dataset.cpQuitar);
        vistaComprobantes(cont); refrescarBadgePagos();
      });
    });
  }

  // ============================================================ codigos QR
  // Generador con la libreria qrcode-generator (CDN, carga perezosa):
  // el QR se dibuja en un canvas desde el destino, sin guardar imagenes;
  // en la base quedan solo el nombre y el destino (tabla qrs).
  var libQRPedida = null;
  function cargarLibQR() {
    if (window.qrcode) return Promise.resolve();
    if (!libQRPedida) {
      libQRPedida = new Promise(function (res, rej) {
        var s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js";
        s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
    }
    return libQRPedida;
  }
  function dibujarQR(canvas, texto, px) {
    var qr = window.qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    var n = qr.getModuleCount();
    var escala = Math.max(1, Math.floor(px / (n + 8)));
    var lado = (n + 8) * escala;
    canvas.width = lado; canvas.height = lado;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, lado, lado);
    ctx.fillStyle = "#000000";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + 4) * escala, (r + 4) * escala, escala, escala);
    }
  }
  async function vistaQR(cont) {
    var urlSitio = location.origin + "/" + sitio.slug;
    var urlWa = sitio.whatsapp ? "https://wa.me/" + String(sitio.whatsapp).replace(/\D/g, "") : "";
    cont.innerHTML = "<div class='p-encab'><div><h2>Códigos QR</h2>" +
      "<p class='p-bajada'>Generá códigos QR para tu sitio o para cualquier link, guardalos con nombre y descargalos para imprimir o compartir. También podés mandar uno directo a tus medios de cobro.</p></div></div>" +
      "<div class='p-bloque'><h3>Nuevo QR</h3>" +
      "<div class='p-dos'><label>Nombre <input type='text' id='qr-nombre' placeholder='Ej.: QR del local'></label>" +
      "<label>Destino (link) <input type='text' id='qr-destino' value='" + esc(urlSitio) + "'></label></div>" +
      "<div class='qr-atajos'><span>Atajos:</span><button type='button' class='btn btn-fantasma btn-chico' data-qr-atajo='" + esc(urlSitio) + "'>Mi sitio</button>" +
      (urlWa ? "<button type='button' class='btn btn-fantasma btn-chico' data-qr-atajo='" + esc(urlWa) + "'>Mi WhatsApp</button>" : "") +
      ((sitio.config && sitio.config.pago_mp) ? "<button type='button' class='btn btn-fantasma btn-chico' data-qr-atajo='" + esc(sitio.config.pago_mp) + "'>Mi link de Mercado Pago</button>" : "") +
      "</div>" +
      "<div class='qr-previa-zona'><canvas id='qr-previa' width='200' height='200'></canvas><p class='p-ayuda' id='qr-estado'>Vista previa en vivo: se actualiza cuando escribís el destino.</p></div>" +
      "<button class='btn btn-primario' id='qr-guardar' type='button'>Guardar QR</button></div>" +
      "<div class='p-bloque'><h3>Guardados</h3><div id='qr-lista'><p class='p-vacio'>Cargando…</p></div></div>";
    try { await cargarLibQR(); }
    catch (e) { document.getElementById("qr-estado").textContent = "No se pudo cargar el generador de QR. Revisá tu conexión."; return; }
    var previa = document.getElementById("qr-previa"), dest = document.getElementById("qr-destino");
    function pintarPrevia() {
      var t = dest.value.trim();
      if (!t) return;
      try { dibujarQR(previa, t, 264); }
      catch (e2) { document.getElementById("qr-estado").textContent = "Ese destino es demasiado largo para un QR."; }
    }
    dest.addEventListener("input", pintarPrevia);
    pintarPrevia();
    cont.querySelectorAll("[data-qr-atajo]").forEach(function (b) {
      b.addEventListener("click", function () { dest.value = b.dataset.qrAtajo; pintarPrevia(); });
    });
    document.getElementById("qr-guardar").addEventListener("click", async function () {
      var nombre = document.getElementById("qr-nombre").value.trim();
      var destino = dest.value.trim();
      var est = document.getElementById("qr-estado");
      if (!nombre) { est.textContent = "Ponele un nombre al QR."; return; }
      if (!destino) { est.textContent = "Falta el destino."; return; }
      var r = await TW.sb.from("qrs").insert({ sitio_id: sitio.id, nombre: nombre, destino: destino });
      est.textContent = r.error ? "No se pudo guardar: " + r.error.message : "Guardado. Ya está en tu lista.";
      if (!r.error) { document.getElementById("qr-nombre").value = ""; cargarListaQR(); }
    });
    cargarListaQR();
  }
  async function cargarListaQR() {
    var zona = document.getElementById("qr-lista");
    if (!zona) return;
    var r = await TW.sb.from("qrs").select("*").eq("sitio_id", sitio.id).order("creado", { ascending: false });
    var filas = r.data || [];
    if (!filas.length) { zona.innerHTML = "<p class='p-vacio'>Todavía no guardaste ningún QR.</p>"; return; }
    zona.innerHTML = "<div class='p-lista'>" + filas.map(function (q) {
      return "<div class='p-fila-lista'><canvas class='qr-mini' data-qr-txt='" + esc(q.destino) + "' width='72' height='72'></canvas>" +
        "<div class='crece'><strong>" + esc(q.nombre) + "</strong><div class='detalle'>" + esc(q.destino) + "</div></div>" +
        "<button class='btn btn-fantasma' data-qr-bajar='" + q.id + "'>Descargar</button>" +
        "<span class='qr-cobrar'><select data-qr-serv='" + q.id + "'>" + SERVICIOS_QR.map(function (s) { return "<option value='" + s + "'>" + s + "</option>"; }).join("") + "</select>" +
        "<button class='btn btn-fantasma' data-qr-cobrar='" + q.id + "'>Usar para cobrar</button></span>" +
        "<button class='btn btn-fantasma' data-qr-quitar='" + q.id + "'>Quitar</button></div>";
    }).join("") + "</div><p class='p-ayuda' id='qr-lista-estado'></p>";
    zona.querySelectorAll("canvas.qr-mini").forEach(function (cv) {
      try { dibujarQR(cv, cv.dataset.qrTxt, 144); } catch (e) {}
    });
    zona.querySelectorAll("[data-qr-bajar]").forEach(function (b) {
      b.addEventListener("click", function () {
        var q = filas.find(function (x) { return x.id === b.dataset.qrBajar; });
        var cv = document.createElement("canvas");
        dibujarQR(cv, q.destino, 1024);
        var a = document.createElement("a");
        a.href = cv.toDataURL("image/png");
        a.download = (q.nombre || "qr").replace(/[^\wáéíóúñ -]+/gi, "").trim().replace(/\s+/g, "-").toLowerCase() + ".png";
        a.click();
      });
    });
    zona.querySelectorAll("[data-qr-cobrar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var q = filas.find(function (x) { return x.id === b.dataset.qrCobrar; });
        var serv = zona.querySelector("[data-qr-serv='" + q.id + "']").value;
        var est = document.getElementById("qr-lista-estado");
        b.disabled = true;
        est.textContent = "Subiendo el QR a tus medios de cobro…";
        try {
          var cv = document.createElement("canvas");
          dibujarQR(cv, q.destino, 1024);
          var blob = await new Promise(function (res) { cv.toBlob(res, "image/png"); });
          var archivo = new File([blob], "qr-cobro.png", { type: "image/png" });
          var datos = await subirCloudinary(archivo, false, { max: 1024 });
          var lista = TW.metodosDeSitio(sitio.config);
          lista.push({ servicio: serv, pais: TW.PAISES.INT.servicios.indexOf(serv) >= 0 ? "INT" : ((sitio.config && sitio.config.pais) || "AR"), tipo: "qr", url: datos.secure_url });
          var cfg = Object.assign({}, sitio.config || {}, { metodos_pago: lista, pago_mp: null, pago_paypal: null, pago_qr: null, pagos_qr: null });
          var r = await TW.sb.from("sitios").update({ config: cfg }).eq("id", sitio.id).select().maybeSingle();
          if (r.error) throw new Error(r.error.message);
          sitio = r.data;
          est.textContent = "Listo: «" + q.nombre + "» quedó como QR de " + serv + " en tus medios de cobro (lo ves en Mi sitio).";
        } catch (e) { est.textContent = "No se pudo: " + e.message; b.disabled = false; }
      });
    });
    zona.querySelectorAll("[data-qr-quitar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        await TW.sb.from("qrs").delete().eq("id", b.dataset.qrQuitar);
        cargarListaQR();
      });
    });
  }

  // ============================================================ subida a Cloudinary
  // Pide la firma al servidor (api/firmar-subida.js) y sube directo.
  async function subirCloudinary(archivo, privado, opciones) {
    var sesion = await TW.sb.auth.getSession();
    var token = sesion.data.session.access_token;
    var tipoRes = archivo.type.indexOf("image/") === 0 ? "image"
      : (archivo.type.indexOf("video/") === 0 || archivo.type.indexOf("audio/") === 0) ? "video" : "raw";
    if (tipoRes === "image" && TW.comprimirImagen) {
      archivo = await TW.comprimirImagen(archivo, (opciones && opciones.max) || 1600);
    }
    var r = await fetch("/api/firmar-subida", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: JSON.stringify({ privado: !!privado, resource_type: tipoRes, para_plan: !!(opciones && opciones.paraPlan), sitio_id: (opciones && opciones.paraPlan) ? null : (sitio ? sitio.id : null) })
    });
    if (!r.ok) throw new Error("El servidor no firmó la subida");
    var firma = await r.json();
    var fd = new FormData();
    fd.append("file", archivo);
    fd.append("api_key", firma.api_key);
    fd.append("timestamp", firma.timestamp);
    fd.append("signature", firma.signature);
    fd.append("folder", firma.folder);
    if (firma.type) fd.append("type", firma.type);
    var up = await fetch("https://api.cloudinary.com/v1_1/" + firma.cloud + "/" + tipoRes + "/upload", { method: "POST", body: fd });
    var datos = await up.json();
    if (!up.ok) throw new Error(datos.error ? datos.error.message : "La subida falló");
    return datos; // { public_id, secure_url, resource_type, ... }
  }

  // ============================================================ CRUD generico
  var CFG = {
    productos: {
      titulo: "Productos", tabla: "productos", orden: "orden", nuevoTexto: "Nuevo producto",
      tipos: ["fisico", "digital"], gestionCategorias: true,
      dosColumnas: true, colLado: ["Estado", "Venta y entrega", "Avanzado"],
      bajada: "Físicos y digitales. Si el producto es digital, cargá su entrega en la tarjeta «Archivo del producto digital» del formulario: gratis queda pública y pago queda privado, y la descarga se habilita sola cuando aprobás el comprobante. Los digitales se pagan por adelantado; los físicos se venden por WhatsApp con carrito (confirmás el stock antes de cobrar), salvo que habilites el pago anticipado en Mi sitio → Tienda o en un ítem puntual con su interruptor. Las categorías que uses quedan guardadas para reutilizarlas; con stock, el sitio avisa «últimas unidades» y «agotado» solo; la oferta flash muestra cuenta regresiva en tu sitio.",
      archivo: { campoUrl: "entrega_url", campoId: "entrega_cloudinary_id", privadoSegunPrecio: true, titulo: "Archivo del producto digital" },
      campos: [
        { k: "nombre", et: "Nombre", tipo: "text", seccion: "Lo básico" },
        { k: "slug", et: "Dirección (slug)", tipo: "text", ph: "Vacío = se genera desde el nombre", desc: "La parte final de la dirección pública. Solo letras minúsculas, números y guiones; si la dejás vacía se arma sola desde el nombre." },
        { k: "tipo", et: "Tipo", tipo: "select", opciones: [["fisico", "Físico"], ["digital", "Digital"]] },
        { k: "categoria", et: "Categoría", tipo: "categoria" },
        { k: "descripcion", et: "Descripción", tipo: "textarea", md: true },
        { k: "imagen_url", et: "Imagen principal", tipo: "imagen", grande: true, max: 1200, ayuda: "Tamaño sugerido: 1200 × 1200 px. Subila y se comprime sola (buena calidad, poco peso)." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "galeria", et: "Más imágenes (galería del detalle)", tipo: "galeria", max: 9, soloTipo: ["fisico", "digital"], ayuda: "La imagen principal + hasta 9 más: máximo 10 imágenes por producto." },
        { k: "precio", et: "Precio (vacío = a consultar)", tipo: "number", seccion: "Precio y stock" },
        { k: "precio_oferta", et: "Precio de oferta (opcional)", tipo: "number" },
        { k: "precio_usd", et: "Precio internacional en dólares (opcional)", tipo: "number", desc: "El precio EXACTO que paga un comprador del exterior con PayPal, en dólares. Cargalo más alto que la conversión si querés cubrir las comisiones de PayPal. Si lo dejás vacío, el cobro en dólares se convierte solo desde tu precio según la cotización de tu tienda." },
        { k: "flash", et: "Oferta flash", tipo: "switch", virtual: true, clase: "es-flash", desc: "La oferta muestra cuenta regresiva en tu sitio hasta la fecha de fin que elijas." },
        { k: "oferta_hasta", et: "La oferta flash termina", tipo: "fecha" },
        { k: "stock", et: "Stock total (vacío = sin control de stock)", tipo: "number", soloTipo: ["fisico"] },
        { k: "variantes", et: "Talles y stock por talle", tipo: "talles2", soloTipo: ["fisico"] },
        { k: "colores", et: "Colores y stock por color", tipo: "colores", soloTipo: ["fisico"] },
        { k: "destacado", et: "Destacado en la vidriera", tipo: "switch", clase: "es-destacado", desc: "El producto aparece en la sección de destacados de tu sitio.", seccion: "Venta y entrega" },
        { k: "pago_anticipado", et: "Permitir el pago anticipado en este ítem", tipo: "switch", soloTipo: ["fisico"], desc: "Si tu sitio vende los físicos y servicios solo por WhatsApp, con esto este ítem puntual sí muestra el pago por adelantado (link de pago y métodos)." },
        { k: "boton_texto", et: "Texto del botón de este servicio (opcional)", tipo: "text", soloTipo: ["servicio"], ph: "Vacío = el de tu sitio", desc: "El botón principal del servicio abre WhatsApp: «Pedir presupuesto», «Reservar turno»… Si lo dejás vacío usa el texto de tu sitio (Mi sitio → Tienda), y si tampoco cargaste uno, «Consultar por WhatsApp»." },
        { k: "entrega_url", et: "Link de descarga (solo digitales gratis)", tipo: "text", soloTipo: ["digital"], desc: "El link que descarga el cliente de un digital gratuito. Con «Subir archivo» se completa solo; el archivo de un digital pago se entrega solo al aprobarse el pago, sin que toques nada." },
        { k: "entrega_cloudinary_id", tipo: "oculto" },
        { k: "link_pago", et: "Link de pago (Mercado Pago, Stripe…)", tipo: "text" },
        { k: "pagos_modo", et: "Métodos de pago de este ítem", tipo: "select", opciones: [["sitio", "Los del sitio (generales)"], ["propios", "Personalizados (solo los de este ítem)"], ["ambos", "Los del sitio + personalizados"]], def: "sitio" },
        { k: "metodos_pago", et: "Métodos personalizados", tipo: "metodos" },
        { k: "instrucciones_pago", et: "Instrucciones de pago (opcional)", tipo: "textarea", md: true },
        { k: "pago_auto", et: "Pago automático con Mercado Pago / PayPal", tipo: "switch", def: true, desc: "Si tu tienda tiene Mercado Pago o PayPal conectados (Mi sitio → Tienda y cobros), el comprador paga este ítem con el botón automático dentro de «Pagar» y el acceso se activa solo. Apagalo para cobrar este ítem únicamente con tus métodos manuales y comprobante." },
        { k: "pp_activo", et: "Acepta PayPal", tipo: "switch", def: true, desc: "Apagalo si no querés vender este ítem al exterior con PayPal (por ejemplo, un producto físico que no enviás fuera del país, o un servicio que solo prestás local). Mercado Pago y tus métodos manuales no se afectan." },
        { k: "mp_activo", et: "Acepta Mercado Pago", tipo: "switch", def: true, desc: "Apagalo si no querés vender este ítem con el botón automático de Mercado Pago (por ejemplo, un producto físico que preferís coordinar primero, o un servicio que solo prestás con seña por otro medio). PayPal y tus métodos manuales no se afectan." },
                { k: "estilo_pagina", et: "Estilo de la página", tipo: "select", def: "clasica", seccion: "Landing de ventas", opciones: [["clasica", "Clásica"], ["landing", "Landing de ventas (alta conversión)"]], desc: "La landing de ventas es la página larga que convierte: promesa, beneficios, qué incluye, testimonios, garantía, preguntas frecuentes y el botón de compra repetido al final. Solo se aplica en planes Premium y Pro; en Básico se muestra la clásica. Los campos de abajo solo se ven si elegís la landing." },
        { k: "landing_promesa", et: "Promesa (titular de venta)", tipo: "text", ph: "Ej.: Aprendé a crear tu primer servidor mágico en 7 días", desc: "La frase grande que va bajo el título: el resultado concreto que promete este ítem." },
        { k: "landing_ver_beneficios", et: "Mostrar beneficios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_beneficios", et: "Beneficios (uno por línea)", tipo: "textarea", ph: "Ej.: Un método claro, sin vueltas\nAcompañamiento en el grupo" },
        { k: "landing_ver_incluye", et: "Mostrar qué incluye", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_incluye", et: "Qué incluye (uno por línea)", tipo: "textarea", ph: "Ej.: El material completo en PDF\nAcceso de por vida" },
        { k: "landing_ver_garantia", et: "Mostrar garantía", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_garantia", et: "Garantía en palabras (opcional)", tipo: "textarea", ph: "Ej.: Si en 7 días sentís que no es para vos, me escribís y te devuelvo la plata." },
        { k: "landing_ver_testimonios", et: "Mostrar testimonios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_testimonios", et: "Testimonios de este ítem (opcional)", tipo: "testimonios", desc: "Testimonios reales de tus clientes: el texto, el nombre y, si tenés, su foto. Sin foto se muestran sus iniciales." },
        { k: "landing_ver_faq", et: "Mostrar preguntas frecuentes", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_faq", et: "Preguntas frecuentes (opcional)", tipo: "textarea", desc: "Una pregunta por bloque, separadas por una línea en blanco: primero la pregunta y abajo la respuesta." },
        { k: "seo_titulo", et: "Título SEO (opcional)", tipo: "text", ph: "Vacío = el nombre + el de tu sitio", desc: "El título que muestran Google y las vistas previas al compartir (WhatsApp, Facebook).", seccion: "Avanzado" },
        { k: "seo_descripcion", et: "Descripción corta SEO (opcional)", tipo: "textarea", ph: "Vacío = el comienzo de la descripción", desc: "La frase que acompaña al título al compartir y en Google (unas 160 letras). Si la dejás vacía, se arma sola desde la descripción." },
        { k: "og_imagen_url", et: "Imagen para compartir (opcional)", tipo: "imagen", max: 1200, desc: "La imagen de la vista previa al compartir el enlace (WhatsApp, Facebook) y en Google. Vacío = la imagen principal del ítem. Sugerida: 1200 × 630 y liviana (menos de 300 KB)." },
        { k: "publicado", et: "Publicado", tipo: "switch", def: true, seccion: "Estado", desc: "Visible en tu sitio. Apagado, queda como borrador y solo lo ves vos." }
      ],
      resumen: function (x) {
        var st = TW.stockTotalProd(x);
        return TW.precio(x.precio_oferta != null && x.precio != null && Number(x.precio_oferta) < Number(x.precio) ? x.precio_oferta : x.precio, monSitio()) +
          (x.precio_oferta != null && x.precio != null && Number(x.precio_oferta) < Number(x.precio) ? " · OFERTA" : "") +
          (x.categoria ? " · " + x.categoria : "") +
          (st !== null ? (st <= 0 ? " · SIN STOCK" : " · stock " + st) : "") +
          (x.destacado ? " · destacado" : "") + (x.publicado ? "" : " · borrador");
      }
    },
    servicios: {
      titulo: "Servicios", tabla: "productos", orden: "orden", nuevoTexto: "Nuevo servicio",
      dosColumnas: true, colLado: ["Estado", "Venta y entrega", "Avanzado"], tipos: ["servicio"], claveLimite: "servicios", gestionCategorias: true, gestionTurnos: true,
      bajada: "Lo que ofrecés por encargo o con turno: consultas, sesiones, trabajos a medida. Los servicios no entran al carrito. Qué hace su botón principal se configura en cada servicio, en la sección «Botón principal»: abrir WhatsApp o, si el servicio acepta turnos, abrir el calendario para reservar con pago o coordinar por WhatsApp. Las reservas llegan a la pestaña Turnos.",
      campos: [
        { k: "nombre", et: "Nombre", tipo: "text", seccion: "Lo básico" },
        { k: "slug", et: "Dirección (slug)", tipo: "text", ph: "Vacío = se genera desde el nombre", desc: "La parte final de la dirección pública. Solo letras minúsculas, números y guiones; si la dejás vacía se arma sola desde el nombre." },
        { k: "categoria", et: "Categoría", tipo: "categoria" },
        { k: "descripcion", et: "Descripción", tipo: "textarea", md: true },
        { k: "imagen_url", et: "Imagen principal", tipo: "imagen", grande: true, max: 1200, ayuda: "Tamaño sugerido: 1200 × 1200 px. Subila y se comprime sola (buena calidad, poco peso)." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "precio", et: "Precio (vacío = a consultar)", tipo: "number", seccion: "Precio y stock" },
        { k: "precio_oferta", et: "Precio de oferta (opcional)", tipo: "number" },
        { k: "precio_usd", et: "Precio internacional en dólares (opcional)", tipo: "number", desc: "El precio EXACTO que paga un comprador del exterior con PayPal, en dólares. Cargalo más alto que la conversión si querés cubrir las comisiones de PayPal. Si lo dejás vacío, el cobro en dólares se convierte solo desde tu precio según la cotización de tu tienda." },
        { k: "flash", et: "Oferta flash", tipo: "switch", virtual: true, clase: "es-flash", desc: "La oferta muestra cuenta regresiva en tu sitio hasta la fecha de fin que elijas." },
        { k: "oferta_hasta", et: "La oferta flash termina", tipo: "fecha" },
        { k: "turnos", et: "Acepta reservas de turnos", tipo: "switch", seccion: "Turnos", desc: "Con las reservas activas, el cliente reserva desde el calendario de turnos: los días, los horarios y la duración de cada turno se cargan con el botón «Gestionar turnos» de esta misma caja. El selector de «Botón principal» se adapta a este tilde: decide si la reserva se paga o se coordina por WhatsApp." },
        { k: "boton_texto", et: "Texto del botón principal (opcional)", tipo: "text", ph: "Vacío = el de tu sitio", seccion: "Botón principal", desc: "Lo que dice el botón grande del servicio: «Reservar turno», «Pedir presupuesto»… Si lo dejás vacío usa el texto de tu sitio (Mi sitio → Tienda), y si tampoco cargaste uno, «Consultar por WhatsApp»." },
        { k: "turnos_modo", et: "Qué hace el botón principal", tipo: "select", def: "pago", opciones: [["pago", "Reservar turno: calendario, pago y comprobante"], ["whatsapp", "Coordinar por WhatsApp: calendario y mensaje"], ["directo", "Solo WhatsApp, sin calendario"]], desc: "Es la única decisión de cobro del servicio: si el modo dice pago, se cobra; si dice WhatsApp, no. Las opciones se adaptan a si el servicio usa turnos o no (abajo del selector te lo indica)." },
        { k: "destacado", et: "Destacado en la vidriera", tipo: "switch", clase: "es-destacado", desc: "El servicio aparece en la sección de destacados de tu sitio.", seccion: "Venta y entrega" },
        { k: "link_pago", et: "Link de pago (Mercado Pago, Stripe…)", tipo: "text" },
        { k: "pagos_modo", et: "Métodos de pago de este ítem", tipo: "select", opciones: [["sitio", "Los del sitio (generales)"], ["propios", "Personalizados (solo los de este ítem)"], ["ambos", "Los del sitio + personalizados"]], def: "sitio" },
        { k: "metodos_pago", et: "Métodos personalizados", tipo: "metodos" },
        { k: "instrucciones_pago", et: "Instrucciones de pago (opcional)", tipo: "textarea", md: true },
        { k: "pago_auto", et: "Pago automático con Mercado Pago / PayPal", tipo: "switch", def: true, desc: "Si tu tienda tiene Mercado Pago o PayPal conectados (Mi sitio → Tienda y cobros), el comprador paga este ítem con el botón automático dentro de «Pagar» y el acceso se activa solo. Apagalo para cobrar este ítem únicamente con tus métodos manuales y comprobante." },
        { k: "pp_activo", et: "Acepta PayPal", tipo: "switch", def: true, desc: "Apagalo si no querés vender este ítem al exterior con PayPal (por ejemplo, un producto físico que no enviás fuera del país, o un servicio que solo prestás local). Mercado Pago y tus métodos manuales no se afectan." },
        { k: "mp_activo", et: "Acepta Mercado Pago", tipo: "switch", def: true, desc: "Apagalo si no querés vender este ítem con el botón automático de Mercado Pago (por ejemplo, un producto físico que preferís coordinar primero, o un servicio que solo prestás con seña por otro medio). PayPal y tus métodos manuales no se afectan." },
                { k: "estilo_pagina", et: "Estilo de la página", tipo: "select", def: "clasica", seccion: "Landing de ventas", opciones: [["clasica", "Clásica"], ["landing", "Landing de ventas (alta conversión)"]], desc: "La landing de ventas es la página larga que convierte: promesa, beneficios, qué incluye, testimonios, garantía, preguntas frecuentes y el botón de compra repetido al final. Solo se aplica en planes Premium y Pro; en Básico se muestra la clásica. Los campos de abajo solo se ven si elegís la landing." },
        { k: "landing_promesa", et: "Promesa (titular de venta)", tipo: "text", ph: "Ej.: Aprendé a crear tu primer servidor mágico en 7 días", desc: "La frase grande que va bajo el título: el resultado concreto que promete este ítem." },
        { k: "landing_ver_beneficios", et: "Mostrar beneficios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_beneficios", et: "Beneficios (uno por línea)", tipo: "textarea", ph: "Ej.: Un método claro, sin vueltas\nAcompañamiento en el grupo" },
        { k: "landing_ver_incluye", et: "Mostrar qué incluye", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_incluye", et: "Qué incluye (uno por línea)", tipo: "textarea", ph: "Ej.: El material completo en PDF\nAcceso de por vida" },
        { k: "landing_ver_garantia", et: "Mostrar garantía", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_garantia", et: "Garantía en palabras (opcional)", tipo: "textarea", ph: "Ej.: Si en 7 días sentís que no es para vos, me escribís y te devuelvo la plata." },
        { k: "landing_ver_testimonios", et: "Mostrar testimonios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_testimonios", et: "Testimonios de este ítem (opcional)", tipo: "testimonios", desc: "Testimonios reales de tus clientes: el texto, el nombre y, si tenés, su foto. Sin foto se muestran sus iniciales." },
        { k: "landing_ver_faq", et: "Mostrar preguntas frecuentes", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_faq", et: "Preguntas frecuentes (opcional)", tipo: "textarea", desc: "Una pregunta por bloque, separadas por una línea en blanco: primero la pregunta y abajo la respuesta." },
        { k: "seo_titulo", et: "Título SEO (opcional)", tipo: "text", ph: "Vacío = el nombre + el de tu sitio", desc: "El título que muestran Google y las vistas previas al compartir (WhatsApp, Facebook).", seccion: "Avanzado" },
        { k: "seo_descripcion", et: "Descripción corta SEO (opcional)", tipo: "textarea", ph: "Vacío = el comienzo de la descripción", desc: "La frase que acompaña al título al compartir y en Google (unas 160 letras). Si la dejás vacía, se arma sola desde la descripción." },
        { k: "og_imagen_url", et: "Imagen para compartir (opcional)", tipo: "imagen", max: 1200, desc: "La imagen de la vista previa al compartir el enlace (WhatsApp, Facebook) y en Google. Vacío = la imagen principal del ítem. Sugerida: 1200 × 630 y liviana (menos de 300 KB)." },
        { k: "publicado", et: "Publicado", tipo: "switch", def: true, seccion: "Estado", desc: "Visible en tu sitio. Apagado, queda como borrador y solo lo ves vos." }
      ],
      resumen: function (x) {
        return TW.precio(x.precio_oferta != null && x.precio != null && Number(x.precio_oferta) < Number(x.precio) ? x.precio_oferta : x.precio, monSitio()) +
          (x.precio_oferta != null && x.precio != null && Number(x.precio_oferta) < Number(x.precio) ? " · OFERTA" : "") +
          (x.categoria ? " · " + x.categoria : "") +
          (x.destacado ? " · destacado" : "") + (x.publicado ? "" : " · borrador");
      }
    },
    articulos: {
      titulo: "Artículos", tabla: "articulos", orden: "creado", nuevoTexto: "Nuevo artículo",
      bajada: "Tu blog. El cuerpo acepta Markdown simple: **negrita**, *itálica*, [enlaces](url) y listas con guión.",
      campos: [
        { k: "titulo", et: "Título", tipo: "text" },
        { k: "slug", et: "Dirección (slug)", tipo: "text" },
        { k: "extracto", et: "Extracto", tipo: "textarea", md: true },
        { k: "cuerpo", et: "Cuerpo", tipo: "textarea-grande", md: true },
        { k: "imagen_url", et: "Imagen", tipo: "imagen", max: 1600, ayuda: "Tamaño sugerido: 1600 × 900 px. Subila y se comprime sola (buena calidad, poco peso)." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "seo_titulo", et: "Título SEO (opcional)", tipo: "text", ph: "Vacío = el título + el de tu sitio", desc: "El título que muestran Google y las vistas previas al compartir (WhatsApp, Facebook)." },
        { k: "seo_descripcion", et: "Descripción corta SEO (opcional)", tipo: "textarea", ph: "Vacío = el extracto", desc: "La frase que acompaña al título al compartir y en Google (unas 160 letras). Si la dejás vacía, se usa el extracto." },
        { k: "og_imagen_url", et: "Imagen para compartir (opcional)", tipo: "imagen", max: 1200, desc: "La imagen de la vista previa al compartir el enlace (WhatsApp, Facebook) y en Google. Vacío = la imagen del artículo. Sugerida: 1200 × 630 y liviana (menos de 300 KB)." },
        { k: "publicado", et: "Publicado", tipo: "check", def: true }
      ],
      resumen: function (x) { return x.publicado ? "Publicado" : "Borrador"; }
    },
    promociones: {
      titulo: "Promociones", tabla: "promociones", orden: "orden", nuevoTexto: "Nueva promoción",
      bajada: "Avisos y publicidad de tu sitio: lanzamientos, descuentos, eventos.",
      campos: [
        { k: "titulo", et: "Título", tipo: "text" },
        { k: "descripcion", et: "Descripción", tipo: "textarea", md: true },
        { k: "imagen_url", et: "Imagen", tipo: "imagen", max: 1600, ayuda: "Tamaño sugerido: 1600 × 900 px. Subila y se comprime sola (buena calidad, poco peso)." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "link", et: "Enlace", tipo: "text" },
        { k: "orden", et: "Orden", tipo: "number" },
        { k: "activa", et: "Activa", tipo: "check", def: true }
      ],
      resumen: function (x) { return x.activa ? "Activa" : "Apagada"; }
    },
    documentos: {
      titulo: "Documentos", tabla: "documentos", orden: "creado", nuevoTexto: "Nuevo documento",
      bajada: "Tu repositorio. Precio 0 = gratis, con URL pública. Con precio, subí el archivo como privado y se entrega solo a quien tenga acceso, con enlace temporal.",
      archivo: { campoUrl: "url_publica", campoId: "cloudinary_id", privadoSegunPrecio: true, titulo: "Archivo del documento" },
      campos: [
        { k: "titulo", et: "Título", tipo: "text" },
        { k: "slug", et: "Dirección (slug)", tipo: "text", ph: "Vacío = se genera desde el título", desc: "La parte final de la dirección pública. Solo letras minúsculas, números y guiones; si la dejás vacía se arma sola desde el título." },
        { k: "descripcion", et: "Descripción", tipo: "textarea", md: true },
        { k: "imagen_url", et: "Imagen de portada", tipo: "imagen", max: 1200, ayuda: "Se muestra grande en el detalle del documento y como miniatura en la lista." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "precio", et: "Precio (0 = gratis)", tipo: "number", def: 0 },
        { k: "precio_usd", et: "Precio internacional en dólares (opcional)", tipo: "number", desc: "El precio EXACTO que paga un comprador del exterior con PayPal, en dólares. Cargalo más alto que la conversión si querés cubrir las comisiones de PayPal. Si lo dejás vacío, el cobro en dólares se convierte solo desde tu precio según la cotización de tu tienda." },
        { k: "link_pago", et: "Link de pago", tipo: "text" },
        { k: "pagos_modo", et: "Métodos de pago de este documento", tipo: "select", opciones: [["sitio", "Los del sitio (generales)"], ["propios", "Personalizados (solo los de este documento)"], ["ambos", "Los del sitio + personalizados"]], def: "sitio" },
        { k: "metodos_pago", et: "Métodos personalizados", tipo: "metodos" },
        { k: "instrucciones_pago", et: "Instrucciones de pago (opcional)", tipo: "textarea", md: true },
        { k: "pago_auto", et: "Pago automático con Mercado Pago / PayPal", tipo: "switch", def: true, desc: "Si tu tienda tiene Mercado Pago o PayPal conectados (Mi sitio → Tienda y cobros), el comprador paga este ítem con el botón automático dentro de «Pagar» y el acceso se activa solo. Apagalo para cobrar este ítem únicamente con tus métodos manuales y comprobante." },
                { k: "estilo_pagina", et: "Estilo de la página", tipo: "select", def: "clasica", seccion: "Landing de ventas", opciones: [["clasica", "Clásica"], ["landing", "Landing de ventas (alta conversión)"]], desc: "La landing de ventas es la página larga que convierte: promesa, beneficios, qué incluye, testimonios, garantía, preguntas frecuentes y el botón de compra repetido al final. Solo se aplica en planes Premium y Pro; en Básico se muestra la clásica. Los campos de abajo solo se ven si elegís la landing." },
        { k: "landing_promesa", et: "Promesa (titular de venta)", tipo: "text", ph: "Ej.: Aprendé a crear tu primer servidor mágico en 7 días", desc: "La frase grande que va bajo el título: el resultado concreto que promete este ítem." },
        { k: "landing_ver_beneficios", et: "Mostrar beneficios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_beneficios", et: "Beneficios (uno por línea)", tipo: "textarea", ph: "Ej.: Un método claro, sin vueltas\nAcompañamiento en el grupo" },
        { k: "landing_ver_incluye", et: "Mostrar qué incluye", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_incluye", et: "Qué incluye (uno por línea)", tipo: "textarea", ph: "Ej.: El material completo en PDF\nAcceso de por vida" },
        { k: "landing_ver_garantia", et: "Mostrar garantía", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_garantia", et: "Garantía en palabras (opcional)", tipo: "textarea", ph: "Ej.: Si en 7 días sentís que no es para vos, me escribís y te devuelvo la plata." },
        { k: "landing_ver_testimonios", et: "Mostrar testimonios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_testimonios", et: "Testimonios de este ítem (opcional)", tipo: "testimonios", desc: "Testimonios reales de tus clientes: el texto, el nombre y, si tenés, su foto. Sin foto se muestran sus iniciales." },
        { k: "landing_ver_faq", et: "Mostrar preguntas frecuentes", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_faq", et: "Preguntas frecuentes (opcional)", tipo: "textarea", desc: "Una pregunta por bloque, separadas por una línea en blanco: primero la pregunta y abajo la respuesta." },
        { k: "seo_titulo", et: "Título SEO (opcional)", tipo: "text", ph: "Vacío = el nombre + el de tu sitio", desc: "El título que muestran Google y las vistas previas al compartir (WhatsApp, Facebook)." },
        { k: "seo_descripcion", et: "Descripción corta SEO (opcional)", tipo: "textarea", ph: "Vacío = el comienzo de la descripción", desc: "La frase que acompaña al título al compartir y en Google (unas 160 letras). Si la dejás vacía, se arma sola desde la descripción." },
        { k: "og_imagen_url", et: "Imagen para compartir (opcional)", tipo: "imagen", max: 1200, desc: "La imagen de la vista previa al compartir el enlace (WhatsApp, Facebook) y en Google. Vacío = la imagen principal del ítem. Sugerida: 1200 × 630 y liviana (menos de 300 KB)." },
        { k: "url_publica", et: "URL pública (solo documentos gratis)", tipo: "text" },
        { k: "cloudinary_id", et: "ID de Cloudinary (documentos pagos)", tipo: "text" },
        { k: "publicado", et: "Publicado", tipo: "check", def: true }
      ],
      resumen: function (x) { return Number(x.precio) === 0 ? "Gratis" : TW.precio(x.precio, monSitio()); }
    },
    cursos: {
      titulo: "Cursos y talleres", tabla: "cursos", orden: "creado", nuevoTexto: "Nuevo curso",
      bajada: "Cada curso tiene sus lecciones: elegí «Lecciones» en un curso para cargarlas.",
      campos: [
        { k: "titulo", et: "Título", tipo: "text" },
        { k: "slug", et: "Dirección (slug)", tipo: "text", ph: "Vacío = se genera desde el título", desc: "La parte final de la dirección pública. Solo letras minúsculas, números y guiones; si la dejás vacía se arma sola desde el título." },
        { k: "descripcion", et: "Descripción", tipo: "textarea", md: true },
        { k: "aprendizajes", et: "Qué vas a aprender (una línea por resultado)", tipo: "textarea", ph: "Ej.: Crear y cargar tu primer sigilo, paso a paso", desc: "Se muestra en viñetas en la página del curso, antes del precio. Es el bloque que más vende un curso: resultados concretos, uno por línea." },
        { k: "imagen_url", et: "Imagen de portada", tipo: "imagen", max: 1600, ayuda: "Tamaño sugerido: 1600 × 900 px. Subila y se comprime sola (buena calidad, poco peso)." },
        { k: "imagen_alt", et: "Texto alternativo de la imagen (SEO, opcional)", tipo: "text", ph: "Ej.: Grimorio abierto sobre un altar con velas", ayuda: "Lo que Google y los lectores de pantalla leen de la imagen. Si lo dejás vacío, se usa el nombre del ítem." },
        { k: "precio", et: "Precio (vacío = gratis)", tipo: "number" },
        { k: "precio_usd", et: "Precio internacional en dólares (opcional)", tipo: "number", desc: "El precio EXACTO que paga un comprador del exterior con PayPal, en dólares. Cargalo más alto que la conversión si querés cubrir las comisiones de PayPal. Si lo dejás vacío, el cobro en dólares se convierte solo desde tu precio según la cotización de tu tienda." },
        { k: "link_pago", et: "Link de pago de la suscripción", tipo: "text" },
        { k: "pagos_modo", et: "Métodos de pago de este curso", tipo: "select", opciones: [["sitio", "Los del sitio (generales)"], ["propios", "Personalizados (solo los de este curso)"], ["ambos", "Los del sitio + personalizados"]], def: "sitio" },
        { k: "metodos_pago", et: "Métodos personalizados", tipo: "metodos" },
        { k: "instrucciones_pago", et: "Instrucciones de pago (opcional)", tipo: "textarea", md: true },
        { k: "pago_auto", et: "Pago automático con Mercado Pago / PayPal", tipo: "switch", def: true, desc: "Si tu tienda tiene Mercado Pago o PayPal conectados (Mi sitio → Tienda y cobros), el comprador paga este ítem con el botón automático dentro de «Pagar» y el acceso se activa solo. Apagalo para cobrar este ítem únicamente con tus métodos manuales y comprobante." },
                { k: "estilo_pagina", et: "Estilo de la página", tipo: "select", def: "clasica", seccion: "Landing de ventas", opciones: [["clasica", "Clásica"], ["landing", "Landing de ventas (alta conversión)"]], desc: "La landing de ventas es la página larga que convierte: promesa, beneficios, qué incluye, testimonios, garantía, preguntas frecuentes y el botón de compra repetido al final. Solo se aplica en planes Premium y Pro; en Básico se muestra la clásica. Los campos de abajo solo se ven si elegís la landing." },
        { k: "landing_promesa", et: "Promesa (titular de venta)", tipo: "text", ph: "Ej.: Aprendé a crear tu primer servidor mágico en 7 días", desc: "La frase grande que va bajo el título: el resultado concreto que promete este ítem." },
        { k: "landing_ver_beneficios", et: "Mostrar beneficios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_beneficios", et: "Beneficios (uno por línea)", tipo: "textarea", ph: "Ej.: Un método claro, sin vueltas\nAcompañamiento en el grupo" },
        { k: "landing_ver_incluye", et: "Mostrar qué incluye", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_incluye", et: "Qué incluye (uno por línea)", tipo: "textarea", ph: "Ej.: El material completo en PDF\nAcceso de por vida" },
        { k: "landing_ver_garantia", et: "Mostrar garantía", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_garantia", et: "Garantía en palabras (opcional)", tipo: "textarea", ph: "Ej.: Si en 7 días sentís que no es para vos, me escribís y te devuelvo la plata." },
        { k: "landing_ver_testimonios", et: "Mostrar testimonios", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_testimonios", et: "Testimonios de este ítem (opcional)", tipo: "testimonios", desc: "Testimonios reales de tus clientes: el texto, el nombre y, si tenés, su foto. Sin foto se muestran sus iniciales." },
        { k: "landing_ver_faq", et: "Mostrar preguntas frecuentes", tipo: "switch", def: true, desc: "Apagalo para ocultar el bloque sin borrar su contenido." },
        { k: "landing_faq", et: "Preguntas frecuentes (opcional)", tipo: "textarea", desc: "Una pregunta por bloque, separadas por una línea en blanco: primero la pregunta y abajo la respuesta." },
        { k: "seo_titulo", et: "Título SEO (opcional)", tipo: "text", ph: "Vacío = el nombre + el de tu sitio", desc: "El título que muestran Google y las vistas previas al compartir (WhatsApp, Facebook)." },
        { k: "seo_descripcion", et: "Descripción corta SEO (opcional)", tipo: "textarea", ph: "Vacío = el comienzo de la descripción", desc: "La frase que acompaña al título al compartir y en Google (unas 160 letras). Si la dejás vacía, se arma sola desde la descripción." },
        { k: "og_imagen_url", et: "Imagen para compartir (opcional)", tipo: "imagen", max: 1200, desc: "La imagen de la vista previa al compartir el enlace (WhatsApp, Facebook) y en Google. Vacío = la imagen principal del ítem. Sugerida: 1200 × 630 y liviana (menos de 300 KB)." },
        { k: "publicado", et: "Publicado", tipo: "check", def: true }
      ],
      resumen: function (x) { return (x.precio != null ? TW.precio(x.precio, monSitio()) : "Gratis") + (x.publicado ? "" : " · borrador"); },
      // Acceso manual DESDE el editor del curso, con los cupos del
      // plan (2026-12-04): el alumno manual cuenta igual que el que
      // pago en el total de alumnos de la tienda, y la puerta manual
      // tiene su propio sub-cupo. Lo hace cumplir la RPC
      // otorgar_acceso_curso; aca se muestran los contadores.
      bloqueEditor: function (curso) {
        return '<div class="p-bloque" id="curso-acceso"><h3>Acceso manual a este curso</h3>' +
          '<p class="p-ayuda">La página pública de este curso solo vende: no hay botón para pedir acceso. Si querés darle el curso a alguien a mano, escribí su correo — tiene que tener una cuenta en Emprendika — y tocá «Dar acceso».</p>' +
          '<p class="p-ayuda" id="ca-uso">Cargando los cupos de tu plan…</p>' +
          '<div class="ca-dar"><input type="email" id="ca-email" placeholder="correo@ejemplo.com" autocomplete="off">' +
          '<button type="button" class="btn btn-primario" id="ca-dar">Dar acceso</button></div>' +
          '<p class="p-ayuda" id="ca-estado"></p>' +
          '<h4 class="p-seccion-t">Personas con acceso a este curso</h4><div id="ca-lista"></div></div>';
      },
      bloqueEditorWire: function (caja, curso) {
        var lista = caja.querySelector("#ca-lista");
        var estado = caja.querySelector("#ca-estado");
        var uso = caja.querySelector("#ca-uso");
        async function pintarUso() {
          var lim = TW.cfgPlan(sitio.plan || "premium").limites || {};
          var rT = await TW.sb.from("suscripciones").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("estado", "activa");
          var rM = await TW.sb.from("suscripciones").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id).eq("estado", "activa").eq("origen", "manual");
          var f = function (n, l) { return l == null ? n + " (sin límite)" : n + " de " + l; };
          uso.textContent = "Cupos de tu plan " + (sitio.plan || "premium") + ": alumnos en tu tienda: " + f(rT.count || 0, lim.alumnos) + " · accesos manuales usados: " + f(rM.count || 0, lim.manuales) + ".";
        }
        async function cargar() {
          var r = await TW.sb.from("suscripciones").select("id, estado, perfiles(nombre)").eq("curso_id", curso.id).order("creada");
          var rows = (r.data || []).filter(function (s) { return s.estado === "activa" || s.estado === "pendiente"; });
          lista.innerHTML = rows.length ? rows.map(function (s) {
            var nom = (s.perfiles && s.perfiles.nombre) || "Sin nombre";
            var acc = s.estado === "activa"
              ? '<button type="button" class="btn btn-fantasma" data-quitar="' + s.id + '">Quitar acceso</button>'
              : '<button type="button" class="btn btn-primario" data-aprobar="' + s.id + '">Aprobar acceso</button>';
            return '<div class="ca-fila"><span>' + TW.esc(nom) + ' <span class="ca-est">(' + s.estado + ')</span></span>' + acc + "</div>";
          }).join("") : '<p class="p-vacio">Nadie tiene acceso a este curso todavía.</p>';
          lista.querySelectorAll("[data-aprobar]").forEach(function (b) {
            b.addEventListener("click", async function () {
              b.disabled = true;
              await TW.sb.from("suscripciones").update({ estado: "activa", origen: "manual" }).eq("id", b.dataset.aprobar);
              cargar(); pintarUso();
            });
          });
          lista.querySelectorAll("[data-quitar]").forEach(function (b) {
            b.addEventListener("click", async function () {
              b.disabled = true;
              await TW.sb.from("suscripciones").update({ estado: "cancelada" }).eq("id", b.dataset.quitar);
              cargar(); pintarUso();
            });
          });
        }
        caja.querySelector("#ca-dar").addEventListener("click", async function () {
          var inp = caja.querySelector("#ca-email");
          var em = (inp.value || "").trim();
          if (!em) { estado.textContent = "Escribí el correo de la persona."; return; }
          estado.textContent = "Buscando la cuenta…";
          var r = await TW.sb.rpc("otorgar_acceso_curso", { p_curso: curso.id, p_email: em });
          var d = r.data || {};
          if (r.error || !d.ok) { estado.textContent = d.error || "No se pudo dar el acceso."; return; }
          estado.textContent = "Listo: " + (d.nombre || em) + " ya tiene acceso a este curso.";
          inp.value = "";
          cargar(); pintarUso();
        });
        cargar(); pintarUso();
      }
    },
    lecciones: {
      titulo: "Lecciones", tabla: "lecciones", orden: "orden", nuevoTexto: "Nueva lección",
      bajada: "Video, audio, documento o texto. Para video podés pegar el enlace de YouTube o Vimeo (mejor como «no listado») en «URL pública», o subir el archivo abajo. Las vistas previas se ven sin suscripción; el resto del material queda privado y solo lo abren los alumnos del curso, con enlace temporal. El audio se convierte solo a MP3 liviano al entregarse.",
      archivo: { campoUrl: "url_publica", campoId: "cloudinary_id", privadoSegunCheck: "no", titulo: "Archivo de la lección" },
      archivo2: { campoId: "adjunto_cloudinary_id", campoNombre: "adjunto_nombre", campoTipo: "adjunto_tipo", titulo: "Material adjunto de la lección" },
      campos: [
        { k: "titulo", et: "Título", tipo: "text" },
        { k: "tipo", et: "Tipo", tipo: "select", opciones: [["video", "Video"], ["audio", "Audio"], ["documento", "Documento"], ["texto", "Texto"]] },
        { k: "orden", et: "Orden", tipo: "number" },
        { k: "url_publica", et: "URL pública (preview, o enlace de YouTube/Vimeo)", tipo: "text" },
        { k: "cloudinary_id", et: "ID de Cloudinary (lecciones pagas)", tipo: "text" },
        { k: "cuerpo", et: "Texto de la lección (solo tipo texto)", tipo: "textarea-grande", md: true },
        { k: "es_preview", et: "Es vista previa gratuita", tipo: "check" },
        { k: "adjunto_cloudinary_id", tipo: "oculto" },
        { k: "adjunto_nombre", tipo: "oculto" },
        { k: "adjunto_tipo", tipo: "oculto" }
      ],
      resumen: function (x) { return x.tipo + (x.es_preview ? " · preview" : ""); }
    }
  };

  // Quitar una imagen cargada (no solo reemplazarla): delegacion unica
  // para los campos .c-img de los formularios y las fotos de Mi sitio.
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest(".c-quitar-img");
    if (b) {
      var zona = b.closest(".c-img");
      if (zona) {
        var txt = zona.querySelector('input[type="text"]');
        if (txt) { txt.value = ""; txt.dispatchEvent(new Event("input", { bubbles: true })); }
        var prev = zona.querySelector(".c-img-prev");
        if (prev) { prev.hidden = true; prev.removeAttribute("src"); }
      }
      b.hidden = true;
      return;
    }
    var bs = ev.target.closest(".c-quitar-sitio");
    if (bs) {
      var inp = document.getElementById(bs.dataset.quitarUrl);
      if (inp) inp.value = "";
      var blq = bs.closest(".c-imgbloque");
      if (blq) { var im = blq.querySelector("img"); if (im) { im.hidden = true; im.removeAttribute("src"); } }
      bs.hidden = true;
    }
  });

  function campoHtml(c, valor) {
    var v = valor !== undefined && valor !== null ? valor : (c.def !== undefined ? c.def : "");
    if (c.tipo === "oculto") {
      return '<input type="hidden" name="' + c.k + '" value="' + esc(v) + '">';
    }
    if (c.tipo === "check") {
      return '<label class="check"><input type="checkbox" name="' + c.k + '"' + (v ? " checked" : "") + "> " + c.et + "</label>";
    }
    if (c.tipo === "select") {
      return "<label>" + c.et + '<select name="' + c.k + '">' + c.opciones.map(function (o) {
        return '<option value="' + o[0] + '"' + (String(v) === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></label>";
    }
    if (c.tipo === "textarea" || c.tipo === "textarea-grande") {
      if (c.md) {
        var htmlIni = /<\/?[a-z][^>]*>/i.test(String(v)) ? String(v) : TW.md(String(v));
        return '<div class="c-campo">' + c.et +
          '<div class="ql-mount' + (c.tipo === "textarea-grande" ? " grande" : "") + '" data-rico-campo="' + c.k + '">' + htmlIni + "</div>" +
          '<span class="c-ayuda">Escribí y seleccioná el texto para darle formato con los botones de arriba: se ve tal como va a quedar.</span></div>';
      }
      return "<label>" + c.et + '<textarea name="' + c.k + '"' + (c.tipo === "textarea-grande" ? ' class="grande"' : "") + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : "") + ">" + esc(v) + "</textarea>" + (c.desc ? '<span class="c-ayuda">' + c.desc + "</span>" : "") + "</label>";
    }
    if (c.tipo === "fecha") {
      var fv = v ? String(v).slice(0, 16) : "";
      return "<label>" + c.et + '<input type="datetime-local" name="' + c.k + '" value="' + esc(fv) + '"></label>';
    }
    if (c.tipo === "switch") {
      return '<div class="c-switch-fila' + (c.clase ? " " + c.clase : "") + '"><div class="c-switch-info"><span class="c-switch-et">' + c.et + "</span>" +
        (c.desc ? '<span class="c-switch-desc">' + c.desc + "</span>" : "") + "</div>" +
        '<input type="checkbox" class="mod-switch" name="' + c.k + '"' + (v ? " checked" : "") + "></div>";
    }
    if (c.tipo === "categoria") {
      return '<div class="c-campo">' + c.et +
        '<input type="text" name="' + c.k + '" value="' + esc(v) + '" list="dl-categorias" placeholder="Elegí una o escribí una nueva" autocomplete="off">' +
        '<datalist id="dl-categorias"></datalist>' +
        '<span class="c-ayuda">Al guardar, la categoría queda fija para los próximos productos.</span>' +
        '<span class="c-cats" id="cr-cats"></span></div>';
    }
    if (c.tipo === "imagen") {
      if (c.grande) {
        return '<div class="c-campo">' + c.et +
          '<span class="c-img c-slot"><span class="c-slot-chip">Principal</span>' +
          '<label class="c-slot-zona"><img class="c-img-prev" src="' + esc(v) + '" alt=""' + (v ? "" : " hidden") + '>' +
          '<span class="c-slot-vacio"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/></svg><span>Agregar imagen</span><small>Tocá para subirla desde tu dispositivo</small></span>' +
          '<input type="file" class="c-img-file" data-max="' + (c.max || 1600) + '" accept="image/*" hidden></label>' +
          '<button type="button" class="c-quitar-img c-slot-x" aria-label="Quitar imagen"' + (v ? "" : " hidden") + '>×</button>' +
          '<span class="c-slot-pie"><button type="button" class="c-url-toggle" data-url-toggle="">o pegar una URL</button>' +
          '<input type="text" class="c-url-input" name="' + c.k + '" value="' + esc(v) + '" placeholder="https://…" hidden></span></span>' +
          (c.ayuda ? '<span class="c-ayuda">' + c.ayuda + "</span>" : "") +
          '<span class="c-ayuda c-img-estado"></span></div>';
      }
      return '<div class="c-campo">' + c.et +
        '<span class="c-img"><img class="c-mini c-img-prev" src="' + esc(v) + '" alt=""' + (v ? "" : " hidden") + '">' +
        '<label class="btn btn-fantasma c-subir">Subir imagen<input type="file" class="c-img-file" data-max="' + (c.max || 1600) + '" accept="image/*" hidden></label>' +
        '<button type="button" class="c-url-toggle" data-url-toggle="">o pegar una URL</button>' +
        '<button type="button" class="btn btn-fantasma c-quitar-img"' + (v ? "" : " hidden") + '>Quitar</button>' +
        '<input type="text" class="c-url-input" name="' + c.k + '" value="' + esc(v) + '" placeholder="https://…" hidden></span>' +
        (c.ayuda ? '<span class="c-ayuda">' + c.ayuda + "</span>" : "") +
        '<span class="c-ayuda c-img-estado"></span></div>';
    }
    if (c.tipo === "metodos") {
      return '<div class="c-campo">' + c.et +
        '<div class="mt-editor" data-metodos><div class="mt-cards"></div>' +
        '<button type="button" class="btn btn-fantasma btn-chico" data-mt-add>+ Agregar método</button>' +
        '<span class="c-ayuda">' + (c.ayuda || "Los métodos propios de este ítem: se usan según lo que elijas arriba en «Métodos de pago de este ítem» (solo estos, o estos más los de tu sitio).") + '</span></div></div>';
    }
    if (c.tipo === "galeria") {
      return '<div class="c-campo">' + c.et +
        '<div class="g-editor" data-galeria data-g-max="' + (c.max || 8) + '"><div class="g-filas"></div>' +
        '<button type="button" class="btn btn-fantasma btn-chico" data-g-add>+ Agregar imagen</button>' +
        '<span class="c-ayuda">' + (c.ayuda || "Imágenes extra que se ven en la pantalla de detalle, además de la principal.") + '</span></div></div>';
    }
    if (c.tipo === "testimonios") {
      return '<div class="c-campo">' + c.et +
        '<div class="tm-editor" data-testimonios><div class="tm-filas"></div>' +
        '<button type="button" class="btn btn-fantasma btn-chico" data-tm-add>+ Agregar testimonio</button>' +
        '<span class="c-ayuda">' + (c.desc || "") + '</span></div></div>';
    }
    if (c.tipo === "talles2") {
      return '<div class="c-campo">' + c.et +
        '<div class="t-editor" data-talles><div class="t-plantillas" data-t-plantillas></div><div class="t-filas"></div>' +
        '<div class="t-nuevo"><input type="text" data-t-nuevo placeholder="Otro talle (ej: Único)" maxlength="20"><button type="button" class="btn btn-fantasma btn-chico" data-t-add>Agregar talle</button></div>' +
        '<input type="hidden" name="' + c.k + '">' +
        '<span class="c-ayuda">' + (c.ayuda || "Tocá un talle para agregarlo y cargá su stock. El stock total del producto sale de la suma de los talles.") + '</span></div></div>';
    }
    if (c.tipo === "colores") {
      return '<div class="c-campo">' + c.et +
        '<div class="cl-editor" data-colores><div class="cl-plantillas" data-cl-plantillas></div><div class="cl-filas"></div>' +
        '<div class="cl-nuevo"><input type="text" data-cl-nuevo placeholder="Nombre del color (ej: Lila)" maxlength="40"><input type="color" data-cl-hex-nuevo value="#7c4dc4" aria-label="Elegir el tono"><button type="button" class="btn btn-fantasma btn-chico" data-cl-add>Agregar color</button></div>' +
        '<input type="hidden" name="' + c.k + '">' +
        '<span class="c-ayuda">' + (c.ayuda || "Elegí colores de la lista o creá los tuyos. Cada color puede tener su stock; y si abrís «Talles» en un color, ese color usa sus propios talles con su stock (si no, usa los talles generales del producto).") + '</span></div></div>';
    }
    if (c.k === "slug") {
      return "<label>" + c.et + '<span class="p-slug-fila"><input type="text" name="slug" value="' + esc(v) + '" readonly data-slug-input placeholder="' + esc(c.ph || "Se genera desde el nombre") + '">' +
        '<button type="button" class="p-slug-lapiz" data-slug-lapiz data-slug-info="item" title="Editar la dirección" aria-label="Editar la dirección">' + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>' + "</button></span>" +
        (c.desc ? '<span class="c-ayuda">' + c.desc + "</span>" : "") + "</label>";
    }
    return "<label>" + c.et + '<input type="' + (c.tipo === "number" ? "number" : "text") + '" name="' + c.k + '" value="' + esc(v) + '"' + (c.tipo === "number" ? ' step="any" min="0"' : "") + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : "") + ">" + (c.desc ? '<span class="c-ayuda">' + c.desc + "</span>" : "") + "</label>";
  }
  function leerCampos(form, campos) {
    var f = new FormData(form);
    var obj = {};
    campos.forEach(function (c) {
      if (c.virtual) return;
      if (c.tipo === "check" || c.tipo === "switch") { var eSw = form.querySelector('[name="' + c.k + '"]'); if (eSw) obj[c.k] = eSw.checked; }
      else if (c.tipo === "number") { var n = f.get(c.k); obj[c.k] = n === "" || n === null ? null : Number(n); }
      else if (c.tipo === "fecha") { var fv = (f.get(c.k) || "").toString().trim(); obj[c.k] = fv ? new Date(fv).toISOString() : null; }
      else if (c.tipo === "talles") {
        var txt = (f.get(c.k) || "").toString().trim();
        obj[c.k] = txt ? txt.split(",").map(function (par) {
          var p = par.split(":");
          return { t: (p[0] || "").trim(), s: parseInt(p[1], 10) || 0 };
        }).filter(function (x) { return x.t; }) : [];
      }
      else if (c.tipo === "talles2" || c.tipo === "colores") {
        try { obj[c.k] = JSON.parse((f.get(c.k) || "[]").toString()); }
        catch (e3) { obj[c.k] = []; }
      }
      else if (c.tipo === "metodos") {
        var em = form.querySelector("[data-metodos]");
        obj[c.k] = em ? leerMetodosDe(em) : [];
      }
      else if (c.tipo === "galeria") {
        var eg = form.querySelector("[data-galeria] .g-filas");
        obj[c.k] = eg ? leerFilasGaleria(eg) : [];
      }
      else if (c.tipo === "testimonios") {
        var et2 = form.querySelector("[data-testimonios]");
        var listaT = et2 ? leerTestimoniosDe(et2) : [];
        obj[c.k] = listaT.length ? JSON.stringify(listaT) : "";
      }
      else if (c.md) {
        var ed = form.querySelector('[data-rico-campo="' + c.k + '"]');
        obj[c.k] = ed ? (ed._quill ? htmlDeQuill(ed._quill) : ed.innerHTML.trim()) : "";
      }
      else obj[c.k] = (f.get(c.k) || "").toString().trim();
    });
    return obj;
  }

  // Iconos de relleno para las tarjetas sin imagen (trazo, heredan color).
  var ICONOS_MODULO = {
    productos: "<path d='M21 8l-9-5-9 5v8l9 5 9-5V8z'/><path d='M3 8l9 5 9-5'/><path d='M12 13v8'/>",
    articulos: "<path d='M6 3h9l4 4v14H6z'/><path d='M15 3v4h4'/><path d='M9 12h6M9 16h6'/>",
    promociones: "<path d='M19 5L5 19'/><circle cx='7' cy='7' r='3'/><circle cx='17' cy='17' r='3'/>",
    documentos: "<path d='M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z'/>",
    cursos: "<circle cx='12' cy='12' r='9'/><path d='M10 8.5l6 3.5-6 3.5z'/>",
    lecciones: "<path d='M4 6h16M4 12h16M4 18h10'/>",
    audio: "<path d='M9 18V6l10-2v11'/><circle cx='6.5' cy='18' r='2.5'/><circle cx='16.5' cy='15' r='2.5'/>"
  };
  function iconoDe(cfg, x) {
    if (cfg.tabla === "lecciones") {
      if (x.tipo === "video") return ICONOS_MODULO.cursos;
      if (x.tipo === "audio") return ICONOS_MODULO.audio;
      if (x.tipo === "documento") return ICONOS_MODULO.articulos;
      return ICONOS_MODULO.lecciones;
    }
    return ICONOS_MODULO[cfg.tabla] || ICONOS_MODULO.articulos;
  }
  function insigniasDe(cfg, x) {
    var izq = "", der = "";
    if (typeof x.publicado === "boolean") izq = "<span class='p-insignia " + (x.publicado ? "es-ok" : "es-off") + "'>" + (x.publicado ? "Publicado" : "Borrador") + "</span>";
    else if (typeof x.activa === "boolean") izq = "<span class='p-insignia " + (x.activa ? "es-ok" : "es-off") + "'>" + (x.activa ? "Activa" : "Apagada") + "</span>";
    if (cfg.tabla === "productos") {
      var st = TW.stockTotalProd(x);
      if (x.precio_oferta != null && x.precio != null && Number(x.precio_oferta) < Number(x.precio)) der = "<span class='p-insignia es-oferta'>Oferta</span>";
      else if (st !== null && st <= 0) der = "<span class='p-insignia es-alerta'>Sin stock</span>";
    }
    return (izq ? "<span class='p-insignias izq'>" + izq + "</span>" : "") + (der ? "<span class='p-insignias der'>" + der + "</span>" : "");
  }

  // Convierte un textarea comun en editor visual, sincronizando el
  // HTML de vuelta al textarea (para formularios que leen FormData).
  // Editor visual de formato: Quill (CDN, carga perezosa). Reemplaza
  // al editor casero con execCommand, cuyos formatos quedaban
  // «trabados» al saltar de linea y cuyo «quitar formato» fallaba.
  // Quill maneja bien los saltos, los estados de la barra y la
  // limpieza de formato, y entrega HTML limpio.
  var libQuillPedida = null;
  function cargarQuill() {
    if (window.Quill) return Promise.resolve();
    if (!libQuillPedida) {
      libQuillPedida = new Promise(function (res, rej) {
        var l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = "https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.snow.css";
        document.head.appendChild(l);
        var s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.js";
        s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
    }
    return libQuillPedida;
  }
  var OPCIONES_QUILL = {
    theme: "snow",
    placeholder: "Escribí acá…",
    modules: { toolbar: [["bold", "italic", "underline"], [{ header: 3 }], [{ list: "bullet" }], ["link", "clean", "pleca"]] }
  };
  // Pleca ornamental: divisor con linea en degradado y rombo central,
  // como los ornamentos del diseño Premium. Es un embed de bloque de
  // Quill que se guarda como <div class="s-pleca"> y las pantallas
  // publicas lo dibujan con CSS (TW.textoRico conserva esa clase).
  function registrarPleca() {
    if (window.__plecaLista || !window.Quill) return;
    window.__plecaLista = true;
    var BlockEmbed = window.Quill.import("blots/block/embed");
    class PlecaBlot extends BlockEmbed {
      static create(value) {
        var node = super.create();
        node.setAttribute("data-estilo", value || "linea");
        return node;
      }
      static value(node) { return node.getAttribute("data-estilo") || "linea"; }
    }
    PlecaBlot.blotName = "pleca";
    PlecaBlot.tagName = "div";
    PlecaBlot.className = "s-pleca";
    window.Quill.register(PlecaBlot);
  }
  function conectarPleca(q) {
    var tb = q.getModule("toolbar");
    if (!tb) return;
    tb.container.classList.add("barra-rico");
    tb.addHandler("pleca", function () {
      var rango = q.getSelection(true);
      var idx = rango ? rango.index : q.getLength();
      abrirSelectorPlecas(q, idx);
    });
    var b = tb.container.querySelector(".ql-pleca");
    if (b) b.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x="2.2" y="2.2" width="5.6" height="5.6" transform="rotate(45 5 5)" fill="currentColor"/></svg> Pleca';
  }
  // Selector visual de plecas: modal con los estilos dibujados tal
  // como se van a ver; al tocar uno se inserta en el cursor.
  function abrirSelectorPlecas(q, idx) {
    var ESTILOS = [["barrita", "Barrita (la de las tarjetas)"], ["linea", "Línea con rombo"], ["simple", "Línea simple"], ["doble", "Doble filete"], ["puntos", "Puntos"], ["rombo", "Rombo solo"], ["pastilla", "Pastilla"]];
    var fondo = document.createElement("div");
    fondo.className = "mt-modal-fondo";
    fondo.innerHTML = '<div class="mt-modal"><div class="mt-modal-cab"><h3>Elegí una pleca</h3><button type="button" class="mt-x" aria-label="Cerrar">✕</button></div><div class="pl-lista">' +
      ESTILOS.map(function (e) { return '<button type="button" class="pl-op" data-estilo="' + e[0] + '"><span class="s-pleca" data-estilo="' + e[0] + '"></span><span class="pl-nombre">' + e[1] + "</span></button>"; }).join("") +
      "</div></div>";
    document.body.appendChild(fondo);
    function cerrar() { fondo.remove(); }
    fondo.addEventListener("click", function (ev) { if (ev.target === fondo || ev.target.closest(".mt-x")) cerrar(); });
    fondo.querySelectorAll(".pl-op").forEach(function (b) {
      b.addEventListener("click", function () {
        q.insertEmbed(idx, "pleca", b.getAttribute("data-estilo"), "user");
        q.setSelection(idx + 1, 0, "silent");
        cerrar();
      });
    });
  }
  function htmlDeQuill(q) {
    var h = q && q.root ? q.root.innerHTML.trim() : "";
    return h === "<p><br></p>" ? "" : h;
  }
  function iniciarQuillEn(contenedor) {
    if (!contenedor) return;
    var montes = contenedor.querySelectorAll("[data-rico-campo]:not([data-q-listo])");
    if (!montes.length) return;
    cargarQuill().then(function () {
      registrarPleca();
      montes.forEach(function (el) {
        el.setAttribute("data-q-listo", "1");
        el._quill = new window.Quill(el, OPCIONES_QUILL);
        conectarPleca(el._quill);
      });
    }).catch(function () { /* sin red: el contenido queda visible sin editor */ });
  }
  // Convierte un textarea comun en editor visual, sincronizando el
  // HTML de vuelta al textarea (para formularios que leen FormData).
  function mejorarConRico(ta) {
    if (!ta || ta.dataset.ricoOk) return;
    ta.dataset.ricoOk = "1";
    var v = ta.value || "";
    var htmlIni = /<\/?[a-z][^>]*>/i.test(v) ? v : TW.md(v);
    var monte = document.createElement("div");
    monte.className = "ql-mount grande";
    monte.innerHTML = htmlIni;
    ta.parentNode.insertBefore(monte, ta);
    ta.hidden = true;
    cargarQuill().then(function () {
      registrarPleca();
      var q = new window.Quill(monte, OPCIONES_QUILL);
      conectarPleca(q);
      q.on("text-change", function () { ta.value = htmlDeQuill(q); });
    }).catch(function () { ta.hidden = false; });
  }
  function crud(cont, cfg, fijo) {
    var editando = null;
    var formVisible = false;
    var catsCache = null;
    cont.innerHTML = "<h2>" + cfg.titulo + "</h2><p class='bajada'>" + cfg.bajada + "</p>" +
      "<div class='p-cab-lista'><button class='btn btn-primario' id='cr-nuevo' type='button'>+ " + (cfg.nuevoTexto || "Nuevo") + "</button>" + (cfg.gestionCategorias ? "<button class='btn btn-fantasma' id='cr-cats-btn' type='button'>Categorías</button>" : "") + "</div>" +
      "<div class='p-bloque' id='cr-gestor' hidden></div><div class='p-bloque' id='cr-form' hidden></div><div class='p-bloque'><h3>Publicados y borradores<span class='p-orden-aviso' id='cr-aviso'></span></h3><div id='cr-lista' class='p-cards'></div></div>";
    async function cargarCats() {
      var s = new Set();
      var r1 = await TW.sb.from("categorias").select("nombre").eq("sitio_id", sitio.id).order("nombre");
      (r1.data || []).forEach(function (c) { if (c.nombre) s.add(c.nombre); });
      var r2 = await TW.sb.from("productos").select("categoria").eq("sitio_id", sitio.id);
      (r2.data || []).forEach(function (p) { if (p.categoria) s.add(p.categoria); });
      catsCache = Array.from(s).sort(function (a, b) { return a.localeCompare(b, "es"); });
      return catsCache;
    }
    async function prepararCats(caja) {
      var dl = caja.querySelector("#dl-categorias");
      var zona = caja.querySelector("#cr-cats");
      if (!dl && !zona) return;
      var cats = await cargarCats();
      if (dl) dl.innerHTML = cats.map(function (c) { return "<option value='" + esc(c) + "'></option>"; }).join("");
      if (zona) {
        zona.innerHTML = cats.map(function (c) {
          return "<span class='c-chip c-chip-cat'>" + esc(c) + "<button type='button' class='c-chip-x' data-borrar-cat='" + esc(c) + "' aria-label='Quitar categoría'>×</button></span>";
        }).join("");
        zona.querySelectorAll("[data-borrar-cat]").forEach(function (b) {
          b.addEventListener("click", async function () {
            if (!(await TW.confirmar({ titulo: "Quitar categoría", texto: "¿Quitar la categoría «" + b.dataset.borrarCat + "» de la lista? Los productos que la usan la conservan.", botonOk: "Quitar" }))) return;
            await TW.sb.from("categorias").delete().eq("sitio_id", sitio.id).eq("nombre", b.dataset.borrarCat);
            prepararCats(caja);
          });
        });
      }
    }
    async function asegurarCategoria(nombre) {
      if (!nombre) return;
      if (catsCache && catsCache.indexOf(nombre) >= 0) return;
      await TW.sb.from("categorias").insert({ sitio_id: sitio.id, nombre: nombre });
    }
    function prepararMetodos(caja, iniciales) {
      var editor = caja.querySelector("[data-metodos]");
      if (editor) crearEditorMetodos(editor, iniciales);
    }
    function prepararGaleria(caja, iniciales) {
      var editor = caja.querySelector("[data-galeria]");
      if (!editor) return;
      var filas = editor.querySelector(".g-filas");
      (iniciales || []).forEach(function (u) {
        var t = document.createElement("div");
        t.innerHTML = filaGaleriaHtml(u);
        filas.appendChild(t.firstChild);
      });
      conectarGaleria(filas, editor.querySelector("[data-g-add]"), Number(editor.dataset.gMax || 8));
    }
    function prepararTestimonios(caja, iniciales) {
      var editor = caja.querySelector("[data-testimonios]");
      if (editor) crearEditorTestimonios(editor, iniciales);
    }
    function prepararTalles(caja, iniciales) {
      var editor = caja.querySelector("[data-talles]");
      if (!editor) return;
      var filas = editor.querySelector(".t-filas");
      var hidden = editor.querySelector('[name="variantes"]');
      var plantillas = editor.querySelector("[data-t-plantillas]");
      function sync() {
        var arr = [];
        filas.querySelectorAll(".t-fila").forEach(function (f) {
          arr.push({ t: f.dataset.talle, s: parseInt(f.querySelector(".t-stock").value, 10) || 0 });
        });
        hidden.value = JSON.stringify(arr);
        plantillas.querySelectorAll(".t-chip").forEach(function (ch) {
          ch.classList.toggle("ya", arr.some(function (a) { return a.t === ch.dataset.talle; }));
        });
      }
      function agregar(talle, stock, enfocar) {
        talle = (talle || "").trim();
        if (!talle) return;
        var existe = null;
        filas.querySelectorAll(".t-fila").forEach(function (f) { if (f.dataset.talle === talle) existe = f; });
        if (existe) { if (enfocar) existe.querySelector(".t-stock").focus(); return; }
        var div = document.createElement("div");
        div.className = "t-fila";
        div.dataset.talle = talle;
        div.innerHTML = "<span class='t-nombre'>" + esc(talle) + "</span>" +
          "<label class='t-stock-et'>Stock <input type='number' class='t-stock' min='0' step='1' value='" + (stock === "" || stock === null || stock === undefined ? "" : stock) + "'></label>" +
          "<button type='button' class='c-chip-x t-x' aria-label='Quitar talle'>×</button>";
        div.querySelector(".t-stock").addEventListener("input", sync);
        div.querySelector(".t-x").addEventListener("click", function () { div.remove(); sync(); });
        filas.appendChild(div);
        sync();
        if (enfocar) div.querySelector(".t-stock").focus();
      }
      var grupos = [
        ["Letras", ["XS", "S", "M", "L", "XL", "XXL", "XXXL"]],
        ["Números", ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48"]]
      ];
      plantillas.innerHTML = grupos.map(function (g) {
        return "<span class='t-grupo-et'>" + g[0] + "</span>" + g[1].map(function (t) {
          return "<button type='button' class='t-chip' data-talle='" + t + "'>" + t + "</button>";
        }).join("");
      }).join("");
      plantillas.querySelectorAll(".t-chip").forEach(function (ch) {
        ch.addEventListener("click", function () { agregar(ch.dataset.talle, "", true); });
      });
      var btnAdd = editor.querySelector("[data-t-add]");
      var inpNuevo = editor.querySelector("[data-t-nuevo]");
      btnAdd.addEventListener("click", function () { agregar(inpNuevo.value, "", true); inpNuevo.value = ""; inpNuevo.focus(); });
      inpNuevo.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); btnAdd.click(); } });
      (iniciales || []).forEach(function (v) { agregar(v.t, v.s, false); });
      sync();
    }
    function prepararColores(caja, iniciales) {
      var editor = caja.querySelector("[data-colores]");
      if (!editor) return;
      var filas = editor.querySelector(".cl-filas");
      var hidden = editor.querySelector('[name="colores"]');
      var plantillas = editor.querySelector("[data-cl-plantillas]");
      var PALETA = [["Negro", "#17171c"], ["Blanco", "#f4f1ea"], ["Gris", "#8a8a8a"], ["Rojo", "#c22f2f"], ["Azul", "#2456c8"], ["Celeste", "#7fb2e0"], ["Verde", "#2e7d4f"], ["Amarillo", "#e8c832"], ["Rosa", "#e58bb1"], ["Violeta", "#7c4dc4"], ["Lila", "#b79ced"], ["Marrón", "#7a4a2b"], ["Beige", "#d9c3a3"], ["Naranja", "#e07b2a"], ["Bordó", "#6e1f2a"], ["Dorado", "#c9a227"], ["Plateado", "#c0c0c0"], ["Turquesa", "#2aa198"]];
      function sync() {
        var arr = [];
        filas.querySelectorAll(".cl-fila").forEach(function (f) {
          var nombre = f.querySelector(".cl-nombre").value.trim();
          if (!nombre) return;
          var stockTxt = f.querySelector(".cl-stock").value;
          var talles = [];
          f.querySelectorAll(".cl-t-fila").forEach(function (tf) {
            var t = tf.querySelector(".cl-t-nombre").value.trim();
            if (t) talles.push({ t: t, s: parseInt(tf.querySelector(".cl-t-stock").value, 10) || 0 });
          });
          arr.push({ nombre: nombre, hex: f.querySelector(".cl-hex").value || "#999999", stock: stockTxt === "" ? null : (parseInt(stockTxt, 10) || 0), talles: talles.length ? talles : null });
        });
        hidden.value = JSON.stringify(arr);
        plantillas.querySelectorAll(".cl-chip").forEach(function (ch) {
          ch.classList.toggle("ya", arr.some(function (a) { return a.nombre.toLowerCase() === ch.dataset.nombre.toLowerCase(); }));
        });
      }
      function agregarTalleColor(zona, talle, stock) {
        var div = document.createElement("div");
        div.className = "cl-t-fila";
        div.innerHTML = "<input type='text' class='cl-t-nombre' placeholder='Talle' maxlength='20' value='" + esc(talle || "") + "'>" +
          "<label class='t-stock-et'>Stock <input type='number' class='cl-t-stock t-stock' min='0' step='1' value='" + (stock === "" || stock === null || stock === undefined ? "" : stock) + "'></label>" +
          "<button type='button' class='c-chip-x cl-t-x' aria-label='Quitar talle'>×</button>";
        div.querySelector(".cl-t-x").addEventListener("click", function () { div.remove(); sync(); });
        zona.appendChild(div);
      }
      function agregar(nombre, hex, stock, talles, enfocar) {
        nombre = (nombre || "").trim();
        if (!nombre) return;
        var existe = null;
        filas.querySelectorAll(".cl-fila").forEach(function (f) { if (f.querySelector(".cl-nombre").value.trim().toLowerCase() === nombre.toLowerCase()) existe = f; });
        if (existe) { if (enfocar) existe.querySelector(".cl-nombre").focus(); return; }
        var div = document.createElement("div");
        div.className = "cl-fila";
        div.innerHTML = "<span class='cl-muestra'></span>" +
          "<input type='text' class='cl-nombre' maxlength='40' value='" + esc(nombre) + "' aria-label='Nombre del color'>" +
          "<input type='color' class='cl-hex' value='" + esc(hex || "#999999") + "' aria-label='Tono del color'>" +
          "<label class='t-stock-et'>Stock <input type='number' class='cl-stock t-stock' min='0' step='1' placeholder='—' value='" + (stock === "" || stock === null || stock === undefined ? "" : stock) + "'></label>" +
          "<button type='button' class='btn btn-fantasma btn-chico cl-t-btn'>Talles</button>" +
          "<button type='button' class='c-chip-x cl-x' aria-label='Quitar color'>×</button>" +
          "<div class='cl-talles' hidden><div class='cl-t-filas'></div>" +
          "<div class='cl-t-nuevo'><input type='text' class='cl-t-input' placeholder='Talle (ej: M)' maxlength='20'><button type='button' class='btn btn-fantasma btn-chico cl-t-add'>Agregar talle</button></div>" +
          "<p class='cl-ayuda'>Si este color tiene talles, su stock sale de los talles y el campo Stock de arriba no se usa.</p></div>";
        var muestra = div.querySelector(".cl-muestra");
        var hexInp = div.querySelector(".cl-hex");
        var pintarMuestra = function () { muestra.style.background = hexInp.value; };
        hexInp.addEventListener("input", pintarMuestra);
        pintarMuestra();
        var zona = div.querySelector(".cl-t-filas");
        (talles || []).forEach(function (v) { agregarTalleColor(zona, v.t, v.s); });
        var zonaBox = div.querySelector(".cl-talles");
        if (talles && talles.length) zonaBox.hidden = false;
        div.querySelector(".cl-t-btn").addEventListener("click", function () { zonaBox.hidden = !zonaBox.hidden; });
        div.querySelector(".cl-t-add").addEventListener("click", function () {
          var inp = div.querySelector(".cl-t-input");
          if (inp.value.trim()) { agregarTalleColor(zona, inp.value.trim(), ""); inp.value = ""; inp.focus(); sync(); }
        });
        div.querySelector(".cl-x").addEventListener("click", function () { div.remove(); sync(); });
        filas.appendChild(div);
        sync();
        if (enfocar) div.querySelector(".cl-nombre").focus();
      }
      plantillas.innerHTML = "<span class='t-grupo-et'>Colores frecuentes</span>" + PALETA.map(function (par) {
        return "<button type='button' class='t-chip cl-chip' data-nombre='" + par[0] + "' data-hex='" + par[1] + "'><span class='cl-punto' style='background:" + par[1] + "'></span>" + par[0] + "</button>";
      }).join("");
      plantillas.querySelectorAll(".cl-chip").forEach(function (ch) {
        ch.addEventListener("click", function () { agregar(ch.dataset.nombre, ch.dataset.hex, "", null, true); });
      });
      var btnAdd = editor.querySelector("[data-cl-add]");
      var inpNuevo = editor.querySelector("[data-cl-nuevo]");
      var hexNuevo = editor.querySelector("[data-cl-hex-nuevo]");
      btnAdd.addEventListener("click", function () { agregar(inpNuevo.value, hexNuevo.value, "", null, true); inpNuevo.value = ""; inpNuevo.focus(); });
      inpNuevo.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); btnAdd.click(); } });
      editor.addEventListener("input", sync);
      (iniciales || []).forEach(function (c) { agregar(c.nombre, c.hex, c.stock, c.talles, false); });
      sync();
    }
    async function pintarGestorCats() {
      var caja = $("#cr-gestor");
      if (!caja) return;
      var union = {};
      var r1 = await TW.sb.from("categorias").select("nombre").eq("sitio_id", sitio.id);
      (r1.data || []).forEach(function (c) { if (c.nombre) union[c.nombre] = 0; });
      var r2 = await TW.sb.from("productos").select("categoria").eq("sitio_id", sitio.id);
      (r2.data || []).forEach(function (x) { if (x.categoria) union[x.categoria] = (union[x.categoria] || 0) + 1; });
      var cats = Object.keys(union).sort(function (a, b) { return a.localeCompare(b, "es"); });
      caja.innerHTML = "<h3>Categorías</h3>" +
        "<p class='bajada'>Las categorías ordenan tu catálogo. Renombrar una la actualiza en todos los ítems que la usan; quitarla deja esos ítems sin categoría (no se borra ningún ítem).</p>" +
        "<div class='g-cat-nueva'><input type='text' id='g-cat-input' placeholder='Nueva categoría' maxlength='60'><button class='btn btn-primario' id='g-cat-add' type='button'>Agregar</button></div>" +
        (cats.length ? cats.map(function (n) {
          return "<div class='g-cat-fila'><span class='g-cat-nombre'>" + esc(n) + "</span>" +
            "<span class='g-cat-uso'>" + (union[n] ? union[n] + (union[n] === 1 ? " ítem" : " ítems") : "Sin uso") + "</span>" +
            "<button class='btn btn-fantasma btn-chico' data-cat-ren type='button'>Renombrar</button>" +
            "<button class='btn btn-peligro btn-chico' data-cat-del type='button'>Quitar</button></div>";
        }).join("") : "<p class='bajada'>Todavía no hay categorías: agregá la primera arriba.</p>") +
        "<p class='p-error' id='g-cat-error'></p>";
      var err = function (m) { var e = $("#g-cat-error"); if (e) e.textContent = m || ""; };
      $("#g-cat-add").addEventListener("click", async function () {
        var nombre = ($("#g-cat-input").value || "").trim();
        if (!nombre) { err("Escribí el nombre de la categoría."); return; }
        if (cats.some(function (c) { return c.toLowerCase() === nombre.toLowerCase(); })) { err("Esa categoría ya existe."); return; }
        var r = await TW.sb.from("categorias").insert({ sitio_id: sitio.id, nombre: nombre });
        if (r.error) { err("No se pudo agregar la categoría."); return; }
        catsCache = null;
        pintarGestorCats();
      });
      caja.querySelectorAll(".g-cat-fila").forEach(function (fila, idx) {
        var nombre = cats[idx];
        fila.querySelector("[data-cat-ren]").addEventListener("click", function () {
          fila.innerHTML = "<input type='text' class='g-cat-edit' value='" + esc(nombre) + "' maxlength='60'>" +
            "<button class='btn btn-primario btn-chico' data-cat-ok type='button'>Guardar</button>" +
            "<button class='btn btn-fantasma btn-chico' data-cat-no type='button'>Cancelar</button>";
          var inp = fila.querySelector(".g-cat-edit");
          inp.focus(); inp.select();
          fila.querySelector("[data-cat-no]").addEventListener("click", pintarGestorCats);
          fila.querySelector("[data-cat-ok]").addEventListener("click", async function () {
            var nuevo = (inp.value || "").trim();
            if (!nuevo || nuevo === nombre) { pintarGestorCats(); return; }
            await TW.sb.from("productos").update({ categoria: nuevo }).eq("sitio_id", sitio.id).eq("categoria", nombre);
            var ru = await TW.sb.from("categorias").update({ nombre: nuevo }).eq("sitio_id", sitio.id).eq("nombre", nombre);
            if (!cats.some(function (c) { return c === nuevo; })) await TW.sb.from("categorias").insert({ sitio_id: sitio.id, nombre: nuevo });
            catsCache = null;
            pintarGestorCats();
            pintarLista();
          });
        });
        fila.querySelector("[data-cat-del]").addEventListener("click", async function () {
          var n = union[nombre] || 0;
          var okDel = await TW.confirmar({ titulo: "Quitar la categoría «" + nombre + "»", texto: n ? "Los " + n + (n === 1 ? " ítem que la usa queda" : " ítems que la usan quedan") + " sin categoría. No se borra ningún ítem." : "La categoría no está en uso.", botonOk: "Quitar", peligro: true });
          if (!okDel) return;
          await TW.sb.from("productos").update({ categoria: null }).eq("sitio_id", sitio.id).eq("categoria", nombre);
          await TW.sb.from("categorias").delete().eq("sitio_id", sitio.id).eq("nombre", nombre);
          catsCache = null;
          pintarGestorCats();
          pintarLista();
        });
      });
    }
    async function pintarLista() {
      var q = TW.sb.from(cfg.tabla).select("*").eq("sitio_id", sitio.id);
      if (fijo) Object.keys(fijo).forEach(function (k) { q = q.eq(k, fijo[k]); });
      if (cfg.tipos) q = q.in("tipo", cfg.tipos);
      var r = await q.order(cfg.orden || "creado");
      var lista = $("#cr-lista");
      var filas = r.data || [];
      lista.innerHTML = filas.length ? filas.map(function (x) {
        var media = x.imagen_url
          ? "<img src='" + esc(x.imagen_url) + "' alt='' loading='lazy'>"
          : "<span class='p-card-ph'><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>" + iconoDe(cfg, x) + "</svg></span>";
        return "<article class='p-card clicable' data-editar='" + x.id + "' data-id='" + x.id + "' title='Clic para ver y editar'>" +
          "<div class='p-card-media" + (cfg.tabla === "productos" ? " proporcion-cuadrada" : "") + "'>" + media + insigniasDe(cfg, x) + "</div>" +
          "<div class='p-card-cuerpo'><h4 class='p-card-titulo'>" + esc(x.titulo || x.nombre || "(sin título)") + "</h4>" +
          "<p class='p-card-detalle'>" + esc(cfg.resumen(x)) + "</p></div>" +
          "<div class='p-card-acciones'>" +
          (cfg.orden === "orden" ? "<span class='p-grip' title='Arrastrar para ordenar' aria-hidden='true'><svg viewBox='0 0 24 24' fill='currentColor'><circle cx='9' cy='6' r='1.8'/><circle cx='15' cy='6' r='1.8'/><circle cx='9' cy='12' r='1.8'/><circle cx='15' cy='12' r='1.8'/><circle cx='9' cy='18' r='1.8'/><circle cx='15' cy='18' r='1.8'/></svg></span>" : "") +
          (cfg.extraBoton ? '<button class="btn btn-fantasma btn-chico" data-extra="' + x.id + '">' + cfg.extraBoton + "</button>" : "") +
          '<button class="btn btn-fantasma btn-chico" data-editar="' + x.id + '">Editar</button>' +
          '<button class="btn btn-peligro btn-chico" data-borrar="' + x.id + '">Borrar</button></div></article>';
      }).join("") : '<p class="p-vacio">Todavía no cargaste nada acá.</p>';
      if (cfg.orden === "orden") activarOrden(lista);
      var btnN = $("#cr-nuevo");
      if (btnN && TW.planLimite && !cfg.sinLimite) {
        var limN = TW.planLimite(sitio, cfg.claveLimite || cfg.tabla);
        var lleno = limN !== null && filas.length >= limN;
        btnN.disabled = lleno;
        if (lleno) { var avL = $("#cr-aviso"); if (avL) avL.textContent = " · Límite de tu plan: " + limN; }
      }
    }
    function activarOrden(lista) {
      var arrastrado = null;
      lista.querySelectorAll(".p-card").forEach(function (card) {
        card.draggable = true;
        card.addEventListener("dragstart", function (ev) {
          arrastrado = card;
          card.classList.add("arrastrando");
          ev.dataTransfer.effectAllowed = "move";
          try { ev.dataTransfer.setData("text/plain", card.dataset.id); } catch (e) {}
        });
        card.addEventListener("dragend", function () {
          card.classList.remove("arrastrando");
          lista.querySelectorAll(".p-card").forEach(function (c) { c.classList.remove("sobre-antes", "sobre-despues"); });
          arrastrado = null;
        });
        card.addEventListener("dragover", function (ev) {
          if (!arrastrado || arrastrado === card) return;
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "move";
          var r = card.getBoundingClientRect();
          var progreso = (ev.clientX - r.left) / r.width + (ev.clientY - r.top) / r.height;
          card.classList.toggle("sobre-despues", progreso > 1);
          card.classList.toggle("sobre-antes", progreso <= 1);
        });
        card.addEventListener("dragleave", function () { card.classList.remove("sobre-antes", "sobre-despues"); });
        card.addEventListener("drop", async function (ev) {
          ev.preventDefault();
          if (!arrastrado || arrastrado === card) return;
          var r = card.getBoundingClientRect();
          var progreso = (ev.clientX - r.left) / r.width + (ev.clientY - r.top) / r.height;
          lista.insertBefore(arrastrado, progreso > 1 ? card.nextSibling : card);
          card.classList.remove("sobre-antes", "sobre-despues");
          await guardarOrden(lista);
        });
      });
    }
    async function guardarOrden(lista) {
      var aviso = $("#cr-aviso");
      var cards = Array.from(lista.querySelectorAll(".p-card"));
      try {
        if (cfg.tabla === "productos" && (cfg.tipos || fijo)) {
          // Vista parcial (Productos o Servicios): en el sitio el orden
          // es uno solo, asi que se funde el nuevo orden de esta vista
          // con las posiciones de la otra y se renumera todo junto.
          var enVista = function (t) { return cfg.tipos ? cfg.tipos.indexOf(t) >= 0 : (fijo && t === fijo.tipo); };
          var rAll = await TW.sb.from("productos").select("id, tipo, orden").eq("sitio_id", sitio.id).order("orden");
          var todos = rAll.data || [];
          var idsVista = cards.map(function (c) { return c.dataset.id; });
          var pos = 0;
          var fusion = todos.map(function (x) { return enVista(x.tipo) ? idsVista[pos++] : x.id; });
          while (pos < idsVista.length) { fusion.push(idsVista[pos++]); }
          for (var j = 0; j < fusion.length; j++) {
            var act = null;
            todos.forEach(function (x) { if (x.id === fusion[j]) act = x; });
            if (act && act.orden === j + 1) continue;
            var rF = await TW.sb.from("productos").update({ orden: j + 1 }).eq("id", fusion[j]);
            if (rF.error) throw new Error(rF.error.message);
          }
        } else {
          for (var i = 0; i < cards.length; i++) {
            var r = await TW.sb.from(cfg.tabla).update({ orden: i + 1 }).eq("id", cards[i].dataset.id);
            if (r.error) throw new Error(r.error.message);
          }
        }
        if (aviso) { aviso.textContent = "Orden guardado"; setTimeout(function () { aviso.textContent = ""; }, 2500); }
      } catch (e) {
        if (aviso) aviso.textContent = "No se pudo guardar el orden";
        pintarLista();
      }
    }
    function pintarForm() {
      var caja = $("#cr-form");
      if (!formVisible) { caja.hidden = true; caja.innerHTML = ""; return; }
      caja.hidden = false;
      var bloques = [], bloqueActual = null;
      cfg.campos.forEach(function (c) {
        var htmlCampo = campoHtml(c, c.k === "flash" ? !!(editando && editando.oferta_hasta) : (editando ? editando[c.k] : undefined));
        if (c.seccion && (!bloqueActual || bloqueActual.titulo !== c.seccion)) {
          bloqueActual = { titulo: c.seccion, campos: [], defs: [] };
          bloques.push(bloqueActual);
        }
        if (!bloqueActual) { bloqueActual = { titulo: null, campos: [], defs: [] }; bloques.push(bloqueActual); }
        bloqueActual.campos.push(htmlCampo);
        bloqueActual.defs.push(c);
      });
      // Secciones colapsables (optimizacion UI/UX 2026-12-04): el
      // formulario de items es largo; quedan abiertas las de uso
      // diario y cualquiera que ya tenga datos cargados, y el resto
      // se abre con un toque desde el titulo o desde los chips.
      var SIEMPRE_ABIERTAS = ["Lo básico", "Precio y stock", "Estado"];
      var bloqueCerrado = function (b) {
        if (!b.titulo || SIEMPRE_ABIERTAS.indexOf(b.titulo) >= 0) return false;
        if (!editando) return true;
        return !b.defs.some(function (c) {
          var v = editando[c.k];
          if (v === undefined || v === null || v === "") return false;
          if (Array.isArray(v)) return v.length > 0;
          var d = c.def !== undefined ? c.def : (typeof v === "boolean" ? false : "");
          return String(v) !== String(d);
        });
      };
      var bloqueHtml = function (b) {
        return b.titulo
          ? '<div class="p-seccion' + (bloqueCerrado(b) ? " cerrada" : "") + '"><h4 class="p-seccion-t" data-sec-toggle>' + b.titulo + '<span class="p-sec-chev" aria-hidden="true">\u25BE</span></h4>' + b.campos.join("") + "</div>"
          : b.campos.join("");
      };
      var partesForm;
      if (cfg.dosColumnas) {
        var enLado = function (b) { return b.titulo && (cfg.colLado || []).indexOf(b.titulo) >= 0; };
        var ladoHtml = (cfg.colLado || []).map(function (t) {
          return bloques.filter(function (b) { return b.titulo === t; }).map(bloqueHtml).join("");
        }).join("");
        var mainHtml = bloques.filter(function (b) { return !enLado(b); }).map(bloqueHtml).join("");
        partesForm = ['<div class="p-form-grid"><div class="p-form-main">' + mainHtml + '</div><aside class="p-form-lado">' + ladoHtml + "</aside></div>"];
      } else {
        partesForm = bloques.map(bloqueHtml);
      }
      var chipsHtml = bloques.filter(function (b) { return b.titulo; }).length > 2
        ? '<nav class="p-form-nav">' + bloques.filter(function (b) { return b.titulo; }).map(function (b) {
            return '<button type="button" class="p-form-chip" data-sec-ir="' + b.titulo + '">' + b.titulo + "</button>";
          }).join("") + "</nav>"
        : "";
      caja.innerHTML = "<h3>" + (editando ? "Editar" : (cfg.nuevoTexto || "Nuevo")) + "</h3>" + chipsHtml +
        (cfg.formAccion && editando ? '<p class="p-form-accion"><button type="button" class="btn btn-primario" id="cr-form-accion">' + cfg.formAccion.texto + "</button></p>" : "") +
        (cfg.bloqueEditor && editando ? cfg.bloqueEditor(editando) : "") +
        "<form id='cr-f'>" +
        partesForm.join("") +
        (cfg.archivo ? '<div class="p-archivo" id="cr-archivo-card"><h4 class="p-seccion-t">' + (cfg.archivo.titulo || "Archivo para entregar") + '</h4>' +
          '<p class="p-archivo-estado" id="cr-archivo-estado"></p>' +
          '<div class="p-archivo-acciones"><label class="btn btn-fantasma c-subir">Subir archivo<input type="file" id="cr-archivo" hidden></label>' +
          '<button type="button" class="btn btn-fantasma" id="cr-archivo-quitar" hidden>Quitar archivo</button></div>' +
          '<input type="hidden" id="cr-archivo-borrar" value="">' +
          '<p class="p-nota" id="cr-subida-nota">' + (cfg.tabla === "lecciones" ? "En las lecciones de alumnos el archivo queda privado y lo abren solo los alumnos del curso, con enlace temporal; en las vistas previas queda público con link directo." : "Si el contenido es pago, el archivo queda privado y se entrega solo cuando aprobás el comprobante; si es gratis, queda público con link directo.") + ' El archivo se sube al guardar.</p></div>' : "") +
        (cfg.archivo2 ? '<div class="p-archivo" id="cr-archivo2-card"><h4 class="p-seccion-t">' + cfg.archivo2.titulo + '</h4>' +
          '<p class="p-archivo-estado" id="cr-archivo2-estado"></p>' +
          '<div class="p-archivo-acciones"><label class="btn btn-fantasma c-subir">Subir adjunto<input type="file" id="cr-archivo2" hidden></label>' +
          '<button type="button" class="btn btn-fantasma" id="cr-archivo2-quitar" hidden>Quitar adjunto</button></div>' +
          '<input type="hidden" id="cr-archivo2-borrar" value="">' +
          '<p class="p-nota">El material de apoyo de esta lección (un PDF, una planilla, un audio extra). Queda privado: lo descargan los alumnos del curso con un enlace temporal. Se sube al guardar.</p></div>' : "") +
        '<div class="p-acciones"><button class="btn btn-primario" type="submit">Guardar</button>' +
        '<button class="btn btn-fantasma" type="button" id="cr-cancelar">Cancelar</button>' +
        "</div><p class='p-error' id='cr-error'></p></form>";
      caja.querySelectorAll(".c-img-file").forEach(function (inp) {
        inp.addEventListener("change", function () {
          var arch = inp.files[0];
          if (!arch) return;
          var zona = inp.closest(".c-img");
          var txt = zona.querySelector('input[type="text"]');
          var prev = zona.querySelector(".c-img-prev");
          var est = inp.closest(".c-campo").querySelector(".c-img-estado");
          if (est) est.textContent = "Comprimiendo y subiendo…";
          subirCloudinary(arch, false, { max: Number(inp.dataset.max) || 1600 }).then(function (datos) {
            txt.value = datos.secure_url;
            if (prev) { prev.src = datos.secure_url; prev.hidden = false; }
            var qb = zona.querySelector(".c-quitar-img"); if (qb) qb.hidden = false;
            if (est) est.textContent = "Imagen subida y comprimida: se guarda con el formulario.";
          }).catch(function (e2) { if (est) est.textContent = "No se pudo subir: " + e2.message; });
        });
      });
      caja.querySelectorAll(".c-img input[type='text']").forEach(function (txt) {
        txt.addEventListener("input", function () {
          var prev = txt.closest(".c-img").querySelector(".c-img-prev");
          if (prev) { prev.src = txt.value; prev.hidden = !txt.value; }
          var qb2 = txt.closest(".c-img").querySelector(".c-quitar-img"); if (qb2) qb2.hidden = !txt.value;
        });
      });
      var cardArch = caja.querySelector("#cr-archivo-card");
      if (cardArch && cfg.archivo) {
        var estA = caja.querySelector("#cr-archivo-estado");
        var tieneA = !!(editando && (editando[cfg.archivo.campoId] || editando[cfg.archivo.campoUrl]));
        estA.textContent = tieneA ? (cfg.tabla === "lecciones" ? "Archivo cargado ✓ — privado para los alumnos del curso; público si la lección es vista previa." : "Archivo cargado ✓ — se entrega según el precio: privado si es pago, público si es gratis.") : "Todavía no cargaste ningún archivo.";
        estA.className = "p-archivo-estado" + (tieneA ? " ok" : " falta");
        var bqA = caja.querySelector("#cr-archivo-quitar");
        if (bqA) {
          bqA.hidden = !tieneA;
          bqA.addEventListener("click", function () {
            caja.querySelector("#cr-archivo-borrar").value = "1";
            estA.textContent = "El archivo se quita al guardar.";
            estA.className = "p-archivo-estado falta";
            bqA.hidden = true;
          });
        }
        var inpA = caja.querySelector("#cr-archivo");
        if (inpA) inpA.addEventListener("change", function () {
          if (inpA.files && inpA.files[0]) {
            estA.textContent = "Archivo elegido: " + inpA.files[0].name + " — se sube al guardar.";
            estA.className = "p-archivo-estado ok";
            caja.querySelector("#cr-archivo-borrar").value = "";
          }
        });
      }
      var cardArch2 = caja.querySelector("#cr-archivo2-card");
      if (cardArch2 && cfg.archivo2) {
        var estA2 = caja.querySelector("#cr-archivo2-estado");
        var tieneA2 = !!(editando && editando[cfg.archivo2.campoId]);
        estA2.textContent = tieneA2 ? "Adjunto cargado ✓ (" + (editando[cfg.archivo2.campoNombre] || "archivo") + ") — lo descargan los alumnos del curso." : "Todavía no cargaste ningún adjunto.";
        estA2.className = "p-archivo-estado" + (tieneA2 ? " ok" : " falta");
        var bqA2 = caja.querySelector("#cr-archivo2-quitar");
        if (bqA2) {
          bqA2.hidden = !tieneA2;
          bqA2.addEventListener("click", function () {
            caja.querySelector("#cr-archivo2-borrar").value = "1";
            estA2.textContent = "El adjunto se quita al guardar.";
            estA2.className = "p-archivo-estado falta";
            bqA2.hidden = true;
          });
        }
        var inpA2 = caja.querySelector("#cr-archivo2");
        if (inpA2) inpA2.addEventListener("change", function () {
          if (inpA2.files && inpA2.files[0]) {
            estA2.textContent = "Adjunto elegido: " + inpA2.files[0].name + " — se sube al guardar.";
            estA2.className = "p-archivo-estado ok";
            caja.querySelector("#cr-archivo2-borrar").value = "";
          }
        });
      }
      // Los editores de metodos de pago y de galeria existen en
      // productos, cursos y documentos: se conectan para todo CRUD
      // (cada preparar* no hace nada si su editor no esta en el form).
      var bFA = caja.querySelector("#cr-form-accion");
      if (bFA && cfg.formAccion && editando) bFA.addEventListener("click", function () { cfg.formAccion.al(editando.id); });
      if (cfg.bloqueEditorWire && editando) cfg.bloqueEditorWire(caja, editando);
      prepararMetodos(caja, editando && Array.isArray(editando.metodos_pago) ? editando.metodos_pago : []);
      prepararGaleria(caja, editando && Array.isArray(editando.galeria) ? editando.galeria : []);
      prepararTestimonios(caja, editando ? TW.testimoniosDe(editando.landing_testimonios) : []);
      if (!caja._uxFormOk) {
        caja._uxFormOk = true;
        caja.addEventListener("click", function (ev) {
          var chip = ev.target.closest("[data-sec-ir]");
          if (chip) {
            var destino = Array.prototype.find.call(caja.querySelectorAll(".p-seccion"), function (sec) {
              var t = sec.querySelector(".p-seccion-t");
              return t && t.textContent.replace(/\s*\u25BE\s*$/, "").trim() === chip.getAttribute("data-sec-ir");
            });
            if (destino) { destino.classList.remove("cerrada"); destino.scrollIntoView({ behavior: "smooth", block: "start" }); }
            return;
          }
          var tit = ev.target.closest("[data-sec-toggle]");
          if (tit) { var sec2 = tit.closest(".p-seccion"); if (sec2) sec2.classList.toggle("cerrada"); }
        });
      }
      var selEstilo = caja.querySelector('select[name="estilo_pagina"]');
      if (selEstilo) {
        var secLanding = selEstilo.closest(".p-seccion");
        var aplicarEstilo = function () {
          var esLanding = selEstilo.value === "landing";
          if (!secLanding) return;
          if (esLanding) secLanding.classList.remove("cerrada");
          secLanding.querySelectorAll(":scope > label, :scope > .c-campo, :scope > .c-switch-fila").forEach(function (el) {
            if (!el.contains(selEstilo)) el.style.display = esLanding ? "" : "none";
          });
        };
        selEstilo.addEventListener("change", aplicarEstilo);
        aplicarEstilo();
      }
      iniciarQuillEn(caja);
      if (cfg.tabla === "productos") {
        prepararCats(caja);
        prepararTalles(caja, editando && Array.isArray(editando.variantes) ? editando.variantes : []);
        prepararColores(caja, editando && Array.isArray(editando.colores) ? editando.colores : []);
      var btnTurnos = caja.querySelector("#cr-ir-turnos");
      if (btnTurnos && editando && editando.id) {
        btnTurnos.addEventListener("click", function () { vistaTurnosServicio(cont, editando.id); });
      }
        // Cada campo con soloTipo se muestra solo para los tipos que
        // le corresponden (stock y talles: fisico; entrega: digital;
        // galeria: fisico y digital; pago anticipado: fisico y
        // servicio). Lo oculto se sigue guardando tal cual estaba.
        var selTipo = caja.querySelector('[name="tipo"]');
        var envoltorio = function (k2) {
          var el2 = caja.querySelector('[name="' + k2 + '"]');
          return el2 ? el2.closest("label, .c-campo, .c-switch-fila") : null;
        };
        var syncTipos = function () {
          var tAct = selTipo ? selTipo.value : "fisico";
          cfg.campos.forEach(function (c2) {
            if (!c2.soloTipo) return;
            var w2 = envoltorio(c2.k);
            if (w2) w2.style.display = c2.soloTipo.indexOf(tAct) >= 0 ? "" : "none";
          });
          var wAr = caja.querySelector("#cr-archivo-card");
          if (wAr) wAr.style.display = tAct === "digital" ? "" : "none";
          if (sitio.config && sitio.config.talle_sistema === "ninguno") {
            var wv = envoltorio("variantes");
            if (wv) wv.style.display = "none";
          }
        };
        if (selTipo) { selTipo.addEventListener("change", syncTipos); syncTipos(); }
        if (selTipo && TW.cfgPlan && !TW.cfgPlan(planDelSitio()).digitales) {
          var optDig = selTipo.querySelector('option[value="digital"]');
          if (optDig && !(editando && editando.tipo === "digital")) {
            optDig.disabled = true;
            optDig.textContent = "Digital (no incluido en tu plan)";
          }
        }
        var swFlash = caja.querySelector('[name="flash"]');
        if (swFlash) {
          var syncFlash = function () {
            var lf = caja.querySelector('[name="oferta_hasta"]');
            if (lf && lf.closest("label")) lf.closest("label").style.display = swFlash.checked ? "" : "none";
          };
          swFlash.addEventListener("change", syncFlash);
          syncFlash();
        }
      }
      var selTurnosModo = caja.querySelector('[name="turnos_modo"]');
      var swTurnos = caja.querySelector('[name="turnos"]');
      if (selTurnosModo && swTurnos) {
        var OPS_T = "<option value='pago'>Reservar turno: calendario, pago y comprobante</option><option value='whatsapp'>Coordinar por WhatsApp: calendario y mensaje</option><option value='directo'>Solo WhatsApp, sin calendario</option>";
        var OPS_S = "<option value='pago'>Pagar por adelantado: pago y comprobante en la página</option><option value='directo'>Coordinar por WhatsApp</option>";
        var notaModo = document.createElement("p");
        notaModo.className = "c-desc";
        var wModo = selTurnosModo.closest("label, .c-campo, .c-switch-fila") || selTurnosModo.parentElement;
        if (wModo && wModo.parentElement) wModo.parentElement.insertBefore(notaModo, wModo.nextSibling);
        var secTurnos = swTurnos.closest(".p-seccion");
        var btnGest = null, notaGest = null;
        if (secTurnos) {
          if (editando && editando.id) {
            var zonaGest = document.createElement("div");
            zonaGest.className = "p-archivo-acciones";
            zonaGest.innerHTML = '<button type="button" class="btn btn-primario" id="cr-ir-turnos">Gestionar turnos</button>';
            secTurnos.appendChild(zonaGest);
            btnGest = zonaGest.querySelector("#cr-ir-turnos");
            btnGest.addEventListener("click", function () { vistaTurnosServicio(cont, editando.id); });
            notaGest = document.createElement("p");
            notaGest.className = "c-desc";
            secTurnos.appendChild(notaGest);
          } else {
            var notaNuevo = document.createElement("p");
            notaNuevo.className = "c-desc";
            notaNuevo.textContent = "Primero guardá el servicio: cuando exista, en esta misma caja vas a tener el botón para crearle los turnos.";
            secTurnos.appendChild(notaNuevo);
          }
        }
        var syncModo = function () {
          var actual = selTurnosModo.value;
          if (swTurnos.checked) {
            selTurnosModo.innerHTML = OPS_T;
            selTurnosModo.value = ["pago", "whatsapp", "directo"].indexOf(actual) >= 0 ? actual : "pago";
            notaModo.textContent = "Con las reservas activas: el cliente elige el turno en el calendario, y el modo decide si lo paga o lo coordina por WhatsApp. Los días, horarios y la duración están en «Gestionar turnos».";
          } else {
            selTurnosModo.innerHTML = OPS_S;
            selTurnosModo.value = actual === "pago" ? "pago" : "directo";
            notaModo.textContent = "Sin reservas no hay calendario: el botón cobra por adelantado en la página o coordina por WhatsApp.";
          }
          if (btnGest) btnGest.disabled = !swTurnos.checked;
          if (notaGest) notaGest.textContent = swTurnos.checked ? "Días y horarios, la duración y los turnos creados: todo desde el botón." : "Activá las reservas para poder gestionar los turnos de este servicio.";
        };
        swTurnos.addEventListener("change", syncModo);
        syncModo();
        if (!editando) selTurnosModo.value = "directo";
      }
      var selModoPago = caja.querySelector('[name="pagos_modo"]');
      if (selModoPago) {
        var syncPagos = function () {
          var propios = selModoPago.value === "propios" || selModoPago.value === "ambos";
          ["link_pago", "metodos_pago"].forEach(function (k3) {
            var el3 = caja.querySelector('[name="' + k3 + '"]') || (k3 === "metodos_pago" ? caja.querySelector("[data-metodos]") : null);
            var w3 = el3 ? el3.closest("label, .c-campo, .c-switch-fila") : null;
            if (w3) w3.style.display = propios ? "" : "none";
          });
        };
        selModoPago.addEventListener("change", syncPagos);
        syncPagos();
      }
      $("#cr-f").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        $("#cr-error").textContent = "Guardando…";
        var obj;
        try { obj = leerCampos(ev.target, cfg.campos); }
        catch (eL) { $("#cr-error").textContent = "No se pudo guardar (al leer el formulario): " + eL.message; return; }
        if (cfg.tabla === "productos") {
          var swF = ev.target.querySelector('[name="flash"]');
          if (swF && !swF.checked) obj.oferta_hasta = null;
        }
        obj.sitio_id = sitio.id;
        if (cfg.campos.some(function (cx) { return cx.k === "slug"; }) && ["productos", "cursos", "documentos", "articulos"].indexOf(cfg.tabla) >= 0) {
          var slugBase = String(obj.slug || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
          if (!slugBase) slugBase = String(obj.nombre || obj.titulo || "item").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
          var slugFinal = slugBase, suf = 1;
          for (;;) {
            var qSlug = TW.sb.from(cfg.tabla).select("id").eq("sitio_id", sitio.id).eq("slug", slugFinal);
            if (editando && editando.id) qSlug = qSlug.neq("id", editando.id);
            var rSlug = await qSlug.maybeSingle();
            if (!rSlug.data) break;
            suf += 1; slugFinal = slugBase.slice(0, 55) + "-" + suf;
          }
          obj.slug = slugFinal;
        }
        if (fijo) Object.assign(obj, fijo);
        var cImgReq = cfg.campos.filter(function (c3) { return c3.k === "imagen_url"; })[0];
        if (cImgReq && !(obj.imagen_url || "").trim()) { $("#cr-error").textContent = "Cargá la imagen principal: sin imagen no se puede guardar."; return; }
        var archivo = cfg.archivo ? $("#cr-archivo").files[0] : null;
        if (!editando && TW.planLimite && !cfg.sinLimite) {
          var limT = TW.planLimite(sitio, cfg.claveLimite || cfg.tabla);
          if (limT !== null) {
            var qLim = TW.sb.from(cfg.tabla).select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id);
            if (cfg.tipos) qLim = qLim.in("tipo", cfg.tipos);
            var rcLim = await qLim;
            if (!rcLim.error && (rcLim.count || 0) >= limT) { $("#cr-error").textContent = "Alcanzaste el límite de " + limT + " de tu plan en esta sección. Subí de plan para crear más."; return; }
          }
        }
        try {
          if (archivo) {
            $("#cr-subida-nota").textContent = "Subiendo a Cloudinary…";
            var privado = cfg.archivo.privadoSegunPrecio ? Number(obj.precio) > 0 : !obj.es_preview;
            var datos = await subirCloudinary(archivo, privado, { max: 1600 });
            if (privado) {
              var pid = datos.public_id || "";
              // En raw el public_id ya trae la extension; no duplicarla.
              obj[cfg.archivo.campoId] = datos.format && pid.slice(-(datos.format.length + 1)) !== "." + datos.format ? pid + "." + datos.format : pid;
            }
            else obj[cfg.archivo.campoUrl] = datos.secure_url;
          }
          var borrA = cfg.archivo ? $("#cr-archivo-borrar") : null;
          if (borrA && borrA.value === "1" && !archivo) { obj[cfg.archivo.campoId] = null; if (cfg.archivo.campoUrl) obj[cfg.archivo.campoUrl] = null; }
          var archivo2 = cfg.archivo2 ? $("#cr-archivo2").files[0] : null;
          if (archivo2) {
            var estAdj = $("#cr-archivo2-estado");
            if (estAdj) estAdj.textContent = "Subiendo el adjunto a Cloudinary…";
            var datos2 = await subirCloudinary(archivo2, true, { max: 1600 });
            var pid2 = datos2.public_id || "";
            obj[cfg.archivo2.campoId] = datos2.format && pid2.slice(-(datos2.format.length + 1)) !== "." + datos2.format ? pid2 + "." + datos2.format : pid2;
            obj[cfg.archivo2.campoNombre] = archivo2.name;
            obj[cfg.archivo2.campoTipo] = datos2.resource_type || "raw";
          }
          var borrA2 = cfg.archivo2 ? $("#cr-archivo2-borrar") : null;
          if (borrA2 && borrA2.value === "1" && !archivo2) { obj[cfg.archivo2.campoId] = null; obj[cfg.archivo2.campoNombre] = null; obj[cfg.archivo2.campoTipo] = null; }
          var r = editando
            ? await TW.sb.from(cfg.tabla).update(obj).eq("id", editando.id)
            : await TW.sb.from(cfg.tabla).insert(obj);
          if (r.error) throw new Error(r.error.message);
          if (cfg.tabla === "productos") await asegurarCategoria(obj.categoria);
          // IndexNow: si el item quedo publicado, avisar su direccion
          // (y la del sitio) a los motores que lo soportan.
          try {
            var secIdx = { productos: "producto", cursos: "curso", articulos: "articulo", documentos_indice: "documento" }[cfg.tabla];
            if (secIdx && obj.slug && sitio.slug && obj.publicado !== false && TW.avisarIndexNow) {
              TW.avisarIndexNow([location.origin + "/" + secIdx + "/" + sitio.slug + "/" + obj.slug,
                location.origin + "/" + sitio.slug]);
            }
          } catch (eIdx) {}
          editando = null;
          formVisible = false;
          pintarForm();
          pintarLista();
        } catch (e) {
          $("#cr-error").textContent = "No se pudo guardar: " + e.message;
        }
      });
      var btnC = $("#cr-cancelar");
      if (btnC) btnC.addEventListener("click", function () { editando = null; formVisible = false; pintarForm(); });
    }
    cont.addEventListener("click", async function (ev) {
      var bb = ev.target.closest("[data-borrar]");
      var bx = ev.target.closest("[data-extra]");
      var be = ev.target.closest("[data-editar]");
      if (bb) {
        var okEl = await TW.confirmar({ titulo: "Borrar elemento", texto: "¿Borrar este elemento? No se puede deshacer.", botonOk: "Borrar", peligro: true });
        if (okEl) {
          await TW.sb.from(cfg.tabla).delete().eq("id", bb.dataset.borrar);
          if (editando && editando.id === bb.dataset.borrar) { editando = null; formVisible = false; pintarForm(); }
          pintarLista();
        }
        return;
      }
      if (bx && cfg.alExtra) { cfg.alExtra(bx.dataset.extra); return; }
      if (be) {
        var r = await TW.sb.from(cfg.tabla).select("*").eq("id", be.dataset.editar).maybeSingle();
        if (!r.data) return;
        editando = r.data;
        formVisible = true;
        pintarForm();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
    var btnCats = $("#cr-cats-btn");
    if (btnCats) btnCats.addEventListener("click", function () {
      var g = $("#cr-gestor");
      if (!g) return;
      g.hidden = !g.hidden;
      if (!g.hidden) pintarGestorCats();
    });
    $("#cr-nuevo").addEventListener("click", function () {
      editando = null;
      formVisible = true;
      pintarForm();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    pintarForm();
    pintarLista();
  }

  // ============================================================ mi sitio
  var TEXTOS_SLUG = {
    item: { titulo: "La dirección de esta página", texto: "El slug es la parte final del enlace público (por ejemplo …/producto/tu-tienda/lectura-de-cartas) y se genera solo desde el nombre: casi nunca hace falta tocarlo. Si lo cambiás, el enlace nuevo pasa a ser el válido y los enlaces viejos con el texto anterior que ya compartiste dejan de funcionar (los que llevan el código interno siguen andando). Google también puede tardar en mostrar la dirección nueva. Cambialo solo si estás seguro: corto, claro y sin acentos.", ok: "Entiendo, editar" },
    nuevo: { titulo: "La dirección de tu sitio", texto: "Es la dirección pública de tu sitio (…/tu-dirección) y se arma sola desde el nombre de tu negocio. Es la que vas a compartir en WhatsApp, redes y tarjetas, y la que Google va a mostrar: elegila corta y clara. Más adelante se puede cambiar y la anterior redirige a la nueva, pero conviene no cambiarla seguido.", ok: "Entiendo, editar" },
    sitio: { titulo: "La dirección de tu sitio", texto: "Es tu dirección pública (…/tu-dirección): la que compartís en WhatsApp y redes y la que Google indexa. Si la cambiás, la dirección anterior redirige automáticamente a la nueva, así que los enlaces viejos siguen llegando a tu sitio; aun así, cada cambio tarda en reflejarse en Google y puede confundir a clientes que la tenían guardada. Cambiala solo si estás seguro.", ok: "Entiendo, editar" }
  };
  document.addEventListener("click", async function (ev) {
    var b = ev.target.closest ? ev.target.closest("[data-slug-lapiz]") : null;
    if (!b) return;
    var fila = b.closest(".p-slug-fila, .c-dir-fila");
    var inp = fila ? fila.querySelector("[data-slug-input], #c-slug-nuevo") : null;
    if (!inp || !inp.readOnly) return;
    var t = TEXTOS_SLUG[b.getAttribute("data-slug-info")] || TEXTOS_SLUG.item;
    var ok = await TW.confirmar({ titulo: t.titulo, texto: t.texto, botonOk: t.ok, botonCancelar: "Dejar como está" });
    if (!ok) return;
    inp.readOnly = false;
    b.classList.add("desbloqueado");
    inp.focus();
    inp.select();
  });
  document.addEventListener("input", function (ev) {
    var n = ev.target;
    if (!n || (n.name !== "nombre" && n.name !== "titulo")) return;
    var form = n.closest("form");
    if (!form || form.dataset.id) return;
    var inp = form.querySelector("[name=slug][readonly]");
    if (inp) inp.value = slugDesde(n.value);
  });

  function slugDesde(nombre) {
    return nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }
  var forzarContratar = false;
  function vistaSitio(cont) {
    if (forzarContratar || (!sitio && !(miPerfil && miPerfil.puede_crear_sitio))) {
      var esRenov = !!sitio;
      cont.innerHTML = "<h2>" + (esRenov ? "Renová o cambiá tu plan" : "Vendé con tu propio sitio") + "</h2>" +
        "<p class='bajada'>" + (esRenov ? "Elegí el plan, pagá con los datos de la plataforma y subí tu comprobante: cuando lo aprobamos, tu sitio suma los días del período elegido (si todavía te quedaban días, se agregan al final)." : "Elegí tu plan, pagá con los datos de la plataforma y subí tu comprobante: cuando lo aprobamos, este mismo lugar se convierte en el creador de tu sitio. No hay plan gratuito.") + "</p>" +
        "<div id='g-estado'></div>" +
        "<div class='g-periodos' id='g-periodos'></div>" +
        "<div class='g-planes' id='g-planes'><p class='p-vacio'>Cargando planes…</p></div>" +
        "<div class='p-bloque'><h3>Otras vías</h3>" +
        "<p>¿Preferís coordinarlo por chat? Escribinos por WhatsApp contándonos qué querés vender.</p>" +
        "<div class='p-acciones'><a class='btn' href='https://wa.me/5491127470451?text=Hola%2C%20quiero%20crear%20mi%20sitio%20en%20Emprendika.' target='_blank' rel='noopener'>Quiero mi sitio</a></div>" +
        "<h3 class='d-sub'>¿Tenés un código?</h3>" +
        "<p>Si te invitaron con un código de acceso (regalo o prueba), escribilo acá: habilita tu plan al instante, sin pagar. Los códigos de descuento se escriben al pagar, en la ventana del plan que elijas.</p>" +
        "<div class='p-acciones'><input type='text' id='g-codigo' placeholder='Tu código' autocomplete='off' style='flex:1;min-width:180px'>" +
        "<button class='btn btn-primario' id='g-aplicar' type='button'>Aplicar código</button></div>" +
        "<p class='p-error' id='g-msg'></p></div>";
      var btnCod = document.getElementById("g-aplicar");
      if (btnCod) btnCod.addEventListener("click", async function () {
        var cod = (document.getElementById("g-codigo").value || "").trim();
        var msg = document.getElementById("g-msg");
        if (!cod) { msg.textContent = "Escribí tu código."; return; }
        btnCod.disabled = true; msg.textContent = "Comprobando…";
        var r = await TW.sb.rpc("canjear_codigo", { p_codigo: cod });
        if (r.error) { msg.textContent = "No se pudo comprobar: " + r.error.message; btnCod.disabled = false; return; }
        var d = r.data || {};
        if (!d.ok) { msg.textContent = d.error || "El código no se pudo aplicar."; btnCod.disabled = false; return; }
        msg.textContent = "";
        location.reload();
      });
      var mpRet = "";
      try { mpRet = new URLSearchParams(location.search).get("mp") || ""; } catch (e) {}
      // Confeti junto al aviso de pago aprobado, como en las tiendas.
      function festejarPlan(contenedor) {
        setTimeout(function () {
          var ok = contenedor && contenedor.querySelector(".g-aviso-ok");
          if (ok && TW.festejo) TW.festejo(ok);
        }, 450);
      }
      if (mpRet) {
        var zonaMp = document.getElementById("g-estado");
        if (zonaMp) zonaMp.innerHTML = mpRet === "success"
          ? "<p class='g-aviso g-aviso-ok'>Recibimos tu pago de Mercado Pago. La activación es automática: en unos segundos tu plan queda activo y te llega la notificación.</p>"
          : mpRet === "pending"
            ? "<p class='g-aviso g-aviso-esp'>Tu pago quedó pendiente en Mercado Pago. Apenas se acredite, tu plan se activa solo: no tenés que hacer nada más.</p>"
            : "<p class='g-aviso g-aviso-mal'>El pago con Mercado Pago no se completó. Podés reintentar o pagar con los datos de la plataforma y subir el comprobante.</p>";
        if (mpRet === "success") festejarPlan(zonaMp);
      }
      var ppRet = "", ppSol = "";
      try { var qsPp = new URLSearchParams(location.search); ppRet = qsPp.get("pp") || ""; ppSol = qsPp.get("sol") || ""; } catch (e) {}
      if (ppRet === "cancelado") {
        var zonaPp0 = document.getElementById("g-estado");
        if (zonaPp0) zonaPp0.innerHTML = "<p class='g-aviso g-aviso-mal'>El pago con PayPal no se completó. Podés reintentar o pagar con los datos de la plataforma y subir el comprobante.</p>";
      } else if (ppRet === "retorno" && ppSol) {
        var zonaPp = document.getElementById("g-estado");
        if (zonaPp) {
          zonaPp.innerHTML = "<p class='g-aviso g-aviso-esp'>Confirmando tu pago con PayPal…</p>";
          (async function () {
            var avisoEsp = "<p class='g-aviso g-aviso-esp'>Tu pago de PayPal está en confirmación. Apenas se acredite, tu plan se activa solo: no tenés que hacer nada más.</p>";
            try {
              var sesPp = await TW.sb.auth.getSession();
              var jwtPp = sesPp && sesPp.data && sesPp.data.session ? sesPp.data.session.access_token : "";
              var respPp = await fetch("/api/mp/conexion?prov=paypal&a=capturar", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jwtPp }, body: JSON.stringify({ solicitud_id: ppSol }) });
              var djPp = {};
              try { djPp = await respPp.json(); } catch (e) {}
              if (djPp.ok) {
                zonaPp.innerHTML = "<p class='g-aviso g-aviso-ok'>Recibimos tu pago de PayPal. Tu plan ya está activo.</p>";
                festejarPlan(zonaPp);
                setTimeout(function () { location.reload(); }, 1600);
              } else {
                zonaPp.innerHTML = avisoEsp;
              }
            } catch (e2) {
              zonaPp.innerHTML = avisoEsp;
            }
          })();
        }
      }
      var NOMBRES_PLAN = {}; TW.listaPlanes().forEach(function (k) { NOMBRES_PLAN[k] = TW.nombrePlan(k); });
      function gFeatures(pk) {
        var d = TW.cfgPlan(pk);
        var lim = function (clave, et) { return d.limites[clave] == null ? et + " sin límite" : "Hasta " + d.limites[clave] + " " + et.toLowerCase(); };
        return [
          { ok: true, t: "Tu tienda con venta por WhatsApp" },
          { ok: true, t: lim("productos", "Productos") },
          { ok: !!d.modulos.cursos, t: lim("cursos", "Cursos") + " y talleres" },
          { ok: !!d.modulos.documentos, t: lim("documentos", "Documentos") + " pagos" },
          { ok: !!d.modulos.articulos, t: "Artículos y blog" },
          { ok: !!d.modulos.servicios, t: lim("servicios", "Servicios") + " con turnos" },
          { ok: !!d.digitales, t: "Productos digitales con descarga" },
          { ok: !!d.modulos.promociones, t: "Promociones" },
          { ok: !!d.modulos.feed, t: "Feed de novedades" },
          { ok: !!d.landing, t: "Páginas de venta por ítem" },
          { ok: !!d.modulos.cursos, t: lim("alumnos", "Alumnos") + " en tus cursos" },
          { ok: !!d.modulos.cursos, t: lim("manuales", "Accesos manuales") + " de cortesía" }
        ];
      }
      TW._paisTienda = "AR";
      TW._consultarPaisIp();
      var gPeriodo = 1;
      function pintarPlanes() {
        TW.listaPlanes().forEach(function (k) { NOMBRES_PLAN[k] = TW.nombrePlan(k); });
        var cajaP = document.getElementById("g-periodos");
        var caja = document.getElementById("g-planes");
        if (!caja) return;
        var mesesDisp = [1, 3, 6, 12].filter(function (m) {
          return m === 1 || TW.listaPlanes().some(function (pk) { return !!TW.precioPlanPeriodo(pk, m); });
        });
        if (mesesDisp.indexOf(gPeriodo) < 0) gPeriodo = 1;
        if (cajaP) {
          cajaP.innerHTML = mesesDisp.map(function (m) {
            var ppP = m > 1 ? TW.precioPlanPeriodo("premium", m) : null;
            var dtoTxt = ppP && ppP.dto > 0 ? " <span class='g-per-dto'>−" + ppP.dto + "%</span>" : "";
            return "<button type='button' class='g-per" + (m === gPeriodo ? " on" : "") + "' data-meses='" + m + "'>" + TW.etiquetaPeriodo(m) + dtoTxt + "</button>";
          }).join("");
          cajaP.querySelectorAll(".g-per").forEach(function (b) {
            b.addEventListener("click", function () { gPeriodo = Number(b.getAttribute("data-meses")) || 1; pintarPlanes(); });
          });
        }
        caja.innerHTML = TW.listaPlanes().map(function (pk) {
          var d = TW.cfgPlan(pk);
          var pp = TW.precioPlanPeriodo(pk, gPeriodo) || TW.precioPlanPeriodo(pk, 1);
          var equiv = pp && pp.meses > 1 ? "<p class='g-plan-equiv'>Equivale a " + esc(TW.precio(Math.round(pp.ars / pp.meses))) + "/mes" + (pp.dto > 0 ? " · <strong>−" + pp.dto + "%</strong>" : "") + "</p>" : "";
          return "<article class='g-plan" + (pk === "premium" ? " g-pop" : "") + "'>" +
            (pk === "premium" ? "<span class='g-pop-badge'>El más elegido</span>" : "") +
            "<h3 class='g-plan-nombre'>" + NOMBRES_PLAN[pk] + "</h3>" +
            "<div class='g-plan-precio'>" + esc(TW.precio(pp ? pp.ars : d.precio)) + "<span class='g-plan-por'>" + esc(TW.etiquetaPeriodoCorta(pp ? pp.meses : 1)) + "</span></div>" +
            equiv +
            ((pp && pp.usd > 0) ? "<p class='s-precio-usd' style='display:none'>" + esc(TW.precio(pp.usd, "USD")) + esc(TW.etiquetaPeriodoCorta(pp.meses)) + " pagando con <img class='s-precio-usd-logo' src='https://www.google.com/s2/favicons?domain=paypal.com&sz=128' alt='' loading='lazy' onerror='this.remove()'> PayPal</p>" : "") +
            "<ul class='g-feats'>" + gFeatures(pk).map(function (f) {
              return "<li class='" + (f.ok ? "ok" : "no") + "'>" + (f.ok ? "✓ " : "— ") + esc(f.t) + "</li>";
            }).join("") + "</ul>" +
            "<button class='btn " + (pk === "premium" ? "btn-primario" : "") + " g-elegir' data-plan='" + pk + "' data-meses='" + (pp ? pp.meses : 1) + "' type='button'>Elegir " + NOMBRES_PLAN[pk] + "</button></article>";
        }).join("");
        caja.querySelectorAll(".g-elegir").forEach(function (b) {
          b.addEventListener("click", function () { gAbrirPago(b.getAttribute("data-plan"), Number(b.getAttribute("data-meses")) || 1); });
        });
      }
      TW.cargarPlanes().then(pintarPlanes);
      TW.sb.from("solicitudes_planes").select("plan, estado, creado, origen, mp_estado, pp_estado, dias").eq("usuario_id", user.id).order("creado", { ascending: false }).limit(1).maybeSingle().then(function (r) {
        var zona = document.getElementById("g-estado");
        if (!zona || !r.data) return;
        if (mpRet || ppRet) return;
        var etRenov = (function (dias) { dias = Number(dias) || 30; return dias === 90 ? "por 3 meses" : dias === 180 ? "por 6 meses" : dias === 360 ? "por 1 año" : "por " + dias + " días"; })(r.data.dias);
        // Un intento de pago sin completar (la orden se creo pero la
        // pasarela nunca reporto un pago) NO es un pago en
        // confirmacion: no se anuncia nada.
        var esIntento = (r.data.origen === "paypal" && (r.data.pp_estado || "created") === "created") || (r.data.origen === "mercadopago" && !r.data.mp_estado);
        if (r.data.estado === "pendiente" && !esIntento) zona.innerHTML = r.data.origen === "mercadopago"
          ? "<p class='g-aviso g-aviso-esp'>Tu pago del plan " + (NOMBRES_PLAN[r.data.plan] || r.data.plan) + " con Mercado Pago está en confirmación. Apenas se acredite, " + (esRenov ? "tu plan se renueva " + etRenov + "." : "acá mismo vas a poder crear tu sitio.") + "</p>"
          : r.data.origen === "paypal"
            ? "<p class='g-aviso g-aviso-esp'>Tu pago del plan " + (NOMBRES_PLAN[r.data.plan] || r.data.plan) + " con PayPal está en confirmación. Apenas se acredite, " + (esRenov ? "tu plan se renueva " + etRenov + "." : "acá mismo vas a poder crear tu sitio.") + "</p>"
          : "<p class='g-aviso g-aviso-esp'>Tu comprobante del plan " + (NOMBRES_PLAN[r.data.plan] || r.data.plan) + " está en revisión. " + (esRenov ? "Cuando lo aprobemos, tu plan se renueva " + etRenov + "." : "Cuando lo aprobemos, acá mismo vas a poder crear tu sitio.") + "</p>";
        else if (r.data.estado === "rechazado") zona.innerHTML = "<p class='g-aviso g-aviso-mal'>Tu última solicitud de plan fue rechazada. Revisá los datos de pago y volvé a intentarlo, o escribinos por WhatsApp.</p>";
      });
      async function gAbrirPago(pk, meses) {
        var viejoM = document.getElementById("g-modal");
        if (viejoM) viejoM.remove();
        var d = TW.cfgPlan(pk);
        var per = TW.precioPlanPeriodo(pk, meses) || TW.precioPlanPeriodo(pk, 1) || { ars: Number(d.precio) || 0, usd: 0, meses: 1, dias: 30, dto: 0 };
        var dtoRefPlan = 0, precioPlanFinal = per.ars;
        var codPlat = null;
        var precioUsdBase = per.usd;
        function usdDe(arsFinal) { return precioUsdBase > 0 && Number(per.ars) > 0 ? Math.round(precioUsdBase * (arsFinal / Number(per.ars)) * 100) / 100 : 0; }
        var precioUsdFinal = usdDe(precioPlanFinal);
        try {
          if (miPerfil && miPerfil.referido_afiliado_id) {
            var rPrev = await TW.sb.from("solicitudes_planes").select("id").eq("usuario_id", user.id).eq("estado", "aprobado").limit(1);
            if (!rPrev.data || !rPrev.data.length) {
              var rProgP = await TW.sb.from("programas_afiliados").select("descuento_pct").eq("scope", "plataforma").maybeSingle();
              if (rProgP.data && Number(rProgP.data.descuento_pct) > 0) {
                dtoRefPlan = Number(rProgP.data.descuento_pct);
                precioPlanFinal = Math.round(Number(per.ars) * (1 - dtoRefPlan / 100));
              }
            }
          }
        } catch (e) {}
        var metodos = [];
        var rc = await TW.sb.from("config_plataforma").select("valor").eq("clave", "plataforma_pagos").maybeSingle();
        if (rc.data && rc.data.valor) {
          try { metodos = JSON.parse(rc.data.valor).map(function (m) { return TW.normalizarMetodo(m, "AR"); }).filter(Boolean); } catch (e) { metodos = []; }
        }
        // Zona de pago de planes con el mismo estandar CRO que la de
        // las tiendas (auditoria 2026-12-04): total prominente, codigo
        // colapsado, pasarelas encapsuladas con boton de marca, nota
        // dorada y linea de seguridad; para el visitante extranjero
        // PayPal va primero.
        var pvPlan = TW.paisActual();
        var esExtranjeroPlan = !!pvPlan && pvPlan !== "AR";
        TW._consultarPaisIp();
        var notaPlan = "<div class='nota-premium'><span class='nota-dorada'>⚡ Tu pago se acredita en el momento y tu plan se activa al instante: sin esperas y sin enviar comprobantes.</span></div>";
        var bloqueMpPlan = (TW.mpPlanesActivo === false ? "" :
          "<div class='g-pasarela'>" +
          "<button class='btn g-btn-mp' id='g-mp-btn' type='button'>" + TW.logoMetodoHtml("Mercado Pago") + "<span>Pagar <strong class='g-mp-monto'>" + esc(TW.precio(precioPlanFinal)) + "</strong> con Mercado Pago</span></button>" +
          notaPlan +
          "<p class='g-seg'>🔒 Pago seguro procesado por Mercado Pago: no vemos ni guardamos los datos de tu tarjeta.</p>" +
          "<p class='p-error' id='g-mp-msg'></p></div>");
        var bloquePpPlan = (TW.paypalPlanesActivo === false || !(precioUsdFinal > 0) ? "" :
          "<div class='g-pasarela'>" +
          "<button class='btn g-btn-pp' id='g-pp-btn' type='button'>" + TW.logoMetodoHtml("PayPal") + "<span>Pagar <strong class='g-pp-monto'>" + esc(TW.precio(precioUsdFinal, "USD")) + "</strong> con PayPal</span></button>" +
          "<p class='g-pp-usd'>💵 PayPal cobra en dólares: el cargo será de <strong class='g-pp-usd-monto'>" + esc(TW.precio(precioUsdFinal, "USD")) + "</strong>.</p>" +
          notaPlan +
          "<p class='g-seg'>🔒 Pago seguro procesado por PayPal: no vemos ni guardamos los datos de tu tarjeta.</p>" +
          "<p class='p-error' id='g-pp-msg'></p></div>");
        var bloquesAutoPlan = esExtranjeroPlan ? bloquePpPlan + bloqueMpPlan : bloqueMpPlan + bloquePpPlan;
        var ov = document.createElement("div");
        ov.className = "g-modal-fondo";
        ov.id = "g-modal";
        ov.innerHTML = "<div class='g-modal' role='dialog' aria-modal='true'>" +
          "<div class='g-modal-cab'><h3>Plan " + NOMBRES_PLAN[pk] + (per.meses > 1 ? " · " + TW.etiquetaPeriodo(per.meses) : "") + "</h3>" +
                    "<button class='g-modal-x' type='button' aria-label='Cerrar'>✕</button></div>" +
          (dtoRefPlan > 0 ? "<p class='g-aviso g-aviso-ok'>Tenés " + dtoRefPlan + "% de descuento por venir de un afiliado (precio de lista " + esc(TW.precio(per.ars)) + "). Pagá " + esc(TW.precio(precioPlanFinal)) + ".</p>" : "") +
          "<div class='g-total'><span>Total a pagar</span><strong><span id='g-total-monto'>" + esc(TW.precio(precioPlanFinal)) + "</span><span class='g-total-por'>" + esc(TW.etiquetaPeriodoCorta(per.meses)) + "</span></strong></div>" +
          "<div class='g-cod-af'><button type='button' class='g-cod-toggle' id='g-cod-toggle'>¿Tenés un código? (de descuento o de afiliado)</button><div class='g-cod-cuerpo' id='g-cod-cuerpo' hidden><div class='af-enlace'><input type='text' id='g-cod' placeholder='Escribí el código' autocomplete='off'><button type='button' class='btn btn-fantasma' id='g-cod-btn'>Aplicar</button></div><p class='bajada' id='g-cod-msg'></p></div></div>" +
          bloquesAutoPlan +
          (metodos.length ? "<p>Pagá con cualquiera de estos medios y subí el comprobante. La activación es manual y puede demorar un poco.</p>" +
            metodos.map(function (m) {
              var notaG = m.nota ? "<span class='g-metodo-nota'>" + esc(m.nota) + "</span>" : "";
              var cabG = "<span class='g-metodo-t'>" + TW.logoMetodoHtml(m.servicio || "") + "<strong>" + esc(m.servicio) + "</strong>" + (m.moneda && m.moneda !== "ARS" ? " <span class='g-metodo-mon'>" + esc(m.moneda) + "</span>" : "") + "</span>";
              if (m.tipo === "datos") return "<div class='g-metodo es-datos'><button type='button' class='g-datos-abrir'>" + cabG + "<span class='g-datos-flecha' aria-hidden='true'>▾</span></button>" +
                "<div class='g-datos-detalle' hidden>" +
                "<div class='g-datos-pasos'><strong>Cómo pagar con " + esc(m.servicio) + ":</strong><ol><li>Transferí <strong>" + esc(TW.precio(precioPlanFinal)) + "</strong> a estos datos.</li><li>Guardá el comprobante.</li><li>Subilo acá abajo con «Ya pagué: enviar comprobante» y tu plan se activa al aprobarlo.</li></ol></div>" +
                m.datos.map(function (x) { return "<span class='g-dato-fila'>" + esc(x.etiqueta) + ": <strong>" + esc(x.valor) + "</strong><button type='button' class='g-datos-copiar' data-copiar='" + esc(x.valor) + "'>Copiar</button></span>"; }).join("") + notaG + "</div></div>";
              if (m.tipo === "qr") return "<div class='g-metodo'>" + cabG + "<img class='g-metodo-qr' src='" + esc(m.url) + "' alt='QR de pago'>" + notaG + "</div>";
              return "<div class='g-metodo'>" + cabG + "<a class='btn btn-primario btn-chico' href='" + esc(m.url) + "' target='_blank' rel='noopener'>Ir a pagar</a>" + notaG + "</div>";
            }).join("") +
            "<label class='g-campo'>Comprobante (foto o PDF) <input type='file' id='g-archivo' accept='image/*,.pdf'></label>" +
            "<label class='g-campo'>Tu WhatsApp (opcional) <input type='text' id='g-wpp' placeholder='11 5555 5555' autocomplete='off'></label>" +
            "<p class='p-error' id='g-pago-msg'></p>" +
            "<div class='p-acciones'><button class='btn btn-primario' id='g-enviar' type='button'>Ya pagué: enviar comprobante</button></div>"
          : ((TW.mpPlanesActivo !== false || (TW.paypalPlanesActivo !== false && precioUsdFinal > 0))
            ? "<p>¿Preferís pagar con otro medio? Escribinos por WhatsApp y lo coordinamos.</p>"
            : "<p>Todavía no cargamos los datos de pago acá. Escribinos por WhatsApp y te los pasamos al instante.</p>") +
            "<div class='p-acciones'><a class='btn btn-primario' href='https://wa.me/5491127470451?text=Hola%2C%20quiero%20el%20plan%20" + NOMBRES_PLAN[pk] + "%20de%20Emprendika.' target='_blank' rel='noopener'>" + ((TW.mpPlanesActivo !== false || (TW.paypalPlanesActivo !== false && precioUsdFinal > 0)) ? "Coordinarlo por WhatsApp" : "Pedir los datos por WhatsApp") + "</a></div>") +
          "</div>";
        document.body.appendChild(ov);
        ov.addEventListener("click", function (e) {
          if (e.target.closest("#g-cod-toggle")) {
            var cc = document.getElementById("g-cod-cuerpo");
            if (cc) cc.hidden = !cc.hidden;
            return;
          }
          var ab = e.target.closest(".g-datos-abrir");
          if (ab) {
            var det = ab.parentElement.querySelector(".g-datos-detalle");
            if (det) det.hidden = !det.hidden;
            return;
          }
          var cp = e.target.closest(".g-datos-copiar");
          if (cp) {
            var txtC = cp.getAttribute("data-copiar") || "";
            var hechoC = function () { var t0 = cp.textContent; cp.textContent = "¡Copiado!"; setTimeout(function () { cp.textContent = t0; }, 1600); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txtC).then(hechoC).catch(function () {});
            else {
              var taC = document.createElement("textarea");
              taC.value = txtC; document.body.appendChild(taC); taC.select();
              try { document.execCommand("copy"); hechoC(); } catch (e3) {}
              taC.remove();
            }
          }
        });
        function cerrar() { ov.remove(); }
        ov.addEventListener("click", function (e) { if (e.target === ov) cerrar(); });
        ov.querySelector(".g-modal-x").addEventListener("click", cerrar);
        var btnCodPlan = ov.querySelector("#g-cod-btn");
        if (btnCodPlan) btnCodPlan.addEventListener("click", async function () {
          var msgC = ov.querySelector("#g-cod-msg");
          var codIn = (ov.querySelector("#g-cod").value || "").trim();
          if (!codIn) { msgC.textContent = "Escribí el código primero."; return; }
          btnCodPlan.disabled = true; msgC.textContent = "Comprobando…";
          var rv = await TW.sb.rpc("validar_codigo_plan", { p_codigo: codIn, p_plan: pk });
          var dv = (!rv.error && rv.data) || null;
          if (dv && dv.ok) {
            codPlat = { id: dv.codigo_id, txt: dv.codigo, pct: Number(dv.pct) || 0 };
            precioPlanFinal = Math.round(Number(per.ars) * (1 - codPlat.pct / 100));
            var totM = ov.querySelector("#g-total-monto");
            if (totM) totM.textContent = TW.precio(precioPlanFinal);
            var bMpLbl = ov.querySelector(".g-mp-monto");
            if (bMpLbl) bMpLbl.textContent = TW.precio(precioPlanFinal);
            var bPpLbl = ov.querySelector(".g-pp-monto");
            if (bPpLbl) bPpLbl.textContent = TW.precio(usdDe(precioPlanFinal), "USD");
            var bPpUsd = ov.querySelector(".g-pp-usd-monto");
            if (bPpUsd) bPpUsd.textContent = TW.precio(usdDe(precioPlanFinal), "USD");
            var alcance = dv.meses == null ? "en todos tus pagos" : dv.meses === 1 ? "en tu primer pago" : "durante " + dv.meses + " meses";
            msgC.textContent = "Código " + codPlat.txt + " aplicado: −" + codPlat.pct + "% " + alcance + ". Pagás " + TW.precio(precioPlanFinal) + (dtoRefPlan > 0 ? " (reemplaza al descuento de afiliado: vale un solo beneficio por pago)" : "") + ".";
            btnCodPlan.disabled = false;
            return;
          }
          if (dv && dv.motivo && dv.motivo !== "no_existe") { msgC.textContent = dv.error || "Ese código no se pudo aplicar."; btnCodPlan.disabled = false; return; }
          var dC = await TW.aplicarCodigoManual(codIn);
          if (!dC) { msgC.textContent = "Ese código no es válido."; btnCodPlan.disabled = false; return; }
          if (dC.scope !== "plataforma") { msgC.textContent = "Ese código es de un sitio, no de Emprendika."; btnCodPlan.disabled = false; return; }
          await TW.sb.from("perfiles").update({ referido_afiliado_id: dC.afiliado_id }).eq("id", user.id);
          if (miPerfil) miPerfil.referido_afiliado_id = dC.afiliado_id;
          cerrar(); gAbrirPago(pk, per.meses);
        });
        var btnMp = ov.querySelector("#g-mp-btn");
        if (btnMp) btnMp.addEventListener("click", async function () {
          var msgMp = ov.querySelector("#g-mp-msg");
          var htmlMp0 = btnMp.innerHTML;
          btnMp.disabled = true; btnMp.textContent = "Abriendo Mercado Pago…";
          if (msgMp) msgMp.textContent = "";
          try {
            var sesMp = await TW.sb.auth.getSession();
            var jwtMp = sesMp && sesMp.data && sesMp.data.session ? sesMp.data.session.access_token : "";
            var respMp = await fetch("/api/mp/crear-pago-plan", {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jwtMp },
              body: JSON.stringify({ plan: pk, periodo: per.meses, codigo: codPlat ? codPlat.txt : "" })
            });
            var djMp = {};
            try { djMp = await respMp.json(); } catch (e) {}
            if (!respMp.ok || !djMp.init_point) throw new Error(djMp.error || "No se pudo iniciar el pago.");
            if (window.TW && window.TW.abrirPagoMP) window.TW.abrirPagoMP(djMp.init_point); else location.href = djMp.init_point;
          } catch (eMp) {
            if (msgMp) msgMp.textContent = eMp.message;
            btnMp.disabled = false; btnMp.innerHTML = htmlMp0;
          }
        });
        var btnPp = ov.querySelector("#g-pp-btn");
        if (btnPp) btnPp.addEventListener("click", async function () {
          var msgPp = ov.querySelector("#g-pp-msg");
          var htmlPp0 = btnPp.innerHTML;
          btnPp.disabled = true; btnPp.textContent = "Abriendo PayPal…";
          if (msgPp) msgPp.textContent = "";
          try {
            var sesPp2 = await TW.sb.auth.getSession();
            var jwtPp2 = sesPp2 && sesPp2.data && sesPp2.data.session ? sesPp2.data.session.access_token : "";
            var respPp2 = await fetch("/api/mp/conexion?prov=paypal&a=crear-orden-plan", {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jwtPp2 },
              body: JSON.stringify({ plan: pk, periodo: per.meses, codigo: codPlat ? codPlat.txt : "" })
            });
            var djPp2 = {};
            try { djPp2 = await respPp2.json(); } catch (e) {}
            if (!respPp2.ok || !djPp2.approve_url) throw new Error(djPp2.error || "No se pudo iniciar el pago.");
            location.href = djPp2.approve_url;
          } catch (ePp) {
            if (msgPp) msgPp.textContent = ePp.message;
            btnPp.disabled = false; btnPp.innerHTML = htmlPp0;
          }
        });
        var btnEnv = document.getElementById("g-enviar");
        if (btnEnv) btnEnv.addEventListener("click", async function () {
          var msg = document.getElementById("g-pago-msg");
          var arch = document.getElementById("g-archivo").files[0];
          if (!arch) { msg.textContent = "Subí el comprobante para que podamos verificar tu pago."; return; }
          btnEnv.disabled = true; msg.textContent = "";
          btnEnv.textContent = "Subiendo…";
          try {
            var up = await subirCloudinary(arch, true, { paraPlan: true });
            var ins = await TW.sb.from("solicitudes_planes").insert({
              usuario_id: user.id, plan: pk, monto: precioPlanFinal, dias: per.dias, afiliado_id: (miPerfil && miPerfil.referido_afiliado_id) || null,
              codigo_id: codPlat ? codPlat.id : null, codigo_pct: codPlat ? codPlat.pct : null, codigo_txt: codPlat ? codPlat.txt : null,
              whatsapp: (document.getElementById("g-wpp").value || "").trim() || null,
              archivo_url: up.secure_url, archivo_cloudinary_id: up.public_id, archivo_tipo: up.resource_type
            });
            if (ins.error) throw new Error(ins.error.message);
            ov.querySelector(".g-modal").innerHTML = "<div class='g-modal-cab'><h3>¡Comprobante enviado!</h3><button class='g-modal-x' type='button' aria-label='Cerrar'>✕</button></div>" +
              "<p>Recibimos el comprobante de tu plan " + NOMBRES_PLAN[pk] + ". Lo revisamos y, cuando esté aprobado, acá mismo se habilita el creador de tu sitio. Te avisamos por las notificaciones del panel.</p>" +
              "<div class='p-acciones'><button class='btn btn-primario' id='g-ok' type='button'>Entendido</button></div>";
            ov.querySelector(".g-modal-x").addEventListener("click", function () { cerrar(); location.reload(); });
            document.getElementById("g-ok").addEventListener("click", function () { cerrar(); location.reload(); });
          } catch (e2) {
            msg.textContent = "No se pudo enviar: " + e2.message;
            btnEnv.disabled = false; btnEnv.textContent = "Ya pagué: enviar comprobante";
          }
        });
      }
      forzarContratar = false;
      return;
    }
    if (!sitio) {
      cont.innerHTML = "<h2>Creá tu sitio</h2><p class='bajada'>Elegí el nombre y la dirección. Podés cambiar todo lo demás cuando quieras.</p>" +
        "<div class='p-bloque'><form id='f-crear'>" +
        "<label>Nombre del sitio <input type='text' name='nombre' required></label>" +
        "<label>Dirección (slug) <span class='p-slug-fila'><input type='text' name='slug' required pattern='[a-z0-9-]{3,40}' readonly data-slug-input><button type='button' class='p-slug-lapiz' data-slug-lapiz data-slug-info='nuevo' title='Editar la dirección' aria-label='Editar la dirección'>" + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>' + "</button></span></label>" +
        "<p class='p-ayuda'>Elegila bien: es la dirección permanente de tu sitio. Cambiarla después es posible, pero tus enlaces viejos van a depender de una redirección.</p>" +
        "<label>Descripción corta <textarea name='descripcion'></textarea></label>" +
        "<button class='btn btn-primario' type='submit'>Crear mi sitio</button>" +
        "<p class='p-error' id='e-crear'></p></form></div>";
      var inpN = cont.querySelector("[name=nombre]");
      var inpS = cont.querySelector("[name=slug]");
      inpN.addEventListener("input", function () { if (inpS.readOnly) inpS.value = slugDesde(inpN.value); });
      $("#f-crear").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var f = new FormData(ev.target);
        if (TW.slugReservado && TW.slugReservado(f.get("slug"))) { $("#e-crear").textContent = "La dirección «" + f.get("slug") + "» está reservada por la plataforma. Tocá el lápiz y elegí otra."; return; }
        var r = await TW.sb.from("sitios").insert({
          dueno_id: user.id, nombre: f.get("nombre"), slug: f.get("slug"), descripcion: f.get("descripcion") || ""
        }).select().maybeSingle();
        if (r.error) { $("#e-crear").textContent = "No se pudo crear: " + r.error.message; return; }
        sitio = r.data;
        await TW.sb.rpc("aplicar_plan_pendiente");
        var rSit = await TW.sb.from("sitios").select("*").eq("id", sitio.id).maybeSingle();
        if (rSit.data) sitio = rSit.data;
        vistaSitio(cont);
      });
      return;
    }
    var mods = sitio.modulos || {};
    var modulosDefs = [
      ["quienes", "Quién soy", "Tu presentación, tu foto y tu historia"],
      ["destacados", "Destacados", "La vidriera con lo que querés empujar primero"],
      ["productos", "Productos y servicios", "Tu catálogo con precios y tu link de cobro"],
      ["cursos", "Cursos", "Cursos y talleres en video y audio"],
      ["articulos", "Artículos", "Tu blog, sin depender de ninguna red social"],
      ["documentos", "Documentos", "Tu repositorio de archivos gratis y pagos"],
      ["promociones", "Promociones", "Avisos, lanzamientos y ofertas"],
      ["feed", "Feed de novedades", "Actualizaciones públicas y privadas por curso"],
      ["testimonios", "Testimonios", "Carrusel de fotos verticales que avanza solo: capturas, clientes, envíos"],
      ["equipo", "Equipo", "Fotos de tu equipo o de cómo trabajan, con el nombre de sección que vos elijas"],
      ["contacto", "Contacto", "Tu dirección, teléfono, horario, mapa de Google y redes en una sección propia, con animación"]
    ];
    var disenosDefs = [
      ["premium", "Gala", "#0d0906", "#c9a45c", "Títulos centrados, divisor ornamental y fotos con marco: el diseño de gala."],
      ["aurora", "Aurora", "#0d0a14", "#a78bfa", "Sin cajas: las fotos flotan sobre el fondo, el precio va en pastilla sobre la foto y los títulos son modernos. El diseño nuevo."],
      ["corporativa", "Corporativa", "#f6f7f9", "#2e6be6", "Claro y profesional, como la página de una empresa: cajas blancas con borde, azul corporativo y todo ordenado."],
      ["urbana", "Urbana", "#f4f2ec", "#c8f31d", "Cartelera callejera: bordes gruesos, sombras duras, tipografía gigante en mayúsculas y un acento ácido. Ideal para indumentaria urbana y marcas jóvenes."],
      ["abismo", "Abismo", "#0b0908", "#b3122e", "Cámara ritual: negro profundo, esquinas afiladas, serif de ceremonia y el emblema sobre el nombre. Pensado para magia negra, sendero izquierdo y trabajos oscuros."],
      ["boutique", "Boutique", "#fdf6f1", "#bc5a34", "Tienda de belleza: tonos empolvados, fotos en arco, tarjetas sin borde sobre fondos suaves y botones negros. Pensado para cosmética, skincare y perfumería."],
      ["editorial", "Editorial", "#fdfcf7", "#a6192e", "Diario clásico: cabecera gigante entre filetes, nota principal con foto a todo ancho, secciones con separadores y río de artículos. Pensado para revistas, blogs y creadores de contenido."]
    ];
    var paletasDefs = {
      premium: [
        ["dorado", "Dorado cálido", "#0d0906", "#c9a45c"],
        ["medianoche", "Oscuro cyan", "#030305", "#00e5ff"],
        ["violeta", "Violeta arcano", "#0d0a14", "#a78bfa"],
        ["esmeralda", "Verde esmeralda", "#0a120d", "#63b995"],
        ["terracota", "Claro terracota", "#f7f2e9", "#8a3324"]
      ],
      aurora: [
        ["dorado", "Dorado cálido", "#0d0906", "#c9a45c"],
        ["medianoche", "Oscuro cyan", "#030305", "#00e5ff"],
        ["violeta", "Violeta arcano", "#0d0a14", "#a78bfa"],
        ["escarlata", "Negro escarlata", "#0a0a0b", "#e02030"],
        ["esmeralda", "Verde esmeralda", "#0a120d", "#63b995"],
        ["terracota", "Claro terracota", "#f7f2e9", "#8a3324"],
        ["amanecer", "Claro amanecer", "#fdf1e7", "#c2502e"],
        ["lavanda", "Claro lavanda", "#f3effc", "#7440c8"],
        ["salvia", "Claro salvia", "#f3f6ee", "#3f7031"]
      ],
      corporativa: [
        ["indigo", "Azul corporativo", "#f6f7f9", "#2e6be6"],
        ["marino", "Azul marino", "#f4f6f9", "#0f4c8c"],
        ["grafito", "Gris grafito", "#f6f6f7", "#17181c"]
      ],
      urbana: [
        ["acido", "Ácido", "#f4f2ec", "#c8f31d"],
        ["naranja", "Naranja señal", "#f7f2ea", "#ff5a1f"],
        ["uva", "Uva eléctrico", "#f2f0fb", "#7b61ff"]
      ],
      abismo: [
        ["sangre", "Sangre y hueso", "#0b0908", "#b3122e"],
        ["azufre", "Azufre", "#0a0c09", "#c9a227"],
        ["qlifot", "Violeta qlifótico", "#0d0a12", "#8b5cf6"]
      ],
      boutique: [
        ["rosa", "Rosa empolvado", "#fdf6f1", "#bc5a34"],
        ["arena", "Arena cálida", "#faf6ee", "#9a7b2d"],
        ["lila", "Lila suave", "#f7f4fa", "#7a5ea8"]
      ],
      editorial: [
        ["tinta", "Tinta y papel", "#fdfcf7", "#a6192e"],
        ["prensa", "Azul prensa", "#fbfaf6", "#1d3fae"],
        ["sepia", "Sepia", "#faf5ec", "#7a4a21"]
      ]
    };
    var maquetaSitio = ["premium", "aurora", "corporativa", "urbana", "abismo", "boutique", "editorial"].indexOf(sitio.maqueta) !== -1 ? sitio.maqueta : "corporativa";
    var urlSitio = "/" + sitio.slug;
    var urlAbsoluta = new URL(urlSitio, location.href).href;
    var iconosPanel = [["vela", "Vela"], ["luna", "Luna"], ["estrella", "Estrella"], ["carta", "Carta de tarot"], ["libro", "Libro"], ["cristal", "Cristal"], ["ojo", "Ojo"], ["llave", "Llave"], ["pocion", "Poción"], ["planta", "Planta"], ["camion", "Envíos"], ["paquete", "Paquete"], ["remera", "Ropa"], ["comida", "Comida"], ["tarjeta", "Tarjeta / pagos"], ["billete", "Efectivo"], ["reloj", "Horario"], ["pin", "Ubicación"], ["escudo", "Garantía"], ["etiqueta", "Ofertas"], ["regalo", "Regalo"], ["calendario", "Reservas / turnos"], ["check", "Check"], ["corazon", "Corazón"], ["casa", "Local"]];
    var rasgosSitio = Array.isArray(sitio.rasgos) ? sitio.rasgos : [];
    var configSitio = sitio.config || {};
    // Textos editables de las secciones: los mismos titulos y bajadas
    // que sitio.js usa por defecto en cada llamada a seccion().
    var seccionesTextosDefs = [
      ["destacados", "Destacados", ""],
      ["productos", "Productos y servicios", ""],
      ["cursos", "Cursos y talleres", "Clases en video y audio, para mirar a tu ritmo."],
      ["articulos", "Artículos", ""],
      ["documentos", "Documentos", "Material de estudio del maestro."],
      ["promociones", "Promociones", ""],
      ["novedades", "Novedades", ""],
      ["contacto", "Contacto", ""]
    ];
    var seccionesTextosSitio = (configSitio && configSitio.secciones_textos) || {};
    var rubrosDefs = [["general", "General"], ["ropa", "Indumentaria / ropa"], ["calzado", "Calzado"], ["comida", "Comida y bebidas"], ["servicios", "Servicios"], ["digital", "Productos digitales"]];
    var tallesDefs = [["letras", "En letras (XS, S, M, L, XL…)"], ["numeros", "En números (38, 40, 42…)"], ["ninguno", "Mi tienda no usa talles"]];
    // Los mismos dibujos SVG que usa el sitio publico (ICONOS en sitio.js).
    var ICONOS_RASGO = {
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
    // Cada punto fuerte es una tarjeta: vista previa tal como se ve
    // en el sitio, texto y selector de iconos en grilla (sin listas
    // desplegables). El icono elegido vive en data-icono de la tarjeta.
    function tarjetaPunto(r) {
      var icono = r && ICONOS_RASGO[r.icono] ? r.icono : "estrella";
      var titulo = r ? (r.titulo || "") : "";
      var desc = r ? (r.descripcion || "") : "";
      return "<div class='pf-card' data-icono='" + icono + "'>" +
        "<div class='pf-vista'><span class='pf-vista-ico'>" + ICONOS_RASGO[icono] + "</span>" +
        "<span class='pf-vista-titulo'>" + (titulo ? esc(titulo) : "Tu punto fuerte") + "</span>" +
        "<span class='pf-vista-desc'>" + esc(desc) + "</span>" +
        "<button type='button' class='pf-quitar' title='Quitar' aria-label='Quitar'>✕</button></div>" +
        "<label>Título <input type='text' class='c-rasgo-titulo' value='" + esc(titulo) + "' placeholder='Envíos a todo el país'></label>" +
        "<label>Descripción (opcional) <input type='text' class='c-rasgo-desc' value='" + esc(desc) + "' placeholder='Salidas todos los días, llega en 24-48 h'></label>" +
        "<div class='pf-iconos'>" + iconosPanel.map(function (o) {
          return "<button type='button' class='pf-ico" + (o[0] === icono ? " activo" : "") + "' data-ico='" + o[0] + "' title='" + o[1] + "'>" + ICONOS_RASGO[o[0]] + "</button>";
        }).join("") + "</div></div>";
    }
    // Testimonios: fotos verticales 9:16 en carrusel (maximo 5). La
    // tarjeta guarda la URL en un campo oculto; el texto es el pie.
    var testisSitio = Array.isArray(sitio.testimonios) ? sitio.testimonios : [];
    function tarjetaTesti(t) {
      var url = t ? (t.imagen_url || "") : "";
      var texto = t ? (t.texto || "") : "";
      return "<div class='ts-card'>" +
        "<div class='ts-vista'>" + (url ? "<img class='ts-img' src='" + esc(url) + "' alt=''>" : "<span class='ts-vacio'>Sin foto todavía</span>") +
        "<button type='button' class='pf-quitar ts-quitar' title='Quitar' aria-label='Quitar'>✕</button></div>" +
        "<input type='hidden' class='ts-url' value='" + esc(url) + "'>" +
        "<label class='btn btn-fantasma c-subir'>Subir foto 9:16<input type='file' class='ts-file' accept='image/*' hidden></label>" +
        "<label class='ts-pie'><input type='checkbox' class='ts-pie-check'" + (!t || t.pie !== false ? " checked" : "") + "> Mostrar pie de foto</label>" +
        "<label>Pie de foto <input type='text' class='ts-texto' value='" + esc(texto) + "' placeholder='Marina · “¡Llegó en el día!”'" + (t && t.pie === false ? " disabled" : "") + "></label>" +
        "<p class='p-ayuda ts-estado'></p></div>";
    }
    var redesSitio = sitio.redes || {};
    var equipoSitioP = Array.isArray(sitio.equipo) ? sitio.equipo : [];
    function tarjetaEquipo(e) {
      var url = e ? (e.imagen_url || "") : "";
      return "<div class='ts-card eq-card'>" +
        "<div class='ts-vista'>" + (url ? "<img class='ts-img eq-img' src='" + esc(url) + "' alt=''>" : "<span class='ts-vacio'>Sin foto todavía</span>") +
        "<button type='button' class='pf-quitar eq-quitar' title='Quitar' aria-label='Quitar'>✕</button></div>" +
        "<input type='hidden' class='eq-url' value='" + esc(url) + "'>" +
        "<label class='btn btn-fantasma c-subir'>Subir foto<input type='file' class='eq-file' accept='image/*' hidden></label>" +
        "<label>Título <input type='text' class='eq-titulo' value='" + esc(e ? (e.titulo || "") : "") + "' placeholder='Marina · Fundadora, o «Así trabajamos»'></label>" +
        "<label>Texto <input type='text' class='eq-texto' value='" + esc(e ? (e.texto || "") : "") + "' placeholder='Qué hace, o qué muestra la foto (opcional)'></label>" +
        "<p class='p-ayuda eq-estado'></p>" +
        "<button type='button' class='btn btn-fantasma eq-quitar-btn'>Quitar tarjeta</button></div>";
    }
    function cuerpoModulo(key) {
      var h = "";
      var sectKey = key === "feed" ? "novedades" : key;
      var sd = null;
      seccionesTextosDefs.forEach(function (x) { if (x[0] === sectKey) sd = x; });
      if (sd) {
        var g = seccionesTextosSitio[sectKey] || {};
        h += "<div class='p-dos'><label>Título de la sección <input type='text' name='sect_titulo_" + sectKey + "' value='" + esc(g.titulo || "") + "' placeholder='" + esc(sd[1]) + "'></label>" +
          "<label>Descripción <input type='text' name='sect_bajada_" + sectKey + "' value='" + esc(g.bajada || "") + "' placeholder='" + esc(sd[2] || "Sin descripción (opcional)") + "'></label></div>";
      }
      if (key === "quienes") {
        h += "<p class='p-ayuda'>Tu foto y tu historia se editan en la pestaña «Identidad». Acá van tus puntos fuertes: las tarjetas con icono que se ven bajo tu presentación. Escribí el texto y tocá un icono para elegirlo. Hasta 6.</p>" +
          "<div class='p-acciones'><button type='button' class='btn btn-fantasma' data-ctab='identidad'>Editar mi presentación</button></div>" +
          "<div id='c-rasgos' class='pf-grid'>" + (rasgosSitio.length ? rasgosSitio.map(tarjetaPunto).join("") : tarjetaPunto(null)) + "</div>" +
          "<button type='button' class='btn btn-fantasma' id='c-rasgo-agregar'>+ Agregar punto fuerte</button>";
      }
      if (key === "destacados") {
        h += "<p class='p-ayuda'>Los destacados se eligen en el editor de cada ítem: productos, servicios, cursos, documentos y artículos tienen su interruptor «Destacado». Acá solo lo prendés, lo ordenás y le ponés título.</p>";
      }
      var irVista = { productos: [["productos", "Editar productos"], ["servicios", "Editar servicios"]], cursos: [["cursos", "Editar cursos y lecciones"]], articulos: [["articulos", "Editar artículos"]], documentos: [["documentos", "Editar documentos"]], promociones: [["promociones", "Editar promociones"]], feed: [["feed", "Editar el feed"]] }[key];
      if (irVista) h += "<div class='p-acciones'>" + irVista.map(function (par) { return "<button type='button' class='btn btn-fantasma' data-ir-vista='" + par[0] + "'>" + par[1] + "</button>"; }).join("") + "</div>";
      if (key === "testimonios") {
        h += "<label>Nombre de la sección <input type='text' name='testimonios_titulo' value='" + esc(sitio.testimonios_titulo || "") + "' placeholder='Testimonios'></label>" +
          "<p class='p-ayuda'>Fotos verticales (9:16) en un carrusel que avanza solo cada 4 segundos: capturas de pantalla, clientes contentos, indicaciones de envío. Hasta 5 fotos.</p>" +
          "<div id='c-testis' class='ts-grid'>" + (testisSitio.length ? testisSitio.map(tarjetaTesti).join("") : tarjetaTesti(null)) + "</div>" +
          "<button type='button' class='btn btn-fantasma' id='c-testi-agregar'>+ Agregar foto</button>";
      }
      if (key === "equipo") {
        h += "<label>Nombre de la sección <input type='text' name='equipo_titulo' value='" + esc(sitio.equipo_titulo || "") + "' placeholder='Equipo'></label>" +
          "<p class='p-ayuda'>Fotos de las personas de tu equipo o de cómo se trabaja en tu negocio, cada una con su título y un texto corto. Hasta 8 fotos. El nombre puede ser «Equipo», «Nosotros», «Así trabajamos» o lo que quieras.</p>" +
          "<div id='c-equipo' class='ts-grid'>" + (equipoSitioP.length ? equipoSitioP.map(tarjetaEquipo).join("") : tarjetaEquipo(null)) + "</div>" +
          "<button type='button' class='btn btn-fantasma' id='c-equipo-agregar'>+ Agregar foto</button>";
      }
      if (key === "contacto") {
        h += "<div class='p-dos'><label>WhatsApp (solo números, con código de país) <input type='text' name='whatsapp' value='" + esc(sitio.whatsapp || "") + "'></label>" +
          "<label>Email de contacto <input type='text' name='email' value='" + esc(sitio.email || "") + "'></label></div>" +
          "<h4 class='mod-sub'>Redes sociales</h4><p class='p-ayuda'>Pegá la dirección completa de cada red (por ejemplo https://instagram.com/tucuenta). Aparecen con su icono en el pie de tu sitio, junto a tus datos de contacto. Dejá vacío lo que no uses.</p>" +
          "<div class='p-dos'><label>Instagram <input type='text' name='red_instagram' value='" + esc(redesSitio.instagram || "") + "' placeholder='https://instagram.com/…'></label>" +
          "<label>Facebook <input type='text' name='red_facebook' value='" + esc(redesSitio.facebook || "") + "' placeholder='https://facebook.com/…'></label></div>" +
          "<div class='p-dos'><label>TikTok <input type='text' name='red_tiktok' value='" + esc(redesSitio.tiktok || "") + "' placeholder='https://tiktok.com/@…'></label>" +
          "<label>YouTube <input type='text' name='red_youtube' value='" + esc(redesSitio.youtube || "") + "' placeholder='https://youtube.com/@…'></label></div>" +
          "<h4 class='mod-sub'>Datos de la sección</h4><p class='p-ayuda'>Dirección, teléfono, horario y el mapa de Google de esta sección, junto a tu WhatsApp, tu email y tus redes. Para el mapa, pegá el enlace de inserción de Google Maps (en Maps: Compartir → Insertar un mapa) o dejalo vacío y se genera solo desde tu dirección.</p>" +
          "<div class='p-dos'><label>Dirección del local <input type='text' name='direccion' value='" + esc(sitio.direccion || "") + "' placeholder='Av. Siempreviva 742, Ciudad'></label>" +
          "<label>Teléfono <input type='text' name='telefono' value='" + esc(sitio.telefono || "") + "' placeholder='011 4444-4444'></label></div>" +
          "<div class='p-dos'><label>Horario de atención <input type='text' name='horario' value='" + esc(sitio.horario || "") + "' placeholder='Lun a Vie · 9 a 18 h'></label>" +
          "<label>Mapa de Google (enlace de inserción) <input type='text' name='mapa_url' value='" + esc(sitio.mapa_url || "") + "' placeholder='https://www.google.com/maps/embed?…'></label></div>";
      }
      return h || "<p class='p-ayuda'>Este módulo no tiene ajustes propios.</p>";
    }
    var metodosSitio = TW.metodosDeSitio(configSitio);
    cont.innerHTML =
      "<div class='p-bloque c-resumen'>" +
        "<div class='c-url'><span class='c-url-texto'>" + esc(urlAbsoluta).replace(/\//g, "/<wbr>") + "</span>" +
        "<button class='btn btn-fantasma btn-chico' type='button' id='c-copiar'>Copiar</button>" +
        "<a class='btn btn-fantasma btn-chico' href='" + urlSitio + "' target='_blank' rel='noopener'>Abrir</a>" +
        "<span class='c-plan" + (sitio.plan === "premium" ? " c-plan-premium" : "") + "'>Plan " + esc(sitio.plan) + "</span>" +
        (sitio.publicado ? "" : "<span class='c-plan'>Sin publicar</span>") + "</div>" +
      "</div>" +
      "<div class='constructor'>" +
      "<form id='f-sitio' class='c-form'>" +
      "<div class='c-tabs' role='tablist' aria-label='Secciones de Mi sitio'>" +
      "<button type='button' class='c-tab activa' data-ctab='identidad'>Identidad</button>" +
      "<button type='button' class='c-tab' data-ctab='tienda'>Tienda y cobros</button>" +
      "<button type='button' class='c-tab' data-ctab='modulos'>Módulos</button></div>" +
      "<div class='c-tab-panel' data-cpanel='identidad'>" +
      "<div class='p-bloque'><h3>Identidad</h3>" +
      "<label>Nombre <input type='text' name='nombre' value='" + esc(sitio.nombre) + "'></label>" +
      "<label>Descripción corta <textarea name='descripcion'>" + esc(sitio.descripcion) + "</textarea></label>" +
      "<label>Quién soy / quiénes somos <textarea name='quienes_somos' class='grande'>" + esc(sitio.quienes_somos) + "</textarea></label></div>" +
      "<div class='p-bloque'><h3>Apariencia</h3>" +
      "<p class='p-ayuda'>Hay " + disenosDefs.length + " diseños. Elegí el diseño y después el color dentro de ese diseño.</p>" +
      "<div class='temas'>" + disenosDefs.map(function (dd) {
        return "<label class='tema-card'><input type='radio' name='maqueta' value='" + dd[0] + "'" + (maquetaSitio === dd[0] ? " checked" : "") + ">" +
          "<span class='tema-prev' style='--tp-fondo:" + dd[2] + ";--tp-acento:" + dd[3] + "'><span class='tema-barra'></span><span class='tema-linea'></span><span class='tema-linea corta'></span></span>" +
          "<span class='tema-nombre'>Diseño " + dd[1] + "</span><span class='tema-desc'>" + dd[4] + "</span></label>";
      }).join("") + "</div>" +
      ["premium", "aurora", "corporativa", "urbana", "abismo", "boutique", "editorial"].map(function (mq) {
        return "<div class='paletas' id='paletas-" + mq + "'" + (maquetaSitio === mq ? "" : " hidden") + ">" +
          paletasDefs[mq].map(function (pd) {
            return "<label class='paleta'><input type='radio' name='tema' value='" + pd[0] + "'" + (sitio.tema === pd[0] ? " checked" : "") + ">" +
              "<span class='paleta-muestra' style='background:linear-gradient(90deg," + pd[2] + " 50%," + pd[3] + " 50%)'></span>" +
              "<span class='paleta-nombre'>" + pd[1] + "</span></label>";
          }).join("") + "</div>";
      }).join("") +
      "<div class='p-dos'><label>Color de acento (opcional) <span class='c-acento'><input type='text' name='acento' id='c-acento-texto' value='" + esc(sitio.acento || "") + "' placeholder='#00e5ff'><input type='color' id='c-acento-color' value='" + esc(sitio.acento || "#00e5ff") + "'></span></label>" +
      "<label>Texto del pie de página <input type='text' name='footer_texto' value='" + esc(sitio.footer_texto) + "'></label></div>" +
      "<div class='c-imgbloque'><span class='c-imgb-et'>Imagen de fondo (opcional)</span>" +
      "<div class='c-fondo-fila'><img class='c-mini c-fondo-mini' id='c-fondo-mini' alt='Fondo actual' src='" + esc(sitio.fondo_url || "") + "'" + (sitio.fondo_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir imagen<input type='file' id='c-fondo-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-fondo-url'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' data-quitar-url='c-fondo-url'" + (sitio.fondo_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='fondo_url' id='c-fondo-url' class='c-url-input' value='" + esc(sitio.fondo_url || "") + "' placeholder='https://…' hidden>" +
      "<span class='c-ayuda' id='c-fondo-estado'>Se muestra detrás de todo tu sitio, con un velo para que el texto se lea.</span></div>" +
      "<div class='c-imgbloque'><span class='c-imgb-et'>Logo</span>" +
      "<div class='c-fondo-fila'><img class='c-mini' id='c-logo-img' alt='' src='" + esc(sitio.logo_url || "") + "'" + (sitio.logo_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir logo<input type='file' id='c-logo-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-logo'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' data-quitar-url='c-logo'" + (sitio.logo_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='logo_url' id='c-logo' class='c-url-input' value='" + esc(sitio.logo_url || "") + "' placeholder='https://…' hidden>" +
      "<span class='c-ayuda' id='c-logo-estado'>Tu logo va en la barra de tu sitio. Si no cargás un favicon propio, también se usa como icono de la pestaña. Se ajusta solo al alto de la barra: puede ser ancho, cuadrado o con fondo transparente, y no se recorta.</span></div>" +
      "<div class='c-imgbloque'><span class='c-imgb-et'>Favicon</span>" +
      "<div class='c-fondo-fila'><img class='c-mini' id='c-favicon-img' alt='' src='" + esc(configSitio.favicon_url || "") + "'" + (configSitio.favicon_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir favicon<input type='file' id='c-favicon-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-favicon'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' id='c-favicon-quitar' data-quitar-url='c-favicon'" + (configSitio.favicon_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='favicon_url' id='c-favicon' class='c-url-input' value='" + esc(configSitio.favicon_url || "") + "' placeholder='https://…' hidden>" +
      "<input type='hidden' name='favicon_tamanos' id='c-favicon-tamanos' value='" + esc(JSON.stringify(configSitio.favicon_tamanos || {})) + "'>" +
      "<span class='c-ayuda' id='c-favicon-estado'>El icono de la pestaña del navegador y de Google. Subí una imagen cuadrada (512 × 512 px ideal): los tamaños se generan solos. Si no cargás ninguno, se usa tu logo, y si tampoco hay logo, el de Emprendika.</span></div>" +
      "<div class='c-imgbloque'><span class='c-imgb-et'>Portada</span>" +
      "<div class='c-fondo-fila'><img class='c-mini' id='c-foto-img' alt='' src='" + esc(sitio.foto_url || "") + "'" + (sitio.foto_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir portada<input type='file' id='c-foto-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-foto'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' data-quitar-url='c-foto'" + (sitio.foto_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='foto_url' id='c-foto' class='c-url-input' value='" + esc(sitio.foto_url || "") + "' placeholder='https://…' hidden>" +
      "<span class='c-ayuda' id='c-foto-estado'>Es la imagen principal de tu sitio: ocupa todo el encabezado. Tamaño sugerido: 1600 × 900 px. Al subirla se comprime sola, con buena calidad y poco peso.</span></div>" +
      "<div class='c-imgbloque'><span class='c-imgb-et'>Foto de perfil</span>" +
      "<div class='c-fondo-fila'><img class='c-mini c-perfil-mini' id='c-perfil-img' alt='' src='" + esc(sitio.avatar_url || "") + "'" + (sitio.avatar_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir foto<input type='file' id='c-perfil-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-perfil'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' data-quitar-url='c-perfil'" + (sitio.avatar_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='avatar_url' id='c-perfil' class='c-url-input' value='" + esc(sitio.avatar_url || "") + "' placeholder='https://…' hidden>" +
      "<span class='c-ayuda' id='c-perfil-estado'>Una foto tuya o de tu marca: se muestra en un círculo junto al nombre de tu sitio. Tamaño sugerido: 800 × 800 px.</span>" +
      "<label class='mod-fila'><span class='mod-info'><span class='mod-nombre'>Mostrar en el sitio</span><span class='mod-desc'>Prende o apaga el círculo con tu foto en la web, sin borrar la foto</span></span>" +
      "<input type='checkbox' class='mod-switch' name='avatar_visible'" + (configSitio.avatar_visible !== false ? " checked" : "") + "></label></div></div>" +
      "<div class='p-bloque'><h3>SEO y vista previa social</h3>" +
      "<p class='p-ayuda'>Así aparece tu sitio cuando lo comparten en WhatsApp o Facebook y cuando sale en Google. Si dejás los textos vacíos, se arman solos desde el nombre y la descripción de tu sitio.</p>" +
      "<label>Título para buscadores y redes (opcional) <input type='text' name='seo_titulo' value='" + esc(sitio.seo_titulo || "") + "' placeholder='Vacío = el nombre de tu sitio'></label>" +
      "<label>Descripción corta (opcional) <textarea name='seo_descripcion' rows='3' placeholder='Vacío = el comienzo de la descripción de tu sitio'>" + esc(sitio.seo_descripcion || "") + "</textarea></label>" +
      "<span class='c-ayuda'>La frase que acompaña al título al compartir: unas 160 letras alcanzan.</span>" +
      "<label class='mod-fila'><span class='mod-info'><span class='mod-nombre'>Aparecer en Google</span><span class='mod-desc'>Si lo apagás, tu sitio sigue visible para quien tenga el enlace, pero Google no lo indexa ni lo muestra en búsquedas.</span></span>" +
      "<input type='checkbox' class='mod-switch' name='indexable'" + (configSitio.indexable !== false && configSitio.es_ejemplo !== true ? " checked" : "") + "></label>" +
      "<label class='mod-fila'><span class='mod-info'><span class='mod-nombre'>Usar mi portada como imagen al compartir</span><span class='mod-desc'>Es la imagen de la vista previa en WhatsApp, Facebook y Google. Apagalo si querés una imagen distinta, solo para compartir.</span></span>" +
      "<input type='checkbox' class='mod-switch' name='og_usar_portada' id='c-og-tilde'" + (sitio.og_usar_portada !== false ? " checked" : "") + "></label>" +
      "<div class='c-imgbloque' id='c-og-bloque'" + (sitio.og_usar_portada !== false ? " hidden" : "") + "><span class='c-imgb-et'>Imagen para compartir</span>" +
      "<div class='c-fondo-fila'><img class='c-mini' id='c-og-img' alt='' src='" + esc(sitio.og_imagen_url || "") + "'" + (sitio.og_imagen_url ? "" : " hidden") + ">" +
      "<label class='btn btn-fantasma c-subir'>Subir imagen<input type='file' id='c-og-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle='c-og'>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-sitio' data-quitar-url='c-og'" + (sitio.og_imagen_url ? "" : " hidden") + ">Quitar</button></div>" +
      "<input type='text' name='og_imagen_url' id='c-og' class='c-url-input' value='" + esc(sitio.og_imagen_url || "") + "' placeholder='https://…' hidden>" +
      "<span class='c-ayuda' id='c-og-estado'>Tamaño sugerido: 1200 × 630 px. Solo se usa en las vistas previas: no cambia la portada de tu sitio.</span></div></div>" +
      "<div class='p-bloque'><h3>Dirección de tu sitio</h3>" +
      "<p class='p-ayuda'>Tu dirección es <b>" + esc(urlAbsoluta).replace(/\//g, "/<wbr>") + "</b>. Cambiar la última parte es posible, pero tiene consecuencias: el botón de cambiar primero te muestra las advertencias.</p>" +
      "<div class='c-dir-fila'><input type='text' id='c-slug-nuevo' value='" + esc(sitio.slug) + "' pattern='[a-z0-9-]{3,40}' autocomplete='off' readonly>" +
      "<button class='p-slug-lapiz' type='button' data-slug-lapiz data-slug-info='sitio' title='Editar la dirección' aria-label='Editar la dirección'>" + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>' + "</button>" +
      "<button class='btn btn-fantasma' type='button' id='c-slug-revisar'>Cambiar dirección…</button></div>" +
      "<p class='p-error' id='e-slug'></p>" +
      "<div class='c-aviso' id='c-slug-aviso' hidden>" +
      "<p class='c-aviso-titulo'>Antes de cambiar tu dirección, tené en cuenta:</p>" +
      "<ul>" +
      "<li>Todos los enlaces con tu dirección actual que ya compartiste (WhatsApp, redes sociales, tarjetas, códigos QR) van a depender de una <b>redirección automática</b> a la nueva. Funciona, pero una dirección estable siempre rinde mejor que una redirección.</li>" +
      "<li>Si tu sitio ya aparece en <b>Google</b>, va a tener que volver a ubicarlo con la dirección nueva: podés perder posiciones.</li>" +
      "<li>Solo queda guardada <b>una</b> dirección anterior: si cambiás dos veces, la primera deja de redirigir.</li>" +
      "<li>La nueva dirección tiene que estar <b>libre</b>: si otro sitio ya la usa, no se puede.</li>" +
      "<li>Cambiala solo si hace falta: un error de tipeo o el cambio de nombre de tu negocio. Una dirección que no cambia es parte de tu marca.</li>" +
      "</ul>" +
      "<label class='check'><input type='checkbox' id='c-slug-entiendo'> Entiendo las consecuencias y quiero cambiar mi dirección</label>" +
      "<div class='p-acciones'><button class='btn btn-primario' type='button' id='c-slug-confirmar' disabled>Confirmar el cambio</button>" +
      "<button class='btn btn-fantasma' type='button' id='c-slug-cancelar'>Cancelar</button></div>" +
      "</div>" +
      "<p class='p-ok' id='ok-slug'></p></div>" +
      "</div>" +
      "<div class='c-tab-panel' data-cpanel='tienda' hidden>" +
      "<div class='p-bloque'><h3>Tienda</h3>" +
      "<p class='p-ayuda'>El rubro y el sistema de talles ajustan tu catálogo: en cada producto podés cargar talles con su stock, categorías, precio de oferta y ofertas flash con cuenta regresiva.</p>" +
      "<div class='p-dos'><label>Rubro <select name='rubro'>" +
      rubrosDefs.map(function (r) { return "<option value='" + r[0] + "'" + (sitio.rubro === r[0] ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") +
      "</select></label>" +
      "<label>Sistema de talles <select name='talle_sistema'>" +
      tallesDefs.map(function (t) { return "<option value='" + t[0] + "'" + ((configSitio.talle_sistema || "letras") === t[0] ? " selected" : "") + ">" + t[1] + "</option>"; }).join("") +
      "</select></label></div>" +
      "<label class='p-inline'>Avisar «últimas unidades» cuando el stock sea de <input type='number' name='stock_bajo' min='0' step='1' value='" + esc(configSitio.stock_bajo !== undefined ? configSitio.stock_bajo : 3) + "'> o menos</label>" +
      "<label><input type='checkbox' name='mostrar_stock'" + (configSitio.mostrar_stock ? " checked" : "") + "> Mostrar el stock en las tarjetas y en la página de cada producto (también la cantidad por talle)</label>" +
      "<label><input type='checkbox' name='pago_anticipado_fisicos'" + (configSitio.pago_anticipado_fisicos ? " checked" : "") + "> Permitir el pago anticipado en productos físicos (si no, se venden solo por WhatsApp: confirmás el stock antes de cobrar)</label>" +
      "<label>Texto del botón de los productos digitales <input type='text' name='texto_boton_digital' maxlength='40' placeholder='Adquiérelo ya' value='" + esc(configSitio.texto_boton_digital || "") + "'></label>" +
      "<label>Texto del botón de los servicios <input type='text' name='texto_boton_servicio' maxlength='40' placeholder='Consultar por WhatsApp' value='" + esc(configSitio.texto_boton_servicio || "") + "'></label>" +
      "<p class='p-ayuda'>En las tarjetas, los productos digitales no muestran «Consultar»: muestran este botón, que lleva a la página del producto, donde el cliente paga con tus métodos. Si lo dejás vacío, dice «Adquiérelo ya».</p>" +
      "<label><input type='checkbox' name='gestion_whatsapp'" + (configSitio.gestion_whatsapp ? " checked" : "") + "> Gestionar las ventas digitales por WhatsApp: el comprador me envía el comprobante por WhatsApp y le entrego el producto por ahí (sin descarga en la página)</label>" +
      "</div>" +
      "<div class='p-bloque'><h3>Cobros</h3>" +
      "<p class='p-ayuda'>Las conexiones de Mercado Pago y PayPal se activan al conectar: no necesitás guardar para que empiecen a valer. Todo lo demás de esta pestaña sí se guarda con el botón «Guardar cambios».</p></div>" +
      "<div class='p-bloque'><h3>Métodos de cobro manuales</h3>" +
      "<p class='p-ayuda'>Los métodos generales de tu sitio: se usan en todos tus cursos, productos y documentos, salvo que un ítem tenga los suyos propios. Cada método puede ser un link de pago o un código QR, del país que elijas.</p>" +
      "<label>País de tu sitio <select name='pais'>" +
      Object.keys(TW.PAISES).filter(function (cod) { return cod !== "INT"; }).map(function (cod) { return "<option value='" + cod + "'" + ((configSitio.pais || "AR") === cod ? " selected" : "") + ">" + TW.PAISES[cod].nombre + "</option>"; }).join("") +
      "</select></label>" +
      "<p class='p-ayuda'>Es el país principal de tu página: al agregar un método, primero salen los servicios de ese país. Igual podés sumar métodos de otros países e internacionales.</p>" +
      "<div class='p-dos'><label>Moneda de tus precios <select name='moneda' id='c-moneda'>" +
      Object.keys(TW.MONEDAS).map(function (cod) { return "<option value='" + cod + "'" + (TW.monedaNativa(configSitio) === cod ? " selected" : "") + ">" + cod + " · " + TW.MONEDAS[cod].nombre + "</option>"; }).join("") +
      "</select></label></div>" +
      "<p class='p-ayuda'>Todos tus precios se cargan y se muestran en esta moneda. Cada método de pago, además, declara en qué moneda cobra (abajo, al editarlo).</p>" +
      "<p class='mtm-paso'>Monedas que aceptás</p><div class='c-monedas' id='c-monedas'>" +
      Object.keys(TW.MONEDAS).map(function (cod) { return "<label class='p-inline'><input type='checkbox' name='moneda_aceptada' value='" + cod + "'" + (TW.monedasAceptadas(configSitio).indexOf(cod) >= 0 ? " checked" : "") + "> " + cod + " · " + TW.MONEDAS[cod].nombre + "</label>"; }).join("") +
      "</div>" +
      "<div id='c-cotizaciones'></div>" +
      "<div class='mt-editor' id='c-metodos'><div class='mt-cards'></div>" +
      "<button type='button' class='btn btn-fantasma' id='c-metodo-agregar' data-mt-add>+ Agregar método</button></div></div>" +
      "<div class='p-bloque'><h3>Mercado Pago automático</h3>" +
      "<p class='p-ayuda'>Conectá tu cuenta de Mercado Pago y los pagos de tus productos digitales, cursos, documentos y turnos en modo pago se acreditan y se activan solos, sin revisar comprobantes. La plata entra directo a tu cuenta de Mercado Pago: Emprendika nunca toca tu dinero ni cobra comisión por tus ventas.</p>" +
      "<div id='c-mp-estado'><p class='p-ayuda'>Cargando…</p></div></div>" +
      "<div class='p-bloque'><h3>PayPal automático</h3>" +
      "<p class='p-ayuda'>Conectá tu cuenta de PayPal y cobrale a clientes de otros países: los pagos se acreditan y se activan solos, igual que con Mercado Pago, y la plata entra directo a tu PayPal. PayPal no cobra en pesos argentinos: si tus precios están en pesos, el cobro sale en dólares según la cotización que cargues arriba, en «Monedas que aceptás».</p>" +
      "<div id='c-pp-estado'><p class='p-ayuda'>Cargando…</p></div></div>" +
      "<div class='p-bloque'><h3>Avisos de compra</h3>" +
      "<label><input type='checkbox' name='confeti_compras'" + (configSitio.confeti_compras !== false ? " checked" : "") + "> Festejar con confeti cuando una compra automática (Mercado Pago o PayPal) se aprueba: una lluvia corta junto al aviso de pago aprobado, en la página del ítem</label></div>" +
      "</div>" +
      "<div class='c-tab-panel' data-cpanel='modulos' hidden>" +
      "<div class='p-bloque'><h3>Constructor de módulos</h3><p class='p-ayuda'>Cada sección de tu sitio es un módulo: prendelo o apagalo con el interruptor, arrastralo desde el agarre ⠿ para cambiar el orden en que aparece y tocá «Editar» para cambiar su título, su descripción y su contenido, todo en el mismo lugar. Tu presentación («Quién soy») va siempre primera.</p><div id='c-modulos'>" +
      (function () {
        var ordenGuardado = (configSitio && Array.isArray(configSitio.orden)) ? configSitio.orden : [];
        var claveOrden = function (m) { return m[0] === "feed" ? "novedades" : m[0]; };
        var filas = modulosDefs.map(function (m, i) { return { m: m, i: i }; });
        filas.sort(function (a, b) {
          if (a.m[0] === "quienes") return -1;
          if (b.m[0] === "quienes") return 1;
          var pa = ordenGuardado.indexOf(claveOrden(a.m)), pb = ordenGuardado.indexOf(claveOrden(b.m));
          if (pa < 0) pa = 100 + a.i;
          if (pb < 0) pb = 100 + b.i;
          return pa - pb;
        });
        return filas.map(function (f) {
          var m = f.m;
          var fija = m[0] === "quienes";
          return "<div class='mod-fila mod-card'" + (fija ? "" : " data-orden='" + claveOrden(m) + "'") + ">" +
            "<div class='mod-cab'>" +
            (fija ? "<span class='mod-grip mod-grip-fija' title='Siempre primera'>•</span>" : "<span class='mod-grip' title='Arrastrá para ordenar'>⠿</span>") +
            "<span class='mod-info'><span class='mod-nombre'>" + m[1] + "</span><span class='mod-desc'>" + m[2] + "</span></span>" +
            "<button type='button' class='btn btn-fantasma btn-chico mod-editar'>Editar</button>" +
            "<input type='checkbox' class='mod-switch' name='mod_" + m[0] + "'" + (mods[m[0]] !== false ? " checked" : "") + "></div>" +
            "<div class='mod-detalle' hidden>" + cuerpoModulo(m[0]) + "</div></div>";
        }).join("");
      })() + "</div></div>" +
      "</div>" +
      "<div class='p-bloque'><label class='mod-fila'><span class='mod-info'><span class='mod-nombre'>Sitio publicado</span><span class='mod-desc'>Visible para tus visitantes; si lo apagás, solo vos lo ves al editar</span></span>" +
      "<input type='checkbox' class='mod-switch' name='publicado'" + (sitio.publicado ? " checked" : "") + "></label>" +
      "<button class='btn btn-primario btn-bloque' type='submit'>Guardar cambios</button>" +
      "<p class='p-ok' id='ok-sitio'></p><p class='p-error' id='e-sitio'></p></div>" +
      "</form>" +
      "<aside class='c-previa'><div class='c-marco'>" +
      "<div class='c-marco-barra'><span class='c-puntos'><i></i><i></i><i></i></span><span class='c-marco-url'>" + esc(urlSitio) + "</span>" +
      "<button class='btn btn-fantasma btn-chico' type='button' id='c-recargar'>Recargar</button></div>" +
      "<iframe id='c-iframe' src='" + urlSitio + "' title='Vista previa de tu sitio' loading='lazy'></iframe></div>" +
      "<p class='p-nota'>Vista previa de tu sitio: se actualiza sola cuando guardás.</p></aside>" +
      "</div>";
    $("#c-copiar").addEventListener("click", async function () {
      try { await navigator.clipboard.writeText(new URL("/" + sitio.slug, location.href).href); $("#c-copiar").textContent = "Copiado"; }
      catch (e) { $("#c-copiar").textContent = "Copiá la dirección de arriba"; }
      setTimeout(function () { var b = $("#c-copiar"); if (b) b.textContent = "Copiar"; }, 2000);
    });
    function recargarPrevia() {
      var ifr = $("#c-iframe");
      if (ifr) ifr.src = "/" + sitio.slug + "?t=" + Date.now();
    }
    $("#c-recargar").addEventListener("click", recargarPrevia);
    // cambio de dirección (slug) con advertencias
    $("#c-slug-revisar").addEventListener("click", function () {
      var nuevo = $("#c-slug-nuevo").value.trim().toLowerCase();
      var e = $("#e-slug"); e.textContent = ""; $("#ok-slug").textContent = "";
      if (!/^[a-z0-9-]{3,40}$/.test(nuevo)) { e.textContent = "La dirección solo puede tener letras minúsculas, números y guiones, entre 3 y 40 caracteres."; return; }
      if (TW.slugReservado && TW.slugReservado(nuevo)) { e.textContent = "La dirección «" + nuevo + "» está reservada por la plataforma. Elegí otra."; return; }
      if (nuevo === sitio.slug) { e.textContent = "Esa ya es tu dirección actual: no hay nada que cambiar."; return; }
      $("#c-slug-aviso").hidden = false;
      $("#c-slug-entiendo").checked = false;
      $("#c-slug-confirmar").disabled = true;
    });
    $("#c-slug-entiendo").addEventListener("change", function (ev) { $("#c-slug-confirmar").disabled = !ev.target.checked; });
    $("#c-slug-cancelar").addEventListener("click", function () { $("#c-slug-aviso").hidden = true; $("#c-slug-nuevo").value = sitio.slug; $("#e-slug").textContent = ""; });
    $("#c-slug-confirmar").addEventListener("click", async function () {
      var nuevo = $("#c-slug-nuevo").value.trim().toLowerCase();
      var e = $("#e-slug"); e.textContent = "";
      var ocupado = await TW.sb.from("sitios").select("id").eq("slug", nuevo).maybeSingle();
      if (ocupado.data) { e.textContent = "La dirección «" + nuevo + "» ya la usa otro sitio. Elegí otra."; return; }
      var r = await TW.sb.from("sitios").update({ slug: nuevo, slug_anterior: sitio.slug }).eq("id", sitio.id).select().maybeSingle();
      if (r.error || !r.data) { e.textContent = "No se pudo cambiar: " + (r.error ? r.error.message : "error desconocido"); return; }
      var viejo = sitio.slug;
      sitio = r.data;
      var nuevaAbs = new URL("/" + nuevo, location.href).href;
      cont.querySelector(".c-url-texto").textContent = nuevaAbs;
      var abrir = cont.querySelector(".c-url a");
      if (abrir) abrir.setAttribute("href", "/" + nuevo);
      cont.querySelector(".c-marco-url").textContent = "/" + nuevo;
      $("#c-iframe").src = "/" + nuevo;
      $("#c-slug-aviso").hidden = true;
      $("#ok-slug").textContent = "Dirección cambiada: ahora tu sitio es " + nuevaAbs + ". La anterior (" + viejo + ") redirige sola a la nueva.";
    });
    cont.querySelectorAll("[name=maqueta]").forEach(function (r) {
      r.addEventListener("change", function () {
        var mq = r.value;
        ["premium", "aurora", "corporativa", "urbana", "abismo", "boutique", "editorial"].forEach(function (x) {
          var caja = $("#paletas-" + x);
          if (caja) caja.hidden = x !== mq;
        });
        var grupo = $("#paletas-" + mq);
        if (grupo && !grupo.querySelector("[name=tema]:checked")) {
          var primero = grupo.querySelector("[name=tema]");
          if (primero) primero.checked = true;
        }
      });
    });
    var acT = $("#c-acento-texto"), acC = $("#c-acento-color");
    if (acT && acC) acC.addEventListener("input", function () { acT.value = acC.value; });
    [["#c-logo", "#c-logo-img"], ["#c-favicon", "#c-favicon-img"], ["#c-foto", "#c-foto-img"], ["#c-perfil", "#c-perfil-img"], ["#c-og", "#c-og-img"]].forEach(function (par) {
      var inp = $(par[0]), img = $(par[1]);
      if (inp && img) inp.addEventListener("input", function () { img.src = inp.value; img.hidden = !inp.value; });
    });
    var lFile = $("#c-logo-file"), lUrl = $("#c-logo"), lEst = $("#c-logo-estado"), lImg = $("#c-logo-img");
    if (lFile) lFile.addEventListener("change", function () {
      var arch = lFile.files[0];
      if (!arch) return;
      if (lEst) lEst.textContent = "Subiendo el logo…";
      subirCloudinary(arch, false, { max: 512 }).then(function (datos) {
        lUrl.value = datos.secure_url;
        if (lImg) { lImg.src = datos.secure_url; lImg.hidden = false; }
        if (lEst) lEst.textContent = "Logo subido. Tocá «Guardar sitio» para aplicarlo.";
      }).catch(function (e2) { if (lEst) lEst.textContent = "No se pudo subir: " + e2.message; });
    });
    // Favicon propio: se recorta cuadrado a 512 y se sube una sola
    // vez; los tamanos estandar (16/32/48/180/192) se derivan por
    // transformacion de Cloudinary sobre esa misma imagen.
    var fvFile = $("#c-favicon-file"), fvUrl = $("#c-favicon"), fvTam = $("#c-favicon-tamanos"),
        fvEst = $("#c-favicon-estado"), fvImg = $("#c-favicon-img"), fvQuitar = $("#c-favicon-quitar");
    function derivarTamanosFavicon(url) {
      var marca = "/upload/";
      var i = String(url || "").indexOf(marca);
      if (i < 0) return {};
      var base = url.slice(0, i + marca.length), resto = url.slice(i + marca.length);
      var t = {};
      [16, 32, 48, 180, 192, 512].forEach(function (n) {
        t[String(n)] = base + "w_" + n + ",h_" + n + ",c_fill,f_png/" + resto;
      });
      return t;
    }
    if (fvUrl) fvUrl.addEventListener("input", function () { if (fvTam) fvTam.value = "{}"; });
    if (fvQuitar) fvQuitar.addEventListener("click", function () { if (fvTam) fvTam.value = "{}"; });
    if (fvFile) fvFile.addEventListener("change", async function () {
      var arch = fvFile.files[0];
      if (!arch) return;
      if (fvEst) fvEst.textContent = "Generando los tamaños del favicon…";
      try {
        var bmp = await createImageBitmap(arch);
        var lado = Math.min(bmp.width, bmp.height);
        var cv = document.createElement("canvas");
        cv.width = 512; cv.height = 512;
        cv.getContext("2d").drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 512, 512);
        if (bmp.close) bmp.close();
        var blob = await new Promise(function (res) { cv.toBlob(res, "image/png"); });
        var datos = await subirCloudinary(new File([blob], "favicon.png", { type: "image/png" }), false, { max: 512 });
        var tams = derivarTamanosFavicon(datos.secure_url);
        fvUrl.value = tams["512"] || datos.secure_url;
        if (fvTam) fvTam.value = JSON.stringify(tams);
        if (fvImg) { fvImg.src = fvUrl.value; fvImg.hidden = false; }
        if (fvQuitar) fvQuitar.hidden = false;
        if (fvEst) fvEst.textContent = "Favicon listo con todos sus tamaños. Tocá «Guardar sitio» para aplicarlo.";
      } catch (e2) { if (fvEst) fvEst.textContent = "No se pudo subir: " + e2.message; }
    });
    var foFile = $("#c-foto-file"), foUrl = $("#c-foto"), foEst = $("#c-foto-estado"), foImg = $("#c-foto-img");
    if (foFile) foFile.addEventListener("change", function () {
      var arch = foFile.files[0];
      if (!arch) return;
      if (foEst) foEst.textContent = "Comprimiendo y subiendo…";
      subirCloudinary(arch, false, { max: 2560 }).then(function (datos) {
        foUrl.value = datos.secure_url;
        if (foImg) { foImg.src = datos.secure_url; foImg.hidden = false; }
        if (foEst) foEst.textContent = "Foto subida y comprimida. Tocá «Guardar sitio» para aplicarla.";
      }).catch(function (e2) { if (foEst) foEst.textContent = "No se pudo subir: " + e2.message; });
    });
    var ogFile = $("#c-og-file"), ogUrl = $("#c-og"), ogEst = $("#c-og-estado"), ogImg = $("#c-og-img");
    if (ogFile) ogFile.addEventListener("change", function () {
      var arch = ogFile.files[0];
      if (!arch) return;
      if (ogEst) ogEst.textContent = "Comprimiendo y subiendo…";
      subirCloudinary(arch, false, { max: 1200 }).then(function (datos) {
        ogUrl.value = datos.secure_url;
        if (ogImg) { ogImg.src = datos.secure_url; ogImg.hidden = false; }
        if (ogEst) ogEst.textContent = "Imagen subida. Tocá «Guardar sitio» para aplicarla.";
      }).catch(function (e2) { if (ogEst) ogEst.textContent = "No se pudo subir: " + e2.message; });
    });
    var ogTilde = $("#c-og-tilde"), ogBloque = $("#c-og-bloque");
    if (ogTilde && ogBloque) ogTilde.addEventListener("change", function () { ogBloque.hidden = ogTilde.checked; });
    var pfFile = $("#c-perfil-file"), pfUrl = $("#c-perfil"), pfEst = $("#c-perfil-estado"), pfImg = $("#c-perfil-img");
    if (pfFile) pfFile.addEventListener("change", function () {
      var arch = pfFile.files[0];
      if (!arch) return;
      if (pfEst) pfEst.textContent = "Comprimiendo y subiendo…";
      subirCloudinary(arch, false, { max: 800 }).then(function (datos) {
        pfUrl.value = datos.secure_url;
        if (pfImg) { pfImg.src = datos.secure_url; pfImg.hidden = false; }
        if (pfEst) pfEst.textContent = "Foto subida y comprimida. Tocá «Guardar sitio» para aplicarla.";
      }).catch(function (e2) { if (pfEst) pfEst.textContent = "No se pudo subir: " + e2.message; });
    });
    crearEditorMetodos($("#c-metodos"), metodosSitio);
    // Cotizaciones manuales: una fila por cada moneda aceptada que no
    // sea la de los precios («1 USD = $ …»). Si el dueno la carga, el
    // cliente ve el equivalente junto al metodo; si no, solo la moneda.
    (function () {
      var caja = $("#c-cotizaciones"), selMon = $("#c-moneda"), listaMon = $("#c-monedas");
      if (!caja || !selMon || !listaMon) return;
      var cots = (configSitio && configSitio.cotizaciones) || {};
      function pintarCots() {
        caja.querySelectorAll("input[name^='cot_']").forEach(function (inp) { if (inp.value) cots[inp.name.slice(4)] = inp.value; });
        var nat = selMon.value;
        var filas = [];
        listaMon.querySelectorAll("input[name='moneda_aceptada']:checked").forEach(function (cb) {
          if (cb.value === nat) return;
          filas.push("<label class='p-inline'>1 " + cb.value + " = <input type='number' name='cot_" + cb.value + "' min='0' step='any' value='" + esc(cots[cb.value] || "") + "'> " + esc((TW.MONEDAS[nat] || {}).nombre || nat) + "</label>");
        });
        caja.innerHTML = filas.length ? "<p class='mtm-paso'>Cotización (opcional)</p>" + filas.join("") + "<p class='p-ayuda'>Si cargás la cotización, el cliente ve el equivalente junto al método («Pagás ≈ US$ 31»). Si la dejás vacía, el método solo muestra su moneda y el equivalente lo acordás vos.</p>" : "";
      }
      selMon.addEventListener("change", pintarCots);
      listaMon.addEventListener("change", pintarCots);
      pintarCots();
    })();
    // Mercado Pago automático (Fase 2): estado de la conexión OAuth
    // de la tienda. Los tokens viven solo en el servidor; acá solo
    // se muestra si está conectado y se dispara el flujo de MP.
    (function () {
      var caja = $("#c-mp-estado");
      if (!caja || !sitio) return;
      async function jwtMp() {
        var s = await TW.sb.auth.getSession();
        return s && s.data && s.data.session ? s.data.session.access_token : "";
      }
      async function llamarMp(ruta) {
        var r = await fetch("/api/mp/conexion", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (await jwtMp()) },
          body: JSON.stringify({ sitio_id: sitio.id, accion: ruta })
        });
        var d = {};
        try { d = await r.json(); } catch (e) {}
        if (!r.ok) throw new Error(d.error || "Algo salió mal.");
        return d;
      }
      async function pintarMp() {
        var ret = "";
        try { ret = new URLSearchParams(location.search).get("mp") || ""; } catch (e) {}
        var aviso = ret === "conectado"
          ? "<p class='g-aviso g-aviso-ok'>¡Tu cuenta de Mercado Pago quedó conectada! Tus cobros automáticos ya están activos.</p>"
          : ret === "error"
            ? "<p class='g-aviso g-aviso-mal'>La conexión con Mercado Pago no se completó. Probá de nuevo.</p>" : "";
        try {
          var d = await llamarMp("estado");
          if (d.conectado) {
            caja.innerHTML = aviso + "<p><span class='p-pill p-pill-ok'>Conectado</span> Tu tienda cobra con Mercado Pago (cuenta N.º " + esc(String(d.mp_user_id || "")) + ").</p>" +
              (d.es_dueno
                ? "<button type='button' class='btn btn-fantasma' id='c-mp-desconectar'>Desconectar</button>"
                : "<p class='p-ayuda'>Solo el dueño puede desconectar la cuenta de cobro.</p>");
            var bd = $("#c-mp-desconectar");
            if (bd) bd.addEventListener("click", async function () {
              if (!(await TW.confirmar({ titulo: "¿Desconectar Mercado Pago?", texto: "Tu tienda deja de cobrar automáticamente y vuelve a los medios manuales (comprobante y WhatsApp). Podés volver a conectarla cuando quieras.", botonOk: "Desconectar", peligro: true }))) return;
              bd.disabled = true;
              try { await llamarMp("desconectar"); pintarMp(); }
              catch (e) { caja.insertAdjacentHTML("beforeend", "<p class='p-error'>" + esc(e.message) + "</p>"); bd.disabled = false; }
            });
          } else {
            caja.innerHTML = aviso + "<p>Todavía no conectaste tu cuenta: tus clientes pagan con tus medios manuales y vos aprobás cada comprobante.</p>" +
              (d.es_dueno
                ? "<button type='button' class='btn btn-primario' id='c-mp-conectar'>Conectar Mercado Pago</button>"
                : "<p class='p-ayuda'>Solo el dueño puede conectar la cuenta de cobro.</p>");
            var bc = $("#c-mp-conectar");
            if (bc) bc.addEventListener("click", async function () {
              bc.disabled = true; bc.textContent = "Abriendo Mercado Pago…";
              try {
                var r2 = await llamarMp("conectar");
                TW.abrirPagoMP(r2.url);
              } catch (e) {
                caja.insertAdjacentHTML("beforeend", "<p class='p-error'>" + esc(e.message) + "</p>");
                bc.disabled = false; bc.textContent = "Conectar Mercado Pago";
              }
            });
          }
        } catch (e) {
          caja.innerHTML = aviso + "<p class='p-error'>No se pudo consultar el estado de Mercado Pago: " + esc(e.message) + "</p>";
        }
      }
      pintarMp();
    })();
    // PayPal automático (Fase 3b): conexión de la tienda. El
    // retorno del alta trae merchantIdInPayPal en la URL: se
    // confirma contra el servidor con el tracking guardado.
    (function () {
      var caja = $("#c-pp-estado");
      if (!caja || !sitio) return;
      async function jwtPp() {
        var s = await TW.sb.auth.getSession();
        return s && s.data && s.data.session ? s.data.session.access_token : "";
      }
      async function llamarPp(accion, extra) {
        var r = await fetch("/api/mp/conexion?prov=paypal&a=" + accion, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (await jwtPp()) },
          body: JSON.stringify(Object.assign({ sitio_id: sitio.id }, extra || {}))
        });
        var d = {};
        try { d = await r.json(); } catch (e) {}
        if (!r.ok) throw new Error(d.error || "Algo salió mal.");
        return d;
      }
      async function pintarPp() {
        // PayPal agrega sus parámetros DESPUÉS del # de la URL de
        // retorno: merchantIdInPayPal puede venir en el fragmento.
        function paramPp(nombre) {
          try { var v = new URLSearchParams(location.search).get(nombre); if (v) return v; } catch (e) {}
          try {
            var frag = (location.hash || "").replace(/^#/, "");
            var i = frag.indexOf("&");
            if (i >= 0) { var v2 = new URLSearchParams(frag.slice(i + 1)).get(nombre); if (v2) return v2; }
          } catch (e) {}
          return "";
        }
        var aviso = "";
        if (paramPp("ppx") === "retorno") {
          var mid = paramPp("merchantIdInPayPal");
          var trk = paramPp("trk");
          if (mid && trk) {
            try {
              await llamarPp("confirmar-conexion", { tracking_id: trk, merchant_id: mid });
              aviso = "<p class='g-aviso g-aviso-ok'>¡Tu cuenta de PayPal quedó conectada! Tus cobros internacionales ya están activos.</p>";
            } catch (e) {
              aviso = "<p class='g-aviso g-aviso-mal'>La conexión con PayPal no se pudo confirmar: " + esc(e.message) + "</p>";
            }
          } else {
            aviso = "<p class='g-aviso g-aviso-mal'>La conexión con PayPal no se completó. Probá de nuevo.</p>";
          }
        }
        try {
          var d = await llamarPp("estado-conexion");
          if (d.conectado) {
            caja.innerHTML = aviso + "<p><span class='p-pill p-pill-ok'>Conectado</span> Tu tienda cobra con PayPal (cuenta " + esc(String(d.merchant_id || "")) + ").</p>" +
              (d.es_dueno
                ? "<button type='button' class='btn btn-fantasma' id='c-pp-desconectar'>Desconectar</button>"
                : "<p class='p-ayuda'>Solo el dueño puede desconectar la cuenta de cobro.</p>");
            var bd = $("#c-pp-desconectar");
            if (bd) bd.addEventListener("click", async function () {
              if (!(await TW.confirmar({ titulo: "¿Desconectar PayPal?", texto: "Tu tienda deja de cobrar automáticamente con PayPal y vuelve a los medios manuales (comprobante y WhatsApp). Podés volver a conectarla cuando quieras.", botonOk: "Desconectar", peligro: true }))) return;
              bd.disabled = true;
              try { await llamarPp("desconectar-tienda"); pintarPp(); }
              catch (e) { caja.insertAdjacentHTML("beforeend", "<p class='p-error'>" + esc(e.message) + "</p>"); bd.disabled = false; }
            });
          } else {
            caja.innerHTML = aviso + "<p>Todavía no conectaste tu cuenta: tus clientes de otros países pagan con tus medios manuales y vos aprobás cada comprobante.</p>" +
              (d.es_dueno
                ? "<button type='button' class='btn btn-primario' id='c-pp-conectar'>Conectar PayPal</button>" +
                  "<p class='p-ayuda'>¿El botón no te funciona? Vinculá tu cuenta con tu <strong>ID de comerciante</strong> de PayPal (está en tu PayPal, en Configuración → datos de la cuenta):</p>" +
                  "<div class='p-acciones'><input type='text' id='c-pp-mid' placeholder='Tu ID de comerciante' autocomplete='off' style='flex:1;min-width:180px'><button type='button' class='btn btn-fantasma' id='c-pp-vincular'>Vincular con mi ID</button></div><p class='p-error' id='c-pp-msg'></p>"
                : "<p class='p-ayuda'>Solo el dueño puede conectar la cuenta de cobro.</p>");
            var bc = $("#c-pp-conectar");
            if (bc) bc.addEventListener("click", async function () {
              bc.disabled = true; bc.textContent = "Abriendo PayPal…";
              try {
                var r2 = await llamarPp("conectar-tienda");
                location.href = r2.url;
              } catch (e) {
                caja.insertAdjacentHTML("beforeend", "<p class='p-error'>" + esc(e.message) + "</p>");
                bc.disabled = false; bc.textContent = "Conectar PayPal";
              }
            });
            var bv = $("#c-pp-vincular");
            if (bv) bv.addEventListener("click", async function () {
              var msgV = $("#c-pp-msg");
              var midV = ($("#c-pp-mid").value || "").trim();
              if (!midV) { if (msgV) msgV.textContent = "Pegá tu ID de comerciante primero."; return; }
              bv.disabled = true;
              try {
                await llamarPp("confirmar-conexion", { merchant_id: midV });
                pintarPp();
              } catch (e) {
                if (msgV) msgV.textContent = e.message;
                bv.disabled = false;
              }
            });
          }
        } catch (e) {
          caja.innerHTML = aviso + "<p class='p-error'>No se pudo consultar el estado de PayPal: " + esc(e.message) + "</p>";
        }
      }
      pintarPp();
    })();
    var fFile = $("#c-fondo-file"), fUrl = $("#c-fondo-url"), fMini = $("#c-fondo-mini"), fEst = $("#c-fondo-estado");
    if (fFile) fFile.addEventListener("change", function () {
      var arch = fFile.files[0];
      if (!arch) return;
      fEst.textContent = "Subiendo la imagen…";
      subirCloudinary(arch, false, { max: 1920 }).then(function (datos) {
        fUrl.value = datos.secure_url;
        if (fMini) { fMini.src = datos.secure_url; fMini.hidden = false; }
        fEst.textContent = "Imagen subida. Tocá «Guardar sitio» para aplicarla.";
      }).catch(function (e2) { fEst.textContent = "No se pudo subir: " + e2.message; });
    });
    if (fUrl && fMini) fUrl.addEventListener("input", function () { fMini.src = fUrl.value; fMini.hidden = !fUrl.value; });
    var contRasgos = $("#c-rasgos"), btnRasgo = $("#c-rasgo-agregar");
    if (btnRasgo && contRasgos) btnRasgo.addEventListener("click", function () {
      if (contRasgos.querySelectorAll(".pf-card").length >= 6) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = tarjetaPunto(null);
      contRasgos.appendChild(tmp.firstChild);
    });
    if (contRasgos) {
      contRasgos.addEventListener("click", function (ev) {
        var quitar = ev.target.closest(".pf-quitar");
        if (quitar) { quitar.closest(".pf-card").remove(); return; }
        var ico = ev.target.closest(".pf-ico");
        if (!ico) return;
        var card = ico.closest(".pf-card");
        card.dataset.icono = ico.dataset.ico;
        card.querySelectorAll(".pf-ico").forEach(function (b) { b.classList.toggle("activo", b === ico); });
        card.querySelector(".pf-vista-ico").innerHTML = ICONOS_RASGO[ico.dataset.ico] || "";
      });
      contRasgos.addEventListener("input", function (ev) {
        var card = ev.target.closest(".pf-card");
        if (!card) return;
        if (ev.target.classList.contains("c-rasgo-titulo")) {
          var vista = card.querySelector(".pf-vista-titulo");
          if (vista) vista.textContent = ev.target.value.trim() || "Tu punto fuerte";
        }
        if (ev.target.classList.contains("c-rasgo-desc")) {
          var vistaD = card.querySelector(".pf-vista-desc");
          if (vistaD) vistaD.textContent = ev.target.value;
        }
      });
    }
    var contTestis = $("#c-testis"), btnTesti = $("#c-testi-agregar");
    if (btnTesti && contTestis) btnTesti.addEventListener("click", function () {
      if (contTestis.querySelectorAll(".ts-card").length >= 5) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = tarjetaTesti(null);
      contTestis.appendChild(tmp.firstChild);
    });
    if (contTestis) {
      contTestis.addEventListener("click", function (ev) {
        var quitar = ev.target.closest(".ts-quitar");
        if (quitar) quitar.closest(".ts-card").remove();
      });
      contTestis.addEventListener("change", function (ev) {
        if (ev.target.classList.contains("ts-pie-check")) {
          var cardP = ev.target.closest(".ts-card");
          var inpP = cardP && cardP.querySelector(".ts-texto");
          if (inpP) inpP.disabled = !ev.target.checked;
          return;
        }
        if (!ev.target.classList.contains("ts-file")) return;
        var arch = ev.target.files[0];
        if (!arch) return;
        var card = ev.target.closest(".ts-card");
        var estado = card.querySelector(".ts-estado");
        estado.textContent = "Subiendo la foto…";
        subirCloudinary(arch, false, { max: 1080 }).then(function (datos) {
          card.querySelector(".ts-url").value = datos.secure_url;
          var vista = card.querySelector(".ts-vista");
          var img = vista.querySelector(".ts-img");
          if (!img) {
            img = document.createElement("img");
            img.className = "ts-img";
            img.alt = "";
            vista.insertBefore(img, vista.firstChild);
            var vacio = vista.querySelector(".ts-vacio");
            if (vacio) vacio.remove();
          }
          img.src = datos.secure_url;
          estado.textContent = "Foto subida. Tocá «Guardar cambios» para aplicarla.";
        }).catch(function (e2) { estado.textContent = "No se pudo subir: " + e2.message; });
      });
    }
    var contEquipo = $("#c-equipo"), btnEquipo = $("#c-equipo-agregar");
    if (btnEquipo && contEquipo) btnEquipo.addEventListener("click", function () {
      if (contEquipo.querySelectorAll(".eq-card").length >= 8) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = tarjetaEquipo(null);
      contEquipo.appendChild(tmp.firstChild);
    });
    if (contEquipo) {
      contEquipo.addEventListener("click", function (ev) {
        var quitar = ev.target.closest(".eq-quitar, .eq-quitar-btn");
        if (quitar) quitar.closest(".eq-card").remove();
      });
      contEquipo.addEventListener("change", function (ev) {
        if (!ev.target.classList.contains("eq-file")) return;
        var arch = ev.target.files[0];
        if (!arch) return;
        var card = ev.target.closest(".eq-card");
        var estado = card.querySelector(".eq-estado");
        estado.textContent = "Subiendo la foto…";
        subirCloudinary(arch, false, { max: 1200 }).then(function (datos) {
          card.querySelector(".eq-url").value = datos.secure_url;
          var vista = card.querySelector(".ts-vista");
          var img = vista.querySelector(".eq-img");
          if (!img) {
            img = document.createElement("img");
            img.className = "ts-img eq-img";
            img.alt = "";
            vista.insertBefore(img, vista.firstChild);
            var vacio = vista.querySelector(".ts-vacio");
            if (vacio) vacio.remove();
          }
          img.src = datos.secure_url;
          estado.textContent = "Foto subida. Tocá «Guardar cambios» para aplicarla.";
        }).catch(function (e2) { estado.textContent = "No se pudo subir: " + e2.message; });
      });
    }
    // Orden de modulos arrastrando desde el agarre (solo filas con
    // data-orden; «Quién soy» queda fija como primera seccion).
    var contMods = $("#c-modulos");
    if (contMods) {
      var filaArrastrada = null;
      contMods.addEventListener("mousedown", function (ev) {
        var grip = ev.target.closest(".mod-grip");
        var fila = grip && grip.closest(".mod-fila");
        if (fila && fila.dataset.orden) fila.draggable = true;
      });
      contMods.addEventListener("dragstart", function (ev) {
        filaArrastrada = ev.target.closest(".mod-fila");
        if (filaArrastrada) filaArrastrada.classList.add("arrastrando");
      });
      contMods.addEventListener("dragover", function (ev) {
        if (!filaArrastrada) return;
        ev.preventDefault();
        var filas = Array.prototype.slice.call(contMods.querySelectorAll(".mod-fila[data-orden]"));
        var destino = filas.find(function (f2) {
          var r2 = f2.getBoundingClientRect();
          return ev.clientY < r2.top + r2.height / 2;
        });
        if (destino) contMods.insertBefore(filaArrastrada, destino);
        else if (filas.length) contMods.appendChild(filaArrastrada);
      });
      contMods.addEventListener("dragend", function () {
        if (filaArrastrada) { filaArrastrada.classList.remove("arrastrando"); filaArrastrada.draggable = false; }
        filaArrastrada = null;
      });
      contMods.addEventListener("click", function (ev) {
        var ed = ev.target.closest(".mod-editar");
        if (ed) {
          var card = ed.closest(".mod-card");
          var det = card && card.querySelector(".mod-detalle");
          if (det) { det.hidden = !det.hidden; ed.textContent = det.hidden ? "Editar" : "Cerrar"; }
          return;
        }
        var ir = ev.target.closest("[data-ir-vista]");
        if (ir) {
          var btnVista = document.querySelector("#p-tabs [data-tab='" + ir.dataset.irVista + "']");
          if (btnVista) btnVista.click();
        }
      });
    }
    mejorarConRico(document.querySelector("#f-sitio [name='quienes_somos']"));
    var fSitioEl = $("#f-sitio");
    if (fSitioEl) {
      var activarTabSitio = function (nombre, conScroll) {
        fSitioEl.querySelectorAll("[data-ctab]").forEach(function (b) { b.classList.toggle("activa", b.dataset.ctab === nombre); });
        fSitioEl.querySelectorAll("[data-cpanel]").forEach(function (pn) { pn.hidden = pn.dataset.cpanel !== nombre; });
        if (conScroll) window.scrollTo({ top: fSitioEl.getBoundingClientRect().top + window.scrollY - 76, behavior: "smooth" });
      };
      fSitioEl.addEventListener("click", function (ev) {
        var tab = ev.target.closest("[data-ctab]");
        if (!tab) return;
        ultimaTabSitio = tab.dataset.ctab;
        activarTabSitio(ultimaTabSitio, true);
      });
      if (ultimaTabSitio && ultimaTabSitio !== "identidad" && fSitioEl.querySelector("[data-ctab='" + ultimaTabSitio + "']")) activarTabSitio(ultimaTabSitio, false);
      var marcarSucio = function () {
        if (btnGuardarNav) btnGuardarNav.classList.add("p-sucio");
        var bg = fSitioEl.querySelector("button[type='submit']");
        if (bg) bg.classList.add("p-sucio");
      };
      fSitioEl.addEventListener("input", marcarSucio);
      fSitioEl.addEventListener("change", marcarSucio);
    }
    $("#f-sitio").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = new FormData(ev.target);
      var nuevosMods = {};
      modulosDefs.forEach(function (m) { nuevosMods[m[0]] = !!f.get("mod_" + m[0]); });
      var rasgosNuevos = [];
      document.querySelectorAll(".pf-card").forEach(function (card) {
        var ti = card.querySelector(".c-rasgo-titulo").value.trim();
        if (!ti) return;
        var de = card.querySelector(".c-rasgo-desc").value.trim();
        var item = { icono: card.dataset.icono || "estrella", titulo: ti };
        if (de) item.descripcion = de;
        rasgosNuevos.push(item);
      });
      var testisNuevos = [];
      document.querySelectorAll("#c-testis .ts-card").forEach(function (card) {
        var url = card.querySelector(".ts-url").value.trim();
        if (url) testisNuevos.push({ imagen_url: url, texto: card.querySelector(".ts-texto").value.trim(), pie: card.querySelector(".ts-pie-check").checked });
      });
      var equipoNuevo = [];
      document.querySelectorAll("#c-equipo .eq-card").forEach(function (card) {
        var url = card.querySelector(".eq-url").value.trim();
        if (!url) return;
        var item = { imagen_url: url, titulo: card.querySelector(".eq-titulo").value.trim() };
        var tx = card.querySelector(".eq-texto").value.trim();
        if (tx) item.texto = tx;
        equipoNuevo.push(item);
      });
      var redesNuevas = {};
      ["instagram", "facebook", "tiktok", "youtube"].forEach(function (k) {
        var v = (f.get("red_" + k) || "").trim();
        if (v) redesNuevas[k] = v;
      });
      var r = await TW.sb.from("sitios").update({
        nombre: f.get("nombre"), descripcion: f.get("descripcion") || "",
        quienes_somos: f.get("quienes_somos") || "", logo_url: f.get("logo_url") || null,
        foto_url: f.get("foto_url") || null, avatar_url: f.get("avatar_url") || null, whatsapp: f.get("whatsapp") || null,
        email: f.get("email") || null, tema: f.get("tema"), maqueta: f.get("maqueta") || "corporativa",
        acento: f.get("acento") || null, footer_texto: f.get("footer_texto") || "",
        fondo_url: f.get("fondo_url") || null,
        seo_titulo: (f.get("seo_titulo") || "").trim() || null,
        seo_descripcion: (f.get("seo_descripcion") || "").trim() || null,
        og_imagen_url: f.get("og_imagen_url") || null,
        og_usar_portada: !!f.get("og_usar_portada"),
        rasgos: rasgosNuevos,
        testimonios: testisNuevos,
        testimonios_titulo: (f.get("testimonios_titulo") || "").trim() || null,
        equipo: equipoNuevo,
        equipo_titulo: (f.get("equipo_titulo") || "").trim() || null,
        direccion: (f.get("direccion") || "").trim() || null,
        telefono: (f.get("telefono") || "").trim() || null,
        horario: (f.get("horario") || "").trim() || null,
        mapa_url: (f.get("mapa_url") || "").trim() || null,
        redes: redesNuevas,
        rubro: f.get("rubro") || "general",
        config: Object.assign({}, sitio.config || {}, {
          orden: Array.prototype.map.call(document.querySelectorAll("#c-modulos [data-orden]"), function (f2) { return f2.dataset.orden; }),
          avatar_visible: !!f.get("avatar_visible"),
          indexable: !!f.get("indexable"),
          favicon_url: (f.get("favicon_url") || "").trim() || null,
          favicon_tamanos: (function () { try { var t = JSON.parse(f.get("favicon_tamanos") || "{}"); return (t && Object.keys(t).length) ? t : null; } catch (e) { return null; } })(),
          talle_sistema: f.get("talle_sistema") || "letras",
          stock_bajo: Number(f.get("stock_bajo")) || 0,
          mostrar_stock: !!f.get("mostrar_stock"),
          pago_anticipado_fisicos: !!f.get("pago_anticipado_fisicos"),
          pago_anticipado_servicios: !!f.get("pago_anticipado_servicios"),
          texto_boton_digital: (f.get("texto_boton_digital") || "").trim() || null,
          texto_boton_servicio: (f.get("texto_boton_servicio") || "").trim() || null,
          gestion_whatsapp: !!f.get("gestion_whatsapp"),
          confeti_compras: !!f.get("confeti_compras"),
          secciones_textos: (function () {
            var o = {};
            seccionesTextosDefs.forEach(function (sd) {
              var ti = (f.get("sect_titulo_" + sd[0]) || "").trim();
              var ba = (f.get("sect_bajada_" + sd[0]) || "").trim();
              var entrada = {};
              if (ti) entrada.titulo = ti;
              if (ba) entrada.bajada = ba;
              if (ti || ba) o[sd[0]] = entrada;
            });
            return o;
          })(),
          pais: f.get("pais") || "AR",
          moneda: f.get("moneda") || "ARS",
          monedas: (function () { var l = f.getAll("moneda_aceptada"); var mn = f.get("moneda") || "ARS"; if (l.indexOf(mn) < 0) l.unshift(mn); return l; })(),
          cotizaciones: (function () { var o = {}; f.getAll("moneda_aceptada").forEach(function (c) { var v = Number(f.get("cot_" + c)); if (v > 0) o[c] = v; }); return o; })(),
          metodos_pago: leerMetodosDe(document.getElementById("c-metodos")),
          pago_mp: null,
          pago_paypal: null,
          pago_qr: null,
          pagos_qr: null
        }),
        modulos: nuevosMods, publicado: !!f.get("publicado")
      }).eq("id", sitio.id).select().maybeSingle();
      if (r.error) { $("#e-sitio").textContent = "No se pudo guardar: " + r.error.message; avisarGuardadoNav(false); $("#e-sitio").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      sitio = r.data;
      $("#ok-sitio").textContent = "Guardado. La vista previa ya muestra los cambios.";
      avisarGuardadoNav(true);
      recargarPrevia();
    });
  }

  // ============================================================ servicios y sus turnos
  function vistaServicios(cont) {
    var cfg = Object.assign({}, CFG.servicios, {
      extraBoton: "Turnos",
      alExtra: function (servId) { vistaTurnosServicio(cont, servId); }
    });
    crud(cont, cfg, { tipo: "servicio" });
  }

  // Editor de turnos DE UN SERVICIO: dias, horarios, lugares y reglas
  // viven en productos.turnos_cfg de ese servicio (no en el sitio).
  async function vistaTurnosServicio(cont, servId) {
    cont.innerHTML = "<p class='bajada'>Cargando…</p>";
    var r = await TW.sb.from("productos").select("*").eq("id", servId).maybeSingle();
    if (r.error || !r.data) {
      cont.innerHTML = "<p><a href='#' id='ts-error-volver'>← Volver a Servicios</a></p>" +
        "<h2>Turnos del servicio</h2>" +
        "<p class='bajada'>" + (r.error ? "Hubo un problema al cargar el servicio (puede ser la conexión). Probá de nuevo." : "No se encontró el servicio: puede haberse borrado o la lista quedó desactualizada.") + "</p>" +
        "<p><button type='button' class='btn btn-primario' id='ts-error-reintentar'>Reintentar</button></p>";
      var bVol = document.getElementById("ts-error-volver");
      if (bVol) bVol.addEventListener("click", function (ev) { ev.preventDefault(); vistaServicios(cont); });
      var bRei = document.getElementById("ts-error-reintentar");
      if (bRei) bRei.addEventListener("click", function () { vistaTurnosServicio(cont, servId); });
      return;
    }
    var sv = r.data;
    var cfgT = (sv.turnos_cfg && typeof sv.turnos_cfg === "object") ? sv.turnos_cfg : {};
    var DIAS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];
    var semana = {};
    var base = cfgT.horarioSemanal || cfgT.horarios || {};
    DIAS.forEach(function (dd) {
      var arr = base[String(dd[0])] || base[dd[0]] || [];
      semana[dd[0]] = arr.map(function (t) { return [String(t[0]).slice(0, 5), String(t[1]).slice(0, 5)]; });
    });
    function isoF(f) { return f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0"); }
    cont.innerHTML =
      "<p><a href='#' id='ts-volver'>← Volver a Servicios</a></p>" +
      "<h2>Turnos de «" + esc(sv.nombre) + "»</h2>" +
      "<p class='bajada'>Como en Calendly o Booksy: marcás los días que atendés y los tramos de horario, y la duración de cada turno. Con eso se crean los turnos concretos, que se agotan a medida que los clientes reservan.</p>" +
      (sv.turnos
        ? "<div class='p-bloque'><p class='p-ok'>Este servicio acepta reservas: los turnos disponibles se ofrecen en tu sitio.</p></div>"
        : "<div class='p-bloque'><p class='p-nota'><strong>Este servicio no acepta reservas.</strong> Podés crear los turnos acá, pero no se van a ofrecer en tu sitio hasta que actives «Acepta reservas de turnos» en Editar servicio, caja «Turnos».</p></div>") +
      "<div class='p-bloque'><h3>1 · Tu horario semanal</h3>" +
      "<p class='bajada'>El <strong>tramo</strong> es tu horario de atención (desde qué hora hasta qué hora). Los <strong>turnos</strong> salen de cortar ese tramo según la duración: abajo de cada día ves los turnos que se crean. Si tenés un descanso, partí el día en dos tramos.</p>" +
      "<div class='ts-dur-fila'><span>Duración de cada turno:</span>" +
      [15, 30, 45, 60, 90, 120].map(function (m) { return "<button type='button' class='btn btn-fantasma btn-chico ts-dur-chip' data-dur='" + m + "'>" + m + " min</button>"; }).join("") +
      "<input type='number' id='ts-dur' value='" + (Number(cfgT.duracion) > 0 ? Number(cfgT.duracion) : (Number(sv.duracion_min) > 0 ? Number(sv.duracion_min) : 60)) + "' min='5' max='720'> min</div>" +
      "<div id='ts-semana'></div>" +
      "<div class='ts-aplicar'><label>Aplicar a las próximas <select id='ts-sem-n'><option value='2'>2</option><option value='4' selected>4</option><option value='8'>8</option></select> semanas</label>" +
      "<button class='btn btn-primario' id='ts-crear' type='button'>Crear turnos con este horario</button></div>" +
      "<p class='bajada' id='ts-cuenta'></p>" +
      "<p class='bajada'>Ejemplo: Miércoles de 09:00 a 12:00 y de 13:00 a 14:00, con turnos de 60 minutos, crea los turnos de las 9, 10, 11 y 13 (a las 12 es tu descanso).</p>" +
      "<p class='p-ok' id='ts-ok'></p><p class='p-error' id='ts-error'></p></div>" +
      "<div class='p-bloque'><h3>2 · Turnos sueltos</h3>" +
      "<p class='bajada'>Para un día especial que no sigue el horario semanal: elegí la fecha y la hora y agregalo.</p>" +
      "<div class='ts-fila'><label>Fecha <input type='date' id='ts-suelto-f'></label><label>Hora <input type='time' id='ts-suelto-h'></label>" +
      "<button class='btn btn-fantasma' id='ts-suelto-add' type='button'>Agregar turno</button></div>" +
      "<p class='p-ok' id='ts-suelto-ok'></p><p class='p-error' id='ts-suelto-error'></p></div>" +
      "<div class='p-bloque'><h3>3 · Turnos creados</h3><div id='ts-lista'><p class='bajada'>Cargando…</p></div></div>";
    document.getElementById("ts-volver").addEventListener("click", function (ev) { ev.preventDefault(); irA("servicios"); });
    var cajaSem = document.getElementById("ts-semana");
    function pintarSemana() {
      cajaSem.innerHTML = DIAS.map(function (dd) {
        var d = dd[0], nombre = dd[1];
        var activo = semana[d].length > 0;
        var tramos = semana[d].map(function (t, i) {
          return "<span class='ts-tramo'><input type='time' value='" + t[0] + "' data-dia='" + d + "' data-tramo='" + i + "' data-ext='0'> – <input type='time' value='" + t[1] + "' data-dia='" + d + "' data-tramo='" + i + "' data-ext='1'><button type='button' class='ts-x' data-del-tramo='" + d + ":" + i + "' title='Quitar tramo'>×</button></span>";
        }).join("");
        return "<div class='ts-dia" + (activo ? "" : " ts-off") + "'><label class='t-dia-switch ts-dia-tog'><input type='checkbox' data-dia-on='" + d + "'" + (activo ? " checked" : "") + "> <span class='ts-dia-nombre'>" + nombre + "</span></label>" +
          "<span class='ts-tramos'>" + (activo ? tramos + "<span class='ts-preview' data-prev='" + d + "'></span>" : "<span class='bajada'>No atiende</span>") + "</span>" +
          (activo ? "<span class='ts-dia-acciones'><button type='button' class='btn btn-fantasma btn-chico' data-add-tramo='" + d + "'>+ Tramo</button><button type='button' class='btn btn-fantasma btn-chico' data-copiar='" + d + "'>Copiar a todos</button></span>" : "") +
          "</div>";
      }).join("");
    }
    function syncSemana() {
      cajaSem.querySelectorAll("input[type='time'][data-dia]").forEach(function (inp) {
        var d = inp.dataset.dia, i = Number(inp.dataset.tramo), e = Number(inp.dataset.ext);
        if (semana[d] && semana[d][i] && inp.value) semana[d][i][e] = inp.value;
      });
    }
    function pintarPreviews() {
      var dur = durVal();
      cajaSem.querySelectorAll("[data-prev]").forEach(function (el) {
        var d = el.dataset.prev;
        var slots = [], mal = false, sobras = [];
        (semana[d] || []).forEach(function (t) {
          var ini = aMin(t[0]), fin = aMin(t[1]);
          if (fin <= ini) { mal = true; return; }
          var ultimoFin = ini;
          for (var m = ini; m + dur <= fin; m += dur) { slots.push([m, m + dur]); ultimoFin = m + dur; }
          if (fin - ultimoFin > 0) sobras.push("De " + aHora(ultimoFin) + " a " + aHora(fin) + " no sale otro turno: no alcanzan " + dur + " minutos.");
        });
        var NOMBRES = { 0: "del domingo", 1: "del lunes", 2: "del martes", 3: "del miércoles", 4: "del jueves", 5: "del viernes", 6: "del sábado" };
        if (mal) el.innerHTML = "<span class='ts-mal'>Revisá el tramo: la hora de fin tiene que ser después de la de inicio.</span>";
        else if (!slots.length) el.innerHTML = "Con esa duración no sale ningún turno de este tramo.";
        else el.innerHTML = "<span class='ts-prev-et'>Turnos " + (NOMBRES[d] || "del día") + " (" + slots.length + "):</span><span class='ts-slots'>" + slots.map(function (r) { return "<span class='ts-slot'>" + aHora(r[0]) + " a " + aHora(r[1]) + "</span>"; }).join("") + "</span>" +
          (sobras.length ? "<span class='ts-sobra'>" + sobras.join(" ") + "</span>" : "");
      });
    }
    function durVal() { return Math.max(5, Math.round(Number(document.getElementById("ts-dur").value)) || 60); }
    function aMin(hhmm) { var p = String(hhmm).split(":"); return Number(p[0]) * 60 + Number(p[1] || 0); }
    function aHora(min) { return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); }
    function candidatos() {
      var dur = durVal();
      var nSem = Number(document.getElementById("ts-sem-n").value) || 4;
      var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      var ahora = new Date();
      var out = [];
      for (var i = 0; i < nSem * 7; i++) {
        var f = new Date(hoy); f.setDate(f.getDate() + i);
        var tramos = semana[f.getDay()] || [];
        tramos.forEach(function (t) {
          var ini = aMin(t[0]), fin = aMin(t[1]);
          for (var m = ini; m + dur <= fin; m += dur) {
            var dt = new Date(f); dt.setHours(Math.floor(m / 60), m % 60, 0, 0);
            if (dt > ahora) out.push({ fecha: isoF(f), hora: aHora(m) });
          }
        });
      }
      return out;
    }
    var existentes = {};
    async function cargarExistentes() {
      var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      var rEx = await TW.sb.from("turnos").select("fecha, hora").eq("producto_id", sv.id).gte("fecha", isoF(hoy)).limit(1000);
      existentes = {};
      (rEx.data || []).forEach(function (t) { existentes[t.fecha + "|" + String(t.hora).slice(0, 5)] = true; });
    }
    function contar() {
      var c = candidatos().filter(function (x) { return !existentes[x.fecha + "|" + x.hora]; });
      var el = document.getElementById("ts-cuenta");
      if (el) el.textContent = c.length ? "Con este horario se crearían " + c.length + " turnos nuevos." : "Con este horario no hay turnos nuevos para crear (ya están creados o los horarios ya pasaron).";
    }
    cajaSem.addEventListener("change", function (ev) {
      var t = ev.target;
      if (t.matches("[data-dia-on]")) {
        syncSemana();
        var d = t.dataset.diaOn;
        semana[d] = t.checked ? (semana[d].length ? semana[d] : [["09:00", "13:00"]]) : [];
        pintarSemana(); pintarPreviews(); contar();
        return;
      }
      syncSemana(); pintarPreviews(); contar();
    });
    cajaSem.addEventListener("click", function (ev) {
      var add = ev.target.closest("[data-add-tramo]");
      var del = ev.target.closest("[data-del-tramo]");
      var cop = ev.target.closest("[data-copiar]");
      if (add) { syncSemana(); semana[add.dataset.addTramo].push(["15:00", "18:00"]); pintarSemana(); pintarPreviews(); contar(); }
      if (del) { syncSemana(); var partes = del.dataset.delTramo.split(":"); semana[partes[0]].splice(Number(partes[1]), 1); pintarSemana(); pintarPreviews(); contar(); }
      if (cop) {
        syncSemana();
        var orig = semana[cop.dataset.copiar].map(function (t) { return [t[0], t[1]]; });
        DIAS.forEach(function (dd) { semana[dd[0]] = orig.map(function (t) { return [t[0], t[1]]; }); });
        pintarSemana(); pintarPreviews(); contar();
      }
    });
    document.querySelectorAll(".ts-dur-chip").forEach(function (b) {
      b.addEventListener("click", function () { document.getElementById("ts-dur").value = b.dataset.dur; pintarPreviews(); contar(); });
    });
    document.getElementById("ts-dur").addEventListener("change", function () { pintarPreviews(); contar(); });
    document.getElementById("ts-sem-n").addEventListener("change", contar);
    document.getElementById("ts-crear").addEventListener("click", async function () {
      var okE = document.getElementById("ts-ok"), errE = document.getElementById("ts-error");
      okE.textContent = ""; errE.textContent = "";
      syncSemana();
      var dur = durVal();
      var nuevos = candidatos().filter(function (x) { return !existentes[x.fecha + "|" + x.hora]; });
      var plantilla = { horarioSemanal: semana, duracion: dur };
      if (!nuevos.length) {
        await TW.sb.from("productos").update({ turnos_cfg: plantilla, duracion_min: dur }).eq("id", sv.id);
        errE.textContent = "No hay turnos nuevos para crear con este horario (ya están creados o pasaron). Tu horario quedó guardado.";
        return;
      }
      var filas = nuevos.map(function (x) { return { sitio_id: sitio.id, producto_id: sv.id, fecha: x.fecha, hora: x.hora, duracion_min: dur }; });
      var rIns = await TW.sb.from("turnos").insert(filas);
      if (rIns.error) { errE.textContent = "No se pudieron crear los turnos."; return; }
      await TW.sb.from("productos").update({ turnos_cfg: plantilla, duracion_min: dur }).eq("id", sv.id);
      filas.forEach(function (f) { existentes[f.fecha + "|" + f.hora] = true; });
      okE.textContent = "Se crearon " + filas.length + " turnos. Tu horario semanal quedó guardado para la próxima vez." + (sv.turnos ? "" : " Ojo: las reservas están desactivadas para este servicio; activalas en Editar servicio para que se ofrezcan en tu sitio.");
      contar();
      pintarTurnosCreados();
    });
    document.getElementById("ts-suelto-add").addEventListener("click", async function () {
      var okE = document.getElementById("ts-suelto-ok"), errE = document.getElementById("ts-suelto-error");
      okE.textContent = ""; errE.textContent = "";
      var f = document.getElementById("ts-suelto-f").value, h = document.getElementById("ts-suelto-h").value;
      if (!f || !h) { errE.textContent = "Elegí la fecha y la hora del turno."; return; }
      var dt = new Date(f + "T" + h + ":00");
      if (dt <= new Date()) { errE.textContent = "Ese día y hora ya pasaron."; return; }
      if (existentes[f + "|" + h]) { errE.textContent = "Ya existe un turno ese día a esa hora."; return; }
      var rIns = await TW.sb.from("turnos").insert([{ sitio_id: sitio.id, producto_id: sv.id, fecha: f, hora: h, duracion_min: durVal() }]);
      if (rIns.error) { errE.textContent = "No se pudo agregar el turno."; return; }
      existentes[f + "|" + h] = true;
      okE.textContent = "Turno agregado: " + f.split("-").reverse().join("/") + " a las " + h + "." + (sv.turnos ? "" : " (Las reservas están desactivadas: activalas en Editar servicio para que se ofrezca.)");
      pintarTurnosCreados();
    });
    async function pintarTurnosCreados() {
      var caja = document.getElementById("ts-lista");
      if (!caja) return;
      var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      var r = await TW.sb.from("turnos").select("*").eq("producto_id", sv.id).gte("fecha", isoF(hoy)).order("fecha", { ascending: true }).order("hora", { ascending: true }).limit(300);
      if (r.error) { caja.innerHTML = "<p class='bajada'>No se pudieron cargar los turnos.</p>"; return; }
      var filas = r.data || [];
      if (!filas.length) { caja.innerHTML = "<p class='bajada'>Todavía no creaste turnos para este servicio. Armá tu horario semanal arriba y tocá «Crear turnos con este horario», o agregá un turno suelto.</p>"; return; }
      var grupos = {};
      filas.forEach(function (t) { (grupos[t.fecha] = grupos[t.fecha] || []).push(t); });
      caja.innerHTML = Object.keys(grupos).sort().map(function (fec) {
        var f = new Date(fec + "T12:00:00");
        var titulo = f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
        return "<h4 class='t-grupo'>" + esc(titulo) + "</h4>" + grupos[fec].map(function (t) {
          var chip = t.estado === "disponible" ? "<span class='ts-chip ts-disp'>Disponible</span>" : t.estado === "pendiente" ? "<span class='ts-chip ts-pend'>Reservado · a confirmar</span>" : "<span class='ts-chip ts-conf'>Reservado · confirmado</span>";
          return "<div class='t-res-fila'><div class='t-res-info'><strong>" + esc(String(t.hora).slice(0, 5)) + "</strong> " + chip +
            (t.estado !== "disponible" ? "<span>" + esc(t.cliente_nombre || "") + (t.cliente_whatsapp ? " · " + esc(t.cliente_whatsapp) : "") + (t.cliente_email ? " · " + esc(t.cliente_email) : "") + "</span>" : "") +
            (t.nota ? "<span class='t-res-nota'>«" + esc(t.nota) + "»</span>" : "") + "</div>" +
            "<div class='t-res-acciones'>" +
            (t.estado === "pendiente" ? "<button class='btn btn-primario btn-chico' data-ts-conf='" + t.id + "' type='button'>Confirmar</button>" : "") +
            (t.estado !== "disponible" ? "<button class='btn btn-fantasma btn-chico' data-ts-lib='" + t.id + "' type='button'>Liberar</button>" : "") +
            (t.estado === "disponible" ? "<button class='btn btn-peligro btn-chico' data-ts-del='" + t.id + "' type='button'>Borrar</button>" : "") +
            "</div></div>";
        }).join("");
      }).join("");
      caja.querySelectorAll("[data-ts-conf]").forEach(function (b) { b.addEventListener("click", async function () { await TW.sb.from("turnos").update({ estado: "confirmado" }).eq("id", b.dataset.tsConf); pintarTurnosCreados(); refrescarBadgeTurnos(); }); });
      caja.querySelectorAll("[data-ts-lib]").forEach(function (b) { b.addEventListener("click", async function () { await TW.sb.from("turnos").update({ estado: "disponible", cliente_nombre: null, cliente_whatsapp: null, nota: null }).eq("id", b.dataset.tsLib); pintarTurnosCreados(); cargarExistentes(); refrescarBadgeTurnos(); }); });
      caja.querySelectorAll("[data-ts-del]").forEach(function (b) { b.addEventListener("click", async function () { await TW.sb.from("turnos").delete().eq("id", b.dataset.tsDel); pintarTurnosCreados(); cargarExistentes().then(contar); }); });
    }
    pintarSemana();
    pintarPreviews();
    await cargarExistentes();
    contar();
    pintarTurnosCreados();
  }

  // ============================================================ cursos y lecciones
  function vistaCursos(cont) {
    var irALecciones = function (cursoId) {
      var cfgLec = Object.assign({}, CFG.lecciones, {});
      cont.innerHTML = "";
      var volver = document.createElement("p");
      volver.innerHTML = "<a href='#' id='v-volver'>← Volver a los cursos</a>";
      cont.appendChild(volver);
      var caja = document.createElement("div");
      cont.appendChild(caja);
      crud(caja, cfgLec, { curso_id: cursoId });
      $("#v-volver").addEventListener("click", function (ev) { ev.preventDefault(); vistaCursos(cont); });
    };
    var cfg = Object.assign({}, CFG.cursos, {
      extraBoton: "Lecciones",
      alExtra: irALecciones,
      formAccion: { texto: "📚 Editar las lecciones de este curso", al: irALecciones }
    });
    crud(cont, cfg);
  }

  // ============================================================ feed
  async function vistaFeed(cont) {
    var rc = await TW.sb.from("cursos").select("id, titulo").eq("sitio_id", sitio.id).order("creado");
    var cursos = rc.data || [];
    cont.innerHTML = "<h2>Feed de novedades</h2><p class='bajada'>Lo público aparece en tu sitio y en la portada de la plataforma. Lo de curso, solo en el aula de ese curso.</p>" +
      "<div class='p-bloque'><form id='f-feed'>" +
      "<label>Texto <textarea name='texto' required></textarea></label>" +
      "<div class='c-campo'>Imagen (opcional)" +
      "<span class='c-img'><label class='btn btn-fantasma c-subir'>Subir imagen<input type='file' id='feed-img-file' accept='image/*' hidden></label>" +
      "<button type='button' class='c-url-toggle' data-url-toggle=''>o pegar una URL</button>" +
      "<button type='button' class='btn btn-fantasma c-quitar-img' hidden>Quitar</button>" +
      "<input type='text' name='imagen_url' class='c-url-input' placeholder='https://…' hidden></span>" +
      "<span class='c-ayuda' id='feed-img-estado'>Tamaño sugerido: 1600 × 900 px. Al subirla se comprime sola, con buena calidad y poco peso.</span></div>" +
      "<div class='p-dos'><label>Alcance <select name='alcance'><option value='publico'>Público</option><option value='curso'>Solo alumnos de un curso</option></select></label>" +
      "<label>Curso (si es de curso) <select name='curso_id'><option value=''>—</option>" +
      cursos.map(function (c) { return "<option value='" + c.id + "'>" + esc(c.titulo) + "</option>"; }).join("") +
      "</select></label></div>" +
      "<button class='btn btn-primario' type='submit'>Publicar</button><p class='p-error' id='e-feed'></p></form></div>" +
      "<div class='p-bloque'><h3>Tus publicaciones</h3><div id='feed-lista' class='p-posts'></div></div>";
    async function pintar() {
      var r = await TW.sb.from("publicaciones").select("*").eq("sitio_id", sitio.id).order("creada", { ascending: false }).limit(50);
      $("#feed-lista").innerHTML = (r.data || []).length ? r.data.map(function (p) {
        return "<article class='p-post" + (p.imagen_url ? "" : " sin-img") + "'>" +
          (p.imagen_url ? "<div class='p-post-media'><img src='" + esc(p.imagen_url) + "' alt='' loading='lazy'></div>" : "") +
          "<div class='p-post-cuerpo'><p class='p-post-texto'>" + esc(p.texto) + "</p>" +
          "<div class='p-post-meta'><span>" + (p.alcance === "publico" ? "Público" : "De curso") + "</span><span>" + new Date(p.creada).toLocaleDateString("es-AR") + "</span></div></div>" +
          '<button class="btn btn-peligro btn-chico" data-borrar-pub="' + p.id + '">Borrar</button></article>';
      }).join("") : '<p class="p-vacio">Sin publicaciones todavía.</p>';
    }
    var fiF = $("#feed-img-file");
    if (fiF) fiF.addEventListener("change", function () {
      var arch = fiF.files[0];
      if (!arch) return;
      var est = $("#feed-img-estado");
      if (est) est.textContent = "Comprimiendo y subiendo…";
      subirCloudinary(arch, false, { max: 1600 }).then(function (datos) {
        document.querySelector("#f-feed [name='imagen_url']").value = datos.secure_url;
        var fq = document.querySelector("#f-feed .c-quitar-img"); if (fq) fq.hidden = false;
        if (est) est.textContent = "Imagen subida y comprimida: se publica con el texto.";
      }).catch(function (e2) { if (est) est.textContent = "No se pudo subir: " + e2.message; });
    });
    $("#f-feed").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = new FormData(ev.target);
      var alcance = f.get("alcance");
      var obj = {
        sitio_id: sitio.id, texto: f.get("texto"), imagen_url: f.get("imagen_url") || null,
        alcance: alcance, curso_id: alcance === "curso" ? (f.get("curso_id") || null) : null
      };
      if (alcance === "curso" && !obj.curso_id) { $("#e-feed").textContent = "Elegí el curso."; return; }
      if (TW.planLimite) {
        var limF = TW.planLimite(sitio, "feed");
        if (limF !== null) {
          var rcF = await TW.sb.from("publicaciones").select("id", { count: "exact", head: true }).eq("sitio_id", sitio.id);
          if (!rcF.error && (rcF.count || 0) >= limF) { $("#e-feed").textContent = "Alcanzaste el límite de " + limF + " publicaciones de tu plan. Subí de plan para publicar más."; return; }
        }
      }
      var r = await TW.sb.from("publicaciones").insert(obj);
      if (r.error) { $("#e-feed").textContent = r.error.message; return; }
      ev.target.reset();
      pintar();
    });
    cont.addEventListener("click", async function (ev) {
      var b = ev.target.closest("[data-borrar-pub]");
      if (b) { await TW.sb.from("publicaciones").delete().eq("id", b.dataset.borrarPub); pintar(); }
    });
    pintar();
  }

  // ============================================================ alumnos
  async function vistaAlumnos(cont) {
    cont.innerHTML = "<h2>Alumnos</h2><p class='bajada'>La gente de tu sitio: miembros, solicitudes y suscripciones a tus cursos. Cuando un alumno paga por tu link, activalo acá.</p>" +
      "<div class='p-bloque'><h3>Miembros del sitio</h3><p class='p-ayuda'>Las personas registradas en TU sitio solamente: se suman solas cuando se suscriben a un curso o compran un documento, o cuando tocan «Unirse al sitio» en tu página. No quedan conectadas con otros sitios. Quitar a alguien de esta lista no cancela sus suscripciones ni sus accesos.</p><div id='mi-lista'></div></div>" +
      "<div class='p-bloque'><h3>Suscripciones</h3><div id='al-lista'></div></div>" +
      "<div class='p-bloque'><h3>Acceso a documentos pagos</h3><div id='doc-lista'></div>" +
      "<form id='f-doc'><div class='p-dos'><label>Código del alumno <input type='text' name='alumno_id' required placeholder='Ej.: 745SAB' autocomplete='off'></label>" +
      "<label>Documento <select name='documento_id' id='doc-select'></select></label></div>" +
      "<button class='btn btn-primario' type='submit'>Dar acceso</button><p class='p-error' id='e-doc'></p></form></div>";
    var rDocs = await TW.sb.from("documentos").select("id, titulo").eq("sitio_id", sitio.id).gt("precio", 0);
    $("#doc-select").innerHTML = (rDocs.data || []).map(function (d) {
      return "<option value='" + d.id + "'>" + esc(d.titulo) + "</option>";
    }).join("") || "<option value=''>Sin documentos pagos</option>";
    async function pintar() {
      var rm = await TW.sb.from("miembros").select("*, perfiles(nombre)")
        .eq("sitio_id", sitio.id).order("creado", { ascending: false });
      var rAct = await TW.sb.from("suscripciones").select("alumno_id").eq("sitio_id", sitio.id).eq("estado", "activa");
      var cursosPorAlumno = {};
      (rAct.data || []).forEach(function (x) { cursosPorAlumno[x.alumno_id] = (cursosPorAlumno[x.alumno_id] || 0) + 1; });
      var viaTexto = { manual: "se unió desde el sitio", registro: "se registró desde el sitio", suscripcion: "llegó por un curso", compra: "llegó por un documento" };
      $("#mi-lista").innerHTML = (rm.data || []).length ? rm.data.map(function (m) {
        var n = cursosPorAlumno[m.usuario_id] || 0;
        return '<div class="p-fila-lista"><div class="crece"><span class="titulo">' +
          esc((m.perfiles && m.perfiles.nombre) || m.usuario_id) + '</span><div class="detalle">' +
          "Miembro desde el " + new Date(m.creado).toLocaleDateString("es-AR") + " · " + (viaTexto[m.origen] || m.origen) +
          (n ? " · " + n + (n === 1 ? " curso activo" : " cursos activos") : "") + "</div></div>" +
          '<button class="btn btn-peligro btn-chico" data-miembro-quitar="' + m.usuario_id + '">Quitar</button></div>';
      }).join("") : '<p class="p-vacio">Todavía no hay miembros. Se suman cuando alguien se une, se suscribe a un curso o compra un documento.</p>';
      var r = await TW.sb.from("suscripciones").select("*, perfiles(nombre), cursos(titulo)")
        .eq("sitio_id", sitio.id).order("creada", { ascending: false });
      $("#al-lista").innerHTML = (r.data || []).length ? r.data.map(function (s) {
        return '<div class="p-fila-lista"><div class="crece"><span class="titulo">' +
          esc((s.perfiles && s.perfiles.nombre) || s.alumno_id) + '</span><div class="detalle">' +
          esc((s.cursos && s.cursos.titulo) || "") + " · pidió el " + new Date(s.creada).toLocaleDateString("es-AR") + "</div></div>" +
          "<select data-estado='" + s.id + "'>" +
          ["pendiente", "activa", "vencida", "cancelada"].map(function (e) {
            return "<option value='" + e + "'" + (s.estado === e ? " selected" : "") + ">" + e + "</option>";
          }).join("") + "</select></div>";
      }).join("") : '<p class="p-vacio">Sin suscripciones todavía.</p>';
      var rd = await TW.sb.from("accesos_documentos").select("*, perfiles(nombre), documentos(titulo)")
        .eq("sitio_id", sitio.id).order("creada", { ascending: false });
      $("#doc-lista").innerHTML = (rd.data || []).length ? rd.data.map(function (a2) {
        return '<div class="p-fila-lista"><div class="crece"><span class="titulo">' +
          esc((a2.perfiles && a2.perfiles.nombre) || a2.alumno_id) + '</span><div class="detalle">' +
          esc((a2.documentos && a2.documentos.titulo) || "") + "</div></div>" +
          '<button class="btn btn-peligro btn-chico" data-quitar="' + a2.id + '">Quitar acceso</button></div>';
      }).join("") : '<p class="p-vacio">Sin accesos otorgados.</p>';
    }
    cont.addEventListener("change", async function (ev) {
      var sel = ev.target.closest("[data-estado]");
      if (sel) await TW.sb.from("suscripciones").update({ estado: sel.value }).eq("id", sel.dataset.estado);
    });
    cont.addEventListener("click", async function (ev) {
      var b = ev.target.closest("[data-quitar]");
      if (b) { await TW.sb.from("accesos_documentos").delete().eq("id", b.dataset.quitar); pintar(); }
      var bm = ev.target.closest("[data-miembro-quitar]");
      if (bm) { await TW.sb.from("miembros").delete().eq("sitio_id", sitio.id).eq("usuario_id", bm.dataset.miembroQuitar); pintar(); }
    });
    $("#f-doc").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = new FormData(ev.target);
      var dato = String(f.get("alumno_id") || "").trim();
      var alumnoId = null;
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dato)) {
        alumnoId = dato;
      } else {
        var limpio = dato.toUpperCase().replace(/[^A-Z0-9]/g, "");
        var rb = await TW.sb.from("perfiles").select("id").eq("codigo", limpio).maybeSingle();
        if (rb.data) alumnoId = rb.data.id;
      }
      if (!alumnoId) { $("#e-doc").textContent = "No se encontró ningún alumno con ese código. El alumno lo ve en su panel, en «Mi aprendizaje»."; return; }
      var r = await TW.sb.from("accesos_documentos").insert({
        alumno_id: alumnoId, documento_id: f.get("documento_id"), sitio_id: sitio.id, estado: "activa"
      });
      if (r.error) { $("#e-doc").textContent = "No se pudo: " + r.error.message; return; }
      ev.target.reset();
      pintar();
    });
    pintar();
  }

  // ============================================================ mi perfil
  // Datos de la cuenta para TODOS los usuarios (con o sin sitio):
  // nombre, foto, codigo de alumno y cambio de contraseña si el
  // ingreso es con correo (con Google no hay contraseña local).
  async function vistaPerfil(cont) {
    var p = miPerfil || {};
    var tieneClave = (user.identities || []).some(function (i) { return i.provider === "email"; });
    var foto = p.foto_url || (user.user_metadata && (user.user_metadata.avatar_url || user.user_metadata.picture)) || "";
    cont.innerHTML =
      "<h2>Mi perfil</h2><p class='bajada'>Tus datos en Emprendika: los mismos para comprar y para tu sitio.</p>" +
      "<div class='p-bloque'><h3>Tus datos</h3>" +
      "<div class='pf-cab'>" + (foto ? "<img class='pf-foto' id='pf-foto' src='" + esc(foto) + "' alt=''>" : "<span class='pf-foto pf-inicial' id='pf-foto'>" + esc(((p.nombre || user.email || "?").trim().charAt(0) || "?").toUpperCase()) + "</span>") +
      "<div><label class='btn btn-fantasma btn-chico' for='pf-archivo'>Cambiar foto</label>" +
      "<input type='file' id='pf-archivo' accept='image/*' hidden>" +
      "<p class='p-nota'>Tu foto acompaña tu nombre en la plataforma.</p></div></div>" +
      "<form id='pf-datos'><label>Tu nombre <input type='text' id='pf-nombre' required value='" + esc(p.nombre || "") + "'></label>" +
      (p.codigo ? "<p class='p-nota'>Tu código de alumno: <strong>" + esc(p.codigo) + "</strong> — lo usa un maestro para darte un acceso a mano.</p>" : "") +
      "<div class='p-acciones'><button class='btn btn-primario' type='submit'>Guardar datos</button></div>" +
      "<p class='p-error' id='pf-msg'></p><p class='p-ok' id='pf-ok'></p></form></div>" +
      "<div class='p-bloque'><h3>Ingreso</h3>" +
      "<p class='bajada'>Correo: <strong>" + esc(user.email || "") + "</strong></p>" +
      (tieneClave ?
        "<form id='pf-clave'><label>Nueva contraseña <input type='password' id='pf-p1' minlength='6' autocomplete='new-password'></label>" +
        "<label>Repetir contraseña <input type='password' id='pf-p2' minlength='6' autocomplete='new-password'></label>" +
        "<div class='p-acciones'><button class='btn btn-primario' type='submit'>Cambiar contraseña</button></div>" +
        "<p class='p-error' id='pf-msg2'></p><p class='p-ok' id='pf-ok2'></p></form>"
        : "<p class='bajada'>Ingresás con tu cuenta de Google: no tenés contraseña en Emprendika.</p>") +
      "</div>";
    $("#pf-datos").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var nombre = $("#pf-nombre").value.trim();
      var msg = $("#pf-msg"), ok = $("#pf-ok"); msg.textContent = ""; ok.textContent = "";
      if (!nombre) { msg.textContent = "El nombre no puede quedar vacío."; return; }
      var r = await TW.sb.from("perfiles").update({ nombre: nombre }).eq("id", user.id);
      if (r.error) { msg.textContent = "No se pudo guardar: " + r.error.message; return; }
      if (miPerfil) miPerfil.nombre = nombre;
      ok.textContent = "Datos guardados.";
    });
    var arch = $("#pf-archivo");
    arch.addEventListener("change", async function () {
      if (!arch.files || !arch.files[0]) return;
      var msg = $("#pf-msg"), ok = $("#pf-ok"); msg.textContent = ""; ok.textContent = "";
      try {
        var datos = await subirCloudinary(arch.files[0], false, { max: 800 });
        var r2 = await TW.sb.from("perfiles").update({ foto_url: datos.secure_url }).eq("id", user.id);
        if (r2.error) throw new Error(r2.error.message);
        if (miPerfil) miPerfil.foto_url = datos.secure_url;
        var img = document.getElementById("pf-foto");
        if (img) { var nueva = document.createElement("img"); nueva.className = "pf-foto"; nueva.id = "pf-foto"; nueva.src = datos.secure_url; nueva.alt = ""; img.replaceWith(nueva); }
        ok.textContent = "Foto actualizada.";
      } catch (e) { msg.textContent = "No se pudo subir la foto: " + e.message; }
    });
    if (tieneClave) $("#pf-clave").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var p1 = $("#pf-p1").value, p2 = $("#pf-p2").value;
      var msg = $("#pf-msg2"), ok = $("#pf-ok2"); msg.textContent = ""; ok.textContent = "";
      if (p1.length < 6) { msg.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
      if (p1 !== p2) { msg.textContent = "Las contraseñas no coinciden."; return; }
      var r = await TW.sb.auth.updateUser({ password: p1 });
      if (r.error) { msg.textContent = "No se pudo cambiar: " + r.error.message; return; }
      $("#pf-p1").value = ""; $("#pf-p2").value = "";
      ok.textContent = "Contraseña actualizada.";
    });
  }

  // ============================================================ notificaciones
  // Avisos del comprador: la base los crea sola cuando una tienda
  // aprueba o rechaza un comprobante, o cuando le dan un acceso.
  async function vistaNotificaciones(cont) {
    cont.innerHTML = "<h2>Notificaciones</h2><p class='bajada'>Avisos de tus compras y accesos: aprobaciones, rechazos y accesos nuevos.</p>" +
      "<div class='p-acciones'><button class='btn btn-fantasma btn-chico' id='nt-todas' hidden>Marcar todas como leídas</button></div>" +
      "<div id='nt-lista'><p class='p-vacio'>Cargando…</p></div>";
    var r = await TW.sb.from("notificaciones").select("*").eq("usuario_id", user.id).order("creado", { ascending: false }).limit(50);
    var datos = r.data || [];
    // Cada aviso queda "no leido" hasta que el usuario lo abre (click)
    // o usa "Marcar todas como leidas"; el contador cuenta las no leidas.
    var bt = document.getElementById("nt-todas");
    if (bt && datos.some(function (n) { return !n.leida; })) {
      bt.hidden = false;
      bt.addEventListener("click", async function () {
        await TW.sb.from("notificaciones").update({ leida: true }).eq("usuario_id", user.id).eq("leida", false);
        refrescarBadgeNotif();
        vistaNotificaciones(cont);
      });
    }
    var lista = document.getElementById("nt-lista");
    if (!lista) return;
    lista.innerHTML = datos.length ? datos.map(function (n) {
      return "<div class='p-fila-lista nt-fila" + (n.leida ? "" : " nt-nueva") + "' data-nt='" + n.id + "' data-url='" + esc(n.url || "") + "'>" +
        "<span class='nt-punto " + ntClase(n.tipo) + "'></span>" +
        "<div class='crece'><span class='titulo'>" + esc(n.titulo) + "</span>" +
        "<div class='detalle'>" + esc(n.texto) + "</div>" +
        "<div class='detalle'>" + new Date(n.creado).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + "</div></div>" +
        (n.url ? "<span class='btn btn-fantasma btn-chico'>Ver</span>" : "") + "</div>";
    }).join("") : "<p class='p-vacio'>Todavía no tenés notificaciones.</p>";
    lista.querySelectorAll("[data-nt]").forEach(function (f) {
      f.addEventListener("click", async function () {
        await TW.sb.from("notificaciones").update({ leida: true }).eq("id", f.dataset.nt);
        refrescarBadgeNotif();
        var mInt = /^panel\.html#([\w-]+)$/.exec(f.dataset.url || "");
        if (mInt) { history.replaceState(null, "", "#" + mInt[1]); irA(mInt[1]); }
        else if (f.dataset.url) window.location.href = f.dataset.url;
        else vistaNotificaciones(cont);
      });
    });
  }

  // ============================================================ mis compras
  // Lo que el usuario pidio y compro en las tiendas de la plataforma:
  // solicitudes con su estado (en espera / aprobado / rechazado) y la
  // coleccion ya habilitada (cursos, documentos y productos).
  async function vistaCompras(cont) {
    cont.innerHTML = "<h2>Mis compras</h2><p class='bajada'>Tus turnos, tus solicitudes a las tiendas y todo lo que ya es tuyo.</p>" +
      "<h3 class='d-sub' id='mc-plan-t'>Mi plan de Emprendika</h3><div id='mc-plan'><p class='p-vacio'>Cargando…</p></div>" +
      "<h3 class='d-sub' id='mc-turnos-t'>Mis turnos</h3><div id='mc-turnos'><p class='p-vacio'>Cargando…</p></div>" +
      "<h3 class='d-sub'>Solicitudes<span class='mc-count' id='mc-n-sol' hidden></span></h3><div id='mc-sol'><p class='p-vacio'>Cargando…</p></div>" +
      "<h3 class='d-sub'>Mi biblioteca<span class='mc-count' id='mc-n-lib' hidden></span></h3><div id='mc-libros'><p class='p-vacio'>Cargando…</p></div>" +
      "<h3 class='d-sub'>Mis cursos y productos<span class='mc-count' id='mc-n-col' hidden></span></h3><div id='mc-col'><p class='p-vacio'>Cargando…</p></div>";
    var ICO = {
      reloj: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg>",
      curso: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z'/><path d='M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'/></svg>",
      documento: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg>",
      producto: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z'/><line x1='3' y1='6' x2='21' y2='6'/><path d='M16 10a4 4 0 0 1-8 0'/></svg>",
      servicio: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='4' width='18' height='18' rx='2'/><line x1='16' y1='2' x2='16' y2='6'/><line x1='8' y1='2' x2='8' y2='6'/><line x1='3' y1='10' x2='21' y2='10'/></svg>"
    };
    function contar(id, n) { var e = document.getElementById(id); if (e && n > 0) { e.textContent = n; e.hidden = false; } }
    var chips = { pendiente: ["En espera", "p-chip-esp"], aprobado: ["Aprobado", "p-chip-ok"], rechazado: ["Rechazado", "p-chip-mal"] };
    var rpl = await TW.sb.from("solicitudes_planes").select("plan, monto, estado, creado, origen, mp_estado, pp_estado").eq("usuario_id", user.id).order("creado", { ascending: false });
    var zonaPlan = document.getElementById("mc-plan");
    var listaPlan = rpl.data || [];
    if (zonaPlan) {
      if (!listaPlan.length) {
        zonaPlan.remove();
        var titPlan = document.getElementById("mc-plan-t"); if (titPlan) titPlan.remove();
      } else {
        var NOMP2 = { basico: "Básico", premium: "Premium", pro: "Pro" };
        var icoPlan = "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M2.5 18h19'/><path d='M3 18l-1.2-9.5L7 12l5-7 5 7 5.2-3.5L21 18z'/></svg>";
        zonaPlan.innerHTML = "<div class='mc-lista'>" + listaPlan.map(function (sp) {
          var intentoP = esIntentoPago(sp) && sp.estado === "pendiente";
          var chP = intentoP ? ["Sin completar", "p-chip-esp"] : (chips[sp.estado] || chips.pendiente);
          var notaP = intentoP ? "Este intento de pago no se completó: no se hizo ningún cobro."
            : sp.estado === "pendiente" ? "Estamos revisando tu comprobante."
            : sp.estado === "aprobado" ? (sitio ? "Tu plan está activo en tu sitio." : "¡Listo! Ya podés crear tu sitio desde «Mi sitio».")
            : "No pudimos aprobar este comprobante; podés intentarlo de nuevo desde «Mi sitio».";
          return "<div class='mc-card'><span class='mc-tile'>" + icoPlan + "</span><div class='crece'><span class='titulo'>Plan " + (NOMP2[sp.plan] || sp.plan) + "</span>" +
            "<div class='detalle'>" + esc(TW.precio(sp.monto)) + " · " + new Date(sp.creado).toLocaleDateString("es-AR") + " · " + notaP + "</div></div>" +
            "<span class='p-chip " + chP[1] + "'>" + chP[0] + "</span></div>";
        }).join("") + "</div>";
      }
    }
    var rt = await TW.sb.from("mis_turnos").select("*");
    var zonaTurnos = document.getElementById("mc-turnos");
    var listaT = (rt.data || []).slice().sort(function (a, b) {
      var hoyT = new Date(); hoyT.setHours(0, 0, 0, 0);
      var fa = new Date(a.fecha + "T12:00:00") >= hoyT ? 0 : 1, fb = new Date(b.fecha + "T12:00:00") >= hoyT ? 0 : 1;
      if (fa !== fb) return fa - fb;
      return fa === 0 ? (a.fecha + a.hora).localeCompare(b.fecha + b.hora) : (b.fecha + b.hora).localeCompare(a.fecha + a.hora);
    });
    if (zonaTurnos) {
      if (!listaT.length) {
        zonaTurnos.remove();
        var titT = document.getElementById("mc-turnos-t"); if (titT) titT.remove();
      } else {
        var hoyT2 = new Date(); hoyT2.setHours(0, 0, 0, 0);
        var proxId = null;
        listaT.forEach(function (t) {
          if (proxId || t.pago_estado !== "aprobado" || t.turno_estado === "disponible") return;
          if (new Date(t.fecha + "T12:00:00") >= hoyT2) proxId = t.turno_id;
        });
        zonaTurnos.innerHTML = "<div class='mc-grid-turnos'>" + listaT.map(function (t) {
          var chipT = t.pago_estado === "rechazado" ? ["Rechazado", "p-chip-mal"]
            : t.pago_estado === "pendiente" ? ["Esperando aprobación", "p-chip-esp"]
            : t.turno_estado === "disponible" ? ["Cancelado", "p-chip-mal"] : ["Confirmado", "p-chip-ok"];
          var fT = new Date(t.fecha + "T12:00:00");
          var dow = fT.toLocaleDateString("es-AR", { weekday: "short" }).replace(".", "");
          var mes = fT.toLocaleDateString("es-AR", { month: "short" }).replace(".", "");
          var esProx = t.turno_id === proxId;
          return "<article class='mc-turno" + (esProx ? " proximo" : "") + "'>" + (esProx ? "<span class='mc-prox'>PRÓXIMO TURNO</span>" : "") +
            "<div class='mc-fecha'><div class='dow'>" + esc(dow) + "</div><div class='dia'>" + fT.getDate() + "</div><div class='mes'>" + esc(mes) + " " + fT.getFullYear() + "</div></div>" +
            "<div class='crece'><span class='titulo'>" + esc(t.servicio || "Servicio") + "</span>" +
            "<span class='tienda'>" + esc(t.tienda || "") + "</span>" +
            "<div class='pie'><span class='mc-hora'>" + ICO.reloj + String(t.hora || "").slice(0, 5) + "</span>" +
            "<span class='p-chip " + chipT[1] + "'>" + chipT[0] + "</span>" +
            "<a class='mc-ver' href='producto/" + encodeURIComponent(t.tienda_slug || "") + "/" + encodeURIComponent(t.producto_slug || t.producto_id) + "'>Ver el servicio</a></div></div></article>";
        }).join("") + "</div>";
      }
    }
    var r = await TW.sb.from("comprobantes")
      .select("*, cursos:curso_id ( titulo ), documentos:documento_id ( titulo ), productos:producto_id ( nombre, tipo ), sitios ( slug, nombre )")
      .eq("alumno_id", user.id).order("creado", { ascending: false });
    if (r.data) r.data = r.data.filter(function (c) { return !c.turno_id; });
    var sol = document.getElementById("mc-sol");
    contar("mc-n-sol", (r.data || []).length);
    if (sol) sol.innerHTML = (r.data && r.data.length) ? "<div class='mc-lista'>" + r.data.map(function (c) {
      var tipo = c.curso_id ? "Curso" : c.documento_id ? "Documento" : (c.productos && c.productos.tipo === "servicio") ? "Servicio" : "Producto";
      var ico = c.curso_id ? ICO.curso : c.documento_id ? ICO.documento : tipo === "Servicio" ? ICO.servicio : ICO.producto;
      var titulo = (c.cursos && c.cursos.titulo) || (c.documentos && c.documentos.titulo) || (c.productos && c.productos.nombre) || "Compra";
      var slug = (c.sitios && c.sitios.slug) || "";
      var url = c.curso_id ? "curso/" + slug + "/" + c.curso_id : c.documento_id ? "documento/" + slug + "/" + c.documento_id : "producto/" + slug + "/" + c.producto_id;
      var chip = (esIntentoPago(c) && c.estado === "pendiente") ? ["Sin completar", "p-chip-esp"] : (chips[c.estado] || [c.estado, "p-chip-esp"]);
      var accion = c.estado === "aprobado" ? "<a class='btn btn-primario btn-chico' href='" + url + "'>Abrir</a>"
        : c.estado === "rechazado" ? "<a class='btn btn-fantasma btn-chico' href='/" + slug + "'>Ver la tienda</a>" : "";
      return "<div class='mc-card'><span class='mc-tile'>" + ico + "</span><div class='crece'><span class='titulo'>" + esc(titulo) + "</span>" +
        "<div class='detalle'>" + tipo + " · " + esc((c.sitios && c.sitios.nombre) || "") + " · " +
        new Date(c.creado).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) + "</div></div>" +
        "<span class='p-chip " + chip[1] + "'>" + chip[0] + "</span>" + accion + "</div>";
    }).join("") + "</div>" : "<div class='mc-vacio'>Todavía no pediste ningún acceso. Cuando compres en una tienda, el estado de tu solicitud aparece acá.</div>";
    var rs = await TW.sb.from("suscripciones").select("*, cursos(titulo, imagen_url), sitios(slug, nombre)").eq("alumno_id", user.id).eq("estado", "activa");
    var rd = await TW.sb.from("accesos_documentos").select("*, documentos(titulo, descripcion, imagen_url), sitios(slug, nombre)").eq("alumno_id", user.id).eq("estado", "activa");
    contar("mc-n-lib", (rd.data || []).length);
    var zonaLibros = document.getElementById("mc-libros");
    if (zonaLibros) zonaLibros.innerHTML = (rd.data && rd.data.length) ? "<div class='mc-libros'>" + rd.data.map(function (a2) {
      var d = a2.documentos || {};
      var portada = d.imagen_url
        ? "<img class='mc-libro-portada' src='" + esc(TW.imgUrl(d.imagen_url, 400)) + "' alt=''>"
        : "<span class='mc-libro-portada mc-libro-tapa'><span>" + esc(d.titulo || "Documento") + "</span></span>";
      return "<article class='mc-libro'><div class='mc-libro-escena'><span class='mc-libro-3d'><span class='mc-libro-atras'></span><span class='mc-libro-lomo'></span><span class='mc-libro-paginas'></span>" + portada + "<span class='mc-libro-brillo'></span></span></div>" +
        "<div class='mc-libro-info'><h3>" + esc(d.titulo || "Documento") + "</h3>" +
        "<p class='mc-libro-tienda'>de " + esc((a2.sitios && a2.sitios.nombre) || "una tienda") + "</p>" +
        (d.descripcion ? "<p>" + esc(TW.textoPlano(d.descripcion)) + "</p>" : "") +
        "<div class='p-acciones'><button class='btn btn-primario btn-chico' data-descargar-doc='" + a2.documento_id + "'>Abrir</button></div></div></article>";
    }).join("") + "</div>" : "<div class='mc-vacio'>Tu biblioteca está vacía: los documentos que adquieras aparecen acá, como libros.</div>";
    var rp = await TW.sb.from("accesos_productos").select("*, productos(nombre, imagen_url, tipo), sitios(slug, nombre)").eq("alumno_id", user.id).eq("estado", "activa");
    contar("mc-n-col", (rs.data || []).length + (rp.data || []).length);
    function miniatura(url, ico) {
      return url ? "<img class='mc-thumb' src='" + esc(TW.imgUrl(url, 200)) + "' alt=''>" : "<span class='mc-tile'>" + ico + "</span>";
    }
    var col = "";
    col += (rs.data || []).map(function (sx) {
      return "<div class='mc-card'>" + miniatura(sx.cursos && sx.cursos.imagen_url, ICO.curso) + "<div class='crece'><span class='titulo'>" + esc((sx.cursos && sx.cursos.titulo) || "Curso") +
        "</span><div class='detalle'>Curso · " + esc((sx.sitios && sx.sitios.nombre) || "") + "</div></div>" +
        "<a class='btn btn-primario btn-chico' href='curso/" + encodeURIComponent((sx.sitios && sx.sitios.slug) || "") + "/" + sx.curso_id + "'>Ir al aula</a></div>";
    }).join("");
    col += (rp.data || []).map(function (ap) {
      return "<div class='mc-card'>" + miniatura(ap.productos && ap.productos.imagen_url, ICO.producto) + "<div class='crece'><span class='titulo'>" + esc((ap.productos && ap.productos.nombre) || "Producto") +
        "</span><div class='detalle'>Producto digital · " + esc((ap.sitios && ap.sitios.nombre) || "") + "</div></div>" +
        "<a class='btn btn-primario btn-chico' href='producto/" + encodeURIComponent((ap.sitios && ap.sitios.slug) || "") + "/" + ap.producto_id + "'>Ver y descargar</a></div>";
    }).join("");
    var zonaCol = document.getElementById("mc-col");
    if (zonaCol) zonaCol.innerHTML = col ? "<div class='mc-lista'>" + col + "</div>" : "<div class='mc-vacio'>Todavía no tenés cursos ni productos habilitados.</div>";
    if (!cont.dataset.mcListo) {
      cont.dataset.mcListo = "1";
      cont.addEventListener("click", async function (ev) {
        var b = ev.target.closest("[data-descargar-doc]");
        if (!b) return;
        b.textContent = "Abriendo…";
        var rf2 = await TW.urlFirmada({ documento_id: b.dataset.descargarDoc }, true);
        if (rf2.url) window.open(rf2.url, "_blank");
        b.textContent = rf2.url ? "Abrir" : textoFalloFirma(rf2.estado);
      });
    }
  }

  // ============================================================ mi aprendizaje
  async function vistaAprendizaje(cont) {
    var rpCod = await TW.sb.from("perfiles").select("codigo").eq("id", user.id).maybeSingle();
    var miCodigo = (rpCod.data && rpCod.data.codigo) || "";
    cont.innerHTML = "<h2>Mis cursos</h2><p class='bajada'>Tus cursos y documentos como alumno, en todos los sitios de la plataforma." +
      (miCodigo ? " Tu código de alumno es <strong>" + esc(miCodigo) + "</strong>: pasáselo al maestro si necesita darte un acceso a mano." : "") +
      "</p><div id='ap-lista'></div>";
    var r = await TW.sb.from("suscripciones").select("*, cursos(titulo), sitios(slug, nombre)")
      .eq("alumno_id", user.id).order("creada", { ascending: false });
    var rd = await TW.sb.from("accesos_documentos").select("*, documentos(titulo), sitios(slug, nombre)")
      .eq("alumno_id", user.id).eq("estado", "activa");
    // Progreso por curso: lecciones totales contra lecciones abiertas.
    var totalesC = {}, vistasC = {};
    var activas = (r.data || []).filter(function (s) { return s.estado === "activa"; });
    if (activas.length) {
      var idsC = activas.map(function (s) { return s.curso_id; });
      var rTot = await TW.sb.from("lecciones_indice").select("curso_id").in("curso_id", idsC);
      (rTot.data || []).forEach(function (l) { totalesC[l.curso_id] = (totalesC[l.curso_id] || 0) + 1; });
      var rVis = await TW.sb.from("lecciones_progreso").select("curso_id").eq("alumno_id", user.id).in("curso_id", idsC);
      (rVis.data || []).forEach(function (l) { vistasC[l.curso_id] = (vistasC[l.curso_id] || 0) + 1; });
    }
    var html = (r.data || []).map(function (s) {
      var sitioS = s.sitios || {};
      return '<div class="p-fila-lista"><div class="crece"><span class="titulo">' + esc((s.cursos && s.cursos.titulo) || "Curso") +
        '</span><div class="detalle">' + esc(sitioS.nombre || "") + " · estado: " + esc(s.estado) +
        (s.estado === "activa" && totalesC[s.curso_id] ? " · progreso: " + (vistasC[s.curso_id] || 0) + " de " + totalesC[s.curso_id] + " lecciones (" + Math.round((vistasC[s.curso_id] || 0) * 100 / totalesC[s.curso_id]) + "%)" : "") + "</div></div>" +
        (s.estado === "activa" ? '<a class="btn btn-primario btn-chico" href="curso/' + encodeURIComponent(sitioS.slug || "") + "/" + s.curso_id + '">Ir al aula</a>' : "") + "</div>";
    }).join("");
    html += (rd.data || []).map(function (a2) {
      return '<div class="p-fila-lista"><div class="crece"><span class="titulo">' + esc((a2.documentos && a2.documentos.titulo) || "Documento") +
        '</span><div class="detalle">' + esc((a2.sitios && a2.sitios.nombre) || "") + "</div></div>" +
        '<button class="btn btn-primario btn-chico" data-abrir-doc="' + a2.documento_id + '">Abrir</button></div>';
    }).join("");
    $("#ap-lista").innerHTML = html || '<p class="p-vacio">Todavía no estás suscripto a ningún curso.</p>';
    cont.addEventListener("click", async function (ev) {
      var b = ev.target.closest("[data-abrir-doc]");
      if (!b) return;
      b.textContent = "Abriendo…";
      var rf3 = await TW.urlFirmada({ documento_id: b.dataset.abrirDoc }, true);
      if (rf3.url) window.open(rf3.url, "_blank");
      b.textContent = rf3.url ? "Abrir" : textoFalloFirma(rf3.estado);
    });
  }

  // ============================================================ arranque
  if (!window.TW || !TW.sb) {
    $("#p-cargando").textContent = "Falta configurar la plataforma: creá config.js desde config.ejemplo.js con los datos de tu proyecto Supabase.";
  } else {
    if (location.hash === "#registro") {
      $("#tarjeta-registro").scrollIntoView();
    }
    refrescar();
  }
})();

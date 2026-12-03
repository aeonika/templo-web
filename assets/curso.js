// TemploWeb · aula de un curso.
// Muestra el indice de lecciones y entrega el contenido segun el acceso:
// preview para todos, curso completo para alumnos con suscripcion activa
// y para el dueno. El material pago sale de Cloudinary con URL firmada
// de vencimiento corto (ver api/firmar.js).
(async function () {
  var main = document.getElementById("s-main");
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  var cursoId = params.get("c");
  if (!slug || !cursoId) { var mRuta = location.pathname.match(/^\/curso\/([^/?#]+)\/([^/?#]+)/); if (mRuta) { slug = slug || decodeURIComponent(mRuta[1]); cursoId = cursoId || decodeURIComponent(mRuta[2]); } }
  function error(msg) { main.innerHTML = '<p class="s-error">' + TW.esc(msg) + "</p>"; if (window.__finSplash) window.__finSplash(); }
  if (!window.TW || !TW.sb) { error("La plataforma todavia no esta conectada."); return; }
  if (!slug || !cursoId) { error("Falta indicar el curso."); return; }

  var rs = await TW.sb.from("sitios").select("*").eq("slug", slug).eq("publicado", true).maybeSingle();
  if (!rs.data) {
    // El sitio pudo haber cambiado de dirección: la anterior redirige a la nueva.
    var ra = await TW.sb.from("sitios").select("slug").eq("slug_anterior", slug).eq("publicado", true).maybeSingle();
    if (ra.data && ra.data.slug) { location.replace("/curso/" + encodeURIComponent(ra.data.slug) + "/" + encodeURIComponent(cursoId)); return; }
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
  document.getElementById("s-footer").innerHTML =
    '<div class="contenedor"><p><strong>' + TW.esc(sitio.nombre) + '</strong></p>' + TW.pieContacto(sitio) +
    '<p class="credito">Sitio creado con <a href="/index.html">' + TW.esc((TW.marcaNombre && TW.marcaNombre()) || "esta plataforma") + '</a></p></div>';

  var rc = await TW.sb.from("cursos").select("*").eq("slug", cursoId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  if (!rc.data && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursoId)) {
    rc = await TW.sb.from("cursos").select("*").eq("id", cursoId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  }
  if (!rc.data) { error("Este curso no existe."); return; }
  var curso = rc.data;
  if (curso && TW.registrarVisita) TW.registrarVisita(sitio.id, "curso", curso.id);
  var refDet = null, precioRef = null, descRef = 0;
  if (TW.resolverRefActual) {
    var rdRef = await TW.resolverRefActual();
    if (rdRef && rdRef.scope === "sitio" && rdRef.sitio_id === sitio.id) {
      refDet = rdRef;
      var baseRef = (curso.precio != null ? Number(curso.precio) : null);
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

  document.title = curso.titulo + " · " + sitio.nombre;

  var usuario = await TW.usuario();
  var esDueno = usuario && usuario.id === sitio.dueno_id;
  var suscripcion = null;
  if (usuario && !esDueno) {
    var rsu = await TW.sb.from("suscripciones").select("*")
      .eq("alumno_id", usuario.id).eq("curso_id", curso.id).maybeSingle();
    suscripcion = rsu.data || null;
  }
  var accesoTotal = esDueno || (suscripcion && suscripcion.estado === "activa");

  var rl = await TW.sb.from("lecciones_indice").select("*").eq("curso_id", curso.id).order("orden");
  var lecciones = rl.data || [];

  // Medios de cobro efectivos del curso: los del sitio, los propios o
  // ambos, segun curso.pagos_modo (Panel > Cursos). Con las
  // instrucciones de pago del curso, si las cargo.
  var metodosCurso = TW.metodosEfectivos(curso, sitio.config);
  var mediosHtml = TW.htmlPagosInteractivo(metodosCurso, sitio.config && sitio.config.pais, curso.instrucciones_pago, { monto: precioRef != null ? precioRef : Number(curso.precio), cfg: sitio.config });
  // Formulario para enviar el comprobante de pago (lo revisa el maestro
  // en su panel, seccion Comprobantes; al aprobarlo se activa el acceso).
  var comprobanteHtml = '<div class="s-comp"><p class="s-pagos-t">¿Ya pagaste? Enviá tu comprobante:</p>' +
    '<div class="s-comp-fila"><input type="file" id="comp-file" accept="image/*,.pdf">' +
    '<input type="text" id="comp-nota" placeholder="Nota (opcional): servicio, monto…">' +
    '<button class="btn btn-acento" id="comp-enviar" type="button">Enviar comprobante</button></div>' +
    '<p class="s-comp-estado" id="comp-estado"></p></div>';
  var estadoHtml;
  if (esDueno) {
    estadoHtml = "<p>Estás viendo tu propio curso, con acceso completo.</p>";
  } else if (accesoTotal) {
    estadoHtml = "<p>Tenés acceso completo a este curso.</p>";
  } else if (suscripcion && suscripcion.estado === "pendiente") {
    estadoHtml = "<p>Tu solicitud de acceso está pendiente de aprobación del maestro.</p>" + mediosHtml + TW.bloqueMP(sitio) + TW.bloquePP(sitio) + comprobanteHtml;
  } else if (!usuario) {
    estadoHtml = "<p>Para suscribirte, primero ingresá o creá tu cuenta.</p>" +
      '<a class="btn btn-acento" href="/panel.html?s=' + encodeURIComponent(slug) + '">Ingresar</a>' +
      (TW.linkPagoEfectivo(curso) ? '<a class="btn" href="' + TW.esc(TW.linkPagoEfectivo(curso)) + '" target="_blank" rel="noopener">Pagar la suscripción</a>' : "");
  } else {
    estadoHtml = "<p>Todavía no estás suscripto a este curso.</p>" +
      (TW.linkPagoEfectivo(curso) ? '<a class="btn btn-acento" href="' + TW.esc(TW.linkPagoEfectivo(curso)) + '" target="_blank" rel="noopener">Pagar la suscripción</a>' : "") +
      '<button class="btn" id="btn-solicitar">Solicitar acceso</button>' + mediosHtml + TW.bloqueMP(sitio) + TW.bloquePP(sitio) + comprobanteHtml;
  }

  main.innerHTML =
    '<section class="aula-cabecera"><div class="contenedor">' +
    '<p><a href="/' + encodeURIComponent(slug) + '#cursos">← Todos los cursos</a></p>' +
    (curso.imagen_url ? '<img class="aula-portada" src="' + TW.esc(TW.imgUrl(curso.imagen_url, 1100)) + '" alt="">' : "") +
    "<h1>" + TW.esc(curso.titulo) + "</h1>" +
    (curso.descripcion ? '<div class="aula-desc">' + TW.textoRico(curso.descripcion) + "</div>" : "") +
    (curso.precio != null ? '<p class="s-precio">' + TW.precio(curso.precio, TW.monedaNativa(sitio.config)) + "</p>" : "") +
    (precioRef != null ? '<p class="s-ref-dto">Con tu descuento de afiliado (' + refDet.descuento_pct + '%): <strong>' + TW.precio(precioRef, TW.monedaNativa(sitio.config)) + '</strong></p>' : "") + campoCodigoHtml +
    '<div class="aula-estado">' + estadoHtml + "</div>" +
    '<div id="aula-player"></div>' +
    '<div class="aula-lecciones">' +
    lecciones.map(function (l, i) {
      var libre = l.es_preview || accesoTotal;
      return '<button class="aula-leccion" data-leccion="' + l.id + '">' +
        '<span class="num">' + (i + 1) + '</span><span>' + TW.esc(l.titulo) + "</span>" +
        (libre ? "" : '<span class="candado">🔒</span>') +
        '<span class="tipo">' + (l.es_preview ? "Vista previa · " : "") + l.tipo + "</span></button>";
    }).join("") +
    "</div>" +
    '<div id="aula-feed"></div>' +
    "</div></section>";
  TW.conectarPagosInteractivo(main.querySelector(".pg"), sitio.config && sitio.config.pais);
  var avisoMpC = TW.avisoRetornoMP(sitio);
  if (avisoMpC) main.insertAdjacentHTML("afterbegin", avisoMpC);
  var avisoPpC = TW.avisoRetornoPP(sitio);
  if (avisoPpC) main.insertAdjacentHTML("afterbegin", avisoPpC);
  TW.conectarBloqueMP(main, function () {
    return {
      sitio_id: sitio.id, tipo: "curso", item_id: curso.id,
      codigo: (refDet && refDet.scope === "sitio" && refDet.sitio_id === sitio.id && refDet.codigo) ? refDet.codigo : ""
    };
  });
  TW.conectarBloquePP(main, function () {
    return {
      sitio_id: sitio.id, tipo: "curso", item_id: curso.id,
      codigo: (refDet && refDet.scope === "sitio" && refDet.sitio_id === sitio.id && refDet.codigo) ? refDet.codigo : ""
    };
  });

  var btnSol = document.getElementById("btn-solicitar");
  if (btnSol) {
    btnSol.addEventListener("click", async function () {
      btnSol.disabled = true;
      var r = await TW.sb.from("suscripciones").insert({
        alumno_id: usuario.id, curso_id: curso.id, sitio_id: sitio.id, estado: "pendiente"
      });
      btnSol.textContent = r.error ? "Ya pediste acceso" : "Solicitud enviada";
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
          sitio_id: sitio.id, alumno_id: usuario.id, curso_id: curso.id,
          afiliado_id: refDet ? refDet.afiliado_id : null, afiliado_descuento: refDet ? descRef : null, monto: (refDet && precioRef != null) ? precioRef : null, 
          archivo_url: datos.secure_url,
          nota: document.getElementById("comp-nota").value.trim()
        });
        if (r.error) throw new Error(r.error.message);
        est.textContent = "Comprobante enviado. El maestro lo revisa y te activa el acceso. Seguí el estado en tu panel, en «Mis compras».";
        btnComp.textContent = "Enviado";
      } catch (e) {
        est.textContent = "No se pudo enviar: " + e.message;
        btnComp.disabled = false;
      }
    });
  }

  // Feed privado del curso (RLS: solo lo leen alumnos y el dueno)
  var rf = await TW.sb.from("publicaciones").select("*")
    .eq("curso_id", curso.id).eq("alcance", "curso").order("creada", { ascending: false }).limit(20);
  if (rf.data && rf.data.length) {
    document.getElementById("aula-feed").innerHTML =
      '<section class="s-seccion"><h2>Novedades del curso</h2><div class="s-feed">' +
      rf.data.map(function (p) {
        return '<article class="s-feed-item"><p class="fecha">' +
          new Date(p.creada).toLocaleDateString("es-AR", { day: "numeric", month: "short" }) + "</p><p>" +
          TW.esc(p.texto) + "</p>" +
          (p.imagen_url ? '<img src="' + TW.esc(TW.imgUrl(p.imagen_url, 700)) + '" alt="">' : "") + "</article>";
      }).join("") + "</div></section>";
  }

  // Reproductor
  var player = document.getElementById("aula-player");
  main.addEventListener("click", async function (ev) {
    var btn = ev.target.closest("[data-leccion]");
    if (!btn) return;
    var id = btn.dataset.leccion;
    var meta = lecciones.find(function (l) { return l.id === id; });
    var libre = meta.es_preview || accesoTotal;
    if (!libre) {
      player.innerHTML = '<p class="aula-aviso">Esta lección es para alumnos suscriptos.</p>';
      return;
    }
    player.innerHTML = '<p class="aula-aviso">Cargando la lección…</p>';
    var r = await TW.sb.from("lecciones").select("*").eq("id", id).maybeSingle();
    if (!r.data) { player.innerHTML = '<p class="aula-aviso">No se pudo cargar la lección.</p>'; return; }
    var lec = r.data;
    if (lec.tipo === "texto") {
      player.innerHTML = '<div class="aula-texto"><h3>' + TW.esc(lec.titulo) + "</h3>" + TW.textoRico(lec.cuerpo) + "</div>";
      return;
    }
    var url = lec.url_publica || null;
    if (!url && lec.cloudinary_id) url = await TW.urlFirmada({ leccion_id: lec.id });
    if (!url) { player.innerHTML = '<p class="aula-aviso">El material de esta lección no está disponible.</p>'; return; }
    if (lec.tipo === "video") {
      player.innerHTML = '<div class="aula-player"><video controls playsinline src="' + TW.esc(url) + '"></video></div>';
    } else if (lec.tipo === "audio") {
      player.innerHTML = '<div class="aula-player"><audio controls src="' + TW.esc(url) + '"></audio></div>';
    } else {
      window.open(url, "_blank");
      player.innerHTML = '<p class="aula-aviso">El documento se abrió en otra pestaña.</p>';
    }
  });
  try { await Promise.race([pSesionSitio, new Promise(function (r) { setTimeout(r, 900); })]); } catch (e) {}
  TW.finSplashFuentes();
})();

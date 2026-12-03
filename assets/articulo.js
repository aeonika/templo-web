// TemploWeb · pantalla de detalle de un articulo (blog).
// Pagina propia e indexable: titulo, fecha, imagen y cuerpo con la
// identidad del sitio. El SEO lo inyecta el middleware.
(async function () {
  var main = document.getElementById("s-main");
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  var artId = params.get("a");
  if (!slug || !artId) { var mRuta = location.pathname.match(/^\/documento\/([^/?#]+)\/([^/?#]+)/); if (mRuta) { slug = slug || decodeURIComponent(mRuta[1]); artId = artId || decodeURIComponent(mRuta[2]); } }
  function error(msg) { main.innerHTML = '<p class="s-error">' + TW.esc(msg) + "</p>"; if (window.__finSplash) window.__finSplash(); }
  if (!window.TW || !TW.sb) { error("La plataforma todavia no esta conectada."); return; }
  if (!slug || !artId) { error("Falta indicar el artículo."); return; }

  var rs = await TW.sb.from("sitios").select("*").eq("slug", slug).eq("publicado", true).maybeSingle();
  if (!rs.data) {
    var ra = await TW.sb.from("sitios").select("slug").eq("slug_anterior", slug).eq("publicado", true).maybeSingle();
    if (ra.data && ra.data.slug) { location.replace("/articulo/" + encodeURIComponent(ra.data.slug) + "/" + encodeURIComponent(artId)); return; }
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
  var ra2 = await TW.sb.from("articulos").select("*").eq("slug", artId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  if (!ra2.data && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(artId)) {
    ra2 = await TW.sb.from("articulos").select("*").eq("id", artId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  }
  if (!ra2.data) { error("Este artículo no existe."); return; }
  var a = ra2.data;
  if (TW.registrarVisita) TW.registrarVisita(sitio.id, "articulo", a.id);
  document.title = a.titulo + " · " + sitio.nombre;
  main.innerHTML = '<section class="s-seccion"><div class="contenedor s-cuerpo-articulo">' +
    '<p><a href="/' + encodeURIComponent(slug) + '#articulos">← Volver</a></p>' +
    "<h1>" + TW.esc(a.titulo) + "</h1>" +
    '<p class="fecha">' + new Date(a.creado).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" }) + "</p>" +
    (a.imagen_url ? '<img class="s-foto" src="' + TW.esc(TW.imgUrl(a.imagen_url, 800)) + '" alt="">' : "") +
    TW.textoRico(a.cuerpo) + "</div></section>";
  if (window.TW && TW.finSplash) TW.finSplash();
})();

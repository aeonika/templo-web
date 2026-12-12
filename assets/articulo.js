// TemploWeb · pantalla de detalle de un articulo (blog).
// Pagina propia e indexable: titulo, fecha, imagen y cuerpo con la
// identidad del sitio. El SEO lo inyecta el middleware.
(async function () {
  var main = document.getElementById("s-main");
  var preSeo = document.getElementById("prerender-seo");
  if (preSeo) preSeo.remove(); // el prerender del middleware ya cumplio: la vista real lo reemplaza
  var params = new URLSearchParams(location.search);
  var slug = params.get("s");
  var artId = params.get("a");
  if (!slug || !artId) { var mRuta = location.pathname.match(/^\/articulo\/([^/?#]+)\/([^/?#]+)/); if (mRuta) { slug = slug || decodeURIComponent(mRuta[1]); artId = artId || decodeURIComponent(mRuta[2]); } }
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
  document.getElementById("s-footer").innerHTML = TW.pieSitio(sitio);
  var ra2 = await TW.sb.from("articulos").select("*").eq("slug", artId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  if (!ra2.data && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(artId)) {
    ra2 = await TW.sb.from("articulos").select("*").eq("id", artId).eq("sitio_id", sitio.id).eq("publicado", true).maybeSingle();
  }
  if (!ra2.data) { error("Este artículo no existe."); return; }
  var a = ra2.data;
  if (TW.registrarVisita) TW.registrarVisita(sitio.id, "articulo", a.id);
  if (TW.aplicarSeo) TW.aplicarSeo(a.seo_titulo || (a.titulo + " · " + sitio.nombre), a.seo_descripcion || a.extracto);
  else document.title = a.titulo + " · " + sitio.nombre;
  main.innerHTML = '<section class="s-articulo-portada' + (a.imagen_url ? "" : " sin-imagen") + '">' +
    (a.imagen_url ? '<img class="s-articulo-portada-img" src="' + TW.esc(TW.imgUrl(a.imagen_url, 1920)) + '" alt="' + TW.esc(a.imagen_alt || a.titulo) + '" fetchpriority="high"><div class="s-articulo-portada-velo"></div>' : "") +
    '<div class="s-articulo-portada-in"><a class="s-articulo-volver" href="/' + encodeURIComponent(slug) + '#articulos">← Volver</a>' +
    '<p class="fecha">' + new Date(a.creado).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" }) + "</p>" +
    "<h1>" + TW.esc(a.titulo) + "</h1></div></section>" +
    '<section class="s-articulo-cuerpo-seccion"><div class="contenedor s-cuerpo-articulo">' +
    TW.textoRico(a.cuerpo) + "</div></section>";
  if (window.TW && TW.finSplash) TW.finSplash();
})();

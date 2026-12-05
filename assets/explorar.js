// TemploWeb · directorio publico /explorar.
// Lista todos los sitios publicados agrupados por rubro, con datos
// reales de Supabase (lectura publica). Si la carga falla, muestra un
// aviso con enlaces de respaldo: la pagina nunca queda en blanco.
(async function () {
  var cont = document.getElementById("explorar-contenido");
  if (!cont) return;

  var RUBROS = {
    general: "Tiendas y proyectos",
    ropa: "Ropa e indumentaria",
    comida: "Comida y gastronomía",
    digital: "Cursos y productos digitales",
    servicios: "Servicios y profesionales",
    belleza: "Belleza y cuidado personal",
    salud: "Salud y bienestar"
  };
  var ORDEN = ["Tiendas y proyectos", "Ropa e indumentaria", "Comida y gastronomía", "Cursos y productos digitales", "Servicios y profesionales", "Belleza y cuidado personal", "Salud y bienestar"];

  function respaldo(msg) {
    cont.innerHTML = '<p class="exp-estado">' + TW.esc(msg) + ' Mientras tanto, visitá algunos sitios de ejemplo: ' +
      '<a href="/luna-indumentaria">Luna Indumentaria</a> · <a href="/sabores-de-barrio">Sabores de Barrio</a> · ' +
      '<a href="/oraculo-y-luna">Oráculo &amp; Luna</a> · <a href="/aula-abierta">Aula Abierta</a></p>';
  }

  if (!window.TW || !TW.sb) { respaldo("No pudimos cargar el directorio."); return; }
  if (TW.registrarVisita) TW.registrarVisita(null, "visita", null);

  var r = await TW.sb.from("sitios")
    .select("slug,nombre,rubro,descripcion,logo_url,avatar_url,foto_url,creado")
    .eq("publicado", true).order("creado", { ascending: true }).limit(500);
  if (r.error || !r.data) { respaldo("No pudimos cargar el directorio."); return; }
  var sitios = r.data.filter(function (s) { return s.slug && s.nombre; });
  if (!sitios.length) { respaldo("Todavía no hay sitios publicados."); return; }

  function etiqueta(rubro) {
    var clave = String(rubro || "general").trim().toLowerCase();
    return RUBROS[clave] || (rubro ? String(rubro).trim() : RUBROS.general);
  }
  function plano(s) {
    var d = document.createElement("div");
    d.innerHTML = String(s || "");
    return (d.textContent || "").replace(/\s+/g, " ").trim();
  }
  function cortar(s, n) {
    if (s.length <= n) return s;
    var c = s.slice(0, n - 1), i = c.lastIndexOf(" ");
    return (i > 40 ? c.slice(0, i) : c).trim() + "…";
  }

  var grupos = {};
  sitios.forEach(function (s) {
    var g = etiqueta(s.rubro);
    (grupos[g] = grupos[g] || []).push(s);
  });
  var nombres = Object.keys(grupos).sort(function (a, b) {
    var ia = ORDEN.indexOf(a), ib = ORDEN.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b, "es");
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  var html = "";
  nombres.forEach(function (g) {
    html += '<section class="exp-grupo"><h2>' + TW.esc(g) + '</h2><div class="exp-grid">';
    grupos[g].forEach(function (s) {
      var img = s.avatar_url || s.logo_url || s.foto_url || "";
      html += '<a class="exp-card" href="/' + encodeURIComponent(s.slug) + '">' +
        '<span class="exp-card-cabeza">' +
        (img ? '<img class="exp-logo" src="' + TW.esc(TW.imgUrl(img, 200)) + '" alt="">' : "") +
        '<span><h3>' + TW.esc(s.nombre) + '</h3>' +
        '<p class="exp-rubro">' + TW.esc(g) + "</p></span></span>" +
        (s.descripcion ? '<p class="exp-desc">' + TW.esc(cortar(plano(s.descripcion), 180)) + "</p>" : "") +
        '<span class="exp-ir">Visitar el sitio →</span></a>';
    });
    html += "</div></section>";
  });
  cont.innerHTML = html;
})();

// TemploWeb · administración de la plataforma.
// Solo entra el perfil con es_admin = true; la seguridad real la pone
// RLS (políticas admin_total) y las funciones admin_* de Supabase.
(function () {
  "use strict";
  var user = null;
  var tabActual = "resumen";
  function $(s) { return document.querySelector(s); }
  function esc(s) { return TW.esc(s == null ? "" : String(s)); }
  function fecha(iso) { return iso ? new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) : "—"; }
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
  var A_ICO_MAP = [["Sitios Premium","crown"],["Sitios Pro","layers"],["Sitios Básico","box"],["Suscripciones activas","check"],["Suscripciones pendientes","clock"],["Visitas a la landing","home"],["Visitas totales","eye"],["Ventas de las tiendas","bag"],["Ingresos del SaaS","trend"],["Usuarios","user"],["Sitios","globe"],["Productos","box"],["Cursos","monitor"],["Artículos","doc"],["Documentos","folder"],["Publicaciones","plane"],["Ventas","cart"],["Sitios nuevos","plus"],["Usuarios nuevos","plus"],["Planes","layers"]];
  function aIco(et) { for (var i = 0; i < A_ICO_MAP.length; i++) if (et.indexOf(A_ICO_MAP[i][0]) === 0) return ICO_STAT[A_ICO_MAP[i][1]]; return ICO_STAT.globe; }
  var avisoTimer = null;
  function aviso(ok, msg) {
    var zona = document.getElementById("a-toasts");
    if (!zona) {
      zona = document.createElement("div");
      zona.id = "a-toasts";
      zona.className = "a-toasts";
      document.body.appendChild(zona);
    }
    var t = document.createElement("div");
    t.className = "a-toast " + (ok ? "es-ok" : "es-error");
    t.setAttribute("role", "status");
    t.innerHTML = "<span class='a-toast-ico'>" + (ok
      ? "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M20 6L9 17l-5-5'/></svg>"
      : "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='3' stroke-linecap='round'><path d='M12 6v7M12 17v.5'/></svg>") + "</span>" +
      "<span class='a-toast-txt'>" + esc(msg) + "</span>" +
      "<button type='button' class='a-toast-x' aria-label='Cerrar aviso'>×</button>";
    zona.appendChild(t);
    var cerrar = function () {
      if (t.classList.contains("saliendo")) return;
      t.classList.add("saliendo");
      setTimeout(function () { t.remove(); }, 240);
    };
    t.querySelector(".a-toast-x").addEventListener("click", cerrar);
    setTimeout(cerrar, ok ? 4200 : 6500);
  }

  async function iniciar() {
    user = await TW.usuario();
    $("#a-cargando").hidden = true;
    await TW.aplicarMarca();
    if (!user) { $("#a-denegado").hidden = false; if (window.TW && TW.finSplash) TW.finSplash(); return; }
    $("#a-usuario").textContent = user.email;
    $("#btn-salir").hidden = false;
    $("#p-burger").hidden = false;
    var r = await TW.sb.from("perfiles").select("es_admin").eq("id", user.id).maybeSingle();
    if (!r.data || !r.data.es_admin) { $("#a-denegado").hidden = false; if (window.TW && TW.finSplash) TW.finSplash(); return; }
    $("#a-panel").hidden = false;
    pintarTab(tabActual);
    refrescarBadgePlanes();
    if (window.TW && TW.finSplash) TW.finSplash();
  }

  // Botones «o pegar una URL»: por defecto manda el boton de subir.
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-url-toggle]");
    if (!b) return;
    var inp = document.getElementById(b.getAttribute("data-url-toggle"));
    if (inp) { inp.hidden = !inp.hidden; if (!inp.hidden) inp.focus(); }
  });

  $("#btn-salir").addEventListener("click", async function () {
    await TW.sb.auth.signOut();
    location.href = "panel.html";
  });
  // menú hamburguesa de la barra superior (móvil)
  var burgerNav = $("#p-burger"), menuNav = $("#p-nav-menu");
  function cerrarMenuNav() { if (menuNav) menuNav.classList.remove("abierto"); if (burgerNav) { burgerNav.classList.remove("abierta"); burgerNav.setAttribute("aria-expanded", "false"); } }
  if (burgerNav && menuNav) {
    burgerNav.addEventListener("click", function () {
      var abierto = menuNav.classList.toggle("abierto");
      burgerNav.classList.toggle("abierta", abierto);
      burgerNav.setAttribute("aria-expanded", abierto ? "true" : "false");
    });
    menuNav.addEventListener("click", function (ev) { if (ev.target.closest("a, button")) cerrarMenuNav(); });
    document.addEventListener("click", function (ev) { if (!ev.target.closest(".p-nav")) cerrarMenuNav(); });
  }
  $("#a-tabs").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-tab]");
    if (b) pintarTab(b.dataset.tab);
  });

  async function refrescarBadgePlanes() {
    var badge = document.getElementById("a-badge-planes");
    if (!badge) return;
    var r = await TW.sb.rpc("admin_solicitudes_planes");
    var n = (r.data || []).filter(function (x) { return x.estado === "pendiente"; }).length;
    badge.textContent = n;
    badge.hidden = n === 0;
  }

  function pintarTab(tab) {
    tabActual = tab;
    document.querySelectorAll("#a-tabs button").forEach(function (b) {
      b.classList.toggle("activa", b.dataset.tab === tab);
    });
    var cont = $("#a-contenido");
    if (tab === "resumen") return vistaResumen(cont);
    if (tab === "portada") return vistaPortada(cont);
    if (tab === "sitios") return vistaSitios(cont);
    if (tab === "suscripciones") return vistaSuscripciones(cont);
    if (tab === "planes") return vistaPlanes(cont);
    if (tab === "afiliados") return vistaAfiliadosAdmin(cont);
  }


  // ============================================================ afiliados del SaaS
  function aAfPrecio(n) { return Number(n) > 0 ? TW.precio(n) : "$ 0"; }
  function aAfFecha(f) {
    try { return new Date(f).toLocaleDateString("es", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch (e) { return ""; }
  }
  async function vistaAfiliadosAdmin(cont) {
    cont.innerHTML = "<h2>Afiliados de la plataforma</h2><p class='bajada'>El programa que vende planes de Emprendika: comisión del primer pago y de cada renovación mientras el cliente siga pagando. Acá aprobás afiliados, ves cuánto generó cada uno y liquidás el ciclo.</p><div id='aa-cuerpo'><p class='p-vacio'>Cargando…</p></div>";
    var cuerpo = cont.querySelector("#aa-cuerpo");
    var rP = await TW.sb.from("programas_afiliados").select("*").eq("scope", "plataforma").maybeSingle();
    var prog = rP.data;
    if (!prog) { cuerpo.innerHTML = "<p class='p-error'>No existe el programa de la plataforma en la base.</p>"; return; }
    var rAf = await TW.sb.from("afiliados").select("*").eq("programa_id", prog.id).order("creado", { ascending: true });
    var afiliados = rAf.data || [];
    var pendientes = afiliados.filter(function (a) { return a.estado === "pendiente"; });
    var rM = await TW.sb.rpc("metricas_afiliados", { p_programa: prog.id });
    var mets = rM.data || [];
    var rC = await TW.sb.from("comisiones").select("*, afiliados:afiliado_id(nombre)").eq("programa_id", prog.id).order("creado", { ascending: false }).limit(30);
    var coms = rC.data || [];
    var rL = await TW.sb.from("liquidaciones").select("*, afiliados:afiliado_id(nombre)").eq("programa_id", prog.id).order("creado", { ascending: false }).limit(20);
    var liqs = rL.data || [];
    var rRef = await TW.sb.from("perfiles").select("nombre, email, creado, referido_afiliado_id").not("referido_afiliado_id", "is", null).order("creado", { ascending: false }).limit(40);
    var referidos = rRef.data || [];
    var nomAf = function (id) { var a = afiliados.find(function (x) { return x.id === id; }); return a ? a.nombre : "Afiliado"; };
    var chip = function (e) {
      var col = e === "confirmada" || e === "pagada" || e === "aprobado" ? "#1d9e57" : (e === "anulada" || e === "rechazado" ? "#d23b3b" : "#d99a00");
      return "<span style='display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:600;color:#fff;background:" + col + "'>" + e + "</span>";
    };
    var html = "<div class='a-bloque'><h3>Configuración del programa</h3>" +
      "<form id='aa-form' class='a-campos'><div class='a-grid'>" +
      "<label>Comisión primer pago (%)<input type='number' id='aa-com' min='0' max='90' step='0.5' value='" + prog.comision_pct + "'></label>" +
      "<label>Comisión renovaciones (%)<input type='number' id='aa-comr' min='0' max='90' step='0.5' value='" + (prog.comision_recurrente_pct != null ? prog.comision_recurrente_pct : "") + "' placeholder='Igual a la primera'></label>" +
      "<label>Descuento al comprador (%)<input type='number' id='aa-dto' min='0' max='90' step='0.5' value='" + prog.descuento_pct + "'></label>" +
      "<label>Mínimo para liquidar ($)<input type='number' id='aa-min' min='0' step='500' value='" + prog.minimo_liquidacion + "'></label>" +
      "</div>" +
      "<label class='a-check'><input type='checkbox' id='aa-apr' " + (prog.requiere_aprobacion ? "checked" : "") + "> Los afiliados deben ser aprobados antes de vender</label>" +
      "<label class='a-check'><input type='checkbox' id='aa-act' " + (prog.activo ? "checked" : "") + "> Programa activo</label>" +
      "<label class='a-check'><input type='checkbox' id='aa-pub' " + (prog.publicitado !== false ? "checked" : "") + "> Publicitar el programa (sección en la portada y postulaciones abiertas). Sin publicidad, los afiliados actuales siguen vendiendo.</label>" +
      "<div><button type='submit' class='btn btn-primario'>Guardar</button> <span class='bajada' id='aa-estado'></span></div></form></div>";
    if (pendientes.length) {
      html += "<div class='a-bloque'><h3>Postulaciones en espera (" + pendientes.length + ")</h3>" + pendientes.map(function (a) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc(a.nombre) + "</span><div class='detalle'>" + (a.whatsapp ? "WhatsApp " + esc(a.whatsapp) + " · " : "") + aAfFecha(a.creado) + (a.mensaje ? " · «" + esc(a.mensaje) + "»" : "") + "</div></div>" +
          "<button type='button' class='btn btn-primario' data-aa-aprobar='" + a.id + "'>Aprobar</button><button type='button' class='btn btn-fantasma' data-aa-rechazar='" + a.id + "'>Rechazar</button></div>";
      }).join("") + "</div>";
    }
    var totPagar = mets.reduce(function (s, m) { return s + Number(m.a_pagar || 0); }, 0);
    var totIng = mets.reduce(function (s, m) { return s + Number(m.ingresos || 0); }, 0);
    var totCom = mets.reduce(function (s, m) { return s + Number(m.comisiones || 0); }, 0);
    html += "<div class='a-bloque'><h3>Afiliados, métricas y liquidación del ciclo</h3>" +
      "<p class='bajada'>Ingresos generados por afiliados: <strong>" + (aAfPrecio(totIng) || "$ 0") + "</strong> · Comisiones generadas: <strong>" + (aAfPrecio(totCom) || "$ 0") + "</strong> · A pagar en este ciclo: <strong>" + (aAfPrecio(totPagar) || "$ 0") + "</strong></p>" +
      (mets.length ? "<div class='a-tabla-wrap'><table class='a-tabla'><thead><tr><th>Afiliado</th><th>Clicks</th><th>Ventas</th><th>Conversión</th><th>Ingresos</th><th>Comisiones</th><th>A pagar</th><th></th></tr></thead><tbody>" +
        mets.map(function (m) {
          var conv = Number(m.clicks) > 0 ? (Number(m.ventas) / Number(m.clicks) * 100).toFixed(1).replace(".", ",") + " %" : "—";
          var bajoMin = Number(m.a_pagar) > 0 && Number(m.a_pagar) < Number(prog.minimo_liquidacion);
          return "<tr><td><strong>" + esc(m.nombre) + "</strong><div class='detalle'>?ref=" + esc(m.codigo) + "</div></td><td>" + m.clicks + "</td><td>" + m.ventas + "</td><td>" + conv + "</td><td>" + (aAfPrecio(m.ingresos) || "$ 0") + "</td><td>" + (aAfPrecio(m.comisiones) || "$ 0") + "</td><td><strong>" + (aAfPrecio(m.a_pagar) || "$ 0") + "</strong>" + (bajoMin ? "<div class='detalle'>bajo el mínimo</div>" : "") + "</td>" +
            "<td>" + (Number(m.a_pagar) > 0 ? "<button type='button' class='btn btn-primario' data-aa-liquidar='" + m.afiliado_id + "' data-aa-monto='" + m.a_pagar + "'>Marcar pagado</button>" : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>" : "<p class='p-vacio'>Todavía no hay afiliados aprobados.</p>") + "</div>";
    if (referidos.length) {
      html += "<div class='a-bloque'><h3>Clientes referidos (" + referidos.length + ")</h3>" + referidos.map(function (pf) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc(pf.nombre || pf.email || "Cliente") + "</span><div class='detalle'>Llegó por " + esc(nomAf(pf.referido_afiliado_id)) + " · registrado el " + aAfFecha(pf.creado) + "</div></div></div>";
      }).join("") + "</div>";
    }
    if (coms.length) {
      html += "<div class='a-bloque'><h3>Movimientos</h3>" + coms.map(function (c) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc(c.descripcion || "Plan") + "</span><div class='detalle'>" + aAfFecha(c.creado) + " · " + esc((c.afiliados && c.afiliados.nombre) || "") + " · pago de " + (aAfPrecio(c.monto_base) || "$ 0") + " · " + c.pct + "%</div></div><strong>" + (aAfPrecio(c.monto_comision) || "$ 0") + "</strong> " + chip(c.estado) + "</div>";
      }).join("") + "</div>";
    }
    if (liqs.length) {
      html += "<div class='a-bloque'><h3>Liquidaciones hechas</h3>" + liqs.map(function (l) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc((l.afiliados && l.afiliados.nombre) || nomAf(l.afiliado_id)) + " — " + (aAfPrecio(l.monto) || "$ 0") + "</span><div class='detalle'>" + aAfFecha(l.creado) + (l.medio ? " · " + esc(l.medio) : "") + (l.nota ? " · " + esc(l.nota) : "") + "</div></div></div>";
      }).join("") + "</div>";
    }
    cuerpo.innerHTML = html;
    var f = cuerpo.querySelector("#aa-form");
    f.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var datos = {
        comision_pct: Number(cuerpo.querySelector("#aa-com").value) || 0,
        comision_recurrente_pct: cuerpo.querySelector("#aa-comr").value === "" ? null : Number(cuerpo.querySelector("#aa-comr").value),
        descuento_pct: Number(cuerpo.querySelector("#aa-dto").value) || 0,
        minimo_liquidacion: Number(cuerpo.querySelector("#aa-min").value) || 0,
        requiere_aprobacion: cuerpo.querySelector("#aa-apr").checked,
        activo: cuerpo.querySelector("#aa-act").checked,
        publicitado: cuerpo.querySelector("#aa-pub").checked
      };
      var r = await TW.sb.from("programas_afiliados").update(datos).eq("id", prog.id);
      cuerpo.querySelector("#aa-estado").textContent = r.error ? "Error: " + r.error.message : "Guardado ✓";
    });
    cuerpo.querySelectorAll("[data-aa-aprobar]").forEach(function (b) {
      b.addEventListener("click", async function () { await TW.sb.from("afiliados").update({ estado: "aprobado" }).eq("id", b.dataset.aaAprobar); vistaAfiliadosAdmin(cont); });
    });
    cuerpo.querySelectorAll("[data-aa-rechazar]").forEach(function (b) {
      b.addEventListener("click", async function () { await TW.sb.from("afiliados").update({ estado: "rechazado" }).eq("id", b.dataset.aaRechazar); vistaAfiliadosAdmin(cont); });
    });
    cuerpo.querySelectorAll("[data-aa-liquidar]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!(await TW.confirmar({ titulo: "Marcar pagado", texto: "Vas a liquidar " + (aAfPrecio(Number(b.dataset.aaMonto)) || "$ 0") + " a este afiliado. Se entiende que ya le pagaste por fuera.", botonOk: "Ya le pagué" }))) return;
        var r = await TW.sb.rpc("liquidar_afiliado", { p_afiliado: b.dataset.aaLiquidar, p_medio: "", p_nota: "" });
        if (r.data && r.data.ok) vistaAfiliadosAdmin(cont);
        else TW.confirmar({ titulo: "No se pudo liquidar", texto: (r.data && r.data.error) || "Error", botonOk: "Entendido" });
      });
    });
  }

  // ============================================================ resumen
  async function vistaResumen(cont) {
    cont.innerHTML = "<h2>Resumen</h2><p class='bajada'>La plataforma de un vistazo.</p><div id='a-alerta-sol'></div><div class='a-stats' id='a-stats'><p class='p-vacio'>Cargando…</p></div><div id='a-plataforma'></div><div id='a-marca'></div>";
    var r = await TW.sb.rpc("admin_estadisticas");
    if (r.error || !r.data) { $("#a-stats").innerHTML = "<p class='p-error'>No se pudieron cargar las estadísticas.</p>"; return; }
    var d = r.data;
    var rPlanes = await TW.sb.from("sitios").select("plan");
    var cntPlan = {};
    (rPlanes.data || []).forEach(function (x) { cntPlan[x.plan] = (cntPlan[x.plan] || 0) + 1; });
    var stats = [
      ["Usuarios", d.usuarios], ["Sitios", d.sitios], ["Sitios Premium", d.sitios_premium], ["Sitios Pro", cntPlan.pro || 0], ["Sitios Básico", cntPlan.basico || 0],
      ["Productos", d.productos], ["Cursos", d.cursos], ["Artículos", d.articulos],
      ["Documentos", d.documentos], ["Suscripciones activas", d.suscripciones_activas],
      ["Suscripciones pendientes", d.suscripciones_pendientes], ["Publicaciones", d.publicaciones]
    ];
    Object.keys(cntPlan).forEach(function (k) { if (["basico", "premium", "pro"].indexOf(k) < 0) stats.push(["Sitios plan " + k, cntPlan[k]]); });

    $("#a-stats").innerHTML = stats.map(function (s) {
      return "<div class='a-stat" + (s[0] === "Sitios Premium" ? " a-stat-dorada" : "") + "'><span class='a-stat-ico'>" + aIco(s[0]) + "</span><p class='a-stat-num'>" + s[1] + "</p><p class='a-stat-nombre'>" + s[0] + "</p></div>";
    }).join("");
    cargarMarca();
    pintarStatsPlataforma();
    pintarAlertaSolicitudes();
  }
  async function pintarAlertaSolicitudes() {
    var zona = document.getElementById("a-alerta-sol");
    if (!zona) return;
    var r = await TW.sb.rpc("admin_solicitudes_planes");
    var n = (r.data || []).filter(function (x) { return x.estado === "pendiente"; }).length;
    if (!n) { zona.innerHTML = ""; return; }
    zona.innerHTML = "<div class='a-alerta-sol'><div class='crece'><strong>Tenés " + n + " solicitud" + (n === 1 ? "" : "es") + " de plan esperando revisión</strong>" +
      "<span>Un cliente ya pagó y subió su comprobante: aprobala para habilitarle el sitio.</span></div>" +
      "<button class='btn btn-primario' id='a-alerta-ir' type='button'>Revisar ahora</button></div>";
    document.getElementById("a-alerta-ir").addEventListener("click", function () { pintarTab("planes"); });
  }

  // Estadisticas generales del SaaS (ultimos 30 dias): visitas de
  // todos los sitios, ventas e ingresos, altas y rankings.
  async function pintarStatsPlataforma() {
    var caja = $("#a-plataforma");
    if (!caja) return;
    var r = await TW.sb.rpc("estadisticas_plataforma", { p_dias: 30 });
    if (r.error || !r.data) { caja.innerHTML = ""; return; }
    var d = r.data;
    var planes = d.planes || {};
    function grafico(serie) {
      if (!serie || !serie.length) return "";
      var max = 1;
      serie.forEach(function (x) { if (x.visitas > max) max = x.visitas; });
      var W = 640, H = 150, BASE = 122, bw = W / serie.length, paso = Math.max(1, Math.ceil(serie.length / 8));
      return "<svg viewBox='0 0 " + W + " " + H + "' class='g-svg' role='img' aria-label='Visitas por día'>" + serie.map(function (x, i) {
        var alto = Math.max(x.visitas > 0 ? 3 : 0, Math.round((x.visitas / max) * 94));
        var px = Math.round(i * bw + bw * 0.18), ancho = Math.max(2, Math.round(bw * 0.64));
        var f = String(x.dia).slice(8, 10) + "/" + String(x.dia).slice(5, 7);
        return "<rect x='" + px + "' y='" + (BASE - alto) + "' width='" + ancho + "' height='" + alto + "' rx='2' class='g-barra'><title>" + f + ": " + x.visitas + " visitas</title></rect>" +
          (i % paso === 0 ? "<text x='" + (px + ancho / 2) + "' y='" + (BASE + 15) + "' class='g-eje' text-anchor='middle'>" + f + "</text>" : "");
      }).join("") + "</svg>";
    }
    caja.innerHTML = "<h3 style='margin-top:26px'>Movimiento de la plataforma · últimos 30 días</h3>" +
      "<div class='a-stats'>" +
      [["Visitas totales", d.visitas_total], ["Visitas a la landing de Emprendika", d.visitas_landing || 0], ["Ventas", d.ventas_cantidad], ["Ventas de las tiendas (estimado)", TW.precio(d.ingresos) || "$ 0"], ["Ingresos del SaaS (estimado)", TW.precio(d.ingresos_saas || 0) || "$ 0"],
       ["Sitios nuevos", d.sitios_nuevos], ["Usuarios nuevos", d.usuarios_nuevos],
       ["Planes: Básico " + (planes.basico || 0) + " · Premium " + (planes.premium || 0) + " · Pro " + (planes.pro || 0), ""]]
      .map(function (s) {
        return s[1] === "" ? "<div class='a-stat'><span class='a-stat-ico'>" + aIco(s[0]) + "</span><p class='a-stat-det'>" + s[0] + "</p></div>"
          : "<div class='a-stat'><span class='a-stat-ico'>" + aIco(s[0]) + "</span><p class='a-stat-num'>" + s[1] + "</p><p class='a-stat-nombre'>" + s[0] + "</p></div>";
      }).join("") + "</div>" +
      "<div class='a-grupo'><h3>Visitas por día (todos los sitios)</h3>" + grafico(d.serie) + "</div>" +
      "<h3 style='margin-top:22px'>Sitios con más visitas</h3>" +
      ((d.top_sitios_visitas || []).length ? d.top_sitios_visitas.map(function (t) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc(t.nombre) + "</span><div class='detalle'>/" + esc(t.slug) + "</div></div><span class='titulo'>" + t.visitas + "</span></div>";
      }).join("") : "<p class='p-vacio'>Todavía no hay visitas registradas.</p>") +
      "<h3 style='margin-top:22px'>Sitios que más venden</h3>" +
      ((d.top_sitios_ventas || []).length ? d.top_sitios_ventas.map(function (t) {
        return "<div class='a-fila'><div class='crece'><span class='titulo'>" + esc(t.nombre) + "</span><div class='detalle'>/" + esc(t.slug) + "</div></div><span class='titulo'>" + t.ventas + " · " + esc(TW.precio(t.ingresos) || "$ 0") + "</span></div>";
      }).join("") : "<p class='p-vacio'>Todavía no hay ventas en el período.</p>");
  }

  // ============================================================ marca de la plataforma
  async function cargarMarca() {
    var caja = $("#a-marca");
    if (!caja) return;
    var r = await TW.sb.from("config_plataforma").select("clave, valor").in("clave", ["marca_nombre", "marca_logo_url"]);
    var datos = {};
    (r.data || []).forEach(function (x) { datos[x.clave] = x.valor; });
    var nombre = datos.marca_nombre || "";
    var logo = datos.marca_logo_url || "";
    caja.innerHTML = "<div class='a-portada'>" +
      "<h3>Marca de la plataforma</h3>" +
      "<p class='bajada'>El nombre y el logo que se ven en la página principal, el panel y la administración. El logo se ajusta solo al alto de la barra y también queda como icono de la pestaña; si no cargás logo, se usa el signo de siempre.</p>" +
      (logo ? "<img class='a-marca-img' src='" + esc(logo) + "' alt='Logo actual'>" : "") +
      "<div class='a-portada-form'>" +
      "<input type='text' id='a-marca-nombre' class='a-url' placeholder='Nombre de la plataforma' value='" + esc(nombre) + "'>" +
      "<input type='url' id='a-marca-logo' class='a-url' placeholder='https://…' value='" + esc(logo) + "' hidden>" +
      "<label class='btn btn-fantasma'>Subir logo<input type='file' id='a-marca-file' accept='image/*' hidden></label>" +
      "<button class='c-url-toggle' data-url-toggle='a-marca-logo' type='button'>o pegar una URL</button>" +
      "<button class='btn btn-primario' id='a-marca-guardar' type='button'>Guardar marca</button>" +
      ((nombre || logo) ? "<button class='btn btn-fantasma' id='a-marca-quitar' type='button'>Usar la original</button>" : "") +
      "</div></div>";
    $("#a-marca-file").addEventListener("change", async function (ev) {
      var f = ev.target.files[0];
      if (!f) return;
      try {
        aviso(true, "Subiendo logo…");
        var datos2 = await subirCloudinary(f, false, { max: 512 });
        $("#a-marca-logo").value = datos2.secure_url;
        aviso(true, "Logo subido. Tocá «Guardar marca» para aplicarlo.");
      } catch (e) { aviso(false, "No se pudo subir: " + e.message); }
    });
    $("#a-marca-guardar").addEventListener("click", async function () {
      var n = $("#a-marca-nombre").value.trim();
      var l = $("#a-marca-logo").value.trim();
      var r1 = await TW.sb.from("config_plataforma").upsert({ clave: "marca_nombre", valor: n }, { onConflict: "clave" });
      var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "marca_logo_url", valor: l }, { onConflict: "clave" });
      if (r1.error || r2.error) aviso(false, "No se pudo guardar: " + (r1.error || r2.error).message);
      else { aviso(true, "Marca guardada. Se ve al recargar las páginas."); cargarMarca(); TW.aplicarMarca(); }
    });
    var quitar = $("#a-marca-quitar");
    if (quitar) quitar.addEventListener("click", async function () {
      await TW.sb.from("config_plataforma").upsert({ clave: "marca_nombre", valor: "" }, { onConflict: "clave" });
      var r3 = await TW.sb.from("config_plataforma").upsert({ clave: "marca_logo_url", valor: "" }, { onConflict: "clave" });
      if (r3.error) aviso(false, "No se pudo guardar: " + r3.error.message);
      else { aviso(true, "Listo: vuelve la marca original."); cargarMarca(); }
    });
  }

  // SEO de la portada: lo que leen Google y las vistas previas de
  // WhatsApp/Facebook al compartir la pagina principal. El
  // middleware lo inyecta en el HTML; el navegador lo aplica tambien.
  async function cargarSeoLanding() {
    var caja = $("#a-seo");
    if (!caja) return;
    var r = await TW.sb.from("config_plataforma").select("valor").eq("clave", "seo_landing").maybeSingle();
    var seo = {};
    try { seo = JSON.parse((r.data && r.data.valor) || "{}") || {}; } catch (e) { seo = {}; }
    var OG_DEF = "https://emprendika.vercel.app/emprendika-og.jpg";
    caja.innerHTML = "<div class='a-portada'>" +
      "<h3>SEO de la página principal</h3>" +
      "<p class='bajada'>El título y la descripción que muestran Google y las vistas previas cuando alguien comparte la portada. La imagen ideal mide 1200 × 630 y pesa menos de 300 KB. Los cambios se ven en las vistas previas en unos minutos.</p>" +
      (seo.imagen_url || OG_DEF ? "<img class='a-marca-img' style='max-width:300px' src='" + esc(seo.imagen_url || OG_DEF) + "' alt='Imagen social actual'>" : "") +
      "<div class='a-portada-form'>" +
      "<input type='text' id='a-seo-titulo' class='a-url' maxlength='70' placeholder='Título (ej.: Emprendika: tu proyecto, en tu propio sitio)' value='" + esc(seo.titulo || "") + "'>" +
      "<textarea id='a-seo-desc' class='a-url' rows='3' maxlength='200' placeholder='Descripción breve de la plataforma (hasta 200 caracteres)'>" + esc(seo.descripcion || "") + "</textarea>" +
      "<input type='url' id='a-seo-img' class='a-url' placeholder='https://…' value='" + esc(seo.imagen_url || "") + "' hidden>" +
      "<label class='btn btn-fantasma'>Subir imagen<input type='file' id='a-seo-file' accept='image/*' hidden></label>" +
      "<button class='c-url-toggle' data-url-toggle='a-seo-img' type='button'>o pegar una URL</button>" +
      "<button class='btn btn-primario' id='a-seo-guardar' type='button'>Guardar SEO</button>" +
      "<button class='btn btn-fantasma' id='a-seo-quitar' type='button'>Usar los de fábrica</button>" +
      "</div></div>";
    $("#a-seo-file").addEventListener("change", async function (ev) {
      var f = ev.target.files[0];
      if (!f) return;
      try {
        aviso(true, "Subiendo imagen…");
        var d = await subirCloudinary(f, false, { max: 1200 });
        $("#a-seo-img").value = d.secure_url;
        aviso(true, "Imagen subida. Tocá «Guardar SEO» para aplicarla.");
      } catch (e) { aviso(false, "No se pudo subir: " + e.message); }
    });
    $("#a-seo-guardar").addEventListener("click", async function () {
      var datos = {
        titulo: $("#a-seo-titulo").value.trim(),
        descripcion: $("#a-seo-desc").value.trim(),
        imagen_url: $("#a-seo-img").value.trim()
      };
      var rr = await TW.sb.from("config_plataforma").upsert({ clave: "seo_landing", valor: JSON.stringify(datos) }, { onConflict: "clave" });
      if (rr.error) aviso(false, "No se pudo guardar: " + rr.error.message);
      else { aviso(true, "SEO guardado. Las vistas previas se actualizan en unos minutos."); cargarSeoLanding(); }
    });
    $("#a-seo-quitar").addEventListener("click", async function () {
      var rr = await TW.sb.from("config_plataforma").upsert({ clave: "seo_landing", valor: "" }, { onConflict: "clave" });
      if (rr.error) aviso(false, "No se pudo guardar: " + rr.error.message);
      else { aviso(true, "Listo: vuelven el título, la descripción y la imagen de fábrica."); cargarSeoLanding(); }
    });
  }

  // ============================================================ pestaña Portada: todo el index editable
  function vistaPortada(cont) {
    cont.innerHTML = "<h2>Página principal</h2><p class='bajada'>Todo lo que se ve en la portada de la plataforma, editable desde acá: imagen, textos de cada módulo, testimonios, el orden de las secciones y el SEO.</p><div id='a-portada'></div><div id='a-seo'></div><div id='a-contenido-form'></div><div id='a-testis'></div><div id='a-orden'></div>";
    cargarPortada();
    cargarSeoLanding();
    cargarContenido();
    cargarTestis();
    cargarOrden();
  }

  var DEF_CONTENIDO = {
    hero: { titulo: "Tu proyecto, en tu propio", acento: "sitio", bajada: "Tu tienda, tus cursos, tus servicios y tu blog en un solo lugar, sin saber programar.", boton: "Crear mi sitio", link_novedades: "Ver sitios y novedades", link_ejemplo: "Ejemplo real: una tienda de ropa" },
    vidrio: { nombre: "Tienda Aurora", link: "emprendika.vercel.app/aurora", titulo: "Ofertas de la semana", linea: "Pedidos por WhatsApp · envíos en el día", filas: [["Combo desayuno artesanal", "$ 12.500 ARS"], ["Velas aromáticas de soja", "$ 6.900 ARS"], ["Curso de panadería en video", "Premium"]] },
    ejemplos_titulo: "Sitios de ejemplo, hechos con la plataforma",
    para_quien: { titulo: "Un sitio para cada proyecto", bajada: "La misma plataforma, tres formas de usarla. El aspecto premium y el panel simple son los mismos para todos.", tarjetas: [
      { t: "Tiendas y emprendimientos", x: "Tu catálogo con precios y fotos, promociones de la semana y contacto directo por WhatsApp para recibir pedidos." },
      { t: "Maestros y cursos", x: "Cursos en video con acceso por suscripción, documentos protegidos y un feed propio para tu comunidad." },
      { t: "Servicios y profesionales", x: "Tus servicios con precio, tu presentación y tus artículos, reunidos en un solo enlace para compartir." }] },
    herramientas: { titulo: "Todo lo que tu sitio incluye", bajada: "Cada módulo se enciende o se apaga desde tu panel. Empezás con lo que tenés y sumás cuando crece.", modulos: [
      { t: "Productos y servicios", x: "Físicos, digitales o sesiones: precio, foto y tu propio link de cobro." },
      { t: "Cursos y talleres", x: "Lecciones en video y audio con acceso solo para tus alumnos suscriptos." },
      { t: "Repositorio de documentos", x: "Tus PDFs y textos, gratis o pagos, entregados de forma segura." },
      { t: "Artículos y blog", x: "Escribí y publicá sin depender del algoritmo de una red social." },
      { t: "Promociones", x: "Avisos y ofertas de tu sitio, en el orden que vos elijas." },
      { t: "Feed de novedades", x: "Actualizaciones públicas para tus seguidores y privadas para cada curso." },
      { t: "Quién soy", x: "Tu presentación, tu foto y tus canales de contacto directos." },
      { t: "Vidriera de destacados", x: "Lo que quieras empujar primero, en una vista propia." }] },
    como: { titulo: "En marcha en tres pasos", pasos: [
      { t: "Registrate", x: "Creás tu cuenta y elegís la dirección de tu sitio. Sin instalar nada." },
      { t: "Cargá tu contenido", x: "Productos, cursos, servicios, artículos y documentos, desde un panel simple." },
      { t: "Compartí tu enlace", x: "Tus clientes y alumnos entran, compran, se suscriben y vuelven cuando quieran." }] },
    novedades: { titulo: "Novedades de la plataforma", bajada: "Lo último que publicaron los sitios de la plataforma." },
    testimonios_bajada: "Capturas y fotos de quienes ya venden con su propio sitio.",
    planes: { titulo: "Planes",
      gratis: { nombre: "Gratis", precio: "$ 0", items: ["Tu sitio con todos los módulos", "Productos, servicios y blog", "Cursos con lecciones públicas", "Documentos gratuitos", "Feed público de novedades"], boton: "Empezar gratis" },
      premium: { nombre: "Premium", precio: "$ 16.000 / mes", items: ["Todo lo del plan gratis", "Video y audio protegidos: acceso solo con suscripción activa", "Enlaces de acceso que vencen en minutos, no para siempre", "Documentos pagos con entrega segura", "Feed privado para cada curso"], boton: "Crear mi sitio" } },
    cierre: { titulo: "Tu sitio te está esperando", boton: "Crear mi sitio gratis" },
    pie: { linea: "Una plataforma de Aeonika para negocios, maestros y profesionales.", creditos: "© 2026 Emprendika — Todos los derechos reservados." }
  };

  async function cargarContenido() {
    var caja = $("#a-contenido-form");
    if (!caja) return;
    var r = await TW.sb.from("config_plataforma").select("valor").eq("clave", "contenido").maybeSingle();
    var guardado = {};
    try { guardado = JSON.parse((r.data && r.data.valor) || "{}"); } catch (e) { guardado = {}; }
    function val(ruta) {
      var partes = ruta.split("."), nodos = [guardado, DEF_CONTENIDO], salida = "";
      for (var n = 0; n < 2; n++) {
        var nodo = nodos[n], ok = true;
        for (var i = 0; i < partes.length; i++) {
          if (nodo && typeof nodo === "object" && partes[i] in nodo) nodo = nodo[partes[i]];
          else { ok = false; break; }
        }
        if (ok && typeof nodo === "string") { salida = nodo; break; }
        if (ok && Array.isArray(nodo)) { salida = nodo.join("\n"); break; }
      }
      return salida;
    }
    function campo(ruta, etiqueta, area) {
      var v = esc(val(ruta));
      return "<label>" + etiqueta + (area
        ? "<textarea data-c='" + ruta + "' rows='3'>" + v + "</textarea>"
        : "<input type='text' data-c='" + ruta + "' value='" + v + "'>") + "</label>";
    }
    function grupo(titulo, abierto, campos) {
      return "<details class='a-grupo'" + (abierto ? " open" : "") + "><summary>" + titulo + "</summary><div class='a-campos'>" + campos + "</div></details>";
    }
    function tarjetas(rutaBase, cantidad, etiqueta) {
      var h = "";
      for (var i = 0; i < cantidad; i++) {
        h += campo(rutaBase + "." + i + ".t", etiqueta + " " + (i + 1) + " · título") +
             campo(rutaBase + "." + i + ".x", etiqueta + " " + (i + 1) + " · texto", true);
      }
      return h;
    }
    caja.innerHTML = "<div class='a-portada'><h3>Textos de la página principal</h3>" +
      "<p class='bajada'>Cada módulo de la portada, con sus textos. Lo que guardes acá reemplaza al texto de fábrica de esa parte.</p>" +
      grupo("Presentación (hero)", true,
        campo("hero.titulo", "Titular") + campo("hero.acento", "Palabra destacada del titular") +
        campo("hero.bajada", "Bajada", true) + campo("hero.boton", "Botón principal") +
        campo("hero.link_novedades", "Enlace «novedades»") + campo("hero.link_ejemplo", "Enlace del ejemplo")) +
      grupo("Tarjeta de ejemplo del hero", false,
        campo("vidrio.nombre", "Nombre del sitio de ejemplo") + campo("vidrio.link", "Dirección que se muestra") +
        campo("vidrio.titulo", "Título de la tarjeta") + campo("vidrio.linea", "Línea bajo el título") +
        campo("vidrio.filas.0.0", "Fila 1 · producto") + campo("vidrio.filas.0.1", "Fila 1 · precio") +
        campo("vidrio.filas.1.0", "Fila 2 · producto") + campo("vidrio.filas.1.1", "Fila 2 · precio") +
        campo("vidrio.filas.2.0", "Fila 3 · producto") + campo("vidrio.filas.2.1", "Fila 3 · precio (escribí Premium para la placa dorada)") +
        campo("vidrio.pie", "Pie de la tarjeta")) +
      grupo("Ejemplos y «Para quién»", false,
        campo("ejemplos_titulo", "Título de la barra de ejemplos") +
        campo("para_quien.titulo", "Título de la sección") + campo("para_quien.bajada", "Bajada", true) +
        tarjetas("para_quien.tarjetas", 3, "Público")) +
      grupo("Herramientas", false,
        campo("herramientas.titulo", "Título de la sección") + campo("herramientas.bajada", "Bajada", true) +
        tarjetas("herramientas.modulos", 8, "Módulo")) +
      grupo("Cómo funciona", false,
        campo("como.titulo", "Título de la sección") + tarjetas("como.pasos", 3, "Paso")) +
      grupo("Novedades y testimonios", false,
        campo("novedades.titulo", "Novedades · título") + campo("novedades.bajada", "Novedades · bajada", true) +
        campo("testimonios_bajada", "Testimonios · bajada", true)) +
      grupo("Planes", false,
        campo("planes.titulo", "Título de la sección") +
        campo("planes.basico.nombre", "Plan Básico · nombre") +
        campo("planes.basico.items", "Plan Básico · beneficios (uno por línea)", true) + campo("planes.basico.boton", "Plan Básico · botón") +
        campo("planes.premium.nombre", "Plan Premium · nombre") +
        campo("planes.premium.items", "Plan Premium · beneficios (uno por línea)", true) + campo("planes.premium.boton", "Plan Premium · botón") +
        campo("planes.pro.nombre", "Plan Pro · nombre") +
        campo("planes.pro.items", "Plan Pro · beneficios (uno por línea)", true) + campo("planes.pro.boton", "Plan Pro · botón")) +
      grupo("Cierre y pie de página", false,
        campo("cierre.titulo", "Cierre · título") + campo("cierre.boton", "Cierre · botón") +
        campo("pie.linea", "Pie · línea principal") + campo("pie.creditos", "Pie · línea secundaria")) +
      "<div class='a-portada-form' style='margin-top:16px'><button class='btn btn-primario' id='a-contenido-guardar' type='button'>Guardar textos</button></div></div>";
    $("#a-contenido-guardar").addEventListener("click", async function () {
      var C = {};
      caja.querySelectorAll("[data-c]").forEach(function (inp) {
        var partes = inp.getAttribute("data-c").split(".");
        var nodo = C;
        for (var i = 0; i < partes.length - 1; i++) {
          var k = partes[i];
          if (nodo[k] === undefined) nodo[k] = /^\d+$/.test(partes[i + 1]) ? [] : {};
          nodo = nodo[k];
        }
        var ultimo = partes[partes.length - 1];
        nodo[ultimo] = (ultimo === "items")
          ? inp.value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean)
          : inp.value.trim();
      });
      var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "contenido", valor: JSON.stringify(C) }, { onConflict: "clave" });
      if (r2.error) aviso(false, "No se pudo guardar: " + r2.error.message);
      else aviso(true, "Textos guardados. Se ven al recargar la página principal.");
    });
  }

  // ============================================================ portada de la plataforma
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
      body: JSON.stringify({ privado: !!privado, resource_type: tipoRes })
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
    return datos;
  }

  async function cargarPortada() {
    var caja = $("#a-portada");
    if (!caja) return;
    var r = await TW.sb.from("config_plataforma").select("valor").eq("clave", "portada_url").maybeSingle();
    var actual = (r.data && r.data.valor) || "";
    caja.innerHTML = "<div class='a-portada'>" +
      "<h3>Portada de la página principal</h3>" +
      "<p class='bajada'>La imagen grande que se ve al entrar a la página principal. Pegá la dirección de una imagen o subí una nueva.</p>" +
      (actual ? "<img class='a-portada-img' src='" + esc(actual) + "' alt='Portada actual'>" : "") +
      "<div class='a-portada-form'>" +
      "<input type='url' id='a-portada-url' class='a-url' placeholder='https://…' value='" + esc(actual) + "' hidden>" +
      "<label class='btn btn-fantasma'>Subir imagen<input type='file' id='a-portada-file' accept='image/*' hidden></label>" +
      "<button class='c-url-toggle' data-url-toggle='a-portada-url' type='button'>o pegar una URL</button>" +
      "<button class='btn btn-primario' id='a-portada-guardar' type='button'>Guardar portada</button>" +
      (actual ? "<button class='btn btn-fantasma' id='a-portada-quitar' type='button'>Usar la original</button>" : "") +
      "</div></div>";
    $("#a-portada-file").addEventListener("change", async function (ev) {
      var f = ev.target.files[0];
      if (!f) return;
      try {
        aviso(true, "Subiendo imagen…");
        var datos = await subirCloudinary(f, false, { max: 1920 });
        $("#a-portada-url").value = datos.secure_url;
        aviso(true, "Imagen subida. Tocá «Guardar portada» para aplicarla.");
      } catch (e) { aviso(false, "No se pudo subir: " + e.message); }
    });
    $("#a-portada-guardar").addEventListener("click", async function () {
      var url = $("#a-portada-url").value.trim();
      var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "portada_url", valor: url }, { onConflict: "clave" });
      if (r2.error) aviso(false, "No se pudo guardar: " + r2.error.message);
      else { aviso(true, "Portada guardada. Se ve al recargar la página principal."); cargarPortada(); }
    });
    var quitar = $("#a-portada-quitar");
    if (quitar) quitar.addEventListener("click", async function () {
      var r3 = await TW.sb.from("config_plataforma").upsert({ clave: "portada_url", valor: "" }, { onConflict: "clave" });
      if (r3.error) aviso(false, "No se pudo guardar: " + r3.error.message);
      else { aviso(true, "Listo: vuelve la portada original."); cargarPortada(); }
    });
  }

  // ============================================================ testimonios de la portada
  async function cargarTestis() {
    var caja = $("#a-testis");
    if (!caja) return;
    var r = await TW.sb.from("config_plataforma").select("clave, valor").in("clave", ["testimonios_titulo", "testimonios"]);
    var cfg = {};
    (r.data || []).forEach(function (f) { cfg[f.clave] = f.valor; });
    var items = [];
    try { items = JSON.parse(cfg.testimonios || "[]"); } catch (e) { items = []; }
    if (!Array.isArray(items)) items = [];
    function filaT(t) {
      var url = t ? (t.imagen_url || "") : "";
      var texto = t ? (t.texto || "") : "";
      var cita = t ? (t.cita || "") : "";
      var autor = t ? (t.autor || "") : "";
      return "<div class='ts-card at-fila'>" +
        "<div class='ts-vista'>" + (url ? "<img class='ts-img' src='" + esc(url) + "' alt=''>" : "<span class='ts-vacio'>Sin foto</span>") +
        "<button type='button' class='pf-quitar at-quitar' title='Quitar' aria-label='Quitar'>✕</button></div>" +
        "<input type='hidden' class='ts-url' value='" + esc(url) + "'>" +
        "<label class='btn btn-fantasma'>Subir foto 9:16<input type='file' class='ts-file' accept='image/*' hidden></label>" +
        "<label class='ts-pie'><input type='checkbox' class='ts-pie-check'" + (!t || t.pie !== false ? " checked" : "") + "> Mostrar pie de foto</label>" +
        "<label>Pie de foto <input type='text' class='ts-texto' value='" + esc(texto) + "' placeholder='Nombre · Tienda'" + (t && t.pie === false ? " disabled" : "") + "></label>" +
        "<label>Cita textual (opcional) <input type='text' class='ts-cita' value='" + esc(cita) + "' placeholder='Lo que dijo, textual'></label>" +
        "<label>Autor de la cita <input type='text' class='ts-autor' value='" + esc(autor) + "' placeholder='Nombre · Tienda'></label></div>";
    }
    caja.innerHTML = "<div class='a-portada'><h3>Testimonios de la página principal</h3>" +
      "<p class='bajada'>El carrusel de fotos verticales (9:16) de la portada. Hasta 5 fotos; el nombre de la sección también se puede cambiar.</p>" +
      "<label>Nombre de la sección <input type='text' id='a-testis-titulo' value='" + esc(cfg.testimonios_titulo || "") + "' placeholder='Testimonios'></label>" +
      "<div id='a-testis-grid' class='ts-grid'>" + (items.length ? items.map(filaT).join("") : filaT(null)) + "</div>" +
      "<div class='a-portada-form'><button class='btn btn-fantasma' id='a-testis-agregar' type='button'>+ Agregar foto</button>" +
      "<button class='btn btn-primario' id='a-testis-guardar' type='button'>Guardar testimonios</button></div></div>";
    $("#a-testis-agregar").addEventListener("click", function () {
      var grid = $("#a-testis-grid");
      if (grid.querySelectorAll(".at-fila").length >= 5) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = filaT(null);
      grid.appendChild(tmp.firstChild);
    });
    caja.addEventListener("click", function (ev) {
      var q = ev.target.closest(".at-quitar");
      if (q) q.closest(".at-fila").remove();
    });
    caja.addEventListener("change", async function (ev) {
      if (ev.target.classList.contains("ts-pie-check")) {
        var cardP = ev.target.closest(".at-fila");
        var inpP = cardP && cardP.querySelector(".ts-texto");
        if (inpP) inpP.disabled = !ev.target.checked;
        return;
      }
      if (!ev.target.classList.contains("ts-file")) return;
      var f = ev.target.files[0];
      if (!f) return;
      var card = ev.target.closest(".at-fila");
      try {
        aviso(true, "Subiendo foto…");
        var datos = await subirCloudinary(f, false, { max: 1080 });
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
        aviso(true, "Foto subida. Tocá «Guardar testimonios» para aplicarla.");
      } catch (e) { aviso(false, "No se pudo subir: " + e.message); }
    });
    $("#a-testis-guardar").addEventListener("click", async function () {
      var nuevos = [];
      caja.querySelectorAll(".at-fila").forEach(function (card) {
        var url = card.querySelector(".ts-url").value.trim();
        if (url) nuevos.push({ imagen_url: url, texto: card.querySelector(".ts-texto").value.trim(), pie: card.querySelector(".ts-pie-check").checked, cita: card.querySelector(".ts-cita").value.trim(), autor: card.querySelector(".ts-autor").value.trim() });
      });
      var titulo = $("#a-testis-titulo").value.trim();
      var r1 = await TW.sb.from("config_plataforma").upsert({ clave: "testimonios", valor: JSON.stringify(nuevos) }, { onConflict: "clave" });
      var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "testimonios_titulo", valor: titulo }, { onConflict: "clave" });
      if (r1.error || r2.error) aviso(false, "No se pudo guardar: " + (r1.error || r2.error).message);
      else { aviso(true, "Testimonios guardados. Se ven al recargar la página principal."); cargarTestis(); }
    });
  }

  // ============================================================ orden de secciones de la portada
  async function cargarOrden() {
    var caja = $("#a-orden");
    if (!caja) return;
    var SECCIONES = [["para-quien", "Para quién"], ["herramientas", "Herramientas"], ["como", "Cómo funciona"], ["novedades", "Novedades"], ["testimonios", "Testimonios"], ["planes", "Planes"]];
    var r = await TW.sb.from("config_plataforma").select("valor").eq("clave", "orden_secciones").maybeSingle();
    var guardado = [];
    try { guardado = JSON.parse((r.data && r.data.valor) || "[]"); } catch (e) { guardado = []; }
    var filas = SECCIONES.map(function (s2, i) { return { s2: s2, i: i }; });
    filas.sort(function (a, b) {
      var pa = guardado.indexOf(a.s2[0]), pb = guardado.indexOf(b.s2[0]);
      if (pa < 0) pa = 100 + a.i;
      if (pb < 0) pb = 100 + b.i;
      return pa - pb;
    });
    caja.innerHTML = "<div class='a-portada'><h3>Orden de la página principal</h3>" +
      "<p class='bajada'>Arrastrá las secciones desde el agarre ⠿ para cambiar su ubicación en la portada. La presentación y el cierre quedan fijos.</p>" +
      "<div id='a-orden-lista'>" + filas.map(function (f) {
        return "<div class='a-orden-fila' data-orden-id='" + f.s2[0] + "'><span class='mod-grip' title='Arrastrá para ordenar'>⠿</span><span>" + f.s2[1] + "</span></div>";
      }).join("") + "</div>" +
      "<div class='a-portada-form'><button class='btn btn-primario' id='a-orden-guardar' type='button'>Guardar orden</button></div></div>";
    var lista = $("#a-orden-lista"), arrastrada = null;
    lista.addEventListener("mousedown", function (ev) {
      var fila = ev.target.closest(".a-orden-fila");
      if (fila && ev.target.closest(".mod-grip")) fila.draggable = true;
    });
    lista.addEventListener("dragstart", function (ev) {
      arrastrada = ev.target.closest(".a-orden-fila");
      if (arrastrada) arrastrada.classList.add("arrastrando");
    });
    lista.addEventListener("dragover", function (ev) {
      if (!arrastrada) return;
      ev.preventDefault();
      var destino = Array.prototype.slice.call(lista.querySelectorAll(".a-orden-fila")).find(function (f2) {
        var r2 = f2.getBoundingClientRect();
        return ev.clientY < r2.top + r2.height / 2;
      });
      if (destino) lista.insertBefore(arrastrada, destino);
      else lista.appendChild(arrastrada);
    });
    lista.addEventListener("dragend", function () {
      if (arrastrada) { arrastrada.classList.remove("arrastrando"); arrastrada.draggable = false; }
      arrastrada = null;
    });
    $("#a-orden-guardar").addEventListener("click", async function () {
      var orden = Array.prototype.map.call(lista.querySelectorAll(".a-orden-fila"), function (f2) { return f2.dataset.ordenId; });
      var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "orden_secciones", valor: JSON.stringify(orden) }, { onConflict: "clave" });
      if (r2.error) aviso(false, "No se pudo guardar: " + r2.error.message);
      else aviso(true, "Orden guardado. Se ve al recargar la página principal.");
    });
  }

  // ============================================================ sitios
  // ============================================================ sitios y cuentas (vista unificada)
  // Cada sitio con su dueño, su plan y sus acciones en un solo
  // lugar; abajo, las cuentas que todavía no tienen sitio.
  async function vistaSitios(cont) {
    cont.innerHTML = "<h2>Sitios y cuentas</h2><p class='bajada'>Cada sitio con su dueño y su plan: acá se cambia el plan (el período se suma al vencimiento si sigue activo; si ya venció, cuenta desde hoy; cuando el vencimiento pasa, el sitio se pausa solo). Abajo, las cuentas que todavía no crearon su sitio.</p><div id='a-unificada'><p class='p-vacio'>Cargando…</p></div>";
    var rs = await TW.sb.from("sitios").select("*").order("creado", { ascending: false });
    var ru = await TW.sb.rpc("admin_usuarios");
    var rp = await TW.sb.from("perfiles").select("id, plan_pendiente");
    var usuarios = {}, pendientes = {};
    (ru.data || []).forEach(function (u) { usuarios[u.id] = u; });
    (rp.data || []).forEach(function (p) { pendientes[p.id] = p.plan_pendiente; });
    var sitios = rs.data || [];
    var conSitio = {};
    sitios.forEach(function (s) { conSitio[s.dueno_id] = true; });
    var cuentasSin = (ru.data || []).filter(function (u) { return !conSitio[u.id]; });
    await TW.cargarPlanes();
    var nombresPS = {}; TW.listaPlanes().forEach(function (k) { nombresPS[k] = TW.nombrePlan(k); });
    var planes = TW.listaPlanes().map(function (k) { return [k, TW.nombrePlan(k)]; });
    var zona = $("#a-unificada");
    function filaCuenta(u, conAccionesSitio) {
      var pend = pendientes[u.id];
      var chip = pend
        ? "<span class='a-chip es-plan'>Plan " + (nombresPS[pend] || pend) + " pendiente de crear</span>"
        : (u.puede_crear_sitio ? "<span class='a-chip'>Autorizado para crear</span>" : "<span class='a-chip'>Sin plan</span>");
      return "<div class='crece'><span class='titulo'>" + esc(u.nombre || "(sin nombre)") + "</span> " + chip +
        "<div class='detalle'>" + esc(u.email) + " · desde " + fecha(u.creado) + "</div></div>" +
        (!conAccionesSitio
          ? (u.puede_crear_sitio
            ? "<button class='btn btn-fantasma' data-desautorizar='" + u.id + "' data-email='" + esc(u.email) + "'>Quitar autorización</button>"
            : "<button class='btn btn-fantasma' data-autorizar='" + u.id + "'>Autorizar sitio</button>")
          : "") +
        "<label class='check'><input type='checkbox' data-admin='" + u.id + "' data-email='" + esc(u.email) + "'" + (u.es_admin ? " checked" : "") + "> Admin</label>" +
        "<button class='btn btn-fantasma' data-restablecer='" + u.id + "' data-email='" + esc(u.email) + "'>Restablecer</button>" +
        (!conAccionesSitio && u.id !== user.id ? "<button class='btn btn-peligro' data-borrar='" + u.id + "' data-email='" + esc(u.email) + "'>Borrar</button>" : "");
    }
    var html = sitios.map(function (s) {
      var u = usuarios[s.dueno_id] || { nombre: "—", email: "", creado: s.creado, es_admin: false };
      var vencido = s.plan_vence && new Date(s.plan_vence).getTime() < Date.now();
      return "<div class='a-fila'>" +
        "<div class='crece'><a class='titulo' href='/" + esc(s.slug) + "' target='_blank' rel='noopener'>" + esc(s.nombre) + "</a>" +
        "<span class='a-chip es-plan'>" + (nombresPS[s.plan] || s.plan) + "</span>" +
        (vencido ? "<span class='a-chip es-pausa'>En pausa</span>" : (s.plan_vence ? "<span class='a-chip'>Vence " + fecha(s.plan_vence) + "</span>" : "<span class='a-chip'>Permanente</span>")) +
        "<div class='detalle'>/" + esc(s.slug) + " · de " + esc(u.nombre || "—") + " · " + esc(u.email) + "</div></div>" +
        "<button class='btn btn-fantasma btn-chico' data-cambiar-sitio='" + s.id + "' type='button'>Cambiar plan</button>" +
        "<span data-cambiar-zona='" + s.id + "' hidden>" +
        "<label class='a-campo'>Plan a aplicar <select data-plan-sitio='" + s.id + "'><option value='' selected>Elegir…</option>" +
        planes.map(function (p) { return "<option value='" + p[0] + "'>" + p[1] + "</option>"; }).join("") + "</select></label>" +
        "<label class='a-campo'>Período a aplicar <select data-periodo-sitio='" + s.id + "'><option value='' selected>Elegir…</option><option value='1'>1 mes</option><option value='6'>6 meses</option><option value='12'>1 año</option><option value='0'>Permanente</option></select></label>" +
        "<button class='btn btn-fantasma btn-chico' data-aplicar-sitio='" + s.id + "' type='button'>Aplicar</button></span>" +
        "<label class='check'><input type='checkbox' data-publicado='" + s.id + "'" + (s.publicado ? " checked" : "") + "> Publicado</label>" +
        "<label class='check'><input type='checkbox' data-admin='" + s.dueno_id + "' data-email='" + esc(u.email) + "'" + (u.es_admin ? " checked" : "") + "> Admin</label>" +
        "<button class='btn btn-fantasma' data-restablecer='" + s.dueno_id + "' data-email='" + esc(u.email) + "'>Restablecer</button>" +
        "</div>";
    }).join("");
    if (!sitios.length) html = "<p class='p-vacio'>Todavía no hay sitios.</p>";
    html += "<h3 style='margin-top:30px'>Cuentas sin sitio</h3>" +
      (cuentasSin.length
        ? cuentasSin.map(function (u) { return "<div class='a-fila'>" + filaCuenta(u, false) + "</div>"; }).join("")
        : "<p class='p-vacio'>Todas las cuentas tienen su sitio.</p>");
    zona.innerHTML = html;
    zona.addEventListener("change", async function (ev) {
      var chkP = ev.target.closest("[data-publicado]");
      if (chkP) {
        if (!chkP.checked) {
          var okP = await TW.confirmar({ titulo: "Despublicar sitio", texto: "El sitio deja de ser visible para el público hasta que lo vuelvas a publicar. ¿Seguir?", botonOk: "Despublicar", peligro: true });
          if (!okP) { chkP.checked = true; return; }
        }
        var rP = await TW.sb.from("sitios").update({ publicado: chkP.checked }).eq("id", chkP.dataset.publicado);
        if (rP.error) aviso(false, "No se pudo guardar: " + rP.error.message);
        else aviso(true, "Guardado.");
        return;
      }
      var chk = ev.target.closest("[data-admin]");
      if (!chk) return;
      if (!chk.checked) {
        var esYo = chk.dataset.admin === user.id;
        var okQ = await TW.confirmar({ titulo: esYo ? "Quitarte el rol de admin" : "Quitar rol de admin", texto: esYo ? "Vas a quitarte el rol de administrador a vos mismo. ¿Seguir?" : "Vas a quitarle el rol de administrador a " + (chk.dataset.email || "este usuario") + ". Deja de ver y tocar el panel de administración. ¿Seguir?", botonOk: "Quitar admin", peligro: true });
        if (!okQ) { chk.checked = true; return; }
      }
      var r2 = await TW.sb.from("perfiles").update({ es_admin: chk.checked }).eq("id", chk.dataset.admin);
      if (r2.error) { aviso(false, "No se pudo guardar: " + r2.error.message); chk.checked = !chk.checked; }
      else aviso(true, "Guardado.");
    });
    zona.addEventListener("click", async function (ev) {
      var bCam = ev.target.closest("[data-cambiar-sitio]");
      if (bCam) {
        var zCam = zona.querySelector("[data-cambiar-zona='" + bCam.dataset.cambiarSitio + "']");
        if (zCam) zCam.hidden = !zCam.hidden;
        return;
      }
      var bApl = ev.target.closest("[data-aplicar-sitio]");
      if (bApl) {
        var idS = bApl.dataset.aplicarSitio;
        var planS = zona.querySelector("[data-plan-sitio='" + idS + "']").value;
        if (planS === "") { aviso(false, "Elegí el plan a aplicar."); return; }
        var perS = zona.querySelector("[data-periodo-sitio='" + idS + "']").value;
        if (perS === "") { aviso(false, "Elegí el período a aplicar (o Permanente)."); return; }
        var mesesS = Number(perS);
        var venceS = null;
        if (mesesS > 0) {
          var sAct = sitios.filter(function (x) { return x.id === idS; })[0];
          var baseS = new Date();
          if (sAct && sAct.plan_vence && new Date(sAct.plan_vence) > baseS) baseS = new Date(sAct.plan_vence);
          baseS.setMonth(baseS.getMonth() + mesesS);
          venceS = baseS.toISOString();
        }
        var rS = await TW.sb.from("sitios").update({ plan: planS, plan_vence: venceS }).eq("id", idS);
        if (rS.error) { aviso(false, "No se pudo guardar: " + rS.error.message); return; }
        aviso(true, "Plan actualizado.");
        vistaSitios(cont);
        return;
      }
      var ba = ev.target.closest("[data-autorizar]");
      if (ba) {
        ba.disabled = true;
        var ra = await TW.sb.rpc("admin_autorizar_sitio", { p_usuario: ba.dataset.autorizar, p_valor: true });
        if (ra.error) { aviso(false, "No se pudo guardar: " + ra.error.message); ba.disabled = false; }
        else { aviso(true, "Sitio autorizado: ya puede crearlo desde su panel."); vistaSitios(cont); }
        return;
      }
      var bd = ev.target.closest("[data-desautorizar]");
      if (bd) {
        var okD = await TW.confirmar({ titulo: "Quitar autorización", texto: "Vas a quitarle a " + (bd.dataset.email || "este usuario") + " la autorización para crear su sitio.\n\nSi todavía no lo creó, no va a poder crearlo hasta que lo autorices de nuevo o canjee un código.", botonOk: "Quitar autorización", peligro: true });
        if (!okD) return;
        bd.disabled = true;
        var rd = await TW.sb.rpc("admin_autorizar_sitio", { p_usuario: bd.dataset.desautorizar, p_valor: false });
        if (rd.error) { aviso(false, "No se pudo guardar: " + rd.error.message); bd.disabled = false; }
        else { aviso(true, "Autorización quitada."); vistaSitios(cont); }
        return;
      }
      var br = ev.target.closest("[data-restablecer]");
      if (br) {
        br.disabled = true; br.textContent = "Generando…";
        try {
          var sesionR = await TW.sb.auth.getSession();
          var tokenR = sesionR.data && sesionR.data.session ? sesionR.data.session.access_token : "";
          var respR = await fetch("/api/restablecer", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tokenR },
            body: JSON.stringify({ usuario_id: br.dataset.restablecer })
          });
          var jsonR = await respR.json().catch(function () { return {}; });
          if (!respR.ok) aviso(false, jsonR.error || "No se pudo generar el enlace.");
          else mostrarEnlaceRestablecer(br.dataset.email || "", jsonR.enlace);
        } catch (e) { aviso(false, "No se pudo generar el enlace."); }
        br.disabled = false; br.textContent = "Restablecer";
        return;
      }
      var btn = ev.target.closest("[data-borrar]");
      if (!btn) return;
      var email = btn.dataset.email || "ese usuario";
      var okB = await TW.confirmar({ titulo: "Borrar cuenta", texto: "Vas a borrar la cuenta de " + email + ".\n\nSe eliminan su perfil, sus accesos y sus comprobantes. No se puede deshacer.", botonOk: "Borrar cuenta", peligro: true });
      if (!okB) return;
      btn.disabled = true; btn.textContent = "Borrando…";
      try {
        var sesion = await TW.sb.auth.getSession();
        var tokenB = sesion.data && sesion.data.session ? sesion.data.session.access_token : "";
        var resp = await fetch("/api/borrar-usuario", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tokenB },
          body: JSON.stringify({ usuario_id: btn.dataset.borrar })
        });
        var json = await resp.json().catch(function () { return {}; });
        if (!resp.ok) { aviso(false, json.error || "No se pudo borrar."); btn.disabled = false; btn.textContent = "Borrar"; return; }
        aviso(true, "Cuenta borrada.");
        vistaSitios(cont);
      } catch (e) { aviso(false, "No se pudo borrar."); btn.disabled = false; btn.textContent = "Borrar"; }
    });
  }

  // Dialogo con el enlace de restablecimiento recien generado: para
  // copiarlo o mandarlo por WhatsApp sin pasar por el correo.
  function mostrarEnlaceRestablecer(email, enlace) {
    TW.cssModal();
    var dlg = document.createElement("dialog");
    dlg.className = "tw-modal";
    dlg.innerHTML =
      '<h3 class="tw-modal-titulo">Enlace de restablecimiento</h3>' +
      '<p class="tw-modal-texto">Para ' + esc(email) + ". Vence en 1 hora y sirve una sola vez. Envíaselo por el medio en que estés hablando con el cliente.</p>" +
      '<input class="tw-modal-enlace" id="a-enlace-rec" readonly value="' + esc(enlace) + '">' +
      '<div class="tw-modal-acciones">' +
      '<button type="button" class="tw-modal-btn" data-cerrar="1">Cerrar</button>' +
      '<a class="tw-modal-btn" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent("Hola, acá podés restablecer tu contraseña: " + enlace) + '">Enviar por WhatsApp</a>' +
      '<button type="button" class="tw-modal-btn es-primario" data-copiar="1">Copiar enlace</button>' +
      "</div>";
    document.body.appendChild(dlg);
    dlg.showModal();
    dlg.addEventListener("click", async function (ev) {
      if (ev.target.closest("[data-cerrar]")) { dlg.close(); dlg.remove(); return; }
      var bc = ev.target.closest("[data-copiar]");
      if (bc) {
        var inp = dlg.querySelector("#a-enlace-rec");
        try { await navigator.clipboard.writeText(inp.value); bc.textContent = "¡Copiado!"; }
        catch (e) { inp.select(); if (document.execCommand) document.execCommand("copy"); bc.textContent = "¡Copiado!"; }
      }
    });
  }

  // ============================================================ suscripciones
  async function vistaSuscripciones(cont) {
    cont.innerHTML = "<h2>Suscripciones</h2><p class='bajada'>Solicitudes y accesos a cursos de toda la plataforma.</p><div id='a-lista'><p class='p-vacio'>Cargando…</p></div>";
    var rs = await TW.sb.from("suscripciones").select("*").order("creada", { ascending: false }).limit(200);
    var rp = await TW.sb.from("perfiles").select("id, nombre");
    var rc = await TW.sb.from("cursos").select("id, titulo");
    var alumnos = {}, cursos = {};
    (rp.data || []).forEach(function (p) { alumnos[p.id] = p.nombre; });
    (rc.data || []).forEach(function (c) { cursos[c.id] = c.titulo; });
    var lista = $("#a-lista");
    if (!rs.data || !rs.data.length) { lista.innerHTML = "<p class='p-vacio'>Todavía no hay suscripciones.</p>"; return; }
    var estados = ["pendiente", "activa", "vencida", "cancelada"];
    lista.innerHTML = rs.data.map(function (s) {
      return "<div class='a-fila'>" +
        "<div class='crece'><span class='titulo'>" + esc(alumnos[s.alumno_id] || "—") + "</span>" +
        "<div class='detalle'>" + esc(cursos[s.curso_id] || "—") + " · " + fecha(s.creada) + (s.vence ? " · vence " + fecha(s.vence) : "") + "</div></div>" +
        "<label class='a-campo'>Estado <select data-estado='" + s.id + "'>" +
        estados.map(function (e) { return "<option value='" + e + "'" + (s.estado === e ? " selected" : "") + ">" + e + "</option>"; }).join("") +
        "</select></label></div>";
    }).join("");
    lista.addEventListener("change", async function (ev) {
      var sel = ev.target.closest("[data-estado]");
      if (!sel) return;
      var r = await TW.sb.from("suscripciones").update({ estado: sel.value }).eq("id", sel.dataset.estado);
      if (r.error) aviso(false, "No se pudo guardar: " + r.error.message);
      else aviso(true, "Guardado.");
    });
  }


  // ============================================================ planes y codigos
  async function vistaPlanes(cont) {
    cont.innerHTML = "<h2>Planes y códigos</h2><p class='bajada'>Dos clases de códigos que no se pisan: <strong>Regalo</strong> — quien lo canjea activa el plan gratis, por la duración que elijas o sin vencimiento (pruebas, betatesters, amigos). <strong>Descuento</strong> — no activa nada: el cliente lo escribe al contratar o renovar y paga menos, solo el primer pago o durante unos meses. En cada pago vale un solo beneficio: el código de descuento o el de afiliado, nunca los dos.</p>" +
      "<div class='a-grupo'><h3>Solicitudes de planes</h3><p class='bajada'>Clientes que eligieron un plan en su panel y subieron el comprobante. Al aprobar, se les habilita crear su sitio con ese plan por los días del período que pagaron (la vigencia corre desde que lo crean).</p><div id='a-sol-lista'><p class='p-vacio'>Cargando…</p></div></div>" +
      "<div class='a-grupo'><h3>Métodos de pago de la plataforma</h3><p class='bajada'>Los datos que ve el cliente al pagar su plan (los mismos tipos que en las tiendas: link, QR o datos para transferir). Sin métodos cargados, el cliente solo puede pedir los datos por WhatsApp.</p><div id='a-pagos-editor'><p class='p-vacio'>Cargando…</p></div></div>" +
      "<div class='a-grupo'><h3>Mercado Pago automático — planes</h3><p class='bajada'>El botón «Pagar con Mercado Pago» de la contratación de planes: cobra a tu cuenta de Mercado Pago y el plan se activa solo cuando el pago se acredita. Las credenciales viven en la configuración del servidor, no se editan desde acá (por seguridad).</p><div id='a-mp-auto'><p class='p-vacio'>Cargando…</p></div></div>" +
      "<div class='a-grupo'><h3>PayPal automático — planes</h3><p class='bajada'>El botón «Pagar con PayPal» de la contratación de planes: cobra en <strong>dólares</strong> (PayPal no procesa pesos) a tu cuenta de PayPal y el plan se activa solo al acreditarse. Es la vía para clientes de otros países. Las credenciales viven en la configuración del servidor, no se editan desde acá (por seguridad). Los precios en USD se cargan acá.</p><div id='a-pp-auto'><p class='p-vacio'>Cargando…</p></div></div>" +
      "<div class='a-grupo'><h3>Planes: precio, módulos y límites</h3><p class='bajada'>Esto manda en el panel de cada cliente al instante: un módulo apagado se bloquea con su candado, el tipo Digital de los productos sigue la opción «Productos digitales» y los límites cortan la creación al llegar (lo ya creado nunca se oculta ni se borra). Límite vacío = sin límite.</p><div id='a-planes-editor'><p class='p-vacio'>Cargando…</p></div></div>" +
      "<div class='a-grupo'><h3>Nuevo código</h3><div class='a-cod-grid'><div><div class='a-campos'>" +
      "<label class='a-campo'>Código <input type='text' id='a-cod-nombre' placeholder='PRUEBA14' autocomplete='off'></label>" +
      "<div class='a-campo'><span>Tipo de código</span><div class='a-pg-tipos'>" +
      "<button type='button' class='a-pg-chip sel' id='a-cod-tipo-regalo'>Regalo: plan gratis</button>" +
      "<button type='button' class='a-pg-chip' id='a-cod-tipo-descuento'>Descuento al pagar</button></div>" +
      "<p class='bajada' id='a-cod-tipo-ayuda'>Quien lo canjea activa el plan gratis, sin pagar nada.</p></div>" +
      "<div id='a-cod-g-regalo'><label class='a-campo'>¿Cuánto dura el plan gratis? <select id='a-cod-duracion'><option value='30' selected>1 mes</option><option value='90'>3 meses</option><option value='180'>6 meses</option><option value='360'>12 meses</option><option value=''>Sin vencimiento (para siempre)</option><option value='custom'>Otra cantidad de días…</option></select></label>" +
      "<label class='a-campo' id='a-cod-dias-fila' hidden>Días de duración <input type='number' id='a-cod-dias' min='1' placeholder='14'></label></div>" +
      "<div id='a-cod-g-descuento' hidden>" +
      "<label class='a-campo'>Descuento % <input type='number' id='a-cod-desc' min='1' max='99' value='50'></label>" +
      "<label class='a-campo'>¿En qué pagos aplica? <select id='a-cod-alcance'><option value='primero'>Solo el primer pago</option><option value='meses'>Durante unos meses</option><option value='siempre'>En todos los pagos</option></select></label>" +
      "<label class='a-campo' id='a-cod-meses-fila' hidden>¿Cuántos meses dura el descuento? <input type='number' id='a-cod-meses' min='2' max='36' value='6'></label>" +
      "</div>" +
      "<label class='a-campo'>Plan <select id='a-cod-plan'><option value='basico'>Básico</option><option value='premium' selected>Premium</option><option value='pro'>Pro</option></select></label>" +
      "<label class='a-campo'>Usos máximos (vacío = ilimitado) <input type='number' id='a-cod-usos' min='1'></label>" +
      "</div><div class='a-portada-form'><button class='btn btn-primario' id='a-cod-crear' type='button'>Crear código</button></div></div>" +
      "<div class='a-cupon' aria-hidden='true'><span class='a-cupon-et'>Así se ve tu código</span><span class='a-cupon-codigo' id='pv-codigo'>PRUEBA14</span>" +
      "<span class='a-cupon-desc' id='pv-linea'><strong>GRATIS</strong> · acceso directo</span>" +
      "<span class='a-cupon-det'><span id='pv-plan'>Plan Premium</span> · <span id='pv-duracion'>Sin vencimiento</span> · <span id='pv-usos'>Usos ilimitados</span></span></div>" +
      "</div>" +
      "<div class='a-cup-estudio'><h4>Imagen del cupón</h4><p class='bajada'>El código como una imagen lista para mandar por WhatsApp o publicar: escribí el mensaje, elegí un fondo y descargala. Se actualiza sola con los datos del código de arriba.</p>" +
      "<label class='a-campo'>Mensaje del cupón <input type='text' id='a-cup-mensaje' value='¡Te han regalado una web!' maxlength='90' autocomplete='off'></label>" +
      "<div class='a-cup-fondos' id='a-cup-fondos'></div>" +
      "<canvas id='a-cup-canvas' width='1200' height='630'></canvas>" +
      "<div class='a-portada-form'><button class='btn btn-primario' id='a-cup-descargar' type='button'>Descargar imagen (PNG)</button><span class='bajada'>Tamaño 1200 × 630, ideal para WhatsApp y redes.</span></div></div>" +
      "</div>" +
      "<h3 style='margin-top:30px'>Códigos creados</h3><div id='a-cod-lista'><p class='p-vacio'>Cargando…</p></div>" +
      "";
    await TW.cargarPlanes();
    var poblarPlanesCupones = function () {
      var sel = $("#a-cod-plan");
      if (!sel) return;
      var val = sel.value;
      sel.innerHTML = TW.listaPlanes().map(function (pk) { return "<option value='" + pk + "'>" + esc(TW.nombrePlan(pk)) + "</option>"; }).join("");
      sel.value = (val && TW.listaPlanes().indexOf(val) >= 0) ? val : "premium";
    };
    poblarPlanesCupones();
    var clavesEditor = TW.listaPlanes().slice();
    var datosEditor = {};
    clavesEditor.forEach(function (pk) { datosEditor[pk] = JSON.parse(JSON.stringify(TW.cfgPlan(pk))); });
    var periodosEditor = JSON.parse(JSON.stringify(TW.planesPeriodos || {}));
    function capturarEditor() {
      clavesEditor.forEach(function (pk) {
        var d = datosEditor[pk]; if (!d) return;
        var nom = $("#a-plan-" + pk + "-nombre"); if (nom) d.nombre = nom.value.trim() || d.nombre || pk;
        var pr = $("#a-plan-" + pk + "-precio"); if (pr) d.precio = Math.max(0, Number(pr.value) || 0);
        TW.MODULOS_PLAN.forEach(function (m) { var sw = $("#a-plan-" + pk + "-" + m); if (sw) d.modulos[m] = sw.checked; });
        var sd = $("#a-plan-" + pk + "-digitales"); if (sd) d.digitales = sd.checked;
        var sl = $("#a-plan-" + pk + "-landing"); if (sl) d.landing = sl.checked;
        TW.LIMITES_PLAN.forEach(function (m) { var inp = $("#a-plan-" + pk + "-lim-" + m); if (inp) d.limites[m] = inp.value === "" ? null : Math.max(0, Number(inp.value) || 0); });
        var per = {};
        [3, 6, 12].forEach(function (m) {
          var a = $("#a-per-" + pk + "-" + m + "-ars"), u = $("#a-per-" + pk + "-" + m + "-usd");
          var prev = (periodosEditor[pk] || {})[String(m)] || {};
          var ars = a ? Math.max(0, Number(a.value) || 0) : (Number(prev.ars) || 0);
          var usd = u ? Math.max(0, Number(u.value) || 0) : (Number(prev.usd) || 0);
          if (ars > 0) per[String(m)] = { ars: ars, usd: usd };
        });
        periodosEditor[pk] = per;
      });
    }
    pintarEditorPlanes();
    function pintarEditorPlanes() {
      var zona = $("#a-planes-editor");
      if (!zona) return;
      var nombresP = { basico: "Básico", premium: "Premium", pro: "Pro" };
      var filaSwitch = function (pk, clave, etiqueta, desc) {
        var d = datosEditor[pk];
        var on = (clave === "digitales" || clave === "landing") ? d[clave] : d.modulos[clave];
        return "<div class='a-plan-fila'><span class='a-plan-et'>" + etiqueta + (desc ? "<small>" + desc + "</small>" : "") + "</span>" +
          "<label class='a-switch'><input type='checkbox' id='a-plan-" + pk + "-" + clave + "'" + (on ? " checked" : "") + "><span class='a-switch-pista'></span></label></div>";
      };
      var filaLimite = function (pk, clave, etiqueta) {
        var v = datosEditor[pk].limites[clave];
        return "<div class='a-plan-fila'><span class='a-plan-et'>" + etiqueta + "</span>" +
          "<input class='a-plan-lim' type='number' id='a-plan-" + pk + "-lim-" + clave + "' min='0' placeholder='Sin límite' value='" + (v === null || v === undefined ? "" : v) + "'></div>";
      };
      var filasPeriodos = function (pk) {
        var per = periodosEditor[pk] || (TW.planesPeriodos || {})[pk] || {};
        var etiquetas = { 3: "Trimestral · 3 meses", 6: "Semestral · 6 meses", 12: "Anual · 12 meses" };
        var filas = [3, 6, 12].map(function (m) {
          var p = per[String(m)] || {};
          return "<div class='a-per-fila'><span class='a-per-et'>" + etiquetas[m] + "</span>" +
            "<span class='a-per-campos'><span class='a-per-mon'>$</span><input type='number' class='a-per-in' id='a-per-" + pk + "-" + m + "-ars' min='0' step='100' value='" + (Number(p.ars) || "") + "' placeholder='0' aria-label='Precio " + etiquetas[m] + " en pesos'>" +
            "<span class='a-per-mon'>USD</span><input type='number' class='a-per-in' id='a-per-" + pk + "-" + m + "-usd' min='0' step='1' value='" + (Number(p.usd) || "") + "' placeholder='0' aria-label='Precio " + etiquetas[m] + " en dólares'>" +
            "<input type='number' class='a-per-in a-per-dto-in' id='a-per-" + pk + "-" + m + "-dto' min='0' max='90' step='1' placeholder='−%' aria-label='Descuento del período'><span class='a-per-mon'>% dto.</span></span>" +
            "<small class='a-per-eq' id='a-per-" + pk + "-" + m + "-eq'></small></div>";
        }).join("");
        return "<div class='a-plan-sec'>Períodos con descuento</div>" + filas +
          "<p class='bajada a-per-ayuda'>Precio total del período (no por mes). Dejá el precio en 0 para no ofrecer ese período. El % calcula el precio desde el mensual; si editás el precio a mano, el % se ajusta solo.</p>";
      };
      zona.innerHTML = "<div class='a-crear-plan'><label class='a-campo'>Nombre del plan nuevo <input type='text' id='a-plan-nuevo-nombre' placeholder='Ej.: Emprendedor, Taller, Estudio…' maxlength='40'></label>" +
      "<button class='btn btn-fantasma' id='a-plan-nuevo-btn' type='button'>+ Crear plan personalizado</button>" +
      "<p class='bajada'>El plan nuevo nace con todos los módulos habilitados y sin límites: ajustá su nombre, precio, módulos y límites en su tarjeta y tocá «Guardar planes» para que exista.</p></div>" +
      "<div class='a-planes-grid'>" + clavesEditor.map(function (pk) {
        var d = datosEditor[pk];
        var esBase = TW.PLANES_BASE.indexOf(pk) >= 0;
        return "<article class='a-plan-card" + (pk === "premium" ? " es-popular" : "") + "' data-plan-card='" + pk + "'>" +
          "<div class='a-plan-head'><h4><input type='text' class='a-plan-nombre-in' id='a-plan-" + pk + "-nombre' value='" + esc(d.nombre || pk) + "' maxlength='40' aria-label='Nombre del plan'>" + (pk === "premium" ? "<span class='a-plan-badge'>El más elegido</span>" : "") + "</h4>" +
          "<div class='a-plan-precio'><span class='a-plan-moneda'>$</span><input type='number' id='a-plan-" + pk + "-precio' min='0' step='100' value='" + d.precio + "' aria-label='Precio del plan " + esc(d.nombre || pk) + "'><span class='a-plan-por'>/mes</span></div></div>" +
          (esBase ? "" : "<p class='bajada'>Plan personalizado · clave <code>" + pk + "</code> <button class='btn btn-peligro btn-chico' type='button' data-borrar-plan='" + pk + "'>Borrar plan</button></p>") +
          "<div class='a-plan-sec'>Incluye</div>" +
          filaSwitch(pk, "productos", "Productos") +
          filaSwitch(pk, "servicios", "Servicios") +
          filaSwitch(pk, "cursos", "Cursos y talleres") +
          filaSwitch(pk, "documentos", "Documentos") +
          filaSwitch(pk, "articulos", "Artículos") +
          filaSwitch(pk, "promociones", "Promociones") +
          filaSwitch(pk, "feed", "Feed de novedades") +
          filaSwitch(pk, "digitales", "Productos digitales", "Venta de archivos con descarga") +
          filaSwitch(pk, "landing", "Páginas de venta por ítem", "La landing larga de alta conversión en productos, cursos y documentos") +
          "<div class='a-plan-sec'>Límites de creación</div>" +
          filaLimite(pk, "productos", "Productos") +
          filaLimite(pk, "servicios", "Servicios") +
          filaLimite(pk, "cursos", "Cursos") +
          filaLimite(pk, "documentos", "Documentos") +
          filaLimite(pk, "articulos", "Artículos") +
          filaLimite(pk, "promociones", "Promociones") +
          filaLimite(pk, "feed", "Publicaciones del feed") +
          "<div class='a-plan-sec'>Alumnos y accesos</div>" +
          filaLimite(pk, "alumnos", "Alumnos en total") +
          filaLimite(pk, "manuales", "Accesos manuales") +
          filasPeriodos(pk) +
          "</article>";
      }).join("") + "</div>" +
      "<div class='a-planes-bar'><button class='btn btn-primario' id='a-planes-guardar' type='button'>Guardar planes</button><span class='bajada'>Se aplica al instante en el panel de cada cliente.</span></div>";
      $("#a-planes-guardar").addEventListener("click", guardarPlanes);
      var btnNuevoPlan = $("#a-plan-nuevo-btn");
      if (btnNuevoPlan) btnNuevoPlan.addEventListener("click", function () {
        var nombre = ($("#a-plan-nuevo-nombre").value || "").trim();
        if (!nombre) { aviso(false, "Escribí el nombre del plan nuevo."); return; }
        var clave = nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
        if (!clave || clavesEditor.indexOf(clave) >= 0) { aviso(false, "Ese nombre genera una clave repetida o inválida: probá con otro nombre."); return; }
        capturarEditor();
        clavesEditor.push(clave);
        var defN = JSON.parse(JSON.stringify(TW.PLAN_NUEVO_DEF));
        defN.nombre = nombre;
        datosEditor[clave] = defN;
        periodosEditor[clave] = {};
        pintarEditorPlanes();
        aviso(true, "Plan «" + nombre + "» agregado al editor: ajustalo y tocá «Guardar planes» para que exista.");
      });
      zona.querySelectorAll("[data-borrar-plan]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var pk = b.getAttribute("data-borrar-plan");
          var r = await TW.sb.from("sitios").select("id", { count: "exact", head: true }).eq("plan", pk);
          if (r.error) { aviso(false, "No se pudo verificar: " + r.error.message); return; }
          if ((r.count || 0) > 0) { aviso(false, "No se puede borrar: hay " + r.count + " sitio(s) con este plan. Cambiales el plan primero."); return; }
          if (!confirm("¿Borrar el plan personalizado «" + (datosEditor[pk].nombre || pk) + "»? Se aplica al tocar «Guardar planes».")) return;
          capturarEditor();
          clavesEditor = clavesEditor.filter(function (k) { return k !== pk; });
          delete datosEditor[pk];
          delete periodosEditor[pk];
          pintarEditorPlanes();
        });
      });
      // Períodos: el % y el precio se empujan mutuamente, y el texto
      // «equivale a» se repinta con cualquier cambio (también cuando
      // cambia el precio mensual del plan).
      var actPer = function (pk, m, desdeDto) {
        var arsIn = $("#a-per-" + pk + "-" + m + "-ars"), usdIn = $("#a-per-" + pk + "-" + m + "-usd"), dtoIn = $("#a-per-" + pk + "-" + m + "-dto"), eq = $("#a-per-" + pk + "-" + m + "-eq");
        if (!arsIn || !usdIn || !dtoIn || !eq) return;
        var mesArs = Math.max(0, Number($("#a-plan-" + pk + "-precio").value) || 0);
        var mesUsd = Math.max(0, Number((TW.planesUSD || {})[pk]) || 0);
        if (desdeDto) {
          var dto = Math.min(90, Math.max(0, Number(dtoIn.value) || 0));
          if (mesArs > 0) arsIn.value = Math.round(mesArs * m * (1 - dto / 100));
          if (mesUsd > 0) usdIn.value = Math.round(mesUsd * m * (1 - dto / 100));
        }
        var ars = Math.max(0, Number(arsIn.value) || 0);
        var dtoCalc = mesArs > 0 && ars > 0 ? Math.max(0, Math.round((1 - ars / (mesArs * m)) * 100)) : 0;
        if (!desdeDto && ars > 0) dtoIn.value = dtoCalc;
        eq.textContent = ars > 0 ? "Equivale a " + TW.precio(Math.round(ars / m)) + "/mes (−" + dtoCalc + "%)" : "No se ofrece";
      };
      clavesEditor.forEach(function (pk) {
        [3, 6, 12].forEach(function (m) { actPer(pk, m, false); });
        var precioIn = $("#a-plan-" + pk + "-precio");
        if (precioIn) precioIn.addEventListener("input", function () { [3, 6, 12].forEach(function (m) { actPer(pk, m, false); }); });
      });
      zona.addEventListener("input", function (ev) {
        var id = (ev.target && ev.target.id) || "";
        var mm = id.match(/^a-per-([a-z0-9-]+)-(\d+)-(ars|usd|dto)$/);
        if (mm) actPer(mm[1], Number(mm[2]), mm[3] === "dto");
      });
    }
    async function guardarPlanes() {
      capturarEditor();
      var cfgNueva = {};
      clavesEditor.forEach(function (pk) { cfgNueva[pk] = datosEditor[pk]; });
      var r1 = await TW.sb.from("config_plataforma").upsert({ clave: "planes_config", valor: JSON.stringify(cfgNueva) }, { onConflict: "clave" });
      if (r1.error) { aviso(false, "No se pudo guardar: " + r1.error.message); return; }
      var preciosSync = {};
      clavesEditor.forEach(function (pk) { preciosSync[pk] = cfgNueva[pk].precio; });
      await TW.sb.from("config_plataforma").upsert({ clave: "planes_precios", valor: JSON.stringify(preciosSync) }, { onConflict: "clave" });
      var periodosNuevos = {};
      clavesEditor.forEach(function (pk) { periodosNuevos[pk] = periodosEditor[pk] || {}; });
      var r3 = await TW.sb.from("config_plataforma").upsert({ clave: "planes_periodos", valor: JSON.stringify(periodosNuevos) }, { onConflict: "clave" });
      if (r3.error) { aviso(false, "Planes guardados, pero los períodos no: " + r3.error.message); return; }
      TW.planesPeriodos = periodosNuevos;
      TW.planesCfg = null;
      await TW.cargarPlanes();
      clavesEditor = TW.listaPlanes().slice();
      poblarPlanesCupones();
      aviso(true, "Planes guardados: el panel de cada cliente ya aplica la nueva configuración.");
    }
    var tipoCod = "regalo";
    var alcanceTextoCod = function (meses) {
      return meses == null ? "En todos los pagos" : meses === 1 ? "Solo el primer pago" : "Durante " + meses + " meses";
    };
    var duracionDiasCod = function () {
      var sel = $("#a-cod-duracion");
      if (!sel) return $("#a-cod-dias").value ? Number($("#a-cod-dias").value) : null;
      if (sel.value === "") return null;
      if (sel.value === "custom") return $("#a-cod-dias").value ? Number($("#a-cod-dias").value) : null;
      return Number(sel.value);
    };
    var duracionTextoCod = function (dias) {
      if (!dias) return "Sin vencimiento";
      var meses = { 30: "1 mes", 90: "3 meses", 180: "6 meses", 360: "12 meses" };
      return meses[dias] ? "Dura " + meses[dias] : "Dura " + dias + " días";
    };
    var alcanceMesesCod = function () {
      var al = $("#a-cod-alcance").value;
      if (al === "primero") return 1;
      if (al === "meses") return Math.max(2, Math.min(36, Number($("#a-cod-meses").value) || 6));
      return null;
    };
    function setTipoCod(t) {
      tipoCod = t;
      $("#a-cod-tipo-regalo").classList.toggle("sel", t === "regalo");
      $("#a-cod-tipo-descuento").classList.toggle("sel", t === "descuento");
      $("#a-cod-g-regalo").hidden = t !== "regalo";
      $("#a-cod-g-descuento").hidden = t !== "descuento";
      $("#a-cod-tipo-ayuda").textContent = t === "regalo"
        ? "Quien lo canjea activa el plan gratis, sin pagar nada."
        : "No activa nada solo: el cliente lo escribe al contratar o renovar y paga menos.";
      syncPreviewCod();
    }
    $("#a-cod-tipo-regalo").addEventListener("click", function () { setTipoCod("regalo"); });
    $("#a-cod-tipo-descuento").addEventListener("click", function () { setTipoCod("descuento"); });
    $("#a-cod-alcance").addEventListener("change", function () {
      $("#a-cod-meses-fila").hidden = this.value !== "meses";
      syncPreviewCod();
    });
    $("#a-cod-duracion").addEventListener("change", function () {
      $("#a-cod-dias-fila").hidden = this.value !== "custom";
      syncPreviewCod();
    });
    $("#a-cod-crear").addEventListener("click", async function () {
      var codigo = ($("#a-cod-nombre").value || "").trim().toUpperCase();
      if (!codigo) { aviso(false, "Escribí el código."); return; }
      var fila = {
        codigo: codigo,
        tipo: tipoCod,
        descuento_pct: tipoCod === "regalo" ? 100 : Math.max(1, Math.min(99, Number($("#a-cod-desc").value) || 0)),
        duracion_dias: tipoCod === "regalo" ? duracionDiasCod() : null,
        descuento_meses: tipoCod === "descuento" ? alcanceMesesCod() : null,
        plan: $("#a-cod-plan").value,
        usos_max: $("#a-cod-usos").value ? Number($("#a-cod-usos").value) : null
      };
      var r = await TW.sb.from("codigos_plataforma").insert(fila);
      if (r.error) { aviso(false, "No se pudo crear: " + r.error.message); return; }
      aviso(true, "Código creado.");
      pintarCodigos();
    });
    var syncPreviewCod = function () {
      var nom = ($("#a-cod-nombre").value || "").trim().toUpperCase();
      var pvC = $("#pv-codigo"); if (!pvC) return;
      pvC.textContent = nom || "TUCODIGO";
      var nombresPv = {}; TW.listaPlanes().forEach(function (k) { nombresPv[k] = TW.nombrePlan(k); });
      $("#pv-plan").textContent = "Plan " + (nombresPv[$("#a-cod-plan").value] || "Premium");
      if (tipoCod === "regalo") {
        $("#pv-linea").innerHTML = "<strong>GRATIS</strong> · acceso directo al plan";
        $("#pv-duracion").textContent = duracionTextoCod(duracionDiasCod());
      } else {
        var d = Math.max(1, Math.min(99, Number($("#a-cod-desc").value) || 0));
        $("#pv-linea").innerHTML = "<strong>−" + d + "%</strong> de descuento al contratar";
        $("#pv-duracion").textContent = alcanceTextoCod(alcanceMesesCod());
      }
      var usos = $("#a-cod-usos").value;
      $("#pv-usos").textContent = usos ? "Hasta " + usos + " usos" : "Usos ilimitados";
      dibujarCupon();
    };
    // ---------- imagen del cupón (canvas 1200×630, exportable a PNG) ----------
    var BASE_FONDOS = "https://zmzvrtojrvgqsummglxh.supabase.co/storage/v1/object/public/fondos/";
    var FONDOS_CUPON = [
      { id: "f1", nombre: "Regalo", url: BASE_FONDOS + "cupon-fondo-1.jpg" },
      { id: "f2", nombre: "Emprendedor", url: BASE_FONDOS + "cupon-fondo-2.jpg" },
      { id: "f3", nombre: "Fiesta", url: BASE_FONDOS + "cupon-fondo-3.jpg" },
      { id: "f4", nombre: "Tienda", url: BASE_FONDOS + "cupon-fondo-4.jpg" },
      { id: "g1", nombre: "Índigo", grad: ["#1e1b4b", "#4f46e5", "#7c3aed"] },
      { id: "g2", nombre: "Atardecer", grad: ["#7c2d12", "#ea580c", "#f59e0b"] },
      { id: "g3", nombre: "Bosque", grad: ["#052e16", "#15803d", "#22c55e"] }
    ];
    var fondoCupon = "f1";
    var imgsCupon = {};
    var cuponListo = false;
    function pilaCanvas(varCss) {
      var v = "";
      try { v = getComputedStyle(document.documentElement).getPropertyValue(varCss).trim(); } catch (e) { }
      return v || "system-ui, sans-serif";
    }
    function rrCupon(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function partirLineas(ctx, texto, maxAncho, maxLineas) {
      var palabras = String(texto || "").split(/\s+/).filter(Boolean);
      var lineas = [], actual = "";
      palabras.forEach(function (p) {
        var prueba = actual ? actual + " " + p : p;
        if (ctx.measureText(prueba).width <= maxAncho || !actual) actual = prueba;
        else { lineas.push(actual); actual = p; }
      });
      if (actual) lineas.push(actual);
      if (lineas.length > maxLineas) {
        lineas = lineas.slice(0, maxLineas);
        var ult = lineas[maxLineas - 1];
        while (ult.length && ctx.measureText(ult + "…").width > maxAncho) ult = ult.slice(0, -1);
        lineas[maxLineas - 1] = ult + "…";
      }
      return lineas;
    }
    function datosCupon() {
      var nombres = {}; TW.listaPlanes().forEach(function (k) { nombres[k] = TW.nombrePlan(k); });
      var usos = $("#a-cod-usos") ? $("#a-cod-usos").value : "";
      return {
        tipo: tipoCod,
        codigo: (($("#a-cod-nombre").value || "").trim().toUpperCase()) || "TUCODIGO",
        desc: tipoCod === "regalo" ? 100 : Math.max(1, Math.min(99, Number($("#a-cod-desc").value) || 0)),
        plan: "Plan " + (nombres[$("#a-cod-plan").value] || "Premium"),
        duracion: duracionTextoCod(duracionDiasCod()),
        alcance: alcanceTextoCod(alcanceMesesCod()),
        usos: usos ? "Hasta " + usos + " usos" : "Usos ilimitados",
        mensaje: (($("#a-cup-mensaje") || {}).value || "").trim() || "¡Te han regalado una web!"
      };
    }
    function dibujarCupon() {
      if (!cuponListo) return;
      var cv = document.getElementById("a-cup-canvas");
      if (!cv) return;
      var ctx = cv.getContext("2d");
      var W = 1200, H = 630;
      var d = datosCupon();
      var fondo = FONDOS_CUPON.filter(function (f) { return f.id === fondoCupon; })[0] || FONDOS_CUPON[0];
      // fondo: imagen (cover) o degradé
      if (fondo.grad) {
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, fondo.grad[0]); g.addColorStop(0.55, fondo.grad[1]); g.addColorStop(1, fondo.grad[2]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = "#17122b"; ctx.fillRect(0, 0, W, H);
        var img = imgsCupon[fondo.id];
        if (img && img.complete && img.naturalWidth) {
          var esc = Math.max(W / img.naturalWidth, H / img.naturalHeight);
          var iw = img.naturalWidth * esc, ih = img.naturalHeight * esc;
          ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
        }
      }
      // velo para que el texto se lea
      var velo = ctx.createLinearGradient(0, 0, W, 0);
      velo.addColorStop(0, "rgba(9,7,20,0.88)");
      velo.addColorStop(0.55, "rgba(9,7,20,0.58)");
      velo.addColorStop(1, "rgba(9,7,20,0.18)");
      ctx.fillStyle = velo; ctx.fillRect(0, 0, W, H);
      // borde punteado de cupón
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 2.5; ctx.setLineDash([16, 12]);
      rrCupon(ctx, 24, 24, W - 48, H - 48, 22); ctx.stroke();
      ctx.restore();
      var pilaD = pilaCanvas("--font-display"), pilaB = pilaCanvas("--font-body");
      // marca
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.font = "700 33px " + pilaD;
      ctx.fillText((TW.marcaNombre() || "Emprendika"), 64, 94);
      ctx.font = "600 19px " + pilaB; ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText("TU TIENDA ONLINE", 66, 124);
      // canje arriba a la derecha, en la línea de la marca
      ctx.font = "700 21px " + pilaB; ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.textAlign = "right";
      ctx.fillText("Canjealo en " + location.host, 1136, 92);
      ctx.textAlign = "left";
      // etiqueta
      ctx.font = "700 20px " + pilaB; ctx.fillStyle = "#fbbf24";
      ctx.fillText(d.tipo === "regalo" ? "C U P Ó N   D E   R E G A L O" : "C U P Ó N   D E   D E S C U E N T O", 64, 178);
      // mensaje
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 57px " + pilaD;
      var lineas = partirLineas(ctx, d.mensaje, 660, 3);
      lineas.forEach(function (ln, i) { ctx.fillText(ln, 64, 248 + i * 66); });
      // gran descuento a la derecha
      ctx.textAlign = "right";
      if (d.tipo === "regalo") {
        ctx.font = "800 96px " + pilaB; ctx.fillStyle = "#ffffff";
        ctx.fillText("¡GRATIS!", 1136, 300);
        ctx.font = "600 23px " + pilaB; ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillText(d.duracion === "Sin vencimiento" ? "SIN VENCIMIENTO" : "POR " + d.duracion.replace("Dura ", "").toUpperCase(), 1136, 342);
      } else {
        ctx.font = "800 118px " + pilaB; ctx.fillStyle = "#ffffff";
        ctx.fillText("−" + d.desc + "%", 1136, 306);
        ctx.font = "600 23px " + pilaB; ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillText(d.alcance.toUpperCase(), 1136, 346);
      }
      ctx.textAlign = "left";
      // caja del código
      ctx.font = "700 45px ui-monospace, Menlo, monospace";
      try { ctx.letterSpacing = "4px"; } catch (e) { }
      var anchoCod = ctx.measureText(d.codigo).width;
      var cajaW = Math.min(anchoCod + 64, W - 128), cajaX = 64, cajaY = 448, cajaH = 84;
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      rrCupon(ctx, cajaX, cajaY, cajaW, cajaH, 14); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
      rrCupon(ctx, cajaX, cajaY, cajaW, cajaH, 14); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(d.codigo, cajaX + 32, cajaY + 57, cajaW - 64);
      try { ctx.letterSpacing = "0px"; } catch (e) { }
      // detalle al pie, a todo el ancho (el canje vive arriba):
      // si no entra, achica la fuente y, en última instancia,
      // recorta con puntos suspensivos.
      var txtDet = d.plan + " · " + (d.tipo === "regalo" ? d.duracion : d.alcance) + " · " + d.usos;
      var maxDet = W - 128;
      var tamDet = 25;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      do {
        ctx.font = "500 " + tamDet + "px " + pilaB;
        tamDet -= 1;
      } while (ctx.measureText(txtDet).width > maxDet && tamDet >= 18);
      if (ctx.measureText(txtDet).width > maxDet) {
        while (txtDet.length > 4 && ctx.measureText(txtDet + "…").width > maxDet) txtDet = txtDet.slice(0, -1);
        txtDet = txtDet.replace(/[\s·]+$/, "") + "…";
      }
      ctx.fillText(txtDet, 64, 584);
    }
    function pintarFondosCupon() {
      var zona = document.getElementById("a-cup-fondos");
      if (!zona) return;
      zona.innerHTML = FONDOS_CUPON.map(function (f) {
        var bg = f.url ? "background-image:url('" + f.url + "')" : "background-image:linear-gradient(120deg," + f.grad[0] + "," + f.grad[1] + "," + f.grad[2] + ")";
        return "<button type='button' class='a-cup-fondo" + (f.id === fondoCupon ? " sel" : "") + "' data-cup-fondo='" + f.id + "' style=\"" + bg + "\" title='" + esc(f.nombre) + "'><span>" + esc(f.nombre) + "</span></button>";
      }).join("");
    }
    FONDOS_CUPON.forEach(function (f) {
      if (!f.url) return;
      var im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = function () { dibujarCupon(); };
      im.src = f.url;
      imgsCupon[f.id] = im;
    });
    pintarFondosCupon();
    var zonaFondos = document.getElementById("a-cup-fondos");
    if (zonaFondos) zonaFondos.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-cup-fondo]"); if (!b) return;
      fondoCupon = b.getAttribute("data-cup-fondo");
      pintarFondosCupon(); dibujarCupon();
    });
    var inpMensaje = document.getElementById("a-cup-mensaje");
    if (inpMensaje) inpMensaje.addEventListener("input", dibujarCupon);
    var btnDescargar = document.getElementById("a-cup-descargar");
    if (btnDescargar) btnDescargar.addEventListener("click", function () {
      var cv = document.getElementById("a-cup-canvas"); if (!cv) return;
      var d = datosCupon();
      try {
        cv.toBlob(function (blob) {
          if (!blob) { aviso(false, "No se pudo generar la imagen."); return; }
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "cupon-" + d.codigo.toLowerCase() + ".png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          aviso(true, "Imagen del cupón descargada.");
        }, "image/png");
      } catch (e) { aviso(false, "No se pudo exportar la imagen en este navegador."); }
    });
    cuponListo = true;
    dibujarCupon();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dibujarCupon(); });
    ["a-cod-nombre", "a-cod-desc", "a-cod-dias", "a-cod-plan", "a-cod-usos", "a-cod-meses"].forEach(function (idC) {
      var elC = document.getElementById(idC);
      if (elC) { elC.addEventListener("input", syncPreviewCod); elC.addEventListener("change", syncPreviewCod); }
    });
    syncPreviewCod();
    pintarSolicitudes();
    pintarPagosPlataforma();
    pintarMpPlataforma();
    pintarPpPlataforma();
    async function pintarSolicitudes() {
      var lista = $("#a-sol-lista");
      if (!lista) return;
      refrescarBadgePlanes();
      var r = await TW.sb.rpc("admin_solicitudes_planes");
      var filas = r.data || [];
      if (!filas.length) { lista.innerHTML = "<p class='p-vacio'>Todavía no hay solicitudes.</p>"; return; }
      var chip = { pendiente: "En espera", aprobado: "Aprobado", rechazado: "Rechazado" };
      lista.innerHTML = filas.map(function (f) {
        return "<div class='a-fila'><div class='a-fila-info'><strong>" + esc(f.nombre || f.email) + "</strong>" +
          "<span>Plan " + esc(f.plan) + " · " + esc(TW.precio(f.monto)) + (f.dias && Number(f.dias) > 30 ? " · " + (Number(f.dias) / 30) + " meses" : "") + " · " + new Date(f.creado).toLocaleDateString("es-AR") + (f.whatsapp ? " · WhatsApp " + esc(f.whatsapp) : "") + (f.codigo_txt ? " · Código " + esc(f.codigo_txt) + " −" + f.codigo_pct + "%" + (f.codigo_pct > 0 && f.codigo_pct < 100 ? " (lista " + esc(TW.precio(Math.round(f.monto / (1 - f.codigo_pct / 100)))) + ")" : "") : "") + "</span></div>" +
          "<span class='a-chip a-chip-" + f.estado + "'>" + (chip[f.estado] || f.estado) + "</span>" +
          (f.origen === "mercadopago" ? "<span class='a-chip'>Mercado Pago" + (f.mp_estado ? " · " + esc(f.mp_estado) : "") + "</span>" : "<button class='btn btn-chico' data-sol-ver='" + f.id + "' type='button'>Comprobante</button>") +
          (f.estado === "pendiente" ? "<button class='btn btn-primario btn-chico' data-sol-ok='" + f.id + "' type='button'>Aprobar</button><button class='btn btn-chico' data-sol-no='" + f.id + "' type='button'>Rechazar</button>" : "") +
          "</div>";
      }).join("");
      lista.querySelectorAll("[data-sol-ver]").forEach(function (b) {
        b.addEventListener("click", async function () {
          b.disabled = true;
          var url = await TW.urlFirmada({ solicitud_plan_id: b.getAttribute("data-sol-ver") });
          b.disabled = false;
          if (url) window.open(url, "_blank"); else aviso(false, "No se pudo abrir el comprobante.");
        });
      });
      lista.querySelectorAll("[data-sol-ok]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var r2 = await TW.sb.rpc("admin_resolver_solicitud_plan", { p_id: b.getAttribute("data-sol-ok"), p_aprobar: true });
          if (r2.error || (r2.data && !r2.data.ok)) { aviso(false, "No se pudo aprobar."); return; }
          aviso(true, "Solicitud aprobada: el cliente ya puede crear su sitio.");
          pintarSolicitudes();
        });
      });
      lista.querySelectorAll("[data-sol-no]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var r2 = await TW.sb.rpc("admin_resolver_solicitud_plan", { p_id: b.getAttribute("data-sol-no"), p_aprobar: false });
          if (r2.error || (r2.data && !r2.data.ok)) { aviso(false, "No se pudo rechazar."); return; }
          aviso(true, "Solicitud rechazada.");
          pintarSolicitudes();
        });
      });
    }
    async function pintarPagosPlataforma() {
      var zona = $("#a-pagos-editor");
      if (!zona) return;
      var metodos = [];
      var rc = await TW.sb.from("config_plataforma").select("valor").eq("clave", "plataforma_pagos").maybeSingle();
      if (rc.data && rc.data.valor) { try { metodos = JSON.parse(rc.data.valor); } catch (e) { metodos = []; } }
      if (!Array.isArray(metodos)) metodos = [];
      var draft = null; // metodo en edicion + indice (-1 = nuevo)
      var ETIQ_TIPO = { link: "Link de pago", qr: "Código QR", datos: "Datos para transferir" };
      async function persistir() {
        var limpios = metodos.filter(function (m) { return m && (m.servicio || m.url || (m.datos && m.datos.length)); });
        var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "plataforma_pagos", valor: JSON.stringify(limpios) }, { onConflict: "clave" });
        if (r2.error) { aviso(false, "No se pudo guardar: " + r2.error.message); return false; }
        metodos = limpios;
        return true;
      }
      function resumen(m) {
        if (m.tipo === "datos") return (m.datos || []).map(function (d) { return d.etiqueta + ": " + d.valor; }).join(" · ");
        return m.url || "";
      }
      function pintar() {
        var html = "";
        if (!metodos.length && !draft) html += "<p class='p-vacio'>Todavía no hay métodos: el cliente solo puede pedir los datos por WhatsApp.</p>";
        html += metodos.map(function (m, i) {
          return "<div class='a-pg-card'>" + TW.logoMetodoHtml(m.servicio || "") +
            "<div class='a-pg-info'><strong>" + esc(m.servicio || "Método") + "</strong>" +
            "<span>" + (ETIQ_TIPO[m.tipo] || "Link de pago") + (resumen(m) ? " · " + esc(resumen(m)) : "") + "</span>" +
            (m.nota ? "<span class='a-pg-nota'>" + esc(m.nota) + "</span>" : "") + "</div>" +
            "<button class='btn btn-chico' data-pg-editar='" + i + "' type='button'>Editar</button>" +
            "<button class='btn btn-chico' data-pg-borrar='" + i + "' type='button'>Quitar</button></div>";
        }).join("");
        if (draft) html += pintarEditor();
        else html += "<div class='a-portada-form'><button class='btn btn-primario' id='a-pg-agregar' type='button'>+ Agregar método</button></div>";
        zona.innerHTML = html;
        enlazar();
      }
      function pintarEditor() {
        var d = draft.m;
        var servs = (TW.PAISES[d.pais] ? TW.PAISES[d.pais].servicios.map(function (x) { return x.n; }) : []).concat(["Otro"]);
        var info = TW.servicioInfo(d.pais, d.servicio === "Otro" ? "" : d.servicio);
        if (info.t.indexOf(d.tipo) < 0) d.tipo = info.t[0];
        var campos = "";
        if (d.tipo === "link") {
          campos = "<label class='a-pg-campo'>Link de pago <input type='text' id='a-pg-url' value='" + esc(d.url || "") + "' placeholder='https://…'></label>";
        } else if (d.tipo === "qr") {
          campos = "<div class='a-pg-campo'>Código QR" +
            "<span class='a-pg-qr-fila'>" + (d.url ? "<img class='a-pg-qr-prev' src='" + esc(d.url) + "' alt=''>" : "") +
            "<label class='btn btn-chico a-pg-subir'>Subir imagen del QR<input type='file' id='a-pg-qr-file' accept='image/*' hidden></label></span>" +
            "<input type='text' id='a-pg-url' value='" + esc(d.url || "") + "' placeholder='o pegá la URL del QR'></div>";
        } else {
          campos = info.c.map(function (et) {
            return "<label class='a-pg-campo'>" + esc(et) + " <input type='text' data-pg-dato='" + esc(et) + "' value='" + esc(d.valores[et] || "") + "'></label>";
          }).join("") + "<p class='bajada'>Estos datos se muestran tal cual al cliente para que transfiera.</p>";
        }
        return "<div class='a-pg-editor'><h4>" + (draft.indice < 0 ? "Agregar método" : "Editar método") + "</h4>" +
          "<label class='a-pg-campo'>1 · País del método <select id='a-pg-pais'>" +
          Object.keys(TW.PAISES).map(function (cod) { return "<option value='" + cod + "'" + (d.pais === cod ? " selected" : "") + ">" + esc(TW.PAISES[cod].nombre) + "</option>"; }).join("") + "</select></label>" +
          "<p class='a-pg-paso'>2 · Servicio</p><div class='a-pg-chips'>" +
          servs.map(function (sv) { return "<button type='button' class='a-pg-chip" + (d.servicio === sv ? " sel" : "") + "' data-pg-serv='" + esc(sv) + "'>" + TW.logoMetodoHtml(sv === "Otro" ? "" : sv) + "<span>" + esc(sv) + "</span></button>"; }).join("") + "</div>" +
          (d.servicio === "Otro" ? "<label class='a-pg-campo'>Nombre del servicio <input type='text' id='a-pg-otro' value='" + esc(d.otro || "") + "' placeholder='Ej.: Binance'></label>" : "") +
          "<p class='a-pg-paso'>3 · ¿Cómo cobra?</p><div class='a-pg-tipos'>" +
          info.t.map(function (t) { return "<button type='button' class='a-pg-chip" + (d.tipo === t ? " sel" : "") + "' data-pg-tipo='" + t + "'>" + ETIQ_TIPO[t] + "</button>"; }).join("") + "</div>" +
          campos +
          "<label class='a-pg-campo'>Instrucciones de pago (opcional) <input type='text' id='a-pg-nota' value='" + esc(d.nota || "") + "' placeholder='Ej.: enviá el pago como donación y subí el comprobante'></label>" +
          "<p class='p-error' id='a-pg-error'></p>" +
          "<div class='a-portada-form'><button class='btn btn-primario' id='a-pg-guardar' type='button'>Guardar método</button>" +
          "<button class='btn' id='a-pg-cancelar' type='button'>Cancelar</button></div></div>";
      }
      function leerEditor() {
        if (!draft) return;
        var d = draft.m;
        var urlEl = document.getElementById("a-pg-url");
        if (urlEl) d.url = urlEl.value;
        var notaEl = document.getElementById("a-pg-nota");
        if (notaEl) d.nota = notaEl.value;
        var otroEl = document.getElementById("a-pg-otro");
        if (otroEl) d.otro = otroEl.value;
        zona.querySelectorAll("[data-pg-dato]").forEach(function (inp) { d.valores[inp.getAttribute("data-pg-dato")] = inp.value; });
      }
      function nuevoDraft(base, indice) {
        var valores = {};
        if (base && base.tipo === "datos" && Array.isArray(base.datos)) base.datos.forEach(function (x) { valores[x.etiqueta] = x.valor; });
        var servs = (TW.PAISES[(base && base.pais) || "AR"] || { servicios: [] }).servicios.map(function (x) { return x.n; });
        var serv = base ? base.servicio : (servs[0] || "Otro");
        return { indice: indice, m: {
          pais: (base && base.pais) || "AR",
          servicio: servs.indexOf(serv) >= 0 ? serv : "Otro",
          otro: servs.indexOf(serv) >= 0 ? "" : serv,
          tipo: base ? base.tipo : "link",
          url: base ? (base.url || "") : "",
          nota: base ? (base.nota || "") : "",
          valores: valores
        } };
      }
      function enlazar() {
        zona.querySelectorAll("[data-pg-borrar]").forEach(function (b) {
          b.addEventListener("click", async function () {
            metodos.splice(Number(b.getAttribute("data-pg-borrar")), 1);
            if (await persistir()) aviso(true, "Método quitado.");
            pintar();
          });
        });
        zona.querySelectorAll("[data-pg-editar]").forEach(function (b) {
          b.addEventListener("click", function () {
            var i = Number(b.getAttribute("data-pg-editar"));
            draft = nuevoDraft(metodos[i], i);
            pintar();
          });
        });
        var btnAdd = document.getElementById("a-pg-agregar");
        if (btnAdd) btnAdd.addEventListener("click", function () { draft = nuevoDraft(null, -1); pintar(); });
        if (!draft) return;
        document.getElementById("a-pg-pais").addEventListener("change", function () {
          leerEditor();
          draft.m.pais = this.value;
          var servs = (TW.PAISES[draft.m.pais] ? TW.PAISES[draft.m.pais].servicios.map(function (x) { return x.n; }) : []).concat(["Otro"]);
          draft.m.servicio = servs[0];
          draft.m.valores = {};
          pintar();
        });
        zona.querySelectorAll("[data-pg-serv]").forEach(function (b) {
          b.addEventListener("click", function () { leerEditor(); draft.m.servicio = b.getAttribute("data-pg-serv"); pintar(); });
        });
        zona.querySelectorAll("[data-pg-tipo]").forEach(function (b) {
          b.addEventListener("click", function () { leerEditor(); draft.m.tipo = b.getAttribute("data-pg-tipo"); pintar(); });
        });
        var qrFile = document.getElementById("a-pg-qr-file");
        if (qrFile) qrFile.addEventListener("change", async function () {
          var arch = this.files[0];
          if (!arch) return;
          leerEditor();
          try {
            var up = await subirCloudinary(arch, false, { max: 800 });
            draft.m.url = up.secure_url;
          } catch (e) { aviso(false, "No se pudo subir el QR: " + e.message); }
          pintar();
        });
        document.getElementById("a-pg-cancelar").addEventListener("click", function () { draft = null; pintar(); });
        document.getElementById("a-pg-guardar").addEventListener("click", async function () {
          leerEditor();
          var d = draft.m;
          var err = document.getElementById("a-pg-error");
          var servicio = d.servicio === "Otro" ? (d.otro || "").trim() : d.servicio;
          if (!servicio) { err.textContent = "Escribí el nombre del servicio."; return; }
          var nuevo;
          if (d.tipo === "datos") {
            var info = TW.servicioInfo(d.pais, servicio);
            var datos = info.c.map(function (et) { return { etiqueta: et, valor: (d.valores[et] || "").trim() }; }).filter(function (x) { return x.valor; });
            if (!datos.length) { err.textContent = "Completá al menos el primer dato."; return; }
            nuevo = { servicio: servicio, pais: d.pais, tipo: "datos", url: "", datos: datos };
          } else {
            if (!(d.url || "").trim()) { err.textContent = d.tipo === "qr" ? "Subí la imagen del QR o pegá su URL." : "Pegá el link de pago."; return; }
            nuevo = { servicio: servicio, pais: d.pais, tipo: d.tipo, url: d.url.trim() };
          }
          if ((d.nota || "").trim()) nuevo.nota = d.nota.trim();
          if (draft.indice < 0) metodos.push(nuevo); else metodos[draft.indice] = nuevo;
          draft = null;
          if (await persistir()) aviso(true, "Métodos de pago actualizados.");
          pintar();
        });
      }
      pintar();
    }
    async function pintarMpPlataforma() {
      var zona = $("#a-mp-auto");
      if (!zona) return;
      var rc = await TW.sb.from("config_plataforma").select("valor").eq("clave", "mp_planes_activo").maybeSingle();
      var activo = !(rc.data && String(rc.data.valor).trim() === "false");
      zona.innerHTML = "<label class='a-check'><input type='checkbox' id='a-mp-activo'" + (activo ? " checked" : "") + "> Pago automático de planes con Mercado Pago — <strong>" + (activo ? "ACTIVO" : "APAGADO") + "</strong></label>" +
        "<p class='bajada'>" + (activo
          ? "El botón aparece al contratar o renovar un plan, y el plan se activa solo al acreditarse el pago."
          : "El botón no aparece en la contratación y el servidor rechaza los pagos nuevos por esta vía (los ya iniciados se procesan igual). Quedan los métodos manuales de arriba y el pedido por WhatsApp.") + "</p>";
      var chk = document.getElementById("a-mp-activo");
      if (chk) chk.addEventListener("change", async function () {
        chk.disabled = true;
        var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "mp_planes_activo", valor: chk.checked ? "true" : "false" }, { onConflict: "clave" });
        if (r2.error) { aviso(false, "No se pudo guardar: " + r2.error.message); chk.disabled = false; return; }
        aviso(true, chk.checked ? "Pago automático de planes ACTIVADO." : "Pago automático de planes DESACTIVADO.");
        pintarMpPlataforma();
      });
    }
    async function pintarPpPlataforma() {
      var zona = $("#a-pp-auto");
      if (!zona) return;
      await TW.cargarPlanes();
      var rc = await TW.sb.from("config_plataforma").select("clave, valor").in("clave", ["paypal_planes_activo", "planes_precios_usd"]);
      var mapa = {};
      (rc.data || []).forEach(function (f) { mapa[f.clave] = f.valor; });
      var activo = String(mapa.paypal_planes_activo || "true").trim() !== "false";
      var usd = {};
      try { usd = JSON.parse(mapa.planes_precios_usd || "{}") || {}; } catch (e) {}
      var nombres = {}; TW.listaPlanes().forEach(function (k) { nombres[k] = TW.nombrePlan(k); });
      zona.innerHTML = "<label class='a-check'><input type='checkbox' id='a-pp-activo'" + (activo ? " checked" : "") + "> Pago automático de planes con PayPal — <strong>" + (activo ? "ACTIVO" : "APAGADO") + "</strong></label>" +
        "<p class='bajada'>" + (activo
          ? "El botón aparece al contratar o renovar un plan (solo si el plan tiene precio en USD) y el plan se activa solo al acreditarse el pago."
          : "El botón no aparece en la contratación y el servidor rechaza los pagos nuevos por esta vía (los ya iniciados se procesan igual).") + "</p>" +
        "<div class='a-campos'>" + TW.listaPlanes().map(function (pk) {
          return "<label class='a-campo'>Precio " + nombres[pk] + " (USD) <input type='number' min='0' step='0.01' id='a-pp-usd-" + pk + "' value='" + (usd[pk] != null ? usd[pk] : "") + "'></label>";
        }).join("") + "</div>" +
        "<div class='p-acciones'><button type='button' class='btn btn-primario btn-chico' id='a-pp-guardar'>Guardar precios USD</button></div>";
      var chk = document.getElementById("a-pp-activo");
      if (chk) chk.addEventListener("change", async function () {
        chk.disabled = true;
        var r2 = await TW.sb.from("config_plataforma").upsert({ clave: "paypal_planes_activo", valor: chk.checked ? "true" : "false" }, { onConflict: "clave" });
        if (r2.error) { aviso(false, "No se pudo guardar: " + r2.error.message); chk.disabled = false; return; }
        aviso(true, chk.checked ? "PayPal para planes ACTIVADO." : "PayPal para planes DESACTIVADO.");
        pintarPpPlataforma();
      });
      var btnG = document.getElementById("a-pp-guardar");
      if (btnG) btnG.addEventListener("click", async function () {
        var nuevo = {};
        TW.listaPlanes().forEach(function (pk) {
          var v = parseFloat((document.getElementById("a-pp-usd-" + pk) || {}).value);
          if (v > 0) nuevo[pk] = v;
        });
        btnG.disabled = true;
        var r3 = await TW.sb.from("config_plataforma").upsert({ clave: "planes_precios_usd", valor: JSON.stringify(nuevo) }, { onConflict: "clave" });
        if (r3.error) { aviso(false, "No se pudo guardar: " + r3.error.message); btnG.disabled = false; return; }
        TW.planesUSD = nuevo;
        aviso(true, "Precios en USD actualizados.");
        pintarPpPlataforma();
      });
    }
    var codigosCache = [];
    async function pintarCodigos() {
      await TW.cargarPlanes();
      var rc = await TW.sb.from("codigos_plataforma").select("*").order("creado", { ascending: false });
      codigosCache = rc.data || [];
      var rj = await TW.sb.from("codigos_canjes").select("codigo_id");
      var usos = {};
      (rj.data || []).forEach(function (j) { usos[j.codigo_id] = (usos[j.codigo_id] || 0) + 1; });
      var lista = $("#a-cod-lista");
      if (!rc.data || !rc.data.length) { lista.innerHTML = "<p class='p-vacio'>Todavía no hay códigos.</p>"; return; }
      var nombresPlan = {}; TW.listaPlanes().forEach(function (k) { nombresPlan[k] = TW.nombrePlan(k); });
      lista.innerHTML = rc.data.map(function (c) {
        var u = usos[c.id] || 0;
        var pctUso = c.usos_max ? Math.min(100, Math.round(u / c.usos_max * 100)) : 0;
        return "<div class='a-cod-card" + (c.activo ? "" : " inactivo") + "'><div class='a-cod-main'>" +
          "<span class='a-cod-nombre'>" + esc(c.codigo) + "</span>" +
          "<div class='a-cod-chips'><span class='a-chip'>" + (c.tipo === "descuento" ? "Descuento" : "Regalo") + "</span><span class='a-chip'>Plan " + (nombresPlan[c.plan] || c.plan) + "</span>" +
          "<span class='a-chip'>" + (c.tipo === "descuento" ? alcanceTextoCod(c.descuento_meses) : duracionTextoCod(c.duracion_dias)) + "</span>" +
          "<span class='a-chip'>" + u + (c.usos_max ? "/" + c.usos_max : "") + " usos</span></div>" +
          (c.usos_max ? "<div class='a-cod-barra'><span style='width:" + pctUso + "%'></span></div>" : "") +
          "</div><div class='a-cod-der'>" + (c.tipo === "descuento" ? "<span class='a-cod-pct'>" + c.descuento_pct + "%</span><small>de descuento</small>" : "<span class='a-cod-pct'>GRATIS</span><small>acceso directo</small>") + "<button class='btn btn-fantasma btn-chico a-cod-cupon-btn' data-cod-cupon='" + c.id + "' type='button'>Imagen del cupón</button><button class='btn btn-fantasma btn-chico a-cod-cupon-btn' data-cod-borrar='" + c.id + "' type='button'>Borrar</button></div>" +
          "<label class='a-switch' title='Activar o desactivar el código'><input type='checkbox' data-cod-activo='" + c.id + "'" + (c.activo ? " checked" : "") + "><span class='a-switch-pista'></span></label></div>";
      }).join("");
    }
    $("#a-cod-lista").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-cod-cupon]");
      if (!btn) return;
      var c = codigosCache.filter(function (x) { return x.id === btn.dataset.codCupon; })[0];
      if (!c) return;
      $("#a-cod-nombre").value = c.codigo;
      var selDur = $("#a-cod-duracion");
      if (!c.duracion_dias) { selDur.value = ""; $("#a-cod-dias-fila").hidden = true; }
      else if ([30, 90, 180, 360].indexOf(c.duracion_dias) >= 0) { selDur.value = String(c.duracion_dias); $("#a-cod-dias-fila").hidden = true; }
      else { selDur.value = "custom"; $("#a-cod-dias").value = c.duracion_dias; $("#a-cod-dias-fila").hidden = false; }
      $("#a-cod-plan").value = c.plan;
      $("#a-cod-usos").value = c.usos_max || "";
      if (c.tipo === "descuento") {
        $("#a-cod-desc").value = c.descuento_pct;
        var alSel = $("#a-cod-alcance");
        alSel.value = c.descuento_meses == null ? "siempre" : c.descuento_meses === 1 ? "primero" : "meses";
        $("#a-cod-meses-fila").hidden = alSel.value !== "meses";
        if (c.descuento_meses && c.descuento_meses > 1) $("#a-cod-meses").value = c.descuento_meses;
      }
      setTipoCod(c.tipo === "descuento" ? "descuento" : "regalo");
      var cv = document.getElementById("a-cup-canvas");
      if (cv) cv.scrollIntoView({ behavior: "smooth", block: "center" });
      aviso(true, "Cupón de " + c.codigo + " listo arriba: ajustá el mensaje y descargá la imagen.");
    });
    $("#a-cod-lista").addEventListener("click", async function (ev) {
      var btnB = ev.target.closest("[data-cod-borrar]");
      if (!btnB) return;
      var cB = codigosCache.filter(function (x) { return x.id === btnB.dataset.codBorrar; })[0];
      if (!cB) return;
      var okB = await TW.confirmar({ titulo: "Borrar código", texto: "Vas a borrar el código " + cB.codigo + ".\n\nSi ya fue usado, se pierde su historial de canjes (y si es de descuento, la ventana de quien lo esté usando). Si figura en pagos registrados, no se puede borrar: en ese caso conviene desactivarlo con el interruptor.\n\nNo se puede deshacer.", botonOk: "Borrar código", peligro: true });
      if (!okB) return;
      var rB = await TW.sb.from("codigos_plataforma").delete().eq("id", cB.id);
      if (rB.error) { aviso(false, "No se pudo borrar: el código figura en pagos registrados. Desactivarlo con el interruptor."); return; }
      aviso(true, "Código " + cB.codigo + " borrado.");
      pintarCodigos();
    });
    $("#a-cod-lista").addEventListener("change", async function (ev) {
      var chk = ev.target.closest("[data-cod-activo]");
      if (!chk) return;
      var r = await TW.sb.from("codigos_plataforma").update({ activo: chk.checked }).eq("id", chk.dataset.codActivo);
      if (r.error) aviso(false, "No se pudo guardar: " + r.error.message); else aviso(true, "Guardado.");
    });
    await pintarCodigos();
  }

  iniciar();
})();

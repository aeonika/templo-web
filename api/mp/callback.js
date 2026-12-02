// TemploWeb · vuelta de la autorización OAuth de Mercado Pago.
//
// GET ?code&state — valida el state (un uso, 30 min), canjea el
// código por los tokens del vendedor y los guarda SOLO en el
// servidor (mp_conexiones). Marca el sitio como conectado y vuelve
// al panel. El código de MP vive 10 minutos: se canjea al instante.
//
// Detalle de entorno: si quien autoriza es un USUARIO DE PRUEBA de
// MP, el canje común devuelve credenciales de PRODUCCIÓN de ese
// usuario — el checkout abre, pero ningún pago de prueba se puede
// procesar con ellas (todo rebota con error genérico y ni siquiera
// se crea el pago). Para ese caso el canje correcto lleva
// test_token: true. Como el código es de un solo uso, la detección
// (live_mode + /users/me) dispara UNA segunda autorización
// automática cuyo state va marcado (prefijo "tst") y cuyo canje sí
// pide las credenciales de prueba. Un vendedor real nunca entra en
// este rodeo: su canje es de producción y se guarda directo.
const crypto = require("crypto");
const lib = require("./_lib");

function urlAutorizacion(state) {
  return "https://auth.mercadopago.com/authorization?client_id=" + lib.CLIENT_ID +
    "&response_type=code&platform_id=mp" +
    "&scope=" + encodeURIComponent("offline_access read write") +
    "&state=" + state +
    "&redirect_uri=" + encodeURIComponent(lib.REDIRECT_URI);
}

async function esUsuarioDePrueba(accessToken) {
  try {
    const r = await fetch("https://api.mercadopago.com/users/me", {
      headers: { "Authorization": "Bearer " + accessToken, "Accept": "application/json" }
    });
    if (!r.ok) return false;
    const u = await r.json().catch(function () { return {}; });
    const email = String(u.email || "");
    const nick = String(u.nickname || "");
    return /@testuser\.com$/i.test(email) || /^TESTUSER/i.test(nick);
  } catch (e) { return false; }
}

// Registro de diagnóstico del canje (sin tokens, solo banderas):
// permite ver qué entregó MP en cada autorización.
async function registrar(admin, datos) {
  try { await admin.from("mp_debug").insert({ datos: datos }); } catch (e) {}
}

module.exports = async function (req, res) {
  const volver = function (r) {
    res.writeHead(302, { Location: lib.BASE + "/panel.html?mp=" + r + "#sitio" });
    res.end();
  };
  const q = req.query || {};
  const code = String(q.code || "");
  const state = String(q.state || "");
  if (!code || !state) return volver("error");
  const admin = lib.clienteAdmin();
  const { data: st } = await admin.from("mp_oauth_states").select("*").eq("state", state).maybeSingle();
  if (!st) return volver("error");
  await admin.from("mp_oauth_states").delete().eq("state", state);
  if (Date.now() - new Date(st.creado).getTime() > 30 * 60 * 1000) return volver("error");
  const pidePrueba = state.indexOf("tst") === 0;
  let d = null;
  try {
    const params = { grant_type: "authorization_code", code: code, redirect_uri: lib.REDIRECT_URI };
    if (pidePrueba) params.test_token = true;
    d = await lib.oauthToken(params);
  } catch (e) { return volver("error"); }
  await registrar(admin, {
    paso: "canje", pide_prueba: pidePrueba,
    live_mode: d.live_mode, user_id: d.user_id
  });
  // Usuario de prueba con credenciales de producción: no se guarda
  // nada y se lo manda a autorizar una vez más, ya marcado, para
  // canjear con test_token en la segunda vuelta.
  if (!pidePrueba && d.live_mode !== false) {
    const detectado = await esUsuarioDePrueba(d.access_token);
    await registrar(admin, { paso: "deteccion", es_usuario_prueba: detectado });
    if (detectado) {
      const nuevo = "tst" + crypto.randomBytes(21).toString("hex");
      const { error: e2 } = await admin.from("mp_oauth_states")
        .insert({ state: nuevo, usuario_id: st.usuario_id, sitio_id: st.sitio_id });
      if (e2) return volver("error");
      res.writeHead(302, { Location: urlAutorizacion(nuevo) });
      return res.end();
    }
  }
  const fila = {
    sitio_id: st.sitio_id,
    mp_user_id: d.user_id,
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    public_key: d.public_key || null,
    expira: d.expires_in ? new Date(Date.now() + d.expires_in * 1000).toISOString() : null,
    actualizado: new Date().toISOString()
  };
  const { error } = await admin.from("mp_conexiones").upsert(fila, { onConflict: "sitio_id" });
  if (error) return volver("error");
  await admin.from("sitios").update({ mp_conectado: true }).eq("id", st.sitio_id);
  return volver("conectado");
};

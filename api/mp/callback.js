// TemploWeb · vuelta de la autorización OAuth de Mercado Pago.
//
// GET ?code&state — valida el state (un uso, 30 min), canjea el
// código por los tokens del vendedor y los guarda SOLO en el
// servidor (mp_conexiones). Marca el sitio como conectado y vuelve
// al panel. El código de MP vive 10 minutos: se canjea al instante.
//
// Entorno de prueba (verificado 2026-12-02/03 con mp_debug y con la
// experiencia de la Fase 1): si quien autoriza es un USUARIO DE
// PRUEBA, el canje común devuelve sus credenciales de PRODUCCIÓN
// (live_mode: true) y con ellas el checkout abre en el dominio
// principal en modo Test — la combinación que sí procesa pagos de
// prueba (así funcionó la Fase 1). En cambio, canjear con
// test_token: true entrega credenciales TEST- y MP redirige ese
// checkout a su sandbox (sandbox.mercadopago.com.ar) aunque se use
// init_point — y ese sandbox no deja iniciar sesión a los usuarios
// de prueba. Por eso el canje es siempre el común, sin test_token:
// para vendedores reales es lo correcto y para usuarios de prueba
// es lo único que funciona. La detección del usuario de prueba
// queda solo como registro de diagnóstico.
const lib = require("./_lib");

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
  let d = null;
  try {
    d = await lib.oauthToken({
      grant_type: "authorization_code", code: code, redirect_uri: lib.REDIRECT_URI
    });
  } catch (e) { return volver("error"); }
  await registrar(admin, {
    paso: "canje", live_mode: d.live_mode, user_id: d.user_id,
    es_usuario_prueba: await esUsuarioDePrueba(d.access_token)
  });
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

// TemploWeb · vuelta de la autorización OAuth de Mercado Pago.
//
// GET ?code&state — valida el state (un uso, 30 min), canjea el
// código por los tokens del vendedor y los guarda SOLO en el
// servidor (mp_conexiones). Marca el sitio como conectado y vuelve
// al panel. El código de MP vive 10 minutos: se canjea al instante.
const lib = require("./_lib");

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

// TemploWeb · utilidades compartidas de la integración con Mercado
// Pago (Fase 2: OAuth de tiendas). Los tokens de los vendedores
// viven SOLO en el servidor (tabla mp_conexiones, sin acceso para
// anon/authenticated); este módulo solo corre en endpoints.
const { createClient } = require("@supabase/supabase-js");

const BASE = process.env.APP_BASE_URL || "https://emprendika.vercel.app";
const CLIENT_ID = process.env.MP_CLIENT_ID || "7765704403446619";
const REDIRECT_URI = BASE + "/api/mp/callback";

function clienteAdmin() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE);
}

async function usuarioDesdeJWT(req) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return null;
  const admin = clienteAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

function cuerpoJSON(req) {
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body || "{}"); } catch (e) { return {}; }
  }
  return req.body || {};
}

// Intercambio OAuth contra MP (authorization_code / refresh_token).
async function oauthToken(params) {
  const secret = process.env.MP_CLIENT_SECRET;
  if (!secret) throw new Error("Falta MP_CLIENT_SECRET en el servidor");
  const r = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(Object.assign({ client_id: CLIENT_ID, client_secret: secret }, params))
  });
  const d = await r.json().catch(function () { return {}; });
  if (!r.ok || !d.access_token) {
    throw new Error("OAuth MP respondio " + r.status + (d && d.message ? ": " + d.message : ""));
  }
  return d;
}

async function conexionDeSitio(admin, sitioId) {
  const { data } = await admin.from("mp_conexiones").select("*").eq("sitio_id", sitioId).maybeSingle();
  return data || null;
}

async function conexionPorUsuarioMP(admin, mpUserId) {
  const { data } = await admin.from("mp_conexiones").select("*").eq("mp_user_id", mpUserId).maybeSingle();
  return data || null;
}

// Devuelve un token utilizable de la conexión: si vence en menos de
// 30 días (o ya venció), lo renueva antes. El refresh_token ROTA en
// cada renovación: el nuevo se guarda en la misma operación y el
// viejo no se vuelve a usar.
async function tokenVigente(admin, con) {
  if (!con) return null;
  const vence = con.expira ? new Date(con.expira).getTime() : 0;
  if (!vence || vence - Date.now() > 30 * 24 * 3600 * 1000) return con;
  try {
    const d = await oauthToken({ grant_type: "refresh_token", refresh_token: con.refresh_token });
    const nueva = {
      access_token: d.access_token,
      refresh_token: d.refresh_token || con.refresh_token,
      public_key: d.public_key || con.public_key,
      expira: d.expires_in ? new Date(Date.now() + d.expires_in * 1000).toISOString() : con.expira,
      actualizado: new Date().toISOString()
    };
    await admin.from("mp_conexiones").update(nueva).eq("sitio_id", con.sitio_id);
    return Object.assign({}, con, nueva);
  } catch (e) {
    return con;
  }
}

module.exports = {
  BASE: BASE, CLIENT_ID: CLIENT_ID, REDIRECT_URI: REDIRECT_URI,
  clienteAdmin: clienteAdmin, usuarioDesdeJWT: usuarioDesdeJWT,
  cuerpoJSON: cuerpoJSON, oauthToken: oauthToken,
  conexionDeSitio: conexionDeSitio, conexionPorUsuarioMP: conexionPorUsuarioMP,
  tokenVigente: tokenVigente
};

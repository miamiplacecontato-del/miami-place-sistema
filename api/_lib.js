// ⛔ DATACRAZY DESLIGADO (03/12/2026, pedido do Paulo: "ter um sistema independente"). O sistema é só da DIANA (WAHA + Supabase).
// Esquecer as variáveis aqui, no módulo que todos carregam, desliga de uma vez toda chamada ao DataCrazy (API direta e MCP).
// Para religar (não recomendado): apague estas 3 linhas e confira DATACRAZY_API_TOKEN / MCP_DATACRAZY na Vercel.
process.env.DC_ESPELHO = process.env.DC_ESPELHO || process.env.DATACRAZY_API_TOKEN || ""; // espelho DIANA → DataCrazy (12/12): api/_dcespelho.js
delete process.env.DATACRAZY_API_TOKEN; delete process.env.MCP_DATACRAZY; delete process.env.DATACRAZY_API_URL;
// Utilidades compartilhadas pelas rotas /api (login, banco e ferramentas).
const crypto = require("crypto");
const fs = require("fs");

const COOKIE = "gs_sess";

function send(res, status, obj, headers) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers || {})) res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}

// 21/12/2026 (Render 512 MB): baixa no máximo "max" bytes; arquivo maior é cortado no meio e volta null
async function bufLimite(r, max) {
  const cl = +(r.headers && r.headers.get("content-length")) || 0; if (cl && cl > max) { try { r.body && r.body.cancel(); } catch (_) {} return null; }
  if (!r.body || !r.body.getReader) { const b = Buffer.from(await r.arrayBuffer()); return b.length > max ? null : b; }
  const rd = r.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { try { await rd.cancel(); } catch (_) {} return null; } ch.push(Buffer.from(value)); }
  return Buffer.concat(ch, n);
}
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return req.body ? JSON.parse(req.body) : {};
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

/* ---------- login ----------
   Dois níveis de acesso, cada um com a sua senha:
     - "gerente": senha APP_PASSWORD (Paulo) — vê tudo e, mais pra frente, gerencia os acessos.
     - "equipe":  senha APP_PASSWORD_EQUIPE (loja) — acesso do dia a dia.
   A sessão (cookie) é assinada por SESSION_SECRET, um segredo que SÓ o servidor sabe.
   Por isso quem tem a senha da equipe não consegue forjar o cookie de gerente. */
function sigKey() { return process.env.SESSION_SECRET || process.env.APP_PASSWORD || ""; }
function sessionToken(papel) {
  return crypto.createHmac("sha256", sigKey()).update("gerencia-sucesso-v1:" + (papel || "gerente")).digest("hex");
}
// Acessos individuais (criados pelo gerente na aba "Acesso App"): cookie "u.<id>.<assinatura>".
const assinaUser = uid => crypto.createHmac("sha256", sigKey()).update("gerencia-sucesso-v1:user:" + uid).digest("hex");
const userToken = uid => "u." + uid + "." + assinaUser(uid);
// Acesso GERÊNCIA (criado na aba Acesso): mesmo app do gerente, mas com senha própria e que deixa de valer se o acesso for removido/bloqueado.
const assinaGer = uid => crypto.createHmac("sha256", sigKey()).update("gerencia-sucesso-v1:ger:" + uid).digest("hex");
const gerToken = uid => "g." + uid + "." + assinaGer(uid);
// A senha de cada usuário é guardada só como hash (não dá para ler de volta).
const hashSenha = senha => crypto.createHmac("sha256", sigKey()).update("pw:" + String(senha)).digest("hex");
// ECONOMIA DO REDIS (08/12/2026: o plano grátis estourou em 8 dias): cada pedido de um vendedor lia o usuário 2–3 vezes.
// Agora fica 60 s na memória do servidor (troca de senha/acesso vale em até 1 min).
const _usuMem = new Map();
async function leUsuario(uid) {
  const db = store(); if (!db || !uid) return null;
  const m = _usuMem.get(uid); if (m && Date.now() - m.em < 60000) return m.u;
  try { const raw = await db.hget("usuarios", uid), u = raw ? JSON.parse(raw) : null; _usuMem.set(uid, { em: Date.now(), u }); return u; } catch { return null; }
}
// Lê o cookie e devolve {papel, uid?} (sem ir ao banco) ou null.
function leSessao(req) {
  const c = cookies(req)[COOKIE];
  if (!c) return null;
  if (safeEq(c, sessionToken("gerente"))) return { papel: "gerente" };
  if (process.env.APP_PASSWORD_EQUIPE && safeEq(c, sessionToken("equipe"))) return { papel: "equipe" };
  const m = /^u\.([A-Za-z0-9_-]{6,40})\.([0-9a-f]{64})$/.exec(c);
  if (m && safeEq(m[2], assinaUser(m[1]))) return { papel: "user", uid: m[1] };
  const g = /^g.([A-Za-z0-9_-]{6,40}).([0-9a-f]{64})$/.exec(c);
  if (g && safeEq(g[2], assinaGer(g[1]))) return { papel: "gerente", uid: g[1], ger: true };
  return null;
}
function papelDoCookie(req) { const s = leSessao(req); return s ? s.papel : null; }
// Papel de quem fez o pedido: pelo cookie, ou "api" para chamadas com Bearer (automações têm acesso total).
function papelDe(req) {
  const p = papelDoCookie(req);
  if (p) return p;
  return (req.headers.authorization || "").startsWith("Bearer ") ? "api" : null;
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach(p => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
// Chaves API geradas no Marketplace: o Redis guarda só o hash (sha256) da chave, com nome, data e último uso.
const hashChave = t => crypto.createHash("sha256").update(String(t)).digest("hex");
async function chaveApi(tok) {
  const db = store(); if (!db || !/^mpk_[A-Za-z0-9_-]{30,60}$/.test(tok)) return null;
  const k = hashChave(tok), raw = await db.hget("api:chaves", k).catch(() => null); if (!raw) return null;
  const r = JSON.parse(raw); if (!r.ultimo || Date.now() - Date.parse(r.ultimo) > 60000) { r.ultimo = new Date().toISOString(); db.hset("api:chaves", k, JSON.stringify(r)).catch(() => {}); }
  return r;
}
// Aceita o cookie do app (login com senha) ou "Authorization: Bearer API_TOKEN/CRON_SECRET/chave gerada" (automações, ex: plano do dia).
// É async: quem chama TEM que usar await (sem await a promessa conta como "liberado").
async function authed(req) {
  if (!process.env.APP_PASSWORD) return false;
  await aplicaMeta();
  const s = leSessao(req);
  if (s && s.ger) { const u = await leUsuario(s.uid); return !!(u && u.tipo === "gerencia" && !u.bloqueado); } // acesso GERÊNCIA: vale só enquanto existir
  if (s) return s.papel === "user" ? !!(await leUsuario(s.uid)) : true; // acesso individual: vale só enquanto existir
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return false;
  const tok = process.env.API_TOKEN;
  if (tok && safeEq(h.slice(7), tok)) return true;
  if (h.slice(7).startsWith("mpk_")) { const r = await chaveApi(h.slice(7)); if (r) { req._viaChave = r.id; return true; } return false; }
  // CRON_SECRET: a Vercel manda essa chave nas tarefas agendadas do vercel.json. Vale SÓ para /api/crm?op=cron
  // (a chave é curta; com ela não dá para ler dados nem mandar mensagens)
  const cron = process.env.CRON_SECRET, u = new URL(req.url || "/", "http://x");
  return !!(cron && u.pathname === "/api/crm" && u.searchParams.get("op") === "cron" && safeEq(h.slice(7), cron));
}
// o que o acesso "crm" pode chamar (conversas, mídia das conversas, apoio da IA no atendimento). Todo o resto → 403.
const CRM_DC = new Set(["pulso", "convs", "msgs", "wconvs", "wfotos", "wmsgs", "wsend", "agenda_lista", "agenda_salva", "agenda_cancela", "agenda_volta", "gmsgs", "gsend", "grupos", "ficha", "origens", "pipes", "local", "wamidia", "wfollow", "precad", "wfollow_envia", "wfollow_pula", "quadro", "funis", "wfunil", "wfunil_move", "nativo", "contato", "contato_salva", "tags", "tags_poe"]);
const CRM_ADS = new Set(["analise_conversa", "procura_lista", "ana_fav", "minha_op", "avaliacao_at", "analise_refaz", "ia_auto", "ia_fases", "ia_sugestao", "midia_lib", "midia_lib_add", "midia_lib_nome", "midia_lib_tira", "precos", "precos_estoque"]);
function crmPode(pathname, op, b) {
  if (/^\/api\/(auth|conversas|midia|push)$/.test(pathname)) return true;
  // 12/12 (Paulo): calculadora do CRM lê o estoque (sem custo: tool.js tira) e o vendedor reconecta o WhatsApp / puxa histórico
  if (/^\/api\/tool$/.test(pathname)) { const C = b && Array.isArray(b.calls) ? b.calls : null; return !op && !!C && C.length > 0 && C.every(c => c && c.server === "MERCADO_FONE" && c.tool === "Consultar_Estoque"); }
  if (/^\/api\/crm$/.test(pathname)) return op === "wa" && !!b && ["status", "qr", "hist", "hist_status"].includes(b.acao);
  if (/^\/api\/dc$/.test(pathname)) return CRM_DC.has(op);
  if (/^\/api\/ads$/.test(pathname)) return CRM_ADS.has(op);
  return false;
}
async function requireAuth(req, res) {
  if (!process.env.APP_PASSWORD) { send(res, 500, { error: { code: "not_configured", message: "APP_PASSWORD não configurada no servidor." } }); return false; }
  if (!(await authed(req))) { send(res, 401, { error: { code: "unauthorized", message: "Faça login." } }); return false; }
  // ACESSO "MÍDIAS" (gestor de mídias, 27/11/2026): só o Instagram e as Tendências da DIANA — o servidor recusa todo o resto
  try {
    const se = leSessao(req);
    if (se && se.papel === "user") { const u = await leUsuario(se.uid); if (u && u.tipo === "midias") {
      const url = new URL(req.url, "http://x"); let op = url.searchParams.get("op") || "";
      if (!op && req.method === "POST" && /\/api\/ads/.test(url.pathname)) { const b = await readBody(req).catch(() => ({})); req.body = b; op = String((b && b.op) || ""); }
      if (!(/\/api\/ads/.test(url.pathname) && /^(ig_|tend)/.test(op))) { send(res, 403, { error: { code: "so_midias", message: "Seu acesso é só do Instagram e das Tendências." } }); return false; }
    } }
  } catch (_) {}
  // ACESSO "CRM" (vendedor só no CRM da DIANA, 03/12/2026): só as rotas das conversas — o servidor recusa todo o resto
  try {
    const se = leSessao(req);
    if (se && se.papel === "user") { const u = await leUsuario(se.uid); if (u && u.tipo === "crm") {
      const url = new URL(req.url, "http://x"); let op = url.searchParams.get("op") || "";
      let b = null; if (!op && req.method === "POST" && /\/api\/(ads|tool|crm)/.test(url.pathname)) { b = await readBody(req).catch(() => ({})); req.body = b; op = String((b && b.op) || ""); }
      if (!crmPode(url.pathname, op, b)) { send(res, 403, { error: { code: "so_crm", message: "Seu acesso é só do CRM (conversas)." } }); return false; }
    } }
  } catch (_) {}
  return true;
}
// sessionCookie(sess): "gerente"/"equipe" (string) ou {uid} (acesso individual). Sem nada (null) => limpa o cookie (sair).
function sessionCookie(sess) {
  const secure = process.env.VERCEL ? "; Secure" : "";
  if (!sess) return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  const val = typeof sess === "string" ? sessionToken(sess) : sess.ger ? gerToken(sess.uid) : userToken(sess.uid);
  return `${COOKIE}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}

/* ---------- banco: Upstash Redis (REST), um hash por coleção ---------- */
function redisCfg() {
  // 24/11: o banco antigo (KV_*, da integração da Vercel) estourou o limite grátis; o novo (UPSTASH_*, conta própria) tem preferência
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}
// Para testar no PC sem Redis: DEV_DB_FILE=caminho.json guarda tudo num arquivo.
function fileStore() {
  const f = process.env.DEV_DB_FILE;
  const load = () => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (_) { return {}; } };
  const save = d => fs.writeFileSync(f, JSON.stringify(d, null, 2));
  return {
    async hget(k, f2) { return (load()[k] || {})[f2] ?? null; },
    async hset(k, f2, v) { const d = load(); (d[k] = d[k] || {})[f2] = v; save(d); },
    async hdel(k, f2) { const d = load(); if (d[k]) delete d[k][f2]; save(d); },
    async hsetnx(k, f2, v) { const d = load(); if ((d[k] || {})[f2] != null) return false; (d[k] = d[k] || {})[f2] = v; save(d); return true; },
    async hgetall(k) { return load()[k] || {}; },
    async keys() { return Object.keys(load()); }
  };
}
// CONTADOR DO REDIS (08/12/2026): conta os comandos por chave e grava a soma no Supabase (tabela redis_uso) a cada 3 min,
// para saber quem gasta o limite do plano. Nunca atrapalha o pedido: se falhar, só perde a contagem.
const _rdUso = {}; let _rdFlush = Date.now();
function rdConta(args) {
  const k = String(args[0] || "") + " " + String(args[1] || "").slice(0, 60); _rdUso[k] = (_rdUso[k] || 0) + 1;
  if (Date.now() - _rdFlush < 180000 || !process.env.SUPABASE_DB_URL) return; _rdFlush = Date.now();
  const L = Object.entries(_rdUso); for (const [x] of L) delete _rdUso[x]; if (!L.length) return;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  (async () => { const { Client } = require("pg"), c = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
    try { await c.connect(); await c.query("create table if not exists public.redis_uso (dia date not null, chave text not null, n bigint not null default 0, primary key (dia, chave))");
      await c.query("insert into public.redis_uso (dia, chave, n) select $1::date, x.k, x.n from unnest($2::text[], $3::bigint[]) as x(k, n) on conflict (dia, chave) do update set n = public.redis_uso.n + excluded.n", [dia, L.map(x => x[0]), L.map(x => x[1])]);
    } catch (_) {} finally { await c.end().catch(() => {}); } })();
}
function redisStore(cfg) {
  const cmd = async (...args) => {
    try { rdConta(args); } catch (_) {}
    const r = await fetch(cfg.url, { method: "POST", headers: { Authorization: "Bearer " + cfg.token, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    return j.result;
  };
  return {
    hget: (k, f) => cmd("HGET", k, f),
    hset: (k, f, v) => cmd("HSET", k, f, v),
    hsetnx: async (k, f, v) => (await cmd("HSETNX", k, f, v)) === 1,
    hdel: (k, f) => cmd("HDEL", k, f),
    async hgetall(k) { const a = (await cmd("HGETALL", k)) || []; const o = {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; return o; },
    keys: () => cmd("KEYS", "c:*"),
    todas: () => cmd("KEYS", "*"), tipo: k => cmd("TYPE", k), get: k => cmd("GET", k), smembers: k => cmd("SMEMBERS", k), lrange: k => cmd("LRANGE", k, 0, -1)
  };
}
// 16/12/2026 — DADOS DO APP NO SUPABASE (tabela public.kv_hash), no lugar do Redis da Upstash.
// O sistema gasta ~50 mil comandos/dia (1,5 milhão/mês) e o plano grátis da Upstash só dá 500 mil/mês: estourou 3 vezes
// (24/11, 08/12, 16/12) e travou tudo. O Supabase não cobra por comando. Mesmas funções do Redis (hget/hset/...), então
// o resto do código não muda. Para voltar ao Redis: variável KV_REDIS=1 na Vercel.
let _kvPool = null, _kvOk = null;
function kvPool() {
  if (!_kvPool) { const { Pool } = require("pg"); _kvPool = new Pool({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 8000, connectionTimeoutMillis: 10000 }); _kvPool.on("error", () => {}); }
  return _kvPool;
}
async function kvQ(sql, p) {
  if (!_kvOk) _kvOk = kvPool().query("create table if not exists public.kv_hash (k text not null, f text not null, v text, em timestamptz not null default now(), primary key (k, f)); alter table public.kv_hash enable row level security; revoke all on public.kv_hash from anon, authenticated;").catch(e => { _kvOk = null; throw e; });
  await _kvOk; return (await kvPool().query(sql, p)).rows;
}
const kvS = v => v == null ? "" : typeof v === "string" ? v : String(v);
function pgStore() {
  return {
    async hget(k, f) { const r = await kvQ("select v from public.kv_hash where k=$1 and f=$2", [k, kvS(f)]); return r.length ? r[0].v : null; },
    async hset(k, f, v) { const r = await kvQ("insert into public.kv_hash (k, f, v) values ($1, $2, $3) on conflict (k, f) do update set v = excluded.v, em = now() returning (xmax = 0) as novo", [k, kvS(f), kvS(v)]); return r[0] && r[0].novo ? 1 : 0; },
    async hsetnx(k, f, v) { const r = await kvQ("insert into public.kv_hash (k, f, v) values ($1, $2, $3) on conflict (k, f) do nothing returning 1 as ok", [k, kvS(f), kvS(v)]); return r.length > 0; },
    async hdel(k, f) { const r = await kvQ("delete from public.kv_hash where k=$1 and f=$2 returning 1", [k, kvS(f)]); return r.length; },
    async hgetall(k) { const o = {}; for (const x of await kvQ("select f, v from public.kv_hash where k=$1", [k])) o[x.f] = x.v; return o; },
    async keys() { return (await kvQ("select distinct k from public.kv_hash where k like 'c:%'")).map(x => x.k); },
    async todas() { return (await kvQ("select distinct k from public.kv_hash")).map(x => x.k); },
    tipo: async () => "hash", get: async () => null, smembers: async () => [], lrange: async () => []
  };
}
function store() {
  if (process.env.DEV_DB_FILE) return fileStore();
  if (process.env.SUPABASE_DB_URL && process.env.KV_REDIS !== "1") return pgStore();
  const cfg = redisCfg();
  if (cfg) return redisStore(cfg);
  return null;
}

// Token da Meta colado em DIANA › Integrações (api/_meta.js): vale no lugar do da Vercel. Confere o Redis a cada 60 s.
let _metaAt = 0;
const _ENV0 = { t: process.env.META_ACCESS_TOKEN, c: process.env.META_AD_ACCOUNT }; // o que veio da Vercel
async function aplicaMeta(forca) {
  if (!forca && Date.now() - _metaAt < 60000) return; _metaAt = Date.now();
  try {
    const db = store(); if (!db) return; const c = await db.hgetall("meta:cfg");
    if (c && c.token) { process.env.META_ACCESS_TOKEN = c.token; if (c.conta) process.env.META_AD_ACCOUNT = c.conta; }
    else { if (_ENV0.t) process.env.META_ACCESS_TOKEN = _ENV0.t; else delete process.env.META_ACCESS_TOKEN; if (_ENV0.c) process.env.META_AD_ACCOUNT = _ENV0.c; else delete process.env.META_AD_ACCOUNT; }
  } catch (_) {}
}

// para o conector do Claude chamar as rotas do sistema por dentro, como o usuário logado
const cookieInterno = () => COOKIE + "=" + sessionToken("gerente");
// acesso de vendedor (tipo APP): vê só o que é dele
async function ehVendApp(req) { const s = leSessao(req); if (!s || s.papel !== "user") return false; const u = await leUsuario(s.uid).catch(() => null); return !!(u && u.tipo === "app"); }
async function bloqueiaVendApp(req, res) { if (await ehVendApp(req)) { send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } }); return true; } return false; }
// assinatura das mensagens que a equipe manda pelo CRM do app: "*Nome:*" em cima, com o nome do login (gerente = Paulo Cesar)
const tituloNome = s => String(s || "").trim().toLowerCase().replace(/(^|\s)(\S)/g, (m, e, c) => e + c.toUpperCase()).replace(/\s+(De|Da|Do|Das|Dos|E)\s+/g, x => x.toLowerCase());
async function nomeAssinatura(req) {
  const se = leSessao(req); if (!se) return null;
  if (se.uid) { const u = await leUsuario(se.uid).catch(() => null); if (u && u.nome) return tituloNome(u.nome); }
  if (se.papel === "gerente") return process.env.NOME_GERENTE || "Paulo Cesar";
  return null;
}
// VENDEDOR SÓ CRM (03/12/2026, regra do Paulo): cada lead aparece para quem atende; o vendedor que respondeu primeiro "fica com" a conversa e ela
// some da lista dos outros. Sem vendedor ("MIAMI PLACE" também conta como sem dono) = todos veem. O gerente não filtra nada e as conversas
// que o Paulo atende continuam visíveis para todos.
async function vendedorCrm(req) {
  const se = leSessao(req); if (!se || se.papel !== "user") return "";
  const u = await leUsuario(se.uid).catch(() => null); return u && u.tipo === "crm" && u.nome ? tituloNome(u.nome) : "";
}
const primeiroNome = s => String(s || "").trim().toLowerCase().split(/\s+/)[0];
function vendedorVe(donos, eu) {
  if (!eu) return true;
  const L = (Array.isArray(donos) ? donos.map(d => (d && d.name) || d) : String(donos || "").split(/,/)).map(s => String(s || "").trim()).filter(s => s && s.toLowerCase() !== "miami place");
  if (!L.length) return true;
  const me = primeiroNome(eu);
  return L.some(n => primeiroNome(n) === me);
}
const assina = (nome, texto) => { const t = String(texto || ""); if (!nome || !t.trim()) return t; const cab = "*" + nome + ":*"; return t.startsWith(cab) ? t : cab + "\n" + t; };
// dono do sistema: Paulo / acesso GERÊNCIA (cookie de gerente) ou automação com Bearer. Equipe e vendedores não.
const ehDono = req => ["gerente", "api"].includes(papelDe(req));
async function soDono(req, res) { if (ehDono(req)) return false; send(res, 403, { error: { code: "so_gerente", message: "Só o gerente pode fazer isso." } }); return true; }
module.exports = { bufLimite, crmPode, vendedorCrm, vendedorVe, ehDono, soDono, ehVendApp, nomeAssinatura, assina, tituloNome, bloqueiaVendApp, cookieInterno, hashChave, hashSenha, leUsuario, leSessao, send, readBody, authed, papelDe, requireAuth, sessionCookie, safeEq, store, aplicaMeta };

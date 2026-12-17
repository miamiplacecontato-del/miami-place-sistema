// GET: está logado? (devolve papel + telas) · POST {senha}: entra · DELETE: sai.
// POST /api/auth?acesso=1 {op,...}: gerência dos acessos da equipe (SÓ o gerente). Fica aqui para não criar outra função serverless.
const { send, readBody, authed, papelDe, leSessao, leUsuario, hashSenha, sessionCookie, safeEq, store } = require("./_lib");
const crypto = require("crypto");

// Qual papel a senha digitada abre: gerente (Paulo) ou equipe (loja). null = senha não confere.
function papelDaSenha(senha) {
  if (process.env.APP_PASSWORD && safeEq(senha, process.env.APP_PASSWORD)) return "gerente";
  if (process.env.APP_PASSWORD_EQUIPE && safeEq(senha, process.env.APP_PASSWORD_EQUIPE)) return "equipe";
  return null;
}
// Procura um acesso individual (criado na gerência) com essa senha. Devolve o usuário ou null.
async function achaUsuario(senha) {
  const db = store(); if (!db || !senha) return null;
  const alvo = hashSenha(senha);
  let todos = {};
  try { todos = await db.hgetall("usuarios"); } catch { return null; }
  for (const raw of Object.values(todos || {})) {
    let u; try { u = JSON.parse(raw); } catch { continue; }
    if (u && u.senhaHash && !u.bloqueado && safeEq(u.senhaHash, alvo)) return u;
  }
  return null;
}

/* ----- gerência dos acessos (só o gerente) ----- */
const id12 = () => crypto.randomBytes(6).toString("hex");
const slug = n => String(n || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 10) || "user";
const geraSenha = nome => slug(String(nome || "").trim().split(/\s+/)[0]) + "-" + String(crypto.randomInt(1000, 10000));
const limpaTelas = t => Array.isArray(t) ? [...new Set(t.map(String).filter(x => x && x.length < 60))].slice(0, 60) : [];
// Senha guardada cifrada (AES-256-GCM) para o gerente poder ver depois. A chave vem do segredo do servidor.
const chaveSenha = () => crypto.createHash("sha256").update("acesso-senha-v1:" + (process.env.SESSION_SECRET || process.env.APP_PASSWORD || "")).digest();
function cifra(t) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", chaveSenha(), iv), d = Buffer.concat([c.update(String(t), "utf8"), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString("base64")).join("."); }
function decifra(x) { try { const [iv, tag, d] = String(x).split(".").map(b => Buffer.from(b, "base64")), c = crypto.createDecipheriv("aes-256-gcm", chaveSenha(), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString("utf8"); } catch { return null; } }
const publico = u => ({ temSenha: !!u.senhaCif, id: u.id, nome: u.nome, tipo: (u.tipo === "gerencia" ? "gerencia" : u.tipo === "midias" ? "midias" : u.tipo === "crm" ? "crm" : u.tipo === "app" ? "app" : "site"), telas: u.telas || [], meta: +u.meta || 0, metaTipo: u.metaTipo === "loja" ? "loja" : "individual", mensagem: u.mensagem || "", criado: u.criado, ultimo: u.ultimo || null, bloqueado: !!u.bloqueado });
async function listaUsuarios(db) {
  const h = await db.hgetall("usuarios").catch(() => ({})), out = [];
  for (const raw of Object.values(h || {})) { try { out.push(JSON.parse(raw)); } catch {} }
  out.sort((a, b) => String(a.criado || "").localeCompare(String(b.criado || "")));
  return out;
}
// Criação de acesso reutilizável pelo conector do Claude (MCP). Devolve o acesso público + senha + link para mandar.
const LINK_APP = "https://gerencia-sucesso.vercel.app";
// 04/12/2026: acesso "SÓ CRM" tem dois links (computador e celular/app) e a mesma senha
const linksDe = u => u && u.tipo === "crm" ? { link: "https://diana-crm.vercel.app", link_celular: "https://diana-crm.vercel.app", link_computador: "https://diana.miamiplace.com.br" } : { link: LINK_APP };
async function acessoCriar({ nome, tipo, telas, meta, metaTipo, mensagem } = {}) {
  const db = store(); if (!db) throw new Error("Banco de acessos indisponível.");
  nome = String(nome || "").trim(); if (!nome) throw new Error("Informe o nome da pessoa.");
  const senha = geraSenha(nome);
  const u = { id: id12(), nome, tipo: tipo === "site" ? "site" : tipo === "gerencia" ? "gerencia" : tipo === "midias" ? "midias" : tipo === "crm" ? "crm" : "app", telas: limpaTelas(telas), meta: +meta || 0, metaTipo: metaTipo === "loja" ? "loja" : "individual", mensagem: String(mensagem || "").slice(0, 600), senhaHash: hashSenha(senha), senhaCif: cifra(senha), criado: new Date().toISOString(), ultimo: null, bloqueado: false };
  await db.hset("usuarios", u.id, JSON.stringify(u));
  return { usuario: publico(u), senha, ...linksDe(u) };
}
async function acessoLista() { const db = store(); if (!db) return []; return (await listaUsuarios(db)).map(publico); }
async function gerirAcessos(req, res) {
  if (!(await authed(req))) return send(res, 401, { error: { code: "unauthorized", message: "Faça login." } });
  if (!["gerente", "api"].includes(papelDe(req))) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente pode gerenciar acessos." } });
  const db = store();
  if (!db) return send(res, 503, { error: { code: "sem_banco", message: "Banco de acessos indisponível agora." } });
  const b = await readBody(req).catch(() => ({})), op = b.op || "listar";
  try {
    if (op === "listar") return send(res, 200, { usuarios: (await listaUsuarios(db)).map(publico) });
    if (op === "criar") {
      const nome = String(b.nome || "").trim();
      if (!nome) return send(res, 400, { error: { code: "sem_nome", message: "Digite o nome da pessoa." } });
      const senha = geraSenha(nome);
      const u = { id: id12(), nome, tipo: (b.tipo === "gerencia" ? "gerencia" : b.tipo === "midias" ? "midias" : b.tipo === "crm" ? "crm" : b.tipo === "app" ? "app" : "site"), telas: limpaTelas(b.telas), meta: +b.meta || 0, metaTipo: b.metaTipo === "loja" ? "loja" : "individual", mensagem: String(b.mensagem || "").slice(0, 600), senhaHash: hashSenha(senha), senhaCif: cifra(senha), criado: new Date().toISOString(), ultimo: null, bloqueado: false };
      await db.hset("usuarios", u.id, JSON.stringify(u));
      return send(res, 200, { usuario: publico(u), senha });
    }
    if (op === "editar") {
      const raw = await db.hget("usuarios", String(b.id || ""));
      if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Acesso não encontrado." } });
      const u = JSON.parse(raw);
      if (b.nome != null) u.nome = String(b.nome).trim() || u.nome;
      if (b.tipo != null) u.tipo = (b.tipo === "gerencia" ? "gerencia" : b.tipo === "midias" ? "midias" : b.tipo === "crm" ? "crm" : b.tipo === "app" ? "app" : "site");
      if (b.telas != null) u.telas = limpaTelas(b.telas);
      if (b.meta != null) u.meta = +b.meta || 0;
      if (b.metaTipo != null) u.metaTipo = b.metaTipo === "loja" ? "loja" : "individual";
      if (b.mensagem != null) u.mensagem = String(b.mensagem).slice(0, 600);
      if (b.bloqueado != null) u.bloqueado = !!b.bloqueado;
      await db.hset("usuarios", u.id, JSON.stringify(u));
      return send(res, 200, { usuario: publico(u) });
    }
    if (op === "senha") {
      const raw = await db.hget("usuarios", String(b.id || ""));
      if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Acesso não encontrado." } });
      const u = JSON.parse(raw), senha = geraSenha(u.nome);
      u.senhaHash = hashSenha(senha); u.senhaCif = cifra(senha);
      await db.hset("usuarios", u.id, JSON.stringify(u));
      return send(res, 200, { usuario: publico(u), senha });
    }
    if (op === "ver") {
      const raw = await db.hget("usuarios", String(b.id || ""));
      if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Acesso não encontrado." } });
      const u = JSON.parse(raw);
      return send(res, 200, { usuario: publico(u), senha: u.senhaCif ? decifra(u.senhaCif) : null, ...linksDe(u) });
    }
    if (op === "remover") { await db.hdel("usuarios", String(b.id || "")); return send(res, 200, { ok: true }); }
    return send(res, 400, { error: { code: "op", message: "Operação desconhecida." } });
  } catch (e) { return send(res, 500, { error: { code: "falha", message: e.message || "Falha ao gerenciar acessos." } }); }
}

// Muitas senhas erradas do mesmo endereço: bloqueia por 15 minutos. Se o banco do app falhar, o login continua funcionando.
const LIMITE = 10, JANELA = 15 * 60 * 1000;
const ipDe = req => String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
async function tentativas(db, ip) { try { const j = JSON.parse((await db.hget("auth:erros", ip)) || "null"); return j && Date.now() - j.t < JANELA ? j : { n: 0, t: Date.now() }; } catch { return { n: 0, t: Date.now() }; } }

// VERIFICAÇÃO EM 2 ETAPAS (17/12/2026, auditoria): a senha de GERENTE num aparelho novo pede também um código de 6 números
// que chega no WhatsApp pessoal do Paulo (mandado pelo número da loja). Aparelho confirmado fica lembrado por 180 dias.
// Se o WhatsApp da loja estiver fora do ar, entra só com a senha (para o Paulo nunca ficar trancado fora) e o fato fica registrado.
const PAULO_WA = "5512988459158@c.us", CONF_MS = 180 * 864e5;
const sha = x => crypto.createHash("sha256").update(String(x)).digest("hex");
const cookieDe = (req, n) => { const m = String(req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + n + "=([^;]+)")); return m ? m[1] : ""; };
async function aparelhoConfiavel(db, req) { const tk = cookieDe(req, "gs_conf"); if (!tk) return false; try { const j = JSON.parse((await db.hget("auth:conf", sha(tk))) || "null"); return !!(j && Date.now() - j.em < CONF_MS); } catch { return false; } }
async function duasEtapas(db, req, b) {
  if (process.env.VERCEL_ENV !== "production" || !db) return { ok: true };
  if (await aparelhoConfiavel(db, req)) return { ok: true };
  const ua = String(req.headers["user-agent"] || "").slice(0, 120);
  if (b.codigo && b.nonce) {
    const k = "n:" + sha(b.nonce), j = JSON.parse((await db.hget("auth:2fa", k).catch(() => null)) || "null");
    if (!j || Date.now() - j.em > 10 * 60000) return { erro: "O código venceu. Entre de novo para receber outro." };
    if (j.n >= 5) return { erro: "Muitos códigos errados. Entre de novo para receber outro." };
    if (!safeEq(String(b.codigo).replace(/\D/g, ""), j.cod)) { j.n++; await db.hset("auth:2fa", k, JSON.stringify(j)).catch(() => {}); return { erro: "Código errado." }; }
    await db.hdel("auth:2fa", k).catch(() => {});
    const tk = crypto.randomBytes(24).toString("hex"); await db.hset("auth:conf", sha(tk), JSON.stringify({ em: Date.now(), ua })).catch(() => {});
    return { ok: true, cookie: `gs_conf=${tk}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${CONF_MS / 1000}; Secure` };
  }
  const cod = String(crypto.randomInt(0, 1e6)).padStart(6, "0"), nonce = crypto.randomBytes(16).toString("hex");
  await db.hset("auth:2fa", "n:" + sha(nonce), JSON.stringify({ cod, em: Date.now(), n: 0 })).catch(() => {});
  let foi = false;
  try { const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}; const r = await require("./_dianamotor").waTexto(c, PAULO_WA, `🔐 Código para entrar no sistema Miami Phone: *${cod}*\n\nVale 10 minutos. Se não foi você tentando entrar, troque a senha de gerente.\nAparelho: ${ua.slice(0, 80)}`); foi = !!(r && r.ok); } catch (_) {}
  if (!foi) { await db.hset("auth:2fa", "semwhats:" + Date.now(), JSON.stringify({ ua, ip: ipDe(req) })).catch(() => {}); return { ok: true }; }
  return { pede: true, nonce };
}

module.exports = async (req, res) => {
  if (!process.env.APP_PASSWORD) return send(res, 500, { error: { code: "not_configured", message: "APP_PASSWORD não configurada no servidor." } });

  // Gerência dos acessos: POST /api/auth?acesso=1
  if (req.method === "POST" && new URL(req.url || "/", "http://x").searchParams.has("acesso")) return gerirAcessos(req, res);
  // Rastreador (08/12/2026): erros e passos de cada aparelho (grava até sem login) · op:"lista" só o gerente — api/_rastro.js
  if (req.method === "POST" && new URL(req.url || "/", "http://x").searchParams.has("rastro")) return require("./_rastro").rota(req, res);

  if (req.method === "GET") {
    if (!(await authed(req))) return send(res, 401, { ok: false, papel: null });
    const s = leSessao(req), out = { ok: true, papel: s ? s.papel : "api" };
    if (s && s.papel === "user") { const u = await leUsuario(s.uid); if (u) { out.uid = u.id; out.nome = u.nome; out.telas = Array.isArray(u.telas) ? u.telas : []; out.tipo = u.tipo === "app" ? "app" : u.tipo === "midias" ? "midias" : u.tipo === "crm" ? "crm" : "site"; out.meta = +u.meta || 0; out.metaTipo = u.metaTipo === "loja" ? "loja" : "individual"; out.mensagem = u.mensagem || ""; } }
    return send(res, 200, out);
  }

  if (req.method === "DELETE") return send(res, 200, { ok: true }, { "Set-Cookie": sessionCookie(null) });

  if (req.method === "POST") {
    const b = await readBody(req).catch(() => ({}));
    const db = store(), ip = ipDe(req), t = db ? await tentativas(db, ip) : { n: 0, t: Date.now() };
    if (t.n >= LIMITE) return send(res, 429, { error: { code: "bloqueado", message: "Muitas tentativas erradas. Espere 15 minutos." } });
    const senha = b.senha || "";
    let papel = papelDaSenha(senha), cookie = papel, resp = { ok: true, papel };
    if (!papel) {
      const u = await achaUsuario(senha);
      if (u) {
        if (u.tipo === "gerencia") { papel = "gerente"; cookie = { uid: u.id, ger: true }; resp = { ok: true, papel: "gerente", nome: u.nome, tipo: "gerencia" }; }
        else { papel = "user"; cookie = { uid: u.id }; resp = { ok: true, papel: "user", nome: u.nome, telas: Array.isArray(u.telas) ? u.telas : [], tipo: u.tipo === "app" ? "app" : u.tipo === "midias" ? "midias" : u.tipo === "crm" ? "crm" : "site", meta: +u.meta || 0, metaTipo: u.metaTipo === "loja" ? "loja" : "individual", mensagem: u.mensagem || "" };
        }
        if (db) { u.ultimo = new Date().toISOString(); db.hset("usuarios", u.id, JSON.stringify(u)).catch(() => {}); }
      }
    }
    if (!papel) {
      if (db) await db.hset("auth:erros", ip, JSON.stringify({ n: t.n + 1, t: t.t })).catch(() => {});
      await new Promise(r => setTimeout(r, 800)); // freia tentativas de adivinhar a senha
      return send(res, 401, { error: { code: "bad_password", message: "Senha errada." } });
    }
    let conf = null;
    if (cookie === "gerente") {
      const d = await duasEtapas(db, req, b);
      if (d.pede) return send(res, 200, { ok: false, precisaCodigo: true, nonce: d.nonce, mensagem: "Mandei um código de 6 números no seu WhatsApp." });
      if (d.erro) { if (db) await db.hset("auth:erros", ip, JSON.stringify({ n: t.n + 1, t: t.t })).catch(() => {}); return send(res, 401, { error: { code: "codigo", message: d.erro } }); }
      conf = d.cookie || null;
    }
    if (db && t.n) await db.hset("auth:erros", ip, JSON.stringify({ n: 0, t: Date.now() })).catch(() => {});
    return send(res, 200, resp, { "Set-Cookie": conf ? [sessionCookie(cookie), conf] : sessionCookie(cookie) });
  }

  send(res, 405, { error: { code: "method", message: "Método não permitido" } });
};

module.exports.acessoCriar = acessoCriar;
module.exports.acessoLista = acessoLista;

// RASTREADOR (Paulo, 08/12/2026): recebe o que public/rastro.js manda de cada aparelho (erros, chamadas que falharam,
// travamentos, tela branca, aberturas) e guarda em public.rastro. A DIANA › Rastreador lê por aqui (só o gerente).
// Rota: POST /api/auth?rastro=1 — fica no auth.js porque precisa gravar até na tela de login (sem sessão) e o plano
// Hobby só aceita 12 funções. Guarda 45 dias.
const { send, readBody, leSessao, leUsuario } = require("./_lib");

let esquemaOk = false;
const ESQ = `create table if not exists public.rastro (
  id bigserial primary key, em timestamptz not null default now(), tipo text, msg text, tela text,
  disp text, nav text, usuario text, versao text, sessao text, dados jsonb);
create index if not exists rastro_em on public.rastro (em desc);
create index if not exists rastro_sessao on public.rastro (sessao);`;
async function con() {
  const k = await require("./_mensagens").conecta();
  if (!esquemaOk) { await k.query(ESQ); await k.query("revoke all on public.rastro from anon, authenticated").catch(() => {}); esquemaOk = true; }
  return k;
}
const corta = (v, n) => { const s = String(v == null ? "" : v); return s.length > n ? s.slice(0, n) : s; };
const TIPOS = ["erro", "api", "lento", "travou", "arquivo", "tela branca", "console", "abriu", "aviso"];

async function quem(req) {
  const s = leSessao(req); if (!s) return "sem login";
  if (s.papel === "gerente") return "Paulo (gerente)";
  if (s.uid) { const u = await leUsuario(s.uid).catch(() => null); if (u && u.nome) return u.nome; }
  return s.papel || "?";
}

async function grava(req, res, b) {
  const L = Array.isArray(b.ev) ? b.ev.slice(0, 40) : [];
  if (!L.length) return send(res, 200, { ok: true });
  const d = b.disp && typeof b.disp === "object" ? b.disp : {}, u = await quem(req);
  const disp = corta(d.p || "Outro", 20);
  const nav = [d.nav, d.so && (disp === "Windows" ? "Windows " : disp === "Mac" ? "macOS " : "") + d.so, d.janela && "janela " + d.janela, d.app ? "app instalado" : "navegador"].filter(Boolean).join(" · ");
  const vals = [], p = [];
  for (const e of L) {
    if (!e || typeof e !== "object") continue;
    const tipo = TIPOS.includes(e.tipo) ? e.tipo : "aviso", dados = e.dados && typeof e.dados === "object" ? e.dados : {};
    if (tipo !== "abriu") { dados.ua = corta(d.ua, 300); dados.tela_px = corta(d.tela, 20); dados.online = d.online; }
    const em = Date.parse(e.em), quando = isFinite(em) && Math.abs(Date.now() - em) < 864e5 ? new Date(em).toISOString() : new Date().toISOString();
    const i = p.length;
    vals.push(`($${i + 1},$${i + 2},$${i + 3},$${i + 4},$${i + 5},$${i + 6},$${i + 7},$${i + 8},$${i + 9},$${i + 10}::jsonb)`);
    p.push(quando, tipo, corta(e.msg, 600), corta(e.tela, 200), disp, corta(nav, 200), corta(u, 80), corta(b.versao, 12), corta(b.sessao, 24), corta(JSON.stringify(dados), 8000));
  }
  if (!vals.length) return send(res, 200, { ok: true });
  const k = await con();
  try {
    await k.query("insert into public.rastro (em,tipo,msg,tela,disp,nav,usuario,versao,sessao,dados) values " + vals.join(","), p);
    if (Math.random() < 0.02) await k.query("delete from public.rastro where em < now() - interval '45 days'");
  } finally { await k.end().catch(() => {}); }
  send(res, 200, { ok: true });
}

async function lista(res, b) {
  const dias = Math.min(30, Math.max(1, +b.dias || 1)), w = ["em > now() - ($1::int * interval '1 day')"], p = [dias];
  const add = (sql, v) => { p.push(v); w.push(sql.replace("?", "$" + p.length)); };
  if (b.disp) add("disp = ?", corta(b.disp, 20));
  if (b.tipo === "problemas" || !b.tipo) w.push("tipo <> 'abriu'"); else if (b.tipo !== "tudo") add("tipo = ?", corta(b.tipo, 20));
  if (b.usuario) add("usuario = ?", corta(b.usuario, 80));
  if (b.sessao) add("sessao = ?", corta(b.sessao, 24));
  if (b.q) add("(msg ilike ? or tela ilike $X or usuario ilike $X or nav ilike $X)".replace(/\$X/g, "$" + (p.length + 1)), "%" + corta(b.q, 100) + "%");
  const W = w.join(" and "), k = await con();
  try {
    await k.query("begin transaction read only");
    const itens = (await k.query(`select id, em, tipo, msg, tela, disp, nav, usuario, versao, sessao, dados from public.rastro where ${W} order by em desc limit 300`, p)).rows;
    const resumo = (await k.query(`select tipo, msg, count(*)::int n, max(em) ultimo, array_agg(distinct disp) disps, array_agg(distinct usuario) usuarios from public.rastro where ${W} group by tipo, msg order by count(*) desc, max(em) desc limit 40`, p)).rows;
    const porDisp = (await k.query("select disp, count(*)::int n, (count(*) filter (where tipo <> 'abriu'))::int problemas, count(distinct sessao)::int sessoes from public.rastro where em > now() - ($1::int * interval '1 day') group by disp order by n desc", [dias])).rows;
    const usuarios = (await k.query("select usuario, count(*)::int n from public.rastro where em > now() - ($1::int * interval '1 day') group by usuario order by n desc limit 30", [dias])).rows;
    await k.query("commit");
    send(res, 200, { itens, resumo, porDisp, usuarios });
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}

async function rota(req, res) {
  try {
    const b = await readBody(req).catch(() => ({})) || {};
    if (b.op === "lista") {
      const s = leSessao(req);
      if (!s || s.papel !== "gerente") return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente vê o rastreador." } });
      return await lista(res, b);
    }
    return await grava(req, res, b);
  } catch (e) { send(res, 500, { error: { code: "rastro", message: String(e.message || e).slice(0, 200) } }); }
}
module.exports = { rota };

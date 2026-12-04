"use strict";
// RELATÓRIO DO INSTAGRAM PARA O MARKETING (03/12/2026, pedido do Paulo): "dia 1 a 3 deste mês × mesmo período do mês passado".
// Devolve os números lado a lado, os melhores posts, onde melhorar e um TEXTO pronto para colar no grupo do marketing (formato WhatsApp).
// O PDF é montado na tela (jsPDF) com o mesmo objeto. Dados: API oficial do Instagram (via _instaanalise.js), cache de 30 min no Redis.
const GK = require("./_gemkeys");
const I = require("./_instaanalise");
const { conta } = require("./_insta");

const DIA = 864e5, pad = n => String(n).padStart(2, "0");
const hojeBR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const ehDia = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const ini = d => Date.parse(d + "T00:00:00-03:00"), fimDia = d => Date.parse(d + "T23:59:59-03:00");
// mesmo dia do mês anterior (se o mês passado não tem esse dia, usa o último dia dele)
function mesAnterior(d) {
  const [a, m, di] = d.split("-").map(Number); let am = a, mm = m - 1; if (mm < 1) { mm = 12; am--; }
  const ult = new Date(Date.UTC(am, mm, 0)).getUTCDate(); return am + "-" + pad(mm) + "-" + pad(Math.min(di, ult));
}
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dm = d => +d.slice(8) + "/" + MES[+d.slice(5, 7) - 1];
function rotulo(de, ate) { return de === ate ? dm(de) : (de.slice(0, 7) === ate.slice(0, 7) ? "dia " + +de.slice(8) + " a " + +ate.slice(8) + " de " + MES[+de.slice(5, 7) - 1] : dm(de) + " a " + dm(ate)); }
const num = x => (+x || 0).toLocaleString("pt-BR");
const pct = (a, b) => (b ? Math.round((a - b) / b * 100) : null);
const seta = p => (p == null ? "🆕" : p > 0 ? "▲" : p < 0 ? "▼" : "➖");
const soma = (L, k) => L.reduce((a, p) => a + (+p[k] || 0), 0);
const media = (L, k) => (L.length ? Math.round(soma(L, k) / L.length) : 0);

function periodo(o) {
  const hoje = hojeBR();
  let de = ehDia(o.de) ? o.de : hoje.slice(0, 8) + "01", ate = ehDia(o.ate) ? o.ate : hoje;
  if (ate > hoje) ate = hoje; if (de > ate) de = ate;
  return { de, ate, deAnt: mesAnterior(de), ateAnt: mesAnterior(ate) };
}

function linhasDe(a, b) {
  const L = (k, nome, va, vb, tipo) => ({ k, nome, atual: va == null ? null : va, anterior: vb == null ? null : vb, tipo: tipo || "n", pct: va == null || vb == null ? null : pct(va, vb) });
  const cl = x => (x.website_clicks == null && x.profile_links_taps == null ? null : (x.website_clicks || 0) + (x.profile_links_taps || 0));
  const saldo = x => (x.seguiu == null ? null : (x.seguiu || 0) - (x.deixou || 0));
  const taxa = x => (x.reach ? Math.round((x.total_interactions || 0) / x.reach * 1000) / 10 : null);
  return [
    L("reach", "Alcance (contas)", a.reach, b.reach), L("views", "Visualizações", a.views, b.views),
    L("total_interactions", "Interações", a.total_interactions, b.total_interactions), L("likes", "Curtidas", a.likes, b.likes),
    L("comments", "Comentários", a.comments, b.comments), L("shares", "Compartilhamentos", a.shares, b.shares), L("saves", "Salvamentos", a.saves, b.saves),
    L("profile_views", "Visitas ao perfil", a.profile_views, b.profile_views), L("cliques", "Toques no link / botões do perfil", cl(a), cl(b)),
    L("seguiu", "Seguidores ganhos", a.seguiu, b.seguiu), L("deixou", "Deixaram de seguir", a.deixou, b.deixou), L("saldo", "Saldo de seguidores", saldo(a), saldo(b)),
    L("posts", "Posts no feed (com Reels)", a.posts, b.posts), L("reels", "Reels", a.reels, b.reels), L("stories", "Stories", a.stories, b.stories), L("stAlc", "Alcance médio por story", a.stories ? a.stReach : null, b.stories ? b.stReach : null), L("stViews", "Visualizações médias por story", a.stories ? a.stViews : null, b.stories ? b.stViews : null), L("stResp", "Respostas aos stories (direct)", a.stories == null ? null : a.stResp, b.stories == null ? null : b.stResp),
    L("alcPost", "Alcance médio por post", a.posts ? a.postsReach : null, b.posts ? b.postsReach : null), L("taxa", "Taxa de interação (interações ÷ alcance)", taxa(a), taxa(b), "%")
  ];
}

// onde melhorar, só com regra (sem IA): sempre sai, mesmo sem chave
function regras(R) {
  const g = k => R.linhas.find(l => l.k === k) || {}, M = [], P = [];
  const rc = g("reach"), ps = g("posts"), rl = g("reels"), sv = g("saves"), cl = g("cliques"), sd = g("saldo"), st = g("stories");
  if (rc.pct != null && rc.pct < 0) M.push(`Alcance ${Math.abs(rc.pct)}% menor que no mesmo período do mês passado (${num(rc.atual)} × ${num(rc.anterior)}). Voltar ao ritmo de posts e priorizar Reels, que alcançam gente nova.`);
  if (ps.atual != null && ps.anterior != null && ps.atual < ps.anterior) M.push(`Postou ${ps.atual} vez(es) no feed contra ${ps.anterior} no mesmo período do mês passado. Menos posts = menos alcance.`);
  if (rl.atual != null && rl.anterior != null && rl.atual < rl.anterior) M.push(`Reels: ${rl.atual} agora contra ${rl.anterior} no mesmo período do mês passado.`);
  if (st.atual != null && st.anterior != null && st.atual < st.anterior) M.push(`Stories: ${st.atual} contra ${st.anterior}. Story diário (bastidor, chegada de aparelho, oferta do dia) mantém a loja na frente de quem já segue.`);
  if (sd.atual != null && sd.atual < 0) M.push(`Perdeu mais seguidores do que ganhou (saldo ${sd.atual}). Misturar conteúdo útil e bastidor com as ofertas.`);
  if (sv.atual != null && rc.atual > 300 && sv.atual < rc.atual * 0.005) M.push("Poucos salvamentos. Conteúdo que a pessoa guarda (comparativo de modelos, dica de bateria, 'qual iPhone comprar') faz o Instagram entregar mais.");
  if (cl.atual === 0) M.push("Ninguém tocou no link do perfil. Chamar para o WhatsApp no fim de todo Reels e deixar o link no perfil em destaque.");
  const f = R.formatos.filter(x => x.n >= 1).sort((a, b) => b.reach - a.reach);
  if (f.length >= 2 && f[0].reach > f[f.length - 1].reach * 1.3) P.push(`Fazer mais ${f[0].nome}: alcança em média ${num(f[0].reach)} contas, contra ${num(f[f.length - 1].reach)} de ${f[f.length - 1].nome}.`);
  if (R.melhorDia) P.push(`Postar mais ${/^(domingo|sábado)$/.test(R.melhorDia) ? "no" : "na"} ${R.melhorDia}${R.melhorHora != null ? " por volta das " + R.melhorHora + "h" : ""}: é quando os posts da loja vão melhor.`);
  if (R.top[0]) P.push(`Repetir a fórmula do post de ${dm(R.top[0].data)} (${R.top[0].tipoNome}, ${num(R.top[0].reach)} de alcance).`);
  if (!M.length) M.push("Os números estão iguais ou melhores que no mesmo período do mês passado. O foco é manter o ritmo.");
  return { melhorar: M.slice(0, 5), plano: P.slice(0, 4) };
}

async function iaTexto(R) {
  if (!GK.tem()) return null;
  const resumo = { periodo: R.rotulo, comparado_com: R.rotuloAnt, numeros: R.linhas.map(l => ({ nome: l.nome, agora: l.atual, mes_passado: l.anterior, variacao_pct: l.pct })),
    melhores_posts: R.top.map(p => ({ tipo: p.tipoNome, data: p.data, alcance: p.reach, interacoes: p.inter, legenda: p.legenda.slice(0, 80) })),
    por_formato_nos_dois_periodos: R.formatos.map(f => ({ formato: f.nome, posts: f.n, alcance_medio: f.reach })), melhor_dia: R.melhorDia, melhor_hora: R.melhorHora };
  const pedido = `Você é o estrategista de Instagram da Miami Place (loja de iPhone lacrado e seminovo no Shopping Serramar, Caraguatatuba-SP). O objetivo do Instagram é gerar conversas no WhatsApp e vendas.
Abaixo, os números REAIS do Instagram @${R.conta.usuario}: período atual × mesmo período do mês passado.
${JSON.stringify(resumo)}
Escreva para o time de marketing, em português do Brasil, direto, curto e SÓ com base nesses números (não invente dado nem causa que os números não mostram; se faltar dado, diga que falta). Responda em JSON com:
{"destaque": "1 frase com o resultado mais importante do período, com número",
 "melhorar": ["3 a 4 pontos em que o marketing mais pode melhorar, cada um com o número que mostra o problema e o que fazer"],
 "plano": ["4 ações práticas para os próximos dias, com dia/formato/tema, ex.: 'Quinta 19h: Reels comparando iPhone 15 × 16'"]}
Sem markdown, sem asteriscos, sem emojis. Escreva porcentagem com o símbolo % (ex.: 504%), compare sempre com "o mesmo período do mês passado" e, onde o número do mês passado for nulo, diga que não há registro e não compare.`;
  try {
    const { r, j } = await GK.chama("gemini-3.5-flash-lite", { contents: [{ role: "user", parts: [{ text: pedido }] }], generationConfig: { responseMimeType: "application/json" } }, 50000);
    if (!r.ok) return null;
    const t = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || "").join("").trim(), o = JSON.parse(t.replace(/^```json|```$/g, "").trim());
    const L = v => (Array.isArray(v) ? v.map(x => String(x).replace(/[*_]/g, "").trim()).filter(Boolean) : []);
    return { destaque: String(o.destaque || "").replace(/[*_]/g, "").trim(), melhorar: L(o.melhorar).slice(0, 5), plano: L(o.plano).slice(0, 5) };
  } catch (_) { return null; }
}

function valor(l, v) { if (v == null) return "—"; return l.tipo === "%" ? String(v).replace(".", ",") + "%" : num(v); }

// o texto pronto para colar no grupo do WhatsApp (negrito com *…*)
function montaTexto(R) {
  const T = [];
  T.push(`📊 *INSTAGRAM @${R.conta.usuario} — Relatório do marketing*`);
  T.push(`📅 *${R.rotulo}* × ${R.rotuloAnt} (mesmo período do mês passado)`, "");
  if (R.destaque) T.push("⭐ " + R.destaque, "");
  T.push("*RESULTADOS*");
  const mostra = ["reach", "views", "total_interactions", "profile_views", "cliques", "saldo", "posts", "reels", "stories", "taxa"];
  for (const k of mostra) { const l = R.linhas.find(x => x.k === k); if (!l || l.atual == null) continue;
    T.push(`${seta(l.pct)} ${l.nome}: *${valor(l, l.atual)}*${l.anterior != null ? ` (mês passado: ${valor(l, l.anterior)}${l.pct != null ? ", " + (l.pct > 0 ? "+" : "") + l.pct + "%" : ""})` : ""}`); }
  T.push(`👥 Seguidores hoje: *${num(R.conta.seguidores)}*`, "");
  if (R.top.length) { T.push("*🏆 MELHORES POSTS DO PERÍODO*"); R.top.forEach((p, i) => T.push(`${i + 1}. ${p.tipoNome} de ${dm(p.data)}: ${num(p.reach)} de alcance, ${num(p.inter)} interações${p.link ? "\n" + p.link : ""}`)); T.push(""); }
  T.push("*⚠️ ONDE MELHORAR*"); R.melhorar.forEach(x => T.push("• " + x)); T.push("");
  if (R.plano.length) { T.push("*✅ PLANO DOS PRÓXIMOS DIAS*"); R.plano.forEach(x => T.push("• " + x)); T.push(""); }
  T.push(`_Gerado pela DIANA em ${new Date(Date.now() - 3 * 36e5).toISOString().slice(8, 10)}/${new Date(Date.now() - 3 * 36e5).toISOString().slice(5, 7)} às ${new Date(Date.now() - 3 * 36e5).toISOString().slice(11, 16)}. Hoje ainda está parcial na Meta._`);
  return T.join("\n");
}

async function relatorio(db, o = {}) {
  const p = periodo(o), chave = [p.de, p.ate, o.semIa ? "s" : "i"].join("|");
  if (!o.fresca) { const raw = await db.hget("ig:relatorio", chave).catch(() => null), c = raw ? JSON.parse(raw) : null; if (c && Date.now() - c.em < 30 * 60000) return { ...c, cache: true }; }
  const c = await conta(db); if (!c.igId) throw new Error((c.problemas || []).join(" · ") || "Instagram não conectado");
  const avisos = new Set(), iniA = ini(p.de), fimA = Math.min(fimDia(p.ate), Date.now()), iniB = ini(p.deAnt), fimB = Math.min(fimDia(p.ateAnt), iniB + (fimA - iniA)); // mesmo tamanho de janela (hoje ainda não acabou)
  const [tA, tB, P, sts] = await Promise.all([I.totais(c.igId, iniA, fimA, avisos), I.totais(c.igId, iniB, fimB, avisos), I.posts(c.igId, iniB - DIA, avisos, { paginas: 12, max: 600, so: t => (t >= iniA && t <= fimDia(p.ate)) || (t >= iniB && t <= fimB) }), I.stories(db, c.igId).catch(() => [])]);
  const noP = (L, a, b) => L.filter(x => { const t = Date.parse(x.ts); return t >= a && t <= b; });
  const pA = noP(P, iniA, fimDia(p.ate)), pB = noP(P, iniB, fimB), sA = noP(sts, iniA, fimDia(p.ate)), sB = noP(sts, iniB, fimB);
  const fecha = (t, L, S) => Object.assign(t, { posts: L.length, reels: L.filter(x => x.tipo === "reels").length, postsReach: media(L, "reach"), stories: S.length, stReach: media(S, "reach"), stViews: media(S, "views"), stResp: soma(S, "replies") });
  fecha(tA, pA, sA); fecha(tB, pB, sB);
  // os stories só existem na DIANA a partir de quando ela começou a guardar: antes disso não dá para comparar (não é "zero")
  const stDesde = +(await db.hget("ig:meta", "storiesDesde").catch(() => 0)) || Date.now(); if (stDesde - DIA > iniB) { tB.stories = null; avisos.add("stories antes de " + new Date(stDesde - DIA - 3 * 36e5).toISOString().slice(0, 10).split("-").reverse().join("/") + " não existem: a Meta apaga cada story em 24 h e a DIANA só começou a guardar nessa data"); }
  const NOMES = { reels: "Reels", carrossel: "Carrossel", foto: "Foto", video: "Vídeo" };
  const formatos = Object.keys(NOMES).map(k => { const L = P.filter(x => x.tipo === k); return { tipo: k, nome: NOMES[k], n: L.length, reach: media(L, "reach"), inter: media(L, "inter") }; });
  const sem = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"], porDia = Array.from({ length: 7 }, () => []), porHora = Array.from({ length: 24 }, () => []);
  for (const x of P) { const d = new Date(Date.parse(x.ts) - 3 * 36e5); porDia[d.getUTCDay()].push(x.reach); porHora[d.getUTCHours()].push(x.reach); }
  const med = L => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0);
  const bd = porDia.map((L, i) => ({ dia: sem[i], n: L.length, r: med(L) })).filter(x => x.n).sort((a, b) => b.r - a.r)[0], bh = porHora.map((L, h) => ({ h, n: L.length, r: med(L) })).filter(x => x.n).sort((a, b) => b.r - a.r)[0];
  const top = [...pA].sort((a, b) => b.reach - a.reach).slice(0, 3).map(x => ({ tipoNome: NOMES[x.tipo] || x.tipo, data: new Date(Date.parse(x.ts) - 3 * 36e5).toISOString().slice(0, 10), reach: x.reach, inter: x.inter, link: x.link, legenda: x.legenda }));
  const R = { em: Date.now(), de: p.de, ate: p.ate, deAnt: p.deAnt, ateAnt: p.ateAnt, rotulo: rotulo(p.de, p.ate), rotuloAnt: rotulo(p.deAnt, p.ateAnt),
    conta: { usuario: c.usuario, seguidores: c.seguidores, posts: c.posts }, linhas: linhasDe(tA, tB), top, formatos, melhorDia: bd && bd.dia, melhorHora: bh && bh.h, avisos: [...avisos].slice(0, 6) };
  const base = regras(R), ia = o.semIa ? null : await iaTexto(R);
  R.destaque = (ia && ia.destaque) || ""; R.melhorar = (ia && ia.melhorar.length ? ia.melhorar : base.melhorar); R.plano = (ia && ia.plano.length ? ia.plano : base.plano); R.porIA = !!ia;
  R.texto = montaTexto(R);
  await db.hset("ig:relatorio", chave, JSON.stringify(R)).catch(() => {});
  return R;
}

module.exports = { relatorio, periodo, mesAnterior };

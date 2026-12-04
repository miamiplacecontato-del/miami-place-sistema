"use strict";
const GK = require("./_gemkeys");
// INSTAGRAM · Análise da conta (crescimento, alcance, posts que deram bom, melhor horário, público) — compara o período
// atual com o anterior (ex.: esta semana × semana passada). Lê a API oficial (instagram_manage_insights) e guarda 20 min no Redis.
const { g, conta, fotoSeguidores } = require("./_insta");

const DIA = 864e5, TZ = 3 * 36e5;
const dLocal = ms => new Date(ms - TZ).toISOString().slice(0, 10);
const s = ms => Math.floor(ms / 1000);
const TOT = ["reach", "views", "accounts_engaged", "total_interactions", "likes", "comments", "shares", "saves", "profile_views", "website_clicks", "profile_links_taps"];

// número total de uma métrica no intervalo (tenta tudo junto; se a Meta recusar, vai uma por uma e anota a que falhou)
async function totais(igId, ini, fim, avisos) {
  const out = {}, le = j => { for (const m of j.data || []) out[m.name] = (m.total_value && m.total_value.value) || 0; };
  const base = { period: "day", metric_type: "total_value", since: s(ini), until: s(fim) };
  try { le(await g(igId + "/insights", { ...base, metric: TOT.join(",") })); }
  catch (_) { await Promise.all(TOT.map(async m => { try { le(await g(igId + "/insights", { ...base, metric: m })); } catch (e) { avisos.add(m + ": " + e.message); } })); }
  // seguiu × deixou de seguir
  try {
    const j = await g(igId + "/insights", { ...base, metric: "follows_and_unfollows", breakdown: "follow_type" });
    const r = ((((j.data || [])[0] || {}).total_value || {}).breakdowns || [{}])[0].results || [];
    for (const x of r) { const k = (x.dimension_values || [])[0]; if (k === "FOLLOWER") out.seguiu = x.value; else if (k === "NON_FOLLOWER") out.deixou = x.value; }
    out.seguiu = out.seguiu || 0; out.deixou = out.deixou || 0;
  } catch (e) { avisos.add("seguidores ganhos/perdidos: " + e.message); }
  return out;
}

// série diária (até 30 dias por chamada)
async function serie(igId, metric, ini, fim, avisos) {
  const m = {};
  for (let a = ini; a < fim; a += 30 * DIA) {
    try { const j = await g(igId + "/insights", { metric, period: "day", since: s(a), until: s(Math.min(fim, a + 30 * DIA)) });
      for (const v of (((j.data || [])[0] || {}).values || [])) m[dLocal(Date.parse(v.end_time) - DIA)] = v.value || 0; }
    catch (e) { avisos.add(metric + " por dia: " + e.message); break; }
  }
  return m;
}

// posts recentes (até 90 dias / 60 posts) com os números de cada um
const MI = { REELS: ["reach", "views", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time"], FEED: ["reach", "views", "saved", "shares", "total_interactions"] };
async function posts(igId, desde, avisos, o = {}) {
  const L = []; let after = "";
  for (let i = 0; i < (o.paginas || 3) && L.length < (o.max || 60); i++) {
    const j = await g(igId + "/media", { fields: "id,caption,media_type,media_product_type,timestamp,like_count,comments_count,permalink,thumbnail_url,media_url", limit: "30", ...(after ? { after } : {}) });
    L.push(...(j.data || [])); after = (j.paging && j.paging.cursors && j.paging.next && j.paging.cursors.after) || "";
    if (!after || Date.parse((L[L.length - 1] || {}).timestamp) < desde) break;
  }
  const alvo = o.so ? L.filter(p => o.so(Date.parse(p.timestamp))) : L.filter((p, i) => i < 12 || Date.parse(p.timestamp) >= desde); // o.so: só lê os números dos posts das janelas pedidas (relatório)
  for (let i = 0; i < alvo.length; i += 8) await Promise.all(alvo.slice(i, i + 8).map(async p => {
    const lista = p.media_product_type === "REELS" ? MI.REELS : MI.FEED;
    const le = j => { for (const m of j.data || []) p["_" + m.name] = (m.values && m.values[0] && m.values[0].value) || (m.total_value && m.total_value.value) || 0; };
    try { le(await g(p.id + "/insights", { metric: lista.join(",") })); }
    catch (_) { try { le(await g(p.id + "/insights", { metric: "reach,saved,shares,total_interactions" })); } catch (e) { avisos.add("números do post: " + e.message); } }
  }));
  return alvo.map(p => {
    const tipo = p.media_product_type === "REELS" ? "reels" : p.media_product_type === "STORY" ? "story" : p.media_type === "CAROUSEL_ALBUM" ? "carrossel" : p.media_type === "VIDEO" ? "video" : "foto";
    const reach = p._reach || 0, inter = p._total_interactions || ((p.like_count || 0) + (p.comments_count || 0) + (p._saved || 0) + (p._shares || 0));
    return { id: p.id, tipo, ts: p.timestamp, legenda: String(p.caption || "").slice(0, 160), link: p.permalink || "", thumb: p.thumbnail_url || p.media_url || "",
      reach, views: p._views || 0, likes: p.like_count || 0, comments: p.comments_count || 0, saved: p._saved || 0, shares: p._shares || 0, inter,
      assistido: p._ig_reels_avg_watch_time ? Math.round(p._ig_reels_avg_watch_time / 100) / 10 : 0, taxa: reach ? Math.round(inter / reach * 1000) / 10 : 0 };
  });
}

// público: cidades, idade, gênero (guarda 12 h — muda devagar)
async function publico(db, igId, avisos) {
  const raw = await db.hget("ig:pub", "v").catch(() => null), c = raw ? JSON.parse(raw) : null;
  if (c && Date.now() - c.em < 12 * 36e5) return c;
  const out = { em: Date.now() };
  await Promise.all([["cidade", "city"], ["idade", "age"], ["genero", "gender"]].map(async ([k, b]) => {
    try { const j = await g(igId + "/insights", { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", breakdown: b });
      out[k] = ((((j.data || [])[0] || {}).total_value || {}).breakdowns || [{}])[0].results.map(x => [(x.dimension_values || [])[0], x.value]).sort((a, b) => b[1] - a[1]); }
    catch (e) { out[k] = []; avisos.add("público (" + k + "): " + e.message); }
  }));
  try { const j = await g(igId + "/insights", { metric: "online_followers", period: "lifetime", since: s(Date.now() - 2 * DIA), until: s(Date.now()) });
    const v = ((((j.data || [])[0] || {}).values || []).filter(x => x.value && Object.keys(x.value).length).pop() || {}).value;
    // a Meta manda as horas no fuso do Pacífico (UTC-8/-7); converte para Brasília (UTC-3) somando 5 h
    if (v) { out.online = Array(24).fill(0); for (const [h, n] of Object.entries(v)) out.online[(+h + 5) % 24] = n; }
  } catch (_) {}
  await db.hset("ig:pub", "v", JSON.stringify(out)).catch(() => {});
  return out;
}

// stories: só vivem 24 h na API, então a DIANA guarda cada um que vê (ig:stories) para somar no período
async function stories(db, igId) {
  await db.hsetnx("ig:meta", "storiesDesde", String(Date.now())).catch(() => {});
  try {
    const j = await g(igId + "/stories", { fields: "id,media_type,timestamp,permalink,thumbnail_url,media_url" });
    await Promise.all((j.data || []).map(async st => {
      let n = {}; try { const r = await g(st.id + "/insights", { metric: "reach,views,replies,shares,total_interactions" }); for (const m of r.data || []) n[m.name] = (m.values && m.values[0] && m.values[0].value) || 0; } catch (_) {}
      await db.hset("ig:stories", st.id, JSON.stringify({ id: st.id, ts: st.timestamp, thumb: st.thumbnail_url || st.media_url || "", reach: n.reach || 0, views: n.views || 0, replies: n.replies || 0, shares: n.shares || 0 }));
    }));
  } catch (_) {}
  return Object.values((await db.hgetall("ig:stories").catch(() => ({}))) || {}).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).filter(Boolean);
}

const soma = (L, k) => L.reduce((a, p) => a + (+p[k] || 0), 0);
const media = (L, k) => L.length ? Math.round(soma(L, k) / L.length) : 0;
const pct = (a, b) => b ? Math.round((a - b) / b * 100) : (a ? 100 : 0);
const n = x => (+x || 0).toLocaleString("pt-BR");
const SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function dicas(R) {
  const A = R.atual, B = R.anterior, D = [], nome = R.dias === 7 ? "semana passada" : "o período anterior";
  if (A.reach != null && B.reach) D.push(A.reach >= B.reach ? `📈 O alcance subiu ${pct(A.reach, B.reach)}% em relação ${R.dias === 7 ? "à" : "a"} ${nome} (${n(A.reach)} contas).` : `📉 O alcance caiu ${Math.abs(pct(A.reach, B.reach))}% em relação ${R.dias === 7 ? "à" : "a"} ${nome}. ${A.posts < B.posts ? `Você postou menos (${A.posts} × ${B.posts}).` : "Vale testar mais Reels e ganchos mais fortes nos 3 primeiros segundos."}`);
  const liq = (A.seguiu || 0) - (A.deixou || 0);
  if (A.seguiu != null) D.push(liq >= 0 ? `👥 Ganhou ${n(A.seguiu)} seguidores e perdeu ${n(A.deixou)}: saldo de +${n(liq)}.` : `⚠️ Perdeu mais seguidores (${n(A.deixou)}) do que ganhou (${n(A.seguiu)}). Posts de oferta seguida cansam; misture com bastidores e prova social.`);
  if (R.stories && R.stories.total) D.push(R.stories.porDia >= 3 ? `📲 ${String(R.stories.porDia).replace(".", ",")} stories por dia em média, cada um vendo ${n(R.stories.reach)} contas. Bom ritmo.` : `📲 Só ${String(R.stories.porDia).replace(".", ",")} story(s) por dia. Para loja, o ideal é 5 a 10 por dia (chegada de aparelho, cliente retirando, bastidor, caixinha de pergunta).`);
  const pd = R.dias / 7, porSem = Math.round(A.posts / pd * 10) / 10;
  D.push(porSem >= 4 ? `✅ Ritmo bom: ${porSem} posts por semana.` : !A.posts ? `🗓 Nenhum post no feed ${R.dias === 7 ? "nesta semana" : "no período"}${A.stories ? ` (só ${A.stories} stories)` : ""}. Reels no feed é o que mais traz gente nova.` : `🗓 Só ${porSem} post(s) por semana. O ideal para loja é 4 a 5 no feed + stories todo dia. Use a Agenda para deixar a semana pronta.`);
  const F = R.formatos.filter(f => f.n >= 2).sort((a, b) => b.reach - a.reach);
  if (F.length >= 2 && F[0].reach > F[F.length - 1].reach * 1.3) D.push(`🎬 ${F[0].nome} alcança em média ${n(F[0].reach)} contas, ${(Math.round(F[0].reach / Math.max(1, F[F.length - 1].reach) * 10) / 10).toLocaleString("pt-BR")}× mais que ${F[F.length - 1].nome} (${n(F[F.length - 1].reach)}). Priorize ${F[0].nome}.`);
  const top = [...R.posts].filter(p => Date.parse(p.ts) >= R.periodo.ini).sort((a, b) => b.reach - a.reach)[0];
  if (top) D.push(`🏆 O post que mais deu resultado no período foi ${top.tipo === "reels" ? "o Reels" : top.tipo === "carrossel" ? "o carrossel" : "o post"} de ${new Date(top.ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}: ${n(top.reach)} contas e ${n(top.inter)} interações. Faça outro no mesmo estilo.`);
  if (R.melhorDia) D.push(`⏰ Seus posts vão melhor ${/^(domingo|sábado)$/.test(R.melhorDia) ? "no" : "na"} ${R.melhorDia}${R.melhorHora != null ? (R.publico && R.publico.online ? ` e o público está mais online por volta das ${R.melhorHora}h` : `, saindo por volta das ${R.melhorHora}h`) : ""}.`);
  const sv = soma(R.posts, "saved"), sh = soma(R.posts, "shares"), rc = soma(R.posts, "reach");
  if (rc > 500) D.push(sv + sh < rc * 0.01 ? "💾 Poucos salvamentos e compartilhamentos. Conteúdo útil (comparativo de modelos, dica de bateria, 'qual iPhone comprar') faz as pessoas salvarem e o Instagram entrega mais." : `💾 ${n(sv)} salvamentos e ${n(sh)} compartilhamentos: o conteúdo está sendo útil. Continue nesse caminho.`);
  if (A.website_clicks != null || A.profile_links_taps != null) { const cl = (A.website_clicks || 0) + (A.profile_links_taps || 0); D.push(cl ? `🔗 ${n(cl)} toques no link/botões do perfil no período.` : "🔗 Ninguém tocou no link do perfil. Coloque o WhatsApp na bio e chame para ele na legenda."); }
  return D;
}

// totais de períodos longos (> 30 dias): a Meta só aceita até 30 dias por pedido, então soma em blocos
async function totaisLongo(igId, ini, fim, avisos) {
  if (fim - ini <= 30 * DIA + 6e4) return totais(igId, ini, fim, avisos);
  const out = {}; for (let a = ini; a < fim; a += 30 * DIA) { const p = await totais(igId, a, Math.min(fim, a + 30 * DIA), avisos); for (const [k, v] of Object.entries(p)) out[k] = (out[k] || 0) + (+v || 0); }
  avisos.add("período maior que 30 dias: alcance e contas engajadas somados em blocos de 30 dias (a mesma pessoa pode contar mais de uma vez)");
  return out;
}

async function analise(db, o = {}) {
  // período escolhido (relatório completo em PDF, 04/12/2026): de/ate em AAAA-MM-DD; o anterior é o mesmo número de dias logo antes
  const ehD = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ""));
  const cu = ehD(o.de) && ehD(o.ate) ? (o.de <= o.ate ? [o.de, o.ate] : [o.ate, o.de]) : null;
  const iniC = cu ? Date.parse(cu[0] + "T00:00:00-03:00") : 0, fimC = cu ? Math.min(Date.now(), Date.parse(cu[1] + "T00:00:00-03:00") + DIA) : 0;
  if (cu && fimC <= iniC) throw new Error("Período inválido");
  const dias = cu ? Math.max(1, Math.round((fimC - iniC) / DIA)) : [7, 14, 30].includes(+o.dias) ? +o.dias : 7, chave = cu ? "p" + cu[0] + "_" + cu[1] : "d" + dias;
  if (!o.fresca) { const raw = await db.hget("ig:analise", chave).catch(() => null), c = raw ? JSON.parse(raw) : null; if (c && Date.now() - c.em < 20 * 60000) return { ...c, cache: true }; }
  const c = await conta(db); if (!c.igId) throw new Error((c.problemas || []).join(" · ") || "Instagram não conectado");
  try { await fotoSeguidores(db, c); } catch (_) {}
  const avisos = new Set(), fim = cu ? fimC : Date.now(), ini = cu ? iniC : fim - dias * DIA, iniAnt = cu ? ini - dias * DIA : ini - dias * DIA, agora = Date.now();
  const [atual, anterior, reachS, reachAntS, segS, P, pub, sts] = await Promise.all([
    totaisLongo(c.igId, ini, fim, avisos), totaisLongo(c.igId, iniAnt, ini, avisos),
    serie(c.igId, "reach", ini, fim, avisos), serie(c.igId, "reach", iniAnt, ini, avisos),
    cu ? (fim > agora - 29 * DIA ? serie(c.igId, "follower_count", Math.max(ini, agora - 29 * DIA), fim, avisos) : {}) : serie(c.igId, "follower_count", fim - 30 * DIA, fim, avisos),
    cu ? posts(c.igId, iniAnt, avisos, { paginas: 12, max: 400, so: t => t >= iniAnt && t < fim }) : posts(c.igId, Math.min(iniAnt, fim - 90 * DIA), avisos), publico(db, c.igId, avisos), stories(db, c.igId)
  ]);
  const noP = (L, a, b) => L.filter(p => { const t = Date.parse(p.ts); return t >= a && t < b; });
  const pA = noP(P, ini, fim), pB = noP(P, iniAnt, ini), sA = noP(sts, ini, fim), sB = noP(sts, iniAnt, ini);
  Object.assign(atual, { posts: pA.length, postsReach: media(pA, "reach"), postsInter: media(pA, "inter"), stories: sA.length, storiesReach: media(sA, "reach") });
  Object.assign(anterior, { posts: pB.length, postsReach: media(pB, "reach"), postsInter: media(pB, "inter"), stories: sB.length, storiesReach: media(sB, "reach") });
  // por formato (todos os posts lidos, até 90 dias)
  const NOMES = { reels: "Reels", carrossel: "Carrossel", foto: "Foto", video: "Vídeo" };
  const formatos = Object.keys(NOMES).map(k => { const L = P.filter(p => p.tipo === k); return { tipo: k, nome: NOMES[k], n: L.length, reach: media(L, "reach"), inter: media(L, "inter"), taxa: L.length ? Math.round(L.reduce((a, p) => a + p.taxa, 0) / L.length * 10) / 10 : 0 }; }).filter(f => f.n);
  // melhor dia da semana e horário (pelos posts)
  const sem = Array.from({ length: 7 }, () => []), hor = Array.from({ length: 24 }, () => []);
  for (const p of P) { const d = new Date(Date.parse(p.ts) - TZ); sem[d.getUTCDay()].push(p.reach); hor[d.getUTCHours()].push(p.reach); }
  const med = L => L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : 0;
  const semana = sem.map((L, i) => ({ dia: SEM[i], n: L.length, reach: med(L) })), horas = hor.map((L, h) => ({ h, n: L.length, reach: med(L) }));
  const bd = semana.filter(x => x.n).sort((a, b) => b.reach - a.reach)[0];
  const on = pub.online, melhorHora = on ? on.indexOf(Math.max(...on)) : (horas.filter(x => x.n).sort((a, b) => b.reach - a.reach)[0] || {}).h;
  // séries do gráfico
  const eixo = [], eixoAnt = []; if (cu) { for (let k = 0; k < dias && ini + k * DIA < fim; k++) { eixo.push(dLocal(ini + k * DIA + 36e5)); eixoAnt.push(dLocal(ini - (dias - k) * DIA + 36e5)); } } else for (let i = dias; i >= 1; i--) { eixo.push(dLocal(fim - i * DIA)); eixoAnt.push(dLocal(ini - i * DIA)); } // termina ontem: a Meta só fecha o dia depois
  const segHist = Object.entries((await db.hgetall("ig:seg").catch(() => ({}))) || {}).map(([d, v]) => [d, +v]).sort((a, b) => a[0].localeCompare(b[0])).slice(-120);
  const R = { em: Date.now(), dias, de: cu ? cu[0] : null, ate: cu ? cu[1] : null, formatosDoPeriodo: !!cu, periodo: { ini, fim, iniAnt },
    conta: { usuario: c.usuario, foto: c.foto, seguidores: c.seguidores, posts: c.posts },
    atual, anterior,
    serie: { dias: eixo, reach: eixo.map(d => reachS[d] || 0), reachAnt: eixoAnt.map(d => reachAntS[d] || 0) },
    novosPorDia: Object.entries(segS).sort((a, b) => a[0].localeCompare(b[0])),
    segHist, posts: P, formatos, semana, horas, melhorDia: bd && bd.dia, melhorHora,
    publico: { cidade: (pub.cidade || []).slice(0, 8), idade: pub.idade || [], genero: pub.genero || [], online: pub.online || null },
    auto: await resumoAuto(db, ini, iniAnt, cu ? fim : Infinity),
    avisos: [...avisos].slice(0, 8) };
  // stories: quantos por dia, alcance e respostas (a DIANA guarda desde storiesDesde)
  const desde = +(await db.hget("ig:meta", "storiesDesde").catch(() => 0)) || Date.now(), diasA = Math.max(1, Math.min(dias, (fim - Math.max(ini, desde)) / DIA)), diasB = Math.max(0, Math.min(dias, (ini - Math.max(iniAnt, desde)) / DIA));
  const porDiaS = (cu ? eixo : eixo.concat(dLocal(fim))).map(d => [d, sA.filter(x => dLocal(Date.parse(x.ts)) === d).length]);
  R.stories = { desde, total: sA.length, porDia: Math.round(sA.length / diasA * 10) / 10, porDiaAnt: diasB >= 1 ? Math.round(sB.length / diasB * 10) / 10 : null, reach: media(sA, "reach"), views: media(sA, "views"), replies: soma(sA, "replies"), shares: soma(sA, "shares"), reachAnt: media(sB, "reach"), dias: porDiaS, completo: desde <= ini };
  R.feedPorDia = Math.round(pA.length / dias * 10) / 10;
  R.dicas = dicas(R);
  await db.hset("ig:analise", chave, JSON.stringify(R)).catch(() => {});
  return R;
}

// quanto as automações do Instagram trabalharam no período
async function resumoAuto(db, ini, iniAnt, fim = Infinity) {
  try { const L = JSON.parse((await db.hget("ig:autolog", "v")) || "[]"); const c = (a, b, t) => L.filter(x => x.ok && x.em >= a && x.em < b && x.tipo === t).length;
    return { coment: c(ini, fim, "comentario"), direct: c(ini, fim, "direct"), comentAnt: c(iniAnt, ini, "comentario"), directAnt: c(iniAnt, ini, "direct") }; } catch (_) { return null; }
}

// análise escrita pela IA (Gemini), como a do atendimento
async function analiseIA(db, o = {}) {
  if (!GK.tem()) throw new Error("Sem chave da IA");
  const R = await analise(db, { dias: o.dias });
  const chave = "ia" + R.dias, raw = await db.hget("ig:analise", chave).catch(() => null), c = raw ? JSON.parse(raw) : null;
  if (c && c.base === R.em && !o.fresca) return c;
  const resumo = { periodo_dias: R.dias, seguidores: R.conta.seguidores, atual: R.atual, anterior: R.anterior, formatos: R.formatos, melhor_dia: R.melhorDia, melhor_hora: R.melhorHora,
    posts_do_periodo: R.posts.filter(p => Date.parse(p.ts) >= R.periodo.ini).map(p => ({ tipo: p.tipo, data: p.ts.slice(0, 10), legenda: p.legenda.slice(0, 90), alcance: p.reach, views: p.views, curtidas: p.likes, comentarios: p.comments, salvos: p.saved, compart: p.shares, taxa_engaj: p.taxa })),
    publico_cidades: R.publico.cidade.slice(0, 5), idade: R.publico.idade.slice(0, 4), genero: R.publico.genero };
  const pedido = `Você é estrategista de Instagram da Miami Place (loja de iPhone lacrado e seminovo no Shopping Serramar, Caraguatatuba-SP; o objetivo do Instagram é gerar conversas no WhatsApp e vendas). O dono não é técnico.
Dados reais do Instagram @${R.conta.usuario} (período atual × anterior de ${R.dias} dias):
${JSON.stringify(resumo)}
Escreva em português do Brasil, direto e curto, em texto simples (sem markdown, sem asteriscos), com estas 4 partes e títulos em MAIÚSCULAS:
COMO FOI (3 frases com os números que mais importam, comparando com o período anterior)
O QUE DEU CERTO (2 a 3 itens, citando o post/formato)
O QUE PRECISA MELHORAR (2 a 3 itens)
PLANO DA PRÓXIMA SEMANA (5 ações práticas com dia e formato: ex. "Terça 19h: Reels comparando iPhone 15 × 16")`;
  const { r, j } = await GK.chama("gemini-3.5-flash-lite", { contents: [{ role: "user", parts: [{ text: pedido }] }] }, 50000); if (!r.ok) throw new Error((j.error && j.error.message) || "IA ocupada");
  const texto = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || "").join("").replace(/\*\*/g, "").trim();
  const out = { base: R.em, em: Date.now(), texto };
  await db.hset("ig:analise", chave, JSON.stringify(out)).catch(() => {});
  return out;
}

module.exports = { stories, analise, analiseIA, totais, posts };

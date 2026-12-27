// Anúncios do Facebook/Instagram (aba Ads do app).
// Fonte 1 (tempo real): API do Meta com META_ACCESS_TOKEN (ads_read para ver, ads_management para pausar e mudar orçamento). META_AD_ACCOUNT (ex: 886936090833264) é opcional: sem ela usa a 1ª conta que a chave enxerga.
// Fonte 2 (reserva): Windsor.ai com WINDSOR_API_KEY. No plano grátis do Windsor os números chegam com atraso (atualiza 1x por dia).
// Rotas: ver o comentário em cima do module.exports (painel, detalhe da campanha, ligar/pausar, orçamento). Mexer precisa de ads_management.
const { send, readBody, requireAuth, store } = require("./_lib");

const TZ = "America/Sao_Paulo";
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const somaDias = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
function intervalo(per) {
  const h = hoje();
  if (per === "ontem") return [somaDias(h, -1), somaDias(h, -1)];
  if (per === "7d") return [somaDias(h, -6), h];
  if (per === "mes") return [h.slice(0, 8) + "01", h];
  return [h, h];
}
const CONV = "onsite_conversion.messaging_conversation_started_7d";
const n = x => +x || 0;
// CTR em %, CPC/CPM em reais, conversas = conversas iniciadas no WhatsApp/Direct
function fecha(o) {
  o.ctr = o.impr ? (o.clicks / o.impr) * 100 : 0; o.cpc = o.clicks ? o.spend / o.clicks : 0; o.cpm = o.impr ? (o.spend / o.impr) * 1000 : 0;
  o.cpconv = o.conv ? o.spend / o.conv : 0; if (o.reach) o.freq = o.impr / o.reach; return o;
}

/* ---------- Meta (tempo real) ---------- */
const VER = () => process.env.META_API_VERSION || "v23.0";

// histórico das conversas guardado no banco da DIANA (vem do DataCrazy quando a qualidade lê a conversa): abrir fica instantâneo
let histOk = false;
async function histCon() { const k = await require("./_mensagens").conecta(); if (!histOk) { await k.query("create table if not exists public.conv_hist (id text primary key, tel text not null, criado_em timestamptz not null, cliente boolean, interna boolean, texto text, anexos jsonb, salvo_em timestamptz default now())"); await k.query("create index if not exists conv_hist_tel on public.conv_hist (right(tel,8), criado_em)"); await k.query("revoke all on public.conv_hist from anon, authenticated").catch(() => {}); histOk = true; } return k; }
async function histSalva(tel, M) {
  if (!process.env.SUPABASE_DB_URL || !M || !M.length) return; const k = await histCon();
  try { const v = [], p = []; M.slice(0, 300).forEach((m, i) => { p.push(`($${i * 7 + 1},$${i * 7 + 2},$${i * 7 + 3},$${i * 7 + 4},$${i * 7 + 5},$${i * 7 + 6},$${i * 7 + 7})`); v.push(String(m.id), String(tel), m.createdAt, !!m.received, !!m.isInternal, String(m.body || "").slice(0, 20000), JSON.stringify(m.attachments || [])); });
    await k.query(`insert into public.conv_hist (id, tel, criado_em, cliente, interna, texto, anexos) values ${p.join(",")} on conflict (id) do update set texto = excluded.texto, anexos = excluded.anexos`, v);
  } finally { await k.end().catch(() => {}); }
}
async function histLe(tel) {
  if (!process.env.SUPABASE_DB_URL) return null; const k = await histCon();
  try { return (await k.query("select criado_em, cliente, interna, texto, anexos from public.conv_hist where right(tel,8)=$1 order by criado_em asc limit 400", [String(tel).replace(/\D/g, "").slice(-8)])).rows; } finally { await k.end().catch(() => {}); }
}

// ---------- QUALIDADE DOS LEADS POR ANÚNCIO ----------
// Para cada conversa que veio de anúncio: o cliente respondeu? conversou? perguntou de modelo/preço/pagamento/troca/visita? comprou?
// Lê a conversa inteira no DataCrazy (aos poucos, guardando o resultado 3 h no Redis) e soma por anúncio.
const Q_AUTO = /bem-?vind|como (vc|voc[eê]) se chama|um consultor entrar|qual (o )?seu nome|obrigad[oa] pelo contato|em breve (um|nossa)/i;
const Q_CAT = [
  ["modelo", /\b(iphone|ipad|apple ?watch|airpods?|macbook)\b|\b(1[1-7]|xr|se)\s?(pro\s?max|pro|plus|mini|e)\b|\b(64|128|256|512)\s?gb|\b1\s?tb\b/i],
  ["preço", /valor|pre[çc]o|quanto (t[aá]|est[aá]|custa|fica|sai)|\bcusta\b|or[çc]amento|tabela/i],
  ["pagamento", /parcel|\d+\s?x\b|vezes|cart[aã]o|\bpix\b|[àa] vista|entrada|boleto|financ|juros/i],
  ["troca", /\btroca|meu (iphone|celular|aparelho)|aparelho usado|dar (o meu|na troca)|avalia/i],
  ["visita", /endere[çc]o|onde fica|localiza|hor[aá]rio|abre|fecha (que|às)|shopping|ir a[ií]|passar a[ií]|visitar/i],
  ["fechamento", /reserv|separa|vou (levar|querer|comprar|fechar|passar)|quero (comprar|fechar|esse|o de)|fechado|pode separar|manda o pix|como (fa[çc]o|pago)/i]
];
function analisaConversa(M) {
  const ms = (M || []).filter(m => !m.isInternal && !m.deleted).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const cli = ms.filter(m => m.received), loja = ms.filter(m => !m.received);
  const out = { cli: cli.length, loja: loja.length, respondeu: false, cats: [], tResp: null, audio: 0, primeira: "", ultima: ms.length ? ms[ms.length - 1].createdAt : null };
  if (!cli.length) return out;
  const t0 = Date.parse(cli[0].createdAt); out.primeira = String(cli[0].body || "").slice(0, 140);
  const l0 = loja.find(m => Date.parse(m.createdAt) >= t0); if (l0) out.respondeu = cli.some(m => Date.parse(m.createdAt) > Date.parse(l0.createdAt));
  const humano = loja.find(m => Date.parse(m.createdAt) - t0 > 20000 && !Q_AUTO.test(m.body || "") && ((m.body || "").trim() || (m.attachments || []).length));
  if (humano) out.tResp = require("./_analise").minutosLoja(t0, Date.parse(humano.createdAt));
  const txt = cli.map(m => m.body || "").join(" \n ");
  out.audio = cli.filter(m => (m.attachments || []).some(a => /AUDIO|audio|ptt/.test(a.type || a.mimeType || ""))).length;
  out.cats = Q_CAT.filter(([, re]) => re.test(txt)).map(([n]) => n);
  out.inicios = cli.filter((m, i) => i === 0 || Date.parse(m.createdAt) - Date.parse(cli[i - 1].createdAt) > 6 * 36e5).map(m => m.createdAt).slice(-25);
  return out;
}
const qNivel = (s, comprou) => comprou ? "comprou" : !s || s.semConversa ? "sem" : (s.cats.includes("fechamento") || s.cats.length >= 2) ? "quente" : (s.respondeu && (s.cats.length || s.cli >= 3 || s.audio)) ? "morno" : "frio";
const ehGenerico = n => /sem identificar|n[aã]o informou|^An[uú]ncio( do (Facebook|Instagram|Meta))?$/i.test(String(n || ""));
const diaBR = t => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(t)), horaBR = t => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date(t)).slice(0, 2);
async function metaHoras(db, ini, fim) {
  const ck = "horas:" + ini + ":" + fim, raw = db ? await db.hget("ads:cache", ck).catch(() => null) : null, c = raw ? JSON.parse(raw) : null; if (c && Date.now() - c.em < 30 * 60000) return c.m;
  const act = await conta(), m = { h: {}, d: {} }; let j = await meta(act + "/insights", { level: "ad", fields: "ad_id,ad_name,actions", time_range: JSON.stringify({ since: ini, until: fim }), time_increment: "1", breakdowns: "hourly_stats_aggregated_by_advertiser_time_zone", limit: "1000" });
  for (let pg = 0; pg < 15 && j; pg++) {
    for (const x of j.data || []) { const cv = conv(x.actions); if (!cv) continue; const hh = String(x.hourly_stats_aggregated_by_advertiser_time_zone || "").slice(0, 2), d = x.date_start;
      const kh = d + "|" + hh; (m.h[kh] = m.h[kh] || {})[x.ad_name] = (m.h[kh][x.ad_name] || 0) + cv; (m.d[d] = m.d[d] || {})[x.ad_name] = (m.d[d][x.ad_name] || 0) + cv; }
    const nx = j.paging && j.paging.next; j = nx ? await fetch(nx).then(r => r.json()).catch(() => null) : null;
  }
  if (db) await db.hset("ads:cache", ck, JSON.stringify({ em: Date.now(), m })).catch(() => {}); return m;
}
async function qualidade(db, p, temMeta, o = {}) {
  const ck = "qbase:" + (p || "mes"), rc = db ? await db.hget("ads:cache", ck).catch(() => null) : null, cc = rc ? JSON.parse(rc) : null;
  const base = cc && Date.now() - cc.em < 5 * 60000 ? cc.b : await anunciosRetorno(db, p, temMeta); if (db && !(cc && Date.now() - cc.em < 5 * 60000)) await db.hset("ads:cache", ck, JSON.stringify({ em: Date.now(), b: base })).catch(() => {});
  const dcm = require("./_dc"), ate = Date.now() + (o.maxMs || 40000);
  const C = (base.conversas || []).filter(c => c.tel && c.via !== "vendedor"), stats = {};
  let feitos = 0, pend = 0, espera429 = false;
  for (const c of C) {
    const tel = String(c.tel), raw = db ? await db.hget("qual:tel", tel).catch(() => null) : null, s = raw ? JSON.parse(raw) : null;
    const velho = !s || (!s.inicios && !s.semConversa) || Date.now() - s.em > (Date.parse(s.ultima || 0) > Date.now() - 3 * 864e5 ? 3 * 36e5 : 48 * 36e5);
    if (!velho || espera429 || Date.now() > ate || feitos >= (o.max || 15)) { if (s) stats[tel] = s; if (velho) pend++; continue; }
    try {
      // 17/12/2026: primeiro o WhatsApp próprio da loja (wa_mensagens); o DataCrazy (desligado em 03/12) só para conversas antigas
      const fim8 = tel.slice(-8); let cv = null, MM = null;
      try { const W = ((await require("./_mensagens").ler({ tel, limite: 200 })) || {}).mensagens || [];
        if (W.length) { MM = W.map(m => ({ id: m.id, createdAt: new Date(m.criado_em).toISOString(), received: !m.de_mim, isInternal: false, body: m.texto || "", attachments: m.tipo && m.tipo !== "texto" && m.tipo !== "chat" ? [{ type: /audio|ptt|voice/i.test(m.tipo) ? "AUDIO" : String(m.tipo) }] : [] })); cv = { contactName: (W.find(m => m.contato) || {}).contato || "" }; } } catch (_) {}
      if (!MM && process.env.DATACRAZY_API_TOKEN) { const L = (await dcm.conversas({ status: "all", take: 10, search: fim8 })).data || []; cv = L.find(x => String(x.contactId || "").replace(/\D/g, "").endsWith(fim8) && !x.isGroup) || null;
        MM = cv ? await dcm.mensagens(cv.id, 200) : null; if (MM) await histSalva(tel, MM).catch(() => {}); }
      const ns = cv ? { ...analisaConversa(MM), nome: String(cv.contactName || cv.name || "").slice(0, 60), em: Date.now() } : { semConversa: true, cli: 0, cats: [], em: Date.now() };
      if (db) await db.hset("qual:tel", tel, JSON.stringify(ns)).catch(() => {}); stats[tel] = ns; feitos++;
    } catch (e) { if (s) stats[tel] = s; pend++; if (e.status === 429) espera429 = true; }
  }
  let H = null; if (temMeta) { try { H = await metaHoras(db, base.ini, base.fim); } catch (_) { H = null; } }
  // análise da IA de cada conversa (Análise do atendimento): quando existe, ela decide o nível do lead
  const IA = {}; try { if (process.env.SUPABASE_DB_URL && C.length) { const kq = await require("./_mensagens").conecta(); try { const r = await kq.query("select distinct on (right(tel,8)) right(tel,8) t8, conv_id, t_resp, dados from public.conv_analise where dados is not null and right(tel,8) = any($1) order by right(tel,8), ultima_msg desc", [C.map(c => String(c.tel).slice(-8))]); for (const x of r.rows) IA[x.t8] = x; } finally { await kq.end().catch(() => {}); } } } catch (_) {}
  const nivelIA = (d, comprou) => comprou || d.resultado === "comprou" ? "comprou" : d.resultado === "nao_era_venda" ? "sem" : d.temperatura === "quente" || d.resultado === "vai_comprar" ? "quente" : d.temperatura === "morno" || d.resultado === "em_negociacao" ? "morno" : "frio";
  const G = {}, leads = [];
  const gastoDe = {}; for (const a of base.anuncios || []) { const k = a.nome || "Anúncio"; gastoDe[k] = (gastoDe[k] || 0) + (a.gasto || 0); }
  for (const c of C) {
    const s = stats[String(c.tel)] || null, comprou = (c.compras || []).length > 0, ia = IA[String(c.tel).slice(-8)], d = ia && ia.dados && !ia.dados.vazio ? ia.dados : null;
    const nv = d ? nivelIA(d, comprou) : s || comprou ? qNivel(s, comprou) : "pendente", tR = ia && ia.t_resp != null ? ia.t_resp : s ? s.tResp : null;
    let ded = "", poss = null;
    if (H && ehGenerico(c.anuncio)) { const ini = s && (s.inicios || []).find(t => diaBR(t) === c.dia) || (s && (s.inicios || []).find(t => diaBR(t) >= c.dia)), d = ini ? diaBR(ini) : c.dia;
      const ch = ini ? Object.keys(H.h[d + "|" + horaBR(ini)] || {}) : [], cd = Object.keys(H.d[d] || {});
      if (ch.length === 1) { ded = ch[0]; poss = "hora"; } else if (!ch.length && cd.length === 1) { ded = cd[0]; poss = "dia"; } else if (ch.length > 1) poss = ch; else if (cd.length > 1) poss = cd; }
    const k = ded || (ehGenerico(c.anuncio) ? "Veio de anúncio (o Meta não disse qual)" : c.anuncio || "Anúncio"), g = G[k] || (G[k] = { nome: k, gasto: gastoDe[k] || 0, chegaram: 0, analisados: 0, responderam: 0, morno: 0, quente: 0, comprou: 0, frio: 0, sem: 0, fat: 0, tResp: [], cats: {}, iaN: 0, notas: [], soOrc: 0, obj: {}, res: {} });
    if (d) { g.iaN++; if (d.nota_atendimento != null) g.notas.push(+d.nota_atendimento); if (d.so_orcamento && !comprou) g.soOrc++; if (d.objecao_principal && d.objecao_principal !== "nenhuma") g.obj[d.objecao_principal] = (g.obj[d.objecao_principal] || 0) + 1; g.res[d.resultado] = (g.res[d.resultado] || 0) + 1; }
    g.chegaram++; if (nv !== "pendente") g.analisados++; if (s && s.respondeu) g.responderam++; g[nv] = (g[nv] || 0) + 1;
    if (comprou) g.fat += c.compras.reduce((x, v) => x + (v.total || 0), 0);
    if (tR != null) g.tResp.push(tR); (s && s.cats || []).forEach(x => g.cats[x] = (g.cats[x] || 0) + 1);
    leads.push({ tel: c.tel, nome: c.cliente || c.contato || (s && s.nome) || "", anuncio: k, dia: c.dia, nivel: nv, cli: s ? s.cli : null, respondeu: !!(s && s.respondeu), cats: s ? s.cats : [], tResp: tR, primeira: s ? s.primeira : "", ia: d ? { convId: ia.conv_id, resultado: comprou ? "comprou" : d.resultado, nota: d.nota_atendimento, so: !!d.so_orcamento && !comprou, objecao: d.objecao_principal || "", resumo: d.resumo || "", erros: (d.erros || []).map(e => e.tipo) } : null, compras: c.compras || [], descoberto: ded ? poss : "", possiveis: !ded && Array.isArray(poss) ? poss.slice(0, 4) : [] });
  }
  const med = L => { if (!L.length) return null; const x = L.slice().sort((a, b) => a - b); return x[Math.floor(x.length / 2)]; };
  const anuncios = Object.values(G).map(g => { const bons = g.quente + g.comprou, n = g.analisados || 0;
    const OB = require("./_analise").OBJECOES, objTop = Object.entries(g.obj).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t, q]) => ({ nome: OB[t] || t, n: q })), notaIA = g.notas.length ? g.notas.reduce((x, v) => x + v, 0) / g.notas.length : null;
    delete g.notas; delete g.obj;
    return { ...g, notaIA, objTop, tResp: med(g.tResp), taxaResp: n ? g.responderam / n : 0, taxaQual: n ? bons / n : 0, taxaVenda: g.chegaram ? g.comprou / g.chegaram : 0, custoLead: g.chegaram && g.gasto ? g.gasto / g.chegaram : null, custoQual: bons && g.gasto ? g.gasto / bons : null,
      nota: n ? Math.round(100 * (0.25 * (g.responderam / n) + 0.45 * (bons / n) + 0.30 * Math.min(1, g.comprou / Math.max(1, n) * 5))) : null }; })
    .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || b.chegaram - a.chegaram);
  return { ini: base.ini, fim: base.fim, anuncios, leads, pendentes: pend, feitosAgora: feitos, limite: espera429 };
}

// código curto de cada anúncio, para pôr na mensagem pronta do WhatsApp (ex.: "Quero o 17 Pro Max #K3F9")
const codigoDoAnuncio = id => { const d = String(id || "").replace(/\D/g, ""); if (!d) return ""; let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) % 1679616; return "#" + h.toString(36).toUpperCase().padStart(4, "0"); };
async function anunciosRetorno(db, p, temMeta) {
  const h = hoje(); let ini = h.slice(0, 8) + "01", fim = h;
  const pe = /^(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)$/.exec(String(p || ""));
  if (p === "hoje") ini = h; else if (p === "ontem") { ini = somaDias(h, -1); fim = ini; } else if (pe) { ini = pe[1] <= pe[2] ? pe[1] : pe[2]; fim = pe[1] <= pe[2] ? pe[2] : pe[1]; if (fim > h) fim = h; } else
  if (p === "7d") ini = somaDias(h, -6); else if (p === "30d") ini = somaDias(h, -29); else if (p === "90d") ini = somaDias(h, -89);
  else if (p === "mesant") { fim = new Date(Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 1, 0)).toISOString().slice(0, 10); ini = fim.slice(0, 8) + "01"; }
  const auto = require("./_auto"); await auto.origemBackfill(db).catch(() => {});
  const O = db ? ((await db.hgetall("origem:tel").catch(() => ({}))) || {}) : {};
  const org = Object.entries(O).map(([tel, v]) => { try { return { tel, ...JSON.parse(v) }; } catch (_) { return null; } }).filter(Boolean);
  const porAd = {}, otimiza = {}, gastoDia = {}; let gasto = 0, conversasMeta = 0, metaErro = "";
  if (temMeta) try {
    const act = await conta(), tr = JSON.stringify({ since: ini, until: fim });
    const [ads, tot, sets, diario] = await Promise.all([
      meta(act + "/insights", { level: "ad", fields: "ad_id,ad_name,adset_name,campaign_name,spend,actions", time_range: tr, limit: "500" }),
      meta(act + "/insights", { fields: "spend,actions", time_range: tr }),
      meta(act + "/adsets", { fields: "optimization_goal", limit: "200", filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]) }),
      meta(act + "/insights", { fields: "spend,actions", time_range: tr, time_increment: "1", limit: "100" })]);
    for (const x of diario.data || []) gastoDia[x.date_start] = { gasto: n(x.spend), conv: conv(x.actions) };
    for (const x of ads.data || []) { const cod = codigoDoAnuncio(x.ad_id); if (db && cod) db.hset("ads:codigos", cod, JSON.stringify({ adId: x.ad_id, nome: x.ad_name })).catch(() => {}); }
    for (const x of ads.data || []) porAd[x.ad_id] = { adId: x.ad_id, codigo: codigoDoAnuncio(x.ad_id), nome: x.ad_name, conjunto: x.adset_name, campanha: x.campaign_name, gasto: n(x.spend), conversasMeta: conv(x.actions), conversas: 0, vendas: 0, fat: 0, lucro: 0 };
    const t = (tot.data || [])[0] || {}; gasto = n(t.spend); conversasMeta = conv(t.actions);
    for (const s of sets.data || []) otimiza[s.optimization_goal || "?"] = (otimiza[s.optimization_goal || "?"] || 0) + 1;
  } catch (e) { metaErro = e.message; }
  let V = [];
  if (process.env.SUPABASE_DB_URL) V = (await require("./_miami").miami({ v: "anuncioVendas", de: ini, ate: fim, tels: org.map(o => o.tel) })).itens || [];
  const conversas = [];
  for (const o of org) {
    const fim8 = String(o.tel).slice(-8), compras = V.filter(v => v.fim === fim8 && (!o.dia || v.dia >= o.dia));
    if (!compras.length && !(o.dia >= ini && o.dia <= fim)) continue;
    const k = o.adId || (o.generico ? "generico" : "nome:" + (o.nome || "?"));
    const a = porAd[k] || (porAd[k] = { adId: o.adId || "", nome: o.generico ? "Anúncio (sem identificar qual)" : o.nome || "Anúncio", conjunto: "", campanha: "", gasto: 0, conversasMeta: 0, conversas: 0, vendas: 0, fat: 0, lucro: 0 });
    a.conversas++; a.vendas += compras.length; a.fat += compras.reduce((s, v) => s + v.total, 0); a.lucro += compras.reduce((s, v) => s + v.lucro, 0);
    conversas.push({ tel: o.tel, contato: o.contato || "", cliente: compras[0] ? compras[0].cliente : "", dia: o.dia || "", anuncio: a.nome, titulo: o.titulo || "", via: o.via || "", compras });
  }
  // vendas que o vendedor marcou "Trafego pago" e que não vieram por nenhuma conversa rastreada
  const ja = new Set(conversas.flatMap(c => c.compras.map(v => String(v.id)))), soltas = {};
  for (const v of V) if (v.marcada && !ja.has(String(v.id))) { const k = v.fim || "v" + v.id; (soltas[k] = soltas[k] || []).push(v); }
  for (const [k, vs] of Object.entries(soltas)) {
    const a = porAd.vendedor || (porAd.vendedor = { adId: "", nome: "Marcadas como Tráfego pago (vendedor)", conjunto: "Marcadas pelo vendedor", campanha: "conjunto não identificado", gasto: 0, conversasMeta: 0, conversas: 0, vendas: 0, fat: 0, lucro: 0 });
    a.conversas++; a.vendas += vs.length; a.fat += vs.reduce((s, v) => s + v.total, 0); a.lucro += vs.reduce((s, v) => s + v.lucro, 0);
    conversas.push({ tel: /^v/.test(k) ? "" : k, contato: "", cliente: vs[0].cliente, dia: vs[0].dia, anuncio: a.nome, titulo: "", via: "vendedor", compras: vs });
  }
  conversas.sort((x, y) => (y.compras.length ? 1 : 0) - (x.compras.length ? 1 : 0) || String(y.dia).localeCompare(String(x.dia)));
  const anuncios = Object.values(porAd).filter(a => a.gasto > 0 || a.conversas).sort((x, y) => y.fat - x.fat || y.gasto - x.gasto);
  const s = k => anuncios.reduce((t, a) => t + (+a[k] || 0), 0);
  const envio = db ? { ult: await db.hget("capi:auto", "ult").catch(() => null), ctwa: JSON.parse((await db.hget("capi:ctwa", "ultimo").catch(() => null)) || "null") } : {};
  return { ini, fim, pixel: process.env.META_PIXEL_ID || "1468987574902268", otimiza, metaErro, envio, anuncios, conversas,
    // gráfico: cada dia do período com o investido e as vendas de tráfego
    dias: (() => { const D = []; for (let d = ini; d <= fim; d = somaDias(d, 1)) D.push({ dia: d, gasto: (gastoDia[d] || {}).gasto || 0, conv: (gastoDia[d] || {}).conv || 0, vendas: 0, fat: 0 }); const ix = Object.fromEntries(D.map((x, i) => [x.dia, i])); for (const c of conversas) for (const v of c.compras) { const i = ix[v.dia]; if (i != null) { D[i].vendas++; D[i].fat += v.total; } } return D; })(),
    totais: { gasto, conversasMeta, conversas: conversas.length, compradores: conversas.filter(c => c.compras.length).length, vendas: s("vendas"), fat: Math.round(s("fat") * 100) / 100, lucro: Math.round(s("lucro") * 100) / 100 } };
}
async function meta(path, params, post) {
  const q = new URLSearchParams({ ...params, access_token: process.env.META_ACCESS_TOKEN.trim() });
  const r = post ? await fetch(`https://graph.facebook.com/${VER()}/${path}`, { method: "POST", body: q }) : await fetch(`https://graph.facebook.com/${VER()}/${path}?${q}`);
  const j = await r.json();
  if (j.error) throw Object.assign(new Error("Facebook: " + (j.error.error_user_msg || j.error.message)), { code: j.error.code === 190 ? "token_vencido" : "meta" });
  return j;
}
// sem META_AD_ACCOUNT: usa a primeira conta de anúncios que a chave enxerga (a da loja)
let contaAchada = null;
async function conta() {
  const fixa = String(process.env.META_AD_ACCOUNT || "").replace(/\D/g, "");
  if (fixa) return "act_" + fixa;
  if (!contaAchada) {
    const c = ((await meta("me/adaccounts", { fields: "account_id", limit: "5" })).data || [])[0];
    if (!c) throw Object.assign(new Error("A chave do Facebook não tem acesso a nenhuma conta de anúncios"), { code: "sem_conta" });
    contaAchada = "act_" + c.account_id;
  }
  return contaAchada;
}
const conv = a => n(((a || []).find(x => x.action_type === CONV) || {}).value);
const met = x => fecha({ spend: n(x.spend), impr: n(x.impressions), reach: n(x.reach), clicks: n(x.clicks), conv: conv(x.actions), freq: n(x.frequency) });
const zero = () => met({});
const reais = c => (c ? n(c) / 100 : 0);
// status para o app: ligada (chave), rodando (tem algo entregando de verdade)
const situ = (o, rodando) => ({ ligada: o.status === "ACTIVE", rodando: !!rodando, efetivo: o.effective_status || "" });
const VIVOS = JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "IN_PROCESS", "WITH_ISSUES", "PENDING_REVIEW", "DISAPPROVED", "PREAPPROVED", "PENDING_BILLING_INFO"] }]);

async function daMeta(per) {
  const act = await conta(), [ini, fim] = intervalo(per), tr = JSON.stringify({ since: ini, until: fim }), h = hoje();
  const [ins, camps, conj, serie, tot, mes, dia] = await Promise.all([
    meta(act + "/insights", { level: "campaign", fields: "campaign_id,spend,impressions,reach,clicks,frequency,actions", time_range: tr, limit: "200" }),
    meta(act + "/campaigns", { fields: "id,name,status,effective_status,daily_budget,lifetime_budget,objective,updated_time", filtering: VIVOS, limit: "200" }),
    meta(act + "/adsets", { fields: "campaign_id,daily_budget,effective_status", limit: "300", filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]) }),
    meta(act + "/insights", { fields: "spend,actions", time_range: JSON.stringify({ since: somaDias(h, -13), until: h }), time_increment: "1", limit: "40" }),
    // alcance não se soma entre campanhas (a mesma pessoa conta 2x): o total vem da conta inteira
    meta(act + "/insights", { fields: "spend,impressions,reach,clicks,actions", time_range: tr }),
    meta(act + "/insights", { fields: "spend,actions", time_range: JSON.stringify({ since: h.slice(0, 8) + "01", until: h }) }),
    meta(act + "/insights", { fields: "spend,actions", time_range: JSON.stringify({ since: h, until: h }) })
  ]);
  const m = {}; for (const x of ins.data || []) m[x.campaign_id] = x;
  const orcConj = {}, rodando = new Set();
  for (const s of conj.data || []) { rodando.add(s.campaign_id); orcConj[s.campaign_id] = (orcConj[s.campaign_id] || 0) + reais(s.daily_budget); }
  const campanhas = [];
  for (const c of camps.data || []) {
    const x = m[c.id], ligada = c.status === "ACTIVE";
    // pausadas sem gasto no período e paradas há mais de 60 dias ficam de fora (só poluem)
    if (!x && !ligada && Date.parse(c.updated_time || 0) < Date.now() - 60 * 864e5) continue;
    campanhas.push(Object.assign(x ? met(x) : zero(), { id: c.id, nome: c.name, objetivo: c.objective || "", ...situ(c, rodando.has(c.id)),
      cbo: !!c.daily_budget, orcDia: reais(c.daily_budget) || orcConj[c.id] || 0 }));
  }
  const t = (tot.data || [])[0] || {}, M = (mes.data || [])[0] || {}, D = (dia.data || [])[0] || {}, diasMes = +h.slice(8, 10);
  return { fonte: "meta", campanhas, total: met(t),
    resumo: { mes: n(M.spend), convMes: conv(M.actions), hoje: n(D.spend), convHoje: conv(D.actions), mediaDia: n(M.spend) / diasMes, diasMes },
    dias: (serie.data || []).map(x => ({ dia: x.date_start, spend: n(x.spend), conv: conv(x.actions) })) };
}

const POS_IG = { stream: "Feed", story: "Stories", reels: "Reels", explore: "Explorar", explore_home: "Explorar (início)", profile_feed: "Feed do perfil", ig_search: "Busca" };
const POS_FB = { feed: "Feed", story: "Stories", facebook_reels: "Reels", marketplace: "Marketplace", video_feeds: "Vídeos", search: "Busca", right_hand_column: "Coluna da direita", instream_video: "Vídeos in-stream" };
// o que o app mostra para editar: celular, dispositivo, posicionamentos e cidades
function alvo(t) {
  t = t || {}; const so = t.user_os || [], geo = t.geo_locations || {};
  return { so: so.length === 1 ? (/ios/i.test(so[0]) ? "ios" : "android") : "todos", disp: (t.device_platforms || []).length === 1 ? t.device_platforms[0] : "todos",
    auto: !(t.publisher_platforms || []).length, ig: t.instagram_positions || [], fb: t.facebook_positions || [], plats: t.publisher_platforms || [],
    cidades: (geo.cities || []).map(c => ({ key: c.key, nome: c.name, raio: c.radius || 0 })), pontos: (geo.custom_locations || []).length };
}
// público do conjunto em frases curtas
function publico(t) {
  if (!t) return [];
  const out = [], g = t.genders || [];
  out.push(`${t.age_min || 18} a ${t.age_max || 65}${t.age_max >= 65 ? "+" : ""} anos · ${g.length === 1 ? (g[0] === 1 ? "homens" : "mulheres") : "homens e mulheres"}`);
  const geo = t.geo_locations || {}, locais = [];
  (geo.cities || []).forEach(c => locais.push(c.name + (c.radius ? ` (+${c.radius} ${c.distance_unit === "mile" ? "mi" : "km"})` : "")));
  (geo.regions || []).forEach(r => locais.push(r.name));
  (geo.custom_locations || []).forEach(c => locais.push((c.name || c.address_string || "ponto no mapa") + (c.radius ? ` (raio ${c.radius} ${c.distance_unit === "mile" ? "mi" : "km"})` : "")));
  (geo.countries || []).forEach(c => locais.push(c === "BR" ? "Brasil" : c));
  if (locais.length) out.push("Locais: " + locais.join(", "));
  const int = (t.flexible_spec || []).flatMap(f => [...(f.interests || []), ...(f.behaviors || []), ...(f.work_positions || [])].map(i => i.name));
  if (int.length) out.push("Interesses: " + int.slice(0, 12).join(", ") + (int.length > 12 ? ` e mais ${int.length - 12}` : ""));
  if ((t.custom_audiences || []).length) out.push("Públicos: " + t.custom_audiences.map(a => a.name).join(", "));
  if ((t.excluded_custom_audiences || []).length) out.push("Excluindo: " + t.excluded_custom_audiences.map(a => a.name).join(", "));
  if (t.targeting_automation && t.targeting_automation.advantage_audience) out.push("Público Advantage+ ligado (o Facebook pode ampliar)");
  const pos = [...(t.instagram_positions || []).map(p => "Instagram " + (POS_IG[p] || p)), ...(t.facebook_positions || []).map(p => "Facebook " + (POS_FB[p] || p))];
  if (pos.length) out.push("Posicionamentos: " + pos.join(", "));
  else if ((t.publisher_platforms || []).length) out.push("Onde aparece: " + t.publisher_platforms.map(p => ({ facebook: "Facebook", instagram: "Instagram", messenger: "Messenger", audience_network: "Audience Network" }[p] || p)).join(", ") + " (todos os posicionamentos)");
  else out.push("Posicionamentos automáticos (Advantage+)");
  const so = t.user_os || [], disp = t.device_platforms || [];
  out.push((so.length ? "Só " + so.map(s => (/ios/i.test(s) ? "iPhone (iOS)" : /android/i.test(s) ? "Android" : s)).join(" e ") : "Qualquer celular") + (disp.length === 1 ? (disp[0] === "mobile" ? " · só celular" : " · só computador") : " · celular e computador"));
  return out;
}
// detalhe de uma campanha: conjuntos (com público e orçamento) e anúncios (com imagem e texto)
async function campanha(id, per) {
  const [ini, fim] = intervalo(per), tr = JSON.stringify({ since: ini, until: fim });
  const [c, sets, ads, insS, insA] = await Promise.all([
    meta(id, { fields: "id,name,status,effective_status,daily_budget,lifetime_budget,objective,account_id" }),
    meta(id + "/adsets", { fields: "id,name,status,effective_status,daily_budget,lifetime_budget,optimization_goal,targeting,start_time,end_time", filtering: VIVOS, limit: "100" }),
    meta(id + "/ads", { fields: "id,name,status,effective_status,adset_id,creative{thumbnail_url,image_url,title,body,object_story_spec}", filtering: VIVOS, limit: "200" }),
    meta(id + "/insights", { level: "adset", fields: "adset_id,spend,impressions,reach,clicks,frequency,actions", time_range: tr, limit: "100" }),
    meta(id + "/insights", { level: "ad", fields: "ad_id,spend,impressions,reach,clicks,frequency,actions", time_range: tr, limit: "200" })
  ]);
  if ("act_" + c.account_id !== (await conta())) throw Object.assign(new Error("Campanha de outra conta"), { code: "conta" });
  const mS = {}, mA = {}; (insS.data || []).forEach(x => (mS[x.adset_id] = x)); (insA.data || []).forEach(x => (mA[x.ad_id] = x));
  const texto = cr => { const s = (cr && cr.object_story_spec) || {}, l = s.link_data || {}, v = s.video_data || {}; return (cr && cr.body) || l.message || v.message || ""; };
  const anuncios = (ads.data || []).map(a => Object.assign(mA[a.id] ? met(mA[a.id]) : zero(), { id: a.id, nome: a.name, conj: a.adset_id, ...situ(a, a.effective_status === "ACTIVE"),
    img: (a.creative && (a.creative.image_url || a.creative.thumbnail_url)) || "", texto: texto(a.creative).slice(0, 400) }));
  const conjuntos = (sets.data || []).map(s => Object.assign(mS[s.id] ? met(mS[s.id]) : zero(), { id: s.id, nome: s.name, ...situ(s, s.effective_status === "ACTIVE"),
    orcDia: reais(s.daily_budget), orcTotal: reais(s.lifetime_budget), otimiza: s.optimization_goal || "", publico: publico(s.targeting), alvo: alvo(s.targeting), inicio: s.start_time || "", fim: s.end_time || "" }));
  const tot = conjuntos.reduce((s, x) => ({ spend: s.spend + x.spend, impressions: s.impressions + x.impr, reach: s.reach + x.reach, clicks: s.clicks + x.clicks, actions: [{ action_type: CONV, value: (+((s.actions[0] || {}).value) || 0) + x.conv }] }), { spend: 0, impressions: 0, reach: 0, clicks: 0, actions: [] });
  return { id: c.id, nome: c.name, objetivo: c.objective || "", ...situ(c, c.effective_status === "ACTIVE"), cbo: !!c.daily_budget, orcDia: reais(c.daily_budget), total: met(tot), conjuntos, anuncios, per, em: Date.now() };
}
// ligar/pausar e orçamento: confere antes que o item é da conta da loja
async function daConta(id) { const o = await meta(id, { fields: "account_id" }); if ("act_" + o.account_id !== (await conta())) throw Object.assign(new Error("Esse item não é da conta da loja"), { code: "conta" }); }
async function liga(id, ativo) { await daConta(id); await meta(id, { status: ativo ? "ACTIVE" : "PAUSED" }, true); }
async function orcamento(id, valor) {
  if (!(valor >= 5 && valor <= 3000)) throw Object.assign(new Error("Orçamento por dia tem que ficar entre R$ 5 e R$ 3.000"), { code: "valor" });
  await daConta(id); await meta(id, { daily_budget: String(Math.round(valor * 100)) }, true);
}

/* ---------- cidades e pixel ---------- */
async function buscaLocal(q) {
  const j = await meta("search", { type: "adgeolocation", location_types: JSON.stringify(["city"]), q: String(q).slice(0, 60), country_code: "BR", limit: "8" });
  return (j.data || []).filter(c => c.type === "city").map(c => ({ key: c.key, nome: c.name, uf: c.region || "" }));
}
// pixel: se está vivo e o que registrou nas últimas 24 h (visita da página, clique para conversar, compra…)
async function pixel() {
  const j = await meta((await conta()) + "/adspixels", { fields: "id,name,last_fired_time,is_unavailable" });
  return Promise.all((j.data || []).map(async p => {
    const s = await meta(p.id + "/stats", { aggregation: "event", start_time: String(Math.floor(Date.now() / 1000) - 86400) }).catch(() => ({ data: [] }));
    const ev = {}; for (const h of s.data || []) for (const e of h.data || []) ev[e.value] = (ev[e.value] || 0) + n(e.count);
    return { id: p.id, nome: p.name, ultimo: p.last_fired_time || "", parado: !!p.is_unavailable, eventos: ev };
  }));
}

/* ---------- assistente: sugestões do dia para melhorar os anúncios ----------
   Regras de gestor de tráfego para WhatsApp, com os números dos últimos 7 dias comparados aos 7 anteriores.
   Cada sugestão explica o porquê e, quando dá, traz a ação pronta (pausar, ligar, orçamento), que só acontece quando o Paulo toca em Aplicar. */
async function sugestoes() {
  const act = await conta(), h = hoje(), tr = JSON.stringify({ since: somaDias(h, -6), until: h }), trAnt = JSON.stringify({ since: somaDias(h, -13), until: somaDias(h, -7) });
  const campos = "spend,impressions,reach,clicks,frequency,actions";
  const [sets, ads, camps, iS, iA, iAnt] = await Promise.all([
    meta(act + "/adsets", { fields: "id,name,status,effective_status,daily_budget,campaign_id", filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]), limit: "200" }),
    meta(act + "/ads", { fields: "id,name,status,effective_status,adset_id", filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]), limit: "300" }),
    meta(act + "/campaigns", { fields: "id,name,status,effective_status", filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]), limit: "100" }),
    meta(act + "/insights", { level: "adset", fields: "adset_id," + campos, time_range: tr, limit: "200" }),
    meta(act + "/insights", { level: "ad", fields: "ad_id,adset_id," + campos, time_range: tr, limit: "300" }),
    meta(act + "/insights", { level: "adset", fields: "adset_id," + campos, time_range: trAnt, limit: "200" })
  ]);
  const mS = {}, mA = {}, mAnt = {}; (iS.data || []).forEach(x => (mS[x.adset_id] = met(x))); (iA.data || []).forEach(x => (mA[x.ad_id] = met(x))); (iAnt.data || []).forEach(x => (mAnt[x.adset_id] = met(x)));
  const S = (sets.data || []).map(s => ({ ...(mS[s.id] || zero()), id: s.id, nome: s.name, orc: reais(s.daily_budget), camp: s.campaign_id }));
  const tot = S.reduce((a, s) => ({ spend: a.spend + s.spend, conv: a.conv + s.conv }), { spend: 0, conv: 0 }), med = tot.conv ? tot.spend / tot.conv : 0;
  const out = [], R = x => adsR(x);
  for (const s of S) {
    if (s.spend >= 30 && !s.conv) out.push({ nivel: "alto", titulo: `Pausar o conjunto "${s.nome}"`, porque: `Gastou ${R(s.spend)} em 7 dias e não trouxe nenhuma conversa. Esse dinheiro rende mais nos conjuntos que já convertem.`, acao: { op: "liga", id: s.id, ativo: false, rotulo: "Pausar conjunto" } });
    else if (med && s.conv >= 3 && s.cpconv <= med * 0.7 && s.orc) { const novo = Math.round(s.orc * 1.2); out.push({ nivel: "oportunidade", titulo: `Aumentar o orçamento de "${s.nome}" para ${R(novo)}/dia`, porque: `É o conjunto mais barato: conversa a ${R(s.cpconv)}, contra média de ${R(med)}. Subir 20% de cada vez não atrapalha o aprendizado do Facebook.`, acao: { op: "orcamento", id: s.id, valor: novo, rotulo: "Subir para " + R(novo) + "/dia" } }); }
    else if (med && s.conv >= 1 && s.cpconv >= med * 1.6 && s.orc && s.spend >= 20) { const novo = Math.max(5, Math.round(s.orc * 0.8)); out.push({ nivel: "medio", titulo: `Baixar o orçamento de "${s.nome}" para ${R(novo)}/dia`, porque: `Cada conversa sai a ${R(s.cpconv)}, ${Math.round((s.cpconv / med - 1) * 100)}% acima da média (${R(med)}). Tire um pouco daqui e coloque no conjunto que converte mais barato.`, acao: { op: "orcamento", id: s.id, valor: novo, rotulo: "Baixar para " + R(novo) + "/dia" } }); }
    if (s.freq >= 3) out.push({ nivel: "medio", titulo: `Trocar o criativo de "${s.nome}"`, porque: `Frequência ${s.freq.toFixed(1).replace(".", ",")}: em média cada pessoa já viu o anúncio ${Math.round(s.freq)} vezes. O público cansou, e o custo por conversa tende a subir. Grave um vídeo novo (gancho diferente nos 3 primeiros segundos) e coloque neste conjunto.`, criar: { conjunto: s.id } });
    if (s.impr > 1500 && s.ctr < 0.8) out.push({ nivel: "medio", titulo: `O anúncio de "${s.nome}" chama pouca atenção`, porque: `CTR ${adsP(s.ctr)} (bom para WhatsApp é acima de 1%). Teste começar o vídeo mostrando o iPhone e o preço, ou uma pergunta direta ("Ainda usa Android?").`, criar: { conjunto: s.id } });
    const a = mAnt[s.id]; if (a && a.conv >= 3 && s.conv >= 3 && s.cpconv > a.cpconv * 1.3) out.push({ nivel: "medio", titulo: `"${s.nome}" ficou mais caro esta semana`, porque: `Conversa subiu de ${R(a.cpconv)} para ${R(s.cpconv)} (+${Math.round((s.cpconv / a.cpconv - 1) * 100)}%). Sinal de público saturando: prepare um criativo novo.`, criar: { conjunto: s.id } });
    const seus = (ads.data || []).filter(x => x.adset_id === s.id);
    if (seus.length === 1 && s.spend >= 20) out.push({ nivel: "oportunidade", titulo: `Testar um segundo anúncio em "${s.nome}"`, porque: `Só tem 1 anúncio rodando nele. Com 2 ou 3 criativos o Facebook entrega mais para o que vende melhor, e você descobre qual mensagem funciona.`, criar: { conjunto: s.id } });
    // dentro do conjunto: anúncio que gasta sem converter enquanto outro converte
    if (seus.length >= 2) for (const ad of seus) { const m = mA[ad.id]; if (m && m.spend >= 20 && !m.conv && seus.some(o => (mA[o.id] || {}).conv)) out.push({ nivel: "alto", titulo: `Pausar o anúncio "${ad.name}"`, porque: `Gastou ${R(m.spend)} sem conversa, enquanto outro anúncio do mesmo conjunto está convertendo.`, acao: { op: "liga", id: ad.id, ativo: false, rotulo: "Pausar anúncio" } }); }
  }
  // campanhas ligadas sem nada rodando: só confundem a leitura
  const rodando = new Set(S.map(s => s.camp));
  for (const c of camps.data || []) if (!rodando.has(c.id)) out.push({ nivel: "baixo", titulo: `Desligar a campanha "${c.name}"`, porque: "Está ligada mas não tem nenhum conjunto rodando. Desligar não muda nada no gasto e deixa o painel mais limpo.", acao: { op: "liga", id: c.id, ativo: false, rotulo: "Desligar campanha" } });
  if (!S.length) out.push({ nivel: "alto", titulo: "Nenhum anúncio rodando", porque: "Sem anúncio rodando, não chega cliente novo pelo Instagram. Crie um anúncio pelo botão abaixo." , criar: {} });
  const ordem = { alto: 0, oportunidade: 1, medio: 2, baixo: 3 };
  return { em: Date.now(), media: med, gasto7: tot.spend, conv7: tot.conv, itens: out.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]) };
}
const adsR = x => "R$ " + (+x || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const adsP = x => (+x || 0).toFixed(2).replace(".", ",") + "%";

/* ---------- criar anúncio (WhatsApp), copiando a configuração de um conjunto que já funciona ---------- */
// página e Instagram que publicam: os mesmos do anúncio mais recente da conta (guardado enquanto a função vive)
let quemPublica = null;
async function publicador() {
  if (quemPublica) return quemPublica;
  if (process.env.META_PAGE_ID) return (quemPublica = { page: process.env.META_PAGE_ID, ig: process.env.META_IG_USER_ID || "" });
  const j = await meta((await conta()) + "/ads", { fields: "creative{actor_id,instagram_user_id,object_story_spec}", limit: "25" });
  for (const a of j.data || []) {
    const c = a.creative || {}, s = c.object_story_spec || {}, page = c.actor_id || s.page_id;
    if (page) return (quemPublica = { page, ig: c.instagram_user_id || s.instagram_user_id || "" });
  }
  throw Object.assign(new Error("Não achei a página que publica os anúncios"), { code: "pagina" });
}
// manda um pedaço de arquivo para o Facebook (foto inteira ou parte do vídeo)
async function metaArquivo(path, campos, nomeArq, base64) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...campos, access_token: process.env.META_ACCESS_TOKEN.trim() })) f.append(k, String(v));
  if (base64 != null) f.append(nomeArq, new Blob([Buffer.from(base64, "base64")]), "parte");
  const r = await fetch(`https://graph.facebook.com/${VER()}/${path}`, { method: "POST", body: f }), j = await r.json();
  if (j.error) throw Object.assign(new Error("Facebook: " + (j.error.error_user_msg || j.error.message)), { code: "meta" });
  return j;
}
async function imagem(base64) {
  const j = await meta((await conta()) + "/adimages", { bytes: base64 }, true);
  const img = Object.values(j.images || {})[0];
  if (!img || !img.hash) throw Object.assign(new Error("O Facebook não aceitou a imagem"), { code: "meta" });
  return { hash: img.hash };
}
// vídeo em pedaços: inicio → partes (o Facebook diz de onde até onde mandar) → fim
async function video(b) {
  const act = await conta();
  if (b.fase === "inicio") { const j = await metaArquivo(act + "/advideos", { upload_phase: "start", file_size: +b.tamanho }); return { sessao: j.upload_session_id, video: j.video_id, ini: +j.start_offset, fim: +j.end_offset }; }
  if (b.fase === "parte") { const j = await metaArquivo(act + "/advideos", { upload_phase: "transfer", upload_session_id: b.sessao, start_offset: b.ini }, "video_file_chunk", b.dados); return { ini: +j.start_offset, fim: +j.end_offset }; }
  if (b.fase === "fim") { await metaArquivo(act + "/advideos", { upload_phase: "finish", upload_session_id: b.sessao, title: String(b.titulo || "Anúncio do app").slice(0, 100) }); return { ok: true }; }
  throw Object.assign(new Error("fase do vídeo inválida"), { code: "valor" });
}
const COPIA = "targeting,optimization_goal,billing_event,bid_strategy,bid_amount,destination_type,promoted_object,attribution_spec,campaign_id";
// b = {campanha:{id}|{nova:nome}, conjunto:{id}|{modelo, nome, orcDia, idadeMin, idadeMax, genero}, anuncio:{nome, texto, titulo, imagem|video+capa}, ligado, validar}
async function criar(b) {
  const act = await conta(), st = b.ligado ? "ACTIVE" : "PAUSED", pub = await publicador(), A = b.anuncio || {}, C = b.conjunto || {}, feitos = [];
  const valida = b.validar ? { execution_options: JSON.stringify(["validate_only"]) } : {};
  if (!String(A.texto || "").trim()) throw Object.assign(new Error("Escreva o texto do anúncio"), { code: "valor" });
  if (!A.imagem && !A.video) throw Object.assign(new Error("Escolha a foto ou o vídeo"), { code: "valor" });
  try {
    // 1) conjunto modelo (de onde vem o público e a configuração do WhatsApp)
    const modeloId = C.id || C.modelo;
    if (!modeloId) throw Object.assign(new Error("Escolha o conjunto"), { code: "valor" });
    const modelo = await meta(modeloId, { fields: COPIA + ",account_id,name" });
    if ("act_" + modelo.account_id !== act) throw Object.assign(new Error("Esse conjunto não é da conta da loja"), { code: "conta" });
    // 2) campanha
    let campId = (b.campanha || {}).id || modelo.campaign_id;
    if (b.campanha && b.campanha.nova) {
      const base = await meta(modelo.campaign_id, { fields: "objective,special_ad_categories,buying_type" });
      const j = await meta(act + "/campaigns", { name: String(b.campanha.nova).slice(0, 200), objective: base.objective, buying_type: base.buying_type || "AUCTION",
        special_ad_categories: JSON.stringify(base.special_ad_categories || []), is_adset_budget_sharing_enabled: "false", status: st, ...valida }, true);
      campId = j.id || campId; if (j.id) feitos.push(j.id);
    }
    // 3) conjunto: o que já existe, ou um novo com o público do modelo (idade/gênero podem mudar)
    let conjId = C.id;
    if (!conjId) {
      if (!(C.orcDia >= 5 && C.orcDia <= 3000)) throw Object.assign(new Error("Orçamento por dia tem que ficar entre R$ 5 e R$ 3.000"), { code: "valor" });
      const t = JSON.parse(JSON.stringify(modelo.targeting || {}));
      const iMin = Math.max(18, Math.min(65, +C.idadeMin || t.age_min || 18)), iMax = Math.max(iMin, Math.min(65, +C.idadeMax || t.age_max || 65));
      // com Público Advantage+ a idade escolhida vira sugestão (age_range); o limite fixo tem que ser até 25 no mínimo e 65+ no máximo
      if (t.targeting_automation && t.targeting_automation.advantage_audience) { t.age_range = [iMin, iMax]; t.age_min = Math.min(iMin, 25); t.age_max = 65; }
      else { delete t.age_range; t.age_min = iMin; t.age_max = iMax; }
      if (C.genero === "h") t.genders = [1]; else if (C.genero === "m") t.genders = [2]; else delete t.genders;
      // celular: iPhone, Android ou todos · dispositivo: só celular ou celular e computador
      if (C.so === "ios") t.user_os = ["iOS"]; else if (C.so === "android") t.user_os = ["Android"]; else if (C.so === "todos") delete t.user_os;
      if (C.disp === "mobile") t.device_platforms = ["mobile"]; else if (C.disp === "todos") t.device_platforms = ["mobile", "desktop"];
      if (t.user_os) t.device_platforms = ["mobile"]; // escolher sistema do celular só vale para celular
      // posicionamentos: automático (Advantage+) ou os escolhidos
      if (C.posic === "auto") { delete t.publisher_platforms; delete t.instagram_positions; delete t.facebook_positions; delete t.messenger_positions; delete t.audience_network_positions; }
      else if (C.posic && typeof C.posic === "object") {
        const ig = (C.posic.ig || []).filter(p => POS_IG[p]), fb = (C.posic.fb || []).filter(p => POS_FB[p]);
        if (!ig.length && !fb.length) throw Object.assign(new Error("Escolha pelo menos um posicionamento"), { code: "valor" });
        t.publisher_platforms = [...(ig.length ? ["instagram"] : []), ...(fb.length ? ["facebook"] : [])];
        if (ig.length) t.instagram_positions = ig; else delete t.instagram_positions;
        if (fb.length) t.facebook_positions = fb; else delete t.facebook_positions;
        delete t.messenger_positions; delete t.audience_network_positions;
      }
      // locais: se escolheu cidades, troca os locais do modelo por elas (raio de cidade no Facebook: 17 a 80 km, ou só a cidade)
      if (Array.isArray(C.cidades) && C.cidades.length) {
        t.geo_locations = { cities: C.cidades.slice(0, 25).map(c => ({ key: String(c.key), radius: +c.raio ? Math.max(17, Math.min(80, +c.raio)) : undefined, distance_unit: "kilometer" })).map(c => (c.radius ? c : { key: c.key })), location_types: ["home", "recent"] };
      }
      const p = { name: String(C.nome || A.nome || "Conjunto do app").slice(0, 200), campaign_id: campId, daily_budget: String(Math.round(C.orcDia * 100)), targeting: JSON.stringify(t),
        optimization_goal: modelo.optimization_goal, billing_event: modelo.billing_event, bid_strategy: modelo.bid_strategy || "LOWEST_COST_WITHOUT_CAP",
        destination_type: modelo.destination_type, promoted_object: JSON.stringify(modelo.promoted_object || { page_id: pub.page }), status: st, ...valida };
      if (modelo.bid_amount) p.bid_amount = modelo.bid_amount;
      // período de atribuição não é copiado: o Facebook mudou as regras e recusa o de 7 dias dos conjuntos antigos (usa o padrão)
      const j = await meta(act + "/adsets", p, true); conjId = j.id; if (j.id) feitos.push(j.id);
    }
    // 4) criativo: foto ou vídeo com o botão do WhatsApp
    const cta = { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP" } }, texto = String(A.texto).slice(0, 2000), titulo = String(A.titulo || "").slice(0, 255);
    const spec = { page_id: pub.page };
    if (pub.ig) spec.instagram_user_id = pub.ig;
    if (A.video) spec.video_data = { video_id: A.video, image_hash: A.capa, message: texto, ...(titulo ? { title: titulo } : {}), call_to_action: cta };
    else spec.link_data = { image_hash: A.imagem, link: "https://api.whatsapp.com/send", message: texto, ...(titulo ? { name: titulo } : {}), call_to_action: cta };
    const nome = String(A.nome || "Anúncio do app").slice(0, 200);
    if (b.validar) return { ok: true, validado: true };
    // vídeo recém-enviado: o Facebook processa antes de aceitar no anúncio (espera até ~2 min)
    if (A.video) for (let i = 0; i < 40; i++) {
      const v = await meta(String(A.video), { fields: "status" }).catch(() => ({})), s = (v.status || {}).video_status;
      if (s === "ready" || !s) break;
      if (s === "error") throw Object.assign(new Error("O Facebook não conseguiu processar o vídeo"), { code: "meta" });
      await new Promise(r => setTimeout(r, 3000));
    }
    // mensagem pronta do WhatsApp com um código: o app reconhece de qual anúncio o cliente veio (se o Facebook recusar, cria sem)
    const cod = auto.novoCodigo(), msgPronta = auto.mensagemPronta(A.tema || "", cod);
    const boasVindas = JSON.stringify({ type: "VISUAL_EDITOR", version: 2, landing_screen_type: "welcome_message", media_type: "text", text_format: { customer_action_type: "autofill_message", message: { autofill_message: { content: msgPronta }, text: "Olá! Como podemos ajudar?" } }, user_edit: false, surface: "visual_editor_new" });
    const comMsg = JSON.parse(JSON.stringify(spec)); (comMsg.video_data || comMsg.link_data).page_welcome_message = boasVindas;
    let cr, codigo = cod;
    try { cr = await meta(act + "/adcreatives", { name: nome, object_story_spec: JSON.stringify(comMsg) }, true); }
    catch (_) { cr = await meta(act + "/adcreatives", { name: nome, object_story_spec: JSON.stringify(spec) }, true); codigo = null; }
    feitos.push(cr.id);
    // 5) anúncio
    const ad = await meta(act + "/ads", { name: nome, adset_id: conjId, creative: JSON.stringify({ creative_id: cr.id }), status: st }, true);
    return { ok: true, anuncio: ad.id, conjunto: conjId, campanha: campId, codigo, msgPronta: codigo ? msgPronta : null, nome };
  } catch (e) {
    // deu errado no meio: apaga o que já tinha criado, para não deixar campanha/conjunto vazio na conta
    for (const id of feitos.reverse()) await fetch(`https://graph.facebook.com/${VER()}/${id}?access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN.trim())}`, { method: "DELETE" }).catch(() => {});
    throw e;
  }
}

/* ---------- Windsor (reserva) ---------- */
async function windsor(params) {
  const q = new URLSearchParams({ api_key: process.env.WINDSOR_API_KEY.trim(), ...params });
  const r = await fetch("https://connectors.windsor.ai/facebook?" + q), j = await r.json();
  if (!r.ok || j.error) throw Object.assign(new Error("Windsor: " + (j.error || j.message || r.status)), { code: "windsor" });
  return j.data || [];
}
async function daWindsor(per) {
  const [ini, fim] = intervalo(per), cv = "actions_onsite_conversion_messaging_conversation_started_7d";
  const [linhas, serie] = await Promise.all([
    windsor({ date_from: ini, date_to: fim, fields: ["campaign", "campaign_status", "spend", "impressions", "reach", "clicks", "frequency", cv].join(",") }),
    windsor({ date_from: somaDias(hoje(), -13), date_to: hoje(), fields: ["date", "spend", cv].join(",") })
  ]);
  const campanhas = linhas.map(x => fecha({ id: x.campaign, nome: x.campaign, status: x.campaign_status || "", orcDia: 0, spend: n(x.spend), impr: n(x.impressions), reach: n(x.reach), clicks: n(x.clicks), conv: n(x[cv]), freq: n(x.frequency) }));
  const total = fecha(campanhas.reduce((s, c) => ({ spend: s.spend + c.spend, impr: s.impr + c.impr, reach: s.reach + c.reach, clicks: s.clicks + c.clicks, conv: s.conv + c.conv }), { spend: 0, impr: 0, reach: 0, clicks: 0, conv: 0 }));
  const d = {}; for (const x of serie) { const k = String(x.date).slice(0, 10), o = d[k] || (d[k] = { dia: k, spend: 0, conv: 0 }); o.spend += n(x.spend); o.conv += n(x[cv]); }
  return { fonte: "windsor", campanhas, total, dias: Object.values(d).sort((a, b) => (a.dia < b.dia ? -1 : 1)) };
}

// GET ?per=...                     → painel (resumo do mês/hoje, campanhas, últimos 14 dias)
// GET ?op=campanha&id=&per=        → conjuntos e anúncios de uma campanha
// POST {op:"liga", id, ativo}      → liga (true) ou pausa (false) campanha, conjunto ou anúncio
// POST {op:"orcamento", id, valor} → orçamento diário em reais (campanha com orçamento na campanha, ou conjunto)
/* ---------- IA de anúncios (Claude): lê conjuntos, anúncios, posicionamentos, público, horários e as vendas do tráfego,
   e devolve o diagnóstico + ações prontas. As ações passam pelos mesmos botões Aplicar (nada muda sem o Paulo tocar). ---------- */
const Anthropic = (A => A.default || A)(require("@anthropic-ai/sdk"));
const auto = require("./_auto");
const IA_MODELO = "claude-opus-5-5";
const IA_SISTEMA = `Você é um gestor de tráfego sênior cuidando dos anúncios do Facebook e Instagram da Miami Place, loja de iPhones (novos lacrados e seminovos), acessórios e assistência. Os anúncios são de mensagem: levam a pessoa a conversar no WhatsApp, e a venda acontece na conversa.

O objetivo não é só conversa barata: é cliente que compra, com lucro. Você recebe os números dos últimos 7 dias (e dos 7 anteriores), a divisão por posicionamento, idade/sexo e horário dos últimos 14 dias, o texto de cada anúncio e as vendas que a loja marcou como vindas do tráfego nos últimos 30 dias, com o lucro de cada uma.

Como trabalhar:
- Baseie cada conclusão nos números recebidos e cite-os (R$, conversas, custo por conversa, frequência, CTR). Se faltar dado para concluir, diga isso em vez de supor.
- Respeite o aprendizado do Facebook: mude orçamento no máximo 20% a 30% por vez; não julgue conjunto com menos de 3 dias ou menos de R$ 30 gastos; prefira poucas mudanças certeiras a muitas.
- Cruze anúncio com venda: um conjunto com conversa cara mas que gera venda com lucro pode valer mais que um com conversa barata que não vende. Quando as vendas não disserem de qual campanha vieram, fale do resultado geral.
- Só proponha ação com um id que aparece nos dados. Tipos: "pausar" (conjunto, anúncio ou campanha ligada), "orcamento" (só conjunto com orçamento diário; valor = novo orçamento por dia em reais), "criar_anuncio" (sugere criativo novo num conjunto; id = id do conjunto), "nenhuma" (conselho sem botão; id vazio e valor 0).
- Escreva em português do Brasil simples, para o dono da loja que não é técnico. Frases curtas, sem jargão sem explicar.
- Você tem memória. Em "memoria.licoes" estão as lições já aprendidas sobre esta conta (as do Paulo valem como regra da loja). Em "memoria.analises_anteriores" estão as suas sugestões passadas, quais o Paulo aplicou e os números do item na época. Compare com os números de hoje: diga o que deu certo e o que não deu, não repita sugestão que piorou o resultado e insista no que funcionou.
- Em "aprendizados", escreva só lições novas ou corrigidas que valem para as próximas análises, confirmadas pelos números (ex.: "Reels traz conversa 40% mais barata que Feed nesta conta"). Se uma lição antiga ficou errada, escreva a versão corrigida. Nada de lição genérica de marketing.
- Nos textos de anúncio, escreva como a loja fala com o cliente: direto, com o benefício e um chamado para chamar no WhatsApp. Não invente preço, promoção, parcelamento ou garantia que não esteja nos dados.`;
const IA_FORMATO = {
  type: "object", additionalProperties: false, required: ["resumo", "nota", "pontos", "acoes", "textos", "aprendizados", "licoes_erradas"],
  properties: {
    resumo: { type: "string", description: "2 a 4 frases: como estão os anúncios e o que mais importa agora" },
    nota: { type: "integer", description: "saúde geral dos anúncios de 0 a 10" },
    pontos: { type: "array", items: { type: "string" }, description: "3 a 6 descobertas com números (posicionamento, público, horário, criativo, vendas)" },
    acoes: { type: "array", items: { type: "object", additionalProperties: false, required: ["nivel", "titulo", "porque", "tipo", "id", "valor"],
      properties: { nivel: { type: "string", enum: ["alto", "oportunidade", "medio", "baixo"] }, titulo: { type: "string" }, porque: { type: "string" },
        tipo: { type: "string", enum: ["pausar", "orcamento", "criar_anuncio", "nenhuma"] }, id: { type: "string" }, valor: { type: "number" } } } },
    aprendizados: { type: "array", items: { type: "string" }, description: "lições novas confirmadas pelos números, para lembrar nas próximas análises (0 a 4)" },
    licoes_erradas: { type: "array", items: { type: "integer" }, description: "número (índice começando em 0) das lições da memória que os números de hoje mostraram estar erradas" },
    textos: { type: "array", items: { type: "object", additionalProperties: false, required: ["gancho", "texto"],
      properties: { gancho: { type: "string", description: "o que falar nos 3 primeiros segundos do vídeo" }, texto: { type: "string", description: "texto principal do anúncio" } } } }
  }
};
async function iaDados() {
  const act = await conta(), h = hoje(), r7 = JSON.stringify({ since: somaDias(h, -6), until: h }), rAnt = JSON.stringify({ since: somaDias(h, -13), until: somaDias(h, -7) }), r14 = JSON.stringify({ since: somaDias(h, -13), until: h });
  const ativos = JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE"] }]), campos = "spend,impressions,reach,clicks,frequency,actions";
  const [camps, sets, ads, iS, iA, iAnt, iPos, iIdade, iHora] = await Promise.all([
    meta(act + "/campaigns", { fields: "id,name,objective,daily_budget", filtering: ativos, limit: "100" }),
    meta(act + "/adsets", { fields: "id,name,daily_budget,campaign_id,targeting,optimization_goal,created_time", filtering: ativos, limit: "200" }),
    meta(act + "/ads", { fields: "id,name,adset_id,created_time,creative{body,title}", filtering: ativos, limit: "300" }),
    meta(act + "/insights", { level: "adset", fields: "adset_id," + campos, time_range: r7, limit: "200" }),
    meta(act + "/insights", { level: "ad", fields: "ad_id," + campos, time_range: r7, limit: "300" }),
    meta(act + "/insights", { level: "adset", fields: "adset_id," + campos, time_range: rAnt, limit: "200" }),
    meta(act + "/insights", { fields: campos, breakdowns: "publisher_platform,platform_position", time_range: r14, limit: "100" }).catch(() => ({})),
    meta(act + "/insights", { fields: campos, breakdowns: "age,gender", time_range: r14, limit: "100" }).catch(() => ({})),
    meta(act + "/insights", { fields: campos, breakdowns: "hourly_stats_aggregated_by_advertiser_time_zone", time_range: r14, limit: "100" }).catch(() => ({}))
  ]);
  const curto = m => ({ gasto: +m.spend.toFixed(2), conversas: m.conv, custo_conversa: m.conv ? +(m.spend / m.conv).toFixed(2) : null, cliques: m.clicks, impressoes: m.impr, ctr: +(m.ctr || 0).toFixed(2), frequencia: +(m.freq || 0).toFixed(2) });
  const por = (L, k) => { const o = {}; (L.data || []).forEach(x => (o[x[k]] = met(x))); return o; };
  const mS = por(iS, "adset_id"), mA = por(iA, "ad_id"), mAnt = por(iAnt, "adset_id");
  const quebra = (L, nome) => (L.data || []).map(x => ({ [nome[0]]: nome.slice(1).map(k => x[k]).join(" "), ...curto(met(x)) })).filter(x => x.gasto > 0).sort((a, b) => b.gasto - a.gasto).slice(0, 30);
  return {
    hoje: h,
    campanhas: (camps.data || []).map(c => ({ id: c.id, nome: c.name, objetivo: c.objective, orcamento_dia: reais(c.daily_budget) || null })),
    conjuntos: (sets.data || []).map(s => ({ id: s.id, nome: s.name, campanha: s.campaign_id, orcamento_dia: reais(s.daily_budget) || null, otimiza: s.optimization_goal, criado: String(s.created_time || "").slice(0, 10),
      publico: publico(s.targeting), ultimos_7_dias: curto(mS[s.id] || zero()), semana_anterior: mAnt[s.id] ? curto(mAnt[s.id]) : null })),
    anuncios: (ads.data || []).map(a => ({ id: a.id, nome: a.name, conjunto: a.adset_id, criado: String(a.created_time || "").slice(0, 10),
      texto: String(((a.creative || {}).body) || "").slice(0, 400), titulo: (a.creative || {}).title || "", ultimos_7_dias: curto(mA[a.id] || zero()) })),
    posicionamentos_14_dias: quebra(iPos, ["onde", "publisher_platform", "platform_position"]),
    idade_sexo_14_dias: quebra(iIdade, ["publico", "age", "gender"]),
    horario_14_dias: quebra(iHora, ["hora", "hourly_stats_aggregated_by_advertiser_time_zone"]).slice(0, 24)
  };
}
// valida o que a IA propôs: id tem que existir, orçamento só em conjunto com orçamento diário e no máximo ±30%
function iaAcoes(acoes, d) {
  const sets = new Map(d.conjuntos.map(s => [s.id, s])), ads = new Set(d.anuncios.map(a => a.id)), camps = new Set(d.campanhas.map(c => c.id)), out = [];
  for (const a of acoes || []) {
    const x = { nivel: a.nivel, titulo: a.titulo, porque: a.porque }, id = String(a.id || "").replace(/\D/g, "");
    if (a.tipo === "pausar" && (sets.has(id) || ads.has(id) || camps.has(id))) x.acao = { op: "liga", id, ativo: false, rotulo: sets.has(id) ? "Pausar conjunto" : ads.has(id) ? "Pausar anúncio" : "Pausar campanha" };
    else if (a.tipo === "orcamento" && sets.has(id) && sets.get(id).orcamento_dia) {
      const at = sets.get(id).orcamento_dia, v = Math.round(Math.min(at * 1.3, Math.max(at * 0.7, 5, +a.valor || 0)));
      if (v !== Math.round(at)) x.acao = { op: "orcamento", id, valor: v, rotulo: `Mudar para ${adsR(v)}/dia` };
    } else if (a.tipo === "criar_anuncio") x.criar = sets.has(id) ? { conjunto: id } : {};
    out.push(x);
  }
  return out;
}
// memória da IA no Redis: ads:ia:mem → licoes [{t, fonte: ia|paulo, em}], hist [{em, nota, resumo, acoes:[{i, titulo, tipo, id, valor, aplicada, antes}]}]
async function iaMem(db) { const [l, h] = db ? await Promise.all([db.hget("ads:ia:mem", "licoes"), db.hget("ads:ia:mem", "hist")]).catch(() => [null, null]) : [null, null]; return { licoes: l ? JSON.parse(l) : [], hist: h ? JSON.parse(h) : [] }; }
async function iaGuarda(db, m) { if (db) await Promise.all([db.hset("ads:ia:mem", "licoes", JSON.stringify(m.licoes.slice(-40))), db.hset("ads:ia:mem", "hist", JSON.stringify(m.hist.slice(-12)))]); }
const iaNums = (d, id) => { const s = d.conjuntos.find(x => x.id === id) || d.anuncios.find(x => x.id === id); return s ? s.ultimos_7_dias : null; };
async function iaEntrada(db, vendas) {
  const d = await iaDados(), mem = await iaMem(db);
  if (!Array.isArray(vendas)) { const raw = db ? await db.hget("ads:ia:mem", "vendas").catch(() => null) : null; vendas = raw ? JSON.parse(raw) : []; }
  d.vendas_do_trafego_30_dias = vendas.slice(0, 80).map(v => ({ dia: String(v.dia || "").slice(0, 10), itens: String(v.itens || "").slice(0, 160), total: +v.total || 0, lucro: +v.lucro || 0 }));
  d.memoria = { licoes: mem.licoes.map((l, i) => ({ n: i, licao: l.t, de: l.fonte === "paulo" ? "Paulo (dono)" : "IA", desde: String(new Date(l.em).toISOString()).slice(0, 10) })),
    analises_anteriores: mem.hist.slice(-6).map(h => ({ dia: new Date(h.em).toISOString().slice(0, 10), nota: h.nota, resumo: h.resumo,
      sugestoes: h.acoes.map(a => ({ titulo: a.titulo, tipo: a.tipo, id: a.id, valor: a.valor, aplicada: !!a.aplicada, aplicada_em: a.aplicadaEm || null, numeros_na_epoca: a.antes || null, numeros_hoje: a.id ? iaNums(d, a.id) : null })) })) };
  return { d, mem };
}
async function ia(vendas, db) {
  const { d, mem } = await iaEntrada(db, vendas);
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 240000, maxRetries: 1 });
  let r;
  try {
    r = await client.beta.messages.create({
      model: IA_MODELO, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: IA_FORMATO } },
      system: IA_SISTEMA,
      messages: [{ role: "user", content: "Dados da conta de anúncios (JSON):\n" + JSON.stringify(d) + "\n\nAnalise e diga o que fazer para trazer mais clientes que compram, com mais lucro." }]
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw Object.assign(new Error("A chave da IA não foi aceita. Gere outra em console.anthropic.com."), { status: 502 });
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) throw Object.assign(new Error("A conta da IA está sem crédito. Coloque crédito em console.anthropic.com → Billing."), { status: 402 });
    if (e instanceof Anthropic.RateLimitError) throw Object.assign(new Error("A IA está ocupada agora. Tente de novo em 1 minuto."), { status: 429 });
    throw e;
  }
  if (r.stop_reason === "refusal") throw Object.assign(new Error("A IA não conseguiu analisar desta vez. Tente de novo mais tarde."), { status: 502 });
  if (r.stop_reason === "max_tokens") throw Object.assign(new Error("A análise ficou grande demais. Tente de novo."), { status: 502 });
  const txt = (r.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  let j; try { j = JSON.parse(txt); } catch (_) { throw Object.assign(new Error("A IA respondeu fora do formato. Tente de novo."), { status: 502 }); }
  const u = r.usage || {}, custo = ((u.input_tokens || 0) * 4 + (u.output_tokens || 0) * 20) / 1e6;
  return iaFinaliza(j, d, mem, db, { modelo: r.model, custo_usd: +custo.toFixed(4) });
}
// guarda a análise (venha da API paga ou do Claude Code pela assinatura) e atualiza a memória
async function iaFinaliza(j, d, mem, db, extra) {
  const ordem = { alto: 0, oportunidade: 1, medio: 2, baixo: 3 }, em = Date.now();
  // aprende: tira as lições que os números desmentiram (só as da IA; as do Paulo só ele apaga) e soma as novas
  const erradas = new Set((j.licoes_erradas || []).filter(i => mem.licoes[i] && mem.licoes[i].fonte !== "paulo"));
  mem.licoes = mem.licoes.filter((_, i) => !erradas.has(i)).concat((j.aprendizados || []).filter(t => t && !mem.licoes.some(l => l.t === t)).slice(0, 4).map(t => ({ t: String(t).slice(0, 300), fonte: "ia", em })));
  const itens = iaAcoes(j.acoes, d).sort((a, b) => (ordem[a.nivel] ?? 9) - (ordem[b.nivel] ?? 9));
  itens.forEach((x, i) => (x.i = i));
  mem.hist.push({ em, nota: j.nota | 0, resumo: j.resumo, acoes: itens.map(x => ({ i: x.i, titulo: x.titulo, tipo: x.acao ? x.acao.op : x.criar ? "criar_anuncio" : "nenhuma", id: (x.acao && x.acao.id) || (x.criar && x.criar.conjunto) || "", valor: (x.acao && x.acao.valor) || 0, antes: (x.acao && iaNums(d, x.acao.id)) || null })) });
  await iaGuarda(db, mem).catch(() => {});
  return { em, ...extra, aprendeu: (j.aprendizados || []).length, esqueceu: erradas.size, licoes: mem.licoes, resumo: j.resumo, nota: Math.max(0, Math.min(10, j.nota | 0)), pontos: j.pontos || [], textos: j.textos || [],
    itens, vendas: d.vendas_do_trafego_30_dias.length };
}

// GET ?op=ia (última análise da IA, sem custo) · POST {op:"ia", vendas} (nova análise, ~R$ 1)
// GET ?op=local&q= (cidades) · ?op=pixel · ?op=sugestoes (assistente do dia, guardado 5 min)
// POST {op:"imagem", dados:base64} → {hash} · {op:"video", fase:inicio|parte|fim, ...} → envio do vídeo em pedaços de ~1 MB
// POST {op:"criar", campanha, conjunto, anuncio, ligado, validar} → cria o anúncio (validar = só confere, não cria)
module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  // sugestão da IA para a conversa aberta no chat: liberada também para o vendedor (é ele quem responde)
  // COPILOTO AO VIVO: chegou mensagem do cliente com a conversa aberta → relê na hora (vendedor também pode).
  // Trava: no máximo 1 releitura por conversa a cada 20 s e 12 por minuto no total (poupa a cota da IA).
  if (req.method === "POST" && /op=ia_auto/.test(req.url)) { const b2 = await readBody(req).catch(() => ({})), id = String(b2.id || "").slice(0, 80), db2 = store();
    if (!id || /^g:/.test(id)) return send(res, 400, { error: { code: "valor", message: "conversa inválida" } });
    // 27/12: a resposta para esta mensagem já foi preparada pelo servidor → entrega na hora, sem gastar outra leitura
    if (b2.ate) { try { const p = await require("./_analise").sugestao(id); if (p.tem && Date.parse(p.ultima_msg) >= Date.parse(b2.ate) - 1500) return send(res, 200, p); } catch (_) {} }
    const min = Math.floor(Date.now() / 60000), cnt = String((await db2.hget("ia:auto", "_n").catch(() => "")) || "").split(":"), n = +cnt[0] === min ? +cnt[1] || 0 : 0;
    const ult = +((await db2.hget("ia:auto", id).catch(() => 0)) || 0);
    if (n >= 12 || Date.now() - ult < 8000) return send(res, 200, { pulou: true });
    await db2.hset("ia:auto", id, String(Date.now())).catch(() => {}); await db2.hset("ia:auto", "_n", min + ":" + (n + 1)).catch(() => {});
    const A = require("./_analise"); try { await A.refaz(db2, id, { c: { nome: b2.nome, tel: b2.tel }, ate: b2.ate }); } catch (e) { return send(res, 200, { erro: String(e.message || e).slice(0, 160) }); }
    return send(res, 200, await A.sugestao(id)); }
  // 🎬 BIBLIOTECA DE MÍDIA (vídeos, fotos e áudios prontos para mandar ao lead). Todos veem e mandam; só o gerente tira.
  { const qm = new URL(req.url, "http://x").searchParams;
    if (req.method === "GET" && qm.get("op") === "midia_lib") { const H = (await store().hgetall("midia:lib").catch(() => ({}))) || {}; return send(res, 200, { itens: Object.values(H).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em))) }); }
    if (req.method === "POST" && /op=midia_lib_(add|tira|nome)/.test(req.url)) { const b3 = await readBody(req).catch(() => ({})), db3 = store();
      if (/op=midia_lib_add/.test(req.url)) { const url = String(b3.url || ""); if (!/^https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\//.test(url)) return send(res, 400, { error: { code: "url", message: "Arquivo inválido" } });
        const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, tipo: ["video", "foto", "audio"].includes(b3.tipo) ? b3.tipo : "foto", mime: String(b3.mime || "").slice(0, 60), nome: String(b3.nome || "Mídia").slice(0, 80), por: String(b3.por || "").slice(0, 40), em: new Date().toISOString() };
        await db3.hset("midia:lib", it.id, JSON.stringify(it)); return send(res, 200, it); }
      if (/op=midia_lib_nome/.test(req.url)) { const raw = await db3.hget("midia:lib", String(b3.id || "")); if (!raw) return send(res, 404, { error: { code: "nao", message: "Não achei" } }); const it = JSON.parse(raw); it.nome = String(b3.nome || it.nome).slice(0, 80); if (typeof b3.legenda === "string") it.legenda = b3.legenda.slice(0, 1000); await db3.hset("midia:lib", it.id, JSON.stringify(it)); return send(res, 200, it); }
      if (await require("./_lib").ehVendApp(req)) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente tira mídia da biblioteca." } });
      const raw = await db3.hget("midia:lib", String(b3.id || "")); if (raw) { try { await require("@vercel/blob").del(JSON.parse(raw).url); } catch (_) {} } await db3.hdel("midia:lib", String(b3.id || "")); return send(res, 200, { ok: true }); } }
  // tabela de preços: todos veem; só o gerente salva
  { const qp = new URL(req.url, "http://x").searchParams;
    if (req.method === "GET" && qp.get("op") === "precos_estoque") { const k = await require("./_mensagens").conecta(); try { return send(res, 200, await require("./_analise").estoqueTabela(k)); } finally { await k.end().catch(() => {}); } }
    if (req.method === "GET" && qp.get("op") === "precos") { const P = require("./_precos"); const t = await P.carrega(store()); return send(res, 200, { ...t, padrao: !t.por && t === P.PADRAO }); } }
  // 22/12/2026 (Paulo): VALORES IPHONE — tabela própria do sistema (todos veem; vendedor do app só lê; gerência edita)
  if (/[?&]op=valores(&|$)/.test(req.url) && req.method === "GET") { try { return send(res, 200, await require("./_valores").tabela(store())); } catch (e) { return send(res, 502, { error: { code: "valores", message: String(e.message || e).slice(0, 200) } }); } }
  if (/[?&]op=valores_salva(&|$)/.test(req.url) && req.method === "POST") { const bv = await readBody(req).catch(() => ({}));
    if (await require("./_lib").ehVendApp(req)) return send(res, 403, { error: { code: "so_gerente", message: "Só a gerência edita a tabela de valores." } });
    try { return send(res, 200, await require("./_valores").salva(store(), bv, String(bv.quem || "Paulo").slice(0, 30))); } catch (e) { return send(res, 400, { error: { code: "valor", message: e.message } }); } }
  if (req.method === "POST" && /op=precos_salva/.test(req.url)) { req.body = await readBody(req).catch(() => ({})); if (await require("./_lib").ehVendApp(req)) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente muda a tabela de preços." } });
    try { return send(res, 200, await require("./_precos").salva(store(), req.body.tabela, req.body.quem, req.body.semLacrado)); } catch (e) { return send(res, 400, { error: { code: "valor", message: e.message } }); } }
  { const q0 = new URL(req.url, "http://x").searchParams; if (req.method === "GET" && q0.get("op") === "ia_sugestao") return send(res, 200, await require("./_analise").sugestao(String(q0.get("id") || ""))); }
  { const q1 = new URL(req.url, "http://x").searchParams; if (req.method === "GET" && q1.get("op") === "ana_fav") { const H = (await store().hgetall("ana:fav").catch(() => ({}))) || {}; return send(res, 200, { itens: Object.values(H).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em))) }); } }
  { const q2 = new URL(req.url, "http://x").searchParams; if (req.method === "GET" && q2.get("op") === "ia_fases") return send(res, 200, await require("./_analise").fases(String(q2.get("ids") || "").split(",").map(x => x.trim()).filter(x => x && !/^[gw]:/.test(x)).slice(0, 120))); }
  if (await require("./_lib").bloqueiaVendApp(req, res)) return;
  // 🎯 NPA (api/_npa.js): números, processo, ação e check de cada vendedor — só gerência
  { const qn = new URL(req.url, "http://x").searchParams, opn = String(qn.get("op") || "");
    if (opn === "npa" || opn === "npa_ia") { if (await require("./_lib").soDono(req, res)) return; const NP = require("./_npa");
      try {
        if (req.method === "GET" && opn === "npa") return send(res, 200, await NP.painel(store(), { dia: qn.get("dia") }));
        const bn = await readBody(req).catch(() => ({}));
        if (opn === "npa_ia") return send(res, 200, await NP.ia(store(), bn));
        return send(res, 200, await NP.salva(bn));
      } catch (e) { return send(res, 400, { error: { code: "npa", message: e.message } }); } } }
  // 📣 MARKETING · ofertas do Grupo VIP (api/_mkt.js) — gerente e equipe
  { const qk = new URL(req.url, "http://x").searchParams, opk = String(qk.get("op") || "");
    if (/^mkt_/.test(opk)) { const MK = require("./_mkt"), dbk = store();
      try {
        if (req.method === "GET" && opk === "mkt_ofertas") return send(res, 200, await MK.painel(dbk));
        if (req.method === "POST" && /^mkt_(salva|cfg|envia|apaga)$/.test(opk)) { const bk = await readBody(req).catch(() => ({})), nm = await require("./_lib").nomeAssinatura(req).catch(() => null); return send(res, 200, await MK[opk.slice(4)](dbk, bk, nm)); }
      } catch (e) { return send(res, 400, { error: { code: "mkt", message: String(e.message || e).slice(0, 200) } }); } } }
  const q = new URL(req.url, "http://x").searchParams, per = ["hoje", "ontem", "7d", "mes"].includes(q.get("per")) ? q.get("per") : "hoje";
  const temMeta = process.env.META_ACCESS_TOKEN, temWindsor = process.env.WINDSOR_API_KEY;
  if (req.headers["x-vercel-oidc-token"]) process.env.VERCEL_OIDC_TOKEN = String(req.headers["x-vercel-oidc-token"]);
  // Recuperar vendas (não depende do Meta)
  if (q.get("op") === "recupera" || /^recupera_/.test(String(q.get("op") || "")) || req.method === "POST") {
    const dbR = store();
    if (req.method === "GET" && q.get("op") === "recupera") { if (!dbR) return send(res, 500, { error: { code: "redis", message: "Sem banco" } }); return send(res, 200, await require("./_recupera").lista(dbR, { dias: q.get("dias") })); }
    if (req.method === "POST") {
      const bR = await readBody(req).catch(() => ({})); req.body = bR;
      if (/^recupera_/.test(String(bR.op || ""))) { const RC = require("./_recupera"), L = require("./_lib"), quem = await L.nomeAssinatura(req).catch(() => null);
        try {
          if (bR.op === "recupera_envia") return send(res, 200, await RC.envia(dbR, { id: bR.id, texto: bR.texto, assina: quem }));
          if (bR.op === "recupera_marca") return send(res, 200, await RC.marca(dbR, { id: bR.id, por: quem }));
          if (bR.op === "recupera_desfaz") return send(res, 200, await RC.desfaz(dbR, { id: bR.id }));
          return send(res, 400, { error: { code: "op", message: "Operação desconhecida" } });
        } catch (e) { return send(res, e.code === "valor" ? 400 : e.status === 429 ? 429 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 220) } }); }
      }
    }
  }
  // o relógio (op=relogio) roda mesmo sem a chave do Meta — antes ficava parado inteiro sem ela (descoberto na mudança de conta, 02/12/2026)
  const ehRelogio = req.method === "POST" && (await readBody(req).catch(() => ({}))).op === "relogio";
  if (!temMeta && !temWindsor && !ehRelogio) return send(res, 200, { configurado: false });
  const db = store(), limpa = () => db && db.hdel("ads:cache", "ads:" + per).catch(() => {});
  try {
    if (req.method === "POST") {
      if (!temMeta && !ehRelogio) return send(res, 400, { error: { code: "so_meta", message: "Mexer nos anúncios precisa da chave do Facebook" } });
      const b = await readBody(req).catch(() => ({})), id = String(b.id || "").replace(/\D/g, "");
      // apaga as origens recuperadas do histórico (só via "historico"; as do WhatsApp ficam)
      // relógio geral (o banco chama a cada 2 min): Instagram, automações da DIANA, análise das conversas e qualidade dos leads
      if (b.op === "relogio") {
        // ECONOMIA (02/12/2026: a Vercel pausou por passar do limite de processamento do plano grátis):
        // de dia (8h-23h) as tarefas pesadas rodam 2,5x mais espaçadas; de madrugada só o essencial (WhatsApp/histórico), e o resto a cada 30 min.
        const hBR = +new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date()), noite = hBR >= 23 || hBR < 8;
        const LEVE = { valores: 1, vigia: 1, wahahist: 1, espera: 1, mya: 1, igstories: 1, dcespelho: 1 }, fator = k => LEVE[k] ? 1 : noite ? 16 : 2.5;
        // ECONOMIA DO REDIS (08/12/2026): lê os horários de todas as tarefas de uma vez (era 1 leitura por tarefa a cada 2 min)
        const RL = (await db.hgetall("relogio").catch(() => null)) || {};
        const R = {}, vez = async (k, ms) => { ms = Math.max(ms, ms * fator(k)); const u = +RL[k] || 0; if (Date.now() - u < ms) return false; await db.hset("relogio", k, String(Date.now())).catch(() => {}); return true; };
        await Promise.all([
          (async () => { try { R.instagram = await require("./_insta").tick(db); } catch (e) { R.instagram = { erro: e.message }; } })(),
          (async () => { try { if (await vez("igstories", 3300000)) { const c = await require("./_insta").conta(db); if (c.igId) R.igstories = (await require("./_instaanalise").stories(db, c.igId)).length; } } catch (e) { R.igstories = { erro: e.message }; } })(),
          (async () => { try { if (await vez("igauto", 100000)) R.igauto = await require("./_instaauto").tick(db); } catch (e) { R.igauto = { erro: e.message }; } })(),
          (async () => { try { if (await vez("vigia", 110000)) R.whatsapp = await require("./_vigia").tick(db); } catch (e) { R.whatsapp = { erro: e.message }; } })(),
          (async () => { try { if (await vez("espera", 100000)) R.espera = await require("./_espera").tick(db); } catch (e) { R.espera = { erro: e.message }; } })(),
          (async () => { try { if (await vez("wahahist", 100000)) R.wahahist = await require("./_wahahist").tick(db, 50000); } catch (e) { R.wahahist = { erro: e.message }; } })(),
          (async () => { try { if (await vez("followup", 110000)) R.followup = await require("./_followup").tickAuto(db); } catch (e) { R.followup = { erro: e.message }; } })(),
          (async () => { try { if (await vez("conectores", 100000)) R.conectores = await require("./_conectores").tick(db); } catch (e) { R.conectores = { erro: e.message }; } })(),
          (async () => { try { if (await vez("negocios", 100000)) R.negocios = await require("./_negocios").tick(db); } catch (e) { R.negocios = { erro: e.message }; } })(),
          (async () => { try { if (await vez("dcespelho", 100000)) R.dcespelho = await require("./_dcespelho").tick(db, 50000); } catch (e) { R.dcespelho = { erro: e.message }; } })(),
          (async () => { if (b.semDiana) return; try { R.diana = await require("./_dianaexec").tick(60000); } catch (e) { R.diana = { erro: e.message }; } })(),
          (async () => { try { if (await vez("tendencias", 600000)) R.tendencias = await require("./_tendencias").tick(db); } catch (e) { R.tendencias = { erro: e.message }; } })(),
          (async () => { try { if (await vez("chegada", 590000)) R.chegada = await require("./_chegada").tick(db); } catch (e) { R.chegada = { erro: e.message }; } })(),
          (async () => { try { if (await vez("analise", 110000)) R.analise = await require("./_analise").aquece(db, { max: 3, maxMs: 60000 }); } catch (e) { R.analise = { erro: e.message }; } })(),
          (async () => { try { if (await vez("ligavendas", 600000)) R.ligavendas = await require("./_analise").ligaVendas(7); } catch (e) { R.ligavendas = { erro: e.message }; } })(),
          (async () => { try { if (await vez("vipsnap", 1500000)) R.vipsnap = await require("./_vipanalise").snapshot(db); } catch (e) { R.vipsnap = { erro: e.message }; } })(),
          (async () => { try { if (await vez("valores", 110000)) R.valores = await require("./_valores").tick(db); } catch (e) { R.valores = { erro: e.message }; } })(),
          (async () => { try { if (await vez("mya", 600000)) R.mya = await require("./_mya").tick(db); } catch (e) { R.mya = { erro: e.message }; } })(),
          (async () => { try { if (await vez("qualidade", 110000)) { const r = await qualidade(db, "mes", temMeta, { max: 10, maxMs: 40000 }); R.qualidade = { lidas: r.feitosAgora, faltam: r.pendentes }; } } catch (e) { R.qualidade = { erro: e.message }; } })()
        ]);
        try { R.vigiadados = await require("./_vigiadados").tick(db, R); } catch (e) { R.vigiadados = { erro: e.message }; } // 17/12: aviso quando algo parar de gravar
        await db.hset("relogio", "ultimo", JSON.stringify({ em: Date.now(), R })).catch(() => {});
        return send(res, 200, R);
      }
      if (/^ig_/.test(String(b.op || ""))) { const I = require("./_insta");
        if (b.op === "ig_salva") return send(res, 200, { post: await I.salva(db, b) });
        if (b.op === "ig_apaga") return send(res, 200, await I.apaga(db, b.id));
        if (b.op === "ig_publicar") return send(res, 200, { post: await I.publicaAgora(db, b.id) });
        if (b.op === "ig_lancamento") return send(res, 200, await I.lancamento(db, b));
        if (b.op === "ig_legenda") return send(res, 200, await I.legendaIA(b));
        if (b.op === "ig_tick") return send(res, 200, await I.tick(db));
        const A = require("./_instaauto");
        if (b.op === "ig_auto_salva") return send(res, 200, { regra: await A.salva(db, b) });
        if (b.op === "ig_auto_liga") return send(res, 200, { regra: await A.liga(db, b.id, b.ativo) });
        if (b.op === "ig_auto_apaga") return send(res, 200, await A.apaga(db, b.id));
        if (b.op === "ig_auto_volta") return send(res, 200, { regra: await A.volta(db, b.regra) });
        if (b.op === "ig_auto_testa") return send(res, 200, await A.testa(db, b));
        if (b.op === "ig_auto_roda") return send(res, 200, await A.tick(db));
        if (b.op === "ig_analise_ia") return send(res, 200, await require("./_instaanalise").analiseIA(db, b));
      }
      if (b.op === "ana_fav") { const conv = String(b.conv || "").slice(0, 80), em = String(b.em || "").slice(0, 40); if (!conv || !em) return send(res, 400, { error: { code: "valor", message: "Mensagem sem identificação" } }); const k = conv + "|" + em;
        if (b.acao === "tira") { await db.hdel("ana:fav", k); return send(res, 200, { ok: true, k }); }
        const it = { k, conv, em, texto: String(b.texto || "").slice(0, 800), cliente: !!b.cliente, nome: String(b.nome || "").slice(0, 80), tel: String(b.tel || "").slice(0, 20), atendente: String(b.atendente || "").slice(0, 40), nota: String(b.nota || "").slice(0, 300), criado: Date.now() };
        await db.hset("ana:fav", k, JSON.stringify(it)); return send(res, 200, { ok: true, item: it }); }
      if (b.op === "analise_aquece") return send(res, 200, await require("./_analise").aquece(db, { max: Math.min(8, +b.max || 4), maxMs: Math.min(240000, +b.maxMs || 50000), dias: Math.min(120, +b.dias || 90) }));
      // TENDÊNCIAS (Trend Intelligence): coleta do Instagram, análise com roteiro, temas do momento, salvar, hashtags
      if (/^tend_/.test(b.op || "")) { const T = require("./_tendencias");
        if (b.op === "tend_coleta") return send(res, 200, await T.coleta(db));
        if (b.op === "tend_analisa") return send(res, 200, await T.analisa(db, String(b.id || "")));
        if (b.op === "tend_temas") return send(res, 200, await T.temas(db));
        if (b.op === "tend_salva") return send(res, 200, await T.salva(String(b.id || ""), !!b.on));
        if (b.op === "tend_cfg") return send(res, 200, await T.config(db, b.tags, b.perfis));
        if (b.op === "tend_semana") return send(res, 200, await T.semanaFundo(db, { inicio: b.inicio }));
        if (b.op === "tend_semana_dia") return send(res, 200, await T.semanaDia(db, b));
        if (b.op === "tend_semana_agenda") return send(res, 200, await T.semanaAgenda(db, b));
        return send(res, 400, { error: { code: "op", message: "op inválida" } }); }
      if (b.op === "analise_refaz") return send(res, 200, await require("./_analise").refaz(db, String(b.id || "")));
      if (b.op === "analise_teste_audio") return send(res, 200, await require("./_analise").testaTranscricao(String(b.url || "")));
      if (b.op === "qualidade_aquece") { const r = await qualidade(db, "mes", temMeta, { max: 12, maxMs: 45000 }); let r2 = null; if (!r.pendentes && !r.limite) r2 = await qualidade(db, "90d", temMeta, { max: 12, maxMs: 45000 }); return send(res, 200, { mes: { lidas: r.feitosAgora, faltam: r.pendentes }, d90: r2 && { lidas: r2.feitosAgora, faltam: r2.pendentes } }); }
      if (b.op === "rastreio_refaz") return send(res, 200, await require("./_auto").rastreioRefaz(db, { maxMs: Math.min(240000, +b.maxMs || 200000), soDatacrazy: !!b.soDatacrazy }));
      if (b.op === "origem_apaga") { const O = (await db.hgetall("origem:tel").catch(() => ({}))) || {}; let n = 0; for (const [tel, v] of Object.entries(O)) { let o = {}; try { o = JSON.parse(v); } catch (_) {} if (o.via === "historico") { await db.hdel("origem:tel", tel); n++; } } return send(res, 200, { ok: true, apagadas: n }); }
      if (b.op === "origem_importa") { let n = 0; for (const x of (Array.isArray(b.itens) ? b.itens : []).slice(0, 300)) { const tel = String(x.tel || "").replace(/\D/g, ""); if (tel.length < 12 || tel.length > 13) continue; if (await db.hsetnx("origem:tel", tel, JSON.stringify({ nome: String(x.nome || "Anúncio").slice(0, 120), generico: !!x.generico, dia: String(x.dia || "").slice(0, 10), via: "historico", motivo: String(x.motivo || "").slice(0, 120) }))) n++; } return send(res, 200, { ok: true, gravadas: n }); }
      if (b.op === "imagem") return send(res, 200, await imagem(String(b.dados || "")));
      if (b.op === "video") return send(res, 200, await video(b));
      // memória da IA: marcar sugestão aplicada, ensinar uma lição, esquecer uma lição
      // o app manda as vendas do tráfego (só ele tem a lista pronta) para a análise pela assinatura
      if (b.op === "ia_vendas") { if (db && Array.isArray(b.vendas)) await db.hset("ads:ia:mem", "vendas", JSON.stringify(b.vendas.slice(0, 80))); return send(res, 200, { ok: true }); }
      // análise feita pelo Claude Code (assinatura do Paulo): mesmo formato da IA, mesmas travas e memória
      if (b.op === "ia_salva") {
        const j = b.resultado || {};
        if (typeof j.resumo !== "string" || !Array.isArray(j.acoes)) return send(res, 400, { error: { code: "formato", message: "Resultado fora do formato" } });
        const { d, mem } = await iaEntrada(db);
        const out = await iaFinaliza(j, d, mem, db, { modelo: "Claude (assinatura)", gratis: true });
        if (db) await db.hset("ads:cache", "ia", JSON.stringify(out)).catch(() => {});
        return send(res, 200, out);
      }
      if (b.op === "ia_aplicou" || b.op === "ia_licao" || b.op === "ia_esquece") {
        const m = await iaMem(db);
        if (b.op === "ia_aplicou") { const h = m.hist.find(x => x.em === +b.em), a = h && h.acoes.find(x => x.i === +b.i); if (a) { a.aplicada = true; a.aplicadaEm = hoje(); } }
        if (b.op === "ia_licao" && String(b.texto || "").trim()) m.licoes.push({ t: String(b.texto).trim().slice(0, 300), fonte: "paulo", em: Date.now() });
        if (b.op === "ia_esquece") m.licoes.splice(+b.i, 1);
        await iaGuarda(db, m);
        const raw = db && await db.hget("ads:cache", "ia").catch(() => null); if (raw) { const c = JSON.parse(raw); c.licoes = m.licoes; if (b.op === "ia_aplicou" && c.em === +b.em) (c.itens[+b.i] || {}).aplicada = true; await db.hset("ads:cache", "ia", JSON.stringify(c)); }
        return send(res, 200, { ok: true, licoes: m.licoes });
      }
      if (b.op === "ia") {
        if (!process.env.ANTHROPIC_API_KEY) return send(res, 400, { error: { code: "sem_ia", message: "Falta a chave da IA (ANTHROPIC_API_KEY) no servidor" } });
        const out = await ia(b.vendas, db); if (db) await db.hset("ads:cache", "ia", JSON.stringify(out)).catch(() => {});
        return send(res, 200, out);
      }
      if (b.op === "criar") {
        const r = await criar(b);
        if (db && r.codigo) { const c = JSON.parse((await db.hget("ads:codigos", "todos")) || "{}"); c[r.codigo] = { adId: r.anuncio, nome: r.nome, msg: r.msgPronta, criado: hoje() }; await db.hset("ads:codigos", "todos", JSON.stringify(c)); }
        if (db && !b.validar) for (const p of ["hoje", "ontem", "7d", "mes"]) await db.hdel("ads:cache", "ads:" + p).catch(() => {}); if (db) await db.hdel("ads:cache", "sug").catch(() => {});
        return send(res, 200, r);
      }
      if (!id) return send(res, 400, { error: { code: "id", message: "Faltou o item" } });
      if (b.op === "liga") await liga(id, !!b.ativo);
      else if (b.op === "orcamento") await orcamento(id, +b.valor);
      else return send(res, 400, { error: { code: "op", message: "op desconhecida" } });
      // o painel tem que mostrar a mudança na hora: apaga o que estava guardado
      if (db) for (const p of ["hoje", "ontem", "7d", "mes"]) await db.hdel("ads:cache", "ads:" + p).catch(() => {}); if (db) await db.hdel("ads:cache", "sug").catch(() => {});
      return send(res, 200, { ok: true });
    }
    if (temMeta && q.get("op") === "local") return send(res, 200, await buscaLocal(q.get("q") || ""));
    if (q.get("op") === "ia") { const raw = db ? await db.hget("ads:cache", "ia").catch(() => null) : null, m = await iaMem(db); return send(res, 200, Object.assign(raw ? JSON.parse(raw) : { vazio: true }, { ligada: !!process.env.ANTHROPIC_API_KEY, licoes: m.licoes, analises: m.hist.length })); }
    // o que a IA recebe (para conferir; não chama a IA)
    if (temMeta && q.get("op") === "ia_dados") { const { d } = await iaEntrada(db); return send(res, 200, { instrucoes: IA_SISTEMA, formato: IA_FORMATO, dados: d }); }
    if (temMeta && q.get("op") === "pixel") return send(res, 200, await pixel());
    // Meta Ads na DIANA: investido × vendas de quem chamou vindo de anúncio (origem:tel = WhatsApp/DataCrazy)
    if (q.get("op") === "anuncio_conversa") {
      const dc = require("./_dc"), fim8 = String(q.get("tel") || "").replace(/\D/g, "").slice(-8); if (fim8.length < 8) return send(res, 400, { error: { code: "tel", message: "Telefone inválido" } });
      // já guardada no banco da DIANA: abre na hora (a qualidade dos leads atualiza o histórico sozinha)
      if (q.get("vivo") !== "1") { try { const H = await histLe(fim8); if (H && H.length) return send(res, 200, { achou: true, guardada: true, nome: "", atendentes: [], mensagens: H.map(m => ({ em: m.criado_em, texto: m.texto, cliente: m.cliente, interna: m.interna, anexos: m.anexos || [] })) }); } catch (_) {} }
      const L = (await dc.conversas({ status: "all", take: 10, search: fim8 })).data || [], c = L.find(x => String(x.contactId || "").replace(/\D/g, "").endsWith(fim8) && !x.isGroup) || null;
      if (!c) return send(res, 200, { achou: false, mensagens: [] });
      const M = (await dc.mensagens(c.id, 120)).filter(m => !m.deleted).reverse();
      return send(res, 200, { achou: true, nome: c.contactName || c.name || "", atendentes: (c.attendants || []).map(a => a.name).filter(Boolean), mensagens: M.map(m => ({ em: m.createdAt, texto: m.body, cliente: m.received, interna: m.isInternal, anexos: m.attachments })) });
    }
    if (q.get("op") === "anuncios_retorno") return send(res, 200, await anunciosRetorno(db, q.get("p"), temMeta));
    if (q.get("op") === "ig_analise") return send(res, 200, await require("./_instaanalise").analise(db, { dias: q.get("dias"), de: q.get("de"), ate: q.get("ate"), fresca: q.get("fresca") === "1" }));
    // miniatura de post do Instagram para o PDF (o navegador não pode ler a imagem direto do CDN da Meta); só endereços do Instagram/Facebook
    if (q.get("op") === "ig_thumb") { const u = String(q.get("u") || ""); let h = ""; try { h = new URL(u).hostname; } catch (_) {}
      if (!/^https:\/\//.test(u) || !/(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(h)) return send(res, 400, { error: { code: "url", message: "Endereço não permitido" } });
      const r = await fetch(u, { redirect: "error" }); if (!r.ok) return send(res, 502, { error: { code: "thumb", message: "Erro " + r.status } });
      const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 6e6) return send(res, 413, { error: { code: "grande", message: "Imagem grande demais" } });
      res.statusCode = 200; res.setHeader("Content-Type", /^image\//.test(r.headers.get("content-type") || "") ? r.headers.get("content-type") : "image/jpeg"); res.setHeader("Cache-Control", "private, max-age=3600"); return res.end(buf); }
    // relatório para o marketing: período (padrão: dia 1 até hoje) × mesmo período do mês passado; texto de WhatsApp + dados para o PDF
    if (q.get("op") === "ig_relatorio") return send(res, 200, await require("./_igrelatorio").relatorio(db, { de: q.get("de"), ate: q.get("ate"), fresca: q.get("fresca") === "1", semIa: q.get("ia") === "0" }));
    if (q.get("op") === "ig_auto") return send(res, 200, await require("./_instaauto").painel(db));
    if (q.get("op") === "ig_midias") return send(res, 200, await require("./_instaauto").midias(db));
    // perfil da loja: todas as fotos e vídeos (guarda 20 min)
    if (q.get("op") === "ig_perfil") { const I = require("./_insta"); const raw = q.get("fresca") === "1" ? null : await db.hget("ig:perfil", "v").catch(() => null), cc = raw ? JSON.parse(raw) : null;
      if (cc && Date.now() - cc.em < 20 * 60000) return send(res, 200, cc);
      const c = await I.conta(db); if (!c.igId) throw new Error((c.problemas || []).join("; ") || "Instagram da loja não está ligado");
      const F = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count", P = [];
      let j = await I.g(c.igId + "/media", { fields: F, limit: "100" });
      for (let i = 0; i < 5; i++) { P.push(...(j.data || [])); const nx = j.paging && j.paging.next && j.paging.cursors && j.paging.cursors.after; if (!nx) break; j = await I.g(c.igId + "/media", { fields: F, limit: "100", after: nx }); }
      const out = { em: Date.now(), conta: { usuario: c.usuario, foto: c.foto, seguidores: c.seguidores, posts: c.posts }, itens: P.map(p => ({ id: p.id, tipo: p.media_type, legenda: String(p.caption || "").slice(0, 300), midia: p.media_type === "VIDEO" ? (p.thumbnail_url || "") : (p.media_url || ""), video: p.media_type === "VIDEO" ? (p.media_url || "") : "", link: p.permalink, ts: p.timestamp, likes: p.like_count || 0, comments: p.comments_count || 0 })) };
      await db.hset("ig:perfil", "v", JSON.stringify(out)).catch(() => {}); return send(res, 200, out); }
    // 📢 anúncios patrocinados em vídeo rodando no Brasil (Apify lê a Biblioteca de Anúncios; ver api/_patrocinados.js)
    if (q.get("op") === "tend_anuncios") return send(res, 200, await require("./_patrocinados").busca(db, q.get("q")));
    if (q.get("op") === "ig") { const I = require("./_insta"); const [conta, posts] = await Promise.all([I.conta(db, q.get("fresca") === "1"), I.lista(db)]); const rel = JSON.parse((await db.hget("relogio", "ultimo").catch(() => null)) || "null"); return send(res, 200, { conta, posts, relogio: rel && rel.em }); }
    if (q.get("op") === "ana_fav") { const H = (await db.hgetall("ana:fav").catch(() => ({}))) || {}; return send(res, 200, { itens: Object.values(H).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em))) }); }
    if (q.get("op") === "troca") return send(res, 200, await require("./_troca").relatorio({ dias: q.get("dias"), de: q.get("de"), ate: q.get("ate") }));
    if (q.get("op") === "vip_analise") return send(res, 200, await require("./_vipanalise").analise(db));
    if (q.get("op") === "placar") return send(res, 200, await require("./_placar").placar());
    if (q.get("op") === "painelcrm") return send(res, 200, await require("./_painelcrm").painel({ de: q.get("de"), ate: q.get("ate") }));
    if (q.get("op") === "analise") return send(res, 200, await require("./_analise").relatorio(db, { dias: q.get("dias"), de: q.get("de"), ate: q.get("ate") }));
    // MyA: avaliação dos vendedores (dia/semana/mês). GET lê o guardado (ou só os números); gerar=1 refaz com o texto da IA (só gerência)
    // MINHA OPERAÇÃO: 1ª tela do app DIANA CRM, só do vendedor logado (o gerente pode olhar a de qualquer um com &nome=)
    if (q.get("op") === "avaliacao_at") { const L = require("./_lib"); let nome = await L.vendedorCrm(req); if (L.ehDono(req)) nome = String(q.get("nome") || nome || "Luiz").slice(0, 60);
      if (!nome) return send(res, 200, { vazio: true }); return send(res, 200, await require("./_avaliacao").avaliacao(db, nome)); }
    if (q.get("op") === "minha_op") { const L = require("./_lib"); let nome = await L.vendedorCrm(req); if (!nome && L.ehDono(req)) nome = String(q.get("nome") || "").slice(0, 60);
      if (!nome) return send(res, 200, { nome: "", vazio: true }); return send(res, 200, await require("./_minhaop").minhaOperacao(db, nome)); }
    if (q.get("op") === "myafolha") { if (await require("./_lib").soDono(req, res)) return; return send(res, 200, await require("./_mya").folha(db, { dia: q.get("dia"), gerar: q.get("gerar") === "1" })); }
    if (q.get("op") === "mya") { const o = { tipo: q.get("tipo"), dia: q.get("dia") }; if (q.get("gerar") === "1") { if (await require("./_lib").soDono(req, res)) return; return send(res, 200, await require("./_mya").gerar(db, o)); } return send(res, 200, await require("./_mya").ler(db, o)); }
    if (q.get("op") === "tend_semana") return send(res, 200, await require("./_tendencias").semanaLer(db));
    if (q.get("op") === "tend") return send(res, 200, await require("./_tendencias").lista(db, { ord: q.get("ord"), q: q.get("q"), tag: q.get("tag"), salvos: q.get("salvos"), pais: q.get("pais"), pessoa: q.get("pessoa") }));
    if (q.get("op") === "procura_lista") { const j = await require("./_analise").listaProcura({ dias: q.get("dias") }); const vv = require("./_lib").vendedorVe; if (typeof vv === "function" && typeof euCrm !== "undefined") j.itens = j.itens.filter(i => vv(i.vendedor, euCrm)); return send(res, 200, j); }
    if (q.get("op") === "procurados") return send(res, 200, await require("./_analise").procurados(db, { dias: q.get("dias"), de: q.get("de"), ate: q.get("ate") }));
    if (q.get("op") === "analise_conversa") return send(res, 200, await require("./_analise").detalhe(db, String(q.get("id") || "")));
    if (q.get("op") === "qualidade") return send(res, 200, await qualidade(db, q.get("p"), temMeta, { max: Math.min(25, +q.get("max") || 15) }));
    // gasto, conversas, cliques e impressões de cada dia (controle de tráfego do app)
    if (temMeta && q.get("op") === "diario") {
      const de = /^\d{4}-\d\d-\d\d$/.test(q.get("de")) ? q.get("de") : hoje().slice(0, 8) + "01", ate = /^\d{4}-\d\d-\d\d$/.test(q.get("ate")) ? q.get("ate") : hoje();
      const k = "dia:" + de + ":" + ate, raw = db ? await db.hget("ads:cache", k).catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
      if (c && Date.now() - c.em < (ate < hoje() ? 6 * 3600e3 : 120e3)) return send(res, 200, c);
      const j = await meta((await conta()) + "/insights", { fields: "spend,clicks,impressions,actions", time_range: JSON.stringify({ since: de, until: ate }), time_increment: "1", limit: "100" });
      const out = { em: Date.now(), dias: (j.data || []).map(x => ({ dia: x.date_start, spend: n(x.spend), conv: conv(x.actions), clicks: n(x.clicks), impr: n(x.impressions) })) };
      if (db) db.hset("ads:cache", k, JSON.stringify(out)).catch(() => {});
      return send(res, 200, out);
    }
    if (temMeta && q.get("op") === "sugestoes") {
      const raw = db ? await db.hget("ads:cache", "sug").catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
      if (c && Date.now() - c.em < 5 * 60000 && !q.get("fresco")) return send(res, 200, c);
      const out = await sugestoes(); if (db) db.hset("ads:cache", "sug", JSON.stringify(out)).catch(() => {});
      return send(res, 200, out);
    }
    if (q.get("op") === "campanha") {
      if (!temMeta) return send(res, 400, { error: { code: "so_meta", message: "Detalhes da campanha precisam da chave do Facebook" } });
      return send(res, 200, await campanha(String(q.get("id") || "").replace(/\D/g, ""), per));
    }
    // guarda 60 s: várias telas abertas não estouram o limite de leituras do Facebook
    const k = "ads:" + per, raw = db && !q.get("fresco") ? await db.hget("ads:cache", k).catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
    if (c && Date.now() - c.em < 60000) return send(res, 200, c);
    try {
      const out = Object.assign(temMeta ? await daMeta(per) : await daWindsor(per), { configurado: true, per, em: Date.now() });
      // ligadas primeiro (as que estão rodando no topo), depois por gasto
      out.campanhas.sort((a, b) => (b.ligada - a.ligada) || ((b.rodando || 0) - (a.rodando || 0)) || b.spend - a.spend);
      if (db) db.hset("ads:cache", k, JSON.stringify(out)).catch(() => {});
      send(res, 200, out);
    } catch (e) {
      if (c) return send(res, 200, Object.assign(c, { aviso: e.message }));
      throw e;
    }
  } catch (e) {
    limpa();
    send(res, e.code === "valor" || e.code === "conta" ? 400 : 502, { error: { code: e.code || "ads", message: String(e.message || e).slice(0, 300) } });
  }
};
module.exports._t = { intervalo, fecha, publico, qualidade, analisaConversa };

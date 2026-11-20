"use strict";
// IPHONE NA TROCA · quantas pessoas conversaram por dia no WhatsApp, quantas querem dar o iPhone na troca (e qual modelo)
// e quantas trocas fecharam de verdade (pagamento "troca" nas vendas do Mercado Fone). Compara com o período anterior.
// Lê conv_hist (conversas guardadas), conv_analise (nome/resultado) e vendas/venda_pagamentos. Só leitura.
const TROCA_FORMA = 25414;

// ---- quem quer dar o aparelho na troca ----
const FICHA = /ficha de pr[eé].{0,3}avalia/i;
const SIM = new RegExp([
  "\\b(na|de|em|pela|com|a) troca\\b", "\\btroca(r)? (n|d|pel)?[oa]s? (meu|minha|o meu|a minha)\\b", "\\bcomo entrada\\b", "\\b(de|na|como) entrada (o|meu|minha)\\b", "\\bentrar com (o meu |a minha |o |meu |minha )?(iphone|aparelho|celular|cel)\\b", "\\btroca (pelo|pela|por|pra|para)\\b", "\\b(quero|fazer|faço|faz|faria) (a |uma )?troca\\b",
  "\\bdar (o |meu |minha |o meu )?(iphone|aparelho|celular|cel|ip)\\b", "\\bvalor (no|do) meu (aparelho|iphone|celular)\\b", "\\bbase de troca\\b",
  "\\b(pega|pegam|aceita|aceitam|compra|compram|avalia|avaliam|avaliar) (o |um )?(meu|outro|iphone|aparelho|celular)( usado)?( (na|em|como) (troca|entrada))?\\b",
  "\\btrocar (o |meu |minha |o meu )?(iphone|aparelho|celular|cel|ip)\\b", "\\b(meu|o meu) (iphone|aparelho|celular|cel)\\b.{0,40}\\b(troca|entrada|avalia|vale|pega)"
].join("|"), "i");
const NAO = /\bn[aã]o (vou|irei|quero|pretendo|vai|vo) (dar|trocar|entrar)|n[aã]o quero (a )?(base de )?troca|\bsem (a )?troca\b|\btroca(r)? (a |de |o )?(tela|bateria|vidro|pe[cç]a|tampa|c[aâ]mera|conector|traseira|frontal|display)|\btrocad[ao]s?\b/i;
const quer = t => { t = String(t || ""); if (FICHA.test(t)) return true; return SIM.test(t) && !NAO.test(t); };

// modelo que a pessoa OFERECE (na ficha ou "tenho um 13", "meu 14 pro", "na troca em iPhone 13")
const MOD = "(?:iphone|ip|i phone)?\\s*(\\d{1,2}e?|xr|xs max|xs|x|se)(?:\\s*(pro max|pro|plus|mini|max))?";
function modelo(t) {
  t = String(t || "");
  let m = t.match(/modelo\s*:\s*(?:iphone|ip)?\s*([^\n]{1,30})/i);
  if (m) { const x = m[1].match(new RegExp("^" + MOD, "i")); if (x) return fmt(x[1], x[2]); }
  t = t.replace(/\s+/g, " ");
  m = t.match(new RegExp("\\b(?:tenho (?:um |uma )?|meu |o meu |minha |dar (?:o |meu )?|troca (?:em|no|com|do|de) (?:um |o |meu )?|entrada (?:o |meu |um )?)" + MOD + "\\b", "i"));
  if (m && /\d|x|se/i.test(m[1])) return fmt(m[1], m[2]);
  return null;
}
function fmt(n, v) { n = String(n || "").toUpperCase().replace("E", "e"); if (!/^(\d{1,2}e?|XR|XS MAX|XS|X|SE)$/i.test(n)) return null; if (/^\d+$/.test(n) && (+n < 6 || +n > 18)) return null; return ("iPhone " + n + (v ? " " + v.replace(/\b\w/g, c => c.toUpperCase()) : "")).trim(); }

const hojeBR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
const menos = (d, n) => new Date(Date.parse(d + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
const ehDia = s => /^\d{4}-\d\d-\d\d$/.test(String(s || ""));
const fim8 = t => String(t || "").replace(/\D/g, "").slice(-8);

async function relatorio(o = {}) {
  const hj = hojeBR(); let de, ate;
  if (ehDia(o.de)) { de = o.de; ate = ehDia(o.ate) ? o.ate : o.de; if (ate < de) [de, ate] = [ate, de]; }
  else if (o.dias === "ontem") de = ate = menos(hj, 1);
  else { const n = Math.min(120, Math.max(1, +o.dias || 30)); de = menos(hj, n - 1); ate = hj; }
  if (ate > hj) ate = hj;
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) + 1, deAnt = menos(de, dias), ateAnt = menos(de, 1);
  const T = d => new Date(d + "T00:00:00-03:00").toISOString(), T2 = d => new Date(d + "T23:59:59.999-03:00").toISOString();
  // dias "corridos" do período atual (hoje conta só até agora): a média por dia não fica puxada para baixo
  const diasMedia = ate === hj ? Math.max(1, dias - 1 + Math.min(1, (Date.now() - Date.parse(T(hj))) / 864e5)) : dias;
  const { Client } = require("pg"), k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); // conexão simples só de leitura
  const q = async (s, p) => { await k.query("begin transaction read only"); try { const r = await k.query(s, p); await k.query("commit"); return r.rows; } catch (e) { await k.query("rollback").catch(() => {}); throw e; } };
  try {
    // uma consulta de cada vez (a mesma conexão não roda duas transações juntas)
    const M = await q(`select tel, criado_em, left(texto, 700) texto from public.conv_hist where cliente and not coalesce(interna, false) and criado_em >= $1 and criado_em <= $2 order by criado_em`, [T(deAnt), T2(ate)]);
    const V = await q(`select v.id_mf, v.data, v.cliente_nome, v.vendedor, v.total, p.valor, p.detalhes from public.venda_pagamentos p join public.vendas v on v.id_mf = p.venda_id_mf
          where p.forma_id = $3 and coalesce(v.status, '') not ilike 'cancel%' and v.data >= $1 and v.data <= $2 order by v.data desc`, [T(deAnt), T2(ate), TROCA_FORMA]);
    const A = await q(`select distinct on (right(regexp_replace(tel, '\\D', '', 'g'), 8)) right(regexp_replace(tel, '\\D', '', 'g'), 8) t8, nome, dados->>'resultado' resultado, conv_id from public.conv_analise where ultima_msg >= $1 order by right(regexp_replace(tel, '\\D', '', 'g'), 8), ultima_msg desc`, [T(deAnt)]);
    // vendas do período com o telefone do cliente (para saber quem conversou E comprou = conversão)
    const C = await q(`select v.id_mf, v.data, v.total, right(regexp_replace(coalesce(c.telefone, ''), '\\D', '', 'g'), 8) t8 from public.vendas v left join public.clientes c on c.id_mf = v.cliente_id_mf
          where coalesce(v.status, '') not ilike 'cancel%' and v.data >= $1 and v.data <= $2`, [T(deAnt), T2(ate)]);
    const nomes = {}; for (const a of A) nomes[a.t8] = a;
    const dia = t => new Date(new Date(t).getTime() - 3 * 36e5).toISOString().slice(0, 10);
    const per = d => d >= de ? "a" : "b";
    const conv = { a: new Map(), b: new Map() }, pessoas = { a: new Set(), b: new Set() }, troca = { a: new Map(), b: new Map() }, porDia = {};
    for (const m of M) {
      const d = dia(m.criado_em), p = per(d), t8 = fim8(m.tel); if (!t8) continue;
      pessoas[p].add(t8); const kd = d + t8; if (!conv[p].has(kd)) { conv[p].set(kd, 1); if (p === "a") (porDia[d] = porDia[d] || { conversas: 0, troca: 0 }).conversas++; }
      if (quer(m.texto)) {
        const ant = troca[p].get(t8), mod = modelo(m.texto);
        if (!ant) { troca[p].set(t8, { tel: m.tel, em: m.criado_em, dia: d, trecho: String(m.texto).replace(/\s+/g, " ").slice(0, 160), modelo: mod }); if (p === "a") (porDia[d] = porDia[d] || { conversas: 0, troca: 0 }).troca++; }
        else if (!ant.modelo && mod) ant.modelo = mod;
      }
    }
    // modelo citado em outra mensagem da mesma pessoa (ex.: mandou a ficha depois)
    for (const m of M) { const t8 = fim8(m.tel), p = per(dia(m.criado_em)), x = troca[p].get(t8); if (x && !x.modelo) { const mod = FICHA.test(m.texto) ? modelo(m.texto) : null; if (mod) x.modelo = mod; } }
    const fech = { a: V.filter(v => dia(v.data) >= de), b: V.filter(v => dia(v.data) < de) };
    const ven = { a: C.filter(v => dia(v.data) >= de), b: C.filter(v => dia(v.data) < de) };
    const resumo = p => { const ds = p === "a" ? diasMedia : dias, f = fech[p], tv = f.reduce((s, v) => s + (+v.valor || 0), 0);
      const compr = new Set(ven[p].map(v => v.t8).filter(t => t && t.length === 8 && pessoas[p].has(t))), trocaCompr = [...troca[p].keys()].filter(t => compr.has(t)).length;
      const semTel = ven[p].filter(v => !v.t8 || v.t8.length < 8).length;
      return { vendas: ven[p].length, vendasValor: Math.round(ven[p].reduce((s, v) => s + (+v.total || 0), 0)), vendasSemTel: semTel, compraram: compr.size,
        conversao: pessoas[p].size ? Math.round(compr.size / pessoas[p].size * 1000) / 10 : 0, conversasPorVenda: compr.size ? Math.round(pessoas[p].size / compr.size * 10) / 10 : null,
        trocaCompraram: trocaCompr, conversaoTroca: troca[p].size ? Math.round(trocaCompr / troca[p].size * 1000) / 10 : 0, conversas: conv[p].size, pessoas: pessoas[p].size, conversasDia: Math.round(conv[p].size / ds * 10) / 10, troca: troca[p].size, trocaDia: Math.round(troca[p].size / ds * 10) / 10,
        pctTroca: pessoas[p].size ? Math.round(troca[p].size / pessoas[p].size * 1000) / 10 : 0, fechadas: f.length, fechadasValor: Math.round(tv), valorMedio: f.length ? Math.round(tv / f.length) : 0,
        aproveitamento: troca[p].size ? Math.round(f.length / troca[p].size * 1000) / 10 : 0 }; };
    const mods = {}; for (const x of troca.a.values()) if (x.modelo) mods[x.modelo] = (mods[x.modelo] || 0) + 1;
    const serie = []; for (let d = de; d <= ate; d = menos(d, -1)) serie.push([d, (porDia[d] || {}).conversas || 0, (porDia[d] || {}).troca || 0]);
    const lista = [...troca.a.values()].sort((x, y) => new Date(y.em) - new Date(x.em)).slice(0, 80).map(x => { const n = nomes[fim8(x.tel)] || {};
      return { tel: x.tel, nome: n.nome || "", conv: n.conv_id || "", resultado: ven.a.some(v => v.t8 === fim8(x.tel)) ? "comprou" : n.resultado || "", em: x.em, modelo: x.modelo || "", trecho: x.trecho }; });
    return { de, ate, dias, deAnt, ateAnt, atual: resumo("a"), anterior: resumo("b"), modelos: Object.entries(mods).sort((a, b) => b[1] - a[1]).slice(0, 12), serie, lista,
      fechadas: fech.a.slice(0, 40).map(v => ({ id: v.id_mf, data: v.data, cliente: v.cliente_nome, vendedor: v.vendedor, valor: Math.round(+v.valor || 0), total: Math.round(+v.total || 0), aparelho: String(v.detalhes || "").slice(0, 80) })) };
  } finally { await k.end().catch(() => {}); }
}

module.exports = { relatorio, quer, modelo };

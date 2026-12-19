// NPA (Paulo, 08/12/2026) — N: número (DNA/sintomas), P: processo (Estímulo → Orçamento → Fechamento), A: ação, C: check (acompanhamento).
// GET /api/ads?op=npa&dia=AAAA-MM-DD → números do mês até o dia, de cada vendedor + o que o Paulo marcou/escreveu.
// POST /api/ads?op=npa {acao:...} → grava (só gerência). Tudo fica no Supabase (tabela npa_kv), nada no Redis.
const { Client } = require("pg");
const ESQ = `create table if not exists public.npa_kv (k text primary key, v jsonb not null, em timestamptz default now())`;
const LOJA = 1;
// metas individuais do mês (o Paulo pode trocar na tela)
const CFG_PADRAO = { fat: 200000, margem: 20, iphone: 170000, iphones: 25, semi: 70, assist: 20000, acess: 10000, dias: 24, so: ["LUIZ GUILHERME", "GABRIEL", "LIVIA", "PAULO"] };
// 18/12/2026 (Paulo): o gerente entra no NPA com metade das metas de valor/quantidade dos vendedores (margem, % seminovo e dias iguais)
const metaGerente = c => ({ ...c, fat: c.fat / 2, iphone: c.iphone / 2, iphones: Math.max(1, Math.round(c.iphones / 2)), assist: c.assist / 2, acess: c.acess / 2 });
// ESTÍMULO: o que o vendedor faz para atrair o lead (quadro branco). O Paulo marca no dia.
// 3º campo = grupo (título na tela). 4º = o sistema marca sozinho. Chaves antigas mantidas para não perder o histórico.
const ESTIMULOS = [
  ["checklist", "Checklist diário (porta)", "Manhã"], ["status", "Status", "Manhã"], ["story", "Story", "Manhã"], ["pos", "Pós-venda", "Manhã", 1],
  ["google", "Avaliação no Google", "Manhã"], ["statusmanu", "Status de manutenção", "Manhã"], ["zerar", "Zerar WhatsApp", "Manhã", 1],
  ["recupera", "Recuperar WhatsApp", "Pós-almoço", 1], ["storymanu", "Story de manutenção", "Pós-almoço"], ["status2", "Status (tarde)", "Pós-almoço"],
  ["ligacao", "Ligação", "Pós-almoço"], ["statusacess", "Status de acessórios", "Pós-almoço"], ["garantia", "Garantia estendida", "Pós-almoço", 1],
  ["comparec", "Comparecimento", "Na loja"], ["atend", "Atendimento na loja", "Na loja"]];
// ORÇAMENTO e FECHAMENTO: notas da MyA (0–100) das conversas do mês
const ORC = [["apresentacao", "Apresentação"], ["valor", "Valor"], ["objecoes", "Negociação / condições"], ["sondagem", "Sondagem"]], FECH = [["fechamento", "Fechamento"], ["followup", "Follow-up"]];
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const diaOk = d => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : hoje());
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const primeiro = s => semAc(s).split(" ")[0] || "";
const ehAparelho = t => /IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR/i.test(t || "");
const r2 = x => Math.round(x * 100) / 100;

let pronto = false;
async function conecta() { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); if (!pronto) { await k.query(ESQ); pronto = true; } return k; }
async function comBanco(fn) { const k = await conecta(); try { return await fn((s, p) => k.query(s, p).then(x => x.rows)); } finally { await k.end().catch(() => {}); } }
async function kvLer(q, chaves) { const R = await q("select k, v from public.npa_kv where k = any($1::text[])", [chaves]), o = {}; R.forEach(r => { o[r.k] = r.v; }); return o; }
const kvGrava = (q, k, v) => q("insert into public.npa_kv (k, v, em) values ($1, $2::jsonb, now()) on conflict (k) do update set v = excluded.v, em = now()", [k, JSON.stringify(v)]);

// ---------- dias de trabalho de CADA vendedor (Paulo 08/12): 1 folga por semana + 1 domingo de folga no mês ----------
// cfg.folgas = { "GABRIEL": { sem: 0..6 (dia da semana, 0 = domingo; -1 = não definido), dom: 1..5 (qual domingo do mês; 0 = não definido) } }
// sem cadastro: média de 1 folga por semana + 1 domingo, espalhada pelo mês
function diasDe(nome, m, dia, cfg) {
  const y = +m.slice(0, 4), mo = +m.slice(5, 7), diasMes = new Date(Date.UTC(y, mo, 0)).getUTCDate(), d = +dia.slice(8, 10);
  const fg = (cfg.folgas || {})[primeiro(semAc(nome))] || {}, sem = Number.isInteger(+fg.sem) && fg.sem !== "" && fg.sem != null ? +fg.sem : -1, dom = +fg.dom || 0;
  if (sem < 0 && !dom) { const total = diasMes - Math.round(diasMes / 7) - 1, ate = total * d / diasMes; return { total, ate: Math.round(ate * 10) / 10, rest: Math.max(1, total - ate), pr: ate / total, cadastrado: false }; }
  let total = 0, ate = 0, nDom = 0;
  for (let i = 1; i <= diasMes; i++) { const w = new Date(Date.UTC(y, mo - 1, i)).getUTCDay(); if (w === 0) nDom++;
    // sem folga semanal cadastrada: tira a média de 1 por semana; o domingo de folga é o cadastrado
    const folga = w === sem || (w === 0 && dom && nDom === dom); if (folga) continue; total++; if (i <= d) ate++; }
  if (sem < 0) { const tira = Math.round(diasMes / 7); ate = ate - tira * d / diasMes; total -= tira; }
  return { total, ate: Math.round(ate * 10) / 10, rest: Math.max(1, total - ate), pr: total ? ate / total : 0, cadastrado: true };
}

// ---------- N: números do mês até o dia ----------
async function numeros(q, dia, cfg) {
  const m = dia.slice(0, 7), de = m + "-01", diasMes = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(), d = +dia.slice(8, 10);
  const V = await require("./_miami").vendasComLucro(q, de, dia);
  const I = V.length ? await q("select venda_id_mf id, tipo, estado, quantidade::float8 qt, valor_total::float8 total, desconto::float8 desconto from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[])", [LOJA, V.map(v => v.id)]) : [];
  const por = {}, de0 = k => por[k] || (por[k] = { vendedor: k, vendas: 0, fat: 0, lucro: 0, apar: 0, acc: 0, iphones: 0, semi: 0, lacr: 0, assist: 0, os: 0, semPag: 0 });
  for (const v of V) { const x = de0(semAc(v.vendedor) || "SEM VENDEDOR"), it = I.filter(i => +i.id === +v.id && !((i.total || 0) <= 0.009 && (i.desconto || 0) > 0) && i.total > 0), base = it.reduce((s, i) => s + i.total, 0);
    const parte = base ? it.filter(i => ehAparelho(i.tipo)).reduce((s, i) => s + i.total, 0) / base : 1;
    x.vendas++; x.fat += v.total; x.lucro += v.lucro; x.apar += v.total * parte; x.acc += v.total * (1 - parte); if (v.semPag) x.semPag++;
    it.filter(i => /IPHONE/i.test(i.tipo || "")).forEach(i => { const n = Math.max(1, Math.round(i.qt || 1)); x.iphones += n; if (/SEMI/i.test(i.estado || "")) x.semi += n; else x.lacr += n; }); }
  // assistência: OS recebidas no mês (mesma conta da comissão de 5%)
  try { const ex = await require("./_financas").comExtras(q, m, new Set()), cods = [...new Set(Object.values(ex).flatMap(e => e.os.itens.map(i => String(i.os || "")).filter(Boolean)))];
    const CE = cods.length ? await q("select so.codigo::text codigo, e.dados from public.ordens_servico so join public.os_extra e on e.id_mf=so.id_mf where so.loja_id=$1 and so.codigo::text = any($2::text[])", [LOJA, cods]) : [], custoDe = {};
    const arr = v => (Array.isArray(v) ? v : []); CE.forEach(r => { const d = r.dados || {}; custoDe[r.codigo] = arr(d.servicos).reduce((a, s) => a + (+s.custo || 0) + (+s.taxa || 0), 0) + arr(d.pecas).reduce((a, p) => a + (+p.custo || 0) * (+p.q || 1) + (+p.taxa || 0), 0); });
    for (const [vend, e] of Object.entries(ex)) { const x = de0(semAc(vend)); x.assist += e.os.bruto; x.os += e.os.n; x.lucroOs = (x.lucroOs || 0) + e.os.liq - e.os.itens.reduce((a, i) => a + (custoDe[String(i.os || "")] || 0), 0); } } catch (_) {}
  const pr = d / diasMes;
  const SO = (cfg.so && cfg.so.length ? cfg.so : CFG_PADRAO.so).map(semAc); SO.forEach(n => { if (!Object.keys(por).some(k => primeiro(k) === primeiro(n))) de0(n); });
  const diasTrab = Math.max(1, cfg.dias * pr);
  const linhas = Object.values(por).filter(x => SO.some(n => primeiro(n) === primeiro(x.vendedor))).map(x => {
    const cf = primeiro(x.vendedor) === "PAULO" ? metaGerente(cfg) : cfg;
    const DT = diasDe(x.vendedor, m, dia, cfg), pr = DT.pr, diasTrab = Math.max(1, DT.ate);
    const fatTotal = x.fat + x.assist, margem = x.fat ? x.lucro / x.fat * 100 : null;
    // déficit de lucro até agora (o que faltou para as vendas darem a margem da meta) e a margem que o PRÓXIMO iPhone
    // (ticket médio da meta: R$ 170 mil ÷ 24 = R$ 7.084) precisa ter para cobrir o déficit e voltar para 20%
    // LUCRO NAS PRÓXIMAS VENDAS (Paulo 08/12): para o MÊS fechar com 20% sobre a meta de vendas (iPhone + acessório),
    // quanto lucro ainda falta, com que margem o resto das vendas tem que sair e quanto dá por iPhone que falta vender
    const lucroTot = x.lucro + (x.lucroOs || 0), metaLucroMes = cf.margem / 100 * cf.fat, lucroFalta = metaLucroMes - lucroTot, vendaFalta = Math.max(0, cf.fat - fatTotal), iphFalta = Math.max(1, cf.iphones - x.iphones);
    const prox = { lucroTot: r2(lucroTot), lucroOs: r2(x.lucroOs || 0), lucroFalta: r2(Math.max(0, lucroFalta)), vendaFalta: r2(vendaFalta), margem: vendaFalta > 0 ? r2(lucroFalta / vendaFalta * 100) : null, porIphone: r2(Math.max(0, lucroFalta) / iphFalta), iphFalta, metaLucroMes: r2(metaLucroMes), pctLucro: metaLucroMes ? lucroTot / (metaLucroMes * pr) : null };
    const deficit = cf.margem / 100 * x.fat - x.lucro, ticket = cf.iphone / cf.iphones, precisa = deficit > 0.5 ? (cf.margem / 100 * ticket + deficit) / ticket * 100 : null;
    const semiPct = x.iphones ? x.semi / x.iphones * 100 : null;
    const it = (real, meta) => ({ real: r2(real), metaMes: meta, metaHoje: r2(meta * pr), pct: meta ? real / (meta * pr) : null, falta: r2(Math.max(0, meta - real)), porDia: r2(Math.max(0, meta - real) / DT.rest) });
    return { vendedor: x.vendedor, dias: DT, vendas: x.vendas, semPag: x.semPag, os: x.os,
      fat: { ...it(fatTotal, cf.fat), mediaDia: r2(fatTotal / diasTrab), metaDia: r2(cf.fat / DT.total) }, iphone: it(x.apar, cf.iphone), acess: it(x.acc, cf.acess), assist: it(x.assist, cf.assist),
      aparelhos: { ...it(x.iphones, cf.iphones), semi: x.semi, lacr: x.lacr, semiPct: semiPct == null ? null : r2(semiPct), pctMix: semiPct == null ? null : semiPct / cf.semi },
      prox, margem: { real: margem == null ? null : r2(margem), meta: cf.margem, pct: margem == null ? null : margem / cf.margem, lucro: r2(x.lucro), metaLucro: r2(cf.margem / 100 * x.fat), deficit: r2(deficit), ticket: r2(ticket), precisa: precisa == null ? null : r2(precisa) } };
  }).sort((a, b) => b.fat.real - a.fat.real);
  return { mes: m, dia, d, diasMes, pr, linhas };
}

// ---------- P: notas da MyA do mês (orçamento / fechamento) ----------
async function processo(dia) {
  try { const M = require("./_mya"), db = (() => { try { return require("./_lib").store(); } catch (_) { return null; } })();
    const r = await Promise.race([M.ler(db, { tipo: "mes", dia }), new Promise((_, no) => setTimeout(() => no(new Error("demorou")), 25000))]);
    return (r.vendedores || []).map(v => ({ nome: v.nome, conversas: v.conversas, avaliadas: v.avaliadas, iec: v.iec, criterios: v.criterios || {}, objecoes: v.objecoes || [], perdas: v.perdas || [], vendas: v.vendas }));
  } catch (e) { return { erro: e.message }; } }

// ---------- o que o SISTEMA confere sozinho (Paulo 08/12: "a IA analisar se está sendo feito") ----------
// - WhatsApp: conversas que cada vendedor atendeu no dia (análise das conversas)
// - Pós-venda: clientes que compraram com ele nos 7 dias antes e se a loja mandou mensagem depois da compra (12 h ou mais)
async function autoDe(q, dia) {
  const o = {}, de0 = n => o[primeiro(semAc(n))] || (o[primeiro(semAc(n))] = { wa: 0, zap: { pend: 0, conv: 0 }, pos: { tot: 0, feitos: 0, falta: [] } });
  try { (await q("select atendente, count(*)::int n from public.conv_analise where (ultima_msg at time zone 'America/Sao_Paulo')::date = $1::date group by 1", [dia])).forEach(r => { de0(r.atendente).wa += r.n; }); } catch (_) {}
  // ZERAR WHATSAPP (Paulo 08/12): conversas dos últimos 3 dias em que, no fim do dia, a última mensagem era do CLIENTE (ficou sem resposta)
  try { (await q(`with ult as (select distinct on (w.chat) w.chat, w.de_mim from public.wa_mensagens w
      where w.criado_em < ($1::date + 1)::timestamp at time zone 'America/Sao_Paulo' and w.criado_em >= ($1::date - 2)::timestamp at time zone 'America/Sao_Paulo'
        and w.chat not like '%@g.us' and w.chat not like 'status%' and w.chat not like '%newsletter%' order by w.chat, w.criado_em desc)
      select a.atendente, count(*) filter (where not u.de_mim)::int pend, count(*)::int conv from ult u join public.conv_analise a on a.conv_id = 'w:' || u.chat group by 1`, [dia])).forEach(r => { const z = de0(r.atendente).zap; z.pend += r.pend; z.conv += r.conv; }); } catch (_) {}
  try { const R = await q(`select v.vendedor, v.cliente_nome, exists (select 1 from public.wa_mensagens w where w.de_mim and right(regexp_replace(coalesce(w.telefone,''),'[^0-9]','','g'),8) = right(regexp_replace(c.telefone,'[^0-9]','','g'),8) and w.criado_em >= v.data + interval '12 hours' and w.criado_em < ($1::date + 1)::timestamp at time zone 'America/Sao_Paulo') feito
      from public.vendas v join public.clientes c on c.loja_id = v.loja_id and c.id_mf = v.cliente_id_mf
      where v.loja_id = $2 and v.status = 'concluido' and (v.data at time zone 'America/Sao_Paulo')::date between $1::date - 7 and $1::date - 1 and length(regexp_replace(coalesce(c.telefone,''),'[^0-9]','','g')) >= 10 and regexp_replace(c.telefone,'[^0-9]','','g') !~ '^1?2?0+$'`, [dia, LOJA]);
    const vist = new Set(); R.forEach(r => { const k = primeiro(semAc(r.vendedor)) + "|" + r.cliente_nome; if (vist.has(k)) return; vist.add(k); const x = de0(r.vendedor).pos; x.tot++; if (r.feito) x.feitos++; else x.falta.push(String(r.cliente_nome || "").split(" ").slice(0, 2).join(" ")); }); } catch (_) {}
  // RECUPERAÇÃO DE WHATSAPP: conversas paradas há mais de 24 h que o vendedor chamou de novo no dia
  try { (await q(`with c as (select distinct chat from public.wa_mensagens where de_mim and chat not like '%@g.us' and chat not like 'status%'
        and criado_em >= $1::date::timestamp at time zone 'America/Sao_Paulo' and criado_em < ($1::date + 1)::timestamp at time zone 'America/Sao_Paulo'),
      m as (select w.chat, w.de_mim, w.criado_em, lag(w.criado_em) over (partition by w.chat order by w.criado_em) ant from public.wa_mensagens w join c using (chat)
        where w.criado_em >= ($1::date - 60)::timestamp at time zone 'America/Sao_Paulo' and w.criado_em < ($1::date + 1)::timestamp at time zone 'America/Sao_Paulo')
      select a.atendente, count(distinct m.chat)::int n from m join public.conv_analise a on a.conv_id = 'w:' || m.chat
      where m.de_mim and m.criado_em >= $1::date::timestamp at time zone 'America/Sao_Paulo' and m.ant < m.criado_em - interval '24 hours' group by 1`, [dia])).forEach(r => { de0(r.atendente).recupera = (de0(r.atendente).recupera || 0) + r.n; }); } catch (_) {}
  // PADRÃO DAS 4 PERGUNTAS (14/12): média de perguntas feitas nas conversas do MÊS (análises da IA que já têm o placar)
  try { (await q(`select atendente, count(*)::int n, avg((dados->'padrao'->>'feitas')::numeric)::float8 media,
        avg(((dados->'padrao'->>'valor')::boolean)::int)::float8 valor, avg(((dados->'padrao'->>'data')::boolean)::int)::float8 data,
        avg(((dados->'padrao'->>'troca')::boolean)::int)::float8 troca, avg(((dados->'padrao'->>'pagamento')::boolean)::int)::float8 pagamento
      from public.conv_analise where dados ? 'padrao' and coalesce(dados->>'fase','') not in ('nao_era_venda','pos_venda') and coalesce((dados->>'pos_venda')::boolean,false) = false
        and ultima_msg >= date_trunc('month', $1::date)::timestamp at time zone 'America/Sao_Paulo' and ultima_msg < ($1::date + 1)::timestamp at time zone 'America/Sao_Paulo' group by 1`, [dia])).forEach(r => { de0(r.atendente).padrao = r; }); } catch (_) {}
  // GARANTIA ESTENDIDA vendida no dia
  try { (await q(`select v.vendedor, count(distinct v.id_mf)::int n from public.vendas v join public.venda_itens i on i.loja_id = v.loja_id and i.venda_id_mf = v.id_mf
      where v.loja_id = $2 and v.status = 'concluido' and (v.data at time zone 'America/Sao_Paulo')::date = $1::date and i.produto ilike '%garantia%' group by 1`, [dia, LOJA])).forEach(r => { de0(r.vendedor).garantia = (de0(r.vendedor).garantia || 0) + r.n; }); } catch (_) {}
  return o;
}
// o que o sistema marca sozinho no Estímulo (Paulo 14/12). A marcação à mão sempre vale mais.
function estAuto(a, diaFechado) {
  const e = {}; if (!a) return e;
  if (a.zap && a.zap.conv) e.zerar = a.zap.pend === 0 ? "sim" : diaFechado ? "nao" : undefined;
  if (a.pos && a.pos.tot) e.pos = a.pos.feitos === a.pos.tot ? "sim" : diaFechado ? "nao" : undefined;
  if (a.recupera > 0) e.recupera = "sim"; else if (diaFechado) e.recupera = "nao";
  if (a.garantia > 0) e.garantia = "sim";
  for (const k in e) if (!e[k]) delete e[k];
  return e;
}

async function painel(db, o = {}) {
  const dia = diaOk(o.dia);
  return comBanco(async q => {
    // metas guardadas POR MÊS (cfg:AAAA-MM): o mês sem meta própria usa a do último mês que tem; mudar janeiro não mexe em dezembro
    const K = await kvLer(q, ["cfg", "est:" + dia, "acoes", "check"]), CM = await q("select k, v from public.npa_kv where k like 'cfg:%' and k <= $1 order by k desc limit 1", ["cfg:" + dia.slice(0, 7)]);
    const cfgMes = CM[0] ? CM[0].v : K.cfg || {}, cfg = { ...CFG_PADRAO, ...cfgMes, metaDoMes: CM[0] ? CM[0].k.slice(4) : null };
    // estímulos do mês: quantos dias cada item foi marcado como feito
    const AU = await autoDe(q, dia);
    const N0 = await numeros(q, dia, cfg), fechado = dia < hoje(), ESTD = K["est:" + dia] || {}, autoEst = {};
    let mudou = false;
    for (const l of N0.linhas) { const ea = estAuto(AU[primeiro(semAc(l.vendedor))], fechado), man = ESTD[l.vendedor] || {}; autoEst[l.vendedor] = {};
      for (const [ek, ev] of Object.entries(ea)) if (!man[ek]) { autoEst[l.vendedor][ek] = ev; if (fechado) { ESTD[l.vendedor] = { ...(ESTD[l.vendedor] || {}), [ek]: ev, _auto: [...new Set([...((ESTD[l.vendedor] || {})._auto || []), ek])] }; mudou = true; } } }
    if (mudou) { await kvGrava(q, "est:" + dia, ESTD).catch(() => {}); K["est:" + dia] = ESTD; }
    const EM = await q("select k, v from public.npa_kv where k like $1", ["est:" + dia.slice(0, 7) + "-%"]), estMes = {};
    EM.filter(r => r.k.slice(4) <= dia).forEach(r => { for (const [vend, it] of Object.entries(r.v || {})) { const e = estMes[vend] || (estMes[vend] = { dias: 0, feitos: 0, marcados: 0 }); e.dias++; for (const val of ESTIMULOS.map(([ek]) => (it || {})[ek])) { if (val === "sim") e.feitos++; if (val) e.marcados++; } } });
    const N = N0, P = await processo(dia);
    const pDe = nome => Array.isArray(P) ? P.find(p => primeiro(p.nome) === primeiro(nome)) || null : null;
    return { dia, cfg, estimulos: ESTIMULOS, orc: ORC, fech: FECH, mes: N.mes, d: N.d, diasMes: N.diasMes, pr: N.pr,
      vendedores: N.linhas.map(l => ({ ...l, p: pDe(l.vendedor), est: { ...(autoEst[l.vendedor] || {}), ...((K["est:" + dia] || {})[l.vendedor] || {}) }, estAutoK: [...Object.keys(autoEst[l.vendedor] || {}), ...(((K["est:" + dia] || {})[l.vendedor] || {})._auto || [])], estMes: estMes[l.vendedor] || null, auto: AU[primeiro(semAc(l.vendedor))] || { wa: 0, zap: { pend: 0, conv: 0 }, pos: { tot: 0, feitos: 0, falta: [] } } })),
      mya: Array.isArray(P) ? null : P, acoes: K.acoes || [], check: (K.check || []).slice(-200) };
  });
}

// ---------- gravar ----------
const txt = (s, n) => String(s || "").slice(0, n || 800).trim();
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
async function salva(b) {
  return comBanco(async q => {
    const a = String(b.acao || "");
    if (a === "cfg") { const c = {}; for (const k of ["fat", "margem", "iphone", "iphones", "semi", "assist", "acess", "dias"]) if (+b.cfg[k] > 0) c[k] = +b.cfg[k]; const FG = b.cfg.folgas && typeof b.cfg.folgas === "object" ? b.cfg.folgas : {}; c.folgas = {}; for (const [n, v] of Object.entries(FG).slice(0, 20)) { const sem = +v.sem, dom = +v.dom; c.folgas[primeiro(semAc(n))] = { sem: sem >= 0 && sem <= 6 ? sem : -1, dom: dom >= 1 && dom <= 5 ? dom : 0 }; } c.so = Array.isArray(b.cfg.so) && b.cfg.so.length ? b.cfg.so.map(x => semAc(x)).filter(Boolean).slice(0, 20) : CFG_PADRAO.so; const mesC = /^\d{4}-\d{2}$/.test(String(b.mes || "")) ? b.mes : hoje().slice(0, 7); await kvGrava(q, "cfg:" + mesC, c); return { ok: true, cfg: { ...CFG_PADRAO, ...c } }; }
    if (a === "est") { const dia = diaOk(b.dia), k = "est:" + dia, cur = (await kvLer(q, [k]))[k] || {}, v = semAc(b.vend), it = String(b.item || "");
      if (!v || !ESTIMULOS.some(e => e[0] === it)) throw new Error("Item inválido"); cur[v] = cur[v] || {}; if (["sim", "nao"].includes(b.valor)) cur[v][it] = b.valor; else delete cur[v][it]; if (cur[v]._auto) cur[v]._auto = cur[v]._auto.filter(x => x !== it); /* marcou à mão: deixa de ser automático */ await kvGrava(q, k, cur); return { ok: true }; }
    if (/^acao_/.test(a)) { const L = (await kvLer(q, ["acoes"])).acoes || [];
      if (a === "acao_nova") { const x = { id: id(), vend: semAc(b.vend) || "TODOS", texto: txt(b.texto, 500), prazo: diaOk(b.prazo || hoje()), feito: false, origem: b.origem === "ia" ? "ia" : "paulo", em: new Date().toISOString() }; if (!x.texto) throw new Error("Escreva a ação"); L.push(x); }
      else { const i = L.findIndex(x => x.id === b.id); if (i < 0) throw new Error("Ação não encontrada");
        if (a === "acao_feita") { L[i].feito = !L[i].feito; L[i].feitoEm = L[i].feito ? new Date().toISOString() : null; }
        else if (a === "acao_apaga") L.splice(i, 1); else if (a === "acao_volta" && b.item) L.splice(i, 0, b.item); }
      if (a === "acao_volta" && b.item && !L.some(x => x.id === b.item.id)) L.push(b.item);
      await kvGrava(q, "acoes", L.slice(-300)); return { ok: true, acoes: L }; }
    if (/^check_/.test(a)) { const L = (await kvLer(q, ["check"])).check || [];
      if (a === "check_novo") { const x = { id: id(), vend: semAc(b.vend) || "TODOS", dia: diaOk(b.dia), texto: txt(b.texto, 1500), em: new Date().toISOString() }; if (!x.texto) throw new Error("Escreva o que você viu"); L.push(x); }
      else if (a === "check_apaga") { const i = L.findIndex(x => x.id === b.id); if (i >= 0) L.splice(i, 1); }
      else if (a === "check_volta" && b.item && !L.some(x => x.id === b.item.id)) L.push(b.item);
      await kvGrava(q, "check", L.slice(-500)); return { ok: true, check: L }; }
    throw new Error("Ação desconhecida");
  });
}

// ---------- IA: o que fazer com base no que está no VERMELHO ----------
const SIS = `Você é o gerente comercial da Miami Place (loja de iPhone lacrado e seminovo, Shopping Serramar, Caraguatatuba). O dono usa o método NPA:
N = números (faturamento, margem, aparelhos 70% seminovo / 30% lacrado, assistência, acessório) · P = processo (Estímulo: checklist da porta, ligações, story, feed, comparecimento, atendimento, avaliação Google, pós-venda → Orçamento: apresentação, valor, negociação/condições, sondagem → Fechamento e motivo do não fechamento) · A = ação · C = check.
Regra: comece pelo que está VERMELHO (menos de 80% do esperado até hoje) e descubra no P a causa provável. Cada ação é algo concreto que o vendedor faz HOJE ou nesta semana, com quantidade (ex.: "ligar para 10 clientes de seminovo do mês passado oferecendo troca"), ou uma frase pronta de WhatsApp. Nunca invente preço ou número que não esteja nos dados. Português do Brasil, frases curtas, sem jargão.`;
const SCH = { type: "object", required: ["diagnostico", "acoes"], properties: { diagnostico: { type: "string" }, acoes: { type: "array", items: { type: "object", required: ["texto", "porque"], properties: { texto: { type: "string" }, porque: { type: "string" } } } } } };
async function ia(db, b) {
  const P = await painel(db, { dia: b.dia }), v = P.vendedores.find(x => x.vendedor === semAc(b.vend));
  if (!v) throw new Error("Vendedor sem números no mês");
  const checks = P.check.filter(c => c.vend === v.vendedor || c.vend === "TODOS").slice(-15).map(c => c.dia + ": " + c.texto);
  const acoes = P.acoes.filter(a => a.vend === v.vendedor).slice(-10).map(a => (a.feito ? "[feita] " : "[aberta] ") + a.texto);
  const dados = { dia: P.dia, diaDoMes: P.d + "/" + P.diasMes, metas: P.cfg, numeros: { fat: v.fat, margem: v.margem, iphone: v.iphone, aparelhos: v.aparelhos, assist: v.assist, acess: v.acess },
    estimulosHoje: v.est, estimulosMes: v.estMes, sistemaConferiu: v.auto, myaMes: v.p, anotacoesDoGerente: checks, acoesAnteriores: acoes };
  const A = require("./_analise")._int;
  const j = await A.gemini(A.GEM_ANALISE, { systemInstruction: { parts: [{ text: SIS }] }, contents: [{ role: "user", parts: [{ text: "VENDEDOR: " + v.vendedor + "\nDADOS: " + JSON.stringify(dados) + "\nDevolva o diagnóstico (2 a 3 frases: onde está o vermelho e a causa provável no P) e de 3 a 5 ações." }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCH, temperature: 0.3 } });
  const r = JSON.parse(A.gemTexto(j)); return { vend: v.vendedor, diagnostico: txt(r.diagnostico, 900), acoes: (r.acoes || []).slice(0, 6).map(a => ({ texto: txt(a.texto, 400), porque: txt(a.porque, 300) })) };
}

module.exports = { painel, salva, ia, ESTIMULOS, CFG_PADRAO };

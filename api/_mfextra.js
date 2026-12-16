// FUNÇÕES DO MERCADO FONE QUE FALTAVAM NO MIAMI PHONE (14/12/2026):
// 1) Caixas: sangria, suprimento e contagem da gaveta (dinheiro em espécie)   tabela caixa_gaveta
// 2) NPS: nota do cliente depois da compra, por link no WhatsApp               tabela nps
// 3) Relatório de upgrade e downgrade (aparelho que entrou na troca × o que saiu)
// 4) Saldo bancário + conciliação (contas, extrato importado) e plano de contas  tabelas banco_conta, banco_extrato
// Leituras: consultas do _miami.js (transação só leitura). Gravações: ops do api/tool.js. Página pública do NPS: api/midia.js.
const LOJA = 1;
const ESQ = `create table if not exists public.caixa_gaveta (id bigserial primary key, em timestamptz not null default now(), tipo text not null, valor numeric not null, motivo text, por text, ativo boolean not null default true);
create table if not exists public.nps (id bigserial primary key, token text unique not null, venda_id_mf bigint, cliente text, tel text, vendedor text, valor numeric, criado timestamptz not null default now(), por text, nota smallint, comentario text, respondido_em timestamptz);
create index if not exists nps_venda on public.nps (venda_id_mf);
create table if not exists public.banco_conta (id bigserial primary key, nome text not null, saldo_ini numeric not null default 0, data_ini date not null default current_date, formas text[] not null default '{}', ativo boolean not null default true);
create table if not exists public.banco_extrato (id bigserial primary key, conta_id bigint not null, data date not null, valor numeric not null, descricao text, chave text not null, importado timestamptz not null default now(), unique (conta_id, chave));`;

const erro = (m) => Object.assign(new Error(m), { code: "valor" });
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const mesOk = (m) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || "")) ? m : hojeSP().slice(0, 7));
const fimMes = (m) => { const [a, b] = m.split("-").map(Number); return new Date(Date.UTC(a, b, 1)).toISOString().slice(0, 10); };
const existe = async (q, t) => !!(await q("select to_regclass($1) r", [t]))[0].r;
const num = (v) => { const n = typeof v === "number" ? v : +String(v || "").replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return isFinite(n) ? n : NaN; };
const txt = (s, n = 200) => String(s == null ? "" : s).trim().slice(0, n);

async function grava(fn) {
  const k = await require("./_mensagens").conecta();
  try { await k.query(ESQ); return await fn((s, p) => k.query(s, p).then((x) => x.rows)); } finally { await k.end().catch(() => {}); }
}

// ======================= 1) CAIXAS: gaveta de dinheiro =======================
// saldo = última contagem + dinheiro que entrou depois (vendas/OS em DINHEIRO) + suprimentos − sangrias − despesas pagas em dinheiro
async function gaveta(q, b) {
  const m = mesOk(b.mes);
  if (!(await existe(q, "public.caixa_gaveta"))) return { mes: m, movs: [], saldo: null, semContagem: true, entradas: [], resumo: { sangrias: 0, suprimentos: 0, n: 0 } };
  const cont = (await q("select id, em, valor::float8 valor, por from public.caixa_gaveta where ativo and tipo='contagem' order by em desc limit 1"))[0];
  const desde = cont ? cont.em : null;
  const mv = await q(`select id, em, tipo, valor::float8 valor, motivo, por from public.caixa_gaveta where ativo and ($1::timestamptz is null or em > $1) order by em`, [desde]);
  // dinheiro do caixa (vendas, OS e despesas) — data do caixa é hora de São Paulo sem fuso
  const cx = await q(`select to_char(data,'YYYY-MM-DD HH24:MI') quando, valor::float8 valor, origem, observacao, venda_id_mf from public.caixa
     where loja_id=$1 and upper(coalesce(forma,'')) like 'DINHEIRO%' and ($2::timestamptz is null or data > ($2::timestamptz at time zone 'America/Sao_Paulo')) order by data`, [LOJA, desde]);
  const ent = cx.reduce((s, x) => s + x.valor, 0), sup = mv.filter((x) => x.tipo === "suprimento").reduce((s, x) => s + x.valor, 0), san = mv.filter((x) => x.tipo === "sangria").reduce((s, x) => s + x.valor, 0);
  const movs = await q(`select id, em, tipo, valor::float8 valor, motivo, por from public.caixa_gaveta where ativo and to_char(em at time zone 'America/Sao_Paulo','YYYY-MM') = $1 order by em desc`, [m]);
  const resumo = { sangrias: movs.filter((x) => x.tipo === "sangria").reduce((s, x) => s + x.valor, 0), suprimentos: movs.filter((x) => x.tipo === "suprimento").reduce((s, x) => s + x.valor, 0), n: movs.length };
  return { mes: m, contagem: cont || null, semContagem: !cont, dinheiroCaixa: ent, suprimentos: sup, sangrias: san, saldo: cont ? cont.valor + ent + sup - san : null, entradas: cx.slice(-40).reverse(), movs, resumo };
}
async function gavetaSalva(b, por) {
  const tipo = String(b.tipo || ""); if (!["sangria", "suprimento", "contagem"].includes(tipo)) throw erro("Tipo inválido");
  const v = num(b.valor); if (!(v >= 0) || (tipo !== "contagem" && !(v > 0))) throw erro("Informe o valor");
  if (tipo === "sangria" && !txt(b.motivo)) throw erro("Escreva o motivo da sangria");
  return grava(async (q) => ({ ok: true, item: (await q("insert into public.caixa_gaveta (tipo, valor, motivo, por) values ($1,$2,$3,$4) returning id, em, tipo, valor::float8 valor, motivo, por", [tipo, v, txt(b.motivo, 200) || null, txt(por, 60) || null]))[0] }));
}
async function gavetaApaga(b) { return grava(async (q) => { const r = await q("update public.caixa_gaveta set ativo = $2 where id=$1 returning id", [+b.id, b.volta === true]); if (!r.length) throw erro("Lançamento não encontrado"); return { ok: true }; }); }

// ======================= 2) NPS =======================
async function nps(q, b) {
  const m = mesOk(b.mes), tem = await existe(q, "public.nps");
  // vendas dos últimos 30 dias (cliente com telefone) para pedir a nota
  const vendas = await q(`select v.id_mf id, to_char(v.data,'YYYY-MM-DD') dia, v.cliente_nome cliente, v.vendedor, v.total::float8 total, c.telefone tel,
      (select string_agg(i.produto, ' + ') from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) itens
    from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf
    where v.loja_id=$1 and v.status='concluido' and v.data > now() - interval '30 days' and v.total > 300 order by v.data desc limit 150`, [LOJA]);
  const P = tem ? await q(`select id, token, venda_id_mf, cliente, tel, vendedor, valor::float8 valor, criado, nota, comentario, respondido_em from public.nps order by criado desc limit 2000`) : [];
  const porVenda = {}; P.forEach((p) => { if (p.venda_id_mf && !porVenda[p.venda_id_mf]) porVenda[p.venda_id_mf] = p; });
  const doMes = P.filter((p) => p.respondido_em && new Date(p.respondido_em).toISOString().slice(0, 7) === m && p.nota != null);
  const calc = (L) => { const n = L.length, pro = L.filter((x) => x.nota >= 9).length, det = L.filter((x) => x.nota <= 6).length; return { n, promotores: pro, neutros: n - pro - det, detratores: det, nps: n ? Math.round(((pro - det) / n) * 100) : null, media: n ? L.reduce((s, x) => s + x.nota, 0) / n : null }; };
  const vend = {}; doMes.forEach((p) => { const k = String(p.vendedor || "Sem vendedor").split(/\s+/)[0]; (vend[k] = vend[k] || []).push(p); });
  return {
    mes: m, geral: calc(doMes), porVendedor: Object.entries(vend).map(([nome, L]) => ({ nome, ...calc(L) })).sort((a, c) => (c.nps || 0) - (a.nps || 0)),
    pedidos: P.filter((p) => new Date(p.criado).toISOString().slice(0, 7) === m).length,
    respostas: P.filter((p) => p.respondido_em).slice(0, 80),
    vendas: vendas.map((v) => ({ ...v, nps: porVenda[v.id] ? { token: porVenda[v.id].token, nota: porVenda[v.id].nota, comentario: porVenda[v.id].comentario, criado: porVenda[v.id].criado } : null })),
  };
}
async function npsCria(b, por) {
  const id = +b.venda; if (!id) throw erro("Venda inválida");
  return grava(async (q) => {
    const ja = (await q("select token from public.nps where venda_id_mf=$1 order by criado desc limit 1", [id]))[0];
    if (ja) return { ok: true, token: ja.token, jaExistia: true };
    const v = (await q(`select v.id_mf, v.cliente_nome, v.vendedor, v.total::float8 total, c.telefone from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.loja_id=$1 and v.id_mf=$2`, [LOJA, id]))[0];
    if (!v) throw erro("Venda não encontrada");
    const token = require("crypto").randomBytes(9).toString("base64url");
    await q("insert into public.nps (token, venda_id_mf, cliente, tel, vendedor, valor, por) values ($1,$2,$3,$4,$5,$6,$7)", [token, id, v.cliente_nome, v.telefone, v.vendedor, v.total, txt(por, 60) || null]);
    return { ok: true, token };
  });
}
// página pública (sem login): só lê/grava a nota do token
async function npsPublico(token) {
  if (!/^[A-Za-z0-9_-]{8,20}$/.test(String(token || ""))) return null;
  const k = await require("./_mensagens").conecta();
  try { await k.query(ESQ); return (await k.query("select cliente, nota, respondido_em from public.nps where token=$1", [token])).rows[0] || null; } finally { await k.end().catch(() => {}); }
}
async function npsResponde(token, nota, comentario) {
  nota = Math.round(+nota); if (!(nota >= 0 && nota <= 10)) throw erro("Nota inválida");
  if (!/^[A-Za-z0-9_-]{8,20}$/.test(String(token || ""))) throw erro("Link inválido");
  const k = await require("./_mensagens").conecta();
  try {
    const r = await k.query("update public.nps set nota=$2, comentario=$3, respondido_em=now() where token=$1 returning id, cliente, vendedor", [token, nota, txt(comentario, 1000) || null]);
    if (!r.rows.length) throw erro("Link inválido");
    return r.rows[0];
  } finally { await k.end().catch(() => {}); }
}

// ======================= 3) UPGRADE E DOWNGRADE =======================
// nota de cada iPhone: geração × 10 + linha (mini 0, normal 1, e/Plus/Air 2, Pro 3, Pro Max 4) + memória
function rankIphone(s) {
  s = String(s || "").toLowerCase();
  const g = s.match(/iphone\s*(\d{1,2})\s*(e)?\b/); if (!g) { if (/\bse\b/.test(s)) return { ger: 9, rank: 90, nome: "iPhone SE" }; if (/\bx[sr]?\b/.test(s)) return { ger: 10, rank: 100, nome: "iPhone X" }; return null; }
  const ger = +g[1], linha = /pro\s*max/.test(s) ? 4 : /\bpro\b/.test(s) ? 3 : /\bplus\b|\bair\b/.test(s) || g[2] ? 2 : /\bmini\b/.test(s) ? 0 : 1;
  const gb = (s.match(/(\d{2,4})\s*gb|(\d)\s*tb/) || []); const mem = gb[2] ? 1024 * +gb[2] : +gb[1] || 0;
  return { ger, linha, mem, rank: ger * 10 + linha * 2 + (mem >= 512 ? 1 : 0) };
}
async function upgrade(q, b) {
  const m = mesOk(b.mes), tudo = !!b.tudo;
  const L = await q(`select a.venda_id_mf, to_char(coalesce(v.data, a.data at time zone 'America/Sao_Paulo'),'YYYY-MM-DD') dia, coalesce(v.cliente_nome, a.cliente_nome) cliente, coalesce(v.vendedor, a.vendedor) vendedor,
      trim(coalesce(a.modelo,'') || ' ' || coalesce(a.capacidade,'')) entrou, a.valor::float8 valor_troca, v.total::float8 total,
      (select string_agg(i.produto, ' + ') from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and (upper(i.tipo) in ('IPHONE','CELULAR') or i.produto ~* 'iphone')) saiu,
      (select sum(i.valor_total)::float8 from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and (upper(i.tipo) in ('IPHONE','CELULAR') or i.produto ~* 'iphone')) valor_saiu
    from public.aparelho_rastreio a left join public.vendas v on v.loja_id=$1 and v.id_mf=a.venda_id_mf
    where coalesce(v.status,'concluido') <> 'cancelado' and ($3 or to_char(coalesce(v.data, a.data at time zone 'America/Sao_Paulo'),'YYYY-MM') = $2) order by 2 desc`, [LOJA, m, tudo]);
  const itens = L.map((x) => {
    const e = rankIphone(x.entrou), s = rankIphone(x.saiu);
    const tipo = !e || !s ? "sem dado" : s.rank > e.rank ? "upgrade" : s.rank < e.rank ? "downgrade" : "mesmo nível";
    return { ...x, tipo, saltoGeracoes: e && s ? s.ger - e.ger : null, diferenca: x.valor_saiu != null && x.valor_troca != null ? x.valor_saiu - x.valor_troca : null };
  });
  const r = (t) => { const L2 = itens.filter((x) => x.tipo === t); return { n: L2.length, vendido: L2.reduce((s, x) => s + (x.valor_saiu || 0), 0), troca: L2.reduce((s, x) => s + (x.valor_troca || 0), 0), diferenca: L2.reduce((s, x) => s + (x.diferenca || 0), 0) }; };
  const saltos = itens.filter((x) => x.tipo === "upgrade" && x.saltoGeracoes != null).map((x) => x.saltoGeracoes);
  const deOnde = {}; itens.forEach((x) => { const e = rankIphone(x.entrou); if (e) { const k = "iPhone " + e.ger; deOnde[k] = (deOnde[k] || 0) + 1; } });
  return { mes: m, tudo, total: itens.length, upgrade: r("upgrade"), downgrade: r("downgrade"), igual: r("mesmo nível"), semDado: r("sem dado").n,
    saltoMedio: saltos.length ? saltos.reduce((a, c) => a + c, 0) / saltos.length : null, deOnde: Object.entries(deOnde).map(([modelo, n]) => ({ modelo, n })).sort((a, c) => c.n - a.n), itens };
}

// ======================= 4) SALDO BANCÁRIO, CONCILIAÇÃO E PLANO DE CONTAS =======================
async function formasCaixa(q) { return (await q("select upper(forma) forma, count(*)::int n from public.caixa where loja_id=$1 and forma is not null and data > now() - interval '120 days' group by 1 order by 2 desc", [LOJA])); }
async function conciliacao(q, b) {
  const m = mesOk(b.mes), ini = m + "-01", fim = fimMes(m), tem = await existe(q, "public.banco_conta");
  const formas = await formasCaixa(q);
  if (!tem) return { mes: m, contas: [], formas, semContas: true };
  const contas = await q("select id, nome, saldo_ini::float8 saldo_ini, to_char(data_ini,'YYYY-MM-DD') data_ini, formas from public.banco_conta where ativo order by id");
  const out = [];
  for (const c of contas) {
    const F = (c.formas || []).map((x) => String(x).toUpperCase());
    // sistema: entradas do caixa nas formas desta conta (vendas, OS) e despesas pagas por elas
    const sis = await q(`select id, to_char(data,'YYYY-MM-DD') dia, valor::float8 valor, coalesce(origem,'') origem, coalesce(observacao,'') obs, venda_id_mf from public.caixa
      where loja_id=$1 and upper(coalesce(forma,'')) = any($2) and data >= $3::date and data < $4::date order by data`, [LOJA, F, ini, fim]);
    const ext = await q(`select id, to_char(data,'YYYY-MM-DD') dia, valor::float8 valor, coalesce(descricao,'') descricao from public.banco_extrato where conta_id=$1 and data >= $2::date and data < $3::date order by data, id`, [c.id, ini, fim]);
    // casa 1 a 1: mesmo valor (diferença até R$ 0,05) e até 3 dias de distância (cartão cai depois)
    const usado = new Set(), par = {};
    for (const s of sis) {
      let melhor = null, dist = 99;
      for (const e of ext) { if (usado.has(e.id) || Math.abs(e.valor - s.valor) > 0.05) continue; const d = Math.abs((Date.parse(e.dia) - Date.parse(s.dia)) / 864e5); if (d <= 3 && d < dist) { melhor = e; dist = d; } }
      if (melhor) { usado.add(melhor.id); par[s.id] = melhor.id; }
    }
    const saldoExt = (await q("select coalesce(sum(valor),0)::float8 s from public.banco_extrato where conta_id=$1 and data >= $2::date", [c.id, c.data_ini]))[0].s;
    const saldoSis = (await q("select coalesce(sum(valor),0)::float8 s from public.caixa where loja_id=$1 and upper(coalesce(forma,'')) = any($2) and data >= $3::date", [LOJA, F, c.data_ini]))[0].s;
    const ultExt = (await q("select to_char(max(data),'YYYY-MM-DD') d, count(*)::int n from public.banco_extrato where conta_id=$1", [c.id]))[0];
    out.push({ ...c, saldoExtrato: c.saldo_ini + saldoExt, saldoSistema: c.saldo_ini + saldoSis, ultimoExtrato: ultExt.d, nExtrato: ultExt.n,
      sistema: { total: sis.reduce((s, x) => s + x.valor, 0), n: sis.length, conciliados: Object.keys(par).length },
      extrato: { total: ext.reduce((s, x) => s + x.valor, 0), n: ext.length },
      soNoSistema: sis.filter((s) => !par[s.id]).slice(0, 150), soNoExtrato: ext.filter((e) => !usado.has(e.id)).slice(0, 150) });
  }
  const mapeadas = new Set(contas.flatMap((c) => (c.formas || []).map((x) => String(x).toUpperCase())));
  return { mes: m, contas: out, formas, semConta: formas.filter((f) => !mapeadas.has(f.forma)) };
}
async function contaSalva(b) {
  const nome = txt(b.nome, 60); if (!nome) throw erro("Dê um nome para a conta (ex.: Nubank, Stone)");
  const formas = (Array.isArray(b.formas) ? b.formas : []).map((x) => txt(x, 60).toUpperCase()).filter(Boolean);
  const si = num(b.saldo_ini || 0); if (!isFinite(si)) throw erro("Saldo inicial inválido");
  const di = /^\d{4}-\d{2}-\d{2}$/.test(String(b.data_ini || "")) ? b.data_ini : hojeSP();
  return grava(async (q) => {
    if (b.id) { const r = await q("update public.banco_conta set nome=$2, formas=$3, saldo_ini=$4, data_ini=$5 where id=$1 returning id", [+b.id, nome, formas, si, di]); if (!r.length) throw erro("Conta não encontrada"); return { ok: true, id: r[0].id }; }
    return { ok: true, id: (await q("insert into public.banco_conta (nome, formas, saldo_ini, data_ini) values ($1,$2,$3,$4) returning id", [nome, formas, si, di]))[0].id };
  });
}
async function contaApaga(b) { return grava(async (q) => { await q("update public.banco_conta set ativo = $2 where id=$1", [+b.id, b.volta === true]); return { ok: true }; }); }
// linhas já lidas na tela (OFX ou CSV do banco): [{data:"AAAA-MM-DD", valor, descricao, id?}]
async function extratoImporta(b) {
  const conta = +b.conta; if (!conta) throw erro("Escolha a conta");
  const L = (Array.isArray(b.linhas) ? b.linhas : []).slice(0, 5000).map((x) => ({ data: String(x.data || "").slice(0, 10), valor: num(x.valor), descricao: txt(x.descricao, 200), id: txt(x.id, 80) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && isFinite(x.valor) && x.valor !== 0);
  if (!L.length) throw erro("Não achei lançamentos no arquivo. Use o extrato em OFX ou CSV (data; descrição; valor).");
  return grava(async (q) => {
    if (!(await q("select 1 from public.banco_conta where id=$1 and ativo", [conta])).length) throw erro("Conta não encontrada");
    let novos = 0; const vistos = {};
    for (const x of L) {
      const base = x.id || x.data + "|" + x.valor.toFixed(2) + "|" + x.descricao; vistos[base] = (vistos[base] || 0) + 1; const chave = x.id ? base : base + "|" + vistos[base];
      const r = await q("insert into public.banco_extrato (conta_id, data, valor, descricao, chave) values ($1,$2,$3,$4,$5) on conflict (conta_id, chave) do nothing returning id", [conta, x.data, x.valor, x.descricao || null, chave]);
      novos += r.length;
    }
    return { ok: true, lidos: L.length, novos, repetidos: L.length - novos };
  });
}

// plano de contas do mês: receitas (vendas por tipo + OS), custo das mercadorias, despesas por grupo, resultado
const GRUPOS = [["3.1 Custos variáveis", /fornecedor|compra de pe|comiss|taxas banc|frete|motoboy/i], ["3.2 Pessoal", /sal[aá]rio|alimenta/i], ["3.3 Ocupação", /aluguel|energia|[aá]gua|internet|telefone|manuten/i],
  ["3.4 Marketing", /an[uú]ncio|marketing/i], ["3.5 Administrativo", /contador|sistema|aplicativo/i], ["3.6 Impostos", /imposto/i], ["4.1 Retiradas do dono", /retirada/i]];
async function planoContas(q, b) {
  const m = mesOk(b.mes);
  const rec = await q(`select case when upper(i.tipo) in ('IPHONE','CELULAR') or i.produto ~* '^iphone' then '1.1 iPhones' when upper(i.tipo) in ('IPAD','AIRPODS','WATCH','MACBOOK') then '1.2 Outros Apple'
        when upper(i.tipo) ~ 'PELICULA' then '1.3 Películas' else '1.4 Acessórios' end grupo, coalesce(nullif(upper(i.tipo),''),'OUTROS') tipo,
        sum(i.valor_total)::float8 valor, sum(coalesce(i.custo,0) * coalesce(i.quantidade,1))::float8 custo, count(*)::int n
      from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf
      where v.loja_id=$1 and v.status='concluido' and to_char(v.data,'YYYY-MM') = $2 group by 1, 2 order by 1, 3 desc`, [LOJA, m]);
  const os = (await q(`select coalesce(sum(valor),0)::float8 v, count(*)::int n from public.caixa where loja_id=$1 and origem='OS' and coalesce(forma,'')<>'LOJA' and to_char(data,'YYYY-MM') = $2`, [LOJA, m]))[0];
  let desp = []; try { desp = ((await require("./_financas").despesasLista(q, { mes: m })).itens || []).filter((x) => x.pago && String(x.pago_em || x.vencimento || "").slice(0, 7) === m); } catch (_) {}
  const receitas = {}; rec.forEach((r) => { const g = (receitas[r.grupo] = receitas[r.grupo] || { conta: r.grupo, valor: 0, custo: 0, n: 0, sub: [] }); g.valor += r.valor; g.custo += r.custo; g.n += r.n; g.sub.push({ conta: r.tipo, valor: r.valor, n: r.n }); });
  const R = Object.values(receitas); if (os.v) R.push({ conta: "1.5 Ordens de serviço", valor: os.v, custo: 0, n: os.n, sub: [] });
  const D = {}; desp.forEach((x) => { const g = (GRUPOS.find(([, rx]) => rx.test(x.categoria || x.descricao || "")) || ["3.7 Outras despesas"])[0]; const o = (D[g] = D[g] || { conta: g, valor: 0, sub: {} }); o.valor += +x.valor || 0; const c = x.categoria || "Outros"; o.sub[c] = (o.sub[c] || 0) + (+x.valor || 0); });
  const despesas = Object.values(D).map((g) => ({ ...g, sub: Object.entries(g.sub).map(([conta, valor]) => ({ conta, valor })).sort((a, c) => c.valor - a.valor) })).sort((a, c) => a.conta.localeCompare(c.conta));
  const receita = R.reduce((s, x) => s + x.valor, 0), cmv = R.reduce((s, x) => s + (x.custo || 0), 0);
  const operacionais = despesas.filter((d) => !d.conta.startsWith("4.")).reduce((s, x) => s + x.valor, 0), retiradas = despesas.filter((d) => d.conta.startsWith("4.")).reduce((s, x) => s + x.valor, 0);
  return { mes: m, receitas: R.sort((a, c) => a.conta.localeCompare(c.conta)), receita, cmv, lucroBruto: receita - cmv, despesas, operacionais, resultado: receita - cmv - operacionais, retiradas, sobra: receita - cmv - operacionais - retiradas };
}

module.exports = { ESQ, gaveta, gavetaSalva, gavetaApaga, nps, npsCria, npsPublico, npsResponde, rankIphone, upgrade, conciliacao, contaSalva, contaApaga, extratoImporta, planoContas };

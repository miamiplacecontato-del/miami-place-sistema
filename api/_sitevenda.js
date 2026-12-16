// Vendas feitas no site: ficam só no banco próprio. O estoque baixa nos dois (banco e Mercado Fone) para os dois continuarem iguais.
// Números a partir de 90.000.000, para nunca colidir com os do Mercado Fone.
const { Client } = require("pg");
const BASE = 90000000, LOJA = 1;
const ESQ = `alter table public.vendas add column if not exists origem text not null default 'mf';
alter table public.caixa add column if not exists fonte text not null default 'mf';
alter table public.caixa add column if not exists parcelas smallint;
create sequence if not exists public.venda_site_seq;
alter table public.vendas add column if not exists termo text;
alter table public.vendas add column if not exists canal text;
alter table public.vendas add column if not exists obs_interna text;
alter table public.venda_itens add column if not exists observacao text;
create table if not exists public.cliente_extra (id_mf bigint primary key, genero text, atualizado timestamptz default now());
create table if not exists public.venda_extra (id_mf bigint primary key, termo text, canal text, obs_interna text, atualizado timestamptz default now());
alter table public.venda_extra add column if not exists modelo text;
alter table public.venda_extra add column if not exists pelo_site boolean not null default false;
alter table public.venda_extra add column if not exists tipo_local text;
alter table public.venda_extra add column if not exists vendedor_local text;
alter table public.venda_extra add column if not exists obs text;
alter table public.venda_extra add column if not exists pag_det jsonb;
create table if not exists public.venda_log (id bigserial primary key, venda_id_mf bigint not null, acao text, antes jsonb, novo jsonb, criado timestamptz default now());
create table if not exists public.aparelho_rastreio (id bigserial primary key, venda_id_mf bigint not null, serial text, imei text, email text, modelo text, capacidade text, cor text, bateria text, valor numeric, cliente_id_mf bigint, cliente_nome text, vendedor text, data timestamptz default now());
create index if not exists aparelho_rastreio_venda on public.aparelho_rastreio (venda_id_mf);
create table if not exists public.os_extra (id_mf bigint primary key, dados jsonb, atualizado timestamptz default now());
alter table public.aparelho_rastreio add column if not exists conserto numeric not null default 0;
alter table public.aparelho_rastreio add column if not exists detalhes text;
alter table public.aparelho_rastreio add column if not exists custo_fixo numeric;
create table if not exists public.venda_pagamentos (venda_id_mf bigint not null, ordem int not null, forma_id bigint, forma text, valor numeric, parcela text, detalhes text, primary key (venda_id_mf, ordem));`;
const r2 = v => Math.round((+v || 0) * 100) / 100;

async function conecta() { const url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("Banco próprio não configurado"); const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } }); await k.connect(); await k.query(ESQ); return k; }
const ehSite = id => +id >= BASE;

// ops: { opcoes, estLista, ajusta(prod, novaQtd) } vêm do tool.js
async function salvar(b, ops) {
  const O = ops.opcoes, ok = (L, id) => L.find(x => x[0] === +id);
  const cli = +b.clienteId; if (!cli) throw Object.assign(new Error("Escolha o cliente"), { code: "valor" });
  const vend = ok(O.vendedores, b.vendedorId), tipo = ok(O.tipos, b.tipoVendaId); if (!vend) throw Object.assign(new Error("Escolha o vendedor"), { code: "valor" }); if (!tipo) throw Object.assign(new Error("Escolha o tipo de venda"), { code: "valor" });
  const status = b.status === "orcamento" ? "orcamento" : "concluido";
  const itens = (b.itens || []).map(i => { const q = Math.max(1, Math.round(+i.quantidade || 1)), vu = r2(i.valorUnitario || i.valorCliente), d = r2(i.desconto); return { produtoId: +i.produtoId, q, vu, vc: r2(i.valorCliente || vu), d, total: Math.max(0, r2(r2(i.valorCliente || vu) * q - d)), obs: i.observacao ? String(i.observacao).slice(0, 200) : null }; });
  const termo = (["lacr", "semi", "mat6s", "mat6l", "mat18s", "mat18l"].includes(b.termo) || /^t_[a-z0-9]{4,24}$/.test(String(b.termo || ""))) ? b.termo : null, canal = b.canal ? String(b.canal).slice(0, 40) : null, obsInt = b.obsInterna ? String(b.obsInterna).slice(0, 500) : null;
  if (!itens.length || itens.some(i => !i.produtoId)) throw Object.assign(new Error("Coloque pelo menos um produto"), { code: "valor" });
  const pags = (b.pagamentos || []).map(p => { const f = ok(O.formas, p.formaPagamentoId); return { f, valor: r2(p.valor), parcela: p.parcela ? Math.min(21, Math.max(1, +p.parcela | 0)) : null, det: p.detalhes ? String(p.detalhes).slice(0, 200) : null }; });
  if (pags.some(p => !p.f || p.valor <= 0)) throw Object.assign(new Error("Confira os pagamentos"), { code: "valor" });
  const total = r2(itens.reduce((a, i) => a + i.total, 0)), pago = r2(pags.reduce((a, p) => a + p.valor, 0));
  if (status === "concluido" && Math.abs(total - pago) > .01) throw Object.assign(new Error(`Pagamentos (R$ ${pago.toFixed(2)}) não fecham com o total (R$ ${total.toFixed(2)})`), { code: "valor" });
  const agora = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());
  const data = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(b.dataVenda || "") ? String(b.dataVenda).replace("T", " ").slice(0, 16) + ":00" : agora;
  const k = await conecta(), feitos = [];
  try {
    await k.query("begin");
    let id = +b.editId || 0, antes = {};
    if (id) {
      const v = (await k.query("select status, origem from public.vendas where loja_id=$1 and id_mf=$2 for update", [LOJA, id])).rows[0];
      if (!v || v.origem !== "site") throw Object.assign(new Error("Só dá para editar aqui as vendas feitas no site"), { code: "valor" });
      if (v.status === "cancelada") throw Object.assign(new Error("Essa venda está cancelada"), { code: "valor" });
      if (v.status === "concluido") (await k.query("select produto_id_mf p, sum(quantidade)::int q from public.venda_itens where loja_id=$1 and venda_id_mf=$2 group by 1", [LOJA, id])).rows.forEach(x => antes[x.p] = x.q);
    } else id = BASE + +(await k.query("select nextval('public.venda_site_seq') n")).rows[0].n;
    // quanto cada produto muda no estoque
    const depois = {}; if (status === "concluido") itens.forEach(i => depois[i.produtoId] = (depois[i.produtoId] || 0) + i.q);
    const delta = {}; for (const p of new Set([...Object.keys(antes), ...Object.keys(depois)])) { const d = (depois[p] || 0) - (antes[p] || 0); if (d) delta[p] = d; }
    const est = Object.keys(delta).length ? await ops.estLista() : [], porId = {}; est.forEach(x => { if (!x.excluido) porId[x.id] = x; });
    for (const [p, d] of Object.entries(delta)) { const x = porId[p]; if (d > 0 && (!x || (+x.quantidade || 0) < d)) throw Object.assign(new Error(`Sem estoque suficiente: ${(x && (x.descricao || x.aparelhoDescricao)) || "produto " + p} (tem ${x ? +x.quantidade || 0 : 0})`), { code: "valor" }); }
    const prod = (await k.query("select id_mf, coalesce(descricao,modelo) nome, tipo, estado, imei, imei2, serial, bateria, custo::float8 custo from public.produtos where loja_id=$1 and id_mf = any($2::bigint[])", [LOJA, itens.map(i => i.produtoId)])).rows, pp = {}; prod.forEach(x => pp[x.id_mf] = x);
    const nomeCli = (await k.query("select nome from public.clientes where loja_id=$1 and id_mf=$2", [LOJA, cli])).rows[0];
    await k.query(`insert into public.vendas (loja_id,id_mf,data,status,total,cliente_id_mf,cliente_nome,vendedor_id_mf,vendedor,tipo_venda,entrega,observacao,origem,termo,canal,obs_interna) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'site',$13,$14,$15)
      on conflict (loja_id,id_mf) do update set data=excluded.data,status=excluded.status,total=excluded.total,cliente_id_mf=excluded.cliente_id_mf,cliente_nome=excluded.cliente_nome,vendedor_id_mf=excluded.vendedor_id_mf,vendedor=excluded.vendedor,tipo_venda=excluded.tipo_venda,entrega=excluded.entrega,observacao=excluded.observacao,termo=excluded.termo,canal=excluded.canal,obs_interna=excluded.obs_interna`,
      [LOJA, id, data, status, total, nomeCli ? cli : null, (nomeCli && nomeCli.nome) || String(b.clienteNome || "").slice(0, 120) || null, vend[0], vend[1], tipo[1], +b.tipoEntregaId === 1 ? "Entrega" : "Retirada", b.observacao ? String(b.observacao).slice(0, 500) : null, termo, canal, obsInt]);
    await k.query("delete from public.venda_itens where loja_id=$1 and venda_id_mf=$2", [LOJA, id]);
    for (const i of itens) { const x = pp[i.produtoId] || {}; await k.query("insert into public.venda_itens (loja_id,venda_id_mf,produto_id_mf,produto,descricao_completa,tipo,estado,imei,imei2,serial,bateria,quantidade,valor_unitario,valor_cliente,desconto,valor_total,custo,observacao) values ($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)", [LOJA, id, i.produtoId, x.nome || "Produto " + i.produtoId, x.tipo || null, x.estado || null, x.imei || null, x.imei2 || null, x.serial || null, x.bateria || null, i.q, i.vu, i.vc, i.d, i.total, x.custo == null ? null : x.custo, i.obs]); }
    await k.query("delete from public.caixa where loja_id=$1 and venda_id_mf=$2 and fonte='site'", [LOJA, id]);
    if (status === "concluido") for (const p of pags) await k.query("insert into public.caixa (loja_id,data,valor,forma,banco,origem,observacao,venda_id_mf,fonte,parcelas) values ($1,$2,$3,$4,null,'Vendas',$5,$6,'site',$7)", [LOJA, data, p.valor, p.f[1].replace(" (troca)", ""), "Venda #" + id + (p.det ? " · " + p.det : ""), id, p.parcela]);
    for (const [p, d] of Object.entries(delta)) await k.query("update public.produtos set quantidade=quantidade-$3 where loja_id=$1 and id_mf=$2", [LOJA, p, d]);
    // estoque do Mercado Fone; se algo falhar, desfaz o que já ajustou e não grava nada
    try { for (const [p, d] of Object.entries(delta)) { const x = porId[p]; if (!x) continue; await ops.ajusta(x, (+x.quantidade || 0) - d); feitos.push([x, +x.quantidade || 0]); } }
    catch (e) { for (const [x, q] of feitos.reverse()) await ops.ajusta(x, q).catch(() => {}); throw Object.assign(new Error("O estoque do Mercado Fone não aceitou o ajuste. Nada foi salvo. " + String(e.message).slice(0, 120)), { code: "mercado_fone" }); }
    await k.query("commit");
    if (status === "concluido") await aparelhosSalva(id, (b.pagamentos || []).filter(p => p.aparelho).map(p => ({ ...p.aparelho, valor: p.valor })), { clienteId: b.clienteId, clienteNome: b.clienteNome, vendedor: nomeDe(O.vendedores, b.vendedorId), k });
    return { ok: true, id, total, editada: !!b.editId };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}

async function cancelar(id, ops) {
  const k = await conecta(), feitos = [];
  try {
    await k.query("begin");
    const v = (await k.query("select status, origem from public.vendas where loja_id=$1 and id_mf=$2 for update", [LOJA, id])).rows[0];
    if (!v || v.origem !== "site") throw Object.assign(new Error("Essa venda não é do site"), { code: "valor" });
    if (v.status === "cancelada") return { ok: true, id, jaEstava: true };
    const L = v.status === "concluido" ? (await k.query("select produto_id_mf p, sum(quantidade)::int q from public.venda_itens where loja_id=$1 and venda_id_mf=$2 group by 1", [LOJA, id])).rows : [];
    await k.query("update public.vendas set status='cancelada' where loja_id=$1 and id_mf=$2", [LOJA, id]);
    await k.query("delete from public.caixa where loja_id=$1 and venda_id_mf=$2 and fonte='site'", [LOJA, id]);
    for (const x of L) await k.query("update public.produtos set quantidade=quantidade+$3 where loja_id=$1 and id_mf=$2", [LOJA, x.p, x.q]);
    const est = L.length ? await ops.estLista() : [], faltou = [];
    try { for (const x of L) { const p = est.find(z => +z.id === +x.p); if (!p) { faltou.push(x.p); continue; } await ops.ajusta(p, (+p.quantidade || 0) + x.q); feitos.push([p, +p.quantidade || 0]); } }
    catch (e) { for (const [p, q] of feitos.reverse()) await ops.ajusta(p, q).catch(() => {}); throw Object.assign(new Error("O estoque do Mercado Fone não aceitou devolver. Nada foi cancelado. " + String(e.message).slice(0, 120)), { code: "mercado_fone" }); }
    await k.query("commit");
    return { ok: true, id, aviso: faltou.length ? "Estes produtos não estão mais no Mercado Fone e voltaram só no Miami Phone: " + faltou.join(", ") : "" };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}

// Para editar: a venda do site no formato da tela de venda
async function carrega(id) {
  const k = await conecta();
  try {
    const v = (await k.query("select v.*, to_char(v.data,'YYYY-MM-DD\"T\"HH24:MI') d, c.telefone from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.loja_id=$1 and v.id_mf=$2 and v.origem='site'", [LOJA, id])).rows[0];
    if (!v) throw Object.assign(new Error("Venda do site não encontrada"), { code: "valor" });
    const it = (await k.query("select produto_id_mf, produto, quantidade::int q, valor_unitario::float8 vu, valor_cliente::float8 vc, desconto::float8 d, custo::float8 c, observacao o from public.venda_itens where loja_id=$1 and venda_id_mf=$2 order by id", [LOJA, id])).rows;
    const pg = (await k.query("select forma, valor::float8 valor, parcelas, observacao from public.caixa where loja_id=$1 and venda_id_mf=$2 and fonte='site' order by id", [LOJA, id])).rows;
    return { id: +v.id_mf, status: v.status, data: v.d, cli: v.cliente_id_mf ? { id: +v.cliente_id_mf, nome: v.cliente_nome, tel: v.telefone || "" } : null, vendedor: v.vendedor, tipo: v.tipo_venda, entrega: v.entrega, obs: v.observacao || "",
      aparelhos: (await k.query("select serial, imei, email, modelo, capacidade cap, cor, bateria bat, detalhes from public.aparelho_rastreio where venda_id_mf=$1 order by id", [id])).rows, modelo: ((await k.query("select modelo from public.venda_extra where id_mf=$1", [id])).rows[0] || {}).modelo || "", termo: v.termo || "", canal: v.canal || "", obsInt: v.obs_interna || "", itens: it.map(i => ({ produtoId: +i.produto_id_mf, nome: i.produto, q: i.q, valor: i.vu, vc: i.vc, desc: i.d || 0, custo: i.c || 0, obs: i.o || "" })), pags: pg.map(p => ({ forma: p.forma, valor: p.valor, parcela: p.parcelas, detalhes: String(p.observacao || "").replace(/^Venda #\d+( · )?/, "") })) };
  } finally { await k.end().catch(() => {}); }
}

// Recibo: mesmo formato do reciboDados do Mercado Fone
async function recibo(id) {
  const k = await conecta();
  try {
    const v = (await k.query("select v.*, to_char(v.data,'DD/MM/YYYY') dd, c.* , v.observacao vobs from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.loja_id=$1 and v.id_mf=$2 and v.origem='site'", [LOJA, id])).rows[0];
    if (!v) throw new Error("Venda não encontrada");
    const it = (await k.query("select produto_id_mf, coalesce(descricao_completa,produto) d, quantidade::float8 q, valor_cliente::float8 vc, desconto::float8 ds, valor_total::float8 t, estado from public.venda_itens where loja_id=$1 and venda_id_mf=$2 order by id", [LOJA, id])).rows;
    const pg = (await k.query("select forma, valor::float8 valor, parcelas, observacao from public.caixa where loja_id=$1 and venda_id_mf=$2 and fonte='site' order by id", [LOJA, id])).rows;
    return { vid: id, status: v.status || "", termo: v.termo || "", data: v.dd, vendedor: v.vendedor || "", obs: v.vobs || "", cli: { nome: v.cliente_nome || v.nome || "", tel: v.telefone || "", cpf: v.cpf_cnpj || "", email: v.email || "", rua: v.rua || "", numero: v.numero || "", bairro: v.bairro || "", cep: v.cep || "", cidade: v.cidade || "", uf: v.estado || "" },
      itens: it.map(i => ({ cod: +i.produto_id_mf, desc: i.d, q: i.q, unit: i.vc, descV: i.ds, total: i.t, estado: i.estado || "" })), pags: pg.map(p => ({ forma: p.forma, detalhes: String(p.observacao || "").replace(/^Venda #\d+( · )?/, ""), valor: p.valor, parcela: p.parcelas || "" })) };
  } finally { await k.end().catch(() => {}); }
}
// Gênero: o Mercado Fone não tem esse campo, então fica só no banco próprio
async function generoSalva(id, g) { if (!(+id > 0) || g == null) return; g = ["Masculino", "Feminino", "Outro"].includes(g) ? g : null; const k = await conecta(); try { await k.query("insert into public.cliente_extra (id_mf, genero) values ($1,$2) on conflict (id_mf) do update set genero=excluded.genero, atualizado=now()", [+id, g]); } finally { await k.end(); } }
const nomeDe = (L, id) => (L.find(x => x[0] === +id) || [])[1] || null;
const txt = (v, n = 120) => { const t = String(v == null ? "" : v).trim().slice(0, n); return t || null; };
// Aparelho que entrou na troca: uma linha por pagamento. Refaz as linhas da venda a cada gravação.
const simulado = async id => { if (!process.env.MOCK_MCP) return false; const k = await conecta(); try { return (await k.query("select 1 from public.vendas where id_mf=$1 and origem='mf'", [+id])).rows.length > 0; } finally { await k.end(); } };
async function aparelhosSalva(id, L, c = {}) {
  if (await simulado(id)) return;
  const k = c.k || await conecta();
  try {
    const guardado = {}; (await k.query("select serial, imei, conserto::float8 c, custo_fixo::float8 f from public.aparelho_rastreio where venda_id_mf=$1 and (conserto<>0 or custo_fixo is not null)", [id])).rows.forEach(r => { if (r.serial) guardado["s" + r.serial] = r; if (r.imei) guardado["i" + r.imei] = r; });
    await k.query("delete from public.aparelho_rastreio where venda_id_mf=$1", [id]);
    for (const a of L || []) await k.query("insert into public.aparelho_rastreio (venda_id_mf,serial,imei,email,modelo,capacidade,cor,bateria,valor,cliente_id_mf,cliente_nome,vendedor,detalhes,data) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,coalesce((select data from public.vendas where id_mf=$1 limit 1),now()))", [id, txt(a.serial, 40) && txt(a.serial, 40).toUpperCase().replace(/\s/g, ""), txt(a.imei, 20) && txt(a.imei, 20).replace(/\D/g, ""), txt(a.email), txt(a.modelo), txt(a.cap, 20), txt(a.cor, 30), txt(a.bat, 10), +a.valor || 0, +c.clienteId || null, txt(c.clienteNome, 160), txt(c.vendedor, 60), txt(a.detalhes, 300)]);
    if (Object.keys(guardado).length) for (const [kk, v] of Object.entries(guardado)) await k.query(kk[0] === "s" ? "update public.aparelho_rastreio set conserto=$2, custo_fixo=$4 where venda_id_mf=$1 and serial=$3" : "update public.aparelho_rastreio set conserto=$2, custo_fixo=$4 where venda_id_mf=$1 and imei=$3 and conserto=0 and custo_fixo is null", [id, v.c, kk.slice(1), v.f]);
  } finally { if (!c.k) await k.end(); }
}
async function consertoSalva(id, valor) { const v = Math.round((+valor || 0) * 100) / 100; if (!(+id > 0) || v < 0 || v > 100000) throw Object.assign(new Error("Valor de conserto inválido"), { code: "valor" }); const k = await conecta(); try { const r = await k.query("update public.aparelho_rastreio set conserto=$2 where id=$1", [+id, v]); if (!r.rowCount) throw Object.assign(new Error("Aparelho não encontrado"), { code: "valor" }); return { ok: true, conserto: v }; } finally { await k.end(); } }
// Termo, canal e observação interna de venda do Mercado Fone: ficam no banco próprio
const MODELOS = ["Venda normal", "Venda com upgrade", "Venda com downgrade"];
// modelo de venda: grava só ele, sem mexer em termo/canal/observação
async function modeloSalva(id, modelo) { if (!(+id > 0) || modelo === undefined || await simulado(id)) return; const m = MODELOS.includes(modelo) ? modelo : null; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf, modelo) values ($1,$2) on conflict (id_mf) do update set modelo=excluded.modelo, atualizado=now()", [id, m]); } finally { await k.end(); } }
async function tipoLocalSalva(id, nome) { if (!(+id > 0) || nome === undefined || await simulado(id)) return; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf, tipo_local) values ($1,$2) on conflict (id_mf) do update set tipo_local=excluded.tipo_local, atualizado=now()", [+id, txt(nome, 40)]); } finally { await k.end(); } }
async function vendedorLocalSalva(id, nome) { if (!(+id > 0) || nome === undefined || await simulado(id)) return; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf, vendedor_local) values ($1,$2) on conflict (id_mf) do update set vendedor_local=excluded.vendedor_local, atualizado=now()", [+id, txt(nome, 40)]); } finally { await k.end(); } }
async function extraSalva(id, e = {}) { if (await simulado(id)) return; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf,termo,canal,obs_interna) values ($1,$2,$3,$4) on conflict (id_mf) do update set termo=excluded.termo,canal=excluded.canal,obs_interna=excluded.obs_interna,atualizado=now()", [id, (["lacr", "semi"].includes(e.termo) || /^t_[a-z0-9]{4,24}$/.test(String(e.termo || ""))) ? e.termo : null, txt(e.canal, 40), txt(e.obsInt, 500)]); } finally { await k.end(); } await modeloSalva(id, e.modelo); }
// venda feita na tela do site mas gravada no Mercado Fone: marca para aparecer com a etiqueta "site"
async function marcaSite(id) { if (!(+id > 0) || await simulado(id)) return; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf,pelo_site) values ($1,true) on conflict (id_mf) do update set pelo_site=true", [+id]); } finally { await k.end(); } }
// 16/12/2026 (Paulo: "a observação de pagamento não está sendo salva e não sai no termo"): o Mercado Fone (via n8n) não guarda
// a observação da venda nem a dos pagamentos desde 02/12 — o Miami Phone guarda a sua cópia e o recibo/termo/edição usam ela.
async function obsSalva(id, obs, dets) { if (!(+id > 0) || await simulado(id)) return; const o = obs == null ? null : String(obs).slice(0, 500), d = Array.isArray(dets) ? JSON.stringify(dets.map(x => String(x || "").slice(0, 200))) : null; if (o == null && d == null) return; const k = await conecta(); try { await k.query("insert into public.venda_extra (id_mf, obs, pag_det) values ($1,$2,$3::jsonb) on conflict (id_mf) do update set obs=coalesce($2, venda_extra.obs), pag_det=coalesce($3::jsonb, venda_extra.pag_det), atualizado=now()", [+id, o, d]); } finally { await k.end(); } }
async function obsLe(id) { const k = await conecta(); try { const x = (await k.query("select obs, pag_det from public.venda_extra where id_mf=$1", [+id])).rows[0] || {}; return { obs: x.obs || "", dets: Array.isArray(x.pag_det) ? x.pag_det : [] }; } finally { await k.end(); } }
async function extraLe(id) { const k = await conecta(); try { const x = (await k.query("select termo, canal, obs_interna, modelo, tipo_local, vendedor_local from public.venda_extra where id_mf=$1", [id])).rows[0] || {}; const a = (await k.query("select serial, imei, email, modelo, capacidade cap, cor, bateria bat, detalhes from public.aparelho_rastreio where venda_id_mf=$1 order by id", [id])).rows; return { termo: x.termo || "", canal: x.canal || "", obsInt: x.obs_interna || "", modelo: x.modelo || "", tipoLocal: x.tipo_local || "", vendedorLocal: x.vendedor_local || "", aparelhos: a }; } finally { await k.end(); } }
// Guarda a venda como estava antes de editar, para dar para conferir ou voltar
// depois de editar no Mercado Fone: grava data, vendedor e tipo de venda no banco na hora (a sincronização confirma depois)
async function vendaCabecalho(id, nova) { const k = await conecta(); try { await k.query("update public.vendas set data = coalesce(($2::timestamp at time zone 'America/Sao_Paulo'), data), status = coalesce($3, status) where id_mf = $1", [id, nova.dataVenda ? String(nova.dataVenda).slice(0, 19) : null, nova.status || null]); } finally { await k.end(); } }
async function logSalva(id, acao, antes, novo) { if (await simulado(id)) return; const k = await conecta(); try { await k.query("insert into public.venda_log (venda_id_mf,acao,antes,novo) values ($1,$2,$3,$4)", [id, acao, JSON.stringify(antes), JSON.stringify(novo)]); } finally { await k.end(); } }
// Aparelhos, serviços, peças, checklists e pagamentos da OS: o Mercado Fone não devolve esses dados, ficam no banco próprio
async function osExtraLe(id) { const k = await conecta(); try { return ((await k.query("select dados from public.os_extra where id_mf=$1", [id])).rows[0] || {}).dados || {}; } finally { await k.end(); } }
async function osExtraSalva(id, d) { const k = await conecta(); try { await k.query("insert into public.os_extra (id_mf,dados) values ($1,$2) on conflict (id_mf) do update set dados=excluded.dados,atualizado=now()", [id, JSON.stringify(d || {})]); } finally { await k.end(); } }
// Produto já vendido (quantidade 0 some da consulta do Mercado Fone): o cadastro completo fica guardado no banco (coluna dados)
async function produtoLe(id) {
  const k = await conecta();
  try { const r = (await k.query("select dados, quantidade::float8 q from public.produtos where loja_id=$1 and id_mf=$2", [LOJA, +id])).rows[0]; if (r && r.dados) return { ...r.dados, quantidade: Math.max(0, +r.q || 0) };
    // vendido antes de entrar no banco (entrou e saiu no mesmo dia): monta o cadastro com os dados da última venda dele (Paulo, 12/12)
    const v = (await k.query("select detalhe from public.venda_itens where loja_id=$1 and produto_id_mf=$2 and detalhe is not null order by id desc limit 1", [LOJA, +id])).rows[0];
    return v ? produtoDaVenda(+id, v.detalhe) : null; }
  finally { await k.end().catch(() => {}); }
}
function produtoDaVenda(id, d) {
  const z = v => v === undefined ? null : v, gb = d.gbDescricao || "", est = d.estadoProdutoDescricao || "";
  return { id, aparelhoId: z(d.aparelhoId), aparelhoDescricao: z(d.aparelhoDescricao), descricao: [id + " - " + (d.aparelhoDescricao || ""), gb, est ? " Estado: " + est : ""].filter(Boolean).join(" - "),
    tipoProdutoId: z(d.tipoProdutoId), tipoProdutoDescricao: z(d.tipoProdutoDescricao), gbId: z(d.gbId), gbDescricao: z(d.gbDescricao), corId: z(d.corId), corDescricao: z(d.corDescricao),
    estadoProdutoId: z(d.estadoProdutoId), estadoProdutoDescricao: z(d.estadoProdutoDescricao), imei: z(d.imei1), imei2: z(d.imei2), serialNumber: z(d.serialNumber), saudeBateria: z(d.saudeBateria),
    valorCusto: z(d.valorCusto), valorVenda: z(d.valorCliente || d.valor), marcaId: z(d.marcaId), subCategoriaId: z(d.subCategoriaId), fornecedorId: z(d.fornecedorId), fornecedorNome: z(d.fornecedorNome),
    dataEntrada: z(d.dataEntrada), quantidade: 0, excluido: false, produtoDisponibilidadeId: 1, disponibilidade: "Disponível para venda", tipoFornecedorDescricao: "Fornecedor", flagTipoFornecedor: 1,
    snPeca: 0, snServico: 0, snAcessorio: 0, snExibirCatalogo: 0, obs: null };
}
async function produtoGrava(p) {
  const k = await conecta(), t = v => v == null || v === "" ? null : String(v), n = v => v == null || v === "" || !isFinite(+v) ? null : +v;
  try { await k.query("update public.produtos set dados=$3, quantidade=$4, custo=$5, venda=$6, venda2=$7, venda3=$8, cor=$9, memoria=$10, estado=$11, imei=$12, imei2=$13, serial=$14, bateria=$15, quantidade_minima=$16, sku=$17, codigo_barras=$18, observacao=$19, disponibilidade=$20, modelo=$21, descricao=$22, tipo=$23 where loja_id=$1 and id_mf=$2",
      [LOJA, +p.id, JSON.stringify(p), n(p.quantidade) || 0, n(p.valorCusto), n(p.valorVenda), n(p.valorVenda2), n(p.valorVenda3), t(p.corDescricao), t(p.gbDescricao), t(p.estadoProdutoDescricao), t(p.imei), t(p.imei2), t(p.serialNumber), n(p.saudeBateria), n(p.quantidadeMinima), t(p.sku), t(p.codEan), t(p.obs), t(p.disponibilidade), t(p.aparelhoDescricao), t(p.descricao), t(p.tipoProdutoDescricao)]);
    // cadastro montado da venda ainda não tem linha no banco: cria (com o mínimo) para as próximas edições
    const r = await k.query("insert into public.produtos (loja_id, id_mf, dados, quantidade, custo, venda, cor, memoria, estado, imei, imei2, serial, modelo, descricao, tipo) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) on conflict (loja_id,id_mf) do nothing",
      [LOJA, +p.id, JSON.stringify(p), n(p.quantidade) || 0, n(p.valorCusto), n(p.valorVenda), t(p.corDescricao), t(p.gbDescricao), t(p.estadoProdutoDescricao), t(p.imei), t(p.imei2), t(p.serialNumber), t(p.aparelhoDescricao), t(p.descricao), t(p.tipoProdutoDescricao)]); }
  finally { await k.end().catch(() => {}); }
}
module.exports = { obsSalva, obsLe, produtoLe, produtoGrava, vendaCabecalho, marcaSite, modeloSalva, tipoLocalSalva, vendedorLocalSalva, consertoSalva, osExtraLe, osExtraSalva, aparelhosSalva, extraSalva, extraLe, logSalva, generoSalva, salvar, cancelar, carrega, recibo, ehSite, BASE, ESQ };

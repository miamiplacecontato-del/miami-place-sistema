// Atualiza o banco próprio com o que está no Mercado Fone. Só LÊ do Mercado Fone; nunca grava lá.
// Cerca de 9 execuções do n8n por rodada. Tudo numa transação: se algo falhar, o banco fica como estava.
const { Client } = require("pg");
const { session, cfg } = require("./tool");

const parse = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); p = i < 0 ? {} : JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text") return parse(p.text); return p || {}; };
const txt = v => (v === null || v === undefined || v === "" ? null : String(v));
const num = v => (v === null || v === undefined || v === "" || !isFinite(+v) ? null : +v);
const data = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) && !String(v).startsWith("0000") ? String(v).slice(0, 10) : null);
const quando = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 19) : null);
const dia = ms => new Date(ms).toISOString().slice(0, 10);

const ESQUEMA = `create table if not exists public.sync_log (
  id bigint primary key generated always as identity, quando timestamptz not null default now(), ok boolean not null,
  execucoes int, duracao_ms int, resumo jsonb, erro text);
alter table public.sync_log enable row level security;
revoke all on public.sync_log from anon, authenticated;
alter table public.produtos add column if not exists dados jsonb;
alter table public.venda_itens add column if not exists detalhe jsonb;`;

async function leTudo(s, tool, extra = {}) { let T = [], total = 0, n = 0; for (let p = 1; p <= 40; p++) { const r = parse(await s.call(tool, { page: p, limit: 300, ...extra })); n++; const I = (r.data && r.data.itens) || []; total = (r.data && r.data.totalItens) || 0; T = T.concat(I); if (!I.length || T.length >= total) break; } if (T.length !== total) throw new Error(tool + ": veio " + T.length + " de " + total); return { itens: T, chamadas: n }; }

async function leMercadoFone() {
  const mf = await session(cfg("MERCADO_FONE")), ct = await session(cfg("CONTROLE_TOTAL")); let n = 0;
  const V = await leTudo(ct, "Consultar_Vendas_Todas", { dataInicio: "", dataFim: "" }); n += V.chamadas;
  const C = await leTudo(ct, "Consultar_clientes_Todos"); n += C.chamadas;
  if (C.itens[0] && C.itens[0].nome === undefined) throw new Error("A ferramenta de clientes devolveu outro tipo de dado");
  const cx = parse(await ct.call("Consultar_Caixa_Todos", { page: 1, limit: 300 })); n++;
  const X = (cx.data && cx.data.itens) || [];
  if (X[0] && X[0].dataTransacao === undefined) throw new Error("A ferramenta de caixa devolveu outro tipo de dado");
  const e = parse(await mf.call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })); n++;
  const E = (e.data && e.data.itens) || []; if (!E.length) throw new Error("Estoque veio vazio");
  const hoje = dia(Date.now() - 3 * 3600e3), D = [];
  const busca = async (a, b) => { const r = parse(await mf.call("Consultar_Venda_Detalhe", { dataVendaInicial: a, dataVendaFinal: b })); n++; const I = (r.data && r.data.itens) || []; if (((r.data && r.data.totalItens) || 0) > I.length && a < b) { const k = Math.floor((Date.parse(b) - Date.parse(a)) / 864e5 / 2), m = dia(Date.parse(a) + k * 864e5); await busca(a, m); await busca(dia(Date.parse(m) + 864e5), b); } else D.push(...I); };
  const desde = dia(Date.parse(hoje) - 7 * 864e5); await busca(desde, hoje);
  const os = parse(await ct.call("Consultar_Ordem_de_Servico", {})); n++;
  const O = (os.data && os.data.itens) || [];
  return { O, V: V.itens, C: C.itens, X, caixaTotal: (cx.data && cx.data.totalItens) || 0, E: E.filter(x => !x.excluido), D, desde, execucoes: n };
}

async function grava(k, loja, M) {
  const lote = async (sql, cols, linhas, fim = "") => { for (let i = 0; i < linhas.length; i += 200) { const L = linhas.slice(i, i + 200), P = []; const vals = L.map(r => "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")").join(","); await k.query(`${sql} (${cols.join(",")}) values ${vals} ${fim}`, P); } };
  const upd = cols => cols.map(c => `${c}=excluded.${c}`).join(",");
  // clientes
  const cc = ["loja_id", "id_mf", "nome", "telefone", "cpf_cnpj", "email", "nascimento", "cep", "rua", "numero", "complemento", "bairro", "cidade", "estado", "ibge", "tipo_cliente", "instagram", "profissao", "observacao", "ultima_compra", "origem"];
  const ids = new Set(M.C.map(c => +c.id));
  await lote("insert into public.clientes", cc, M.C.map(c => [loja, c.id, txt(c.nome), txt(c.telefone), txt(c.cpfCnpj), txt(c.email), data(c.dataNascimento), txt(c.cep), txt(c.rua || c.endereco), txt(c.numero), txt(c.complemento), txt(c.bairro), txt(c.cidade), txt(c.estado), txt(c.ibge), txt(c.tipoCliente), txt(c.instagram), txt(c.profissao), txt(c.observacao), data(c.dataUltimaCompra), "cadastro"]), `on conflict (loja_id,id_mf) do update set ${upd(cc.slice(2))}`);
  const so = {}; M.V.forEach(v => { if (v.clienteId && !ids.has(+v.clienteId)) so[v.clienteId] = v; });
  await lote("insert into public.clientes", ["loja_id", "id_mf", "nome", "telefone", "cpf_cnpj", "email", "nascimento", "rua", "origem"], Object.values(so).map(v => { const c = v.cliente || {}; return [loja, v.clienteId, txt(c.nome || v.clienteNome), txt(c.telefone), txt(c.cpf), txt(c.email), data(c.dataNascimento), txt(c.rua), "venda"]; }), "on conflict (loja_id,id_mf) do nothing");
  const zerados = await gravaProdutos(k, loja, M.E, lote);
  await gravaOs(k, loja, M.O);
  // vendas
  const vc = ["loja_id", "id_mf", "data", "status", "total", "cliente_id_mf", "cliente_nome", "vendedor_id_mf", "vendedor", "tipo_venda", "entrega", "observacao"];
  return await gravaResto(k, loja, M, lote, upd, vc, zerados);
}

async function gravaOs(k, loja, O) {
  for (let i = 0; i < O.length; i += 100) { const L = O.slice(i, i + 100), P = []; const vals = L.map(o => { const r = [loja, o.id, num(o.codigo), num(o.clienteId), txt(o.clienteNome), txt(o.situacaoDescricao), JSON.stringify(o)]; return "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")"; }).join(","); await k.query(`insert into public.ordens_servico (loja_id,id_mf,codigo,cliente_id_mf,cliente_nome,situacao,dados) values ${vals} on conflict (loja_id,id_mf) do update set codigo=excluded.codigo,cliente_id_mf=excluded.cliente_id_mf,cliente_nome=excluded.cliente_nome,situacao=excluded.situacao,dados=excluded.dados`, P); }
}

// produtos: o que sumiu da consulta do Mercado Fone está com quantidade zero
async function gravaProdutos(k, loja, E, lote) {
  const upd = cols => cols.map(c => `${c}=excluded.${c}`).join(",");
  const pc = ["loja_id", "id_mf", "modelo_id_mf", "modelo", "descricao", "tipo", "memoria", "cor", "estado", "imei", "imei2", "serial", "bateria", "quantidade", "quantidade_minima", "custo", "venda", "venda2", "venda3", "disponibilidade", "fornecedor", "sku", "codigo_barras", "observacao", "entrada", "dados"];
  await lote("insert into public.produtos", pc, E.map(x => [loja, x.id, num(x.aparelhoId), txt(x.aparelhoDescricao), txt(x.descricao), txt(x.tipoProdutoDescricao), txt(x.gbDescricao), txt(x.corDescricao), txt(x.estadoProdutoDescricao), txt(x.imei), txt(x.imei2), txt(x.serialNumber), num(x.saudeBateria), num(x.quantidade) || 0, num(x.quantidadeMinima), num(x.valorCusto), num(x.valorVenda), num(x.valorVenda2), num(x.valorVenda3), txt(x.disponibilidade), txt(x.fornecedorNome), txt(x.sku), txt(x.codEan), txt(x.obs), data(x.dataEntrada), JSON.stringify(x)]), `on conflict (loja_id,id_mf) do update set ${upd(pc.slice(2))}`);
  return (await k.query("update public.produtos set quantidade=0 where loja_id=$1 and quantidade<>0 and id_mf > 0 and not (id_mf = any($2::bigint[]))", [loja, E.map(x => x.id)])).rowCount;
}

async function gravaResto(k, loja, M, lote, upd, vc, zerados) {
  await k.query("alter table public.vendas add column if not exists origem text not null default 'mf'");
  const antes = new Set((await k.query("select id_mf from public.vendas where loja_id=$1", [loja])).rows.map(r => +r.id_mf));
  await lote("insert into public.vendas", vc, M.V.map(v => [loja, v.id, quando(v.dataVenda), txt(v.status), num(v.totalVenda), num(v.clienteId), txt(v.clienteNome), num(v.vendedorId), txt(v.vendedorNome), txt(v.tipoVendaDescricao), txt(v.tipoEntregaDescricao), txt(v.observacao)]), `on conflict (loja_id,id_mf) do update set ${upd(vc.slice(2))}`);
  // itens: refaz os das vendas recentes (mudam com edição) e os de venda nova
  const refazer = M.V.filter(v => !antes.has(+v.id) || String(v.dataVenda).slice(0, 10) >= M.desde);
  if (refazer.length) await k.query("delete from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[])", [loja, refazer.map(v => v.id)]);
  const por = {}; M.D.forEach(d => (por[d.vendaId] = por[d.vendaId] || []).push(d)); const itens = []; let semDetalhe = 0;
  refazer.forEach(v => (v.itens || []).forEach(i => { const L = por[v.id] || [], p = L.findIndex(d => +d.produtoId === +i.produtoId), d = p >= 0 ? L.splice(p, 1)[0] : null; if (!d) semDetalhe++; itens.push([loja, v.id, num(i.produtoId), txt(i.produtoNome), txt(d && d.produtoDescricao), txt(d && d.tipoProdutoDescricao), txt(d && d.estadoProdutoDescricao), txt(d && d.imei1), txt(d && d.imei2), txt(d && d.serialNumber), num(d && d.saudeBateria), num(i.quantidade) || 1, num(i.valorUnitario), num(i.valorCliente), num(i.desconto), num(i.valorTotal), d ? num(d.valorCusto) : null, d ? JSON.stringify(d) : null]); }));
  await lote("insert into public.venda_itens", ["loja_id", "venda_id_mf", "produto_id_mf", "produto", "descricao_completa", "tipo", "estado", "imei", "imei2", "serial", "bateria", "quantidade", "valor_unitario", "valor_cliente", "desconto", "valor_total", "custo", "detalhe"], itens);
  // caixa: a página traz os 300 mais novos; o dia mais antigo dela pode vir pela metade, então fica de fora
  const dias = M.X.map(x => String(x.dataTransacao).slice(0, 10)).filter(Boolean).sort(), corte = dias[0];
  const novos = M.X.filter(x => String(x.dataTransacao).slice(0, 10) > corte);
  await k.query("alter table public.caixa add column if not exists fonte text not null default 'mf'");
  await k.query("delete from public.caixa where loja_id=$1 and data::date > $2::date and fonte='mf'", [loja, corte]);
  await lote("insert into public.caixa", ["loja_id", "data", "valor", "forma", "banco", "origem", "observacao", "venda_id_mf"], novos.map(x => { const m = /Venda #(\d+)/.exec(x.observacao || ""); return [loja, quando(x.dataTransacao), num(x.valor), txt(x.formaPagamentoDescricao), txt(x.bancoDescricao), txt(x.origem), txt(x.observacao), m ? +m[1] : null]; }));
  // conferência com o que o Mercado Fone informou agora
  const n = async s => +(await k.query(s, [loja])).rows[0].n;
  const banco = { vendas: await n("select count(*) n from public.vendas where loja_id=$1 and coalesce(origem,'mf')='mf'"), clientes_cadastro: await n("select count(*) n from public.clientes where loja_id=$1 and origem='cadastro'"), estoque_com_saldo: await n("select count(*) n from public.produtos where loja_id=$1 and quantidade>0"), unidades: await n("select coalesce(sum(quantidade),0) n from public.produtos where loja_id=$1"), caixa: await n("select count(*) n from public.caixa where loja_id=$1 and fonte='mf'") };
  const mf = { vendas: M.V.length, clientes_cadastro: M.C.length, estoque_com_saldo: M.E.filter(x => +x.quantidade > 0).length, unidades: M.E.reduce((a, x) => a + (+x.quantidade || 0), 0), caixa: M.caixaTotal };
  const diferencas = Object.keys(mf).filter(c => banco[c] !== mf[c]);
  return { vendas_novas: M.V.filter(v => !antes.has(+v.id)).length, itens_refeitos: itens.length, itens_sem_detalhe: semDetalhe, produtos_zerados: zerados, caixa_regravado: novos.length, banco, mf, diferencas };
}

async function mfSync() {
  if (process.env.MOCK_MCP || process.env.SEM_SYNC) return { ok: false, pulou: "teste" }; // teste nunca escreve dados simulados no banco real
  const url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("SUPABASE_DB_URL não configurada");
  const ini = Date.now(), k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await k.connect();
  try {
    await k.query(ESQUEMA);
    const dados = await leMercadoFone();
    await k.query("begin");
    let resumo;
    try {
      const t = (await k.query("select pg_try_advisory_xact_lock(7731) ok")).rows[0].ok;
      if (!t) { await k.query("rollback"); return { ok: false, pulou: "outra atualização em andamento" }; }
      const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id;
      resumo = await grava(k, loja, dados);
      await k.query("insert into public.sync_log (ok,execucoes,duracao_ms,resumo) values (true,$1,$2,$3)", [dados.execucoes, Date.now() - ini, JSON.stringify(resumo)]);
      await k.query("commit");
    } catch (e) { await k.query("rollback"); throw e; }
    return { ok: true, execucoes: dados.execucoes, duracao_ms: Date.now() - ini, ...resumo };
  } catch (e) {
    await k.query("insert into public.sync_log (ok,duracao_ms,erro) values (false,$1,$2)", [Date.now() - ini, String(e.message).slice(0, 500)]).catch(() => {});
    throw e;
  } finally { await k.end().catch(() => {}); }
}
// Depois de cadastrar ou editar produto: traz só o estoque do Mercado Fone para o banco (1 execução do n8n).
async function espelhaEstoque() {
  if (process.env.MOCK_MCP || process.env.SEM_SYNC) return { ok: false, pulou: "teste" };
  const url = process.env.SUPABASE_DB_URL; if (!url) return { ok: false, pulou: "sem banco" };
  const mf = await session(cfg("MERCADO_FONE"));
  const e = parse(await mf.call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) }));
  const E = ((e.data && e.data.itens) || []).filter(x => !x.excluido);
  if (!E.length) throw new Error("Estoque veio vazio: banco não foi alterado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await k.connect();
  try {
    await k.query("begin");
    try {
      const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id;
      const lote = async (sql, cols, linhas, fim = "") => { for (let i = 0; i < linhas.length; i += 200) { const L = linhas.slice(i, i + 200), P = []; const vals = L.map(r => "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")").join(","); await k.query(`${sql} (${cols.join(",")}) values ${vals} ${fim}`, P); } };
      const zerados = await gravaProdutos(k, loja, E, lote);
      await k.query("commit");
      return { ok: true, produtos: E.length, zerados };
    } catch (x) { await k.query("rollback"); throw x; }
  } finally { await k.end().catch(() => {}); }
}
// Depois de cadastrar ou editar cliente: traz o cadastro para o banco (1 execução do n8n a cada 300 clientes).
async function espelhaClientes() {
  if (process.env.MOCK_MCP || process.env.SEM_SYNC) return { ok: false, pulou: "teste" };
  const url = process.env.SUPABASE_DB_URL; if (!url) return { ok: false, pulou: "sem banco" };
  const { itens: C } = await leTudo(await session(cfg("CONTROLE_TOTAL")), "Consultar_clientes_Todos");
  if (!C.length || C[0].nome === undefined) throw new Error("Clientes vieram errados: banco não foi alterado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await k.connect();
  try {
    await k.query("begin");
    try {
      const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id;
      const cc = ["loja_id", "id_mf", "nome", "telefone", "cpf_cnpj", "email", "nascimento", "cep", "rua", "numero", "complemento", "bairro", "cidade", "estado", "ibge", "tipo_cliente", "instagram", "profissao", "observacao", "ultima_compra", "origem"];
      const L0 = C.map(c => [loja, c.id, txt(c.nome), txt(c.telefone), txt(c.cpfCnpj), txt(c.email), data(c.dataNascimento), txt(c.cep), txt(c.rua || c.endereco), txt(c.numero), txt(c.complemento), txt(c.bairro), txt(c.cidade), txt(c.estado), txt(c.ibge), txt(c.tipoCliente), txt(c.instagram), txt(c.profissao), txt(c.observacao), data(c.dataUltimaCompra), "cadastro"]);
      for (let i = 0; i < L0.length; i += 200) { const L = L0.slice(i, i + 200), P = []; const vals = L.map(r => "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")").join(","); await k.query(`insert into public.clientes (${cc.join(",")}) values ${vals} on conflict (loja_id,id_mf) do update set ${cc.slice(2).map(x => x + "=excluded." + x).join(",")}`, P); }
      await k.query("commit");
      return { ok: true, clientes: C.length };
    } catch (x) { await k.query("rollback"); throw x; }
  } finally { await k.end().catch(() => {}); }
}
// Depois de criar OS: traz as ordens para o banco (1 execução do n8n).
async function espelhaOs() {
  if (process.env.MOCK_MCP || process.env.SEM_SYNC) return { ok: false, pulou: "teste" };
  const url = process.env.SUPABASE_DB_URL; if (!url) return { ok: false, pulou: "sem banco" };
  const o = parse(await (await session(cfg("CONTROLE_TOTAL"))).call("Consultar_Ordem_de_Servico", {}));
  const O = (o.data && o.data.itens) || []; if (!O.length) throw new Error("Ordens vieram vazias: banco não foi alterado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await k.connect();
  try {
    await k.query("begin");
    try { const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id; await gravaOs(k, loja, O); await k.query("commit"); return { ok: true, ordens: O.length }; }
    catch (x) { await k.query("rollback"); throw x; }
  } finally { await k.end().catch(() => {}); }
}
// --- Gravação IMEDIATA de 1 registro no espelho, na hora da criação (pra lista atualizar na hora, sem esperar o sync completo) ---
async function pgRun(fn) {
  const url = process.env.SUPABASE_DB_URL; if (!url) return { ok: false, pulou: "sem banco" };
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } }); await k.connect();
  try { const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id; return await fn(k, loja); }
  finally { await k.end().catch(() => {}); }
}
// cliente novo/editado -> grava só ele
async function clienteLocalUm(c) {
  return pgRun(async (k, loja) => {
    const cc = ["loja_id", "id_mf", "nome", "telefone", "cpf_cnpj", "email", "nascimento", "cep", "rua", "numero", "complemento", "bairro", "cidade", "estado", "instagram", "profissao", "observacao", "origem"];
    const r = [loja, +c.id, txt(c.nome), txt(c.telefone), txt(c.cpfCnpj), txt(c.email), data(c.dataNascimento), txt(c.cep), txt(c.rua), txt(c.numero), txt(c.complemento), txt(c.bairro), txt(c.cidade), txt(c.estado), txt(c.instagram), txt(c.profissao), txt(c.observacao), "cadastro"];
    const P = []; const vals = "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")";
    await k.query(`insert into public.clientes (${cc.join(",")}) values ${vals} on conflict (loja_id,id_mf) do update set ${cc.slice(2).map(x => x + "=coalesce(excluded." + x + "," + x + ")").join(",")}`, P);
    return { ok: true };
  });
}
// venda nova/editada -> grava cabeçalho + itens (pra Valor/lista aparecerem na hora)
async function vendaLocalUma(venda, id, info) {
  info = info || {};
  return pgRun(async (k, loja) => {
    const vc = ["loja_id", "id_mf", "data", "status", "total", "cliente_id_mf", "cliente_nome", "vendedor_id_mf", "vendedor", "tipo_venda", "entrega", "observacao"];
    const vr = [loja, +id, quando(venda.dataVenda), txt(venda.status), num(venda.totalVenda), num(venda.clienteId), txt(info.clienteNome), num(venda.vendedorId), txt(info.vendedorNome), txt(info.tipoVendaNome), txt(info.tipoEntregaNome), txt(venda.observacao)];
    const P = []; const vals = "(" + vr.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")";
    await k.query(`insert into public.vendas (${vc.join(",")}) values ${vals} on conflict (loja_id,id_mf) do update set ${vc.slice(2).map(x => x + "=excluded." + x).join(",")}`, P);
    const its = venda.itens || [];
    const pids = its.map(i => +i.produtoId).filter(Boolean);
    const nm = {}, cu = {}; if (pids.length) (await k.query("select id_mf, coalesce(nullif(descricao,''), modelo) nome, custo::float8 custo from public.produtos where loja_id=$1 and id_mf = any($2::bigint[])", [loja, pids])).rows.forEach(r => { nm[r.id_mf] = r.nome; cu[r.id_mf] = r.custo; });
    await k.query("delete from public.venda_itens where loja_id=$1 and venda_id_mf=$2", [loja, +id]);
    // 14/12 (Paulo): custo e pagamento JÁ na gravação imediata (antes ficava "Custo R$ 0" e "sem forma de pagamento" até o sync completo)
    const ic = ["loja_id", "venda_id_mf", "produto_id_mf", "produto", "quantidade", "valor_unitario", "valor_cliente", "desconto", "valor_total", "custo"];
    for (const i of its) {
      const ir = [loja, +id, num(i.produtoId), txt(nm[+i.produtoId] || i.produtoNome), num(i.quantidade) || 1, num(i.valorUnitario), num(i.valorCliente), num(i.desconto), num(i.valorTotal), cu[+i.produtoId] != null ? Math.round(cu[+i.produtoId] * (num(i.quantidade) || 1) * 100) / 100 : null];
      const Q = []; const vv = "(" + ir.map(v => { Q.push(v); return "$" + Q.length; }).join(",") + ")";
      await k.query(`insert into public.venda_itens (${ic.join(",")}) values ${vv}`, Q);
    }
    const pg = venda.pagamentos || [];
    if (pg.length) {
      await k.query("delete from public.venda_pagamentos where venda_id_mf=$1", [+id]);
      let o = 0; for (const p of pg) await k.query("insert into public.venda_pagamentos (venda_id_mf, ordem, forma_id, forma, valor, parcela, detalhes) values ($1,$2,$3,$4,$5,$6,$7)", [+id, ++o, num(p.formaPagamentoId), txt((info.formaNome && info.formaNome(p.formaPagamentoId)) || null), num(p.valor), txt(p.parcela), txt(p.detalhes)]);
    }
    return { ok: true };
  });
}
module.exports = { mfSync, espelhaEstoque, espelhaClientes, espelhaOs, clienteLocalUm, vendaLocalUma };

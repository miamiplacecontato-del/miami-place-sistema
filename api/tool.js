// Ponte para as ferramentas do Mercado Fone e do DataCrazy (servidores MCP no n8n).
// As URLs e chaves ficam só aqui, em variáveis de ambiente; o app nunca vê.
// POST {calls:[{server, tool, args}]} → {results:[{ok, payload} | {ok:false, error}]}
const { send, readBody, requireAuth, store } = require("./_lib");

const SERVERS = {
  MERCADO_FONE: { env: "MCP_MERCADO_FONE", tools: ["Consultar_Venda_Detalhe", "Consultar_Estoque", "Consultar_FluxoCaixa", "Consultar_Vendas", "Miami_Historico"] },
  // cadastro de clientes (CEP, endereço): só o servidor usa, para o pedido de nota (api/nota.js); o app não chama direto
  CONTROLE_TOTAL: { env: "MCP_CONTROLE_TOTAL", tools: [] },
  // servidor do n8n com as ferramentas de ESTOQUE (Ajustar_Quantidade etc.): só o servidor usa, para editar produto pelo app
  ESTOQUE: { env: "MCP_ESTOQUE", tools: [] },
  DATACRAZY: { env: "MCP_DATACRAZY", tools: [
    // leitura
    "DATACRAZY_business_list_by_stage", "DATACRAZY_pipeline_list", "DATACRAZY_pipeline_stage_list", "DATACRAZY_lead_get", "DATACRAZY_lead_list",
    "DATACRAZY_lead_list_businesses", "DATACRAZY_conversation_list", "DATACRAZY_conversation_get_by_lead", "DATACRAZY_conversation_messages_list",
    "DATACRAZY_attendant_list", "DATACRAZY_loss_reason_list",
    // ações feitas pelo Paulo na ficha do cliente
    "DATACRAZY_business_move_stage", "DATACRAZY_business_won", "DATACRAZY_business_lose", "DATACRAZY_business_update_attendant",
    "DATACRAZY_business_update_total", "DATACRAZY_business_create", "DATACRAZY_lead_create", "DATACRAZY_lead_update_notes",
    "DATACRAZY_lead_update_attendant", "DATACRAZY_conversation_send_message", "DATACRAZY_conversation_find_or_create_by_phone", "DATACRAZY_pipeline_create"] }
};

function cfg(server) {
  const s = SERVERS[server];
  const url = s && process.env[s.env + "_URL"];
  if (!url) return null;
  // O n8n antigo mostra a URL terminando em /sse; o transporte HTTP usa a mesma sem o /sse.
  return { url: url.trim().replace(/\/sse\/?$/, ""), token: (process.env[s.env + "_TOKEN"] || "").trim() };
}

// Consultar_Vendas devolve as últimas vendas inteiras, com CPF, e-mail e endereço do cliente.
// O app só precisa das pré-vendas (vendas salvas e não finalizadas), então o servidor filtra e corta os dados pessoais.
const FILTROS = {
  Consultar_Vendas(payload) {
    let p = payload;
    if (typeof p === "string") { const i = p.search(/[[{]/); p = JSON.parse(p.slice(i)); }
    if (Array.isArray(p)) p = p[0];
    const itens = ((p && p.data && p.data.itens) || []).filter(v => !["concluido", "cancelada"].includes(v.status));
    return { data: { totalItens: itens.length, itens: itens.map(v => ({
      id: v.id, dataVenda: v.dataVenda, status: v.status, totalVenda: v.totalVenda, clienteNome: v.clienteNome,
      telefone: (v.cliente && v.cliente.telefone) || null, vendedorNome: v.vendedorNome, tipoVendaDescricao: v.tipoVendaDescricao,
      itens: (v.itens || []).map(i => ({ produtoNome: i.produtoNome, quantidade: i.quantidade, valorTotal: i.valorTotal }))
    })) } };
  }
};

// ---- app do vendedor ----
const normNome = x => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
async function vendedorApp(req) {
  const lib = require("./_lib"), se = lib.leSessao(req);
  if (!se || se.papel !== "user") return null;
  const u = await lib.leUsuario(se.uid).catch(() => null);
  return u && (u.tipo === "app" || u.tipo === "crm") ? normNome(u.nome) : null; // crm: calculadora vê o estoque sem custo (12/12)
}
function filtraVendedor(tool, payload, nome) {
  let p = payload;
  if (typeof p === "string") { const i = p.search(/[[{]/); try { p = JSON.parse(p.slice(i)); } catch (_) { return { data: { itens: [] } }; } }
  if (Array.isArray(p)) p = p[0];
  if (p && p.type === "text" && p.text) { try { p = JSON.parse(p.text); } catch (_) {} }
  const it = (p && p.data && p.data.itens) || (p && p.itens) || [];
  if (tool === "Miami_Historico") { // histórico (vendas antigas + pagamentos): só as vendas dele e os pagamentos delas
    const meu = it.filter(x => normNome(x.vendedorNome) === nome), ids = new Set(meu.map(x => String(x.vendaId)));
    return { itens: meu, pag: (Array.isArray(p && p.pag) ? p.pag : []).filter(x => ids.has(String(x.vid))) };
  }
  let out;
  if (tool === "Consultar_Venda_Detalhe") out = it.filter(x => normNome(x.vendedorNome) === nome);
  else out = it.map(x => { const y = { ...x }; delete y.valorCusto; delete y.lucro; delete y.custoMedio; return y; });
  return { data: { totalItens: out.length, itens: out } };
}

class McpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// Lê uma resposta JSON-RPC que pode vir como JSON puro ou como eventos SSE.
async function readRpc(r, id) {
  const ct = r.headers.get("content-type") || "";
  const txt = await r.text();
  if (!r.ok) throw new McpError(r.status === 401 || r.status === 403 ? "needs_reauth" : "server_unavailable", `HTTP ${r.status}: ${txt.slice(0, 200)}`);
  if (id == null) return null;
  const msgs = [];
  if (ct.includes("text/event-stream")) {
    for (const block of txt.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n");
      if (data) { try { msgs.push(JSON.parse(data)); } catch (_) {} }
    }
  } else if (txt) {
    const j = JSON.parse(txt);
    msgs.push(...(Array.isArray(j) ? j : [j]));
  }
  const m = msgs.find(x => x && x.id === id);
  if (!m) throw new McpError("server_unavailable", "Resposta vazia do servidor");
  if (m.error) throw new McpError("tool_error", m.error.message || JSON.stringify(m.error));
  return m.result;
}

// 21/12/2026: Mercado Fone DIRETO pela API (sem n8n) — mapa tirado do fluxo "CONTROLE MERCADO FONE" do n8n.
// No Render o n8n travava e estourava a memória (Ran out of memory 512MB → 502 ao abrir/salvar venda).
// Cada ferramenta abaixo vai direto em app.mercadophone.tech; as que não estão no mapa continuam pelo n8n.
const MF_URL = "https://app.mercadophone.tech/api.php?class=";
const mfJson = (x, re) => { if (x && typeof x === "object") return x; let t = String(x == null ? "" : x); if (re) t = t.replace(re, ""); return JSON.parse(t); };
const MF_DIRETO = {
  "Consultar_Venda_Completa": a => ["VendaApiController", "get", { id: String(a.vendaId != null ? a.vendaId : a.id) }],
  "Consultar_Vendas_Todas": a => ["VendaApiController", "index", { page: +a.page || 1, limit: +a.limit || 100, dataInicio: a.dataInicio || "", dataFim: a.dataFim || "" }],
  "Consultar_Caixa_Todos": a => ["FluxoCaixaApiController", "index", { page: +a.page || 1, limit: +a.limit || 100 }],
  "Consultar_Cliente": a => ["ClienteApiController", "index", { page: 1, limit: 20, filters: { id: a.clienteId != null ? String(a.clienteId) : "", nome: a.nome || "" } }],
  "Consultar_clientes_Todos": a => ["ClienteApiController", "index", { page: +a.page || 1, limit: +a.limit || 100 }],
  "Consultar_Ordem_de_Servico": () => ["OrdemServicoApiController", "index", { page: 1, limit: 100 }],
  "Editar_Venda_": a => ["VendaApiController", "store", mfJson(a.vendaTexto, /^\s*JSON:/)],
  "CRIAR_VENDA": a => ["VendaApiController", "store", mfJson(a.vendaTexto, /^\s*JSON:/)],
  "Editar_Cliente": a => ["ClienteApiController", "store", mfJson(a.clienteTexto, /^\s*JSON:/)],
  "MERCADO_FONE_-_Criar_Cliente": a => ["ClienteApiController", "store", { nome: a.nome, telefone: a.telefone, cpfCnpj: a.cpfCnpj, email: a.email, dataNascimento: a.dataNascimento, observacao: a.observacao }],
  "MERCADO_FONE_-_Ajustar_Quantidade": a => ["EstoqueApiController", "store", mfJson(a.produtoJson)],
  "MERCADO_FONE_-_Cadastrar_iPhone": a => ["EstoqueApiController", "store", mfJson(a.produtoJson)],
  "MERCADO_FONE_-_Remover_Aparelho": a => ["EstoqueApiController", "store", { produtoId: a.produtoId, imei: a.imei, observacao: a.observacao }],
  "MERCADO_FONE_-_Criar_Modelo": a => ["AparelhoApiController", "store", { id: null, descricao: a.descricao, quantidadeMinima: null }],
  "MERCADO_FONE_-_Editar_Modelo": a => ["AparelhoApiController", "store", { id: a.id, descricao: a.descricao, tipo_produto_id: a.tipoProdutoId, tipoProdutoId: a.tipoProdutoId }],
  "MERCADO_FONE_-_Excluir_Modelo": a => ["AparelhoApiController", "delete&id=" + encodeURIComponent(a.id), null, "DELETE"],
  "MERCADO_FONE_-_Salvar_Ordem_de_Servico": a => ["OrdemServicoApiController", "store", mfJson(a.osJson)],
  "CRIAR_ORDEM_DE_SERVI_O": a => ["OrdemServicoApiController", "store", mfJson(a.osJson)],
  "Tipo_de_venda": a => ["TipoVendaApiController", "store", { id: a.id || "", descricao: a.descricao }]
};
async function mfDireto(tool, args) {
  const tk = (process.env.MERCADO_FONE_API_TOKEN || "").trim(), m = MF_DIRETO[tool]; if (!tk || !m || process.env.MF_SO_N8N === "1") return null;
  const [cls, met, body, verbo] = m(args || {}), ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), 60000);
  let r; try { r = await fetch(MF_URL + cls + "&method=" + met, { method: verbo || "POST", headers: { Authorization: tk, "Content-Type": "application/json", Accept: "application/json" }, body: body == null ? undefined : JSON.stringify(body), signal: ctrl.signal }); }
  catch (e) { throw new McpError("server_unavailable", e.name === "AbortError" ? "O Mercado Fone demorou demais para responder" : e.message); } finally { clearTimeout(to); }
  const txt = await r.text(); if (!r.ok) throw new McpError("tool_error", ("Mercado Fone " + r.status + ": " + txt).slice(0, 300));
  return txt;
}
async function session(c) {
  // a conversa com o n8n só abre se precisar (ferramenta fora do mapa direto)
  let aberta = null; const s0 = { async call(tool, args) { const d = await mfDireto(tool, args); if (d != null) return d; if (!c) throw new McpError("server_not_connected", "Servidor n8n não ligado"); aberta = aberta || session0(c); return (await aberta).call(tool, args); }, async list() { if (!c) return []; aberta = aberta || session0(c); return (await aberta).list(); } };
  return s0;
}
async function session0(c) {
  let sid = null, n = 0;
  const post = async (body, expectId) => {
    const h = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
    if (c.token) h.Authorization = "Bearer " + c.token;
    if (sid) h["Mcp-Session-Id"] = sid;
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 50000);
    let r;
    try { r = await fetch(c.url, { method: "POST", headers: h, body: JSON.stringify(body), signal: ctrl.signal }); }
    catch (e) { throw new McpError("server_unavailable", e.name === "AbortError" ? "Demorou demais para responder" : e.message); }
    finally { clearTimeout(t); }
    sid = r.headers.get("mcp-session-id") || sid;
    return readRpc(r, expectId);
  };
  const id0 = ++n;
  await post({ jsonrpc: "2.0", id: id0, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "gerencia-app", version: "1.0" } } }, id0);
  await post({ jsonrpc: "2.0", method: "notifications/initialized" }, null).catch(() => {});
  return {
    async call(tool, args) {
      const id = ++n;
      const r = await post({ jsonrpc: "2.0", id, method: "tools/call", params: { name: tool, arguments: args || {} } }, id);
      const text = (r.content || []).filter(x => x.type === "text").map(x => x.text).join("\n");
      if (r.isError) throw new McpError("tool_error", text.slice(0, 300) || "A ferramenta devolveu erro");
      return r.structuredContent && !text ? r.structuredContent : text;
    },
    async list() { const id = ++n; const r = await post({ jsonrpc: "2.0", id, method: "tools/list", params: {} }, id); return r.tools || []; }
  };
}

// Editar um produto do estoque pelo app: quantidade, custo, preço à vista e situação (disponível para venda / laboratório).
// Busca o cadastro atual no Mercado Fone, muda só esses campos e grava com a ferramenta de ajuste (que recebe o cadastro completo).
const comFlag = p => (p.flagTipoFornecedor == null ? { ...p, flagTipoFornecedor: p.tipoFornecedorDescricao === "Fornecedor" ? 1 : 2 } : p);
const SITUACAO = { 1: "Disponível para venda", 2: "Laboratório" };
const parseMcp = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); p = i < 0 ? {} : JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text" && typeof p.text === "string") return parseMcp(p.text); return p || {}; };
async function estoqueEditar(res, b) {
  try {
    const id = +b.id, m = b.mud || {};
    if (!id) throw new McpError("dados", "Faltou o produto");
    const mf = cfg("MERCADO_FONE"), ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL");
    if (!ct) throw new McpError("server_not_connected", "Falta ligar no servidor o n8n de estoque (MCP_ESTOQUE_URL): peça ao Claude");
    if (!mf) throw new McpError("server_not_connected", "Mercado Fone não configurado no servidor");
    const provisorio = id < 0; let mfFora = provisorio, p;
    if (!provisorio) { try { p = parseMcp(await (await session(mf)).call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 2000 }) })); } catch (e) { if (b._daFila || !process.env.SUPABASE_DB_URL || process.env.MOCK_MCP) throw e; mfFora = true; } }
    if (mfFora) p = { data: { itens: await estoqueMiami(null) } };
    let atual = ((p.data && p.data.itens) || p.itens || []).find(x => +x.id === id && !x.excluido), vendido = false;
    // já vendido (quantidade 0 não aparece na consulta): usa o cadastro guardado no banco, com a quantidade 0
    if (!atual) { atual = await require("./_sitevenda").produtoLe(id).catch(() => null); vendido = !!atual; if (atual && !(+atual.quantidade > 0)) atual.quantidade = 0; }
    if (!atual) throw new McpError("nao_achado", "Produto não encontrado no estoque");
    const novo = { ...atual }, antes = {};
    const num = (v, min, max) => { const n = +String(v).replace(",", "."); if (!isFinite(n) || n < min || n > max) throw new McpError("valor", "Valor inválido"); return Math.round(n * 100) / 100; };
    if (m.quantidade !== undefined) { antes.quantidade = atual.quantidade; novo.quantidade = Math.round(num(m.quantidade, 0, 100000)); }
    // somar/tirar parte da quantidade de agora no Mercado Fone (se vendeu algo enquanto a tela estava aberta, a conta continua certa)
    if (m.somar !== undefined) { antes.quantidade = atual.quantidade; novo.quantidade = Math.max(0, (+atual.quantidade || 0) + Math.round(num(m.somar, -100000, 100000))); }
    if (m.valorCusto !== undefined) { antes.valorCusto = atual.valorCusto; novo.valorCusto = num(m.valorCusto, 0, 100000); }
    if (m.valorVenda !== undefined) { antes.valorVenda = atual.valorVenda; novo.valorVenda = num(m.valorVenda, 0, 100000); }
    if (m.situacao !== undefined) { if (!SITUACAO[m.situacao]) throw new McpError("valor", "Situação inválida"); antes.situacao = atual.produtoDisponibilidadeId; novo.produtoDisponibilidadeId = +m.situacao; novo.disponibilidade = SITUACAO[m.situacao]; }
    // ---- demais campos da tela completa de edição
    const muda = (k, v) => { antes[k] = atual[k]; novo[k] = v; };
    if (m.ram !== undefined) m.ram = String(m.ram).replace(/\D/g, "");
    for (const k of ["sku", "codEan", "ram", "obs"]) if (m[k] !== undefined) muda(k, String(m[k]).trim() || null);
    if (m.serialNumber !== undefined) { const sn = String(m.serialNumber).toUpperCase().replace(/[^A-Z0-9]/g, ""); if (sn && !/^[A-Z0-9]{8,14}$/.test(sn)) throw new McpError("valor", "Serial inválido"); muda("serialNumber", sn || null); }
    const todos = (p.data && p.data.itens) || p.itens || [];
    for (const k of ["imei", "imei2"]) if (m[k] !== undefined) {
      const i = String(m[k]).replace(/\D/g, "");
      if (i && (i.length !== 15 || !luhn(i))) throw new McpError("valor", (k === "imei" ? "IMEI" : "IMEI 2") + " inválido: confira os 15 números");
      const dup = i && todos.find(x => x.id !== id && !x.excluido && [x.imei, x.imei2].includes(i));
      if (dup) throw new McpError("valor", "Esse IMEI já está em outro produto do estoque: " + (dup.descricao || dup.id));
      muda(k, i || null);
    }
    const opc = (k, max) => { if (m[k] !== undefined) muda(k, m[k] === null || m[k] === "" ? null : num(m[k], 0, max)); };
    opc("valorVenda2", 100000); opc("valorVenda3", 100000); opc("quantidadeMinima", 100000); opc("saudeBateria", 100);
    if (m.dataEntrada !== undefined) { if (!/^\d{4}-\d{2}-\d{2}$/.test(m.dataEntrada)) throw new McpError("valor", "Data de entrada inválida"); muda("dataEntrada", m.dataEntrada); }
    if (m.gbId !== undefined) { muda("gbId", +m.gbId || null); novo.gbDescricao = String(m.gbNome || ""); }
    if (m.corId !== undefined) { muda("corId", +m.corId || null); novo.corDescricao = String(m.corNome || ""); }
    if (m.estadoProdutoId !== undefined) { const e = +m.estadoProdutoId; if (![24286, 24287].includes(e)) throw new McpError("valor", "Estado inválido"); muda("estadoProdutoId", e); novo.estadoProdutoDescricao = e === 24287 ? "SEMINOVO" : "NOVO"; }
    if (m.modeloNome !== undefined || m.tipo !== undefined) {
      if (atual.imei) throw new McpError("valor", "Aparelho com IMEI não muda de modelo por aqui");
      const db = store(); let cat = JSON.parse((db && await db.hget("est:catalogo2", "v").catch(() => null)) || "null"); if (!cat) cat = await montaCatalogo();
      if (m.tipo !== undefined) {
        const ref = (cat.modelos || []).find(x => !x.aparelho && nomeNorm(x.tipo) === nomeNorm(m.tipo) && x.tipoId); if (!ref) throw new McpError("valor", "Esse tipo não existe");
        muda("tipoProdutoId", ref.tipoId); novo.tipoProdutoDescricao = ref.tipo; for (const k of ["categoriaId", "subCategoriaId"]) if (ref[k]) novo[k] = ref[k];
      }
      if (m.modeloNome !== undefined) {
        const nome = nomeNorm(m.modeloNome); if (nome.length < 3) throw new McpError("valor", "Coloque o nome do modelo");
        let mo = (cat.modelos || []).find(x => nomeNorm(x.nome) === nome);
        if (mo && mo.aparelho) throw new McpError("valor", "Esse nome é de um aparelho");
        if (!mo) {
          const r = await (await session(ct)).call("MERCADO_FONE_-_Criar_Modelo", { descricao: nome }), tx = typeof r === "string" ? r : JSON.stringify(r), nid = (tx.match(/"?id"?\\?"?\s*:\s*"?(\d+)/) || [])[1];
          if (!nid) throw new McpError("mercado_fone", "O Mercado Fone não confirmou o modelo novo: " + tx.slice(0, 200));
          mo = { id: +nid, nome, tipo: novo.tipoProdutoDescricao, tipoId: +novo.tipoProdutoId, categoriaId: novo.categoriaId, subCategoriaId: novo.subCategoriaId, marcaId: novo.marcaId, aparelho: false };
          cat.modelos.push(mo); if (db) await db.hset("est:catalogo2", "v", JSON.stringify(cat)).catch(() => {});
        }
        muda("aparelhoId", mo.id); novo.aparelhoDescricao = nome; novo.descricao = id + " - " + nome;
      }
    }
    if (!Object.keys(antes).length) throw new McpError("dados", "Nada para mudar");
    const depois = () => Object.fromEntries(Object.keys(antes).map(k => [k, k === "situacao" ? novo.produtoDisponibilidadeId : novo[k]]));
    const naFila = async () => { await editaNaFila(id, novo, m, provisorio); return send(res, 200, { ok: true, pendente: true, aviso: AVISO_FILA_EDIT, antes, depois: depois(), produto: novo, naoSalvou: [] }); };
    if (mfFora) return naFila();
    let r; try { r = await (await session(ct)).call("MERCADO_FONE_-_Ajustar_Quantidade", { produtoJson: JSON.stringify(comFlag(novo)) }); }
    catch (e) { if (b._daFila || !process.env.SUPABASE_DB_URL || process.env.MOCK_MCP) throw e; return naFila(); }
    const txt = typeof r === "string" ? r : JSON.stringify(r);
    if (/erro|error|falh/i.test(txt) && !/"success"\s*:\s*true/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não aceitou: " + txt.slice(0, 200));
    // edição completa: relê no Mercado Fone e diz o que não ficou gravado (produto com quantidade 0 some da consulta)
    let produto = novo, naoSalvou = [];
    if (vendido) await require("./_sitevenda").produtoGrava(novo).catch(() => {});
    if (!vendido && Object.keys(antes).some(k => !["quantidade", "valorCusto", "valorVenda", "situacao"].includes(k))) {
      const q = parseMcp(await (await session(mf)).call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 2000 }) }));
      const dep = ((q.data && q.data.itens) || q.itens || []).find(x => x.id === id && !x.excluido);
      if (dep) { produto = dep; const norma = (k, v) => v == null || v === "" ? "" : k === "dataEntrada" ? String(v).slice(0, 10) : isFinite(+v) ? String(+v) : String(v).trim().toUpperCase();
        naoSalvou = Object.keys(antes).filter(k => k !== "situacao" && norma(k, dep[k]) !== norma(k, novo[k])); }
    }
    send(res, 200, { ok: true, antes, depois: Object.fromEntries(Object.keys(antes).map(k => [k, k === "situacao" ? novo.produtoDisponibilidadeId : novo[k]])), produto, naoSalvou });
  } catch (e) {
    send(res, e.code === "valor" || e.code === "dados" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } });
  }
}

// Apagar acessórios: grava quantidade 0 (o produto some do estoque e as vendas ficam). Aparelho com IMEI nunca entra aqui.
const estLista = async () => { const p = parseMcp(await (await session(cfg("MERCADO_FONE"))).call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })); return (p.data && p.data.itens) || p.itens || []; };
async function emLotes(L, fn) { let i = 0; const w = async () => { while (i < L.length) await fn(L[i++]); }; await Promise.all([w(), w(), w()]); }
const ajusta = async (ct, prod) => { const r = await (await session(ct)).call("MERCADO_FONE_-_Ajustar_Quantidade", { produtoJson: JSON.stringify(comFlag(prod)) }), txt = typeof r === "string" ? r : JSON.stringify(r); if (/erro|error|falh/i.test(txt) && !/"success"\s*:\s*true/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não aceitou: " + txt.slice(0, 160)); };
async function estExcluir(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const ids = [...new Set((b.ids || []).map(Number).filter(Boolean))]; if (!ids.length) throw new McpError("valor", "Faltou o produto"); if (ids.length > 150) throw new McpError("valor", "No máximo 150 produtos de uma vez");
    const est = await estLista(), feitos = [], antes = [], erros = [];
    await emLotes(ids, async id => {
      const x = est.find(z => z.id === id && !z.excluido);
      if (!x) return erros.push({ id, motivo: "Produto " + id + " não está mais no estoque" });
      if (x.imei || String(x.tipoProdutoDescricao).toUpperCase() === "IPHONE") return erros.push({ id, motivo: (x.aparelhoDescricao || id) + ": aparelho com IMEI não é apagado por aqui" });
      try { await ajusta(ct, { ...x, quantidade: 0 }); feitos.push(id); antes.push(x); } catch (e) { erros.push({ id, motivo: (x.aparelhoDescricao || id) + ": " + String(e.message).slice(0, 120) }); }
    });
    // confere de verdade: quem continua no estoque com quantidade não foi apagado
    const dep = await estLista(), ficou = feitos.filter(id => dep.some(z => z.id === id && !z.excluido && +z.quantidade > 0));
    ficou.forEach(id => { const x = antes.find(a => a.id === id); erros.push({ id, motivo: (x.aparelhoDescricao || id) + ": continua no estoque" }); });
    send(res, 200, { ok: true, feitos: feitos.filter(id => !ficou.includes(id)), antes: antes.filter(a => !ficou.includes(a.id)), erros });
  } catch (e) { mcpErroGeral(res, e); }
}
// Remover aparelho: quantidade zero. Some do estoque, mas o produto e o histórico de vendas continuam; dá para voltar.
async function estRemoverAparelho(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const id = +b.id; if (!id) throw new McpError("valor", "Faltou o produto");
    const motivo = String(b.motivo || "").trim().slice(0, 200); if (motivo.length < 3) throw new McpError("valor", "Diga o motivo da remoção");
    const x = (await estLista()).find(z => +z.id === id && !z.excluido); if (!x) throw new McpError("nao_achado", "Produto " + id + " não está no estoque");
    if (!x.imei && !x.serialNumber && String(x.tipoProdutoDescricao).toUpperCase() !== "IPHONE") throw new McpError("valor", "Este produto não é aparelho");
    await ajusta(ct, { ...x, quantidade: 0 });
    send(res, 200, { ok: true, id, aparelho: [x.aparelhoDescricao, x.gbDescricao, x.corDescricao].filter(Boolean).join(" "), serial: x.serialNumber || null, imei: x.imei || null, motivo });
  } catch (e) { mcpErro(res, e); }
}
// Desfaz a remoção: usa a ficha guardada no banco, porque aparelho zerado não vem na consulta de estoque
async function estVoltarAparelho(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const id = +b.id; if (!id) throw new McpError("valor", "Faltou o produto");
    const r = await require("./_miami").miami({ v: "produtoficha", id }); if (!r.dados) throw new McpError("nao_achado", "Não achei a ficha desse produto no banco");
    if (r.quantidade > 0) throw new McpError("valor", "Este aparelho já está no estoque");
    await ajusta(ct, { ...r.dados, excluido: false, quantidade: 1 });
    send(res, 200, { ok: true, id });
  } catch (e) { mcpErro(res, e); }
}
async function estRestaurar(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const L = (b.produtos || []).filter(p => p && +p.id && !p.imei && +p.quantidade >= 0).slice(0, 150); if (!L.length) throw new McpError("valor", "Nada para desfazer");
    const certos = [], erros = [];
    await emLotes(L, async p => { try { await ajusta(ct, p); certos.push(p); } catch (e) { erros.push({ id: p.id, motivo: String(e.message).slice(0, 120) }); } });
    send(res, 200, { ok: true, feitos: certos.length, produtos: certos, erros });
  } catch (e) { mcpErroGeral(res, e); }
}
const mcpErroGeral = (res, e) => send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } });

/* ---------- cadastrar pelo app: aparelho (leitor/foto da caixa → IMEI, serial, modelo) ou acessório (soma quantidade) ---------- */
const lista = p => (p && p.data && p.data.itens) || (p && p.itens) || [];
const APARELHO = /^(IPHONE|CELULAR|IPAD|APPLE WATCH|MACBOOK|NOTEBOOK|SMARTWATCH)/i;
// todos os modelos do Mercado Fone (estoque inteiro + vendas dos últimos 6 meses, em períodos de 15 dias porque cada consulta traz no máximo 100 itens),
// com o tipo de cada um, as cores/memórias e o último preço. Guardado 3 dias (são ~13 execuções do n8n para montar).
// 20/12/2026 (Paulo: "por que não aparece a cor do Mac?"): a lista de cores só tinha as cores já usadas em estoque/vendas recentes
// (faltava STARLIGHT, ESTELAR…). Agora junta TODAS as cores do Mercado Fone (API direta, se tiver a chave) e as cores gravadas nos produtos do banco.
let _coresMf = null;
async function coresTodas() {
  if (_coresMf && Date.now() - _coresMf.em < 6 * 36e5) return _coresMf.L;
  const L = {};
  const tk = process.env.MERCADO_FONE_API_TOKEN;
  if (tk) { try { for (let p = 1; p <= 10; p++) { const r = await fetch("https://app.mercadophone.tech/api.php?class=CorApiController&method=index", { method: "POST", signal: AbortSignal.timeout(15000), headers: { Authorization: tk, "Content-Type": "application/json" }, body: JSON.stringify({ page: p, limit: 50 }) });
    const j = await r.json().catch(() => ({})), it = (j.data && j.data.itens) || []; it.forEach(c => { if (c.id && c.descricao) L[c.id] = String(c.descricao).trim(); }); if (it.length < 50) break; } } catch (_) {} }
  try { const k = await require("./_mensagens").conecta(); try { (await k.query("select distinct (dados->>'corId')::bigint id, dados->>'corDescricao' nome from public.produtos where coalesce(dados->>'corId','') ~ '^[0-9]+$' and coalesce(dados->>'corDescricao','') <> ''")).rows.forEach(r => { if (!L[r.id]) L[r.id] = String(r.nome).trim(); }); } finally { await k.end().catch(() => {}); } } catch (_) {}
  const out = Object.entries(L).map(([id, nome]) => ({ id: +id, nome }));
  if (out.length) _coresMf = { em: Date.now(), L: out };
  return out;
}
const juntaCores = async c => { const T = await coresTodas().catch(() => []), tem = new Set((c.cores || []).map(x => +x.id)); const cores = (c.cores || []).concat(T.filter(x => !tem.has(+x.id))).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt", { numeric: true })); return { ...c, cores }; };
async function estCatalogo(res, b) {
  try {
    const db = store(), raw = db && !b.fresco ? await db.hget("est:catalogo2", "v").catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
    if (c && Date.now() - c.em < 3 * 864e5) return send(res, 200, { ...(await juntaCores(c)), upc: db ? await db.hgetall("est:upc").catch(() => ({})) : {} });
    const out = await montaCatalogo();
    if (db) await db.hset("est:catalogo2", "v", JSON.stringify(out)).catch(() => {});
    send(res, 200, { ...(await juntaCores(out)), upc: db ? await db.hgetall("est:upc").catch(() => ({})) : {} });
  } catch (e) { send(res, 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
async function montaCatalogo() {
  const mf = await session(cfg("MERCADO_FONE")), dia = d => new Date(d).toISOString().slice(0, 10), agora = Date.now();
  const est = lista(parseMcp(await mf.call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })));
  let ven = [];
  for (let i = 0; i < 12; i += 3) ven = ven.concat(...await Promise.all([i, i + 1, i + 2].map(k => mf.call("Consultar_Venda_Detalhe", { dataVendaInicial: dia(agora - (k + 1) * 15 * 864e5 + 864e5), dataVendaFinal: dia(agora - k * 15 * 864e5) }).then(parseMcp).then(lista).catch(() => []))));
  const mod = {}, cor = {}, gb = {}, preco = {};
  const guarda = (x, deEstoque) => {
    if (!x.aparelhoId) return;
    const tipo = String(x.tipoProdutoDescricao || "OUTROS").toUpperCase(), m = mod[x.aparelhoId] || (mod[x.aparelhoId] = { id: +x.aparelhoId, nome: String(x.aparelhoDescricao || "").trim(), tipo });
    m.tipo = tipo; m.tipoId = +x.tipoProdutoId || m.tipoId || null; m.aparelho = m.aparelho || APARELHO.test(tipo) || !!(x.imei || x.imei1);
    for (const k of ["categoriaId", "subCategoriaId", "marcaId"]) if (x[k]) m[k] = x[k];
    if (x.corId) cor[x.corId] = x.corDescricao; if (x.gbId) gb[x.gbId] = x.gbDescricao;
    if (deEstoque && !m.aparelho) { m.estoqueId = x.id; m.qtd = +x.quantidade || 0; m.v1 = +x.valorVenda || 0; m.v2 = +x.valorVenda2 || 0; m.custo = +x.valorCusto || 0; }
    if (m.aparelho && x.gbId) preco[[x.aparelhoId, x.gbId, x.estadoProdutoId].join("|")] = deEstoque ? { v1: +x.valorVenda || 0, v2: +x.valorVenda2 || 0, custo: +x.valorCusto || 0, de: "estoque" } : { v1: +x.valorCliente || 0, custo: +x.valorCusto || 0, de: "venda" };
  };
  ven.sort((a, b) => String(a.dataVenda).localeCompare(String(b.dataVenda))).forEach(x => guarda(x, false));
  est.filter(x => !x.excluido).sort((a, b) => String(a.dataEntrada).localeCompare(String(b.dataEntrada))).forEach(x => guarda(x, true));
  const dbN = store(), novos = dbN ? await dbN.hgetall("est:modelosNovos").catch(() => null) : null; // modelos criados no Miami Phone (08/12/2026)
  for (const v of Object.values(novos || {})) { const m = typeof v === "string" ? JSON.parse(v) : v; if (m && m.id && !mod[m.id]) mod[m.id] = m; }
  const ord = o => Object.entries(o).map(([id, nome]) => ({ id: +id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }));
  const tam = n => parseInt(n) * (/TB/i.test(n) ? 1024 : 1);
  return { em: Date.now(), modelos: Object.values(mod).sort((a, b) => (b.aparelho - a.aparelho) || a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome, "pt", { numeric: true })),
    cores: ord(cor), gbs: ord(gb).sort((a, b) => tam(a.nome) - tam(b.nome)), precos: preco, vendasLidas: ven.length };
}
// campos extras do cadastro completo: só entra o que foi preenchido
function extrasCad(b, prod, novo) {
  const n = v => { const x = +String(v).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null; };
  for (const [k, c] of [["sku", "sku"], ["codEan", "codEan"], ["obs", "obs"]]) if (b[k]) prod[c] = String(b[k]).trim().slice(0, 500);
  if (b.ram) { const r = String(b.ram).replace(/\D/g, ""); if (r) prod.ram = r; }
  if (b.v3 !== "" && b.v3 != null && n(b.v3)) prod.valorVenda3 = n(b.v3);
  if (b.qtdMin !== "" && b.qtdMin != null && n(b.qtdMin) != null) prod.quantidadeMinima = Math.round(n(b.qtdMin));
  if (+b.fornecedorId) { prod.fornecedorId = +b.fornecedorId; prod.fornecedorNome = String(b.fornecedorNome || ""); }
  if (novo) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.dataEntrada || "")) prod.dataEntrada = b.dataEntrada;
    if (+b.situacao === 2) { prod.produtoDisponibilidadeId = 2; prod.disponibilidade = "Laboratório"; }
  }
  return prod;
}
const luhn = s => { let t = 0; for (let i = 0; i < s.length; i++) { let d = +s[s.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } t += d; } return t % 10 === 0; };
// ---------- Miami Phone primeiro: o cadastro entra no nosso banco e vai para o Mercado Fone (na hora ou pela fila) ----------
const AVISO_FILA_EDIT = "Salvo no Miami Phone. O Mercado Fone está fora do ar: a mudança vai para lá sozinha assim que ele voltar.";
// edição com o Mercado Fone fora: grava no Miami Phone e guarda a mudança para mandar depois (soma/tira é refeita sobre a quantidade de lá)
async function editaNaFila(id, novo, mud, provisorio) {
  return pgUm(async k => {
    await k.query(FILA_ESQ); await k.query("revoke all on public.mf_fila from anon, authenticated").catch(() => {});
    await produtoNoBanco(id, novo, k);
    if (provisorio) { const { id: _i, descricao: _d, excluido: _x, ...resto } = novo; await k.query("update public.mf_fila set payload=$2 where local_id=$1 and tipo='cadastro' and status='pendente'", [id, JSON.stringify(resto)]); return; }
    await k.query("insert into public.mf_fila (tipo, local_id, payload) values ('editar', $1, $2)", [id, JSON.stringify({ id, mud })]);
  });
}
const AVISO_FILA = "Cadastrado no Miami Phone. O Mercado Fone está fora do ar: o aparelho vai para lá sozinho assim que ele voltar.";
const FILA_ESQ = "create table if not exists public.mf_fila (id bigserial primary key, tipo text not null, local_id bigint, payload jsonb not null, status text not null default 'pendente', tentativas int not null default 0, erro text, id_mf bigint, criado_em timestamptz not null default now(), enviado_em timestamptz); alter table public.mf_fila enable row level security;";
async function pgUm(fn) { const { Client } = require("pg"), k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); try { return await fn(k); } finally { await k.end().catch(() => {}); } }
// estoque para conferir duplicidade: do banco (tem tudo do Mercado Fone + o que está na fila); sem banco, do Mercado Fone
async function estoqueMiami(mf) {
  if (process.env.SUPABASE_DB_URL && !process.env.MOCK_MCP) { const s = require("./_fonte").sessao(); try { return lista(await s.ler("Consultar_Estoque", {})); } finally { await s.fim(); } }
  return lista(parseMcp(await (await session(mf)).call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })));
}
const descDe = (id, p) => [id, p.aparelhoDescricao, p.corDescricao, p.gbDescricao].filter(Boolean).join(" - ") + (p.estadoProdutoDescricao ? " -  Estado: " + p.estadoProdutoDescricao : "") + (p.imei ? " -  IMEI: " + p.imei : "") + (p.serialNumber ? " -  SN: " + p.serialNumber : "");
// grava/atualiza o produto no estoque do Miami Phone (o app lê o estoque daqui)
async function produtoNoBanco(id, p, k0) {
  if (!process.env.SUPABASE_DB_URL || process.env.MOCK_MCP) return;
  const dados = { ...p, id, descricao: descDe(id, p), excluido: false }, v = x => (x == null || x === "" ? null : x);
  const sql = "insert into public.produtos (loja_id, id_mf, modelo_id_mf, modelo, descricao, tipo, memoria, cor, estado, imei, imei2, serial, bateria, quantidade, custo, venda, venda2, venda3, disponibilidade, observacao, entrada, dados) values (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) on conflict (loja_id, id_mf) do update set quantidade=excluded.quantidade, dados=excluded.dados, custo=excluded.custo, venda=excluded.venda, venda2=excluded.venda2";
  const P = [id, v(p.aparelhoId), v(p.aparelhoDescricao), dados.descricao, v(p.tipoProdutoDescricao), v(p.gbDescricao), v(p.corDescricao), v(p.estadoProdutoDescricao), v(p.imei), v(p.imei2), v(p.serialNumber), v(p.saudeBateria), +p.quantidade || 0, v(p.valorCusto), v(p.valorVenda), v(p.valorVenda2), v(p.valorVenda3), v(p.disponibilidade), v(p.obs), v(p.dataEntrada), JSON.stringify(dados)];
  return k0 ? k0.query(sql, P) : pgUm(k => k.query(sql, P));
}
// Mercado Fone fora: entra no Miami Phone com código provisório (negativo) e vai para a fila
async function filaCadastro(prod, salvaMf, erro) {
  return pgUm(async k => {
    await k.query(FILA_ESQ); await k.query("revoke all on public.mf_fila from anon, authenticated").catch(() => {});
    const local = -(Date.now() % 1e12);
    await produtoNoBanco(local, { ...prod, obs: ("NO AGUARDO DO MERCADO FONE" + (prod.obs ? " · " + prod.obs : "")).slice(0, 500) }, k);
    await k.query("insert into public.mf_fila (tipo, local_id, payload, erro) values ('cadastro', $1, $2, $3)", [local, JSON.stringify(prod), String(erro && erro.message || erro).slice(0, 300)]);
    return local;
  });
}
// envia o que está na fila (chamado junto com a sincronização das vendas e por op=mfFila)
async function filaMf() {
  if (!process.env.SUPABASE_DB_URL || process.env.MOCK_MCP) return { pulou: true };
  const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) return { pulou: "sem estoque" };
  return pgUm(async k => {
    await k.query(FILA_ESQ);
    const L = (await k.query("select id, tipo, local_id, payload from public.mf_fila where status='pendente' order by id limit 15")).rows, out = { enviados: 0, falhas: 0, pendentes: L.length };
    for (const f of L) {
      try {
        if (f.tipo === "editar") {
          const cap = { statusCode: 200, headers: {}, setHeader() {}, end(x) { this.corpo = x; } };
          await estoqueEditar(cap, { id: +f.payload.id, mud: f.payload.mud || {}, _daFila: true });
          let j = {}; try { j = JSON.parse(cap.corpo || "{}"); } catch (_) {}
          if (cap.statusCode !== 200 || j.error) throw new Error((j.error && j.error.message) || "não ajustou");
          await k.query("update public.mf_fila set status='enviado', enviado_em=now(), erro=null where id=$1", [f.id]); out.enviados++; continue;
        }
        const r = parseMcp(await (await session(ct)).call("MERCADO_FONE_-_Cadastrar_iPhone", { produtoJson: JSON.stringify(f.payload) })), id = r && r.data && +r.data.id;
        if (!id) throw new Error("O Mercado Fone não confirmou: " + JSON.stringify(r).slice(0, 160));
        await k.query("begin");
        try {
          await k.query("delete from public.produtos where loja_id=1 and id_mf=$1", [f.local_id]);
          await produtoNoBanco(id, f.payload, k);
          await k.query("update public.mf_fila set status='enviado', id_mf=$2, enviado_em=now(), erro=null where id=$1", [f.id, id]);
          await k.query("commit");
        } catch (x) { await k.query("rollback"); throw x; }
        out.enviados++;
      } catch (e) {
        out.falhas++; await k.query("update public.mf_fila set tentativas=tentativas+1, erro=$2 where id=$1", [f.id, String(e.message).slice(0, 300)]);
        if (/bloquead|manuten|422|indispon|timeout|ECONN/i.test(e.message)) break; // Mercado Fone ainda fora: tenta depois
      }
    }
    return out;
  });
}
async function estCadastrar(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"), mf = cfg("MERCADO_FONE");
    if (!ct || !mf) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const num = (v, nome) => { const n = +String(v).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); if (!isFinite(n) || n <= 0 || n > 100000) throw new McpError("valor", nome + " inválido"); return Math.round(n * 100) / 100; };
    const db = store();
    let cat = JSON.parse((db && await db.hget("est:catalogo2", "v").catch(() => null)) || "null");
    if (!cat) cat = await montaCatalogo();
    const m = b._modelo || (cat.modelos || []).find(x => x.id === +b.aparelhoId);
    if (!m) throw new McpError("valor", "Escolha o modelo");
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const est = await estoqueMiami(mf);
    const salvaMf = async prod => { const r = parseMcp(await (await session(ct)).call("MERCADO_FONE_-_Cadastrar_iPhone", { produtoJson: JSON.stringify(prod) })); const id = r && r.data && r.data.id; if (!id) throw new McpError("mercado_fone", "O Mercado Fone não confirmou: " + JSON.stringify(r).slice(0, 200)); return +id; };
    let pendente = false;
    const salva = async prod => { try { const id = await salvaMf(prod); await produtoNoBanco(id, prod).catch(() => {}); return id; } catch (e) { if (e.code === "valor" || e.code === "duplicado" || !process.env.SUPABASE_DB_URL || process.env.MOCK_MCP) throw e; pendente = true; return await filaCadastro(prod, salvaMf, e); } };
    // ---- acessório (capa, película, cabo…): soma na quantidade do que já existe; se nunca existiu, cria com a quantidade que chegou
    if (!m.aparelho) {
      const qtd = Math.round(num(b.qtd, "Quantidade")), custo = b.custo ? num(b.custo, "Custo") : null, v1 = b.v1 ? num(b.v1, "Venda 1") : null, v2 = b.v2 ? num(b.v2, "Venda 2") : null;
      // cor/GB escolhidos (07/11): soma só no produto do mesmo modelo + cor + GB; sem cor/GB = como antes (qualquer um do modelo)
      const cor = +b.corId || 0, gb = +b.gbId || 0;
      const atual = est.find(x => !x.excluido && +x.aparelhoId === m.id && !x.imei && (!cor || +x.corId === cor) && (!gb || +x.gbId === gb));
      if (atual) {
        const novo = { ...atual, quantidade: (+atual.quantidade || 0) + qtd };
        if (custo) novo.valorCusto = custo; if (v1) novo.valorVenda = v1; if (v2) novo.valorVenda2 = v2; extrasCad(b, novo, false);
        const r = await (await session(ct)).call("MERCADO_FONE_-_Ajustar_Quantidade", { produtoJson: JSON.stringify(comFlag(novo)) }), txt = typeof r === "string" ? r : JSON.stringify(r);
        if (/erro|error|falh/i.test(txt) && !/"success"\s*:\s*true/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não aceitou: " + txt.slice(0, 200));
        return send(res, 200, { ok: true, id: atual.id, somou: qtd, quantidade: novo.quantidade, produto: novo });
      }
      if (!custo || !v1) throw new McpError("valor", "É a 1ª vez desse produto no estoque: coloque custo e venda");
      const prod = { aparelhoId: m.id, aparelhoDescricao: m.nome, tipoProdutoId: m.tipoId, tipoProdutoDescricao: m.tipo, categoriaId: m.categoriaId || null, subCategoriaId: m.subCategoriaId || null, marcaId: m.marcaId || null,
        valorCusto: custo, valorVenda: v1, quantidade: qtd, produtoDisponibilidadeId: 1, disponibilidade: "Disponível para venda", dataEntrada: hoje, snAcessorio: 1, snPeca: 0, snServico: 0, flagTipoFornecedor: 1 };
      if (v2) prod.valorVenda2 = v2; if (b.peca) { prod.snAcessorio = 0; prod.snPeca = 1; } extrasCad(b, prod, true);
      if (cor) { prod.corId = cor; prod.corDescricao = String(b.corNome || "").slice(0, 60); }
      if (gb) { prod.gbId = gb; prod.gbDescricao = String(b.gbNome || "").slice(0, 20); }
      const id = await salva(prod);
      return send(res, 200, { ok: true, id, criou: true, pendente, aviso: pendente ? AVISO_FILA : "", quantidade: qtd, produto: { ...prod, id, descricao: id + " - " + m.nome + (prod.corDescricao ? " - " + prod.corDescricao : "") + (prod.gbDescricao ? " - " + prod.gbDescricao : ""), excluido: false } });
    }
    // ---- aparelho (iPhone, iPad, Apple Watch…): 1 unidade por IMEI/serial
    const imei = String(b.imei || "").replace(/\D/g, ""), imei2 = String(b.imei2 || "").replace(/\D/g, ""), sn = String(b.serial || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const iph = /IPHONE|CELULAR/i.test(m.tipo);
    if (imei && (imei.length !== 15 || !luhn(imei))) throw new McpError("valor", "IMEI inválido: confira os 15 números");
    const enc = !!b.encomenda; // encomenda do cliente (pré-venda): aparelho ainda não chegou, IMEI/serial entram depois em Editar
    if (!enc && iph && !imei) throw new McpError("valor", "Coloque o IMEI (15 números)");
    if (!enc && !imei && !sn) throw new McpError("valor", "Coloque o IMEI ou o serial");
    if (imei2 && (imei2.length !== 15 || !luhn(imei2))) throw new McpError("valor", "IMEI 2 inválido");
    if (sn && !/^[A-Z0-9]{8,14}$/.test(sn)) throw new McpError("valor", "Serial inválido");
    const custo = num(b.custo, "Custo"), v1 = num(b.v1, "Venda 1"), v2 = b.v2 ? num(b.v2, "Venda 2") : null;
    const estado = +b.estadoId === 24287 ? 24287 : 24286, bat = b.bateria !== "" && b.bateria != null && isFinite(+b.bateria) && +b.bateria > 0 ? Math.min(100, Math.round(+b.bateria)) : null;
    if (!+b.gbId || !+b.corId) throw new McpError("valor", "Escolha memória e cor");
    const dup = est.find(x => !x.excluido && ((imei && [x.imei, x.imei2].includes(imei)) || (imei2 && [x.imei, x.imei2].includes(imei2)) || (sn && String(x.serialNumber || "").toUpperCase() === sn)));
    if (dup) throw new McpError("duplicado", "Esse aparelho já está no estoque: " + (dup.descricao || dup.id));
    const prod = { aparelhoId: m.id, aparelhoDescricao: m.nome, tipoProdutoId: m.tipoId || 79496, tipoProdutoDescricao: m.tipo, categoriaId: m.categoriaId || (iph ? 8279 : null), subCategoriaId: m.subCategoriaId || (iph ? 47042 : null), marcaId: m.marcaId || 45795,
      gbId: +b.gbId, gbDescricao: String(b.gbNome || ""), corId: +b.corId, corDescricao: String(b.corNome || ""), estadoProdutoId: estado, estadoProdutoDescricao: estado === 24287 ? "SEMINOVO" : "NOVO",
      imei: imei || null, serialNumber: sn || null, valorCusto: custo, valorVenda: v1, quantidade: 1, produtoDisponibilidadeId: 1, disponibilidade: "Disponível para venda", dataEntrada: hoje, snAcessorio: 0, snPeca: 0, snServico: 0, flagTipoFornecedor: 1 };
    if (imei2) prod.imei2 = imei2; if (v2) prod.valorVenda2 = v2; if (bat) prod.saudeBateria = bat; extrasCad(b, prod, true);
    if (enc) prod.obs = ("ENCOMENDA (sem IMEI) " + hoje.split("-").reverse().join("/") + (prod.obs ? " · " + prod.obs : "")).slice(0, 500);
    const id = await salva(prod);
    // código de barras da caixa (UPC) → modelo/GB/cor: na próxima caixa igual o app já preenche
    if (db && /^\d{12,13}$/.test(String(b.upc || ""))) await db.hset("est:upc", String(b.upc), JSON.stringify({ aparelhoId: prod.aparelhoId, gbId: prod.gbId, corId: prod.corId })).catch(() => {});
    // nº do modelo da tela Sobre (ex.: MTQM3) → modelo, memória e cor: na próxima igual o app já preenche a cor
    if (db) for (const pa of (Array.isArray(b.partes) ? b.partes : []).slice(0, 4)) if (/^[A-Z][A-Z0-9]{3,4}$/.test(String(pa))) await db.hset("est:upc", String(pa), JSON.stringify({ aparelhoId: prod.aparelhoId, gbId: prod.gbId, corId: prod.corId })).catch(() => {});
    send(res, 200, { ok: true, id, pendente, aviso: pendente ? AVISO_FILA : "", produto: { ...prod, id, descricao: id + " - " + prod.aparelhoDescricao + " - " + prod.corDescricao + " - " + prod.gbDescricao + " -  Estado: " + prod.estadoProdutoDescricao + (imei ? " -  IMEI: " + imei : "") + (sn ? " -  SN: " + sn : ""), excluido: false } });
  } catch (e) { send(res, ["valor", "duplicado"].includes(e.code) ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}


// Configurações › Modelos de Produtos: cria/edita/exclui o modelo (descrição) no Mercado Fone e atualiza o catálogo guardado
async function catLe(db) { let cat = JSON.parse((db && await db.hget("est:catalogo2", "v").catch(() => null)) || "null"); if (!cat) cat = await montaCatalogo(); return cat; }
async function modeloSalvar(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const nome = nomeNorm(b.descricao), tipoId = +b.tipoProdutoId, db = store();
    if (nome.length < 3) throw new McpError("valor", "Coloque a descrição do modelo");
    if (!tipoId) throw new McpError("valor", "Escolha o tipo");
    const cat = await catLe(db), txtDe = r => typeof r === "string" ? r : JSON.stringify(r);
    let id = +b.id || 0;
    if (!id) {
      const dup = (cat.modelos || []).find(x => nomeNorm(x.nome) === nome); if (dup) throw new McpError("duplicado", "Esse modelo já existe (nº " + dup.id + ")");
      const txt = txtDe(await (await session(ct)).call("MERCADO_FONE_-_Criar_Modelo", { descricao: nome }));
      id = +((txt.match(/"?id"?\\?"?\s*:\s*"?(\d+)/) || [])[1]);
      if (!id) throw new McpError("mercado_fone", "O Mercado Fone não confirmou o modelo novo: " + txt.slice(0, 200));
    }
    const txt = txtDe(await (await session(ct)).call("MERCADO_FONE_-_Editar_Modelo", { id, descricao: nome, tipoProdutoId: tipoId }));
    if (/erro|error|falh/i.test(txt) && !/"success"\s*:\s*true/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não aceitou: " + txt.slice(0, 200));
    const tipo = String(b.tipo || "").toUpperCase() || ((cat.modelos || []).find(x => x.tipoId === tipoId) || {}).tipo || "";
    let m = (cat.modelos || []).find(x => x.id === id);
    if (m) Object.assign(m, { nome, tipoId, tipo }); else { const ref = (cat.modelos || []).find(x => x.tipoId === tipoId) || {}; m = { id, nome, tipo, tipoId, aparelho: !!ref.aparelho, categoriaId: ref.categoriaId, subCategoriaId: ref.subCategoriaId, marcaId: ref.marcaId }; cat.modelos.push(m); }
    if (db) await db.hset("est:catalogo2", "v", JSON.stringify(cat)).catch(() => {});
    if (db) await db.hset("est:modelosNovos", String(id), JSON.stringify(m)).catch(() => {});
    send(res, 200, { ok: true, modelo: m });
  } catch (e) { send(res, ["valor", "duplicado"].includes(e.code) ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
async function modeloExcluir(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"), mf = cfg("MERCADO_FONE"); if (!ct || !mf) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const id = +b.id; if (!id) throw new McpError("valor", "Modelo inválido");
    const est = lista(parseMcp(await (await session(mf)).call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })));
    const usa = est.find(x => !x.excluido && +x.aparelhoId === id && +x.quantidade > 0);
    if (usa) throw new McpError("valor", "Esse modelo ainda tem produto no estoque (" + (usa.descricao || usa.id) + "): não dá para excluir");
    const txt = (r => typeof r === "string" ? r : JSON.stringify(r))(await (await session(ct)).call("MERCADO_FONE_-_Excluir_Modelo", { id }));
    if (/erro|error|falh|n[aã]o foi poss/i.test(txt) && !/"success"\s*:\s*true/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não deixou excluir (talvez tenha venda com esse modelo): " + txt.slice(0, 200));
    const db = store(), cat = await catLe(db); cat.modelos = (cat.modelos || []).filter(x => x.id !== id); if (db) await db.hdel("est:modelosNovos", String(id)).catch(() => {});
    if (db) await db.hset("est:catalogo2", "v", JSON.stringify(cat)).catch(() => {});
    send(res, 200, { ok: true });
  } catch (e) { send(res, ["valor"].includes(e.code) ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
// Produto que não é aparelho e talvez nem exista no Mercado Fone: acha o modelo pelo nome ou cria, e entra no estoque com a quantidade.
const nomeNorm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
async function estProdutoNovo(res, b) {
  try {
    const ct = cfg("ESTOQUE") || cfg("CONTROLE_TOTAL"); if (!ct) throw new McpError("server_not_connected", "Servidor de estoque não configurado");
    const nome = nomeNorm(b.nome), tipo = nomeNorm(b.tipo);
    if (nome.length < 3) throw new McpError("valor", "Coloque o nome do produto");
    const db = store();
    let cat = JSON.parse((db && await db.hget("est:catalogo2", "v").catch(() => null)) || "null");
    if (!cat) cat = await montaCatalogo();
    let m = (cat.modelos || []).find(x => nomeNorm(x.nome) === nome);
    if (m && m.aparelho) throw new McpError("valor", "Esse nome é de um aparelho: cadastre em 📷 Cadastrar");
    if (!m) {
      const ref = (cat.modelos || []).find(x => !x.aparelho && nomeNorm(x.tipo) === tipo && x.tipoId);
      if (!ref) throw new McpError("valor", "Escolha o tipo do produto");
      const r = await (await session(ct)).call("MERCADO_FONE_-_Criar_Modelo", { descricao: nome }), txt = typeof r === "string" ? r : JSON.stringify(r);
      const id = (txt.match(/"?id"?\\?"?\s*:\s*"?(\d+)/) || [])[1];
      if (!id) throw new McpError("mercado_fone", "O Mercado Fone não confirmou o modelo novo: " + txt.slice(0, 200));
      m = { id: +id, nome, tipo: ref.tipo, tipoId: ref.tipoId, categoriaId: ref.categoriaId, subCategoriaId: ref.subCategoriaId, marcaId: ref.marcaId, aparelho: false };
      cat.modelos.push(m);
      if (db) await db.hset("est:catalogo2", "v", JSON.stringify(cat)).catch(() => {});
    }
    return estCadastrar(res, { ...b, _modelo: m });
  } catch (e) { send(res, ["valor", "duplicado"].includes(e.code) ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}

/* ---------- nova venda pelo app (mesma rota "store" do Mercado Fone: sem id ela CRIA a venda) ---------- */
// listas do Mercado Fone (códigos lidos das vendas em 31/10/2026)
const VENDA_OPCOES = {
  vendedores: [[29997, "PAULO"], [24471, "LIVIA"], [26718, "LUIZ GUILHERME"], [53488, "GABRIEL"], [24535, "CESAR"], [24266, "CAMILA"], [24055, "NEILTON"], [32560, "LOJA"]],
  tipos: [[39087, "Instagram"], [39479, "Whatsapp"], [38651, "Indicação"], [38650, "Trafego pago"], [38649, "Cliente recorrente"], [38648, "Parcerias"], [39104, "Shopping"], [38863, "Padrão"], [55290, "Garantia acessório Apple"]],
  entregas: [[2, "Retirada"], [1, "Entrega"]],
  formas: [[25415, "PIX"], [33783, "DINHEIRO"], [33167, "CARTAO DE DEBITO"], [33138, "CARTÃO DE CREDITO"], [34083, "PARCELAMENTO VISA"], [25414, "APARELHO (troca)"]]
};
// Formas de pagamento configuráveis (Configurações › Formas de pagamento, pedido do Paulo 07/11).
// Cada forma: { id, nome, mf (forma no Mercado Fone), parc (pede parcelas), ativo, base (vem de fábrica) }.
// Forma do Mercado Fone: id = mf. Apelido: id 9xxxxxxxx, vai ao Mercado Fone como "mf" com o nome escrito nos detalhes do pagamento.
const FORMAS_PADRAO = [[25415, "PIX", 0], [33783, "DINHEIRO", 0], [33167, "CARTAO DE DEBITO", 0], [33138, "CARTÃO DE CREDITO", 1], [34083, "PARCELAMENTO VISA", 1], [25414, "APARELHO (troca)", 0]].map(([id, nome, parc]) => ({ id, nome, mf: id, parc: !!parc, ativo: true, base: true }));
let FORMAS = FORMAS_PADRAO;
async function formasCarrega() {
  let L = null; try { const db = store(); const v = db && await db.hget("vd:formas", "v"); L = v ? JSON.parse(v) : null; } catch {}
  if (!Array.isArray(L) || !L.length) L = FORMAS_PADRAO;
  for (const p of FORMAS_PADRAO) if (!L.some(f => f.id === p.id)) L.push(p); // as de fábrica nunca somem (só desligam)
  FORMAS = L; VENDA_OPCOES.formas = L.filter(f => f.ativo !== false).map(f => [f.id, f.nome]); return L;
}
// pagamento com apelido: troca pelo código real do Mercado Fone e escreve o nome do apelido nos detalhes
function formaReal(p) { const f = FORMAS.find(x => x.id === +p.formaPagamentoId); if (f && f.mf && f.mf !== f.id) { p.formaPagamentoId = f.mf; p.detalhes = (f.nome + (p.detalhes ? " · " + p.detalhes : "")).slice(0, 200); } return p; }
async function formasSalvar(res, b) {
  try {
    const db = store(); if (!db) throw new McpError("server_not_connected", "Sem banco de configurações");
    await formasCarrega();
    const ent = Array.isArray(b.formas) ? b.formas : [], out = [], usados = new Set();
    for (const f of ent) {
      const nome = String(f.nome || "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, 40), base = FORMAS_PADRAO.find(p => p.id === +f.id);
      if (base) { out.push({ ...base, ativo: f.ativo !== false }); usados.add(base.id); continue; }
      if (nome.length < 2) throw new McpError("valor", "Coloque o nome da forma de pagamento");
      let mf = Math.round(+f.mf), id = Math.round(+f.id) || 0; const apelido = f.tipo === "apelido" || (id >= 900000000);
      if (!(mf > 0 && mf < 900000000)) throw new McpError("valor", (apelido ? "Escolha como entra no Mercado Fone: " : "Coloque o Id do Mercado Fone: ") + nome);
      if (apelido) { if (!out.concat(FORMAS).some(x => x.id === mf && x.mf === x.id)) throw new McpError("valor", "O apelido precisa entrar como uma forma do Mercado Fone: " + nome); if (!(id >= 900000000)) id = 900000000 + Math.floor(Math.random() * 90000000); }
      else id = mf;
      if (usados.has(id)) throw new McpError("valor", "Forma repetida: " + nome); usados.add(id);
      out.push({ id, nome, mf, parc: !!f.parc, ativo: f.ativo !== false, base: false });
    }
    for (const p of FORMAS_PADRAO) if (!usados.has(p.id)) out.push(p);
    await db.hset("vd:formas", "v", JSON.stringify(out)); await formasCarrega();
    send(res, 200, { ok: true, formasInfo: FORMAS });
  } catch (e) { send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
// Vendedores configuráveis (Configurações › Vendedores, pedido do Paulo 07/11): { id (Id no Mercado Fone), nome, ativo, base }.
// O vendedor precisa existir no Mercado Fone (a venda vai para lá com esse Id); aqui só liga/desliga e cadastra o Id.
const VENDEDORES_PADRAO = VENDA_OPCOES.vendedores.map(([id, nome]) => ({ id, nome, ativo: true, base: true }));
let VENDEDORES = VENDEDORES_PADRAO;
// gera um id local (90.000.000+) para vendedor/tipo/canal/entrega quando o Paulo não quer copiar o id do Mercado Fone
const idLocalNovo = (usados) => { let id; do { id = 90000000 + Math.floor(Math.random() * 9000000); } while (usados && usados.has && usados.has(id)); return id; };
// vendedor: o custom (id local) vai pro Mercado Fone com um vendedor real de reserva; o nome certo fica guardado no banco próprio
const VEND_FALLBACK = (VENDEDORES_PADRAO[0] && VENDEDORES_PADRAO[0].id) || 0;
// 13/12/2026: o Gabriel era vendedor próprio (93727824) e ia pro Mercado Fone como PAULO; agora usa o Id real dele (53488)
const VEND_ALIAS = { 93727824: 53488 };
const vendReal = id => VEND_ALIAS[+id] || +id;
const vendedorEhReal = id => VENDEDORES_PADRAO.some(p => p.id === vendReal(id));
const vendedorNomeLocal = id => { const f = (VENDEDORES || []).find(x => x.id === +id); return f ? f.nome : null; };
const vendedorParaMF = id => vendedorEhReal(id) ? vendReal(id) : VEND_FALLBACK;
async function vendedoresCarrega() {
  let L = null; try { const db = store(); const v = db && await db.hget("vd:vendedores", "v"); L = v ? JSON.parse(v) : null; } catch {}
  if (!Array.isArray(L) || !L.length) L = VENDEDORES_PADRAO;
  L = L.filter(f => VENDEDORES_PADRAO.some(p => p.id === +f.id) || (!VEND_ALIAS[+f.id] && !VENDEDORES_PADRAO.some(p => p.nome === String(f.nome || "").trim().toUpperCase())));
  for (const p of VENDEDORES_PADRAO) if (!L.some(f => f.id === p.id)) L.push(p);
  VENDEDORES = L; VENDA_OPCOES.vendedores = L.filter(f => f.ativo !== false).map(f => [f.id, f.nome]); return L;
}
async function vendedoresSalvar(res, b) {
  try {
    const db = store(); if (!db) throw new McpError("server_not_connected", "Sem banco de configurações");
    const out = [], usados = new Set();
    for (const f of (Array.isArray(b.vendedores) ? b.vendedores : [])) {
      const idIn = Math.round(+f.id), nome = String(f.nome || "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, 40), base = VENDEDORES_PADRAO.find(p => p.id === idIn);
      if (base) { out.push({ ...base, nome: nome.length >= 2 ? nome : base.nome, ativo: f.ativo !== false }); usados.add(idIn); continue; }
      if (nome.length < 2) throw new McpError("valor", "Coloque o nome do vendedor");
      const id = (idIn > 0 && idIn < 100000000) ? idIn : idLocalNovo(usados); // em branco = gera automático
      if (usados.has(id)) throw new McpError("valor", "Esse Id já está em outro vendedor: " + id); usados.add(id);
      out.push({ id, nome, ativo: f.ativo !== false, base: false });
    }
    for (const p of VENDEDORES_PADRAO) if (!usados.has(p.id)) out.push(p);
    await db.hset("vd:vendedores", "v", JSON.stringify(out)); await vendedoresCarrega();
    send(res, 200, { ok: true, vendedoresInfo: VENDEDORES });
  } catch (e) { send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
// Tipos de venda, canais de venda e tipos de entrega configuráveis (Configurações, pedido do Paulo 07/11), iguais ao Mercado Fone:
// cada item { id (Id no Mercado Fone), nome, ativo, base }. Liga/desliga, cria (com o Id de lá), renomeia e exclui os criados.
const LISTAS = {
  tipos: { titulo: "tipo de venda", padrao: VENDA_OPCOES.tipos.concat([[55288, "Remarketing"]]) },
  canais: { titulo: "canal de venda", padrao: [[14977, "LOJA"], [14875, "Instagram"], [14874, "WhatsApp"]] },
  entregas: { titulo: "tipo de entrega", padrao: [[1, "Entrega"], [2, "Retirada"], [3, "Correios"], [4, "Uber"]] },
};
const LISTA_INFO = {};
for (const k in LISTAS) { LISTAS[k].base = LISTAS[k].padrao.map(([id, nome]) => ({ id, nome, ativo: true, base: true })); LISTA_INFO[k] = LISTAS[k].base; }
async function listasCarrega() {
  const db = store();
  for (const k in LISTAS) {
    let L = null; try { const v = db && await db.hget("vd:" + k, "v"); L = v ? JSON.parse(v) : null; } catch {}
    if (!Array.isArray(L) || !L.length) L = LISTAS[k].base;
    for (const p of LISTAS[k].base) if (!L.some(f => f.id === p.id)) L.push(p);
    LISTA_INFO[k] = L; VENDA_OPCOES[k] = L.filter(f => f.ativo !== false).map(f => [f.id, f.nome]);
  }
}
async function listaSalvar(res, b) {
  try {
    const k = b.lista, cfgL = LISTAS[k]; if (!cfgL) throw new McpError("valor", "Lista desconhecida");
    const db = store(); if (!db) throw new McpError("server_not_connected", "Sem banco de configurações");
    const out = [], usados = new Set();
    for (const f of (Array.isArray(b.itens) ? b.itens : [])) {
      const idIn = Math.round(+f.id), nome = String(f.nome || "").trim().replace(/\s+/g, " ").slice(0, 40), base = cfgL.base.find(p => p.id === idIn);
      if (base) { out.push({ ...base, nome: nome.length >= 2 ? nome : base.nome, ativo: f.ativo !== false }); usados.add(idIn); continue; }
      if (nome.length < 2) throw new McpError("valor", "Coloque o nome do " + cfgL.titulo);
      const id = (idIn > 0 && idIn < 100000000) ? idIn : idLocalNovo(usados); // em branco = gera automático
      if (usados.has(id)) throw new McpError("valor", "Esse Id já está em outro: " + id); usados.add(id);
      out.push({ id, nome, ativo: f.ativo !== false, base: false });
    }
    for (const p of cfgL.base) if (!usados.has(p.id)) out.push(p);
    await db.hset("vd:" + k, "v", JSON.stringify(out)); await listasCarrega();
    send(res, 200, { ok: true, itens: LISTA_INFO[k] });
  } catch (e) { send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}
const entregaOk = id => (LISTA_INFO.entregas || []).some(f => f.id === +id && f.base) ? +id : 2; // custom -> Retirada no MF
const canalId = (extra, id) => { const L = LISTA_INFO.canais || []; if (+id && L.some(f => f.id === +id && f.base)) return +id; const n = extra && extra.canal; const f = n && L.find(x => x.nome.toUpperCase() === String(n).toUpperCase() && x.base); return f ? f.id : null; }; // custom -> sem canal no MF
// Tipo de venda PRÓPRIO (ex.: "grupo vip"): existe só no app, com id local. O Mercado Fone só aceita os tipos reais dele.
// Quando o tipo escolhido é próprio, mandamos "Padrão" (38863, tipo real) pro Mercado Fone e guardamos o nome próprio no app (venda_extra.tipo_local), que é o que aparece na tela.
const TIPO_FALLBACK = 38863;
const tipoEhReal = id => (LISTA_INFO.tipos || []).some(f => f.id === +id && f.base);
const tipoNomeLocal = id => { const f = (LISTA_INFO.tipos || []).find(x => x.id === +id); return f ? f.nome : null; };
const tipoParaMF = id => tipoEhReal(id) ? +id : TIPO_FALLBACK;
const mcpErro = (res, e) => send(res, ["valor", "duplicado"].includes(e.code) ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } });
async function clienteBusca(res, b) {
  try {
    const q = String(b.q || "").trim(); if (q.length < 3) return send(res, 200, []);
    const ct = await session(cfg("CONTROLE_TOTAL")), so = q.replace(/\D/g, "");
    const p = parseMcp(await ct.call("Consultar_Cliente", { clienteId: "", nome: so.length >= 8 ? "" : q }));
    let L = (p && p.data && (p.data.itens || p.data)) || p.itens || (Array.isArray(p) ? p : []);
    if (!Array.isArray(L)) L = [L];
    if (so.length >= 8) L = L.filter(c => String(c.telefone || c.celular || "").replace(/\D/g, "").endsWith(so.slice(-8)));
    send(res, 200, L.slice(0, 15).map(c => ({ id: c.id, nome: c.nome || c.razaoSocial || "", tel: c.telefone || c.celular || "" })));
  } catch (e) { mcpErro(res, e); }
}
async function clienteNovo(res, b) {
  try {
    const txt = k => String(b[k] == null ? "" : b[k]).trim(), so = k => txt(k).replace(/\D/g, "");
    const nome = txt("nome").toUpperCase(), tel = so("telefone"), doc = so("cpfCnpj"), nasc = txt("dataNascimento"), email = txt("email");
    if (nome.length < 3) throw new McpError("valor", "Coloque o nome do cliente"); if (tel.length < 10) throw new McpError("valor", "Telefone com DDD");
    if (doc && doc.length !== 11 && doc.length !== 14) throw new McpError("valor", "CPF precisa de 11 números e CNPJ de 14");
    if (nasc && !/^\d{4}-\d{2}-\d{2}$/.test(nasc)) throw new McpError("valor", "Data de nascimento inválida");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new McpError("valor", "E-mail inválido");
    const ct = await session(cfg("CONTROLE_TOTAL"));
    // a criação só aceita estes 6 campos (todos obrigatórios na ferramenta; vazio = não informado)
    const r = parseMcp(await ct.call("MERCADO_FONE_-_Criar_Cliente", { nome, telefone: tel, cpfCnpj: doc, email, dataNascimento: nasc, observacao: txt("observacao") }));
    const id = (r && r.data && r.data.id) || (JSON.stringify(r).match(/"id"\s*:\s*"?(\d+)/) || [])[1];
    if (!id) throw new McpError("mercado_fone", "O Mercado Fone não confirmou o cliente: " + JSON.stringify(r).slice(0, 200));
    // 13/12/2026: grava JÁ no banco próprio (lista atualiza na hora, igual ao Mercado Fone); antes só gravava depois de 4 chamadas ao Mercado Fone
    const mf = require("./_mfsync"), local = { id, nome, telefone: tel, cpfCnpj: doc, email, dataNascimento: nasc, observacao: txt("observacao"), cep: txt("cep"), rua: txt("rua"), numero: txt("numero"), complemento: txt("complemento"), bairro: txt("bairro"), cidade: txt("cidade"), estado: txt("estado").toUpperCase().slice(0, 2), instagram: txt("instagram"), profissao: txt("profissao") };
    let naLista = true; try { await mf.clienteLocalUm(local); } catch (e) { naLista = false; depois(mf.espelhaClientes()); }
    // o resto do cadastro entra pela edição, que recebe o cadastro completo. O cliente já existe: falha aqui vira aviso, nunca erro (repetir criaria outro igual).
    const ROTULOS = { tipoCliente: "Tipo", profissao: "Profissão", instagram: "Instagram", telefoneSecundario: "Telefone alternativo", cep: "CEP", rua: "Rua", numero: "Número", bairro: "Bairro", cidade: "Cidade", estado: "Estado", ibge: "Código da cidade", complemento: "Complemento", ie: "Inscrição estadual" };
    const extra = {}; for (const k of Object.keys(ROTULOS)) if (txt(k)) extra[k] = txt(k);
    if (extra.estado) extra.estado = extra.estado.toUpperCase().slice(0, 2);
    const acha = async () => { const p = parseMcp(await ct.call("Consultar_Cliente", { clienteId: "", nome })); let L = (p && p.data && (p.data.itens || p.data)) || []; if (!Array.isArray(L)) L = [L]; return L.find(c => String(c.id) === String(id)) || null; };
    const nomes = L => L.map(k => ROTULOS[k]).join(", ");
    let aviso = "";
    try { await require("./_sitevenda").generoSalva(+id, b.genero); } catch (e) { aviso = "O gênero não salvou."; }
    if (!naLista) aviso = (aviso ? aviso + " " : "") + "Pode levar alguns segundos para aparecer na lista.";
    send(res, 200, { id: +id, nome, tel, aviso, completando: Object.keys(extra).length > 0 });
    if (!Object.keys(extra).length) return;
    // resto do cadastro: roda depois de responder (2 tentativas); se falhar, fica anotado em cli:pendente no Redis
    depois((async () => { for (let tent = 1; tent <= 2; tent++) {
      try {
        const atual = await acha();
        await ct.call("Editar_Cliente", { clienteTexto: "JSON:" + JSON.stringify({ ...(atual || { nome, telefone: tel, cpfCnpj: doc, email: email || null, dataNascimento: nasc || null, observacao: txt("observacao") || null }), ...extra, id: +id }) });
        // confere o que ficou gravado (telefone alternativo a consulta não devolve)
        const dep = await acha(), limpa = v => String(v == null ? "" : v).replace(/[^0-9A-Za-zÀ-ÿ]/g, "").toUpperCase();
        let falta = ""; if (!dep) falta = "Não consegui conferir o endereço e os outros dados."; else { const faltou = Object.keys(extra).filter(k => k in dep && limpa(dep[k]) !== limpa(extra[k])); if (faltou.length) falta = "Não ficaram salvos: " + nomes(faltou); }
        if (!falta) { try { const db = store(); if (db) await db.hdel("cli:pendente", String(id)); } catch {} return; }
        if (tent === 2) throw new Error(falta);
      } catch (e) { if (tent === 2) { try { const db = store(); if (db) await db.hset("cli:pendente", String(id), JSON.stringify({ nome, quando: new Date().toISOString(), erro: String(e.message || e).slice(0, 200), extra })); } catch {} } }
    } })());
  } catch (e) { if (res.headersSent || res.writableEnded) return; mcpErro(res, e); }
}
// Nova OS, só com os dados gerais. Serviços, peças e pagamento continuam no Mercado Fone até conferirmos esse formato.
async function osCriar(res, b) {
  try {
    const txt = (k, n = 2000) => String(b[k] == null ? "" : b[k]).trim().slice(0, n);
    if (!(+b.clienteId > 0)) throw new McpError("valor", "Escolha o cliente");
    if (!txt("defeito")) throw new McpError("valor", "Escreva o relato do cliente");
    const prev = txt("dataPrevisao"); if (prev && !/^\d{4}-\d{2}-\d{2}$/.test(prev)) throw new McpError("valor", "Data de previsão inválida");
    const os = { clienteId: +b.clienteId, situacaoId: 1, defeito: txt("defeito"), diagnostico: txt("diagnostico") || null, solucao: txt("solucao") || null, observacao: txt("observacao") || null, observacaoInterna: txt("observacaoInterna") || null, dataPrevisao: prev || null, snAparelhoEntregue: 0, snMostrarSenhaRecibo: 1 };
    const r = parseMcp(await (await session(cfg("CONTROLE_TOTAL"))).call("CRIAR_ORDEM_DE_SERVI_O", { osJson: JSON.stringify(os) }));
    const id = r && r.data && r.data.id;
    if (!id) throw new McpError("mercado_fone", "O Mercado Fone não confirmou a OS: " + JSON.stringify(r).slice(0, 200));
    send(res, 200, { ok: true, id: +id });
  } catch (e) { mcpErro(res, e); }
}

// Edita o cadastro: a ferramenta do Mercado Fone recebe o cliente inteiro, então parte do que está lá e troca só o que mudou
async function clienteEditar(res, b) {
  try {
    const id = +b.id; if (!id) throw new McpError("valor", "Faltou o cliente");
    const txt = k => String(b[k] == null ? "" : b[k]).trim(), so = k => txt(k).replace(/\D/g, "");
    const nome = txt("nome").toUpperCase(), tel = so("telefone"), doc = so("cpfCnpj"), nasc = txt("dataNascimento"), email = txt("email");
    if (nome.length < 3) throw new McpError("valor", "Coloque o nome do cliente"); 
    if (nasc && !/^\d{4}-\d{2}-\d{2}$/.test(nasc)) throw new McpError("valor", "Data de nascimento inválida");
    const ct = await session(cfg("CONTROLE_TOTAL"));
    const acha = async n => { const p = parseMcp(await ct.call("Consultar_Cliente", { clienteId: "", nome: n })); let L = (p && p.data && (p.data.itens || p.data)) || []; if (!Array.isArray(L)) L = [L]; return L.find(c => +c.id === id) || null; };
    let atual = txt("nomeAtual") ? await acha(txt("nomeAtual")) : null;
    if (!atual) for (let pg = 1; pg <= 5 && !atual; pg++) { const p = parseMcp(await ct.call("Consultar_clientes_Todos", { page: pg, limit: 300 })); const L = (p && p.data && p.data.itens) || []; atual = L.find(c => +c.id === id) || null; if (!L.length) break; }
    if (!atual) throw new McpError("mercado_fone", "Não achei esse cliente no Mercado Fone");
    const dig = v => String(v == null ? "" : v).replace(/\D/g, "");
    if (tel.length < 10 && tel !== dig(atual.telefone)) throw new McpError("valor", "Telefone com DDD");
    if (doc && doc.length !== 11 && doc.length !== 14 && doc !== dig(atual.cpfCnpj)) throw new McpError("valor", "CPF precisa de 11 números e CNPJ de 14");
    if (email && !/^\S+@\S+\.\S+$/.test(email) && email !== String(atual.email || "").trim()) throw new McpError("valor", "E-mail inválido");
    const vz = k => txt(k) || null;
    const mud = { nome, telefone: tel, cpfCnpj: doc || null, email: email || null, dataNascimento: nasc || null, tipoCliente: vz("tipoCliente"), profissao: vz("profissao"), instagram: vz("instagram"), telefoneSecundario: vz("telefoneSecundario"), cep: vz("cep"), rua: vz("rua"), numero: vz("numero"), complemento: vz("complemento"), bairro: vz("bairro"), cidade: vz("cidade"), estado: vz("estado") ? vz("estado").toUpperCase().slice(0, 2) : null, observacao: vz("observacao") };
    if (vz("ibge")) mud.ibge = vz("ibge");
    await ct.call("Editar_Cliente", { clienteTexto: "JSON:" + JSON.stringify({ ...atual, ...mud, id }) });
    const dep = await acha(nome); let aviso = "";
    if (!dep) aviso = "Não consegui conferir o que ficou salvo. Veja no Mercado Fone.";
    else { const limpa = v => String(v == null ? "" : v).replace(/[^0-9A-Za-zÀ-ÿ]/g, "").toUpperCase(); const faltou = Object.keys(mud).filter(k => k in dep && k !== "dataNascimento" && limpa(dep[k]) !== limpa(mud[k])); if (faltou.length) aviso = "Não ficaram salvos: " + faltou.join(", ") + ". Confira no Mercado Fone."; }
    try { await require("./_sitevenda").generoSalva(id, b.genero); } catch (e) { aviso = (aviso ? aviso + " " : "") + "O gênero não salvou."; }
    // 13/12/2026: atualiza a lista do Miami Phone na hora
    try { const c = { ...atual, ...mud, ...(dep || {}), id }; await require("./_mfsync").clienteLocalUm({ ...c, rua: c.rua || c.endereco }); } catch (e) { depois(require("./_mfsync").espelhaClientes()); }
    send(res, 200, { ok: true, id, nome, aviso });
  } catch (e) { mcpErro(res, e); }
}

// roda depois de responder (a Vercel espera terminar); fora da Vercel só dispara
let syncRodando = false;
function depois(p) { try { const c = globalThis[Symbol.for("@vercel/request-context")], x = c && c.get && c.get(); if (x && x.waitUntil) x.waitUntil(p.catch(() => {})); } catch {} p.catch(() => {}); }
const syncDepois = () => { if (syncRodando) return; syncRodando = true; depois(require("./_mfsync").mfSync().finally(() => { syncRodando = false; })); };
// Vendas do site (só no banco próprio; estoque baixa também no Mercado Fone)
async function spVenda(res, b) {
  try {
    const sv = require("./_sitevenda"), ct = cfg("CONTROLE_TOTAL");
    const ops = { opcoes: VENDA_OPCOES, estLista, ajusta: (x, q) => ajusta(ct, { ...x, excluido: false, quantidade: q }) };
    let r;
    if (b.op === "spVendaCarrega") r = await sv.carrega(+b.id);
    else if (b.op === "spVendaCancelar") r = await sv.cancelar(+b.id, ops);
    else { if (!+b.editId) throw Object.assign(new Error("Venda nova vai para o Mercado Fone (Nova venda). Assim ela existe uma vez só e aparece no site e no app."), { code: "valor" });
      r = await sv.salvar(b, ops); if (r && r.id && b.modelo !== undefined) await sv.modeloSalva(r.id, b.modelo).catch(() => {}); }
    if (b.op !== "spVendaCarrega") { depois(require("./_mfsync").espelhaEstoque()); r.espelho = { ok: true, segundoPlano: true };
      const db = store(); if (db) { const ev = b.op === "spVendaCancelar" ? "venda.cancelada" : r.editada ? "venda.editada" : "venda.nova"; await require("./_webhook").dispara(db, ev, { venda: { id: r.id, total: r.total, origem: "site" } }).catch(() => {}); } }
    send(res, 200, r);
  } catch (e) { send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } }); }
}

// Lançamentos do caixa ligados a uma venda (só os 300 mais recentes; venda antiga pode não aparecer)
async function caixaDaVenda(ct, id) { const p = parseMcp(await (await session(ct)).call("Consultar_Caixa_Todos", { page: 1, limit: 300 })); const L = (p.data && p.data.itens) || []; const minha = L.filter(x => new RegExp("Venda #" + id + "\\b").test(x.observacao || "")); const datas = L.map(x => String(x.dataTransacao || "")).sort(); return { n: minha.length, soma: Math.round(minha.reduce((a, x) => a + (+x.valor || 0), 0) * 100) / 100, alcanca: true, maisAntigo: datas[0] }; }
async function vendaAtual(id) { const ct = cfg("CONTROLE_TOTAL"); const v = parseMcp(await (await session(ct)).call("Consultar_Venda_Completa", { vendaId: String(id) })); const V = (v && v.data) || v; if (!V || +V.id !== +id) throw new McpError("mercado_fone", "Não achei essa venda no Mercado Fone"); return { ct, V }; }
// OS completa: dados gerais vão para o Mercado Fone; o resto fica no banco próprio. Peças mexem no estoque pela diferença.
// Data de criação da OS: a informada; OS nova sem data nasce com a hora de agora
function osData(b, ex, id0) {
  const v = String(b.dataCriacao || (ex && ex.dataCriacao) || "").trim();
  if (v) { if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?/.test(v)) throw new McpError("valor", "Data de criação inválida"); return { dataCriacao: (v.replace("T", " ").slice(0, 16) + (v.length > 10 ? "" : " 00:00")) + ":00" }; }
  if (id0) return {};
  return { dataCriacao: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date()) };
}
async function osSalvar(res, b) {
  try {
    const txt = (k, n = 2000) => String(b[k] == null ? "" : b[k]).trim().slice(0, n), sv = require("./_sitevenda"), ct = cfg("CONTROLE_TOTAL");
    if (!(+b.clienteId > 0)) throw new McpError("valor", "Escolha o cliente");
    if (![1, 2, 3].includes(+b.situacaoId)) throw new McpError("valor", "Escolha a situação");
    const prev = txt("dataPrevisao"); if (prev && !/^\d{4}-\d{2}-\d{2}$/.test(prev)) throw new McpError("valor", "Data de previsão inválida");
    const fim = txt("dataFinalizacao"); if (fim && !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(fim)) throw new McpError("valor", "Data de finalização inválida");
    const ex = b.extra || {}, id0 = +b.id || 0, antes = id0 ? await sv.osExtraLe(id0) : {};
    // estoque das peças: diferença entre o que estava e o que ficou; OS cancelada devolve tudo
    const conta = (L, sit, pc) => { const o = {}; if (+sit !== 2) (L || []).filter(p => pc ? p.origem === "peca" : p.origem !== "peca" && p.origem !== "avulsa" && +p.produtoId > 0).forEach(p => { const k = pc ? p.pecaId : p.produtoId; o[k] = (o[k] || 0) + (+p.q || 1); }); return o; }, dif = (x, y) => { const r = {}; for (const p of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = (y[p] || 0) - (x[p] || 0); if (d) r[p] = d; } return r; };
    const gerSv = o => [...(o.pecas || []), ...(o.servicos || []).filter(s => +s.produtoId > 0 && !(+s.pecaId > 0)).map(s => ({ origem: "loja", produtoId: s.produtoId, q: 1 }))]; // 28/12: peça do estoque geral escolhida no serviço
    const delta = dif(conta(gerSv(antes), antes.situacaoId, false), conta(gerSv(ex), b.situacaoId, false)), pcSv = o => [...(o.pecas || []), ...(o.servicos || []).filter(s => +s.pecaId > 0).map(s => ({ origem: "peca", pecaId: s.pecaId, q: 1 }))], deltaPc = dif(conta(pcSv(antes), antes.situacaoId, true), conta(pcSv(ex), b.situacaoId, true)); // 22/12: peça escolhida no serviço também dá baixa
    if (Object.keys(deltaPc).length) await require("./_pecas").confere(deltaPc);
    const est = Object.keys(delta).length ? await estLista() : [];
    for (const [p, d] of Object.entries(delta)) { const x = est.find(z => +z.id === +p && !z.excluido); if (d > 0 && (!x || (+x.quantidade || 0) < d)) throw new McpError("valor", "Sem estoque suficiente: " + ((x && (x.descricao || x.aparelhoDescricao)) || "produto " + p) + " (tem " + (x ? +x.quantidade || 0 : 0) + ")"); }
    const mud = { clienteId: +b.clienteId, situacaoId: +b.situacaoId, vendedorId: +b.vendedorId || null, defeito: txt("defeito") || null, diagnostico: txt("diagnostico") || null, solucao: txt("solucao") || null, observacao: txt("observacao") || null, observacaoInterna: txt("observacaoInterna") || null, dataPrevisao: prev || null, dataFinalizacao: fim ? fim.replace("T", " ").slice(0, 16) + ":00" : null, ...osData(b, ex, id0), ...(+b.tecnicoId > 0 ? { tecnicoId: +b.tecnicoId } : {}), snAparelhoEntregue: +b.snAparelhoEntregue ? 1 : 0, snMostrarSenhaRecibo: +b.snMostrarSenhaRecibo ? 1 : 0 };
    if (b.canal === "LOJA") mud.canalVendaId = 14977; if (/^celular$/i.test(txt("tipoOs")) || (!id0 && !txt("tipoOs"))) mud.tipoId = 1; // só o id de Celular é conhecido; OS nova sem tipo é de celular
    let os = mud;
    if (id0) { const o = parseMcp(await (await session(ct)).call("Consultar_Ordem_de_Servico", {})), L = (o && o.data && o.data.itens) || [], cur = L.find(x => +x.id === id0); if (!cur) throw new McpError("mercado_fone", "Não achei essa OS no Mercado Fone"); os = { ...cur, ...mud, id: id0 }; }
    // se o Mercado Fone recusar os campos novos (data, técnico, tipo), grava sem eles e avisa, em vez de não salvar a OS
    const grava = async o => parseMcp(await (await session(ct)).call("CRIAR_ORDEM_DE_SERVI_O", { osJson: JSON.stringify(o) })); let r, semCampos = false;
    try { r = await grava(os); if (!(r && r.data && r.data.id)) throw new Error("sem confirmação"); }
    catch (e) { const { dataCriacao, tecnicoId, tipoId, ...resto } = os; if (dataCriacao === undefined && tecnicoId === undefined && tipoId === undefined) throw e; r = await grava(resto); semCampos = true; }
    const id = id0 || (r && r.data && +r.data.id);
    if (!id || !(r && r.data && r.data.id)) throw new McpError("mercado_fone", "O Mercado Fone não confirmou a OS: " + JSON.stringify(r).slice(0, 200));
    let aviso = semCampos ? "O Mercado Fone não aceitou data de criação, técnico ou tipo: a OS salvou sem esses campos. " : "";
    try { await require("./_financas").osCaixa(id, { codigo: ex.codigo || (r.data && r.data.codigo) || id, situacaoId: +b.situacaoId, pagamentos: ex.pagamentos || [], cliente: ex.cli && ex.cli.nome }); } catch (e) { aviso += "Os pagamentos da OS não entraram no caixa: " + String(e.message).slice(0, 80) + ". "; }
    try { await sv.osExtraSalva(id, { ...ex, situacaoId: +b.situacaoId }); } catch (e) { aviso += "A OS salvou, mas aparelhos, serviços e peças não: " + String(e.message).slice(0, 80) + ". "; }
    const falta = []; for (const [p, d] of Object.entries(delta)) { const x = est.find(z => +z.id === +p); if (!x) { falta.push("produto " + p); continue; } try { await ajusta(ct, { ...x, excluido: false, quantidade: (+x.quantidade || 0) - d }); } catch (e) { falta.push(x.descricao || x.aparelhoDescricao || "produto " + p); } }
    if (falta.length) aviso += "Acerte o estoque no Mercado Fone: " + falta.join(", ") + ". ";
    if (Object.keys(deltaPc).length) { try { await require("./_pecas").baixa(deltaPc, "OS " + id); } catch (e) { aviso += "O estoque de peças não baixou: " + String(e.message).slice(0, 80) + ". "; } }
    if (Object.keys(delta).length) depois(require("./_mfsync").espelhaEstoque());
    send(res, 200, { ok: true, id: +id, aviso: aviso.trim() });
  } catch (e) { mcpErro(res, e); }
}
// Abre a venda do Mercado Fone para editar, igual à tela de venda nova
async function vendaCarrega(res, b) {
  try {
    const id = +b.id; if (!id) throw new McpError("valor", "Faltou a venda");
    const { V } = await vendaAtual(id), ex = await require("./_sitevenda").extraLe(id).catch(() => ({})), ob = await require("./_sitevenda").obsLe(id).catch(() => ({ obs: "", dets: [] }));
    send(res, 200, { id, status: V.status || "concluido", data: String(V.dataVenda || "").replace(" ", "T").slice(0, 16), cli: { id: +V.clienteId || 0, nome: V.clienteNome || "" }, vendedorId: V.vendedorId || "", tipoVendaId: V.tipoVendaId || "", tipoLocal: ex.tipoLocal || "", entrega: +V.tipoEntregaId === 1 ? 1 : 2, obs: V.observacao || ob.obs || "", termo: ex.termo || "", canal: ex.canal || (String(V.canalVendaId) === "14977" ? "LOJA" : ""), obsInt: ex.obsInt || "", modelo: ex.modelo || "", aparelhos: ex.aparelhos || [],
      itens: (V.itens || []).map(i => ({ id: i.id, produtoId: i.produtoId, nome: i.produtoNome || "", q: +i.quantidade || 1, vu: +i.valorUnitario || 0, vc: +i.valorCliente || +i.valorUnitario || 0, d: +i.desconto || 0, custo: +i.valorCusto || 0, obs: i.observacao || "" })),
      pags: (V.pagamentos || []).map((p, k) => ({ id: p.id, formaId: p.formaPagamentoId, nome: p.formaPagamentoDescricao || "", valor: +p.valor || 0, parcela: +p.parcela || null, det: p.detalhes || ob.dets[k] || "" })) });
  } catch (e) { mcpErro(res, e); }
}
// Editar a venda. Sem b.itens/b.pagamentos, produtos e pagamentos vão exatamente como estão
async function vendaEditar(res, b) {
  try {
    const id = +b.id, st = b.status === "orcamento" ? "orcamento" : b.status === "concluido" ? "concluido" : null; if (!id || !st) throw new McpError("valor", "Faltou a venda");
    const ok = (L, x) => L.some(y => y[0] === +x), m = b.mud || {};
    if (m.vendedorId != null && !VENDEDORES.some(v => v.id === +m.vendedorId)) throw new McpError("valor", "Vendedor inválido");
    if (m.tipoVendaId != null && !ok(VENDA_OPCOES.tipos, m.tipoVendaId)) throw new McpError("valor", "Tipo de venda inválido");
    if (m.dataVenda != null && !/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(m.dataVenda)) throw new McpError("valor", "Data inválida");
    // venda e caixa do Mercado Fone lidos ao mesmo tempo (cada leitura leva ~1,5–2 s)
    const [{ ct, V }, cx0] = await Promise.all([vendaAtual(id), caixaDaVenda(cfg("CONTROLE_TOTAL"), id)]);
    const nova = { ...V, id, status: st }, nn = v => Math.round((+String(v == null ? "" : v).replace(",", ".") || 0) * 100) / 100;
    if (m.clienteId != null) { if (!(+m.clienteId > 0)) throw new McpError("valor", "Escolha o cliente"); nova.clienteId = +m.clienteId; if (m.clienteNome) nova.clienteNome = String(m.clienteNome).slice(0, 160); }
    // Produtos: linha que já existia mantém os campos do Mercado Fone; o estoque é acertado depois, pela diferença
    let delta = null, est0 = null;
    if (Array.isArray(b.itens)) {
      const velho = {}; (V.itens || []).forEach(i => velho[i.id] = i);
      nova.itens = b.itens.map(i => { const q = Math.max(1, Math.round(+i.quantidade || 1)), vu = nn(i.valorUnitario), d = nn(i.desconto); return { ...(velho[i.id] || {}), produtoId: +i.produtoId, quantidade: q, valorUnitario: vu, valorCliente: nn(i.valorCliente) || vu, desconto: d, valorTotal: Math.max(0, Math.round(((nn(i.valorCliente) || vu) * q - d) * 100) / 100), observacao: i.observacao ? String(i.observacao).slice(0, 200) : null }; });
      if (!nova.itens.length || nova.itens.some(i => !i.produtoId)) throw new McpError("valor", "Coloque pelo menos um produto");
      nova.totalVenda = Math.round(nova.itens.reduce((s, i) => s + i.valorTotal, 0) * 100) / 100;
      const conta = L => { const o = {}; (L || []).forEach(i => o[i.produtoId] = (o[i.produtoId] || 0) + (+i.quantidade || 1)); return o; }, a0 = conta(V.itens), a1 = conta(nova.itens);
      delta = {}; for (const p of new Set([...Object.keys(a0), ...Object.keys(a1)])) { const d = (a1[p] || 0) - (a0[p] || 0); if (d) delta[p] = d; }
      if (Object.keys(delta).length) { est0 = await estLista(); for (const [p, d] of Object.entries(delta)) { const x = est0.find(z => +z.id === +p && !z.excluido); if (d > 0 && (!x || (+x.quantidade || 0) < d)) throw new McpError("valor", "Sem estoque suficiente: " + ((x && (x.descricao || x.aparelhoDescricao)) || "produto " + p) + " (tem " + (x ? +x.quantidade || 0 : 0) + ")"); } }
    }
    if (Array.isArray(b.pagamentos)) {
      const velho = {}; (V.pagamentos || []).forEach(p => velho[p.id] = p);
      nova.pagamentos = b.pagamentos.map(p => ({ diaVencimento: null, caixaId: null, produtoId: null, ...(velho[p.id] || {}), formaPagamentoId: +p.formaPagamentoId, valor: nn(p.valor), parcela: p.parcela ? String(p.parcela) : null, detalhes: p.detalhes ? String(p.detalhes).slice(0, 200) : null }));
      if (nova.pagamentos.some(p => !(p.valor > 0) || !(ok(VENDA_OPCOES.formas, p.formaPagamentoId) || (V.pagamentos || []).some(x => +x.formaPagamentoId === p.formaPagamentoId)))) throw new McpError("valor", "Confira os pagamentos");
      nova.pagamentos.forEach(formaReal);
    }
    if (st === "concluido" && (Array.isArray(b.itens) || Array.isArray(b.pagamentos))) { const tot = Math.round((nova.itens || []).reduce((s, i) => s + (+i.valorTotal || 0), 0) * 100) / 100, pago = Math.round((nova.pagamentos || []).reduce((s, p) => s + (+p.valor || 0), 0) * 100) / 100; if (Math.abs(tot - pago) > .01) throw new McpError("valor", "Pagamentos (R$ " + pago.toFixed(2) + ") não fecham com o total (R$ " + tot.toFixed(2) + ")"); }
    const sv = require("./_sitevenda"); await sv.logSalva(id, "editar", V, nova).catch(() => {});
    if (m.vendedorId != null) nova.vendedorId = vendedorParaMF(m.vendedorId); if (m.tipoVendaId != null) nova.tipoVendaId = tipoParaMF(m.tipoVendaId); if (m.tipoEntregaId != null) nova.tipoEntregaId = entregaOk(m.tipoEntregaId);
    if (m.dataVenda != null) nova.dataVenda = String(m.dataVenda).replace("T", " ").slice(0, 16) + ":00"; if (m.observacao != null) nova.observacao = String(m.observacao).slice(0, 500) || null;
    const r = parseMcp(await (await session(ct)).call("Editar_Venda_", { vendaTexto: "JSON:" + JSON.stringify(nova) })), txt = JSON.stringify(r);
    if (!(r && r.data && r.data.id) || /erro|error|falh/i.test(txt) && !/sucesso|success/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não confirmou: " + txt.slice(0, 200));
    let aviso = "";
    // a lista do Miami Phone já mostra a data/vendedor/tipo novos na hora (sem esperar a próxima sincronização)
    try { await require("./_sitevenda").vendaCabecalho(id, nova); } catch (e) { console.info("cabeçalho:", e.message); }
    // Estoque: confere o que o Mercado Fone fez sozinho e acerta só o que faltar
    // conferências depois de salvar, todas ao mesmo tempo: estoque (só se mudou produto), venda e caixa
    const mudouEst = !!(est0 && Object.keys(delta).length), [est1, dep, cx1] = await Promise.all([mudouEst ? estLista() : null, vendaAtual(id), caixaDaVenda(ct, id)]);
    if (mudouEst) { const falta = []; for (const [p, d] of Object.entries(delta)) { const x0 = est0.find(z => +z.id === +p), x1 = est1.find(z => +z.id === +p) || x0; if (!x0) { falta.push("produto " + p); continue; } const alvo = (+x0.quantidade || 0) - d; if ((+x1.quantidade || 0) !== alvo) { try { await ajusta(ct, { ...x1, excluido: false, quantidade: alvo }); } catch (e) { falta.push(x0.descricao || x0.aparelhoDescricao || "produto " + p); } } } if (falta.length) aviso += "Acerte o estoque no Mercado Fone: " + falta.join(", ") + ". "; }
    if ((dep.V.itens || []).length !== (nova.itens || []).length) aviso += "A quantidade de produtos da venda ficou diferente do que você salvou. Confira no Mercado Fone. ";
    if (Array.isArray(b.pagamentos) && Math.abs((dep.V.pagamentos || []).reduce((s, p) => s + (+p.valor || 0), 0) - nova.pagamentos.reduce((s, p) => s + p.valor, 0)) > .01) aviso += "Os pagamentos ficaram diferentes do que você salvou. Confira no Mercado Fone. ";
    if (Array.isArray(b.pagamentos) && st === "concluido" && cx1.n && cx1.n !== nova.pagamentos.length) aviso += "O caixa do Mercado Fone ficou com " + cx1.n + " lançamento" + (cx1.n === 1 ? "" : "s") + " para " + nova.pagamentos.length + " pagamento" + (nova.pagamentos.length === 1 ? "" : "s") + ". Confira lá. ";
    await require("./_rastreio").guarda(dep.V).catch(() => {});
    // 16/12 (Paulo: "tem um número que não atualizou"): a edição grava itens e pagamentos no banco próprio NA HORA (antes a lista mostrava o valor antigo até o sync completo)
    try { await require("./_sitevenda").obsSalva(id, m.observacao != null ? m.observacao : null, Array.isArray(b.pagamentos) ? b.pagamentos.map(p => p.detalhes || "") : null); } catch (_) {}
    try { const DV = dep.V; await require("./_mfsync").vendaLocalUma({ ...DV, status: DV.status || st }, id, { clienteNome: DV.clienteNome, vendedorNome: DV.vendedorNome, tipoVendaNome: DV.tipoVendaDescricao, tipoEntregaNome: DV.tipoEntregaDescricao, formaNome: fid => ((DV.pagamentos || []).find(p => +p.formaPagamentoId === +fid) || {}).formaPagamentoDescricao || null }); } catch (e) { console.info("venda local:", e.message); }
    try { if (b.extra) await sv.extraSalva(id, b.extra); if (m.tipoVendaId != null) await sv.tipoLocalSalva(id, tipoEhReal(m.tipoVendaId) ? null : tipoNomeLocal(m.tipoVendaId)); if (m.vendedorId != null) await sv.vendedorLocalSalva(id, vendedorEhReal(m.vendedorId) ? null : vendedorNomeLocal(m.vendedorId)); if (Array.isArray(b.aparelhos)) await sv.aparelhosSalva(id, b.aparelhos, { clienteId: nova.clienteId, clienteNome: nova.clienteNome, vendedor: dep.V.vendedorNome }); } catch (e) { aviso += "Termo, canal ou aparelho da troca não salvaram: " + String(e.message).slice(0, 80) + ". "; }
    if (cx0.n !== cx1.n || Math.abs(cx0.soma - cx1.soma) > .01) aviso += `O caixa desta venda mudou (${cx0.n} → ${cx1.n} lançamentos, R$ ${cx0.soma.toFixed(2)} → R$ ${cx1.soma.toFixed(2)}). Confira no Mercado Fone. `;
    if (!cx0.n && st === "concluido") aviso += "Não deu para conferir o caixa: a venda é mais antiga que os últimos 300 lançamentos. ";
    // cópia do estoque para o banco só quando a edição mexeu em produto (antes rodava sempre: +3 a 5 s)
    let espelho = { ok: true, pulou: "estoque não mudou" };
    if (mudouEst) { try { espelho = await Promise.race([require("./_mfsync").espelhaEstoque(), new Promise((_, n) => setTimeout(() => n(new Error("demorou")), 15000))]); } catch (e) { espelho = { ok: false, erro: String(e.message || e).slice(0, 200) }; } }
    send(res, 200, { ok: true, id, aviso: aviso.trim(), espelho });
  } catch (e) { mcpErro(res, e); }
}
// Cancelar: troca o status e devolve os produtos ao estoque, porque essa troca sozinha não devolve
async function vendaCancelar(res, b) {
  try {
    const id = +b.id; if (!id) throw new McpError("valor", "Faltou a venda");
    const { ct, V } = await vendaAtual(id), cx0 = await caixaDaVenda(ct, id), est0 = await estLista();
    const r = parseMcp(await (await session(ct)).call("Editar_Venda_", { vendaTexto: "JSON:" + JSON.stringify({ ...V, id, status: "cancelada" }) })), txt = JSON.stringify(r);
    if (!(r && r.data && r.data.id) || /erro|error|falh/i.test(txt) && !/sucesso|success/i.test(txt)) throw new McpError("mercado_fone", "O Mercado Fone não confirmou: " + txt.slice(0, 200));
    const voltou = [], faltou = [];
    // 14/12 (Paulo): cancelou = iPhone e produtos voltam ao estoque DISPONÍVEIS PARA VENDA. iPhone vendido some da consulta do
    // Mercado Fone (quantidade 0): o cadastro vem do banco próprio (produtoLe), como no editar estoque.
    for (const i of V.itens || []) { const q = +i.quantidade || 1; let x = est0.find(z => +z.id === +i.produtoId); if (!x) { x = await require("./_sitevenda").produtoLe(+i.produtoId).catch(() => null); if (x && !(+x.quantidade > 0)) x.quantidade = 0; } if (!x) { faltou.push(i.produtoNome || i.produtoId); continue; } try { await ajusta(ct, { ...x, excluido: false, produtoDisponibilidadeId: 1, disponibilidade: "Disponível para venda", quantidade: (+x.quantidade || 0) + q }); voltou.push(i.produtoNome || i.produtoId); } catch (e) { faltou.push((i.produtoNome || i.produtoId) + " (" + String(e.message).slice(0, 60) + ")"); } }
    const cx1 = await caixaDaVenda(ct, id); let aviso = "";
    if (faltou.length) aviso += "Não voltaram ao estoque: " + faltou.join(", ") + ". Ajuste no Mercado Fone. ";
    if (cx1.n) aviso += `O dinheiro desta venda continua no caixa (${cx1.n} lançamento${cx1.n === 1 ? "" : "s"}, R$ ${cx1.soma.toFixed(2)}). Faça o estorno no Mercado Fone. `;
    else if (!cx0.n) aviso += "Confira o caixa no Mercado Fone: não deu para ver os lançamentos desta venda. ";
    send(res, 200, { ok: true, id, voltou, aviso: aviso.trim() });
  } catch (e) { mcpErro(res, e); }
}

async function vendaCriar(res, b) {
  try {
    const n = v => Math.round((+String(v == null ? "" : v).replace(",", ".") || 0) * 100) / 100, ok = (L, id) => L.some(x => x[0] === +id);
    if (!+b.clienteId) throw new McpError("valor", "Escolha o cliente");
    if (!ok(VENDA_OPCOES.vendedores, b.vendedorId)) throw new McpError("valor", "Escolha o vendedor");
    if (!ok(VENDA_OPCOES.tipos, b.tipoVendaId)) throw new McpError("valor", "Escolha o tipo de venda");
    const itens = (b.itens || []).map(i => { const q = Math.max(1, Math.round(+i.quantidade || 1)), vc = n(i.valorCliente), vu = n(i.valorUnitario || i.valorCliente), d = n(i.desconto);
      return { produtoId: +i.produtoId, quantidade: q, valorUnitario: vu, valorCliente: vc, desconto: d, valorTotal: Math.max(0, Math.round(((vc || vu) * q - d) * 100) / 100), observacao: i.observacao ? String(i.observacao).slice(0, 200) : null }; });
    if (!itens.length || itens.some(i => !i.produtoId || i.valorCliente < 0)) throw new McpError("valor", "Coloque pelo menos um produto");
    const pagamentos = (b.pagamentos || []).map(p => ({ formaPagamentoId: +p.formaPagamentoId, valor: n(p.valor), parcela: p.parcela ? String(p.parcela) : null, detalhes: p.detalhes ? String(p.detalhes).slice(0, 200) : null, diaVencimento: null, caixaId: null, produtoId: null }));
    if (pagamentos.some(p => !ok(VENDA_OPCOES.formas, p.formaPagamentoId) || p.valor <= 0)) throw new McpError("valor", "Confira os pagamentos");
    pagamentos.forEach(formaReal);
    const total = Math.round(itens.reduce((s, i) => s + i.valorTotal, 0) * 100) / 100, pago = Math.round(pagamentos.reduce((s, p) => s + p.valor, 0) * 100) / 100;
    if (b.status !== "orcamento" && Math.abs(total - pago) > 0.01) throw new McpError("valor", `Pagamentos (R$ ${pago.toFixed(2)}) não fecham com o total (R$ ${total.toFixed(2)})`);
    const agora = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());
    const venda = { dataVenda: /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(b.dataVenda || "") ? String(b.dataVenda).replace("T", " ").slice(0, 16) + ":00" : agora,
      clienteId: +b.clienteId, vendedorId: vendedorParaMF(b.vendedorId), tipoVendaId: tipoParaMF(b.tipoVendaId), tipoEntregaId: entregaOk(b.tipoEntregaId), canalVendaId: canalId(b.extra, b.canalVendaId), naturezaOperacaoId: null,
      observacao: b.observacao ? String(b.observacao).slice(0, 500) : null, status: b.status === "orcamento" ? "orcamento" : "concluido", totalVenda: total, itens, pagamentos };
    // mesma venda (cliente, produtos, pagamentos) enviada de novo em 3 minutos: não cria outra
    const db = store(), marca = "vcria:" + require("crypto").createHash("sha256").update(JSON.stringify([venda.clienteId, venda.status, itens.map(i => [i.produtoId, i.quantidade, i.valorTotal]), pagamentos.map(p => [p.formaPagamentoId, p.valor])])).digest("hex").slice(0, 32);
    if (db) { const ja = await db.hget("vcria", marca).then(x => x ? JSON.parse(x) : null).catch(() => null);
      if (ja && Date.now() - ja.t < 180000) throw new McpError("valor", ja.id ? "Essa venda já foi salva agora há pouco (venda " + ja.id + "). Não salvei de novo para não duplicar." : "Essa venda foi enviada há menos de 3 minutos e o Mercado Fone ainda não respondeu. Confira na lista de vendas antes de salvar de novo, para não duplicar.");
      await db.hset("vcria", marca, JSON.stringify({ t: Date.now(), id: null })).catch(() => {});
      if (Math.random() < .1) db.hgetall("vcria").then(all => Promise.all(Object.entries(all || {}).filter(([, v]) => { try { return Date.now() - JSON.parse(v).t > 600000; } catch { return true; } }).map(([k]) => db.hdel("vcria", k)))).catch(() => {}); }
    // ferramenta CRIAR_VENDA do n8n (criada pelo Paulo em 31/10); a rota é a mesma "store", então Editar_Venda_ serve de reserva
    const ct = await session(cfg("CONTROLE_TOTAL")), nomes = global._ctNomes && global._ctNomes.length ? global._ctNomes : (global._ctNomes = (await ct.list().catch(() => [])).map(t => t.name));
    const r = parseMcp(await ct.call(nomes.includes("CRIAR_VENDA") ? "CRIAR_VENDA" : "Editar_Venda_", { vendaTexto: "JSON:" + JSON.stringify(venda) }));
    const txt = JSON.stringify(r), id = (r && r.data && r.data.id) || (txt.match(/"id"\s*:\s*"?(\d+)/) || [])[1];
    if (!id || /erro|error|falh/i.test(txt) && !/sucesso|success/i.test(txt)) { if (db) await db.hdel("vcria", marca).catch(() => {}); throw new McpError("mercado_fone", "O Mercado Fone não confirmou a venda: " + txt.slice(0, 250)); }
    if (db) await db.hset("vcria", marca, JSON.stringify({ t: Date.now(), id: +id })).catch(() => {});
    let aviso = "";
    // 14/12: tudo junto (Promise.all) em vez de uma por vez: a venda volta para a tela ~2 s mais rápido
    await Promise.all([
      (async () => { if (Array.isArray(b.aparelhos) && b.aparelhos.length && venda.status === "concluido") { try { await require("./_sitevenda").aparelhosSalva(+id, b.aparelhos, { clienteId: venda.clienteId, clienteNome: b.clienteNome, vendedor: (VENDA_OPCOES.vendedores.find(x => x[0] === venda.vendedorId) || [])[1] }); } catch (e) { aviso += " A venda salvou, mas o aparelho da troca não entrou no rastreio."; } } })(),
      (async () => { try { await require("./_sitevenda").obsSalva(+id, b.observacao || "", (b.pagamentos || []).map(p => p.detalhes || "")); } catch (e) { aviso += " A observação não salvou no Miami Phone."; } })(),
      (async () => { try { await require("./_sitevenda").marcaSite(+id); } catch (e) { aviso += " A etiqueta site não foi gravada."; } })(),
      (async () => { if (b.extra) { try { await require("./_sitevenda").extraSalva(+id, b.extra); } catch (e) { aviso += " Termo, canal ou modelo de venda não salvaram no Miami Phone."; } } })(),
      (async () => { try { await require("./_sitevenda").tipoLocalSalva(+id, tipoEhReal(b.tipoVendaId) ? null : tipoNomeLocal(b.tipoVendaId)); } catch (e) { aviso += " O tipo de venda próprio não salvou no Miami Phone."; } })(),
      (async () => { try { await require("./_sitevenda").vendedorLocalSalva(+id, vendedorEhReal(b.vendedorId) ? null : vendedorNomeLocal(b.vendedorId)); } catch (e) { aviso += " O vendedor próprio não salvou no Miami Phone."; } })(),
      (async () => {
    // grava a venda JÁ no banco próprio (cabeçalho + itens), pra ela aparecer na lista com o Valor certo na hora
    try {
      const vendedorNome = (VENDA_OPCOES.vendedores.find(x => x[0] === +b.vendedorId) || [])[1] || null;
      const tipoVendaNome = tipoEhReal(b.tipoVendaId) ? ((VENDA_OPCOES.tipos.find(x => x[0] === +b.tipoVendaId) || [])[1] || null) : tipoNomeLocal(b.tipoVendaId);
      await require("./_mfsync").vendaLocalUma(venda, +id, { clienteNome: b.clienteNome, vendedorNome, tipoVendaNome, formaNome: fid => ((FORMAS || []).find(x => +x.id === +fid) || {}).nome || ((VENDA_OPCOES.formas || []).find(x => x[0] === +fid) || [])[1] || null });
    } catch (e) {}
      })()
    ]);
    syncDepois(); // o sync completo depois reconcilia com o Mercado Fone
    send(res, 200, { ok: true, id: +id, total, aviso, resposta: txt.slice(0, 300) });
  } catch (e) { mcpErro(res, e); }
}

// Mudou o estoque no Mercado Fone: atualiza também o banco próprio antes de responder.
// O Mercado Fone manda: se o espelho falhar, a alteração continua valendo e a atualização da noite acerta o banco.
// soma/tira quantidade de um produto do estoque (Mercado Fone + espelho do Miami Phone), reaproveitando estoqueEditar
async function estDelta(id, delta) {
  const cap = { statusCode: 200, headers: {}, setHeader() {}, end(x) { this.corpo = x; } };
  await comEspelho(cap, c => estoqueEditar(c, { id, mud: { somar: delta } }));
  let j = {}; try { j = JSON.parse(cap.corpo || "{}"); } catch {}
  return cap.statusCode === 200 && !j.error ? { ok: true, id, delta } : { ok: false, id, delta, erro: (j.error && j.error.message) || "não ajustou" };
}
// troca: baixa de 1 unidade do produto entregue no lugar; se mudou o produto ou apagou a troca, o anterior volta
async function trocaEstoque(T, r, apagou) {
  const out = [], novo = apagou ? null : r.entregueId || null, antes = r.baixaAntes || null;
  if (antes === novo) return out;
  if (antes) out.push(await estDelta(antes, +1));
  let baixa = null;
  if (novo) { const x = await estDelta(novo, -1); out.push(x); if (x.ok) baixa = novo; }
  if (!apagou) await T.marcaBaixa(r.id, baixa).catch(() => {});
  return out;
}
async function comEspelho(res, fn, qual = "espelhaEstoque") {
  const cap = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(x) { this.corpo = x; } };
  await fn(cap);
  let corpo = cap.corpo;
  if (cap.statusCode === 200) {
    let espelho;
    try { espelho = await Promise.race([require("./_mfsync")[qual](), new Promise((_, n) => setTimeout(() => n(new Error("demorou")), 15000))]); }
    catch (e) { espelho = { ok: false, erro: String(e.message || e).slice(0, 200) }; }
    try { corpo = JSON.stringify({ ...JSON.parse(corpo), espelho }); } catch {}
  }
  res.statusCode = cap.statusCode;
  for (const [k, v] of Object.entries(cap.headers)) res.setHeader(k, v);
  res.end(corpo);
}

module.exports = async (req, res) => {
  // conector do Claude: entra pela chave do endereço, não pelo login
  if (new URL(req.url || "/", "http://x").searchParams.get("mcp") === "1") return require("./_mcp")(req, res, despacha);
  if (!(await requireAuth(req, res))) return;
  if (req.method !== "POST") return send(res, 405, { error: { code: "method", message: "Use POST" } });
  const b = await readBody(req).catch(() => ({}));
  // chaves API e endereço do conector do Claude abrem o sistema inteiro: só o dono (nem equipe, nem vendedor)
  if (/^(apiChave|mcpChave)/.test(String(b.op || "")) && await require("./_lib").soDono(req, res)) return;
  // vendedor (acesso APP): só as telas dele (venda, PDV, clientes, estoque, calculadora, meu relatório)
  if (b.op && /^(arteFotoSalva|arteFotoApaga|arteAutoSalva|apiChave|mcpChave|estoqueEditar|estExcluir|estRestaurar|estRemoverAparelho|estVoltarAparelho|estCadastrar|estProdutoNovo|modeloSalvar|modeloExcluir|vendedoresSalvar|osTecCadSalva|formasSalvar|listaSalvar|vendaCancelar|spVendaCancelar|trocaApagar|despesa|gaveta|npsCria|contaSalva|contaApaga|extratoImporta|peca|rastreio|osCriar|osSalvar|osCusto|osManut|osTec|cupomSalva|cupomApaga|reclApaga|reclMarca)/.test(b.op) && await require("./_lib").ehVendApp(req))
    return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente pode fazer isso." } });
  if (/^apiChave/.test(b.op)) {
    // chaves só são criadas e apagadas por quem entrou com a senha (nunca por outra chave)
    if (req._viaChave) return send(res, 403, { error: { code: "proibido", message: "Chave API não pode gerenciar chaves" } });
    const db = store(); if (!db) return send(res, 502, { error: { code: "redis", message: "Sem Redis" } });
    const { hashChave } = require("./_lib"), lista = async () => Object.values((await db.hgetall("api:chaves")) || {}).map(x => JSON.parse(x)).sort((a, c) => c.criado.localeCompare(a.criado));
    if (b.op === "apiChaves") return send(res, 200, { itens: await lista() });
    if (b.op === "apiChaveNova") { const nome = String(b.nome || "").trim().slice(0, 40); if (!nome) return send(res, 400, { error: { code: "valor", message: "Dê um nome para a chave (ex.: Planilha, n8n)" } }); if ((await lista()).length >= 20) return send(res, 400, { error: { code: "valor", message: "Limite de 20 chaves: apague alguma antes" } });
      const chave = "mpk_" + require("crypto").randomBytes(24).toString("base64url"), h = hashChave(chave), r = { id: h.slice(0, 12), nome, criado: new Date().toISOString(), ultimo: null, fim: chave.slice(-4) };
      await db.hset("api:chaves", h, JSON.stringify(r)); return send(res, 200, { chave, item: r }); }
    if (b.op === "apiChaveApaga") { const all = (await db.hgetall("api:chaves")) || {}, k = Object.keys(all).find(x => JSON.parse(all[x]).id === String(b.id)); if (!k) return send(res, 404, { error: { code: "nao_achado", message: "Chave não encontrada" } }); await db.hdel("api:chaves", k); return send(res, 200, { ok: true }); }
    return send(res, 400, { error: { code: "op", message: "Operação desconhecida" } });
  }
  if (b.op === "mcpChave") { try { const db = store(); if (!db) throw new Error("Sem Redis"); const m = require("./_mcp"); const k = b.novo ? await m.chaveNova(db) : (await m.chave(db)) || await m.chaveNova(db); const host = req.headers["x-forwarded-host"] || req.headers.host; return send(res, 200, { url: "https://" + host + "/mcp/" + k, ferramentas: m.FERRAMENTAS.length }); } catch (e) { return send(res, 502, { error: { code: "mcp", message: String(e.message).slice(0, 200) } }); } }
  b._assina = await require("./_lib").nomeAssinatura(req).catch(() => null);
  b._papel = require("./_lib").papelDe(req); // sempre do login (nunca do que veio no pedido)
  return despacha(res, b, await vendedorApp(req));
};
// todas as operações das telas; também usadas pelo conector do Claude (api/_mcp.js)
async function despacha(res, b, vendNome) {
  // sinal de "venda nova": o app confere este número a cada poucos segundos e, quando muda, relê as vendas na hora
  if (b.op === "vendasVer") { const db = store(); let v = 0; try { v = +(await db.hget("vendas", "ver")) || 0; } catch {} return send(res, 200, { v }); }
  if (/^(vendaCriar|spVendaSalvar|spVendaCancelar|vendaEditar|vendaCancelar|trocaSalvar|trocaApagar)$/.test(b.op || "")) {
    const fimOrig = res.end.bind(res);
    // marca o sinal ANTES de responder (a função na Vercel pode congelar depois da resposta)
    res.end = (...x) => { (async () => { if ((res.statusCode || 200) < 300) { try { const db = store(); if (db) await db.hset("vendas", "ver", String(Date.now())); } catch {} } fimOrig(...x); })(); return res; };
  }
  if (b.op === "estoqueEditar") return comEspelho(res, c => estoqueEditar(c, b));
  if (b.op === "estCatalogo") return estCatalogo(res, b);
  if (b.op === "modeloSalvar") return modeloSalvar(res, b);
  if (b.op === "modeloExcluir") return modeloExcluir(res, b);
  if (b.op === "estCadastrar") { delete b._modelo; return comEspelho(res, c => estCadastrar(c, b)); }
  if (b.op === "estProdutoLe") { try { const p = await require("./_sitevenda").produtoLe(b.id); return p ? send(res, 200, { ok: true, produto: p }) : send(res, 404, { error: { code: "nao_achado", message: "Produto não encontrado" } }); } catch (e) { return send(res, 502, { error: { code: "erro", message: String(e.message || e).slice(0, 200) } }); } }
  if (b.op === "estProdutoNovo") return comEspelho(res, c => estProdutoNovo(c, b));
  if (b.op === "estExcluir") return comEspelho(res, c => estExcluir(c, b));
  if (b.op === "estRestaurar") return comEspelho(res, c => estRestaurar(c, b));
  if (b.op === "estRemoverAparelho") return comEspelho(res, c => estRemoverAparelho(c, b));
  if (b.op === "estVoltarAparelho") return comEspelho(res, c => estVoltarAparelho(c, b));
  if (["vendaOpcoes", "vendaCriar", "vendaEditar", "spVendaSalvar", "formasSalvar", "vendedoresSalvar", "osSalvar", "listaSalvar"].includes(b.op)) await Promise.all([formasCarrega().catch(() => {}), vendedoresCarrega().catch(() => {}), listasCarrega().catch(() => {})]);
  // biblioteca de fotos das artes (modelo + cor -> PNG recortado no Blob), compartilhada entre app e site
  // artes geradas sozinhas para os seminovos do estoque (o app/site aberto gera no navegador e guarda aqui)
  // venda nova: o cliente veio de anúncio? (o WhatsApp marcou) → o app já escolhe "Trafego pago" no tipo de venda
  if (b.op === "origemCliente") {
    const db = store(), f8 = String(b.tel || "").replace(/\D/g, "").slice(-8); if (!db || f8.length < 8) return send(res, 200, { anuncio: false });
    const O = (await db.hgetall("origem:tel").catch(() => ({}))) || {}, k = Object.keys(O).find(x => x.endsWith(f8)); if (!k) return send(res, 200, { anuncio: false });
    let o = {}; try { o = JSON.parse(O[k]); } catch (_) {} if (o.via === "historico") return send(res, 200, { anuncio: false });
    return send(res, 200, { anuncio: true, nome: String(o.nome || o.titulo || "Anúncio").slice(0, 80), dia: o.dia || "" });
  }
  // reclamações / observações da semana (tela Equipe) — o gerente registra e pontua no alinhamento
  if (/^recl(Lista|Salva|Marca|Apaga)$/.test(b.op || "")) {
    const db = store(); if (!db) return send(res, 502, { error: { code: "redis", message: "Sem Redis" } });
    if (vendNome || !["gerente", "api", undefined].includes(b._papel)) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente." } });
    const id = String(b.id || "").replace(/[^\w-]/g, "").slice(0, 40);
    if (b.op === "reclSalva") { const txt = String(b.txt || "").trim().slice(0, 2000); if (!txt) return send(res, 400, { error: { code: "valor", message: "Escreva a observação." } });
      const nid = id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let velho = {}; if (id) { try { velho = JSON.parse(await db.hget("reclamacoes", id) || "{}"); } catch (_) {} }
      await db.hset("reclamacoes", nid, JSON.stringify({ ...velho, id: nid, txt, sobre: String(b.sobre || "Equipe toda").slice(0, 60), dia: /^\d{4}-\d{2}-\d{2}$/.test(b.dia || "") ? b.dia : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), autor: velho.autor || b._assina || "Paulo Cesar", em: velho.em || Date.now(), pontuada: !!velho.pontuada })); }
    if (b.op === "reclMarca" && id) { let r = null; try { r = JSON.parse(await db.hget("reclamacoes", id) || "null"); } catch (_) {} if (r) { r.pontuada = !!b.pontuada; r.pontuadaEm = r.pontuada ? Date.now() : null; await db.hset("reclamacoes", id, JSON.stringify(r)); } }
    if (b.op === "reclApaga" && id) await db.hdel("reclamacoes", id);
    const h = (await db.hgetall("reclamacoes").catch(() => ({}))) || {};
    return send(res, 200, { itens: Object.values(h).map(v => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean).sort((a, c) => (c.dia + c.em).localeCompare(a.dia + a.em)) });
  }
  // cupons: o gerente cria (código + produto + desconto); no PDV o vendedor escolhe e o produto entra na venda já com o desconto
  if (/^cupom(Lista|Salva|Apaga|Usa)$/.test(b.op || "")) {
    const L = require("./_lib"), db = store(); if (!db) return send(res, 502, { error: { code: "redis", message: "Sem Redis" } });
    const ger = !vendNome && ["gerente", "api", undefined].includes(b._papel);
    const cod = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30);
    const parse = h => Object.values(h || {}).map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
    if (b.op === "cupomSalva" || b.op === "cupomApaga") {
      if (!ger) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente cria e muda cupom." } });
      if (b.op === "cupomApaga") await db.hdel("cupons", cod(b.codigo));
      else {
        const c = cod(b.codigo), pid = +b.produtoId; if (!c || !pid) return send(res, 400, { error: { code: "valor", message: "Faltou o nome do cupom ou o produto." } });
        const tipo = ["total", "valor", "pct"].includes(b.tipo) ? b.tipo : "total", valor = Math.max(0, +b.valor || 0);
        if (tipo !== "total" && !(valor > 0)) return send(res, 400, { error: { code: "valor", message: "Coloque o valor do desconto." } });
        let velho = null; try { velho = JSON.parse(await db.hget("cupons", c) || "null"); } catch (_) {}
        if (b.novo && velho) return send(res, 409, { error: { code: "existe", message: "Já existe um cupom " + c + "." } });
        await db.hset("cupons", c, JSON.stringify({ codigo: c, produtoId: pid, produtoNome: String(b.produtoNome || "").slice(0, 120), tipo, valor: tipo === "pct" ? Math.min(100, valor) : valor, ativo: b.ativo !== false, criado: velho ? velho.criado : Date.now(), editado: Date.now() }));
      }
    }
    if (b.op === "cupomUsa") {
      const v = String(b.vendaId || "").replace(/\D/g, ""); if (!v) return send(res, 400, { error: { code: "valor", message: "Faltou a venda." } });
      const quem = b._assina || null;
      for (const u of (Array.isArray(b.usos) ? b.usos : []).slice(0, 10)) { const c = cod(u.codigo); if (c) await db.hset("cupons:uso", v + "|" + c, JSON.stringify({ codigo: c, vendaId: v, cliente: String(b.cliente || "").slice(0, 80), vendedor: String(b.vendedor || "").slice(0, 60), produto: String(u.produto || "").slice(0, 120), valor: +u.valor || 0, desconto: +u.desconto || 0, quem, em: Date.now() })); }
      return send(res, 200, { ok: true });
    }
    const cupons = parse(await db.hgetall("cupons").catch(() => ({}))).sort((a, c) => a.codigo.localeCompare(c.codigo));
    if (!ger) return send(res, 200, { cupons: cupons.filter(c => c.ativo) });
    const usos = parse(await db.hgetall("cupons:uso").catch(() => ({}))).sort((a, c) => c.em - a.em).slice(0, 300);
    return send(res, 200, { cupons, usos, gerente: true });
  }
  if (b.op === "arteAutoLista" || b.op === "arteAutoSalva") {
    const db = store(); if (!db) return send(res, 502, { error: { code: "redis", message: "Sem Redis" } });
    if (b.op === "arteAutoSalva") { const id = String(b.id || "").replace(/\D/g, ""), url = String(b.url || ""); if (!id || !/^https:\/\//.test(url)) return send(res, 400, { error: { code: "valor", message: "Faltou o produto ou a imagem" } });
      await db.hset("arte:auto", id, JSON.stringify({ id, url, modelo: String(b.modelo || "").slice(0, 80), cor: String(b.cor || "").slice(0, 60), gb: String(b.gb || "").slice(0, 20), bateria: String(b.bateria || "").slice(0, 5), preco: +b.preco || 0, assin: String(b.assin || "").slice(0, 200), temFoto: !!b.temFoto, em: Date.now() })); return send(res, 200, { ok: true }); }
    const h = (await db.hgetall("arte:auto").catch(() => ({}))) || {};
    return send(res, 200, { itens: Object.values(h).map(v => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean).sort((a, c) => c.em - a.em) });
  }
  if (b.op === "arteFotos" || b.op === "arteFotoSalva" || b.op === "arteFotoApaga") {
    const db = store(); if (!db) return send(res, 502, { error: { code: "redis", message: "Sem Redis" } });
    const ch = k => String(k || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim().slice(0, 80);
    if (b.op === "arteFotoSalva") { const modelo = ch(b.modelo).replace(/^IPHONE\s*/, ""), cor = ch(b.cor), url = String(b.url || ""); if (!modelo || !cor || !/^https:\/\//.test(url)) return send(res, 400, { error: { code: "valor", message: "Faltou modelo, cor ou a foto" } }); await db.hset("arte:fotos", modelo + "|" + cor, JSON.stringify({ modelo, cor, url, em: Date.now() })); }
    if (b.op === "arteFotoApaga") await db.hdel("arte:fotos", String(b.chave || ""));
    const h = (await db.hgetall("arte:fotos").catch(() => ({}))) || {};
    return send(res, 200, { fotos: Object.entries(h).map(([k, v]) => { try { return { chave: k, ...JSON.parse(v) }; } catch { return null; } }).filter(Boolean).sort((a, c) => (a.modelo + a.cor).localeCompare(c.modelo + c.cor)) });
  }
  if (b.op === "vendaOpcoes") return send(res, 200, { ...VENDA_OPCOES, formasInfo: FORMAS, vendedoresInfo: VENDEDORES, listasInfo: LISTA_INFO });
  if (b.op === "listaSalvar") return listaSalvar(res, b);
  if (b.op === "vendedoresSalvar") return vendedoresSalvar(res, b);
  if (b.op === "formasSalvar") return formasSalvar(res, b);
  if (b.op === "clienteBusca") return clienteBusca(res, b);
  // lista de Clientes aberta: traz os clientes do Mercado Fone na hora (no máx. 1 vez a cada 45 s), para o cadastro feito lá aparecer aqui
  if (b.op === "clientesSync") {
    const db = store(), ult = db ? +(await db.hget("sync:cli", "t").catch(() => 0)) || 0 : 0;
    if (Date.now() - ult < 45000) return send(res, 200, { ok: false, pulou: "recente" });
    if (db) await db.hset("sync:cli", "t", String(Date.now())).catch(() => {});
    try {
      const conta = async () => { const k = await require("./_mensagens").conecta(); try { return +(await k.query("select count(*)::int n from public.clientes")).rows[0].n; } finally { await k.end().catch(() => {}); } };
      const antes = await conta(), r = await require("./_mfsync").espelhaClientes(), depois = await conta();
      return send(res, 200, { ...r, novos: Math.max(0, depois - antes) });
    } catch (e) { return send(res, 200, { ok: false, erro: String(e.message || e).slice(0, 200) }); }
  }
  if (b.op === "clienteNovo") return comEspelho(res, c => clienteNovo(c, b), "espelhaClientes");
  if (b.op === "osCriar") return comEspelho(res, c => osCriar(c, b), "espelhaOs");
  if (b.op === "clienteEditar") return comEspelho(res, c => clienteEditar(c, b), "espelhaClientes");
  if (b.op === "vendaCarrega") return vendaCarrega(res, b);
  if (b.op === "trocaSalvar" || b.op === "trocaApagar") { try { const T = require("./_trocas"); const r = b.op === "trocaSalvar" ? await T.salvar(b) : await T.apagar(b); r.estoque = await trocaEstoque(T, r, b.op === "trocaApagar"); return send(res, 200, r); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  if (["despesaSalvar", "despesaPagar", "despesaApagar"].includes(b.op)) { try { const F = require("./_financas"); return send(res, 200, await ({ despesaSalvar: F.salvar, despesaPagar: F.pagar, despesaApagar: F.apagar })[b.op](b)); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  // gaveta, NPS, contas bancárias e extrato (api/_mfextra.js)
  if (["gavetaSalva", "gavetaApaga", "npsCria", "contaSalva", "contaApaga", "extratoImporta"].includes(b.op)) { try { const X = require("./_mfextra"), por = await require("./_lib").nomeAssinatura(req).catch(() => null); return send(res, 200, await ({ gavetaSalva: () => X.gavetaSalva(b, por), gavetaApaga: () => X.gavetaApaga(b), npsCria: () => X.npsCria(b, por), contaSalva: () => X.contaSalva(b), contaApaga: () => X.contaApaga(b), extratoImporta: () => X.extratoImporta(b) })[b.op]()); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  if (b.op === "pecaSalvar" || b.op === "pecaApagar") { try { const P = require("./_pecas"); return send(res, 200, b.op === "pecaSalvar" ? await P.salvar(b) : await P.apagar(b.id)); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  if (b.op === "rastreioCompleta") { try { return send(res, 200, await require("./_rastreio").completa(b.id, b)); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  if (b.op === "rastreioConserto") { try { return send(res, 200, await require("./_sitevenda").consertoSalva(b.id, b.valor)); } catch (e) { return send(res, e.code === "valor" ? 400 : 502, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 200) } }); } }
  // 20/12/2026 (Paulo): CUSTOS DAS OS — lista os serviços de cada OS para preencher o custo de uma vez (depois vira planilha)
  if (b.op === "osCustoLista" || b.op === "osCustoSalva") {
    try {
      const k = await require("./_mensagens").conecta();
      try {
        if (b.op === "osCustoSalva") {
          const id = +b.id, i = +b.i, c = Math.round(+String(b.custo).replace(",", ".") * 100) / 100;
          if (!id || !(i >= 0) || !isFinite(c) || c < 0 || c > 100000) return send(res, 400, { error: { code: "valor", message: "Custo inválido" } });
          const d = ((await k.query("select dados from public.os_extra where id_mf=$1", [id])).rows[0] || {}).dados;
          if (!d || !Array.isArray(d.servicos) || !d.servicos[i]) return send(res, 404, { error: { code: "nao_achado", message: "Serviço não encontrado nessa OS" } });
          const antes = +d.servicos[i].custo || 0; d.servicos[i].custo = c;
          await k.query("update public.os_extra set dados=$2, atualizado=now() where id_mf=$1", [id, JSON.stringify(d)]);
          return send(res, 200, { ok: true, antes, custo: c });
        }
        const R = (await k.query(`select e.id_mf::text id, o.codigo::text codigo, coalesce(o.cliente_nome, e.dados->'cli'->>'nome') cliente, o.dados->>'situacaoDescricao' situacao,
            left(coalesce(nullif(o.dados->>'dataFinalizacao',''), o.dados->>'dataCriacao', e.dados->>'dataCriacao'), 10) dia, coalesce(nullif(o.dados->>'tecnicoNome',''), nullif(e.dados->>'tecnico','')) tecnico, e.dados->'servicos' servicos
          from public.os_extra e left join public.ordens_servico o on o.id_mf = e.id_mf
          where jsonb_typeof(e.dados->'servicos') = 'array' and jsonb_array_length(e.dados->'servicos') > 0 and coalesce((e.dados->>'excluida')::boolean, false) = false
          order by e.id_mf desc`)).rows;
        const itens = []; R.forEach(r => (r.servicos || []).forEach((s, i) => itens.push({ id: r.id, i, codigo: r.codigo || r.id, cliente: r.cliente || "", situacao: r.situacao || "", dia: r.dia || "", tecnico: r.tecnico || "",
          servico: s.servico || "", cobranca: +s.cobranca || 0, desconto: +s.desconto || 0, custo: +s.custo || 0, taxa: +s.taxa || 0 })));
        return send(res, 200, { itens });
      } finally { await k.end().catch(() => {}); }
    } catch (e) { return send(res, 502, { error: { code: "erro", message: String(e.message || e).slice(0, 200) } }); }
  }
  // 22/12/2026 (Paulo): CADASTRO DE TÉCNICOS — a lista do campo "Técnico" da OS sai daqui (ativos). Nasce com os técnicos já usados nas OS.
  if (b.op === "osTecCad" || b.op === "osTecCadSalva") {
    try {
      const db = store(), limpa = L => { const v = new Set(); return (Array.isArray(L) ? L : []).map(x => ({ nome: String((x && x.nome) || "").trim().toUpperCase().slice(0, 60), ativo: !(x && x.ativo === false) })).filter(x => x.nome && !v.has(x.nome) && v.add(x.nome)).slice(0, 100); };
      if (b.op === "osTecCadSalva") { const itens = limpa(b.itens); await db.hset("os:tecnicos", "v", JSON.stringify(itens)); return send(res, 200, { ok: true, itens }); }
      let itens = JSON.parse((await db.hget("os:tecnicos", "v").catch(() => null)) || "null");
      if (!Array.isArray(itens)) {
        const k = await require("./_mensagens").conecta();
        try { itens = limpa((await k.query("select distinct upper(trim(dados->>'tecnico')) nome from public.os_extra where coalesce(trim(dados->>'tecnico'),'')<>'' order by 1")).rows); } finally { await k.end().catch(() => {}); }
      }
      return send(res, 200, { itens });
    } catch (e) { return send(res, 502, { error: { code: "erro", message: String(e.message || e).slice(0, 200) } }); }
  }
  // 20/12/2026 (Paulo): CONTROLE DE MANUTENÇÃO — iPhones da loja que foram para reparo (OS do cliente "REPARO LOJA" ou ligada a um produto do estoque),
  // como a planilha de Retorno. Situação do aparelho escolhida à mão: disponível pra venda / técnico / indisponível (fica só no banco próprio).
  // 20/12/2026 (Paulo): PAGAMENTO DO TÉCNICO — OS finalizadas no mês, por técnico, com o valor dele (a conta dos 40% é feita na tela, igual à OS)
  // e a marcação "pago" guardada no banco próprio (tecnico_pago). Não mexe no Mercado Fone.
  if (b.op === "osTecLista" || b.op === "osTecPaga") {
    try {
      const k = await require("./_mensagens").conecta();
      try {
        await k.query("create table if not exists public.tecnico_pago (id_mf text primary key, valor numeric, tecnico text, por text, pago_em timestamptz default now())");
        if (b.op === "osTecPaga") {
          const L = (Array.isArray(b.itens) ? b.itens : []).slice(0, 300).filter(x => +x.id > 0), por = b._assina || vendNome || null;
          if (!L.length) return send(res, 400, { error: { code: "valor", message: "Nenhuma OS" } });
          if (b.pago) for (const x of L) await k.query("insert into public.tecnico_pago (id_mf,valor,tecnico,por,pago_em) values ($1,$2,$3,$4,now()) on conflict (id_mf) do update set valor=excluded.valor, tecnico=excluded.tecnico, por=excluded.por, pago_em=now()", [String(+x.id), Math.round((+x.valor || 0) * 100) / 100, String(x.tecnico || "").slice(0, 80), por]);
          else await k.query("delete from public.tecnico_pago where id_mf = any($1::text[])", [L.map(x => String(+x.id))]);
          return send(res, 200, { ok: true, n: L.length });
        }
        const mes = /^\d{4}-\d{2}$/.test(String(b.mes || "")) ? b.mes : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7), dt = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "";
        const de = dt(b.de) || mes + "-01", ate = dt(b.ate) || mes + "-31";
        const R = (await k.query(`select o.id_mf::text id, o.codigo::text codigo, o.cliente_nome cliente, coalesce(o.dados->>'situacaoDescricao', o.situacao) situacao,
            coalesce(nullif(o.dados->>'tecnicoNome',''), nullif(e.dados->>'tecnico',''), 'Técnico não informado') tecnico, left(o.dados->>'dataCriacao',10) entrada, left(nullif(o.dados->>'dataFinalizacao',''),10) saida, o.dados->>'defeito' defeito, left(coalesce(nullif(o.dados->>'dataFinalizacao',''), o.dados->>'dataCriacao'),10) dia,
            e.dados ex, p.valor pago_valor, to_char(p.pago_em at time zone 'America/Sao_Paulo','DD/MM/YYYY') pago_em, p.por pago_por
          from public.ordens_servico o left join public.os_extra e on e.id_mf = o.id_mf left join public.tecnico_pago p on p.id_mf = o.id_mf::text
          where o.loja_id = 1 and coalesce(o.dados->>'situacaoId','1') <> '2' and coalesce(o.situacao,'') not ilike 'cancel%' and coalesce((e.dados->>'excluida')::boolean,false) = false
            and (o.situacao ilike 'finaliz%' or o.situacao ilike 'entreg%' or o.dados->>'situacaoDescricao' ilike 'finaliz%')
            and left(coalesce(o.dados->>'dataCriacao', e.dados->>'dataCriacao'),10) between $1 and $2
          order by o.codigo::int desc nulls last`, [de, ate])).rows;
        const { osMfDetalhe } = require("./_miami"); global._tecMf = global._tecMf || {};
        const falta = R.filter(r => !((r.ex || {}).servicos || []).length && !global._tecMf[r.id]).slice(0, 60);
        for (let i = 0; i < falta.length; i += 6) await Promise.all(falta.slice(i, i + 6).map(r => osMfDetalhe(r.id).then(d => { global._tecMf[r.id] = d || {}; }).catch(() => {})));
        const itens = R.map(r => {
          let ex = r.ex || {}; const mf = global._tecMf[r.id];
          if (!(ex.servicos || []).length && mf) ex = { servicos: (mf.servicos || []).map(s => ({ servico: s.servicoDescricao, custo: +s.valorCusto || 0, cobranca: +s.valorCobranca || 0, desconto: +s.desconto || 0, taxa: 0 })),
            pecas: (mf.produtos || []).map(p => ({ nome: p.produtoDescricao || p.descricao || "", custo: +p.valorCusto || 0, q: +p.quantidade || 1, venda: +p.valorUnitario || 0, desconto: 0, taxa: 0 })),
            pagamentos: (mf.financeiros || []).flatMap(f => (f.pagamentos || []).map(p => ({ nome: p.formaPagamentoDescricao || "", valor: +p.valorPagamento || 0, parc: +p.numeroParcela || 1, mov: "Receita", sit: "Pago" }))) };
          const ap = (ex.aparelhos || []).length ? ex.aparelhos : ((mf && mf.aparelhos) || []);
          return { id: r.id, codigo: r.codigo, cliente: r.cliente || "", tecnico: r.tecnico, dia: r.dia || "", entrada: r.entrada || "", saida: r.saida || "", defeito: r.defeito || "",
            aparelho: ap.map(a => a.descricao || a.modelo).filter(Boolean).join(", "), servicos: ex.servicos || [], pecas: ex.pecas || [], pagamentos: ex.pagamentos || [],
            pago: r.pago_valor != null, pagoValor: r.pago_valor != null ? +r.pago_valor : null, pagoEm: r.pago_em || "", pagoPor: r.pago_por || "" };
        });
        return send(res, 200, { mes, de, ate, itens });
      } finally { await k.end().catch(() => {}); }
    } catch (e) { return send(res, 502, { error: { code: "erro", message: String(e.message || e).slice(0, 200) } }); }
  }
  if (b.op === "osManutLista" || b.op === "osManutSalva") {
    try {
      const k = await require("./_mensagens").conecta();
      try {
        await k.query("create table if not exists public.manut_controle (id_mf text primary key, status text, obs text, por text, em timestamptz default now())");
        if (b.op === "osManutSalva") {
          const id = /^p[0-9]+$/.test(String(b.id || "")) ? String(b.id) : String(+b.id), st = b.status == null ? undefined : String(b.status), obs = b.obs == null ? undefined : String(b.obs).slice(0, 500);
          if (!(+id.replace("p", "") > 0) || (st !== undefined && !["", "disponivel", "tecnico", "indisponivel", "vendido"].includes(st))) return send(res, 400, { error: { code: "valor", message: "Situação inválida" } });
          const por = b._assina || vendNome || null;
          const antes = (await k.query("select status, obs from public.manut_controle where id_mf=$1", [id])).rows[0] || {};
          await k.query("insert into public.manut_controle (id_mf,status,obs,por,em) values ($1,$2,$3,$4,now()) on conflict (id_mf) do update set status=coalesce($2,manut_controle.status), obs=coalesce($3,manut_controle.obs), por=$4, em=now()", [id, st === undefined ? null : st, obs === undefined ? null : obs, por]);
          return send(res, 200, { ok: true, antes });
        }
        const R = (await k.query(`select o.id_mf::text id, o.codigo::text codigo, o.cliente_nome cliente, coalesce(o.dados->>'situacaoDescricao', o.situacao) situacao, coalesce(nullif(o.dados->>'tecnicoNome',''), nullif(e.dados->>'tecnico','')) tecnico,
            left(o.dados->>'dataCriacao',10) entrada, left(nullif(o.dados->>'dataFinalizacao',''),10) saida, o.dados->>'defeito' defeito, o.dados->>'diagnostico' diagnostico,
            e.dados ex, c.status, c.obs, c.por, to_char(c.em at time zone 'America/Sao_Paulo','DD/MM HH24:MI') em
          from public.ordens_servico o left join public.os_extra e on e.id_mf = o.id_mf left join public.manut_controle c on c.id_mf = o.id_mf::text
          where o.loja_id=$1 and coalesce(o.dados->>'situacaoId','1') <> '2' and coalesce(o.situacao,'') not ilike 'cancel%' and coalesce((e.dados->>'excluida')::boolean,false) = false
            and (o.cliente_nome ilike '%reparo loja%' or exists (select 1 from jsonb_array_elements(coalesce(e.dados->'aparelhos','[]'::jsonb)) ap where coalesce(ap->>'produtoId','') <> ''))
          order by o.codigo::int desc nulls last limit 300`, [require("./_lib").LOJA || 1])).rows;
        const { osMfDetalhe } = require("./_miami"); global._manutMf = global._manutMf || {};
        const falta = R.filter(r => !((r.ex || {}).aparelhos || []).length && !global._manutMf[r.id]).slice(0, 40);
        for (let i = 0; i < falta.length; i += 6) await Promise.all(falta.slice(i, i + 6).map(r => osMfDetalhe(r.id).then(d => { global._manutMf[r.id] = d || {}; }).catch(() => {})));
        const itens = R.map(r => {
          const ex = r.ex || {}, mf = global._manutMf[r.id] || {}, ap = (ex.aparelhos || []).length ? ex.aparelhos : (mf.aparelhos || []).map(a => ({ descricao: a.descricao, imei: a.imei }));
          const sv = (ex.servicos || []).length ? ex.servicos : (mf.servicos || []).map(s => ({ servico: s.servicoDescricao, custo: +s.valorCusto || 0 }));
          const custo = sv.reduce((a, s) => a + (+s.custo || 0) + (+s.taxa || 0), 0) + (ex.pecas || []).reduce((a, p) => a + (+p.custo || 0) * (+p.q || 1) + (+p.taxa || 0), 0);
          const fin = /finaliz|entreg/i.test(r.situacao || "");
          return { id: r.id, codigo: r.codigo, situacao: r.situacao || "", tecnico: r.tecnico || "", entrada: r.entrada || "", saida: r.saida || "",
            aparelho: ap.map(a => { const d = a.descricao || a.modelo || "", U = d.toUpperCase(); return [d, ...[a.gb, a.cor].filter(v => v && !U.includes(String(v).toUpperCase()))].filter(Boolean).join(" "); }).filter(Boolean).join(", ") || "",
            imei: ap.map(a => a.imei || a.serial).filter(Boolean).join(", "), produtoId: (ap.find(a => a.produtoId) || {}).produtoId || null,
            servico: sv.map(s => s.servico).filter(Boolean).join(" + ") || r.defeito || "", custo: Math.round(custo * 100) / 100,
            status: r.status != null ? r.status : (fin ? "" : "tecnico"), auto: r.status == null && !fin, obs: r.obs || "", por: r.por || "", em: r.em || "" };
        });
        // 22/12/2026 (Paulo): também os iPhones que estão em LABORATÓRIO no estoque (manutenção no sistema) sem OS ligada. id = "p"+produto.
        const jaTem = new Set(itens.map(x => String(x.produtoId || "")).filter(Boolean)), imeis = new Set(itens.flatMap(x => String(x.imei || "").split(", ")).filter(Boolean));
        const LAB = (await k.query(`select p.id_mf::text id, p.imei, p.dados d, c.status, c.obs, c.por, to_char(c.em at time zone 'America/Sao_Paulo','DD/MM HH24:MI') em
            from public.produtos p left join public.manut_controle c on c.id_mf = 'p' || p.id_mf::text
            where p.loja_id=$1 and p.quantidade > 0 and coalesce(p.dados->>'produtoDisponibilidadeId','1') = '2' order by p.id_mf desc limit 200`, [require("./_lib").LOJA || 1])).rows;
        for (const p of LAB) {
          const d = p.d || {}; if (jaTem.has(p.id) || (p.imei && imeis.has(p.imei))) continue;
          const nome = [d.aparelhoDescricao || String(d.descricao || "").split(" - ")[1] || "", d.gbDescricao, d.corDescricao].filter(Boolean).join(" ");
          itens.push({ id: "p" + p.id, codigo: "", estoque: true, situacao: "Laboratório (estoque)", tecnico: "", entrada: String(d.dataEntrada || "").slice(0, 10), saida: "",
            aparelho: nome, imei: p.imei || d.serialNumber || "", produtoId: +p.id, servico: "Sem OS aberta", custo: 0,
            status: p.status != null ? p.status : "tecnico", auto: p.status == null, obs: p.obs || "", por: p.por || "", em: p.em || "" });
        }
        return send(res, 200, { itens });
      } finally { await k.end().catch(() => {}); }
    } catch (e) { return send(res, 502, { error: { code: "erro", message: String(e.message || e).slice(0, 200) } }); }
  }
  if (b.op === "osSalvar") return comEspelho(res, c => osSalvar(c, b), "espelhaOs");
  if (b.op === "vendaCriar") return vendaCriar(res, b);
  if (b.op === "spVendaSalvar" || b.op === "spVendaCancelar" || b.op === "spVendaCarrega") return spVenda(res, b);
  if (b.op === "vendaEditar") return vendaEditar(res, b);
  if (b.op === "vendaCancelar") return comEspelho(res, c => vendaCancelar(c, b));
  const calls = Array.isArray(b.calls) ? b.calls.slice(0, 40) : [];
  const sessions = {}, fonte = require("./_fonte"), banco = fonte.sessao();
  // app do vendedor (acesso APP): só as vendas DELE e o estoque SEM custo; caixa/histórico bloqueados (filtro no servidor)
  const vend = vendNome || null;
  const VEND_OK = ["Consultar_Venda_Detalhe", "Consultar_Estoque", "Miami_Historico"];
  const results = await Promise.all(calls.map(async ({ server, tool, args }) => {
    try {
      const s = SERVERS[server];
      if (!s || !s.tools.includes(tool)) throw new McpError("not_allowed", `${server}/${tool} não liberado no app`);
      if (vend && server !== "MERCADO_FONE") throw new McpError("not_allowed", "Não liberado para o vendedor");
      if (vend && server === "MERCADO_FONE" && !VEND_OK.includes(tool)) throw new McpError("not_allowed", "Não liberado para o vendedor");
      const fv = p => vend && server === "MERCADO_FONE" ? filtraVendedor(tool, p, vend) : p;
      // leitura do app: SEMPRE do banco do Miami Phone (Mercado Fone → site → app), para o app mostrar o mesmo número do site.
      // Se o banco falhar, avisa o erro; não busca no Mercado Fone por fora.
      if (server === "MERCADO_FONE" && fonte.responde(tool)) {
        try { const payload = await banco.ler(tool, args); return { ok: true, payload: fv(FILTROS[tool] ? FILTROS[tool](payload) : payload), fonte: "banco" }; }
        catch (e) { console.error("fonte banco falhou:", tool, e.message); throw new McpError("banco", "O banco do Miami Phone não respondeu agora. Puxe para atualizar em instantes."); }
      }
      // mensagem do CRM do app: vai com o nome de quem está logado em cima
      if (tool === "DATACRAZY_conversation_send_message" && args && b._assina) args = { ...args, body: require("./_lib").assina(b._assina, args.body) };
      const c = cfg(server);
      if (!c) throw new McpError("server_not_connected", `${server} não configurado no servidor`);
      sessions[server] = sessions[server] || session(c);
      const sess = await sessions[server];
      const payload = await sess.call(tool, args);
      return { ok: true, payload: fv(FILTROS[tool] ? FILTROS[tool](payload) : payload) };
    } catch (e) {
      if (!(e instanceof McpError)) sessions[server] = null;
      return { ok: false, error: { code: e.code || "server_unavailable", message: e.message || String(e) } };
    }
  }));
  await banco.fim();
  send(res, 200, { results });
}

// Usado também pelo aviso de venda (api/push.js), que consulta o Mercado Fone direto do servidor
module.exports.cfg = cfg;
module.exports.clienteNovo = clienteNovo;
module.exports.comEspelho = comEspelho;
module.exports.filaMf = filaMf;
module.exports.session = session;
module.exports.coresTodas = coresTodas;

// Servidor local de teste: serve public/, roda as rotas de api/ e (com MOCK_MCP=1) simula os servidores MCP do n8n.
// Uso: APP_PASSWORD=teste DEV_DB_FILE=dev-db.json MOCK_MCP=1 node scripts/dev.js
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = +process.env.PORT || 3005;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png" };

if (process.env.MOCK_MCP) {
  process.env.MCP_MERCADO_FONE_URL = `http://localhost:${PORT}/mock-mcp/mf/sse`;
  process.env.MCP_DATACRAZY_URL = `http://localhost:${PORT}/mock-mcp/dc`;
  process.env.MCP_DATACRAZY_TOKEN = "tok-dc";
  process.env.MCP_CONTROLE_TOTAL_URL = `http://localhost:${PORT}/mock-mcp/mf/sse`;
  process.env.DATACRAZY_API_URL = `http://localhost:${PORT}/mock-dc-api`;
  process.env.DATACRAZY_API_TOKEN = "dc_teste";
}

/* ---------- MCP simulado (responde em SSE, como o n8n) ---------- */
const hoje = new Date().toISOString().slice(0, 10);
function mockTool(name, args) {
  // cadastro e estoque simulados: grava em memória e em DEV_MOCK_LOG para o teste conferir
  const G = global.MK || (global.MK = { qt: {}, novos: [], clientes: [], log: [], seq: 9000 });
  const anota = () => { G.log.push({ name, args }); if (process.env.DEV_MOCK_LOG) require("fs").writeFileSync(process.env.DEV_MOCK_LOG, JSON.stringify(G.log, null, 1)); };
  if (name === "MERCADO_FONE_-_Criar_Cliente") { anota(); for (const k of ["nome", "telefone", "cpfCnpj", "email", "dataNascimento", "observacao"]) if (!(k in args)) throw new Error("Required at " + k); const c = { id: ++G.seq, ...args }; G.clientes.push(c); return JSON.stringify({ data: { id: c.id, message: "ok" } }); }
  if (name === "Editar_Cliente") { anota(); const j = JSON.parse(String(args.clienteTexto).replace(/^JSON:/, "")); const c = G.clientes.find(x => x.id === j.id); if (c) Object.assign(c, j); return JSON.stringify({ data: { id: j.id, message: "ok" } }); }
  if (name === "Consultar_Cliente" && G.clientes.some(c => c.nome === args.nome)) return JSON.stringify([{ data: { totalItens: 1, itens: G.clientes.filter(c => c.nome === args.nome).map(({ telefoneSecundario, ...c }) => c) } }]);
  if (name === "Consultar_Ordem_de_Servico") return JSON.stringify({ data: { itens: Array.from({ length: (G.seq || 0) + 2 }, (_, i) => ({ id: i + 1, situacaoId: 1, defeito: "simulada" })) } });
  if (name === "CRIAR_ORDEM_DE_SERVI_O") { anota(); return JSON.stringify({ data: { id: ++G.seq, message: "Ordem de Serviço salva com sucesso" } }); }
  if (name === "Consultar_Venda_Completa") return JSON.stringify({ data: { id: +args.vendaId, dataVenda: "2026-11-01 15:30:00", clienteId: 9001, clienteNome: "CLIENTE SIMULADO", vendedorId: 24471, vendedorNome: "LIVIA", tipoVendaId: 38651, tipoVendaDescricao: "Indicação", tipoEntregaId: 2, observacao: "antes", totalVenda: 100, itens: [{ id: 1, produtoId: 2, produtoNome: "CAPA", quantidade: 1, valorUnitario: 100, valorCliente: 100, desconto: 0, valorTotal: 100 }], pagamentos: [{ formaPagamentoId: 25415, valor: 100 }] } });
  if (name === "Consultar_Caixa_Todos") return JSON.stringify({ data: { totalItens: 1, itens: [{ dataTransacao: "2026-11-01 15:30:00", valor: 100, formaPagamentoDescricao: "PIX", origem: "Vendas", observacao: "Venda #" + (global.MK && global.MK.vidCx || 0) }] } });
  if (name === "CRIAR_VENDA" || name === "Editar_Venda_") { anota(); return JSON.stringify({ data: { id: ++G.seq, message: "sucesso" } }); }
  if (name === "MERCADO_FONE_-_Editar_Modelo" || name === "MERCADO_FONE_-_Excluir_Modelo") { anota(); return JSON.stringify({ success: true }); }
  if (name === "MERCADO_FONE_-_Criar_Modelo") { anota(); return JSON.stringify({ data: { id: ++G.seq, message: "ok" } }); }
  if (name === "MERCADO_FONE_-_Cadastrar_iPhone") { anota(); const p = JSON.parse(args.produtoJson), id = ++G.seq; G.novos.push({ ...p, id, excluido: false }); return JSON.stringify({ data: { id, message: "Produto salvo com sucesso" } }); }
  if (name === "MERCADO_FONE_-_Ajustar_Quantidade") { anota(); const p = JSON.parse(args.produtoJson); if (p.flagTipoFornecedor == null) throw new Error("422 flagTipoFornecedor obrigatorio"); G.qt[p.id] = p; return JSON.stringify({ success: true }); }
  const base = mockToolBase(name, args);
  if (name === "Consultar_Estoque") { const j = JSON.parse(base); j.data.itens = j.data.itens.map(x => x.id === 2 ? { aparelhoId: 500, aparelhoDescricao: x.descricao, tipoProdutoId: 77, categoriaId: 1, subCategoriaId: 2, marcaId: 3, ...x } : x).concat(G.novos).map(x => (x.id in G.qt ? { ...x, ...G.qt[x.id] } : x)).filter(x => +x.quantidade > 0); return JSON.stringify(j); }
  return base;
}
function mockToolBase(name, args) {
  if (name === "Consultar_Venda_Detalhe") {
    const itens = [];
    for (let d = args.dataVendaInicial; d <= args.dataVendaFinal; d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)) {
      // a venda de hoje sai com a hora de agora, para testar o aviso de venda
      const hora = d === hoje ? new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) : "14:01:00";
      itens.push({ vendaId: +d.replace(/-/g, ""), quantidade: 1, valor: 5732.63, valorCliente: 6299, valorCusto: 5000, desconto: 0, valorTotal: 5732.63, lucro: 732.63, dataVenda: d + " " + hora, statusVenda: "concluido", dataEntrada: "2026-10-11", clienteId: 777, clienteNome: "TESTE DA SILVA", imei1: "350000000000001", serialNumber: "FAKESERIAL1", tipoProdutoDescricao: "IPHONE", aparelhoDescricao: "IPHONE 16 PRO MAX", gbDescricao: "256GB", corDescricao: "TITÂNIO PRETO", estadoProdutoDescricao: "SEMINOVO", vendedorNome: "LIVIA", tipoVendaDescricao: "Indicação", clienteNome: "TESTE" });
      itens.push({ vendaId: +d.replace(/-/g, ""), quantidade: 1, valor: 30, valorCliente: 30, valorCusto: 5, desconto: 30, valorTotal: 0, lucro: -5, dataVenda: d + " 14:01:00", statusVenda: "concluido", tipoProdutoDescricao: "CAPA", aparelhoDescricao: "CAPA SPACE IPHONE 16 PRO MAX", vendedorNome: "LIVIA", tipoVendaDescricao: "Indicação" });
    }
    return JSON.stringify([{ data: { totalItens: 1819, itens } }]);
  }
  // nota fiscal: venda completa e cadastro do cliente (dados falsos)
  if (name === "Consultar_Vendas") {
    const itens = [];
    for (let i = 0; i < 20; i++) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); itens.push({ id: +d.replace(/-/g, ""), dataVenda: d + " 14:01:00", status: i === 0 ? "orcamento" : "concluido", totalVenda: 6299, clienteId: 777, clienteNome: "TESTE DA SILVA", cliente: { nome: "TESTE DA SILVA", cpf: "000.000.000-00", telefone: "(12) 90000-0000", email: null, rua: "Rua Teste" }, vendedorNome: "LIVIA", itens: [] }); }
    return JSON.stringify([{ data: { totalItens: itens.length, itens } }]);
  }
  if (name === "Consultar_clientes_Todos") return JSON.stringify({ data: { itens: args.page > 1 ? [] : [{ id: 10592266, nome: "TESTE APP APAGAR CLIENTE", telefone: "129", email: "antigo-sem-arroba", cpfCnpj: "123" }] } });
  if (name === "Consultar_Cliente") {
    const todos = [{ id: 777, nome: "TESTE DA SILVA", cpfCnpj: "000.000.000-00", cep: "11600-000", rua: "Rua Teste", numero: "10", bairro: "Centro", cidade: "São Sebastião", estado: "SP", telefone: "(12) 90000-0000", email: null }, { id: 1, nome: "OUTRO", cep: null }];
    return JSON.stringify([{ data: { totalItens: 476, itens: todos.filter(x => !args.nome || x.nome.includes(String(args.nome).toUpperCase())) } }]);
  }
  if (name === "Consultar_FluxoCaixa") {
    // Mesmo formato do Mercado Fone: uma linha por forma de pagamento, com o número da venda na observação
    const itens = [];
    for (let i = 0; i < 20; i++) {
      const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), vid = +d.replace(/-/g, "");
      if (i % 3 === 0) itens.push({ dataTransacao: d, valor: 2000, formaPagamentoDescricao: "APARELHO", origem: "Vendas", observacao: "Venda #" + vid + " para: TESTE" });
      itens.push({ dataTransacao: d, valor: i % 3 === 0 ? 1732.63 : 3732.63, formaPagamentoDescricao: "PIX", origem: "Vendas", observacao: "Venda #" + vid + " para: TESTE" });
      itens.push({ dataTransacao: d, valor: 2000, formaPagamentoDescricao: "PARCELAMENTO VISA", origem: "Vendas", observacao: "Venda #" + vid + " para: TESTE" });
    }
    return JSON.stringify({ data: { totalItens: itens.length, itens } });
  }
  if (name === "Consultar_Estoque") {
    return JSON.stringify({ data: { totalItens: 2, itens: [
      { id: 1, tipoProdutoDescricao: "IPHONE", disponibilidade: "Disponível para venda", excluido: false, quantidade: 1, valorCusto: 4000, valorVenda: 4790, valorVenda2: 5290, dataEntrada: "2026-09-01", aparelhoDescricao: "IPHONE 15", gbDescricao: "128GB", corDescricao: "PRETO", estadoProdutoDescricao: "SEMINOVO", saudeBateria: 88 },
      { id: 2, tipoProdutoDescricao: "CAPA", descricao: "CAPA MATCH IPHONE 16", disponibilidade: "Disponível para venda", excluido: false, quantidade: 30, valorCusto: 8, valorVenda: 79, dataEntrada: "2026-03-01", aparelhoDescricao: "CAPA MATCH IPHONE 16" }
    ] } });
  }
  // DataCrazy simulado para testar o CRM do app (responde "embrulhado" como o de verdade)
  const emb = o => JSON.stringify([{ type: "text", text: JSON.stringify(o) }]);
  const DCM = global.DCM || (global.DCM = {
    pipes: [{ id: "p1", name: "Vendas Loja" }, { id: "p2", name: "Lia" }],
    stages: { p1: [{ id: "s1", name: "Em negociação", index: 0, color: "#f90" }, { id: "s2", name: "Boleto", index: 1, color: "#0af" }, ...["Orçamento passado","Contato feito","Aguardando retorno","Fechamento","Pós-venda","Convertido","Perdido","Sem resposta","Retirada"].map((n, i) => ({ id: "x" + i, name: n, index: i + 2, color: "#888" }))], p2: [{ id: "s3", name: "Reativar", index: 0, color: "#8c4" }] },
    biz: [{ id: "b1", status: "in_process", total: 7199, stageId: "s1", stageName: "Em negociação", pipelineId: "p1", pipelineName: "Vendas Loja", leadId: "l1", leadName: "Cliente Teste", attendantName: "Lia", lastMovedAt: new Date(Date.now() - 3 * 864e5).toISOString() }],
    lead: { l1: { id: "l1", name: "Cliente Teste", phone: "5512999990000", notes: "Quer 17 Pro", attendant: { userId: "u1", name: "Lia" } } },
    msgs: [{ id: "m1", body: "Oi, ainda tem o 17 Pro?", received: true, createdAt: new Date(Date.now() - 20 * 60000).toISOString(), attachments: [] }],
    feitos: []
  });
  if (name === "DATACRAZY_pipeline_list") return emb({ data: DCM.pipes });
  if (name === "DATACRAZY_pipeline_stage_list") return emb({ data: DCM.stages[args.pipelineId] || [] });
  if (name === "DATACRAZY_attendant_list") return emb({ data: [{ userId: "u1", name: "Lia" }, { userId: "u2", name: "Luiz GDS" }, { userId: "u3", name: "Paulo Cesar" }] });
  if (name === "DATACRAZY_loss_reason_list") return emb({ data: [{ id: "r1", name: "Cliente decidiu postergar", requiredJustification: false }] });
  if (name === "DATACRAZY_lead_get") return emb(DCM.lead[args.id] || {});
  if (name === "DATACRAZY_lead_list") return emb({ data: Object.values(DCM.lead).filter(l => !args.search || l.name.toLowerCase().includes(String(args.search).toLowerCase()) || l.phone.includes(args.search)) });
  if (name === "DATACRAZY_lead_list_businesses") return emb({ data: DCM.biz.filter(b => b.leadId === args.id) });
  if (name === "DATACRAZY_conversation_get_by_lead") return emb(args.leadId === "l1" ? [{ id: "c1", leadId: "l1", attendants: [{ name: "Lia" }] }] : []);
  // conversas extras do dia (painel "Conversas de hoje"): insistência, preço sem resposta, conversa boa, cliente novo sem atendente
  const agoraMs = Date.now(), M = (min, received, body, att) => ({ id: "m" + min + (received ? "r" : "e"), createdAt: new Date(agoraMs - min * 60000).toISOString(), body, received, attachments: att || [] });
  const EXTRA = {
    c2: { nome: "Carlos Insistido", att: [{ name: "Luiz GDS" }], msgs: [M(200, false, "Oi Carlos! Aqui é o Luiz da Miami Place"), M(150, false, "Seu iPhone 12 entra na troca"), M(90, false, "Conseguiu ver?")] },
    c3: { nome: "Bruna Respondeu", att: [{ name: "Paulo Cesar" }], msgs: [M(120, false, "Oi Bruna, aqui é o Paulo"), M(100, true, "Oi! Quanto fica o 15 Pro?"), M(97, false, "R$ 4.299 seminovo"), M(60, true, "Fechado, passo aí")] },
    c4: { nome: "Diego Esperando", att: [{ name: "Luiz GDS" }], msgs: [M(300, false, "Bom dia Diego"), M(45, true, "quanto tá o 16 pro max?"), M(44, true, "parcela em 12x?")] },
    c5: { nome: "Ana Nova", att: [], msgs: [M(6, true, "oi, vocês têm capinha do 13?")] },
    c6: { nome: "Leo Áudio", att: [{ name: "Lia" }], msgs: [M(30, false, "Oi Leo, aqui é a Lívia"), M(20, true, "", [{ type: "AUDIO", url: "" }]), M(18, false, "Te mando as fotos já")] }
  };
  if (name === "DATACRAZY_conversation_messages_list" && EXTRA[args.id]) return emb(EXTRA[args.id].msgs.slice().reverse());
  if (name === "DATACRAZY_conversation_messages_list") return emb(DCM.msgs.slice().reverse());
  if (name === "DATACRAZY_conversation_list") { const base = [{ id: "c1", leadId: "l1", contactName: "Cliente Teste", contactId: "5512999990000", lastMessageDate: DCM.msgs[DCM.msgs.length - 1].createdAt, lastMessageBody: DCM.msgs[DCM.msgs.length - 1].body, attendants: [{ name: "Lia" }], instanceId: "6a6cc719c9e62c85f261f39a" }];
    for (const [id, c] of Object.entries(EXTRA)) { const u = c.msgs[c.msgs.length - 1]; base.push({ id, leadId: null, contactName: c.nome, contactId: "55129999" + id, lastMessageDate: u.createdAt, lastMessageBody: u.body, attendants: c.att, instanceId: "6a6cc719c9e62c85f261f39a" }); }
    const st = args.status, lista = st === "waiting" ? base.filter(c => { const m = c.id === "c1" ? DCM.msgs[DCM.msgs.length - 1] : EXTRA[c.id].msgs[EXTRA[c.id].msgs.length - 1]; return m.received; }) : base;
    return emb({ count: lista.length, data: lista }); }
  if (name === "DATACRAZY_business_move_stage") { const b = DCM.biz.find(x => x.id === args.id); const s = Object.values(DCM.stages).flat().find(x => x.id === args.destinationStageId); if (b && s) { b.stageId = s.id; b.stageName = s.name; } DCM.feitos.push("mover"); return emb({ ok: true }); }
  if (name === "DATACRAZY_business_won") { DCM.biz.find(x => x.id === args.id).status = "won"; DCM.feitos.push("ganho"); return emb({ ok: true }); }
  if (name === "DATACRAZY_business_lose") { DCM.biz.find(x => x.id === args.id).status = "lost"; DCM.feitos.push("perdido"); return emb({ ok: true }); }
  if (name === "DATACRAZY_business_update_total") { DCM.biz.find(x => x.id === args.id).total = args.total; DCM.feitos.push("valor"); return emb({ ok: true }); }
  if (name === "DATACRAZY_business_update_attendant" || name === "DATACRAZY_lead_update_attendant") { DCM.feitos.push("vendedor"); return emb({ ok: true }); }
  if (name === "DATACRAZY_lead_update_notes") { DCM.lead[args.id].notes = args.notes; DCM.feitos.push("notas"); return emb({ ok: true }); }
  if (name === "DATACRAZY_conversation_send_message") { DCM.msgs.push({ id: "m" + Date.now(), body: args.body, received: false, createdAt: new Date().toISOString(), attachments: [] }); DCM.feitos.push("mensagem"); return emb({ ok: true }); }
  if (name === "DATACRAZY_lead_create") { const id = "l" + Date.now(); DCM.lead[id] = { id, name: args.name, phone: String(args.phone || "").replace(/\D/g, ""), notes: "" }; DCM.feitos.push("lead"); return emb(DCM.lead[id]); }
  if (name === "DATACRAZY_business_create") { const s = Object.values(DCM.stages).flat().find(x => x.id === args.stageId); const p = DCM.pipes.find(pp => (DCM.stages[pp.id] || []).some(x => x.id === args.stageId)); const b = { id: "b" + Date.now(), status: "in_process", total: 0, stageId: s.id, stageName: s.name, pipelineId: p.id, pipelineName: p.name, leadId: args.leadId, leadName: DCM.lead[args.leadId].name, attendantName: "", lastMovedAt: new Date().toISOString() }; DCM.biz.push(b); DCM.feitos.push("negocio"); return emb(b); }
  if (name === "DATACRAZY_feitos") return emb({ feitos: DCM.feitos });
  if (name === "DATACRAZY_business_list_by_stage" && /^s\d$/.test(args.stageId || "")) { const L = DCM.biz.filter(b => b.stageId === args.stageId && b.status === "in_process"); return emb({ data: L, count: L.length }); }
  if (name === "DATACRAZY_business_list_by_stage") {
    return JSON.stringify({ data: [{ leadName: "Cliente " + args.stageId.slice(0, 4), total: 6000, attendantName: "Luiz", lastMovedAt: "2026-10-20T10:00:00Z", stageName: "x", pipelineName: "y" }], total: 6000, count: 1 });
  }
  return null;
}
function mockMcp(req, res, body) {
  if (req.url.startsWith("/mock-mcp/dc") && req.headers.authorization !== "Bearer tok-dc") { res.writeHead(401); return res.end("unauthorized"); }
  const m = JSON.parse(body || "{}");
  if (m.id == null) { res.writeHead(202); return res.end(); }
  let result;
  if (m.method === "initialize") result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "mock" } };
  else if (m.method === "tools/call") {
    const t = mockTool(m.params.name, m.params.arguments);
    result = t == null ? { isError: true, content: [{ type: "text", text: "ferramenta desconhecida" }] } : { content: [{ type: "text", text: t }] };
  }
  res.writeHead(200, { "Content-Type": "text/event-stream", "Mcp-Session-Id": "sess-1" });
  res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: m.id, result })}\n\n`);
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/mock-mcp/")) {
    let b = ""; for await (const c of req) b += c; return mockMcp(req, res, b);
  }
  // API do DataCrazy simulada (áudio/foto no chat): baixa o arquivo do link, como o DataCrazy faz, e põe na conversa c1
  if (u.pathname.startsWith("/mock-dc-api/")) {
    let b = ""; for await (const c of req) b += c;
    // criar lead (ficha de contato novo)
    if (req.method === "POST" && u.pathname === "/mock-dc-api/leads") { mockTool("DATACRAZY_pipeline_list", {}); const j = JSON.parse(b || "{}"), idn = "lnovo" + Date.now(); global.DCM.lead[idn] = { id: idn, name: j.name, phone: j.phone }; res.writeHead(201, { "Content-Type": "application/json" }); return res.end(JSON.stringify(global.DCM.lead[idn])); }
    if (req.method === "GET") {
      if (req.headers.authorization !== "Bearer dc_teste") { res.writeHead(401); return res.end("{}"); }
      const des = t => { let x = JSON.parse(t); if (Array.isArray(x) && x[0] && x[0].type === "text") x = JSON.parse(x[0].text); return x; };
      // leads (ficha do cliente)
      if (u.pathname.startsWith("/mock-dc-api/leads")) {
        mockTool("DATACRAZY_pipeline_list", {}); const L = global.DCM.lead, js = o => { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(o)); };
        const b = /^\/mock-dc-api\/leads\/([^/]+)\/businesses/.exec(u.pathname), l = /^\/mock-dc-api\/leads\/([^/]+)$/.exec(u.pathname);
        if (b) return js({ data: L[b[1]] ? [{ id: "b1", stageId: "s1", leadId: b[1], status: "in_process", total: 6799, attendantId: "", updatedAt: new Date().toISOString() }] : [] });
        if (l) { if (!L[l[1]]) { res.writeHead(404); return res.end(JSON.stringify({ message: "not found" })); } return js(Object.assign({ image: "/icon-192.png", email: "teste@exemplo.com" }, L[l[1]])); }
        const q = (u.searchParams.get("search") || "").replace(/\D/g, "");
        return js({ data: Object.values(L).filter(x => q && String(x.phone).replace(/\D/g, "").includes(q)).map(x => Object.assign({ image: "/icon-192.png" }, x)) });
      }
      const m = /^\/mock-dc-api\/conversations\/([^/]+)\/messages/.exec(u.pathname);
      if (m) { const L = des(mockTool("DATACRAZY_conversation_messages_list", { id: decodeURIComponent(m[1]) })); res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ messages: L, histories: [] })); }
      const st = u.searchParams.get("filter[status]") || "all", r = des(mockTool("DATACRAZY_conversation_list", { status: st === "waiting" ? "waiting" : "opened" }));
      const data = (r.data || []).map(c => ({ id: c.id, name: c.contactName, isGroup: false, lastMessageDate: c.lastMessageDate, statuses: st === "waiting" ? ["waiting"] : [], attendants: (c.attendants || []).map(x => ({ name: x.name, userId: "" })), lastMessage: { body: c.lastMessageBody, received: true, attachments: [] }, contact: { name: c.contactName, contactId: c.contactId }, imageURL: c.id === "c3" ? "/icon-192.png" : null, instance: { id: c.instanceId } }))
        .filter(c => !u.searchParams.get("search") || (c.name + c.contact.contactId).toLowerCase().includes(u.searchParams.get("search").toLowerCase()))
        .sort((x, y) => Date.parse(y.lastMessageDate) - Date.parse(x.lastMessageDate));
      res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ count: data.length, data }));
    }
    if (req.headers.authorization !== "Bearer dc_teste") { res.writeHead(401); return res.end("{}"); }
    const j = JSON.parse(b || "{}"), at = (j.attachments || [])[0] || {};
    const r = await fetch(at.url).catch(() => null), tam = r && r.ok ? (await r.arrayBuffer()).byteLength : 0;
    if (!tam) { res.writeHead(400); return res.end(JSON.stringify({ message: "não consegui baixar o anexo" })); }
    if (global.DCM) global.DCM.msgs.push({ id: "m" + Date.now(), body: j.body || "", received: false, createdAt: new Date().toISOString(), attachments: [{ type: at.type, mimeType: at.mimeType, url: at.url }] });
    res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ id: "msg" + Date.now(), status: "SENT", baixou: tam }));
  }
  if (u.pathname.startsWith("/api/")) {
    const f = path.join(ROOT, "api", path.basename(u.pathname) + ".js");
    if (!fs.existsSync(f) || path.basename(f).startsWith("_")) { res.writeHead(404); return res.end(); }
    try { return await require(f)(req, res); } catch (e) { console.error(e); res.writeHead(500); return res.end(String(e)); }
  }
  let p = path.join(ROOT, "public", u.pathname === "/" ? "index.html" : path.normalize(u.pathname));
  if (!p.startsWith(path.join(ROOT, "public")) || !fs.existsSync(p)) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log("Gerência rodando em http://localhost:" + PORT));

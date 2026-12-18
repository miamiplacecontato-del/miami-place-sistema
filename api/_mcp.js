// Conector do Claude (MCP por HTTP): o Claude consulta e grava no Miami Phone.
// Endereço: https://sistema.miamiplace.com.br/mcp/<chave>. A chave fica no Redis (mcp:chave) e é trocada no Marketplace do site.
const { send, readBody, safeEq, store } = require("./_lib");

const VERSAO = "2025-06-18";
const obj = (props, req = []) => ({ type: "object", properties: props, required: req });
const S = d => ({ type: "string", description: d }), N = d => ({ type: "number", description: d }), A = (d, items) => ({ type: "array", description: d, items: items || { type: "object" } });
const MES = S("Mês no formato AAAA-MM (ex.: 2026-11)"), DIA = d => S(d + " no formato AAAA-MM-DD");

// leitura: consultas do banco próprio (api/_miami.js)
const leitura = (v, fix = {}) => async a => require("./_miami").miami({ ...a, ...fix, v });
// gravação: as mesmas operações das telas (api/tool.js)
const grava = op => async (a, despacha) => chama(despacha, { ...a, op });

const FERRAMENTAS = [
  ["painel_hoje", "Números de hoje da loja (vendas, ticket, estoque, OS).", obj({}), leitura("painel")],
  ["resumo_periodo", "Faturamento, lucro (custo e taxa de cartão descontados), vendas por forma de pagamento e por vendedor no período.", obj({ de: DIA("Data inicial"), ate: DIA("Data final") }, ["de", "ate"]), leitura("dash")],
  ["listar_vendas", "Lista vendas (Mercado Fone e site) com filtros. Status: concluido, orcamento, cancelada ou todos.", obj({ de: DIA("Data inicial"), ate: DIA("Data final"), forma: S("Forma de pagamento (ex.: APARELHO)"), modelo: S("Parte do nome do produto vendido"), serial: S("Serial ou IMEI: procura nos itens e na observação dos pagamentos"), cliente: S("Parte do nome do cliente"), vendedor: S("Nome exato do vendedor"), status: S("concluido | orcamento | cancelada | todos"), id: S("Número da venda"), data: DIA("Dia da venda"), produto: S("Parte do nome do produto"), limite: N("Máximo de linhas (padrão 100)") }), leitura("vendaslista")],
  ["ver_venda", "Venda completa: itens, custo e pagamentos com forma_id, parcela, detalhes (ex.: serial do aparelho da troca), valor_bruto (cobrado do cliente) e valor_liquido (caixa, sem a taxa do cartão).", obj({ id: N("Número da venda") }, ["id"]), async a => { await require("./_rastreio").garante(+a.id).catch(() => {}); return require("./_miami").miami({ ...a, v: "venda" }); }],
  ["buscar_clientes", "Procura clientes por nome, telefone, CPF ou e-mail.", obj({ nome: S("Parte do nome"), telefone: S("Telefone"), cpf: S("CPF/CNPJ"), email: S("E-mail"), limite: N("Máximo de linhas") }), leitura("clienteslista")],
  ["ver_cliente", "Ficha do cliente com as compras.", obj({ id: N("Código do cliente") }, ["id"]), leitura("cliente")],
  ["estoque", "Produtos em estoque. filtro: iphone, lab (laboratório), minimo (abaixo do mínimo) ou vazio para tudo.", obj({ filtro: S("iphone | lab | minimo | vazio"), q: S("Texto para procurar") }), leitura("estoque")],
  ["buscar_imei", "Histórico de um IMEI ou número de série (entrada e venda).", obj({ q: S("IMEI ou número de série") }, ["q"]), leitura("imei")],
  ["listar_os", "Ordens de serviço (as mais recentes).", obj({ q: S("Cliente, defeito ou número da OS") }), async a => { await require("./_rastreio").osFresco(store()).catch(() => {}); return require("./_miami").miami({ ...a, v: "os" }); }],
  ["ver_os", "Ordem de serviço com aparelhos, serviços, peças e pagamentos guardados no Miami Phone. aparelho_obs = aparelho encontrado pelo serial/IMEI na observação interna, com o código do produto.", obj({ id: N("Código interno da OS (id)") }, ["id"]), async a => { await require("./_rastreio").osFresco(store()).catch(() => {}); return require("./_miami").miami({ ...a, v: "osedita" }); }],
  ["fluxo_caixa", "Fluxo de caixa com período e página (valores líquidos, como entraram no caixa).", obj({ de: DIA("Data inicial"), ate: DIA("Data final"), forma: S("Forma de pagamento"), texto: S("Parte da observação"), limite: N("Linhas por página (até 500)"), pagina: N("Página, começa em 1") }), leitura("caixaperiodo")],
  ["caixa_do_mes", "Lançamentos do caixa no mês, com entradas, saídas e formas de pagamento.", obj({ mes: MES }, ["mes"]), leitura("caixa")],
  ["relatorio", "Relatórios do mês. tipo: clientes, vendedores, itens, resumo, aniver ou despesa.", obj({ tipo: S("clientes | vendedores | itens | resumo | aniver | despesa"), mes: MES }, ["tipo"]), leitura("rel")],
  ["rastreio_iphone", "Aparelhos que entraram na troca: de onde vieram, valor da troca, conserto, por quanto saíram e lucro limpo.", obj({}), leitura("rastreio")],
  ["opcoes_venda", "Códigos de vendedores, tipos de venda, entregas e formas de pagamento (use antes de criar ou editar venda).", obj({}), async (a, d) => chama(d, { op: "vendaOpcoes" })],
  ["abrir_venda_mercado_fone", "Carrega uma venda do Mercado Fone do jeito que a edição precisa (itens com id da linha, pagamentos, termo, canal).", obj({ id: N("Número da venda") }, ["id"]), grava("vendaCarrega")],
  ["salvar_venda_site", "Edita (editId obrigatório) uma venda antiga feita só no site (90000000+). Venda NOVA não é criada aqui: vai para o Mercado Fone e chega ao site pela cópia. status: concluido ou orcamento. Pagamentos precisam fechar com o total.", obj({ editId: N("Número da venda do site para editar (90000000+)"), clienteId: N("Código do cliente"), clienteNome: S("Nome do cliente"), vendedorId: N("Código do vendedor"), tipoVendaId: N("Código do tipo de venda"), tipoEntregaId: N("1 entrega, 2 retirada"), dataVenda: S("AAAA-MM-DD HH:MM (vazio = agora)"), status: S("concluido | orcamento"), observacao: S("Observação"), obsInterna: S("Observação interna"), canal: S("WhatsApp | Instagram | LOJA"), termo: S("lacr (lacrado) | semi (seminovo) | vazio = pelo produto"), itens: A("[{produtoId, quantidade, valorUnitario, valorCliente, desconto, observacao}]"), pagamentos: A("[{formaPagamentoId, valor, parcela, detalhes, aparelho:{modelo, serial, imei, cap, cor, bat} só na troca 25414}]") }, ["clienteId", "vendedorId", "tipoVendaId", "itens"]), grava("spVendaSalvar")],
  ["editar_venda_mercado_fone", "Edita venda do Mercado Fone. Sem itens/pagamentos, eles ficam como estão. Com itens, o estoque é acertado pela diferença. Use abrir_venda_mercado_fone antes e mantenha o id de cada linha.", obj({ id: N("Número da venda"), status: S("concluido | orcamento"), mud: { type: "object", description: "{clienteId, clienteNome, vendedorId, tipoVendaId, tipoEntregaId, dataVenda, observacao}" }, itens: A("[{id da linha, produtoId, quantidade, valorUnitario, valorCliente, desconto, observacao}]"), pagamentos: A("[{id, formaPagamentoId, valor, parcela, detalhes}]"), extra: { type: "object", description: "{termo: lacr|semi, canal, obsInt}" }, aparelhos: A("[{modelo, serial, imei, cap, cor, bat, valor}]") }, ["id", "status"]), grava("vendaEditar")],
  ["cancelar_venda", "Cancela venda e devolve o estoque. Venda do site (90000000+) é cancelada no Miami Phone; venda do Mercado Fone é cancelada lá (o dinheiro continua no caixa do Mercado Fone).", obj({ id: N("Número da venda") }, ["id"]), async (a, d) => chama(d, { op: +a.id >= 90000000 ? "spVendaCancelar" : "vendaCancelar", id: +a.id })],
  ["criar_cliente", "Cadastra cliente no Mercado Fone.", obj({ nome: S("Nome completo"), telefone: S("Telefone com DDD"), cpfCnpj: S("CPF/CNPJ"), email: S("E-mail"), dataNascimento: DIA("Nascimento"), observacao: S("Observação"), genero: S("Masculino | Feminino | Outro"), cep: S("CEP"), rua: S("Rua"), numero: S("Número"), bairro: S("Bairro"), cidade: S("Cidade"), estado: S("UF"), instagram: S("Instagram"), profissao: S("Profissão") }, ["nome", "telefone"]), grava("clienteNovo")],
  ["editar_cliente", "Atualiza o cadastro do cliente (mande o cadastro completo; campo vazio apaga).", obj({ id: N("Código do cliente"), nomeAtual: S("Nome atual (acha mais rápido)"), nome: S("Nome"), telefone: S("Telefone"), cpfCnpj: S("CPF/CNPJ"), email: S("E-mail"), dataNascimento: DIA("Nascimento"), genero: S("Masculino | Feminino | Outro"), cep: S("CEP"), rua: S("Rua"), numero: S("Número"), bairro: S("Bairro"), cidade: S("Cidade"), estado: S("UF"), observacao: S("Observação") }, ["id", "nome", "telefone"]), grava("clienteEditar")],
  ["salvar_os", "Cria (sem id) ou edita (com id) ordem de serviço. Dados gerais vão ao Mercado Fone; aparelhos, serviços, peças, checklists e pagamentos ficam no Miami Phone (em extra). Peças baixam o estoque pela diferença; situacaoId 2 (cancelada) devolve.", obj({ id: N("id da OS para editar"), clienteId: N("Código do cliente"), situacaoId: N("1 em andamento, 3 finalizado, 2 cancelado"), vendedorId: N("Código do vendedor"), defeito: S("Relato do cliente"), diagnostico: S("Laudo técnico"), solucao: S("Solução"), observacao: S("Observação"), observacaoInterna: S("Observação interna"), dataCriacao: DIA("Data de criação (OS nova sem data usa agora)"), tecnicoId: N("id do técnico no Mercado Fone, se souber"), dataPrevisao: DIA("Previsão"), dataFinalizacao: S("AAAA-MM-DD HH:MM"), snAparelhoEntregue: N("0 ou 1"), snMostrarSenhaRecibo: N("0 ou 1"), canal: S("LOJA ..."), tipoOs: S("Celular ..."), extra: { type: "object", description: "{tecnico, prioridade, termoEntrada, termoSaida, natureza, codigo, tags, aparelhos:[{produtoId (código do produto no estoque: liga a OS ao aparelho e o custo do conserto soma nele), descricao, modelo, imei, serial, gb, cor, marca, senha}], servicos:[{servico, checklist, desconto, custo, cobranca, taxa}], pecas:[{produtoId, nome, q, desconto, custo, venda, taxa}], checklists:[texto], pagamentos:[{formaId, nome, sit: Pago|Pendente, mov: Receita|Despesa, valor, parc}]} — mande tudo, substitui o que estava" } }, ["clienteId", "situacaoId"]), grava("osSalvar")],
  ["ajustar_estoque", "Muda um produto do estoque no Mercado Fone: quantidade (valor final) ou somar (+/−), valorCusto, valorVenda, situacao (1 disponível, 2 laboratório), imei, serialNumber, obs.", obj({ id: N("Código do produto"), mud: { type: "object", description: "{quantidade | somar, valorCusto, valorVenda, situacao, imei, imei2, serialNumber, obs}" } }, ["id", "mud"]), grava("estoqueEditar")],
  ["catalogo_estoque", "Modelos de iPhone e outros produtos (com id e opções), para usar em cadastrar_iphone.", obj({}), grava("estCatalogo")],
  ["cadastrar_iphone", "Dá entrada em aparelho no estoque do Mercado Fone e do Miami Phone. Pegue aparelhoId em catalogo_estoque. Não aceita IMEI ou serial repetido.", obj({ aparelhoId: N("id do modelo no catálogo"), gbId: N("id da memória em catalogo_estoque (gbs)"), corId: N("id da cor em catalogo_estoque (cores)"), imei: S("IMEI, 15 números"), imei2: S("IMEI 2"), serial: S("Número de série"), bateria: N("Saúde da bateria em %"), custo: N("Custo"), v1: N("Preço à vista"), v2: N("Valor 2 (parcelado)"), estadoId: N("24286 novo/lacrado, 24287 seminovo"), situacao: N("1 disponível para venda, 2 laboratório") }, ["aparelhoId", "gbId", "corId", "estadoId", "custo", "v1"]), grava("estCadastrar")],
  ["remover_aparelho", "Tira o aparelho do estoque sem apagar o histórico de vendas (fica com quantidade zero). Desfaz com voltar_aparelho.", obj({ id: N("Código do produto"), motivo: S("Por que está saindo do estoque") }, ["id", "motivo"]), grava("estRemoverAparelho")],
  ["voltar_aparelho", "Desfaz remover_aparelho: o aparelho volta ao estoque com quantidade 1.", obj({ id: N("Código do produto") }, ["id"]), grava("estVoltarAparelho")],
  ["completar_aparelho", "Completa serial, IMEI ou modelo de um aparelho do rastreio marcado sem_serial.", obj({ id: N("id do aparelho no rastreio"), serial: S("Número de série"), imei: S("IMEI, 15 números"), modelo: S("Modelo") }, ["id"]), grava("rastreioCompleta")],
  ["lancar_conserto", "Lança à mão o gasto com conserto de um aparelho do rastreio (entra no custo e no lucro limpo). id = id da linha em rastreio_iphone.", obj({ id: N("id do aparelho no rastreio"), valor: N("Valor em reais (0 apaga)") }, ["id", "valor"]), grava("rastreioConserto")]
];
// ---------- acesso a tudo ----------
const CONSULTAS = ["painel", "dash", "grafico", "rel", "vendaslista", "vendas", "venda", "clienteslista", "clientes", "clientestodos", "cliente", "estoque", "produtoficha", "vendidos", "imei", "os", "os1", "osedita", "osopcoes", "caixa", "caixaperiodo", "financeiro", "rastreio"];
const ROTAS = ["crm", "tool", "ads", "conversas", "dc", "caixa", "nota", "push", "db", "midia", "seed"];
const BLOQUEADAS = /^(mcpChave|apiChave)/; // chaves de acesso só com a senha, na tela
const GUIA = { consultas: CONSULTAS, rotas: {
  crm: "POST corpo {op}: mp (consultas), plano, hoje, tarefa, rodar, auto, auto_log, avaliacao, capi, capi_cfg, capi_rodar, ferramentas, mpEspelho, mpint, wh_add, wh_edit, wh_del, wh_test. GET query op=cron&sync=1 atualiza do Mercado Fone.",
  tool: "POST corpo {op}: estoqueEditar, estCatalogo, estCadastrar, estProdutoNovo, estExcluir, estRestaurar, estRemoverAparelho, estVoltarAparelho, vendaOpcoes, clienteBusca, clienteNovo, clienteEditar, osCriar, osSalvar, vendaCarrega, vendaCriar, vendaEditar, vendaCancelar, spVendaSalvar, spVendaCarrega, spVendaCancelar, rastreioConserto, rastreioCompleta.",
  ads: "GET query per=hoje|ontem|7d|mes (campanhas). POST corpo {op}: criar, liga, orcamento, imagem, video, ia, ia_salva, ia_vendas, ia_licao, ia_esquece, ia_aplicou.",
  conversas: "GET: conversas do dia (query fresh=1 refaz).", dc: "GET query op=convs&status=all|waiting&skip=&q= (DataCrazy), op=msgs&id=, op=ficha&tel=, op=pipes, op=funis, op=quadro&pipe=, op=grupos, op=gmsgs&chat=, op=origens (de onde veio cada cliente). POST op=gsend&chat= {texto} manda no grupo.", crm_diana: "crm POST {op:\"diana\", acao}: tick (roda a fila), exec_manual {id,tel,nome,teste}, execs {id}, exec_parar {exec}, etiqueta {tel,tag,remover}, contato_ver {tel}, gancho_url {id} (endereço do webhook da automação).", ads_novos: "ads GET op=anuncios_retorno&p=mes|7d|30d|90d|mesant (retorno por anúncio), op=qualidade&p= (qualidade dos leads por anúncio), op=anuncio_conversa&tel=. POST {op:\"rastreio_refaz\"} refaz a marcação de origem.", caixa: "GET: histórico de retorno de caixa da planilha.", nota: "POST corpo {vid, recibo:true}: dados do recibo; {vid}: pedido de nota.", push: "POST corpo {op}: hist, prefs, test, check.", db: "Documentos salvos no app: GET query col; POST corpo {op: add|set|update|delete}."
}, externas: "ferramenta_externa: servidores MERCADO_FONE, CONTROLE_TOTAL, ESTOQUE e DATACRAZY. Sem ferramenta, lista as ferramentas do servidor." };
async function chamaRota(a) {
  const { Readable } = require("stream"), { cookieInterno } = require("./_lib"), rota = String(a.rota || "");
  if (!ROTAS.includes(rota)) throw new Error("Rota não liberada. Use: " + ROTAS.join(", "));
  const corpo = a.corpo || null; if (corpo && BLOQUEADAS.test(String(corpo.op || ""))) throw new Error("Chaves de acesso só são geridas na tela, com a senha");
  const q = new URLSearchParams(a.query && typeof a.query === "object" ? a.query : {}); q.delete("mcp"); q.delete("k");
  const metodo = String(a.metodo || (corpo ? "POST" : "GET")).toUpperCase(), txt = corpo ? JSON.stringify(corpo) : "";
  const req = Readable.from(txt ? [Buffer.from(txt)] : []); Object.assign(req, { method: metodo, url: "/api/" + rota + (q.toString() ? "?" + q : ""), headers: { cookie: cookieInterno(), host: "sistema.miamiplace.com.br", "content-type": "application/json" } });
  const pedacos = [], cap = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, write(x) { pedacos.push(Buffer.from(x)); return true; }, end(x) { if (x) pedacos.push(Buffer.from(x)); } };
  await require("./" + rota)(req, cap);
  const t = Buffer.concat(pedacos).toString("utf8"); let j; try { j = JSON.parse(t); } catch (_) { j = { texto: t.slice(0, 200000) }; }
  if (cap.statusCode >= 400) throw new Error((j.error && j.error.message) || "Erro " + cap.statusCode);
  return j;
}
async function externa(a) {
  const { session, cfg } = require("./tool"), c = cfg(String(a.servidor || "")); if (!c) throw new Error("Servidor não ligado: " + a.servidor);
  const s = await session(c); if (!a.ferramenta) return { ferramentas: (await s.list()).map(t => ({ nome: t.name, descricao: String(t.description || "").slice(0, 160) })) };
  const r = await s.call(String(a.ferramenta), a.argumentos || {}); try { return typeof r === "string" ? JSON.parse(r) : r; } catch (_) { return { texto: String(r) }; }
}
FERRAMENTAS.push(
  ["guia_sistema", "Mapa de tudo que o Miami Phone oferece: consultas, rotas e operações. Leia antes de usar consultar, chamar_sistema ou ferramenta_externa.", obj({}), async () => GUIA],
  ["consultar", "Qualquer consulta do banco do Miami Phone, com os parâmetros dela (veja guia_sistema).", obj({ consulta: { type: "string", enum: CONSULTAS }, parametros: { type: "object", description: "Parâmetros da consulta, ex.: {mes:'2026-11'}" } }, ["consulta"]), async a => { if (!CONSULTAS.includes(a.consulta)) throw new Error("Consulta desconhecida"); return require("./_miami").miami({ ...(a.parametros || {}), v: a.consulta }); }],
  ["chamar_sistema", "Executa qualquer função do sistema como o usuário logado: CRM, anúncios, conversas, notificações, recibo, documentos (veja guia_sistema). Grava de verdade: confirme com o usuário antes.", obj({ rota: { type: "string", enum: ROTAS }, metodo: S("GET ou POST (padrão: POST se tiver corpo)"), query: { type: "object", description: "Parâmetros do endereço" }, corpo: { type: "object", description: "Corpo do pedido, ex.: {op:'plano'}" } }, ["rota"]), chamaRota],
  ["ferramenta_externa", "Usa direto as ferramentas do Mercado Fone e do DataCrazy (n8n). Sem 'ferramenta', lista as disponíveis. Cada chamada gasta uma execução do n8n; as de gravação valem de verdade e algumas mandam mensagem a clientes: confirme com o usuário antes.", obj({ servidor: { type: "string", enum: ["MERCADO_FONE", "CONTROLE_TOTAL", "ESTOQUE", "DATACRAZY"] }, ferramenta: S("Nome da ferramenta"), argumentos: { type: "object", description: "Argumentos da ferramenta" } }, ["servidor"]), externa]
);
// ---- DIANA: central de automação/remarketing da Miami Place (mesmo conector) ----
FERRAMENTAS.push(
  ["diana_listar", "Lista as automações da DIANA (central de automação e remarketing da Miami Place): nome, categoria, se está ligada, nº de blocos e nº de disparos.", obj({}), async () => {
    const db = store(); if (!db) throw new Error("Sem banco"); const h = await db.hgetall("diana:autos").catch(() => ({})), log = await db.hgetall("diana:disparos").catch(() => ({}));
    const autos = Object.values(h || {}).map(r => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean).sort((a, c) => (a.criado || 0) - (c.criado || 0));
    return { itens: autos.map(a => { let l = null; try { l = JSON.parse((log || {})[a.id] || "null"); } catch {} return { id: a.id, nome: a.nome, categoria: a.cat, ligada: !!a.ativo, blocos: ((a.flow && a.flow.nodes) || []).length, disparos: l ? l.n : 0, ultimo: l ? l.ultimo : null }; }) };
  }],
  ["diana_ver", "Detalhe de uma automação da DIANA: os blocos (gatilho, mensagem, espera, condição, ação, fim) com seus títulos e configurações, e o nº de ligações. Use o id vindo de diana_listar.", obj({ id: S("id da automação") }, ["id"]), async a => {
    const db = store(); if (!db) throw new Error("Sem banco"); const raw = await db.hget("diana:autos", String(a.id || "")); if (!raw) throw new Error("Automação não encontrada");
    const au = JSON.parse(raw), ns = (au.flow && au.flow.nodes) || []; return { id: au.id, nome: au.nome, categoria: au.cat, ligada: !!au.ativo, blocos: ns.map(n => ({ tipo: n.tipo, titulo: (n.cfg && n.cfg.titulo) || "", config: n.cfg || {} })), ligacoes: ((au.flow && au.flow.edges) || []).length };
  }],
  ["diana_disparos", "Histórico de disparos de uma automação da DIANA: quantas vezes rodou e o alcance (quantos clientes) de cada vez.", obj({ id: S("id da automação") }, ["id"]), async a => {
    const db = store(); if (!db) throw new Error("Sem banco"); const raw = await db.hget("diana:disparos", String(a.id || "")); return raw ? JSON.parse(raw) : { n: 0, ultimo: null, itens: [] };
  }],
  ["diana_criar", "Cria uma automação na DIANA já montada: gatilho → mensagem → fim. Gatilhos: aniver, miami12, sumidos, poscompra, tag_add, webhook, manual. Categorias: remarketing, vendas, grupo, lancamento, meta, blindagem. Nasce desligada.", obj({ nome: S("Nome da automação"), mensagem: S("Texto da mensagem (use {nome} para o nome do cliente)"), gatilho: S("Gatilho (padrão miami12)"), categoria: S("Categoria (padrão remarketing)") }, ["nome"]), async a => {
    const db = store(); if (!db) throw new Error("Sem banco"); const id = "d" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const flow = { nodes: [{ id: "g", tipo: "gatilho", x: 140, y: 120, cfg: { sub: a.gatilho || "miami12", titulo: "" } }, { id: "m", tipo: "mensagem", x: 140, y: 320, cfg: { texto: a.mensagem || "", titulo: "" } }, { id: "f", tipo: "fim", x: 140, y: 520, cfg: {} }], edges: [{ from: "g", to: "m" }, { from: "m", to: "f" }] };
    const au = { id, nome: a.nome, cat: a.categoria || "remarketing", ativo: false, criado: Date.now(), atualizado: Date.now(), flow }; await db.hset("diana:autos", id, JSON.stringify(au));
    return { ok: true, id, nome: au.nome, aviso: "Criada e desligada. Ligue com diana_ligar e teste com diana_executar." };
  }],
  ["diana_ligar", "Liga ou desliga uma automação da DIANA.", obj({ id: S("id da automação"), ligar: { type: "boolean", description: "true liga, false desliga" } }, ["id"]), async a => {
    const db = store(); if (!db) throw new Error("Sem banco"); const raw = await db.hget("diana:autos", String(a.id || "")); if (!raw) throw new Error("Automação não encontrada");
    const au = JSON.parse(raw); au.ativo = a.ligar !== false; au.atualizado = Date.now(); await db.hset("diana:autos", au.id, JSON.stringify(au)); return { ok: true, id: au.id, ligada: au.ativo };
  }],
  ["diana_executar", "Executa uma automação da DIANA agora: calcula quantos clientes caem no gatilho e registra o disparo. O envio no WhatsApp fica pendente até conectar o WhatsApp.", obj({ id: S("id da automação") }, ["id"]), async a => {
    const db = store(); if (!db) throw new Error("Sem banco"); const raw = await db.hget("diana:autos", String(a.id || "")); if (!raw) throw new Error("Automação não encontrada");
    const au = JSON.parse(raw), gat = ((au.flow && au.flow.nodes) || []).find(n => n.tipo === "gatilho"), seg = (gat && gat.cfg && gat.cfg.sub) || "miami12";
    let rec = { itens: [] }; try { rec = await require("./_miami").miami({ v: "diana", seg }); } catch (e) { rec = { itens: [], erro: e.message }; }
    const n = (rec.itens || []).length; let log; try { log = JSON.parse(await db.hget("diana:disparos", au.id) || "null"); } catch { log = null; } log = log || { n: 0, itens: [] };
    log.n = (log.n || 0) + 1; log.ultimo = new Date().toISOString(); log.itens = [{ quando: log.ultimo, alcance: n, seg, status: "pendente_whatsapp" }].concat(log.itens || []).slice(0, 40); await db.hset("diana:disparos", au.id, JSON.stringify(log));
    return { alcance: n, segmento: seg, status: "pendente_whatsapp", disparos: log.n, amostra: (rec.itens || []).slice(0, 15), erro: rec.erro };
  }]
);
FERRAMENTAS.push(
  ["criar_acesso", "Cria um acesso de APP (portal do vendedor) para alguém da equipe e devolve o LINK e a SENHA para você mandar. tipo: app (padrão, portal do vendedor) ou site (gestão). Pode já definir a meta do mês e um recado que aparece no topo do app do vendedor.", obj({ nome: S("Nome da pessoa/vendedor"), tipo: S("app (padrão) ou site"), meta: N("Meta de vendas do mês em R$ (opcional)"), mensagem: S("Recado que aparece no topo do app do vendedor (opcional)") }, ["nome"]), async a => { const r = await require("./auth").acessoCriar({ nome: a.nome, tipo: a.tipo === "site" ? "site" : "app", meta: a.meta, mensagem: a.mensagem }); return { ok: true, nome: r.usuario.nome, tipo: r.usuario.tipo, link: r.link, senha: r.senha, recado: r.usuario.mensagem || "", instrucoes: `Mande para ${r.usuario.nome}: no iPhone, abra ${r.link} no Safari → Compartilhar → "Adicionar à Tela de Início" → abra o app Miami Phone e entre com a senha: ${r.senha}` }; }],
  ["listar_acessos", "Lista os acessos da equipe já criados (nome, tipo, meta, recado, último acesso).", obj({}), async () => ({ itens: await require("./auth").acessoLista() })]
);
FERRAMENTAS.push(...require("./_mcpdiana").FERRAMENTAS);
const PORNOME = Object.fromEntries(FERRAMENTAS.map(f => [f[0], f]));

// roda uma operação do api/tool.js como se viesse da tela, pegando a resposta
async function chama(despacha, b) {
  const cap = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(x) { this.corpo = x; } };
  await despacha(cap, b);
  let j = {}; try { j = JSON.parse(cap.corpo || "{}"); } catch (_) { j = { texto: String(cap.corpo || "").slice(0, 200000) }; }
  if (cap.statusCode >= 400) throw new Error((j.error && j.error.message) || "Erro " + cap.statusCode);
  return j;
}

async function chave(db) { return db ? await db.hget("mcp:chave", "v").catch(() => null) : null; }
async function chaveNova(db) { const k = require("crypto").randomBytes(24).toString("base64url"); await db.hset("mcp:chave", "v", k); await db.hset("mcp:chave", "em", new Date().toISOString()); return k; }

async function responde(m, despacha) {
  const id = m.id, ok = result => ({ jsonrpc: "2.0", id, result }), erro = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (m.method === "initialize") return ok({ protocolVersion: (m.params && m.params.protocolVersion) || VERSAO, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "miami-phone", title: "Miami Phone", version: "1.0.0" },
    instructions: "Sistema da Miami Place (loja de iPhone): vendas, estoque, clientes, ordens de serviço, caixa e rastreio de aparelhos de troca. Valores em reais. Antes de gravar (venda, cancelamento, estoque, cliente, OS), confirme com o usuário o que vai ser feito: as gravações valem de verdade no Mercado Fone e no Miami Phone. Use opcoes_venda para pegar os códigos de vendedor, tipo e forma de pagamento. DIANA (automação/CRM/WhatsApp): leia diana_guia_blocos antes de montar automação; diana_listar/diana_automacao para ler, diana_salvar_automacao para criar ou editar (nasce desligada), diana_rodar_numero para testar, diana_execucoes para acompanhar. banco_sql e dados_app leem qualquer dado (só leitura). guia_sistema mostra todas as rotas de chamar_sistema. Mandar WhatsApp, ligar automação ou gravar: confirme antes com o usuário." });
  if (m.method === "ping") return ok({});
  if (m.method === "tools/list") return ok({ tools: FERRAMENTAS.map(([name, description, inputSchema]) => ({ name, description, inputSchema, annotations: { readOnlyHint: !/(^|_)(salvar|editar|cancelar|criar|ajustar|lancar|completar|cadastrar|remover|voltar|chamar|ferramenta|apagar|gravar|rodar|parar|etiqueta|enviar|ligar|executar|acesso)/.test(name), destructiveHint: /(^|_)(cancelar|ajustar|editar|remover|apagar|enviar|rodar)/.test(name) } })) });
  if (m.method === "tools/call") {
    const p = m.params || {}, f = PORNOME[p.name]; if (!f) return erro(-32602, "Ferramenta desconhecida: " + p.name);
    try { const a = p.arguments || {}, r = await f[3](a, despacha); if (r && Array.isArray(r.itens) && +a.limite > 0 && r.itens.length > +a.limite) r.itens = r.itens.slice(0, +a.limite);
      let t = JSON.stringify(r);
      // resposta grande: corta a lista (nunca o texto no meio), para continuar sendo JSON válido
      // 15/12/2026: Paulo liberou o retorno completo — o teto subiu de 90 mil para 600 mil caracteres (só corta acima disso)
      const TETO = 600000, lk = r && (Array.isArray(r.itens) ? "itens" : Array.isArray(r.linhas) ? "linhas" : null);
      if (t.length > TETO && lk) { const tot = r[lk].length; let n = tot; while (n > 1 && t.length > TETO) { n = Math.floor(n * .8); t = JSON.stringify({ ...r, [lk]: r[lk].slice(0, n), cortado: "Mostrando " + n + " de " + tot + ": peça o resto com offset/filtro" }); } }
      if (t.length > TETO) t = JSON.stringify({ cortado: "Resposta grande demais", inicio: t.slice(0, TETO - 20000) });
      console.log("mcp", p.name); return ok({ content: [{ type: "text", text: t }] }); }
    catch (e) { return ok({ content: [{ type: "text", text: "Não deu certo: " + String(e.message || e).slice(0, 4000) }], isError: true }); }
  }
  return erro(-32601, "Método não suportado: " + m.method);
}

module.exports = async (req, res, despacha) => {
  // 18/12/2026: a chave também vale no cabeçalho (Authorization: Bearer <chave> ou X-API-Key), para conectores como o da Meta (endereço /mcp + campo "Chave da API")
  const hk = String(req.headers["authorization"] || "").replace(/^Bearer\s+/i, "").trim() || String(req.headers["x-api-key"] || "").trim();
  const db = store(), k = new URL(req.url || "/", "http://x").searchParams.get("k") || hk || "", certa = await chave(db);
  if (!certa || !k || !safeEq(k, certa)) return send(res, 404, { error: { code: "nao_achado", message: "Endereço inválido" } });
  if (req.method === "GET" || req.method === "DELETE") { res.statusCode = 405; res.setHeader("Allow", "POST"); return res.end(); }
  if (req.method !== "POST") return send(res, 405, { error: { code: "method", message: "Use POST" } });
  let b; try { b = await readBody(req); } catch (_) { return send(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }); }
  const L = Array.isArray(b) ? b : [b], out = [];
  for (const m of L) { if (!m || m.id === undefined || m.id === null) continue; out.push(await responde(m, despacha)); }
  if (!out.length) { res.statusCode = 202; return res.end(); }
  send(res, 200, Array.isArray(b) ? out : out[0]);
};
module.exports.chave = chave; module.exports.chaveNova = chaveNova; module.exports.FERRAMENTAS = FERRAMENTAS;

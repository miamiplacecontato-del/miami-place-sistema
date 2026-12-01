// Fonte de dados do app: responde às consultas de leitura pelo banco próprio (Miami Phone), no mesmo formato que o app já conhece.
// Caminho: Mercado Fone → banco (_mfsync) → app. Só lê: a transação é somente leitura.
const { Client } = require("pg");

const LOJA = 1;
const dataOk = d => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : null);
// com o Mercado Fone simulado o resto do teste enxerga dados simulados, então a leitura também é simulada, salvo se o teste pedir FONTE_TESTE
const ligado = () => !!process.env.SUPABASE_DB_URL && (!process.env.MOCK_MCP || !!process.env.FONTE_TESTE);

// no começo da loja os iPhones eram cadastrados com o tipo "Celular"
const corrigeTipo = x => (/^celular$/i.test(x.tipoProdutoDescricao || "") && /iphone/i.test((x.aparelhoDescricao || "") + " " + (x.produtoDescricao || "")) ? { ...x, tipoProdutoDescricao: "IPHONE" } : x);

// Itens das vendas no período. Ordem de preferência: detalhe guardado na atualização; cópia original; tabelas do sistema (venda do site).
async function vendasPeriodo(q, de, ate) {
  const V = "v.id_mf \"vendaId\", to_char(v.data,'YYYY-MM-DD\"T\"HH24:MI') \"dataVenda\", v.status \"statusVenda\", coalesce((select nullif(vx.vendedor_local,'') from public.venda_extra vx where vx.id_mf=v.id_mf), v.vendedor) \"vendedorNome\", v.cliente_id_mf \"clienteId\", v.cliente_nome \"clienteNome\", v.tipo_venda \"tipoVendaDescricao\"";
  const NO_PERIODO = "v.loja_id=$1 and v.data::date >= $2::date and v.data::date <= $3::date";
  const TEM_DET = "exists (select 1 from public.venda_itens x where x.loja_id=v.loja_id and x.venda_id_mf=v.id_mf and x.detalhe is not null)";
  const TEM_BRUTO = "exists (select 1 from mf_bruto.registros r where r.tipo='detalhe' and (r.dados->>'vendaId')::bigint=v.id_mf)";
  const a = await q(`select ${V}, i.detalhe d from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where ${NO_PERIODO} and i.detalhe is not null order by v.data, i.id`, [LOJA, de, ate]);
  const b = await q(`select ${V}, r.dados d from mf_bruto.registros r join public.vendas v on v.loja_id=$1 and v.id_mf=(r.dados->>'vendaId')::bigint where r.tipo='detalhe' and v.data::date >= $2::date and v.data::date <= $3::date and not ${TEM_DET} order by v.data, r.chave`, [LOJA, de, ate]);
  const c = await q(`select ${V}, i.tipo "tipoProdutoDescricao", i.produto "aparelhoDescricao", i.descricao_completa "produtoDescricao", i.imei "imei1", i.serial "serialNumber", i.estado "estadoProdutoDescricao", i.quantidade::float8 quantidade, i.valor_total::float8 "valorTotal", i.valor_unitario::float8 valor, i.valor_cliente::float8 "valorCliente", i.desconto::float8 desconto, i.custo::float8 "valorCusto", (coalesce(i.valor_total,0)-coalesce(i.custo,0)*coalesce(i.quantidade,1))::float8 lucro from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where ${NO_PERIODO} and i.detalhe is null and not ${TEM_BRUTO} and not ${TEM_DET} order by v.data, i.id`, [LOJA, de, ate]);
  // vendedor, status, cliente e data vêm sempre da venda, porque podem ter sido editados depois
  const junta = ({ d, ...v }) => corrigeTipo({ ...d, ...v, tipoVendaDescricao: v.tipoVendaDescricao || (d && d.tipoVendaDescricao) });
  return a.concat(b).map(junta).concat(c.map(corrigeTipo));
}

async function pagamentos(q, de) {
  return q("select venda_id_mf vid, forma, valor::float8 valor, to_char(data,'YYYY-MM-DD') dia from public.caixa where loja_id=$1 and origem='Vendas' and venda_id_mf is not null and data::date >= $2::date", [LOJA, de]);
}

const LEITURAS = {
  async Consultar_Venda_Detalhe(q, a) {
    const de = dataOk(a.dataVendaInicial), ate = dataOk(a.dataVendaFinal); if (!de || !ate) throw new Error("Período inválido");
    const itens = await vendasPeriodo(q, de, ate);
    return { data: { totalItens: itens.length, itens } };
  },
  async Miami_Historico(q, a) {
    const de = dataOk(a.de), ate = dataOk(a.ate); if (!de || !ate) throw new Error("Período inválido");
    const fim = new Date(Date.parse(ate) - 864e5).toISOString().slice(0, 10); // "ate" fica de fora: dali em diante são as janelas recentes
    const itens = await vendasPeriodo(q, de, fim), pag = await pagamentos(q, de);
    return { itens, pag };
  },
  async Consultar_Estoque(q) {
    const L = await q("select id_mf, dados, modelo_id_mf, modelo, descricao, tipo, memoria, cor, estado, imei, imei2, serial, bateria, quantidade, quantidade_minima, custo::float8 custo, venda::float8 venda, venda2::float8 venda2, venda3::float8 venda3, disponibilidade, fornecedor, sku, codigo_barras, observacao, to_char(entrada,'YYYY-MM-DD') entrada from public.produtos where loja_id=$1 and quantidade > 0 order by id_mf", [LOJA]);
    const itens = L.map(p => (p.dados
      ? { ...p.dados, quantidade: p.quantidade } // a quantidade do banco é a que vale: venda do site baixa aqui primeiro
      : { id: +p.id_mf, aparelhoId: p.modelo_id_mf ? +p.modelo_id_mf : null, aparelhoDescricao: p.modelo, descricao: p.descricao, tipoProdutoDescricao: p.tipo, gbDescricao: p.memoria, corDescricao: p.cor, estadoProdutoDescricao: p.estado, imei: p.imei, imei2: p.imei2, serialNumber: p.serial, saudeBateria: p.bateria, quantidade: p.quantidade, quantidadeMinima: p.quantidade_minima, valorCusto: p.custo, valorVenda: p.venda, valorVenda2: p.venda2, valorVenda3: p.venda3, disponibilidade: p.disponibilidade, fornecedorNome: p.fornecedor, sku: p.sku, codEan: p.codigo_barras, obs: p.observacao, dataEntrada: p.entrada }));
    return { data: { totalItens: itens.length, itens } };
  },
  async Consultar_FluxoCaixa(q) {
    const L = await q("select venda_id_mf vid, forma, valor::float8 valor, to_char(data,'YYYY-MM-DD HH24:MI:SS') quando, origem, observacao from public.caixa where loja_id=$1 and data >= now() - interval '120 days' order by data desc", [LOJA]);
    const itens = L.map(x => ({ dataTransacao: x.quando, valor: x.valor, formaPagamentoDescricao: x.forma, origem: x.origem, observacao: x.vid && !/Venda #\d+/.test(x.observacao || "") ? `Venda #${x.vid}` : x.observacao }));
    return { data: { totalItens: itens.length, itens } };
  },
  async Consultar_Vendas(q) { // o app só usa para a pré-venda; o filtro de tool.js fica com as não concluídas
    const V = await q("select v.id_mf id, to_char(v.data,'YYYY-MM-DD HH24:MI:SS') \"dataVenda\", v.status, v.total::float8 \"totalVenda\", v.cliente_nome \"clienteNome\", c.telefone, coalesce((select nullif(vx.vendedor_local,'') from public.venda_extra vx where vx.id_mf=v.id_mf), v.vendedor) \"vendedorNome\", v.tipo_venda \"tipoVendaDescricao\" from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.loja_id=$1 and v.status not in ('concluido','cancelada') order by v.id_mf desc limit 300", [LOJA]);
    const I = V.length ? await q("select venda_id_mf id, produto \"produtoNome\", quantidade::float8 quantidade, valor_total::float8 \"valorTotal\" from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[]) order by id", [LOJA, V.map(v => v.id)]) : [];
    const itens = V.map(({ telefone, ...v }) => ({ ...v, id: +v.id, cliente: { telefone }, itens: I.filter(i => +i.id === +v.id).map(({ id, ...i }) => i) }));
    return { data: { totalItens: itens.length, itens } };
  },
};

const responde = tool => ligado() && Object.prototype.hasOwnProperty.call(LEITURAS, tool);

// Uma ligação por pedido do app, aberta só se alguma consulta precisar
function sessao() {
  let pronto = null;
  // cada consulta numa transação curta só de leitura (begin read only … commit). NUNCA "set session …": o banco usa um
  // pool compartilhado (pooler em modo transação) e a configuração de sessão vazava para as outras partes do sistema,
  // que passavam a não conseguir gravar ("cannot execute INSERT in a read-only transaction").
  const liga = () => (pronto = pronto || (async () => { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); return k; })());
  // uma conexão só por pedido: as consultas entram em fila (pg não aceita duas ao mesmo tempo na mesma conexão)
  let fila = Promise.resolve();
  // travamento (deadlock) ou conflito com a sincronização: tenta mais uma vez depois de um instante
  const umaVez = async (k, s, p) => { await k.query("begin transaction read only"); try { const r = await k.query(s, p); await k.query("commit"); return r; } catch (e) { await k.query("rollback").catch(() => {}); throw e; } };
  const roda = async (s, p) => { const k = await liga(); try { return await umaVez(k, s, p); } catch (e) { if (!/deadlock|could not serialize|canceling statement due to conflict/i.test(e.message)) throw e; await new Promise(r => setTimeout(r, 250)); return umaVez(k, s, p); } };
  const q = (s, p) => { const r = fila.then(() => roda(s, p)).then(x => x.rows); fila = r.catch(() => {}); return r; };
  return {
    ler: async (tool, args) => { await liga(); return LEITURAS[tool](q, args || {}); },
    fim: async () => { if (!pronto) return; try { const k = await pronto; await k.end(); } catch (_) {} },
  };
}

module.exports = { responde, sessao, vendasPeriodo, pagamentos };

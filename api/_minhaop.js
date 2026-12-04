// MINHA OPERAÇÃO (04/12/2026, pedido do Paulo): primeira tela do app DIANA CRM. Junta, só do vendedor logado,
// o que a DIANA já calcula na Análise do atendimento: avaliação MyA de hoje e do mês (IEC, critérios, pontos fortes e fracos,
// acertos e erros de cada conversa, texto da IA), objeções do dia e do mês, quantas conversas teve hoje, o que fazer agora
// e o placar (IEC e vendas da semana de todos, para ele ver onde está). Só leitura.
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const primeiro = s => semAc(s).split(/\s+/)[0] || "";
const mesmo = (a, b) => !!primeiro(a) && primeiro(a) === primeiro(b);
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

let _err = null; const ERR = () => _err || (_err = (() => { try { return require("./_analise").ERROS || {}; } catch (_) { return {}; } })());
function doVendedor(r, nome) {
  if (!r) return null;
  const v = (r.vendedores || []).find(x => mesmo(x.nome, nome)) || null;
  const chaveAm = Object.keys(r.amostras || {}).find(k => mesmo(k, nome));
  const texto = r.texto && Array.isArray(r.texto.por_vendedor) ? r.texto.por_vendedor.find(x => mesmo(x.nome, nome)) || null : null;
  const ranking = (r.vendedores || []).filter(x => x.avaliadas > 0 && !/sem vendedor|miami place/i.test(x.nome)).map(x => ({ nome: x.nome, iec: x.iec, conversas: x.conversas, eu: mesmo(x.nome, nome) })).sort((a, b) => (b.iec || 0) - (a.iec || 0));
  return {
    periodo: r.periodo, nomes: r.nomes, pesos: r.pesos, iecLoja: r.tot && r.tot.iec, criteriosLoja: r.tot && r.tot.criterios, em: r.em || null,
    eu: v ? { conversas: v.conversas, avaliadas: v.avaliadas, iec: v.iec, faixa: v.faixa, criterios: v.criterios, tResp: v.tResp, orcamentos: v.orcamentos, retorno: v.retorno,
      vendas: v.vendas, fat: v.fat, abertas: v.abertas, perdidas: v.perdidas, objecoes: v.objecoes || [], leads: v.leads || {}, perdas: v.perdas || [], addOport: v.addOport, addLista: v.addLista || [],
      forte: v.forte || [], fraco: v.fraco || [] } : null,
    conversas: (chaveAm ? r.amostras[chaveAm] : []).map(a => ({ cliente: a.cliente, produto: a.produto, nota10: a.nota10, resumo: a.resumo, objecao: a.objecao, objecao_trecho: a.objecao_trecho, acertos: a.acertos || [], erros: (a.erros || []).map(e => ERR()[e] || String(e).replace(/_/g, " ")), comprou: !!a.comprou })),
    acao: (r.acao || []).filter(a => mesmo(a.vend, nome)).slice(0, 8),
    texto, ranking
  };
}

async function minhaOperacao(db, nome) {
  const M = require("./_mya"), d = hoje();
  // um depois do outro: em paralelo o banco reclamava ("tuple concurrently updated") ao preparar as tabelas; 1 nova tentativa se falhar
  const le = async o => { try { return await M.ler(db, o); } catch (_) { await new Promise(r => setTimeout(r, 400)); try { return await M.ler(db, o); } catch (e) { return { erro: e.message }; } } };
  const dia = await le({ tipo: "dia", dia: d }), mes = await le({ tipo: "mes", dia: d });
  const placar = await require("./_placar").placar().catch(e => ({ erro: e.message }));
  const pv = placar && placar.atual ? (placar.atual.vendas.porVendedor || []) : [];
  return {
    nome, dia: hoje(), hoje: dia.erro ? { erro: dia.erro } : doVendedor(dia, nome), mes: mes.erro ? { erro: mes.erro } : doVendedor(mes, nome),
    placar: placar && placar.atual ? {
      de: placar.de, ate: placar.ate,
      vendas: pv.map(x => ({ nome: x.nome, vendas: x.vendas, total: x.total, ticket: x.ticket, eu: mesmo(x.nome, nome) })).sort((a, b) => b.vendas - a.vendas || b.total - a.total),
      loja: { respostaMin: placar.atual.resposta.medianaMin, ate15: placar.atual.resposta.ate15, orcRespondidos: placar.atual.orcamentos.pct, followRespondidos: placar.atual.followups.pct, vendas: placar.atual.vendas.n, total: placar.atual.vendas.total }
    } : { erro: placar && placar.erro }
  };
}
module.exports = { minhaOperacao, mesmo };

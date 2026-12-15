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

// 15/12 (Paulo: "puxe do Miami Phone esses dados, direto de lá"): vendas do placar = TODAS as vendas concluídas do Miami Phone,
// hoje + 6 dias antes (calendário de Brasília), por vendedor — o mesmo número que aparece no Miami Phone. Só leitura.
async function vendasMiamiPhone() {
  const k = await require("./_mensagens").conecta();
  try {
    await k.query("begin transaction read only");
    // 15/12: + faturamento bruto e MARGEM de cada um, com a MESMA conta do Miami Phone (vendasComLucro: custo e taxa do cartão descontados;
    // margem = lucro ÷ (custo + lucro), igual ao "%" do resumo do Miami Phone)
    const fmt = d => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d), ate = fmt(new Date()), de = ate.slice(0, 8) + "01"; // 15/12 (Paulo): "tudo do dia 1 até hoje", igual ao "Vendido no mês" do app
    const V = await require("./_miami").vendasComLucro((sql, p) => k.query(sql, p).then(x => x.rows), de, ate);
    await k.query("commit");
    const G = {};
    for (const v of V) { const n = String(v.vendedor || "").trim() || "Sem vendedor", g = G[n] || (G[n] = { nome: n, vendas: 0, total: 0, custo: 0, lucro: 0, de, ate }); g.vendas++; g.total += +v.total || 0; g.custo += +v.custo || 0; g.lucro += +v.lucro || 0; }
    return Object.values(G).map(g => ({ ...g, limpo: g.custo + g.lucro, margem: g.custo + g.lucro > 0 ? Math.round(g.lucro / (g.custo + g.lucro) * 1000) / 10 : null }));
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}
async function minhaOperacao(db, nome) {
  const M = require("./_mya"), d = hoje();
  // um depois do outro: em paralelo o banco reclamava ("tuple concurrently updated") ao preparar as tabelas; 1 nova tentativa se falhar
  const le = async o => { try { return await M.ler(db, o); } catch (_) { await new Promise(r => setTimeout(r, 400)); try { return await M.ler(db, o); } catch (e) { return { erro: e.message }; } } };
  const dia = await le({ tipo: "dia", dia: d }), mes = await le({ tipo: "mes", dia: d });
  const placar = await require("./_placar").placar().catch(e => ({ erro: e.message }));
  let vmp = null; try { vmp = await vendasMiamiPhone(); } catch (_) {}
  const pv = vmp || (placar && placar.atual ? (placar.atual.vendas.porVendedor || []) : []);
  return {
    nome, dia: hoje(), hoje: dia.erro ? { erro: dia.erro } : doVendedor(dia, nome), mes: mes.erro ? { erro: mes.erro } : doVendedor(mes, nome),
    placar: placar && placar.atual ? {
      de: placar.de, ate: placar.ate,
      fonte: vmp ? "miamiphone" : "placar", vde: vmp && vmp[0] ? vmp[0].de : null, vate: vmp && vmp[0] ? vmp[0].ate : null, totalVendas: pv.reduce((a, x) => a + x.vendas, 0), totalValor: Math.round(pv.reduce((a, x) => a + x.total, 0)),
      totalLimpo: Math.round(pv.reduce((a, x) => a + (x.limpo || 0), 0)), totalLucro: Math.round(pv.reduce((a, x) => a + (x.lucro || 0), 0)), totalMargem: (() => { const c = pv.reduce((a, x) => a + (x.custo || 0), 0), l = pv.reduce((a, x) => a + (x.lucro || 0), 0); return c + l > 0 ? Math.round(l / (c + l) * 1000) / 10 : null; })(),
      vendas: pv.map(x => ({ nome: x.nome, vendas: x.vendas, total: Math.round(x.total), lucro: x.lucro != null ? Math.round(x.lucro) : null, limpo: x.limpo != null ? Math.round(x.limpo) : null, margem: x.margem ?? null, ticket: x.vendas ? Math.round(x.total / x.vendas) : null, eu: mesmo(x.nome, nome) })).sort((a, b) => b.total - a.total || b.vendas - a.vendas),
      loja: { respostaMin: placar.atual.resposta.medianaMin, ate15: placar.atual.resposta.ate15, orcRespondidos: placar.atual.orcamentos.pct, followRespondidos: placar.atual.followups.pct, vendas: placar.atual.vendas.n, total: placar.atual.vendas.total }
    } : { erro: placar && placar.erro }
  };
}
module.exports = { minhaOperacao, mesmo };

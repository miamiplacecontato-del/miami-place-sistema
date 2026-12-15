// AVALIAÇÃO DO ATENDIMENTO (Paulo, 14/12/2026): aba do vendedor ao lado de Conversas / Pipeline / Follow-up / Pós-compra.
// Junta, só do vendedor (o dono escolhe quem), nos últimos 30 dias: números, MyA "está melhorando?" (últimos 7 dias × antes),
// o Padrão das 4 perguntas, o que precisa melhorar (pontos do caderno do Paulo + o que a IA mais encontrou) e o MAPA DAS
// OBJEÇÕES com o contorno de cada uma. Só leitura.
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const primeiro = s => semAc(s).split(/\s+/)[0] || "";

// pontos do caderno do Paulo (14/12/2026 — nota "CADERNO - O que Luiz e Lia precisam melhorar") — chave = 1º nome sem acento
const REGRA = "Pergunta → Valor → Preço → Pergunta. Objeção: Acolher → Isolar → Valor, em áudio, em até 15 min.";
const PONTOS = {
  luiz: ["Não mandar valor de cara: primeiro perguntar e gerar valor", "Voltar a mandar áudio (caiu de 36% para 18%)", "Contornar a objeção: nunca \"fica pra próxima\" na 1ª", "\"Achei mais barato\": perguntar se lá tem nota, 9 meses de garantia e peça original", "Condição especial só se for especial, dizendo o motivo (21x só VIP)", "Preço só da tabela/estoque: conferir antes de mandar", "Peça trocada: avisar ANTES de oferecer", "Zero abandono: responder em até 15 min", "Resposta quente: nome, emoji e pergunta", "Todo orçamento termina com pergunta", "Vídeo curto da loja/aparelho no orçamento", "Atender pela DIANA (assinado e conta no NPA)"],
  livia: ["Todo orçamento termina com pergunta (5 pararam no valor em 14/12)", "Contornar a objeção: perguntar o que pesa e marcar a data de voltar", "Gerar valor antes do preço: garantia, nota, loja, troca", "Perguntar a faixa de valor e quando vai comprar", "Ler o resumo do Copiloto antes de retomar (não se apresentar de novo)", "Conferir a informação da troca antes de mandar", "Manter: áudio, reserva com horário e assumir cliente do colega"]
};
const PONTOS_PADRAO = ["Fazer as 4 perguntas do Padrão antes do orçamento", "Gerar valor antes do preço: garantia de 9 meses, nota, loja no shopping", "Todo orçamento termina com pergunta", "Objeção: acolher, isolar e mostrar valor, em áudio"];

// como contornar cada objeção (mesma regra do Copiloto, v660)
const CONTORNO = {
  preco: "\"Caro comparado com o quê?\" Entenda quanto ele quer investir e monte uma opção que cabe: troca abatendo, 12x, outra memória ou seminovo. Nunca desconto na hora.",
  parcelamento: "Mostre a parcela (12x) antes do total. Ofereça a troca como entrada. 21x só para quem está no Grupo VIP.",
  troca_valor: "Explique o que pesou na avaliação (bateria, marcas, peças) e mostre quanto ele paga de diferença por mês em 12x.",
  confianca: "Prova: 9 meses de garantia com nota fiscal, loja física no Serramar Shopping, vídeo do aparelho e de Peças e serviços.",
  peca_trocada: "Avise ANTES do valor, com naturalidade e garantia. Mostre em vídeo Ajustes › Geral › Sobre › Peças e serviços. Ofereça uma opção 100% original.",
  disponibilidade: "Ofereça o mais parecido que tem hoje (cor/memória) ou reserve com sinal e marque quando chega.",
  prazo: "Dê a data certa e ofereça reservar com sinal no Pix. Retirada na loja ou entrega combinada.",
  pensar: "\"O que ficou em dúvida?\" Ajude a decidir (vídeo para mostrar a quem ele vai consultar) e marque o dia de voltar a falar.",
  pesquisando: "Faça as 4 perguntas (valor, quando, troca, pagamento) e mande valor + diferencial. Entre no Grupo VIP.",
  ir_loja: "Feche pelo WhatsApp: sinal no Pix, vídeo do aparelho e entrega/retirada combinada. Loja só em último caso.",
  concorrencia: "Nunca baixe de cara. Pergunte: \"lá é com nota, 9 meses de garantia? alguma peça trocada?\" e mostre o nosso diferencial. Cobrir valor só o Paulo decide.",
  outra: "Acolha, faça UMA pergunta para entender o que pesa e só depois responda com valor."
};
const MYA = [["apresentacao", "Apresentação"], ["agilidade", "Agilidade"], ["sondagem", "Sondagem"], ["qualidade", "Qualidade"], ["valor", "Gerar valor"], ["objecoes", "Objeções"], ["followup", "Follow-up"], ["fechamento", "Fechamento"]];

async function avaliacao(db, nome) {
  const A = require("./_analise"), OBJ = A.OBJECOES || {}, ERR = A.ERROS || {};
  const k = await require("./_mensagens").conecta();
  let R;
  try {
    await k.query("begin transaction read only");
    R = (await k.query(`select atendente, ultima_msg, dados->>'resultado' res, dados->>'objecao_principal' obj, dados->'mya' mya, dados->'erros' erros, dados->'padrao' padrao
      from public.conv_analise where ultima_msg > now() - interval '30 days' and coalesce(dados->>'resultado','') not in ('nao_era_venda') order by ultima_msg desc`)).rows;
    await k.query("commit");
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
  const p1 = primeiro(nome), L = R.filter(r => primeiro(r.atendente) === p1), corte = Date.now() - 7 * 864e5;
  const ganhou = r => ["comprou", "vai_comprar"].includes(r.res), perdeu = r => /^perdido|orcamento_sem_retorno|cliente_sumiu/.test(r.res || "");
  // MyA: média dos 30 dias × últimos 7 dias (−1 = não se aplica)
  const media = (rows, c) => { const v = rows.map(r => r.mya && +r.mya[c]).filter(x => Number.isFinite(x) && x >= 0); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; };
  const rec = L.filter(r => +new Date(r.ultima_msg) >= corte), ant = L.filter(r => +new Date(r.ultima_msg) < corte);
  const mya = MYA.map(([c, n]) => ({ c, n, mes: media(L, c), antes: media(ant, c), agora: media(rec, c) }));
  // padrão das 4 perguntas (só conversas analisadas desde 14/12)
  const P = L.filter(r => r.padrao), pp = x => P.length ? Math.round(P.filter(r => r.padrao[x]).length / P.length * 100) : null;
  const padrao = P.length ? { n: P.length, media: Math.round(P.reduce((a, r) => a + (+r.padrao.feitas || 0), 0) / P.length * 10) / 10, valor: pp("valor"), data: pp("data"), troca: pp("troca"), pagamento: pp("pagamento") } : null;
  // erros que a IA mais encontrou (30 dias), com 1 exemplo recente
  const er = {};
  for (const r of L) for (const e of Array.isArray(r.erros) ? r.erros : []) { const t = e && (e.tipo || e); if (!t || typeof t !== "string" || t === "outro") continue; const x = er[t] || (er[t] = { tipo: t, nome: ERR[t] || t, n: 0, ex: "" }); x.n++; if (!x.ex && e.detalhe) x.ex = String(e.detalhe).slice(0, 160); }
  const erros = Object.values(er).sort((a, b) => b.n - a.n).slice(0, 6);
  // mapa das objeções: quantas, quantas viraram venda, quantas morreram + como contornar
  const ob = {};
  for (const r of L) { const t = r.obj; if (!t || t === "nenhuma") continue; const x = ob[t] || (ob[t] = { tipo: t, nome: OBJ[t] || t, n: 0, venda: 0, perdeu: 0, nota: [] }); x.n++; if (ganhou(r)) x.venda++; else if (perdeu(r)) x.perdeu++; const m = r.mya && +r.mya.objecoes; if (Number.isFinite(m) && m >= 0) x.nota.push(m); }
  const objecoes = Object.values(ob).sort((a, b) => b.n - a.n).map(x => ({ ...x, nota: x.nota.length ? Math.round(x.nota.reduce((a, b) => a + b, 0) / x.nota.length * 10) / 10 : null, contorno: CONTORNO[x.tipo] || CONTORNO.outra }));
  return {
    nome: L[0] ? L[0].atendente : nome, regra: REGRA, pontos: PONTOS[p1] || PONTOS_PADRAO,
    numeros: { conversas: L.length, vendas: L.filter(r => r.res === "comprou").length, vaiComprar: L.filter(r => r.res === "vai_comprar").length, perdidas: L.filter(perdeu).length },
    mya, padrao, erros, objecoes,
    vendedores: [...new Set(R.map(r => r.atendente).filter(a => a && !/sem vendedor|miami place/i.test(a)))]
  };
}
module.exports = { avaliacao, CONTORNO, PONTOS };

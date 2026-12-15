// AVALIAÇÃO DO ATENDIMENTO (Paulo, 14/12/2026): aba do vendedor ao lado de Conversas / Pipeline / Follow-up / Pós-compra.
// Junta, só do vendedor (o dono escolhe quem), nos últimos 30 dias: números, MyA "está melhorando?" (últimos 7 dias × antes),
// o Padrão das 4 perguntas, o que precisa melhorar (pontos do caderno do Paulo + o que a IA mais encontrou) e o MAPA DAS
// OBJEÇÕES com o contorno de cada uma. Só leitura.
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const APELIDO = { lia: "livia" }; // nas conversas a Lívia aparece como "Lia"
const primeiro = s => { const p = semAc(s).split(/\s+/)[0] || ""; return APELIDO[p] || p; };

// pontos do caderno do Paulo (14/12/2026 — nota "CADERNO - O que Luiz e Lia precisam melhorar") — chave = 1º nome sem acento
const REGRA = "Pergunta → Valor → Preço → Pergunta. Objeção: Acolher → Isolar → Valor, em áudio, em até 15 min.";
const PONTOS = {
  luiz: ["Não mandar valor de cara: primeiro perguntar e gerar valor", "Voltar a mandar áudio (caiu de 36% para 18%)", "Contornar a objeção: nunca \"fica pra próxima\" na 1ª", "\"Achei mais barato\": perguntar se lá tem nota, 9 meses de garantia e peça original", "Condição especial só se for especial, dizendo o motivo (21x só VIP)", "Preço só da tabela/estoque: conferir antes de mandar", "Peça trocada: avisar ANTES de oferecer", "Zero abandono: responder em até 15 min", "Resposta quente: nome, emoji e pergunta", "Todo orçamento termina com pergunta", "Vídeo curto da loja/aparelho no orçamento", "Atender pela DIANA (assinado e conta no NPA)"],
  gabriel: ["Preço: 14 objeções e 0 vendas → acolher, \"caro comparado com o quê?\", depois valor (garantia, nota, loja, troca, 12x)", "Responder em até 5 min (hoje a mediana é 22 min, a pior da equipe)", "Retomar HOJE as conversas com preço em aberto, por áudio curto com pergunta", "Pedir a reserva com sinal no Pix depois do orçamento aceito (fechamento 5,8)", "Primeiro entender o que o cliente quer (4 perguntas), depois oferecer o modelo melhor", "Áudio de 20 a 40 s, 1 a cada 2 ou 3 mensagens (hoje 23%)", "Texto curto: 1 ideia, máximo 2 linhas, com pergunta (hoje 122 letras em média)", "Preço só da tabela: nada de valor arredondado; o que prometer verificar, responder no dia", "Mandar vídeo do aparelho no orçamento", "Manter: apresentação, nome do cliente e venda de aparelho Pro"],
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

// ÁUDIO × TEXTO (Paulo, 15/12/2026: "quero dados concretos para saber se áudio converte mais"): últimos 120 dias, conversa a conversa.
// Venda = venda concluída (> R$ 300) no Mercado Fone para o mesmo telefone, do 1º dia da conversa até 10 dias depois da última mensagem.
// Só conversas em que o cliente mandou 10+ mensagens (conversa de verdade), para comparar em pé de igualdade. Guardado 1 h no Redis.
const FAIXAS = [["so_texto", "Só texto (0% áudio)"], ["pouco", "1–24% áudio"], ["ideal", "25–49% áudio"], ["muito", "50–74% áudio"], ["quase_tudo", "75–100% áudio"]];
async function audioTexto(db, nome) {
  let base = null;
  try { const c = db && await db.hget("aval:audio", "base"); if (c) { const j = JSON.parse(c); if (Date.now() - j.em < 3600e3) base = j; } } catch (_) {}
  if (!base) {
    const k = await require("./_mensagens").conecta();
    try {
      await k.query("begin transaction read only");
      const conv = (await k.query(`with m as (select chat, right(regexp_replace(coalesce(telefone,''),'\\D','','g'),8) t8, de_mim, tipo, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - interval '120 days'),
        c as (select chat, max(t8) filter (where length(t8)=8) t8, min(criado_em) ini, max(criado_em) fim, count(*) filter (where not de_mim) cli, count(*) filter (where de_mim and tipo='audio') aud, count(*) filter (where de_mim and tipo='texto') txt from m group by chat),
        v as (select right(regexp_replace(cl.telefone,'\\D','','g'),8) t8, vd.data from public.vendas vd join public.clientes cl on cl.loja_id=vd.loja_id and cl.id_mf=vd.cliente_id_mf where vd.status='concluido' and vd.total>300 and vd.data > now() - interval '130 days')
        select split_part(coalesce(cv.vendedor,''),',',1) vend, c.cli::int cli, c.aud::int aud, c.txt::int txt, exists(select 1 from v where v.t8=c.t8 and v.data >= c.ini - interval '1 day' and v.data <= c.fim + interval '10 days') comprou
        from c left join public.conv_vendedor cv using (chat) where c.cli >= 10 and (c.aud + c.txt) >= 1`)).rows;
      const mom = (await k.query(`with m as (select chat, de_mim, tipo, coalesce(texto,'') tx, criado_em, lag(de_mim) over w pv_mim, lag(criado_em) over w pv_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - interval '120 days' window w as (partition by chat order by criado_em)),
        g as (select *, sum(case when pv_mim is distinct from de_mim then 1 else 0 end) over (partition by chat order by criado_em) b from m),
        b as (select chat, b, bool_and(de_mim) loja, min(criado_em) ini, max(criado_em) fim, min(pv_em) filter (where pv_mim is distinct from de_mim) antes, bool_or(pv_mim is null) primeiro, bool_or(tipo='audio') tem_aud, bool_or(tipo='texto') tem_txt, bool_or(tx ~ 'R\\$\\s*\\d|à vista|a vista|pix') preco from g group by chat, b),
        r as (select b.*, lead(ini) over (partition by chat order by b) prox from b)
        select case when primeiro then 'primeiro' when antes is not null and ini - antes >= interval '12 hours' then 'retomada' when preco then 'orcamento' else 'conversa' end momento,
          case when tem_aud and tem_txt then 'ambos' when tem_aud then 'audio' else 'texto' end forma, count(*)::int n, count(*) filter (where prox is not null and prox - fim <= interval '24 hours')::int resp
        from r where loja and (tem_aud or tem_txt) group by 1,2`)).rows;
      await k.query("commit");
      base = { em: Date.now(), conv, mom };
      try { if (db) await db.hset("aval:audio", "base", JSON.stringify(base)); } catch (_) {}
    } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
  }
  const faixa = r => { const p = r.aud / (r.aud + r.txt); return r.aud === 0 ? "so_texto" : p < .25 ? "pouco" : p < .5 ? "ideal" : p < .75 ? "muito" : "quase_tudo"; };
  const agrega = rows => FAIXAS.map(([k, n]) => { const L = rows.filter(r => faixa(r) === k), v = L.filter(r => r.comprou).length; return { k, n, conversas: L.length, vendas: v, pct: L.length ? Math.round(v / L.length * 1000) / 10 : null }; });
  const p1 = primeiro(nome), meus = base.conv.filter(r => primeiro(r.vend) === p1);
  const pctAud = rows => { const a = rows.reduce((s, r) => s + r.aud, 0), t = rows.reduce((s, r) => s + r.aud + r.txt, 0); return t ? Math.round(a / t * 100) : null; };
  const momentos = ["primeiro", "retomada", "orcamento"].map(m => ({ m, formas: ["audio", "texto", "ambos"].map(f => { const x = base.mom.find(r => r.momento === m && r.forma === f) || { n: 0, resp: 0 }; return { f, n: x.n, pct: x.n ? Math.round(x.resp / x.n * 1000) / 10 : null }; }) }));
  return { em: base.em, loja: { faixas: agrega(base.conv), pctAudio: pctAud(base.conv), conversas: base.conv.length }, eu: p1 && meus.length >= 10 ? { faixas: agrega(meus), pctAudio: pctAud(meus), conversas: meus.length } : null, momentos };
}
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
    audio: await audioTexto(db, nome).catch(e => ({ erro: e.message })),
    vendedores: [...new Set(R.map(r => r.atendente).filter(a => a && !/sem vendedor|miami place/i.test(a)))]
  };
}
module.exports = { avaliacao, CONTORNO, PONTOS };

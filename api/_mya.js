"use strict";
// MyA — INTELIGÊNCIA COMERCIAL DA MIAMI PLACE (01/12/2026, pedido do Paulo).
// Avalia o PROCESSO de cada vendedor (não só se vendeu) com as 8 notas que a análise de cada conversa grava em
// public.conv_analise.dados.mya (0–10, ou -1 = não se aplica). Pesos do documento do Paulo → IEC (Índice de Execução Comercial, 0–100).
// Números = contas aqui (nada inventado). Texto (diagnóstico, melhores/piores, plano Corrigir/Aproveitar/Treinar) = Gemini,
// escrito só a partir desses números e das evidências. Guardado no Redis em mya:rel (por período) para abrir na hora.
const A = require("./_analise");
// 18/12/2026 (Paulo: "faltou a minha análise também"): o gerente voltou para a avaliação MyA (antes ficava de fora, pedido de 01/12)
const GERENTES = [];
const PESOS = { apresentacao: 10, agilidade: 10, sondagem: 15, qualidade: 10, valor: 15, objecoes: 15, followup: 10, fechamento: 15 };
const NOME = { apresentacao: "Apresentação", agilidade: "Agilidade", sondagem: "Sondagem", qualidade: "Qualidade", valor: "Geração de valor", objecoes: "Objeções", followup: "Follow-up", fechamento: "Fechamento" };
const PERDA = { demora: "Demora no atendimento", falta_sondagem: "Falta de sondagem", falta_valor: "Falta de geração de valor", objecao_mal_trabalhada: "Objeção mal trabalhada", preco: "Preço", sem_estoque: "Sem estoque", falta_followup: "Falta de follow-up", falta_fechamento: "Não tentou fechar", cliente_desistiu: "Cliente desistiu", comprou_outro_lugar: "Comprou em outro lugar", falta_informacao: "Falta de informação", desconhecido: "Motivo desconhecido" };
const FAIXA = n => n == null ? "—" : n >= 90 ? "Excelente" : n >= 80 ? "Muito bom" : n >= 70 ? "Bom" : n >= 60 ? "Regular" : n >= 40 ? "Abaixo do esperado" : "Crítico";

const hojeBR = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
const menos = (d, n) => new Date(Date.parse(d + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
function iec(m) { let s = 0, p = 0, n = 0; for (const [k, w] of Object.entries(PESOS)) { const v = m ? +m[k] : NaN; if (Number.isFinite(v) && v >= 0) { s += Math.min(10, v) * w; p += w; n++; } } return p ? { nota: Math.round(s / p * 10), n } : null; }
const media = L => { const x = L.filter(v => v != null && Number.isFinite(v)); return x.length ? Math.round(x.reduce((s, v) => s + v, 0) / x.length * 10) / 10 : null; };
const mediana = L => { const x = L.filter(v => v != null).sort((a, b) => a - b); return x.length ? x[Math.floor(x.length / 2)] : null; };
const primeiro = s => String(s || "").trim().split(/\s+/)[0] || "Cliente";

// período: dia (YYYY-MM-DD) ou semana (7 dias terminando no dia) ou mês (do dia 1 até o dia)
function periodo(o = {}) {
  const fim = /^\d{4}-\d\d-\d\d$/.test(String(o.dia || "")) ? o.dia : hojeBR(), tipo = ["semana", "mes"].includes(o.tipo) ? o.tipo : "dia";
  const ini = tipo === "semana" ? menos(fim, 6) : tipo === "mes" ? fim.slice(0, 8) + "01" : fim;
  return { tipo, de: ini, ate: fim };
}

async function numeros(o = {}) {
  const P = periodo(o), ini = new Date(P.de + "T00:00:00-03:00").toISOString(), fim = new Date(P.ate + "T23:59:59.999-03:00").toISOString();
  const k = await A._int.pg(); let rows;
  try { rows = (await k.query("select conv_id, tel, nome, atendente, ultima_msg, n_msgs, t_resp, dados from public.conv_analise where ultima_msg >= $1 and ultima_msg <= $2 order by ultima_msg desc limit 3000", [ini, fim])).rows; }
  finally { await k.end().catch(() => {}); }
  const V = await A._int.vendasDe(rows.map(r => r.tel).filter(Boolean), P.de, P.ate).catch(() => ({}));
  const C = rows.map(r => { const d = r.dados || {}, comp = V[String(r.tel || "").slice(-8)] || [], m = d.mya || null, x = iec(m);
    return { id: r.conv_id, cliente: primeiro(d.nome_cliente || r.nome), vend: r.atendente || "Sem vendedor", ultima: r.ultima_msg, msgs: r.n_msgs || 0, tResp: r.t_resp, mya: m, iec: x && x.nota, nCrit: x ? x.n : 0,
      comprou: comp.length > 0, fat: comp.reduce((s, v) => s + (v.total || 0), 0), resultado: comp.length ? "comprou" : d.resultado || "", fase: d.fase || "", lead: d.lead || "", perda: d.motivo_perda || "", produto: d.iphone_procurado || d.produto || "",
      resumo: d.resumo || "", proximo: d.proximo_passo || "", risco: d.risco_perda || "", objecao: d.objecao_principal || "", objTrecho: String(d.objecao_trecho || "").slice(0, 160), acertos: (d.acertos || []).map(String).slice(0, 3), evid: String((m && m.evidencia) || "").slice(0, 300), erros: (d.erros || []).map(e => e.tipo || e).slice(0, 4), add: d.venda_adicional || "", vazio: !!d.vazio };
  }).filter(c => !c.vazio && c.resultado !== "nao_era_venda" && c.fase !== "nao_era_venda" && !GERENTES.includes(c.vend)); // Paulo é o gerente, não vendedor (pedido dele 01/12): fora da avaliação
  const aberta = c => !c.comprou && ["atendimento", "orcamento", "negociacao", "visita", "compra_futura"].includes(c.fase);
  const perdida = c => !c.comprou && (c.fase === "perdido" || (c.perda && c.perda !== "nao_perdeu" && c.fase !== "compra_futura"));
  const conta = (L, f) => { const o = {}; L.forEach(c => { const v = f(c); if (v) o[v] = (o[v] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const orc = c => c.comprou || ["orcamento", "negociacao", "visita", "compra_futura", "comprou", "pos_venda"].includes(c.fase);
  const G = {}; C.forEach(c => (G[c.vend] = G[c.vend] || []).push(c));
  const vendedores = Object.entries(G).map(([nome, L]) => {
    const av = L.filter(c => c.iec != null), crit = {}; for (const k of Object.keys(PESOS)) crit[k] = media(av.map(c => c.mya && +c.mya[k] >= 0 ? +c.mya[k] * 10 : null));
    const n = media(av.map(c => c.iec));
    return { nome, conversas: L.length, avaliadas: av.length, iec: n == null ? null : Math.round(n), faixa: FAIXA(n == null ? null : Math.round(n)), criterios: crit, tResp: mediana(L.map(c => c.tResp)),
      orcamentos: L.filter(orc).length, retorno: L.filter(c => aberta(c) && orc(c)).length,
      vendas: L.filter(c => c.comprou).length, fat: L.reduce((s, c) => s + c.fat, 0), abertas: L.filter(aberta).length, perdidas: L.filter(perdida).length,
      objecoes: conta(L, c => c.objecao && c.objecao !== "nenhuma" ? (A.OBJECOES[c.objecao] || c.objecao) : null).slice(0, 5),
      lista: L.slice().sort((a, b) => (b.iec ?? -1) - (a.iec ?? -1)).slice(0, 14).map(c => ({ cliente: c.cliente, produto: String(c.produto || "").slice(0, 32), nota: c.iec, comprou: c.comprou, fase: (A.FASE_NOME || {})[c.fase] || c.fase || "", lead: c.lead, objecao: c.objecao && c.objecao !== "nenhuma" ? (A.OBJECOES[c.objecao] || c.objecao) : "", proximo: String(c.proximo || "").slice(0, 110), add: c.add ? String(c.add).slice(0, 60) : "" })),
      addLista: L.filter(c => c.add).map(c => c.add).slice(0, 4),
      leads: Object.fromEntries(conta(L, c => c.lead)), perdas: conta(L.filter(perdida), c => PERDA[c.perda] || null).slice(0, 4), addOport: L.filter(c => c.add).length,
      forte: Object.entries(crit).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => NOME[k]), fraco: Object.entries(crit).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => NOME[k]) };
  }).sort((a, b) => (b.iec || 0) - (a.iec || 0));
  const av = C.filter(c => c.iec != null && c.msgs >= 4);
  // melhores: os 3 melhores da loja + o melhor de cada vendedor (para cada um ter o que ser elogiado)
  const ord = av.slice().sort((a, b) => b.iec - a.iec), melhores = [...ord.slice(0, 3)]; for (const c of ord) if (melhores.length < 9 && c.iec >= 75 && !melhores.some(x => x.vend === c.vend)) melhores.push(c);
  const _p0 = 0, piores = av.slice().sort((a, b) => a.iec - b.iec).filter(c => c.iec < 70).slice(0, 3);
  const RISCO = { alto: 0, medio: 1, baixo: 2 }, LEAD = { quente: 0, morno: 1, frio: 2, nao_qualificado: 3 };
  const acao = C.filter(c => aberta(c) && ["quente", "morno"].includes(c.lead)).sort((a, b) => (LEAD[a.lead] - LEAD[b.lead]) || ((RISCO[a.risco] ?? 3) - (RISCO[b.risco] ?? 3))).slice(0, 12)
    .map(c => ({ id: c.id, vend: c.vend, cliente: c.cliente, produto: c.produto, lead: c.lead, risco: c.risco, ultima: c.ultima, acao: c.proximo, prioridade: c.lead === "quente" || c.risco === "alto" ? "alta" : "média" }));
  // GAC — Gestão de Alta Conversão (reunião 28/11): oportunidade recebida → orçamento enviado → venda (taxa) → retorno pendente → motivos de perda
  const gac = { oportunidades: C.length, orcamentos: C.filter(orc).length, vendas: C.filter(c => c.comprou).length, retornoPendente: C.filter(c => aberta(c) && orc(c)).length };
  gac.taxa = gac.orcamentos ? Math.round(gac.vendas / gac.orcamentos * 1000) / 10 : null;
  const tot = { gac, conversas: C.length, avaliadas: C.filter(c => c.iec != null).length, quentes: C.filter(c => c.lead === "quente").length, mornos: C.filter(c => c.lead === "morno").length, frios: C.filter(c => c.lead === "frio").length,
    vendas: C.filter(c => c.comprou).length, fat: C.reduce((s, c) => s + c.fat, 0), abertas: C.filter(aberta).length, perdidas: C.filter(perdida).length, iec: (x => x == null ? null : Math.round(x))(media(C.map(c => c.iec))),
    criterios: Object.fromEntries(Object.keys(PESOS).map(k => [k, media(C.map(c => c.mya && +c.mya[k] >= 0 ? +c.mya[k] * 10 : null))])), perdas: conta(C.filter(perdida), c => PERDA[c.perda] || null).slice(0, 5),
    addOport: conta(C, c => c.add ? c.add.split(/[,.;]| e /)[0].trim().toLowerCase().slice(0, 30) : null).slice(0, 5) };
  const ex = c => ({ id: c.id, vend: c.vend, cliente: c.cliente, produto: c.produto, iec: c.iec, notas: c.mya, resumo: c.resumo, resultado: c.resultado, erros: c.erros });
  // amostras para a MyA escrever a "conversa do gerente" com exemplos reais (as de nota mais alta e mais baixa de cada um)
  const amostras = {}; for (const [nome, L] of Object.entries(G)) { const av2 = L.filter(c => c.iec != null && c.msgs >= 3).sort((a, b) => b.iec - a.iec), pega = [...av2.slice(0, 3), ...av2.slice(-3)].filter((c, i, a) => a.indexOf(c) === i);
    amostras[nome] = pega.map(c => ({ cliente: c.cliente, produto: c.produto, nota10: Math.round(c.iec) / 10, notas: c.mya, evidencia: c.evid, resumo: String(c.resumo).slice(0, 300), objecao: A.OBJECOES[c.objecao] || c.objecao || "", objecao_trecho: c.objTrecho, acertos: c.acertos, erros: c.erros, comprou: c.comprou })); }
  tot.objecoes = conta(C, c => c.objecao && c.objecao !== "nenhuma" ? (A.OBJECOES[c.objecao] || c.objecao) : null).slice(0, 6);
  return { periodo: P, pesos: PESOS, nomes: NOME, tot, vendedores, melhores: melhores.map(ex), piores: piores.map(ex), acao, amostras };
}

// texto da MyA (Gemini): recebe só números e evidências, sem telefone; devolve JSON com o relatório pronto
const SCH = { type: "object", required: ["resumo", "por_vendedor", "melhores", "piores", "corrigir_hoje", "aproveitar_hoje", "treinar_hoje", "padroes"], properties: {
  resumo: { type: "string" },
  por_vendedor: { type: "array", items: { type: "object", required: ["nome", "elogio", "conversa", "criterios", "objecoes", "prioridade_hoje", "diagnostico", "evidencia", "impacto", "correcao", "treino", "meta"], properties: { nome: { type: "string" }, elogio: { type: "string" }, conversa: { type: "string" }, criterios: { type: "array", items: { type: "object", required: ["criterio", "comentario"], properties: { criterio: { type: "string" }, comentario: { type: "string" } } } }, objecoes: { type: "string" }, prioridade_hoje: { type: "array", items: { type: "string" } }, melhor: { type: "object", required: ["cliente", "o_que_fez"], properties: { cliente: { type: "string" }, o_que_fez: { type: "string" } } }, pior: { type: "object", required: ["cliente", "o_que_aconteceu", "como_devia"], properties: { cliente: { type: "string" }, o_que_aconteceu: { type: "string" }, como_devia: { type: "string" } } }, diagnostico: { type: "string" }, evidencia: { type: "string" }, impacto: { type: "string" }, correcao: { type: "string" }, treino: { type: "string" }, meta: { type: "string" } } } },
  melhores: { type: "array", items: { type: "object", required: ["id", "porque", "replicar"], properties: { id: { type: "string" }, porque: { type: "string" }, replicar: { type: "string" } } } },
  piores: { type: "array", items: { type: "object", required: ["id", "erro", "impacto", "como_devia"], properties: { id: { type: "string" }, erro: { type: "string" }, impacto: { type: "string" }, como_devia: { type: "string" } } } },
  corrigir_hoje: { type: "array", items: { type: "string" } }, aproveitar_hoje: { type: "array", items: { type: "string" } }, treinar_hoje: { type: "array", items: { type: "string" } }, padroes: { type: "array", items: { type: "string" } } } };
const SIS = `Você é a MyA, supervisora comercial analítica da Miami Place (loja de iPhone lacrado e seminovo no Shopping Serramar, Caraguatatuba). Você avalia o PROCESSO comercial dos vendedores, não só o resultado.
Regras: use SÓ os números e evidências recebidos; nunca invente vendas, valores, horários ou fatos. Diferencie fato de hipótese ("provável"). Não compare vendedores sem considerar volume (conversas avaliadas). Não confunda lead frio com atendimento ruim, simpatia com competência, desconto com negociação, faturamento com qualidade. Não faça avaliação psicológica: só comportamento comercial observável. Toda crítica vem com a correção prática. A loja atende e FECHA pelo WhatsApp com sinal no Pix (convidar para a loja é último recurso) — não recomende "trazer o cliente para a loja" como solução padrão. Nunca recomende mandar tabela de preços. Não exponha telefone nem sobrenome de cliente. VALORES: nunca escreva preço, parcela, número de parcelas, bateria, GB ou prazo de garantia que não esteja nas AMOSTRAS/evidências recebidas DAQUELE cliente. Nas frases prontas, deixe o valor de fora (ex.: "já te passo a parcela certinha e separo no seu nome") ou copie exatamente o que a loja já mandou naquela conversa.
Escreva em português do Brasil, frases curtas, direto ao ponto, para o dono ler no celular.
por_vendedor: um item para cada vendedor com pelo menos 1 conversa avaliada. ELOGIO: o que ele fez de BOM no período, específico e verdadeiro (critério com nota alta, atendimento destacado com o primeiro nome do cliente e o que ele fez, venda fechada), em 1 a 3 frases que o dono possa ler em voz alta para elogiar na frente da equipe; se não houver nada de bom de verdade, diga o esforço observável sem inventar. Depois, no modelo DIAGNÓSTICO (o que faz bem e o que falta, pelas notas), EVIDÊNCIA (o fato/número), IMPACTO, CORREÇÃO (o que fazer na próxima conversa), TREINO (exercício concreto de 10 min) e META (qual nota subir e para quanto).
melhores/piores: use os ids recebidos; diga o que replicar / qual foi o erro, o impacto e como devia ter sido (com um exemplo de frase curta de WhatsApp).
corrigir_hoje / aproveitar_hoje / treinar_hoje: 2 a 4 itens cada, executáveis, com o responsável quando houver (ex.: "Lívia: retomar Ana (17 Pro Max, lead quente) oferecendo separar com sinal").
padroes: erros que se repetem em mais de um vendedor (vazio se não houver).
FOLHA DO VENDEDOR (o dono imprime e entrega na mão; escreva simples, sem siglas, sem "IEC", sem "GAC", sem pesos):
- conversa: o DONO falando com o VENDEDOR daquele item (campo nome), na lata, como numa conversa de balcão. Comece SEMPRE pelo nome do vendedor do item e fale só com ele, usando só as AMOSTRAS e a evidência DELE (nunca de outro vendedor). O cliente aparece sempre em 3ª pessoa ("o Daniel ficou sem resposta"), nunca como se você falasse com o cliente. 3 a 5 frases curtas, linguagem falada ("tá", "pra", "aí"). Nunca mande "seguir a tabela" nem "o padrão de preço": a loja não trabalha com tabela. Evite clichê de IA: "é fundamental", "fique atento", "lead quente esfriar", "queima o lead", "rigorosamente", "estritamente". NADA de molde: não comece elogiando nem com "você fez uma boa…", não use "parabéns", "excelência", "conduzir", "brilhou", "da próxima vez, faça assim" e não repita a ordem elogio → crítica → frase pronta em todo vendedor. Cada vendedor recebe uma conversa diferente: comece pelo que MAIS importa para ELE hoje (pode ser uma cobrança, uma pergunta ou um fato do dia). Cite no máximo 1 cliente real das AMOSTRAS (primeiro nome e um trecho curto do que foi dito). Se sugerir o que falar, escreva como o vendedor falaria no WhatsApp, curto e SEM preço, parcela ou número que não esteja nas amostras. Tom de líder que conhece o vendedor: firme, mas gente.
- criterios: um item para CADA um dos 8 critérios (Apresentação, Agilidade, Sondagem, Qualidade, Geração de valor, Objeções, Follow-up, Fechamento), comentario de 1 frase curta com o fato (ex.: "Mandou foto e bateria, mas não falou da garantia antes do preço"). Se não houve dado, diga "sem conversas que chegaram nessa etapa".
- objecoes: as objeções que esse vendedor recebeu (das AMOSTRAS e da contagem) e como ele tratou, em 1 a 2 frases.
- prioridade_hoje: 1 a 3 ações concretas para hoje, a mais importante primeiro.
- melhor: o melhor atendimento desse vendedor nas AMOSTRAS (primeiro nome do cliente e, em 1 a 2 frases, o que ele fez de certo, com a frase dita). pior: o atendimento que mais precisava melhorar (o que aconteceu e como devia ter sido, com a frase pronta de WhatsApp). Se só houver uma amostra, use-a no melhor e escreva no pior "sem outro atendimento para comparar".
- NUNCA escreva números de nota nos textos (nada de "nota 50", "nota 40", "IEC"): o papel já mostra cada nota de 0 a 10 ao lado. NUNCA use marcadores como "X", "[valor]" ou "Fulana": use o valor e o nome reais das amostras, ou escreva a frase sem o número.`;
async function texto(N) {
  if (!N.tot.avaliadas) return null;
  const corpo = { systemInstruction: { parts: [{ text: SIS }] }, contents: [{ role: "user", parts: [{ text: "PERÍODO: " + JSON.stringify(N.periodo) + "\nPESOS (IEC 0-100): " + JSON.stringify(N.pesos) + "\nTOTAIS: " + JSON.stringify(N.tot) + "\nVENDEDORES: " + JSON.stringify(N.vendedores) + "\nMELHORES ATENDIMENTOS: " + JSON.stringify(N.melhores) + "\nATENDIMENTOS QUE PRECISAM MELHORAR: " + JSON.stringify(N.piores) + "\nOPORTUNIDADES QUE PRECISAM DE AÇÃO: " + JSON.stringify(N.acao) + "\nAMOSTRAS DE CONVERSAS POR VENDEDOR (use para citar exemplos reais): " + JSON.stringify(N.amostras || {}) }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCH, temperature: 0.3 } };
  const j = await A._int.gemini(A._int.GEM_ANALISE, corpo);
  return JSON.parse(A._int.gemTexto(j));
}

// REDE DE SEGURANÇA (02/12/2026, pedido do Paulo): a IA às vezes chuta preço nas frases prontas ("12x de R$ 350") e o vendedor
// pode mandar errado para o cliente. Tira do texto qualquer frase com valor em R$ que não exista nos dados enviados à MyA.
function semValorInventado(T, N) {
  const inteiro = s => { const t = String(s).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); const v = parseFloat(t); return isNaN(v) ? null : Math.round(v); };
  const ok = new Set(); for (const m of JSON.stringify(N).matchAll(/\d[\d.,]*/g)) { const v = inteiro(m[0]); if (v != null) ok.add(v); }
  const RS = /R\$\s*(\d[\d.,]*)/g;
  const limpa = s => String(s).split(/(?<=[.!?])\s+/).filter(f => { for (const m of f.matchAll(RS)) { const v = inteiro(m[1]); if (v != null && !ok.has(v)) return false; } return true; }).join(" ");
  const anda = o => Array.isArray(o) ? o.map(anda) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, anda(v)])) : typeof o === "string" ? limpa(o) : o;
  return anda(T);
}
// gera (números + texto) e guarda; ler() devolve o guardado
const chave = P => P.tipo + ":" + P.ate;
async function gerar(db, o = {}) {
  const N = await numeros(o); let T = null, erroTexto = "";
  try { T = await texto(N); if (T) T = semValorInventado(T, N); } catch (e) { erroTexto = String(e.message || e).slice(0, 200); }
  const R = { ...N, texto: T, erroTexto, em: new Date().toISOString() };
  if (db) { await db.hset("mya:rel", chave(N.periodo), JSON.stringify(R)).catch(() => {}); }
  return R;
}
async function ler(db, o = {}) {
  const P = periodo(o), raw = db ? await db.hget("mya:rel", chave(P)).catch(() => null) : null;
  return raw ? JSON.parse(raw) : { ...(await numeros(o)), texto: null, guardado: false };
}
// relógio: às 22h gera o relatório do dia; no domingo também o da semana; no último dia do mês o do mês
async function tick(db) {
  const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })), h = agora.getHours(), dia = hojeBR();
  if (h < 22 || !db) return { fora: true };
  if (await db.hget("mya:feito", dia)) return { ja: true };
  await db.hset("mya:feito", dia, "1");
  const r = await gerar(db, { tipo: "dia", dia }), out = { dia: !!r.texto };
  if (agora.getDay() === 0) out.semana = !!(await gerar(db, { tipo: "semana", dia })).texto;
  if (+menos(dia, -1).slice(8, 10) === 1) out.mes = !!(await gerar(db, { tipo: "mes", dia })).texto;
  try { const { avisaGerente } = require("./_vigia"); if (typeof avisaGerente === "function") await avisaGerente(db, "📊 MyA: avaliação do dia pronta", `IEC da equipe ${r.tot.iec ?? "—"} · ${r.tot.vendas} venda(s) · ${r.acao.length} oportunidade(s) para agir amanhã. Abra DIANA › Avaliação MyA.`); } catch (_) {}
  return out;
}
// FOLHA DIÁRIA PARA IMPRIMIR (01/12/2026, pedido do Paulo): uma página por vendedor (Gabriel, Luiz e Lívia primeiro)
// com a meta do mês (mesma conta da Comissão Justa), a meta de conversão, o GAC, as 8 notas e onde melhorar.
async function folha(db, o = {}) {
  const P = periodo({ tipo: "dia", dia: o.dia });
  const G = await ler(db, { tipo: "dia", dia: P.ate });
  let D = { ...(await numeros({ tipo: "dia", dia: P.ate })), texto: G.texto || null, em: G.em || null }; // números sempre frescos; texto da MyA o guardado
  if (!D.texto && D.tot.avaliadas && o.gerar) D = await gerar(db, { tipo: "dia", dia: P.ate });
  const M = await numeros({ tipo: "mes", dia: P.ate });
  let metas = []; try { metas = ((await require("./_miami").miami({ v: "comissao", mes: P.ate.slice(0, 7) })).linhas || []).map(x => ({ vendedor: x.vendedor, vendas: x.vendas, vendido: (x.apar || 0) + (x.acc || 0), meta: x.meta || null, ating: x.ating == null ? null : x.ating, faixa: x.faixa || "" })); } catch (e) { metas = [{ erro: e.message }]; }
  let vendasDia = []; try { const k = await require("./_mensagens").conecta(); try { vendasDia = (await k.query("select upper(coalesce(nullif(e.vendedor_local,''), v.vendedor)) vend, count(*)::int n, coalesce(sum(v.total),0)::float8 fat from public.vendas v left join public.venda_extra e on e.id_mf=v.id_mf where v.status='concluido' and v.data::date = $1::date group by 1", [P.ate])).rows; } finally { await k.end().catch(() => {}); } } catch (_) {}
  return { dia: P.ate, d: D, mes: { periodo: M.periodo, tot: M.tot, vendedores: M.vendedores }, metas, vendasDia };
}
module.exports = { numeros, gerar, ler, tick, folha, iec, PESOS, NOME };

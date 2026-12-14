// DASHBOARD ESTILO DATACRAZY (13/12/2026): as 3 abas do painel do DataCrazy (Negócios, Atendimento, Atividades)
// refeitas com os dados da própria DIANA. Rota: GET /api/ads?op=painelcrm&de=AAAA-MM-DD&ate=AAAA-MM-DD
// Negócios = crm_negocio · Atendimento = wa_mensagens + conv_vendedor + conv_finalizada · Atividades = crm_ativ
const TZ = "America/Sao_Paulo";
const CHAT = "@(c\\.us|lid|s\\.whatsapp\\.net)$"; // só conversa individual (sem grupo)
const dia = 864e5;

// "LIA", "Lia, Luiz", "Luiz GDS", "Paulo Cesar" -> Lia / Luiz / Paulo
function nomeVend(v) {
  v = String(v || "").split(",")[0].trim();
  if (!v) return "";
  let p = v.split(/\s+/)[0].toLowerCase();
  if (p === "livia" || p === "lívia") p = "lia"; // mesma vendedora: "Lia" no WhatsApp, "Livia" no Mercado Fone
  return p.charAt(0).toUpperCase() + p.slice(1);
}
const dataSP = (s, fimDoDia) => { // "2026-12-06" -> instante em São Paulo (UTC-3)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return null;
  const t = Date.parse(s + "T00:00:00-03:00");
  return isNaN(t) ? null : t + (fimDoDia ? dia : 0);
};
const diaSP = (t) => new Date(t - 3 * 36e5).toISOString().slice(0, 10);
const med = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

async function painel(opt) {
  const { conecta } = require("./_mensagens");
  const agora = Date.now();
  let ini = dataSP(opt.de), fim = dataSP(opt.ate || opt.de, true);
  if (!ini || !fim || fim <= ini) { fim = dataSP(diaSP(agora), true); ini = fim - 8 * dia; }
  if (fim - ini > 366 * dia) ini = fim - 366 * dia;
  const iniAnt = ini - (fim - ini);
  const I = new Date(ini).toISOString(), F = new Date(fim).toISOString(), IA = new Date(iniAnt).toISOString();
  const dias = []; for (let t = ini; t < fim; t += dia) dias.push(diaSP(t + 36e5 * 4));

  const k = await conecta();
  try {
    // ---------------- NEGÓCIOS ----------------
    const funis = (await k.query("select id, nome, etapas from public.crm_funil")).rows;
    const etapaNome = {}, funilNome = {};
    for (const f of funis) { funilNome[f.id] = f.nome; for (const e of (Array.isArray(f.etapas) ? f.etapas : [])) if (e && e.id) etapaNome[e.id] = e.nome || e.titulo || ""; }
    // vendedores conhecidos: quem aparece no negócio ou nas conversas
    const conhecidos = new Set();
    (await k.query("select distinct vendedor from public.crm_negocio where vendedor is not null union select distinct vendedor from public.conv_vendedor")).rows
      .forEach((r) => String(r.vendedor).split(",").forEach((x) => { const n = nomeVend(x); if (n) conhecidos.add(n); }));
    const vendDoNeg = (n) => { const v = nomeVend(n.vendedor); if (v) return v; const f = nomeVend(funilNome[n.funil_id]); return conhecidos.has(f) ? f : "Sem atendente"; };

    const neg = (await k.query(`select id, funil_id, etapa_id, nome, titulo, valor::float valor, produto, vendedor, origem, status, criado_em, movido_em, fechado_em
      from public.crm_negocio where (criado_em >= $1 and criado_em < $2) or (fechado_em >= $1 and fechado_em < $2)`, [I, F])).rows;
    const tot = (await k.query("select count(*)::int n, coalesce(sum(valor),0)::float v from public.crm_negocio")).rows[0];
    const dentro = (t) => t && +new Date(t) >= ini && +new Date(t) < fim;
    const soma = (L) => ({ n: L.length, valor: L.reduce((s, x) => s + (+x.valor || 0), 0) });
    const criados = neg.filter((n) => dentro(n.criado_em));
    const ganhos = neg.filter((n) => n.status === "ganho" && dentro(n.fechado_em));
    const perdidos = neg.filter((n) => n.status === "perdido" && dentro(n.fechado_em));
    const abertos = criados.filter((n) => n.status === "aberto");
    const diario = dias.map((d) => {
      const c = criados.filter((n) => diaSP(+new Date(n.criado_em)) === d), g = ganhos.filter((n) => diaSP(+new Date(n.fechado_em)) === d), p = perdidos.filter((n) => diaSP(+new Date(n.fechado_em)) === d);
      return { dia: d, criados: soma(c), ganhos: soma(g), perdidos: soma(p) };
    });
    const porAt = {};
    const at = (nome) => (porAt[nome] = porAt[nome] || { nome, negocios: 0, valorCriado: 0, ganhos: 0, totalGanho: 0 });
    criados.forEach((n) => { const a = at(vendDoNeg(n)); a.negocios++; a.valorCriado += +n.valor || 0; });
    ganhos.forEach((n) => { const a = at(vendDoNeg(n)); a.ganhos++; a.totalGanho += +n.valor || 0; });
    const atendentes = Object.values(porAt).map((a) => ({ ...a, ticket: a.ganhos ? a.totalGanho / a.ganhos : 0 })).sort((a, b) => b.totalGanho - a.totalGanho || b.negocios - a.negocios);
    const porProd = {};
    ganhos.forEach((n) => { const p = (n.produto || "Sem produto").trim(); const x = (porProd[p] = porProd[p] || { produto: p, n: 0, total: 0 }); x.n++; x.total += +n.valor || 0; });
    const produtos = Object.values(porProd).map((x) => ({ ...x, ticket: x.total / x.n })).sort((a, b) => b.total - a.total).slice(0, 15);
    const lista = neg.slice().sort((a, b) => +new Date(b.fechado_em || b.criado_em) - +new Date(a.fechado_em || a.criado_em)).slice(0, 60).map((n) => ({
      id: n.id, nome: n.nome || n.titulo || "", origem: n.origem || "", produto: n.produto || "", valor: +n.valor || 0, atendente: vendDoNeg(n),
      funil: funilNome[n.funil_id] || "", etapa: etapaNome[n.etapa_id] || "", status: n.status, criado: n.criado_em, movido: n.movido_em || n.criado_em, fechado: n.fechado_em,
    }));
    const ultNeg = (await k.query("select max(criado_em) t from public.crm_negocio")).rows[0].t;
    // vendas de verdade (Miami Phone / Mercado Fone) no mesmo período: data é hora de São Paulo sem fuso
    const dLoc = (t) => new Date(t - 3 * 36e5).toISOString().slice(0, 19).replace("T", " ");
    const vendas = (await k.query(`select v.loja_id, v.id_mf, to_char(v.data,'YYYY-MM-DD') dia, v.vendedor, v.total::float total from public.vendas v where v.status = 'concluido' and v.data >= $1 and v.data < $2`, [dLoc(ini), dLoc(fim)])).rows;
    const itens = (await k.query(`select i.produto, i.tipo, coalesce(i.quantidade,1)::float qtd, coalesce(i.valor_total,0)::float total from public.venda_itens i
      join public.vendas v on v.loja_id = i.loja_id and v.id_mf = i.venda_id_mf where v.status = 'concluido' and v.data >= $1 and v.data < $2`, [dLoc(ini), dLoc(fim)])).rows;
    const vProd = {};
    itens.forEach((i) => { const p = (i.produto || "Sem nome").trim(); const x = (vProd[p] = vProd[p] || { produto: p, tipo: i.tipo || "", n: 0, total: 0 }); x.n += i.qtd || 1; x.total += i.total; });
    const vVend = {};
    vendas.forEach((v) => { const n = nomeVend(v.vendedor) || "Sem vendedor"; const x = (vVend[n] = vVend[n] || { nome: n, vendas: 0, total: 0 }); x.vendas++; x.total += v.total; });
    const vDia = dias.map((d) => { const L = vendas.filter((v) => v.dia === d); return { dia: d, n: L.length, valor: L.reduce((s, v) => s + v.total, 0) }; });
    const loja = {
      n: vendas.length, valor: vendas.reduce((s, v) => s + v.total, 0), porDia: vDia,
      produtos: Object.values(vProd).map((x) => ({ ...x, ticket: x.n ? x.total / x.n : 0 })).sort((a, b) => b.total - a.total).slice(0, 15),
      vendedores: Object.values(vVend).map((x) => ({ ...x, ticket: x.total / x.vendas })).sort((a, b) => b.total - a.total),
    };
    const negocios = { criados: soma(criados), ganhos: soma(ganhos), perdidos: soma(perdidos), abertos: soma(abertos), total: { n: tot.n, valor: tot.v }, ultimoCriado: ultNeg, diario, atendentes, produtos, lista, loja };

    // ---------------- ATENDIMENTO (WhatsApp) ----------------
    // 1 atendimento = 1 conversa com mensagem do cliente num dia (como o "ticket" do DataCrazy)
    const msgs = (await k.query(`select chat, de_mim, criado_em, sessao, contato from public.wa_mensagens
      where chat ~ $3 and criado_em >= $1 and criado_em < $2 order by chat, criado_em`, [IA, F, CHAT])).rows;
    const vendChat = {};
    (await k.query("select chat, vendedor from public.conv_vendedor")).rows.forEach((r) => { vendChat[r.chat] = nomeVend(r.vendedor); });
    const finais = (await k.query("select chat, max(em) em from public.conv_finalizada group by chat")).rows;
    const finalChat = {}; finais.forEach((r) => { finalChat[r.chat] = +new Date(r.em); });
    const finPer = (await k.query("select count(*)::int n, count(*) filter (where em >= $3 and em < $1)::int ant from public.conv_finalizada where em >= $3 and em < $2", [I, F, IA])).rows[0];

    const atend = {}; // chave chat|dia
    const porChat = {};
    for (const m of msgs) {
      const t = +new Date(m.criado_em);
      (porChat[m.chat] = porChat[m.chat] || []).push({ t, eu: !!m.de_mim, sessao: m.sessao || "default", contato: m.contato });
    }
    const respostas = []; // {t, min, chat}
    for (const chat in porChat) {
      const L = porChat[chat];
      for (let i = 0; i < L.length; i++) {
        const m = L[i];
        if (!m.eu) {
          const d = diaSP(m.t), key = chat + "|" + d;
          if (!atend[key]) {
            // tempo para iniciar: 1ª msg do cliente no dia -> 1ª resposta da loja depois dela (até 24 h)
            const r = L.find((x, j) => j > i && x.eu);
            atend[key] = { chat, dia: d, t: m.t, sessao: m.sessao, iniciar: r && r.t - m.t < dia ? (r.t - m.t) / 6e4 : null };
          }
          // tempo de resposta: começo de cada "bloco" do cliente -> próxima msg da loja (até 12 h)
          if (i === 0 || L[i - 1].eu) { const r = L.find((x, j) => j > i && x.eu); if (r && r.t - m.t < 12 * 36e5) respostas.push({ t: m.t, min: (r.t - m.t) / 6e4, chat }); }
        }
      }
    }
    const todos = Object.values(atend);
    const noPer = todos.filter((a) => a.t >= ini), antes = todos.filter((a) => a.t < ini);
    const quem = (chat) => vendChat[chat] || "Sem atendente";
    // situação de cada conversa do período agora: última mensagem do cliente = aguardando; da loja = em atendimento
    const chatsPer = [...new Set(noPer.map((a) => a.chat))];
    const ultima = {};
    (await k.query(`select distinct on (chat) chat, de_mim, criado_em, contato from public.wa_mensagens where chat = any($1) order by chat, criado_em desc`, [chatsPer])).rows
      .forEach((r) => { ultima[r.chat] = { eu: !!r.de_mim, t: +new Date(r.criado_em) }; });
    const nomeChat = {};
    (await k.query(`select distinct on (chat) chat, contato from public.wa_mensagens where chat = any($1) and not de_mim and coalesce(contato,'') <> '' order by chat, criado_em desc`, [chatsPer])).rows
      .forEach((r) => { nomeChat[r.chat] = r.contato; });
    const situ = (chat) => { const u = ultima[chat]; if (!u) return "aberto"; if (finalChat[chat] && finalChat[chat] >= u.t) return "finalizado"; return u.eu ? "atendimento" : "aguardando"; };
    const sit = { atendimento: 0, aguardando: 0, finalizado: 0 };
    chatsPer.forEach((c) => { const s = situ(c); if (sit[s] != null) sit[s]++; });

    const vends = [...new Set(noPer.map((a) => quem(a.chat)))].sort();
    const atDia = dias.map((d) => { const o = { dia: d, total: 0, por: {} }; noPer.filter((a) => a.dia === d).forEach((a) => { o.total++; const v = quem(a.chat); o.por[v] = (o.por[v] || 0) + 1; }); return o; });
    const mapa = Array.from({ length: 7 }, () => Array(24).fill(0)); // [dom..sáb][hora]
    noPer.forEach((a) => { const x = new Date(a.t - 3 * 36e5); mapa[x.getUTCDay()][x.getUTCHours()]++; });
    const respDia = dias.map((d) => { const R = respostas.filter((r) => r.t >= ini && diaSP(r.t) === d).map((r) => r.min); const S = noPer.filter((a) => a.dia === d && a.iniciar != null).map((a) => a.iniciar); return { dia: d, resposta: med(R), iniciar: med(S) }; });
    const sessoes = [...new Set(noPer.map((a) => a.sessao))];
    const conexDia = dias.map((d) => { const o = { dia: d }; sessoes.forEach((s) => { o[s] = noPer.filter((a) => a.dia === d && a.sessao === s).length; }); return o; });
    const tabela = vends.map((v) => {
      const A = noPer.filter((a) => quem(a.chat) === v), cs = [...new Set(A.map((a) => a.chat))];
      const R = respostas.filter((r) => r.t >= ini && quem(r.chat) === v).map((r) => r.min);
      return { nome: v, atendimentos: A.length, conversas: cs.length, finalizados: cs.filter((c) => situ(c) === "finalizado").length, emAberto: cs.filter((c) => situ(c) === "atendimento").length,
        aguardando: cs.filter((c) => situ(c) === "aguardando").length, resposta: med(R), iniciar: med(A.filter((a) => a.iniciar != null).map((a) => a.iniciar)) };
    }).sort((a, b) => b.atendimentos - a.atendimentos);
    const abertas = chatsPer.filter((c) => situ(c) !== "finalizado").map((c) => {
      const u = ultima[c] || {}, prim = noPer.filter((a) => a.chat === c).sort((a, b) => a.t - b.t)[0];
      return { chat: c, nome: nomeChat[c] || c.split("@")[0], situacao: situ(c), atendente: quem(c), espera: situ(c) === "aguardando" ? (agora - u.t) / 6e4 : null, duracao: prim ? (agora - prim.t) / 6e4 : null, ultima: u.t || null };
    }).sort((a, b) => (b.espera || -1) - (a.espera || -1) || (b.ultima || 0) - (a.ultima || 0)).slice(0, 80);
    const atendimento = {
      total: noPer.length, totalAnt: antes.length, finalizados: finPer.n, finalizadosAnt: finPer.ant, conversas: chatsPer.length, situacao: sit,
      vendedores: vends, porDia: atDia, mapa, porDiaTempo: respDia, respostaMedia: med(respostas.filter((r) => r.t >= ini).map((r) => r.min)),
      iniciarMedia: med(noPer.filter((a) => a.iniciar != null).map((a) => a.iniciar)), sessoes, conexDia, tabela, abertas,
    };

    // ---------------- ATIVIDADES ----------------
    const ativ = (await k.query(`select a.id, a.tipo, a.texto, a.quando, a.feito, a.por, a.criado_em, n.nome neg, n.vendedor, n.funil_id
      from public.crm_ativ a left join public.crm_negocio n on n.id = a.negocio_id
      where a.tipo not in ('sistema') and ((a.quando >= $1 and a.quando < $2) or (a.criado_em >= $1 and a.criado_em < $2) or (a.tipo = 'tarefa' and not a.feito))`, [I, F])).rows;
    const tipoNome = { tarefa: "Tarefa", nota: "Nota", etapa: "Mudança de etapa", ganho: "Venda ganha", perdido: "Venda perdida" };
    const quemAt = (a) => { const v = nomeVend(a.vendedor) || (conhecidos.has(nomeVend(funilNome[a.funil_id])) ? nomeVend(funilNome[a.funil_id]) : ""); return v || nomeVend(a.por) || "Sem atendente"; };
    const tarefas = ativ.filter((a) => a.tipo === "tarefa");
    const atrasada = (a) => !a.feito && a.quando && +new Date(a.quando) < agora;
    const noPerA = ativ.filter((a) => dentro(a.quando || a.criado_em));
    const finalizadasDia = dias.map((d) => ({ dia: d, n: noPerA.filter((a) => a.feito && diaSP(+new Date(a.quando || a.criado_em)) === d).length }));
    const grupo = (L, chave) => { const o = {}; L.forEach((a) => { const g = chave(a); const x = (o[g] = o[g] || { nome: g, total: 0, aberto: 0, finalizadas: 0, atrasadas: 0 }); x.total++; if (a.feito) x.finalizadas++; else x.aberto++; if (atrasada(a)) x.atrasadas++; }); return Object.values(o).sort((a, b) => b.total - a.total); };
    const atividades = {
      total: noPerA.length, tarefas: tarefas.length, atrasadas: tarefas.filter(atrasada).length, finalizadas: noPerA.filter((a) => a.feito).length,
      finalizadasDia, porAtendente: grupo(noPerA, quemAt), porTipo: grupo(noPerA, (a) => tipoNome[a.tipo] || a.tipo),
      pendentes: tarefas.filter((a) => !a.feito).sort((a, b) => +new Date(a.quando) - +new Date(b.quando)).slice(0, 60)
        .map((a) => ({ id: a.id, texto: a.texto || "", quando: a.quando, negocio: a.neg || "", atendente: quemAt(a), atrasada: atrasada(a) })),
    };

    return { de: diaSP(ini + 36e5 * 4), ate: diaSP(fim - 36e5 * 4), dias, negocios, atendimento, atividades, em: agora };
  } finally { await k.end().catch(() => {}); }
}

module.exports = { painel, nomeVend };

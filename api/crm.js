// Automação do CRM (DataCrazy): todo dia de manhã enche os funis de quem trabalha com clientes que já compraram na loja.
// Para cada cliente: acha ou cria o lead pelo telefone, escreve nas Notas o que ele comprou e o que oferecer do estoque,
// põe no atendente certo e cria o negócio na etapa de prospectar/reativar (ou na Blindagem para quem comprou iPhone há pouco).
//
// POST {op:"rodar"}                       → monta a lista do dia (uma vez) e processa o que der em ~45 s; chamar de novo até pendentes = 0
// POST {op:"tarefa", tipo, para, qtd}     → botão do app: acrescenta mais clientes agora (tipo: reativar | blindagem | acessorio)
// GET  ?op=cron                           → tarefa agendada da Vercel (vercel.json, várias vezes entre 6h e 9h): roda até acabar a lista e montar o plano
// GET  ?op=hoje                           → resumo do dia para o app (o que foi feito e o que cada um faz)
// GET  ?op=ferramentas                    → lista as ferramentas do servidor do DataCrazy (conferência)
const { send, readBody, requireAuth, papelDe, store } = require("./_lib");
const mcp = require("./tool");

const TZ = "America/Sao_Paulo";
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const diaSemana = () => new Date(hoje() + "T12:00:00Z").getUTCDay();
const dias = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const fdate = s => s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4);
const brl = n => "R$ " + Math.round(n).toLocaleString("pt-BR");
const titulo = s => String(s || "").toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()).trim();
const primeiro = s => titulo(String(s || "").trim().split(/\s+/)[0]);

// Funis e atendentes do DataCrazy (ids lidos em 28/10/2026)
const ATEND = {
  luiz: { nome: "Luiz", userId: "s0p47XG7xVaqlEkIOzdeyOmkXiB2", id: "0c15656e-ce5a-4c0d-bab2-7a84a845508d", pipeline: "5212f050-5402-4be5-a788-979b095e4bc8", stage: "42bf68a3-87bb-46ad-8876-3256be31b502", etapa: "Prospectar", vend: ["LUIZ GUILHERME", "LUIZ"] },
  lia: { nome: "Lívia", userId: "QRr5ObMQfWf2cyX8dgpIaNIMfMr2", id: "4fca3409-42d2-4322-85a5-3ed0a4bf5460", pipeline: "4bd14f85-7f3c-4883-adf5-0070f259f66c", stage: "0a5020d8-11f9-49bd-9321-d058856d9d3d", etapa: "Reativar", vend: ["LIVIA"] },
  paulo: { nome: "Paulo", userId: "COGwSfwCZdaqIYyBhSYJbPaTboy1", id: "8277bd25-4eb8-48bf-82d4-f0341ea3de39", pipeline: "11fded38-9391-426d-93ea-043fbf5c8deb", stage: "26c3839d-3501-4c7d-a2e1-da7bd397fb7e", etapa: "PROSPECTAR", vend: ["PAULO"], qtd: 8 }
};
const FUNIL = { luiz: "Luiz GDS", lia: "Lia", paulo: "PAULO" };
// número da própria loja (às vezes vai no cadastro do cliente no Mercado Fone): a automação nunca mexe nele
const LOJA_TELS = ["5512997107799"];
const BLIND = { pipeline: "baeeaca7-f3e9-40b3-93e0-1792fd9ee922", stage: "b931fd51-b181-4729-b8cf-864a62bbd6a6", etapa: "Apresentação" };
const FOLGA = { 2: "lia", 3: "luiz" }; // terça a Lívia folga, quarta o Luiz folga (escala do app)
// Blindagem desligada a pedido do Paulo (28/10/2026): voltar para 8 quando ele quiser
const POR_DIA = { reativar: 12, blindagem: 0, posvenda: 5 };

// as respostas podem vir como texto, como lista ou "embrulhadas" em [{type:"text", text:"{...}"}] (DataCrazy)
const parse = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); if (i < 0) return {}; p = JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text" && typeof p.text === "string") return parse(p.text); return p || {}; };
const auto = require("./_auto");
// últimas 300 vendas do Mercado Fone → Pixel do Meta
async function capiRodar(db, simular, px) {
  // junta o que os Pixels pedem: busca do Mercado Fone e do site só se algum Pixel usar
  const PX = (await auto.capiPixels(db)).filter(p => px ? p.id === px : p.modo !== "desligado" || simular), cfg = { fontes: { mf: PX.some(p => p.fontes.mf), site: PX.some(p => p.fontes.site) } }, dias = Math.min(7, Math.max(1, ...PX.map(p => +p.dias || 7), 1));
  let L = [];
  // (antes: Consultar_Vendas do Mercado Fone pelo n8n; agora tudo sai do banco do Miami Phone, que já espelha o Mercado Fone)
  // completa com o banco próprio: cadastro do cliente (cidade, CEP, e-mail), valor da troca e as vendas feitas no site
  if (process.env.SUPABASE_DB_URL) { const { Client } = require("pg"), k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect();
    try {
      { const V = (await k.query("select v.id_mf id, to_char(v.data,'YYYY-MM-DD HH24:MI:SS') d, v.status, v.total::float8 total, v.cliente_id_mf cid, v.cliente_nome nome, coalesce(v.origem,'') origem from public.vendas v where v.data > now() - ($1 || ' days')::interval", [String(dias)])).rows.filter(v => v.origem === "site" ? cfg.fontes.site : cfg.fontes.mf);
        for (const v of V) { const it = (await k.query("select produto_id_mf p, produto n, quantidade::int q, valor_cliente::float8 vc, valor_total::float8 t from public.venda_itens where venda_id_mf=$1", [v.id])).rows; L.push({ origem: v.origem === "site" ? "site" : "mf", id: +v.id, dataVenda: v.d, status: v.status, totalVenda: v.total, clienteId: v.cid, clienteNome: v.nome, cliente: {}, itens: it.map(i => ({ produtoId: i.p, produtoNome: i.n, quantidade: i.q, valorCliente: i.vc, valorTotal: i.t })) }); } }
      const cids = [...new Set(L.map(v => v.clienteId || (v.cliente && v.cliente.id)).filter(Boolean).map(String))];
      const C = {}; if (cids.length) (await k.query("select id_mf id, telefone, email, to_char(nascimento,'YYYY-MM-DD') nasc, cidade, estado, cep from public.clientes where id_mf = any($1::bigint[])", [cids])).rows.forEach(c => C[c.id] = c);
      const ids = L.map(v => +v.id), T = {}; if (ids.length) (await k.query("select venda_id_mf v, sum(valor)::float8 s from public.venda_pagamentos where forma_id=25414 and venda_id_mf = any($1::bigint[]) group by 1 union all select venda_id_mf, sum(valor)::float8 from public.caixa where forma ilike 'APARELHO%' and venda_id_mf = any($1::bigint[]) and not exists (select 1 from public.venda_pagamentos p where p.venda_id_mf=caixa.venda_id_mf) group by 1", [ids])).rows.forEach(r => T[r.v] = r.s);
      for (const v of L) { const c = C[String(v.clienteId || (v.cliente && v.cliente.id) || "")] || {}; v.cliente = { ...(v.cliente || {}) }; for (const [a, b] of [["telefone", "telefone"], ["email", "email"], ["dataNascimento", "nasc"], ["cidade", "cidade"], ["estado", "estado"], ["cep", "cep"]]) if (!v.cliente[a] && c[b]) v.cliente[a] = c[b]; v.troca = T[String(v.id)] || 0; }
    } finally { await k.end(); } }
  return auto.capiEnviar(db, L, { simular, px });
}
async function sessoes() {
  const mf = mcp.cfg("MERCADO_FONE"), dc = mcp.cfg("DATACRAZY");
  if (!mf || !dc) throw Object.assign(new Error("Mercado Fone ou DataCrazy não configurado no servidor"), { code: "server_not_connected" });
  return { mf: await mcp.session(mf), dc: await mcp.session(dc) };
}

/* ---------- aparelho: "IPHONE 16 PRO MAX" → posição na escada de modelos ---------- */
function modelo(txt) {
  const m = /IPHONE\s*(\d{1,2})\s*(PRO\s*MAX|PRO|PLUS|MAX|MINI|E\b)?/i.exec(String(txt || "")); if (!m) return null;
  const g = +m[1], t = (m[2] || "").toUpperCase().replace(/\s+/g, " ");
  const tier = t === "PRO MAX" || t === "MAX" ? 3 : t === "PRO" ? 2 : t === "PLUS" ? 1 : t === "MINI" || t === "E" ? -1 : 0;
  return { g, tier, rank: g * 10 + tier, nome: "iPhone " + g + (t ? " " + titulo(t) : "") };
}
function ofertas(dono, estoque) {
  // aparelhos acima do que o cliente tem, começando pelo mais perto dele; entre iguais, o que está parado há mais tempo
  const acima = estoque.filter(e => e.m && (!dono || (e.m.rank > dono.rank && e.m.rank <= dono.rank + 40)));
  // sem saber o aparelho dele: mostra primeiro o que está parado há mais tempo (queima)
  acima.sort(dono ? (a, b) => a.m.rank - b.m.rank || b.dias - a.dias : (a, b) => b.dias - a.dias);
  const vistos = new Set(), out = [];
  for (const e of acima) { const k = e.m.rank + e.gb; if (vistos.has(k)) continue; vistos.add(k); out.push(e); if (out.length === 3) break; }
  return out;
}

/* ---------- clientes que já compraram (últimas ~300 vendas do Mercado Fone) ---------- */
function telefone(t) { let d = String(t || "").replace(/\D/g, ""); if (d.length === 10 || d.length === 11) d = "55" + d; return d.length >= 12 && d.length <= 13 ? d : null; }
// taxa que o Mercado Fone desconta por parcelas (índice = parcelas; [0] = débito). Valor recebido ÷ valor cobrado = taxa.
const TX_MF = [.9925, .9731, .9606, .9554, .9502, .9451, .9401, .9349, .9301, .9249, .9201, .9151, .9101];
function pagamentoDe(it) {
  const r = (+it.valorUnitario || 0) / (+it.valorCliente || 1);
  if (!it.valorCliente || r >= 0.996) return { parc: 0, txt: "à vista (PIX/dinheiro)" };
  if (Math.abs(r - TX_MF[0]) < 0.002) return { parc: 0, txt: "débito" };
  let n = 1, d = 9; for (let i = 1; i <= 12; i++) { const e = Math.abs(TX_MF[i] - r); if (e < d) { d = e; n = i; } }
  return { parc: n, txt: "cartão em " + n + "x" };
}
async function clientes(mf) {
  const p = parse(await mf.call("Consultar_Vendas", { input: JSON.stringify({ page: 1, limit: 300, order: "id", direction: "desc" }) }));
  const g = {};
  for (const v of (p && p.data && p.data.itens) || []) {
    if (v.status !== "concluido" || /consumidor/i.test(v.clienteNome || "")) continue;
    const tel = telefone(v.cliente && v.cliente.telefone); if (!tel || LOJA_TELS.includes(tel)) continue;
    const c = g[tel] || (g[tel] = { tel, nome: titulo(v.clienteNome), compras: [], vend: v.vendedorNome });
    const dia = String(v.dataVenda).slice(0, 10), itens = (v.itens || []).map(i => i.produtoNome || "");
    const ip = (v.itens || []).find(i => /^IPHONE/i.test(i.produtoNome || ""));
    c.compras.push({ dia, total: +v.totalVenda || 0, itens, vend: v.vendedorNome, pag: ip ? pagamentoDe(ip) : null, valorIph: ip ? +ip.valorCliente || 0 : 0 });
  }
  for (const c of Object.values(g)) {
    c.compras.sort((a, b) => (a.dia < b.dia ? 1 : -1));
    const ult = c.compras[0]; c.ult = ult.dia; c.vend = ult.vend;
    const iph = c.compras.flatMap(x => x.itens.filter(i => /^IPHONE/i.test(i)).map(i => ({ i, dia: x.dia, total: x.total, pag: x.pag, valor: x.valorIph })))[0];
    c.iphone = iph ? { ...iph, m: modelo(iph.i) } : null;
    // já levou proteção: Blindagem ou película/capa com garantia (AMET)
    c.blindagem = c.compras.some(x => x.itens.some(i => /BLINDAGEM|GARANTIA: ?\d|ULTRA 360/i.test(i)));
    // ainda pagando: comprou em N parcelas há menos de N meses
    if (c.iphone && c.iphone.pag && c.iphone.pag.parc >= 2) c.iphone.pagando = dias(c.iphone.dia, hoje()) < c.iphone.pag.parc * 30;
    // sem iPhone comprado aqui: descobre o aparelho dele pelo acessório (capa/película "IPHONE 13")
    if (!c.iphone) { const ac = c.compras.flatMap(x => x.itens).find(i => modelo(i)); c.donoPorAcessorio = ac ? modelo(ac) : null; c.acessorio = ac || c.compras[0].itens[0] || ""; }
  }
  return Object.values(g);
}
async function estoque(mf) {
  const p = parse(await mf.call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 2000 }) }));
  const todos = ((p && p.data && p.data.itens) || []).filter(x => !x.excluido && x.disponibilidade === "Disponível para venda");
  const lista = todos.filter(x => x.tipoProdutoDescricao === "IPHONE")
    .map(x => ({ nome: x.aparelhoDescricao, gb: x.gbDescricao || "", estado: x.estadoProdutoDescricao === "NOVO" ? "lacrado" : "seminovo", preco: +x.valorVenda || 0, dias: dias(x.dataEntrada || hoje(), hoje()), m: modelo(x.aparelhoDescricao) }));
  // proteções AMET com garantia de tela em estoque (nome traz "GARANTIA: 6 MESES"), com o modelo de iPhone de cada uma
  lista.amet = todos.filter(x => /GARANTIA/i.test(x.descricao || "") && !/SEM GARANTIA/i.test(x.descricao || "") && (+x.quantidade || 0) > 0)
    .map(x => ({ nome: String(x.descricao || "").replace(/^\d+ - /, "").replace(/\s*-\s*GARANTIA.*$/i, "").trim(), preco: +x.valorVenda || 0, m: modelo(x.descricao) }));
  return lista;
}

/* ---------- quem entra hoje e com qual tarefa ---------- */
function quemPara(c, atendentes) {
  const v = String(c.vend || "").toUpperCase();
  for (const [k, a] of Object.entries(ATEND)) if (a.vend.includes(v)) return k;
  return null; // vendeu Paulo/César/Loja: vai para quem estiver com menos
}
function escolher(lista, estq, feitos, tipo, para, qtd) {
  const d = hoje(), out = [];
  // prioridade (pedido do Paulo, 28/10): primeiro os clientes para quem o próprio atendente vendeu (têm afinidade com ele); depois os sem vendedor da equipe
  const ordem = para ? lista.filter(c => quemPara(c) === para).concat(lista.filter(c => quemPara(c) !== para)) : lista;
  for (const c of ordem) {
    if (out.length >= qtd) break;
    const f = feitos[c.tel]; if (f && (f.tipo === "blindagem" ? tipo === "blindagem" : dias(f.dia, d) < 30)) continue;
    const idade = dias(c.ult, d);
    let ok = false, dono = null;
    if (tipo === "blindagem") ok = !!c.iphone && !c.blindagem && dias(c.iphone.dia, d) >= 3 && dias(c.iphone.dia, d) <= 45;
    else if (tipo === "acessorio") { ok = !c.iphone && idade >= 15; dono = c.donoPorAcessorio; }
    else if (tipo === "posvenda") { ok = !!c.iphone && dias(c.iphone.dia, d) >= 7 && (dias(c.iphone.dia, d) < 180 || !!c.iphone.pagando); dono = c.iphone && c.iphone.m; }
    // prospecção/upgrade: só quem comprou o iPhone há 6 meses ou mais e já terminou de pagar (Paulo, 30/10)
    else { ok = (c.iphone ? dias(c.iphone.dia, d) >= 180 && !c.iphone.pagando : idade >= 20); dono = c.iphone ? c.iphone.m : c.donoPorAcessorio; }
    if (!ok) continue;
    const dono2 = quemPara(c);
    if (para && dono2 && dono2 !== para && tipo !== "blindagem") continue;
    const prot = (tipo === "posvenda" || tipo === "blindagem") && !c.blindagem && dono ? (estq.amet || []).filter(a => a.m && a.m.rank === dono.rank).slice(0, 2) : [];
    out.push({ ...c, tipo, dono, ofertas: tipo === "blindagem" || tipo === "posvenda" ? [] : ofertas(dono, estq), prot, atend: dono2 || para || null, afinidade: !!dono2 });
  }
  return out;
}
function notas(x, atendNome) {
  const d = fdate(hoje()), cp = x.compras[0];
  const ip = x.iphone, meses = ip ? Math.floor(dias(ip.dia, hoje()) / 30) : 0;
  const linhas = [`📌 Gerência ${d} · ${x.tipo === "posvenda" ? "PÓS-VENDA" : x.tipo === "blindagem" ? "BLINDAGEM" : "PROSPECÇÃO / UPGRADE"} · com ${atendNome}`,
    `Última compra: ${fdate(cp.dia)} · ${cp.itens.join(" + ") || "—"} · ${brl(cp.total)} · vendeu: ${titulo(cp.vend)}`];
  if (ip) linhas.push(`iPhone comprado aqui: ${ip.m ? ip.m.nome : ip.i} em ${fdate(ip.dia)} (há ${meses ? meses + " " + (meses === 1 ? "mês" : "meses") : "menos de 1 mês"})${ip.valor ? " · " + brl(ip.valor) : ""}${ip.pag ? " · pagou " + ip.pag.txt : ""}${ip.pagando ? " · AINDA PAGANDO" : ""}`);
  if (x.tipo === "posvenda") {
    linhas.push("Objetivo: saber como está o uso do aparelho e mostrar que a loja acompanha o cliente. NÃO oferecer troca/upgrade" + (ip && ip.pagando ? " (ainda está pagando o iPhone)." : " (comprou há menos de 6 meses)."));
    linhas.push(x.blindagem ? "Proteção: ✅ já levou Blindagem/película com garantia. Só pós-venda e pedir indicação." : "Oferecer: proteção AMET com 6 meses de garantia de tela" + (x.prot && x.prot.length ? " (estoque hoje: " + x.prot.map(a => a.nome + " " + brl(a.preco)).join(" · ") + ")" : " para o modelo dele") + ".");
  }
  if (x.afinidade) linhas.push(`⭐ Cliente seu: foi você (${atendNome}) quem vendeu para ele. Chame pelo nome e lembre da compra.`);
  if (x.compras.length > 1) linhas.push(`Compras na loja: ${x.compras.length} (desde ${fdate(x.compras[x.compras.length - 1].dia)})`);
  if (x.dono && x.tipo !== "posvenda") linhas.push(`Aparelho dele hoje: ${x.dono.nome}${x.iphone ? "" : " (pelo acessório que comprou)"}`);
  if (x.tipo === "posvenda") { /* o que oferecer já está acima */ }
  else if (x.tipo === "blindagem") linhas.push("Oferecer: Blindagem com garantia de tela para o " + (x.iphone && x.iphone.m ? x.iphone.m.nome : "iPhone") + " que comprou aqui.");
  else if (x.ofertas.length) linhas.push("Oferecer (estoque hoje): " + x.ofertas.map(o => `${o.nome} ${o.gb} ${o.estado} ${brl(o.preco)}`).join(" · "), "O aparelho dele entra na troca (diferença de R$ 2.000+ no PIX).");
  else linhas.push("Oferecer: avaliar o aparelho dele para troca e mostrar os seminovos do Grupo VIP.");
  return linhas.join("\n");
}
function mensagem(x, atendNome) {
  const n = primeiro(x.nome), mod = x.dono ? x.dono.nome : "iPhone";
  if (x.tipo === "posvenda") {
    const ap = x.iphone && x.iphone.m ? x.iphone.m.nome : "iPhone";
    return `Oi ${n}! Aqui é ${atendNome === "Lívia" ? "a" : "o"} ${atendNome} da Miami Place 😊 Passando para saber: como está sendo o seu ${ap}? Está tudo certinho com ele?${x.blindagem ? " Qualquer coisa que precisar, é só me chamar!" : " Se quiser deixar ele protegido, tenho a película com 6 meses de garantia de tela para o seu modelo."}`;
  }
  if (x.tipo === "blindagem") return `Oi ${n}, tudo certo com o seu ${x.iphone && x.iphone.m ? x.iphone.m.nome : "iPhone"} novo? Aqui é ${atendNome === "Lívia" ? "a" : "o"} ${atendNome} da Miami Place 😊 Temos a Blindagem com garantia de tela: se cair e quebrar, a tela está coberta. Quer que eu te explique como funciona?`;
  const o = x.ofertas[0];
  const quem = `${atendNome === "Lívia" ? "a" : "o"} ${atendNome} da Miami Place${x.afinidade ? ", que te atendeu na compra" : ""}`;
  return `Oi ${n}! Aqui é ${quem} 😊 Seu ${mod} hoje entra como parte do pagamento${o ? ` num ${o.nome} ${o.gb} (${brl(o.preco)})` : " num iPhone mais novo"}. Me manda a saúde da bateria que eu te digo em 5 min quanto ele vale?`;
}

/* ---------- DataCrazy: acha/cria lead, notas, atendente e negócio ---------- */
async function processa(dc, x, a, alvo) {
  const r = { nome: x.nome, tel: x.tel, tipo: x.tipo, atend: a.nome, afinidade: !!x.afinidade, oferta: x.tipo === "posvenda" ? (x.blindagem ? "Pós-venda (já tem proteção)" : "Proteção AMET com garantia" + (x.prot && x.prot.length ? ": " + x.prot.map(p => p.nome + " " + brl(p.preco)).join(" · ") : "")) : x.ofertas.map(o => `${o.nome} ${o.gb} ${brl(o.preco)}`).join(" · "), ultima: x.compras[0].itens.join(" + "), quando: x.compras[0].dia, msg: mensagem(x, a.nome) };
  const busca = async t => ((parse(await dc.call("DATACRAZY_lead_list", { search: t, limit: 3 })) || {}).data || [])[0];
  const sem9 = x.tel.length === 13 ? x.tel.slice(0, 4) + x.tel.slice(5) : null;
  let lead = (await busca(x.tel)) || (sem9 && (await busca(sem9)));
  if (!lead) { lead = parse(await dc.call("DATACRAZY_lead_create", { name: x.nome, phone: "+" + x.tel })); lead = lead.data || lead; r.novo = true; }
  if (!lead || !lead.id) throw new Error("não consegui achar nem criar o lead");
  if (/miami\s*place/i.test(lead.name || "") || LOJA_TELS.includes(String(lead.phone || "").replace(/\D/g, ""))) { r.pulado = "telefone da loja"; return r; }
  r.leadId = lead.id;
  const neg = (parse(await dc.call("DATACRAZY_lead_list_businesses", { id: lead.id, limit: 50 })) || {}).data || [];
  if (neg.some(b => b.pipelineId === alvo.pipeline && b.status === "in_process")) { r.pulado = "já tem negócio aberto nesse funil"; return r; }
  const atual = parse(await dc.call("DATACRAZY_lead_get", { id: lead.id })) || {};
  const antigas = String(atual.notes || "").trim();
  await dc.call("DATACRAZY_lead_update_notes", { id: lead.id, notes: (notas(x, a.nome) + (antigas ? "\n\n" + antigas : "")).slice(0, 8000) });
  if (!atual.attendant || !Object.values(ATEND).map(x => x.userId).includes(atual.attendant.userId)) await dc.call("DATACRAZY_lead_update_attendant", { id: lead.id, userId: a.userId });
  const b = parse(await dc.call("DATACRAZY_business_create", { leadId: lead.id, stageId: alvo.stage }));
  const bid = (b && (b.id || (b.data && b.data.id))) || null;
  if (bid) await dc.call("DATACRAZY_business_update_attendant", { id: bid, userId: a.userId });
  r.negocio = bid; r.etapa = alvo === BLIND ? "BLINDAGEM · " + BLIND.etapa : FUNIL[x.atend] + " · " + (alvo.etapa || a.etapa);
  return r;
}

async function montaDia(db, s, extra) {
  const d = hoje(), wd = diaSemana();
  const [lista, estq] = await Promise.all([clientes(s.mf), estoque(s.mf)]);
  const feitos = Object.fromEntries(Object.entries(await db.hgetall("crm:feitos")).map(([k, v]) => [k, JSON.parse(v)]));
  const trabalham = Object.keys(ATEND).filter(k => FOLGA[wd] !== k);
  const fila = [];
  const pega = (tipo, para, qtd) => { const e = escolher(lista, estq, feitos, tipo, para, qtd).map(x => ({ ...x, atend: x.atend && trabalham.includes(x.atend) ? x.atend : para })); e.forEach(x => (feitos[x.tel] = { dia: d, tipo })); fila.push(...e); };
  if (extra) pega(extra.tipo, extra.para, extra.qtd);
  else {
    for (const k of trabalham) {
      const cota = ATEND[k].qtd || POR_DIA.reativar, antes = fila.length;
      pega("posvenda", k, POR_DIA.posvenda);
      pega("reativar", k, Math.max(0, cota - (fila.length - antes)));
    }
    let i = 0; const bl = escolher(lista, estq, feitos, "blindagem", null, POR_DIA.blindagem);
    bl.forEach(x => { x.atend = x.atend && trabalham.includes(x.atend) ? x.atend : trabalham[i++ % trabalham.length]; feitos[x.tel] = { dia: d, tipo: "blindagem" }; fila.push(x); });
  }
  return fila.filter(x => x.atend).map(x => ({ tel: x.tel, nome: x.nome, tipo: x.tipo, atend: x.atend, afinidade: x.afinidade && x.atend === quemPara(x), compras: x.compras.slice(0, 3), iphone: x.iphone, dono: x.dono, ofertas: x.ofertas, prot: x.prot || [], blindagem: !!x.blindagem }));
}

/* ---------- plano do dia para o grupo (vai para o app como "Plano do dia para o grupo") ---------- */
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ESCALA = {
  0: ["Luiz abre 9h30 · Lívia à tarde e fecha", "Clientes de acessório → troca"],
  1: ["Luiz abre 9h30 · Lívia à tarde e fecha", "Reativação + meta da semana + alinhamento"],
  2: ["Paulo abre · Luiz 13h30–22h · Lívia folga", "Queima de estoque: girar parados e fazer caixa"],
  3: ["Paulo abre · Lívia 13h30–22h · Luiz folga", "Pós-venda + indicação"],
  4: ["Luiz abre 9h30 · Lívia à tarde e fecha", "Resgate de orçamentos"],
  5: ["Luiz abre 9h30 · Lívia à tarde e fecha", "Oferta do fim de semana + Grupo VIP"],
  6: ["Luiz abre 9h30 · Lívia à tarde e fecha", "Balcão: acessório em toda venda"]
};
// Plano do dia para o grupo da equipe: TUDO que cada um faz (a equipe não tem o app; o Paulo copia e cola no grupo)
const foneBR = t => { const d = String(t || "").replace(/\D/g, "").replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : t || ""; };
const ICONE = { luiz: "🧔", lia: "👩", paulo: "👨‍💼" };
function plano(dia, estq) {
  const wd = diaSemana(), [esc, foco] = ESCALA[wd], d = hoje(), SEP = "━━━━━━━━━━━━━━";
  const feitos = dia.feitos.filter(f => !f.pulado);
  const L = ["🚀 *PLANO DO DIA* – " + DIAS[wd] + " " + d.slice(8, 10) + "/" + d.slice(5, 7), "👤 " + esc, "🎯 *Foco:* " + foco, "",
    SEP, "📲 *CLIENTES DE HOJE* (já estão no DataCrazy, no funil de cada um)",
    "Para cada cliente: abrir no DataCrazy → ler as *Notas* (o que comprou e o que oferecer) → mandar a mensagem (pode ajustar do seu jeito).",
    "Respondeu → mover para *Negociação*. Não respondeu até as 19h → mandar um áudio curto chamando pelo nome."];
  for (const [k, a] of Object.entries(ATEND)) {
    L.push("", SEP);
    if (FOLGA[wd] === k) { L.push(ICONE[k] + " *" + a.nome.toUpperCase() + "* – folga hoje 🏖️"); continue; }
    const meus = feitos.filter(f => f.atend === a.nome && f.tipo !== "blindagem");
    L.push(ICONE[k] + " *" + a.nome.toUpperCase() + "* – " + meus.length + " cliente" + (meus.length === 1 ? "" : "s") + " · funil " + FUNIL[k] + " → " + a.etapa);
    if (!meus.length) { L.push("Nenhum cliente novo hoje: chamar quem está parado em *" + a.etapa + "* e em *Negociação*."); continue; }
    const seus = meus.filter(f => f.afinidade).length;
    if (seus) L.push("⭐ = cliente que você mesmo vendeu (" + seus + "): comece por eles e lembre da compra.");
    // dois blocos: quem é para oferecer upgrade e quem é pós-venda (comprou há pouco ou ainda está pagando)
    const blocos = [["🔎 *LEADS PARA PROSPECÇÃO* (upgrade / comprou com a gente há mais tempo)", meus.filter(f => f.tipo !== "posvenda")], ["🤝 *PÓS-VENDA* (comprou há pouco: perguntar como está o aparelho, sem oferecer troca)", meus.filter(f => f.tipo === "posvenda")]];
    for (const [titulo, lista] of blocos) {
      if (!lista.length) continue;
      L.push("", titulo);
      lista.forEach((f, i) => {
        L.push("", (i + 1) + ") *" + f.nome + "* · " + foneBR(f.tel) + (f.afinidade ? " ⭐" : "") + (f.tipo === "acessorio" ? " · comprou acessório" : ""));
        if (f.ultima) L.push("   🛍️ Comprou" + (f.quando ? " em " + fdate(f.quando) : "") + ": " + String(f.ultima).slice(0, 90));
        if (f.oferta) L.push("   🎯 Oferecer: " + f.oferta);
        if (f.msg) L.push("   💬 \"" + f.msg + "\"");
      });
    }
  }
  const velhos = estq.slice().sort((a, b) => b.dias - a.dias).slice(0, 6);
  if (velhos.length) { L.push("", SEP, "🔥 *OFERECER PRIMEIRO (parados há mais tempo)*"); velhos.forEach((e, i) => L.push((i + 1) + "️⃣ " + e.nome + " " + e.gb + " " + e.estado + " – *" + brl(e.preco) + "* (" + e.dias + " dias)")); }
  L.push("", SEP, "⏰ *HORÁRIOS*",
    "☐ *19h – CHECKPOINT*: mandar no grupo quantos chamou, quantos responderam e quantos vêm na loja",
    "☐ *21h30 – FECHAMENTO*: atualizar o DataCrazy (mover quem respondeu, marcar perdido quem disse não) e mandar no grupo: contatos / responderam / vendas / quanto entrou em PIX",
    "", "⚠️ Troca só com diferença de R$ 2.000+ no PIX · abaixo do piso só com o Paulo", "", "Bora! 💪");
  return L.join(String.fromCharCode(10));
}

let etapasPos = null;
async function etapaPosVenda(a) {
  if (!etapasPos) {
    etapasPos = {};
    const dc = require("./_dc");
    for (const [k, x] of Object.entries(ATEND)) {
      try { const j = await dc.dcGet("/pipelines/" + x.pipeline + "/stages"); const st = (j.data || j || []).find(s => /p[óo]s[\s-]*venda/i.test(s.name || "")); if (st) etapasPos[k] = { pipeline: x.pipeline, stage: st.id, etapa: st.name }; } catch (_) {}
    }
  }
  const k = Object.keys(ATEND).find(z => ATEND[z] === a);
  return etapasPos[k] || a;
}
async function rodar(db, extra, max) {
  const d = hoje(), inicio = Date.now();
  const raw = await db.hget("crm:dias", d);
  const dia = raw ? JSON.parse(raw) : { dia: d, fila: [], feitos: [], erros: [], montado: false };
  if (!POR_DIA.blindagem) dia.fila = dia.fila.filter(x => x.tipo !== "blindagem");
  const s = await sessoes();
  if (!dia.montado) { dia.fila.push(...(await montaDia(db, s))); dia.montado = true; }
  if (extra) dia.fila.unshift(...(await montaDia(db, s, extra)));
  let n = 0;
  while (dia.fila.length && Date.now() - inicio < 42000 && n++ < (max || 1e9)) {
    const x = dia.fila.shift(), a = ATEND[x.atend];
    try {
      const r = await processa(s.dc, x, a, x.tipo === "blindagem" ? BLIND : x.tipo === "posvenda" ? await etapaPosVenda(a) : a);
      dia.feitos.push(r);
      if (!r.pulado) await db.hset("crm:feitos", x.tel, JSON.stringify({ dia: d, tipo: x.tipo }));
    } catch (e) { dia.erros.push({ nome: x.nome, tel: x.tel, erro: String(e.message || e).slice(0, 160) }); }
  }
  dia.em = Date.now();
  await db.hset("crm:dias", d, JSON.stringify(dia));
  // terminou a lista do dia: monta o plano para o grupo (uma vez; o app copia para o aparelho)
  const pl = await db.hget("c:plano", d).catch(() => null), plAuto = !pl || /Montado pelo servidor/.test(String(pl));
  if (!dia.fila.length && plAuto) {
    try { await db.hset("c:plano", d, JSON.stringify({ dia: d, texto: plano(dia, await estoque(s.mf)), origem: "Montado pelo servidor às " + new Date().toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) + " com o CRM do dia" })); dia.plano = true; } catch (_) {}
  }
  return { dia: d, feitos: dia.feitos.length, pendentes: dia.fila.length, erros: dia.erros.length };
}

/* ---------- avaliação individual: dos clientes que a automação passou para cada um, quem recebeu mensagem e quem respondeu ----------
   Olha a conversa de cada cliente no DataCrazy (API direta, sem gastar n8n): mensagem enviada pela loja depois do dia em que
   o cliente entrou na lista = "mandou"; mensagem do cliente depois disso = "respondeu". O DataCrazy não diz QUEM da loja
   mandou, então conta para o atendente que recebeu o cliente. Guardado no Redis (crm:aval); quem já respondeu não é relido. */
async function avaliacao(db, nDias) {
  const dc = require("./_dc"), out = [], fila = [];
  for (let i = 0; i < nDias; i++) {
    const d = new Date(Date.parse(hoje() + "T12:00:00Z") - i * 864e5).toISOString().slice(0, 10), raw = await db.hget("crm:dias", d);
    if (!raw) continue;
    const dia = JSON.parse(raw), itens = [];
    for (const f of dia.feitos || []) {
      if (f.pulado || !f.tel) continue;
      const k = d + "|" + f.tel, c = await db.hget("crm:aval", k).then(x => (x ? JSON.parse(x) : null)).catch(() => null);
      const it = { dia: d, atend: f.atend, nome: f.nome, tel: f.tel, tipo: f.tipo, ...(c || {}) };
      // relê quem ainda não respondeu (no máximo a cada 20 min, e só até 7 dias depois do dia da lista)
      const velho = (Date.now() - Date.parse(d + "T12:00:00Z")) / 864e5 > 7;
      if (!c || (!c.respondeu && !velho && Date.now() - (c.em || 0) > 20 * 60e3)) fila.push({ it, k });
      itens.push(it);
    }
    out.push({ dia: d, itens });
  }
  // limite do DataCrazy (~30 leituras por minuto): no máximo 12 clientes (24 leituras) por vez; o app pede de novo até acabar
  let lidos = 0;
  for (const { it, k } of fila) {
    if (lidos >= 12) break;
    lidos++;
    try {
      const desde = Date.parse(it.dia + "T03:00:00Z"); // meia-noite em São Paulo
      const cv = (await dc.conversas({ status: "all", take: 3, search: it.tel.slice(-8) })).data.find(x => String(x.contactId).replace(/\D/g, "").endsWith(it.tel.slice(-8)));
      let r = { em: Date.now(), conv: false, enviou: false, respondeu: false };
      if (cv) {
        const M = (await dc.mensagens(cv.id, 50)).filter(m => !m.isInternal && !m.deleted && Date.parse(m.createdAt) >= desde).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        const env = M.find(m => !m.received), resp = env && M.find(m => m.received && Date.parse(m.createdAt) > Date.parse(env.createdAt));
        r = { em: Date.now(), conv: true, enviou: !!env, enviouEm: env ? env.createdAt : null, respondeu: !!resp, respondeuEm: resp ? resp.createdAt : null };
      }
      Object.assign(it, r);
      await db.hset("crm:aval", k, JSON.stringify(r));
    } catch (e) {
      if (e.status === 429) break; // DataCrazy pediu para esperar: continua na próxima chamada
    }
  }
  return { em: Date.now(), dias: out, pendentes: Math.max(0, fila.length - lidos) };
}

// Depois da atualização do banco: avisa os webhooks das vendas novas
async function mpWebhooks(db) { const url = process.env.SUPABASE_DB_URL; if (!url || !db) return { enviados: 0 }; const { Client } = require("pg"), k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } }); await k.connect(); try { return await require("./_webhook").disparaNovas(db, (s, p) => k.query(s, p).then(x => x.rows)); } finally { await k.end().catch(() => {}); } }

module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  // vendedor (acesso APP): só o que o app dele usa; o resto (WhatsApp, automações, pixel, backup, DIANA…) é da gerência
  if (await require("./_lib").ehVendApp(req)) {
    const opG = new URL(req.url, "http://x").searchParams.get("op");
    if (req.method === "GET" ? !(opG === "auto" || (opG === "cron" && new URL(req.url, "http://x").searchParams.get("sync") === "1" && +new URL(req.url, "http://x").searchParams.get("se") > 0)) : false) return send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } });
    if (req.method !== "GET") { const bb = await readBody(req).catch(() => ({})); req._corpo = bb; const waVend = bb.op === "wa" && ["status", "qr", "hist", "hist_status"].includes(bb.acao); /* reconectar o WhatsApp e puxar histórico (12/12) */ if (!["mp", "vendapp"].includes(bb.op) && !waVend) return send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } }); }
  }
  const db = store();
  if (!db) return send(res, 500, { error: { code: "not_configured", message: "Banco não configurado." } });
  try {
    if (req.method === "GET") {
      const op = new URL(req.url, "http://x").searchParams.get("op");
      if (op === "ferramentas") { const s = await sessoes(); let bruto; try { bruto = await s.dc.call("DATACRAZY_lead_list", { limit: 1 }); } catch (e) { bruto = "ERRO: " + e.message; } const l = typeof bruto === "string" && bruto.startsWith("ERRO") ? null : parse(bruto); const e = await estoque(s.mf); return send(res, 200, { datacrazy: Array.isArray(l && l.data), resposta: String(typeof bruto === "string" ? bruto : JSON.stringify(bruto)).slice(0, 300), estoque: e.length }); }
      // leads automáticos (o app chama a cada ~3 min): conversa nova → lead + funil de quem atende + origem do anúncio
      if (op === "auto") return send(res, 200, await auto.autoLeads(db));
      if (op === "auto_log") return send(res, 200, JSON.parse((await db.hget("auto:log", hoje())) || "{}"));
      // vendas para o Pixel: configuração e último envio
      if (op === "capi") { const PX = await auto.capiPixels(db), pixels = []; for (const p of PX) { const { token, ...sem } = p; pixels.push({ ...sem, temToken: !!token, pixelEfetivo: auto.capiPixel(p), ultimo: JSON.parse((await db.hget("capi:cfg", "ultimo:" + p.id)) || (p.id === "principal" ? (await db.hget("capi:cfg", "ultimo")) || "null" : "null")), hist: JSON.parse((await db.hget("capi:cfg", "hist:" + p.id)) || (p.id === "principal" ? (await db.hget("capi:cfg", "hist")) || "[]" : "[]")) }); }
        const pr = pixels.find(x => x.id === "principal") || pixels[0]; return send(res, 200, { ...pr, pixels, tokenServidor: !!process.env.META_ACCESS_TOKEN, erro: (await db.hget("capi:cfg", "erro")) || "" }); }
      if (op === "capi_antigo") return send(res, 200, { ...(await auto.capiCfg(db)), pixelEfetivo: auto.capiPixel(await auto.capiCfg(db)), token: !!process.env.META_ACCESS_TOKEN, ultimo: JSON.parse((await db.hget("capi:cfg", "ultimo")) || "null"), hist: JSON.parse((await db.hget("capi:cfg", "hist")) || "[]"), erro: (await db.hget("capi:cfg", "erro")) || "" });
      if (op === "cron") {
        // ?sync=1: só atualiza o banco próprio com o Mercado Fone (leitura); não roda leads nem plano do dia
        if (new URL(req.url, "http://x").searchParams.get("sync") === "1") {
          // cadastros que ficaram no Miami Phone esperando o Mercado Fone voltar
          try { if (await db.hsetnx("mf:fila", "trava:" + Math.floor(Date.now() / 120000), "1")) await require("./tool").filaMf(); } catch (_) {}
          // automações da DIANA: roda a fila (esperas que venceram, vendas novas, aniversários) sem segurar o app
          try { await require("./_dianaexec").cutuca(); } catch (_) {}
          // análise do atendimento: transcreve áudios e avalia as conversas novas aos poucos (a cada 2 min)
          try { if (Date.now() - (+(await db.hget("analise:aquece", "ult")) || 0) > 115000) { await db.hset("analise:aquece", "ult", String(Date.now())); const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL, tok = process.env.API_TOKEN; if (host && tok) fetch(`https://${host}/api/ads`, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ op: "analise_aquece" }), signal: AbortSignal.timeout(1500) }).catch(() => {}); } } catch (_) {}
          // qualidade dos leads: lê as conversas novas aos poucos (a cada 2 min), para o painel abrir pronto
          try { if (Date.now() - (+(await db.hget("qual:aquece", "ult")) || 0) > 115000) { await db.hset("qual:aquece", "ult", String(Date.now())); const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL, tok = process.env.API_TOKEN; if (host && tok) fetch(`https://${host}/api/ads`, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ op: "qualidade_aquece" }), signal: AbortSignal.timeout(1500) }).catch(() => {}); } } catch (_) {}
          // vendas novas vão para o Pixel do Facebook em até ~10 min (sem esperar a rotina da noite)
          try { const ult = +(await db.hget("capi:auto", "ult")) || 0; if (Date.now() - ult > 10 * 60000 && await db.hsetnx("capi:auto", "trava:" + Math.floor(Date.now() / 600000), "1")) { await db.hset("capi:auto", "ult", String(Date.now())); await capiRodar(db).catch(e => db.hset("capi:cfg", "erro", String(e.message).slice(0, 200))); } } catch (_) {} const se = +new URL(req.url, "http://x").searchParams.get("se") || 0; if (se) { const ult = +(await db.hget("sync:ult", "t")) || 0; if (Date.now() - ult < se * 1000) return send(res, 200, { ok: false, pulou: "recente", ult }); await db.hset("sync:ult", "t", String(Date.now())); } const falhas = [], r = await require("./_mfsync").mfSync().catch(e => { falhas.push("Atualização com o Mercado Fone: " + e.message); return { ok: false, erro: e.message }; }); if (r && r.ok) { r.webhooks = await mpWebhooks(db).catch(e => ({ erro: e.message })); r.trocas = await require("./_rastreio").sync(15).catch(e => ({ erro: e.message })); }
          // a cópia de segurança roda uma vez por dia, na rotina da noite (sem "se"); o app aberto não dispara cópia
          if (!se && !(await db.hget("backup:dia", hoje()))) { await db.hset("backup:dia", hoje(), "1"); try { r.backup = await require("./_backup").faz(); await db.hset("backup:meta", "ultimo", JSON.stringify(r.backup)); } catch (e) { r.backup = { erro: e.message }; falhas.push("Cópia de segurança: " + e.message); await db.hset("backup:meta", "erro", JSON.stringify({ em: Date.now(), erro: String(e.message).slice(0, 300) })); } }
          if (falhas.length && !se) await require("./push").alerta(db, "⚠️ Miami Phone: algo falhou esta noite", falhas.join(" · ").slice(0, 300)).catch(() => {});
          return send(res, 200, r); }
        // 1x por dia: vendas novas do Mercado Fone vão para o Pixel do Meta (1 execução do n8n)
        if (!(await db.hget("capi:dia", hoje()))) { await db.hset("capi:dia", hoje(), "1"); await capiRodar(db).catch(async e => { await db.hset("capi:cfg", "erro", e.message); await require("./push").alerta(db, "⚠️ Meta não recebeu as vendas", String(e.message).slice(0, 200)).catch(() => {}); }); }
        if (process.env.CRM_FONTE === "datacrazy") await auto.autoLeads(db, { max: 8 }).catch(() => {}); // 26/11: leads no DataCrazy desligados (tudo no WAHA)
        // já terminou hoje e o plano está salvo: não gasta execução do n8n
        const raw = await db.hget("crm:dias", hoje()), d = raw ? JSON.parse(raw) : null;
        if (d && d.montado && !d.fila.length && await db.hget("c:plano", hoje())) return send(res, 200, { dia: d.dia, pronto: true, feitos: d.feitos.length });
        // trava: a Vercel pode disparar duas tarefas ao mesmo tempo (cada uma cai num momento qualquer da hora); as duas criariam o mesmo cliente
        const agora = Date.now(), trava = await db.hget("crm:trava", "cron");
        if (trava && agora - +trava < 290000) return send(res, 200, { ocupado: true });
        if (trava) await db.hdel("crm:trava", "cron");
        if (!(await db.hsetnx("crm:trava", "cron", String(agora)))) return send(res, 200, { ocupado: true });
        // cada rodada faz só 2–3 clientes em ~45 s: repete até acabar a lista ou chegar perto dos 300 s da função
        try {
          let r;
          do { r = await rodar(db, null, 0); } while (r.pendentes > 0 && Date.now() - agora < 230000);
          return send(res, 200, r);
        } finally { await db.hdel("crm:trava", "cron").catch(() => {}); }
      }
      if (op === "avaliacao") return send(res, 200, await avaliacao(db, Math.min(31, Math.max(1, +new URL(req.url, "http://x").searchParams.get("dias") || 7))));
      if (op === "hoje") { const raw = await db.hget("crm:dias", hoje()); const d = raw ? JSON.parse(raw) : null; return send(res, 200, d ? { dia: d.dia, em: d.em, feitos: d.feitos, pendentes: d.fila.length, erros: d.erros, folga: FOLGA[diaSemana()] ? ATEND[FOLGA[diaSemana()]].nome : null } : { dia: hoje(), feitos: [], pendentes: 0, erros: [], vazio: true, folga: FOLGA[diaSemana()] ? ATEND[FOLGA[diaSemana()]].nome : null }); }
      return send(res, 400, { error: { code: "bad_op", message: "op desconhecida" } });
    }
    const b = req._corpo || await readBody(req).catch(() => ({}));
    // aba Miami Phone: consultas no banco próprio, em POST para CPF e telefone buscados não irem parar em log de endereço
    // vendedor (acesso APP): só consultas do dia a dia, e sempre sem custo/lucro (o resto do site é só da gerência)
    if (b.op === "mp" && await require("./_lib").ehVendApp(req)) {
      if (!["estoque", "cliente", "clientes", "clienteslista", "venda"].includes(b.v)) return send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } });
      const tira = o => Array.isArray(o) ? o.map(tira) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k]) => !/^(custo|lucro|margem|valor_?custo|custo_.+|lucro_.+|markup)$/i.test(k)).map(([k, v]) => [k, tira(v)])) : o;
      return send(res, 200, tira(await require("./_miami").miami(b)));
    }
    if (b.op === "mp" && b.v === "pecamov") return send(res, 200, await require("./_pecas").movimentos(b.id));
    if (b.op === "mp" && b.v === "comparativo" && !["gerente", "api"].includes(papelDe(req))) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente vê o comparativo." } });
    if (b.op === "mp") { if (["os", "os1", "osedita", "osdash"].includes(b.v)) await require("./_rastreio").osFresco(db).catch(() => {}); return send(res, 200, await require("./_miami").miami(b)); }
    // DIANA: automações (criar, listar, salvar, executar, apagar, log de disparos). Só o gerente.
    if (b.op === "diana") {
      if (!["gerente", "api"].includes(papelDe(req))) return send(res, 403, { error: { code: "so_gerente", message: "Só o gerente mexe nas automações." } });
      if (!db) return send(res, 503, { error: { code: "sem_banco", message: "Banco indisponível." } });
      const acao = b.acao || "listar";
      if (acao === "listar") {
        const h = await db.hgetall("diana:autos").catch(() => ({})), log = await db.hgetall("diana:disparos").catch(() => ({}));
        const autos = Object.values(h || {}).map(r => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean).sort((a, c) => (a.criado || 0) - (c.criado || 0));
        autos.forEach(a => { try { const l = JSON.parse((log || {})[a.id] || "null"); a.disparos = l ? l.n : 0; a.ultimoDisparo = l ? l.ultimo : null; } catch {} });
        return send(res, 200, { autos });
      }
      if (acao === "salvar") { const a = b.auto || {}; if (!a.id) return send(res, 400, { error: { code: "sem_id", message: "Automação sem id." } });
        // 15/12/2026: tela aberta com cópia velha não apaga a versão nova (salva pelo Claude ou por outra tela) — devolve a nova para a tela trocar
        try { const ja = JSON.parse((await db.hget("diana:autos", a.id)) || "null"); if (ja && +ja.atualizado > (+a.atualizado || 0) + 1000) return send(res, 409, { error: { code: "versao_nova", message: "Essa automação foi mudada em outro lugar: abri a versão nova." }, auto: ja }); } catch (_) {}
        a.criado = a.criado || Date.now(); a.atualizado = Date.now(); await db.hset("diana:autos", a.id, JSON.stringify(a)); return send(res, 200, { auto: a }); }
      if (acao === "remover") { await db.hdel("diana:autos", String(b.id || "")); await db.hdel("diana:disparos", String(b.id || "")); return send(res, 200, { ok: true }); }
      if (acao === "log") { const raw = await db.hget("diana:disparos", String(b.id || "")); return send(res, 200, raw ? JSON.parse(raw) : { n: 0, ultimo: null, itens: [] }); }
      // motor novo (blocos do DataCrazy): fila de execuções no banco
      if (acao === "prepara") return send(res, 200, await require("./_responde").prepara(db, b.ids)); // 27/12: respostas prontas (chamado pelo servidor)
      if (/^(tick|exec_manual|execs|exec_parar|etiqueta|contato_ver|gancho_url|sellflux_url|regras_ver|regras_salva)$/.test(acao)) {
        const X = require("./_dianaexec");
        try {
          if (acao === "tick") return send(res, 200, await X.tick(+b.maxMs || 240000));
          if (acao === "exec_manual") return send(res, 200, await X.manual(b.id, b.tel, b.nome, !!b.teste));
          if (acao === "execs") return send(res, 200, { itens: await X.execs(b.id, b.limite) });
          if (acao === "exec_parar") return send(res, 200, { parados: await X.parar(b.exec) });
          if (acao === "etiqueta") return send(res, 200, await X.etiqueta(b.tel, b.nome, String(b.tag || "").trim(), !!b.remover));
          if (acao === "gancho_url") return send(res, 200, { url: "https://" + (req.headers.host || "diana.miamiplace.com.br") + "/api/dc?op=gancho&a=" + encodeURIComponent(b.id) + "&k=" + X.chaveGancho(b.id) });
          if (acao === "contato_ver") return send(res, 200, { contato: await X.contatoVer(b.tel) });
          if (acao === "regras_ver") return send(res, 200, { regras: await X.regrasEnvio(db) });
          if (acao === "regras_salva") return send(res, 200, { regras: await X.regrasSalva(db, b.regras || {}) });
          if (acao === "sellflux_url") return send(res, 200, { url: "https://" + (req.headers.host || "diana.miamiplace.com.br") + "/api/dc?op=sellflux&k=" + X.chaveSellflux() });
        } catch (e) { return send(res, 400, { error: { code: "diana", message: String(e.message || e).slice(0, 300) } }); }
      }
      if (acao === "executar") {
        const raw = await db.hget("diana:autos", String(b.id || "")); if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Automação não encontrada." } });
        const a = JSON.parse(raw), gat = ((a.flow && a.flow.nodes) || []).find(n => n.tipo === "gatilho"), seg = (gat && gat.cfg && gat.cfg.sub) || "miami12";
        let rec = { itens: [] }; try { rec = await require("./_miami").miami({ v: "diana", seg }); } catch (e) { rec = { itens: [], erro: e.message }; }
        const n = (rec.itens || []).length;
        let log; try { log = JSON.parse(await db.hget("diana:disparos", a.id) || "null"); } catch { log = null; } log = log || { n: 0, itens: [] };
        log.n = (log.n || 0) + 1; log.ultimo = new Date().toISOString();
        log.itens = [{ quando: log.ultimo, alcance: n, seg, status: "pendente_whatsapp" }].concat(log.itens || []).slice(0, 40);
        await db.hset("diana:disparos", a.id, JSON.stringify(log));
        return send(res, 200, { alcance: n, amostra: (rec.itens || []).slice(0, 25), seg, status: "pendente_whatsapp", disparos: log.n, ultimo: log.ultimo, erro: rec.erro });
      }
      // contatos AO VIVO do banco (api/_dianacontatos.js); etiquetas antigas continuam vindo do Redis pelo id
      if (acao === "contatos" || acao === "sync_contatos") {
        const tagMap = {}; try { JSON.parse(await db.hget("diana:base", "contatos") || "[]").forEach(c => { if (c && c.id != null && (c.tags || []).length) tagMap[String(c.id)] = c.tags; }); } catch (_) {}
        let r; try { r = await require("./_dianacontatos").lista({ tipo: acao === "sync_contatos" ? "todos" : b.tipo, limite: b.limite, busca: b.busca }, tagMap); } catch (e) { return send(res, 502, { error: { code: "banco", message: String(e.message).slice(0, 200) } }); }
        if (acao === "sync_contatos") return send(res, 200, { n: r.totalBase, total: r.totalBase });
        return send(res, 200, r);
      }
      if (acao === "testar") {
        const raw = await db.hget("diana:autos", String(b.id || "")); if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Automação não encontrada." } });
        const a = JSON.parse(raw);
        const cfgWaha = JSON.parse((await db.hget("waha:cfg", "dados")) || "null") || {};
        const fone = String(b.fone || "12988459158").replace(/\D+/g, "");
        const nomeTeste = String(b.nome || "Paulo (teste)");
        const motor = require("./_dianamotor");
        const contato = { nome: nomeTeste, telefone: fone, comprador: true, gasto: 9999, tags: [] };
        let r; try { r = await motor.rodaFluxo(a, contato, { teste: true, cfgWaha }); } catch (e) { return send(res, 200, { ok: false, erro: String(e.message || e).slice(0, 180) }); }
        return send(res, 200, { ok: r.ok, enviados: r.enviados || 0, passos: r.passos, fone });
      }
      if (acao === "disparar") {
        const raw = await db.hget("diana:autos", String(b.id || "")); if (!raw) return send(res, 404, { error: { code: "nao_achou", message: "Automação não encontrada." } });
        const a = JSON.parse(raw);
        const cfgWaha = JSON.parse((await db.hget("waha:cfg", "dados")) || "null") || {};
        // confere se o WhatsApp está conectado antes de disparar pra clientes
        const motor = require("./_dianamotor"); const w = motor.cfgWa(cfgWaha);
        try { const st = await fetch(`${w.url}/api/sessions/${encodeURIComponent(w.sessao)}`, { headers: { "X-Api-Key": w.key } }); const sj = await st.json().catch(() => ({})); if ((sj.status || "") !== "WORKING") return send(res, 200, { ok: false, erro: "O WhatsApp não está conectado. Faça o login em Integrações → Logar WhatsApp." }); } catch (e) { return send(res, 200, { ok: false, erro: "Não consegui falar com o WhatsApp: " + String(e.message || e).slice(0, 120) }); }
        // audiência: contatos do segmento do gatilho
        const gat = ((a.flow && a.flow.nodes) || []).find(n => n.tipo === "gatilho"), seg = (gat && gat.cfg && gat.cfg.sub) || "miami12";
        let rec; try { rec = await require("./_miami").miami({ v: "diana", seg }); } catch (e) { rec = { itens: [] }; }
        let alvos = (rec.itens || []).filter(c => c && c.telefone);
        const limite = Math.min(+b.max || 50, 200); alvos = alvos.slice(0, limite);
        if (a.dc) { const X = require("./_dianaexec"); let n = 0; for (const c of alvos) { try { await X.manual(a.id, c.telefone, c.nome, false, true); n++; } catch (_) {} } await X.cutuca(); return send(res, 200, { ok: true, alvos: alvos.length, enviados: n, erros: alvos.length - n, detalhe: [], fila: true }); }
        let okN = 0, erroN = 0; const detalhe = [];
        for (const c of alvos) {
          try { const r = await motor.rodaFluxo(a, { nome: c.nome, telefone: c.telefone, comprador: (c.compras || 0) > 0, gasto: c.gasto || 0, ultimo_produto: c.ultimo_produto, tags: c.tags || [] }, { cfgWaha }); if (r.enviados > 0) { okN++; } else { erroN++; } if (r.erro) detalhe.push({ nome: c.nome, erro: r.erro }); }
          catch (e) { erroN++; detalhe.push({ nome: c.nome, erro: String(e.message || e).slice(0, 80) }); }
        }
        let log; try { log = JSON.parse(await db.hget("diana:disparos", a.id) || "null"); } catch { log = null; } log = log || { n: 0, itens: [] };
        log.n = (log.n || 0) + okN; log.ultimo = new Date().toISOString();
        log.itens = [{ quando: log.ultimo, alcance: alvos.length, enviados: okN, erros: erroN, seg, status: "enviado" }].concat(log.itens || []).slice(0, 40);
        await db.hset("diana:disparos", a.id, JSON.stringify(log));
        return send(res, 200, { ok: true, alvos: alvos.length, enviados: okN, erros: erroN, detalhe: detalhe.slice(0, 10), disparos: log.n, ultimo: log.ultimo });
      }
      return send(res, 400, { error: { code: "bad_acao", message: "Ação desconhecida." } });
    }
    if (b.op === "anota") {
      if (!db) return send(res, 503, { error: { code: "sem_banco", message: "Banco indisponível." } });
      const acao = b.acao || "listar";
      if (acao === "add") { const t = String(b.texto || "").trim().slice(0, 2000); if (!t) return send(res, 400, { error: { code: "vazio", message: "Escreva a observação." } }); const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const rec = { id, em: Date.now(), texto: t, autor: String(b.autor || "").slice(0, 60) }; await db.hset("anota:lista", id, JSON.stringify(rec)); return send(res, 200, { ok: true, item: rec }); }
      if (acao === "del") { await db.hdel("anota:lista", String(b.id || "")); return send(res, 200, { ok: true }); }
      const h = await db.hgetall("anota:lista").catch(() => ({})); const itens = Object.values(h || {}).map(v => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean).sort((a, c) => c.em - a.em); return send(res, 200, { itens });
    }
    if (b.op === "vendapp") {
      const lib = require("./_lib"); const s = lib.leSessao(req);
      if (!s || s.papel !== "user") return send(res, 403, { error: { code: "so_vendedor", message: "Só para o acesso de vendedor." } });
      const u = await lib.leUsuario(s.uid); if (!u) return send(res, 404, { error: { code: "nao_achou", message: "Acesso não encontrado." } });
      const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
      const mes = /^\d{4}-\d\d$/.test(b.mes || "") ? b.mes : hoje.slice(0, 7);
      const [Y, M] = mes.split("-").map(Number), ultimo = new Date(Y, M, 0).getDate();
      const de = `${mes}-01`, ate = `${mes}-${String(ultimo).padStart(2, "0")}`;
      let r = { itens: [], soma: 0, lucro: 0 };
      try { r = await require("./_miami").miami({ v: "vendedorvendas", vendedor: u.nome, de, ate, mes }); } catch (e) {}
      return send(res, 200, { nome: u.nome, meta: +u.meta || 0, metaTipo: u.metaTipo === "loja" ? "loja" : "individual", mensagem: u.mensagem || "", mes, itens: r.itens || [], manut: r.manut || [], nOs: r.nOs || 0, manutBruto: r.manutBruto || 0, manutCom: r.manutCom || 0, soma: r.soma || 0, liquido: r.liquido || 0, lucro: r.lucro || 0, n: (r.itens || []).length, hoje });
    }
    if (b.op === "wa") {
      const cfg = JSON.parse((db && await db.hget("waha:cfg", "dados")) || "null") || {};
      const url = String(cfg.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, "");
      const key = String(cfg.key || "miami2026xyz "); // chave do WAHA do Paulo (com espaço no fim, como ficou salvo no Railway)
      const sessao = String(cfg.sessao || "default");
      const acao = b.acao || "status";
      const H = { "X-Api-Key": key, "Content-Type": "application/json" };
      // vendedor também reconecta e puxa histórico (Paulo, 12/12), mas trocar servidor e desconectar continua só do gerente
      if ((acao === "cfg_set" || acao === "logout") && !["gerente", "api"].includes(papelDe(req))) return send(res, 200, { erro: "Só o gerente pode fazer isso." });
      if (acao === "hist_status") { let p = null, u = null; try { p = JSON.parse((await db.hget("waha:hist", "pendente")) || "null"); u = JSON.parse((await db.hget("waha:hist", "ultimo")) || "null"); } catch (_) {} return send(res, 200, { pendente: p ? { em: p.em, horas: p.horas, feitas: (p.feitos || []).length } : null, ultimo: u }); }
      if (acao === "hist") { // puxa as mensagens antigas agora (b.novo = começar de novo com b.horas; sem novo = continua o que ficou pela metade)
        const W = require("./_wahahist"); if (b.novo) await W.marca(db, Math.min(720, Math.max(1, Math.round(+b.horas || 48))));
        const r = await W.tick(db, 45000); return send(res, 200, r);
      }
      if (acao === "cfg_set") { const novo = { url: String(b.url != null ? b.url : cfg.url || "").trim().replace(/\/$/, ""), key: (b.key != null && b.key !== "") ? String(b.key) : cfg.key || "", sessao: String(b.sessao || cfg.sessao || "default") }; if (db) await db.hset("waha:cfg", "dados", JSON.stringify(novo)); return send(res, 200, { ok: true, url: novo.url, sessao: novo.sessao, temKey: !!novo.key }); }
      if (acao === "cfg") return send(res, 200, { url, sessao, temKey: !!key });
      if (!url) return send(res, 200, { erro: "Configure o endereço do servidor na configuração avançada." });
      try {
        if (acao === "status") {
          const r = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H });
          if (r.status === 401) return send(res, 200, { erro: "Não consegui conectar (a chave do servidor não confere). Confira a configuração." });
          if (r.status === 404) return send(res, 200, { status: "STOPPED" });
          const j = await r.json().catch(() => ({})); return send(res, 200, { status: j.status || "?", me: j.me || null });
        }
        if (acao === "start") { // 14/12: religa a sessão PARADA sem desconectar o celular (sem QR)
          const st = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}/start`, { method: "POST", headers: H, signal: AbortSignal.timeout(30000) }).then(async r => ({ http: r.status, j: await r.json().catch(() => ({})) })).catch(e => ({ http: 0, j: { erro: e.message } }));
          try { await require("./_wahahist").garanteWebhook(db, url, sessao, H); } catch (_) {}
          await new Promise(r => setTimeout(r, 4000));
          const sj = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H }).then(r => r.json()).catch(() => ({}));
          return send(res, 200, { start: st.http, resp: st.j && (st.j.status || st.j.message || st.j.erro) || null, status: sj.status || null });
        }
        if (acao === "qr") {
          await fetch(`${url}/api/sessions`, { method: "POST", headers: H, body: JSON.stringify({ name: sessao, start: true, config: require("./_wahahist").CONFIG_NOVA }) }).catch(() => {});
          await require("./_wahahist").garanteStore(url, sessao, H); // histórico ligado é o padrão (27/11)
          await require("./_wahahist").garanteWebhook(db, url, sessao, H); // aviso de mensagem nova sempre ligado (02/12)
          const sr = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H });
          if (sr.status === 401) return send(res, 200, { erro: "Não consegui conectar (a chave do servidor não confere). Confira a configuração." });
          let sj = await sr.json().catch(() => ({}));
          if (sj.status === "WORKING") return send(res, 200, { status: "WORKING", me: sj.me || null });
          // FAILED/STOPPED (ex.: desconectou no celular e o login antigo ficou preso): limpa o login e religa até sair o QR (27/11)
          if (sj.status === "FAILED" || sj.status === "STOPPED") {
            await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}/logout`, { method: "POST", headers: H }).catch(() => {});
            await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}/restart`, { method: "POST", headers: H }).catch(() => {});
            for (let i = 0; i < 8; i++) { await new Promise(z => setTimeout(z, 2500)); sj = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H }).then(r => r.json()).catch(() => ({})); if (sj.status === "SCAN_QR_CODE" || sj.status === "WORKING") break; }
            if (sj.status === "WORKING") return send(res, 200, { status: "WORKING", me: sj.me || null });
          }
          const qr = await fetch(`${url}/api/${encodeURIComponent(sessao)}/auth/qr?format=image`, { headers: { "X-Api-Key": key, "Accept": "image/png" } });
          if (qr.status === 401) return send(res, 200, { erro: "Não consegui conectar (a chave do servidor não confere)." });
          if (!qr.ok) return send(res, 200, { status: sj.status || "?", erro: "O QR ainda não está pronto (status " + (sj.status || "?") + "). Tente de novo em alguns segundos." });
          const buf = Buffer.from(await qr.arrayBuffer()), ct = qr.headers.get("content-type") || "image/png";
          return send(res, 200, { status: sj.status || "SCAN_QR_CODE", qr: `data:${ct};base64,` + buf.toString("base64") });
        }
        if (acao === "logout") { await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}/stop`, { method: "POST", headers: H }).catch(() => {}); await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { method: "DELETE", headers: H }).catch(() => {}); return send(res, 200, { ok: true }); }
        if (acao === "send") { const fone = String(b.fone || "12988459158").replace(/\D+/g, ""); const texto = String(b.texto || "✅ Teste da DIANA — seu WhatsApp está conectado e enviando!"); const r = await require("./_dianamotor").waTexto({ url, key, sessao }, fone, texto); return send(res, 200, r.ok ? { ok: true, fone } : { ok: false, erro: r.erro }); }
      } catch (e) { return send(res, 200, { erro: "Não consegui conectar ao WhatsApp: " + String(e.message || e).slice(0, 140) }); }
      return send(res, 400, { error: { code: "bad", message: "ação desconhecida" } });
    }
    // cópia de segurança dos dados do app (Redis): só o dono (gerente ou chave da API)
    if (b.op === "redis_exporta") { if (!["gerente", "api"].includes(papelDe(req))) return send(res, 403, { error: { code: "so_dono", message: "Só o dono" } }); if (!db.todas) return send(res, 400, { error: { code: "sem_redis", message: "Redis não ligado" } });
      const K = (await db.todas()) || [], out = {}, FORA = /^(mcp:chave|api:chaves)$/; for (const k of K) { if (FORA.test(k)) { out[k] = { tipo: "omitido (chave de acesso; gere outra se precisar)" }; continue; } try { const t = await db.tipo(k); out[k] = { tipo: t, v: t === "hash" ? await db.hgetall(k) : t === "string" ? await db.get(k) : t === "set" ? await db.smembers(k) : t === "list" ? await db.lrange(k) : null }; } catch (e) { out[k] = { erro: e.message }; } }
      return send(res, 200, { em: new Date().toISOString(), chaves: K.length, dados: out }); }
    if (b.op === "mpint") { const wh = require("./_webhook"); const W = (await wh.lista(db)).map(({ segredo, ...w }) => ({ ...w, segredo: segredo.slice(0, 4) + "…" })); const apiN = Object.keys((await db.hgetall("api:chaves").catch(() => null)) || {}).length; return send(res, 200, { api: !!process.env.API_TOKEN || apiN > 0, apiN, webhooks: W, capi: { ...(({ token, ...x }) => x)(await auto.capiCfg(db)), pixels: (await auto.capiPixels(db)).map(p => ({ nome: p.nome, pixel: auto.capiPixel(p), modo: p.modo, codigo: !!p.codigo, chave: !!(p.token || process.env.META_ACCESS_TOKEN) })), token: !!process.env.META_ACCESS_TOKEN, ultimo: JSON.parse((await db.hget("capi:cfg", "ultimo")) || "null") }, ads: !!(process.env.META_ACCESS_TOKEN || process.env.WINDSOR_API_KEY) }); }
    if (b.op === "wh_add") { const w = await require("./_webhook").adiciona(db, b.url); return send(res, 200, { ok: true, id: w.id, segredo: w.segredo }); }
    if (b.op === "wh_edit") { const w = await require("./_webhook").edita(db, String(b.id || ""), b.mud || {}); return send(res, 200, { ok: true, segredo: b.mud && b.mud.novoSegredo ? w.segredo : undefined }); }
    if (b.op === "wh_del") { await require("./_webhook").remove(db, String(b.id || "")); return send(res, 200, { ok: true }); }
    if (b.op === "wh_test") return send(res, 200, await require("./_webhook").testa(db, String(b.id || "")));
    if (b.op === "mpEspelho") return send(res, 200, await require("./_mfsync").espelhaEstoque());
    if (b.op === "rodar") return send(res, 200, await rodar(db, null, +b.max || 0));
    // Pixel: modo (desligado | teste | ligado) e código de teste do Gerenciador de Eventos; capi_rodar manda agora
    if (b.op === "capi_cfg") {
      const L = await auto.capiPixels(db), i = Math.max(0, L.findIndex(p => p.id === (b.id || "principal"))), c = L[i], bool = (x, d) => x == null ? d : !!x;
      if (!c) return send(res, 404, { error: { code: "nao_achado", message: "Pixel não encontrado" } });
      const modo = ["desligado", "teste", "ligado"].includes(b.modo) ? b.modo : c.modo;
      const pixel = b.pixel != null ? String(b.pixel).replace(/\D/g, "").slice(0, 20) : c.pixel; if (pixel && pixel.length < 10) return send(res, 400, { error: { code: "valor", message: "O número do Pixel tem 15 ou 16 dígitos" } });
      if (pixel && L.some((p, k) => k !== i && auto.capiPixel(p) === pixel)) return send(res, 400, { error: { code: "valor", message: "Esse Pixel já está cadastrado" } });
      const n = { ...c, modo, nome: b.nome != null ? String(b.nome).trim().slice(0, 40) || c.nome : c.nome, codigo: String(b.codigo != null ? b.codigo : c.codigo).trim().slice(0, 40), pixel, dias: b.dias != null ? Math.min(7, Math.max(1, Math.round(+b.dias) || 7)) : c.dias,
        fontes: { mf: bool(b.fontes && b.fontes.mf, c.fontes.mf), site: bool(b.fontes && b.fontes.site, c.fontes.site) }, valor: ["venda", "dinheiro"].includes(b.valor) ? b.valor : c.valor,
        minimo: b.minimo != null ? Math.max(0, Math.round(+b.minimo || 0)) : c.minimo, dados: { email: bool(b.dados && b.dados.email, c.dados.email), nome: bool(b.dados && b.dados.nome, c.dados.nome), nasc: bool(b.dados && b.dados.nasc, c.dados.nasc), local: bool(b.dados && b.dados.local, c.dados.local) } };
      if (b.tokenApaga) delete n.token; else if (b.token != null && String(b.token).trim()) { const t = String(b.token).trim(); if (t.length < 30 || /\s/.test(t)) return send(res, 400, { error: { code: "valor", message: "Essa chave do Meta não parece certa" } }); n.token = t.slice(0, 600); }
      if (n.modo === "ligado" && !n.fontes.mf && !n.fontes.site) return send(res, 400, { error: { code: "valor", message: "Escolha pelo menos uma origem de vendas" } });
      L[i] = n; await auto.capiSalvaPixels(db, L);
      const { token, ...sem } = n; return send(res, 200, { ...sem, temToken: !!token });
    }
    if (b.op === "capi_px_add") {
      const L = await auto.capiPixels(db), pixel = String(b.pixel || "").replace(/\D/g, ""), nome = String(b.nome || "").trim().slice(0, 40);
      if (!nome) return send(res, 400, { error: { code: "valor", message: "Dê um nome para o Pixel" } });
      if (pixel.length < 10) return send(res, 400, { error: { code: "valor", message: "Coloque o número do Pixel (15 ou 16 dígitos)" } });
      if (L.some(p => auto.capiPixel(p) === pixel)) return send(res, 400, { error: { code: "valor", message: "Esse Pixel já está cadastrado" } });
      if (L.length >= 10) return send(res, 400, { error: { code: "valor", message: "Limite de 10 Pixels" } });
      const id = require("crypto").randomBytes(4).toString("hex"); L.push(auto.capiNorm({ id, nome, pixel, modo: "teste" })); await auto.capiSalvaPixels(db, L);
      return send(res, 200, { ok: true, id });
    }
    if (b.op === "capi_px_del") {
      const L = await auto.capiPixels(db); if (L.length <= 1) return send(res, 400, { error: { code: "valor", message: "Precisa ficar pelo menos um Pixel" } });
      const N = L.filter(p => p.id !== b.id); if (N.length === L.length) return send(res, 404, { error: { code: "nao_achado", message: "Pixel não encontrado" } });
      if (!N.some(p => p.id === "principal")) N[0].id = "principal";
      await auto.capiSalvaPixels(db, N); return send(res, 200, { ok: true });
    }
    if (b.op === "backup_info") { const meta = { ultimo: (u => u && (({ url, ...x }) => x)(u))(JSON.parse((await db.hget("backup:meta", "ultimo")) || "null")), erro: JSON.parse((await db.hget("backup:meta", "erro")) || "null") }; let lista = []; try { lista = (await require("./_backup").lista()).map(({ url, ...x }) => x); } catch (_) {} return send(res, 200, { ...meta, lista }); }
    if (b.op === "backup_agora") { try { const r = await require("./_backup").faz(); await db.hset("backup:meta", "ultimo", JSON.stringify(r)); const { url, ...sem } = r; return send(res, 200, sem); } catch (e) { await db.hset("backup:meta", "erro", JSON.stringify({ em: Date.now(), erro: String(e.message).slice(0, 300) })); return send(res, 502, { error: { code: "backup", message: String(e.message).slice(0, 300) } }); } }
    if (b.op === "capi_rodar") return send(res, 200, await capiRodar(db, false, b.id || null));
    if (b.op === "capi_previa") return send(res, 200, await capiRodar(db, true, b.id || "principal"));
    // refaz o texto do plano de hoje com a lista que já foi feita (sem mexer no DataCrazy)
    if (b.op === "plano") {
      const raw = await db.hget("crm:dias", hoje()); if (!raw) return send(res, 404, { error: { code: "sem_dia", message: "A lista de hoje ainda não foi montada" } });
      const s = await sessoes(), texto = plano(JSON.parse(raw), await estoque(s.mf));
      await db.hset("c:plano", hoje(), JSON.stringify({ dia: hoje(), texto, origem: "Montado pelo servidor às " + new Date().toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) + " com o CRM do dia" }));
      return send(res, 200, { ok: true, linhas: texto.split(String.fromCharCode(10)).length });
    }
    if (b.op === "tarefa") {
      const tipo = ["reativar", "acessorio", "posvenda"].concat(POR_DIA.blindagem ? ["blindagem"] : []).includes(b.tipo) ? b.tipo : "reativar";
      const para = ATEND[b.para] ? b.para : Object.keys(ATEND).find(k => FOLGA[diaSemana()] !== k);
      return send(res, 200, await rodar(db, { tipo, para, qtd: Math.min(15, Math.max(1, +b.qtd || 5)) }));
    }
    return send(res, 400, { error: { code: "bad_op", message: "op desconhecida" } });
  } catch (e) {
    return send(res, 500, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } });
  }
};
// usado nos testes
module.exports._t = { modelo, ofertas, escolher, notas, mensagem, telefone, plano };

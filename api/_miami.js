// Aba Miami Phone: consultas no banco próprio. A transação é somente leitura: daqui não sai nenhuma alteração.
const { Client } = require("pg");

const LOJA = 1;
const mesOk = m => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || "")) ? m : null);
const like = q => "%" + String(q || "").trim().replace(/[\\%_]/g, c => "\\" + c) + "%";
const digitos = q => String(q || "").replace(/\D/g, "");
const COL_ITEM = `produto_id_mf id, produto, descricao_completa descricao, tipo, estado, imei, serial, bateria, quantidade::float8 quantidade, valor_unitario::float8 unitario, desconto::float8 desconto, valor_total::float8 total, custo::float8 custo`;
const COL_VENDA = `id_mf id, to_char(data,'YYYY-MM-DD"T"HH24:MI') data, status, total::float8 total, cliente_id_mf cliente_id, cliente_nome, vendedor, tipo_venda, entrega, observacao`;

// Lucro de cada venda: mesma conta da tela Caixa do app (taxa real da maquininha, a partir dos pagamentos)
const TX_MF = [.9925, .9731, .9606, .9554, .9502, .9451, .9401, .9349, .9301, .9249, .9201, .9151, .9101, .8461, .8399, .8335, .8269, .82, .8542, .8064, .80, .7936];
const TX_REAL = [.9864, .9686, .9462, .9389, .9316, .9244, .9173, .9102, .9032, .8963, .8895, .8827, .8761, .8461, .8399, .8335, .8269, .82, .8128, .8064, .80, .7936];
const TX_NOVA = [0.9926, 0.9732, 0.9607, 0.9555, 0.9503, 0.9452, 0.9402, 0.935, 0.9302, 0.925, 0.9202, 0.9152, 0.9102, 0.8802, 0.8754, 0.8704, 0.8652, 0.8599, 0.8542, 0.8478, 0.8414, 0.835], TX_NOVA_DESDE = "2026-11-01";
const parcelasMF = r => { let n = 1, d = 9; for (let i = 1; i <= 21; i++) { const e = Math.abs(TX_MF[i] - r); if (e < d) { d = e; n = i; } } return n; };
const formaCx = f => { f = (f || "").toUpperCase(); if (f.includes("APARELHO")) return "troca"; if (f.includes("PIX")) return "pix"; if (f.includes("DINHEIRO")) return "din"; if (f.includes("DEBITO") || f.includes("DÉBITO")) return "deb"; if (f.includes("PARCELAMENTO")) return "parc"; if (f.includes("CREDITO") || f.includes("CRÉDITO")) return "cc"; return "outro"; };
const CX_IGN = new Set(["8633543"]), CX_SEM_TROCA = new Set(["8482113"]);
function lucroVenda(v, pgs) { if (!pgs.length) return { lucro: v.total - v.custo, semPag: true };
  if (pgs.some(x => x.fonte === "site")) { const ent = pgs.reduce((a, x) => { const f = formaCx(x.forma), n = Math.min(21, Math.max(1, +x.parcelas || 1)); return a + x.valor * (f === "deb" ? TX_NOVA[0] : f === "parc" || f === "cc" ? TX_NOVA[n] : 1); }, 0); return { lucro: ent - v.custo, semPag: false }; } let p = { pix: 0, din: 0, deb: 0, cc: 0, parc: 0, troca: 0, outro: 0 }; pgs.forEach(x => { p[formaCx(x.forma)] += x.valor; }); if (CX_SEM_TROCA.has(String(v.id)) && p.troca) { p.pix += p.troca; p.troca = 0; }
  const outros = p.pix + p.din + p.deb + p.troca + p.outro + p.cc; let parcB = v.bruto - outros; if (p.parc > 0 && parcB < p.parc) parcB = p.parc; const pr = Math.min(21, +v.parcReal || 0), n = p.parc > 0 ? (pr > 0 ? pr : parcelasMF(p.parc / parcB)) : 0, ncc = pr > 0 ? pr : v.iph ? 12 : 1, nova = v.dia >= TX_NOVA_DESDE, TX = nova ? TX_NOVA : TX_REAL, deb = p.deb * (nova ? TX_NOVA[0] : TX_REAL[1]), cart = (p.parc > 0 ? (p.parc / parcB >= 0.995 ? p.parc : p.parc / TX_MF[n]) * TX[n] : 0) + p.cc * TX[ncc]; return { lucro: p.pix + p.din + p.outro + deb + cart + p.troca - v.custo, semPag: false }; }
async function vendasComLucro(q, de, ate) {
  const V = await q("select v.id_mf id, to_char(v.data,'YYYY-MM-DD') dia, to_char(v.data,'YYYY-MM-DD\"T\"HH24:MI') data, v.total::float8 total, v.cliente_nome cliente, v.cliente_id_mf cliente_id, coalesce(nullif((select vx.vendedor_local from public.venda_extra vx where vx.id_mf=v.id_mf),''), v.vendedor) vendedor, coalesce(sum(i.custo*i.quantidade),0)::float8 custo, coalesce(sum(i.quantidade),0)::float8 qtd, coalesce(sum(case when coalesce(i.valor_total,0)<=0.009 and coalesce(i.desconto,0)>0 then 0 else coalesce(i.valor_cliente,0)*i.quantidade end),0)::float8 bruto, coalesce(sum(case when coalesce(i.valor_total,0)<=0.009 and coalesce(i.desconto,0)>0 then coalesce(i.custo,0)*i.quantidade else coalesce(i.valor_unitario,0)*i.quantidade end),0)::float8 produtos, coalesce(sum(case when coalesce(i.valor_total,0)>0.009 and upper(coalesce(i.tipo,'')) ~ '(IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR)' then coalesce(i.desconto,0) else 0 end),0)::float8 desconto, coalesce(sum(case when coalesce(i.valor_total,0)<=0.009 and coalesce(i.desconto,0)>0 then coalesce(i.custo,0)*i.quantidade else 0 end),0)::float8 brindes, bool_or(upper(coalesce(i.tipo,''))='IPHONE') iph, coalesce(sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)),0)::float8 fatc, string_agg(i.produto, ', ' order by i.valor_total desc nulls last) resumo from public.vendas v left join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=$1 and v.status='concluido' and v.data::date between $2::date and $3::date group by v.id_mf, v.data, v.total, v.cliente_nome, v.cliente_id_mf, v.vendedor order by v.data desc", [LOJA, de, ate]);
  const X = await q("select c.venda_id_mf id, c.valor::float8 valor, c.forma, c.fonte, c.parcelas from public.caixa c join public.vendas v on v.loja_id=c.loja_id and v.id_mf=c.venda_id_mf where c.loja_id=$1 and c.origem='Vendas' and v.data::date between $2::date and $3::date", [LOJA, de, ate]);
  const por = {}; X.forEach(x => (por[x.id] = por[x.id] || []).push(x));
  // número real de parcelas que o Mercado Fone gravou (a taxa da maquininha depende dele)
  const VPr = V.length ? await q("select venda_id_mf id, max(parcela) parcela from public.venda_pagamentos where venda_id_mf = any($1::bigint[]) group by 1", [V.map(v => v.id)]) : [], prPor = {}; VPr.forEach(z => { prPor[+z.id] = +z.parcela || 0; }); V.forEach(v => { v.parcReal = prPor[+v.id] || 0; });
  return V.filter(v => !CX_IGN.has(String(v.id))).map(v => { if (v.fatc > 0.009) v.total = v.fatc; const l = lucroVenda(v, por[v.id] || []); return { ...v, lucro: l.lucro, semPag: l.semPag }; });
}
// 25/12/2026 (Paulo): FATURAMENTO DIVIDIDO — lacrado, seminovo, outros aparelhos, acessórios e assistência, cada um com o que entrou limpo, custo, lucro e margem.
// O valor e o que entrou limpo da venda são repartidos pelo preço de cada item; brinde é custo do aparelho da venda. A soma das partes = total do painel.
const PARTES = [["lacr", "iPhone lacrado"], ["semi", "iPhone seminovo"], ["outros", "Outros aparelhos"], ["acc", "Acessórios"], ["assist", "Assistência"]];
function parteDe(i) {
  const t = String(i.tipo || "").toUpperCase(), p = String(i.produto || "").toUpperCase().replace(/^[0-9]+ - /, ""), e = String(i.estado || "").toUpperCase();
  if (/^ASSIST/.test(t)) return "assist";
  if (t === "IPHONE" || (!t && /^(SN - )?IPHONE/.test(p))) return /NOVO|LACR/.test(e) && !/SEMI|USAD/.test(e) ? "lacr" : "semi";
  if (/^(IPAD|APPLE ?WATCH|MAC|CELULAR)/.test(t || p)) return "outros";
  return "acc";
}
function divide(L, itens, osP) {
  const P = {}, por = {}; PARTES.forEach(([k, nome]) => { P[k] = { k, nome, fat: 0, liquido: 0, custo: 0, lucro: 0, qtd: 0 }; }); itens.forEach(i => (por[i.id] = por[i.id] || []).push(i));
  for (const v of L) {
    const it = (por[v.id] || []).map(i => ({ ...i, k: parteDe(i), vt: Math.max(0, +i.vt || 0), c: (+i.c || 0) * (+i.q || 0) })), pagos = it.filter(i => i.vt > 0.009), base = pagos.reduce((a, i) => a + i.vt, 0);
    const maior = (pagos.length ? pagos : it).slice().sort((a, b) => b.vt - a.vt || b.c - a.c)[0], kM = maior ? maior.k : "acc", entrou = v.lucro + v.custo;
    if (base) pagos.forEach(i => { const x = P[i.k]; x.fat += v.total * i.vt / base; x.liquido += entrou * i.vt / base; x.qtd += +i.q || 0; }); else { P[kM].fat += v.total; P[kM].liquido += entrou; }
    let usado = 0; it.forEach(i => { P[i.vt > 0.009 ? i.k : kM].custo += i.c; usado += i.c; }); P[kM].custo += v.custo - usado;
  }
  const a = P.assist; a.fat += osP.recebido; a.liquido += osP.liquido; a.custo += osP.custo; a.qtd += osP.n;
  const r = n => Math.round(n * 100) / 100, tot = L.reduce((s, v) => s + v.total, 0) + osP.recebido;
  return PARTES.map(([k]) => { const x = P[k], lucro = x.liquido - x.custo; return { ...x, fat: r(x.fat), liquido: r(x.liquido), custo: r(x.custo), lucro: r(lucro), margem: x.liquido > 0 ? r(lucro / x.liquido * 100) : null, parte: tot > 0 ? r(x.fat / tot * 100) : 0 }; });
}
// Retorno (como a planilha RETORNO): cada venda com bruto, formas, parcelas, taxa da maquininha, líquido, retorno em conta, custo e lucro.
// Mesma conta do lucro das vendas (lucroVenda); aqui só abre as partes.
function detVenda(v, pgs) {
  const r2 = x => Math.round(x * 100) / 100;
  if (!pgs.length) return { semPag: true, hora: v.total, vista: v.total, deb: 0, cred: 0, parcelas: 0, troca: 0, cobrado: v.total, liquido: v.total, taxa: 0 };
  if (pgs.some(x => x.fonte === "site")) { const d = { vista: 0, deb: 0, cred: 0, parcelas: 0, troca: 0, liquido: 0 };
    pgs.forEach(x => { const f = formaCx(x.forma), n = Math.min(21, Math.max(1, +x.parcelas || 1)); if (f === "troca") d.troca += x.valor; else if (f === "deb") d.deb += x.valor; else if (f === "parc" || f === "cc") { d.cred += x.valor; d.parcelas = Math.max(d.parcelas, n); } else d.vista += x.valor;
      d.liquido += x.valor * (f === "deb" ? TX_NOVA[0] : f === "parc" || f === "cc" ? TX_NOVA[n] : 1); if (f !== "troca" && f !== "parc" && f !== "cc") d.hora = (d.hora || 0) + x.valor * (f === "deb" ? TX_NOVA[0] : 1); });
    const cobrado = d.vista + d.deb + d.cred + d.troca; return { ...d, cobrado: r2(cobrado), liquido: r2(d.liquido), taxa: r2(cobrado - d.liquido), semPag: false }; }
  let p = { pix: 0, din: 0, deb: 0, cc: 0, parc: 0, troca: 0, outro: 0 }; pgs.forEach(x => { p[formaCx(x.forma)] += x.valor; }); if (CX_SEM_TROCA.has(String(v.id)) && p.troca) { p.pix += p.troca; p.troca = 0; }
  const outros = p.pix + p.din + p.deb + p.troca + p.outro + p.cc; let parcB = v.bruto - outros; if (p.parc > 0 && parcB < p.parc) parcB = p.parc;
  const pr = Math.min(21, +v.parcReal || 0), n = p.parc > 0 ? (pr > 0 ? pr : parcelasMF(p.parc / parcB)) : 0, ncc = pr > 0 ? pr : v.iph ? 12 : 1, nova = v.dia >= TX_NOVA_DESDE, TX = nova ? TX_NOVA : TX_REAL, deb = p.deb * (nova ? TX_NOVA[0] : TX_REAL[1]), cart = (p.parc > 0 ? (p.parc / parcB >= 0.995 ? p.parc : p.parc / TX_MF[n]) * TX[n] : 0) + p.cc * TX[ncc];
  const vista = p.pix + p.din + p.outro, cred = (p.parc > 0 ? parcB : 0) + p.cc, cobrado = vista + p.deb + cred + p.troca, liquido = vista + deb + cart + p.troca;
  return { semPag: false, hora: r2(vista + deb), vista: r2(vista), deb: r2(p.deb), cred: r2(cred), parcelas: p.parc > 0 ? n : p.cc > 0 ? ncc : 0, troca: r2(p.troca), cobrado: r2(cobrado), liquido: r2(liquido), taxa: r2(cobrado - liquido) };
}
async function retorno(q, b) {
  const m = mesOk(b.mes); if (!m) throw new Error("Mês inválido");
  const de = m + "-01", ate = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
  const L = await vendasComLucro(q, de, ate), ids = L.map(v => v.id);
  const X = ids.length ? await q("select venda_id_mf id, valor::float8 valor, forma, fonte, parcelas from public.caixa where loja_id=$1 and origem='Vendas' and venda_id_mf = any($2::bigint[])", [LOJA, ids]) : [], por = {}; X.forEach(x => (por[x.id] = por[x.id] || []).push(x));
  const VP = ids.length ? await q("select venda_id_mf id, max(parcela) parcela from public.venda_pagamentos where venda_id_mf = any($1::bigint[]) group by 1", [ids]) : [];
  const itens = L.map(v => { const d = detVenda(v, por[v.id] || []), vp = VP.find(z => +z.id === +v.id); if (vp && +vp.parcela > 0 && d.cred > 0) d.parcelas = +vp.parcela;
    return { id: v.id, data: v.data, vendedor: v.vendedor, cliente: v.cliente, resumo: v.resumo, qtd: v.qtd, custo: v.custo, produtos: v.produtos, desconto: v.desconto, total: v.total, ...d, retorno: Math.round((d.liquido - d.troca) * 100) / 100, lucro: v.lucro }; }).sort((a, b) => a.data < b.data ? -1 : 1);
  const s = k => itens.reduce((a, x) => a + (+x[k] || 0), 0);
  return { mes: m, itens, totais: { n: itens.length, total: s("total"), cobrado: s("cobrado"), vista: s("vista"), deb: s("deb"), cred: s("cred"), troca: s("troca"), hora: s("hora"), taxa: s("taxa"), liquido: s("liquido"), retorno: s("retorno"), custo: s("custo"), lucro: s("lucro"), desconto: s("desconto"), qtd: s("qtd"), sem: itens.filter(x => x.semPag).length } };
}
const resumo = L => { const t = L.reduce((a, v) => ({ fat: a.fat + v.total, custo: a.custo + (+v.custo || 0), lucro: a.lucro + v.lucro, vendas: a.vendas + 1, qtd: a.qtd + v.qtd, sem: a.sem + (v.semPag ? 1 : 0) }), { fat: 0, custo: 0, lucro: 0, vendas: 0, qtd: 0, sem: 0 }); return t; };
const dataOk = d => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : null);
const consultas = {
  // Vendas de quem veio de anúncio (Meta Ads na DIANA): casa pelo final do telefone (8 dígitos) do cadastro do cliente
  async anuncioVendas(q, b) {
    const de = dataOk(b.de), ate = dataOk(b.ate); if (!de || !ate) throw new Error("Período inválido");
    const fins = [...new Set((b.tels || []).map(t => String(t).replace(/\D/g, "").slice(-8)).filter(t => t.length === 8))];
    const TP = new Set((await q("select id_mf::text id from public.vendas where loja_id=$1 and status='concluido' and data::date between $2::date and $3::date and tipo_venda ilike 'tr%fego pago%'", [LOJA, de, ate])).map(x => x.id));
    if (!fins.length && !TP.size) return { itens: [] };
    const todas = await vendasComLucro(q, de, ate), marcadas = todas.filter(v => TP.has(String(v.id)));
    const cids = [...new Set(marcadas.map(v => String(v.cliente_id)).filter(Boolean))];
    const C = await q("select id_mf::text id, nome, regexp_replace(coalesce(telefone,''),'\\D','','g') tel from public.clientes where loja_id=$1 and (right(regexp_replace(coalesce(telefone,''),'\\D','','g'),8) = any($2::text[]) or id_mf::text = any($3::text[]))", [LOJA, fins, cids]);
    const P = {}; C.forEach(c => { P[c.id] = c; }); const F = new Set(fins);
    const L = todas.filter(v => (P[String(v.cliente_id)] && F.has(P[String(v.cliente_id)].tel.slice(-8))) || TP.has(String(v.id)));
    return { itens: L.map(v => ({ marcada: TP.has(String(v.id)), id: v.id, data: v.data, dia: v.dia, cliente: v.cliente || (P[String(v.cliente_id)] || {}).nome || "", fim: P[String(v.cliente_id)] ? P[String(v.cliente_id)].tel.slice(-8) : "", total: Math.round(v.total * 100) / 100, lucro: Math.round(v.lucro * 100) / 100, produtos: String(v.resumo || "").slice(0, 160), vendedor: v.vendedor || "" })) };
  },
  // Comparativo de vendedores (só gerente): 3 meses, cada um do dia 1 até o mesmo dia (ex.: 1 a 16)
  async comparativo(q, b) {
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const base = mesOk(b.mes) || hoje.slice(0, 7), dia = Math.min(31, Math.max(1, +b.dia || +hoje.slice(8, 10)));
    const addM = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
    const meses = [addM(base, -2), addM(base, -1), base];
    const vl = {}; try { (await q("select id_mf id, vendedor_local vl from public.venda_extra where vendedor_local is not null and vendedor_local <> ''", [])).forEach(r => { vl[r.id] = r.vl; }); } catch (e) {}
    const out = [];
    for (const m of meses) {
      const ult = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(), de = m + "-01", ate = m + "-" + String(Math.min(dia, ult)).padStart(2, "0");
      const L = await vendasComLucro(q, de, ate), ids = L.map(v => v.id);
      const X = ids.length ? await q("select venda_id_mf id, valor::float8 valor, forma, fonte, parcelas from public.caixa where loja_id=$1 and origem='Vendas' and venda_id_mf = any($2::bigint[])", [LOJA, ids]) : [], por = {}; X.forEach(x => (por[x.id] = por[x.id] || []).push(x));
      const I = ids.length ? await q("select venda_id_mf id, upper(coalesce(tipo,'')) tipo, upper(coalesce(estado,'')) estado, coalesce(quantidade,1)::float8 q, coalesce(valor_total,0)::float8 vt, coalesce(desconto,0)::float8 d, coalesce(custo,0)::float8 c, upper(coalesce(produto,'')) p from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[])", [LOJA, ids]) : [], itens = {}; I.forEach(x => (itens[x.id] = itens[x.id] || []).push(x));
      const V = {}, zero = n => ({ nome: n, vendas: 0, bruto: 0, liquido: 0, lucro: 0, custo: 0, iph: 0, semi: 0, lacr: 0, outros: 0, acc: 0, accFat: 0, semPag: 0, prod: 0, v2: 0, brindes: 0, amet: 0, ametFat: 0, ametCusto: 0, desc: 0 });
      const tot = zero("TOTAL DA LOJA");
      for (const v of L) {
        const nome = String(vl[v.id] || v.vendedor || "Sem vendedor").trim().toUpperCase(), x = V[nome] || (V[nome] = zero(nome)), d = detVenda(v, por[v.id] || []);
        const soma = { vendas: 1, bruto: v.total, liquido: d.semPag ? v.total : d.liquido, lucro: v.lucro, custo: +v.custo || 0, iph: 0, semi: 0, lacr: 0, outros: 0, acc: 0, accFat: 0, semPag: d.semPag ? 1 : 0, prod: 0, v2: 0, brindes: 0, amet: 0, ametFat: 0, ametCusto: 0, desc: 0 };
        for (const it of itens[v.id] || []) {
          const ehAmet = /AMET/.test(it.p);
          // brinde = capa/película que saiu de graça (valor zero com desconto), menos as da AMET: não conta como produto vendido
          if (!ehAmet && /^(CAPA|PELICULA)/.test(it.tipo) && it.vt <= 0.009) { soma.brindes += it.q; continue; }
          if (it.vt <= 0.009 && it.d > 0) continue; // outro brinde
          soma.prod += it.q; soma.desc += it.d; // desconto dado no preço (brinde não entra)
          if (ehAmet) { soma.amet += it.q; soma.ametFat += it.vt; soma.ametCusto += it.c * it.q; }
          if (it.tipo === "IPHONE") { soma.iph += it.q; if (/NOVO|LACR/.test(it.estado) && !/SEMI|USAD/.test(it.estado)) soma.lacr += it.q; else soma.semi += it.q; }
          else if (/^(IPAD|APPLE ?WATCH|MAC|CELULAR)/.test(it.tipo)) soma.outros += it.q;
          else if (!/^ASSIST/.test(it.tipo)) { soma.acc += it.q; soma.accFat += it.vt; }
        }
        if (soma.prod >= 2) soma.v2 = 1;
        for (const k of Object.keys(soma)) { x[k] += soma[k]; tot[k] += soma[k]; }
      }
      const r2 = o => { for (const k of ["bruto", "liquido", "lucro", "custo", "accFat", "ametFat", "ametCusto", "desc"]) o[k] = Math.round(o[k] * 100) / 100; return o; };
      out.push({ mes: m, de, ate, vendedores: Object.values(V).map(r2).sort((a, c) => c.bruto - a.bruto), total: r2(tot) });
    }
    return { dia, hoje, meses: out };
  },
  async dash(q, b) {
    const de = dataOk(b.de), ate = dataOk(b.ate); if (!de || !ate || de > ate) throw new Error("Período inválido");
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()), ini = hoje.slice(0, 8) + "01";
    const L = await vendasComLucro(q, de, ate), M = await vendasComLucro(q, ini, hoje), r = resumo(L), m = resumo(M);
    // 16/12/2026 (Paulo): MANUTENÇÃO (OS) entra SEMPRE no faturamento e no lucro — mesma conta da tela Lucro limpo (sem dobrar, taxa da maquininha e custo de peças/serviços descontados)
    const F = require("./_financas"), osP = await F.osPeriodo(q, de, ate), osM = await F.osPeriodo(q, ini, hoje);
    const tk = { ticket: r.vendas ? r.fat / r.vendas : 0, lucroMedio: r.vendas ? r.lucro / r.vendas : 0 }; // ticket e lucro médio continuam só das vendas
    r.fat += osP.recebido; r.lucro += osP.lucro; r.custo += osP.custo; m.fat += osM.recebido; m.lucro += osM.lucro;
    const IT = L.length ? await q("select venda_id_mf id, tipo, estado, produto, coalesce(quantidade,0)::float8 q, coalesce(valor_total,0)::float8 vt, coalesce(custo,0)::float8 c from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[])", [LOJA, L.map(v => v.id)]) : [], partes = divide(L, IT, osP);
    const manut = { recebido: Math.round(osP.recebido * 100) / 100, lucro: Math.round(osP.lucro * 100) / 100, n: osP.n };
    const dia = +hoje.slice(8, 10), dm = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7), 0)).getUTCDate(), pj = x => x / Math.max(1, dia) * dm;
    const chartDe = de === ate ? ini : de, chartAte = de === ate ? hoje : ate, CH = de === ate ? M : L, porDia = {}; CH.forEach(v => { const x = porDia[v.dia] || (porDia[v.dia] = { d: v.dia, v: 0, n: 0 }); x.v += v.total; x.n++; });
    for (const [d0, o] of Object.entries((de === ate ? osM : osP).porDia)) { const x = porDia[d0] || (porDia[d0] = { d: d0, v: 0, n: 0 }); x.v += o.v; }
    const os = await q("select coalesce(situacao,'Sem situação') s, count(*)::int n from public.ordens_servico o where o.loja_id=$1 and not exists (select 1 from public.os_extra xx where xx.id_mf=o.id_mf and xx.dados->>'excluida'='true') and left(dados->>'dataCriacao',10) between $2 and $3 group by 1 order by 2 desc", [LOJA, chartDe, chartAte]);
    const fora = (await q("select count(*)::int n, coalesce(sum(total),0)::float8 soma from public.vendas where loja_id=$1 and status='concluido' and data::date between $2::date and $3::date and id_mf = any($4::bigint[])", [LOJA, de, ate, [...CX_IGN]]))[0];
    return { de, ate, fora, ...r, manut, partes, ...tk, liquido: r.custo + r.lucro, pct: r.custo + r.lucro > 0 ? r.lucro / (r.custo + r.lucro) * 100 : 0, proj: { fat: pj(m.fat), lucro: pj(m.lucro), vendas: pj(m.vendas), qtd: pj(m.qtd) }, grafico: { de: chartDe, ate: chartAte, dias: Object.values(porDia) }, os, ultimas: L.slice(0, 30).map(v => ({ id: v.id, data: v.data, vendedor: v.vendedor, cliente: v.cliente, resumo: v.resumo, produtos: v.produtos, desconto: v.desconto, total: v.total, lucro: v.lucro, semPag: v.semPag })) };
  },
  async grafico(q, b) {
    const de = dataOk(b.de), ate = dataOk(b.ate); if (!de || !ate) throw new Error("Período inválido");
    return { dias: await q("select to_char(v.data,'YYYY-MM-DD') d, coalesce(sum(coalesce(nullif(it.s,0),v.total)),0)::float8 v, count(*)::int n from public.vendas v left join lateral (select sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)) s from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) it on true where v.loja_id=$1 and v.status='concluido' and v.data::date between $2::date and $3::date group by 1 order by 1", [LOJA, de, ate]) };
  },
  async rel(q, b) {
    const m = mesOk(b.mes), V = "public.vendas v", I = "public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf";
    const pedeMes = () => { if (!m) throw new Error("Mês inválido"); return m; };
    if (b.tipo === "clientes") return { linhas: await q(`select c.id_mf id, c.nome, c.telefone, c.email, to_char(max(v.data),'YYYY-MM-DD') ultima, count(distinct v.id_mf)::int compras, coalesce(sum(i.quantidade),0)::float8 itens, coalesce(sum(i.valor_total),0)::float8 total, coalesce(sum(i.valor_total-coalesce(i.custo,0)*i.quantidade),0)::float8 margem from public.clientes c join public.vendas v on v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido' join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where c.loja_id=$1 group by c.id_mf,c.nome,c.telefone,c.email order by total desc limit 200`, [LOJA]) };
    if (b.tipo === "aniver") { const mm = pedeMes().slice(5, 7); return { linhas: await q(`select c.id_mf id, c.nome, c.telefone, c.email, to_char(c.nascimento,'DD/MM') aniversario, to_char(c.ultima_compra,'YYYY-MM-DD') ultima, (select i.produto from public.vendas v join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido' order by v.data desc, i.valor_total desc nulls last limit 1) produto from public.clientes c where c.loja_id=$1 and to_char(c.nascimento,'MM')=$2 order by to_char(c.nascimento,'DD'), c.nome`, [LOJA, mm]) }; }
    if (b.tipo === "itens") return { linhas: await q(`select coalesce(i.tipo,'Sem tipo') tipo, coalesce(i.estado,'') estado, i.produto, sum(i.quantidade)::float8 qtd, sum(i.valor_total)::float8 total, coalesce(sum(i.custo*i.quantidade),0)::float8 custo, coalesce(sum(case when upper(coalesce(i.tipo,'')) ~ '(IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR)' then i.desconto else 0 end),0)::float8 desconto from ${I} where i.loja_id=$1 and v.status='concluido' and to_char(v.data,'YYYY-MM')=$2 group by 1,2,3 order by total desc nulls last limit 400`, [LOJA, pedeMes()]) };
    if (b.tipo === "resumo") return { linhas: await q("select coalesce(tipo,'Sem tipo') tipo, sum(quantidade)::int qtd, sum(quantidade*coalesce(custo,0))::float8 custo, sum(quantidade*coalesce(venda,0))::float8 potencial from public.produtos where loja_id=$1 and quantidade>0 group by 1 order by custo desc", [LOJA]) };
    if (b.tipo === "vendedores") return { linhas: await q(`select coalesce(v.vendedor,'Sem vendedor') vendedor, count(*)::int vendas, sum(v.total)::float8 total, (select coalesce(sum(i.quantidade),0)::float8 from ${I} where i.loja_id=$1 and v.status='concluido' and to_char(v.data,'YYYY-MM')=$2 and coalesce(v.vendedor,'Sem vendedor')=x.vendedor) itens, (select coalesce(sum(i.custo*i.quantidade),0)::float8 from ${I} where i.loja_id=$1 and v.status='concluido' and to_char(v.data,'YYYY-MM')=$2 and coalesce(v.vendedor,'Sem vendedor')=x.vendedor) custo from ${V} cross join lateral (select coalesce(v.vendedor,'Sem vendedor') vendedor) x where v.loja_id=$1 and v.status='concluido' and to_char(v.data,'YYYY-MM')=$2 group by 1, x.vendedor order by total desc`, [LOJA, pedeMes()]) };
    throw new Error("Relatório desconhecido");
  },
  // Lista de vendas com filtro por coluna
  async vendaslista(q, b) {
    const f = ["v.loja_id=$1"], p = [LOJA], add = (sql, v) => { p.push(v); const n = "$" + p.length; f.push(sql.replace("?", n).replace(/\$[FS]/g, n).replace(/ilike \?/g, "ilike " + n)); };
    const tx = k => String(b[k] || "").trim();
    if (tx("id")) add("v.id_mf::text like ?", "%" + tx("id").replace(/\D/g, "") + "%");
    if (tx("cliente")) add("v.cliente_nome ilike ?", like(tx("cliente")));
    if (tx("vendedor")) add("coalesce((select nullif(vx.vendedor_local,'') from public.venda_extra vx where vx.id_mf=v.id_mf), v.vendedor) = ?", tx("vendedor"));
    if (dataOk(tx("data"))) add("v.data::date = ?::date", tx("data"));
    if (tx("tipo")) add("v.tipo_venda = ?", tx("tipo"));
    if (dataOk(tx("de"))) add("v.data::date >= ?::date", tx("de"));
    if (dataOk(tx("ate"))) add("v.data::date <= ?::date", tx("ate"));
    if (tx("forma")) add("(exists (select 1 from public.caixa c where c.venda_id_mf=v.id_mf and c.forma ilike ?) or exists (select 1 from public.venda_pagamentos vp where vp.venda_id_mf=v.id_mf and vp.forma ilike ?))".replace("?)", "$F)"), like(tx("forma")));
    if (tx("produto") || tx("modelo")) add("exists (select 1 from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and i.produto ilike ?)", like(tx("produto") || tx("modelo")));
    if (tx("serial")) add("(exists (select 1 from public.venda_pagamentos vp where vp.venda_id_mf=v.id_mf and vp.detalhes ilike $S) or exists (select 1 from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and (i.serial ilike $S or i.imei ilike ?)))", like(tx("serial")));
    if (isFinite(parseFloat(tx("valor").replace(/\./g, "").replace(",", ".")))) add("v.total = ?::numeric", parseFloat(tx("valor").replace(/\./g, "").replace(",", ".")));
    const st = { concluido: ["concluido"], orcamento: ["orcamento"], cancelada: ["cancelada"], todos: ["concluido", "orcamento", "cancelada"] }[tx("status")] || ["concluido", "orcamento"];
    add("v.status = any(?::text[])", st);
    const w = f.join(" and "), lim = Math.min(300, Math.max(50, +b.limite || 100));
    const itens = await q(`select v.id_mf id, to_char(v.data,'YYYY-MM-DD"T"HH24:MI') data, v.status, coalesce(nullif(it.s,0), v.total)::float8 total, v.cliente_nome, coalesce(nullif(ve.vendedor_local,''), v.vendedor) vendedor, coalesce(nullif(ve.tipo_local,''), v.tipo_venda) tipo_venda, v.origem, exists(select 1 from public.venda_extra x where x.id_mf=v.id_mf and to_jsonb(x)->>'pelo_site'='true') pelo_site from public.vendas v left join public.venda_extra ve on ve.id_mf=v.id_mf left join lateral (select sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)) s from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) it on true where ${w} order by ${{id:"v.id_mf",cliente:"v.cliente_nome",vendedor:"v.vendedor",data:"v.data",tipo:"v.tipo_venda",valor:"coalesce(nullif(it.s,0),v.total)",status:"v.status"}[b.ordem]||"v.data"} ${b.dir==="asc"?"asc":"desc"} nulls last, v.data desc, v.id_mf desc limit ${lim}`, p);
    const t = (await q(`select count(*)::int n, coalesce(sum(coalesce(nullif(it.s,0),v.total)) filter (where v.status='concluido'),0)::float8 soma from public.vendas v left join lateral (select sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)) s from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) it on true where ${w}`, p))[0];
    const vendedores = (await q("select distinct vendedor v from public.vendas where loja_id=$1 and vendedor is not null order by 1", [LOJA])).map(x => x.v);
    const tipos = (await q("select distinct tipo_venda v from public.vendas where loja_id=$1 and tipo_venda is not null order by 1", [LOJA])).map(x => x.v);
    return { itens, total: t.n, soma: t.soma, vendedores, tipos };
  },
  // Lista de clientes com filtro por coluna e os números do topo
  async clienteslista(q, b) {
    const f = ["c.loja_id=$1"], p = [LOJA], add = (sql, v) => { p.push(v); f.push(sql.replace(/\?/g, "$" + p.length)); };
    const tx = k => String(b[k] || "").trim();
    if (tx("id")) add("c.id_mf::text like ?", "%" + tx("id").replace(/\D/g, "") + "%");
    if (tx("nome")) add("c.nome ilike ?", like(tx("nome")));
    if (digitos(tx("cpf"))) add("regexp_replace(coalesce(c.cpf_cnpj,''),'\\D','','g') like ?", "%" + digitos(tx("cpf")) + "%");
    if (digitos(tx("telefone"))) add("regexp_replace(coalesce(c.telefone,''),'\\D','','g') like ?", "%" + digitos(tx("telefone")) + "%");
    if (tx("email")) add("c.email ilike ?", like(tx("email")));
    if (tx("produto")) add("exists (select 1 from public.vendas v join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido' and i.produto ilike ?)", like(tx("produto")));
    if (b.tipo === "compradores") f.push("exists (select 1 from public.vendas vt where vt.loja_id=c.loja_id and vt.cliente_id_mf=c.id_mf and vt.status='concluido')");
    else if (b.tipo === "leads") f.push("not exists (select 1 from public.vendas vt where vt.loja_id=c.loja_id and vt.cliente_id_mf=c.id_mf and vt.status='concluido')");
    const w = f.join(" and "), lim = Math.min(300, Math.max(50, +b.limite || 100));
    const itens = await q(`select c.id_mf id, c.nome, c.cpf_cnpj, c.telefone, c.email, c.origem, (select string_agg(x.produto, ', ') from (select i.produto from public.vendas v join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido' and v.data=(select max(v3.data) from public.vendas v3 where v3.loja_id=c.loja_id and v3.cliente_id_mf=c.id_mf and v3.status='concluido') order by i.valor_total desc nulls last limit 3) x) ultimo_produto, (select coalesce(sum(coalesce(ig.valor_cliente,0)*ig.quantidade - coalesce(ig.desconto,0)),0)::float8 from public.vendas vg join public.venda_itens ig on ig.loja_id=vg.loja_id and ig.venda_id_mf=vg.id_mf where vg.loja_id=c.loja_id and vg.cliente_id_mf=c.id_mf and vg.status='concluido') gasto, (select count(*)::int from public.vendas vc where vc.loja_id=c.loja_id and vc.cliente_id_mf=c.id_mf and vc.status='concluido') compras, (select max(vd.data) from public.vendas vd where vd.loja_id=c.loja_id and vd.cliente_id_mf=c.id_mf and vd.status='concluido') ultima_compra from public.clientes c where ${w} order by c.id_mf desc limit ${lim}`, p);
    const total = (await q(`select count(*)::int n from public.clientes c where ${w}`, p))[0].n;
    const k = (await q("with c as (select v.cliente_id_mf id, count(*) n from public.vendas v join public.clientes x on x.loja_id=v.loja_id and x.id_mf=v.cliente_id_mf where v.loja_id=$1 and v.status='concluido' and x.nome not ilike 'consumidor%' group by 1) select count(*)::int compraram, count(*) filter (where n>=2)::int voltaram from c", [LOJA]))[0];
    const cadastro = (await q("select count(*)::int n from public.clientes where loja_id=$1 and origem='cadastro'", [LOJA]))[0].n;
    return { itens, total, cadastro, compraram: k.compraram, voltaram: k.voltaram };
  },
  // todos os clientes com o que precisa para baixar (Meta, planilha, PDF); o Consumidor Padrão fica de fora
  // vendas item a item no formato do Mercado Fone (o mesmo que o app recebe), para a tela Metas do site rodar o código do app
  async trocas(q, b) { return require("./_trocas").lista(q, b); },
  // 16/12/2026 (Paulo: "as OS também entram na meta total"): valor limpo da manutenção de cada vendedor por mês (mesma conta do Retorno)
  async osmeta(q, b) {
    const F = require("./_financas"), hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).slice(0, 7), meses = {};
    let m = mesOk(b.de) || (() => { const d = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 6, 1)); return d.toISOString().slice(0, 7); })();
    for (let i = 0; i < 13 && m <= hoje; i++) { const r = await F.osRetorno(q, m), o = {};
      for (const x of r.itens || []) { const k = String(x.vendedor || "SEM VENDEDOR").trim().toUpperCase() || "SEM VENDEDOR", y = o[k] || (o[k] = { liq: 0, n: 0 }); y.liq = Math.round((y.liq + x.liquido) * 100) / 100; y.n++; }
      meses[m] = o; const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)); m = d.toISOString().slice(0, 7); }
    return { meses };
  },
  async appvendas(q, b) {
    const de = dataOk(b.de) || "2026-01-01";
    const K = ["vendaId", "dataVenda", "statusVenda", "vendedorNome", "tipoProdutoDescricao", "aparelhoDescricao", "produtoDescricao", "gbDescricao", "corDescricao", "estadoProdutoDescricao", "clienteId", "clienteNome", "imei1", "serialNumber", "obsItem", "quantidade", "valorTotal", "desconto", "valor", "valorCliente", "valorCusto", "lucro", "tipoVendaDescricao", "dataEntrada"];
    const so = d => { const o = {}; K.forEach(k => { if (d[k] != null) o[k] = d[k]; }); return o; };
    const R1 = await q("select dados from mf_bruto.registros where tipo='detalhe' and dados->>'dataVenda' >= $1", [de]);
    const R2 = await q("select i.detalhe dados from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where i.loja_id=$1 and v.data >= $2::date and i.detalhe is not null", [LOJA, de]);
    const por = {}; R1.forEach(r => (por[r.dados.vendaId] = por[r.dados.vendaId] || []).push(so(r.dados)));
    const novos = {}; R2.forEach(r => (novos[r.dados.vendaId] = novos[r.dados.vendaId] || []).push(so(r.dados))); Object.assign(por, novos);
    const st = {}; (await q("select id_mf id, status from public.vendas where loja_id=$1 and data >= $2::date and coalesce(origem,'mf')='mf'", [LOJA, de])).forEach(v => st[v.id] = v.status);
    const itens = []; for (const [id, L] of Object.entries(por)) L.forEach(x => { if (st[id]) x.statusVenda = st[id]; itens.push(x); });
    const forma = f => { f = (f || "").toUpperCase(); if (f.includes("APARELHO")) return "troca"; if (f.includes("PIX")) return "pix"; if (f.includes("DINHEIRO")) return "din"; if (f.includes("DEBITO") || f.includes("DÉBITO")) return "deb"; if (f.includes("PARCELAMENTO")) return "parc"; if (f.includes("CREDITO") || f.includes("CRÉDITO")) return "cc"; return "outro"; };
    const pag = {}; (await q("select venda_id_mf id, valor::float8 valor, forma, to_char(data,'YYYY-MM-DD HH24:MI:SS') dia from public.caixa where loja_id=$1 and origem='Vendas' and venda_id_mf is not null and coalesce(fonte,'mf')='mf' and data >= $2::date", [LOJA, de])).forEach(c => { const p = pag[c.id] || (pag[c.id] = { v: 2, pix: 0, din: 0, deb: 0, cc: 0, parc: 0, troca: 0, outro: 0, dia: c.dia }); p[forma(c.forma)] += c.valor; });
    return { itens, pag };
  },
  async clientesexport(q) {
    return { itens: await q(`select c.id_mf id, c.nome, c.cpf_cnpj cpf, c.telefone, c.email, to_char(c.nascimento,'YYYY-MM-DD') nascimento, c.cidade, c.estado, c.cep, c.origem, (select x.genero from public.cliente_extra x where x.id_mf=c.id_mf) genero, coalesce(s.n,0)::int compras, coalesce(s.soma,0)::float8 gasto, to_char(s.ultima,'YYYY-MM-DD') ultima
      from public.clientes c left join lateral (select count(distinct v.id_mf) n, coalesce(sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)),0) soma, max(v.data) ultima from public.vendas v left join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido') s on true
      where c.loja_id=$1 and c.nome not ilike 'consumidor%' order by c.nome`, [LOJA]) };
  },
  async clientestodos(q) { return { itens: await q("select id_mf id, nome, cpf_cnpj, telefone, origem from public.clientes where loja_id=$1 and origem<>'venda' order by id_mf desc", [LOJA]) }; },
  // Vendas de UM vendedor no mês, com lucro por venda (pro portal do vendedor). Resolve vendedor custom (vendedor_local).
  async vendedorvendas(q, b) {
    const de = dataOk(b.de) || (new Date().toISOString().slice(0, 8) + "01"), ate = dataOk(b.ate) || de.slice(0, 8) + "28", nome = String(b.vendedor || "");
    const L = await vendasComLucro(q, de, ate);
    const vl = {}; try { (await q("select id_mf id, vendedor_local vl from public.venda_extra where vendedor_local is not null and vendedor_local <> ''", [])).forEach(r => { vl[r.id] = r.vl; }); } catch (e) {}
    const meu = L.filter(v => (vl[v.id] || v.vendedor) === nome), ids = meu.map(v => v.id);
    // valor limpo (sem a taxa da maquininha) de cada venda: é o que conta para a meta
    const X = ids.length ? await q("select venda_id_mf id, valor::float8 valor, forma, fonte, parcelas from public.caixa where loja_id=$1 and origem='Vendas' and venda_id_mf = any($2::bigint[])", [LOJA, ids]) : [], por = {}; X.forEach(x => (por[x.id] = por[x.id] || []).push(x));
    const itens = meu.map(v => { const d = detVenda(v, por[v.id] || []); return { id: v.id, data: v.data, cliente_nome: v.cliente, resumo: v.resumo, total: v.total, liquido: d.semPag ? v.total : d.liquido, custo: v.custo, lucro: v.lucro, semPag: v.semPag, qtd: v.qtd }; }).sort((a, c) => a.data < c.data ? 1 : -1);
    const s = k => itens.reduce((a, x) => a + (+x[k] || 0), 0);
    // 16/12/2026 (Paulo: "por que não aparece para os meninos a manutenção"): as OS pagas do vendedor entram no relatório, na meta e no lucro dele
    const pn = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase(), eu = pn(nome), eu1 = eu.split(/\s+/)[0];
    let manut = []; try { manut = ((await require("./_financas").osRetorno(q, de.slice(0, 7))).itens || []).filter(x => { const v = pn(x.vendedor); return v && (v === eu || v.split(/\s+/)[0] === eu1); }); } catch (_) {}
    const sm = k => manut.reduce((a, x) => a + (+x[k] || 0), 0), r2 = x => Math.round(x * 100) / 100;
    return { mes: b.mes, itens, manut, soma: s("total") + sm("bruto"), liquido: r2(s("liquido") + sm("liquido")), lucro: s("lucro") + sm("lucro"), custo: s("custo") + sm("custo"), n: itens.length, nOs: manut.length, manutBruto: r2(sm("bruto")), manutCom: r2(sm("comissao")) };
  },
  // DIANA: quem recebe cada automação, por gatilho. Só leitura. Telefone obrigatório (é pra WhatsApp).
  async diana(q, b) {
    const seg = b.seg, temTel = "c.telefone is not null and c.telefone <> ''";
    const comVenda = `from public.clientes c join public.vendas v on v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido'`;
    if (seg === "aniver") return { itens: await q(`select c.id_mf id, c.nome, c.telefone, to_char(c.nascimento,'DD/MM') info from public.clientes c where c.loja_id=$1 and ${temTel} and to_char(c.nascimento,'MM')=to_char(now() at time zone 'America/Sao_Paulo','MM') order by to_char(c.nascimento,'DD'), c.nome`, [LOJA]) };
    if (seg === "miami12") return { itens: await q(`select c.id_mf id, c.nome, c.telefone, to_char(max(v.data),'DD/MM/YYYY') info ${comVenda} join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and upper(coalesce(i.tipo,''))='IPHONE' where c.loja_id=$1 and ${temTel} group by c.id_mf,c.nome,c.telefone having max(v.data) between now()-interval '13 months' and now()-interval '11 months' order by max(v.data)`, [LOJA]) };
    if (seg === "sumidos") return { itens: await q(`select c.id_mf id, c.nome, c.telefone, to_char(max(v.data),'DD/MM/YYYY') info ${comVenda} where c.loja_id=$1 and ${temTel} group by c.id_mf,c.nome,c.telefone having max(v.data) < now()-interval '6 months' order by max(v.data) desc limit 800`, [LOJA]) };
    if (seg === "poscompra") return { itens: await q(`select c.id_mf id, c.nome, c.telefone, to_char(max(v.data),'DD/MM/YYYY') info ${comVenda} where c.loja_id=$1 and ${temTel} group by c.id_mf,c.nome,c.telefone having max(v.data) >= now()-interval '7 days' order by max(v.data) desc`, [LOJA]) };
    return { itens: [] };
  },
  async caixaperiodo(q, b) {
    const f = ["loja_id=$1"], p = [LOJA], add = (s, v) => { p.push(v); f.push(s.replace(/\?/g, "$" + p.length)); }, tx = k => String(b[k] || "").trim();
    if (dataOk(tx("de"))) add("data::date >= ?::date", tx("de")); if (dataOk(tx("ate"))) add("data::date <= ?::date", tx("ate")); if (tx("forma")) add("forma ilike ?", like(tx("forma"))); if (tx("texto")) add("observacao ilike ?", like(tx("texto")));
    const lim = Math.min(500, Math.max(1, +b.limite || 100)), pg = Math.max(1, +b.pagina || 1), w = f.join(" and ");
    const t = (await q(`select count(*)::int n, coalesce(sum(valor) filter (where valor>0),0)::float8 entradas, coalesce(sum(valor) filter (where valor<0),0)::float8 saidas, coalesce(sum(valor) filter (where valor>0 and forma ilike 'APARELHO%'),0)::float8 entradas_troca, coalesce(sum(valor) filter (where valor>0 and coalesce(forma,'') not ilike 'APARELHO%'),0)::float8 entradas_dinheiro from public.caixa where ${w}`, p))[0];
    return { itens: await q(`select to_char(data,'YYYY-MM-DD') data, valor::float8 valor, forma, banco, origem, observacao, venda_id_mf venda, fonte, parcelas, (select vp.detalhes from public.venda_pagamentos vp where vp.venda_id_mf=caixa.venda_id_mf and upper(vp.forma)=upper(caixa.forma) order by vp.ordem limit 1) detalhes, (select vp.parcela from public.venda_pagamentos vp where vp.venda_id_mf=caixa.venda_id_mf and upper(vp.forma)=upper(caixa.forma) order by vp.ordem limit 1) parcela from public.caixa where ${w} order by data desc, id desc limit ${lim} offset ${(pg - 1) * lim}`, p), total: t.n, entradas: t.entradas, entradas_dinheiro: t.entradas_dinheiro, entradas_troca: t.entradas_troca, saidas: t.saidas, pagina: pg, limite: lim };
  },
  // Rastreio de iPhone: de onde veio (troca) e por quanto saiu. A saída é achada pelo número de série ou IMEI nos itens vendidos depois.
  async rastreio(q) {
    const itens = await q(`select a.id, a.venda_id_mf venda, to_char(a.data,'YYYY-MM-DD"T"HH24:MI') data, a.modelo, a.capacidade, a.cor, a.bateria, a.serial, a.imei, a.email, a.valor::float8 valor, a.cliente_nome cliente, a.vendedor, a.detalhes, a.custo_fixo::float8 custo_fixo, (a.serial is null and a.imei is null) sem_serial, a.conserto::float8 conserto_manual, coalesce(os.custo,0)::float8 conserto_os, os.ordens, pe.id est_id, pe.custo est_custo, pe.disp est_disp, coalesce(s.custo, pe.custo) custo_estoque, s.serial saida_serial,
        s.venda saida_venda, s.data saida_data, s.valor saida_valor, s.cliente saida_cliente
      from public.aparelho_rastreio a
      left join public.vendas o on o.loja_id=$1 and o.id_mf=a.venda_id_mf
      left join lateral (select i.venda_id_mf venda, to_char(v.data,'YYYY-MM-DD"T"HH24:MI') data, i.valor_total::float8 valor, i.custo::float8 custo, i.serial, i.produto_id_mf produto, v.cliente_nome cliente from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf
        where i.loja_id=$1 and v.status='concluido' and v.data>=a.data and ((a.serial is not null and upper(i.serial)=a.serial) or (a.imei is not null and (i.imei=a.imei or i.imei2=a.imei))) order by v.data limit 1) s on true
      left join lateral (select p.id_mf id, p.custo::float8 custo, p.disponibilidade disp from public.produtos p where p.loja_id=$1 and p.quantidade>0 and ((a.serial is not null and upper(p.serial)=a.serial) or (a.imei is not null and (p.imei=a.imei or p.imei2=a.imei))) limit 1) pe on true
      left join lateral (select sum(coalesce((select sum(coalesce((x->>'custo')::numeric,0)+coalesce((x->>'taxa')::numeric,0)) from jsonb_array_elements(coalesce(e.dados->'servicos','[]'::jsonb)) x),0)
          + coalesce((select sum(coalesce((x->>'custo')::numeric,0)*coalesce((x->>'q')::numeric,1)+coalesce((x->>'taxa')::numeric,0)) from jsonb_array_elements(coalesce(e.dados->'pecas','[]'::jsonb)) x),0)) custo, string_agg(coalesce(so.codigo::text, e.id_mf::text), ', ') ordens
        from public.os_extra e left join public.ordens_servico so on so.loja_id=$1 and so.id_mf=e.id_mf
        where coalesce(e.dados->>'situacaoId','1')<>'2' and exists (select 1 from jsonb_array_elements(coalesce(e.dados->'aparelhos','[]'::jsonb)) ap where (ap->>'produtoId' is not null and ap->>'produtoId' in (pe.id::text, s.produto::text)) or (a.serial is not null and upper(replace(ap->>'serial',' ',''))=a.serial) or (a.imei is not null and regexp_replace(coalesce(ap->>'imei',''),'\D','','g')=a.imei))) os on true
      where coalesce(o.status,'')<>'cancelada' order by a.data desc limit 1000`, [LOJA]);
    return { itens };
  },
  // OS para editar, com o que fica só no banco próprio
  async pecas(q) { return require("./_pecas").lista(q); },
  // 22/12/2026: custo padrão da peça por modelo, aprendido das OS (o mais recente de cada peça + modelo)
  async pecacustos(q) {
    const L = await q(`select x->>'peca' peca, coalesce(nullif(ap->>'modelo',''), ap->>'descricao', '') modelo, (x->>'custoPeca')::numeric::float8 custo, e.id_mf::text os
      from public.os_extra e cross join lateral jsonb_array_elements(case when jsonb_typeof(e.dados->'servicos')='array' then e.dados->'servicos' else '[]'::jsonb end) x
      left join lateral (select a from jsonb_array_elements(case when jsonb_typeof(e.dados->'aparelhos')='array' then e.dados->'aparelhos' else '[]'::jsonb end) a limit 1) z(ap) on true
      where coalesce(x->>'peca','')<>'' and coalesce(x->>'custoPeca','') ~ '^[0-9]+([.][0-9]+)?$' and (x->>'custoPeca')::numeric > 0
      order by e.id_mf desc limit 3000`, []);
    const vi = new Set(), itens = [];
    for (const r of L) { const k = String(r.peca).toLowerCase().trim() + "|" + String(r.modelo || "").toLowerCase().trim(); if (!r.modelo || vi.has(k)) continue; vi.add(k); itens.push(r); }
    return { itens };
  },
  async retorno(q, b) { const r = await retorno(q, b); try { r.manut = await require("./_financas").osRetorno(q, r.mes); } catch (e) { r.manut = { erro: String(e.message || e) }; } return r; },
  async despesaslista(q, b) { return require("./_financas").despesasLista(q, b); },
  async lucrolimpo(q, b) { return require("./_financas").lucroMes(q, b, vendasComLucro); },
  async comissao(q, b) { return require("./_financas").comissaoMes(q, b, vendasComLucro); },
  // funções que faltavam (vindas do Mercado Fone, 14/12/2026): api/_mfextra.js
  async gaveta(q, b) { return require("./_mfextra").gaveta(q, b); },
  async nps(q, b) { return require("./_mfextra").nps(q, b); },
  async upgrade(q, b) { return require("./_mfextra").upgrade(q, b); },
  async conciliacao(q, b) { return require("./_mfextra").conciliacao(q, b); },
  async planocontas(q, b) { return require("./_mfextra").planoContas(q, b); },
  // 20/12/2026 (Paulo): no cadastro do iPhone do estoque aparece a manutenção feita nele (OS ligada pelo "Puxar do estoque" / IMEI / serial):
  // serviço, custo do serviço do técnico e custo das peças. Só mostra e soma — o custo do Mercado Fone não muda (o conserto já sai no Lucro limpo como "conserto da loja").
  async produtoficha(q, b) {
    const r = (await q("select dados, quantidade from public.produtos where loja_id=$1 and id_mf=$2", [LOJA, String(+b.id)]))[0] || {};
    const L = await q(`select e.id_mf::text id, coalesce(o.codigo::text, e.id_mf::text) codigo, coalesce(o.dados->>'situacaoDescricao','') situacao,
        left(coalesce(nullif(o.dados->>'dataFinalizacao',''), o.dados->>'dataCriacao', e.dados->>'dataCriacao'), 10) dia,
        (select string_agg(x->>'servico', ' + ') from jsonb_array_elements(coalesce(e.dados->'servicos','[]'::jsonb)) x) servicos,
        (select string_agg(coalesce(x->>'nome', x->>'descricao', x->>'produto', ''), ' + ') from jsonb_array_elements(coalesce(e.dados->'pecas','[]'::jsonb)) x) pecas_nomes,
        coalesce((select sum(coalesce((x->>'custo')::numeric,0)+coalesce((x->>'taxa')::numeric,0)) from jsonb_array_elements(coalesce(e.dados->'servicos','[]'::jsonb)) x),0)::float8 custo_servico,
        coalesce((select sum(coalesce((x->>'custo')::numeric,0)*coalesce((x->>'q')::numeric,1)+coalesce((x->>'taxa')::numeric,0)) from jsonb_array_elements(coalesce(e.dados->'pecas','[]'::jsonb)) x),0)::float8 custo_pecas
      from public.os_extra e left join public.ordens_servico o on o.id_mf = e.id_mf
      where coalesce(e.dados->>'situacaoId','1')<>'2' and coalesce((e.dados->>'excluida')::boolean,false)=false
        and exists (select 1 from jsonb_array_elements(coalesce(e.dados->'aparelhos','[]'::jsonb)) ap where ap->>'produtoId'=$1)
      order by e.id_mf`, [String(+b.id)]);
    const os = L.map(o => ({ ...o, custo: Math.round((o.custo_servico + o.custo_pecas) * 100) / 100 }));
    return { ...r, os_vinculadas: os, conserto_os: os.reduce((a, o) => a + o.custo, 0) };
  },
  async osedita(q, b) {
    const id = String(+b.id); if (!(+b.id > 0)) throw new Error("Ordem inválida");
    const o = (await q("select o.id_mf id, o.codigo, o.cliente_nome, o.cliente_id_mf cliente_id, o.situacao, o.dados, c.telefone cliente_telefone, c.cpf_cnpj cliente_cpf from public.ordens_servico o left join public.clientes c on c.loja_id=o.loja_id and c.id_mf=o.cliente_id_mf where o.loja_id=$1 and o.id_mf=$2", [LOJA, id]))[0];
    if (!o) throw new Error("OS não encontrada no banco");
    const x = (await q("select dados from public.os_extra where id_mf=$1", [id]))[0], d = o.dados || {}, e = require("./_rastreio").extrai([d.observacaoInterna, d.observacao, d.defeito, d.diagnostico].filter(Boolean).join(" "));
    let aparelho_obs = null;
    if (e.serial || e.imei) { const p = (await q("select id_mf id, modelo, descricao, memoria, cor, imei, serial, quantidade::int quantidade, disponibilidade from public.produtos where loja_id=$1 and ((serial is not null and upper(serial)=$2) or (imei is not null and replace(imei,' ','')=$3) or (imei2 is not null and replace(imei2,' ','')=$3)) order by quantidade desc limit 1", [LOJA, e.serial || "~", e.imei || "~"]))[0]; if (p) aparelho_obs = { produtoId: +p.id, descricao: p.modelo || p.descricao, modelo: p.modelo, gb: p.memoria, cor: p.cor, imei: p.imei, serial: p.serial, quantidade: p.quantidade, disponibilidade: p.disponibilidade }; else if (e.imei) aparelho_obs = { imei: e.imei, serial: e.serial, descricao: "Aparelho da observação" }; }
    // 20/12/2026 (Paulo, OS 68 sem IMEI): completa com o que está no Mercado Fone (API direta, só leitura): aparelhos (descrição, IMEI, senha),
    // serviços (nome, custo, cobrança) e produtos/peças. Só PREENCHE o que está vazio; o que foi digitado no Miami Phone continua valendo.
    const ex = JSON.parse(JSON.stringify((x && x.dados) || {}));
    try { const mf = await osMfDetalhe(id); if (mf) osJunta(ex, mf); } catch (_) {}
    return { ...o, extra: ex, aparelho_obs };
  },
  // Listas das OS: tudo que já foi digitado volta como opção
  async osopcoes(q) {
    const L = await q("select dados from public.os_extra order by atualizado desc limit 1000"), un = a => [...new Set(a.map(v => String(v || "").trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, "pt"));
    const D = L.map(r => r.dados || {}), ap = D.flatMap(d => d.aparelhos || []), sv = D.flatMap(d => d.servicos || []);
    return { tecnico: un(D.map(d => d.tecnico)), termo: un(D.flatMap(d => [d.termoEntrada, d.termoSaida])), natureza: un(D.map(d => d.natureza)), tipoOs: un(D.map(d => d.tipoOs)), equipamento: un(ap.map(a => a.equipamento)), tipoProd: un(ap.map(a => a.tipo)), marca: un(ap.map(a => a.marca)), servico: un(sv.map(s => s.servico)), checklist: un([...sv.map(s => s.checklist), ...D.flatMap(d => d.checklists || [])]) };
  },
  async vendidos(q, b) {
    const f = ["i.loja_id=$1", "v.status='concluido'"], p = [LOJA], t = String(b.q || "").trim();
    if (t) { p.push(like(t)); const n = "$" + p.length; f.push(`(i.imei ilike ${n} or i.imei2 ilike ${n} or i.serial ilike ${n} or i.produto ilike ${n} or i.descricao_completa ilike ${n} or v.cliente_nome ilike ${n})`); }
    else { const m = mesOk(b.mes); if (!m) throw new Error("Mês inválido"); p.push(m); f.push(`to_char(v.data,'YYYY-MM')=$${p.length}`); }
    const w = f.join(" and "), de = "public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf";
    const itens = await q(`select i.produto_id_mf id, i.venda_id_mf venda, to_char(v.data,'YYYY-MM-DD') data, v.cliente_nome cliente, v.vendedor, i.produto, i.tipo, i.estado, i.imei, i.serial, i.bateria, i.quantidade::float8 qtd, i.valor_total::float8 total, i.custo::float8 custo from ${de} where ${w} order by v.data desc, i.id limit 400`, p);
    const totais = (await q(`select count(*)::int n, coalesce(sum(i.quantidade),0)::float8 unidades, coalesce(sum(i.valor_total),0)::float8 venda, coalesce(sum(i.custo*i.quantidade),0)::float8 custo from ${de} where ${w}`, p))[0];
    return { itens, totais };
  },
  async imei(q, b) {
    const t = String(b.q || "").trim(); if (t.replace(/\s/g, "").length < 4) return { busca: false, estoque: [], vendas: [] };
    const n = like(t);
    const estoque = await q("select id_mf id, modelo, descricao, memoria, cor, estado, imei, imei2, serial, bateria, quantidade, disponibilidade, fornecedor, to_char(entrada,'YYYY-MM-DD') entrada, custo::float8 custo, venda::float8 venda from public.produtos where loja_id=$1 and (imei ilike $2 or imei2 ilike $2 or serial ilike $2) limit 30", [LOJA, n]);
    const vendas = await q("select i.venda_id_mf venda, to_char(v.data,'YYYY-MM-DD') data, v.status, v.cliente_nome cliente, v.cliente_id_mf cliente_id, v.vendedor, i.produto, i.imei, i.serial, i.bateria, i.valor_total::float8 total, i.custo::float8 custo from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where i.loja_id=$1 and (i.imei ilike $2 or i.imei2 ilike $2 or i.serial ilike $2) order by v.data desc limit 30", [LOJA, n]);
    return { busca: true, estoque, vendas };
  },
  async financeiro(q, b) {
    const m = mesOk(b.mes); if (!m) throw new Error("Mês inválido");
    const cond = b.tipo === "despesa" ? "valor<0" : "valor>0";
    const itens = await q(`select to_char(data,'YYYY-MM-DD"T"HH24:MI') data, valor::float8 valor, forma, banco, origem, observacao, venda_id_mf venda from public.caixa where loja_id=$1 and to_char(data,'YYYY-MM')=$2 and ${cond} order by data desc, id desc limit 800`, [LOJA, m]);
    const t = (await q(`select count(*)::int n, coalesce(sum(valor),0)::float8 soma from public.caixa where loja_id=$1 and to_char(data,'YYYY-MM')=$2 and ${cond}`, [LOJA, m]))[0];
    return { itens, totais: t, mes: m };
  },
  // PAINEL DA MANUTENÇÃO (Paulo, 08/12/2026): tudo das OS num lugar — recebido, lucro, situação, abertas há quantos dias, por vendedor, serviços mais feitos, 6 meses
  async osPainel(q, b) {
    const F = require("./_financas"), m = mesOk(b.mes) || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).slice(0, 7);
    const fin = await F.osMes(q, m); let vend = {}; try { vend = await F.comExtras(q, m, new Set()); } catch (_) {}
    const meses = []; for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 - i, 1)); meses.push(d.toISOString().slice(0, 7)); }
    const serie = []; for (const x of meses) { const o = x === m ? fin : await F.osMes(q, x); serie.push({ mes: x, recebido: o.recebido, lucro: o.lucro, n: o.n }); }
    const L = await q("select o.id_mf id, o.codigo, o.cliente_nome, o.situacao, left(o.dados->>'dataCriacao',10) criada, left(o.dados->>'dataFinalizacao',10) finalizada, (o.dados->>'valorTotal')::float8 vt, o.dados->>'vendedorNome' vend, coalesce(nullif(o.dados->>'tecnicoNome',''), nullif(e.dados->>'tecnico','')) tec, left(o.dados->>'defeito',120) defeito, e.dados ex from public.ordens_servico o left join public.os_extra e on e.id_mf=o.id_mf where o.loja_id=$1 and (e.dados->>'excluida') is distinct from 'true' order by o.id_mf desc limit 400", [LOJA]);
    const arr = v => (Array.isArray(v) ? v : []);
    const lista = L.map(o => { const x = o.ex || {}, sv = arr(x.servicos), pc = arr(x.pecas), pg = arr(x.pagamentos).filter(p => (p.mov || "Receita") === "Receita");
      const vServ = sv.reduce((a, z) => a + (+z.cobranca || 0) - (+z.desconto || 0), 0) + pc.reduce((a, z) => a + (+z.venda || 0) * (+z.q || 1) - (+z.desconto || 0), 0), pago = pg.reduce((a, z) => a + (+z.valor || 0), 0);
      const ap = arr(x.aparelhos)[0]; return { id: o.id, codigo: o.codigo, cliente: o.cliente_nome, situacao: o.situacao || "Sem situação", criada: o.criada, finalizada: o.finalizada, vend: o.vend || "", tec: o.tec || x.tecnico || "", defeito: o.defeito || "",
        total: Math.max(+o.vt || 0, vServ, pago), pago, custo: sv.reduce((a, z) => a + (+z.custo || 0) + (+z.taxa || 0), 0) + pc.reduce((a, z) => a + (+z.custo || 0) * (+z.q || 1) + (+z.taxa || 0), 0),
        servicos: sv.map(z => z.servico).filter(Boolean), aparelho: ap ? (typeof ap === "string" ? ap : ap.descricao || ap.modelo || "") : "", loja: /REPARO LOJA/i.test(o.cliente_nome || "") }; });
    return { mes: m, fin: { recebido: fin.recebido, liquido: fin.liquido, custo: fin.custo, lucro: fin.lucro, n: fin.n, consertoLoja: fin.consertoLoja, consertos: fin.consertos },
      vend: Object.entries(vend).map(([k, v]) => ({ vendedor: k, n: v.os.n, bruto: v.os.bruto, liq: v.os.liq, com: v.os.com })).filter(x => x.n).sort((a, b2) => b2.bruto - a.bruto), serie, lista };
  },
  async os(q, b) {
    const f = ["o.loja_id=$1", "(e.dados->>'excluida') is distinct from 'true'"], p = [LOJA], t = String(b.q || "").trim();
    if (t) { p.push(like(t)); const n = "$" + p.length; f.push(`(o.cliente_nome ilike ${n} or o.dados->>'defeito' ilike ${n} or o.codigo::text = trim(both '%' from ${n}))`); }
    // 22/12/2026 (Paulo): a lista da tela não mostra as OS de reparo da loja (ficam em "Reparo da loja"); na busca aparecem todas
    else if (b.semLoja) f.push("coalesce(o.cliente_nome,'') not ilike '%reparo loja%' and coalesce(e.dados->>'paraLoja','false') <> 'true'");
    return { itens: await q(`select o.id_mf id, o.codigo, o.cliente_nome, o.cliente_id_mf cliente_id, o.situacao, left(o.dados->>'dataCriacao',10) criada, greatest(coalesce((o.dados->>'valorTotal')::float8,0), coalesce((select sum(coalesce((x->>'cobranca')::float8,0)-coalesce((x->>'desconto')::float8,0)) from jsonb_array_elements(case when jsonb_typeof(e.dados->'servicos')='array' then e.dados->'servicos' else '[]'::jsonb end) x),0) + coalesce((select sum(coalesce((x->>'venda')::float8,0)*coalesce(nullif(x->>'q','')::float8,1)-coalesce((x->>'desconto')::float8,0)) from jsonb_array_elements(case when jsonb_typeof(e.dados->'pecas')='array' then e.dados->'pecas' else '[]'::jsonb end) x),0), coalesce((select sum(coalesce((x->>'valor')::float8,0)) from jsonb_array_elements(case when jsonb_typeof(e.dados->'pagamentos')='array' then e.dados->'pagamentos' else '[]'::jsonb end) x where coalesce(x->>'mov','Receita')='Receita'),0)) total, left(o.dados->>'defeito',90) defeito from public.ordens_servico o left join public.os_extra e on e.id_mf=o.id_mf where ${f.join(" and ")} order by o.id_mf desc limit 200`, p) };
  },
  async osdash(q) {
    return { itens: await q(`select id_mf id, codigo, cliente_nome, situacao, left(dados->>'dataCriacao',10) criada, left(dados->>'dataFinalizacao',10) finalizada, coalesce(nullif(dados->>'tecnicoNome',''), (select nullif(xe.dados->>'tecnico','') from public.os_extra xe where xe.id_mf=o.id_mf)) tecnico, (dados->>'valorTotal')::float8 total, left(dados->>'defeito',90) defeito from public.ordens_servico o where o.loja_id=$1 and not exists (select 1 from public.os_extra xx where xx.id_mf=o.id_mf and xx.dados->>'excluida'='true') order by o.id_mf desc limit 2000`, [LOJA]) };
  },
  async os1(q, b) {
    const id = String(+b.id); if (!(+b.id > 0)) throw new Error("Ordem inválida");
    const o = (await q("select id_mf id, codigo, cliente_nome, cliente_id_mf cliente_id, situacao, dados from public.ordens_servico where loja_id=$1 and id_mf=$2", [LOJA, id]))[0];
    if (!o) throw new Error("Ordem não encontrada no banco");
    const d = o.dados || {}; delete o.dados;
    // Valores: o campo principal (dados.valorTotal) às vezes fica 0 mesmo com serviço/pagamento lançado; nesse caso soma do os_extra (mesma fonte do termo e do PDF).
    const ex = ((await q("select dados from public.os_extra where id_mf=$1", [id]))[0] || {}).dados || {}, nums = a => Array.isArray(a) ? a : [];
    const exSv = nums(ex.servicos).reduce((s, v) => s + (+v.cobranca || 0) - (+v.desconto || 0), 0), exPc = nums(ex.pecas).reduce((s, v) => s + (+v.venda || 0) * (+v.q || 1) - (+v.desconto || 0), 0), exRec = nums(ex.pagamentos).filter(p => (p.mov || "Receita") === "Receita").reduce((s, p) => s + (+p.valor || 0), 0);
    return { os: { ...o, tipo: d.tipoDescricao, tecnico: d.tecnicoNome || ex.tecnico || null, vendedor: d.vendedorNome, criada: d.dataCriacao, prevista: d.dataPrevisao, finalizada: d.dataFinalizacao, defeito: d.defeito, diagnostico: d.diagnostico, solucao: d.solucao, observacao: d.observacao, total: Math.max(+d.valorTotal || 0, exSv + exPc, exRec), servicos: (+d.valorTotalServicos || 0) || exSv, pecas: (+d.valorTotalPecas || 0) || exPc, produtos: +d.valorTotalProdutos || 0 } };
  },
  async painel(q) {
    const um = async (s, p = []) => (await q(s, p))[0];
    const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
    let ok = null, ultimo = null;
    try { ok = await um("select to_char(quando at time zone 'America/Sao_Paulo','YYYY-MM-DD\"T\"HH24:MI') quando, resumo from public.sync_log where ok order by id desc limit 1"); ultimo = await um("select ok, erro, to_char(quando at time zone 'America/Sao_Paulo','YYYY-MM-DD\"T\"HH24:MI') quando from public.sync_log order by id desc limit 1"); } catch {}
    const e = await um("select count(*) filter (where quantidade>0)::int produtos, coalesce(sum(quantidade),0)::int unidades, coalesce(sum(quantidade*coalesce(custo,0)),0)::float8 custo, count(*) filter (where quantidade>0 and tipo='IPHONE')::int iphones from public.produtos where loja_id=$1", [LOJA]);
    const v = await um("select count(*) filter (where status='concluido')::int concluidas, count(*)::int total, coalesce(sum(total) filter (where status='concluido'),0)::float8 soma, count(*) filter (where status='concluido' and to_char(data,'YYYY-MM')=$2)::int mes_n, coalesce(sum(total) filter (where status='concluido' and to_char(data,'YYYY-MM')=$2),0)::float8 mes_soma from public.vendas where loja_id=$1", [LOJA, mes]);
    const c = await um("select count(*)::int n from public.clientes where loja_id=$1", [LOJA]);
    const x = await um("select count(*)::int n, coalesce(sum(valor),0)::float8 saldo, coalesce(sum(valor) filter (where to_char(data,'YYYY-MM')=$2),0)::float8 mes from public.caixa where loja_id=$1", [LOJA, mes]);
    const o = await um("select count(*)::int n, count(*) filter (where situacao='Em andamento')::int abertas from public.ordens_servico o where o.loja_id=$1 and not exists (select 1 from public.os_extra xx where xx.id_mf=o.id_mf and xx.dados->>'excluida'='true')", [LOJA]);
    const min = await um("select count(*)::int n from public.produtos where loja_id=$1 and quantidade_minima>0 and quantidade<quantidade_minima", [LOJA]);
    const niver = await um("select count(*)::int n from public.clientes where loja_id=$1 and to_char(nascimento,'MM-DD')=to_char(now() at time zone 'America/Sao_Paulo','MM-DD')", [LOJA]);
    return { mes, sync: ok, ultimo, estoque: e, vendas: v, clientes: c.n, caixa: x, os: o, abaixo_minimo: min.n, aniversariantes: niver.n };
  },
  async estoque(q, b) {
    const f = ["loja_id=$1", b.filtro === "minimo" ? "quantidade_minima>0 and quantidade<quantidade_minima" : "quantidade>0"], p = [LOJA];
    if (b.filtro === "iphone") f.push("tipo='IPHONE'", "disponibilidade<>'Laboratório'");
    else if (b.filtro === "lab") f.push("disponibilidade='Laboratório'");
    else if (b.filtro === "acessorio") f.push("tipo is distinct from 'IPHONE'");
    const t = String(b.q || "").trim();
    if (t) { p.push(like(t)); const n = "$" + p.length; f.push(`(modelo ilike ${n} or descricao ilike ${n} or cor ilike ${n} or memoria ilike ${n} or tipo ilike ${n} or imei ilike ${n} or imei2 ilike ${n} or serial ilike ${n} or id_mf::text = trim(both '%' from ${n}))`); }
    const w = f.join(" and ");
    const r = await q(`select id_mf id, modelo, descricao, tipo, memoria, cor, estado, imei, serial, bateria, quantidade, quantidade_minima minimo, custo::float8 custo, venda::float8 venda, venda2::float8 venda2, disponibilidade, fornecedor, to_char(entrada,'YYYY-MM-DD') entrada, (current_date-entrada)::int dias from public.produtos where ${w} order by (tipo='IPHONE') desc nulls last, modelo, memoria, cor limit 300`, p);
    const t2 = (await q(`select count(*)::int n, coalesce(sum(quantidade),0)::int unidades, coalesce(sum(quantidade*coalesce(custo,0)),0)::float8 custo, coalesce(sum(quantidade*coalesce(venda,0)),0)::float8 venda from public.produtos where ${w}`, p))[0];
    return { itens: r, totais: t2 };
  },
  async vendas(q, b) {
    const f = ["v.loja_id=$1"], p = [LOJA], t = String(b.q || "").trim(); let m = null;
    if (b.status === "orcamento") f.push("v.status='orcamento'");
    else if (t) {
      p.push(like(t)); const n = "$" + p.length; const d = digitos(t);
      f.push(`(v.cliente_nome ilike ${n} or v.vendedor ilike ${n} or v.id_mf::text = trim(both '%' from ${n}) or exists (select 1 from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf and (i.imei ilike ${n} or i.serial ilike ${n} or i.produto ilike ${n} or i.descricao_completa ilike ${n}))${d.length >= 8 ? ` or exists (select 1 from public.clientes c where c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf and regexp_replace(coalesce(c.cpf_cnpj,'')||' '||coalesce(c.telefone,''),'\\D','','g') like '%${d}%')` : ""})`);
    } else { m = mesOk(b.mes); if (!m) throw new Error("Mês inválido"); p.push(m); f.push(`to_char(v.data,'YYYY-MM')=$${p.length}`); }
    const w = f.join(" and ");
    const r = await q(`select ${COL_VENDA.replace(/\bid_mf id\b/, "v.id_mf id").replace(/\bto_char\(data/, "to_char(v.data").replace(/\bstatus\b/, "v.status").replace(/\btotal::/, "v.total::")}, (select string_agg(coalesce(i.produto,''),' + ') from (select produto from public.venda_itens x where x.loja_id=v.loja_id and x.venda_id_mf=v.id_mf order by x.valor_total desc nulls last limit 3) i) resumo, (select count(*)::int from public.venda_itens x where x.loja_id=v.loja_id and x.venda_id_mf=v.id_mf) n_itens from public.vendas v where ${w} order by v.data desc limit 300`, p);
    const s = (await q(`select count(*) filter (where v.status='concluido')::int concluidas, count(*) filter (where v.status='cancelada')::int canceladas, count(*) filter (where v.status='orcamento')::int orcamentos, coalesce(sum(v.total) filter (where v.status='concluido'),0)::float8 soma from public.vendas v where ${w}`, p))[0];
    return { itens: r, totais: s, mes: m };
  },
  async venda(q, b) {
    const id = String(+b.id); if (!(+b.id > 0)) throw new Error("Venda inválida");
    const v = (await q(`select ${COL_VENDA} from public.vendas where loja_id=$1 and id_mf=$2`, [LOJA, id]))[0];
    if (!v) throw new Error("Venda não encontrada no banco");
    const itens = await q(`select ${COL_ITEM} from public.venda_itens where loja_id=$1 and venda_id_mf=$2 order by valor_total desc nulls last, id`, [LOJA, id]);
    // valor 2 (parcelado) do produto: a ficha continua no banco depois de vendido
    { const ids = itens.map(i => i.id).filter(Boolean); if (ids.length) { const v2 = await q("select id_mf, venda2::float8 v from public.produtos where loja_id=$1 and id_mf = any($2::bigint[])", [LOJA, ids]); itens.forEach(i => { const p = v2.find(x => +x.id_mf === +i.id); i.valor2 = p ? p.v : null; }); } }
    let pagamentos = await q("select to_char(data,'YYYY-MM-DD\"T\"HH24:MI') data, valor::float8 valor, forma, banco from public.caixa where loja_id=$1 and venda_id_mf=$2 order by data, id", [LOJA, id]), origem = "caixa";
    if (!pagamentos.length) { const b2 = (await q("select dados from mf_bruto.registros where tipo='venda_completa' and chave=$1", [id]))[0]; const L = (b2 && b2.dados && b2.dados.pagamentos) || []; pagamentos = L.map(p => ({ data: null, valor: +p.valor || 0, forma: p.formaPagamentoDescricao || p.descricao || p.forma || null, banco: p.bancoDescricao || null })); origem = pagamentos.length ? "venda" : null; }
    const vp = await q("select forma_id, forma, valor::float8 valor, parcela, detalhes from public.venda_pagamentos where venda_id_mf=$1 order by ordem", [id]);
    if (vp.length) { const cx = pagamentos.slice(); pagamentos = vp.map(p => { const i = cx.findIndex(c => String(c.forma || "").toUpperCase() === String(p.forma || "").toUpperCase()), c = i >= 0 ? cx.splice(i, 1)[0] : null; return { data: c && c.data, forma: p.forma, forma_id: p.forma_id, banco: c && c.banco, parcela: p.parcela, detalhes: p.detalhes, valor: p.valor, valor_bruto: p.valor, valor_liquido: c ? c.valor : null }; }); origem = "venda"; }
    return { venda: v, itens, pagamentos, origem };
  },
  async clientes(q, b) {
    const f = ["c.loja_id=$1"], p = [LOJA], t = String(b.q || "").trim();
    if (b.aniver) f.push("to_char(c.nascimento,'MM-DD')=to_char(now() at time zone 'America/Sao_Paulo','MM-DD')");
    if (t) { p.push(like(t)); const n = "$" + p.length, d = digitos(t); f.push(`(c.nome ilike ${n} or c.email ilike ${n} or c.instagram ilike ${n} or c.cidade ilike ${n}${d.length >= 4 ? ` or regexp_replace(coalesce(c.cpf_cnpj,'')||' '||coalesce(c.telefone,''),'\\D','','g') like '%${d}%'` : ""})`); }
    const w = f.join(" and ");
    const r = await q(`select c.id_mf id, c.nome, c.telefone, c.cidade, c.estado, c.cpf_cnpj, c.email, (select i.produto from public.vendas v2 join public.venda_itens i on i.loja_id=v2.loja_id and i.venda_id_mf=v2.id_mf where v2.loja_id=c.loja_id and v2.cliente_id_mf=c.id_mf and v2.status='concluido' order by v2.data desc, i.valor_total desc nulls last limit 1) ultimo_produto, to_char(c.ultima_compra,'YYYY-MM-DD') ultima_compra, c.origem, coalesce(s.n,0)::int compras, coalesce(s.soma,0)::float8 gasto from public.clientes c left join lateral (select count(distinct v.id_mf) n, coalesce(sum(coalesce(i.valor_cliente,0)*i.quantidade - coalesce(i.desconto,0)),0) soma from public.vendas v left join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido') s on true where ${w} order by s.soma desc nulls last, c.nome limit 200`, p);
    const n = (await q(`select count(*)::int n from public.clientes c where ${w}`, p))[0].n;
    return { itens: r, total: n };
  },
  // tudo o que o cliente comprou (vendas concluídas), item por item: para a troca/devolução escolher o aparelho que voltou
  async clienteitens(q, b) {
    const id = String(+b.id); if (!(+b.id > 0)) throw new Error("Cliente inválido");
    return { itens: await q(`select v.id_mf venda, to_char(v.data,'YYYY-MM-DD') data, v.vendedor, i.produto_id_mf id, i.produto, i.descricao_completa descricao, i.tipo, i.imei, i.serial, i.valor_total::float8 total, i.custo::float8 custo from public.vendas v join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=$1 and v.cliente_id_mf=$2 and v.status='concluido' and coalesce(i.valor_total,0)>0 order by v.data desc, i.valor_total desc nulls last limit 100`, [LOJA, id]) };
  },
  async cliente(q, b) {
    const id = String(+b.id); if (!(+b.id > 0)) throw new Error("Cliente inválido");
    const c = (await q("select id_mf id, nome, telefone, cpf_cnpj, email, to_char(nascimento,'YYYY-MM-DD') nascimento, cep, rua, numero, complemento, bairro, cidade, estado, tipo_cliente, instagram, profissao, observacao, origem, (select genero from public.cliente_extra x where x.id_mf=clientes.id_mf) genero from public.clientes where loja_id=$1 and id_mf=$2", [LOJA, id]))[0];
    if (!c) throw new Error("Cliente não encontrado no banco");
    const vendas = await q(`select ${COL_VENDA} from public.vendas where loja_id=$1 and cliente_id_mf=$2 order by data desc limit 200`, [LOJA, id]);
    const t = (await q("select count(*) filter (where status='concluido')::int compras, coalesce(sum(total) filter (where status='concluido'),0)::float8 gasto, to_char(max(data) filter (where status='concluido'),'YYYY-MM-DD') ultima, count(*)::int todas from public.vendas where loja_id=$1 and cliente_id_mf=$2", [LOJA, id]))[0];
    const os = await q("select id_mf id, codigo, situacao from public.ordens_servico o where o.loja_id=$1 and not exists (select 1 from public.os_extra xx where xx.id_mf=o.id_mf and xx.dados->>'excluida'='true') and cliente_id_mf=$2 order by id_mf desc limit 50", [LOJA, id]);
    const t2 = (await q("select dados->'cliente'->>'telefoneSecundario' v from mf_bruto.registros where tipo='venda' and dados->>'clienteId'=$1 and coalesce(dados->'cliente'->>'telefoneSecundario','')<>'' limit 1", [id]))[0];
    c.telefone2 = t2 ? t2.v : null;
    return { cliente: c, vendas, os, totais: t };
  },
  async caixa(q, b) {
    const m = mesOk(b.mes); if (!m) throw new Error("Mês inválido");
    const itens = await q("select to_char(data,'YYYY-MM-DD\"T\"HH24:MI') data, valor::float8 valor, forma, banco, origem, observacao, venda_id_mf venda, (select vp.detalhes from public.venda_pagamentos vp where vp.venda_id_mf=caixa.venda_id_mf and upper(vp.forma)=upper(caixa.forma) order by vp.ordem limit 1) detalhes, (select vp.parcela from public.venda_pagamentos vp where vp.venda_id_mf=caixa.venda_id_mf and upper(vp.forma)=upper(caixa.forma) order by vp.ordem limit 1) parcela from public.caixa where loja_id=$1 and to_char(data,'YYYY-MM')=$2 order by data desc, id desc limit 800", [LOJA, m]);
    const t = (await q("select count(*)::int n, coalesce(sum(valor) filter (where valor>0),0)::float8 entradas, coalesce(sum(valor) filter (where valor<0),0)::float8 saidas, coalesce(sum(valor),0)::float8 saldo, coalesce(sum(valor) filter (where valor>0 and forma ilike 'APARELHO%'),0)::float8 entradas_troca, coalesce(sum(valor) filter (where valor>0 and coalesce(forma,'') not ilike 'APARELHO%'),0)::float8 entradas_dinheiro from public.caixa where loja_id=$1 and to_char(data,'YYYY-MM')=$2", [LOJA, m]))[0];
    const formas = await q("select coalesce(forma,'Sem forma') forma, count(*)::int n, sum(valor)::float8 soma from public.caixa where loja_id=$1 and to_char(data,'YYYY-MM')=$2 and valor>0 group by 1 order by 3 desc", [LOJA, m]);
    const lim = (await q("select to_char(min(data),'YYYY-MM-DD') de, to_char(max(data),'YYYY-MM-DD') ate from public.caixa where loja_id=$1", [LOJA]))[0];
    return { itens, totais: t, formas, limite: lim, mes: m };
  }
};

async function miami(b) {
  const f = consultas[b && b.v]; if (!f || !Object.prototype.hasOwnProperty.call(consultas, b.v)) throw new Error("Consulta desconhecida");
  const url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("Banco próprio não configurado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await k.connect();
  try {
    await k.query("begin transaction read only");
    const r = await f((s, p) => k.query(s, p).then(x => x.rows), b);
    await k.query("commit");
    return r;
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}
module.exports = { miami, vendasComLucro, osMfDetalhe };

// ---- OS do Mercado Fone pela API direta (OrdemServicoApiController.get) ----
async function osMfDetalhe(id) {
  const tk = process.env.MERCADO_FONE_API_TOKEN; if (!tk) return null;
  const r = await fetch("https://app.mercadophone.tech/api.php?class=OrdemServicoApiController&method=get", { method: "POST", signal: AbortSignal.timeout(12000), headers: { Authorization: tk, "Content-Type": "application/json" }, body: JSON.stringify({ filters: { id: +id } }) });
  const j = await r.json().catch(() => ({})); return j && j.data && +j.data.id === +id ? j.data : null;
}
function osJunta(ex, mf) {
  const so = v => String(v || "").replace(/\D/g, ""), nm = v => String(v || "").toUpperCase().replace(/\s+/g, " ").trim();
  const A = ex.aparelhos || (ex.aparelhos = []);
  for (const m of mf.aparelhos || []) {
    let a = A.find(z => m.imei && so(z.imei) === so(m.imei)) || A.find(z => !z.imei && nm(z.descricao || z.modelo) === nm(m.descricao)) || (A.length === 1 && !A[0].imei ? A[0] : null);
    if (!a) { a = { descricao: m.descricao || "", marca: /iphone|ipad|apple|mac/i.test(m.descricao || "") ? "Apple" : "" }; A.push(a); }
    if (!a.imei && m.imei) a.imei = String(m.imei); if (!a.senha && m.senha) a.senha = String(m.senha); if (!a.descricao && m.descricao) a.descricao = m.descricao;
    if (!a.produtoId && m.produtoId) a.produtoId = m.produtoId;
  }
  const S = ex.servicos || (ex.servicos = []);
  for (const m of mf.servicos || []) {
    const s = S.find(z => nm(z.servico) === nm(m.servicoDescricao));
    if (!s) S.push({ servico: m.servicoDescricao || "", custo: +m.valorCusto || 0, cobranca: +m.valorCobranca || 0, desconto: +m.desconto || 0, taxa: 0 });
    else if (!(+s.custo > 0) && +m.valorCusto > 0) s.custo = +m.valorCusto;
  }
  const P = ex.pecas || (ex.pecas = []);
  for (const m of mf.produtos || []) {
    const nome = m.produtoDescricao || m.descricao || m.produtoNome || "";
    if (!P.some(z => (m.produtoId && +z.produtoId === +m.produtoId) || nm(z.nome || z.descricao) === nm(nome)))
      P.push({ nome, descricao: nome, produtoId: m.produtoId || null, q: +m.quantidade || 1, venda: +m.valorUnitario || +m.valorCobranca || 0, custo: +m.valorCusto || 0, origem: "mf" });
  }
}

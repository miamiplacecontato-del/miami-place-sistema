// Dinheiro do Miami Phone: despesas próprias (com o que já veio do Mercado Fone), pagamento das OS no caixa, comissões e o lucro limpo do mês.
// Tudo fica no banco próprio. Despesa paga e pagamento de OS viram lançamento no caixa (fonte 'despesa' / 'os'), que a cópia do Mercado Fone não apaga.
const { Client } = require("pg");
const LOJA = 1;
const ESQ = `create table if not exists public.despesas (id bigserial primary key, descricao text not null, categoria text, valor numeric not null, vencimento date not null, pago boolean not null default false, pago_em date, forma text, obs text, grupo text, parcela text, ativo boolean not null default true, criado timestamptz default now(), atualizado timestamptz default now());
create index if not exists despesas_venc on public.despesas (vencimento);
alter table public.caixa add column if not exists despesa_id bigint;
alter table public.caixa add column if not exists os_id_mf bigint;`;
const CATS = ["Aluguel", "Salários", "Comissões pagas", "Energia", "Água", "Internet e telefone", "Anúncios / Marketing", "Impostos", "Contador", "Sistema e aplicativos", "Fornecedor / Compra de peças", "Manutenção da loja", "Frete / Motoboy", "Alimentação", "Taxas bancárias", "Retirada do dono", "Outros"];
const RETIRADA = "Retirada do dono", COM_PAGA = "Comissões pagas"; // retirada sai do caixa, mas não é custo da loja: aparece à parte no lucro limpo
const FORMAS = ["PIX", "DINHEIRO", "CARTÃO DE DÉBITO", "CARTÃO DE CRÉDITO", "BOLETO", "TRANSFERÊNCIA"];
let pronto = false;
async function conecta() { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); if (!pronto) { await k.query(ESQ); pronto = true; } return k; }
const erro = m => Object.assign(new Error(m), { code: "valor" });
const t = (v, n = 160) => { const s = String(v == null ? "" : v).trim().slice(0, n); return s || null; };
const num = v => { if (v == null || v === "") return null; if (typeof v === "number") return isFinite(v) ? Math.round(v * 100) / 100 : null; const x = +String(v).replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", "."); return isFinite(x) ? Math.round(x * 100) / 100 : null; };
const dia = v => /^\d{4}-\d\d-\d\d$/.test(String(v || "")) ? String(v) : null;
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const somaMes = (d, n) => { const [y, m, dd] = d.split("-").map(Number), alvo = new Date(Date.UTC(y, m - 1 + n, 1)), fim = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate(); return alvo.getUTCFullYear() + "-" + String(alvo.getUTCMonth() + 1).padStart(2, "0") + "-" + String(Math.min(dd, fim)).padStart(2, "0"); };

// lançamento no caixa da despesa paga (refeito a cada mudança)
async function cxDespesa(k, id) {
  await k.query("delete from public.caixa where loja_id=$1 and fonte='despesa' and despesa_id=$2", [LOJA, id]);
  const d = (await k.query("select * from public.despesas where id=$1", [id])).rows[0];
  if (d && d.ativo && d.pago) await k.query("insert into public.caixa (loja_id,data,valor,forma,banco,origem,observacao,venda_id_mf,fonte,despesa_id) values ($1,($2::date + time '12:00'),$3,$4,null,'Despesa',$5,null,'despesa',$6)",
    [LOJA, d.pago_em || d.vencimento, -Math.abs(+d.valor), d.forma, (d.categoria ? d.categoria + ": " : "") + d.descricao + (d.parcela ? " (" + d.parcela + ")" : ""), id]);
}
function limpa(b) {
  const o = { descricao: t(b.descricao), categoria: t(b.categoria, 60), valor: num(b.valor), vencimento: dia(b.vencimento), pago: !!(b.pago === true || b.pago === 1 || b.pago === "1" || b.pago === "Paga"), pago_em: dia(b.pago_em), forma: t(b.forma, 40), obs: t(b.obs, 1000) };
  if (!o.descricao) throw erro("Coloque a descrição da despesa");
  if (!(o.valor > 0)) throw erro("Coloque o valor da despesa");
  if (!o.vencimento) throw erro("Coloque a data de vencimento");
  if (o.pago && !o.pago_em) o.pago_em = hoje();
  if (!o.pago) o.pago_em = null;
  return o;
}
async function salvar(b) {
  const o = limpa(b), k = await conecta();
  try {
    await k.query("begin"); const ids = []; let id = +b.id || 0;
    if (id) {
      const r = await k.query("update public.despesas set descricao=$2,categoria=$3,valor=$4,vencimento=$5,pago=$6,pago_em=$7,forma=$8,obs=$9,atualizado=now() where id=$1 and ativo returning id", [id, o.descricao, o.categoria, o.valor, o.vencimento, o.pago, o.pago_em, o.forma, o.obs]);
      if (!r.rowCount) throw erro("Despesa não encontrada"); ids.push(id);
    } else {
      const n = Math.min(36, Math.max(1, Math.round(+b.repetir || 1))), grupo = n > 1 ? "g" + Date.now().toString(36) : null;
      for (let i = 0; i < n; i++) { const pg = i === 0 && o.pago; ids.push(+(await k.query("insert into public.despesas (descricao,categoria,valor,vencimento,pago,pago_em,forma,obs,grupo,parcela) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id", [o.descricao, o.categoria, o.valor, somaMes(o.vencimento, i), pg, pg ? o.pago_em : null, o.forma, o.obs, grupo, n > 1 ? (i + 1) + "/" + n : null])).rows[0].id); }
    }
    for (const x of ids) await cxDespesa(k, x);
    await k.query("commit"); return { ok: true, id: ids[0], criadas: ids.length };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); }
}
// pagar / desfazer o pagamento sem abrir o formulário
async function pagar(b) {
  const id = +b.id, k = await conecta();
  try {
    await k.query("begin");
    const r = await k.query("update public.despesas set pago=$2, pago_em=case when $2 then coalesce($3::date,pago_em,$4::date) else null end, forma=coalesce($5,forma), atualizado=now() where id=$1 and ativo returning id", [id, b.pago !== false, dia(b.pago_em), hoje(), t(b.forma, 40)]);
    if (!r.rowCount) throw erro("Despesa não encontrada");
    await cxDespesa(k, id); await k.query("commit"); return { ok: true };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); }
}
// apagar: some da lista e do caixa; "proximas" apaga também as próximas repetições ainda não pagas
async function apagar(b) {
  const id = +b.id, k = await conecta();
  try {
    await k.query("begin");
    const d = (await k.query("select id, grupo, vencimento from public.despesas where id=$1 and ativo", [id])).rows[0]; if (!d) throw erro("Despesa não encontrada");
    const L = b.proximas && d.grupo ? (await k.query("select id from public.despesas where grupo=$1 and ativo and (id=$2 or (vencimento>$3 and not pago))", [d.grupo, id, d.vencimento])).rows.map(r => +r.id) : [id];
    await k.query("update public.despesas set ativo=false, atualizado=now() where id = any($1)", [L]);
    for (const x of L) await cxDespesa(k, x);
    await k.query("commit"); return { ok: true, apagadas: L.length };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); }
}

// Pagamentos da OS no caixa: só os "Pago". Receita entra, Despesa sai. Cancelada tira tudo.
async function osCaixa(idMf, os) {
  const k = await conecta();
  try {
    await k.query("begin");
    // a data do pagamento fica a do primeiro lançamento: editar a OS depois não muda o mês
    const velho = (await k.query("select to_char(min(data),'YYYY-MM-DD') d from public.caixa where loja_id=$1 and fonte='os' and os_id_mf=$2", [LOJA, +idMf])).rows[0].d;
    await k.query("delete from public.caixa where loja_id=$1 and fonte='os' and os_id_mf=$2", [LOJA, +idMf]);
    const cod = os.codigo || idMf, data = velho || hoje();
    let n = 0;
    if (+os.situacaoId !== 2) for (const p of os.pagamentos || []) {
      if (p.sit !== "Pago") continue; const v = num(p.valor); if (!(v > 0)) continue;
      // 16/12 (Paulo): forma "LOJA" = conserto de aparelho da própria loja: o valor SAI do caixa (saída), não é manutenção recebida
      // 22/12/2026 (Paulo): agora é "CUSTO DO APARELHO": o valor vai para o CUSTO do iPhone no estoque (a tela soma no Mercado Fone), não sai do caixa nem do lucro.
      if (String(p.formaId) === "LOJA" || /^(LOJA|CUSTO DO APARELHO)$/i.test(String(p.nome || "").trim())) { continue; await k.query("insert into public.caixa (loja_id,data,valor,forma,banco,origem,observacao,venda_id_mf,fonte,parcelas,os_id_mf) values ($1,($2::date + time '12:00'),$3,'LOJA',null,'OS',$4,null,'os',null,$5)", [LOJA, data, -v, "Conserto de aparelho da loja · OS #" + cod, +idMf]); n++; continue; }
      const parc = Math.max(1, Math.min(21, +p.parc || 1));
      await k.query("insert into public.caixa (loja_id,data,valor,forma,banco,origem,observacao,venda_id_mf,fonte,parcelas,os_id_mf) values ($1,($2::date + time '12:00'),$3,$4,null,'OS',$5,null,'os',$6,$7)",
        [LOJA, data, p.mov === "Despesa" ? -v : v, t(p.nome, 60), "Pagamento da OS #" + cod + (os.cliente ? " · " + String(os.cliente).slice(0, 60) : ""), parc > 1 ? parc : null, +idMf]); n++;
    }
    await k.query("commit"); return { ok: true, lancados: n };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); }
}


// ---------- leituras (rodam dentro da transação só de leitura de _miami) ----------
const existe = async (q, nome) => !!(await q("select to_regclass($1) r", [nome]))[0].r;
async function despesasLista(q, b) {
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.mes || "")) ? b.mes : hoje().slice(0, 7), h = hoje();
  const proprias = (await existe(q, "public.despesas")) ? await q("select id, descricao, categoria, valor::float8 valor, to_char(vencimento,'YYYY-MM-DD') vencimento, pago, to_char(pago_em,'YYYY-MM-DD') pago_em, forma, obs, grupo, parcela from public.despesas where ativo and (to_char(vencimento,'YYYY-MM')=$1 or to_char(pago_em,'YYYY-MM')=$1 or (not pago and vencimento < to_date($1||'-01','YYYY-MM-DD'))) order by vencimento, id", [m]) : [];
  // as do Mercado Fone (Contas a Pagar) já pagas, só para ver
  const mf = await q("select to_char(data,'YYYY-MM-DD') vencimento, to_char(data,'YYYY-MM-DD') pago_em, (-valor)::float8 valor, forma, coalesce(observacao,origem) descricao from public.caixa where loja_id=$1 and valor<0 and coalesce(fonte,'mf')='mf' and to_char(data,'YYYY-MM')=$2 order by data", [LOJA, m]);
  const itens = [...proprias.map(x => ({ ...x, fonte: "miami", atrasada: !x.pago && x.vencimento < h })), ...mf.map(x => ({ ...x, pago: true, fonte: "mf", categoria: "Mercado Fone" }))];
  const doMes = x => (x.pago ? x.pago_em : x.vencimento).slice(0, 7) === m || (!x.pago && x.vencimento.slice(0, 7) < m);
  const L = itens.filter(doMes), soma = f => L.filter(f).reduce((a, x) => a + x.valor, 0);
  return { mes: m, itens: L, categorias: CATS, formas: FORMAS, totais: { pagas: soma(x => x.pago), aPagar: soma(x => !x.pago), atrasadas: soma(x => x.atrasada), nAtrasadas: L.filter(x => x.atrasada).length, n: L.length } };
}
const TX = [0.9926, 0.9732, 0.9607, 0.9555, 0.9503, 0.9452, 0.9402, 0.935, 0.9302, 0.925, 0.9202, 0.9152, 0.9102, 0.8802, 0.8754, 0.8704, 0.8652, 0.8599, 0.8542, 0.8478, 0.8414, 0.835];
const liquido = (forma, v, parc) => { const f = String(forma || "").toUpperCase(); if (f.includes("DÉBITO") || f.includes("DEBITO")) return v * TX[0]; if (f.includes("CRÉDITO") || f.includes("CREDITO") || f.includes("PARCELAMENTO")) return v * TX[Math.max(1, Math.min(21, +parc || 1))]; return v; };
const custoOs = d => (d.servicos || []).reduce((a, s) => a + (+s.custo || 0) + (+s.taxa || 0), 0) + (d.pecas || []).reduce((a, p) => a + (+p.custo || 0) * (+p.q || 1) + (+p.taxa || 0), 0);
// 16/12/2026 (Paulo: "manutenção é pra entrar SEMPRE no faturamento e no lucro"): a conta da OS vale para qualquer período (painel inicial usa de..ate)
async function osPeriodo(q, de, ate) {
  const R0 = await q("select c.os_id_mf id, c.valor::float8 valor, c.forma, c.parcelas, c.observacao, to_char(c.data,'YYYY-MM-DD') dia, so.codigo::text codigo from public.caixa c left join public.ordens_servico so on so.loja_id=c.loja_id and so.id_mf=c.os_id_mf where c.loja_id=$1 and c.fonte='os' and coalesce(c.forma,'')<>'LOJA' and c.data::date between $2::date and $3::date", [LOJA, de, ate]);
  const mfR = await q("select valor::float8 valor, forma, parcelas, observacao, to_char(data,'YYYY-MM-DD') dia from public.caixa where loja_id=$1 and coalesce(fonte,'mf')='mf' and origem='OS' and data::date between $2::date and $3::date", [LOJA, de, ate]);
  // 08/12/2026: o pagamento da OS aparecia 2 vezes (lançado no Miami Phone E vindo do caixa do Mercado Fone "Pagamento da OS #60") e a manutenção do mês somava em dobro.
  // Mesma regra da comissão: se a OS está no caixa do Mercado Fone, vale o de lá.
  // 16/12: olha o caixa do Mercado Fone de QUALQUER dia (a OS #60 foi lançada no app em 05/12 e no Mercado Fone em 06/12: num dia só contava as duas)
  const codMf = s => (String(s || "").match(/OS\s*#\s*(\d+)/i) || [])[1];
  const doMf = new Set((await q("select observacao from public.caixa where loja_id=$1 and coalesce(fonte,'mf')='mf' and origem='OS'", [LOJA])).map(c => codMf(c.observacao)).filter(Boolean)), R = R0.filter(r => !(r.codigo && doMf.has(String(r.codigo))));
  // custo de peças/serviços: também das OS cujo pagamento veio do Mercado Fone (antes o custo dessas sumia e o lucro ficava maior)
  const cods = [...new Set(mfR.map(c => codMf(c.observacao)).filter(Boolean))], idsMf = cods.length ? (await q("select id_mf from public.ordens_servico where loja_id=$1 and codigo::text = any($2::text[])", [LOJA, cods])).map(x => +x.id_mf) : [];
  const ids = [...new Set(R.map(r => +r.id).filter(Boolean).concat(idsMf))], ex = ids.length ? await q("select id_mf, dados from public.os_extra where id_mf = any($1::bigint[])", [ids]) : [];
  let recebido = 0, liq = 0, custo = 0; const porDia = {}; R.concat(mfR).forEach(r => { const l = r.valor > 0 ? liquido(r.forma, r.valor, r.parcelas) : r.valor; recebido += r.valor; liq += l; const d = porDia[r.dia] || (porDia[r.dia] = { v: 0, l: 0 }); d.v += r.valor; d.l += l; });
  ex.forEach(e => { custo += custoOs(e.dados || {}); });
  return { recebido, liquido: liq, custo, lucro: liq - custo, n: R.length + mfR.length, porDia };
}
// 16/12/2026 — RETORNO DA MANUTENÇÃO (Paulo: "quero uma planilha de retorno de manutenção, separada, na mesma aba de Retorno").
// Cada pagamento de OS do mês, com a MESMA conta do painel e do Lucro limpo (osPeriodo): não conta em dobro, taxa da maquininha,
// custo de serviço/peça (entra 1 vez por OS, no 1º pagamento) e comissão de 5% do valor limpo.
async function osRetorno(q, m) {
  const de = m + "-01", ate = ultimoDia(m), codMf = x => (String(x || "").match(/OS\s*#\s*(\d+)/i) || [])[1];
  const R0 = await q("select c.os_id_mf::text id, c.valor::float8 valor, c.forma, c.parcelas, to_char(c.data,'YYYY-MM-DD') dia, 'Miami Phone' origem from public.caixa c where c.loja_id=$1 and c.fonte='os' and coalesce(c.forma,'')<>'LOJA' and c.data::date between $2::date and $3::date", [LOJA, de, ate]);
  const mfR = await q("select valor::float8 valor, forma, parcelas, observacao, to_char(data,'YYYY-MM-DD') dia, 'Mercado Fone' origem from public.caixa where loja_id=$1 and coalesce(fonte,'mf')='mf' and origem='OS' and data::date between $2::date and $3::date", [LOJA, de, ate]);
  const doMf = new Set((await q("select observacao from public.caixa where loja_id=$1 and coalesce(fonte,'mf')='mf' and origem='OS'", [LOJA])).map(c => codMf(c.observacao)).filter(Boolean));
  const O = await q("select id_mf::text id, codigo::text codigo, cliente_nome cli, dados->>'vendedorNome' vend, coalesce(nullif(dados->>'tecnicoNome',''), (select nullif(xe.dados->>'tecnico','') from public.os_extra xe where xe.id_mf=ordens_servico.id_mf)) tec from public.ordens_servico where loja_id=$1", [LOJA]), porId = {}, porCod = {}; O.forEach(o => { porId[o.id] = o; porCod[o.codigo] = o; });
  const L = [];
  for (const r of R0) { const o = porId[r.id]; if (o && doMf.has(o.codigo)) continue; L.push({ ...r, o }); }
  for (const r of mfR) { const cod = codMf(r.observacao), o = cod ? porCod[cod] : null; L.push({ ...r, id: o ? o.id : "", o, cod }); }
  const ids = [...new Set(L.map(x => +x.id).filter(Boolean))], E = ids.length ? await q("select id_mf::text id, dados from public.os_extra where id_mf = any($1::bigint[])", [ids]) : [], ex = {}; E.forEach(e => { ex[e.id] = e.dados || {}; });
  L.sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
  const r2 = x => Math.round(x * 100) / 100, jaCusto = new Set(), cartao = fm => /D[EÉ]BITO|CR[EÉ]DITO|PARCEL|CART/i.test(fm || "");
  const itens = L.map(x => { const d = ex[x.id] || {}, liq = x.valor > 0 ? liquido(x.forma, x.valor, x.parcelas) : x.valor, custo = x.id && !jaCusto.has(x.id) ? custoOs(d) : 0; if (x.id) jaCusto.add(x.id);
    const serv = (d.servicos || []).map(z => z.servico || z.descricao || "").concat((d.pecas || []).map(z => z.descricao || z.nome || z.produto || "")).filter(Boolean).join(", ");
    const cartV = cartao(x.forma) ? x.valor : 0;
    return { dia: x.dia, os: x.o ? x.o.codigo : (x.cod || ""), id: x.id, cliente: x.o ? x.o.cli : "", vendedor: x.o ? x.o.vend || "" : "", tecnico: (x.o && x.o.tec) || (d.tecnico && (d.tecnico.nome || d.tecnico)) || "", servico: serv, forma: x.forma || "", parcelas: /CR[EÉ]DITO|PARCEL/i.test(x.forma || "") ? Math.max(1, +x.parcelas || 1) : 0, origem: x.origem,
      bruto: r2(x.valor), cartao: r2(cartV), taxa: r2(x.valor - liq), liquido: r2(liq), custo: r2(custo), lucro: r2(liq - custo), comissao: r2(liq * COM_OS) }; });
  const S = k => r2(itens.reduce((a, x) => a + (+x[k] || 0), 0));
  return { mes: m, itens, totais: { n: itens.length, os: new Set(itens.map(x => x.os || x.dia + x.bruto)).size, bruto: S("bruto"), cartao: S("cartao"), taxa: S("taxa"), liquido: S("liquido"), custo: S("custo"), lucro: S("lucro"), comissao: S("comissao") } };
}
// OS do mês: as que receberam no mês (lucro = recebido líquido - custo) e as da loja sem pagamento (conserto de aparelho próprio = custo)
async function osMes(q, m) {
  const P = await osPeriodo(q, m + "-01", ultimoDia(m));
  const internas = await q("select e.id_mf, e.dados, so.codigo from public.os_extra e left join public.ordens_servico so on so.loja_id=$1 and so.id_mf=e.id_mf where coalesce(e.dados->>'situacaoId','1')<>'2' and coalesce(left(e.dados->>'dataCriacao',7), to_char(e.atualizado,'YYYY-MM'))=$2 and exists (select 1 from jsonb_array_elements(coalesce(e.dados->'aparelhos','[]'::jsonb)) ap where coalesce(ap->>'produtoId','')<>'') and not exists (select 1 from jsonb_array_elements(coalesce(e.dados->'pagamentos','[]'::jsonb)) p where p->>'sit'='Pago') and not exists (select 1 from public.caixa c where c.os_id_mf=e.id_mf)", [LOJA, m]);
  const { recebido, liquido: liq, custo } = P;
  const consertos = internas.map(e => ({ id: +e.id_mf, codigo: e.codigo, custo: custoOs(e.dados || {}), aparelho: ((e.dados || {}).aparelhos || []).map(a => a.descricao || a.modelo || "").filter(Boolean).join(", ") })).filter(x => x.custo > 0);
  return { recebido, liquido: liq, custo, lucro: liq - custo, n: P.n, consertos, consertoLoja: consertos.reduce((a, x) => a + x.custo, 0) };
}
// ---------- Comissão: a MESMA regra da aba Comissões do app ----------
// 1% em iPhone/iPad/Watch/MacBook e 10% em acessório, sobre o valor já sem a taxa da maquininha (antes de out/2026: 1% em tudo).
// A partir de nov/2026, Luiz, Lívia e Paulo ficam na Comissão Justa: base da faixa × multiplicador do atingimento da meta individual.
// DEZ/2026 (Paulo, 07/12): VOLTA 1% em iPhone/aparelho e 10% em acessório (sem Comissão Justa), + 5% da MANUTENÇÃO (OS) e + BÔNUS PIX:
// 10% da diferença quando o cliente paga no Pix o valor 2 (parcelado) em vez do valor 1 (à vista) do cadastro. Tudo sobre o valor limpo (sem a taxa da maquininha).
const COM_VOLTA = "2026-12", COM_OS = 0.05, COM_PIX = 0.10;
const COM_APARELHO = 0.01, COM_ACESSORIO = 0.10, COM_INICIO = "2026-10-01", META_IND_INI = "2026-11", META_IND_PADRAO = 200000, META_PESSOAS = ["LUIZ GUILHERME", "LIVIA", "GABRIEL"];
const COM_FAIXAS = [{ n: "Consultor", base: 1500 }, { n: "Especialista", base: 2000 }, { n: "Elite", base: 2700 }], COM_PONTOS = [[.4, .2], [.5, .3], [.6, .4], [.7, .5], [.8, .65], [.9, .85], [1, 1]];
const ehAparelho = t => /IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR/i.test(t || "");
function comMult(a) { if (a < .4) return 0; if (a >= 1) return 1; for (let i = 1; i < COM_PONTOS.length; i++) { const [a1, m1] = COM_PONTOS[i - 1], [a2, m2] = COM_PONTOS[i]; if (a <= a2) return m1 + (a - a1) / (a2 - a1) * (m2 - m1); } return 1; }
async function cfgApp() { try { const db = require("./_lib").store(); const v = db && await db.hget("c:config", "main"); return v ? (typeof v === "string" ? JSON.parse(v) : v) : {}; } catch { return {}; } }
const ultimoDia = m => new Date(Date.parse(somaMes(m + "-01", 1)) - 864e5).toISOString().slice(0, 10);
// vendas do mês com a parte de aparelho e de acessório (líquido = lucro + custo, já sem a taxa)
async function vendasCom(q, m, vendasComLucro, ign) {
  const V = (await vendasComLucro(q, m + "-01", ultimoDia(m))).filter(v => !ign.has(String(v.id)));
  const I = V.length ? await q("select venda_id_mf id, tipo, valor_total::float8 total, desconto::float8 desconto from public.venda_itens where loja_id=$1 and venda_id_mf = any($2::bigint[])", [LOJA, V.map(v => v.id)]) : [];
  return V.map(v => { const liq = v.lucro + v.custo; if (v.dia < COM_INICIO) return { ...v, liq, apar: liq, acc: 0, simples: liq * COM_APARELHO };
    const it = I.filter(i => +i.id === +v.id && !((i.total || 0) <= 0.009 && (i.desconto || 0) > 0) && i.total > 0), base = it.reduce((s, i) => s + i.total, 0);
    const parte = base ? it.filter(i => ehAparelho(i.tipo)).reduce((s, i) => s + i.total, 0) / base : 1, apar = liq * parte, acc = liq * (1 - parte);
    return { ...v, liq, apar, acc, simples: apar * COM_APARELHO + acc * (v.dia >= META_IND_INI + "-01" && v.dia < COM_VOLTA + "-01" ? COM_APARELHO : COM_ACESSORIO) }; }); // só nov/2026 ficou sem os 10% de acessório // de nov/2026 em diante não há mais 10% em acessório
}
// EXTRAS DA COMISSÃO por vendedor (dez/2026+): OS recebidas no mês (5% do valor limpo) e bônus Pix (10% da diferença valor 2 − valor 1)
async function comExtras(q, m, ign) {
  const out = {}, de = k => out[k] || (out[k] = { os: { n: 0, bruto: 0, liq: 0, com: 0, itens: [] }, pix: { n: 0, dif: 0, com: 0, itens: [] } }), N = s => String(s || "").trim().toUpperCase() || "SEM VENDEDOR", r2 = x => Math.round(x * 100) / 100;
  // OS: o caixa do Mercado Fone ("Pagamento da OS #60") vale; se a OS só tem o lançamento do Miami Phone, vale esse. O vendedor vem da OS.
  const C = await q("select c.valor::float8 valor, c.forma, c.parcelas, c.fonte, c.os_id_mf::text os, c.observacao from public.caixa c where c.loja_id=$1 and c.origem='OS' and coalesce(c.forma,'')<>'LOJA' and to_char(c.data,'YYYY-MM')=$2 and c.valor > 0", [LOJA, m]);
  const O = await q("select id_mf::text id, codigo::text codigo, dados->>'vendedorNome' vend, cliente_nome cli from public.ordens_servico where loja_id=$1", [LOJA]);
  const porCod = {}, porId = {}; O.forEach(o => { porCod[o.codigo] = o; porId[o.id] = o; });
  const doMf = new Set(C.filter(c => c.fonte !== "os").map(c => (String(c.observacao || "").match(/OS\s*#\s*(\d+)/i) || [])[1]).filter(Boolean));
  for (const c of C) { const o = c.fonte === "os" ? porId[c.os] : porCod[(String(c.observacao || "").match(/OS\s*#\s*(\d+)/i) || [])[1]];
    if (c.fonte === "os" && o && doMf.has(o.codigo)) continue; // já veio pelo caixa do Mercado Fone
    const liq = liquido(c.forma, c.valor, c.parcelas), x = de(N(o && o.vend)).os; x.n++; x.bruto += c.valor; x.liq += liq; x.com += liq * COM_OS; x.itens.push({ os: o ? o.codigo : "", cliente: o ? o.cli : "", forma: c.forma, valor: c.valor, liquido: r2(liq), comissao: r2(liq * COM_OS) }); }
  // PIX: venda sem cartão (Pix, dinheiro, troca) → cada aparelho pago acima do valor 1 ganha 10% da diferença, até o valor 2
  const V = await q(`select v.id_mf::text id, v.vendedor, v.cliente_nome cli, to_char(v.data,'YYYY-MM-DD') dia from public.vendas v where v.loja_id=$1 and to_char(v.data,'YYYY-MM')=$2 and v.status='concluido'`, [LOJA, m]);
  const ids = V.filter(v => !ign.has(v.id)).map(v => v.id);
  if (ids.length) { const P = await q("select venda_id_mf::text id, string_agg(coalesce(forma,''), '|') formas from public.venda_pagamentos where venda_id_mf = any($1::bigint[]) group by 1", [ids]), fp = {}; P.forEach(p => { fp[p.id] = p.formas; });
    const I = await q("select i.venda_id_mf::text id, i.produto, i.descricao_completa, i.tipo, i.valor_total::float8 total, i.quantidade::float8 qt, p.venda::float8 v1, p.venda2::float8 v2 from public.venda_itens i left join public.produtos p on p.loja_id=i.loja_id and p.id_mf=i.produto_id_mf where i.venda_id_mf = any($1::bigint[])", [ids]);
    for (const v of V) { const f = fp[v.id] || ""; if (!f || /CR[EÉ]DITO|D[EÉ]BITO|PARCEL|CART[AÃ]O|LINK/i.test(f) || !/PIX|DINHEIRO|ESP[EÉ]CIE/i.test(f)) continue;
      for (const i of I.filter(i => i.id === v.id && ehAparelho(i.tipo || i.produto))) { const q1 = Math.max(1, i.qt || 1), un = i.total / q1;
        if (!(i.v1 > 0) || !(i.v2 > i.v1) || !(un > i.v1)) continue; const dif = (Math.min(un, i.v2) - i.v1) * q1, x = de(N(v.vendedor)).pix;
        x.n++; x.dif += dif; x.com += dif * COM_PIX; x.itens.push({ venda: v.id, dia: v.dia, cliente: v.cli, produto: i.descricao_completa || i.produto, valor1: i.v1, valor2: i.v2, pago: r2(un), diferenca: r2(dif), bonus: r2(dif * COM_PIX) }); } } }
  for (const e of Object.values(out)) for (const k of ["os", "pix"]) for (const c of ["bruto", "liq", "com", "dif"]) if (e[k][c] != null) e[k][c] = r2(e[k][c]);
  return out;
}
async function comissoes(q, m, vendasComLucro) {
  const cfg = await cfgApp(), metas = cfg.metas || {}, ign = new Set([...(cfg.cxIgnorar || [])].map(String)), metaInd = x => +((metas[x] || {}).ind) || META_IND_PADRAO;
  const V = await vendasCom(q, m, vendasComLucro, ign), por = {};
  V.forEach(v => { const k = v.vendedor || "Sem vendedor", x = por[k] || (por[k] = { vendedor: k, vendas: 0, total: 0, liq: 0, apar: 0, acc: 0, simples: 0 }); x.vendas++; x.total += v.total; x.liq += v.liq; x.apar += v.apar; x.acc += v.acc; x.simples += v.simples; });
  // faixa do mês: vem do fechamento dos meses anteriores (bateu 100% sobe, não bateu desce)
  const nivel = {}; if (m > META_IND_INI) { for (let x = META_IND_INI; x < m; x = somaMes(x + "-01", 1).slice(0, 7)) { const A = await vendasCom(q, x, vendasComLucro, ign); for (const p of META_PESSOAS) { const vend = A.filter(v => v.vendedor === p).reduce((s, v) => s + v.apar + v.acc, 0), n = nivel[p] || 0; nivel[p] = vend / metaInd(x) >= 1 ? Math.min(2, n + 1) : Math.max(0, n - 1); } } }
  const linhas = Object.values(por).map(x => {
    if (m >= META_IND_INI && m < COM_VOLTA && META_PESSOAS.includes(x.vendedor)) { const meta = metaInd(m), ating = (x.apar + x.acc) / meta, nv = nivel[x.vendedor] || 0, mult = comMult(ating);
      return { ...x, regra: "Comissão Justa", faixa: COM_FAIXAS[nv].n, meta, ating, mult, comissao: Math.round(COM_FAIXAS[nv].base * mult * 100) / 100 }; }
    return { ...x, regra: m >= COM_VOLTA ? "1% aparelho + 10% acessório" : m + "-01" < COM_INICIO || m >= META_IND_INI ? "1% das vendas" : "1% aparelho + 10% acessório", comissao: Math.round(x.simples * 100) / 100 };
  });
  // manutenção (5%) e bônus Pix (10% da diferença) — de dez/2026 em diante
  if (m >= COM_VOLTA) { const ex = await comExtras(q, m, ign); const nome = k => String(k || "").trim().toUpperCase();
    for (const [vend, e] of Object.entries(ex)) { let x = linhas.find(l => nome(l.vendedor) === vend) || linhas.find(l => nome(l.vendedor).split(" ")[0] === vend.split(" ")[0]);
      if (!x) linhas.push(x = { vendedor: vend, vendas: 0, total: 0, liq: 0, apar: 0, acc: 0, simples: 0, regra: "1% aparelho + 10% acessório", comissao: 0 });
      x.os = e.os; x.pix = e.pix; x.comissao = Math.round((x.comissao + e.os.com + e.pix.com) * 100) / 100; }
    linhas.forEach(x => { x.regra = "1% aparelho + 10% acessório + 5% manutenção + bônus Pix"; }); }
  linhas.sort((a, b) => b.comissao - a.comissao || b.total - a.total);
  return { linhas, total: linhas.reduce((a, x) => a + x.comissao, 0) };
}
async function comissaoMes(q, b, vendasComLucro) {
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.mes || "")) ? b.mes : hoje().slice(0, 7);
  return { mes: m, ...(await comissoes(q, m, vendasComLucro)) };
}
async function lucroMes(q, b, vendasComLucro) {
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.mes || "")) ? b.mes : hoje().slice(0, 7), ult = new Date(Date.parse(somaMes(m + "-01", 1)) - 864e5).toISOString().slice(0, 10);
  const V = await vendasComLucro(q, m + "-01", ult), vend = V.reduce((a, v) => ({ fat: a.fat + v.total, lucro: a.lucro + v.lucro, n: a.n + 1, sem: a.sem + (v.semPag ? 1 : 0) }), { fat: 0, lucro: 0, n: 0, sem: 0 });
  const os = await osMes(q, m), com = await comissoes(q, m, vendasComLucro);
  const D = await despesasLista(q, { mes: m }), pagas = D.itens.filter(x => x.pago && (x.pago_em || "").slice(0, 7) === m);
  const porCat = {}; pagas.forEach(x => { const c = x.categoria || "Outros"; porCat[c] = (porCat[c] || 0) + x.valor; });
  // comissão paga lançada como despesa não conta duas vezes: vale a maior entre a calculada e a paga
  const retiradas = porCat[RETIRADA] || 0, comPaga = porCat[COM_PAGA] || 0, comissao = Math.max(com.total, comPaga), despesas = pagas.reduce((a, x) => a + x.valor, 0) - retiradas - comPaga;
  const trocas = await require("./_trocas").prejuizoMes(q, m);
  const limpo = vend.lucro + os.lucro - despesas - comissao - trocas.prejuizo;
  return { mes: m, vendas: vend, os, trocas, comissoes: comissao, comissaoCalculada: com.total, comissaoPaga: comPaga, despesas, porCategoria: Object.entries(porCat).filter(([c]) => c !== RETIRADA && c !== COM_PAGA).map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor), aPagar: D.totais.aPagar, retiradas, limpo, sobra: limpo - retiradas };
}
module.exports = { ESQ, CATS, FORMAS, salvar, pagar, apagar, osCaixa, despesasLista, lucroMes, comissaoMes, comExtras, osMes, osPeriodo, osRetorno, COM_VOLTA };

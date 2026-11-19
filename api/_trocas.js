// Trocas e devoluções: cada aparelho que voltou com defeito, o que a loja gastou para resolver e quanto recuperou. Prejuízo = gasto − recuperado.
const { Client } = require("pg");
const ESQ = `create table if not exists public.trocas (id bigserial primary key, data date not null, tipo text not null, venda_id_mf bigint, cliente text, vendedor text,
  aparelho text, serial text, custo_aparelho numeric, valor_venda numeric, defeito text, motivo text,
  entregue text, entregue_serial text, custo_entregue numeric not null default 0, devolvido numeric not null default 0, conserto numeric not null default 0, outros numeric not null default 0,
  destino text, recuperado numeric not null default 0, situacao text not null default 'Aberta', obs text, ativo boolean not null default true, criado timestamptz default now(), atualizado timestamptz default now());
create index if not exists trocas_data on public.trocas (data);
alter table public.trocas add column if not exists entregue_id bigint;
alter table public.trocas add column if not exists baixa_id bigint;`;
const TIPOS = ["Troca por defeito", "Devolução do dinheiro", "Troca por outro modelo"];
const MOTIVOS = ["Bateria", "Tela / display", "Face ID", "Câmera", "Não liga", "Placa", "Som / microfone", "Rede / sinal", "Carregamento", "Arrependimento do cliente", "Outro"];
const DESTINOS = ["Voltou para o estoque", "Garantia (fornecedor/Apple)", "Laboratório (conserto)", "Vendido como peça", "Perda total"];
let pronto = false;
async function conecta() { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); if (!pronto) { await k.query(ESQ); pronto = true; } return k; }
const erro = m => Object.assign(new Error(m), { code: "valor" });
const t = (v, n = 200) => { const s = String(v == null ? "" : v).trim().slice(0, n); return s || null; };
const num = v => { if (v == null || v === "") return 0; if (typeof v === "number") return isFinite(v) ? Math.round(v * 100) / 100 : 0; const x = +String(v).replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", "."); return isFinite(x) ? Math.round(x * 100) / 100 : 0; };
const CAMPOS = ["data", "tipo", "venda_id_mf", "cliente", "vendedor", "aparelho", "serial", "custo_aparelho", "valor_venda", "defeito", "motivo", "entregue", "entregue_serial", "custo_entregue", "devolvido", "conserto", "outros", "destino", "recuperado", "situacao", "obs"];
function limpa(b) {
  const o = { data: /^\d{4}-\d\d-\d\d$/.test(String(b.data || "")) ? b.data : null, tipo: TIPOS.includes(b.tipo) ? b.tipo : null, venda_id_mf: +b.venda_id_mf > 0 ? +b.venda_id_mf : null, cliente: t(b.cliente, 120), vendedor: t(b.vendedor, 80),
    aparelho: t(b.aparelho), serial: t(b.serial, 40) && t(b.serial, 40).toUpperCase(), custo_aparelho: num(b.custo_aparelho), valor_venda: num(b.valor_venda), defeito: t(b.defeito, 1000), motivo: t(b.motivo, 60),
    entregue: t(b.entregue), entregue_serial: t(b.entregue_serial, 40) && t(b.entregue_serial, 40).toUpperCase(), custo_entregue: num(b.custo_entregue), devolvido: num(b.devolvido), conserto: num(b.conserto), outros: num(b.outros),
    destino: t(b.destino, 60), recuperado: num(b.recuperado), situacao: b.situacao === "Resolvida" ? "Resolvida" : "Aberta", obs: t(b.obs, 1000) };
  if (!o.data) throw erro("Coloque a data"); if (!o.tipo) throw erro("Escolha o tipo"); if (!o.aparelho) throw erro("Coloque o aparelho que voltou");
  return o;
}
async function salvar(b) {
  const o = limpa(b), k = await conecta(), entregueId = +b.entregue_id > 0 ? +b.entregue_id : null;
  try {
    let id = +b.id || 0, baixaAntes = null;
    if (id) { const a = (await k.query("select baixa_id from public.trocas where id=$1 and ativo", [id])).rows[0]; baixaAntes = a && a.baixa_id ? +a.baixa_id : null; }
    if (id) { const r = await k.query(`update public.trocas set ${CAMPOS.map((c, i) => c + "=$" + (i + 2)).join(",")}, atualizado=now() where id=$1 and ativo`, [id, ...CAMPOS.map(c => o[c])]); if (!r.rowCount) throw erro("Troca não encontrada"); }
    else id = +(await k.query(`insert into public.trocas (${CAMPOS.join(",")}) values (${CAMPOS.map((_, i) => "$" + (i + 1)).join(",")}) returning id`, CAMPOS.map(c => o[c]))).rows[0].id;
    await k.query("update public.trocas set entregue_id=$2 where id=$1", [id, entregueId]);
    return { ok: true, id, entregueId, baixaAntes };
  } finally { await k.end(); }
}
async function apagar(b) { const k = await conecta(); try { const r = await k.query("update public.trocas set ativo=false, atualizado=now() where id=$1 and ativo returning baixa_id", [+b.id]); if (!r.rowCount) throw erro("Troca não encontrada"); return { ok: true, id: +b.id, baixaAntes: r.rows[0].baixa_id ? +r.rows[0].baixa_id : null }; } finally { await k.end(); } }
// marca qual produto do estoque já teve baixa por esta troca (para nunca baixar duas vezes)
async function marcaBaixa(id, baixaId) { const k = await conecta(); try { await k.query("update public.trocas set baixa_id=$2 where id=$1", [id, baixaId || null]); } finally { await k.end(); } }
const prejuizo = x => Math.round(((+x.custo_entregue || 0) + (+x.devolvido || 0) + (+x.conserto || 0) + (+x.outros || 0) - (+x.recuperado || 0)) * 100) / 100;
// leitura (dentro da transação só de leitura de _miami); periodo: mês "AAAA-MM" ou "tudo"
async function lista(q, b) {
  const ok = !!(await q("select to_regclass('public.trocas') r"))[0].r, m = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.mes || "")) ? b.mes : null;
  const itens = ok ? (await q(`select id, (to_jsonb(trocas)->>'entregue_id')::bigint entregue_id, (to_jsonb(trocas)->>'baixa_id')::bigint baixa_id, to_char(data,'YYYY-MM-DD') data, tipo, venda_id_mf venda, cliente, vendedor, aparelho, serial, custo_aparelho::float8 custo_aparelho, valor_venda::float8 valor_venda, defeito, motivo, entregue, entregue_serial, custo_entregue::float8 custo_entregue, devolvido::float8 devolvido, conserto::float8 conserto, outros::float8 outros, destino, recuperado::float8 recuperado, situacao, obs from public.trocas where ativo ${b.tudo ? "" : "and to_char(data,'YYYY-MM')=$1"} order by data desc, id desc limit 1000`, b.tudo ? [] : [m || new Date().toISOString().slice(0, 7)])).map(x => ({ ...x, prejuizo: prejuizo(x) })) : [];
  const agr = f => { const o = {}; itens.forEach(x => { const k = f(x) || "Sem informação"; const y = o[k] || (o[k] = { nome: k, n: 0, prejuizo: 0 }); y.n++; y.prejuizo += x.prejuizo; }); return Object.values(o).sort((a, b) => b.prejuizo - a.prejuizo); };
  const modelo = x => String(x.aparelho || "").toUpperCase().replace(/\s*-\s*(\d+\s*(GB|TB)).*$/, " $1").replace(/\s+/g, " ").trim().slice(0, 40);
  return { mes: m, itens, tipos: TIPOS, motivos: MOTIVOS, destinos: DESTINOS, totais: { n: itens.length, prejuizo: itens.reduce((a, x) => a + x.prejuizo, 0), abertas: itens.filter(x => x.situacao !== "Resolvida").length, gasto: itens.reduce((a, x) => a + x.custo_entregue + x.devolvido + x.conserto + x.outros, 0), recuperado: itens.reduce((a, x) => a + x.recuperado, 0) }, porMotivo: agr(x => x.motivo), porModelo: agr(modelo), porVendedor: agr(x => x.vendedor) };
}
// prejuízo do mês para o Lucro limpo
async function prejuizoMes(q, m) { if (!(await q("select to_regclass('public.trocas') r"))[0].r) return { n: 0, prejuizo: 0 }; const L = await q("select custo_entregue::float8 custo_entregue, devolvido::float8 devolvido, conserto::float8 conserto, outros::float8 outros, recuperado::float8 recuperado from public.trocas where ativo and to_char(data,'YYYY-MM')=$1", [m]); return { n: L.length, prejuizo: L.reduce((a, x) => a + prejuizo(x), 0) }; }
module.exports = { ESQ, salvar, apagar, lista, prejuizoMes, marcaBaixa };

// Estoque de peças do Miami Phone (separado do estoque do Mercado Fone): cadastro, lista, movimentos e baixa pelas OS.
const { Client } = require("pg");
const ESQ = `create table if not exists public.pecas (id bigserial primary key, natureza text not null default 'peca', tipo text, sku text, codigo_barras text, serial text, imei text, entrada date,
  nome text not null, categoria text, subcategoria text, marca text, modelo text, cor text, estado text, bateria int, ram text, quantidade int not null default 0, qtd_minima int not null default 0,
  custo numeric not null default 0, venda numeric not null default 0, venda2 numeric, venda3 numeric, garantia_dias int, fornecedor text, disponibilidade text not null default 'Disponível para venda',
  observacao text, tags text, ativo boolean not null default true, criado timestamptz default now(), atualizado timestamptz default now());
create table if not exists public.pecas_mov (id bigserial primary key, peca_id bigint not null, qtd int not null, saldo int, motivo text, ref text, em timestamptz default now());
create index if not exists pecas_mov_peca on public.pecas_mov (peca_id);`;
let pronto = false;
async function conecta() { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); if (!pronto) { await k.query(ESQ); pronto = true; } return k; }
const erro = m => Object.assign(new Error(m), { code: "valor" });
const t = (v, n = 120) => { const s = String(v == null ? "" : v).trim().slice(0, n); return s || null; };
const n = v => { if (v == null || v === "") return null; const x = +String(v).replace(/\./g, "").replace(",", "."); return isFinite(x) ? Math.round(x * 100) / 100 : null; };
const CAMPOS = ["natureza", "tipo", "sku", "codigo_barras", "serial", "imei", "entrada", "nome", "categoria", "subcategoria", "marca", "modelo", "cor", "estado", "bateria", "ram", "quantidade", "qtd_minima", "custo", "venda", "venda2", "venda3", "garantia_dias", "fornecedor", "disponibilidade", "observacao", "tags"];
function limpa(b) {
  const o = { natureza: ["aparelho", "acessorio", "peca"].includes(b.natureza) ? b.natureza : "peca", tipo: t(b.tipo, 60), sku: t(b.sku, 60), codigo_barras: t(b.codigo_barras, 60), serial: t(b.serial, 40) && t(b.serial, 40).toUpperCase(), imei: t(b.imei, 20) && String(b.imei).replace(/\D/g, "").slice(0, 15) || null,
    entrada: /^\d{4}-\d\d-\d\d$/.test(String(b.entrada || "")) ? b.entrada : null, nome: t(b.nome, 160), categoria: t(b.categoria, 60), subcategoria: t(b.subcategoria, 60), marca: t(b.marca, 60), modelo: t(b.modelo, 80), cor: t(b.cor, 40), estado: t(b.estado, 30),
    bateria: b.bateria === "" || b.bateria == null ? null : Math.min(100, Math.max(0, Math.round(+b.bateria) || 0)), ram: t(b.ram, 20), quantidade: Math.max(0, Math.round(+b.quantidade || 0)), qtd_minima: Math.max(0, Math.round(+b.qtd_minima || 0)),
    custo: n(b.custo), venda: n(b.venda), venda2: n(b.venda2), venda3: n(b.venda3), garantia_dias: b.garantia_dias === "" || b.garantia_dias == null ? null : Math.max(0, Math.round(+b.garantia_dias) || 0), fornecedor: t(b.fornecedor, 80),
    disponibilidade: ["Disponível para venda", "Laboratório", "Indisponível"].includes(b.disponibilidade) ? b.disponibilidade : "Disponível para venda", observacao: t(b.observacao, 1000), tags: t(b.tags, 200) };
  if (!o.tipo) throw erro("Escolha o tipo"); if (!o.nome) throw erro("Coloque o nome do produto");
  if (o.custo == null || o.custo < 0) throw erro("Coloque o valor de custo"); if (o.venda == null || o.venda < 0) throw erro("Coloque o valor de venda");
  if (o.imei && o.imei.length !== 15) throw erro("O IMEI tem 15 números");
  return o;
}
async function lista(q) {
  const ativos = q ? q : null; const k = ativos ? null : await conecta();
  try { const run = ativos || ((s, p) => k.query(s, p).then(r => r.rows));
    return { itens: await run("select id, natureza, tipo, sku, codigo_barras, serial, imei, to_char(entrada,'YYYY-MM-DD') entrada, nome, categoria, subcategoria, marca, modelo, cor, estado, bateria, ram, quantidade, qtd_minima, custo::float8 custo, venda::float8 venda, venda2::float8 venda2, venda3::float8 venda3, garantia_dias, fornecedor, disponibilidade, observacao, tags from public.pecas where ativo order by id desc limit 2000", []),
      // 27/12/2026: peças cadastradas no estoque geral (Mercado Fone). Só para mostrar na tela: vão separadas para a OS não confundir os códigos
      mf: await run("select id_mf id, tipo, sku, codigo_barras, serial, modelo nome, modelo, cor, estado, bateria, quantidade, coalesce(quantidade_minima,0) qtd_minima, coalesce(custo,0)::float8 custo, coalesce(venda,0)::float8 venda, disponibilidade, fornecedor from public.produtos where loja_id=1 and tipo ~* '^(pe[çc]a|tela|bateria)' order by id_mf desc limit 1000", []) };
  } finally { if (k) await k.end(); }
}
async function movimentos(id) { const k = await conecta(); try { return { itens: (await k.query("select qtd, saldo, motivo, ref, to_char(em,'YYYY-MM-DD\"T\"HH24:MI') em from public.pecas_mov where peca_id=$1 order by id desc limit 100", [+id])).rows }; } finally { await k.end(); } }
async function salvar(b) {
  const o = limpa(b), k = await conecta();
  try {
    await k.query("begin"); let id = +b.id || 0, antes = null;
    if (id) { antes = (await k.query("select quantidade from public.pecas where id=$1 and ativo for update", [id])).rows[0]; if (!antes) throw erro("Peça não encontrada"); await k.query(`update public.pecas set ${CAMPOS.map((c, i) => c + "=$" + (i + 2)).join(",")}, atualizado=now() where id=$1`, [id, ...CAMPOS.map(c => o[c])]); }
    else id = +(await k.query(`insert into public.pecas (${CAMPOS.join(",")}) values (${CAMPOS.map((_, i) => "$" + (i + 1)).join(",")}) returning id`, CAMPOS.map(c => o[c]))).rows[0].id;
    const dif = o.quantidade - (antes ? antes.quantidade : 0); if (dif) await k.query("insert into public.pecas_mov (peca_id,qtd,saldo,motivo) values ($1,$2,$3,$4)", [id, dif, o.quantidade, antes ? "Ajuste no cadastro" : "Entrada (cadastro)"]);
    await k.query("commit"); return { ok: true, id };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); }
}
async function apagar(id) { const k = await conecta(); try { const r = await k.query("update public.pecas set ativo=false, atualizado=now() where id=$1 and ativo", [+id]); if (!r.rowCount) throw erro("Peça não encontrada"); await k.query("insert into public.pecas_mov (peca_id,qtd,saldo,motivo) values ($1,0,null,'Removida do estoque')", [+id]); return { ok: true }; } finally { await k.end(); } }
// OS: confere e baixa/devolve pela diferença; delta = {pecaId: qtd} (positivo baixa, negativo devolve)
async function confere(delta) { const ids = Object.keys(delta).map(Number); if (!ids.length) return; const k = await conecta(); try { const L = (await k.query("select id, nome, quantidade from public.pecas where id = any($1) and ativo", [ids])).rows; for (const [p, d] of Object.entries(delta)) { const x = L.find(z => +z.id === +p); if (d > 0 && (!x || x.quantidade < d)) throw erro("Sem estoque de peça: " + (x ? x.nome + " (tem " + x.quantidade + ")" : "peça " + p)); } } finally { await k.end(); } }
async function baixa(delta, ref) { const k = await conecta(); try { await k.query("begin"); for (const [p, d] of Object.entries(delta)) { const r = (await k.query("update public.pecas set quantidade=greatest(0,quantidade-$2), atualizado=now() where id=$1 returning quantidade", [+p, d])).rows[0]; if (r) await k.query("insert into public.pecas_mov (peca_id,qtd,saldo,motivo,ref) values ($1,$2,$3,$4,$5)", [+p, -d, r.quantidade, d > 0 ? "Usada na OS" : "Devolvida da OS", ref]); } await k.query("commit"); } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end(); } }
module.exports = { ESQ, lista, movimentos, salvar, apagar, confere, baixa };

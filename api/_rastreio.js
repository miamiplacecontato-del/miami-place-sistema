// Pagamentos completos das vendas do Mercado Fone (com "detalhes", parcela e valor cheio) e rastreio automático das trocas.
// Cada venda lida gasta uma execução do n8n: por isso só busca as que têm APARELHO, poucas de cada vez, e as outras quando alguém abre.
const { Client } = require("pg");
const LOJA = 1, TROCA = 25414;
const conecta = async () => { const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); return k; };
const parseMcp = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); p = i < 0 ? {} : JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text") return parseMcp(p.text); return p || {}; };

// acha serial (10 a 12 letras e números) ou IMEI (15 dígitos) no texto que a loja digitou
const NAO_SERIAL = /GB|TB|PRO|MAX|PLUS|MINI|IPHONE|PRET|BRANC|AZUL|ROSA|VERDE|SILVER|GOLD|BLACK|WHITE|NATURAL|MIDNIGHT|LARANJA|ROXO/;
function extrai(det) {
  const t = String(det || "").toUpperCase(), imei = (t.match(/(?<![0-9])\d{15}(?![0-9])/) || [])[0] || null;
  const serial = (t.match(/\b[A-Z0-9]{10,12}\b/g) || []).find(x => /[A-Z]/.test(x) && /\d/.test(x) && !NAO_SERIAL.test(x)) || null;
  let modelo = String(det || "").replace(new RegExp(imei || "$^", "g"), "").replace(new RegExp(serial || "$^", "gi"), "").replace(/\s+/g, " ").trim();
  return { serial, imei, modelo: modelo.slice(0, 80) || null };
}

// grava os pagamentos da venda e, se for a primeira vez, os aparelhos da troca
async function guarda(V, kk) {
  if (process.env.MOCK_MCP || !V || !+V.id) return { pulou: true };
  const k = kk || await conecta(), id = +V.id;
  try {
    await k.query("delete from public.venda_pagamentos where venda_id_mf=$1", [id]);
    let ord = 0; for (const p of V.pagamentos || []) await k.query("insert into public.venda_pagamentos (venda_id_mf,ordem,forma_id,forma,valor,parcela,detalhes) values ($1,$2,$3,$4,$5,$6,$7)", [id, ++ord, +p.formaPagamentoId || null, p.formaPagamentoDescricao || null, +p.valor || 0, p.parcela ? String(p.parcela) : null, p.detalhes || null]);
    const trocas = (V.pagamentos || []).filter(p => +p.formaPagamentoId === TROCA), ja = (await k.query("select count(*)::int n from public.aparelho_rastreio where venda_id_mf=$1", [id])).rows[0].n;
    if (!ja && String(V.status || "") !== "cancelada") for (const p of trocas) { const e = extrai(p.detalhes);
      await k.query("insert into public.aparelho_rastreio (venda_id_mf,serial,imei,modelo,valor,detalhes,cliente_id_mf,cliente_nome,vendedor,data) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce((select data from public.vendas where id_mf=$1 limit 1),now()))", [id, e.serial, e.imei, e.modelo, +p.valor || 0, p.detalhes || null, +V.clienteId || null, V.clienteNome || null, V.vendedorNome || null]); }
    return { pagamentos: ord, trocas: trocas.length };
  } finally { if (!kk) await k.end(); }
}
async function leVenda(id) { const { session, cfg } = require("./tool"); const v = parseMcp(await (await session(cfg("CONTROLE_TOTAL"))).call("Consultar_Venda_Completa", { vendaId: String(id) })); const V = (v && v.data) || v; if (!V || +V.id !== +id) throw new Error("Venda " + id + " não veio do Mercado Fone"); return V; }

// busca as vendas com APARELHO que ainda não têm os pagamentos completos
async function sync(limite = 15) {
  if (process.env.MOCK_MCP || !process.env.SUPABASE_DB_URL) return { pulou: true };
  const k = await conecta(); let feitas = 0; const erros = [];
  try {
    const L = (await k.query("select distinct c.venda_id_mf id from public.caixa c join public.vendas v on v.loja_id=c.loja_id and v.id_mf=c.venda_id_mf where c.forma ilike 'APARELHO%' and v.origem='mf' and not exists (select 1 from public.venda_pagamentos p where p.venda_id_mf=c.venda_id_mf) order by 1 desc limit $1", [limite])).rows;
    for (const r of L) { try { await guarda(await leVenda(+r.id), k); feitas++; } catch (e) { erros.push(r.id + ": " + String(e.message).slice(0, 80)); } }
    const falta = (await k.query("select count(distinct c.venda_id_mf)::int n from public.caixa c join public.vendas v on v.loja_id=c.loja_id and v.id_mf=c.venda_id_mf where c.forma ilike 'APARELHO%' and v.origem='mf' and not exists (select 1 from public.venda_pagamentos p where p.venda_id_mf=c.venda_id_mf)")).rows[0].n;
    return { feitas, falta, erros };
  } finally { await k.end(); }
}
// alguém abriu a venda: se ainda não tem os pagamentos completos, busca agora
async function garante(id) {
  if (process.env.MOCK_MCP || !(+id > 0) || +id >= 90000000) return;
  const k = await conecta();
  try { if ((await k.query("select 1 from public.venda_pagamentos where venda_id_mf=$1 limit 1", [+id])).rows.length) return; await guarda(await leVenda(+id), k); } finally { await k.end(); }
}
async function completa(id, c = {}) {
  const k = await conecta();
  try { const serial = String(c.serial || "").toUpperCase().replace(/[^A-Z0-9]/g, "") || null, imei = String(c.imei || "").replace(/\D/g, "") || null; if (imei && imei.length !== 15) throw Object.assign(new Error("IMEI precisa de 15 números"), { code: "valor" }); const r = await k.query("update public.aparelho_rastreio set serial=coalesce($2,serial), imei=coalesce($3,imei), modelo=coalesce($4,modelo) where id=$1", [+id, serial, imei, c.modelo ? String(c.modelo).slice(0, 80) : null]); if (!r.rowCount) throw Object.assign(new Error("Aparelho não encontrado"), { code: "valor" }); return { ok: true }; } finally { await k.end(); }
}
// OS: traz as novas do Mercado Fone quando alguém olha as OS, no máximo uma vez a cada 3 minutos (1 execução do n8n cada).
async function osFresco(db, seg = 180) {
  if (process.env.MOCK_MCP || !db) return { pulou: true };
  const ult = +(await db.hget("os:fresco", "t").catch(() => 0)) || 0; if (Date.now() - ult < seg * 1000) return { pulou: "recente" };
  await db.hset("os:fresco", "t", String(Date.now()));
  return require("./_mfsync").espelhaOs();
}
module.exports = { osFresco, extrai, guarda, sync, garante, completa, leVenda, conecta, LOJA };

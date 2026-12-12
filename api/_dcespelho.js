"use strict";
// ESPELHO DIANA → DATACRAZY (12/12/2026, pedido do Paulo: "as coisas do CRM atualizem o DataCrazy também" · "tudo" · só DIANA → DataCrazy).
// O CRM continua sendo o da DIANA. Cada mudança (negócio criado, etapa, ganho/perdido/reaberto, vendedor, nota, anotações e vendedor do cliente)
// entra numa fila no Redis ("dc:fila"); o relógio (api/ads.js, a cada ~2 min) manda para o DataCrazy aos poucos (limite deles ~30/min).
// O DataCrazy segue desligado como fonte (api/_lib.js apaga DATACRAZY_API_TOKEN); a chave fica guardada só para cá em DC_ESPELHO.
// Não vai: valor do negócio (a API do DataCrazy não deixa gravar o total) e mensagens do WhatsApp (o DataCrazy recebe pelo WhatsApp dele).
const API = () => (process.env.DATACRAZY_API_URL_ESPELHO || "https://api.g1.datacrazy.io/api/v1").replace(/\/$/, "");
const tok = () => String(process.env.DC_ESPELHO || process.env.DATACRAZY_API_TOKEN || "").trim();
const FILA = "dc:fila", so = s => String(s || "").replace(/\D/g, "");
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const APELIDO = { LIVIA: "LIA" };

const ligado = () => !!tok();
// põe na fila (nunca trava a tela: qualquer erro aqui é ignorado)
async function poe(db, ev) {
  try { if (!db || !ligado()) return; const k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await db.hset(FILA, k, JSON.stringify({ ...ev, em: Date.now(), tent: 0 })); } catch (_) {}
}

let chamadas = 0;
class Pare extends Error {}
async function dc(path, corpo, metodo) {
  if (chamadas >= 24) throw new Pare("limite da rodada"); chamadas++;
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(API() + path, { method: metodo || (corpo ? "POST" : "GET"), headers: { Authorization: "Bearer " + tok(), "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined, signal: ctrl.signal });
    if (r.status === 429) throw new Pare("DataCrazy pediu para esperar");
    const tx = await r.text(); if (!r.ok) throw Object.assign(new Error("DataCrazy " + r.status + ": " + tx.slice(0, 160)), { status: r.status });
    try { return tx ? JSON.parse(tx) : {}; } catch { return {}; }
  } finally { clearTimeout(t); }
}

// ---- lead (cliente) pelo telefone: acha ou cria; guarda o id em "dc:lead"
async function lead(db, tel, nome) {
  const t = so(tel); if (t.length < 10) return null;
  const g = await db.hget("dc:lead", t).catch(() => null); if (g) return g;
  const acha = async () => { const L = (await dc("/leads?take=5&search=" + t.slice(-8))).data || []; const x = L.find(l => so(l.rawPhone || l.phone).endsWith(t.slice(-8))); return x ? x.id : null; };
  let id = await acha();
  if (!id) { const c = await dc("/leads", { name: String(nome || "").slice(0, 80) || "Cliente " + t.slice(-4), phone: "+" + (t.length <= 11 ? "55" + t : t) }); id = c.id || await acha(); }
  if (id) await db.hset("dc:lead", t, id).catch(() => {});
  return id;
}
// ---- vendedor da DIANA (LIVIA, LUIZ…) → atendente do DataCrazy (pelo 1º nome ou pelo e-mail)
async function atendente(db, nome) {
  const n = norm(nome).split(/\s+/)[0]; if (!n) return null;
  let A = null; try { const c = JSON.parse((await db.hget("dc:cfg", "atend")) || "null"); if (c && Date.now() - c.em < 864e5) A = c.L; } catch (_) {}
  if (!A) { A = ((await dc("/attendants/crm?take=100")).data || []).map(a => ({ id: a.id, nome: a.name, email: a.email })); await db.hset("dc:cfg", "atend", JSON.stringify({ em: Date.now(), L: A })).catch(() => {}); }
  const alvo = [n, APELIDO[n]].filter(Boolean);
  const x = A.find(a => alvo.includes(norm(a.nome).split(/\s+/)[0])) || A.find(a => alvo.some(v => norm(String(a.email || "").split(/[.@]/)[0]) === v));
  return x ? x.id : null;
}

async function pg(f) { const k = await require("./_mensagens").conecta(); try { return await f(k); } finally { await k.end().catch(() => {}); } }
async function carrega(id) {
  return pg(async k => {
    const n = (await k.query("select * from public.crm_negocio where id=$1", [+id])).rows[0]; if (!n) return null;
    const f = (await k.query("select * from public.crm_funil where id=$1", [n.funil_id])).rows[0];
    const e = f && (f.etapas || []).find(x => x.id === n.etapa_id);
    return { n, f, etapaDc: e && e.dc_id, funilDc: f && f.dc_id, etapasDc: f ? (f.etapas || []).map(x => x.dc_id).filter(Boolean) : [] };
  });
}
// garante que o negócio existe no DataCrazy: liga num que já está aberto lá (mesmo cliente, mesmo funil) ou cria
async function garante(db, id) {
  const c = await carrega(id); if (!c) return null;
  if (c.n.dc_id) return { ...c, dcId: c.n.dc_id };
  if (!c.etapaDc) return { ...c, semEtapa: true }; // funil/etapa criado só na DIANA: não existe no DataCrazy
  const lid = await lead(db, c.n.tel, c.n.nome); if (!lid) return { ...c, semTel: true };
  const L = (await dc("/businesses?take=50&search=" + so(c.n.tel).slice(-8))).data || [];
  let b = L.find(x => x.leadId === lid && x.status === "in_process" && c.etapasDc.includes(x.stageId));
  if (!b) { const at = c.n.vendedor ? await atendente(db, c.n.vendedor) : null; b = await dc("/businesses", { leadId: lid, stageId: c.etapaDc, ...(at ? { attendantId: at } : {}), externalId: "diana-" + c.n.id }); }
  if (!b || !b.id) throw new Error("DataCrazy não devolveu o negócio criado");
  await pg(k => k.query("update public.crm_negocio set dc_id=$2 where id=$1 and dc_id is null", [c.n.id, b.id])).catch(() => {});
  return { ...c, dcId: b.id, lid, criado: true, stageAgora: b.stageId };
}

async function faz(db, ev) {
  if (ev.t === "neg") {
    const g = await garante(db, ev.id); if (!g || g.semEtapa || g.semTel || !g.dcId) return g ? (g.semEtapa ? "etapa só da DIANA" : "sem telefone") : "negócio apagado";
    const st = g.n.status;
    if (ev.acao === "etapa" && st === "aberto" && g.etapaDc && !(g.criado && g.stageAgora === g.etapaDc)) await dc("/businesses/actions/move", { ids: [g.dcId], destinationStageId: g.etapaDc });
    if (ev.acao === "fecha") {
      if (st === "ganho") await dc("/businesses/actions/win", { ids: [g.dcId] });
      else if (st === "aberto") await dc("/businesses/actions/restore", { ids: [g.dcId] });
      else if (st === "perdido") {
        const M = JSON.parse((await db.hget("crm:cfg", "motivosDc").catch(() => null)) || "{}"), mid = M[g.n.motivo] || M["Outro"] || Object.values(M)[0];
        if (mid) await dc("/businesses/actions/lose", { ids: [g.dcId], lossReasonId: mid, justification: String(ev.obs || g.n.motivo || "").slice(0, 200) });
      }
    }
    if (ev.acao === "vendedor" && g.n.vendedor) { const at = await atendente(db, g.n.vendedor); if (at) await dc("/businesses/" + encodeURIComponent(g.dcId), { attendantId: at }, "PATCH"); }
    return "ok";
  }
  if (ev.t === "nota") { // nota/tarefa/visita/ligação do negócio → comentário no cliente do DataCrazy
    const c = await carrega(ev.id); if (!c || !c.n.tel) return "sem cliente";
    const lid = await lead(db, c.n.tel, c.n.nome); if (!lid) return "sem cliente";
    const rot = { nota: "📝 Nota", tarefa: "✅ Tarefa", visita: "🏬 Visita", ligacao: "📞 Ligação" }[ev.tipo] || "📝";
    await dc("/leads/" + encodeURIComponent(lid) + "/notes", { note: (rot + (ev.quando ? " (" + new Date(ev.quando).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) + ")" : "") + ": " + String(ev.texto || "") + (ev.por ? " — " + ev.por : "") + " [DIANA]").slice(0, 4000) });
    return "ok";
  }
  if (ev.t === "leadnota") { const lid = await lead(db, ev.tel, ev.nome); if (lid) await dc("/leads/" + encodeURIComponent(lid), { notes: String(ev.texto || "").slice(0, 8000) }, "PATCH"); return lid ? "ok" : "sem cliente"; }
  if (ev.t === "leadvend") { const lid = await lead(db, ev.tel, ev.nome), at = await atendente(db, ev.vendedor); if (lid && at) await dc("/leads/" + encodeURIComponent(lid), { attendant: { id: at } }, "PATCH"); return lid && at ? "ok" : "sem cliente/vendedor"; }
  if (ev.t === "lead") { const lid = await lead(db, ev.tel, ev.nome); return lid ? "ok" : "sem telefone"; }
  return "tipo desconhecido";
}

// uma rodada do relógio: na ordem em que aconteceu, até ~24 chamadas ou 50 s
async function tick(db, maxMs) {
  if (!db || !ligado()) return { desligado: true };
  chamadas = 0; const ate = Date.now() + (maxMs || 50000);
  const H = (await db.hgetall(FILA).catch(() => ({}))) || {};
  const L = Object.entries(H).map(([k, v]) => { try { return [k, JSON.parse(v)]; } catch { return [k, null]; } }).sort((a, b) => ((a[1] || {}).em || 0) - ((b[1] || {}).em || 0));
  const out = { fila: L.length, feitos: 0, pulados: 0, erros: 0 };
  for (const [k, ev] of L) {
    if (Date.now() > ate) break;
    if (!ev) { await db.hdel(FILA, k); continue; }
    try { const r = await faz(db, ev); await db.hdel(FILA, k); if (r === "ok") out.feitos++; else out.pulados++; }
    catch (e) {
      if (e instanceof Pare) { out.parou = e.message; break; }
      out.erros++; ev.tent = (ev.tent || 0) + 1; ev.erro = String(e.message || e).slice(0, 200);
      if (ev.tent >= 5) { await db.hdel(FILA, k); await db.hset("dc:espelho", "ultimoErro", JSON.stringify(ev)).catch(() => {}); } else await db.hset(FILA, k, JSON.stringify(ev));
    }
  }
  await db.hset("dc:espelho", "ultimo", JSON.stringify({ em: Date.now(), ...out })).catch(() => {});
  return out;
}

module.exports = { poe, tick, ligado, _int: { lead, atendente, garante, faz } };

"use strict";
// INSTAGRAM · Automações (fluxos da DIANA no Instagram): quando alguém comenta uma palavra num post, a DIANA responde o
// comentário e manda uma mensagem no direct; quando alguém manda direct com uma palavra, responde sozinha.
// Roda no relógio (a cada ~2 min) lendo os comentários e as conversas pela API oficial. Toda regra nasce DESLIGADA.
const { g, conta } = require("./_insta");

const lerJ = (s, d) => { try { return JSON.parse(s); } catch (_) { return d; } };
const regras = async db => Object.values((await db.hgetall("ig:regras").catch(() => ({}))) || {}).map(v => lerJ(v, null)).filter(Boolean).sort((a, b) => (a.criado || 0) - (b.criado || 0));
const novoId = () => "ia" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9@#]+/g, " ").trim();
const casa = (r, texto) => { const t = norm(texto); if (!r.palavras || !r.palavras.length) return !!t; return r.palavras.some(p => { const w = norm(p); return w && (" " + t + " ").includes(w.length <= 3 ? " " + w + " " : w); }); };
const preenche = (t, u) => String(t || "").replace(/\{usuario\}/gi, u ? "@" + u : "").replace(/\{nome\}/gi, u || "").trim();
const sorteia = L => L[Math.floor(Math.random() * L.length)];

async function salva(db, b) {
  const ant = b.id ? lerJ((await db.hget("ig:regras", String(b.id))) || "null", null) : null;
  const gat = b.gatilho === "direct" ? "direct" : "comentario";
  const linhas = x => (Array.isArray(x) ? x : String(x || "").split(/\n+/)).map(s => String(s).trim()).filter(Boolean);
  const r = { ...(ant || {}), id: (ant && ant.id) || novoId(), nome: String(b.nome || "").slice(0, 80) || (gat === "direct" ? "Resposta no direct" : "Comentário → direct"), gatilho: gat,
    alvo: gat === "comentario" && /^\d+$/.test(String(b.alvo || "")) ? String(b.alvo) : "todos", alvoThumb: String(b.alvoThumb || "").slice(0, 600),
    palavras: String(Array.isArray(b.palavras) ? b.palavras.join(",") : b.palavras || "").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 20),
    respPublica: gat === "comentario" ? linhas(b.respPublica).slice(0, 8).map(s => s.slice(0, 300)) : [], dm: String(b.dm || "").slice(0, 1000),
    ativo: ant ? !!ant.ativo : false, criado: (ant && ant.criado) || Date.now(), cont: (ant && ant.cont) || { n: 0 } };
  if (!r.dm && !r.respPublica.length) throw new Error("Escreva a resposta (no post ou no direct)");
  await db.hset("ig:regras", r.id, JSON.stringify(r)); return r;
}
async function liga(db, id, on) {
  const r = lerJ((await db.hget("ig:regras", String(id))) || "null", null); if (!r) throw new Error("Automação não encontrada");
  r.ativo = !!on; if (on) r.ativadoEm = Date.now(); await db.hset("ig:regras", r.id, JSON.stringify(r)); return r;
}
async function apaga(db, id) { const r = lerJ((await db.hget("ig:regras", String(id))) || "null", null); await db.hdel("ig:regras", String(id)); return { ok: true, regra: r }; }
async function volta(db, r) { if (!r || !r.id) throw new Error("Nada para desfazer"); r.ativo = false; await db.hset("ig:regras", r.id, JSON.stringify(r)); return r; }

async function log(db, item) {
  const L = lerJ((await db.hget("ig:autolog", "v").catch(() => null)) || "[]", []); L.unshift({ em: Date.now(), ...item });
  await db.hset("ig:autolog", "v", JSON.stringify(L.slice(0, 300))).catch(() => {});
}

// chave da Página (o direct sai pela Página ligada ao Instagram)
async function chavePagina(c) {
  const A = await g("me/accounts", { fields: "id,access_token,instagram_business_account{id}", limit: "50" });
  const p = (A.data || []).find(x => x.instagram_business_account && x.instagram_business_account.id === c.igId);
  if (!p || !p.access_token) throw new Error("Não achei a chave da Página do Facebook ligada ao Instagram");
  return { id: p.id, tok: p.access_token };
}
const comPg = (pg, path, params, metodo) => g(path, { ...params, access_token: pg.tok }, metodo);

// comentários recentes dos posts (os 8 últimos, ou o post escolhido)
async function comentarios(c, alvos) {
  let ids = alvos.filter(a => a !== "todos");
  if (alvos.includes("todos")) { const m = await g(c.igId + "/media", { fields: "id,timestamp,permalink,thumbnail_url,media_url,caption", limit: "8" }); ids = [...new Set(ids.concat((m.data || []).map(x => x.id)))]; }
  const out = [];
  await Promise.all(ids.slice(0, 12).map(async id => { try { const j = await g(id + "/comments", { fields: "id,text,username,timestamp,from{id,username}", limit: "50" }); for (const x of j.data || []) out.push({ ...x, media: id }); } catch (_) {} }));
  return out.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}
// conversas do direct (última mensagem de cada uma)
async function directs(pg) {
  const j = await comPg(pg, pg.id + "/conversations", { platform: "instagram", fields: "id,updated_time,messages.limit(1){id,message,from,created_time}", limit: "25" });
  return (j.data || []).map(cv => ((cv.messages || {}).data || [])[0]).filter(Boolean);
}

async function tick(db, o = {}) {
  const R = (await regras(db)).filter(r => r.ativo); if (!R.length) return { regras: 0 };
  if (!(await db.hsetnx("ig:autotrava", String(Math.floor(Date.now() / 90000)), "1"))) return { ocupado: true };
  let c = await conta(db); if (!c.paginaId) c = await conta(db, true); if (!c.ok || !c.igId) return { erro: "Instagram não conectado" };
  const feitos = []; let pg = null; const pagina = async () => pg || (pg = await chavePagina(c));
  const RC = R.filter(r => r.gatilho === "comentario"), RD = R.filter(r => r.gatilho === "direct");
  if (RC.length) {
    const L = await comentarios(c, [...new Set(RC.map(r => r.alvo || "todos"))]);
    for (const cm of L) {
      if (feitos.length >= 15) break;
      const user = cm.username || (cm.from && cm.from.username) || "";
      if (!user || user === c.usuario) continue;
      const r = RC.find(r => (r.alvo === "todos" || r.alvo === cm.media) && Date.parse(cm.timestamp) > (r.ativadoEm || Infinity) && casa(r, cm.text)); if (!r) continue;
      if (!(await db.hsetnx("ig:visto", "c" + cm.id, String(Date.now())))) continue;
      const item = { tipo: "comentario", regra: r.id, regraNome: r.nome, usuario: user, texto: String(cm.text || "").slice(0, 200), media: cm.media, ok: true, feito: [] };
      try {
        if (r.respPublica.length) { await g(cm.id + "/replies", { message: preenche(sorteia(r.respPublica), user) }, "POST"); item.feito.push("respondeu no post"); }
        if (r.dm) { const p = await pagina(); await comPg(p, p.id + "/messages", { recipient: JSON.stringify({ comment_id: cm.id }), message: JSON.stringify({ text: preenche(r.dm, user) }) }, "POST"); item.feito.push("mandou no direct"); }
      } catch (e) { item.ok = !!item.feito.length; item.erro = String(e.message || e).slice(0, 200); }
      await log(db, item); feitos.push(item);
      r.cont = { n: ((r.cont || {}).n || 0) + (item.ok ? 1 : 0), ult: Date.now() }; await db.hset("ig:regras", r.id, JSON.stringify(r)).catch(() => {});
    }
  }
  if (RD.length) {
    try {
      const p = await pagina(), M = await directs(p);
      for (const m of M) {
        if (feitos.length >= 25) break;
        const de = m.from || {}; if (!de.id || de.id === c.igId || de.username === c.usuario) continue;
        const r = RD.find(r => Date.parse(m.created_time) > (r.ativadoEm || Infinity) && casa(r, m.message)); if (!r) continue;
        if (!(await db.hsetnx("ig:visto", "d" + m.id, String(Date.now())))) continue;
        const cd = "d" + r.id + ":" + de.id, ult = +(await db.hget("ig:dmcd", cd).catch(() => 0)) || 0;
        if (Date.now() - ult < 6 * 36e5) continue; // não responde a mesma pessoa de novo por 6 h
        const item = { tipo: "direct", regra: r.id, regraNome: r.nome, usuario: de.username || "", texto: String(m.message || "").slice(0, 200), ok: true, feito: [] };
        try { await comPg(p, p.id + "/messages", { recipient: JSON.stringify({ id: de.id }), messaging_type: "RESPONSE", message: JSON.stringify({ text: preenche(r.dm, de.username) }) }, "POST"); item.feito.push("respondeu no direct"); await db.hset("ig:dmcd", cd, String(Date.now())); }
        catch (e) { item.ok = false; item.erro = String(e.message || e).slice(0, 200); }
        await log(db, item); feitos.push(item);
        r.cont = { n: ((r.cont || {}).n || 0) + (item.ok ? 1 : 0), ult: Date.now() }; await db.hset("ig:regras", r.id, JSON.stringify(r)).catch(() => {});
      }
    } catch (e) { await log(db, { tipo: "direct", ok: false, erro: "Não li o direct: " + String(e.message || e).slice(0, 200) }); }
  }
  return { regras: R.length, feitos: feitos.length };
}

// 🧪 Testar: mostra quem dos últimos comentários/directs a regra pegaria (não manda nada)
async function testa(db, b) {
  const r = { palavras: String(Array.isArray(b.palavras) ? b.palavras.join(",") : b.palavras || "").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean), alvo: b.alvo || "todos", gatilho: b.gatilho === "direct" ? "direct" : "comentario" };
  let c = await conta(db); if (!c.paginaId) c = await conta(db, true); if (!c.igId) throw new Error("Instagram não conectado");
  let L = [];
  if (r.gatilho === "comentario") L = (await comentarios(c, [/^\d+$/.test(String(r.alvo)) ? String(r.alvo) : "todos"])).map(x => ({ usuario: x.username, texto: x.text, em: x.timestamp }));
  else L = (await directs(await chavePagina(c))).filter(m => (m.from || {}).id !== c.igId).map(m => ({ usuario: (m.from || {}).username, texto: m.message, em: m.created_time }));
  L = L.filter(x => x.usuario !== c.usuario).reverse().slice(0, 40);
  return { lidos: L.length, pegaria: L.filter(x => casa(r, x.texto)).slice(0, 15), exemplo: preenche(String(b.dm || "").slice(0, 300), "cliente") };
}

async function painel(db) {
  const [R, L] = await Promise.all([regras(db), db.hget("ig:autolog", "v").catch(() => null)]);
  return { regras: R, log: lerJ(L || "[]", []).slice(0, 40) };
}
async function midias(db) {
  const c = await conta(db); if (!c.igId) throw new Error("Instagram não conectado");
  const m = await g(c.igId + "/media", { fields: "id,timestamp,thumbnail_url,media_url,caption,media_product_type,comments_count", limit: "18" });
  return { midias: (m.data || []).map(x => ({ id: x.id, ts: x.timestamp, thumb: x.thumbnail_url || x.media_url || "", legenda: String(x.caption || "").slice(0, 80), reels: x.media_product_type === "REELS", comentarios: x.comments_count || 0 })) };
}

module.exports = { tick, salva, liga, apaga, volta, testa, painel, midias };

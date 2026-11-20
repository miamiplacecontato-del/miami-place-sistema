"use strict";
// INSTAGRAM · Agenda de posts da DIANA — publica sozinha na hora marcada pela API oficial (Instagram Graph API, conta Profissional
// ligada à Página do Facebook). Foto, carrossel, Reels e Story. Guarda tudo no Redis (ig:posts) e roda no "tick" (relógio do banco a cada 2 min).
const { store } = require("./_lib");
const VER = () => process.env.META_API_VERSION || "v23.0";
const tok = () => String(process.env.IG_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || "").trim();

async function g(path, params = {}, metodo = "GET") {
  if (!tok()) throw new Error("Falta a chave da Meta no servidor (META_ACCESS_TOKEN).");
  const q = new URLSearchParams({ access_token: tok(), ...params }), url = `${process.env.META_GRAPH_BASE || "https://graph.facebook.com"}/${VER()}/${path}`;
  const r = metodo === "GET" ? await fetch(url + "?" + q, { signal: AbortSignal.timeout(30000) }) : await fetch(url, { method: "POST", body: q, signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (j.error) { const e = new Error(j.error.error_user_msg || j.error.message || "erro da Meta"); e.code = j.error.code; e.sub = j.error.error_subcode; throw e; }
  return j;
}

// conta do Instagram ligada à página (guarda 6 h) + permissões da chave
async function conta(db, fresca) {
  const raw = db && !fresca ? await db.hget("ig:conta", "v").catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
  if (c && Date.now() - c.em < 6 * 36e5) return c;
  const out = { em: Date.now(), ok: false, problemas: [] };
  try { const p = await g("me/permissions"); out.permissoes = (p.data || []).filter(x => x.status === "granted").map(x => x.permission); } catch (e) { out.permissoes = []; out.problemas.push("Não consegui ler as permissões: " + e.message); }
  for (const pm of ["instagram_basic", "instagram_content_publish", "pages_show_list"]) if (out.permissoes.length && !out.permissoes.includes(pm)) out.problemas.push("A chave da Meta não tem a permissão " + pm);
  try {
    const A = await g("me/accounts", { fields: "name,id,instagram_business_account{id,username,profile_picture_url,followers_count,media_count}", limit: "50" });
    const pg = (A.data || []).find(x => x.instagram_business_account && /miami/i.test(x.name || "")) || (A.data || []).find(x => x.instagram_business_account);
    if (pg) { const ig = pg.instagram_business_account; Object.assign(out, { ok: true, pagina: pg.name, paginaId: pg.id, igId: ig.id, usuario: ig.username, foto: ig.profile_picture_url || "", seguidores: ig.followers_count || 0, posts: ig.media_count || 0 }); }
    else out.problemas.push((A.data || []).length ? "Nenhuma página tem Instagram Profissional ligado." : "A chave não enxerga nenhuma página do Facebook.");
  } catch (e) { out.problemas.push("Não consegui achar o Instagram da página: " + e.message); }
  if (out.ok && out.problemas.some(p => /content_publish/.test(p))) out.ok = false;
  if (db) await db.hset("ig:conta", "v", JSON.stringify(out)).catch(() => {});
  return out;
}

const lista = async db => Object.values((await db.hgetall("ig:posts").catch(() => ({}))) || {}).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).filter(Boolean).sort((a, b) => String(a.quando || "9").localeCompare(String(b.quando || "9")));
const grava = (db, p) => db.hset("ig:posts", p.id, JSON.stringify({ ...p, atualizado: Date.now() }));
const novoId = () => "ig" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const ehVideo = u => /\.(mp4|mov|m4v)(\?|$)/i.test(String(u || "")) || /video/i.test(String(u || ""));

async function salva(db, b) {
  const ant = b.id ? JSON.parse((await db.hget("ig:posts", String(b.id))) || "null") : null;
  if (ant && /^(publicado|publicando|processando)$/.test(ant.status)) throw new Error("Esse post já foi (ou está sendo) publicado.");
  const tipo = ["foto", "carrossel", "reels", "story"].includes(b.tipo) ? b.tipo : "foto", midias = (Array.isArray(b.midias) ? b.midias : []).map(String).filter(u => /^https:\/\//.test(u)).slice(0, 10);
  const legenda = String(b.legenda || "").slice(0, 2200), quando = b.quando ? new Date(b.quando).toISOString() : null;
  const pronto = midias.length && (tipo !== "carrossel" || midias.length >= 2) && quando;
  const p = { ...(ant || {}), id: (ant && ant.id) || novoId(), campanha: String(b.campanha || (ant && ant.campanha) || "").slice(0, 80), titulo: String(b.titulo || "").slice(0, 120), tipo, midias, legenda, quando,
    status: b.rascunho || !pronto ? "rascunho" : "agendado", erro: "", criado: (ant && ant.criado) || Date.now() };
  delete p.container; delete p.filhos; await grava(db, p); return p;
}

// cria o "contêiner" de mídia no Instagram (fotos ficam prontas na hora; vídeos processam alguns minutos)
async function cria(c, p) {
  const ig = c.igId, cap = p.legenda || "";
  if (p.tipo === "story") { const u = p.midias[0]; return { container: (await g(ig + "/media", ehVideo(u) ? { media_type: "STORIES", video_url: u } : { media_type: "STORIES", image_url: u }, "POST")).id }; }
  if (p.tipo === "reels") return { container: (await g(ig + "/media", { media_type: "REELS", video_url: p.midias[0], caption: cap, share_to_feed: "true" }, "POST")).id };
  if (p.tipo === "carrossel") {
    const filhos = []; for (const u of p.midias.slice(0, 10)) filhos.push((await g(ig + "/media", ehVideo(u) ? { media_type: "VIDEO", video_url: u, is_carousel_item: "true" } : { image_url: u, is_carousel_item: "true" }, "POST")).id);
    return { filhos, container: null };
  }
  return { container: (await g(ig + "/media", { image_url: p.midias[0], caption: cap }, "POST")).id };
}
const statusDe = async id => ((await g(id, { fields: "status_code,status" })).status_code || "IN_PROGRESS");

// um passo da publicação (o tick chama de novo enquanto o vídeo processa)
async function anda(db, c, p) {
  try {
    if (p.status === "agendado") { const r = await cria(c, p); Object.assign(p, r, { status: "processando", tentativas: (p.tentativas || 0) + 1, iniciado: Date.now() }); await grava(db, p); }
    if (p.status !== "processando") return p;
    if (p.tipo === "carrossel" && !p.container) {
      for (const f of p.filhos || []) { const s = await statusDe(f); if (s === "ERROR") throw new Error("O Instagram não aceitou uma das mídias do carrossel."); if (s !== "FINISHED") return p; }
      p.container = (await g(c.igId + "/media", { media_type: "CAROUSEL", children: (p.filhos || []).join(","), caption: p.legenda || "" }, "POST")).id; await grava(db, p);
    }
    const s = await statusDe(p.container);
    if (s === "ERROR" || s === "EXPIRED") throw new Error(s === "EXPIRED" ? "O Instagram expirou a mídia (demorou demais)." : "O Instagram não aceitou a mídia (formato, tamanho ou proporção).");
    if (s !== "FINISHED") { if (Date.now() - (p.iniciado || Date.now()) > 30 * 60000) throw new Error("O vídeo passou de 30 min processando no Instagram."); return p; }
    const pub = await g(c.igId + "/media_publish", { creation_id: p.container }, "POST");
    let link = ""; try { link = (await g(pub.id, { fields: "permalink" })).permalink || ""; } catch (_) {}
    Object.assign(p, { status: "publicado", igMediaId: pub.id, permalink: link, publicadoEm: Date.now(), erro: "" }); await grava(db, p);
    return p;
  } catch (e) {
    Object.assign(p, { status: "erro", erro: String(e.message || e).slice(0, 300) }); await grava(db, p);
    try { await require("./push").alerta(db, "⚠️ Instagram: post não publicado", (p.titulo || p.tipo) + " — " + p.erro).catch(() => {}); } catch (_) {}
    return p;
  }
}

// relógio: publica o que venceu (e continua os vídeos em processamento)
async function tick(db) {
  try { await fotoSeguidores(db); } catch (_) {}
  const L = (await lista(db)).filter(p => (p.status === "agendado" && p.quando && Date.parse(p.quando) <= Date.now()) || p.status === "processando");
  if (!L.length) return { feitos: 0 };
  if (!(await db.hsetnx("ig:trava", String(Math.floor(Date.now() / 60000)), "1"))) return { ocupado: true };
  const c = await conta(db); if (!c.ok) return { erro: c.problemas.join(" · ") };
  const out = []; for (const p of L.slice(0, 6)) { const r = await anda(db, c, p); out.push({ id: r.id, status: r.status }); }
  return { feitos: out.length, itens: out };
}
async function publicaAgora(db, id) { const p = JSON.parse((await db.hget("ig:posts", String(id))) || "null"); if (!p) throw new Error("Post não encontrado"); if (!p.midias || !p.midias.length) throw new Error("Coloque a foto ou o vídeo antes."); p.quando = new Date().toISOString(); if (p.status === "rascunho" || p.status === "erro") p.status = "agendado"; await grava(db, p); const c = await conta(db); if (!c.ok) throw new Error(c.problemas.join(" · ") || "Instagram não conectado"); return anda(db, c, p); }
async function apaga(db, id) { const p = JSON.parse((await db.hget("ig:posts", String(id))) || "null"); if (p && /^(publicando|processando)$/.test(p.status)) throw new Error("Está publicando agora; espere terminar."); await db.hdel("ig:posts", String(id)); return { ok: true, post: p }; }

// lançamento: cria a sequência de rascunhos (um por dia) com o tema de cada etapa
const ETAPAS = [["Teaser", "Algo grande está chegando na Miami Place… 👀"], ["Contagem regressiva", "Faltam poucos dias! Ative as notificações 🔔"], ["Bastidores", "Olha o que está chegando na loja 📦"], ["Prova social", "Quem já comprou na Miami Place recomenda ⭐"], ["Abertura", "ESTÁ ABERTO! Corre que é por tempo limitado 🚀"], ["Últimas horas", "Últimas horas! Depois disso, só no próximo 😱"]];
async function lancamento(db, b) {
  const nome = String(b.nome || "Lançamento").slice(0, 80), ini = String(b.inicio || "").slice(0, 10), hora = /^\d\d:\d\d$/.test(b.hora || "") ? b.hora : "19:00", n = Math.max(2, Math.min(15, +b.dias || 6));
  if (!/^\d{4}-\d\d-\d\d$/.test(ini)) throw new Error("Escolha a data de início");
  const out = []; for (let i = 0; i < n; i++) { const et = ETAPAS[Math.min(ETAPAS.length - 1, Math.round(i * (ETAPAS.length - 1) / Math.max(1, n - 1)))];
    const d = new Date(Date.parse(ini + "T" + hora + ":00-03:00") + i * 864e5).toISOString();
    out.push(await salva(db, { campanha: nome, titulo: `Dia ${i + 1} · ${et[0]}`, tipo: "foto", midias: [], legenda: et[1], quando: d, rascunho: true })); }
  return { criados: out.length };
}

// legenda com IA (Gemini, se tiver a chave)
async function legendaIA(b) {
  if (!process.env.GEMINI_API_KEY) throw new Error("Sem chave da IA para legenda");
  const pedido = `Escreva uma legenda de Instagram para a Miami Place (loja de iPhone lacrado e seminovo no Shopping Serramar, Caraguatatuba-SP; vende à vista, PIX, parcelado e aceita o usado na troca).
Campanha: ${b.campanha || "-"} · Post: ${b.titulo || "-"} · Formato: ${b.tipo || "foto"}
O que o post mostra / objetivo: ${b.ideia || b.legenda || "-"}
Regras: português do Brasil, tom próximo e animado, gancho forte na 1ª linha, até 900 caracteres, chamada para ação clara (chamar no WhatsApp / vir à loja), 3 a 8 hashtags locais e do produto no fim. Responda só com a legenda.`;
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", { method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: pedido }] }] }), signal: AbortSignal.timeout(40000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || "IA ocupada");
  return { legenda: (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || "").join("").trim().slice(0, 2200) };
}

// guarda o número de seguidores 1x por dia (ig:seg  AAAA-MM-DD → n): é o histórico do crescimento
async function fotoSeguidores(db, c) {
  const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  if (!c && await db.hget("ig:seg", hoje).catch(() => null)) return;
  c = c || await conta(db); if (c && c.ok && c.seguidores) await db.hset("ig:seg", hoje, String(c.seguidores));
}

module.exports = { g, fotoSeguidores, conta, lista, salva, tick, publicaAgora, apaga, lancamento, legendaIA };

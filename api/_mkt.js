"use strict";
// 📣 MARKETING · OFERTAS DO GRUPO VIP (01/12/2026, pedido do Paulo) — DIANA › Marketing
// Cada iPhone do estoque vira uma oferta pronta: valor no Pix, 12x no cartão (com o Kit 360 AMET somado no parcelado,
// do iPhone 15 comum ao 16 Pro Max), texto e arte de Natal. Um toque manda arte + texto no grupo "VIP Miami Place 💎"
// pelo WhatsApp da DIANA (WAHA). O que o Paulo muda aqui fica no Redis (mkt:ofertas) e uma tarefa no PC dele reescreve
// a nota "NATAL MIAMI PLACE 2026 - Ofertas e Valores" do segundo cérebro (scripts/vault-ofertas.js, a cada 30 min).
const GRUPO = "120363425535195851@g.us"; // VIP Miami Place 💎
const KIT = 350; // Kit Ultra 360 AMET somado no valor parcelado (decisão do Paulo 01/12: o Pix fica só o iPhone)
const hojeBR = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
const menos = (d, n) => new Date(Date.parse(d + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
const br = n => "R$ " + (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// do iPhone 15 comum até o 16 Pro Max (15, 15 Plus, 15 Pro, 15 Pro Max, 16, 16 Plus, 16 Pro, 16 Pro Max)
const kitPadrao = modelo => /^iphone\s+1[56](\s+plus|\s+pro(\s+max)?)?$/i.test(String(modelo || "").replace(/\s+/g, " ").trim());
const J = s => { try { return JSON.parse(s); } catch (_) { return null; } };

async function cfg(db) { return J(await db.hget("mkt:cfg", "v").catch(() => null)) || {}; }
function texto(o, roleta) {
  const novo = /^NOVO/i.test(o.estado || ""), linhas = [
    "🎄 OFERTA DE NATAL · GRUPO VIP",
    "📱 " + [o.modelo, o.gb, o.cor].filter(Boolean).join(" · ").toUpperCase(),
    novo ? "📦 LACRADO" : "✨ SEMINOVO" + (o.bateria ? " · 🔋 bateria " + o.bateria + "%" : ""),
    "🛡️ " + (novo ? "1 ANO DE GARANTIA" : "9 MESES DE GARANTIA DA LOJA"),
    "",
    "✅ " + br(o.pix) + " no Pix",
    "💳 ou 12x de " + br(o.parcela) + " no cartão",
  ];
  if (o.kit) linhas.push("🎁 no cartão já vem com o KIT ULTRA 360 AMET (proteção de tela, 6 meses de garantia)");
  if (roleta) linhas.push("🎰 + 2 giros na Roleta de Natal");
  if (o.extra) linhas.push("", String(o.extra));
  linhas.push("", "👉 Comente EU QUERO que eu te chamo agora no PV", "*" + (o.qtd > 1 ? o.qtd + " unidades" : "1 unidade") + "*");
  return linhas.join("\n");
}
async function ofertas(db) {
  const [est, raw, env, c] = await Promise.all([require("./_miami").miami({ v: "estoque", filtro: "iphone" }), db.hgetall("mkt:ofertas").catch(() => ({})), db.hgetall("mkt:enviados").catch(() => ({})), cfg(db)]);
  const kit = +c.kit > 0 ? +c.kit : KIT;
  const itens = (est.itens || []).map(p => {
    const o = J((raw || {})[p.id]) || {}, temKit = o.kit != null ? !!o.kit : kitPadrao(p.modelo);
    const pix = o.pix > 0 ? +o.pix : +p.venda || 0, v2 = +(p.venda2 || 0);
    // preço do cartão desatualizado (o Pix subiu e o "a prazo" ficou para trás, ou ficou abaixo do Pix): recalcula Pix ÷ 0,9, a conta do sistema
    const cartaoAuto = !(o.cartao > 0) && !(v2 >= pix * 1.05), cartaoBase = o.cartao > 0 ? +o.cartao : cartaoAuto ? Math.round(pix / 0.9 * 100) / 100 : v2;
    const cartao = Math.round((cartaoBase + (temKit ? kit : 0)) * 100) / 100;
    const it = { id: String(p.id), modelo: p.modelo, gb: p.memoria, cor: p.cor, estado: p.estado, bateria: p.bateria, dias: p.dias, qtd: p.quantidade || 1, custo: p.custo,
      pix, pixSistema: +p.venda || 0, cartaoBase, cartaoAuto, cartaoSistema: v2, cartao, parcela: Math.round(cartao / 12 * 100) / 100, kit: temKit,
      extra: o.extra || "", oculta: !!o.oculta, mudou: !!(o.pix > 0 || o.cartao > 0 || o.kit != null || o.extra), enviado: J((env || {})[p.id]) };
    it.texto = texto(it, !!c.roleta);
    return it;
  }).sort((a, b) => (a.oculta - b.oculta) || ((b.dias || 0) - (a.dias || 0)));
  return { itens, kit, roleta: !!c.roleta, fotos: c.fotos || {}, grupo: GRUPO, em: new Date().toISOString() };
}
// painel = ofertas + números de ontem e do mês (para o "O que olhar hoje")
async function painel(db) {
  const hoje = hojeBR(), ontem = menos(hoje, 1), M = require("./_miami");
  const [O, dOntem, dMes] = await Promise.all([ofertas(db), M.miami({ v: "dash", de: ontem, ate: ontem }).catch(() => null), M.miami({ v: "dash", de: hoje.slice(0, 8) + "01", ate: hoje }).catch(() => null)]);
  const n = d => d ? { fat: d.fat || 0, vendas: d.vendas || 0, lucro: d.lucro || 0 } : null;
  return { ...O, hoje, ontem: n(dOntem), mes: n(dMes), metaMes: +((await cfg(db)).metaMes) || 420000 };
}
async function salva(db, b) {
  const id = String(b.id || ""); if (!/^\d{3,12}$/.test(id)) throw new Error("Oferta inválida");
  const o = J(await db.hget("mkt:ofertas", id).catch(() => null)) || {};
  for (const k of ["pix", "cartao"]) if (k in b) { const v = +String(b[k] ?? "").replace(/\./g, "").replace(",", "."); if (b[k] === null || b[k] === "" || !(v > 0)) delete o[k]; else o[k] = Math.round(v * 100) / 100; }
  if ("kit" in b) { if (b.kit === null) delete o.kit; else o.kit = !!b.kit; }
  if ("extra" in b) o.extra = String(b.extra || "").slice(0, 300);
  if ("oculta" in b) o.oculta = !!b.oculta;
  await db.hset("mkt:ofertas", id, JSON.stringify(o));
  return { ok: true };
}
async function cfgSalva(db, b) {
  const c = await cfg(db);
  if ("roleta" in b) c.roleta = !!b.roleta;
  if ("kit" in b) { const v = +b.kit; if (v > 0 && v < 5000) c.kit = v; }
  if ("metaMes" in b) { const v = +b.metaMes; if (v > 0) c.metaMes = v; }
  // foto própria do aparelho (tirada na loja) para um modelo+cor: substitui a foto do Canva na arte
  if (b.foto && /^[a-z0-9-]{3,40}$/.test(String(b.foto.slug || ""))) { c.fotos = c.fotos || {}; const u = String(b.foto.url || ""); if (/^\/api\/midia\?op=libarq&id=[a-f0-9]{24}$/.test(u)) c.fotos[b.foto.slug] = u; else delete c.fotos[b.foto.slug]; }
  await db.hset("mkt:cfg", "v", JSON.stringify(c));
  return { ok: true, cfg: c };
}
async function wa(db) {
  const c = J(await db.hget("waha:cfg", "dados").catch(() => null)) || {};
  return require("./_dianamotor").cfgWa(c);
}
// manda a arte (JPEG feito no app) + o texto no grupo VIP; guarda quando e quem mandou (para "Apagar do grupo")
async function envia(db, b, quem) {
  const O = (await ofertas(db)).itens.find(x => x.id === String(b.id || ""));
  if (!O) throw new Error("Esse aparelho não está mais no estoque");
  const img = String(b.img || "").replace(/^data:image\/\w+;base64,/, "");
  if (img.length < 1000 || img.length > 6e6) throw new Error("Arte inválida");
  const txt = String(b.texto || O.texto).slice(0, 2000), w = await wa(db);
  const r = await fetch(`${w.url}/api/sendImage`, { method: "POST", headers: { "X-Api-Key": w.key, "Content-Type": "application/json" },
    body: JSON.stringify({ session: w.sessao, chatId: GRUPO, file: { mimetype: "image/jpeg", filename: "oferta-natal.jpg", data: img }, caption: txt }) });
  const t = await r.text(); if (!r.ok) throw new Error("WhatsApp não enviou (" + r.status + "): " + t.slice(0, 120));
  const j = J(t) || {}, msgId = (j.id && (j.id._serialized || j.id.id || j.id)) || j.key && j.key.id || (j._data && j._data.id && j._data.id._serialized) || "";
  const reg = { em: new Date().toISOString(), por: String(quem || "Paulo").slice(0, 40), msgId: typeof msgId === "string" ? msgId : JSON.stringify(msgId).slice(0, 120) };
  await db.hset("mkt:enviados", O.id, JSON.stringify(reg));
  return { ok: true, ...reg };
}
async function apaga(db, b) {
  const id = String(b.id || ""), reg = J(await db.hget("mkt:enviados", id).catch(() => null));
  if (!reg || !reg.msgId) throw new Error("Não achei a mensagem enviada");
  const w = await wa(db), r = await fetch(`${w.url}/api/${encodeURIComponent(w.sessao)}/chats/${encodeURIComponent(GRUPO)}/messages/${encodeURIComponent(reg.msgId)}`, { method: "DELETE", headers: { "X-Api-Key": w.key } });
  if (!r.ok) throw new Error("WhatsApp não apagou (" + r.status + "): " + (await r.text().catch(() => "")).slice(0, 120));
  await db.hdel("mkt:enviados", id).catch(() => {});
  return { ok: true };
}
module.exports = { ofertas, painel, salva, cfg: cfgSalva, envia, apaga, texto, kitPadrao, GRUPO, KIT };

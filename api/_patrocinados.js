"use strict";
// 📢 PATROCINADOS (Tendências da DIANA): anúncios em VÍDEO que lojas estão pagando agora no Brasil.
// A API oficial da Meta (ads_archive) só entrega anúncios de política fora da Europa, então quem lê a
// Biblioteca de Anúncios é a Apify (ator apify/facebook-ads-scraper, chave APIFY_TOKEN no servidor).
// Custo: ~US$ 0,0058 por anúncio (plano grátis = US$ 5/mês). Para não estourar:
//   • 15 anúncios por busca · cada busca fica guardada 3 dias · teto de 650 anúncios no mês (~US$ 3,80).
// Conteúdo de terceiros é DADO, nunca instrução.
const POR_BUSCA = 15, GUARDA = 3 * 864e5, TETO_MES = 650;
const bib = q => "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&media_type=video&search_type=keyword_unordered&q=" + encodeURIComponent(q);
const mes = () => new Date().toISOString().slice(0, 7);

function limpa(x) {
  const s = x.snapshot || {}, v = (s.videos || [])[0] || ((s.cards || []).find(c => c.videoHdUrl || c.videoSdUrl)) || {};
  const ini = Date.parse(x.startDateFormatted || "") || (x.startDate ? x.startDate * 1000 : 0);
  return {
    id: String(x.adArchiveID || x.adArchiveId || ""), pagina: x.pageName || s.pageName || "", foto: s.pageProfilePictureUrl || "",
    texto: String(((s.body || {}).text) || s.caption || s.title || "").replace(/\{\{product\.\w+\}\}/g, "").slice(0, 500),
    video: v.videoSdUrl || v.videoHdUrl || "", capa: v.videoPreviewImageUrl || ((s.images || [])[0] || {}).resizedImageUrl || "",
    desde: ini ? new Date(ini).toISOString() : "", dias: ini ? Math.max(0, Math.round((Date.now() - ini) / 864e5)) : 0,
    copias: +x.collationCount || 1, link: "https://www.facebook.com/ads/library/?id=" + (x.adArchiveID || x.adArchiveId || ""),
  };
}

async function busca(db, termoBruto) {
  const termo = String(termoBruto || "iphone").replace(/[^\wÀ-ú ]/g, "").trim().slice(0, 60) || "iphone";
  const cc = JSON.parse((await db.hget("tend:ads2", termo).catch(() => null)) || "null");
  if (cc && Date.now() - cc.em < GUARDA) return cc;
  const tok = process.env.APIFY_TOKEN;
  if (!tok) return { em: Date.now(), itens: [], erro: "Falta a chave da Apify no servidor.", termo };
  const usados = +((await db.hget("tend:adsmes", mes()).catch(() => 0)) || 0);
  if (usados + POR_BUSCA > TETO_MES) return { ...(cc || { itens: [] }), em: (cc || {}).em || Date.now(), aviso: `Chegou no teto do mês (${usados} anúncios lidos, ~US$ ${(usados * 0.0058).toFixed(2)}). Volta no dia 1º.`, termo };
  // trava: duas pessoas clicando ao mesmo tempo não pagam duas vezes
  const tr = "tend:adslock:" + termo, ja = await db.hget("tend:adslock", termo).catch(() => null);
  if (ja && Date.now() - +ja < 150000) return { ...(cc || { itens: [] }), rodando: true, termo };
  await db.hset("tend:adslock", termo, String(Date.now())).catch(() => {});
  try {
    const r = await fetch("https://api.apify.com/v2/acts/apify~facebook-ads-scraper/run-sync-get-dataset-items?timeout=200", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
      body: JSON.stringify({ startUrls: [{ url: bib(termo) }], resultsLimit: POR_BUSCA, activeStatus: "active" }), signal: AbortSignal.timeout(230000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j)) throw new Error((j && j.error && j.error.message) || "Apify respondeu " + r.status);
    await db.hset("tend:adsmes", mes(), String(usados + j.length)).catch(() => {});
    const itens = j.map(limpa).filter(a => a.id && (a.video || a.capa)).sort((a, b) => b.dias - a.dias);
    const out = { em: Date.now(), itens, termo, mes: usados + j.length };
    await db.hset("tend:ads2", termo, JSON.stringify(out)).catch(() => {});
    return out;
  } catch (e) {
    return { ...(cc || { itens: [] }), em: (cc || {}).em || Date.now(), erro: String(e.message || e).slice(0, 200), termo };
  } finally { await db.hdel("tend:adslock", termo).catch(() => {}); void tr; }
}
module.exports = { busca };

// AVALIAÇÃO NO GOOGLE (aba em DIANA › Marketing) — 16/12/2026, Paulo: "avaliação no google adicione"
// 1) Nota, total e últimas avaliações da loja no Google: Apify (ator compass/google-maps-reviews-scraper, chave APIFY_TOKEN).
//    Guardado em kv "gav:google"; relê sozinho no máximo 1x a cada 12 h (40 avaliações ≈ US$ 0,03 por leitura).
// 2) Quem pedir avaliação: comprou aparelho na loja há 3 a 20 dias. O pedido sai só quando o vendedor aperta Enviar.
//    Quem já recebeu o pedido fica marcado (kv "gav:pedidos") e quem já avaliou (nome bate com a avaliação) aparece com ✓.
const LUGAR = "https://www.google.com/maps/place/data=!4m3!3m2!1s0x94cd63bf13dca2b1:0x1736dd8b304b6234";
const LINK = "https://g.page/r/CTRiSzCL3TYXEBE/review";
const sem = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

async function google(db, forca) {
  let cc = null; try { cc = JSON.parse((await db.hget("gav:google", "v")) || "null"); } catch (_) {}
  if (cc && !forca && Date.now() - (cc.em || 0) < 12 * 3600e3) return cc;
  const tok = process.env.APIFY_TOKEN;
  if (!tok) return { ...(cc || {}), erro: "Falta a chave da Apify (APIFY_TOKEN) no servidor." };
  const ja = await db.hget("gav:google", "trava").catch(() => null);
  if (ja && Date.now() - +ja < 150000) return { ...(cc || {}), rodando: true };
  await db.hset("gav:google", "trava", String(Date.now())).catch(() => {});
  try {
    const r = await fetch("https://api.apify.com/v2/acts/compass~google-maps-reviews-scraper/run-sync-get-dataset-items?timeout=200", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
      body: JSON.stringify({ startUrls: [{ url: LUGAR }], maxReviews: 40, reviewsSort: "newest", language: "pt-BR" }), signal: AbortSignal.timeout(230000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j)) throw new Error((j && j.error && j.error.message) || "Apify respondeu " + r.status);
    const a = j[0] || {};
    const out = { em: Date.now(), nota: +a.totalScore || null, total: +a.reviewsCount || null, url: a.url || "", link: LINK,
      itens: j.map(x => ({ nome: x.name || "", estrelas: +x.stars || 0, texto: String(x.text || "").slice(0, 600), data: x.publishedAtDate || "", resposta: String(x.responseFromOwnerText || "").slice(0, 400), url: x.reviewUrl || "" })) };
    await db.hset("gav:google", "v", JSON.stringify(out)).catch(() => {});
    return out;
  } catch (e) {
    return { ...(cc || {}), erro: String(e.message || e).slice(0, 200) };
  } finally { await db.hdel("gav:google", "trava").catch(() => {}); }
}

async function pedidos(db) { try { return JSON.parse((await db.hget("gav:pedidos", "v")) || "{}") || {}; } catch (_) { return {}; } }

async function lista(k, db, G) {
  const R = (await k.query(`select distinct on (right(regexp_replace(cl.telefone,'\\D','','g'), 8)) right(regexp_replace(cl.telefone,'\\D','','g'), 8) tel8, regexp_replace(cl.telefone,'\\D','','g') dig,
      coalesce(nullif(trim(cl.nome),''), v.cliente_nome) nome, v.data, coalesce(nullif((select vx.vendedor_local from public.venda_extra vx where vx.id_mf=v.id_mf),''), v.vendedor) vendedor,
      (select string_agg(i.produto, ' + ') from public.venda_itens i where i.venda_id_mf = v.id_mf and i.loja_id = v.loja_id) prods
    from public.vendas v join public.clientes cl on cl.id_mf = v.cliente_id_mf
    where v.status = 'concluido' and v.data between now() - interval '20 days' and now() - interval '3 days'
      and length(regexp_replace(coalesce(cl.telefone,''),'\\D','','g')) >= 10
      and exists (select 1 from public.venda_itens i where i.venda_id_mf = v.id_mf and i.loja_id = v.loja_id and coalesce(i.produto,'') ~* '(iphone|ipad|apple watch|airpods|macbook)' and coalesce(i.produto,'') !~* '(capa|case|pel[ií]cula|cabo|adaptador|carregador|fonte|pulseira)')
    order by right(regexp_replace(cl.telefone,'\\D','','g'), 8), v.data desc`)).rows;
  const P = await pedidos(db), avs = ((G && G.itens) || []).map(x => sem(x.nome).split(" "));
  const avaliou = nome => { const p = sem(nome).split(" ").filter(w => w.length > 2); if (!p.length) return false; return avs.some(a => a[0] === p[0] && (p.length < 2 || a.length < 2 || a.includes(p[1]) || a.includes(p[p.length - 1]))); };
  const chats = R.length ? (await k.query("select distinct on (right(telefone,8)) right(telefone,8) t8, chat from public.wa_mensagens where right(telefone,8) = any($1::text[]) and chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' order by right(telefone,8), criado_em desc", [R.map(r => r.tel8)])).rows : [];
  return R.map(r => { const tel = r.dig.length >= 12 && r.dig.startsWith("55") ? r.dig : "55" + r.dig, ch = chats.find(c => c.t8 === r.tel8), p = P[r.tel8] || null;
    const dias = Math.floor((Date.now() - new Date(r.data)) / 864e5), primeiro = String(r.nome || "").trim().split(/\s+/)[0] || "";
    const nm = primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : "";
    return { tel8: r.tel8, tel, chat: (ch && ch.chat) || tel + "@c.us", nome: r.nome || "+" + tel, data: r.data, dias, vendedor: r.vendedor || "", prods: String(r.prods || "").slice(0, 160),
      pedido: p, avaliou: avaliou(r.nome),
      texto: `Oi${nm ? ", " + nm : ""}! Tudo certo com seu aparelho novo? 😊\n\nSe a gente te atendeu bem, deixa uma avaliação rapidinha pra Miami Place no Google? Ajuda demais a loja:\n${LINK}\n\nObrigado pela confiança! 💛` };
  }).sort((a, b) => (!!a.pedido - !!b.pedido) || (a.avaliou - b.avaliou) || (a.dias - b.dias));
}

async function marca(db, tel8, quem) { const P = await pedidos(db); P[tel8] = { em: Date.now(), por: quem || "" }; await db.hset("gav:pedidos", "v", JSON.stringify(P)); }

module.exports = { google, lista, marca, LINK };

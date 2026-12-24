// Mensagens do WhatsApp da loja guardadas no NOSSO banco (Supabase), uma linha por mensagem — recebidas e enviadas.
// É a base do CRM próprio: nada depende da DataCrazy para ter o histórico.
// Chega pelo webhook do WAHA (api/dc.js?op=waha, evento "message.any"). Fotos/áudios/vídeos são copiados para o Vercel Blob,
// porque o arquivo no WAHA some depois de um tempo.
const { Client } = require("pg");
const { store } = require("./_lib");

const MEU_WA = ["5512997948428"];
const so = t => String(t || "").replace(/\D/g, "");
const tel55 = t => { let d = so(t); if (d.length === 10 || d.length === 11) d = "55" + d; return d.length >= 12 && d.length <= 13 ? d : null; };

const ESQ = `create table if not exists public.wa_mensagens (
  id text primary key,
  sessao text not null default 'default',
  chat text not null,
  telefone text,
  contato text,
  de_mim boolean not null default false,
  tipo text not null default 'texto',
  texto text,
  midia_url text,
  midia_tipo text,
  midia_nome text,
  anuncio jsonb,
  ack smallint,
  criado_em timestamptz not null default now(),
  salvo_em timestamptz not null default now(),
  origem text not null default 'waha'
);
create index if not exists wa_mensagens_tel_idx on public.wa_mensagens (telefone, criado_em desc);
create index if not exists wa_mensagens_chat_idx on public.wa_mensagens (chat, criado_em desc);
create index if not exists wa_mensagens_data_idx on public.wa_mensagens (criado_em desc);
alter table public.wa_mensagens enable row level security;`;
let esquemaOk = false;
async function conecta() {
  const url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("Banco próprio não configurado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } }); await k.connect();
  if (!esquemaOk) { await k.query(ESQ); await k.query("revoke all on public.wa_mensagens from anon, authenticated").catch(() => {}); esquemaOk = true; }
  return k;
}

// telefone do cliente: no NOWEB o contato pode vir como "xxxx@lid"; o número de verdade vem em remoteJidAlt/senderPn
function telDe(p) {
  const achados = []; (function anda(o, f) { if (!o || f > 10) return; if (typeof o === "string") { const m = o.match(/^(\d{12,13})(:\d+)?@(c\.us|s\.whatsapp\.net)$/); if (m) achados.push(m[1]); return; } if (typeof o === "object") for (const v of Object.values(o)) anda(v, f + 1); })(p, 0);
  return achados.map(tel55).find(t => t && !MEU_WA.includes(t)) || null;
}
function tipoDe(p) {
  const mt = String((p.media && p.media.mimetype) || "").toLowerCase(), t = String((p._data && p._data.message && Object.keys(p._data.message)[0]) || "");
  if (/audio|ogg|opus/.test(mt) || /audio|ptt/i.test(t)) return "audio";
  if (/image/.test(mt) || /image/i.test(t)) return /sticker/i.test(t) ? "figurinha" : "imagem";
  if (/video/.test(mt) || /video/i.test(t)) return "video";
  if (p.hasMedia || /document/i.test(t)) return "arquivo";
  if (/location/i.test(t)) return "localizacao";
  if (/contact/i.test(t)) return "contato";
  return "texto";
}
async function wahaCfg(db) {
  const cfg = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
  return { url: String(cfg.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, ""), key: String(cfg.key || process.env.WAHA_API_KEY || "miami2026xyz "), sessao: String(cfg.sessao || "default") };
}
// ARQUIVO DE UMA MENSAGEM DIRETO DO WAHA (01/12/2026): o Vercel Blob foi suspenso em 28/11 (limite do plano grátis) e todos os
// links antigos deram 403. Agora o app pede /api/dc?op=wamidia&id=<mensagem> e o servidor busca o arquivo no WAHA, que guarda tudo.
// 1º tenta o nome previsível (<id curto>.<ext>); se não existir, pede a mensagem com downloadMedia=true (o WAHA baixa na hora).
const MIDIA_EXT = { "audio/ogg": "oga", "image/jpeg": "jpeg", "video/mp4": "mp4", "image/webp": "webp", "image/png": "png", "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/mp4": "m4a" };
const esperaMs = ms => new Promise(r => setTimeout(r, ms));
async function arquivo(id, range) {
  const db = store(), w = await wahaCfg(db), H = { "X-Api-Key": w.key.trim() };
  let caminho = db ? await db.hget("wa:arq", id).catch(() => null) : null, recemAchado = false;
  const veioDoCache = !!caminho;
  if (!caminho) {
    const k = await conecta(); let r; try { r = (await k.query("select chat, midia_tipo from public.wa_mensagens where id=$1", [id])).rows[0]; } finally { await k.end().catch(() => {}); }
    if (!r) return null;
    const curto = String(id).split("_").pop().replace(/[^\w-]/g, ""), ext = MIDIA_EXT[String(r.midia_tipo || "").split(";")[0].trim()];
    if (ext) { const t = await fetch(`${w.url}/api/files/${encodeURIComponent(w.sessao)}/${curto}.${ext}`, { method: "HEAD", headers: H }).catch(() => null); if (t && t.ok) caminho = `/api/files/${encodeURIComponent(w.sessao)}/${curto}.${ext}`; }
    if (!caminho) {
      // o WAHA baixa a mídia na hora do pedido e às vezes ainda não terminou: pergunta até 3 vezes
      for (let t = 0; t < 3 && !caminho; t++) {
        const m = await fetch(`${w.url}/api/${encodeURIComponent(w.sessao)}/chats/${encodeURIComponent(r.chat)}/messages/${encodeURIComponent(id)}?downloadMedia=true`, { headers: H }).then(x => x.ok ? x.json() : null).catch(() => null);
        const u = m && m.media && m.media.url; if (u) caminho = String(u).replace(/^https?:\/\/[^/]+/, ""); else if (t < 2) await esperaMs(900);
      }
      if (!caminho) return null; recemAchado = true;
    }
  }
  const h = { ...H }; if (range) h.Range = range;
  // arquivo recém-pedido ao WAHA: tenta ler até 6 vezes (o arquivo aparece alguns instantes depois)
  let x = await fetch(w.url + caminho, { headers: h });
  for (let t = 0; recemAchado && !x.ok && t < 6; t++) { await esperaMs(700); x = await fetch(w.url + caminho, { headers: h }); }
  if (x.ok && !veioDoCache && db) await db.hset("wa:arq", id, caminho).catch(() => {});
  if (!x.ok) { if (db) await db.hdel("wa:arq", id).catch(() => {}); if (veioDoCache) return arquivo(id, range); return null; } // endereço guardado ficou velho: refaz a busca na hora
  return x;
}
// endereço que o app usa para mostrar a mídia de uma mensagem (nunca mais o link do Blob, que está bloqueado)
const TEM_ARQ = /^(audio|imagem|video|figurinha|arquivo)$/;
const anexoUrl = (id, tipo) => TEM_ARQ.test(String(tipo || "")) ? "/api/dc?op=wamidia&id=" + encodeURIComponent(id) : null;

// baixa o arquivo do WAHA (o endereço pode vir com localhost: troca pelo endereço do Railway) e guarda no Blob
async function copiaMidia(p, chat, db) {
  // desligado desde 01/12/2026: o Blob está suspenso; a mídia é lida do WAHA na hora (arquivo/anexoUrl acima)
  if (!process.env.BLOB_COPIA_MIDIA) return null;
  const u = p.media && p.media.url; if (!u || !process.env.BLOB_READ_WRITE_TOKEN) return null;
  const cfg = await wahaCfg(db), caminho = String(u).replace(/^https?:\/\/[^/]+/, ""), r = await fetch(cfg.url + caminho, { headers: { "X-Api-Key": cfg.key } });
  if (!r.ok) return null; const buf = await require("./_lib").bufLimite(r, 40 * 1024 * 1024); if (!buf || !buf.length) return null;
  const mt = String(p.media.mimetype || r.headers.get("content-type") || "application/octet-stream").split(";")[0], ext = (caminho.split(".").pop() || "bin").slice(0, 5);
  const { put } = require("@vercel/blob");
  const b = await put("wa/" + so(chat).slice(-13) + "/" + String(p.id || Date.now()).replace(/[^\w-]/g, "").slice(-40) + "." + ext, buf, { access: "public", contentType: mt, addRandomSuffix: true });
  return { url: b.url, tipo: mt, nome: String(p.media.filename || "").slice(0, 120) };
}

// nome do vendedor pela assinatura no começo da mensagem ("*Gabriel Silva*:" ou "*Lia:*") → "Gabriel", "Lia", "Paulo Cesar"
function vendAssinatura(texto) {
  const m = String(texto || "").match(/^\*([^*\n:]{2,40})(?:\*:|:\*)/); if (!m) return "";
  const nome = m[1].trim(); if (/miami|pix|vigia|sistema/i.test(nome)) return "";
  const p = nome.split(/\s+/)[0]; if (/^paulo$/i.test(p)) return "Paulo Cesar"; if (/^l[ií]via$/i.test(p)) return "Lia";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
}

// 20/12 (Paulo): "dá uma melhorada" no que o vendedor digitou — só maiúscula, acento, pontuação e erro de digitação.
// Não muda o sentido nem acrescenta nada. Se a IA demorar (6 s), falhar ou mudar demais o tamanho, vai o texto original.
async function melhoraTexto(t) {
  const orig = String(t || ""); if (orig.trim().length < 4 || /https?:\/\//i.test(orig)) return orig;
  try {
    const G = require("./_gemkeys"); if (!G.tem()) return orig;
    const pr = "Corrija SOMENTE ortografia, acentos, letras maiúsculas (início de frase e nomes de pessoas) e pontuação desta mensagem de WhatsApp de um vendedor de loja de iPhone para um cliente. " +
      "NÃO troque palavras, NÃO acrescente nem remova informação, NÃO mude o tom (pode manter 'vc', 'tbm', gírias), mantenha emojis, números, valores e quebras de linha. Responda só com a mensagem corrigida, sem aspas.\n\nMensagem:\n" + orig;
    const { r, j } = await G.chama("gemini-3.5-flash-lite", { contents: [{ role: "user", parts: [{ text: pr }] }], generationConfig: { temperature: 0 } }, 6000);
    if (!r.ok) return orig;
    const out = String((((j.candidates || [])[0] || {}).content || {}).parts ? j.candidates[0].content.parts.map(p => p.text || "").join("") : "").trim().replace(/^["“]|["”]$/g, "");
    if (!out || out.length > orig.length * 1.4 + 10 || out.length < orig.length * 0.7) return orig;
    return out;
  } catch (_) { return orig; }
}

// 24/12/2026: mensagem mandada pelo NÚMERO (automação, disparo) chega como "55…@c.us", mas o cliente fala pela conversa "…@lid".
// Sem isto ela ficava numa conversa separada e o vendedor não via. Vai para a conversa da última mensagem recebida desse telefone.
async function conversaCerta(k, chat, deMim) {
  if (!deMim || !/^[0-9]{12,13}@c[.]us$/.test(chat)) return chat;
  try { const r = (await k.query("select chat from public.wa_mensagens where right(telefone, 8) = $1 and telefone = $2 and not de_mim and chat not like '%@g.us' order by criado_em desc limit 1", [chat.split("@")[0].slice(-8), chat.split("@")[0]])).rows[0]; return (r && r.chat) || chat; } catch (_) { return chat; }
}

// guarda 1 evento do WAHA. Ignora status, canais e mensagens de sistema sem conteúdo.
async function salvar(b, et) {
  const ev = String(b.event || ""); if (ev !== "message" && ev !== "message.any") return { ok: true, ignorado: "evento" };
  const p = b.payload || {}, deMim = !!p.fromMe; let chat = String((deMim ? p.to : p.from) || p.from || "");
  if (!p.id || !chat || /status@|@newsletter|@broadcast/.test(chat)) return { ok: true, ignorado: "chat" };
  const tipo = tipoDe(p), texto = String(p.body || (p._data && p._data.message && (p._data.message.conversation || (p._data.message.extendedTextMessage || {}).text)) || "");
  if (!texto && !p.hasMedia && tipo === "texto") return { ok: true, ignorado: "vazio" };
  if (!et && !deMim) { try { et = require("./_auto").etiquetaAnuncio(p) || null; } catch (_) { et = null; } }
  const db = store(); let midia = null; try { if (p.hasMedia) midia = await copiaMidia(p, chat, db); } catch (_) {}
  const quando = +p.timestamp ? new Date(+p.timestamp * 1000) : new Date();
  const contato = deMim ? "" : String((p._data && (p._data.pushName || p._data.notifyName)) || "").slice(0, 80);
  // duração do áudio/vídeo (o WhatsApp manda em segundos) para mostrar "Mensagem de voz (0:10)" como no celular
  const mm = (p._data && p._data.message) || {}, mm2 = (mm.ephemeralMessage && mm.ephemeralMessage.message) || {}, am = mm.audioMessage || mm.pttMessage || mm.videoMessage || mm2.audioMessage || mm2.videoMessage || {};
  const segundos = Number.isFinite(+am.seconds) && +am.seconds > 0 ? Math.round(+am.seconds) : (p.media && +p.media.duration > 0 ? Math.round(+p.media.duration) : null); // 14/12: p.media vem null em texto — antes quebrava e nada era salvo
  const k = await conecta();
  try {
    chat = await conversaCerta(k, chat, deMim);
    await k.query(`insert into public.wa_mensagens (id, sessao, chat, telefone, contato, de_mim, tipo, texto, midia_url, midia_tipo, midia_nome, anuncio, ack, criado_em, segundos)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      on conflict (id) do update set segundos = coalesce(public.wa_mensagens.segundos, excluded.segundos), midia_url = coalesce(public.wa_mensagens.midia_url, excluded.midia_url), ack = greatest(coalesce(public.wa_mensagens.ack,0), coalesce(excluded.ack,0)), telefone = coalesce(public.wa_mensagens.telefone, excluded.telefone), anuncio = coalesce(public.wa_mensagens.anuncio, excluded.anuncio)`,
      [String(p.id).slice(0, 200), String(b.session || "default"), chat.slice(0, 120), /@g\.us$/.test(chat) ? null : telDe(p), contato || null, deMim, tipo, texto.slice(0, 20000) || null,
        midia ? midia.url : null, midia ? midia.tipo : (p.media && p.media.mimetype) || null, midia ? midia.nome || null : null, et ? JSON.stringify(et) : null, Number.isFinite(+p.ack) ? +p.ack : null, quando, segundos]);
    // 20/12 (Paulo): resposta mandada pelo celular com assinatura "*Gabriel Silva*:" também dá dono à conversa (antes só a enviada pela DIANA)
    const vs = deMim && !/@g\.us$/.test(chat) ? vendAssinatura(texto) : ""; if (vs) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'assinatura') on conflict (chat) do nothing", [chat.slice(0, 120), vs]).catch(() => {});
  } finally { await k.end().catch(() => {}); }
  return { ok: true, salva: true, tipo, midia: !!midia };
}

// leitura (CRM / conferência): conversa de um telefone ou resumo geral
async function ler(o) {
  const k = await conecta();
  try {
    if (o.tel) { const f8 = so(o.tel).slice(-8); return { mensagens: (await k.query("select id, de_mim, tipo, texto, midia_url, midia_tipo, contato, anuncio, criado_em from public.wa_mensagens where right(telefone, 8) = $1 order by criado_em desc limit $2", [f8, Math.min(500, +o.limite || 200)])).rows.reverse() }; }
    const r = (await k.query("select count(*)::int total, count(*) filter (where de_mim)::int enviadas, count(*) filter (where not de_mim)::int recebidas, count(distinct coalesce(telefone, chat))::int conversas, count(*) filter (where midia_url is not null)::int com_midia, max(criado_em) ultima, min(criado_em) primeira from public.wa_mensagens")).rows[0];
    const ult = (await k.query("select de_mim, tipo, left(coalesce(texto,''),60) texto, contato, right(coalesce(telefone,''),4) fim, criado_em from public.wa_mensagens order by criado_em desc limit 5")).rows;
    return { ...r, ultimas: ult };
  } finally { await k.end().catch(() => {}); }
}

module.exports = { conversaCerta, vendAssinatura, melhoraTexto, salvar, ler, telDe, tipoDe, conecta, arquivo, anexoUrl, wahaCfg };

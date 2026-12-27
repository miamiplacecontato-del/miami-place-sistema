// Áudio, foto e vídeo no chat do CRM pela API do DataCrazy (a ferramenta do n8n só manda texto).
// POST {conv, tipo:"AUDIO"|"IMAGE", mime, nome, b64, legenda} (logado) → guarda o arquivo por 2 dias e manda na conversa
//   com um link público para o DataCrazy buscar.
// GET ?id=... (público, id aleatório) → devolve o arquivo; é o link que o DataCrazy baixa.
const crypto = require("crypto");
const fs = require("fs"), os = require("os"), path = require("path");
const { execFile } = require("child_process");
const { send, readBody, requireAuth, authed, store } = require("./_lib");

const API = (process.env.DATACRAZY_API_URL || "https://api.g1.datacrazy.io/api/v1").replace(/\/$/, "");
const MAX = 3.2 * 1024 * 1024; // depois de virar texto (base64); ~2,4 MB de arquivo
const VALE = 2 * 864e5;
const EXT = { "audio/mp4": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/webm": "webm", "image/jpeg": "jpg", "image/png": "png" };

// Mensagem de voz do WhatsApp só toca em OGG/Opus; o iPhone grava em m4a (AAC). O servidor converte com o ffmpeg.
let ffmpegPronto = null;
function ffmpeg() {
  if (ffmpegPronto) return ffmpegPronto;
  if (process.platform === "linux") {
    // na Vercel: copia para /tmp e marca como executável (o deploy pode perder essa marca)
    const orig = require.resolve("@ffmpeg-installer/linux-x64/ffmpeg"), dst = path.join(os.tmpdir(), "ffmpeg-gs");
    if (!fs.existsSync(dst)) { fs.copyFileSync(orig, dst); fs.chmodSync(dst, 0o755); }
    return (ffmpegPronto = dst);
  }
  return (ffmpegPronto = require("@ffmpeg-installer/ffmpeg").path);
}
// 21/12/2026 (Render 512 MB): ffmpeg com 1 linha de trabalho só — com o padrão (uma por processador da máquina) a conversão de vídeo passava de 512 MB e derrubava o servidor
function roda(args, limite) { if (args.includes("-y") && args.length > 2) { const i = args.indexOf("-i"); if (i > 0) args = [...args.slice(0, i), "-threads", "1", ...args.slice(i, -1), "-threads", "1", "-filter_threads", "1", args[args.length - 1]]; } return new Promise((ok, erro) => execFile(ffmpeg(), args, { timeout: limite || 40000, maxBuffer: 4 * 1024 * 1024 }, (e, out, err) => e ? erro(new Error((err || e.message || "").toString().slice(-300))) : ok(out))); }
async function paraOgg(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud-")), ent = path.join(dir, "entrada"), sai = path.join(dir, "voz.ogg");
  try {
    fs.writeFileSync(ent, buf);
    await roda(["-hide_banner", "-loglevel", "error", "-y", "-i", ent, "-vn", "-af", "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "64k", "-vbr", "on", "-compression_level", "10", "-application", "audio", sai]);
    return fs.readFileSync(sai);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Vídeo: o app já subiu o original para o Vercel Blob (b.url). Aqui o servidor baixa, diminui para caber no WhatsApp
// (até ~14 MB, 720p no máximo, H.264 + AAC, que toca em qualquer celular), guarda o vídeo leve no Blob e manda na conversa.
const LIMITE_WPP = 14 * 1024 * 1024;
async function video(req, res, b, tok) {
  const { put, del } = require("@vercel/blob");
  if (!process.env.BLOB_READ_WRITE_TOKEN) return send(res, 503, { error: { code: "sem_blob", message: "Falta ligar o armazenamento de vídeos (Vercel Blob) no servidor" } });
  if (!b.conv || !/^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(String(b.url || ""))) return send(res, 400, { error: { code: "dados", message: "Faltam dados do vídeo" } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vid-")), ent = path.join(dir, "entrada"), sai = path.join(dir, "video.mp4");
  try {
    const r = await fetch(b.url);
    if (!r.ok) throw new Error("não consegui baixar o vídeo enviado (" + r.status + ")");
    fs.writeFileSync(ent, Buffer.from(await r.arrayBuffer()));
    // duração, para escolher a qualidade que cabe no limite do WhatsApp
    let dur = 60;
    try { await roda(["-hide_banner", "-i", ent]); } catch (e) { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(e.message); if (m) dur = +m[1] * 3600 + +m[2] * 60 + +m[3]; }
    if (dur > 600) throw new Error("vídeo longo demais (máx. 10 minutos)");
    const kbps = Math.max(250, Math.min(2500, Math.floor((LIMITE_WPP * 8 / 1024) / Math.max(1, dur) * 0.92) - 96));
    await roda(["-hide_banner", "-loglevel", "error", "-y", "-i", ent, "-vf", "scale='min(720,iw)':-2", "-c:v", "libx264", "-preset", "veryfast",
      "-b:v", kbps + "k", "-maxrate", Math.round(kbps * 1.3) + "k", "-bufsize", kbps * 2 + "k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", sai], 240000);
    const nome = "video-" + new Date().toISOString().slice(0, 19).replace(/\D/g, "") + ".mp4";
    const leve = await put("chat/" + nome, fs.readFileSync(sai), { access: "public", contentType: "video/mp4", addRandomSuffix: true });
    if (!b.manter) del(b.url).catch(() => {}); // o original pesado não serve mais (a não ser que seja da biblioteca 🎬 Mídia)
    const d = await fetch(`${API}/conversations/${encodeURIComponent(b.conv)}/messages`, {
      method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ body: String(b.legenda || ""), attachments: [{ fileName: nome, mimeType: "video/mp4", url: leve.url, type: "VIDEO" }] })
    });
    const txt = await d.text();
    if (!d.ok) return send(res, 502, { error: { code: "datacrazy", message: `DataCrazy recusou (${d.status}): ${txt.slice(0, 200)}` } });
    send(res, 200, { ok: true, mb: Math.round(fs.statSync(sai).size / 1048576 * 10) / 10, seg: Math.round(dur) });
  } catch (e) {
    send(res, 500, { error: { code: "video", message: "Não consegui mandar o vídeo: " + String(e.message || e).slice(0, 200) } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// VÍDEO SEM BLOB (01/12/2026, Blob suspenso): o app manda o arquivo em pedaços de até 4 MB (POST ?op=parte&up=<id>&i=<n>,
// corpo = os bytes), que ficam numa tabela temporária; no fim o servidor junta, diminui se precisar e manda ao WAHA
// com o arquivo dentro do pedido (base64), sem link público. As partes são apagadas logo depois (e as esquecidas em 2 h).
const PARTE_MAX = 4 * 1024 * 1024 + 1024, VIDEO_MAX = 300 * 1024 * 1024;
async function partesTabela(k) { await k.query("create table if not exists public.midia_partes (up text not null, i int not null, dados bytea not null, em timestamptz not null default now(), primary key (up, i))"); }
async function lerCru(req) { if (Buffer.isBuffer(req.body)) return req.body; const L = []; let n = 0; for await (const c of req) { n += c.length; if (n > PARTE_MAX) throw new Error("pedaço grande demais"); L.push(c); } return Buffer.concat(L); }
async function parte(req, res, q) {
  const up = String(q.get("up") || ""), i = +q.get("i");
  if (!/^[a-z0-9]{8,40}$/.test(up) || !(i >= 0 && i < 200)) return send(res, 400, { error: { code: "dados", message: "Pedaço inválido" } });
  const buf = await lerCru(req); if (!buf.length || buf.length > PARTE_MAX) return send(res, 400, { error: { code: "dados", message: "Pedaço vazio ou grande demais" } });
  const k = await require("./_mensagens").conecta();
  try {
    if (i === 0) await partesTabela(k);
    const tot = +((await k.query("select coalesce(sum(length(dados)),0)::bigint t from public.midia_partes where up=$1", [up]).catch(() => ({ rows: [{ t: 0 }] }))).rows[0].t) || 0;
    if (tot + buf.length > VIDEO_MAX) return send(res, 413, { error: { code: "grande", message: "Vídeo grande demais (máx. 300 MB)" } });
    await k.query("insert into public.midia_partes (up, i, dados) values ($1,$2,$3) on conflict (up, i) do update set dados=excluded.dados, em=now()", [up, i, buf]);
  } finally { await k.end().catch(() => {}); }
  send(res, 200, { ok: true, i, bytes: buf.length });
}
// BIBLIOTECA SEM BLOB (01/12/2026, Blob suspenso): áudio e foto da biblioteca 🎬/🎤 ficam no banco (public.midia_lib_arq).
// O app manda os bytes (POST ?op=libsobe), o áudio vira OGG (o formato de áudio do WhatsApp), e o item da biblioteca aponta
// para /api/midia?op=libarq&id=… (tocar no app). Para mandar ao cliente, o servidor lê do banco e envia o arquivo dentro do pedido.
async function libTabela(k) { await k.query("create table if not exists public.midia_lib_arq (id text primary key, mime text not null, nome text, dados bytea not null, em timestamptz not null default now())"); }
async function libSobe(req, res, q) {
  const tipo = q.get("tipo") === "audio" ? "audio" : q.get("tipo") === "foto" ? "foto" : null;
  if (!tipo) return send(res, 400, { error: { code: "tipo", message: "Por enquanto a biblioteca guarda só áudio e foto" } });
  let buf = await lerCru(req); if (!buf.length) return send(res, 400, { error: { code: "vazio", message: "Arquivo vazio" } });
  let mime = String(q.get("mime") || "").split(";")[0].trim().toLowerCase();
  if (tipo === "audio" && mime !== "audio/ogg") { try { buf = await paraOgg(buf); mime = "audio/ogg"; } catch (e) { return send(res, 500, { error: { code: "conversao", message: "Não consegui converter o áudio: " + e.message } }); } }
  if (tipo === "foto" && !/^image\/(jpeg|png|webp)$/.test(mime)) mime = "image/jpeg";
  const arq = crypto.randomBytes(12).toString("hex"), nome = String(q.get("nome") || "Mídia").slice(0, 80), k = await require("./_mensagens").conecta();
  try { await libTabela(k); await k.query("insert into public.midia_lib_arq (id, mime, nome, dados) values ($1,$2,$3,$4)", [arq, mime, nome, buf]); } finally { await k.end().catch(() => {}); }
  const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url: "/api/midia?op=libarq&id=" + arq, arq, tipo, mime, nome, por: String(q.get("por") || "").slice(0, 40), em: new Date().toISOString() };
  await store().hset("midia:lib", it.id, JSON.stringify(it));
  send(res, 200, it);
}
// VÍDEO NA BIBLIOTECA SEM BLOB (04/12/2026): o app sobe o vídeo nos mesmos pedaços de 4 MB (op=parte) e depois pede op=libvideo;
// o servidor junta, diminui para caber no WhatsApp (≤14 MB, mp4) e guarda em public.midia_lib_arq. Serve em pedaços (Range) para tocar.
async function libVideo(req, res) {
  const b = await readBody(req).catch(() => ({}));
  if (!/^[a-z0-9]{8,40}$/.test(String(b.up || ""))) return send(res, 400, { error: { code: "dados", message: "Faltam dados do vídeo" } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "libv-")), ent = path.join(dir, "entrada"), sai = path.join(dir, "video.mp4");
  try {
    const k = await require("./_mensagens").conecta();
    try {
      await juntaPartes(k, b, ent, "o vídeo não chegou inteiro, suba de novo");
    } finally { await k.end().catch(() => {}); }
    const tam = fs.statSync(ent).size, jaServe = tam <= LIMITE_WPP && /^video\/mp4$/i.test(String(b.mime || ""));
    if (!jaServe) await diminui(ent, sai);
    const buf = fs.readFileSync(jaServe ? await arruma(ent, sai) : sai), arq = crypto.randomBytes(12).toString("hex"), nome = String(b.nome || "Vídeo").slice(0, 80);
    const k2 = await require("./_mensagens").conecta();
    try { await libTabela(k2); await k2.query("insert into public.midia_lib_arq (id, mime, nome, dados) values ($1,'video/mp4',$2,$3)", [arq, nome, buf]); } finally { await k2.end().catch(() => {}); }
    const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url: "/api/midia?op=libarq&id=" + arq, arq, tipo: "video", mime: "video/mp4", nome, por: String(b.por || "").slice(0, 40), em: new Date().toISOString() };
    await store().hset("midia:lib", it.id, JSON.stringify(it));
    return send(res, 200, it);
  } catch (e) {
    return send(res, 500, { error: { code: "libvideo", message: "Não consegui guardar o vídeo: " + String(e.message || e).slice(0, 200) } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function libArq(id) {
  if (!/^[a-f0-9]{24}$/.test(String(id || ""))) return null;
  const k = await require("./_mensagens").conecta();
  try { return (await k.query("select mime, nome, dados from public.midia_lib_arq where id=$1", [id])).rows[0] || null; } finally { await k.end().catch(() => {}); }
}
// 04/12: a Vercel só devolve até ~4,5 MB por resposta. Vídeo grande vai em pedaços de no máx. 3 MB (206), lidos do banco só no trecho pedido.
const SERVE_MAX = 3 * 1024 * 1024;
async function libServe(req, res, id) {
  if (!/^[a-f0-9]{24}$/.test(String(id || ""))) { res.statusCode = 404; return res.end("não encontrado"); }
  const k = await require("./_mensagens").conecta();
  try {
    const m = (await k.query("select mime, octet_length(dados)::bigint tot from public.midia_lib_arq where id=$1", [id])).rows[0];
    if (!m) { res.statusCode = 404; return res.end("não encontrado"); }
    const tot = +m.tot, rg = /bytes=(\d*)-(\d*)/.exec(String(req.headers.range || ""));
    res.setHeader("Content-Type", m.mime); res.setHeader("Accept-Ranges", "bytes"); res.setHeader("Cache-Control", "private, max-age=86400");
    let ini = 0, fim = tot - 1, parcial = false;
    if (rg) { ini = rg[1] ? +rg[1] : Math.max(0, tot - +rg[2]); fim = rg[1] && rg[2] ? Math.min(+rg[2], tot - 1) : tot - 1; parcial = true;
      if (ini >= tot) { res.statusCode = 416; res.setHeader("Content-Range", "bytes */" + tot); return res.end(); } }
    if (fim - ini + 1 > SERVE_MAX) { fim = ini + SERVE_MAX - 1; parcial = true; }
    const buf = (await k.query("select substring(dados from $2 for $3) d from public.midia_lib_arq where id=$1", [id, ini + 1, fim - ini + 1])).rows[0].d;
    if (parcial) { res.statusCode = 206; res.setHeader("Content-Range", "bytes " + ini + "-" + fim + "/" + tot); } else res.statusCode = 200;
    res.setHeader("Content-Length", buf.length); return res.end(buf);
  } finally { await k.end().catch(() => {}); }
}
// 27/12/2026: vídeo em 4K do iPhone (70 MB) — juntar tudo na memória e converter aqui passava do limite do servidor (só a conversão usa ~308 MB)
async function juntaPartes(k, b, ent, msg) {
  try {
    const I = (await k.query("select i from public.midia_partes where up=$1 order by i", [b.up])).rows;
    if (!I.length || (+b.partes && I.length !== +b.partes) || I.some((r, n) => r.i !== n)) throw new Error(msg);
    fs.writeFileSync(ent, ""); for (const { i } of I) fs.appendFileSync(ent, (await k.query("select dados from public.midia_partes where up=$1 and i=$2", [b.up, i])).rows[0].dados);
  } finally { await k.query("delete from public.midia_partes where up=$1 or em < now() - interval '2 hours'", [b.up]).catch(() => {}); }
}
const dadosVideo = ent => new Promise(ok => execFile(ffmpeg(), ["-hide_banner", "-i", ent], { timeout: 20000, maxBuffer: 1024 * 1024 }, (e, out, err) => { const t = String(err || ""), d = /Duration: (\d+):(\d+):([\d.]+)/.exec(t), v = /Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(t);
  ok({ dur: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 60, lado: v ? Math.max(+v[1], +v[2]) : 0 }); }));
// já é mp4 e cabe: só reorganiza o arquivo (sem converter, quase sem memória) para tocar em qualquer celular
async function arruma(ent, sai) { try { await roda(["-hide_banner", "-loglevel", "error", "-y", "-i", ent, "-c", "copy", "-movflags", "+faststart", sai]); return sai; } catch (_) { return ent; } }
async function diminui(ent, sai) {
  const { dur, lado } = await dadosVideo(ent);
  if (lado > 2000) throw new Error("vídeo em 4K é pesado demais para o servidor. Atualize o app e envie pelo Chrome do computador, ou grave em 1080p");
  if (dur > 600) throw new Error("vídeo longo demais (máx. 10 minutos)");
  const kbps = Math.max(250, Math.min(2500, Math.floor((LIMITE_WPP * 8 / 1024) / Math.max(1, dur) * 0.92) - 96));
  await roda(["-hide_banner", "-loglevel", "error", "-y", "-i", ent, "-vf", "scale='min(720,iw)':-2", "-c:v", "libx264", "-preset", "veryfast",
    "-b:v", kbps + "k", "-maxrate", Math.round(kbps * 1.3) + "k", "-bufsize", kbps * 2 + "k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", sai], 240000);
  return dur;
}
async function videoPartes(req, res, b, db) {
  const chat = String(b.conv || "").startsWith("w:") ? String(b.conv).slice(2) : "";
  if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Vídeo por aqui só vai pelo WhatsApp da DIANA" } });
  if (!/^[a-z0-9]{8,40}$/.test(String(b.up || ""))) return send(res, 400, { error: { code: "dados", message: "Faltam dados do vídeo" } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vid-")), ent = path.join(dir, "entrada"), sai = path.join(dir, "video.mp4");
  try {
    const k = await require("./_mensagens").conecta();
    try {
      await juntaPartes(k, b, ent, "o vídeo não chegou inteiro ao servidor, mande de novo");
    } finally { await k.end().catch(() => {}); }
    const tam = fs.statSync(ent).size, jaServe = tam <= LIMITE_WPP && /^video\/mp4$/i.test(String(b.mime || ""));
    if (!jaServe) await diminui(ent, sai);
    const arq = jaServe ? await arruma(ent, sai) : sai, nome = "video-" + new Date().toISOString().slice(0, 19).replace(/\D/g, "") + ".mp4";
    const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
    const r = await require("./_dianamotor").waMidia(c, chat, nome, String(b.legenda || ""), { mime: "video/mp4", nome, data: fs.readFileSync(arq).toString("base64") });
    return r.ok ? send(res, 200, { ok: true, via: r.via, mb: Math.round(fs.statSync(arq).size / 1048576 * 10) / 10 }) : send(res, 502, { error: { code: "waha", message: "WhatsApp da DIANA não enviou: " + r.erro } });
  } catch (e) {
    send(res, 500, { error: { code: "video", message: "Não consegui mandar o vídeo: " + String(e.message || e).slice(0, 200) } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function limpaVelhos(db) {
  const tudo = await db.hgetall("midia");
  for (const [id, raw] of Object.entries(tudo)) { try { if (Date.now() - JSON.parse(raw).em > VALE) await db.hdel("midia", id); } catch (_) { await db.hdel("midia", id); } }
}

// permissão para o app subir o vídeo direto do iPhone para o Vercel Blob (fica aqui porque o plano da Vercel só aceita 12 rotas)
async function blobToken(req, res) {
  const { handleUpload } = require("@vercel/blob/client");
  if (!process.env.BLOB_READ_WRITE_TOKEN) return send(res, 503, { error: { code: "sem_blob", message: "Falta ligar o armazenamento de vídeos (Vercel Blob) no servidor" } });
  const body = await readBody(req).catch(() => ({}));
  try {
    const out = await handleUpload({ body, request: req,
      // o pedido de permissão vem do app (com o login); o aviso de "terminou" vem do próprio Blob, sem login
      onBeforeGenerateToken: async () => { if (!(await authed(req))) throw new Error("Faça login"); return { allowedContentTypes: ["video/*", "image/*", "audio/*", "application/pdf"], maximumSizeInBytes: 300 * 1024 * 1024, addRandomSuffix: true }; },
      onUploadCompleted: async () => {} });
    send(res, 200, out);
  } catch (e) { send(res, 400, { error: { code: "blob", message: String(e.message || e).slice(0, 200) } }); }
}

// NPS (14/12/2026): página PÚBLICA onde o cliente dá a nota de 0 a 10. Só funciona com o código do link (token); não mostra nada além do primeiro nome.
async function npsPagina(req, res, q0) {
  const X = require("./_mfextra"), t = String(q0.get("t") || "");
  const html = (corpo) => { res.statusCode = 200; res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Robots-Tag", "noindex"); res.end(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Miami Place · Sua opinião</title><style>body{margin:0;font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#0d0d0f;color:#f4f4f5;display:flex;min-height:100vh;align-items:center;justify-content:center}.c{box-sizing:border-box;max-width:440px;width:92%;background:#171719;border:1px solid #29292d;border-radius:20px;padding:26px;text-align:center}h1{font-size:1.25rem;margin:.2em 0 .6em}p{color:#a1a1aa;font-size:.95rem;line-height:1.4}.n{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:18px 0}.n button{padding:12px 0;border-radius:12px;border:1px solid #303034;background:#202024;color:#f4f4f5;font-size:1.05rem;font-weight:800;cursor:pointer}.n button.on{background:linear-gradient(135deg,#FFD978,#E5B94F);color:#141006;border-color:#E5B94F}textarea{width:100%;box-sizing:border-box;min-height:80px;border-radius:12px;border:1px solid #303034;background:#202024;color:#f4f4f5;padding:10px;font-size:.95rem}.env{margin-top:14px;width:100%;padding:14px;border-radius:12px;border:0;background:linear-gradient(135deg,#FFD978,#E5B94F);color:#141006;font-weight:900;font-size:1rem;cursor:pointer}.l{display:flex;justify-content:space-between;color:#71717a;font-size:.75rem;margin-top:-8px}</style></head><body><div class="c">${corpo}</div></body></html>`); };
  if (req.method === "POST") {
    const b = await readBody(req).catch(() => ({}));
    try { await X.npsResponde(t, b.nota, b.comentario); return send(res, 200, { ok: true }); } catch (e) { return send(res, 400, { error: { code: "valor", message: String(e.message || e).slice(0, 120) } }); }
  }
  let r = null; try { r = await X.npsPublico(t); } catch (_) {}
  if (!r) return html(`<h1>Link inválido</h1><p>Este link de avaliação não existe ou expirou.</p>`);
  const nome = String(r.cliente || "").trim().split(/\s+/)[0].toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace(/[<>&"']/g, "");
  if (r.respondido_em) return html(`<h1>Obrigado${nome ? ", " + nome : ""}! 💛</h1><p>Sua avaliação já foi registrada. A Miami Place agradece.</p>`);
  return html(`<div style="font-weight:900;letter-spacing:.12em;color:#E5B94F;font-size:.8rem">MIAMI PLACE</div><h1>${nome ? "Oi, " + nome + "! " : ""}De 0 a 10, quanto você indicaria a Miami Place para um amigo?</h1>
  <div class="n">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-n="${i}">${i}</button>`).join("")}</div><div class="l"><span>Nada provável</span><span>Com certeza</span></div>
  <p style="margin-top:18px">Quer contar o motivo? (opcional)</p><textarea id="cm" maxlength="1000" placeholder="O que mais gostou ou o que podemos melhorar"></textarea>
  <button class="env" id="env" type="button">Enviar avaliação</button><p id="msg" style="color:#F87171"></p>
  <script>let nota=null;document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{nota=+b.dataset.n;document.querySelectorAll('[data-n]').forEach(x=>x.classList.toggle('on',x===b))});
  document.getElementById('env').onclick=async()=>{const m=document.getElementById('msg');if(nota===null){m.textContent='Escolha uma nota de 0 a 10.';return}const bt=document.getElementById('env');bt.disabled=true;bt.textContent='Enviando…';
  try{const r=await fetch(location.pathname+location.search,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nota,comentario:document.getElementById('cm').value})});if(!r.ok)throw 0;document.querySelector('.c').innerHTML='<h1>Obrigado! 💛</h1><p>Sua avaliação foi registrada. A Miami Place agradece a confiança.</p>'}catch(e){bt.disabled=false;bt.textContent='Enviar avaliação';m.textContent='Não deu para enviar. Tente de novo.'}}</script>`);
}

module.exports = async (req, res) => {
  if (new URL(req.url, "http://x").searchParams.get("op") === "nps") return npsPagina(req, res, new URL(req.url, "http://x").searchParams);
  if (req.method === "POST" && new URL(req.url, "http://x").searchParams.get("op") === "blob") return blobToken(req, res);
  if (req.method === "POST" && new URL(req.url, "http://x").searchParams.get("op") === "parte") { if (!(await requireAuth(req, res))) return; try { return await parte(req, res, new URL(req.url, "http://x").searchParams); } catch (e) { return send(res, 500, { error: { code: "parte", message: String(e.message || e).slice(0, 200) } }); } }
  { const q0 = new URL(req.url, "http://x").searchParams;
    if (req.method === "POST" && q0.get("op") === "libsobe") { if (!(await requireAuth(req, res))) return; try { return await libSobe(req, res, q0); } catch (e) { return send(res, 500, { error: { code: "libsobe", message: String(e.message || e).slice(0, 200) } }); } }
    if (req.method === "POST" && q0.get("op") === "libvideo") { if (!(await requireAuth(req, res))) return; return libVideo(req, res); }
    if (req.method === "GET" && q0.get("op") === "libarq") { if (!(await requireAuth(req, res))) return; return libServe(req, res, q0.get("id")); } }
  const db = store();
  if (!db) return send(res, 500, { error: { code: "no_db", message: "Banco não configurado" } });
  if (req.method === "GET" && new URL(req.url, "http://x").searchParams.get("op") === "ffmpeg") {
    if (!(await requireAuth(req, res))) return;
    try { const v = (await roda(["-hide_banner", "-version"])).toString().split("\n")[0]; return send(res, 200, { ok: true, versao: v }); }
    catch (e) { return send(res, 500, { ok: false, erro: e.message }); }
  }
  if (req.method === "GET") {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    const raw = /^[a-f0-9]{32}$/.test(id) ? await db.hget("midia", id) : null;
    if (!raw) { res.statusCode = 404; return res.end("não encontrado"); }
    const m = JSON.parse(raw), buf = Buffer.from(m.b64, "base64");
    res.statusCode = 200;
    res.setHeader("Content-Type", m.mime);
    res.setHeader("Content-Length", buf.length);
    res.setHeader("Content-Disposition", `inline; filename="${m.nome}"`);
    res.setHeader("Cache-Control", "public, max-age=172800");
    return res.end(buf);
  }
  if (!(await requireAuth(req, res))) return;
  if (req.method !== "POST") return send(res, 405, { error: { code: "method", message: "Use POST" } });
  const tok = (process.env.DATACRAZY_API_TOKEN || "").trim();
  const b = await readBody(req).catch(() => ({}));
  // DataCrazy desligado (03/12/2026): só as conversas da DIANA ("w:…") mandam mídia; a checagem agora olha o pedido JÁ LIDO (antes olhava req.body, que vinha vazio e recusava foto e áudio de todo mundo)
  if (!tok && !String((b && b.conv) || "").startsWith("w:")) return send(res, 400, { error: { code: "conversa", message: "Escolha uma conversa do WhatsApp da DIANA para mandar a mídia." } });
  // legenda da foto/vídeo com o nome de quem está logado
  if (b.legenda) { const nm = await require("./_lib").nomeAssinatura(req).catch(() => null); b.legenda = require("./_lib").assina(nm, b.legenda); }
  if (b.tipo === "VIDEO" && b.up) return videoPartes(req, res, b, db);
  // vídeo/áudio JÁ GRAVADO (biblioteca 🎬/🎤, link do Blob) pelo WhatsApp próprio da DIANA (WAHA): manda pelo link
  if ((b.tipo === "VIDEO" || (b.tipo === "AUDIO" && b.url)) && String(b.conv || "").startsWith("w:")) {
    const chat = String(b.conv).slice(2); if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
    const la = /[?&]op=libarq&id=([a-f0-9]{24})/.exec(String(b.url || "")), arqL = la ? await libArq(la[1]) : null;
    if (la && !arqL) return send(res, 404, { error: { code: "sumiu", message: "Esse arquivo não está mais na biblioteca" } });
    if (!la && !/^https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\//.test(String(b.url || ""))) return send(res, 400, { error: { code: "url", message: "Arquivo inválido" } });
    const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
    const ehV = b.tipo === "VIDEO", nomeA = (ehV ? "video-" : "audio-") + Date.now() + "." + (ehV ? "mp4" : (String(b.url).split("?")[0].split(".").pop() || "mp3").slice(0, 4));
    const r = arqL ? await require("./_dianamotor").waMidia(c, chat, "biblioteca-" + la[1] + (arqL.mime === "audio/ogg" ? ".ogg" : ".bin"), ehV ? String(b.legenda || "") : "", { mime: arqL.mime, nome: (ehV ? "video-" : "audio-") + Date.now() + (arqL.mime === "audio/ogg" ? ".ogg" : ""), data: arqL.dados.toString("base64") })
      : await require("./_dianamotor").waMidia(c, chat, String(b.url), ehV ? String(b.legenda || "") : "", { mime: ehV ? "video/mp4" : (String(b.mime || "").split(";")[0] || "audio/mpeg"), nome: nomeA });
    return r.ok ? send(res, 200, { ok: true, via: r.via }) : send(res, 502, { error: { code: "waha", message: "WhatsApp da DIANA não enviou: " + r.erro } });
  }
  if (b.tipo === "VIDEO") return video(req, res, b, tok);
  const tipo = b.tipo === "IMAGE" ? "IMAGE" : b.tipo === "AUDIO" ? "AUDIO" : null;
  const mime = String(b.mime || "").split(";")[0].trim().toLowerCase();
  if (!b.conv || !tipo || !EXT[mime] || !b.b64) return send(res, 400, { error: { code: "dados", message: "Faltam dados do arquivo" } });
  if (b.b64.length > MAX) return send(res, 413, { error: { code: "grande", message: "Arquivo grande demais (máx. ~2 MB). Grave um áudio mais curto." } });
  let b64 = b.b64, mimeF = mime;
  if (tipo === "AUDIO" && mime !== "audio/ogg") {
    try { b64 = (await paraOgg(Buffer.from(b.b64, "base64"))).toString("base64"); mimeF = "audio/ogg"; }
    catch (e) { return send(res, 500, { error: { code: "conversao", message: "Não consegui converter o áudio para o formato do WhatsApp: " + e.message } }); }
  }
  const id = crypto.randomBytes(16).toString("hex");
  const nome = (tipo === "AUDIO" ? "audio-" : "foto-") + new Date().toISOString().slice(0, 19).replace(/\D/g, "") + "." + EXT[mimeF];
  await db.hset("midia", id, JSON.stringify({ mime: mimeF, nome, b64, em: Date.now() }));
  limpaVelhos(db).catch(() => {});
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = (req.headers["x-forwarded-proto"] || (process.env.VERCEL ? "https" : "http")).split(",")[0];
  const url = `${proto}://${host}/api/midia?id=${id}&f=${encodeURIComponent(nome)}`;
  // conversa da DIANA (fase 1): manda pelo WhatsApp próprio, sem passar pelo DataCrazy
  if (String(b.conv).startsWith("w:")) {
    const chat = String(b.conv).slice(2); if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
    const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
    const r = await require("./_dianamotor").waMidia(c, chat, url, String(b.legenda || ""), { mime: mimeF, nome });
    return r.ok ? send(res, 200, { ok: true, via: r.via }) : send(res, 502, { error: { code: "waha", message: "WhatsApp da DIANA não enviou: " + r.erro } });
  }
  try {
    const r = await fetch(`${API}/conversations/${encodeURIComponent(b.conv)}/messages`, {
      method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ body: String(b.legenda || ""), attachments: [{ fileName: nome, mimeType: mimeF, url, type: tipo }] })
    });
    const txt = await r.text();
    if (!r.ok) return send(res, 502, { error: { code: "datacrazy", message: `DataCrazy recusou (${r.status}): ${txt.slice(0, 200)}` } });
    let j = {}; try { j = JSON.parse(txt); } catch (_) {}
    send(res, 200, { ok: true, id: j.id || null, status: j.status || null });
  } catch (e) {
    send(res, 502, { error: { code: "datacrazy", message: "Não consegui falar com o DataCrazy: " + (e.message || e) } });
  }
};

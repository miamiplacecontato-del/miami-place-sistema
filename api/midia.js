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
function roda(args, limite) { return new Promise((ok, erro) => execFile(ffmpeg(), args, { timeout: limite || 40000, maxBuffer: 4 * 1024 * 1024 }, (e, out, err) => e ? erro(new Error((err || e.message || "").toString().slice(-300))) : ok(out))); }
async function paraOgg(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud-")), ent = path.join(dir, "entrada"), sai = path.join(dir, "voz.ogg");
  try {
    fs.writeFileSync(ent, buf);
    await roda(["-hide_banner", "-loglevel", "error", "-y", "-i", ent, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", sai]);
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

module.exports = async (req, res) => {
  if (req.method === "POST" && new URL(req.url, "http://x").searchParams.get("op") === "blob") return blobToken(req, res);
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
  const bW = req.body && typeof req.body === "object" ? req.body : null;
  if (!tok && !(bW && String(bW.conv || "").startsWith("w:"))) return send(res, 503, { error: { code: "server_not_connected", message: "Chave da API do DataCrazy não configurada no servidor" } });
  const b = await readBody(req).catch(() => ({}));
  // legenda da foto/vídeo com o nome de quem está logado
  if (b.legenda) { const nm = await require("./_lib").nomeAssinatura(req).catch(() => null); b.legenda = require("./_lib").assina(nm, b.legenda); }
  // vídeo/áudio JÁ GRAVADO (biblioteca 🎬/🎤, link do Blob) pelo WhatsApp próprio da DIANA (WAHA): manda pelo link
  if ((b.tipo === "VIDEO" || (b.tipo === "AUDIO" && b.url)) && String(b.conv || "").startsWith("w:")) {
    const chat = String(b.conv).slice(2); if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
    if (!/^https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\//.test(String(b.url || ""))) return send(res, 400, { error: { code: "url", message: "Arquivo inválido" } });
    const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
    const ehV = b.tipo === "VIDEO", nomeA = (ehV ? "video-" : "audio-") + Date.now() + "." + (ehV ? "mp4" : (String(b.url).split("?")[0].split(".").pop() || "mp3").slice(0, 4));
    const r = await require("./_dianamotor").waMidia(c, chat, String(b.url), ehV ? String(b.legenda || "") : "", { mime: ehV ? "video/mp4" : (String(b.mime || "").split(";")[0] || "audio/mpeg"), nome: nomeA });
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

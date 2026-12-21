// Servidor de produção fora da Vercel (Render, 19/12/2026): mesmas rotas, cabeçalhos e tarefas agendadas do vercel.json.
// As chaves vêm das variáveis de ambiente do serviço. Uso: node scripts/servidor.js
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public"), PORT = +process.env.PORT || 3005;
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
if (process.env.RENDER_EXTERNAL_HOSTNAME && !process.env.VERCEL_PROJECT_PRODUCTION_URL) process.env.VERCEL_PROJECT_PRODUCTION_URL = process.env.RENDER_EXTERNAL_HOSTNAME;

// rotas do vercel.json (cabeçalhos com continue; reescritas com dest; host em "has")
function rota(req, u) {
  const host = (req.headers.host || "").split(":")[0];
  for (const r of CFG.routes || []) {
    if (r.handle) break;
    const m = new RegExp("^" + r.src + "$").exec(u.pathname);
    if (!m) continue;
    if (r.methods && !r.methods.includes(req.method)) continue;
    if (r.has && !r.has.every(h => h.type === "host" && h.value === host)) continue;
    if (r.headers) for (const [k, v] of Object.entries(r.headers)) req._hdr[k] = v;
    if (r.dest) { const d = r.dest.replace(/\$(\d)/g, (_, i) => m[+i] || ""); const nu = new URL(d, "http://x"); for (const [k, v] of u.searchParams) if (!nu.searchParams.has(k)) nu.searchParams.set(k, v); return nu; }
  }
  return u;
}

const ABERTAS = new Map(); let abertaN = 0;
async function atende(req, res) {
  req._hdr = {};
  if (String(req.url).startsWith("/api/")) { const id = ++abertaN; ABERTAS.set(id, { u: req.method + " " + String(req.url).replace(/([?&](k|token|key)=)[^&]+/g, "$1*").slice(0, 90), t: Date.now() }); res.on("close", () => ABERTAS.delete(id)); }
  let u = new URL(req.url, "http://x");
  if (u.pathname === "/saude") { res.writeHead(200); return res.end("ok"); }
  u = rota(req, u);
  req.url = u.pathname + u.search;
  for (const [k, v] of Object.entries(req._hdr)) res.setHeader(k, v);
  if (u.pathname.startsWith("/api/")) {
    // 21/12/2026: no Render tudo divide 512 MB. O relógio (POST /api/ads {op:"relogio"}, a cada 2 min) roda ~20 tarefas;
    // se a rodada anterior ainda não acabou, esta é pulada (antes empilhavam e estouravam a memória → 502).
    if (req.method === "POST" && u.pathname === "/api/ads") {
      const ch = []; for await (const c of req) ch.push(c); const raw = Buffer.concat(ch).toString("utf8");
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = raw; }
      if (req.body && req.body.op === "relogio") {
        if (global.__relogio && Date.now() - global.__relogio < 600000) { res.writeHead(200, { "Content-Type": "application/json" }); return res.end('{"pulou":"rodada anterior ainda rodando"}'); }
        global.__relogio = Date.now(); res.on("close", () => { global.__relogio = 0; });
      }
    }
    const f = path.join(ROOT, "api", path.basename(u.pathname).replace(/\.js$/, "") + ".js");
    if (!fs.existsSync(f) || path.basename(f).startsWith("_")) { res.writeHead(404); return res.end(); }
    try { return await require(f)(req, res); } catch (e) { console.error(u.pathname, e); if (!res.headersSent) res.writeHead(500); return res.end("erro"); }
  }
  let p = path.normalize(path.join(PUB, decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname)));
  if (p.startsWith(PUB) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (!p.startsWith(PUB) || !fs.existsSync(p)) { const h = p + ".html"; if (h.startsWith(PUB) && fs.existsSync(h)) p = h; else { res.writeHead(404); return res.end("404"); } }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}

// um erro solto não derruba mais o servidor inteiro (antes: 502 até o Render religar)
process.on("uncaughtException", e => console.error("erro solto:", e));
process.on("unhandledRejection", e => console.error("promessa sem tratamento:", e));

const srv = http.createServer((req, res) => atende(req, res).catch(e => { console.error(e); try { res.writeHead(500); res.end("erro"); } catch {} }));
srv.requestTimeout = 300000; srv.headersTimeout = 305000;
srv.listen(PORT, () => console.log("Sistema rodando na porta " + PORT));

// tarefas agendadas do vercel.json (horário UTC, como na Vercel): chama o próprio servidor com a chave de cron
const feitas = new Set();
function bate(campo, v) { return campo === "*" || campo.split(",").some(x => +x === v); }
setInterval(() => {
  const d = new Date(), chave = d.toISOString().slice(0, 16);
  for (const c of CFG.crons || []) {
    const [mi, ho, dia, mes, sem] = c.schedule.split(/\s+/);
    if (!(bate(mi, d.getUTCMinutes()) && bate(ho, d.getUTCHours()) && bate(dia, d.getUTCDate()) && bate(mes, d.getUTCMonth() + 1) && bate(sem, d.getUTCDay()))) continue;
    const id = chave + c.path; if (feitas.has(id)) continue; feitas.add(id);
    const tok = process.env.CRON_SECRET || process.env.API_TOKEN;
    fetch("http://127.0.0.1:" + PORT + c.path, { headers: tok ? { authorization: "Bearer " + tok } : {} })
      .then(r => console.log("cron", c.path, r.status)).catch(e => console.error("cron", c.path, e.message));
  }
  if (feitas.size > 500) feitas.clear();
}, 20000);

// 21/12/2026: puxa o Mercado Fone a cada 10 min sozinho (das 8h à meia-noite de Brasília), sem depender do site aberto
setInterval(() => {
  const h = (new Date().getUTCHours() + 21) % 24; if (h < 8) return;
  const tok = process.env.CRON_SECRET || process.env.API_TOKEN;
  fetch("http://127.0.0.1:" + PORT + "/api/crm?op=cron&sync=1&se=540", { headers: tok ? { authorization: "Bearer " + tok } : {} })
    .then(r => r.json().catch(() => ({}))).then(j => console.log("sync MF", j && (j.ok ? "ok" : j.pulou || "falhou"))).catch(e => console.error("sync MF", e.message));
}, 10 * 60 * 1000);

// registro de memória a cada minuto (aparece no Logs do Render) para achar o que pesa
setInterval(() => { const m = process.memoryUsage(); console.log("memoria MB", Math.round(m.rss / 1e6), "heap", Math.round(m.heapUsed / 1e6), "buffers", Math.round(m.arrayBuffers / 1e6), global.__relogio ? "(relogio rodando)" : ""); }, 60000);
// dedo-duro: memória passou de 300 MB → anota quais chamadas estão abertas (para achar o arquivo grande que estoura os 512 MB)
let picoAvisado = 0;
setInterval(() => { const m = process.memoryUsage(), mb = Math.round(m.rss / 1e6); if (mb < 300 || Date.now() - picoAvisado < 3000) return; picoAvisado = Date.now();
  console.log("PICO memoria MB", mb, "buffers", Math.round(m.arrayBuffers / 1e6), "abertas:", [...ABERTAS.values()].map(a => a.u + " (" + Math.round((Date.now() - a.t) / 1000) + "s)").join(" | ")); }, 1000);

// mantém acordado no plano grátis do Render (dorme após 15 min sem acesso de fora)
if (process.env.RENDER_EXTERNAL_URL) setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL + "/saude").catch(() => {}), 10 * 60 * 1000);

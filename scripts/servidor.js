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

// ===== 22/12/2026: tarefas automáticas num processo separado, com vigia de memória =====
// O Render grátis tem 512 MB para tudo. Uma tarefa automática estourava a memória a cada ~6 min e derrubava o site (502).
// Agora cada tarefa roda em scripts/relogio-filho.js; se ele passar de LIM_FILHO MB, o vigia mata só ele e o site segue no ar.
const { spawn } = require("child_process");
const FILHOS = new Map(), FILA = [], LIM_FILHO = +process.env.LIM_FILHO_MB || 200;
function memFilho(pid) { try { const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync("/proc/" + pid + "/status", "utf8")); return m ? Math.round(+m[1] / 1024) : 0; } catch { return 0; } }
function rodaFilho(nome, caminho, metodo, corpo) {
  if (FILHOS.has(nome) || FILA.some(x => x[0] === nome)) return false;
  if (FILHOS.size) { if (FILA.length < 6) FILA.push([nome, caminho, metodo, corpo]); return true; } // uma tarefa de cada vez: as outras esperam na fila
  const p = spawn(process.execPath, ["--max-old-space-size=160", path.join(__dirname, "relogio-filho.js"), JSON.stringify({ caminho, metodo, corpo })], { stdio: ["ignore", "inherit", "inherit"], env: process.env });
  const info = { p, t: Date.now(), pico: 0 }; FILHOS.set(nome, info);
  const vigia = setInterval(() => { const mb = memFilho(p.pid); if (mb > info.pico) info.pico = mb; if (mb > LIM_FILHO) { console.log("[vigia] tarefa " + nome + " passou de " + LIM_FILHO + " MB (" + mb + " MB) — encerrada para o site não cair"); try { p.kill("SIGKILL"); } catch {} } }, 300);
  p.on("exit", (c, sig) => { clearInterval(vigia); FILHOS.delete(nome); const prox = FILA.shift(); if (prox) setTimeout(() => rodaFilho(...prox), 200); if (sig || c) console.log("[vigia] " + nome + " terminou", sig || c, "pico", info.pico, "MB"); });
  return true;
}
const ABERTAS = new Map(); let abertaN = 0;
async function atende(req, res) {
  req._hdr = {};
  if (String(req.url).startsWith("/api/")) { const id = ++abertaN; const uu = req.method + " " + String(req.url).replace(/([?&](k|token|key)=)[^&]+/g, "$1*").slice(0, 90), t0 = Date.now(), m0 = Math.round(process.memoryUsage().rss / 1e6);
    ABERTAS.set(id, { u: uu, t: t0 }); res.on("close", () => { ABERTAS.delete(id); const m1 = Math.round(process.memoryUsage().rss / 1e6), ms = Date.now() - t0; if (ms > 3000 || m1 - m0 > 40 || m1 > 250) console.log("[api]", uu, ms + "ms", m0 + "→" + m1 + "MB"); }); }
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
        { const h = String(req.headers.authorization || ""), t = h.startsWith("Bearer ") ? h.slice(7) : "", A = process.env.API_TOKEN, C = process.env.CRON_SECRET;
          if (!t || !((A && t === A) || (C && t === C))) { res.writeHead(401, { "Content-Type": "application/json" }); return res.end('{"error":{"code":"unauthorized","message":"Faça login."}}'); } }
        const ok = rodaFilho("relogio", "/api/ads", "POST", req.body);
        res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(ok ? { ok: true, emSegundoPlano: true } : { pulou: "rodada anterior ainda rodando" }));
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
    rodaFilho("cron" + c.path, c.path, "GET", null);
  }
  if (feitas.size > 500) feitas.clear();
}, 20000);

// 21/12/2026: puxa o Mercado Fone a cada 10 min sozinho (das 8h à meia-noite de Brasília), sem depender do site aberto
setInterval(() => {
  const h = (new Date().getUTCHours() + 21) % 24; if (h < 8) return;
  const tok = process.env.CRON_SECRET || process.env.API_TOKEN;
  rodaFilho("syncmf", "/api/crm?op=cron&sync=1&se=540", "GET", null);
}, 10 * 60 * 1000);

// registro de memória a cada minuto (aparece no Logs do Render) para achar o que pesa
// 22/12/2026: mede o CONTAINER inteiro (o Render mata em 512 MB somando tudo: site + tarefas + arquivos em /tmp + ffmpeg), não só o Node do site
function memContainer() { const rd = p => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } }, o = {};
  const cur = rd("/sys/fs/cgroup/memory.current") || rd("/sys/fs/cgroup/memory/memory.usage_in_bytes"); if (cur) o.total = Math.round(+cur.trim() / 1e6);
  const st = rd("/sys/fs/cgroup/memory.stat") || rd("/sys/fs/cgroup/memory/memory.stat"); for (const k of ["anon", "file", "shmem", "rss", "cache"]) { const m = new RegExp("^" + k + " (\\d+)", "m").exec(st); if (m) o[k] = Math.round(+m[1] / 1e6); }
  let procs = 0; try { for (const d of fs.readdirSync("/proc")) { if (!/^\d+$/.test(d)) continue; const m = /VmRSS:\s+(\d+)/.exec(rd("/proc/" + d + "/status")); if (m) { const mb = Math.round(+m[1] / 1024); procs += mb; if (mb > 40 && +d !== process.pid) o["p" + d + ":" + (rd("/proc/" + d + "/comm").trim() || "?")] = mb; } } } catch {}
  o.procs = procs; let tmp = 0; const anda = (p, n) => { if (n > 4) return; try { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) anda(q, n + 1); else try { tmp += fs.statSync(q).size; } catch {} } } catch {} }; anda(require("os").tmpdir(), 0); o.tmp = Math.round(tmp / 1e6); return o; }
setInterval(() => { const m = process.memoryUsage(); console.log("memoria MB", Math.round(m.rss / 1e6), "heap", Math.round(m.heapUsed / 1e6), "buffers", Math.round(m.arrayBuffers / 1e6), FILHOS.size ? "(em segundo plano: " + [...FILHOS.keys()].join(", ") + ")" : "", "| container", JSON.stringify(memContainer())); }, 60000);
setInterval(() => { const c = memContainer(); if ((c.total || 0) > 380) console.log("PICO container MB", JSON.stringify(c), "abertas:", [...ABERTAS.values()].map(a => a.u).join(" | ")); }, 5000);
// dedo-duro: memória passou de 300 MB → anota quais chamadas estão abertas (para achar o arquivo grande que estoura os 512 MB)
let picoAvisado = 0;
setInterval(() => { const m = process.memoryUsage(), mb = Math.round(m.rss / 1e6); if (mb < 300 || Date.now() - picoAvisado < 3000) return; picoAvisado = Date.now();
  console.log("PICO memoria MB", mb, "buffers", Math.round(m.arrayBuffers / 1e6), "abertas:", [...ABERTAS.values()].map(a => a.u + " (" + Math.round((Date.now() - a.t) / 1000) + "s)").join(" | ")); }, 1000);

// mantém acordado no plano grátis do Render (dorme após 15 min sem acesso de fora)
if (process.env.RENDER_EXTERNAL_URL) setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL + "/saude").catch(() => {}), 10 * 60 * 1000);

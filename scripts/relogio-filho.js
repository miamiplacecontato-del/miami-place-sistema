// 22/12/2026 (Render 512 MB): o relógio e a sincronização rodam AQUI, num processo separado do site.
// Se uma tarefa pesada estourar a memória, só este processo morre (o vigia do servidor.js mata acima do limite) — o site continua no ar.
// Uso (feito pelo servidor.js): node scripts/relogio-filho.js '<json {caminho, metodo, corpo}>'
const path = require("path");
const pedido = JSON.parse(process.argv[2] || "{}");
const tok = process.env.API_TOKEN || process.env.CRON_SECRET || ""; // 22/12: API_TOKEN primeiro (a CRON_SECRET só vale para /api/crm?op=cron)
const u = new URL(pedido.caminho || "/api/ads", "http://x");
const req = {
  method: pedido.metodo || "POST", url: u.pathname + u.search,
  headers: { authorization: "Bearer " + tok, host: process.env.RENDER_EXTERNAL_HOSTNAME || "localhost", "content-type": "application/json" },
  body: pedido.corpo || {}, socket: { remoteAddress: "127.0.0.1" }, connection: { remoteAddress: "127.0.0.1" },
  [Symbol.asyncIterator]: async function* () {}
};
let fim = null; const pronto = new Promise(r => fim = r);
const res = {
  statusCode: 200, headersSent: false, _h: {},
  setHeader(k, v) { this._h[k] = v; }, getHeader(k) { return this._h[k]; }, removeHeader(k) { delete this._h[k]; },
  writeHead(s, h) { this.statusCode = s; if (h) Object.assign(this._h, h); this.headersSent = true; return this; },
  write() { return true; }, end(x) { this.headersSent = true; fim(String(x || "").slice(0, 20000)); }, on() { return this; }, once() { return this; }
};
const arq = path.join(__dirname, "..", "api", path.basename(u.pathname) + ".js");
const t0 = Date.now();
setTimeout(() => { console.log("[relogio-filho] passou de 9 min, encerrando", u.pathname); process.exit(0); }, 540000).unref();
Promise.resolve().then(() => require(arq)(req, res)).catch(e => fim("erro: " + (e && e.message)))
  .then(() => pronto).then(r => { console.log("[relogio-filho]", (pedido.corpo && pedido.corpo.op) || u.search, res.statusCode, Math.round((Date.now() - t0) / 1000) + "s", r.slice(0, 160)); if (process.send) { try { process.send({ fim: r }, () => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); return; } catch (_) {} } process.exit(0); });

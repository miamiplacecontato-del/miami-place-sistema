// Servidor de produção fora da Vercel (Render, 19/12/2026): mesmas rotas, cabeçalhos e tarefas agendadas do vercel.json.
// As chaves vêm das variáveis de ambiente do serviço. Uso: node scripts/servidor.js
//
// 22/12/2026 (v746) — GERENTE + TRABALHADOR (o site não cai mais por memória):
// O Render grátis mata tudo em 512 MB. O Node do site ia inchando aos poucos (memória presa fora do JavaScript, que não volta)
// até 300 MB; somado com as tarefas automáticas passava de 512 → 502 para todo mundo.
// Agora: o GERENTE (este processo, leve) segura a porta, roda o relógio/sincronização em processos separados e vigia a memória.
// O site roda num TRABALHADOR. Quando ele passa de LIM_TRAB MB, o gerente liga um trabalhador novo, espera ele ficar pronto
// e só então desliga o velho (que termina os pedidos em andamento) → troca sem queda. Se o trabalhador cair, liga outro na hora.
// MALLOC_ARENA_MAX=2 em todos os processos: reduz a memória presa do Node no Linux.
const http = require("http"), fs = require("fs"), path = require("path"), cluster = require("cluster");
const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public"), PORT = +process.env.PORT || 3005;
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
if (process.env.RENDER_EXTERNAL_HOSTNAME && !process.env.VERCEL_PROJECT_PRODUCTION_URL) process.env.VERCEL_PROJECT_PRODUCTION_URL = process.env.RENDER_EXTERNAL_HOSTNAME;
const MB = () => Math.round(process.memoryUsage().rss / 1e6);

// um erro solto não derruba mais o processo (antes: 502 até o Render religar)
process.on("uncaughtException", e => console.error("erro solto:", e));
process.on("unhandledRejection", e => console.error("promessa sem tratamento:", e));

if (cluster.isPrimary) gerente(); else trabalhador();

// ======================================================================= GERENTE
function gerente() {
  const { spawn } = require("child_process");
  const LIM_TRAB = +process.env.LIM_TRAB_MB || 230, LIM_FILHO = +process.env.LIM_FILHO_MB || 200, ENV = { MALLOC_ARENA_MAX: "2" };

  // ----- tarefas automáticas num processo separado (scripts/relogio-filho.js), uma de cada vez, com vigia de memória
  const FILHOS = new Map(), FILA = [], ESPERAM = new Map(); // ESPERAM: nome da tarefa → [{w, id}] (22/12: pedido do site esperando a tarefa)
  function responde(nome, r) { const L = ESPERAM.get(nome) || []; ESPERAM.delete(nome); for (const x of L) { try { x.w.send({ tipo: "filhoFim", id: x.id, r }); } catch (_) {} } }
  function memPid(pid) { try { const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync("/proc/" + pid + "/status", "utf8")); return m ? Math.round(+m[1] / 1024) : 0; } catch { return 0; } }
  function rodaFilho(nome, caminho, metodo, corpo) {
    if (trocando) { responde(nome, { ok: false, ocupado: true }); return false; } // durante a troca de trabalhador não começa tarefa nova (memória livre para a troca)
    if (FILHOS.has(nome) || FILA.some(x => x[0] === nome)) return false;
    if (FILHOS.size) { if (FILA.length < 6) FILA.push([nome, caminho, metodo, corpo]); return true; }
    const p = spawn(process.execPath, ["--max-old-space-size=160", path.join(__dirname, "relogio-filho.js"), JSON.stringify({ caminho, metodo, corpo })], { stdio: ["ignore", "inherit", "inherit", "ipc"], env: { ...process.env, ...ENV } });
    const info = { p, t: Date.now(), pico: 0, r: null }; FILHOS.set(nome, info);
    p.on("message", m => { if (m && m.fim != null) info.r = m.fim; });
    const vigia = setInterval(() => { const mb = memPid(p.pid); if (mb > info.pico) info.pico = mb; if (mb > LIM_FILHO) { console.log("[vigia] tarefa " + nome + " passou de " + LIM_FILHO + " MB (" + mb + " MB) — encerrada para o site não cair"); try { p.kill("SIGKILL"); } catch {} } }, 300);
    p.on("exit", (c, sig) => { clearInterval(vigia); FILHOS.delete(nome); { let j = null; try { j = JSON.parse(info.r); } catch (_) {} responde(nome, j && typeof j === "object" ? j : { ok: !sig && !c, parado: !!(sig || c) || undefined }); } const prox = FILA.shift(); if (prox) setTimeout(() => rodaFilho(...prox), 200); if (sig || c) console.log("[vigia] " + nome + " terminou", sig || c, "pico", info.pico, "MB"); });
    return true;
  }

  // ----- trabalhador do site: liga, vigia e troca sem queda
  let atual = null, trocando = false, trabMB = 0, velhos = new Set();
  const PED = new Map(); // pid do trabalhador → Map(id → {u, t}) pedidos abertos (22/12: para achar o pedido que estoura a memória)
  const abertosDe = w => { const M = PED.get(w.process.pid); return M && M.size ? [...M.values()].map(a => a.u + " (" + Math.round((Date.now() - a.t) / 1000) + "s)").join(" | ") : "nenhum"; };
  cluster.setupPrimary({ execArgv: [...process.execArgv, "--max-old-space-size=" + (+process.env.TRAB_HEAP_MB || 220)] });
  function liga() {
    const w = cluster.fork(ENV); PED.set(w.process.pid, new Map());
    w.on("message", m => {
      if (!m || typeof m !== "object") return;
      if (m.tipo === "filho") { if (m.espera) { if (!ESPERAM.has(m.nome)) ESPERAM.set(m.nome, []); ESPERAM.get(m.nome).push({ w, id: m.espera }); } const foi = rodaFilho(m.nome, m.caminho, m.metodo, m.corpo); if (m.espera && !foi && !FILHOS.has(m.nome) && !FILA.some(x => x[0] === m.nome)) responde(m.nome, { ok: false, ocupado: true }); }
      if (m.tipo === "mem" && w === atual) trabMB = m.mb;
      if (m.tipo === "req") { const M = PED.get(w.process.pid); if (M) M.set(m.id, { u: m.u, t: Date.now() }); }
      if (m.tipo === "reqfim") { const M = PED.get(w.process.pid); if (M) M.delete(m.id); }
    });
    return w;
  }
  cluster.on("exit", (w, c, sig) => {
    const ab = abertosDe(w); PED.delete(w.process.pid); velhos.delete(w);
    if (w === atual) { console.log("[trabalhador] caiu (" + (sig || c) + ") — ligando outro na hora. Pedidos abertos: " + ab); atual = liga(); trocando = false; }
    else if (c || sig) console.log("[trabalhador] velho saiu (" + (sig || c) + "). Pedidos abertos: " + ab);
  });
  atual = liga();
  atual.once("listening", () => console.log("Sistema rodando na porta " + PORT + " (gerente + trabalhador)"));
  setInterval(() => {
    if (trocando || !atual) return;
    const mb = memPid(atual.process.pid) || trabMB; if (mb < LIM_TRAB) return;
    trocando = true; console.log("[trabalhador] chegou a " + mb + " MB — trocando por um novo sem derrubar o site. Pedidos abertos: " + abertosDe(atual));
    for (const [n, i] of FILHOS) { try { i.p.kill("SIGKILL"); } catch {} console.log("[vigia] " + n + " parada para a troca (roda de novo na próxima vez)"); } FILA.length = 0;
    const velho = atual, novo = liga();
    const desiste = setTimeout(() => { if (trocando) { console.log("[trabalhador] o novo não ficou pronto — mantendo o atual"); try { novo.kill("SIGKILL"); } catch {} trocando = false; } }, 90000);
    novo.once("listening", () => {
      clearTimeout(desiste); atual = novo; trabMB = 0; trocando = false;
      console.log("[trabalhador] novo pronto — desligando o velho (" + mb + " MB) depois dos pedidos em andamento");
      velhos.add(velho); try { velho.disconnect(); } catch {} setTimeout(() => { try { velho.kill("SIGKILL"); } catch {} }, 20000);
    });
  }, 5000);

  // ----- tarefas agendadas do vercel.json (horário UTC, como na Vercel)
  const feitas = new Set();
  function bate(campo, v) { return campo === "*" || campo.split(",").some(x => +x === v); }
  setInterval(() => {
    const d = new Date(), chave = d.toISOString().slice(0, 16);
    for (const c of CFG.crons || []) {
      const [mi, ho, dia, mes, sem] = c.schedule.split(/\s+/);
      if (!(bate(mi, d.getUTCMinutes()) && bate(ho, d.getUTCHours()) && bate(dia, d.getUTCDate()) && bate(mes, d.getUTCMonth() + 1) && bate(sem, d.getUTCDay()))) continue;
      const id = chave + c.path; if (feitas.has(id)) continue; feitas.add(id);
      rodaFilho("cron" + c.path, c.path, "GET", null);
    }
    if (feitas.size > 500) feitas.clear();
  }, 20000);

  // ✨ 27/12/2026: resposta pronta — cliente mandou mensagem, a IA já lê e deixa a sugestão escrita (não envia nada)
  setInterval(() => { require(path.join(ROOT, "api", "_responde.js")).tickGerente(ids => !FILHOS.has("respostas") && rodaFilho("respostas", "/api/crm", "POST", { op: "diana", acao: "prepara", ids })).catch(e => console.error("[respostas]", e.message)); }, 20000);

  // 21/12/2026: puxa o Mercado Fone a cada 10 min sozinho (das 8h à meia-noite de Brasília), sem depender do site aberto
  setInterval(() => { const h = (new Date().getUTCHours() + 21) % 24; if (h < 8) return; rodaFilho("syncmf", "/api/crm?op=cron&sync=1&se=540", "GET", null); }, 10 * 60 * 1000);

  // 22/12/2026 (Paulo: "aparecer na hora"): SENTINELA — a cada 1 min pergunta direto à API do Mercado Fone (≈0,1 s, sem n8n)
  // qual é a venda/OS/produto mais recente e quantos existem. Mudou alguma coisa → puxa tudo na hora (se=30 = no máx. 1 vez a cada 30 s).
  let marcaMf = null;
  const sentinela = async () => {
    const h = (new Date().getUTCHours() + 21) % 24, tk = (process.env.MERCADO_FONE_API_TOKEN || "").trim(); if (h < 8 || !tk) return;
    try {
      const um = async c => { const r = await fetch("https://app.mercadophone.tech/api.php?class=" + c + "&method=index", { method: "POST", signal: AbortSignal.timeout(10000), headers: { Authorization: tk, "Content-Type": "application/json" }, body: JSON.stringify({ page: 1, limit: 1, order: "id", direction: "desc" }) }); const j = await r.json(); const d = j && j.data; if (!d) throw new Error("sem dados"); return ((d.itens || [])[0] || {}).id + ":" + d.totalItens; };
      const m = (await Promise.all(["VendaApiController", "OrdemServicoApiController", "EstoqueApiController"].map(um))).join("|");
      if (marcaMf !== null && m !== marcaMf) { console.log("[sentinela] mudou no Mercado Fone (" + marcaMf + " → " + m + ") — puxando agora"); rodaFilho("syncmf", "/api/crm?op=cron&sync=1&se=30", "GET", null); setTimeout(() => rodaFilho("syncmf", "/api/crm?op=cron&sync=1&se=60", "GET", null), 90000); }
      marcaMf = m;
    } catch (e) { /* Mercado Fone fora: a rotina de 10 min cobre */ }
  };
  console.log("[sentinela] " + ((process.env.MERCADO_FONE_API_TOKEN || "").trim() ? "ligada (1 min)" : "SEM MERCADO_FONE_API_TOKEN — só a rotina de 10 min"));
  setTimeout(sentinela, 15000); setInterval(sentinela, 60 * 1000);

  // ----- registro de memória do CONTAINER inteiro a cada minuto (o Render mata em 512 MB somando tudo)
  function memContainer() { const rd = p => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } }, o = {};
    const cur = rd("/sys/fs/cgroup/memory.current") || rd("/sys/fs/cgroup/memory/memory.usage_in_bytes"); if (cur) o.total = Math.round(+cur.trim() / 1e6);
    const st = rd("/sys/fs/cgroup/memory.stat") || rd("/sys/fs/cgroup/memory/memory.stat"); for (const k of ["anon", "file"]) { const m = new RegExp("^" + k + " (\\d+)", "m").exec(st); if (m) o[k] = Math.round(+m[1] / 1e6); }
    o.gerente = MB(); o.trabalhador = (atual && memPid(atual.process.pid)) || trabMB; for (const [n, i] of FILHOS) o[n] = memPid(i.p.pid); return o; }
  setInterval(() => console.log("memoria MB", JSON.stringify(memContainer())), 60000);
  setInterval(() => { const c = memContainer(); if ((c.total || 0) > 420) console.log("PICO container MB", JSON.stringify(c));
    if ((c.total || 0) > 450) for (const v of velhos) { console.log("[trabalhador] container em " + c.total + " MB — desligando o velho na hora. Pedidos abertos: " + abertosDe(v)); try { v.kill("SIGKILL"); } catch {} velhos.delete(v); } }, 2000);

  // mantém acordado no plano grátis do Render (dorme após 15 min sem acesso de fora)
  if (process.env.RENDER_EXTERNAL_URL) setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL + "/saude").catch(() => {}), 10 * 60 * 1000);
}

// ======================================================================= TRABALHADOR (o site)
function trabalhador() {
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
  // 31/12/2026: ECONOMIA DE TRÁFEGO — o Render grátis dá 5 GB/mês e suspendeu tudo em 30/12. Antes a tela (2,5 MB) ia inteira e sem
  // comprimir a cada abertura. Agora: telas e respostas em texto vão comprimidas (gzip) e, se o aparelho já tem a versão atual, vai só um 304.
  const zlib = require("zlib"), crypto = require("crypto"), TEXTO = /^(text\/|application\/(json|manifest\+json|javascript)|image\/svg)/, GUARDA = new Map();
  const aceitaGzip = req => /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
  function arquivoPronto(p) { // {etag, gz}: calculado uma vez por arquivo (muda se o arquivo mudar)
    const st = fs.statSync(p), ch = st.size + ":" + st.mtimeMs, g = GUARDA.get(p); if (g && g.ch === ch) return g;
    const b = fs.readFileSync(p), n = { ch, etag: 'W/"' + crypto.createHash("sha1").update(b).digest("base64url") + '"', gz: TEXTO.test(TYPES[path.extname(p).toLowerCase()] || "") && b.length > 1024 ? zlib.gzipSync(b, { level: 9 }) : null };
    GUARDA.set(p, n); return n;
  }
  function comprimeResposta(req, res) { // respostas prontas da /api (JSON/HTML), sem mexer em mídia, pedaços (Range) nem envio aos poucos
    const fim = res.end;
    res.end = function (corpo, ...resto) {
      res.end = fim;
      const txt = typeof corpo === "string" || Buffer.isBuffer(corpo);
      if (!txt || typeof resto[0] === "string" || res.headersSent || res.statusCode !== 200 || req.method === "HEAD" || !aceitaGzip(req) || res.getHeader("Content-Encoding") || !TEXTO.test(String(res.getHeader("Content-Type") || "")) || Buffer.byteLength(corpo) < 1024) return fim.call(res, corpo, ...resto);
      zlib.gzip(corpo, { level: 6 }, (e, z) => {
        if (res.destroyed) return;
        if (!e) { res.setHeader("Content-Encoding", "gzip"); res.setHeader("Vary", "Accept-Encoding"); res.setHeader("Content-Length", z.length); }
        fim.call(res, e ? corpo : z, ...resto);
      });
      return res;
    };
  }
  const ABERTAS = new Map(); let abertaN = 0;
  async function atende(req, res) {
    req._hdr = {};
    if (String(req.url).startsWith("/api/")) { const id = ++abertaN; const uu = req.method + " " + String(req.url).replace(/([?&](k|token|key)=)[^&]+/g, "$1*").slice(0, 90), t0 = Date.now(), m0 = MB();
      ABERTAS.set(id, { u: uu, t: t0 }); try { process.send && process.send({ tipo: "req", id, u: uu }); } catch (_) {} res.on("close", () => { ABERTAS.delete(id); try { process.send && process.send({ tipo: "reqfim", id }); } catch (_) {} const m1 = MB(), ms = Date.now() - t0; if (ms > 3000 || m1 - m0 > 30) console.log("[api]", uu, ms + "ms", m0 + "→" + m1 + "MB"); }); }
    let u = new URL(req.url, "http://x");
    if (u.pathname === "/saude") { res.writeHead(200); return res.end("ok"); }
    u = rota(req, u);
    req.url = u.pathname + u.search;
    for (const [k, v] of Object.entries(req._hdr)) res.setHeader(k, v);
    if (u.pathname.startsWith("/api/")) {
      comprimeResposta(req, res);
      // 22/12/2026: a atualização com o Mercado Fone pedida pelo site/app (GET /api/crm?op=cron&sync=1) roda na tarefa separada do gerente.
      // Antes rodava aqui dentro: o trabalhador pulava de ~100 para 300+ MB e o Render (512 MB) derrubava tudo (502). O pedido espera o fim e devolve o resultado.
      if (req.method === "GET" && u.pathname === "/api/crm" && u.searchParams.get("op") === "cron" && u.searchParams.get("sync") === "1" && process.send) {
        if (!(await require(path.join(ROOT, "api", "_lib.js")).requireAuth(req, res))) return;
        const id = Math.random().toString(36).slice(2), qs = new URLSearchParams({ op: "cron", sync: "1" }); if (u.searchParams.get("se")) qs.set("se", String(+u.searchParams.get("se") || 0));
        const r = await new Promise(ok => { const fim = m => { if (m && m.tipo === "filhoFim" && m.id === id) { process.off("message", fim); clearTimeout(t); ok(m.r); } }, t = setTimeout(() => { process.off("message", fim); ok({ ok: false, demorou: true }); }, 150000);
          process.on("message", fim); process.send({ tipo: "filho", nome: "syncmf", caminho: "/api/crm?" + qs, metodo: "GET", espera: id }); });
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(JSON.stringify(r || { ok: false }));
      }
      // relógio (POST /api/ads {op:"relogio"}, a cada 2 min pelo banco): só com a chave; roda no processo separado do gerente
      if (req.method === "POST" && u.pathname === "/api/ads") {
        const ch = []; for await (const c of req) ch.push(c); const raw = Buffer.concat(ch).toString("utf8");
        try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = raw; }
        if (req.body && req.body.op === "relogio") {
          const h = String(req.headers.authorization || ""), t = h.startsWith("Bearer ") ? h.slice(7) : "", A = process.env.API_TOKEN, C = process.env.CRON_SECRET;
          if (!t || !((A && t === A) || (C && t === C))) { res.writeHead(401, { "Content-Type": "application/json" }); return res.end('{"error":{"code":"unauthorized","message":"Faça login."}}'); }
          // 26/12/2026: a fila da DIANA roda num processo só dela (junto com as outras tarefas ele estourava a memória e morria entre o texto e o áudio)
          process.send({ tipo: "filho", nome: "diana", caminho: "/api/crm", metodo: "POST", corpo: { op: "diana", acao: "tick", maxMs: 75000 } });
          process.send({ tipo: "filho", nome: "relogio", caminho: "/api/ads", metodo: "POST", corpo: { ...req.body, semDiana: true } });
          res.writeHead(200, { "Content-Type": "application/json" }); return res.end('{"ok":true,"emSegundoPlano":true}');
        }
      }
      const f = path.join(ROOT, "api", path.basename(u.pathname).replace(/\.js$/, "") + ".js");
      if (!fs.existsSync(f) || path.basename(f).startsWith("_")) { res.writeHead(404); return res.end(); }
      try { return await require(f)(req, res); } catch (e) { console.error(u.pathname, e); if (!res.headersSent) res.writeHead(500); return res.end("erro"); }
    }
    let p = path.normalize(path.join(PUB, decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname)));
    if (p.startsWith(PUB) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
    if (!p.startsWith(PUB) || !fs.existsSync(p)) { const h = p + ".html"; if (h.startsWith(PUB) && fs.existsSync(h)) p = h; else { res.writeHead(404); return res.end("404"); } }
    const g = arquivoPronto(p);
    res.setHeader("ETag", g.etag); if (!res.getHeader("Cache-Control")) res.setHeader("Cache-Control", "no-cache"); // no-cache = pergunta se mudou; se não mudou, 304 (sem baixar)
    if (g.gz) res.setHeader("Vary", "Accept-Encoding");
    if (String(req.headers["if-none-match"] || "").split(/\s*,\s*/).some(x => x.replace(/^W\//, "") === g.etag.replace(/^W\//, ""))) { res.writeHead(304); return res.end(); }
    res.setHeader("Content-Type", TYPES[path.extname(p).toLowerCase()] || "application/octet-stream");
    if (g.gz && aceitaGzip(req)) { res.writeHead(200, { "Content-Encoding": "gzip", "Content-Length": g.gz.length }); return res.end(req.method === "HEAD" ? undefined : g.gz); }
    res.writeHead(200);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(p).pipe(res);
  }
  const srv = http.createServer((req, res) => atende(req, res).catch(e => { console.error(e); try { res.writeHead(500); res.end("erro"); } catch {} }));
  srv.requestTimeout = 300000; srv.headersTimeout = 305000; srv.keepAliveTimeout = 5000;
  srv.listen(PORT);
  // ⏰ 26/12/2026: mensagens agendadas pelos vendedores — confere a cada 30 s (leve: 1 conexão rápida no banco)
  setInterval(() => { require(path.join(ROOT, "api", "_agenda.js")).tickProducao().then(r => { if (r && (r.enviadas || r.erros)) console.log("[agenda]", JSON.stringify(r)); }).catch(e => console.error("[agenda]", e.message)); }, 30000);
  // avisa o gerente quanto está usando (vale também fora do Linux) e marca pedidos pesados abertos
  setInterval(() => { try { process.send({ tipo: "mem", mb: MB() }); } catch {} }, 5000);
  let avisado = 0;
  setInterval(() => { const mb = MB(); if (mb < 200 || Date.now() - avisado < 30000) return; avisado = Date.now(); console.log("[trabalhador] " + mb + " MB, pedidos abertos:", [...ABERTAS.values()].map(a => a.u + " (" + Math.round((Date.now() - a.t) / 1000) + "s)").join(" | ") || "nenhum"); }, 2000);
}

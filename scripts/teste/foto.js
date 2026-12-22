// FOTO + TESTE de uma tela no servidor local (banco Supabase real, Redis falso, Meta falsa).
// Uso (na pasta gerencia-app):  node scripts/teste/foto.js "<js que abre a tela>" nome.png [largura] ["<js extra que devolve um resultado>"]
// Variáveis: DC_REAL=1 usa o DataCrazy de verdade (só leitura) · ESPERA=ms depois de abrir. Fotos e perfis do Chrome ficam em %TEMP%/miami-teste.
const { spawn } = require("child_process"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const APP = path.resolve(__dirname, "../.."), SP = path.join(require("os").tmpdir(), "miami-teste"), E = {}; fs.mkdirSync(SP, { recursive: true });
for (const f of [APP + "/.env.segredos"].filter(x => fs.existsSync(x))) for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) E[m[1]] = m[2].replace(/^["']|["']$/g, "") }
const SEC = "segredo-teste", PORT = 3095, HOST = process.env.HOST || "diana.teste"; // HOST=miamiphone.teste abre como site do Miami Phone
if (!fs.existsSync(SP + "/ui-db.json")) fs.writeFileSync(SP + "/ui-db.json", "{}");
const srv = spawn("node", [APP + "/scripts/dev.js"], { cwd: APP, env: { ...process.env, APP_PASSWORD: "teste", SESSION_SECRET: SEC, DEV_DB_FILE: SP + "/ui-db.json", PORT: String(PORT), DATACRAZY_API_TOKEN: process.env.DC_REAL ? E.DATACRAZY_API_TOKEN : "token-invalido-teste", SUPABASE_DB_URL: E.SUPABASE_DB_URL, GEMINI_API_KEYS: "", META_ACCESS_TOKEN: "falso-teste", SEM_SYNC: "1" }, stdio: ["ignore", "ignore", fs.openSync(SP + "/foto-srv.log", "w")] });
const ck = crypto.createHmac("sha256", SEC).update("gerencia-sucesso-v1:gerente").digest("hex");
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP " + HOST + " 127.0.0.1", "--remote-debugging-port=9415", "--user-data-dir=" + path.join(SP, "chrf" + Date.now()), "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let ws; for (let i = 0; i < 60; i++) { try { const l = await (await fetch("http://127.0.0.1:9415/json")).json(); const p = l.find(x => x.type === "page"); if (p) { ws = p.webSocketDebuggerUrl; break; } } catch (_) {} await sleep(250); }
  const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r); let id = 0; const pend = {}, erros = [];
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === "Runtime.exceptionThrown") erros.push(String(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text).slice(0, 300)); };
  const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; sock.send(JSON.stringify({ id: i, method, params })); });
  await cmd("Runtime.enable"); await cmd("Page.enable"); await cmd("Network.enable");
  const W = +process.argv[4] || 1280; await cmd("Emulation.setDeviceMetricsOverride", { width: W, height: 900, deviceScaleFactor: 1, mobile: W < 600 });
  let valorCk = ck;
  // COMO_CRM=Nome: entra como vendedor do tipo "crm" (cria o acesso e faz o login de verdade) em vez de gerente
  if (process.env.COMO_CRM) {
    const base = "http://127.0.0.1:" + PORT, J = (u, m, b, c) => fetch(base + u, { method: m, headers: { "Content-Type": "application/json", cookie: c || "" }, body: b ? JSON.stringify(b) : undefined });
    const pega = r => (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map(x => x.split(";")[0]).join("; ");
    for (let i = 0; i < 40; i++) { try { await fetch(base + "/api/auth"); break; } catch (_) { await sleep(500); } }
    const gc = pega(await J("/api/auth", "POST", { senha: "teste" })), cr = await (await J("/api/auth?acesso=1", "POST", { op: "criar", nome: process.env.COMO_CRM, tipo: "crm" }, gc)).json();
    const lr = await J("/api/auth", "POST", { senha: cr.senha }); valorCk = pega(lr).replace(/^gs_sess=/, "");
    console.log("entrou como vendedor crm:", process.env.COMO_CRM);
  }
  await cmd("Network.setCookie", { name: "gs_sess", value: valorCk, domain: HOST, path: "/", httpOnly: true });
  const ev = async x => { const r = await cmd("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); return r.result.result ? r.result.result.value : r.result; };
  await cmd("Page.navigate", { url: `http://${HOST}:${PORT}/` }); await sleep(6000);
  await ev(`try{document.getElementById("splash")&&document.getElementById("splash").remove()}catch(_){}; ${process.argv[2]}; 1`);
  await sleep(+process.env.ESPERA || 9000);
  // SALVAR=caminho: se o JS extra devolver "b64:<base64>", grava o arquivo (ex.: o MP4 gerado na tela)
  if (process.argv[5]) { const x = await ev(process.argv[5]); if (process.env.SALVAR && typeof x === "string" && x.startsWith("b64:")) { fs.writeFileSync(process.env.SALVAR, Buffer.from(x.slice(4), "base64")); console.log("salvo:", process.env.SALVAR); } else console.log("extra:", JSON.stringify(x).slice(0, 1500)); await sleep(2500); }
  const r = await cmd("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SP, process.argv[3]), Buffer.from(r.result.data, "base64"));
  console.log("foto:", path.join(SP, process.argv[3]), "| erros JS:", erros.length ? erros : "nenhum");
  sock.close(); chrome.kill(); srv.kill(); process.exit(0);
})().catch(e => { console.error("FALHOU", e); chrome.kill(); srv.kill(); process.exit(1); });

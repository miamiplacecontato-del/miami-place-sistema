// TESTE DO ACESSO "SÓ CRM": sobe o servidor local, cria um vendedor do tipo crm, entra com a senha dele e confere de verdade
// o que o servidor LIBERA (conversas) e o que RECUSA (caixa, vendas, estoque, preços, anúncios, acessos…).
// Uso: node scripts/teste/acesso-crm.js   (roda sozinho dentro do publicar.js)
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const APP = path.resolve(__dirname, "../.."), PORT = 3096, B = "http://127.0.0.1:" + PORT;
const dbf = path.join(os.tmpdir(), "acesso-crm-db-" + Date.now() + ".json"); fs.writeFileSync(dbf, "{}");
const srv = spawn("node", [APP + "/scripts/dev.js"], { cwd: APP, env: { ...process.env, APP_PASSWORD: "teste", SESSION_SECRET: "segredo-teste-crm", DEV_DB_FILE: dbf, PORT: String(PORT), MOCK_MCP: "1" }, stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cookieDe = r => (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map(c => c.split(";")[0]).join("; ");
let falhas = 0;
const ok = (c, nome, extra) => { if (c) console.log("✓ " + nome); else { falhas++; console.error("✗ " + nome + (extra ? " → " + extra : "")); } };
(async () => {
  for (let i = 0; i < 40; i++) { try { await fetch(B + "/api/auth"); break; } catch (_) { await sleep(500); } }
  const post = (u, cookie, body) => fetch(B + u, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body || {}) });
  const get = (u, cookie) => fetch(B + u, { headers: { cookie } });
  // gerente entra e cria o vendedor CRM
  const lg = await post("/api/auth", "", { senha: "teste" }); const ger = cookieDe(lg);
  ok(lg.ok && ger, "gerente entra");
  const cr = await (await post("/api/auth?acesso=1", ger, { op: "criar", nome: "Vendedor Teste", tipo: "crm" })).json();
  ok(cr.usuario && cr.usuario.tipo === "crm" && cr.senha, "criar acesso tipo crm", JSON.stringify(cr).slice(0, 160));
  const l2 = await post("/api/auth", "", { senha: cr.senha }); const j2 = await l2.json(); const ck = cookieDe(l2);
  ok(l2.ok && j2.tipo === "crm" && j2.nome === "Vendedor Teste", "vendedor crm entra e a sessão diz tipo=crm", JSON.stringify(j2).slice(0, 160));
  const se = await (await get("/api/auth", ck)).json(); ok(se.tipo === "crm", "sessão (GET /api/auth) devolve tipo crm");
  // o que NÃO pode (tem que dar 403 so_crm)
  const NAO = [["GET", "/api/caixa"], ["GET", "/api/crm"], ["POST", "/api/crm", { op: "mp", v: "vendas" }], ["GET", "/api/db"], ["GET", "/api/seed"], ["GET", "/api/nota"],
    ["GET", "/api/ads?op=precos_salva"], ["GET", "/api/ads?op=meta_conta"], ["GET", "/api/ads?op=ia_licao"], ["GET", "/api/ads?op=relogio"], ["POST", "/api/ads", { op: "precos_salva" }],
    ["GET", "/api/dc?op=waha_cfg"], ["POST", "/api/dc?op=wfollow_auto", { ligado: true }], ["GET", "/api/dc?op=meta_cfg"], ["GET", "/api/dc?op=conect_cfg"], ["GET", "/api/tool"], ["POST", "/api/tool", { op: "liga" }],
    ["POST", "/api/auth?acesso=1", { op: "listar" }]];
  for (const [m, u, b] of NAO) {
    const r = m === "GET" ? await get(u, ck) : await post(u, ck, b);
    const j = await r.json().catch(() => ({})); const cod = j.error && j.error.code;
    ok(r.status === 403, "RECUSA " + m + " " + u + (b ? " " + b.op || "" : ""), "status " + r.status + " " + cod);
  }
  // o que PODE (qualquer coisa MENOS 401/403: pode dar erro de dado no ambiente de teste, mas não pode ser bloqueado)
  const SIM = [["GET", "/api/conversas"], ["GET", "/api/dc?op=wconvs&take=5"], ["GET", "/api/dc?op=pulso"], ["GET", "/api/dc?op=pipes"], ["GET", "/api/dc?op=ficha&tel=5512999999999"],
    ["GET", "/api/ads?op=ia_sugestao&id=x"], ["GET", "/api/ads?op=ia_fases&ids=x"], ["GET", "/api/ads?op=precos"], ["GET", "/api/midia?op=blob"], ["POST", "/api/dc?op=wsend&chat=000@c.us", { texto: "" }], ["POST", "/api/dc?op=nativo", { tool: "DATACRAZY_pipeline_list" }], ["GET", "/api/dc?op=ficha&tel=5512999999999"]];
  for (const [m, u, b] of SIM) {
    const r = m === "GET" ? await get(u, ck) : await post(u, ck, b);
    ok(r.status !== 403 && r.status !== 401, "LIBERA " + m + " " + u, "status " + r.status);
  }
  // FOTO E ÁUDIO (03/12): o vendedor tem que conseguir mandar. Conversa inventada: a rota aceita a permissão e para na validação ("Conversa inválida"), sem mandar nada a ninguém.
  // (Bug que isso pega: depois de cortar o DataCrazy a rota recusava todo envio de mídia com "chave do DataCrazy não configurada" — 503.)
  for (const [nome, corpo] of [["foto", { conv: "w:123@invalido", tipo: "IMAGE", mime: "image/jpeg", b64: "/9j/AAAA" }], ["áudio", { conv: "w:123@invalido", tipo: "AUDIO", mime: "audio/ogg", b64: "T2dnUwAA" }]]) {
    const r = await post("/api/midia", ck, corpo), j = await r.json().catch(() => ({}));
    ok(r.status === 400 && /inv[áa]lida/i.test(JSON.stringify(j)), "vendedor crm consegue mandar " + nome + " (passa pela permissão e valida a conversa)", r.status + " " + JSON.stringify(j).slice(0, 120));
  }
  // bloqueado de verdade: gerente bloqueia e o crm perde o acesso
  srv.kill(); try { fs.unlinkSync(dbf); } catch (_) {}
  if (falhas) { console.error("\n" + falhas + " falha(s) no acesso CRM — NÃO publicar."); process.exit(1); }
  console.log("\nAcesso CRM ok: libera as conversas e recusa o resto."); process.exit(0);
})().catch(e => { console.error("FALHOU", e); try { srv.kill(); } catch (_) {} process.exit(1); });

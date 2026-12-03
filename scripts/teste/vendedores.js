// TESTE "CADA LEAD NA TELA DE QUEM ATENDE" (regra do Paulo, 03/12/2026). Só LÊ o banco real.
// Gerente vê tudo; vendedor SÓ CRM vê os leads sem dono, os dele e os que o Paulo atende; o que outro vendedor atende SOME.
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const APP = path.resolve(__dirname, "../.."), PORT = 3097, B = "http://127.0.0.1:" + PORT;
const E = {}; try { for (const l of fs.readFileSync(APP + "/.env.segredos", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) E[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch (_) {}
if (!E.SUPABASE_DB_URL && !process.env.SUPABASE_DB_URL) { console.log("(sem SUPABASE_DB_URL: teste dos vendedores pulado)"); process.exit(0); }
const dbf = path.join(os.tmpdir(), "vend-db-" + Date.now() + ".json"); fs.writeFileSync(dbf, "{}");
const srv = spawn("node", [APP + "/scripts/dev.js"], { cwd: APP, env: { ...process.env, SUPABASE_DB_URL: E.SUPABASE_DB_URL || process.env.SUPABASE_DB_URL, APP_PASSWORD: "teste", SESSION_SECRET: "segredo-vend", DEV_DB_FILE: dbf, PORT: String(PORT) }, stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cookieDe = r => (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map(c => c.split(";")[0]).join("; ");
let falhas = 0; const ok = (c, nome, extra) => { if (c) console.log("✓ " + nome); else { falhas++; console.error("✗ " + nome + (extra ? " → " + extra : "")); } };
const prim = s => String(s || "").trim().toLowerCase().split(/\s+/)[0];
(async () => {
  for (let i = 0; i < 40; i++) { try { await fetch(B + "/api/auth"); break; } catch (_) { await sleep(500); } }
  const post = (u, ck, b) => fetch(B + u, { method: "POST", headers: { "Content-Type": "application/json", cookie: ck }, body: JSON.stringify(b || {}) });
  const ger = cookieDe(await post("/api/auth", "", { senha: "teste" }));
  const entra = async nome => { const cr = await (await post("/api/auth?acesso=1", ger, { op: "criar", nome, tipo: "crm" })).json(); return cookieDe(await post("/api/auth", "", { senha: cr.senha })); };
  const lia = await entra("Lia"), luiz = await entra("Luiz");
  const lista = async ck => (await (await fetch(B + "/api/dc?op=wconvs&take=100", { headers: { cookie: ck } })).json()).data || [];
  const G = await lista(ger), L = await lista(lia), U = await lista(luiz);
  ok(G.length >= 20, "gerente vê as conversas todas", G.length);
  const donos = c => (c.attendants || []).map(a => a.name).filter(n => prim(n) && prim(n) !== "miami");
  const dele = (c, eu) => { const d = donos(c); return !d.length || d.some(n => [prim(eu), "paulo"].includes(prim(n))); };
  const gId = new Set(G.map(c => c.id));
  ok(L.every(c => dele(c, "Lia")), "Lia só vê sem dono, as dela e as do Paulo", L.filter(c => !dele(c, "Lia")).slice(0, 2).map(c => c.name + " " + donos(c)).join(" | "));
  ok(U.every(c => dele(c, "Luiz")), "Luiz só vê sem dono, as dele e as do Paulo");
  const deOutro = G.filter(c => !dele(c, "Lia") && donos(c).length);
  ok(deOutro.length >= 1, "existem leads de outro vendedor para testar (sumir da Lia)", deOutro.length);
  ok(deOutro.every(c => !L.some(x => x.id === c.id)), "o lead que o Luiz atende SOME da tela da Lia");
  const dePaulo = G.filter(c => donos(c).some(n => prim(n) === "paulo") && !donos(c).some(n => prim(n) === "lia"));
  ok(!dePaulo.length || dePaulo.every(c => L.some(x => x.id === c.id)), "o que o Paulo atende continua aparecendo para a Lia", dePaulo.filter(c => !L.some(x => x.id === c.id)).slice(0, 3).map(c => c.name + " [" + donos(c) + "]").join(" | "));
  const semDono = G.filter(c => !donos(c).length);
  ok(!semDono.length || semDono.slice(0, 5).every(c => L.some(x => x.id === c.id) || G.indexOf(c) >= 100), "lead sem dono aparece para todos");
  const fu = async ck => ((await (await fetch(B + "/api/dc?op=wfollow", { headers: { cookie: ck } })).json()).itens || []);
  const FG = await fu(ger), FL = await fu(lia);
  ok(FL.length <= FG.length && FL.every(i => dele({ attendants: String(i.vendedor || "").split(",").map(name => ({ name: name.trim() })) }, "Lia")), "Follow-up também respeita o dono", FG.length + " vs " + FL.length);
  srv.kill(); try { fs.unlinkSync(dbf); } catch (_) {}
  if (falhas) { console.error("\n" + falhas + " falha(s) na separação por vendedor — NÃO publicar."); process.exit(1); }
  console.log("\nSeparação por vendedor ok."); process.exit(0);
})().catch(e => { console.error("FALHOU", e); try { srv.kill(); } catch (_) {} process.exit(1); });

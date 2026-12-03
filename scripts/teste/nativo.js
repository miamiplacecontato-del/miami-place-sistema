// TESTE DO CRM NATIVO (sem DataCrazy): funis, negócios, ficha do cliente, busca, vendedores e motivos — tudo do banco da DIANA.
// Só LÊ o banco real (nada de mover/ganhar negócio de verdade: isso dispara automações para clientes). Escritas são testadas só nos erros.
// Uso: node scripts/teste/nativo.js   (roda sozinho dentro do publicar.js)
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const APP = path.resolve(__dirname, "../.."), PORT = 3098, B = "http://127.0.0.1:" + PORT;
const E = {}; try { for (const l of fs.readFileSync(APP + "/.env.segredos", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) E[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch (_) {}
if (!E.SUPABASE_DB_URL && !process.env.SUPABASE_DB_URL) { console.log("(sem SUPABASE_DB_URL: teste do CRM nativo pulado)"); process.exit(0); }
const dbf = path.join(os.tmpdir(), "nativo-db-" + Date.now() + ".json"); fs.writeFileSync(dbf, "{}");
const srv = spawn("node", [APP + "/scripts/dev.js"], { cwd: APP, env: { ...process.env, SUPABASE_DB_URL: E.SUPABASE_DB_URL || process.env.SUPABASE_DB_URL, APP_PASSWORD: "teste", SESSION_SECRET: "segredo-nativo", DEV_DB_FILE: dbf, PORT: String(PORT), DATACRAZY_API_TOKEN: "deve-ser-ignorado" }, stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let falhas = 0; const ok = (c, nome, extra) => { if (c) console.log("✓ " + nome); else { falhas++; console.error("✗ " + nome + (extra ? " → " + extra : "")); } };
(async () => {
  for (let i = 0; i < 40; i++) { try { await fetch(B + "/api/auth"); break; } catch (_) { await sleep(500); } }
  const lg = await fetch(B + "/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ senha: "teste" }) });
  const ck = lg.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const get = u => fetch(B + u, { headers: { cookie: ck } }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));
  const tool = (t, a) => fetch(B + "/api/dc?op=nativo", { method: "POST", headers: { cookie: ck, "Content-Type": "application/json" }, body: JSON.stringify({ tool: t, args: a || {} }) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));

  const P = await get("/api/dc?op=pipes");
  ok(P.s === 200 && Array.isArray(P.j) && P.j.length >= 2 && P.j.every(p => p.id && p.name && Array.isArray(p.stages)), "funis com etapas (pipes)", JSON.stringify(P.j).slice(0, 120));
  const pip = (P.j || []).find(p => p.stages.length >= 3) || (P.j || [])[0], st = pip && pip.stages[0];
  const pl = await tool("DATACRAZY_pipeline_list"); ok(pl.s === 200 && pl.j.data.length === P.j.length, "pipeline_list bate com pipes");
  const sl = await tool("DATACRAZY_pipeline_stage_list", { pipelineId: pip.id }); ok(sl.s === 200 && sl.j.data.length === pip.stages.length, "pipeline_stage_list");
  const at = await tool("DATACRAZY_attendant_list"); ok(at.s === 200 && at.j.data.length >= 3 && at.j.data.every(a => a.userId && a.name), "lista de vendedores", JSON.stringify(at.j).slice(0, 120));
  const lr = await tool("DATACRAZY_loss_reason_list"); ok(lr.s === 200 && lr.j.data.length >= 3, "motivos de perda");
  // uma etapa com negócios de verdade
  let lista = null, bizX = null;
  for (const p of P.j) for (const e of p.stages) { if (lista) break; const r = await tool("DATACRAZY_business_list_by_stage", { stageId: e.id, limit: 5 }); if (r.j && r.j.data && r.j.data.length) { lista = r.j; bizX = r.j.data[0]; } }
  ok(lista && lista.count >= 1 && bizX && bizX.id && bizX.status === "in_process" && bizX.stageId && bizX.leadName, "negócios de uma etapa (formato da tela)", JSON.stringify(bizX).slice(0, 160));
  const vazio = await tool("DATACRAZY_business_list_by_stage", { stageId: "etapa-que-nao-existe", limit: 5 }); ok(vazio.s === 200 && vazio.j.count === 0, "etapa inexistente volta vazia, sem erro");
  // ficha de um cliente real
  const tel = bizX && String(bizX.leadId).replace(/\D/g, "");
  const F = tel ? await get("/api/dc?op=ficha&tel=" + tel) : { s: 0 };
  ok(F.s === 200 && F.j.lead && F.j.lead.id && F.j.lead.name && F.j.lead.phone && Array.isArray(F.j.biz) && F.j.biz.length >= 1, "ficha do cliente (lead + negócios)", F.s + " " + JSON.stringify(F.j).slice(0, 200));
  const F2 = tel ? await get("/api/dc?op=ficha&id=" + F.j.lead.id) : { s: 0 }; ok(F2.s === 200 && F2.j.lead.id === F.j.lead.id, "ficha abre também pelo id do cliente");
  ok(F.j && F.j.biz.some(b => ["in_process", "won", "lost"].includes(b.status) && b.stageId), "negócios da ficha com situação e etapa");
  const F404 = await get("/api/dc?op=ficha&tel=5500000000099"); ok(F404.s === 404, "cliente que não existe → 404 claro", F404.s);
  // busca
  const nome = F.j && F.j.lead.name.split(/\s+/)[0];
  const b1 = await tool("DATACRAZY_lead_list", { search: tel.slice(-9), limit: 5 }); ok(b1.s === 200 && b1.j.data.some(x => String(x.id).endsWith(tel.slice(-8))), "busca por telefone", JSON.stringify(b1.j).slice(0, 140));
  if (nome && nome.length >= 3) { const b2 = await tool("DATACRAZY_lead_list", { search: nome, limit: 10 }); ok(b2.s === 200 && b2.j.data.length >= 1, "busca por nome"); }
  // escritas: só os caminhos de erro (nada de mexer em negócio real)
  const m1 = await tool("DATACRAZY_business_move_stage", { id: 999999999, destinationStageId: st.id }); ok(m1.s === 400 && /não encontrado/i.test(m1.j.error.message), "mover negócio que não existe → erro claro", m1.s + " " + JSON.stringify(m1.j).slice(0, 120));
  const m2 = await tool("DATACRAZY_business_move_stage", { id: bizX.id, destinationStageId: "etapa-falsa" }); ok(m2.s === 400, "mover para etapa inválida → erro", m2.s);
  const m3 = await tool("DATACRAZY_business_lose", { id: 999999999, lossReasonId: "Preço" }); ok(m3.s === 400, "perder negócio que não existe → erro", m3.s);
  const m4 = await tool("DATACRAZY_business_create", { leadId: tel, stageId: "etapa-falsa" }); ok(m4.s === 400, "criar negócio em etapa inválida → erro", m4.s);
  const x = await tool("DATACRAZY_conversation_list", {}); ok(x.s === 410 && /desligado|não existe mais/i.test(x.j.error.message), "ferramenta do DataCrazy que sumiu → 410 claro", x.s);
  // o DataCrazy está mesmo desligado (mesmo com chave no ambiente)
  const dc = await get("/api/dc?op=quadro&pipe=00000000-0000-0000-0000-000000000000"); ok(dc.s >= 400, "rota antiga do DataCrazy não responde mais", dc.s);
  srv.kill(); try { fs.unlinkSync(dbf); } catch (_) {}
  if (falhas) { console.error("\n" + falhas + " falha(s) no CRM nativo — NÃO publicar."); process.exit(1); }
  console.log("\nCRM nativo ok (sem DataCrazy)."); process.exit(0);
})().catch(e => { console.error("FALHOU", e); try { srv.kill(); } catch (_) {} process.exit(1); });

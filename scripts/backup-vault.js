// BACKUP COMPLETO no segundo cérebro: código (git archive do HEAD) + banco Supabase + Redis + LEIA-ME.
// Uso: node scripts/backup-vault.js [vNNN] ["o que mudou"]   → SEGUNDO CEREBRO\Backups\AAAA-MM-DD Backup completo Miami Phone e DIANA (vNNN)
// Lê SUPABASE_DB_URL e UPSTASH_REDIS_REST_* do .env.segredos. Sem senhas no backup.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), { execSync } = require("child_process");
const APP = path.resolve(__dirname, "..");
for (const l of fs.readFileSync(path.join(APP, ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, ""); }
const ver = process.argv[2] || (fs.readFileSync(path.join(APP, "public/sw.js"), "utf8").match(/gs-shell-(v\d+)/) || [])[1] || "v?", oque = process.argv[3] || "";
const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const D = path.join(process.env.VAULT || "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO", "Backups", `${dia} Backup completo Miami Phone e DIANA (${ver})`);
(async () => {
  fs.mkdirSync(D, { recursive: true });
  execSync(`git archive --format=zip -o "${path.join(D, "codigo-gerencia-app.zip")}" HEAD`, { cwd: APP });
  const B = require(path.join(APP, "api/_backup"));
  // Redis fora do ar (ex.: limite do plano Upstash) não pode impedir o backup do código e do banco
  let r = null; try { r = await B.exportaRedis(); fs.writeFileSync(path.join(D, "dados-do-app-redis.json"), JSON.stringify(r)); } catch (e) { console.log("AVISO: Redis fora do backup: " + String(e.message || e).slice(0, 120)); fs.writeFileSync(path.join(D, "REDIS-FICOU-DE-FORA.txt"), String(e.message || e)); }
  const d = await B.exporta(); fs.writeFileSync(path.join(D, "banco-de-dados-completo.json.gz"), zlib.gzipSync(JSON.stringify(d)));
  fs.writeFileSync(path.join(D, "banco-tabelas.txt"), Object.entries(d.tabelas).map(([t, x]) => t + ": " + x.linhas.length).join("\n"));
  fs.writeFileSync(path.join(D, `LEIA-ME - Backup ${ver}.md`), `# 💾 Backup completo — ${ver} (${dia})\n\n${oque ? oque + "\n\n" : ""}- \`codigo-gerencia-app.zip\` — código (sem senhas)\n- \`banco-de-dados-completo.json.gz\` — Supabase (${Object.keys(d.tabelas).length} tabelas)\n- \`dados-do-app-redis.json\` — Redis (${Object.keys((r && r.dados) || {}).length} chaves)\n\nRestaurar o Redis: \`node scripts/restaurar-redis.js "<arquivo>"\` com as chaves UPSTASH_REDIS_REST_* do .env.segredos.\n`);
  // 17/12/2026: avisa o servidor que o backup rodou (o Vigia de dados alerta se passar 2 dias sem backup)
  try { await require(path.join(APP, "api/_lib")).store().hset("backup:meta", "ultimo", JSON.stringify({ ok: true, em: new Date().toISOString(), origem: "computador", tabelas: Object.keys(d.tabelas).length, pasta: path.basename(D) })); } catch (_) {}
  console.log(`backup ok: ${D} (${Object.keys(d.tabelas).length} tabelas, ${Object.keys((r && r.dados) || {}).length} chaves do Redis)`);
})().catch(e => { console.error("BACKUP FALHOU:", e.message); process.exit(1); });

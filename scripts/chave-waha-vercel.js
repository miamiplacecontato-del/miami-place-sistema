// 08/12/2026: com o Redis travado, o sistema não conseguia ler a chave do webhook do WhatsApp e recusava todas as mensagens.
// Este script pega a chave do backup de 04/12 e grava uma cópia na Vercel (WAHA_CHAVE, Production), sem mostrar o valor.
// Uso (o Paulo roda): node scripts/chave-waha-vercel.js
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const BK = "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/Backups/2026-12-04 Backup completo Miami Phone e DIANA (v591)/dados-do-app-redis.json";
const st = JSON.parse(fs.readFileSync(BK, "utf8")).dados["waha:status"], chave = String((st && ((st.v && st.v.chave) || st.chave)) || "").trim();
if (!chave) { console.log("Não achei a chave no backup."); process.exit(1); }
const r = spawnSync("npx", ["-y", "vercel@latest", "env", "add", "WAHA_CHAVE", "production", "--force"], { input: chave, stdio: ["pipe", "inherit", "inherit"], shell: true, cwd: path.join(__dirname, "..") });
console.log(r.status === 0 ? "✓ Chave do WhatsApp gravada na Vercel. Agora avise o Claude." : "✗ Não gravou (código " + r.status + ")");

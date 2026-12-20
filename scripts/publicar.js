// PUBLICAR em um comando (só quando o Paulo disser "publique"):
//   node scripts/publicar.js "o que mudou, em uma frase"            → versão +1, monta, confere, commit+tag, deploy, confere os 3 sites, backup no vault
//   node scripts/publicar.js "..." --sem-backup                      → igual, sem o backup
// Depois: registrar a seção ## vNNN em SEGUNDO CEREBRO\Automações\Sistema Miami Phone.md (com "Para vender mais") e a linha 17 (STATUS ATUAL).
const fs = require("fs"), path = require("path"), { execSync, spawnSync } = require("child_process");
const APP = path.resolve(__dirname, ".."), msg = process.argv[2], semBackup = process.argv.includes("--sem-backup");
if (!msg || msg.startsWith("--")) { console.error('Uso: node scripts/publicar.js "o que mudou" [--sem-backup]'); process.exit(1); }
const run = (c, o = {}) => execSync(c, { cwd: APP, stdio: o.quieto ? "pipe" : "inherit", encoding: "utf8", ...o });
const sw = path.join(APP, "public/sw.js"), atual = +(fs.readFileSync(sw, "utf8").match(/gs-shell-v(\d+)/) || [])[1];
if (!atual) { console.error("não achei a versão em public/sw.js"); process.exit(1); }
const nova = "v" + (atual + 1);
(async () => {
  // 1) confere o JavaScript do servidor antes de tudo
  for (const f of fs.readdirSync(path.join(APP, "api")).filter(f => f.endsWith(".js"))) { try { require(path.join(APP, "api", f)); } catch (e) { if (!/Cannot find module '@vercel|SUPABASE|env/i.test(e.message)) { console.error("ERRO em api/" + f + ":", e.message); process.exit(1); } } }
  // 1b) regras da loja (lacrado/seminovo, garantia 9 meses, tabela, troca…): se alguma quebrar, NÃO publica
  run("node scripts/teste/regras.js");
  run("node scripts/teste/acesso-crm.js");
  run("node scripts/teste/nativo.js");
  run("node scripts/teste/vendedores.js");
  // 2) versão + montar + conferir
  fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/gs-shell-v\d+/, "gs-shell-" + nova));
  run("node scripts/montar.js"); run("node scripts/montar.js --conferir");
  // 3) commit + tag
  run("git add api src public scripts vercel.json package.json");
  const corpo = `${nova}: ${msg}\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`;
  spawnSync("git", ["commit", "-q", "-m", corpo], { cwd: APP, stdio: "inherit" }); run(`git tag ${nova}`);
  // 4) deploy
  // desde 19/12/2026 roda no Render: o push na main do GitHub publica sozinho (leva ~2-4 min)
  const dep = spawnSync("git push -q origin main --tags", { cwd: APP, shell: true, encoding: "utf8" });
  if (dep.status !== 0) { console.error("DEPLOY FALHOU:\n" + String(dep.stderr || dep.stdout).slice(-1500)); process.exit(1); }
  // 5) confere os sites (até ~5 min cada)
  let tudo = true;
  for (const h of ["miami-place-sistema.onrender.com", "miamiphone.miamiplace.com.br", "diana.miamiplace.com.br"]) {
    let v = ""; for (let i = 0; i < 40; i++) { try { v = ((await (await fetch(`https://${h}/sw.js?t=${Date.now()}`, { cache: "no-store" })).text()).match(/gs-shell-v\d+/) || [""])[0]; } catch (_) {} if (v === "gs-shell-" + nova) break; await new Promise(r => setTimeout(r, 8000)); }
    console.log(`${h}: ${v}${v === "gs-shell-" + nova ? " ✓" : " ✗"}`); if (v !== "gs-shell-" + nova) tudo = false;
  }
  if (!tudo) { console.error("ATENÇÃO: algum site ainda não está na " + nova); process.exit(2); }
  // 6) backup no segundo cérebro
  if (!semBackup) run(`node scripts/backup-vault.js ${nova} "${msg.replace(/"/g, "'")}"`);
  console.log(`\nPUBLICADO ${nova}. Falta: seção ## ${nova} na nota Sistema Miami Phone (com "Para vender mais") e a linha 17.`);
})().catch(e => { console.error("FALHOU:", e.message); process.exit(1); });

// Envia os dados salvos do artefato do claude.ai (pasta backup-artefato) para o banco do app novo.
// Uso: node scripts/importar-backup.js https://SEU-APP.vercel.app SEU_API_TOKEN
const fs = require("fs");
const path = require("path");

const [base, token] = process.argv.slice(2);
if (!base || !token) { console.log("Uso: node scripts/importar-backup.js https://SEU-APP.vercel.app SEU_API_TOKEN"); process.exit(1); }
const dir = path.join(__dirname, "..", "backup-artefato");

(async () => {
  for (const coll of fs.readdirSync(dir)) {
    for (const f of fs.readdirSync(path.join(dir, coll)).filter(x => x.endsWith(".json"))) {
      const p = coll + "/" + f.replace(/\.json$/, "");
      const data = JSON.parse(fs.readFileSync(path.join(dir, coll, f), "utf8"));
      const r = await fetch(base.replace(/\/$/, "") + "/api/db", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ op: "set", path: p, data }) });
      console.log(r.ok ? "ok    " : "ERRO  ", p, r.ok ? "" : await r.text());
    }
  }
})();

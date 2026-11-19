// Roda a atualização do banco a partir deste computador. Na tela, só contagens.
const fs = require("fs"), path = require("path");
process.chdir(path.join(__dirname, ".."));
for (const f of [".env.segredos", ".env.local"]) { try { for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch {} }
const pw = process.env.SUPABASE_DB_PASSWORD, ref = process.env.SUPABASE_URL.match(/\/\/([a-z0-9]+)\./)[1];
process.env.SUPABASE_DB_URL = `postgresql://postgres.${ref}:${pw}@aws-1-sa-east-1.pooler.supabase.com:6543/postgres`;
require(path.join(process.cwd(), "api/_mfsync.js")).mfSync().then(r => console.log(JSON.stringify(r))).catch(e => { console.log("FALHA", String(e.message).replace(/\s+/g, " ").slice(0, 400)); process.exit(1); });

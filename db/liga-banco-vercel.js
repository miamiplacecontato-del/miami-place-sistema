// Guarda o endereço do banco na Vercel, sem mostrar a senha na tela. Rodar uma vez: node db/liga-banco-vercel.js
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const raiz = path.join(__dirname, ".."), env = fs.readFileSync(path.join(raiz, ".env.segredos"), "utf8");
const pw = env.match(/^SUPABASE_DB_PASSWORD=(.*)$/m)[1].trim(), ref = env.match(/^SUPABASE_URL=https:\/\/([a-z0-9]+)\./m)[1];
const url = `postgresql://postgres.${ref}:${pw}@aws-1-sa-east-1.pooler.supabase.com:6543/postgres`;
const r = spawnSync("npx", ["vercel", "env", "add", "SUPABASE_DB_URL", "production"], { cwd: raiz, input: url, encoding: "utf8", shell: true });
console.log(r.status === 0 ? "PRONTO: endereço do banco guardado na Vercel." : "NÃO DEU CERTO:\n" + String(r.stderr || r.stdout).split(pw).join("***").slice(0, 400));

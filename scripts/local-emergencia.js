// EMERGÊNCIA (02/12/2026, Vercel pausada por limite do plano grátis): roda o sistema no notebook do Paulo,
// com o banco, o Redis e o Mercado Fone de verdade (chaves do .env.segredos). Abrir http://localhost:3005
const fs = require("fs"), path = require("path");
for (const l of fs.readFileSync(path.join(__dirname, "..", ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
process.env.PORT = process.env.PORT || "3005";
require("./dev.js");

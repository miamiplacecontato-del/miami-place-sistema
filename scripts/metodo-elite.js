// Gera api/_metodo_elite.js a partir de api/_metodo_elite.md (método Vendedor de Elite da Uperformance que a IA segue).
// Rodar depois de editar o .md:  node scripts/metodo-elite.js
const fs = require("fs"), p = require("path"), md = fs.readFileSync(p.join(__dirname, "../api/_metodo_elite.md"), "utf8");
fs.writeFileSync(p.join(__dirname, "../api/_metodo_elite.js"), "// GERADO por scripts/metodo-elite.js a partir de _metodo_elite.md — não editar aqui\nmodule.exports = " + JSON.stringify(md) + ";\n");
console.log("ok", md.length, "letras");

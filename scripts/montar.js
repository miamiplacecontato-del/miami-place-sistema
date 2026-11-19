// Junta as partes de src/ (na ordem de src/ordem.json) em public/index.html. Rode antes de publicar:  node scripts/montar.js
// Com --conferir: só diz se o public/index.html está igual às partes (não grava nada).
const fs=require("fs"),path=require("path"),R=path.join(__dirname,"..");
const ordem=JSON.parse(fs.readFileSync(path.join(R,"src/ordem.json"),"utf8"));
const html=ordem.map(n=>fs.readFileSync(path.join(R,"src",n),"utf8")).join("\n");
const alvo=path.join(R,"public/index.html"),atual=fs.existsSync(alvo)?fs.readFileSync(alvo,"utf8"):"";
if(process.argv.includes("--conferir")){console.log(atual===html?"igual":"DIFERENTE: rode node scripts/montar.js");process.exit(atual===html?0:1)}
// confere o JavaScript antes de gravar: erro de digitação não chega ao ar
const js=ordem.filter(n=>n.endsWith(".js")).map(n=>fs.readFileSync(path.join(R,"src",n),"utf8")).join("\n");
try{new Function(js)}catch(e){console.error("ERRO no JavaScript, nada gravado:",e.message);process.exit(1)}
if(atual===html){console.log("sem mudança");process.exit(0)}
fs.writeFileSync(alvo,html);console.log("public/index.html montado ("+ordem.length+" partes, "+Math.round(html.length/1024)+" KB)");

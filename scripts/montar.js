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
// Mac da loja (iMac 2013, macOS Catalina = Safari 14/15): regex com lookbehind "(?<=" / "(?<!" é erro de sintaxe lá e a página inteira não abre (v592)
{const ruim=["(?<=","(?<!","??=","||=","&&=","static {"].filter(p=>js.includes(p));if(ruim.length){console.error("ERRO: o Safari do Mac da loja não entende "+ruim.join(" ")+" — troque antes de montar. Nada gravado.");process.exit(1)}}
if(atual===html&&fs.existsSync(path.join(R,"public/diana.html"))){console.log("sem mudança");process.exit(0)}
fs.writeFileSync(alvo,html);
// cópia para diana.miamiplace.com.br: o iPhone lê o nome do app do HTML ("Adicionar à Tela de Início"), então o nome tem que estar fixo na página desse endereço
{const d=html.split('apple-mobile-web-app-title" content="Gerência"').join('apple-mobile-web-app-title" content="DIANA CRM"').split('document.title="Miami Phone"').join('document.title="DIANA CRM"').split("/manifest-miami.webmanifest").join("/manifest-diana.webmanifest").split('mt.content="Miami Phone"').join('mt.content="DIANA CRM"').replace("<title>Gerência de Sucesso","<title>DIANA CRM").split('href="/icon-180.png"').join('href="/diana-180.png"').split('<link rel="icon" type="image/png" href="/icon-192.png">').join('<link rel="icon" type="image/png" href="/diana-192.png">').split('<meta name="theme-color" content="#070b1f">').join('<meta name="theme-color" content="#0c0a05">').split('<link rel="manifest" href="/manifest.webmanifest">').join('<link rel="manifest" href="/manifest-diana.webmanifest">');fs.writeFileSync(require("path").join(require("path").dirname(alvo),"diana.html"),d)}
console.log("public/index.html montado ("+ordem.length+" partes, "+Math.round(html.length/1024)+" KB)");

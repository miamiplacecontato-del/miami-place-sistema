// Uso único: divide public/index.html em partes dentro de src/ (feito em 19/11/2026).
const fs=require("fs"),path=require("path"),R=path.join(__dirname,"..");
const L=fs.readFileSync(path.join(R,"public/index.html"),"utf8").split("\n");
const P=[[1,"00-topo.html"],[18,"01-estilo.css"],[1314,"02-meio.html"],[1522,"10-base.js"],[1940,"11-hoje-metas.js"],[2263,"12-estoque.js"],[2808,"13-crm-equipe.js"],[2917,"14-ads.js"],[3278,"15-vendas-caixa.js"],[3620,"16-miami-phone.js"],[4148,"17-diana.js"],[4698,"18-diana-automacoes.js"],[5244,"19-acesso-site-os.js"],[5738,"20-fidelidade-trocas.js"],[6162,"21-comissoes-config.js"],[6343,"22-crm-app.js"],[6812,"23-ferramentas.js"],[7128,"24-eventos.js"],[7361,"99-fim.html"]];
const ordem=[];P.forEach(([ini,nome],i)=>{const fim=i+1<P.length?P[i+1][0]-1:L.length;fs.writeFileSync(path.join(R,"src",nome),L.slice(ini-1,fim).join("\n"));ordem.push(nome)});
fs.writeFileSync(path.join(R,"src/ordem.json"),JSON.stringify(ordem,null,1));console.log(ordem.length,"partes");

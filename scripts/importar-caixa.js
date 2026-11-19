// Uso: baixe as abas "MES RETORNO" da planilha como CSV (ABRIL_RETORNO.csv ...) numa pasta, entre nela e rode: node <caminho>/scripts/importar-caixa.js <caminho>/api/_caixa_hist.json
const fs=require("fs");
const parse=t=>{const r=[];let row=[],f="",q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c=='"'){if(t[i+1]=='"'){f+='"';i++}else q=false}else f+=c}else if(c=='"')q=true;else if(c==","){row.push(f);f=""}else if(c=="\n"){row.push(f);r.push(row);row=[];f=""}else if(c!="\r")f+=c}if(f||row.length){row.push(f);r.push(row)}return r};
const money=s=>{s=(s||"").trim();if(!s)return 0;const neg=/^-|−/.test(s);const n=parseFloat(s.replace(/[^\d,]/g,"").replace(",","."))||0;return neg?-n:n};
const MES={ABRIL:"04",MAIO:"05",JUNHO:"06",JULHO:"07",AGOSTO:"08",SETEMBRO:"09",OUTUBRO:"10"};
const out={};
for(const [nome,mm] of Object.entries(MES)){
  const r=parse(fs.readFileSync(nome+"_RETORNO.csv","utf8"));const h=r[0].map(x=>x.toUpperCase());
  const col=(...keys)=>h.findIndex(x=>keys.every(k=>x.includes(k)));
  const C={dia:col("DATA DA VENDA"),vid:col("CÓDIGO DA VENDA"),custoAp:col("CUSTO APARELHO"),capa:col("CAPA"),pel:col("PELICULA"),carr:col("CARREGADOR"),custo:col("CUSTO TOTAL"),bruto:col("FATURAMENTO BRUTO"),troca:col("TROCA APARALHO"),pix:col("À VISTA PIX"),cred:col("CREDITO VALOR"),parc:h.findIndex(x=>x==="PARCELA"),liq:col("FATURAMENTO","LIQUIDO"),lucro:col("LUCRO TOTAL"),ret:col("DINHEIRO EM CONTA"),desc:col("DESCONTO"),vend:h.findIndex(x=>x==="VENDEDOR"),cli:h.findIndex(x=>x==="CLIENTE"),vt:col("VENDA DO APARELHO DE TROCA")};
  if(Object.values(C).some(v=>v<0))console.log(nome,"coluna faltando",C);
  const linhas=[];
  for(const x of r.slice(1)){const d=(x[C.dia]||"").trim();if(!/^\d\d\/\d\d\/\d{4}$/.test(d))continue;
    const dia=d.slice(6)+"-"+d.slice(3,5)+"-"+d.slice(0,2);
    linhas.push({vid:+x[C.vid]||x[C.vid],dia,vend:(x[C.vend]||"").trim(),cli:(x[C.cli]||"").trim(),bruto:money(x[C.bruto]),liq:money(x[C.liq]),custo:money(x[C.custo]),brinde:money(x[C.capa])+money(x[C.pel])+money(x[C.carr]),lucro:money(x[C.lucro]),troca:money(x[C.troca]),pix:money(x[C.pix]),cred:money(x[C.cred]),parc:+x[C.parc]||0,ret:money(x[C.ret]),desc:money(x[C.desc]),vendaTroca:(x[C.vt]||"").trim()});}
  out["2026-"+mm]=linhas;
  const s=k=>linhas.reduce((a,b)=>a+b[k],0);
  console.log(nome,linhas.length,"vendas | bruto",s("bruto").toFixed(0),"liq",s("liq").toFixed(0),"troca",s("troca").toFixed(0),"ret",s("ret").toFixed(0),"custo",s("custo").toFixed(0),"balanço",(s("ret")-s("custo")).toFixed(0),"lucro",s("lucro").toFixed(0), "vendaTroca:",linhas.filter(l=>l.vendaTroca).length);
}
fs.writeFileSync(process.argv[2],JSON.stringify({fonte:"Planilha operação miami (abas RETORNO), importada em 27/10/2026",meses:out}));

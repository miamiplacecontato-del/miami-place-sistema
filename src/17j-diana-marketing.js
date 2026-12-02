// ---------- 📣 MARKETING · OFERTAS DO GRUPO VIP (01/12/2026, pedido do Paulo) — DIANA › Marketing ----------
// Servidor: api/_mkt.js (GET /api/ads?op=mkt_ofertas · POST mkt_salva / mkt_cfg / mkt_envia / mkt_apaga).
// Cada iPhone do estoque vira oferta com arte de Natal; 1 toque manda arte + texto no grupo "VIP Miami Place 💎".
// O que muda aqui vai sozinho para a nota "NATAL MIAMI PLACE 2026 - Ofertas e Valores" (scripts/vault-ofertas.js no PC do Paulo).
S.mkt=S.mkt||{d:null,carr:false,erro:"",env:{},arte:{},verOcultas:false};
// calendário do Plano Mestre do Natal: tema do dia + enquete das 12h
const MKT_CAL={"2026-12-02":["Chegou a Roleta de Natal","Qual iPhone está na sua lista de Natal? (15 · 16 · 17 · Pro Max)"],"2026-12-03":["Golpe + Achado de Natal","Já caiu (ou quase) num golpe de iPhone? (Já caí · Quase · Nunca)"],"2026-12-04":["Catira de Natal (troca + 13º)","Você daria seu iPhone atual na troca? (Sim · Talvez · Não)"],"2026-12-05":["Oferta principal da semana","Presente para quem? (Pra mim · Família · Namorado(a) · Filho(a))"],"2026-12-06":["DOMINGO · silêncio no grupo",""],"2026-12-07":["Estoque novo","Qual cor de iPhone combina com o Natal?"],"2026-12-08":["Fim da preparação (Grinch gravado)","Melhor presente: iPhone, AirPods ou Apple Watch?"],"2026-12-09":["1ª pista do Grinch (20h)","O que mais pesa na compra? (Preço · Parcela · Garantia · Bateria)"],"2026-12-10":["🎅 ESQUENTA GRINCH + Achado de Natal","Quem é o Grinch da sua família?"],"2026-12-11":["O Grinch ataca","O Grinch vai roubar qual iPhone?"],"2026-12-12":["Oferta Premium Pro Max","Pix com desconto ou parcelado?"],"2026-12-13":["DOMINGO · silêncio no grupo",""],"2026-12-14":["Véspera do lançamento","Qual modelo deve estar na oferta de amanhã?"],"2026-12-15":["🚀 OPERAÇÃO GRINCH (lançamento)","Já comprou o presente? (Já · Falta · Vou deixar pra última hora)"],"2026-12-16":["Faltam 9 dias · 2 ofertas","Qual prêmio da roleta você quer?"],"2026-12-17":["Último Achado de Natal","Última oferta oficial: qual modelo?"],"2026-12-18":["Fim de semana decisivo","Vem na loja no fim de semana? (Sábado · Domingo · Fecho pelo WhatsApp)"],"2026-12-19":["Última oferta oficial + plantão","Qual horário você vem?"],"2026-12-20":["DOMINGO · silêncio no grupo",""],"2026-12-21":["Pronta entrega","Embrulho: kraft ou vermelho?"],"2026-12-22":["Ainda dá tempo","Quanto falta pro seu presente?"],"2026-12-23":["Plantão até o fechamento","Até que horas você vem amanhã?"],"2026-12-24":["🎄 VÉSPERA · encerramento","Qual foi o melhor momento do Natal VIP?"]};
function mktCarrega(f){const M=S.mkt;if(M.carr&&!f)return;M.carr=true;M.erro="";
 fetch("/api/ads?op=mkt_ofertas",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);M.d=j})
  .catch(e=>{M.erro=e.message}).finally(()=>{M.carr=false;if(S.dianaSub==="marketing")mpVai(false)})}
async function mktPost(op,b){const r=await fetch("/api/ads?op="+op,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);return j}
const mktBr=n=>"R$ "+(+n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const mktPreco=n=>{const v=Math.round((+n||0)*100)/100;return"R$ "+v.toLocaleString("pt-BR",Number.isInteger(v)?{maximumFractionDigits:0}:{minimumFractionDigits:2,maximumFractionDigits:2})};
const mktDiaBR=iso=>new Date(iso).toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"});
const mktHora=iso=>new Date(iso).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"});
const mktModelo=m=>String(m||"iPhone").toLowerCase().replace(/iphone/,"iPhone").replace(/\b(pro|max|plus|mini|air)\b/g,w=>w[0].toUpperCase()+w.slice(1));
const mktNome=o=>[mktModelo(o.modelo),o.gb,o.cor&&o.cor.charAt(0)+o.cor.slice(1).toLowerCase()].filter(Boolean).join(" · ");
// ARTE DE NATAL (1080×1350): fundo feito no Canva (public/fundos/natal-oferta.jpg — pinheiro, laço dourado, enfeites e uma
// moldura dourada vazia no centro). O app escreve dentro da moldura: modelo, estado, preço no Pix, 12x, kit e "Comente EU QUERO".
const MKT_BG=new Image();MKT_BG.onload=()=>{S.mkt.arte={};if(S.dianaSub==="marketing")mpVai(false)};MKT_BG.src="/fundos/natal-oferta.jpg?v=1";
// FOTO DO iPHONE (traseira, sem fundo, gerada no Canva): public/fundos/iphones/<modelo>-<cor>.png. Lista abaixo = as que existem.
const MKT_FOTOS=new Set(window.MKT_FOTOS_LISTA||["16-pro-max-branco","14-preto","14-branco","14-pro-branco","15-azul","15-pro-branco","15-pro-natural"]),MKT_FOTO={};
const mktCorGrupo=c=>{c=String(c||"").toLowerCase();return /branc|white|silver|prata|starlight|estelar/.test(c)?"branco":/pret|black|midnight|meia|grafite|space|cinza/.test(c)?"preto":/azul|blue|deep/.test(c)?"azul":/desert|desert|dourad|gold/.test(c)?"desert":/natural/.test(c)?"natural":/rosa|pink/.test(c)?"rosa":/verde|green/.test(c)?"verde":/laranja|orange/.test(c)?"laranja":/bord|burgundy/.test(c)?"bordo":c.replace(/[^a-z]/g,"")};
const mktSlug=o=>mktModelo(o.modelo).toLowerCase().replace(/iphone\s*/,"").trim().replace(/\s+/g,"-")+"-"+mktCorGrupo(o.cor);
function mktFoto(o){const k=mktSlug(o),propria=((S.mkt.d&&S.mkt.d.fotos)||{})[k],src=propria||(MKT_FOTOS.has(k)?"/fundos/iphones/"+k+".png?v=1":"");if(!src)return null;
 let im=MKT_FOTO[src];if(!im){im=new Image();im._propria=!!propria;im.onload=()=>{S.mkt.arte={};if(S.dianaSub==="marketing")mpVai(false)};im.src=src;MKT_FOTO[src]=im}return im.complete&&im.naturalWidth?im:null}
function mktArte(o){const c=document.createElement("canvas");c.width=1080;c.height=1350;const g=c.getContext("2d"),F="'Helvetica Neue',Helvetica,Arial,sans-serif",CX=541;
 const rr=(x,y,w,h,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()};
 const cabe=(t,px,peso,max)=>{let p=px;do{g.font=peso+" "+p+"px "+F;p-=3}while(g.measureText(t).width>max&&p>22)};
 const sombra=(b,cor)=>{g.shadowColor=cor||"rgba(0,0,0,.55)";g.shadowBlur=b;g.shadowOffsetY=b?3:0};
 if(MKT_BG.complete&&MKT_BG.naturalWidth)g.drawImage(MKT_BG,0,0,1080,1350);
 else{g.fillStyle="#0B2A1C";g.fillRect(0,0,1080,1350);g.strokeStyle="#C9A24A";g.lineWidth=3;rr(192,152,698,1060,18);g.stroke()}
 // brilho suave atrás do preço
 const rg=g.createRadialGradient(CX,620,20,CX,620,380);rg.addColorStop(0,"rgba(229,185,79,.16)");rg.addColorStop(1,"rgba(229,185,79,0)");g.fillStyle=rg;g.fillRect(192,152,698,1060);
 g.textAlign="center";const foto=mktFoto(o);if(foto)return mktArteFoto(g,c,o,foto,{F,CX,rr,cabe,sombra});
 // selo vermelho
 g.fillStyle="#B3122E";rr(CX-195,200,390,58,29);g.fill();g.strokeStyle="#E5B94F";g.lineWidth=2;rr(CX-195,200,390,58,29);g.stroke();g.fillStyle="#FFFFFF";g.font="800 28px "+F;g.fillText("🎄 OFERTA DE NATAL",CX,239);
 // modelo
 const nome=mktModelo(o.modelo),novo=/^NOVO/i.test(o.estado||"");sombra(12);g.fillStyle="#FFFFFF";cabe(nome,88,"800",640);g.fillText(nome,CX,352);sombra(0);
 const det=[o.gb,o.cor&&o.cor.charAt(0)+o.cor.slice(1).toLowerCase(),novo?"Lacrado":"Seminovo",!novo&&o.bateria?"bateria "+o.bateria+"%":""].filter(Boolean).join(" · ");
 g.fillStyle="#D9E8DF";cabe(det,34,"500",640);g.fillText(det,CX,404);
 // linha dourada
 const lg=g.createLinearGradient(CX-260,0,CX+260,0);lg.addColorStop(0,"rgba(229,185,79,0)");lg.addColorStop(.5,"#E5B94F");lg.addColorStop(1,"rgba(229,185,79,0)");g.fillStyle=lg;g.fillRect(CX-260,440,520,2);
 // preço
 g.fillStyle="#E5B94F";g.font="700 30px "+F;g.fillText("NO PIX",CX,500);
 const pv=mktPreco(o.pix),ouro=g.createLinearGradient(0,520,0,650);ouro.addColorStop(0,"#FFE9A8");ouro.addColorStop(.55,"#E5B94F");ouro.addColorStop(1,"#B8862B");
 sombra(18,"rgba(0,0,0,.6)");g.fillStyle=ouro;cabe(pv,132,"900",630);g.fillText(pv,CX,630);sombra(0);
 g.fillStyle="#FFFFFF";const pc="ou 12x de "+mktBr(o.parcela)+" no cartão";cabe(pc,40,"700",640);g.fillText(pc,CX,700);
 let y=790;
 if(o.kit){g.fillStyle="rgba(179,18,46,.92)";rr(CX-300,y-46,600,70,35);g.fill();g.strokeStyle="#E5B94F";g.lineWidth=2;rr(CX-300,y-46,600,70,35);g.stroke();g.fillStyle="#FFFFFF";const kt="🎁 KIT 360 AMET INCLUSO NO CARTÃO";cabe(kt,30,"800",560);g.fillText(kt,CX,y);y+=86}else y+=16;
 g.fillStyle="#D9E8DF";cabe("🛡️ "+(novo?"1 ano de garantia":"9 meses de garantia da loja"),32,"600",640);g.fillText("🛡️ "+(novo?"1 ano de garantia":"9 meses de garantia da loja"),CX,y+20);
 g.fillStyle="#FFD978";g.font="700 28px "+F;g.fillText((o.qtd>1?o.qtd+" unidades":"Só 1 unidade")+" · estoque limitado",CX,y+66);
 // chamada
 const by=Math.max(y+120,1010);sombra(10);const bt=g.createLinearGradient(0,by,0,by+80);bt.addColorStop(0,"#FFE08A");bt.addColorStop(1,"#D9A93A");g.fillStyle=bt;rr(CX-250,by,500,80,40);g.fill();sombra(0);
 g.fillStyle="#1A1206";g.font="900 34px "+F;g.fillText("Comente EU QUERO 👉",CX,by+52);
 g.fillStyle="rgba(217,232,223,.85)";g.font="500 23px "+F;g.fillText("Shopping Serramar · Caraguatatuba",CX,Math.min(by+130,1190));
 return c}
function mktArteFoto(g,c,o,foto,{F,CX,rr,cabe,sombra}){const novo=/^NOVO/i.test(o.estado||"");
 g.fillStyle="#B3122E";rr(CX-195,196,390,56,28);g.fill();g.strokeStyle="#E5B94F";g.lineWidth=2;rr(CX-195,196,390,56,28);g.stroke();g.fillStyle="#FFFFFF";g.font="800 27px "+F;g.fillText("🎄 OFERTA DE NATAL",CX,234);
 sombra(12);g.fillStyle="#FFFFFF";const nome=mktModelo(o.modelo);cabe(nome,76,"800",640);g.fillText(nome,CX,322);sombra(0);
 const det=[o.gb,o.cor&&o.cor.charAt(0)+o.cor.slice(1).toLowerCase(),novo?"Lacrado":"Seminovo",!novo&&o.bateria?"bateria "+o.bateria+"%":""].filter(Boolean).join(" · ");g.fillStyle="#D9E8DF";cabe(det,30,"500",640);g.fillText(det,CX,364);
 // a foto, com brilho dourado atrás e sombra
 const bx=CX-230,by=382,bw=460,bh=345,k=Math.min(bw/foto.naturalWidth,bh/foto.naturalHeight),fw=foto.naturalWidth*k,fh=foto.naturalHeight*k;
 const gl=g.createRadialGradient(CX,by+bh/2,10,CX,by+bh/2,260);gl.addColorStop(0,"rgba(255,217,120,.35)");gl.addColorStop(1,"rgba(255,217,120,0)");g.fillStyle=gl;g.fillRect(193,153,696,1058);
 if(foto._propria){const w2=270,h2=bh,x2=CX-w2/2,k2=Math.max(w2/foto.naturalWidth,h2/foto.naturalHeight),sw=w2/k2,sh=h2/k2,sx=(foto.naturalWidth-sw)/2,sy=(foto.naturalHeight-sh)/2;
  g.save();g.shadowColor="rgba(0,0,0,.7)";g.shadowBlur=30;g.shadowOffsetY=12;rr(x2,by,w2,h2,22);g.fillStyle="#000";g.fill();g.restore();g.save();rr(x2,by,w2,h2,22);g.clip();g.drawImage(foto,sx,sy,sw,sh,x2,by,w2,h2);g.restore();g.strokeStyle="#E5B94F";g.lineWidth=4;rr(x2,by,w2,h2,22);g.stroke()}
 else{g.save();g.shadowColor="rgba(0,0,0,.7)";g.shadowBlur=40;g.shadowOffsetY=18;g.drawImage(foto,CX-fw/2,by+(bh-fh)/2,fw,fh);g.restore()}
 g.fillStyle="#E5B94F";g.font="700 26px "+F;g.fillText("NO PIX",CX,768);
 const pv=mktPreco(o.pix),ouro=g.createLinearGradient(0,790,0,880);ouro.addColorStop(0,"#FFE9A8");ouro.addColorStop(.55,"#E5B94F");ouro.addColorStop(1,"#B8862B");sombra(16,"rgba(0,0,0,.6)");g.fillStyle=ouro;cabe(pv,112,"900",620);g.fillText(pv,CX,866);sombra(0);
 g.fillStyle="#FFFFFF";const pc="ou 12x de "+mktBr(o.parcela)+" no cartão";cabe(pc,36,"700",640);g.fillText(pc,CX,922);
 let y=990;if(o.kit){g.fillStyle="rgba(179,18,46,.92)";rr(CX-290,y-42,580,62,31);g.fill();g.strokeStyle="#E5B94F";g.lineWidth=2;rr(CX-290,y-42,580,62,31);g.stroke();g.fillStyle="#FFFFFF";const kt="🎁 KIT 360 AMET INCLUSO NO CARTÃO";cabe(kt,27,"800",540);g.fillText(kt,CX,y);y+=60}else y+=4;
 g.fillStyle="#FFD978";const ga="🛡️ "+(novo?"1 ano de garantia":"9 meses de garantia")+" · "+(o.qtd>1?o.qtd+" unidades":"Só 1 unidade");cabe(ga,28,"700",640);g.fillText(ga,CX,y+4);
 const cy=1098;sombra(10);const bt=g.createLinearGradient(0,cy,0,cy+74);bt.addColorStop(0,"#FFE08A");bt.addColorStop(1,"#D9A93A");g.fillStyle=bt;rr(CX-240,cy,480,74,37);g.fill();sombra(0);
 g.fillStyle="#1A1206";g.font="900 32px "+F;g.fillText("Comente EU QUERO 👉",CX,cy+49);
 return c}
function mktArteUrl(o){const M=S.mkt,k=[o.id,o.pix,o.parcela,o.kit,o.estado,o.bateria,o.qtd,mktFoto(o)?1:0].join("|");if(M.arte[o.id]&&M.arte[o.id].k===k)return M.arte[o.id].u;let u="";try{u=mktArte(o).toDataURL("image/jpeg",.88)}catch(_){}M.arte[o.id]={k,u};return u}
function dianaMarketing(){const M=S.mkt;if(!M.d&&!M.carr&&!M.erro)mktCarrega();
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:16px;margin-bottom:14px",h3=t=>`<div style="font-weight:800;font-size:1rem;margin-bottom:10px">${t}</div>`,bt="border:1px solid #303034;background:#202024;color:#D4D4D8;border-radius:10px;padding:7px 12px;font-weight:700;cursor:pointer;font-size:.78rem";
 const topo=`<div style="margin-bottom:16px"><div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em">📣 MARKETING · GRUPO VIP MIAMI PLACE 💎</div><h2 style="margin:4px 0 0;font-size:1.5rem;font-weight:900">Ofertas do Natal</h2><div style="color:#929299;font-size:.8rem;margin-top:4px">Um toque manda a <b>arte + o texto</b> no grupo. O que você muda aqui vai sozinho para o segundo cérebro (nota <i>Ofertas e Valores</i>).</div></div>`;
 if(M.erro&&!M.d)return dianaShell("marketing",topo+`<div style="${box};color:#F87171">Não carregou: ${esc(M.erro)} <button type="button" data-mktrecarrega style="${bt}">Tentar de novo</button></div>`);
 if(!M.d)return dianaShell("marketing",topo+`<div style="${box};text-align:center;color:#A1A1AA;padding:40px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo o estoque…</div>`);
 const d=M.d,hoje=d.hoje,cal=MKT_CAL[hoje],dom=new Date(hoje+"T12:00:00").getDay()===0,envHoje=x=>x.enviado&&x.enviado.em&&mktDiaBR(x.enviado.em)===hoje;
 const vis=(d.itens||[]).filter(x=>!x.oculta),ocu=(d.itens||[]).filter(x=>x.oculta),sug=vis.filter(x=>!envHoje(x)),s1=sug[0],s2=sug[1];
 const copia=(t,r)=>`<button type="button" data-mktcopiatxt="${esc(t)}" style="${bt}">${r||"Copiar"}</button>`;
 const bomDia="Bom dia, VIP! 🎄 "+(s1?"Hoje às 11h tem "+s1.modelo+(s1.gb?" "+s1.gb:"")+", só aqui no grupo.":"Hoje tem oferta às 11h, só aqui no grupo.")+(d.roleta?" Comprou iPhone = 2 giros na Roleta de Natal 🎰":"");
 const lin=(h,t,extra)=>`<div style="display:flex;gap:12px;align-items:flex-start;border-top:1px solid #29292D;padding:10px 0;flex-wrap:wrap"><b style="color:#E5B94F;min-width:46px">${h}</b><div style="flex:1;min-width:200px;font-size:.86rem;line-height:1.45">${t}</div>${extra||""}</div>`;
 const ir=o=>o?`<button type="button" data-mktir="${esc(o.id)}" style="${bt}">Ver a oferta ↓</button>`:"";
 const pm=d.mes&&d.metaMes?Math.min(100,Math.round(d.mes.fat/d.metaMes*100)):0;
 let h=topo+`<div style="${box};border-color:#5a4614">${h3("☀️ O que fazer hoje · "+new Date(hoje+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"2-digit"}))}
  ${cal?`<div style="margin:-4px 0 8px;color:#FFD978;font-weight:800">${esc(cal[0])}</div>`:""}
  ${dom?lin("🔕","Domingo: <b>silêncio no grupo</b>. Só um story leve (\"loja aberta hoje\")."):
   lin("10h","<b>Bom dia</b> → Grupo VIP · Status · Stories<div style='color:#A1A1AA;margin-top:3px'>"+esc(bomDia)+"</div>",copia(bomDia))+
   lin("11h","<b>Aparelho do dia</b> → "+(s1?esc(mktNome(s1))+(s1.dias>=45?" <span style='color:#F87171'>(parado há "+s1.dias+" dias)</span>":""):"nada no estoque")+" · mande também no Status com o vídeo do aparelho real",ir(s1))+
   lin("12h","<b>Enquete</b> → "+(cal&&cal[1]?esc(cal[1]):"pergunta livre do dia")+"<div style='color:#A1A1AA;margin-top:3px'>Quem votar: o vendedor chama no privado (ele aperta Enviar).</div>",cal&&cal[1]?copia(cal[1]):"")+
   lin("19h","<b>Noite</b> → "+(s2?esc(mktNome(s2)):"VENDIDO do dia + vídeo")+" ou VENDIDO + vídeo da roleta",ir(s2))}
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
   <div style="flex:1;min-width:180px;background:#202024;border-radius:12px;padding:10px"><div style="color:#929299;font-size:.72rem">Ontem</div><b style="font-size:1.1rem">${d.ontem?d.ontem.vendas+" vendas · "+mktPreco(d.ontem.fat):"—"}</b></div>
   <div style="flex:2;min-width:220px;background:#202024;border-radius:12px;padding:10px"><div style="color:#929299;font-size:.72rem">Mês · meta ${mktPreco(d.metaMes)}</div><b style="font-size:1.1rem">${d.mes?mktPreco(d.mes.fat)+" ("+pm+"%)":"—"}</b><div style="height:6px;border-radius:9px;background:#29292D;margin-top:6px;overflow:hidden"><span style="display:block;height:100%;width:${pm}%;background:#E5B94F"></span></div></div>
   <button type="button" data-mktvai="mya" style="${bt};align-self:center">🖨️ Folha MyA de ontem</button></div></div>`;
 h+=`<div style="${box};display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:.84rem">
  <div style="display:flex;gap:8px;align-items:center;flex:1 1 320px;min-width:0"><input type="checkbox" id="mktRoleta" data-mktcfg="roleta" ${d.roleta?"checked":""} style="flex:none;width:18px;height:18px;margin:0"><span style="min-width:0;flex:1">🎰 Colocar "2 giros na Roleta de Natal" no texto <span style="color:#71717A">(ligue depois do OK do contador)</span></span></div>
  <div style="display:flex;gap:6px;align-items:center;flex:0 1 auto">🎁 Kit 360 AMET no parcelado: R$ <input type="number" min="1" step="1" data-mktcfg="kit" value="${esc(d.kit)}" aria-label="Valor do kit no parcelado" style="width:80px;background:#202024;border:1px solid #303034;color:#fff;border-radius:8px;padding:5px"></div></div>`;
 const mb="text-align:center;border:1px solid #303034;background:#202024;color:#D4D4D8;border-radius:10px;padding:8px 4px;font-weight:700;cursor:pointer;font-size:.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
 const card=o=>{const env=o.enviado,eh=envHoje(o),enviando=M.env[o.id];
  return`<div id="mkt-${esc(o.id)}" style="background:#171719;border:1px solid ${eh?"#22543d":"#29292D"};border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px;min-width:0">
   <img src="${mktArteUrl(o)}" alt="Arte da oferta ${esc(mktNome(o))}" style="width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:12px;background:#08281B">
   <div style="display:flex;gap:6px;align-items:center;font-size:.74rem;color:#A1A1AA"><label style="${mb};flex:1;display:block">📷 ${((M.d.fotos||{})[mktSlug(o)])?"Trocar foto própria":"Foto própria do aparelho"}<input type="file" accept="image/*" data-mktfoto="${esc(o.id)}" hidden></label>${((M.d.fotos||{})[mktSlug(o)])?`<div role="button" tabindex="0" data-mkttirafoto="${esc(o.id)}" style="${mb}">Usar a do Canva</div>`:""}</div>
   <div><b>${esc(mktNome(o))}</b><div style="color:#929299;font-size:.74rem">${esc(String(o.estado||"").replace(" (lacrado)",""))}${o.bateria?" · bateria "+o.bateria+"%":""} · na loja há <span style="color:${o.dias>=45?"#F87171":"inherit"}">${o.dias||0} dias</span>${o.mudou?" · <span style='color:#FFD978'>valor ajustado por você</span>":""}${o.cartaoAuto?" · <span style='color:#93C5FD' title='O preço a prazo do sistema estava abaixo do Pix: calculei Pix ÷ 0,9'>cartão recalculado</span>":""}</div></div>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:.74rem;color:#A1A1AA">
    <label>Pix<input type="text" inputmode="decimal" data-mktcampo="pix" data-id="${esc(o.id)}" value="${esc(String(o.pix).replace(".",","))}" style="width:100%;background:#202024;border:1px solid #303034;color:#fff;border-radius:8px;padding:6px"></label>
    <label>Cartão (sem o kit)<input type="text" inputmode="decimal" data-mktcampo="cartao" data-id="${esc(o.id)}" value="${esc(String(o.cartaoBase).replace(".",","))}" style="width:100%;background:#202024;border:1px solid #303034;color:#fff;border-radius:8px;padding:6px"></label></div>
   <label style="font-size:.78rem;display:flex;gap:6px;align-items:center"><input type="checkbox" data-mktcampo="kit" data-id="${esc(o.id)}" ${o.kit?"checked":""} style="flex:none;width:16px;height:16px;margin:0"> Kit 360 no parcelado → <b>12x ${mktBr(o.parcela)}</b></label>
   <textarea data-mktcampo="extra" data-id="${esc(o.id)}" rows="1" placeholder="Linha extra no texto (opcional)" style="height:36px;min-height:36px;background:#202024;border:1px solid #303034;color:#fff;border-radius:8px;padding:6px;font-size:.78rem;resize:vertical">${esc(o.extra||"")}</textarea>
   <details><summary style="cursor:pointer;color:#A1A1AA;font-size:.76rem">Ver o texto que vai junto</summary><pre style="white-space:pre-wrap;font-size:.74rem;color:#D4D4D8;background:#101012;border-radius:8px;padding:8px;margin:6px 0 0">${esc(o.texto)}</pre></details>
   ${env?`<div style="font-size:.76rem;color:#86EFAC">✅ Enviado ${eh?"hoje":"em "+new Date(env.em).toLocaleDateString("pt-BR")} às ${mktHora(env.em)}${env.por?" por "+esc(env.por):""} <button type="button" data-mktapaga="${esc(o.id)}" style="${bt};padding:3px 8px;font-size:.7rem">Apagar do grupo</button></div>`:""}
   <div role="button" tabindex="0" data-mktenvia="${esc(o.id)}" aria-disabled="${enviando?"true":"false"}" style="text-align:center;background:linear-gradient(135deg,#FFD978,#E5B94F);color:#141006;border-radius:12px;padding:11px 12px;font-weight:900;cursor:pointer;opacity:${enviando?.6:1}">${enviando?"Enviando…":eh?"📤 Enviar de novo no grupo":"📤 Enviar no grupo"}</div>
   <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">
    <div role="button" tabindex="0" data-mktcopia="${esc(o.id)}" style="${mb}">Copiar texto</div>
    <div role="button" tabindex="0" data-mktbaixa="${esc(o.id)}" style="${mb}">Baixar arte</div>
    <div role="button" tabindex="0" data-mktoculta="${esc(o.id)}" style="${mb}" title="Tirar da lista (ex.: reservado)">Ocultar</div></div></div>`};
 h+=`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin-bottom:14px">${vis.map(card).join("")||`<div style="${box}">Nenhum iPhone no estoque.</div>`}</div>`;
 if(ocu.length)h+=`<div style="${box}"><b>Ocultos (${ocu.length})</b> ${ocu.map(o=>`<button type="button" data-mktmostra="${esc(o.id)}" style="${bt};margin:4px">${esc(mktNome(o))} ↺</button>`).join("")}</div>`;
 h+=`<div style="color:#71717A;font-size:.72rem;text-align:right">Estoque lido às ${mktHora(d.em)} · <button type="button" data-mktrecarrega style="${bt};padding:3px 8px;font-size:.7rem">Atualizar</button></div>`;
 return dianaShell("marketing",h)}
document.addEventListener("click",async e=>{if(!e.target.closest||S.dianaSub!=="marketing")return;const M=S.mkt,t=e.target.closest("[data-mktenvia],[data-mktapaga],[data-mktcopia],[data-mktcopiatxt],[data-mktbaixa],[data-mktoculta],[data-mktmostra],[data-mktrecarrega],[data-mktvai],[data-mktir],[data-mkttirafoto]");if(!t)return;e.preventDefault();
 const ach=id=>((M.d&&M.d.itens)||[]).find(x=>x.id===id),ds=t.dataset;
 if(ds.mktrecarrega!=null){mktCarrega(true);return}
 if(ds.mkttirafoto){const o=ach(ds.mkttirafoto);if(!o)return;try{await mktPost("mkt_cfg",{foto:{slug:mktSlug(o),url:""}});toast("✓ Voltou a foto do Canva");mktCarrega(true)}catch(er){toast("Não salvou: "+er.message)}return}
 if(ds.mktvai){S.dianaSub=ds.mktvai;mpVai(false);return}
 if(ds.mktir){const el=document.getElementById("mkt-"+ds.mktir);if(el)el.scrollIntoView({behavior:"smooth",block:"center"});return}
 if(ds.mktcopiatxt!=null){copyText(ds.mktcopiatxt,t);return}
 if(ds.mktcopia){const o=ach(ds.mktcopia);if(o)copyText(o.texto,t);return}
 if(ds.mktbaixa){const o=ach(ds.mktbaixa);if(!o)return;const a=document.createElement("a");a.href=mktArteUrl(o);a.download="Oferta Natal "+mktNome(o).replace(/[^\w ]+/g," ").trim()+".jpg";document.body.appendChild(a);a.click();a.remove();return}
 if(ds.mktoculta||ds.mktmostra){try{await mktPost("mkt_salva",{id:ds.mktoculta||ds.mktmostra,oculta:!!ds.mktoculta});mktCarrega(true)}catch(er){toast("Não salvou: "+er.message)}return}
 if(ds.mktenvia){const o=ach(ds.mktenvia);if(!o||M.env[o.id])return;M.env[o.id]=1;mpVai(false);tique();
  try{try{await MKT_BG.decode()}catch(_){}{mktFoto(o);const fs2=((M.d&&M.d.fotos)||{})[mktSlug(o)]||(MKT_FOTOS.has(mktSlug(o))?"/fundos/iphones/"+mktSlug(o)+".png?v=1":"");if(fs2&&MKT_FOTO[fs2]){try{await MKT_FOTO[fs2].decode()}catch(_){}}}delete M.arte[o.id];const r=await mktPost("mkt_envia",{id:o.id,img:mktArteUrl(o),texto:o.texto});toast("📤 Oferta enviada no Grupo VIP");o.enviado={em:r.em,por:r.por,msgId:r.msgId}}catch(er){toast("Não enviou: "+er.message)}
  delete M.env[o.id];mpVai(false);return}
 if(ds.mktapaga){try{await mktPost("mkt_apaga",{id:ds.mktapaga});toast("🗑️ Apagada do grupo");const o=ach(ds.mktapaga);if(o)o.enviado=null;mpVai(false)}catch(er){toast("Não apagou: "+er.message)}return}
},true);
document.addEventListener("change",async e=>{const t=e.target;if(!t||!t.dataset||S.dianaSub!=="marketing")return;
 if(t.dataset.mktfoto){const f=t.files&&t.files[0],o=((S.mkt.d&&S.mkt.d.itens)||[]).find(x=>x.id===t.dataset.mktfoto);if(!f||!o)return;toast("Subindo a foto…");
  try{const bl=await fotoReduz(f);const r=await fetch("/api/midia?op=libsobe&tipo=foto&mime="+encodeURIComponent(bl.type||"image/jpeg")+"&nome="+encodeURIComponent("Foto "+mktNome(o))+"&por="+encodeURIComponent(S.nome||"Paulo"),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream"},body:bl});
   const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);await mktPost("mkt_cfg",{foto:{slug:mktSlug(o),url:j.url}});toast("✓ Foto do aparelho na arte (vale para "+mktNome(o).split(" · ").slice(0,1).join("")+" da mesma cor)");mktCarrega(true)}
  catch(er){toast("Não subiu: "+er.message)}t.value="";return}
 if(t.dataset.mktcampo){const b={id:t.dataset.id};b[t.dataset.mktcampo]=t.type==="checkbox"?t.checked:t.value;try{await mktPost("mkt_salva",b);toast("✓ Salvo (vai para o segundo cérebro)");mktCarrega(true)}catch(er){toast("Não salvou: "+er.message)}return}
 if(t.dataset.mktcfg){const b={};b[t.dataset.mktcfg]=t.type==="checkbox"?t.checked:+t.value;try{await mktPost("mkt_cfg",b);toast("✓ Salvo");mktCarrega(true)}catch(er){toast("Não salvou: "+er.message)}}
});

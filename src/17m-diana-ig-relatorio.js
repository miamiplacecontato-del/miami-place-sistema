/* RELATÓRIO DO INSTAGRAM PARA O MARKETING (03/12/2026): período × mesmo período do mês passado, em PDF e em texto para colar no grupo.
   Servidor: GET /api/ads?op=ig_relatorio (api/_igrelatorio.js). Nada é enviado sozinho: o texto é copiado ou passa pelo "Compartilhar" do celular. */
S.ig=S.ig||{};S.ig.rel=S.ig.rel||{modo:"mes",de:"",ate:"",carr:false,erro:"",d:null,an:null};
const igHojeBR=()=>new Date(Date.now()-3*36e5).toISOString().slice(0,10);
const igSomaDia=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*864e5).toISOString().slice(0,10);
function igRelPeriodo(){const r=S.ig.rel,hoje=igHojeBR();
  if(r.modo==="7")return{de:igSomaDia(hoje,-6),ate:hoje};
  if(r.modo==="mespass"){const fimAnt=igSomaDia(hoje.slice(0,8)+"01",-1);return{de:fimAnt.slice(0,8)+"01",ate:fimAnt}}
  if(r.modo==="custom"&&/^\d{4}-\d{2}-\d{2}$/.test(r.de||"")&&/^\d{4}-\d{2}-\d{2}$/.test(r.ate||""))return{de:r.de,ate:r.ate};
  return{de:hoje.slice(0,8)+"01",ate:hoje}}
const igRelVar=l=>{if(l.pct==null)return l.atual!=null&&l.anterior==null?"sem registro":(l.atual!=null&&l.anterior===0?"novo":"—");return(l.pct>0?"+":"")+l.pct+"%"};
const igRelBom=l=>l.pct==null?null:(l.k==="deixou"?l.pct<=0:l.pct>=0);
const igRelV=(l,v)=>v==null?"—":l.tipo==="%"?String(v).replace(".",",")+"%":(+v).toLocaleString("pt-BR");
function igRelBox(){const r=S.ig.rel,R=r.d,hoje=igHojeBR(),p=igRelPeriodo();
  const modos=[["mes","Este mês (dia 1 até hoje)"],["mespass","Mês passado"],["7","Últimos 7 dias"],["custom","Escolher datas"]].map(([k,n])=>igBtn(`data-igrelmodo="${k}"`,n,r.modo===k)).join("");
  let corpo="";
  if(r.erro)corpo=`<div style="color:#F87171;font-size:.85rem;margin-top:10px">Não gerou: ${esc(r.erro)}</div>`;
  else if(r.carr)corpo=`<div style="color:#A1A1AA;margin-top:12px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo o Instagram e montando o relatório… (até 40 segundos)</div>`;
  else if(R){
    const linhas=R.linhas.filter(l=>l.atual!=null||l.anterior!=null).map(l=>{const b=igRelBom(l);return`<div style="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:6px;padding:6px 0;border-bottom:1px solid #26262C;font-size:.8rem;align-items:center"><span>${esc(l.nome)}</span><b style="text-align:right">${igRelV(l,l.atual)}</b><span style="text-align:right;color:#A1A1AA">${igRelV(l,l.anterior)}</span><b style="text-align:right;color:${b==null?"#A1A1AA":b?"#22C55E":"#EF4444"}">${igRelVar(l)}</b></div>`}).join("");
    corpo=`<div style="margin-top:14px"><div style="font-size:.78rem;color:#A1A1AA;margin-bottom:6px">📅 <b style="color:#F4F4F5">${esc(R.rotulo)}</b> × ${esc(R.rotuloAnt)} (mesmo período do mês passado)${R.porIA?"":" · análise por regras (sem IA agora)"} · 🟢 puxado ao vivo às ${new Date(R.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</div>
     ${R.destaque?`<div style="background:#221d0c;border:1px solid #3a3010;border-radius:12px;padding:10px 12px;font-size:.88rem;margin-bottom:10px">⭐ ${esc(R.destaque)}</div>`:""}
     <div style="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:6px;font-size:.68rem;color:#7A7A82;text-transform:uppercase;letter-spacing:.05em;padding-bottom:4px"><span>Métrica</span><span style="text-align:right">Agora</span><span style="text-align:right">Mês passado</span><span style="text-align:right">Variação</span></div>${linhas}
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 8px"><button type="button" class="pri" data-igrelcopia style="flex:1 1 160px;min-height:44px">📋 Copiar texto (grupo)</button><button type="button" data-igrelzap style="flex:1 1 160px;min-height:44px">💬 Enviar no WhatsApp</button><button type="button" data-igrelpdf style="flex:1 1 140px;min-height:44px">📄 Baixar PDF completo</button><button type="button" data-igrelimp style="flex:1 1 120px;min-height:44px">🖨 Imprimir</button></div>
     <div style="font-size:.72rem;color:#A1A1AA;margin-bottom:8px">${r.an?"O PDF traz tudo da aba: números, gráfico de alcance, stories, seguidores por dia, posts com foto, formatos, melhor horário, público e a comparação com o mês passado.":"⚠ Os detalhes da aba não carregaram: o PDF sai só com a comparação. Toque em Gerar de novo."}</div>
     <textarea readonly data-igreltxt style="width:100%;min-height:220px;font-size:.78rem;line-height:1.45;background:#101014;border:1px solid #29292D;border-radius:12px;color:#E4E4E7;padding:10px">${esc(R.texto)}</textarea>
     ${(R.avisos||[]).length?`<div style="font-size:.7rem;color:#A1A1AA;margin-top:6px">Avisos da Meta: ${esc(R.avisos.join(" · "))}</div>`:""}</div>`}
  return`<div style="${IGB};border-color:#3b5bdb;background:linear-gradient(180deg,#14183a,#14141a)"><div style="font-weight:800;font-size:1rem">📤 Relatório para o marketing</div>
   <div style="font-size:.8rem;color:#A1A1AA;margin:2px 0 10px">Compara com o <b>mesmo período do mês passado</b> e diz onde melhorar. Sai em PDF e em texto pronto para o grupo.</div>
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${modos}</div>
   ${r.modo==="custom"?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><label class="f" style="flex:1 1 140px;margin:0"><small>De</small><input type="date" data-igrelde value="${esc(r.de||p.de)}" max="${hoje}"></label><label class="f" style="flex:1 1 140px;margin:0"><small>Até</small><input type="date" data-igrelate value="${esc(r.ate||p.ate)}" max="${hoje}"></label></div>`:`<div style="font-size:.78rem;color:#A1A1AA;margin-bottom:10px">Período: <b style="color:#F4F4F5">${p.de.split("-").reverse().join("/")}</b> até <b style="color:#F4F4F5">${p.ate.split("-").reverse().join("/")}</b></div>`}
   <button type="button" class="pri" data-igrelgera ${r.carr?"disabled":""} style="min-height:44px;width:100%">${R?"🔄 Gerar de novo":"Gerar relatório"}</button>${corpo}</div>`}

async function igRelGera(fresca){const r=S.ig.rel;if(r.carr)return;
  if(r.modo==="custom"){const de=document.querySelector("[data-igrelde]"),ate=document.querySelector("[data-igrelate]");if(de)r.de=de.value;if(ate)r.ate=ate.value;if(!r.de||!r.ate)return toast("Escolha as duas datas")}
  const p=igRelPeriodo();r.carr=true;r.erro="";mpVai(false);
  try{const [j,an]=await Promise.all([fetch("/api/ads?op=ig_relatorio&de="+p.de+"&ate="+p.ate+(fresca?"&fresca=1":""),{credentials:"same-origin"}).then(async x=>{const o=await x.json().catch(()=>({}));if(!x.ok)throw new Error((o.error&&o.error.message)||"Erro "+x.status);return o}),
    fetch("/api/ads?op=ig_analise&de="+p.de+"&ate="+p.ate+(fresca?"&fresca=1":""),{credentials:"same-origin"}).then(async x=>{const o=await x.json().catch(()=>({}));return x.ok&&!o.error?o:null}).catch(()=>null)]);r.d=j;r.an=an}
  catch(e){r.erro=e.message}
  r.carr=false;mpVai(false)}

// PDF COMPLETO (04/12/2026, pedido do Paulo): tudo o que a aba Instagram mostra, no período escolhido, em A4 para imprimir.
// Usa o relatório (× mesmo período do mês passado) + a análise do período (op=ig_analise&de&ate, × mesmo nº de dias logo antes). Fotos dos posts via op=ig_thumb.
async function igRelImg(u,bw,bh){if(!u)return null;try{const b=await fetch("/api/ads?op=ig_thumb&u="+encodeURIComponent(u),{credentials:"same-origin"}).then(r=>{if(!r.ok)throw new Error("x");return r.blob()});
  const bm=await createImageBitmap(b),alvo=bw/bh,ar=bm.width/bm.height;let sw=bm.width,sh=bm.height,sx=0,sy=0;if(ar>alvo){sw=bm.height*alvo;sx=(bm.width-sw)/2}else{sh=bm.width/alvo;sy=(bm.height-sh)/2}
  const c=document.createElement("canvas");c.width=180;c.height=Math.round(180/alvo);c.getContext("2d").drawImage(bm,sx,sy,sw,sh,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.78)}catch(_){return null}}
async function igRelImgs(L){const out=new Array(L.length);let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<L.length){const k=i++;out[k]=await igRelImg(L[k][0],L[k][1],L[k][2])}}));return out}
const igRelDia=ms=>new Date(ms-3*36e5).toISOString().slice(0,10);
const igRelBR=d=>d?d.split("-").reverse().join("/"):"";

async function igRelPdf(modo,janela){const R=S.ig.rel.d,A=S.ig.rel.an;if(!R)return;
  await carregaLib(LIB_PDF,"jspdf");const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"}),W=210,M=14,CW=W-2*M;let y=16;
  const sem=s=>String(s==null?"":s).replace(/▲/g,"+").replace(/▼/g,"-").replace(/[–—]/g,"-").replace(/[“”]/g,'"').replace(/[^\x20-\x7EÀ-ÿ]/g,"").replace(/ {2,}/g," ").trim();
  const cor=(r,g,b)=>doc.setTextColor(r,g,b),fonte=(t,n)=>{doc.setFont("helvetica",t);doc.setFontSize(n)};
  const novaPag=n=>{if(y+n>282){doc.addPage();y=16}};
  const VERDE=[16,140,80],VERM=[200,40,60],CINZA=[120,120,130];
  const vr=(a,b,inv)=>{if(a==null)return["",null];if(!b&&!a)return["igual",null];if(!b)return["novo",true];const p=Math.round((a-b)/b*100);return[(p>0?"+":"")+p+"%",p===0?null:(inv?p<0:p>0)]};
  const corVr=b=>cor(...(b==null?CINZA:b?VERDE:VERM));
  const titulo=(t,sub,extra)=>{novaPag((sub?22:18)+(extra||0));y+=2;cor(20,24,58);fonte("bold",12.5);doc.text(sem(t),M,y);doc.setDrawColor(59,91,219);doc.setLineWidth(.5);doc.line(M,y+1.8,M+CW,y+1.8);doc.setLineWidth(.2);y+=6.5;if(sub){fonte("normal",8.5);cor(...CINZA);doc.text(sem(sub),M,y);y+=5}fonte("normal",10);cor(40,40,50)};
  const paragrafo=(t,tam,larg)=>{fonte("normal",tam||10);const P=doc.splitTextToSize(sem(t),larg||CW);novaPag(P.length*(tam||10)*.42+2);doc.text(P,M,y);y+=P.length*(tam||10)*.42+2};
  const itens=L=>{fonte("normal",10);cor(40,40,50);for(const t of L){const P=doc.splitTextToSize(sem(t),CW-6);if(!P.length||!P[0])continue;novaPag(P.length*4.6+2);doc.text("-",M+1,y);doc.text(P,M+5,y);y+=P.length*4.6+1.6}y+=2};
  // barras deitadas: [nome, valor, extra]
  const barrasH=(L,x,w,rgb,fmt)=>{const mx=Math.max(1,...L.map(l=>+l[1]||0)),lw=Math.min(30,w*.38);fonte("bold",8.5);const vw=Math.max(10,...L.map(([n,v,ex])=>doc.getTextWidth(sem((fmt?fmt(v):igN(v))+(ex?" "+ex:"")))))+3,bw=Math.max(8,w-lw-vw);let yy=y;
    for(const [n,v,ex] of L){fonte("normal",8.5);cor(60,60,70);doc.text(doc.splitTextToSize(sem(n),lw-1)[0]||"",x,yy+3);doc.setFillColor(236,236,242);doc.rect(x+lw,yy+.6,bw,3.4,"F");doc.setFillColor(...rgb);doc.rect(x+lw,yy+.6,Math.max(.4,bw*(+v||0)/mx),3.4,"F");
      fonte("bold",8.5);cor(30,30,40);doc.text(sem((fmt?fmt(v):igN(v))+(ex?" "+ex:"")),x+w,yy+3,{align:"right"});yy+=5.6}return yy};
  // barras em pé: [[dia, valor]]
  const barrasV=(L,x,w,h,rgb,rot)=>{const n=L.length||1,mx=Math.max(1,...L.map(l=>+l[1]||0)),pa=w/n,bw=Math.min(9,pa*.68),passo=Math.ceil(n/16);doc.setDrawColor(210,210,220);doc.line(x,y+h,x+w,y+h);
    L.forEach(([d,v],i)=>{const bh=(+v||0)/mx*(h-5),bx=x+i*pa+(pa-bw)/2;doc.setFillColor(...rgb);if(bh>0)doc.rect(bx,y+h-bh,bw,bh,"F");fonte("normal",6.3);
      if(v&&n<=31){cor(40,40,50);doc.text(String(igN(v)),bx+bw/2,y+h-bh-1,{align:"center"})}if(i%passo===0){cor(...CINZA);doc.text(sem(rot?rot(d,i):d2(d)),bx+bw/2,y+h+3.2,{align:"center"})}});y+=h+9};
  // gráfico de linhas: agora (dourado) × antes (tracejado)
  const linhas=(eixo,a,b,h)=>{const x0=M+10,w=CW-12,n=eixo.length,mx=Math.max(1,...a,...b),X=i=>x0+(n<=1?w/2:i*w/(n-1)),Y=v=>y+h-(v/mx)*(h-4);
    doc.setDrawColor(210,210,220);doc.line(x0,y+h,x0+w,y+h);doc.setLineDashPattern([.8,1],0);doc.line(x0,Y(mx/2),x0+w,Y(mx/2));doc.line(x0,Y(mx),x0+w,Y(mx));doc.setLineDashPattern([],0);
    fonte("normal",6.5);cor(...CINZA);doc.text(igK(mx),x0-1.5,Y(mx)+1,{align:"right"});doc.text(igK(mx/2),x0-1.5,Y(mx/2)+1,{align:"right"});doc.text("0",x0-1.5,y+h+1,{align:"right"});
    doc.setDrawColor(150,145,180);doc.setLineWidth(.35);doc.setLineDashPattern([1.4,1],0);for(let i=1;i<n;i++)doc.line(X(i-1),Y(b[i-1]||0),X(i),Y(b[i]||0));doc.setLineDashPattern([],0);
    doc.setDrawColor(210,150,20);doc.setLineWidth(.7);for(let i=1;i<n;i++)doc.line(X(i-1),Y(a[i-1]||0),X(i),Y(a[i]||0));doc.setLineWidth(.2);doc.setFillColor(210,150,20);
    const passo=Math.ceil(n/14);for(let i=0;i<n;i++){doc.circle(X(i),Y(a[i]||0),.7,"F");if(n<=16){fonte("normal",6);cor(120,90,10);doc.text(igK(a[i]||0),X(i),Y(a[i]||0)-1.6,{align:"center"})}if(i%passo===0){fonte("normal",6.3);cor(...CINZA);doc.text(d2(eixo[i]),X(i),y+h+3.4,{align:"center"})}}
    y+=h+6;fonte("normal",7.5);doc.setDrawColor(210,150,20);doc.setLineWidth(.7);doc.line(M+10,y-1,M+16,y-1);doc.setLineWidth(.2);cor(60,60,70);doc.text("período escolhido",M+18,y);doc.setDrawColor(150,145,180);doc.setLineDashPattern([1.4,1],0);doc.line(M+50,y-1,M+56,y-1);doc.setLineDashPattern([],0);doc.text("período anterior",M+58,y);y+=5};
  // cartão de número (igual aos da tela)
  const cartao=(x,yy,w,h,nome,v,ant,dica,inv,dec)=>{doc.setFillColor(246,246,250);doc.setDrawColor(226,226,234);doc.roundedRect(x,yy,w,h,2,2,"FD");fonte("bold",7.6);cor(110,110,120);doc.text(sem(nome),x+3,yy+4.8);
    fonte("bold",15);cor(25,25,35);doc.text(v==null?"-":dec?igDec(v):igK(v),x+3,yy+12.2);const [t,b]=vr(v,ant,inv);fonte("bold",7.6);corVr(b);doc.text(t,x+3,yy+16.8);const tw=t?doc.getTextWidth(t)+1.5:0;
    fonte("normal",7.3);cor(...CINZA);doc.text(sem("antes: "+(ant==null?"-":dec?igDec(ant):igK(ant))),x+3+tw,yy+16.8);if(dica){fonte("normal",6.6);doc.text(doc.splitTextToSize(sem(dica),w-5).slice(0,2),x+3,yy+20.6)}};

  const usuario=(A&&A.conta&&A.conta.usuario)||R.conta.usuario,seg=(A&&A.conta&&A.conta.seguidores)||R.conta.seguidores;
  const fotos=A?[...A.posts].filter(p=>Date.parse(p.ts)>=A.periodo.ini&&Date.parse(p.ts)<A.periodo.fim).sort((x,z)=>(z.reach||0)-(x.reach||0)):[];
  const imgs=await igRelImgs([[A&&A.conta&&A.conta.foto,1,1],...fotos.map(p=>[p.thumb,4,5])]);
  // ---------- cabeçalho ----------
  doc.setFillColor(20,24,58);doc.rect(0,0,W,34,"F");let xt=M;if(imgs[0]){doc.addImage(imgs[0],"JPEG",M,7,20,20);xt=M+24}
  cor(255,255,255);fonte("bold",17);doc.text("Relatório completo do Instagram",xt,15);fonte("normal",10);doc.text(sem("@"+usuario+"  |  Miami Place  |  "+igN(seg)+" seguidores"),xt,22);
  fonte("bold",10);cor(255,217,120);doc.text(sem("Período: "+igRelBR(R.de)+" até "+igRelBR(R.ate)),xt,28.5);y=44;
  if(A){const a=A.atual,b=A.anterior,liq=(a.seguiu||0)-(a.deixou||0),antDe=igRelBR(igRelDia(A.periodo.iniAnt)),antAte=igRelBR(igRelDia(A.periodo.ini-1));
    const [pr]=vr(a.reach,b.reach),[pi]=vr(a.total_interactions,b.total_interactions);
    fonte("normal",8.5);cor(...CINZA);doc.text(sem("Os números abaixo comparam com o período anterior de mesmo tamanho ("+antDe+" a "+antAte+"). Mais adiante, a comparação com o mesmo período do mês passado."),M,y,{maxWidth:CW});y+=8;
    const txt="Neste período o Instagram alcançou "+igN(a.reach)+" contas ("+pr+") e teve "+igN(a.total_interactions)+" interações ("+pi+"). Foram "+igN(a.posts)+" posts no feed (antes: "+igN(b.posts)+") e "+igN(a.stories)+" stories. Ganhou "+igN(a.seguiu)+" e perdeu "+igN(a.deixou)+" seguidores (saldo "+(liq>=0?"+":"")+igN(liq)+").";
    fonte("normal",10.5);const P=doc.splitTextToSize(sem(txt),CW-8);doc.setFillColor(255,248,225);doc.setDrawColor(240,220,160);doc.roundedRect(M,y-1,CW,P.length*4.8+6,2,2,"FD");cor(70,55,10);doc.text(P,M+4,y+4);y+=P.length*4.8+11;
    // 9 cartões (3 × 3)
    const ST=A.stories||{},cw=(CW-8)/3,ch=24;
    const K=[["Contas alcançadas",a.reach,b.reach,"pessoas diferentes que viram"],["Visualizações",a.views,b.views,"quantas vezes foi visto"],["Interações",a.total_interactions,b.total_interactions,"curtidas + coment. + salvos + compart."],
      ["Contas engajadas",a.accounts_engaged,b.accounts_engaged,"pessoas que interagiram"],["Novos seguidores",a.seguiu,b.seguiu,"deixaram de seguir: "+igN(a.deixou)],["Visitas ao perfil",a.profile_views,b.profile_views,""],
      ["Toques no link/botões",(a.website_clicks||0)+(a.profile_links_taps||0),(b.website_clicks||0)+(b.profile_links_taps||0),"WhatsApp, site, ligar"],["Posts no feed",a.posts,b.posts,"média de "+igDec(A.feedPorDia)+" por dia - alcance médio "+igN(a.postsReach)],
      ["Stories por dia",ST.porDia,ST.porDiaAnt,igN(ST.total)+" no período - cada um vê "+igN(ST.reach),false,true]];
    K.forEach((k,i)=>{if(i%3===0)novaPag(ch+3);cartao(M+(i%3)*(cw+4),y,cw,ch,k[0],k[1],k[2],k[3],k[4],k[5]);if(i%3===2)y+=ch+3});y+=2;
    // interações por tipo
    titulo("Interações por tipo");const T=[["Curtidas","likes"],["Comentários","comments"],["Compartilhamentos","shares"],["Salvamentos","saves"]],tw=(CW-9)/4;novaPag(22);
    T.forEach(([n,k],i)=>cartao(M+i*(tw+3),y,tw,19,n,a[k],b[k]));y+=24;
    // alcance por dia
    if(A.serie&&A.serie.dias.length){titulo("Alcance por dia","contas alcançadas em cada dia (a Meta fecha o dia seguinte; hoje pode estar parcial)");novaPag(60);linhas(A.serie.dias,A.serie.reach,A.serie.reachAnt,46)}
  }
  // ---------- comparação com o mês passado (relatório) ----------
  titulo("Comparação com o mesmo período do mês passado",R.rotulo+"  x  "+R.rotuloAnt,40);
  if(R.destaque){fonte("normal",10);const L=doc.splitTextToSize(sem(R.destaque),CW-8);novaPag(L.length*5+8);doc.setFillColor(255,248,225);doc.roundedRect(M,y-4,CW,L.length*5+6,2,2,"F");cor(90,70,10);doc.text(L,M+4,y+1);y+=L.length*5+8}
  novaPag(14);doc.setFillColor(238,240,250);doc.rect(M,y-4.5,CW,7,"F");cor(60,60,90);fonte("bold",9);const cx=[M+2,M+108,M+144,M+CW-2];doc.text("Métrica",cx[0],y);doc.text("Agora",cx[1],y,{align:"right"});doc.text("Mês passado",cx[2],y,{align:"right"});doc.text("Variação",cx[3],y,{align:"right"});y+=7;
  for(const l of R.linhas.filter(l=>l.atual!=null||l.anterior!=null)){novaPag(7);const b=igRelBom(l);fonte("normal",10);cor(30,30,30);doc.text(sem(l.nome),cx[0],y);fonte("bold",10);doc.text(sem(igRelV(l,l.atual)),cx[1],y,{align:"right"});fonte("normal",10);cor(110,110,120);doc.text(sem(igRelV(l,l.anterior)),cx[2],y,{align:"right"});
    corVr(b);fonte("bold",10);doc.text(sem(igRelVar(l)),cx[3],y,{align:"right"});doc.setDrawColor(228,228,236);doc.line(M,y+2,W-M,y+2);y+=7}
  y+=2;
  if(A){const ST=A.stories;
    // stories
    if(ST){titulo("Stories","média de "+igDec(ST.porDia)+" por dia"+(ST.porDiaAnt!=null?" (antes: "+igDec(ST.porDiaAnt)+")":""));novaPag(22);const Q=[["Stories no período",ST.total],["Alcance médio de cada um",ST.reach],["Visualizações médias",ST.views],["Respostas no direct",ST.replies],["Compartilhamentos",ST.shares]],qw=(CW-12)/5;
      Q.forEach(([n,v],i)=>{const x=M+i*(qw+3);doc.setFillColor(246,246,250);doc.setDrawColor(226,226,234);doc.roundedRect(x,y,qw,15,2,2,"FD");fonte("bold",6.8);cor(110,110,120);doc.text(doc.splitTextToSize(sem(n),qw-4)[0],x+2.5,y+4.5);fonte("bold",13);cor(25,25,35);doc.text(igN(v),x+2.5,y+11.5)});y+=20;
      if(ST.dias&&ST.dias.length){fonte("normal",8.5);cor(...CINZA);doc.text("Stories postados por dia",M,y);y+=3;novaPag(30);barrasV(ST.dias,M,CW,24,[168,85,247])}
      if(!ST.completo){fonte("normal",7.5);cor(...CINZA);paragrafo("A Meta só mostra os stories das últimas 24 h; a DIANA guarda cada um desde "+new Date(ST.desde).toLocaleDateString("pt-BR")+", então antes disso a contagem fica incompleta.",7.5)}}
    // novos seguidores por dia
    const nv=A.novosPorDia||[];if(nv.length){titulo("Novos seguidores por dia","total: "+igN(nv.reduce((s,x)=>s+x[1],0))+" (a Meta só guarda os últimos 30 dias)");novaPag(34);barrasV(nv,M,CW,26,[34,197,94])}
    // o que os números dizem
    if((A.dicas||[]).length){titulo("O que os números dizem");itens(A.dicas)}
    // posts do período com foto
    titulo("Posts do período ("+fotos.length+")","do maior para o menor alcance - média do período: "+igN(fotos.length?fotos.reduce((s,p)=>s+p.reach,0)/fotos.length:0)+" contas por post",26);
    const medR=fotos.length?fotos.reduce((s,p)=>s+p.reach,0)/fotos.length:0;if(!fotos.length)paragrafo("Nenhum post no feed neste período.");
    fotos.forEach((p,i)=>{const h=24;novaPag(h+2);const im=imgs[i+1],t=(IG_TIPO2[p.tipo]||IG_TIPO2.foto)[0];doc.setDrawColor(232,232,240);doc.roundedRect(M,y,CW,h,1.5,1.5,"S");
      if(im)doc.addImage(im,"JPEG",M+1.5,y+1.5,16.8,21);else{doc.setFillColor(236,236,242);doc.rect(M+1.5,y+1.5,16.8,21,"F")}
      const x=M+21,dt=new Date(p.ts).toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit",timeZone:"America/Sao_Paulo"}),hr=new Date(p.ts).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});
      fonte("bold",9);cor(20,24,58);doc.text(sem((i+1)+". "+t+" - "+dt+" "+hr),x,y+5);const tag=p.reach>=medR*1.3?["ACIMA DA MÉDIA",VERDE]:p.reach<medR*.6?["abaixo da média",VERM]:null;if(tag){const tw2=doc.getTextWidth(sem((i+1)+". "+t+" - "+dt+" "+hr));fonte("bold",7.5);cor(...tag[1]);doc.text(tag[0],x+tw2+3,y+5)}
      fonte("normal",8.3);cor(70,70,80);doc.text(doc.splitTextToSize(sem(p.legenda||"(sem legenda)"),CW-24).slice(0,2),x,y+9.6);
      const N=[["Alcance",p.reach],["Visualiz.",p.views],["Curtidas",p.likes],["Coment.",p.comments],["Salvos",p.saved],["Compart.",p.shares],["Engaj.",igDec(p.taxa)+"%"]].concat(p.assistido?[["Assistido",igDec(p.assistido)+"s"]]:[]),nw=(CW-23)/N.length;
      N.forEach(([n,v],k)=>{fonte("normal",6.5);cor(...CINZA);doc.text(n,x+k*nw,y+17.3);fonte("bold",9);cor(25,25,35);doc.text(typeof v==="number"?igN(v):String(v),x+k*nw,y+21.3)});
      if(p.link)doc.link(M,y,CW,h,{url:p.link});y+=h+2});y+=2;
    // formatos
    const F=A.formatos||[];if(F.length){titulo("Qual formato dá mais resultado",(A.formatosDoPeriodo?"média por post neste período e no anterior":"média por post nos últimos 90 dias")+" - alcance médio (quantidade de posts)");novaPag(F.length*6+4);y=barrasH(F.map(f=>[f.nome,f.reach,"("+f.n+") - engaj. "+igDec(f.taxa)+"%"]),M,CW,[210,150,20])+3}
    // melhor dia e horário
    const S7=A.semana||[],on=(A.publico||{}).online;
    if(S7.some(x=>x.n)||on||(A.horas||[]).some(x=>x.n)){titulo("Melhor dia e horário",(A.melhorHora!=null?"melhor horário: "+A.melhorHora+"h":"")+(A.melhorDia?"  -  melhor dia: "+A.melhorDia:""),46);
      if(S7.some(x=>x.n)){novaPag(48);fonte("normal",8.5);cor(...CINZA);doc.text("Alcance médio dos posts por dia da semana",M,y);y+=3;y=barrasH(S7.map(x=>[x.dia,x.reach,x.n?"("+x.n+")":""]),M,CW,[59,130,246],igK)+4}
      const V=on||(A.horas||[]).map(h=>h.reach);if(V.length){novaPag(36);fonte("normal",8.5);cor(...CINZA);doc.text(on?"Quando os seguidores estão online (horário de Brasília)":"Alcance médio pelo horário em que o post saiu",M,y);y+=3;barrasV(V.map((v,h)=>[h,v]),M,CW,24,[255,138,216],h=>h+"h")}}
    // público
    const P=A.publico||{},gen={F:"Mulheres",M:"Homens",U:"Não informado"};
    if((P.cidade||[]).length||(P.idade||[]).length){titulo("Quem segue a loja","dados de hoje da Meta (não mudam com o período)",40);const y0=y,cw3=(CW-8)/3;let fim=y0;novaPag(50);
      [["Cidades",(P.cidade||[]).map(([n,v])=>[String(n).split(",")[0],v]),[59,130,246]],["Idade",[...(P.idade||[])].sort((x,z)=>String(x[0]).localeCompare(String(z[0]))),[168,85,247]],["Gênero",(P.genero||[]).map(([n,v])=>[gen[n]||n,v]),[236,72,153]]].forEach(([n,L,rgb],i)=>{y=y0;fonte("bold",9);cor(60,60,70);doc.text(n,M+i*(cw3+4),y);y+=2.5;fim=Math.max(fim,barrasH(L,M+i*(cw3+4),cw3,rgb))});y=fim+4}
    // automações
    const au=A.auto;if(au&&(au.coment||au.direct||au.comentAnt||au.directAnt)){titulo("Automações trabalhando");paragrafo("A DIANA respondeu "+au.coment+" comentário(s) (antes: "+au.comentAnt+") e "+au.direct+" direct(s) (antes: "+au.directAnt+") no período.")}
  }else{titulo("Detalhes");paragrafo("Os detalhes da aba (gráfico, stories, posts com foto, formatos, horários e público) não carregaram agora. Toque em Gerar de novo para tentar outra vez.")}
  // ---------- melhores posts / onde melhorar / plano ----------
  if(!A&&R.top.length){titulo("Melhores posts do período");for(const [i,p] of R.top.entries()){novaPag(12);fonte("bold",10);cor(40,40,50);doc.text(sem((i+1)+". "+p.tipoNome+" de "+p.data.split("-").reverse().slice(0,2).join("/")+": "+p.reach.toLocaleString("pt-BR")+" de alcance, "+p.inter.toLocaleString("pt-BR")+" interações"),M,y);y+=5;fonte("normal",10);if(p.link){cor(40,90,200);doc.textWithLink(sem(p.link),M+4,y,{url:p.link});cor(40,40,50);y+=6}else y+=2}y+=2}
  if((R.melhorar||[]).length){titulo("Onde melhorar");itens(R.melhorar)}
  if((R.plano||[]).length){titulo("Plano dos próximos dias");itens(R.plano)}
  const av=[...new Set([...(R.avisos||[]),...((A&&A.avisos)||[])])];if(av.length){titulo("Avisos da Meta");fonte("normal",7.5);cor(...CINZA);for(const t of av)paragrafo("- "+t,7.5)}
  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);fonte("normal",7.5);cor(140,140,150);doc.text(sem("@"+usuario+"  |  "+igRelBR(R.de)+" a "+igRelBR(R.ate)+"  |  gerado pela DIANA em "+new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"})+"  |  pág. "+i+"/"+n),M,291)}
  const nome="Instagram Relatorio "+R.de+" a "+R.ate+".pdf",blob=doc.output("blob");
  if(modo==="imprimir"){const url=URL.createObjectURL(blob);if(janela&&!janela.closed)janela.location.href=url;else window.open(url,"_blank");toast("PDF aberto: use o botão de imprimir dele");return}
  const arq=new File([blob],nome,{type:"application/pdf"}),toque=window.matchMedia&&matchMedia("(pointer:coarse)").matches;
  if(toque&&navigator.canShare&&navigator.canShare({files:[arq]})){try{await navigator.share({files:[arq],title:nome})}catch(_){}}
  else{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
  toast("PDF gerado")}

document.addEventListener("click",async e=>{const t=e.target,b=t&&t.closest&&t.closest("[data-igrelmodo],[data-igrelgera],[data-igrelcopia],[data-igrelzap],[data-igrelpdf],[data-igrelimp]");if(!b)return;const r=S.ig.rel;
  if(b.hasAttribute("data-igrelmodo")){r.modo=b.dataset.igrelmodo;r.d=null;r.an=null;r.erro="";mpVai(false);return}
  if(b.hasAttribute("data-igrelgera")){igRelGera(true);return}
  if(!r.d)return;
  if(b.hasAttribute("data-igrelcopia")){const ta=document.querySelector("[data-igreltxt]");let ok=false;try{await navigator.clipboard.writeText(r.d.texto);ok=true}catch(_){if(ta){ta.focus();ta.select();try{ok=document.execCommand("copy")}catch(_){}}}toast(ok?"✓ Texto copiado: é só colar no grupo":"Não consegui copiar: selecione o texto e copie");return}
  if(b.hasAttribute("data-igrelzap")){if(navigator.share){try{await navigator.share({text:r.d.texto})}catch(_){}}else window.open("https://wa.me/?text="+encodeURIComponent(r.d.texto),"_blank","noopener");return}
  if(b.hasAttribute("data-igrelpdf")||b.hasAttribute("data-igrelimp")){const imp=b.hasAttribute("data-igrelimp"),jan=imp?window.open("","_blank"):null;if(jan)try{jan.document.write("<p style='font:16px sans-serif;padding:20px'>Montando o PDF…</p>")}catch(_){}
    b.disabled=true;const tx=b.textContent;b.textContent="Gerando…";try{await igRelPdf(imp?"imprimir":"baixar",jan)}catch(er){if(jan)jan.close();toast("Não gerou o PDF: "+er.message)}b.disabled=false;b.textContent=tx}});

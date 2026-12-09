/* ============ ADS (gerenciador de anúncios do Facebook e Instagram) ============ */
S.adsPer="hoje";S.ads={};S.adsErr=null;S.adsCarregando=false;S.adsCamp=null;S.adsDet=null;S.adsMexendo=false;
const ADS_PER=[["hoje","Hoje"],["ontem","Ontem"],["7d","7 dias"],["mes","Este mês"]];
async function adsGet(q){const r=await fetch("/api/ads?"+q,{credentials:"same-origin"}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
async function loadAds(forca){const per=S.adsPer,c=S.ads[per];if(S.adsCarregando||(!forca&&c&&Date.now()-c.em<55000))return;S.adsCarregando=true;
  try{S.ads[per]=await adsGet("per="+per+(forca?"&fresco=1":""));S.adsErr=null}catch(e){S.adsErr=e.message}finally{S.adsCarregando=false}if(S.tab==="ads"||S.tab==="hoje")render()}
async function loadAdsDet(forca){const id=S.adsCamp,per=S.adsPer,d=S.adsDet;if(!id||(!forca&&d&&d.id===id&&d.per===per&&Date.now()-d.em<55000)||S.adsDetCarregando)return;S.adsDetCarregando=true;
  try{const j=await adsGet("op=campanha&per="+per+"&id="+encodeURIComponent(id));if(S.adsCamp===id)S.adsDet=j;S.adsErr=null}catch(e){S.adsErr=e.message}finally{S.adsDetCarregando=false}if(S.tab==="ads")render()}
setInterval(()=>{if(document.visibilityState!=="visible"||S.tab!=="ads"||S.adsMexendo)return;if(S.adsCamp)loadAdsDet(true);else loadAds(true)},60000);
function abreAdsCamp(id){S.adsCamp=id;S.adsDet=null;history.pushState({gsAds:id},"",location.hash||"#ads");window.scrollTo(0,0);render(true);loadAdsDet()}
async function adsMexe(corpo,ok){S.adsMexendo=true;try{const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}),j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);toast(ok);tique()}catch(e){toast("Não deu: "+e.message)}finally{S.adsMexendo=false}
  S.ads={};if(S.adsCamp)loadAdsDet(true);loadAds(true)}
const adsBrl=x=>x>=1000?brl(x):"R$ "+x.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const adsNum=x=>Math.round(x).toLocaleString("pt-BR");
const adsPct=x=>x.toFixed(2).replace(".",",")+"%";
const adsSit=o=>!o.ligada?'<span class="chip c-warn">pausada</span>':o.rodando?'<span class="chip c-good">rodando</span>':'<span class="chip">ligada, sem anúncio rodando</span>';
// chavinha: liga/pausa campanha, conjunto ou anúncio (pergunta antes)
const adsChave=(tipo,o)=>`<button type="button" class="adsw" role="switch" aria-checked="${o.ligada}" data-adsliga="${esc(o.id)}" data-adstipo="${tipo}" data-adsnome="${esc(o.nome)}" aria-label="${o.ligada?"Pausar":"Ligar"} ${esc(o.nome)}"${S.adsMexendo?" disabled":""}><i></i></button>`;
const adsOrc=(o,pode)=>pode?`<button type="button" class="ghost sm" data-adsorc="${esc(o.id)}" data-adsnome="${esc(o.nome)}" data-adsval="${o.orcDia||""}">${o.orcDia?adsBrl(o.orcDia)+"/dia":"Orçamento"} ✎</button>`:(o.orcDia?`<span class="small muted">${adsBrl(o.orcDia)}/dia</span>`:"");
const adsMets=o=>`<div class="adsgrid"><div><span>Investido</span><b>${adsBrl(o.spend)}</b></div><div><span>Conversas</span><b>${adsNum(o.conv)}</b></div><div><span>Custo/conversa</span><b>${o.conv?adsBrl(o.cpconv):"—"}</b></div>
  <div><span>Alcance</span><b>${adsNum(o.reach)}</b></div><div><span>CTR</span><b>${o.impr?adsPct(o.ctr):"—"}</b></div><div><span>CPC</span><b>${o.clicks?adsBrl(o.cpc):"—"}</b></div>
  <div><span>CPM</span><b>${o.impr?adsBrl(o.cpm):"—"}</b></div><div><span>Frequência</span><b>${o.freq?o.freq.toFixed(2).replace(".",","):"—"}</b></div><div><span>Cliques</span><b>${adsNum(o.clicks)}</b></div></div>`;
// o que olhar em cada item (regras simples de tráfego para WhatsApp)
function adsAlertas(c,med){const a=[];if(c.spend<5)return a;
  if(c.freq>=3)a.push(["warn",`frequência ${c.freq.toFixed(1).replace(".",",")}: o mesmo público está vendo demais, troque o criativo`]);
  if(c.impr>1000&&c.ctr<0.8)a.push(["warn",`CTR ${adsPct(c.ctr)}: o anúncio chama pouca atenção`]);
  if(!c.conv&&c.spend>=30)a.push(["bad",`gastou ${adsBrl(c.spend)} e não gerou conversa`]);
  else if(med&&c.cpconv>med*1.6&&c.conv)a.push(["bad",`conversa a ${adsBrl(c.cpconv)}, bem acima da média (${adsBrl(med)})`]);
  return a}
const adsAl=(c,med)=>adsAlertas(c,med).map(([k,x])=>`<div class="small ${k==="bad"?"c-bad":"c-warn"}">● ${esc(x)}</div>`).join("");
const adsTopo=(sub,extra)=>`<div class="vh"><div><div class="eyebrow">${sub}</div><h2>${extra||"Seus anúncios"}</h2></div></div>`;
function adsDetalhe(){const D=S.adsDet,c=(S.ads[S.adsPer]||{campanhas:[]}).campanhas.find(x=>x.id===S.adsCamp)||{};
  const voltar=`<button class="ghost sm" data-act="adsVolta">‹ Campanhas</button>`;
  if(!D||D.id!==S.adsCamp)return`<div class="row">${voltar}</div>${adsTopo("Ads · campanha",esc(c.nome||"Campanha"))}${S.adsErr?srcErr(S.adsErr):loadingCard("Abrindo a campanha…")}`;
  const med=D.total.conv?D.total.spend/D.total.conv:0,ads=D.anuncios,vivos=D.conjuntos.filter(s=>s.ligada),parados=D.conjuntos.filter(s=>!s.ligada);
  const conj=s=>{const A=ads.filter(a=>a.conj===s.id);return`<div class="card adsconj"><div class="row sp"><b>${esc(s.nome)}</b>${adsChave("conjunto",s)}</div>
    <div class="row sp">${adsSit(s)}${adsOrc(s,!D.cbo&&!!s.orcDia)}</div>${adsMets(s)}${adsAl(s,med)}
    ${s.publico.length?`<details><summary class="small"><b>Público</b></summary>${s.publico.map(p=>`<div class="small">· ${esc(p)}</div>`).join("")}</details>`:""}
    ${A.length?`<div class="small muted" style="margin-top:8px">Anúncios (${A.length})</div>${A.map(a=>`<div class="adsad">${a.img?`<img src="${esc(a.img)}" alt="" loading="lazy">`:'<div class="adsimg0"></div>'}
      <div class="adsadt"><div class="row sp"><b>${esc(a.nome)}</b>${adsChave("anúncio",a)}</div><div class="small">${adsBrl(a.spend)} · ${adsNum(a.conv)} conversa${a.conv===1?"":"s"}${a.conv?" · "+adsBrl(a.cpconv)+" cada":""}${a.impr?" · CTR "+adsPct(a.ctr):""}</div>
      ${a.texto?`<details><summary class="small muted">Texto do anúncio</summary><div class="small" style="white-space:pre-wrap">${esc(a.texto)}</div></details>`:""}</div></div>`).join("")}`:""}</div>`};
  return`<div class="row">${voltar}</div>
  <div class="vh"><div><div class="eyebrow">Ads · campanha · ${new Date(D.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:TZ})}</div><h2>${esc(D.nome)}</h2></div>${adsChave("campanha",D)}</div>
  <div class="row sp">${adsSit(D)}${D.cbo?adsOrc(D,true):'<span class="small muted">orçamento fica em cada conjunto</span>'}</div>
  ${lseg("adsd",ADS_PER,S.adsPer,"data-adsper")}
  ${adsMets(D.total)}
  <h3 style="margin:14px 4px 6px">Conjuntos ligados (${vivos.length})</h3>${vivos.map(conj).join("")||'<div class="empty">Nenhum conjunto ligado nesta campanha.</div>'}
  ${parados.length?`<details class="card"><summary><b>Conjuntos pausados (${parados.length})</b></summary>${parados.map(conj).join("")}</details>`:""}`}
/* ---- Ads: criar anúncio (foto ou vídeo + botão do WhatsApp) ---- */
S.an=null;S.anConj={};S.anProg="";
function abreCriarAnuncio(pre){const d=S.ads[S.adsPer]||{campanhas:[]},cs=d.campanhas||[],base=cs.find(c=>c.rodando)||cs[0]||{};
  S.an={camp:base.id||"nova",campNome:"",conjModo:"novo",modelo:"",conjId:"",nome:"",orc:20,iMin:18,iMax:65,gen:"t",adNome:"",texto:"",titulo:"",arq:null,tipo:"",prev:"",ligado:true};
  if(pre&&pre.camp){S.an.camp=pre.camp;S.an.conjModo="existe";S.an.conjId=pre.conjunto;S.an._fixaConj=pre.conjunto}
  S.adsCamp=null;S.adsMelhor=false;history.pushState({gsAdsNovo:1},"",location.hash||"#ads");window.scrollTo(0,0);render(true);anCarregaConj()}
// conjuntos da campanha escolhida (ou da que está rodando, quando a campanha é nova): servem de modelo de público
async function anCarregaConj(){const A=S.an;if(!A)return;const d=S.ads[S.adsPer]||{campanhas:[]},cs=d.campanhas||[];
  const id=A.camp==="nova"?((cs.find(c=>c.rodando)||cs[0]||{}).id):A.camp;if(!id||S.anConj[id])return anEscolheModelo();
  S.anConj[id]="carregando";render();
  try{const j=await adsGet("op=campanha&per=7d&id="+encodeURIComponent(id));S.anConj[id]=j.conjuntos}catch(e){S.anConj[id]=null;toast("Não consegui ler os conjuntos: "+e.message)}
  anEscolheModelo();render()}
function anConjs(){const A=S.an,d=S.ads[S.adsPer]||{campanhas:[]},cs=d.campanhas||[];const id=A.camp==="nova"?((cs.find(c=>c.rodando)||cs[0]||{}).id):A.camp;const L=S.anConj[id];return Array.isArray(L)?L:L}
const POS_IG=[["stream","Feed"],["story","Stories"],["reels","Reels"],["explore","Explorar"],["profile_feed","Perfil"]],POS_FB=[["feed","Feed"],["story","Stories"],["facebook_reels","Reels"],["marketplace","Marketplace"],["video_feeds","Vídeos"]];
function anAlvoDoModelo(){const A=S.an,L=anConjs(),m=Array.isArray(L)&&L.find(s=>s.id===A.modelo);if(!m||!m.alvo||A._alvoDe===m.id)return;const a=m.alvo;A._alvoDe=m.id;
  A.so=a.so;A.disp=a.disp;A.posAuto=a.auto;A.ig=a.auto?POS_IG.map(p=>p[0]):a.ig.slice();A.fb=a.auto?POS_FB.map(p=>p[0]):a.fb.slice();A.locModo="modelo";A.cidades=[];A.busca=null}
function anEscolheModelo(){const A=S.an,L=anConjs();if(!A||!Array.isArray(L)||!L.length)return;
  const melhor=L.filter(s=>s.ligada).sort((a,b)=>b.conv-a.conv)[0]||L[0];if(!L.some(s=>s.id===A.modelo))A.modelo=melhor.id;if(A._fixaConj&&L.some(s=>s.id===A._fixaConj))A.conjId=A._fixaConj;else if(!L.some(s=>s.id===A.conjId))A.conjId=(L.find(s=>s.ligada)||L[0]).id;
  if(!A.orc||A.orc===20)A.orc=melhor.orcDia||20;anAlvoDoModelo()}
const anOpt=(v,t,sel)=>`<option value="${esc(v)}"${sel?" selected":""}>${esc(t)}</option>`;
const anChk=(grp,k,n,on)=>`<button type="button" class="lidchip" data-anpos="${grp}:${k}" aria-pressed="${on}">${n}</button>`;
function anAlvoView(mod){const A=S.an;if(!mod||!mod.alvo)return"";const a=mod.alvo;
  const locModelo=a.cidades.map(c=>c.nome+(c.raio?" (+"+c.raio+" km)":"")).concat(a.pontos?[a.pontos+" ponto"+(a.pontos>1?"s":"")+" no mapa"]:[]).join(", ")||"os do conjunto copiado";
  return`<h3>Celular</h3>${lseg("anso",[["todos","Todos"],["ios","Só iPhone"],["android","Só Android"]],A.so,"data-anso")}
   <div class="small muted">${A.so==="android"?"Bom para \"seu primeiro iPhone\": quem ainda usa Android.":A.so==="ios"?"Bom para troca e upgrade: quem já tem iPhone.":"Mostra para qualquer celular."}</div>
   ${A.so==="todos"?`<h3>Dispositivo</h3>${lseg("andisp",[["mobile","Só celular"],["todos","Celular e computador"]],A.disp==="mobile"?"mobile":"todos","data-andisp")}`:""}
   <h3>Posicionamentos</h3>${lseg("anposm",[["auto","Automático"],["manual","Escolher"]],A.posAuto?"auto":"manual","data-anposm")}
   ${A.posAuto?'<div class="small muted">O Facebook escolhe onde mostrar (Advantage+): Instagram, Facebook, Stories, Reels, Messenger…</div>':`
    <div class="small"><b>Instagram</b></div><div class="lidchips">${POS_IG.map(([k,n])=>anChk("ig",k,n,A.ig.includes(k))).join("")}</div>
    <div class="small"><b>Facebook</b></div><div class="lidchips">${POS_FB.map(([k,n])=>anChk("fb",k,n,A.fb.includes(k))).join("")}</div>`}
   <h3>Locais</h3>${lseg("anloc",[["modelo","Do conjunto copiado"],["cidades","Escolher cidades"]],A.locModo,"data-anloc")}
   ${A.locModo==="modelo"?`<div class="small muted">${esc(locModelo)}</div>`:`
    ${A.cidades.map((c,i)=>`<div class="row sp ancid"><b>${esc(c.nome)}</b><select data-anraio="${i}">${[0,17,25,40,60,80].map(r=>`<option value="${r}"${(+c.raio||0)===r?" selected":""}>${r?"+"+r+" km":"só a cidade"}</option>`).join("")}</select><button type="button" class="ghost sm" data-ancidtira="${i}">✕</button></div>`).join("")||'<div class="small muted">Nenhuma cidade ainda.</div>'}
    <div class="row"><input id="anCidBusca" placeholder="Buscar cidade (ex: Ubatuba)" style="flex:1"><button type="button" class="ghost sm" data-act="anCidBusca">Buscar</button></div>
    ${A.busca===undefined||A.busca===null?"":A.busca==="..."?'<div class="small muted">Buscando…</div>':A.busca.length?A.busca.map(c=>`<button type="button" class="ghost sm" data-ancidpoe="${esc(c.key)}" data-ancidnome="${esc(c.nome)}">+ ${esc(c.nome)} <span class="muted">${esc(c.uf.replace(" (state)",""))}</span></button>`).join(" "):'<div class="small muted">Nenhuma cidade com esse nome.</div>'}
    <div class="small muted">Sugestão: Caraguatatuba +25 km já pega Ubatuba, São Sebastião e Ilhabela.</div>`}`}
function adsCriarView(){const A=S.an,d=S.ads[S.adsPer]||{campanhas:[]},cs=d.campanhas||[],L=anConjs();
  const conjSel=(id,campo)=>L==="carregando"?'<div class="small muted">Carregando os conjuntos…</div>':Array.isArray(L)&&L.length?`<select data-an="${campo}">${L.map(s=>anOpt(s.id,(s.ligada?"● ":"○ ")+s.nome+(s.conv?" · "+s.conv+" conversas na semana":""),s.id===id)).join("")}</select>`:'<div class="small c-bad">Nenhum conjunto nessa campanha para copiar.</div>';
  const mod=Array.isArray(L)?L.find(s=>s.id===A.modelo):null;
  return`<div class="row"><button class="ghost sm" data-act="anFecha">‹ Voltar</button></div>
  <div class="vh"><div><div class="eyebrow">Ads · novo anúncio</div><h2>Criar anúncio</h2></div></div>
  ${S.anProg?`<div class="card adsprog"><b>${esc(S.anProg)}</b><div class="small muted">Não feche o app até terminar.</div></div>`:""}
  <div class="card"><h3>1. Campanha</h3>
   <select data-an="camp">${cs.map(c=>anOpt(c.id,(c.ligada?"● ":"○ ")+c.nome,A.camp===c.id)).join("")}${anOpt("nova","+ Campanha nova",A.camp==="nova")}</select>
   ${A.camp==="nova"?`<input data-an="campNome" placeholder="Nome da campanha nova" value="${esc(A.campNome)}"><div class="small muted">Mesmo objetivo da campanha que está rodando (vendas pelo WhatsApp).</div>`:""}</div>
  <div class="card"><h3>2. Conjunto (público e orçamento)</h3>
   ${lseg("anconj",[["novo","Conjunto novo"],["existe","Usar um que existe"]],A.camp==="nova"?"novo":A.conjModo,"data-anconj")}
   ${A.conjModo==="existe"&&A.camp!=="nova"?conjSel(A.conjId,"conjId")+'<div class="small muted">O anúncio entra nesse conjunto, com o público e o orçamento dele.</div>':`
    <label class="f">Copiar o público de${conjSel(A.modelo,"modelo")}</label>
    ${mod&&mod.publico.length?`<details><summary class="small muted">Ver o público copiado</summary>${mod.publico.map(p=>`<div class="small">· ${esc(p)}</div>`).join("")}</details>`:""}
    <label class="f">Nome do conjunto<input data-an="nome" value="${esc(A.nome)}" placeholder="Ex: PRIMEIRO IPHONE 30/10"></label>
    <div class="row"><label class="f" style="flex:1">Orçamento por dia (R$)<input data-an="orc" inputmode="decimal" value="${String(A.orc).replace(".",",")}"></label>
     <label class="f" style="flex:1">Gênero<select data-an="gen">${anOpt("t","Todos",A.gen==="t")}${anOpt("h","Homens",A.gen==="h")}${anOpt("m","Mulheres",A.gen==="m")}</select></label></div>
    <div class="row"><label class="f" style="flex:1">Idade de<input data-an="iMin" inputmode="numeric" value="${A.iMin}"></label><label class="f" style="flex:1">até<input data-an="iMax" inputmode="numeric" value="${A.iMax}"></label></div>
    ${anAlvoView(mod)}
    <div class="small muted">Com o Público Advantage+ (que seus conjuntos usam) a idade vira sugestão: o Facebook pode mostrar para outras idades se achar que vende.</div>`}</div>
  <div class="card"><h3>3. Anúncio</h3>
   <label class="f">Foto ou vídeo<input type="file" accept="image/*,video/*" id="anArq"></label>
   ${A.prev?`<div class="anprev">${A.tipo==="video"?`<video src="${esc(A.prev)}" controls playsinline muted></video>`:`<img src="${esc(A.prev)}" alt="">`}</div>`:'<div class="small muted">Vídeo vertical (9:16) costuma render mais no Instagram.</div>'}
   <label class="f">Texto principal<textarea data-an="texto" rows="7" placeholder="Ex: Ainda não usa Apple? 🍎 …">${esc(A.texto)}</textarea></label>
   <label class="f">Título (opcional)<input data-an="titulo" value="${esc(A.titulo)}" placeholder="Ex: Seu primeiro iPhone"></label>
   <label class="f">Nome do anúncio<input data-an="adNome" value="${esc(A.adNome)}" placeholder="Ex: PRIMEIRO IPHONE vídeo 2"></label>
   <div class="small muted">Botão: <b>Enviar mensagem no WhatsApp</b>, igual aos anúncios que você já roda.</div></div>
  <div class="card"><h3>4. Publicar</h3>
   <div class="row sp"><span>${A.ligado?"Começa <b>ligado</b> (já gasta depois da revisão do Facebook)":"Começa <b>pausado</b> (você liga quando quiser)"}</span><button type="button" class="adsw" role="switch" aria-checked="${A.ligado}" data-anliga><i></i></button></div>
   <button class="pri" data-act="anPublica" ${S.anProg?"disabled":""} style="width:100%;margin-top:10px">Publicar anúncio</button>
   <div class="small muted" style="margin-top:6px">O Facebook revisa todo anúncio novo antes de mostrar (normalmente minutos, às vezes algumas horas).</div></div>`}
// lê o arquivo: foto vira JPEG de até 1440 px; vídeo fica como está (vai em pedaços)
function anLeArquivo(f){const A=S.an;if(!A||!f)return;if(A.prev)try{URL.revokeObjectURL(A.prev)}catch(_){}
  A.arq=f;A.tipo=/^video\//.test(f.type)?"video":"foto";A.prev=URL.createObjectURL(f);render()}
const anB64=blob=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(",")[1]);r.onerror=()=>erro(new Error("Não consegui ler o arquivo"));r.readAsDataURL(blob)});
function anFoto(f){return new Promise((ok,erro)=>{const img=new Image();img.onload=()=>{const k=Math.min(1,1440/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  c.getContext("2d").drawImage(img,0,0,c.width,c.height);c.toBlob(b=>b?ok(b):erro(new Error("Não consegui preparar a foto")),"image/jpeg",.9)};img.onerror=()=>erro(new Error("Formato de foto não aceito"));img.src=URL.createObjectURL(f)})}
// capa do vídeo: um quadro do começo, tirado no próprio celular
function anCapa(f){return new Promise((ok,erro)=>{const v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";v.src=URL.createObjectURL(f);
  const tira=()=>{const c=document.createElement("canvas"),k=Math.min(1,1440/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext("2d").drawImage(v,0,0,c.width,c.height);c.toBlob(b=>b?ok(b):erro(new Error("Não consegui tirar a capa do vídeo")),"image/jpeg",.88)};
  v.onloadeddata=()=>{v.currentTime=Math.min(1,(v.duration||2)/2)};v.onseeked=tira;v.onerror=()=>erro(new Error("Formato de vídeo não aceito"));setTimeout(()=>erro(new Error("O vídeo demorou para abrir")),20000)})}
async function anPost(corpo){const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
const anPasso=t=>{S.anProg=t;const p=$(".adsprog b");if(p)p.textContent=t;else render()};
async function anPublica(){const A=S.an;if(!A||S.anProg)return;
  const orc=+String(A.orc).replace(",","."),novo=A.camp==="nova"||A.conjModo!=="existe";
  if(A.camp==="nova"&&!A.campNome.trim())return toast("Dê um nome para a campanha nova");
  if(novo&&!(orc>=5&&orc<=3000))return toast("Orçamento por dia entre R$ 5 e R$ 3.000");
  if(novo&&!A.modelo)return toast("Escolha de qual conjunto copiar o público");
  if(novo&&!A.posAuto&&!(A.ig||[]).length&&!(A.fb||[]).length)return toast("Escolha pelo menos um posicionamento");
  if(novo&&A.locModo==="cidades"&&!(A.cidades||[]).length)return toast("Escolha pelo menos uma cidade");
  if(!A.arq)return toast("Escolha a foto ou o vídeo");
  if(!A.texto.trim())return toast("Escreva o texto do anúncio");
  const cs=(S.ads[S.adsPer]||{campanhas:[]}).campanhas,camp=A.camp==="nova"?"campanha nova \""+A.campNome.trim()+"\"":"\""+((cs.find(c=>c.id===A.camp)||{}).nome||"")+"\"";
  const det=novo?`\nCelular: ${A.so==="ios"?"só iPhone":A.so==="android"?"só Android":"todos"}\nPosicionamento: ${A.posAuto?"automático":[...A.ig.map(k=>"IG "+POS_IG.find(p=>p[0]===k)[1]),...A.fb.map(k=>"FB "+POS_FB.find(p=>p[0]===k)[1])].join(", ")}\nLocais: ${A.locModo==="cidades"?A.cidades.map(c=>c.nome+(+c.raio?" +"+c.raio+"km":"")).join(", "):"do conjunto copiado"}`:"";
  if(!confirm(`Publicar o anúncio ${A.ligado?"LIGADO":"PAUSADO"}?\n\nCampanha: ${camp}\n${novo?`Conjunto novo: R$ ${orc.toFixed(2).replace(".",",")}/dia${det}`:"No conjunto que já existe"}\n${A.tipo==="video"?"Vídeo":"Foto"} + botão do WhatsApp`))return;
  try{const an={nome:A.adNome.trim()||A.nome.trim()||"Anúncio do app "+fdate(TODAY),texto:A.texto,titulo:A.titulo};
    if(A.tipo==="foto"){anPasso("Enviando a foto…");an.imagem=(await anPost({op:"imagem",dados:await anB64(await anFoto(A.arq))})).hash}
    else{anPasso("Preparando a capa do vídeo…");an.capa=(await anPost({op:"imagem",dados:await anB64(await anCapa(A.arq))})).hash;
      let s=await anPost({op:"video",fase:"inicio",tamanho:A.arq.size});an.video=s.video;const sessao=s.sessao;
      while(s.ini<s.fim){anPasso("Enviando o vídeo… "+Math.round(s.ini/A.arq.size*100)+"%");s=await anPost({op:"video",fase:"parte",sessao,ini:s.ini,dados:await anB64(A.arq.slice(s.ini,s.fim))})}
      anPasso("Enviando o vídeo… 100%");await anPost({op:"video",fase:"fim",sessao,titulo:an.nome});anPasso("O Facebook está processando o vídeo…")}
    if(A.tipo==="foto")anPasso("Criando o anúncio…");
    const r=await anPost({op:"criar",ligado:A.ligado,campanha:A.camp==="nova"?{nova:A.campNome.trim()}:{id:A.camp},
      conjunto:novo?{modelo:A.modelo,nome:A.nome.trim()||an.nome,orcDia:orc,idadeMin:+A.iMin||18,idadeMax:+A.iMax||65,genero:A.gen,so:A.so,disp:A.disp,posic:A.posAuto?"auto":{ig:A.ig,fb:A.fb},cidades:A.locModo==="cidades"?A.cidades:null}:{id:A.conjId},anuncio:an});
    S.anProg="";tique();toast("Anúncio criado! O Facebook vai revisar antes de mostrar.");S.an=null;S.ads={};
    history.replaceState({gsAds:r.campanha},"",location.hash||"#ads");S.adsCamp=r.campanha;S.adsDet=null;render(true);loadAdsDet(true);loadAds(true)}
  catch(e){S.anProg="";render();alert("Não deu para publicar:\n\n"+e.message)}}
S.adsPix=null;S.adsSug=null;S.adsMelhor=false;
async function loadAdsExtra(forca){if(S.adsExtraCarregando)return;if(!forca&&S.adsSug&&Date.now()-S.adsSug.em<5*60000)return;S.adsExtraCarregando=true;
  try{const[p,s]=await Promise.all([adsGet("op=pixel").catch(()=>null),adsGet("op=sugestoes"+(forca?"&fresco=1":"")).catch(e=>({erro:e.message,itens:[],em:Date.now()}))]);if(p)S.adsPix=p;S.adsSug=s}finally{S.adsExtraCarregando=false}if(S.tab==="ads")render()}
/* ---- leads automáticos: conversa nova vira lead e entra no funil de quem atende ---- */
async function autoLeadsTique(){if(MP_SITE||document.hidden||!S.mcp)return;try{const r=await fetch("/api/crm?op=auto",{credentials:"same-origin"}),j=await r.json().catch(()=>({}));
  if(j&&((j.criados||[]).length||(j.noFunil||[]).length)){S.qd.dados={};if(S.tab==="crm")toast("🤖 "+((j.criados||[]).length?(j.criados.length+" lead"+(j.criados.length>1?"s":"")+" novo"+(j.criados.length>1?"s":"")+" no CRM"):(j.noFunil.length+" cliente(s) colocado(s) no funil")))}}catch(_){}}
setTimeout(autoLeadsTique,20000);setInterval(autoLeadsTique,180000);
/* ---- Pixel do Meta: vendas → API de Conversões; e o que a automação de leads fez hoje ---- */
S.capi=null;
async function loadCapi(){if(S.capiCarregando)return;S.capiCarregando=true;try{const[c,l,w]=await Promise.all([fetch("/api/crm?op=capi",{credentials:"same-origin"}).then(r=>r.json()),fetch("/api/crm?op=auto_log",{credentials:"same-origin"}).then(r=>r.json()),fetch("/api/dc?op=waha_cfg",{credentials:"same-origin"}).then(r=>r.json()).catch(()=>null)]);S.capi={...c,log:l,waha:w}}catch(e){S.capi={erro:e.message}}S.capiCarregando=false;if(S.tab==="ads")render()}
async function capiPost(corpo){const r=await fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
function capiCard(){const C=S.capi;if(!C){loadCapi();return""}if(C.erro)return'<div class="card">'+srcErr(C.erro)+'</div>';
  const U=C.ultimo,L=C.log||{},nome={desligado:"Desligado",teste:"Modo de teste",ligado:"Ligado"};
  return`<div class="card"><h3>📡 Vendas para o Pixel do Meta <small>${nome[C.modo]||C.modo}</small></h3>
   <div class="small">Toda manhã as vendas concluídas do Mercado Fone vão para o Pixel como <b>compra</b> (com o valor). O telefone vai criptografado. Assim o Facebook aprende quem compra e traz gente parecida.</div>
   <div class="estcats" style="margin-top:8px">${["desligado","teste","ligado"].map(m=>`<button type="button" data-capimodo="${m}" aria-pressed="${C.modo===m}">${nome[m]}</button>`).join("")}</div>
   ${C.modo==="teste"?`<div class="row" style="gap:6px;margin-top:6px"><input id="capiCod" placeholder="Código de teste (ex.: TEST12345)" value="${esc(C.codigo||"")}" style="flex:1"><button class="ghost sm" data-act="capiSalvaCod">Salvar</button></div><div class="small muted" style="margin-top:4px">O código fica no Gerenciador de Eventos do Facebook → seu Pixel → <b>Testar eventos</b>. No modo de teste nada conta nas campanhas.</div>`:""}
   <div class="row sp" style="margin-top:8px"><span class="small muted">${U?"Último envio: "+new Date(U.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+" · "+U.enviadas+" venda"+(U.enviadas===1?"":"s")+" ("+brl(U.total||0)+")"+(U.modo==="teste"?" · teste":""):"Nenhum envio ainda"}</span><button class="ghost sm" data-act="capiAgora" ${C.modo==="desligado"?"disabled":""}>Enviar agora</button></div></div>
  <div class="card"><h3>🤖 Leads automáticos hoje</h3>${(()=>{const W=C.waha&&C.waha.ultimo,min=W?Math.round((Date.now()-W.em)/60000):null;return`<div class="small ${W&&min<60?"c-good":"muted"}" style="margin-bottom:6px">📱 WhatsApp (origem exata do anúncio): ${W?(min<1?"recebendo agora":"última mensagem há "+(min<120?min+" min":Math.round(min/60)+" h")):"ainda não conectado"}</div>`})()}<div class="small">Toda conversa nova do WhatsApp vira lead no CRM e entra na 1ª etapa do funil de quem atende (sem atendente em 30 min: Vendas Loja). Anúncios novos criados pelo app saem com um código na mensagem, e o app mostra de qual anúncio cada cliente veio.</div>
   ${[["criados","Leads criados"],["noFunil","Colocados no funil"],["origens","De onde vieram"]].map(([k,t])=>(L[k]||[]).length?`<div class="small" style="margin-top:8px"><b>${t} (${L[k].length})</b><br>${L[k].slice(-12).reverse().map(esc).join("<br>")}</div>`:"").join("")||'<div class="small muted" style="margin-top:8px">Nada novo hoje ainda.</div>'}</div>`}
/* ---- IA de anúncios (Claude) com memória ---- */
S.adsIa=null;
async function iaPost(corpo){const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
async function loadIa(){if(S.iaCarregando)return;S.iaCarregando=true;if(S.vendas)iaPost({op:"ia_vendas",vendas:iaVendas()}).catch(()=>{});try{S.adsIa=await adsGet("op=ia")}catch(e){S.adsIa={erro:e.message}}S.iaCarregando=false;if(S.tab==="ads")render()}
// vendas do tráfego dos últimos 30 dias (o que a IA cruza com os anúncios)
function iaVendas(){const de=addDays(TODAY,-30),G={};(S.vendas||[]).filter(r=>r.st==="concluido"&&r.dia>=de&&ehTrafego(r)).forEach(r=>{const v=G[r.vid]||(G[r.vid]={dia:r.dia,itens:[],total:0,lucro:0});v.total+=r.total;v.lucro+=r.lucro;if(!r.brinde)v.itens.push(titCase(r.nome))});
  return Object.values(G).map(v=>({...v,itens:v.itens.join(" + ")}))}
async function iaRoda(){if(S.iaRodando)return;S.iaRodando=true;render();
  try{const r=await iaPost({op:"ia",vendas:iaVendas()});S.adsIa={...r,ligada:true,analises:((S.adsIa||{}).analises||0)+1};toast(r.aprendeu?"Pronto · aprendeu "+r.aprendeu+" coisa"+(r.aprendeu>1?"s":"")+" nova"+(r.aprendeu>1?"s":""):"Análise pronta")}
  catch(e){toast("A IA não conseguiu: "+e.message)}S.iaRodando=false;render()}
function iaCard(){const I=S.adsIa;if(!I){loadIa();return'<div class="card iacard"><div class="small muted">🤖 Abrindo a IA…</div></div>'}
  if(I.erro)return'<div class="card iacard">'+srcErr(I.erro)+'</div>';
  const L=I.licoes||[],rodando=S.iaRodando;
  const bt=!I.ligada?'<span class="chip c-good">Grátis · pela assinatura</span>':`<button class="pri sm" data-act="iaRoda" ${rodando?"disabled":""}>${rodando?"Analisando… (até 2 min)":I.vazio?"Analisar com IA":"Nova análise"}</button>`;
  const memo=`<details class="iamem"><summary>🧠 O que ela já aprendeu sobre a sua conta <b>${L.length}</b></summary>
    ${L.length?L.map((l,i)=>`<div class="row sp iali"><span class="small">${l.fonte==="paulo"?"👤":"🤖"} ${esc(l.t)}</span><button type="button" class="ghost sm" data-iaesq="${i}" aria-label="Esquecer">✕</button></div>`).join(""):'<div class="small muted">Ainda nada. A cada análise ela compara com as anteriores e guarda o que os números confirmarem.</div>'}
    <div class="row" style="gap:6px;margin-top:8px"><input id="iaLicao" placeholder="Ensine algo (ex.: iPhone 13 vende mais para 25–40 anos)" style="flex:1"><button class="ghost sm" data-act="iaEnsina">Ensinar</button></div>
    <div class="small muted" style="margin-top:6px">👤 = você ensinou (ela trata como regra da loja) · 🤖 = ela descobriu nos números. ${I.analises?I.analises+" análise"+(I.analises>1?"s":"")+" feitas até agora.":""}</div></details>`;
  if(I.vazio)return`<div class="card iacard"><div class="row sp"><h3>🤖 Análise com IA</h3>${bt}</div>${!I.ligada?'<div class="small" style="margin-bottom:6px">Para pedir uma análise, abra o <b>Claude Code</b> no computador e escreva: <b>"analisa meus anúncios"</b>. O resultado aparece aqui.</div>':""}<div class="small">Ela lê seus conjuntos, anúncios, posicionamentos, público, horários e as <b>vendas do tráfego</b> dos últimos 30 dias, e diz o que mudar para trazer cliente que compra. Cada análise custa por volta de R$ 1. <b>Nada muda sem você tocar em Aplicar.</b></div>${memo}</div>`;
  const quando=new Date(I.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
  return`<div class="card iacard"><div class="row sp"><h3>🤖 Análise com IA <small>${quando}</small></h3>${bt}</div>
   <div class="row" style="gap:12px;align-items:center;margin:6px 0"><div class="ianota ${I.nota>=7?"c-good":I.nota>=4?"c-warn":"c-bad"}">${I.nota}<small>/10</small></div><div class="small">${esc(I.resumo||"")}</div></div>
   ${(I.pontos||[]).length?`<ul class="iapontos">${I.pontos.map(p=>`<li class="small">${esc(p)}</li>`).join("")}</ul>`:""}
   ${(I.aprendeu||I.esqueceu)?`<div class="small c-good" style="margin:4px 0">🧠 Nesta análise ela aprendeu ${I.aprendeu||0} coisa(s) nova(s)${I.esqueceu?" e corrigiu "+I.esqueceu+" que estava(m) errada(s)":""}.</div>`:""}
   ${memo}</div>
   ${(I.itens||[]).map((x,i)=>{const[c,n]=SUG_COR[x.nivel]||["",""];return`<div class="card"><span class="chip ${c}">${n}</span> <span class="chip">🤖 IA</span><h3 style="margin:8px 0 4px">${esc(x.titulo)}</h3><div class="small">${esc(x.porque)}</div>
     <div class="row" style="margin-top:10px">${x.aplicada?'<span class="small c-good">✓ Aplicado</span>':x.acao?`<button class="pri sm" data-iaap="${i}">${esc(x.acao.rotulo)}</button>`:""}${x.criar?`<button class="ghost sm" data-iacria="${i}">Criar anúncio ${x.criar.conjunto?"neste conjunto":""}</button>`:""}</div></div>`}).join("")}
   ${(I.textos||[]).length?`<div class="card"><h3>✍️ Textos de anúncio da IA <small>para o próximo vídeo</small></h3>${I.textos.map((t,i)=>`<div class="iatexto"><div class="small"><b>Gancho (3 primeiros segundos):</b> ${esc(t.gancho)}</div><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(t.texto)}</div><button class="ghost sm" data-iacopia="${i}" style="margin-top:6px">Copiar texto</button></div>`).join("")}</div>`:""}
   ${!I.ligada?'<div class="small muted" style="margin:0 4px 10px">Análise feita pelo Claude Code, na sua assinatura (sem custo extra). Para uma nova, escreva no Claude Code: <b>"analisa meus anúncios"</b>.</div>':""}
   ${I.custo_usd?`<div class="small muted" style="margin:0 4px 10px">Custo desta análise: cerca de R$ ${(I.custo_usd*5.6).toFixed(2).replace(".",",")}</div>`:""}`}
const SUG_COR={alto:["c-bad","Importante"],oportunidade:["c-good","Oportunidade"],medio:["c-warn","Melhorar"],baixo:["","Organizar"]};
function adsMelhorView(){const G=S.adsSug;loadAdsExtra();
  const topo=`<div class="row"><button class="ghost sm" data-act="adsMelhorFecha">‹ Voltar</button></div><div class="vh"><div><div class="eyebrow">Ads · assistente do dia</div><h2>Melhorar anúncios</h2></div></div>`;
  if(!G)return topo+loadingCard("Analisando seus anúncios dos últimos 7 dias…");
  return topo+`<div class="card adsres"><div class="small">Todo dia o assistente compara os últimos 7 dias com os 7 anteriores e aponta o que fazer para trazer mais conversas pelo mesmo dinheiro. <b>Nada muda sem você tocar em Aplicar.</b></div>
   <div class="adsres3" style="margin-top:10px"><div><span>Investido 7 dias</span><b>${adsBrl(G.gasto7||0)}</b></div><div><span>Conversas</span><b>${adsNum(G.conv7||0)}</b></div><div><span>Média por conversa</span><b>${G.media?adsBrl(G.media):"—"}</b></div></div></div>
   ${iaCard()}
   ${capiCard()}
   <div class="eyebrow" style="margin:14px 4px 6px">Assistente de regras (grátis, todo dia)</div>
   ${G.erro?srcErr(G.erro):""}
   ${(G.itens||[]).map((x,i)=>{const[c,n]=SUG_COR[x.nivel]||["",""];return`<div class="card"><span class="chip ${c}">${n}</span><h3 style="margin:8px 0 4px">${esc(x.titulo)}</h3><div class="small">${esc(x.porque)}</div>
     <div class="row" style="margin-top:10px">${x.acao?`<button class="pri sm" data-adssug="${i}">${esc(x.acao.rotulo)}</button>`:""}${x.criar?`<button class="ghost sm" data-adssugcria="${i}">Criar anúncio ${x.criar.conjunto?"neste conjunto":""}</button>`:""}</div></div>`}).join("")||'<div class="empty">Tudo certo por aqui hoje. ✓ Seus anúncios estão dentro do esperado.</div>'}
   <div class="card"><h3>Hábitos que fazem o anúncio render</h3><div class="small">· Troque o criativo a cada 2–3 semanas ou quando a frequência passar de 3.<br>· Mude o orçamento no máximo 20% por vez, e espere 2–3 dias para julgar.<br>· Tenha 2–3 anúncios por conjunto: o Facebook entrega mais para o que vende.<br>· Os 3 primeiros segundos do vídeo decidem tudo: comece pelo iPhone e pelo preço.<br>· Responda o WhatsApp em até 5 minutos: lead que espera esfria e o custo por venda sobe.</div></div>`}
VIEWS.ads=()=>{if(S.traf)return trafView();if(S.an)return adsCriarView();if(S.adsMelhor)return adsMelhorView();if(S.adsCamp){loadAdsDet();return adsDetalhe()}
  loadAds();const d=S.ads[S.adsPer];
  if(!d)return adsTopo("Ads · Facebook e Instagram")+(S.adsErr?srcErr(S.adsErr):loadingCard("Buscando seus anúncios…"));
  if(!d.configurado)return adsTopo("Ads · Facebook e Instagram")+`<div class="card"><h3>Falta ligar a sua conta de anúncios</h3><div class="small">O servidor do app precisa da chave da sua conta de anúncios do Facebook (<b>META_ACCESS_TOKEN</b>). O passo a passo está com o Claude.</div></div>`;
  const t=d.total,C=d.campanhas,R=d.resumo,med=t.conv?t.spend/t.conv:0,maxS=Math.max(1,...d.dias.map(x=>x.spend));
  const ligadas=C.filter(c=>c.ligada),pausadas=C.filter(c=>!c.ligada);
  const card=c=>`<div class="card adscamp"><div class="row sp"><button type="button" class="adsabre" data-adscamp="${esc(c.id)}"><b>${esc(c.nome)}</b><span class="small muted">${adsSit(c)} ${c.orcDia?adsBrl(c.orcDia)+"/dia":""}</span></button>${d.fonte==="meta"?adsChave("campanha",c):""}</div>
    <button type="button" class="adsabre" data-adscamp="${esc(c.id)}"><div class="adsmini"><div><span>Investido</span><b>${adsBrl(c.spend)}</b></div><div><span>Conversas</span><b>${adsNum(c.conv)}</b></div><div><span>Custo/conv.</span><b>${c.conv?adsBrl(c.cpconv):"—"}</b></div><div><span>CTR</span><b>${c.impr?adsPct(c.ctr):"—"}</b></div></div>${adsAl(c,med)}<span class="small c-info">Ver conjuntos, público e anúncios ›</span></button></div>`;
  return`${adsTopo("Ads · "+(d.fonte==="meta"?"ao vivo do Facebook":"Windsor (atualiza 1x por dia)")+" · "+new Date(d.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:TZ}))}
  ${d.aviso?srcErr(d.aviso):""}
  ${R?`<div class="card adsres"><div class="small muted">Gasto em anúncios em ${mesNome(TODAY).toLowerCase()}</div><div class="adsbig">${brl(R.mes)}</div>
   <div class="adsres3"><div><span>Hoje</span><b>${adsBrl(R.hoje)}</b><small>${R.convHoje} conversa${R.convHoje===1?"":"s"}</small></div><div><span>Média por dia</span><b>${adsBrl(R.mediaDia)}</b><small>${R.diasMes} dias</small></div><div><span>Conversas no mês</span><b>${adsNum(R.convMes)}</b><small>${R.convMes?adsBrl(R.mes/R.convMes)+" cada":""}</small></div></div></div>`:""}
  ${d.fonte==="meta"?(loadAdsExtra(),`<div class="row" style="gap:8px;margin:4px 0 6px"><button class="pri" data-act="anAbre" style="flex:1">+ Criar anúncio</button><button class="ghost adsmelhor" data-act="adsMelhor" style="flex:1">✨ Melhorar${S.adsSug&&(S.adsSug.itens||[]).length?` <span class="tabbadge">${S.adsSug.itens.length}</span>`:""}</button></div>
  ${(()=>{const m=TODAY.slice(0,7);if(!S.trafDia[m])loadTrafDia(m);const D=S.trafDia[m];const x=D&&D.dias&&S.vendas?trafMes(m):null;
    return`<button type="button" class="card trafcard" data-act="trafAbre"><div class="row sp"><b>📊 Controle de tráfego</b><span class="small c-info">abrir ›</span></div>
     ${x?`<div class="adsres3" style="margin-top:8px"><div><span>Vendas do tráfego</span><b>${x.t.vendas}</b><small>no mês</small></div><div><span>Lucro − anúncio</span><b class="${x.res>=0?"c-good":"c-bad"}">${x.res<0?"−":""}${kbrl(Math.abs(x.res))}</b><small>resultado</small></div><div><span>Custo por venda</span><b>${x.t.vendas?adsBrl(x.t.spend/x.t.vendas):"—"}</b><small>CPA</small></div></div>`:'<div class="small muted">Vendas do Mercado Fone que vieram de anúncio × gasto de cada dia</div>'}</button>`})()}
  ${(S.adsPix||[]).map(p=>{const e=p.eventos||{},h=p.ultimo?Math.round((Date.now()-Date.parse(p.ultimo))/36e5):null;return`<div class="card adspix"><div class="row sp"><b>Pixel: ${esc(p.nome)}</b><span class="chip ${p.parado||(!Object.keys(e).length&&(h===null||h>48))?"c-bad":"c-good"}">${p.parado?"parado":Object.keys(e).length?"funcionando":h===null?"sem sinal":h>48?"sem sinal há "+Math.round(h/24)+" dias":"funcionando"}</span></div>
   <div class="small muted">Últimas 24 h: ${Object.keys(e).length?Object.entries(e).map(([k,v])=>`${({PageView:"visitas",Contact:"cliques para conversar",Lead:"cadastros",Purchase:"compras",ViewContent:"viu produto",InitiateCheckout:"iniciou compra"})[k]||k}: ${v}`).join(" · "):"nenhum evento"}${!Object.keys(e).length&&h!==null?" · último sinal há "+(h<1?"menos de 1 h":h+" h"):""}</div></div>`}).join("")}`):""}
  <div class="row sp"><h3 style="margin:10px 4px 4px">Campanhas</h3><button class="ghost sm" data-act="adsAtualiza">${S.adsCarregando?"…":"Atualizar"}</button></div>
  ${lseg("ads",ADS_PER,S.adsPer,"data-adsper")}
  <div class="small muted" style="margin:0 4px 8px">${ADS_PER.find(p=>p[0]===S.adsPer)[1]}: ${adsBrl(t.spend)} · ${adsNum(t.conv)} conversas${t.conv?" a "+adsBrl(med):""} · ${adsNum(t.reach)} pessoas · CTR ${adsPct(t.ctr)}</div>
  ${ligadas.map(card).join("")||'<div class="empty">Nenhuma campanha ligada.</div>'}
  ${pausadas.length?`<details class="card"><summary><b>Campanhas pausadas (${pausadas.length})</b></summary>${pausadas.map(card).join("")}</details>`:""}
  ${d.dias.length?`<div class="card"><h3>Últimos 14 dias <small>barra = investido · número = conversas</small></h3><div class="adsbars">${d.dias.map(x=>`<div title="${fdate(x.dia)}: ${adsBrl(x.spend)} · ${x.conv} conversas"><i style="height:${Math.max(3,Math.round(x.spend/maxS*100))}%"></i><b>${x.conv||""}</b><span>${x.dia.slice(8,10)}</span></div>`).join("")}</div></div>`:""}
`};

/* ---- Controle de tráfego: a planilha "CONTROLE DE LEADS" feita sozinha (vendas "Trafego Pago" do Mercado Fone + gasto do Facebook por dia) ---- */
S.traf=null;S.trafDia={};
const ehTrafego=r=>/tr[aá]fego/i.test(r.canal||"");
const mesesTraf=()=>{const out=[];for(let m=TODAY.slice(0,7);m+"-01">=HIST_INI&&out.length<5;m=addMonths(m+"-01",-1).slice(0,7))out.push(m);return out};
async function loadTrafDia(mes){if(S.trafDia[mes]&&S.trafDia[mes].carregando)return;const fim=mes===TODAY.slice(0,7)?TODAY:monthEnd(mes+"-01");
  S.trafDia[mes]=Object.assign(S.trafDia[mes]||{},{carregando:true});
  try{const j=await adsGet("op=diario&de="+mes+"-01&ate="+fim);S.trafDia[mes]={dias:j.dias,em:Date.now()}}catch(e){S.trafDia[mes]={erro:e.message,em:Date.now()}}if(S.tab==="ads")render()}
// junta tudo por dia: gasto, conversas, vendas do tráfego (número, aparelho, valor, lucro) e total de iPhones/iPads do dia (qualquer canal)
function trafMes(mes){const D=S.trafDia[mes]||{},fim=mes===TODAY.slice(0,7)?TODAY:monthEnd(mes+"-01"),dias={};
  for(let d=mes+"-01";d<=fim;d=addDays(d,1))dias[d]={dia:d,spend:0,conv:0,clicks:0,impr:0,vendas:[],iph:0};
  (D.dias||[]).forEach(x=>{if(dias[x.dia])Object.assign(dias[x.dia],{spend:x.spend,conv:x.conv,clicks:x.clicks,impr:x.impr})});
  const R=(S.vendas||[]).filter(r=>r.st==="concluido"&&r.dia>=mes+"-01"&&r.dia<=fim);
  R.forEach(r=>{const d=dias[r.dia];if(!d)return;if(r.iph||/IPAD/i.test(r.tipo))d.iph+=r.q;
    if(ehTrafego(r)){let v=d.vendas.find(x=>x.vid===r.vid);if(!v)d.vendas.push(v={vid:r.vid,total:0,lucro:0,itens:[],cliente:r.cliente,vend:r.vend});v.total+=r.total;v.lucro+=r.lucro;if(!r.brinde)v.itens.push(titCase(r.nome))}});
  const L=Object.values(dias),t=L.reduce((a,d)=>({spend:a.spend+d.spend,conv:a.conv+d.conv,clicks:a.clicks+d.clicks,impr:a.impr+d.impr,vendas:a.vendas+d.vendas.length,fat:a.fat+d.vendas.reduce((s,v)=>s+v.total,0),lucro:a.lucro+d.vendas.reduce((s,v)=>s+v.lucro,0),iph:a.iph+d.iph,iphTraf:a.iphTraf+d.vendas.filter(v=>v.itens.some(i=>/IPHONE|IPAD/i.test(i))).length}),{spend:0,conv:0,clicks:0,impr:0,vendas:0,fat:0,lucro:0,iph:0,iphTraf:0});
  return{dias:L,t,res:t.lucro-t.spend}}
function trafView(){const ms=mesesTraf(),mes=S.traf.mes||ms[0],D=S.trafDia[mes];if(!D)loadTrafDia(mes);
  const topo=`<div class="row"><button class="ghost sm" data-act="trafFecha">‹ Voltar</button></div><div class="vh"><div><div class="eyebrow">Ads · controle de tráfego</div><h2>Vendas que vieram de anúncio</h2></div></div>
   <div class="estcats">${ms.slice().reverse().map(m=>`<button type="button" data-trafmes="${m}" aria-pressed="${m===mes}">${mesNome(m+"-01")}</button>`).join("")}</div>`;
  if(!S.vendas||!D||D.carregando)return topo+loadingCard("Juntando vendas e anúncios…");
  if(D.erro)return topo+srcErr(D.erro);
  const{dias,t,res}=trafMes(mes),roi=t.spend?res/t.spend:0,cpa=t.vendas?t.spend/t.vendas:0,maxV=Math.max(1,...dias.map(d=>Math.max(d.spend,d.vendas.reduce((s,v)=>s+v.lucro,0))));
  const comVenda=dias.filter(d=>d.vendas.length).reverse(),cor=v=>v>=0?"c-good":"c-bad";
  return topo+`<div class="card adsres"><div class="small muted">Resultado do tráfego em ${mesNome(mes+"-01").toLowerCase()} (lucro das vendas − gasto em anúncio)</div><div class="adsbig ${cor(res)}">${res<0?"−":""}${brl(Math.abs(res))}</div>
   <div class="adsres3"><div><span>Investido</span><b>${adsBrl(t.spend)}</b><small>${t.conv} conversas</small></div><div><span>Vendas do tráfego</span><b>${t.vendas}</b><small>${kbrl(t.fat)} vendidos</small></div><div><span>Lucro das vendas</span><b>${kbrl(t.lucro)}</b><small>ROI ${t.spend?Math.round(roi*100)+"%":"—"}</small></div></div></div>
  <div class="grid g4 kpi2">${kpi("Custo por venda (CPA)",t.vendas?adsBrl(cpa):"—","quanto custou cada venda")}${kpi("Conversas por venda",t.vendas?(t.conv/t.vendas).toFixed(1).replace(".",","):"—","conversas até fechar 1")}${kpi("Custo por conversa",t.conv?adsBrl(t.spend/t.conv):"—",t.clicks+" cliques no link")}${kpi("iPhones/iPads no mês",t.iph,t.iph?Math.round(t.iphTraf/t.iph*100)+"% vieram do tráfego":"")}</div>
  <div class="card"><h3>Dia a dia <small>barra roxa = gasto · barra verde = lucro do tráfego</small></h3><div class="trafbars">${dias.map(d=>{const l=d.vendas.reduce((s,v)=>s+v.lucro,0);return`<div title="${fdate(d.dia)}: gasto ${adsBrl(d.spend)} · lucro ${brl(l)}"><span><i class="g" style="height:${Math.round(d.spend/maxV*100)}%"></i><i class="l" style="height:${Math.round(Math.max(0,l)/maxV*100)}%"></i></span><b>${d.dia.slice(8)}</b></div>`}).join("")}</div></div>
  <div class="card"><h3>Vendas do tráfego <small>${t.vendas} no mês</small></h3>${comVenda.length?comVenda.map(d=>{const l=d.vendas.reduce((s,v)=>s+v.lucro,0),r=l-d.spend;return`<div class="trafdia"><div class="row sp"><b>${fdate(d.dia)}</b><span class="mono ${cor(r)}">${r<0?"−":"+"}${brl(Math.abs(r))} no dia</span></div>
    ${d.vendas.map(v=>`<div class="small">📱 ${esc(v.itens.join(" + ")||"venda")} · ${brl(v.total)} · lucro <b class="${cor(v.lucro)}">${brl(v.lucro)}</b> <span class="muted">· nº ${esc(String(v.vid))}${v.vend?" · "+esc(vnome?vnome(v.vend):v.vend):""}</span></div>`).join("")}
    <div class="small muted">Gasto do dia ${adsBrl(d.spend)} · ${d.conv} conversas</div></div>`}).join(""):'<div class="small muted">Nenhuma venda com origem "Trafego Pago" neste mês.</div>'}</div>
  <details class="card"><summary><b>Tabela completa do mês (igual à planilha)</b></summary><div class="tw"><table><thead><tr><th>Dia</th><th class="n">Gasto</th><th class="n">Conversas</th><th class="n">Custo/conv.</th><th class="n">Cliques</th><th class="n">Vendas</th><th class="n">Valor</th><th class="n">Lucro</th><th class="n">iPhones (todos)</th></tr></thead><tbody>
   ${dias.map(d=>{const f=d.vendas.reduce((s,v)=>s+v.total,0),l=d.vendas.reduce((s,v)=>s+v.lucro,0);return`<tr><td>${d.dia.slice(8)}/${d.dia.slice(5,7)}</td><td class="n">${adsBrl(d.spend)}</td><td class="n">${d.conv}</td><td class="n">${d.conv?adsBrl(d.spend/d.conv):"—"}</td><td class="n">${d.clicks}</td><td class="n">${d.vendas.length||""}</td><td class="n">${f?brl(f):""}</td><td class="n">${l?brl(l):""}</td><td class="n">${d.iph||""}</td></tr>`}).join("")}
   <tr><td><b>Total</b></td><td class="n"><b>${adsBrl(t.spend)}</b></td><td class="n"><b>${t.conv}</b></td><td class="n">${t.conv?adsBrl(t.spend/t.conv):"—"}</td><td class="n">${t.clicks}</td><td class="n"><b>${t.vendas}</b></td><td class="n"><b>${brl(t.fat)}</b></td><td class="n"><b>${brl(t.lucro)}</b></td><td class="n">${t.iph}</td></tr></tbody></table></div></details>
  <div class="small muted" style="margin:0 4px 12px">Só entram vendas concluídas no Mercado Fone com a origem <b>Trafego Pago</b>. Venda de anúncio lançada com outra origem não aparece aqui: peça para a equipe marcar sempre a origem certa.</div>`}

/* ---- Avaliação individual: dos clientes da lista do CRM, quem recebeu mensagem, quem respondeu e quem comprou ---- */
S.aval=null;S.avalDias="1";
// "ontem" busca 2 dias e mostra só o de ontem; os outros contam a partir de hoje
const avalN=k=>k==="ontem"?2:+k;
const semAcento=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toUpperCase().replace(/\s+/g," ").trim();
async function loadAval(forca){if(S.avalCarregando)return;if(!forca&&S.aval&&S.aval.n===S.avalDias&&Date.now()-S.aval.em<60e3&&!S.aval.pendentes)return;S.avalCarregando=true;
  try{const r=await fetch("/api/crm?op=avaliacao&dias="+avalN(S.avalDias),{credentials:"same-origin"}),j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);j.n=S.avalDias;S.aval=j}catch(e){S.aval={erro:e.message,em:Date.now(),n:S.avalDias,dias:[]}}finally{S.avalCarregando=false}
  if(S.tab==="lideranca")render();
  // o servidor lê no máximo 12 conversas por vez (limite do DataCrazy): continua sozinho até terminar
  if(S.aval&&S.aval.pendentes&&S.tab==="lideranca"&&S.lidAval)setTimeout(()=>loadAval(true),20000)}
function avalView(){const A=S.aval;if(!A||A.n!==S.avalDias)loadAval();
  const topo=`<div class="row"><button class="ghost sm" data-act="avalFecha">‹ Liderança</button></div><div class="vh"><div><div class="eyebrow">Liderança · avaliação individual</div><h2>Cada um fez o que foi pedido?</h2></div></div>
   ${lseg("avaldias",[["ontem","Ontem"],["1","Hoje"],["3","3 dias"],["7","7 dias"]],String(S.avalDias),"data-avaldias")}`;
  if(!A||A.n!==S.avalDias)return topo+loadingCard("Conferindo as conversas no DataCrazy…");
  if(A.erro)return topo+srcErr(A.erro);
  const itens=A.dias.filter(d=>S.avalDias!=="ontem"||d.dia===addDays(TODAY,-1)).flatMap(d=>d.itens),V=(S.vendas||[]).filter(r=>r.st==="concluido");
  itens.forEach(it=>{const n=semAcento(it.nome);it.comprou=V.some(r=>r.dia>=it.dia&&semAcento(r.cliente)===n)});
  const pessoas=[...new Set(itens.map(i=>i.atend))];
  if(!itens.length)return topo+'<div class="empty">A automação do CRM ainda não passou clientes neste período.</div>';
  const pct=(a,b)=>b?Math.round(a/b*100)+"%":"—",min=it=>it.enviouEm?Math.max(0,Math.round((Date.parse(it.enviouEm)-Date.parse(it.dia+"T12:00:00Z"))/60000)):null;
  return topo+(A.pendentes?`<div class="small muted" style="margin:0 4px 8px">Ainda conferindo ${A.pendentes} conversa${A.pendentes===1?"":"s"}… atualiza sozinho.</div>`:"")+
   `<div class="small muted" style="margin:0 4px 10px">Clientes que a automação colocou no funil de cada um. "Mandou" = a loja mandou mensagem para o cliente depois que ele entrou na lista. "Respondeu" = o cliente respondeu. "Comprou" = tem venda no Mercado Fone com o mesmo nome depois disso.</div>`+
   pessoas.map(p=>{const L=itens.filter(i=>i.atend===p),env=L.filter(i=>i.enviou),resp=L.filter(i=>i.respondeu),comp=L.filter(i=>i.comprou),falta=L.filter(i=>!i.enviou&&i.em);
    const nota=L.length?env.length/L.length:0;
    return`<div class="card"><div class="row sp"><h3>${esc(p)}</h3><span class="chip ${nota>=.8?"c-good":nota>=.5?"c-warn":"c-bad"}">${pct(env.length,L.length)} da lista</span></div>
     <div class="avalfunil">${[["Recebeu",L.length,L.length],["Mandou",env.length,L.length],["Respondeu",resp.length,L.length],["Comprou",comp.length,L.length]].map(([n,v,base])=>`<div><span>${n}</span><i style="width:${base?Math.max(4,v/base*100):0}%"></i><b>${v}</b></div>`).join("")}</div>
     <div class="small muted">${env.length?pct(resp.length,env.length)+" dos que receberam mensagem responderam":"Ninguém recebeu mensagem ainda"}${comp.length?" · "+comp.length+" compr"+(comp.length===1?"ou":"aram"):""}</div>
     ${falta.length?`<details><summary class="small"><b class="c-bad">${falta.length} sem mensagem</b></summary>${falta.map(i=>`<div class="item"><div class="row sp"><b>${esc(i.nome)}</b><span class="small muted">${fdate(i.dia)}</span></div><span class="small">${esc(fone?fone(i.tel):i.tel)}</span></div>`).join("")}</details>`:""}
     ${resp.length?`<details><summary class="small"><b class="c-good">${resp.length} responderam</b></summary>${resp.map(i=>`<div class="item"><div class="row sp"><b>${esc(i.nome)}</b><span class="small muted">${fdate(i.dia)}${i.comprou?" · comprou ✓":""}</span></div></div>`).join("")}</details>`:""}</div>`}).join("")}

/* ---- CRM em quadro (estilo Trello): funil → colunas por etapa → cartões. Arrastar ou ⇄ muda de etapa; tocar abre a ficha ---- */
S.qd={pipe:null,dados:{},funis:null,atend:"todos",busca:""};
async function qdFunis(){if(S.qd.funis||S.qd.carregandoF)return;S.qd.carregandoF=true;try{S.qd.funis=await dcDireto("op=funis")}catch(e){S.qd.erro=e.message}S.qd.carregandoF=false;if(S.tab==="crm")render()}
async function qdCarrega(pipe,forca){const D=S.qd.dados[pipe];if(!pipe||(D&&(D.carregando||(!forca&&Date.now()-D.em<30000))))return;S.qd.dados[pipe]=Object.assign(D||{},{carregando:true});
  try{const j=await dcDireto("op=quadro&pipe="+encodeURIComponent(pipe));S.qd.dados[pipe]={...j,em:Date.now()}}catch(e){S.qd.dados[pipe]={erro:e.message,em:Date.now()}}if(S.tab==="crm"&&S.crmSub==="funil")render()}
const qdDias=d=>d?Math.max(0,daysBetween(String(d).slice(0,10),TODAY)):0;
function qdCard(n){const d=qdDias(n.movido),cor=d>=7?"c-bad":d>=3?"c-warn":"c-good";
  return`<div class="qcard" data-qcard="${esc(n.id)}" data-qlead="${esc(n.lead.id)}"><div class="row sp" style="flex-wrap:nowrap;gap:8px">${avatar(n.lead.nome,n.lead.foto,"sm")}<div class="qinfo"><b>${esc(n.lead.nome)}</b><small>${esc(fone(n.lead.tel))}${n.atend?" · "+esc(n.atend):""}</small></div><button type="button" class="qmove" data-qmove="${esc(n.id)}" aria-label="Mudar de etapa"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg></button></div>
   ${n.lead.tags.length?`<div class="qtags">${n.lead.tags.slice(0,3).map(t=>`<span style="--c:${esc(t.cor||"#7c5cff")}">${esc(t.nome)}</span>`).join("")}</div>`:""}
   ${n.lead.origem?`<div class="small qorig">📣 ${esc(n.lead.origem)}</div>`:""}
   <div class="row sp qrod"><span class="small ${cor}">⏱ ${d?d+" dia"+(d===1?"":"s"):"hoje"} na etapa</span>${n.total?`<b class="small">${brl(n.total)}</b>`:""}</div></div>`}
// ===== QUADRO DO FUNIL no WhatsApp próprio (26/11 — saída do DataCrazy) =====
// A IA põe cada cliente na etapa lendo a conversa; ⇄ muda a etapa na mão (vale até o cliente mandar mensagem nova). Servidor: api/dc.js op=wfunil.
const WQ_COR={novo:"#94a3b8",aguardando:"#F97316",atendimento:"#3B82F6",orcamento:"#A855F7",negociacao:"#F59E0B",visita:"#22C55E",comprou:"#E5B94F",perdido:"#EF4444"};
function wqCarrega(forca){const Q=S.wq=S.wq||{};if(Q.carr||(!forca&&Q.d&&Date.now()-Q.em<30000))return;Q.carr=true;
  dcDireto("op=wfunil").then(j=>{Q.d=j;Q.em=Date.now();Q.erro=""}).catch(e=>{Q.erro=e.message}).finally(()=>{Q.carr=false;if(S.tab==="crm"&&S.crmSub==="funil"&&!S.crmChat)render()})}
function wqCard(c){const Q=S.wq,d=Math.floor((Date.now()-Date.parse(c.ult))/864e5),cor=d>=7?"c-bad":d>=3?"c-warn":"c-good",tc={quente:"#EF4444",morno:"#F59E0B",frio:"#60A5FA"}[c.temp];
  return`<div class="qcard" data-wqabre="${esc(c.id)}" style="cursor:pointer;background:#1f1d27!important;border:1px solid #2e2b3a!important;color:#ECEAF2"><div class="row sp" style="flex-wrap:nowrap;gap:8px">${avatar(c.nome,"","sm")}<div class="qinfo"><b>${esc(c.nome)}</b><small>${esc(fone(c.tel))}${c.vendedor?" · "+esc(c.vendedor):""}</small></div><button type="button" class="qmove" data-wqcfg="${esc(c.id)}" aria-label="Configurar lead" title="Configurar lead" style="margin-right:4px"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button><button type="button" class="qmove" data-wqmove="${esc(c.id)}" aria-label="Mudar de etapa"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg></button></div>
   ${c.modelo||tc?`<div class="qtags">${c.modelo?`<span style="--c:#7c5cff">${esc(String(c.modelo).slice(0,28))}</span>`:""}${tc?`<span style="--c:${tc}">${esc(c.temp)}${c.chance!=null?" · "+c.chance+"%":""}</span>`:""}</div>`:""}
   ${Q.cfg===c.id?wqCfgHtml(c):""}
   ${Q.mover===c.id?`<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">${Q.d.etapas.filter(e=>e[0]!==c.etapa).map(([k,n])=>`<button type="button" class="ghost sm" data-wqpara="${esc(k)}" data-wqchat="${esc(c.id)}" style="font-size:.72rem!important;padding:4px 8px!important">${esc(n)}</button>`).join("")}${wqAbas().map((a,i)=>`<button type="button" class="ghost sm" data-wqaba="${i}" data-wqchat="${esc(c.id)}" style="font-size:.72rem!important;padding:4px 8px!important;${a.ids.includes(c.id)?"border-color:#E5B94F!important;color:#FFD978!important":""}">📌 ${a.ids.includes(c.id)?"Tirar de ":""}${esc(a.n)}</button>`).join("")}</div>`:""}
   <div class="row sp qrod"><span class="small ${cor}">⏱ ${d?d+" dia"+(d===1?"":"s"):"hoje"}${c.esperando?" · <b>esperando resposta</b>":""}</span><span class="small muted">${c.manual?"✋ mudado":"🤖 IA"}</span></div></div>`}
// ===== ⋯ CONFIGURAR LEAD no cartão (09/12, Paulo): nome, vendedor, abrir conversa, devolver para a IA, excluir do funil (com Desfazer, sem perguntar) =====
function wqCfgHtml(c){const Q=S.wq,VS=[...new Set(Q.d.cards.flatMap(x=>String(x.vendedor||"").split(/,\s*/)).filter(Boolean))].sort(),bt="font-size:.74rem!important;padding:5px 9px!important";
  return`<div data-wqcfgbox style="margin-top:8px;padding:8px;border:1px solid #3a3550;border-radius:10px;background:#17151f;display:grid;gap:6px;cursor:default">
   <label class="small muted">Nome do cliente</label>
   <div class="row" style="gap:6px;flex-wrap:nowrap"><input id="wqCfgNome" value="${esc(c.nome)}" maxlength="80" style="flex:1;min-width:0"><button type="button" class="pri sm" data-wqcfgnome="${esc(c.id)}" style="${bt}">Salvar</button></div>
   ${mpEhCrm()?"":`<label class="small muted">Vendedor</label><select id="wqCfgVend" data-wqcfgvend="${esc(c.id)}"><option value="">— sem vendedor —</option>${[...new Set([...VS,...String(c.vendedor||"").split(/,\s*/).filter(Boolean)])].sort().map(v=>`<option ${v===c.vendedor?"selected":""}>${esc(v)}</option>`).join("")}</select>`}
   <div style="display:flex;flex-wrap:wrap;gap:4px">
    <button type="button" class="ghost sm" data-wqabre="${esc(c.id)}" style="${bt}">💬 Abrir conversa</button>
    ${c.manual?`<button type="button" class="ghost sm" data-wqcfgauto="${esc(c.id)}" style="${bt}">🤖 Devolver para a IA</button>`:""}
    <button type="button" class="ghost sm" data-wqcfgdel="${esc(c.id)}" style="${bt};border-color:#7f1d1d!important;color:#fca5a5!important">🗑 Excluir do funil</button>
    <button type="button" class="ghost sm" data-wqcfg="${esc(c.id)}" style="${bt}">Fechar</button>
   </div>
   <div class="small muted">Excluído sai do funil e só volta se o cliente mandar mensagem nova.</div></div>`}
async function wqPost(corpo){const r=await fetch("/api/dc?op=wfunil_move",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)});if(!r.ok){let m="HTTP "+r.status;try{const j=await r.json();if(j&&j.error&&j.error.message)m=j.error.message}catch(_){}throw new Error(m)}}
async function wqCfgAcao(t){const Q=S.wq,id=t.dataset.wqcfgnome||t.dataset.wqcfgdel||t.dataset.wqcfgauto,i=Q.d.cards.findIndex(x=>x.id===id),c=Q.d.cards[i];if(!c)return;
  if(t.hasAttribute("data-wqcfgnome")){const inp=document.getElementById("wqCfgNome"),n=inp?inp.value.replace(/\s+/g," ").trim():"";if(!n)return toast("Escreva o nome");if(!c.tel)return toast("Cliente sem telefone: não dá para salvar o nome");const ant=c.nome;c.nome=n;Q.cfg=null;render();
    try{const r=await fetch("/api/dc?op=contato_salva",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tel:c.tel,nome:n})});if(!r.ok)throw new Error("HTTP "+r.status);toast("✓ Nome salvo")}catch(er){c.nome=ant;render();toast("Não salvou: "+er.message)}return}
  if(t.hasAttribute("data-wqcfgauto")){const ant=c.etapa;Q.cfg=null;toast("Devolvendo para a IA…");
    try{await wqPost({chat:id,etapa:"auto"});Q.em=0;wqCarrega(true);toast("✓ "+c.nome+" voltou para a IA")}catch(er){c.etapa=ant;render();toast("Não mudou: "+er.message)}return}
  if(t.hasAttribute("data-wqcfgdel")){const ant=[c.etapa,c.manual];Q.d.cards.splice(i,1);Q.cfg=null;render();
    try{await wqPost({chat:id,etapa:"fora"})}catch(er){Q.d.cards.splice(i,0,c);render();return toast("Não excluiu: "+er.message)}
    const volta=async()=>{try{await wqPost({chat:id,etapa:ant[1]?ant[0]:"auto"});Q.d.cards.splice(Math.min(i,Q.d.cards.length),0,c);render();toast("✓ "+c.nome+" voltou")}catch(er){toast("Não voltou: "+er.message)}};
    if(typeof rcBarraDesfaz==="function")rcBarraDesfaz(c.nome+" saiu do funil",volta);else toast("🗑 "+c.nome+" saiu do funil");return}}
document.addEventListener("change",async e=>{const s=e.target;if(!s||!s.hasAttribute||!s.hasAttribute("data-wqcfgvend")||!S.wq||!S.wq.d)return;const Q=S.wq,c=Q.d.cards.find(x=>x.id===s.dataset.wqcfgvend);if(!c)return;const ant=c.vendedor,v=s.value;c.vendedor=v;render();
  try{await wqPost({chat:c.id,vendedor:v});toast(v?"✓ "+c.nome+" agora é de "+v:"✓ "+c.nome+" ficou sem vendedor")}catch(er){c.vendedor=ant;render();toast("Não trocou: "+er.message)}});
function wQuadro(){wqCarrega();const Q=S.wq;if(!Q.d)return Q.erro?srcErr(Q.erro):loadingCard("Montando o funil pelo WhatsApp da loja…");
  const vend=Q.v||"",b=semAcento(Q.q||""),dig=(Q.q||"").replace(/\D/g,""),AB=wqAbas(),abI=/^aba:/.test(vend)?+vend.slice(4):-1,aba=AB[abI];
  const C=Q.d.cards.filter(c=>(aba?aba.ids.includes(c.id):(!vend||String(c.vendedor).split(/,\s*/).includes(vend)))&&(!b||semAcento(c.nome).includes(b)||(dig.length>=4&&String(c.tel).includes(dig))));
  const VS=[...new Set(Q.d.cards.flatMap(c=>String(c.vendedor||"").split(/,\s*/)).filter(Boolean))].sort();
  const and=C.filter(c=>!["comprou","perdido"].includes(c.etapa)).length;
  return`<div class="row" style="gap:8px;margin:2px 0 8px"><input id="wqBusca" placeholder="Buscar cliente ou telefone" value="${esc(Q.q||"")}" style="flex:1"></div>
   <div class="estcats">${[["",mpEhCrm()?"Meus clientes":"Todos"],...(mpEhCrm()?[]:VS.map(v=>[v,v])),...AB.map((a,i)=>["aba:"+i,"📌 "+a.n+" ("+a.ids.length+")"])].map(([k,n])=>`<button type="button" data-wqv="${esc(k)}" aria-pressed="${vend===k}">${esc(n)}</button>`).join("")}<button type="button" data-wqnova title="Criar uma aba sua para se organizar" style="border-style:dashed!important">+</button>${aba?`<button type="button" data-wqabadel="${abI}" style="color:#F87171!important">🗑 Apagar aba</button>`:""}${!aba&&vend&&!mpEhCrm()&&mpEhGerente()?`<button type="button" data-wqvenddel="${esc(vend)}" style="color:#F87171!important">🗑 Apagar aba</button>`:""}</div>
   ${!aba&&vend&&Q.vdel===vend?`<div class="row" style="gap:6px;margin:0 0 8px;flex-wrap:wrap;align-items:center"><span class="small">Passar as conversas de <b>${esc(vend)}</b> para:</span>${VS.filter(v=>v.toLowerCase()!==vend.toLowerCase()).map(v=>`<button type="button" class="ghost sm" data-wqvendpara="${esc(v)}">${esc(v)}</button>`).join("")}<button type="button" class="ghost sm" data-wqvendpara="">Sem vendedor</button><button type="button" class="ghost sm" data-wqvenddel="">Cancelar</button></div>`:""}
   ${Q.novaAba?`<div class="row" style="gap:6px;margin:0 0 8px"><input id="wqNovaAba" placeholder="Nome da aba (ex.: Retornar sexta)" maxlength="30" style="flex:1"><button type="button" class="pri sm" data-wqabacria>Criar</button><button type="button" class="ghost sm" data-wqnova>Cancelar</button></div>`:""}
   ${aba&&!aba.ids.length?'<div class="small muted" style="margin:0 4px 8px">Aba vazia: no cartão do cliente toque em ⇄ e escolha 📌 '+esc(aba.n)+'.</div>':""}
   <div class="small muted" style="margin:0 4px 8px">${and} em andamento · últimos ${Q.d.dias} dias · 🤖 a IA coloca cada cliente na etapa lendo a conversa · ⇄ muda na mão (vale até o cliente mandar mensagem nova)</div>
   ${S.dan&&S.dan.det&&typeof danDetHtml==="function"?danDetHtml(S.dan.det,S.dan.det.nomes||{}):""}
   <div class="qboard">${Q.d.etapas.map(([k,n])=>{const L=C.filter(c=>c.etapa===k);
     return`<section class="qcol"><header style="--c:${WQ_COR[k]||"#7c5cff"}"><b>${esc(n)}</b><span>${L.length}</span></header><div class="qlista">${L.slice(0,Q.mais===k?400:60).map(wqCard).join("")||'<div class="qvazio">Ninguém nesta etapa</div>'}${L.length>60&&Q.mais!==k?`<button type="button" class="ghost sm" data-wqmais="${esc(k)}" style="width:100%">Ver todos (${L.length})</button>`:""}</div></section>`}).join("")}</div>`}
// ABAS PRÓPRIAS do vendedor (07/12: "um maisinho para ele mesmo se organizar"): ficam neste aparelho, por login
function wqAbasK(){return"wq-abas:"+String(S.nomeUser||S.usuario||S.vnome||"eu")}
function wqAbas(){try{const a=JSON.parse(localStorage.getItem(wqAbasK())||"[]");return Array.isArray(a)?a.filter(x=>x&&x.n&&Array.isArray(x.ids)):[]}catch(_){return[]}}
function wqAbasGrava(a){try{localStorage.setItem(wqAbasK(),JSON.stringify(a))}catch(_){}}
function wqAbaCria(){const i=document.getElementById("wqNovaAba"),n=i?i.value.trim():"";if(!n)return toast("Escreva o nome da aba");const a=wqAbas();a.push({n:n.slice(0,30),ids:[]});wqAbasGrava(a);S.wq.novaAba=false;S.wq.v="aba:"+(a.length-1);render();toast("✓ Aba "+n+" criada")}
document.addEventListener("keydown",e=>{if(e.target&&e.target.id==="wqNovaAba"&&e.key==="Enter"){e.preventDefault();wqAbaCria()}});
document.addEventListener("click",async e=>{if(!e.target.closest||S.tab!=="crm")return;const t=e.target.closest("[data-wqv],[data-wqmove],[data-wqpara],[data-wqabre],[data-wqmais],[data-wqnova],[data-wqabacria],[data-wqabadel],[data-wqaba],[data-wqcfg],[data-wqcfgnome],[data-wqcfgdel],[data-wqcfgauto],[data-wqvenddel],[data-wqvendpara]");if(!t||!S.wq||!S.wq.d)return;if(t.classList.contains("qcard")&&e.target.closest("[data-wqcfgbox]"))return;e.preventDefault();e.stopPropagation();const Q=S.wq;
  if(t.hasAttribute("data-wqnova")){Q.novaAba=!Q.novaAba;render();setTimeout(()=>{const i=document.getElementById("wqNovaAba");if(i)i.focus()},30);return}
  if(t.hasAttribute("data-wqabacria"))return wqAbaCria();
  /* 09/12 (Paulo): apagar aba de VENDEDOR = passar as conversas desse nome para outro vendedor (ou sem dono), com Desfazer */
  if(t.hasAttribute("data-wqvenddel")){Q.vdel=t.dataset.wqvenddel||null;return render()}
  if(t.hasAttribute("data-wqvendpara")){const de=Q.vdel,para=t.dataset.wqvendpara;if(!de)return;Q.vdel=null;t.disabled=true;
    const manda=corpo=>fetch("/api/dc?op=wvend_troca",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j});
    try{const j=await manda({de,para});Q.v="";wqCarrega(true);render();
      if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("Aba "+de+" apagada · "+(j.mudou||0)+" conversa"+(j.mudou===1?"":"s")+" → "+(para||"sem vendedor"),()=>{if(!j.lote)return;manda({desfaz:j.lote}).then(()=>{Q.v=de;wqCarrega(true);render();toast("✓ Aba "+de+" voltou")}).catch(er=>toast("Não desfez: "+er.message))})}
    catch(er){render();toast("Não apagou: "+er.message)}return}
  if(t.hasAttribute("data-wqabadel")){const a=wqAbas(),i=+t.dataset.wqabadel,x=a[i];if(!x)return;a.splice(i,1);wqAbasGrava(a);Q.v="";render();if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("Aba "+x.n+" apagada",()=>{const b=wqAbas();b.splice(i,0,x);wqAbasGrava(b);Q.v="aba:"+i;render()});return}
  if(t.hasAttribute("data-wqaba")){const a=wqAbas(),x=a[+t.dataset.wqaba],id=t.dataset.wqchat;if(!x)return;const j=x.ids.indexOf(id);if(j>=0)x.ids.splice(j,1);else x.ids.unshift(id);wqAbasGrava(a);Q.mover=null;render();toast(j>=0?"Saiu de "+x.n:"📌 Foi para "+x.n);return}
  if(t.hasAttribute("data-wqv")){Q.v=t.dataset.wqv;return render()}
  if(t.hasAttribute("data-wqmais")){Q.mais=t.dataset.wqmais;return render()}
  if(t.hasAttribute("data-wqcfg")){Q.cfg=Q.cfg===t.dataset.wqcfg?null:t.dataset.wqcfg;Q.mover=null;return render()}
  if(t.hasAttribute("data-wqcfgnome")||t.hasAttribute("data-wqcfgdel")||t.hasAttribute("data-wqcfgauto"))return wqCfgAcao(t);
  if(t.hasAttribute("data-wqmove")){Q.cfg=null;Q.mover=Q.mover===t.dataset.wqmove?null:t.dataset.wqmove;return render()}
  if(t.hasAttribute("data-wqpara")){const id=t.dataset.wqchat,et=t.dataset.wqpara,c=Q.d.cards.find(x=>x.id===id);if(!c)return;const ant=[c.etapa,c.manual];c.etapa=et;c.manual=true;Q.mover=null;render();
    try{const r=await fetch("/api/dc?op=wfunil_move",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat:id,etapa:et})});if(!r.ok)throw new Error("HTTP "+r.status);toast("✓ "+c.nome+" → "+(Q.d.etapas.find(x=>x[0]===et)||[,""])[1])}
    catch(er){c.etapa=ant[0];c.manual=ant[1];render();toast("Não mudou: "+er.message)}return}
  // 07/12 (áudio do Paulo): o cliente abre numa janela por cima do CRM — fecha e continua no mesmo lugar do quadro
  const c=Q.d.cards.find(x=>x.id===t.dataset.wqabre);if(!c)return;if(typeof danDetalhe==="function"){S.dan=S.dan||{dias:30,f:{}};danDetalhe(c.id);if(S.dan.det){S.dan.det.nomeCard=c.nome;S.dan.det.telCard=c.tel}render()}else abreChat({id:c.id,tel:c.tel,nome:c.nome,quem:c.vendedor||"",foto:""})},true);
document.addEventListener("input",e=>{if(e.target&&e.target.id==="wqBusca"&&S.wq){S.wq.q=e.target.value;clearTimeout(S.wq._t);S.wq._t=setTimeout(()=>{const p=e.target.selectionStart;render();const x=document.getElementById("wqBusca");if(x){x.focus();try{x.setSelectionRange(p,p)}catch(_){}}},350)}});
function crmQuadro(){if(S.crmFonte==="diana")return wQuadro();qdFunis();const F=S.qd.funis;if(!F)return S.qd.erro?srcErr(S.qd.erro):loadingCard("Abrindo os funis do DataCrazy…");
  if(!S.qd.pipe){const p=F.find(f=>/^PAULO$/i.test(f.nome))||F[0];S.qd.pipe=p&&p.id}
  const D=S.qd.dados[S.qd.pipe];qdCarrega(S.qd.pipe);
  const topo=`<div class="estcats">${F.map(f=>`<button type="button" data-qpipe="${esc(f.id)}" aria-pressed="${f.id===S.qd.pipe}">${esc(f.nome)}</button>`).join("")}${mpEhGerente()?`<button type="button" data-qnovo style="border-style:dashed!important">+ Quadro</button>`:""}</div>`+(S.qd.novo?`<div class="card" style="margin:0 0 10px"><div class="row sp"><h3>Novo quadro</h3><button class="ghost sm" data-qnovofecha>Cancelar</button></div>
   <label class="f">Nome do quadro<input id="qnNome" placeholder="Ex: Black Friday" value="${esc(S.qd.novo.nome||"")}"></label>
   <label class="f">Etapas (uma por linha, na ordem)<textarea id="qnEtapas" style="min-height:120px" placeholder="Novo&#10;Em conversa&#10;Orçamento enviado&#10;Fechou">${esc(S.qd.novo.etapas||"")}</textarea></label>
   <div class="row" style="justify-content:flex-end"><button class="pri" data-qnovosalva>Criar quadro</button></div></div>`:"");
  if(!D||!D.etapas)return topo+(D&&D.erro?srcErr(D.erro):loadingCard("Montando o quadro…"));
  const at=[...new Set(D.negocios.map(n=>n.atend).filter(Boolean))],b=semAcento(S.qd.busca||"");
  const N=D.negocios.filter(n=>(S.qd.atend==="todos"||n.atend===S.qd.atend)&&(!b||semAcento(n.lead.nome).includes(b)||String(n.lead.tel).includes(b.replace(/\D/g,"")||"#")));
  const soma=L=>L.reduce((s,n)=>s+n.total,0);
  return topo+`<div class="row" style="gap:8px;margin:2px 0 8px"><input id="qdBusca" placeholder="Buscar cliente ou telefone" value="${esc(S.qd.busca||"")}" style="flex:1"><button class="pri sm" data-crm="novo">+ Cliente</button></div>
   ${at.length>1?`<div class="estcats">${[["todos","Todos"]].concat(at.map(a=>[a,a])).map(([k,n])=>`<button type="button" data-qatend="${esc(k)}" aria-pressed="${k===S.qd.atend}">${esc(n)}</button>`).join("")}</div>`:""}
   <div class="small muted" style="margin:0 4px 8px">${N.length} em andamento · ${brl(soma(N))} · segure um cartão e arraste para outra etapa, ou toque em ⇄</div>
   <div class="qboard" id="qBoard">${D.etapas.map(e=>{const L=N.filter(n=>n.etapa===e.id).sort((a,b)=>(a.movido<b.movido?1:-1));
     return`<section class="qcol" data-qcol="${esc(e.id)}"><header style="--c:${esc(e.cor||"#7c5cff")}"><b>${esc(e.nome)}</b><span>${L.length}${soma(L)?" · "+kbrl(soma(L)):""}</span></header>
      <div class="qlista">${L.map(qdCard).join("")||'<div class="qvazio">Arraste um cartão para cá</div>'}</div></section>`}).join("")}</div>`}
// abre a conversa do WhatsApp do cartão; sem conversa ainda, abre a ficha
async function qdAbreConversa(bid){const D=S.qd.dados[S.qd.pipe],n=D&&D.negocios.find(x=>x.id===bid);if(!n||S.qd.abrindo)return;S.qd.abrindo=true;toast("Abrindo a conversa…");
  try{const f=await dcDireto("op=ficha&id="+encodeURIComponent(n.lead.id)+(n.lead.tel?"&tel="+encodeURIComponent(String(n.lead.tel).replace(/\D/g,"")):""));
    if(f.conv&&f.conv.id)abreChat({id:f.conv.id,lead:n.lead.id,tel:String(n.lead.tel||""),nome:n.lead.nome,quem:n.atend||"",foto:n.lead.foto||""});
    else{toast("Ainda não tem conversa com "+n.lead.nome+": abrindo a ficha");crmAbre(n.lead.id)}}
  catch(e){toast("Não abriu: "+e.message)}S.qd.abrindo=false}
// mover: otimista (já muda na tela) e manda para o DataCrazy
async function qdMover(bid,etapa){const D=S.qd.dados[S.qd.pipe];if(!D)return;const n=D.negocios.find(x=>x.id===bid);if(!n||n.etapa===etapa)return;const de=n.etapa;n.etapa=etapa;n.movido=new Date().toISOString();tique();render();
  try{await dcCall("DATACRAZY_business_move_stage",{id:bid,destinationStageId:etapa});toast("Movido para "+(D.etapas.find(e=>e.id===etapa)||{}).nome)}
  catch(e){n.etapa=de;render();toast("Não moveu: "+e.message)}}
function qdEscolheEtapa(bid){const D=S.qd.dados[S.qd.pipe],n=D&&D.negocios.find(x=>x.id===bid);if(!n)return;const o=document.createElement("div");o.className="vdmodal";
  o.innerHTML=`<div class="vdmbox"><div class="row sp" style="margin-bottom:8px"><b>Mover ${esc(n.lead.nome)}</b><button type="button" class="ghost sm" data-fecha>Cancelar</button></div>${D.etapas.map(e=>`<button type="button" class="qetapa${e.id===n.etapa?" atual":""}" data-qpara="${esc(e.id)}" style="--c:${esc(e.cor||"#7c5cff")}">${esc(e.nome)}${e.id===n.etapa?" · atual":""}</button>`).join("")}</div>`;
  document.body.appendChild(o);o.onclick=ev=>{const p=ev.target.closest("[data-qpara]");if(p){o.remove();qdMover(bid,p.dataset.qpara);return}if(ev.target===o||ev.target.closest("[data-fecha]"))o.remove()}}
// arrastar: segurar 0,35 s no cartão, levar até a coluna e soltar (a lista rola sozinha perto das bordas)
function qdLimpaFant(){document.querySelectorAll(".qfant").forEach(f=>f.remove());document.querySelectorAll(".qcard.arrastando").forEach(c=>c.classList.remove("arrastando"));document.querySelectorAll(".qcol.sobre").forEach(c=>c.classList.remove("sobre"));S.qdArrastando=false}
if(!window.__qdLimpa){window.__qdLimpa=1;["touchend","touchcancel"].forEach(t=>document.addEventListener(t,()=>setTimeout(()=>{if(!S.qdArrastando)qdLimpaFant()},60),true));document.addEventListener("visibilitychange",qdLimpaFant)}
function qdArrasta(m){qdLimpaFant();const bd=m.querySelector("#qBoard");if(!bd)return;let t=null,card=null,fant=null,alvo=null,x0=0,y0=0,rola=null;
  const fim=()=>{S.qdArrastando=false;clearTimeout(t);t=null;clearInterval(rola);rola=null;bd.style.scrollSnapType="";if(fant){fant.remove();fant=null}if(card)card.classList.remove("arrastando");m.querySelectorAll(".qcol.sobre").forEach(c=>c.classList.remove("sobre"))};
  bd.addEventListener("touchstart",e=>{const c=e.target.closest(".qcard");if(!c||e.target.closest("[data-qmove]"))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;
    t=setTimeout(()=>{if(!c.isConnected)return;S.qdArrastando=true;card=c;card.classList.add("arrastando");bd.style.scrollSnapType="none";tique();fant=c.cloneNode(true);fant.className="qcard qfant";fant.style.width=c.offsetWidth+"px";document.body.appendChild(fant);mexe(x0,y0)},350)},{passive:true});
  const mexe=(x,y)=>{if(!fant)return;fant.style.transform=`translate(${x-fant.offsetWidth/2}px,${y-30}px) rotate(3deg)`;fant.style.display="none";const el=document.elementFromPoint(x,y);fant.style.display="";
    const col=el&&el.closest(".qcol");m.querySelectorAll(".qcol.sobre").forEach(c=>c!==col&&c.classList.remove("sobre"));if(col)col.classList.add("sobre");alvo=col&&col.dataset.qcol;
    clearInterval(rola);const W=innerWidth;if(x<40||x>W-40)rola=setInterval(()=>bd.scrollLeft+=(x<40?-14:14),16)};
  bd.addEventListener("touchmove",e=>{const p=e.touches[0];if(!fant){if(Math.abs(p.clientX-x0)>8||Math.abs(p.clientY-y0)>8){clearTimeout(t);t=null}return}e.preventDefault();mexe(p.clientX,p.clientY)},{passive:false});
  bd.addEventListener("touchend",()=>{const c=card,a=alvo;const ok=!!fant;fim();card=null;alvo=null;if(ok&&c&&a)qdMover(c.dataset.qcard,a)});
  bd.addEventListener("touchcancel",fim)}

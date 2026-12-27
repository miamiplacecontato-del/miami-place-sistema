/* ============ CRM DENTRO DO APP (DataCrazy ao vivo) ============ */
// Funil · Conversas · Equipe · Painel. Tocar num cliente abre a ficha: dados, negócios (mover etapa, ganho/perdido,
// valor, vendedor), Notas, conversa do WhatsApp (ler e responder) e compras na loja.
const DC_INST="6a6cc719c9e62c85f261f39a"; // WhatsApp da loja no DataCrazy
const DC_ORDEM=["Vendas Loja","Lia","Luiz GDS","PAULO","Renovação","BLINDAGEM"];
S.crmChat=null;S.crmSub=MP_DIANA?"conversas":"hoje";S.crmPessoa=null;S.crmPipe=null;S.crmStage=null;S.crmLead=null;S.crmBusca="";S.crmNovo=false;S.crmConvTodas=false;
S.dc={pipes:null,counts:{},stageBiz:{},atend:null,perdas:null,conv:null,convAt:0,busca:null,lead:{},erro:null};
async function dcCall(tool,args){const r=await fetch("/api/dc?op=nativo",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tool,args:args||{}})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
// manda texto pelo WhatsApp da DIANA (conversa "w:…" ou grupo "g:…")
async function wEnvia(id,texto){const r=await fetch("/api/dc?op="+(String(id).startsWith("g:")?"gsend":"wsend")+"&chat="+encodeURIComponent(id),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({texto})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
async function dcLimpa(){} // sem cache do DataCrazy: não há o que limpar
// limite de leituras por minuto: não incomoda ninguém — a tela fica com o que já tem e tenta de novo sozinha em 15 s
const dcErro=e=>{const m=String(e&&e.message||e);if(/limite|esperar|429|rate/i.test(m)){if(!S.dc._limTm)S.dc._limTm=setTimeout(()=>{S.dc._limTm=null;if(S.tab==="crm"&&S.crmSub==="conversas"&&!S.crmChat)dcConv(true)},15000);return}
  S.dc.erro=errText(e,"Conversas");toast(S.dc.erro);render()};
async function dcPipes(){if(S.dc._pipes)return;S.dc._pipes=true;
  try{const L=await dcDireto("op=pipes");if(Array.isArray(L)&&L.length){S.dc.pipes=L.sort((a,b)=>{const x=DC_ORDEM.indexOf(a.name),y=DC_ORDEM.indexOf(b.name);return(x<0?99:x)-(y<0?99:y)});render();return}}catch(_){}
  try{const p=await dcCall("DATACRAZY_pipeline_list",{limit:50},86400000);const lista=(p.data||[]).sort((a,b)=>{const x=DC_ORDEM.indexOf(a.name),y=DC_ORDEM.indexOf(b.name);return(x<0?99:x)-(y<0?99:y)});
    await Promise.all(lista.map(async pp=>{const s=await dcCall("DATACRAZY_pipeline_stage_list",{pipelineId:pp.id,limit:50},86400000);pp.stages=(s.data||[]).sort((a,b)=>a.index-b.index)}));
    S.dc.pipes=lista}catch(e){S.dc._pipes=false;dcErro(e)}render()}
const EQUIPE_DC=[{userId:"COGwSfwCZdaqIYyBhSYJbPaTboy1",name:"Paulo Cesar"},{userId:"s0p47XG7xVaqlEkIOzdeyOmkXiB2",name:"Luiz GDS"},{userId:"QRr5ObMQfWf2cyX8dgpIaNIMfMr2",name:"Lia"}];
async function dcAtend(){if(S.dc._atend)return;S.dc._atend=true;if(!(S.dc.atend||[]).length)S.dc.atend=EQUIPE_DC.slice();
  try{const a=await dcCall("DATACRAZY_attendant_list",{limit:50},86400000);const L=(a.data||[]).filter(x=>!/miami/i.test(x.name));if(L.length)S.dc.atend=L}catch(_){}render()}
async function dcPerdas(){if(S.dc.perdas)return;try{const a=await dcCall("DATACRAZY_loss_reason_list",{limit:50},86400000);S.dc.perdas=a.data||[]}catch(_){}}
async function dcCounts(p,fresh){if(!fresh&&S.dc.counts[p.id])return;S.dc.counts[p.id]=S.dc.counts[p.id]||{};
  await Promise.all(p.stages.map(async s=>{try{const r=await dcCall("DATACRAZY_business_list_by_stage",{stageId:s.id,limit:1},fresh?0:120000);S.dc.counts[p.id][s.id]=r.count??(r.data||[]).length}catch(_){}}));render()}
async function dcStage(id,fresh){S.dc.stageBiz[id]=S.dc.stageBiz[id]||null;try{const r=await dcCall("DATACRAZY_business_list_by_stage",{stageId:id,limit:60},fresh?0:120000);
  S.dc.stageBiz[id]=(r.data||[]).filter(b=>b.status==="in_process").sort((a,b)=>(b.lastMovedAt||"").localeCompare(a.lastMovedAt||""))}catch(e){S.dc.stageBiz[id]=[];dcErro(e)}render()}
// conversas e mensagens vêm direto do DataCrazy (api/dc), não pelo n8n: lá cada leitura gasta uma execução do plano
async function dcDireto(q){const r=await fetch("/api/dc?"+q,{credentials:"same-origin"});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
async function dcBuscar(t){S.crmBusca=t;S.dc.busca=null;render();if(t.length<3){S.dc.busca=[];render();return}
  try{const dig=t.replace(/\D/g,"");const r=await dcCall("DATACRAZY_lead_list",{search:dig.length>=8?(dig.length<=11?"55"+dig:dig):t,limit:20});S.dc.busca=r.data||[]}catch(e){S.dc.busca=[];dcErro(e)}render()}
// Ficha do cliente direto do DataCrazy (api/dc?op=ficha): chega em menos de meio segundo; o n8n levava vários segundos ou travava
const pipeDoStage=st=>{const p=(S.dc.pipes||[]).find(p=>(p.stages||[]).some(s=>s.id===st));return p?p.id:null};
const nomeAtend=id=>{const a=(S.dc.atend||[]).find(a=>a.id===id||a.userId===id);return a?a.name:""};
function fichaMonta(F,j){F.lead=j.lead;F.origem=j.origem||null;F.conv=j.conv||F.conv||null;F.em=Date.now();
  F.biz=(j.biz||[]).map(b=>Object.assign({},b,{pipelineId:b.pipelineId||pipeDoStage(b.stageId),attendantName:b.attendantName||nomeAtend(b.attendantId),dia:b.dia||b.updatedAt})).sort((a,b)=>(a.status==="in_process"?0:1)-(b.status==="in_process"?0:1))}
async function fichaMsgs(F){if(!F.conv){F.msgs=[];return}try{F.msgs=(await dcDireto("op=msgs&take=30&id="+encodeURIComponent(F.conv.id))).slice().reverse()}catch(_){F.msgs=[]}}
async function dcFicha(id,fresh){const F=S.dc.lead[id]||(S.dc.lead[id]={});dcPipes();dcAtend();
  // já buscada há pouco (ex.: ao abrir a conversa): mostra na hora e só completa as mensagens
  if(!fresh&&F.lead&&Date.now()-(F.em||0)<90000){render();if(F.msgs==null){await fichaMsgs(F);render()}return}
  F.carregando=!F.lead;render();
  try{fichaMonta(F,await dcDireto("op=ficha&id="+encodeURIComponent(id)+(F.conv&&F.conv.id?"&conv="+encodeURIComponent(F.conv.id):"")));await fichaMsgs(F)}
  catch(e){dcErro(e)}F.carregando=false;render()}
// ao abrir uma conversa, já busca a ficha do cliente em segundo plano: o toque no nome abre na hora
async function fichaPrefetch(C){if(!C||C.lead||C._pf||!C.tel)return;C._pf=true;
  try{const j=await dcDireto("op=ficha&tel="+encodeURIComponent(String(C.tel).replace(/\D/g,""))+"&conv="+encodeURIComponent(C.id));
    const F=S.dc.lead[j.lead.id]||(S.dc.lead[j.lead.id]={});fichaMonta(F,j);F.msgs=null;C.lead=j.lead.id;if(!C.foto&&j.lead.image){C.foto=j.lead.image;if(S.crmChat===C)render()}}
  catch(_){C._pf=false}}
// conversa e ficha entram no histórico: o gesto de voltar do iPhone (arrastar da borda) volta para a lista, e não para a tela anterior
function abreChat(C){S.crmChat=C;S.dc.chat=null;S.dc.rolarChat=true;history.pushState({gsChat:C.id},"",location.hash||"#crm");render(true)}
function crmAbre(leadId){const st=history.state||{};if(st.gsFicha)history.replaceState({gsFicha:leadId},"");else history.pushState({gsFicha:leadId},"",location.hash||"#crm");S.crmLead=leadId;S.crmPerder=null;dcFicha(leadId);dcAtend();window.scrollTo(0,0);POS[S.tab]=0;render(true)}
// nome do funil e da etapa (a leitura direta do DataCrazy só traz o id da etapa: o nome vem da lista de funis)
const dcNomeEtapa=b=>{const p=(S.dc.pipes||[]).find(x=>x.id===(b.pipelineId||pipeDoStage(b.stageId))),s=p&&(p.stages||[]).find(x=>x.id===b.stageId);return esc((b.pipelineName||(p&&p.name)||"Negócio")+" · "+(b.stageName||(s&&s.name)||"")+(b.total?" · "+kbrl(b.total):""))};
const diasDe=s=>s?daysBetween(String(s).slice(0,10),TODAY):0;
function dcCartao(b){const d=diasDe(b.lastMovedAt);return`<button class="crmcard" data-lead="${esc(b.leadId)}"><span class="crmnome">${esc(b.leadName||"Sem nome")}</span>
  <span class="crmlin"><span>${esc(b.attendantName||"sem vendedor")}</span>${b.total?`<b>${kbrl(+b.total)}</b>`:""}<span class="${d>2?"c-warn":"muted"}">${d?d+"d parado":"hoje"}</span></span></button>`}
function crmFunil(){if(!S.dc.pipes){dcPipes();return loadingCard("Abrindo os funis…")}
  const p=S.dc.pipes.find(x=>x.id===S.crmPipe)||S.dc.pipes[0];S.crmPipe=p.id;dcCounts(p);
  const st=p.stages.find(s=>s.id===S.crmStage)||p.stages[0];if(st)S.crmStage=st.id;const L=st?S.dc.stageBiz[st.id]:[];if(st&&L===undefined)dcStage(st.id);
  const C=S.dc.counts[p.id]||{};
  const busca=S.crmBusca&&S.crmBusca.length>=3;
  return`<div class="crmbusca"><input id="crmBusca" type="search" placeholder="Buscar cliente (nome ou telefone)" value="${esc(S.crmBusca)}" enterkeyhint="search"><button class="pri sm" data-crm="buscar">Buscar</button></div>
  ${busca?`<div class="card"><div class="row sp"><h3>Resultado da busca</h3><button class="ghost sm" data-crm="limpabusca">Limpar</button></div>${S.dc.busca===null?loadingCard("Procurando…"):S.dc.busca.length?S.dc.busca.map(l=>`<button class="crmcard" data-lead="${esc(l.id)}"><span class="crmnome">${esc(l.name||"Sem nome")}</span><span class="crmlin"><span>${esc(l.attendantName||"sem vendedor")}</span><span class="muted">${esc(fone(l.phone))}</span></span></button>`).join(""):'<div class="small muted">Ninguém encontrado.</div>'}</div>`:""}
  <div class="row sp" style="margin:4px 0"><div class="crmpipes">${S.dc.pipes.map(x=>`<button data-crmpipe="${x.id}" aria-pressed="${x.id===p.id}">${esc(x.name)}</button>`).join("")}</div></div>
  <div class="crmetapas">${p.stages.map(s=>`<button data-crmstage="${s.id}" aria-pressed="${s.id===(st&&st.id)}"><span class="dot" style="background:${esc(s.color||"#888")}"></span>${esc(s.name)}<b>${C[s.id]??"…"}</b></button>`).join("")}</div>
  <div class="row sp" style="margin-top:6px"><span class="small muted">${st?esc(st.name)+" · "+(L?L.length:"…")+" em andamento":""}</span><span class="row"><button class="ghost sm" data-crm="atualizar">Atualizar</button>${({"Luiz GDS":"luiz","Lia":"lia","PAULO":"paulo"})[p.name]?mais5(({"Luiz GDS":"luiz","Lia":"lia","PAULO":"paulo"})[p.name],"+5 do sistema",L&&L.length<5):""}<button class="pri sm" data-crm="novo">+ Novo cliente</button></span></div>
  ${S.crmNovo?crmNovoForm(p):""}
  <div class="crmlista">${L===undefined||L===null?loadingCard("Buscando os clientes…"):L.length?L.map(dcCartao).join(""):'<div class="empty">Nenhum cliente nesta etapa.</div>'}</div>`}
const fone=t=>{const d=String(t||"").replace(/\D/g,"").replace(/^55/,"");return d.length>=10?`(${d.slice(0,2)}) ${d.slice(2,-4)}-${d.slice(-4)}`:t||""};
function crmNovoForm(p){dcAtend();const pipe=S.dc.pipes.find(x=>x.id===(S.crmNovoPipe||p.id))||p;
  return`<div class="card"><div class="row sp"><h3>Novo cliente</h3><button class="ghost sm" data-crm="fechanovo">Cancelar</button></div>
  <label class="f">Nome<input id="nvNome" placeholder="Nome do cliente"></label><label class="f">WhatsApp<input id="nvTel" type="tel" inputmode="tel" placeholder="(12) 99999-9999"></label>
  <div class="grid g2"><label class="f">Funil<select id="nvPipe" data-crmnovopipe>${S.dc.pipes.map(x=>`<option value="${x.id}" ${x.id===pipe.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>
  <label class="f">Etapa<select id="nvStage">${pipe.stages.map(s=>`<option value="${s.id}" ${s.id===S.crmStage?"selected":""}>${esc(s.name)}</option>`).join("")}</select></label></div>
  <label class="f">Vendedor<select id="nvAtt">${(S.dc.atend||[]).map(a=>`<option value="${a.userId}">${esc(a.name)}</option>`).join("")}</select></label>
  <label class="f">Nota (o que ele quer, modelo, valor)<textarea id="nvNota" style="min-height:70px"></textarea></label>
  <div class="row"><button class="pri" data-crm="criar">Criar e pôr no funil</button></div></div>`}
// lista de conversas como no WhatsApp; tocar abre a conversa em tela cheia
const horaCurta=s=>{const d=new Date(s),hj=new Date();const mesmoDia=d.toDateString()===hj.toDateString();const ontem=new Date(hj-864e5).toDateString()===d.toDateString();
  return mesmoDia?d.toLocaleTimeString("pt-BR",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}):ontem?"ontem":d.toLocaleDateString("pt-BR",{timeZone:TZ,day:"2-digit",month:"2-digit"})};
async function dcChat(fresh){const C=S.crmChat;if(!C)return;S.dc.chat=S.dc.chat&&S.dc.chat.id===C.id?S.dc.chat:{id:C.id,msgs:null};
  try{const m=await dcDireto(String(C.id).startsWith("g:")?"op=gmsgs&chat="+encodeURIComponent(C.id):String(C.id).startsWith("w:")?"op=wmsgs&chat="+encodeURIComponent(C.id):"op=msgs&id="+encodeURIComponent(C.id));if(S.crmChat&&S.crmChat.id===C.id&&S.dc.chat&&S.dc.chat.id===C.id){S.dc.chat.msgs=m.slice().reverse();(S.msgCache||(S.msgCache={}))[C.id]=S.dc.chat.msgs;S.chatTent=0}}catch(e){const mc=(S.msgCache||{})[C.id];if(S.dc.chat&&S.dc.chat.id===C.id&&!S.dc.chat.msgs&&mc)S.dc.chat.msgs=mc;S.chatTent=(S.chatTent||0)+1;if(S.chatTent<=3)setTimeout(()=>{if(S.crmChat&&S.crmChat.id===C.id)dcChat(true)},S.chatTent*2500);else{S.chatTent=0;dcErro(e)}}if(!S.crmChat||S.crmChat.id!==C.id)return;if(!chatPinta())render()}
// Mensagem nova entra direto na conversa aberta, sem redesenhar a tela (assim chega mesmo com o teclado aberto e o texto digitado fica)
// troca SÓ as mensagens que mudaram (as que já estão na tela ficam: foto e áudio não piscam nem recarregam)
function remendaLimpo(x){if(x.nodeType!==1)return x.textContent;const c=x.cloneNode(true);[c,...c.querySelectorAll("*")].forEach(e=>{e.removeAttribute("style");e.removeAttribute("data-ctr");e.classList&&e.classList.remove("tocando")});c.querySelectorAll(".wavt").forEach(e=>e.textContent="");return c.outerHTML}
function remendaHTML(box,html){const tp=document.createElement("div");tp.innerHTML=html;const nv=[...tp.childNodes],ve=[...box.childNodes];
  nv.forEach((x,i)=>{const k=remendaLimpo(x),o=ve[i];if(o&&(o.__k||(o.__k=remendaLimpo(o)))===k)return;x.__k=k;if(o)box.replaceChild(x,o);else box.appendChild(x)});
  for(let i=ve.length-1;i>=nv.length;i--)if(ve[i].parentNode===box)box.removeChild(ve[i])}
function chatPinta(){const cb=$("#chatBox"),C=S.crmChat,ch=S.dc.chat;if(!cb||!C||!ch||ch.id!==C.id||!ch.msgs)return false;
  const n=ch.msgs.length,u=ch.msgs[n-1]||{},env=(S.envios||[]).filter(e=>e.conv===C.id),sig=n+"|"+(u.id||"")+"|"+(u.status||"")+"|"+env.length;
  if(cb.dataset.sig===sig)return true;
  const noFim=ch.noFim!==false,nova=n!==ch.vistos;
  remendaHTML(cb,(n?msgsHTML(ch.msgs):'<div class="small muted">Sem mensagens.</div>')+env.map(envioHTML).join(""));cb.dataset.sig=sig;
  wavLiga(cb);cb.querySelectorAll("[data-fotozoom]").forEach(b=>b.onclick=()=>fotoZoom(b.dataset.fotozoom));
  if(noFim){const fim=()=>{cb.scrollTop=cb.scrollHeight};fim();setTimeout(fim,150);cb.querySelectorAll("img").forEach(x=>x.addEventListener("load",()=>{if(ch.noFim!==false)fim()},{once:true}))}
  else cb.scrollTop=ch.topo||0;
  // chegou mensagem do cliente com a conversa aberta: um toque leve, como no WhatsApp
  if(nova&&ch.vistos!=null&&u.received)tique();
  ch.vistos=n;try{preResposta(C,ch)}catch(_){}return true}
// Mensagens no estilo WhatsApp: balão com "rabinho" no primeiro de cada sequência, hora e ✓✓ dentro do balão, áudio com ondinhas
const horaHM=s=>new Date(s).toLocaleTimeString("pt-BR",{timeZone:TZ,hour:"2-digit",minute:"2-digit"});
const diaChave=s=>new Date(s).toLocaleDateString("en-CA",{timeZone:TZ});
function diaTxt(s){const k=diaChave(s),h=diaChave(Date.now()),o=diaChave(Date.now()-864e5);return k===h?"Hoje":k===o?"Ontem":new Date(s).toLocaleDateString("pt-BR",{timeZone:TZ,day:"2-digit",month:"2-digit",year:"numeric"})}
function tickHTML(m){if(m.received)return"";const st=String(m.status||"").toUpperCase();
  return/READ|PLAYED/.test(st)?'<span class="tick lido">✓✓</span>':/RECEIV|DELIVER/.test(st)?'<span class="tick">✓✓</span>':'<span class="tick">✓</span>'}
// ondinhas do áudio: alturas fixas a partir do endereço do arquivo (cada áudio tem o seu desenho)
function ondas(url){let h=0;for(const c of String(url))h=(h*31+c.charCodeAt(0))>>>0;const b=[];for(let i=0;i<30;i++){h=(h*1103515245+12345)>>>0;const meio=1-Math.abs(i-15)/18;b.push(Math.round(5+((h>>>16)%100)/100*19*meio+3))}return b.map(x=>`<i style="height:${x}px"></i>`).join("")}
function audioHTML(a,m){const b=ondas(a.url);return`<div class="wav ${m.received?"wrec":"wenv"}" data-src="${esc(a.url)}"><button type="button" class="wavplay" aria-label="Tocar áudio"><svg viewBox="0 0 24 24" class="ip"><path d="M7 4.5v15l12.5-7.5z"/></svg><svg viewBox="0 0 24 24" class="ipa"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg></button>
  <div class="wavbody"><div class="wavbars"><div class="wb">${b}</div><div class="wb fill">${b}</div></div><span class="wavt">0:00</span></div></div>`}
function msgHTML(m,cont){const A=m.attachments||[],aud=A.filter(x=>x.type==="AUDIO"),img=A.filter(x=>x.type==="IMAGE"),vid=A.filter(x=>x.type==="VIDEO"),out=A.filter(x=>!["AUDIO","IMAGE","VIDEO"].includes(x.type));
  return`<div class="msg ${m.received?"rec":"env"}${cont?" cont":""}">${img.map(a=>`<img src="${esc(a.url)}" alt="" loading="lazy" data-fotozoom="${esc(a.url)}">`).join("")}${aud.map(a=>audioHTML(a,m)).join("")}${vid.map(a=>`<video src="${esc(a.url)}" controls playsinline preload="metadata" class="msgvid"></video>`).join("")}${out.map(a=>`<a href="${esc(a.url)}" target="_blank" rel="noopener">📎 ${esc(a.fileName||"anexo")}</a>`).join("")}${m.body==='unknown_message_type'?'<span class="txt msgdesc">💬 figurinha, reação ou mensagem que o WhatsApp não mostra aqui</span>':m.body?`<span class="txt">${esc(m.body).replace(/\n/g,"<br>")}</span>`:""}${chatFavBotao(m)}<span class="hora">${horaHM(m.createdAt)}${tickHTML(m)}</span></div>`}
// lista com separador de dia ("Hoje", "Ontem", data) e sem rabinho quando a mesma pessoa manda em sequência
// 16/12 (Paulo): no começo da conversa, de qual anúncio o cliente veio (Instagram/Facebook)
function adBanner(M){const L=(M||[]).filter(m=>m&&m.anuncio&&(m.anuncio.titulo||m.anuncio.url));if(!L.length)return"";const m=L.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0],a=m.anuncio,pl=String(a.plataforma||"").toLowerCase(),ic=pl==="instagram"?"fa-brands fa-instagram":pl==="facebook"?"fa-brands fa-facebook":"fa-solid fa-bullhorn",u=/^https:\/\//.test(a.url||"")?a.url:"";
  return`<div style="margin:8px auto 10px;max-width:520px;background:rgba(229,185,79,.12);border:1px solid rgba(229,185,79,.45);border-radius:12px;padding:8px 12px;display:flex;gap:10px;align-items:center;font-size:.84rem"><i class="${ic}" style="color:#E5B94F;font-size:1.15rem"></i><div style="flex:1;min-width:0"><div style="color:#E5B94F;font-weight:800;font-size:.72rem;letter-spacing:.03em">VEIO DO ANÚNCIO${pl?" · "+esc(pl.toUpperCase()):""}</div><div style="color:#F5F5F5;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.titulo||"Anúncio")}</div></div>${u?`<a href="${esc(u)}" target="_blank" rel="noopener" style="color:#E5B94F;font-size:.76rem;white-space:nowrap">ver anúncio ↗</a>`:""}</div>`}
function msgsHTML(M){return adBanner(M)+M.map((m,i)=>{const p=M[i-1],novoDia=!p||diaChave(p.createdAt)!==diaChave(m.createdAt);
  return(novoDia?`<div class="diasep"><span>${diaTxt(m.createdAt)}</span></div>`:"")+msgHTML(m,!novoDia&&p&&!!p.received===!!m.received)}).join("")}
// tocador: um áudio por vez; guarda os players entre as atualizações da conversa
const wavCache=new Map();let wavAtual=null;
const tempoTxt2=s=>!isFinite(s)||s<=0?"":Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
function wavLiga(root){(root||document).querySelectorAll(".wav[data-src]").forEach(w=>{const url=w.dataset.src;let au=wavCache.get(url);
  if(!au){au=new Audio();au.preload="metadata";au.src=url;wavCache.set(url,au);
    // arquivo que ainda não estava pronto no WhatsApp: tenta de novo sozinho (3x) em vez de ficar com erro até recarregar
    au.addEventListener("error",()=>{if(au.__medindo)return;au.__tent=(au.__tent||0)+1;if(au.__tent<=3)setTimeout(()=>{au.src=url+(url.includes("?")?"&":"?")+"r="+au.__tent;au.load()},2000*au.__tent)});
    // áudio de WhatsApp (ogg) às vezes não diz a duração: pula para o fim e volta, aí o navegador descobre
    au.addEventListener("loadedmetadata",()=>{if(!isFinite(au.duration)){au.__medindo=true;au.currentTime=1e7;au.addEventListener("durationchange",function v(){if(isFinite(au.duration)){au.removeEventListener("durationchange",v);au.currentTime=0;au.__medindo=false}})}},{once:true})}
  const t=w.querySelector(".wavt"),f=w.querySelector(".wb.fill"),mostra=()=>{const d=au.duration;if(f)f.style.width=(d>0&&isFinite(d)?au.currentTime/d*100:0)+"%";if(t)t.textContent=tempoTxt2(au.currentTime>0&&!au.__medindo?au.currentTime:d)||"0:00";w.classList.toggle("tocando",!au.paused)};
  au.onloadedmetadata=au.ontimeupdate=au.onplay=au.onpause=()=>document.querySelectorAll(`.wav[data-src="${CSS.escape(url)}"]`).forEach(x=>x.__mostra&&x.__mostra());
  au.onended=()=>{au.currentTime=0;document.querySelectorAll(`.wav[data-src="${CSS.escape(url)}"]`).forEach(x=>x.__mostra&&x.__mostra())};
  w.__mostra=mostra;mostra();
  w.querySelector(".wavplay").onclick=e=>{e.stopPropagation();if(!au.paused){au.pause();return}if(wavAtual&&wavAtual!==au)wavAtual.pause();wavAtual=au;if(au.error){au.src=url+(url.includes("?")?"&":"?")+"r="+Date.now();au.load()}au.play().catch(()=>toast("Não consegui tocar este áudio"))};
  // arrastar/tocar nas ondinhas pula para aquele ponto
  const bars=w.querySelector(".wavbars");if(bars)bars.onclick=e=>{const r=bars.getBoundingClientRect(),d=au.duration;if(d>0&&isFinite(d)){au.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*d;mostra()}}})}
// papel de parede do chat: desenhos de loja de iPhone na praia (palmeira, sol, iPhone, onda, estrela, coração, balão de conversa)
const PAPEL="url(\"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220' fill='none' stroke='#b8a8ff' stroke-opacity='.11' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>
<path d='M28 62c0-14 3-26 6-34M34 28c-7-5-16-5-22 0M34 28c6-6 15-7 21-3M34 28c-2-7-8-12-15-13M34 28c4-6 11-9 18-8'/><path d='M14 64h40'/>
<circle cx='170' cy='34' r='11'/><path d='M170 15v-5M170 58v-5M151 34h-5M194 34h-5M157 21l-3-3M186 50l-3-3M157 47l-3 3M186 18l-3 3'/>
<rect x='92' y='86' width='30' height='54' rx='7'/><path d='M103 91h8'/><circle cx='107' cy='133' r='2'/>
<path d='M14 170c10-8 20 8 30 0s20 8 30 0'/><path d='M14 182c10-8 20 8 30 0s20 8 30 0'/>
<path d='M178 150l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z'/>
<path d='M160 108c-4-6-14-4-14 4 0 7 14 14 14 14s14-7 14-14c0-8-10-10-14-4z'/>
<path d='M44 108h28a6 6 0 016 6v12a6 6 0 01-6 6H56l-8 7v-7h-4a6 6 0 01-6-6v-12a6 6 0 016-6z'/>
<path d='M120 186c0-9 6-14 12-14 2 0 4 1 6 2 2-1 4-2 6-2 6 0 9 6 9 12 0 10-8 20-14 20-2 0-3-1-5-1s-3 1-5 1c-5 0-9-10-9-18z'/><path d='M139 172c0-4 2-7 6-8'/>
</svg>`)+"\")";
document.documentElement.style.setProperty("--papel",PAPEL);
// Áudio e foto no chat (api/midia → API do DataCrazy). Áudio: toca no microfone, grava, toca em enviar (ou na lixeira).
const ICO_MIC='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg>';
const ICO_CAM='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.6"/></svg>';
const ICO_LIXO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>';
let grav=null;
const b64De=blob=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(",")[1]||"");r.onerror=()=>erro(r.error);r.readAsDataURL(blob)});
// Envio com bolha "enviando" na conversa (como o WhatsApp): aparece na hora, mostra a % e some quando a mensagem real chega
S.envios=[];
function envioHTML(e){return`<div class="msg env enviando${e.erro?" erro":""}" id="env-${e.id}">${e.tipo==="IMAGE"&&e.prev?`<img src="${e.prev}" alt="">`:e.tipo==="AUDIO"?`<span class="envaud">🎤 Áudio${e.seg?" · "+e.seg+" s":""}</span>`:e.tipo==="VIDEO"?'<span class="envaud">🎥 Vídeo</span>':""}${e.leg?`<span>${esc(e.leg)}</span>`:""}<span class="envst">${e.erro?"⚠️":'<span class="spin"></span>'}<span class="envtx">${esc(e.erro?"Não foi: "+e.erro:e.fase)}</span></span></div>`}
function envioAtualiza(e){const el=document.getElementById("env-"+e.id);if(!el)return;el.outerHTML=envioHTML(e)}
function midiaManda(tipo,blob,legenda,extra){const C=S.crmChat;if(!C)return Promise.resolve();
  const e={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),conv:C.id,tipo,leg:legenda||"",fase:"Preparando…",prev:extra&&extra.prev,seg:extra&&extra.seg};S.envios.push(e);
  const cb=$("#chatBox");if(cb){cb.insertAdjacentHTML("beforeend",envioHTML(e));cb.scrollTop=cb.scrollHeight}
  const tira=ms=>setTimeout(()=>{S.envios=S.envios.filter(x=>x!==e);if(e.prev)URL.revokeObjectURL(e.prev);chatPinta()||render()},ms);
  return b64De(blob).then(b64=>new Promise((ok,erro)=>{const x=new XMLHttpRequest();x.open("POST","/api/midia");x.withCredentials=true;x.setRequestHeader("Content-Type","application/json");x.timeout=90000;
    x.upload.onprogress=ev=>{if(ev.lengthComputable){e.fase="Enviando "+Math.round(ev.loaded/ev.total*100)+"%";envioAtualiza(e)}};
    x.upload.onload=()=>{e.fase=tipo==="AUDIO"?"Convertendo e mandando…":"Mandando para o WhatsApp…";envioAtualiza(e)};
    x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch(_){}if(x.status>=200&&x.status<300)ok(j);else erro(new Error((j.error&&j.error.message)||"HTTP "+x.status))};
    x.onerror=()=>erro(new Error("sem internet"));x.ontimeout=()=>erro(new Error("demorou demais"));
    x.send(JSON.stringify({conv:C.id,tipo,mime:blob.type,b64,legenda:legenda||""}))}))
  .then(()=>{e.fase="Enviado ✓";envioAtualiza(e);tique();if(S.dc.chat)S.dc.chat.rolar=true;setTimeout(()=>dcChat(true),2500);tira(4000)})
  .catch(err=>{e.erro=err.message;envioAtualiza(e);toast("Não foi: "+err.message);tira(10000)})}
function gravBarra(on){const box=$(".crmenvia");if(!box)return;box.classList.toggle("gravando",on);const t=$("#gravTempo");if(t)t.textContent="0:00"}
// microfone: pede permissão uma vez e reaproveita. No app da tela de início o iPhone não guarda a permissão:
// cada vez que o microfone é desligado ele pergunta de novo. Por isso fica ligado o resto do dia (desliga 2 h depois do último áudio).
let micStream=null,micSolta=null;
async function pegaMic(){if(micStream&&micStream.getAudioTracks().some(t=>t.readyState==="live")){micStream.getAudioTracks().forEach(t=>{t.enabled=true});return micStream}try{micStream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,sampleRate:48000,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}catch(_){micStream=await navigator.mediaDevices.getUserMedia({audio:true})}return micStream}
function micDesliga(){clearTimeout(micSolta);if(micStream&&!grav){micStream.getTracks().forEach(t=>t.stop());micStream=null}}
function micLibera(){clearTimeout(micSolta);micSolta=setTimeout(micDesliga,2*3600000)}
async function gravInicia(){if(grav)return;
  if(!navigator.mediaDevices||!window.MediaRecorder){toast("Este aparelho não grava áudio pelo app");return}
  let stream;try{stream=await pegaMic()}catch(_){toast("Libere o microfone: Ajustes → Apps → Safari → Microfone → Permitir");return}
  clearTimeout(micSolta);
  const tipo=["audio/mp4","audio/ogg;codecs=opus","audio/webm;codecs=opus","audio/webm"].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||"";
  const rec=new MediaRecorder(stream,tipo?{mimeType:tipo,audioBitsPerSecond:128000}:{audioBitsPerSecond:128000}),partes=[];
  grav={rec,stream,partes,ini:Date.now(),cancela:false};
  rec.ondataavailable=e=>{if(e.data&&e.data.size)partes.push(e.data)};
  rec.onstop=()=>{const g=grav;grav=null;micLibera();clearInterval(g.tick);gravBarra(false);
    if(g.cancela)return;const seg=(Date.now()-g.ini)/1000;if(seg<1){toast("Áudio curto demais");return}
    const blob=new Blob(partes,{type:(rec.mimeType||tipo||"audio/mp4").split(";")[0]});
    midiaManda("AUDIO",blob,"",{seg:Math.round(seg)})};
  rec.start(500);gravBarra(true);tique();
  grav.tick=setInterval(()=>{if(!grav)return;const s=Math.floor((Date.now()-grav.ini)/1000),t=$("#gravTempo");if(t)t.textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0");if(s>=180)gravPara(false)},250)}
function gravPara(cancela){if(!grav)return;grav.cancela=!!cancela;try{grav.rec.stop()}catch(_){}}
// foto: diminui para no máximo 1600 px antes de mandar (fica leve e rápida)
function fotoReduz(file){return new Promise((ok,erro)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement("canvas");
  c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):erro(new Error("não deu para ler a foto")),"image/jpeg",.82)};img.onerror=()=>erro(new Error("não deu para abrir a foto"));img.src=u})}
async function fotoEscolhida(file){if(!file)return;let blob;try{blob=await fotoReduz(file)}catch(e){toast(e.message);return}
  const u=URL.createObjectURL(blob),o=document.createElement("div");o.className="vdmodal";
  o.innerHTML=`<div class="vdmbox"><div class="row sp" style="margin-bottom:8px"><b>Mandar foto para ${esc(S.crmChat?S.crmChat.nome:"o cliente")}</b><button type="button" class="ghost sm" data-fecha>Cancelar</button></div>
   <img src="${u}" alt="" style="width:100%;max-height:52dvh;object-fit:contain;border-radius:14px;background:#000">
   <input data-leg placeholder="Legenda (opcional)" style="width:100%;box-sizing:border-box;margin-top:10px" autocomplete="off">
   <button type="button" class="pri" data-manda style="width:100%;margin-top:10px">Enviar foto</button></div>`;
  document.body.appendChild(o);
  o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]")){o.remove();URL.revokeObjectURL(u)}};
  o.querySelector("[data-manda]").onclick=()=>{const leg=o.querySelector("[data-leg]").value.trim();o.remove();midiaManda("IMAGE",blob,leg,{prev:u})}}
// vídeo: sobe o original direto do iPhone para o Vercel Blob (é grande demais para passar pelo servidor);
// depois o servidor diminui para caber no WhatsApp (até ~14 MB) e manda na conversa
function videoEscolhido(file){if(!file)return;if(file.size>300*1024*1024){toast("Vídeo grande demais (máx. 300 MB)");return}
  const u=URL.createObjectURL(file),o=document.createElement("div");o.className="vdmodal";
  o.innerHTML=`<div class="vdmbox"><div class="row sp" style="margin-bottom:8px"><b>Mandar vídeo para ${esc(S.crmChat?S.crmChat.nome:"o cliente")}</b><button type="button" class="ghost sm" data-fecha>Cancelar</button></div>
   <video src="${u}" controls playsinline style="width:100%;max-height:52dvh;border-radius:14px;background:#000"></video>
   <div class="small muted" style="margin-top:6px">${(file.size/1048576).toFixed(1).replace(".",",")} MB · o app diminui para caber no WhatsApp</div>
   <input data-leg placeholder="Legenda (opcional)" style="width:100%;box-sizing:border-box;margin-top:10px" autocomplete="off">
   <button type="button" class="pri" data-manda style="width:100%;margin-top:10px">Enviar vídeo</button></div>`;
  document.body.appendChild(o);
  o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]")){o.remove();URL.revokeObjectURL(u)}};
  o.querySelector("[data-manda]").onclick=()=>{const leg=o.querySelector("[data-leg]").value.trim();o.remove();URL.revokeObjectURL(u);videoManda(file,leg)}}
let blobCli=null;
async function videoManda(file,legenda){const C=S.crmChat;if(!C)return;
  const e={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),conv:C.id,tipo:"VIDEO",leg:legenda||"",fase:"Preparando…"};S.envios.push(e);
  const cb=$("#chatBox");if(cb){cb.insertAdjacentHTML("beforeend",envioHTML(e));cb.scrollTop=cb.scrollHeight}
  const tira=ms=>setTimeout(()=>{S.envios=S.envios.filter(x=>x!==e);chatPinta()||render()},ms);
  // WhatsApp da DIANA: manda em pedaços de 4 MB para o nosso servidor (o Vercel Blob foi suspenso em 28/11/2026)
  if(String(C.id).startsWith("w:")){try{file=await videoLeve(file,t=>{e.fase=t;envioAtualiza(e)});const T=4*1024*1024,n=Math.ceil(file.size/T),up=Date.now().toString(36)+Math.random().toString(36).slice(2,10);
      if(!n)throw new Error("vídeo vazio");if(file.size>300*1024*1024)throw new Error("vídeo grande demais (máx. 300 MB)");
      for(let i=0;i<n;i++){let ok=false,err="";for(let t=0;t<3&&!ok;t++){try{const r=await fetch("/api/midia?op=parte&up="+up+"&i="+i,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream"},body:file.slice(i*T,(i+1)*T)});if(r.ok)ok=true;else{const j=await r.json().catch(()=>({}));err=(j.error&&j.error.message)||"HTTP "+r.status;if(r.status===413||r.status===400)break}}catch(x){err=x.message}}
        if(!ok)throw new Error(err||"falhou o envio");e.fase="Enviando "+Math.round((i+1)/n*100)+"%";envioAtualiza(e)}
      e.fase="Diminuindo e mandando para o WhatsApp…";envioAtualiza(e);
      const r=await fetch("/api/midia",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tipo:"VIDEO",conv:C.id,up,partes:n,mime:file.type||"",legenda:legenda||""})}),j=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      e.fase="Enviado ✓";envioAtualiza(e);tique();if(S.dc.chat)S.dc.chat.rolar=true;setTimeout(()=>dcChat(true),2500);tira(4000)}
    catch(err){e.erro=String(err.message||err);envioAtualiza(e);toast("Não foi: "+e.erro);tira(10000)}return}
  try{blobCli=blobCli||await import("https://esm.sh/@vercel/blob@2.8.2/client");
    const ext=(file.name.split(".").pop()||"mp4").toLowerCase().replace(/[^a-z0-9]/g,"")||"mp4";
    const up=await blobCli.upload("chat/original."+ext,file,{access:"public",handleUploadUrl:"/api/midia?op=blob",contentType:file.type||"video/mp4",multipart:file.size>15*1024*1024,
      onUploadProgress:p=>{e.fase="Enviando "+Math.round(p.percentage||0)+"%";envioAtualiza(e)}});
    e.fase="Diminuindo e mandando para o WhatsApp…";envioAtualiza(e);
    const r=await fetch("/api/midia",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tipo:"VIDEO",conv:C.id,url:up.url,legenda:legenda||""})}),j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
    e.fase="Enviado ✓";envioAtualiza(e);tique();if(S.dc.chat)S.dc.chat.rolar=true;setTimeout(()=>dcChat(true),2500);tira(4000)}
  catch(err){e.erro=String(err.message||err).replace(/^Vercel Blob: /,"");envioAtualiza(e);toast("Não foi: "+e.erro);tira(10000)}}
function tecladoAjusta(){if(!matchMedia("(max-width:760px)").matches){document.body.classList.remove("teclado");return}const vv=window.visualViewport||{height:innerHeight,offsetTop:0},a=document.activeElement;
  const k=Math.max(0,innerHeight-vv.height-vv.offsetTop),ativo=!!(a&&a.id==="chatMsg");
  document.body.classList.toggle("teclado",ativo);if(window.visualViewport){const rs=document.documentElement.style;rs.setProperty("--vvh",Math.round(vv.height)+"px");rs.setProperty("--vvt",Math.round(vv.offsetTop)+"px");if(ativo&&window.scrollY)scrollTo(0,0)}document.documentElement.style.setProperty("--tecl",(ativo?k:0)+"px");
  if(ativo){const cb=$("#chatBox");if(cb&&S.dc.chat&&S.dc.chat.noFim!==false)cb.scrollTop=cb.scrollHeight}}
if(window.visualViewport){visualViewport.addEventListener("resize",tecladoAjusta);visualViewport.addEventListener("scroll",tecladoAjusta)}
document.addEventListener("focusin",()=>setTimeout(tecladoAjusta,60));document.addEventListener("focusout",()=>setTimeout(tecladoAjusta,120));
function chatMidiaBind(){const box=$(".crmenvia");if(!box)return;const ta=$("#chatMsg"),fi=$("#chatFoto");
  const troca=()=>{box.classList.toggle("temtexto",!!(ta&&ta.value.trim()));/* celular: o campo cresce com o texto (até 120 px), como no WhatsApp */if(ta&&matchMedia("(max-width:760px)").matches){ta.style.removeProperty("height");const h=Math.min(120,Math.max(42,ta.scrollHeight+2));ta.style.setProperty("height",h+"px","important")}};if(ta){ta.addEventListener("input",troca);troca();
    /* 04/12: texto posto pelo código (sugestão da IA, template, Pix, calculadora) não dispara "input" — o campo ficava em 1 linha cortada. Intercepta o value deste campo. */
    const D=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value");if(D&&!ta._cresce){ta._cresce=1;Object.defineProperty(ta,"value",{configurable:true,get(){return D.get.call(this)},set(v){D.set.call(this,v);requestAnimationFrame(troca)}})}}
  const mic=$("#chatMic");if(mic)mic.onclick=()=>grav?gravPara(false):gravInicia();
  const lx=$("#gravCancela");if(lx)lx.onclick=()=>gravPara(true);
  const cam=$("#chatCam");if(cam&&fi){cam.onclick=()=>fi.click();fi.onchange=()=>{const f=fi.files&&fi.files[0];fi.value="";if(f&&arqTipo(f)==="video")videoEscolhido(f);else fotoEscolhida(f)}}
  if(grav)box.classList.add("gravando")}
// atalhos do celular (igual ao WhatsApp: só os ícones, um toque cada). Mesmos botões do computador, sem o texto.
function c3Mini(C){return c3Barra(C).replace(/<span[^>]*>[^<]*<\/span>/,"").replace('<div class="c3barra">','<div class="c3barra"><button type="button" class="ghost sm" data-crm="chatficha">👤 Ficha do Lead</button><button type="button" class="ghost sm" data-tagabre>🏷️ Tags</button><button type="button" class="ghost sm" data-precos>📦 Estoque</button>')}
function crmChatView(){fichaPrefetch(S.crmChat);const C=S.crmChat,M=S.dc.chat&&S.dc.chat.id===C.id?S.dc.chat.msgs:null;if(M===null&&!(S.dc.chat&&S.dc.chat._busca)){if(S.dc.chat)S.dc.chat._busca=true;dcChat()}
  return`<div class="chattopo wa"><button class="ghost sm" data-crm="chatvoltar">‹</button>${chatFavConvBotao(C)}<button type="button" class="chatquem" style="border:0!important;background:none!important;box-shadow:none!important" data-crm="chatficha">${avatar(C.nome||"?",C.foto,"sm")}<span class="chatnome"><b>${esc(C.nome||"Cliente")}</b><small>${String(C.id).startsWith("g:")?"grupo · mensagens desde 18/11":String(C.id).startsWith("w:")?"toque para ver o contato":"toque para ver o contato"}</small></span></button>${String(C.id).startsWith("w:")?`<span class="wacoes"><button type="button" class="ghost sm wacao" data-crm="chatlida" title="Marcar como lida para a equipe toda"><span class="wai">👁</span><span class="wat">Marcar como lida</span></button><button type="button" class="ghost sm wacao" data-crm="chatfinaliza" title="Finalizar: sai da fila e volta quando chegar mensagem nova"><span class="wai">✓</span><span class="wat">Finalizar</span></button></span>`:""}<button type="button" class="ghost sm wmenu" data-crm="chatficha" aria-label="Contato">⋮</button></div>
  ${S._c3?c3Etapas(C):(window.innerWidth<=760?c3Etapas(C):"")}<div class="crmchat full wa" id="chatBox">${M===null?loadingCard("Abrindo a conversa…"):M.length?msgsHTML(M):'<div class="small muted">Sem mensagens.</div>'}${(S.envios||[]).filter(e=>e.conv===C.id).map(envioHTML).join("")}</div>
  ${S._c3?c3Barra(C):(window.innerWidth<=760?c3Mini(C)+wLadoHTML(C):iaSugHTML(C))}<div class="crmenvia${String(C.id).startsWith("g:")?" sogrupo":""}"><button type="button" class="chatico wmais" data-wmais aria-label="Mais atalhos">+</button><button type="button" class="chatico" id="chatCam" aria-label="Mandar foto">${ICO_CAM}</button><input type="file" id="chatFoto" accept="image/*,video/*" hidden><textarea id="chatMsg" placeholder="Mensagem" rows="1"></textarea><div class="gravbar"><button type="button" class="chatico" id="gravCancela" aria-label="Apagar áudio">${ICO_LIXO}</button><span class="gravdot"></span><b id="gravTempo" class="mono">0:00</b><span class="small muted">gravando…</span></div><button class="pri" data-crm="chatenviar" aria-label="Enviar">➤</button><button type="button" class="pri chatmic" id="chatMic" aria-label="Gravar áudio">${ICO_MIC}</button></div>`}
// Conversas como no WhatsApp: as mais recentes primeiro (todas, ou só quem espera resposta) e busca por nome/telefone
S.crmConvF="todas";S.crmConvQ="";S.crmFonte="diana"; // 26/11: tudo pelo WhatsApp próprio (WAHA). Antes: "ambos" (DataCrazy + WAHA)
const convChave=()=>S.crmFonte+"|"+(S.crmConvF==="esperando"?"waiting":S.crmConvF==="pos"?"pos":S.crmConvF==="novo"?"novo":"all")+"|"+S.crmConvQ.trim()+posDataQ()+tagQ();
// PÓS-COMPRA POR DATA DE COMPRA (Paulo 20/12): atalhos + De/Até. S.posDt={de,ate,k}
const posDataQ=()=>{const d=S.posDt;return S.crmConvF==="pos"&&d&&(d.de||d.ate)?"&de="+(d.de||"")+"&ate="+(d.ate||""):""};
const posIso=x=>x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");
function posAtalho(k){const h=new Date(),y=h.getFullYear(),m=h.getMonth(),D=(a,b,c)=>posIso(new Date(a,b,c));
 const R={tudo:["",""],hoje:[posIso(h),posIso(h)],mes:[D(y,m,1),posIso(h)],passado:[D(y,m-1,1),D(y,m,0)],m3:[D(y,m-3,h.getDate()),posIso(h)],m6:[D(y,m-6,h.getDate()),posIso(h)],ano:[D(y,m-13,h.getDate()),D(y,m-11,h.getDate())]}[k]||["",""];
 S.posDt={de:R[0],ate:R[1],k};posAplica()}
// troca o período: mostra "Buscando…" já com o filtro novo e busca de novo (a lista na tela não se redesenha sozinha)
function posAplica(){S.dc.conv=null;const el=$("#convLista");if(el)el.innerHTML=posDataHTML()+`<div class="empty">Buscando as compras do período…</div>`;dcConv(true);if(!el)render()}
function posDataHTML(){if(S.crmConvF!=="pos")return"";const d=S.posDt||{k:"tudo"},A=[["tudo","Todas"],["hoje","Hoje"],["mes","Este mês"],["passado","Mês passado"],["m3","3 meses"],["m6","6 meses"],["ano","🎂 1 ano"]];
 return`<div class="posdt" style="padding:6px 8px 8px;border-bottom:1px solid #26262C"><div class="small muted" style="margin-bottom:4px">📅 Data da compra</div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">${A.map(([k,n])=>`<button type="button" class="ghost sm" data-posdt="${k}" style="padding:3px 8px;font-size:.72rem${d.k===k?";background:#E5B94F !important;color:#111 !important;border-color:#E5B94F !important;font-weight:700":""}">${n}</button>`).join("")}</div><div style="display:flex;gap:6px;align-items:center;font-size:.72rem"><span class="muted">De</span><input type="date" data-posde value="${esc(d.de||"")}" style="flex:1;min-width:0;padding:3px 4px;font-size:.72rem"><span class="muted">até</span><input type="date" data-posate value="${esc(d.ate||"")}" style="flex:1;min-width:0;padding:3px 4px;font-size:.72rem"></div></div>`}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-posdt]");if(b){e.preventDefault();posAtalho(b.dataset.posdt)}});
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.matches||!t.matches("[data-posde],[data-posate]"))return;const d=Object.assign({de:"",ate:""},S.posDt||{});d[t.matches("[data-posde]")?"de":"ate"]=t.value||"";d.k=d.de||d.ate?"livre":"tudo";S.posDt=d;posAplica()});
const convOp=()=>S.crmFonte==="diana"?"op=wconvs":"op=convs"; // "ambos": a 1ª página junta os dois; "ver mais" continua pelo número da loja
async function dcOrigens(){if(S.dc._org||(S.dc.orgAt&&Date.now()-S.dc.orgAt<120000))return;S.dc._org=true;try{S.dc.origens=await dcDireto("op=origens");S.dc.orgAt=Date.now();const el=$("#convLista");if(el&&S.dc.conv){morfaHTML(el,convListaHTML());ligaConvItens(el)}}catch(_){}S.dc._org=false}
const convOrigem=c=>{const o=(S.dc.origens||{})[String(c.contactId||"").replace(/\D/g,"").slice(-8)];return o&&String(c.contactId||"").replace(/\D/g,"").length>=8?o:null};
async function dcConv(fresh){dcOrigens();if(S.dc._conv)return;S.dc._conv=true;const st=S.crmConvF==="esperando"?"waiting":S.crmConvF==="pos"?"pos":S.crmConvF==="novo"?"novo":"all",q=S.crmConvQ.trim(),chave=convChave();
  try{const [r,g,wR]=await Promise.all([dcDireto(convOp()+"&take=50&status="+st+(q?"&q="+encodeURIComponent(q):"")+posDataQ()+tagQ()),st==="all"&&!S.tagF?dcDireto("op=grupos"+(q?"&q="+encodeURIComponent(q):"")).catch(()=>({data:[]})):Promise.resolve({data:[]}),S.crmFonte==="ambos"?dcDireto("op=wconvs&take=50&status="+st+(q?"&q="+encodeURIComponent(q):"")+posDataQ()).catch(()=>({data:[]})):Promise.resolve({data:[]})]);if(chave===convChave()){const ant=S.dc.conv&&S.dc.conv.chave===chave&&!fresh?S.dc.conv:null,dc0=r.data||[],extra=ant?ant.lista.filter(c=>!c.grupo&&!dc0.some(x=>x.id===c.id)&&ant.skip>50):[];S.dc.conv={chave,lista:convOrdena(dc0.concat(extra,g.data||[],(wR||{}).data||[])),total:r.count||0,skip:ant&&ant.skip>50?ant.skip:50,fim:dc0.length<50}}S.dc.convAt=Date.now()}catch(e){dcErro(e)}
  S.dc._conv=false;if(chave!==convChave()){dcConv(true);return}convAtualizaLista()||render()}
// só quem espera resposta (tela Equipe)
async function dcEspera(){if(S.dc._esp)return;S.dc._esp=true;try{const r=await dcDireto((S.crmFonte==="diana"?"op=wconvs":"op=convs")+"&take=60&status=waiting");S.dc.esp=r.data||[]}catch(e){dcErro(e)}S.dc._esp=false;render()}
function convItem(c){if(c.diana&&!c.grupo&&!c.foto){const F=S.dc.fotos||(S.dc.fotos={});if(F[c.id]===undefined)convFotoPede(c.id);else if(F[c.id])c.foto=F[c.id]}const min=Math.round((Date.now()-Date.parse(c.lastMessageDate))/60000),t=min<60?min+" min":min<1440?Math.round(min/60)+" h":Math.round(min/1440)+" d";
  const nome=(c.grupo?"👥 ":"")+(c.contactName||c.name||fone(c.contactId)),quem=c.grupo?"Grupo do WhatsApp":(c.attendants||[]).map(a=>a.name).filter(Boolean).join(", "),nl=c.grupo||!c.lastFromClient||(typeof convVisto==="function"&&convVisto(c))?0:Math.max(+((S.dc.naoLidas||{})[c.id]||0),+(c.naoLidas||0),Date.now()-Date.parse(c.lastMessageDate||0)<7*864e5?1:0); /* cliente falou por último e você ainda não abriu aqui = bolinha verde (mesmo se o DataCrazy já marcou como lida) */
  return`<button class="convitem" data-chat="${esc(c.id)}" data-lead="${esc(c.leadId||"")}" data-tel="${esc(c.contactId||"")}" data-nome="${esc(nome)}" data-quem="${esc(quem)}" data-foto="${esc(c.foto||"")}">${avatar(nome,c.foto,"sm")}
   <span class="convtx"><span class="convl1"><b>${esc(nome)}</b><small class="${nl?"c-good":"muted"}">${horaCurta(c.lastMessageDate)}</small></span>
   <span class="convl2"><span class="crmprev">${c.lastFromClient?"":"✓ "}${esc(String(c.lastMessageBody||"🎤 áudio / anexo").slice(0,90))}</span>${nl?`<span class="wabadge">${nl}</span>`:""}</span>
   ${(()=>{const o=c.grupo?null:convOrigem(c);return o?`<span class="convorg${o.g?" g":""}" title="${esc(o.n)}${o.d?" · desde "+esc(o.d):""}">📣 ${esc(o.n.replace(" (o Meta não informou qual)","").slice(0,48))}</span>`:""})()}${c3Chip(c)}${tagLista(c)}<small class="muted">${esc(quem||"sem vendedor")}${nl?` · <span class="${min>15?"c-bad":""}">esperando há ${t}</span>`:""}${convPronta(c)?' · <span style="color:#A78BFA;font-weight:700">✨ resposta pronta</span>':""}</small></span></button>`}
// 27/12 (Paulo): a IA já leu a última mensagem do cliente e deixou a resposta escrita
function convPronta(c){return !!(c&&c.lastFromClient&&!c.grupo&&c.prontaEm&&Date.parse(c.prontaEm)>=Date.parse(c.lastMessageDate)-2000)}
// a mensagem chega antes da resposta: enquanto houver cliente recente sem o ✨, a lista é relida a cada 30 s
siVivo(()=>{if(document.hidden||S.dc&&S.dc._conv||!document.getElementById("convLista"))return;const L=S.dc&&S.dc.conv&&S.dc.conv.lista||[];if(L.some(c=>c.lastFromClient&&!c.grupo&&/^w:/.test(c.id)&&!convPronta(c)&&Date.now()-Date.parse(c.lastMessageDate)<6e5))dcConv(true)},30000);
// FOTO DE PERFIL do WhatsApp (14/12): pede em lote ao servidor (guardadas 2 dias) e redesenha a lista
const _fotoFila=new Set();let _fotoT=0;
function convFotoPede(id){if(S.dc.fotos[id]!==undefined)return;_fotoFila.add(id);clearTimeout(_fotoT);_fotoT=setTimeout(async()=>{const ids=[..._fotoFila].slice(0,40);_fotoFila.clear();ids.forEach(i=>S.dc.fotos[i]="");try{const r=await dcDireto("op=wfotos&chats="+encodeURIComponent(ids.join(",")));Object.assign(S.dc.fotos,r.fotos||{});if(Object.keys(r.fotos||{}).length)convAtualizaLista()||render()}catch(_){}},300)}
const convOrdena=L=>L.slice().sort((a,b)=>Date.parse(b.lastMessageDate||0)-Date.parse(a.lastMessageDate||0));
async function dcConvMais(btn){const C=S.dc.conv;if(!C||C.fim||S.dc._mais)return;S.dc._mais=true;if(btn){btn.disabled=true;btn.textContent="Buscando…"}const st=S.crmConvF==="esperando"?"waiting":S.crmConvF==="pos"?"pos":S.crmConvF==="novo"?"novo":"all",q=S.crmConvQ.trim();
  try{const r=await dcDireto(convOp()+"&take=50&skip="+C.skip+"&status="+st+(q?"&q="+encodeURIComponent(q):"")+posDataQ()+tagQ());const L=(r.data||[]).filter(c=>!C.lista.some(x=>x.id===c.id));C.lista=convOrdena(C.lista.concat(L));C.skip+=50;C.fim=(r.data||[]).length<50}catch(e){dcErro(e)}S.dc._mais=false;const el=$("#convLista");if(el){morfaHTML(el,convListaHTML());ligaConvItens(el)}else render()}
const convNaoLida=c=>!c.grupo&&!!c.lastFromClient&&!(typeof convVisto==="function"&&convVisto(c))&&Date.now()-Date.parse(c.lastMessageDate||0)<7*864e5;
function convListaHTML(){const C=S.dc.conv;const q=S.crmConvQ.trim();const LL=S.crmConvF==="nl"?C.lista.filter(convNaoLida):C.lista;
  return posDataHTML()+(LL.length||(S.crmConvF==="nl"&&!C.fim)?LL.map(convItem).join("")+(C.fim?`<div class="small muted" style="text-align:center;padding:10px">Essas são todas as conversas.</div>`:`<div class="convmais" data-convmais aria-hidden="true"><span class="spin"></span></div>`):`<div class="empty">${q?"Ninguém encontrado com “"+esc(q)+"”.":S.crmConvF==="esperando"?"Ninguém esperando resposta agora. 👏":S.crmConvF==="pos"?(posDataQ()?"Ninguém comprou nesse período.":"Ainda não tem conversa de pós-compra."):S.crmConvF==="novo"?"Ninguém esperando o primeiro atendimento. 👏":"Nenhuma conversa."}</div>`)}
// troca só a lista (a busca continua com o teclado aberto)
// troca só a lista, no mesmo lugar: a rolagem (da lista e da coluna) e a conversa marcada ficam onde estavam
function convListaRepinta(el){const rol=[el,el.closest(".c3l"),el.parentElement].filter(Boolean).map(x=>[x,x.scrollTop]);morfaHTML(el,convListaHTML());ligaConvItens(el);rol.forEach(([x,y])=>{if(x.scrollTop!==y)x.scrollTop=y});return true}
function convAtualizaLista(){const el=$("#convLista");if(!el||!S.dc.conv)return false;if(!S.crmChat&&!c3Ativo()&&document.activeElement!==$("#convBusca"))return false;return convListaRepinta(el)}
// 04/12/2026: sem botão "Carregar mais" — a lista busca sozinha as conversas anteriores quando o vendedor chega perto do fim
let convMaisObs=null;
function convMaisVigia(b){if(!b||b._vigia)return;b._vigia=1;if(!("IntersectionObserver" in window)){b.onclick=()=>dcConvMais(b);return}if(!convMaisObs)convMaisObs=new IntersectionObserver(E=>E.forEach(x=>{if(x.isIntersecting&&x.target.isConnected)dcConvMais(null)}),{rootMargin:"900px 0px"});convMaisObs.observe(b)}
// a lista é desenhada por vários caminhos; a cada segundo liga o "buscar mais" no fim da lista que estiver na tela
setInterval(()=>{const b=document.querySelector("[data-convmais]");if(b)convMaisVigia(b)},1000);
function ligaConvItens(root){root.querySelectorAll("[data-convmais]").forEach(convMaisVigia);root.querySelectorAll(".convitem[data-chat]").forEach(b=>b.onclick=()=>{abreChat({id:b.dataset.chat,lead:b.dataset.lead||null,tel:b.dataset.tel||"",nome:b.dataset.nome,quem:b.dataset.quem,foto:b.dataset.foto||""})})}
function crmConversas(){const C=S.dc.conv,chave=convChave();if(!C||C.chave!==chave)dcConv();
  const esp=C&&C.chave===chave?C.lista.filter(c=>c.waiting).length:null;
  return`<div class="wtit"><h1>${S.crmConvF==="pos"?"Pós-compra":S.crmConvF==="novo"?"Não iniciado":"Conversas"}</h1><div class="wtools">${exemplosBotao()}${mpEhCrm()?'<button type="button" class="wajbt" data-crmajustes aria-label="Ajustes">⚙</button>':""}</div></div><div class="convbusca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="convBusca" type="search" placeholder="Buscar nome ou telefone" value="${esc(S.crmConvQ)}" autocomplete="off" enterkeyhint="search"></div>
  
  ${lseg("convf",[["todas","🟢 Ao vivo"],["esperando","Aguardando"+(S.crmConvF==="esperando"&&C&&C.chave===chave?" ("+C.lista.length+")":esp?" ("+esp+"+)":"")]].concat(S.crmConvF==="novo"?[["novo","🆕 Não iniciado"]]:[]),S.crmConvF,"data-convf")}
  <div class="wchips">${[["todas","Todas"],["nl","Não lidas"+(C&&C.chave===chave&&C.lista.filter(convNaoLida).length?" "+C.lista.filter(convNaoLida).length:"")],["esperando","Aguardando"],["pos","Pós-compra"]].map(([k,n])=>`<button type="button" data-convf="${k}" aria-pressed="${k===S.crmConvF}">${n}</button>`).join("")}</div>
  <div class="row sp" style="margin:4px 2px 6px"><span class="small muted">${C&&C.chave===chave?"Atualizado "+ago(S.dc.convAt):"Buscando…"}</span><button class="ghost sm" data-crm="convatualiza">Atualizar</button></div>
  ${tagFiltro()}<div class="crmlista" id="convLista">${C&&C.chave===chave?convListaHTML():loadingCard("Buscando as conversas…")}</div>`}
function crmEquipe(){if(!S.dc.pipes){dcPipes();return loadingCard("Abrindo os funis…")}if(!S.dc.esp)dcEspera();
  const meus=[["Luiz GDS","Luiz GDS"],["Lia","Lia"],["PAULO","Paulo Cesar"]];
  return meus.map(([pn,an])=>{const p=S.dc.pipes.find(x=>x.name===pn);if(!p)return"";dcCounts(p);const C=S.dc.counts[p.id]||{};
    const esp=(S.dc.esp||[]).filter(c=>(c.attendants||[]).some(a=>a.name===an));const tot=p.stages.reduce((s,x)=>s+(+C[x.id]||0),0);
    return`<div class="card"><div class="row sp"><h3>${esc(an==="Paulo Cesar"?"Paulo":an==="Lia"?"Lívia":"Luiz")} <small>funil ${esc(pn)}</small></h3><span class="chip ${esp.length?"c-bad":"c-good"}">${esp.length} esperando</span></div>
     ${p.stages.map(s=>`<button class="crmeqlin" data-crmpipe="${p.id}" data-crmstagego="${s.id}"><span><span class="dot" style="background:${esc(s.color||"#888")}"></span>${esc(s.name)}</span><b>${C[s.id]??"…"}</b></button>`).join("")}
     <div class="small muted" style="margin-top:6px">${tot} clientes no funil${esp.length?" · mais antigo esperando: "+esc(esp[esp.length-1].contactName||"")+"":""}</div></div>`}).join("")}
function crmFicha(){const id=S.crmLead,F=S.dc.lead[id]||{};const l=F.lead;if(!S.dc.pipes)dcPipes();if(!(S.dc.atend||[]).length)dcAtend();
  const topo=`<div class="row sp" style="margin-bottom:6px"><button class="ghost sm" data-crm="voltar">‹ Voltar</button><button class="ghost sm" data-crm="fichaatualiza">Atualizar</button></div>`;
  if(!l)return topo+(F.carregando?loadingCard("Abrindo a ficha…"):srcErr(S.dc.erro||"Não consegui abrir este cliente."));
  const tel=String(l.phone||"").replace(/\D/g,"");const nomeUp=String(l.name||"").toUpperCase().trim();
  const compras=nomeUp.length>4?(S.vendas||[]).filter(r=>r.st==="concluido"&&!r.brinde&&String(r.cliente||"").toUpperCase().trim()===nomeUp):[];
  const porVenda={};compras.forEach(r=>{const v=porVenda[r.vid]||(porVenda[r.vid]={dia:r.dia,itens:[],total:0});v.itens.push(r.nome+(r.gb?" "+r.gb:""));v.total+=r.total});
  const pipeDe=b=>(S.dc.pipes||[]).find(p=>p.id===(b.pipelineId||pipeDoStage(b.stageId)));
  const foto=(S.fichaFoto&&S.fichaFoto.lead===id&&S.fichaFoto.url)||l.image||"";
  return topo+`<div class="card crmtopo">${foto?`<button type="button" class="fichafoto" data-fotozoom="${esc(foto)}">${avatar(l.name,foto,"grande")}</button>`:`<div class="crmavatar">${esc((l.name||"?").trim().charAt(0).toUpperCase())}</div>`}<div style="flex:1;min-width:0"><h2 style="font-size:1.3rem!important;margin:0">${esc(l.name||"Sem nome")}</h2>
   <div class="small muted">${esc(fone(l.phone))}${l.attendant?" · "+esc(l.attendant.name):""}</div>${F.origem?`<div class="small qorig" style="margin-top:4px">📣 Veio de: <b>${esc(F.origem.nome)}</b>${F.origem.dia?" · "+fdate(F.origem.dia):""}</div>`:""}</div></div>
  <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn pri sm" href="https://wa.me/${tel}" target="_blank" rel="noopener">WhatsApp</a><a class="btn sm" href="tel:+${tel}">Ligar</a>
   <label class="f" style="flex-direction:row;align-items:center;gap:6px;margin:0">Vendedor <select data-crmlatt="${esc(l.id)}">${(S.dc.atend||[]).map(a=>`<option value="${a.userId}" ${l.attendant&&l.attendant.userId===a.userId?"selected":""}>${esc(a.name)}</option>`).join("")}${l.attendant?"":'<option selected value="">—</option>'}</select></label></div>
  <div class="card"><h3>Negócios</h3>${(F.biz||[]).length?F.biz.map(b=>{const p=pipeDe(b),ab=b.status==="in_process";return`<div class="item">
    <div class="row sp"><b>${dcNomeEtapa(b)}</b><span class="chip ${ab?"c-mut":b.status==="won"?"c-good":"c-bad"}">${ab?"em andamento":b.status==="won"?"ganho":"perdido"}</span></div>
    ${ab&&p?`<div class="grid g2" style="margin-top:6px"><label class="f">Etapa<select data-crmmove="${b.id}">${p.stages.map(s=>`<option value="${s.id}" ${s.id===b.stageId?"selected":""}>${esc(s.name)}</option>`).join("")}</select></label>
     <label class="f">Valor (R$)<span class="row" style="gap:6px"><input id="crmTot${b.id}" type="number" inputmode="decimal" value="${+b.total||""}" style="flex:1;min-width:0"><button class="sm" data-crmtotal="${b.id}">OK</button></span></label></div>
     <label class="f">Vendedor do negócio<select data-crmbatt="${b.id}">${(S.dc.atend||[]).map(a=>`<option value="${a.userId}" ${b.attendantName===a.name?"selected":""}>${esc(a.name)}</option>`).join("")}</select></label>
     ${S.crmPerder===b.id?`<div class="item" style="margin-top:6px"><label class="f">Motivo da perda<select id="crmMotivo">${(S.dc.perdas||[]).map(m=>`<option value="${m.id}" data-just="${m.requiredJustification?1:0}">${esc(m.name)}</option>`).join("")}</select></label><label class="f">Explicação (se pedir)<input id="crmJust" placeholder="Ex: achou mais barato"></label><div class="row"><button class="sm" data-crm="cancelaperda">Cancelar</button><button class="pri sm" data-crmlostok="${b.id}">Confirmar perdido</button></div></div>`
      :`<div class="row" style="margin-top:6px"><button class="pri sm" data-crmwon="${b.id}">✓ Ganhou</button><button class="sm" data-crmlost="${b.id}">✕ Perdeu</button></div>`}`:""}
    </div>`}).join(""):'<div class="small muted">Nenhum negócio. Use o funil para criar.</div>'}
   ${S.dc.pipes?`<div class="row" style="margin-top:8px;gap:6px"><select id="crmNovoNeg" style="flex:1;min-width:0">${S.dc.pipes.map(p=>p.stages.slice(0,1).map(s=>`<option value="${s.id}">${esc(p.name)} → ${esc(s.name)}</option>`).join("")).join("")}</select><button class="sm" data-crm="novonegocio">+ Negócio</button></div>`:""}</div>
  <div class="card"><div class="row sp"><h3>Notas</h3><button class="pri sm" data-crm="salvanotas">Salvar</button></div><textarea id="crmNotas" style="min-height:120px">${esc(l.notes||"")}</textarea></div>
  <div class="card"><h3>Conversa no WhatsApp ${F.conv?`<small>${esc((F.conv.attendants||[]).map(a=>a.name).filter(Boolean).join(", "))}</small>`:""}</h3>
   <div class="crmchat">${(F.msgs||[]).length?F.msgs.map(m=>`<div class="msg ${m.received?"rec":"env"}">${esc(m.body||"").replace(/\n/g,"<br>")}${(m.attachments||[]).map(a=>a.type==="AUDIO"?`<audio controls preload="metadata" src="${esc(a.url)}"></audio>`:a.type==="IMAGE"?`<img src="${esc(a.url)}" alt="" loading="lazy">`:`<a href="${esc(a.url)}" target="_blank" rel="noopener">📎 anexo</a>`).join("")}<span class="hora">${new Date(m.createdAt).toLocaleString("pt-BR",{timeZone:TZ,day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span></div>`).join(""):'<div class="small muted">'+(F.conv?"Sem mensagens.":"Ainda não tem conversa com este cliente.")+"</div>"}</div>
   <div class="crmenvia"><textarea id="crmMsg" placeholder="Escrever para o cliente…" rows="2"></textarea><button class="pri" data-crm="enviar">Enviar</button></div>
   <div class="small muted">A mensagem sai pelo WhatsApp da loja.</div></div>
  ${Object.keys(porVenda).length?`<div class="card"><h3>Compras na loja</h3>${Object.values(porVenda).sort((a,b)=>a.dia<b.dia?1:-1).slice(0,6).map(v=>`<div class="item"><div class="row sp"><b>${fdate(v.dia)}</b><span class="mono">${brl(v.total)}</span></div><span class="small">${esc(v.itens.join(" + "))}</span></div>`).join("")}</div>`:""}`}
// Abas de vidro com a bolha que desliza até a escolhida (efeito gota, igual à barra de baixo)
S.lsegPos={};
function lseg(key,itens,atual,attr){return`<div class="lseg" data-lseg="${key}" style="--n:${itens.length}"><span class="lsegb" aria-hidden="true"></span>${itens.map(([k,n])=>`<button type="button" ${attr}="${k}" aria-pressed="${k===atual}">${n}</button>`).join("")}</div>`}
// a gota: sai esticando na direção do movimento, afina no meio do caminho e chega com um quique
function gotaAnda(el,de,para,y){if(!el.animate||matchMedia("(prefers-reduced-motion: reduce)").matches)return;const d=Math.abs(para-de),dir=Math.sign(para-de),s=Math.min(.6,d/240),Y=y||"0px";
  el.classList.add("andando");
  const a=el.animate([{transform:`translate(${de}px,${Y}) scale(1,1)`},
    {transform:`translate(${de+dir*7}px,${Y}) scale(${1+s*.5},${1-s*.24})`,offset:.15},
    {transform:`translate(${(de+para)/2}px,${Y}) scale(${1+s*1.05},${1-s*.4})`,offset:.47},
    {transform:`translate(${para+dir*10}px,${Y}) scale(.86,1.14)`,offset:.74},
    {transform:`translate(${para-dir*4}px,${Y}) scale(1.06,.94)`,offset:.88},
    {transform:`translate(${para+dir*1}px,${Y}) scale(.99,1.01)`,offset:.95},
    {transform:`translate(${para}px,${Y}) scale(1,1)`}],{duration:Math.min(760,480+d*.7),easing:"cubic-bezier(.35,0,.2,1)"});
  a.onfinish=a.oncancel=()=>el.classList.remove("andando")}
function lsegLiga(){document.querySelectorAll("#main .lseg").forEach(g=>{const b=g.querySelector('button[aria-pressed="true"]'),bo=g.querySelector(".lsegb");if(!b||!bo)return;
  const x=b.offsetLeft,w=b.offsetWidth,k=g.dataset.lseg,ant=S.lsegPos[k];bo.style.width=w+"px";bo.style.transform=`translate(${x}px,0px)`;
  if(ant&&Math.abs(ant.x-x)>1)gotaAnda(bo,ant.x,x);S.lsegPos[k]={x,w}})}
// botões "+5 clientes" (automação do CRM: já vem com quem o atendente vendeu primeiro)
const mais5=(quem,txt,forte)=>`<button class="${forte?"pri ":""}sm mais5" data-ca="reativar:${quem}" ${S.caRodando?"disabled":""}>${txt||"+5 clientes"}</button>`;
// foto de perfil do WhatsApp (quando o cliente tem); sem foto, ou se não carregar, fica a inicial
const avatar=(nome,foto,cls)=>`<span class="crmavatar ${cls||""}">${esc(String(nome||"?").trim().charAt(0).toUpperCase())}${foto?`<img src="${esc(foto)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:""}</span>`;
function fotoZoom(url){if(!url)return;const o=document.createElement("div");o.className="vdmodal fotozoom";o.innerHTML=`<img src="${esc(url)}" alt="">`;o.onclick=()=>o.remove();document.body.appendChild(o)}
// Tempo real (como o WhatsApp): a cada 5 s pergunta ao servidor só "o que mudou" (1 leitura leve, guardada 4 s);
// se a conversa aberta ou a lista mudou, busca de novo só ela.
S.pulso={};
async function crmPulso(){if(!S.mcp||S.tab!=="crm"||document.visibilityState!=="visible"||S._pulso)return;S._pulso=true;
  try{const r=await fetch("/api/dc?op=pulso",{credentials:"same-origin"});if(!r.ok)return;const j=await r.json(),novo={};(j.l||[]).forEach(x=>novo[x.id]=x.u);
    const ant=S.pulso;S.pulso=novo;if(!Object.keys(ant).length)return;
    const mudou=Object.keys(novo).filter(id=>ant[id]!==novo[id]);if(!mudou.length)return;
    // tela de 3 colunas: com a conversa aberta, a lista da esquerda também atualiza (no máximo a cada 10 s; troca só a lista)
    // AO VIVO: aplica na lista as conversas que mudaram (vêm prontas no pulso); só busca a lista de novo para as do WhatsApp próprio (w:)
    const CV=S.dc.conv,semFiltro=CV&&CV.chave===convChave()&&!["esperando","pos"].includes(S.crmConvF)&&!S.crmConvQ.trim();let aplicou=false;
    if(semFiltro){const P=(j.l||[]).filter(x=>x.d&&mudou.includes(x.id));for(const x of P){const i=CV.lista.findIndex(c=>c.id===x.id),ant=i>=0?CV.lista[i]:null,nv=Object.assign({},ant||{},x.d);if(i>=0)CV.lista[i]=nv;else CV.lista.unshift(nv);aplicou=true}
      if(aplicou){CV.lista=convOrdena(CV.lista);if(S.crmSub==="conversas"){const el=$("#convLista");if(el)convListaRepinta(el);else render()}}}
    const soW=mudou.filter(id=>!(j.l||[]).some(x=>x.id===id&&x.d));
    if(S.crmChat&&c3Ativo()&&S.crmSub==="conversas"&&(soW.some(id=>id!==S.crmChat.id)||!semFiltro&&mudou.some(id=>id!==S.crmChat.id))&&Date.now()-(S._listaViva||0)>10000){S._listaViva=Date.now();dcConv(true)}
    if(S.crmChat&&mudou.includes(S.crmChat.id))dcChat(true);
    else if(!S.crmChat&&!S.crmLead&&S.crmSub==="conversas"&&(!aplicou||soW.length))dcConv(true);
    else if(!S.crmChat&&!S.crmLead&&S.crmSub==="hoje")dcHoje()}
  catch(_){}finally{S._pulso=false}}
// 12/12 (Lia): voltou para o app (celular desbloqueado / trocou de app) → solta as travas e atualiza a lista na hora
document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible"||!S.mcp||S.tab!=="crm")return;S._pulso=false;if(S.dc)S.dc._conv=false;crmPulso();if(!S.crmChat&&!S.crmLead&&S.crmSub==="conversas")dcConv(true);else if(S.crmChat)dcChat(true)});
siVivo(crmPulso,5000); // era 3 s; 5 s economiza processamento (Vercel pausou em 02/12 por limite)
/* ---- CRM · Hoje: conversas do dia por atendente (calculado no servidor: api/conversas) ---- */
async function dcHoje(fresh){if(S.dc._hoje)return;S.dc._hoje=true;
  try{const r=await fetch("/api/conversas"+(fresh?"?fresh=1":""),{credentials:"same-origin"});const j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
    S.dc.hoje=j;S.dc.hojeErr=null;S.dc.naoLidas=Object.fromEntries(j.conversas.map(c=>[c.id,c.naoLidas]))}
  catch(e){S.dc.hojeErr=e.message||String(e)}
  S.dc._hoje=false;crmBadge();render()}
// bolinha verde no ícone do CRM (quantas conversas esperando resposta), como no WhatsApp
function crmBadge(){const a=document.querySelector('#tabbar [data-k="crm"]');if(!a)return;const n=S.dc&&S.dc.hoje?S.dc.hoje.tot.esperando:0;
  let b=a.querySelector(".tabbadge");if(!n){if(b)b.remove();return}if(!b){b=document.createElement("b");b.className="tabbadge";a.appendChild(b)}b.textContent=n>99?"99+":n}
const tempoTxt=min=>min<60?min+" min":min<1440?Math.round(min/60)+" h":Math.round(min/1440)+" d";
function convLinha(c){const quem=c.atend.map(k=>({paulo:"Paulo",lia:"Lívia",luiz:"Luiz",sem:"sem atendente"})[k]).join(", ");
  return`<button class="convitem" data-chat="${esc(c.id)}" data-lead="${esc(c.leadId||"")}" data-tel="${esc(c.tel||"")}" data-nome="${esc(c.nome)}" data-quem="${esc(quem)}" data-foto="${esc(c.foto||"")}">${avatar(c.nome,c.foto,"sm")}
   <span class="convtx"><span class="convl1"><b>${esc(c.nome)}</b><small class="${c.naoLidas?"c-good":"muted"}">${horaCurta(c.ultimaEm)}</small></span>
   <span class="convl2"><span class="crmprev">${c.ultimaDe==="loja"?"✓ ":""}${esc(c.ultima||"")}</span>${c.naoLidas&&!(typeof convVisto==="function"&&convVisto(c))?`<span class="wabadge">${c.naoLidas}</span>`:""}</span>
   <span class="convtags">${c.env?`<span class="chip ${c.respondeu?"c-good":"c-mut"}">${c.respondeu?"respondeu":"sem resposta"}</span>`:`<span class="chip">cliente chamou</span>`}${c.alertas.map(t=>`<span class="chip c-bad">${esc(t)}</span>`).join("")}</span></span></button>`}
function crmHoje(){const H=S.dc.hoje;if(!H){dcHoje();return S.dc.hojeErr?`<div class="alert warn"><span class="ic">!</span><div><b>Conversas indisponíveis agora</b>${esc(S.dc.hojeErr)}</div></div>`:loadingCard("Lendo as conversas de hoje…")}
  const T=H.tot,taxa=T.chamou?T.responderam/T.chamou:NaN,maxH=Math.max(1,...H.horas.map(h=>Math.max(h.env,h.rec))),agoraH=+new Date().toLocaleString("en-US",{timeZone:TZ,hour:"numeric",hour12:false})%24;
  const sel=S.crmPessoa,ordem=["paulo","lia","luiz","sem"].filter(k=>H.pessoas[k]);
  const pessoa=k=>{const p=H.pessoas[k],tx=p.chamou?p.responderam/p.chamou:NaN,aberta=sel===k,C=H.conversas.filter(c=>c.atend.includes(k)),AT=C.filter(c=>c.alertas.length);
    return`<div class="card crmpes${aberta?" aberta":""}"><button class="crmpesbtn" data-crmpessoa="${k}"><span class="crmavatar">${esc(p.nome.charAt(0))}</span>
      <span class="crmpesq"><b>${esc(p.nome)}</b><small>${p.chamou} chamados · ${p.responderam} responderam${isFinite(tx)?" ("+pct(tx,0)+")":""}${p.tempoMedio!==null?" · responde em "+Math.round(p.tempoMedio)+" min":""}</small></span>
      <span class="crmpesn">${p.esperando?`<span class="wabadge">${p.esperando}</span>`:""}${p.alertas?`<span class="chip c-bad">${p.alertas} atenção</span>`:""}<span class="seta">${aberta?"▴":"▾"}</span></span></button>
     ${aberta?`<div class="crmpesdet">
      <div class="grid kpi3">${kpi("Conversas",num(p.conversas),p.enviadas+" msgs enviadas")}${kpi("Responderam",num(p.responderam),isFinite(tx)?pct(tx,0)+" dos chamados":"ninguém chamado",isFinite(tx)&&tx<.3?"bad":"good")}${kpi("Esperando",num(p.esperando),p.esperando?"responder agora":"fila zerada",p.esperando?"bad":"good")}</div>
      <h3 style="margin-top:12px">Pontos de atenção</h3>${AT.length?AT.map(c=>`<div class="crmat"><b>${esc(c.nome)}</b>${c.alertas.map(t=>`<span>• ${esc(t)}</span>`).join("")}</div>`).join(""):'<div class="small muted">Nada pedindo atenção agora. 👏</div>'}
      <h3 style="margin-top:12px">Pontos a melhorar</h3>${p.melhorar.length?p.melhorar.map(t=>`<div class="crmmel">→ ${esc(t)}</div>`).join(""):'<div class="small muted">Tudo em dia hoje. 👏</div>'}
      ${k!=="sem"?`<div class="mais5box"><div class="row sp" style="gap:8px"><span class="small">${p.chamou<10?"<b>Poucos clientes chamados hoje.</b> ":""}Mais clientes no funil ${k==="lia"?"dela":"dele"}, já com o que oferecer.</span>${mais5(k,"+5 para "+p.nome,p.chamou<10)}</div></div>`:""}
      <h3 style="margin-top:12px">Pessoas com quem conversou hoje <small>${C.length}</small></h3>
      <div class="crmlista">${C.map(convLinha).join("")||'<div class="small muted">Nenhuma conversa hoje.</div>'}</div></div>`:""}</div>`};
  return`<div class="card"><div class="row sp"><h3>Conversas de hoje</h3><button class="ghost sm" data-crm="hojeatualiza">Atualizar</button></div>
   <div class="grid kpi3">${kpi("Chamados",num(T.chamou),"clientes que a loja chamou")}${kpi("Responderam",num(T.responderam),isFinite(taxa)?pct(taxa,0)+" dos chamados":"—",isFinite(taxa)&&taxa<.3?"bad":"good")}${kpi("Esperando",num(T.esperando),T.esperando?"cliente sem resposta":"fila zerada",T.esperando?"bad":"good")}</div>
   <h3 style="margin-top:12px">Andamento do dia <small>mensagens por hora</small></h3>
   <div class="crmgraf">${H.horas.map(h=>`<div class="crmgh${h.h===agoraH?" agora":""}"><div class="crmgb"><span class="env" style="height:${h.env/maxH*100}%"></span><span class="rec" style="height:${h.rec/maxH*100}%"></span></div><small>${h.h}</small></div>`).join("")}</div>
   <div class="row small" style="gap:14px;margin-top:6px"><span><span class="dot" style="background:#22d39a"></span> loja mandou</span><span><span class="dot" style="background:#9b7bff"></span> clientes mandaram</span><span class="muted" style="margin-left:auto">atualizado ${ago(Date.parse(H.em))}</span></div>
   ${T.esperando?`<div class="mais5box"><div class="small"><b>${num(T.esperando)} cliente${T.esperando>1?"s":""} esperando resposta.</b> Responda todos antes de chamar gente nova: os botões para chamar mais clientes voltam quando a fila zerar.</div></div>`:`<div class="mais5box"><div class="small"><b>${T.esperando?"Responda quem espera primeiro. Depois, chame mais gente:":"Fila zerada 👏 Hora de chamar mais clientes:"}</b> quem já comprou na loja, começando pelos clientes que cada um vendeu.</div><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">${mais5("luiz","+5 Luiz",!T.esperando)}${mais5("lia","+5 Lívia",!T.esperando)}${mais5("paulo","+5 Paulo",!T.esperando)}<button class="sm mais5" data-ca="acessorio:" ${S.caRodando?"disabled":""}>+5 acessório → troca</button></div>${S.caRodando?'<div class="small muted" style="margin-top:6px">Procurando clientes… até 1 minuto.</div>':""}</div>`}</div>
  ${ordem.map(pessoa).join("")}
  <div class="small muted" style="margin:6px 4px">Toque no nome para ver as conversas, os pontos de atenção e o que melhorar. O WhatsApp não diz quem da equipe mandou cada mensagem: a conversa conta para os atendentes que estão nela. Atualiza sozinho a cada 30 segundos.</div>`}
VIEWS.crm=()=>{if(!S.mcp)return loadingCard("Conexões indisponíveis aqui.");
  if(S.crmChat)return crmChatView();
  if(S.crmLead)return crmFicha();
  if(mpEhVendApp()&&(S.crmSub==="equipe"||S.crmSub==="painel"))S.crmSub="hoje";const sub=S.crmSub;
  return`${MP_DIANA?"":`<div class="vh"><div><div class="eyebrow">CRM ao vivo</div><h2>${sub==="hoje"?"Conversas de hoje":sub==="funil"?"Funil de vendas":sub==="conversas"?"Conversas":sub==="equipe"?"Equipe ao vivo":"Painel do CRM"}</h2></div></div>`}
  ${MP_DIANA?"":lseg("crmsub",[...(MP_DIANA?[]:[["hoje","Hoje"]]),["conversas","Conversas"],["funil","Quadro"],["equipe","Equipe"],["painel","Painel"]].filter(([k])=>!mpEhVendApp()||!["equipe","painel"].includes(k)),sub,"data-crmsub")}
  ${sub==="hoje"?crmHoje():sub==="funil"?crmQuadro():sub==="conversas"?crmConversas():sub==="equipe"?crmEquipe():crmPainel()}`};
// SITE: CRM dentro do mesmo sistema. O botão Gestão | CRM no topo troca na hora; "#crm" no endereço guarda a escolha ao recarregar.
// O CRM é o mesmo do app (DataCrazy ao vivo: conversas de hoje, conversas, quadro do funil, equipe, painel), dentro do menu do site.
// SITE: cada tela tem o próprio endereço, e recarregar continua nela.
// Gestão: #/vendas, #/clientes, #/venda/9054850… · CRM: #crm/conversas, #crm/funil…
// O endereço acompanha a tela (sem criar histórico extra) e é lido ao abrir/recarregar.
function siteHashMp(){const m=mpS(),t=m.pilha[m.pilha.length-1];
  if(m.sub==="diana"){if(S.dianaAutoId)return"#diana/fluxos/"+encodeURIComponent(S.dianaAutoId);const ds=S.dianaSub||"dashboard";if(ds==="contatos")return"#diana/contatos/"+(S.dianaContab||"compradores");if(ds==="conexoes")return"#diana/integracoes";return ds==="dashboard"?"#diana":"#diana/"+ds}
  if(S.vdPag==="nova")return"#/pdvlista";if(t&&t.id!=null&&/^[a-z_]+$/.test(t.t))return"#/"+t.t+"/"+encodeURIComponent(t.id);return m.sub&&m.sub!=="painel"&&m.sub!=="em"?"#/"+m.sub:"#/"}
function siteHashCrm(){return"#crm/"+(S.crmSub||(MP_DIANA?"conversas":"hoje"))}
function siteHashSync(){if(!MP_SITE)return;const h=S.tab==="crm"?siteHashCrm():siteHashMp();if(location.hash!==h)try{history.replaceState(history.state,"",h)}catch(_){}}
function siteLeHash(){const h=decodeURIComponent(location.hash||"");
  if(MP_DIANA){dianaInicio=true;if(!/^#diana\b/.test(h)&&!/^#crm\b/.test(h)){const m=mpS();m.sub="diana";m.pilha=[];S.tab="mp";if(location.hash==="#metaads")S.dianaSub="metaads";if(S.dianaSub==null)S.dianaSub="dashboard";return"mp"}}
  if(/^#crm\b/.test(h)){const s=h.split("/")[1];if(SITE_CRM_MENU.some(x=>x[0]===s)||s==="inicio"&&mpEhCrm())S.crmSub=s;else if(!S.crmSub||MP_DIANA&&s==="hoje")S.crmSub=MP_DIANA?"conversas":"hoje";return"crm"}
  if(/^#diana\b/.test(h)){const m=mpS();m.sub="diana";m.pilha=[];const p=h.replace(/^#diana\/?/,"").split("/").filter(Boolean);
    if(!p.length){S.dianaSub="dashboard";S.dianaAutoId=null}
    else if(p[0]==="fluxos"){S.dianaSub="fluxos";S.dianaAutoId=p[1]?decodeURIComponent(p[1]):null}
    else if(p[0]==="contatos"){S.dianaSub="contatos";S.dianaAutoId=null;if(p[1])S.dianaContab=p[1]}
    else{S.dianaSub=p[0]==="integracoes"?"conexoes":p[0];S.dianaAutoId=null;if(p[0]==="recupera"&&p[1]&&S.rc){S.rc.busca=decodeURIComponent(p[1]);S.rc.dias=Math.max(S.rc.dias||30,90);S.rc.d=null}}
    return"mp"}
  const p=h.replace(/^#\/?/,"").split("/").filter(Boolean),m=mpS();
  if(p.length>=2&&/^[a-z_]+$/.test(p[0])){const id=/^\d+$/.test(p[1])?+p[1]:p[1];if(!(m.pilha.length&&m.pilha[m.pilha.length-1].t===p[0]&&String(m.pilha[m.pilha.length-1].id)===String(id)))m.pilha=[{t:p[0],id,y:0}]}
  else if(p.length===1&&/^[a-z_0-9]+$/.test(p[0])){m.sub=p[0];m.pilha=[]}
  else if(!p.length&&h!==""){m.sub="painel";m.pilha=[]}
  return"mp"}
function siteModoSeg(k){return`<div class="seg mpmodo" role="group" aria-label="Trocar entre Gestão e CRM"><button type="button" data-sitemodo="mp" aria-pressed="${k==="mp"}"><i class="fa-solid fa-store"></i> Gestão</button><button type="button" data-sitemodo="crm" aria-pressed="${k==="crm"}"><i class="fa-solid fa-comments"></i> CRM</button></div>`}
const SITE_CRM_MENU=[...(MP_DIANA?[]:[["hoje","Conversas de hoje","sun"]]),["conversas","Conversas","comments"],["funil","Quadro (funil)","table-columns"],["equipe","Equipe ao vivo","users"],["painel","Painel do CRM","chart-line"]];
if(MP_SITE){const _crm=VIEWS.crm,_mp=VIEWS.mp;VIEWS.mp=()=>{const h=_mp();siteHashSync();return h};
  VIEWS.crm=()=>{siteHashSync();if(MP_DIANA)return dianaShell(!S.crmChat&&!S.crmLead&&S.crmSub==="funil"?"crmfunil":!S.crmChat&&!S.crmLead&&S.crmSub==="equipe"?"crmequipe":"atendimento",`<div class="dcrm"><div class="sitecrm">${_crm()}</div></div>`);const m=mpS(),sub=S.crmSub||"hoje",nome=(SITE_CRM_MENU.find(x=>x[0]===sub)||[0,"CRM"])[1],dentro=S.crmChat?"Conversa":S.crmLead?"Ficha do cliente":"";
    return`<div class="mpshell mpcrm${m.menu?" menu-aberto":""}"><aside class="mpside"><div class="mpmarca"><b>Miami Phone</b><span>CRM</span></div>${SITE_CRM_MENU.map(([k,n,ic])=>`<div class="mpmi mpsu${sub===k&&!dentro?" on":""}" role="button" tabindex="0" data-crmsite="${k}"><i class="fa-solid fa-${ic} mpico"></i>${n}</div>`).join("")}<div class="mpmi mpsu" role="button" tabindex="0" data-sitemodo="mp" style="margin-top:14px"><i class="fa-solid fa-store mpico"></i>Ir para a Gestão</div></aside><div class="mpmain"><div class="mpbarra-topo"><button type="button" class="ghost sm mphamb" data-crmmenu aria-label="Menu">☰</button><div class="small mptrilha"><i class="fa-solid fa-comments"></i> CRM › ${esc(nome)}${dentro?" › "+dentro:""}</div>${siteModoSeg("crm")}<button type="button" class="ghost sm" data-crmsair>Sair</button></div><div class="mp sitecrm">${_crm()}</div></div></div>`}}
document.addEventListener("click",e=>{if(!MP_SITE||!e.target.closest)return;const a=e.target.closest("[data-sitemodo],[data-crmsite],[data-crmmenu],[data-crmsair]");if(!a)return;e.preventDefault();e.stopPropagation();const m=mpS();
  if(a.hasAttribute("data-crmsair")){fetch("/api/auth",{method:"DELETE",credentials:"same-origin"}).finally(()=>location.reload());return}
  if(a.hasAttribute("data-crmmenu")){m.menu=!m.menu;render(true);return}
  if(a.dataset.crmsite){S.crmSub=a.dataset.crmsite;S.crmChat=null;S.crmLead=null;S.crmNovo=false;m.menu=false;render(true);try{crmAoVivo(true);if(S.crmSub==="painel"&&!S.crmAt)loadCRM(false)}catch(_){}return}
  const k=a.dataset.sitemodo;m.menu=false;if(k===S.tab){render(true);return}
  history.pushState({},"",k==="crm"?siteHashCrm():siteHashMp());S.semAnim=true;route();if(k==="crm"){if(!S.crmSub||MP_DIANA&&S.crmSub==="hoje")S.crmSub=MP_DIANA?"conversas":"hoje";try{crmAoVivo(true);if(S.crmSub==="painel"&&!S.crmAt)loadCRM(false)}catch(_){}}else if(S.mp){S.mp.dados={};mpPinta()}},true);
// ações do CRM
async function crmAcao(el){const a=el.dataset;const F=S.crmLead?S.dc.lead[S.crmLead]:null;
  try{
    if(a.crm==="voltar"){if((history.state||{}).gsFicha){history.back();return}S.crmLead=null;if(S.voltaChat){S.crmChat=S.voltaChat;S.voltaChat=null}render();return}
    if(a.crm==="chatvoltar"){if((history.state||{}).gsChat){history.back();return}S.crmChat=null;render();return}
    /* 09/12 (Paulo): "Marcar como lida" (equipe toda, sem ✓✓ azul ao cliente) e "Finalizar" (sai da fila; volta com mensagem nova). 1 toque + Desfazer */
    if(a.crm==="chatlida"||a.crm==="chatfinaliza"){const C=S.crmChat;if(!C||!String(C.id).startsWith("w:"))return;const fin=a.crm==="chatfinaliza",op=fin?"wfinaliza":"wlida",id=C.id;
      const manda=desfaz=>fetch("/api/dc?op="+op,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat:id,desfaz:!!desfaz})}).then(async r=>{if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error((j.error&&j.error.message)||"HTTP "+r.status)}});
      const repinta=()=>{const el=$("#convLista");if(el&&S.dc.conv){morfaHTML(el,convListaHTML());ligaConvItens(el)}};
      const L=S.dc.conv&&S.dc.conv.lista||[];
      if(fin){const tirou=L.filter(c=>c.id===id);if(S.dc.conv)S.dc.conv.lista=L.filter(c=>c.id!==id);if(S.dc.esp)S.dc.esp=S.dc.esp.filter(c=>c.id!==id);
        if((history.state||{}).gsChat)history.back();else{S.crmChat=null;render()}
        manda().then(()=>{try{dcHoje(true)}catch(_){}}).catch(e=>toast("Não finalizou: "+e.message));
        rcBarraDesfaz("✓ Conversa finalizada",()=>{manda(true).then(()=>{if(S.dc.conv&&tirou.length&&!S.dc.conv.lista.some(c=>c.id===id))S.dc.conv.lista=convOrdena(S.dc.conv.lista.concat(tirou));repinta();dcConv(true);try{dcHoje(true)}catch(_){}}).catch(e=>toast("Não desfez: "+e.message))});return}
      const agora=new Date().toISOString(),antes=S.vistos[id];L.forEach(c=>{if(c.id===id)c.lidaEm=agora});C.lidaEm=agora;S.vistos[id]=Date.now();try{localStorage.setItem("gs_vistos",JSON.stringify(S.vistos))}catch(_){}
      manda().catch(e=>toast("Não marcou: "+e.message));repinta();
      rcBarraDesfaz("👁 Marcada como lida para a equipe",()=>{L.forEach(c=>{if(c.id===id)c.lidaEm=null});C.lidaEm=null;if(antes)S.vistos[id]=antes;else delete S.vistos[id];try{localStorage.setItem("gs_vistos",JSON.stringify(S.vistos))}catch(_){}manda(true).catch(e=>toast("Não desfez: "+e.message));repinta()});return}
    if(a.crm==="chatficha"){const C=S.crmChat;if(!C)return;
      const ir=lead=>{if(S.crmChat!==C)return;S.fichaFoto={lead,url:C.foto||""};S.voltaChat=C;S.crmChat=null;crmAbre(lead)};
      if(C.lead){ir(C.lead);return}
      if(S._abrindoFicha)return;S._abrindoFicha=true;toast("Abrindo o contato…");
      try{const j=await dcDireto("op=ficha&criar=1&nome="+encodeURIComponent(C.nome||"")+"&tel="+encodeURIComponent(String(C.tel||"").replace(/\D/g,""))+"&conv="+encodeURIComponent(C.id));const F=S.dc.lead[j.lead.id]||(S.dc.lead[j.lead.id]={});fichaMonta(F,j);F.msgs=null;C.lead=j.lead.id;if(j.lead.criado)toast("Cliente novo: cadastrei no CRM");ir(j.lead.id)}
      finally{S._abrindoFicha=false}return}
    // ENVIO INSTANTÂNEO: a mensagem aparece na conversa na hora (cinza "enviando"), o campo limpa e já aceita a próxima;
    // o envio de verdade termina por trás. Se falhar, a bolha fica vermelha com o motivo e o texto volta para o campo.
    if(a.crm==="chatenviar"){const C=S.crmChat,txt=v("chatMsg").trim();if(!txt||!C)return;
      const ta=$("#chatMsg");if(ta){ta.value="";ta.dispatchEvent(new Event("input"));ta.focus()}
      const e={id:"t"+Date.now()+Math.random().toString(36).slice(2,5),conv:C.id,tipo:"TEXT",leg:txt,fase:"enviando…"};(S.envios=S.envios||[]).push(e);
      const cb=$("#chatBox");if(cb){cb.insertAdjacentHTML("beforeend",envioHTML(e));cb.scrollTop=cb.scrollHeight}
      const pinta=()=>{const x=document.getElementById("env-"+e.id);if(x)x.outerHTML=envioHTML(e)};
      (async()=>{try{
        if(/^[gw]:/.test(String(C.id))){const ehW=String(C.id).startsWith("w:");const r=await fetch("/api/dc?op="+(ehW?"wsend":"gsend")+"&chat="+encodeURIComponent(C.id),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({texto:txt})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status)}
        else{await wEnvia(C.id,txt)}
        e.fase="enviada ✓";pinta();setTimeout(()=>{S.envios=(S.envios||[]).filter(x=>x!==e);if(S.crmChat&&S.crmChat.id===C.id){S.dc.chat.rolar=true;dcChat(true)}},1200)
      }catch(er){e.erro=String(er.message||er).slice(0,120);pinta();toast("Não enviou: "+e.erro);const t2=$("#chatMsg");if(t2&&!t2.value&&S.crmChat&&String(S.crmChat.id)===String(C.id)){t2.value=txt;t2.dispatchEvent(new Event("input"))}}})();
      return}
    if(a.crm==="fichaatualiza"){dcFicha(S.crmLead,true);return}
    if(a.crm==="buscar"){dcBuscar(($("#crmBusca")||{}).value||"");return}
    if(a.crm==="limpabusca"){S.crmBusca="";S.dc.busca=null;render();return}
    if(a.crm==="atualizar"){const p=S.dc.pipes.find(x=>x.id===S.crmPipe);dcCounts(p,true);dcStage(S.crmStage,true);return}
    if(a.crm==="novo"){S.crmNovo=true;S.crmNovoPipe=S.crmPipe;dcAtend();render();return}
    if(a.crm==="fechanovo"){S.crmNovo=false;render();return}
    if(a.crm==="convatualiza"){dcConv(true);dcHoje(true);return}
    if(a.crm==="hojeatualiza"){el.disabled=true;await dcHoje(true);return}
    if(a.crm==="cancelaperda"){S.crmPerder=null;render();return}
    if(a.crm==="criar"){const nome=v("nvNome").trim(),tel=v("nvTel").replace(/\D/g,"");if(!nome)return toast("Coloque o nome");
      el.disabled=true;toast("Criando…");const t=tel?(tel.startsWith("55")?tel:"55"+tel):"";
      let lead=t?((await dcCall("DATACRAZY_lead_list",{search:t,limit:1})).data||[])[0]:null;
      if(!lead){lead=await dcCall("DATACRAZY_lead_create",{name:nome,...(t?{phone:"+"+t}:{})});lead=lead.data||lead}
      const att=v("nvAtt"),nota=v("nvNota").trim();
      const b=await dcCall("DATACRAZY_business_create",{leadId:lead.id,stageId:v("nvStage")});const bid=b.id||(b.data&&b.data.id);
      if(att){await dcCall("DATACRAZY_lead_update_attendant",{id:lead.id,userId:att});if(bid)await dcCall("DATACRAZY_business_update_attendant",{id:bid,userId:att})}
      if(nota)await dcCall("DATACRAZY_lead_update_notes",{id:lead.id,notes:nota+(lead.notes?"\n\n"+lead.notes:"")});
      S.crmNovo=false;await dcLimpa("DATACRAZY_business_list_by_stage");S.dc.counts={};S.dc.stageBiz={};toast("Cliente criado no funil");crmAbre(lead.id);return}
    if(a.crm==="salvanotas"){const nt=$("#crmNotas");if(nt)nt.blur();await dcCall("DATACRAZY_lead_update_notes",{id:S.crmLead,notes:v("crmNotas")});await dcLimpa("DATACRAZY_lead_get");toast("Notas salvas");return}
    if(a.crm==="enviar"){const txt=v("crmMsg").trim();if(!txt)return;el.disabled=true;let conv=F&&F.conv;
      if(!conv){const tel=String(F.lead.phone||"").replace(/\D/g,"");if(!tel)throw new Error("cliente sem telefone");const c=await dcCall("DATACRAZY_conversation_find_or_create_by_phone",{phone:tel,instanceId:DC_INST,contactName:F.lead.name||""});conv=c.data||c;F.conv=conv}
      await wEnvia(conv.id,txt);const box=$("#crmMsg");if(box){box.value="";box.blur()}toast("Mensagem enviada");
      await dcLimpa("DATACRAZY_conversation_messages_list","DATACRAZY_conversation_get_by_lead","DATACRAZY_conversation_list");dcFicha(S.crmLead,true);return}
    if(a.crm==="novonegocio"){const stg=v("crmNovoNeg");const b=await dcCall("DATACRAZY_business_create",{leadId:S.crmLead,stageId:stg});const bid=b.id||(b.data&&b.data.id);
      if(bid&&F.lead.attendant)await dcCall("DATACRAZY_business_update_attendant",{id:bid,userId:F.lead.attendant.userId});await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");S.dc.counts={};S.dc.stageBiz={};toast("Negócio criado");dcFicha(S.crmLead,true);return}
    if(a.crmwon){if(!confirm("Marcar este negócio como GANHO?"))return;await dcCall("DATACRAZY_business_won",{id:a.crmwon});await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");S.dc.counts={};S.dc.stageBiz={};toast("Negócio ganho 🎉");dcFicha(S.crmLead,true);return}
    if(a.crmlost){await dcPerdas();S.crmPerder=a.crmlost;render();return}
    if(a.crmlostok){const sel=$("#crmMotivo"),just=v("crmJust").trim();const op=sel&&sel.selectedOptions[0];if(op&&op.dataset.just==="1"&&!just)return toast("Esse motivo pede uma explicação");
      await dcCall("DATACRAZY_business_lose",{id:a.crmlostok,lossReasonId:sel.value,...(just?{justification:just}:{})});S.crmPerder=null;await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");S.dc.counts={};S.dc.stageBiz={};toast("Marcado como perdido");dcFicha(S.crmLead,true);return}
    if(a.crmtotal){const vtot=+v("crmTot"+a.crmtotal)||0;await dcCall("DATACRAZY_business_update_total",{id:a.crmtotal,total:vtot});await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");toast("Valor salvo");dcFicha(S.crmLead,true);return}
  }catch(e){dcErro(e)}finally{el.disabled=false}}
async function crmMuda(el){const a=el.dataset;el.blur();try{
    if(a.crmmove){await dcCall("DATACRAZY_business_move_stage",{id:a.crmmove,destinationStageId:el.value});await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");S.dc.counts={};S.dc.stageBiz={};toast("Etapa alterada");dcFicha(S.crmLead,true);return}
    if(a.crmbatt){await dcCall("DATACRAZY_business_update_attendant",{id:a.crmbatt,userId:el.value});await dcLimpa("DATACRAZY_lead_list_businesses","DATACRAZY_business_list_by_stage");toast("Vendedor do negócio alterado");dcFicha(S.crmLead,true);return}
    if(a.crmlatt!==undefined&&el.value){await dcCall("DATACRAZY_lead_update_attendant",{id:a.crmlatt,userId:el.value});await dcLimpa("DATACRAZY_lead_get");toast("Vendedor do cliente alterado");dcFicha(S.crmLead,true);return}
    if(a.crmnovopipe!==undefined){S.crmNovoPipe=el.value;const keep={nome:v("nvNome"),tel:v("nvTel"),nota:v("nvNota")};renderNow();requestAnimationFrame(()=>{const n=$("#nvNome"),t=$("#nvTel"),o=$("#nvNota");if(n)n.value=keep.nome;if(t)t.value=keep.tel;if(o)o.value=keep.nota});return}
  }catch(e){dcErro(e)}}

// CRM ao vivo: atualiza o que está na tela (ficha aberta, conversas, etapa do funil) sem atrapalhar quem está rolando ou digitando
function crmAoVivo(forca,lead){if(!S.mcp||S.tab!=="crm")return;if(!forca&&Date.now()-ultimoScroll<2500)return;
  if(S.crmChat){dcChat(true);return}
  if(S.crmLead){if(!lead||lead===S.crmLead)dcFicha(S.crmLead,true);return}
  if(S.crmSub==="hoje")dcHoje();
  if(S.crmSub==="conversas"){dcConv(true);dcHoje()}
  if(S.crmSub==="equipe")dcEspera();
  else if(S.crmSub==="funil"&&S.crmStage)dcStage(S.crmStage,true)}
siVivo(()=>{if(document.visibilityState==="visible")crmAoVivo(false)},30000);
// fora do CRM: confere as conversas a cada 90 s só para a bolinha verde do ícone
setInterval(()=>{if(document.visibilityState==="visible"&&S.mcp&&S.tab!=="crm")dcHoje()},180000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible"||!S.mcp)return;
  loadVendas(false,true);loadFluxo(true);try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}crmAoVivo(true)});
// ---------- COPILOTO (DIANA Sales Intelligence) na conversa aberta ----------
// Diagnóstico (fase, chance de fechar, risco, intenção, urgência, objeção), resposta recomendada (Usar / Enviar + 2 alternativas),
// próxima ação com o motivo, dica do segundo cérebro e histórico de como o cliente evoluiu.
// Computador largo: painel fixo à direita da conversa. Celular: cartão compacto que abre no toque.
// Atualiza sozinho a cada 45 s com a conversa aberta (a IA relê conversas ativas a cada ~3 min no servidor).
S.iaSug={};S.iaAberto=false;
const IA_TEMP={quente:"#EF4444",morno:"#F59E0B",frio:"#60A5FA"},IA_RISCO={alto:"#EF4444",medio:"#F59E0B",baixo:"#22C55E"};
const IA_INT={comprar:"Quer comprar",comparando:"Comparando lojas/modelos",pesquisando:"Só pesquisando",duvida:"Tirando dúvida",pos_venda:"Pós-venda",nao_era_venda:"Não é venda"};
const IA_URG={hoje:"Hoje",esta_semana:"Esta semana",este_mes:"Este mês",mais_para_frente:"Mais para frente",nao_sabe:"Não disse"};
const iaLargo=()=>matchMedia("(min-width:1200px)").matches;
function iaBusca(C,quieto){return fetch("/api/ads?op=ia_sugestao&id="+encodeURIComponent(C.id),{credentials:"same-origin"}).then(r=>r.ok?r.json():{tem:false}).catch(()=>({tem:false})).then(j=>{const ant=JSON.stringify(S.iaSug[C.id]||null);S.iaSug[C.id]=iaComNome(j||{tem:false});try{if(S.crmChat&&S.crmChat.id===C.id)preResposta(C,S.dc.chat)}catch(_){}
 if(S.crmChat&&S.crmChat.id===C.id&&(!quieto||ant!==JSON.stringify(S.iaSug[C.id]))){const r3=c3Ativo()&&document.querySelector(".c3r");if(r3){const y=r3.scrollTop;morfaHTML(r3,c3Detalhes(C));r3.scrollTop=y;const e2=document.getElementById("c3Etapas");if(e2)e2.outerHTML=c3Etapas(C);return}const b=document.getElementById("iaSug");if(b)b.outerHTML=iaSugHTML(C);const e3=document.getElementById("c3Etapas");if(e3&&window.innerWidth<=760)e3.outerHTML=c3Etapas(C)}})}
const iaChip=(t,c)=>t?`<span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:.7rem;font-weight:700;background:${c}22;color:${c};border:1px solid ${c}55">${esc(t)}</span>`:"";
const iaHa=d=>{if(!d)return"";const m=Math.round((Date.now()-Date.parse(d))/6e4);return m<1?"agora":m<60?m+" min":m<1440?Math.round(m/60)+" h":Math.round(m/1440)+" d"};
function iaSugHTML(C){if(!C||/^g:/.test(String(C.id)))return"";const s=S.iaSug[C.id];
 if(s===undefined){S.iaSug[C.id]=null;iaBusca(C);return'<div id="iaSug"></div>'}
 if(!s||!s.tem||!(s.mensagem||s.conselho||s.acao))return'<div id="iaSug"></div>';
 const emb=!!S._c3||c3Ativo(),largo=!emb&&iaLargo(),aberto=largo||emb||S.iaAberto,cor=IA_TEMP[s.temperatura]||"#929299",ch=s.chance==null?null:+s.chance,chC=ch==null?"#929299":ch>=60?"#22C55E":ch>=30?"#F59E0B":"#EF4444";
 const sec=(t,h)=>h?`<div style="margin-top:10px"><div style="font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;color:#7A7A82;font-weight:700;margin-bottom:4px">${t}</div>${h}</div>`:"";
 const resp=(txt,i)=>`<div style="background:#101016;border:1px solid #26262C;border-radius:10px;padding:8px 10px;color:#E4E4E7;margin-top:6px">“${esc(txt)}”<div style="display:flex;gap:6px;margin-top:6px"><button type="button" class="ghost sm" data-iausa="${i}">Usar</button><button type="button" class="pri sm" data-iaenvia="${i}">Enviar</button></div></div>`;
 const topo=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">🤖 <b>Copiloto</b>${s.faseNome?" · "+esc(s.faseNome):""} ${iaChip(s.temperatura,cor)} ${s.risco?iaChip("risco "+s.risco,IA_RISCO[s.risco]||"#929299"):""}</span>${largo||emb?"":`<button type="button" class="ghost sm" data-iatoggle>${aberto?"▴":"▾"}</button>`}</div>
  ${ch==null?"":`<div style="display:flex;align-items:center;gap:8px;margin-top:8px"><div style="flex:1;height:6px;border-radius:9px;background:#26262C;overflow:hidden"><div style="width:${ch}%;height:100%;background:${chC}"></div></div><b style="color:${chC};font-size:.8rem;white-space:nowrap">${ch}% de chance</b></div>`}`;
 /* 14/12 (Paulo): alerta de informação errada já enviada + caixa de OBJEÇÃO com os 3 passos e o roteiro do áudio, sempre visíveis */
 const pdz=s.padrao,placar=pdz?`<div style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:.74rem"><b style="color:#A1A1AA">📏 Padrão ${pdz.feitas}/4</b>${[["valor","Valor"],["data","Quando"],["troca","Troca"],["pagamento","Pagamento"]].map(([k,n])=>`<span style="border-radius:7px;padding:2px 7px;background:${pdz[k]?"#0F2A1A":"#1E1E22"};color:${pdz[k]?"#4ADE80":"#A1A1AA"};border:1px solid ${pdz[k]?"#1F5A35":"#2E2E33"}">${pdz[k]?"✅":"⬜"} ${n}</span>`).join("")}${pdz.falta&&pdz.falta.length&&s.faseNome!=="Pós-venda"?`<span style="color:#F5C26B">→ pergunte: ${esc(pdz.falta[0])}</span>`:""}</div>`:"";
 const avisos=placar+((s.alertaInfo||[]).length?`<div style="margin-top:8px;background:#2A1A08;border:1px solid #7A4A10;border-radius:10px;padding:8px 10px;color:#FCD9A8;font-size:.8rem"><b>⚠️ Corrigir com o cliente</b>${s.alertaInfo.map(a=>`<div style="margin-top:4px">• ${esc(a)}</div>`).join("")}</div>`:"")
  +(s.objecao?`<div style="margin-top:8px;background:#1F0F12;border:1px solid #6B2530;border-radius:10px;padding:8px 10px;color:#F4D4D8;font-size:.8rem"><b>🛑 Objeção: ${esc(s.objecao)}</b>${s.objecaoTrecho?`<div style="color:#E8B4BC;margin-top:2px">“${esc(String(s.objecaoTrecho).slice(0,140))}”</div>`:""}<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><span style="background:#2A1519;border-radius:7px;padding:2px 7px">1 · Acolher</span><span style="background:#2A1519;border-radius:7px;padding:2px 7px">2 · Isolar (o que pesa mais?)</span><span style="background:#2A1519;border-radius:7px;padding:2px 7px">3 · Valor (garantia 9m, loja, troca, 12x)</span></div>${s.midiaTipo==="audio"&&s.midiaRoteiro?`<div style="margin-top:6px;color:#FDE2E6">🎤 <b>Fale em áudio:</b> ${esc(s.midiaRoteiro)}</div>`:""}<div style="margin-top:4px;color:#B98A92;font-size:.72rem">Nunca desconto na hora nem "fica pra próxima" na 1ª objeção.</div></div>`:"");
 const curto=avisos+(!aberto?(s.mensagem?resp(s.mensagem,0):`<div style="margin-top:6px;color:#A1A1AA">${esc(s.acao||s.conselho)}</div>`):"");
 const corpo=aberto?[
  s.mensagem?sec("Resposta recomendada",(s.objetivo?`<div style="color:#A1A1AA;font-size:.74rem">Objetivo: ${esc(s.objetivo)}</div>`:"")+resp(s.mensagem,0)):"",
  s.dor?sec("🎯 Dor do cliente",`<div style="background:#1A1012;border:1px solid #5A2A30;border-radius:10px;padding:8px 10px;color:#F4D4D8">${esc(s.dor)}</div>`):"",
  (s.perguntas||[]).length?sec("❓ Perguntas-chave que faltam",s.perguntas.map((p,i)=>`<div style="display:flex;gap:6px;align-items:center;margin-top:5px;background:#101016;border:1px solid #26262C;border-radius:10px;padding:6px 8px"><span style="flex:1;color:#E4E4E7;font-size:.86rem">${esc(p)}</span><button type="button" class="ghost sm" data-iausa="${50+i}">Usar</button></div>`).join("")):"",
  (s.alternativas||[]).length?`<details style="margin-top:6px"><summary style="cursor:pointer;color:#A1A1AA;font-size:.76rem">Outras opções (${s.alternativas.length})</summary>${s.alternativas.map((a,i)=>resp(a,i+1)).join("")}</details>`:"",
  s.midia&&s.midiaRoteiro?sec("Mande também",`<div style="background:#1A1410;border:1px solid #5A3A1E;border-radius:10px;padding:8px 10px;color:#FCD9B0"><b>${{video:"📹 Vídeo de 30 s",audio:"🎤 Áudio curto",foto:"📸 Foto real",prova_social:"⭐ Prova social"}[s.midia]||"📎 Mídia"}</b><div style="margin-top:4px;color:#E4E4E7">${esc(s.midiaRoteiro)}</div></div>`):"",
  s.acao?sec("Próxima ação",`<b style="color:#E4E4E7">${esc(s.acao)}</b>${s.acaoMotivo?`<div style="color:#A1A1AA;margin-top:2px">Por quê: ${esc(s.acaoMotivo)}</div>`:""}`):"",
  sec("Diagnóstico",`<div style="display:grid;grid-template-columns:auto 1fr;gap:3px 10px;color:#D4D4D8">${[["Intenção",IA_INT[s.intencao]],["Urgência",IA_URG[s.urgencia]],["Objeção",s.objecao],["Interesse",[s.iphone,s.valor?"R$ "+Number(s.valor).toLocaleString("pt-BR"):""].filter(Boolean).join(" · ")],["Estoque",{tem:"Temos",nao_tem:"Não temos (encomenda)",parecido:"Temos parecido"}[s.estoque]]].filter(x=>x[1]).map(x=>`<span style="color:#7A7A82">${x[0]}</span><span>${esc(x[1])}</span>`).join("")}</div>${s.riscoMotivo?`<div style="margin-top:6px;color:${IA_RISCO[s.risco]||"#A1A1AA"}">⚠ ${esc(s.riscoMotivo)}</div>`:""}`),
  s.conselho?sec("Conselho",`<div style="color:#D4D4D8">${esc(s.conselho)}</div>`):"",
  s.dica?sec("Do segundo cérebro",`<div style="color:#C4B5FD">📚 ${esc(s.dica)}</div>`):"",
  (s.historico||[]).length>1?sec("Como o cliente evoluiu",s.historico.slice().reverse().map(h=>`<div style="display:flex;justify-content:space-between;gap:8px;color:#A1A1AA;font-size:.74rem;padding:2px 0"><span>${esc(h.fase)}${h.temperatura?" · "+esc(h.temperatura):""}${h.objecao?" · "+esc(h.objecao):""}</span><span style="white-space:nowrap">${h.chance!=null?h.chance+"% · ":""}${iaHa(h.em)}</span></div>`).join("")):"",
  `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;color:#6B6B73;font-size:.7rem"><span>lido pela IA há ${iaHa(s.analisado_em)}${s.v<3?" · versão antiga, relendo…":""}</span><button type="button" class="ghost sm" data-iareler>🔄 Reler agora</button></div>`
 ].join(""):"";
 const caixa=emb?"margin:0":largo?"position:fixed;right:16px;top:72px;bottom:76px;width:340px;overflow-y:auto;z-index:40;box-shadow:0 10px 30px #0008":"margin:0 8px 6px;max-height:55vh;overflow-y:auto";
 return`<div id="iaSug" data-largo="${largo?1:0}" style="${caixa};padding:10px 12px;border:1px solid #2A2A30;border-radius:12px;background:#15151B;font-size:.8rem">${topo}${curto}${corpo}</div>${largo?"<style>#chatBox,.chattopo,.crmenvia{margin-right:356px!important}</style>":""}`}
function iaTextoDe(i){const s=S.iaSug[(S.crmChat||{}).id]||{};return i>=50?(s.perguntas||[])[i-50]||"":i==0?s.mensagem||"":(s.alternativas||[])[i-1]||""}
document.addEventListener("click",async e=>{if(!e.target.closest)return;const t=e.target.closest("[data-iausa],[data-iaenvia],[data-iatoggle],[data-iareler]");if(!t)return;e.preventDefault();const C=S.crmChat;if(!C)return;
 if(t.hasAttribute("data-iatoggle")){S.iaAberto=!S.iaAberto;const b=document.getElementById("iaSug");if(b)b.outerHTML=iaSugHTML(C);return}
 if(t.hasAttribute("data-iareler")){t.disabled=true;t.textContent="Relendo…";try{const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"analise_refaz",id:C.id})});if(!r.ok)throw new Error(r.status===403?"só o gerente pode pedir agora":"HTTP "+r.status);await iaBusca(C);toast("✓ Copiloto atualizado")}catch(err){toast("Não deu: "+err.message);t.disabled=false;t.textContent="🔄 Reler agora"}return}
 const i=+(t.dataset.iausa??t.dataset.iaenvia),txt=iaTextoDe(i),ta=document.getElementById("chatMsg");if(!ta||!txt)return;ta.value=txt;ta.dispatchEvent(new Event("input"));
 if(t.hasAttribute("data-iaenvia")){const b=document.querySelector('[data-crm="chatenviar"]');if(b)b.click()}else ta.focus()});
// com a conversa aberta, confere a cada 45 s se a IA já leu as mensagens novas
siVivo(()=>{const C=S.crmChat;if(C&&!document.hidden&&!/^g:/.test(String(C.id))&&S.iaSug[C.id]!==null&&document.getElementById("iaSug"))iaBusca(C,true)},45000);
addEventListener("resize",()=>{const C=S.crmChat,b=document.getElementById("iaSug");if(C&&b&&+b.dataset.largo!==(iaLargo()?1:0))b.outerHTML=iaSugHTML(C)});

// ---------- ⭐ FAVORITAS no chat de Conversas (as mesmas da Análise: Redis ana:fav) ----------
// Estrela em cada mensagem + estrela da conversa inteira no topo. Os vendedores veem tudo em "⭐ Exemplos" (só o gerente marca).
function favGaranta(){if(S.danFav||S.danFavCarr)return;S.danFavCarr=1;fetch("/api/ads?op=ana_fav",{credentials:"same-origin"}).then(r=>r.json()).then(j=>{const M={};(j.itens||[]).forEach(x=>{M[x.k]=x});S.danFav=M}).catch(()=>{S.danFav={}}).finally(()=>{S.danFavCarr=0;document.querySelectorAll("[data-chatfav],[data-chatfavconv]").forEach(b=>{const on=!!(S.danFav||{})[b.dataset.k];b.textContent=on?"★":"☆";b.style.color=on?"#FFD978":"#8A8A92"});const e=document.getElementById("exBt");if(e)e.outerHTML=(window.exemplosSo||exemplosBotao)()})}
const favChatOk=()=>S.crmChat&&!/^[gw]:/.test(String(S.crmChat.id));
function chatFavBotao(m){if(!favChatOk())return"";favGaranta();const k=String(S.crmChat.id)+"|"+String(m.createdAt),on=!!(S.danFav||{})[k];
 return`<span role="button" tabindex="0" data-chatfav="${esc(String(m.createdAt))}" data-k="${esc(k)}" title="Favoritar para mostrar aos vendedores" aria-label="Favoritar mensagem" style="float:right;margin:0 0 0 8px;cursor:pointer;font-size:.9rem;line-height:1;color:${on?"#FFD978":"#8A8A92"}">${on?"★":"☆"}</span>`}
function chatFavConvBotao(C){if(!favChatOk())return"";favGaranta();const k=String(C.id)+"|conversa",on=!!(S.danFav||{})[k];
 return`<button type="button" class="ghost sm" data-chatfavconv data-k="${esc(k)}" title="Favoritar a conversa inteira" aria-label="Favoritar conversa" style="order:9;margin-left:auto;font-size:1.05rem;color:${on?"#FFD978":"#8A8A92"}">${on?"★":"☆"}</button>`}
function exemplosBotao(){favGaranta();const n=Object.keys(S.danFav||{}).length;return`<button type="button" id="exBt" data-exemplos class="ghost sm" style="margin:0 0 8px;border-color:#5A4A1E;color:#FFD978">⭐ Exemplos da loja${n?" ("+n+")":""}</button>`}
async function favPost(it,acao){const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({...it,acao,op:"ana_fav"})});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(r.status===403?"só o gerente marca as favoritas":(j.error&&j.error.message)||"Erro "+r.status)}
function favPinta(k){document.querySelectorAll('[data-k="'+CSS.escape(k)+'"]').forEach(b=>{const on=!!S.danFav[k];b.textContent=on?"★":"☆";b.style.color=on?"#FFD978":"#8A8A92"});const e=document.getElementById("exBt");if(e)e.outerHTML=(window.exemplosSo||exemplosBotao)()}
document.addEventListener("click",async e=>{if(!e.target.closest)return;const t=e.target.closest("[data-chatfav],[data-chatfavconv]");if(!t)return;e.preventDefault();e.stopPropagation();const C=S.crmChat;if(!C)return;S.danFav=S.danFav||{};
 const k=t.dataset.k,ja=S.danFav[k];
 if(ja){delete S.danFav[k];favPinta(k);try{await favPost(ja,"tira");rcBarraDesfaz("Tirada dos favoritos",async()=>{S.danFav[k]=ja;favPinta(k);await favPost(ja,"marca")})}catch(er){S.danFav[k]=ja;favPinta(k);toast("Não deu: "+er.message)}return}
 const sug=(S.iaSug||{})[C.id]||{};let it;
 if(t.hasAttribute("data-chatfavconv"))it={conv:String(C.id),em:"conversa",texto:"💬 Conversa inteira"+(sug.resumo?": "+sug.resumo:""),cliente:false,nome:C.nome||"",tel:C.tel||"",atendente:C.quem||""};
 else{const m=((S.dc.chat||{}).msgs||[]).find(x=>String(x.createdAt)===t.dataset.chatfav);if(!m)return;it={conv:String(C.id),em:String(m.createdAt),texto:m.body&&m.body!=="unknown_message_type"?m.body:((m.attachments||[]).length?"(áudio, foto ou vídeo)":""),cliente:!!m.received,nome:C.nome||"",tel:C.tel||"",atendente:C.quem||""}}
 it.k=k;S.danFav[k]=it;favPinta(k);try{await favPost(it,"marca");toast("⭐ Favoritada — aparece em Exemplos da loja")}catch(er){delete S.danFav[k];favPinta(k);toast("Não deu: "+er.message)}},true);
// lista de exemplos (gerente e vendedores): agrupada por conversa, com "abrir conversa"
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-exemplos],[data-exabre],[data-exfecha]");if(!t)return;e.preventDefault();
 if(t.hasAttribute("data-exfecha")){const o=document.getElementById("exModal");if(o)o.remove();return}
 if(t.hasAttribute("data-exabre")){const o=document.getElementById("exModal");if(o)o.remove();abreChat({id:t.dataset.exabre,nome:t.dataset.nome||"Cliente"});return}
 const L=Object.values(S.danFav||{}),G={};L.sort((a,b)=>String(a.em).localeCompare(String(b.em))).forEach(x=>{(G[x.conv]=G[x.conv]||[]).push(x)});
 const o=document.createElement("div");o.id="exModal";o.className="vdmodal";o.style.cssText="position:fixed;inset:0;z-index:9000;background:#000b;display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto";
 o.innerHTML=`<div style="background:#141418;border:1px solid #3A2E12;border-radius:16px;max-width:720px;width:100%;padding:16px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="color:#FFD978;font-size:1rem">⭐ Exemplos da loja (${L.length})</b><button type="button" class="ghost sm" data-exfecha>Fechar</button></div><div class="small muted" style="margin:4px 0 10px">Mensagens e conversas que o gerente marcou como exemplo de bom atendimento.</div>`
  +(L.length?Object.values(G).map(g=>{const conv=g.find(x=>x.em==="conversa"),ms=g.filter(x=>x.em!=="conversa");return`<div style="border-top:1px solid #2A2410;padding:10px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span><b>${esc(g[0].nome||g[0].tel||"Cliente")}</b>${g[0].atendente?` <span style="color:#929299;font-size:.74rem">· ${esc(g[0].atendente)}</span>`:""}</span><span role="button" tabindex="0" data-exabre="${esc(g[0].conv)}" data-nome="${esc(g[0].nome||"")}" style="color:#FFD978;font-size:.78rem;cursor:pointer">abrir conversa →</span></div>${conv?`<div style="margin-top:6px;color:#D4D4D8;font-size:.82rem">${esc(conv.texto)}</div>`:""}${ms.map(x=>`<div style="display:flex;gap:8px;align-items:flex-start;margin-top:6px"><span style="font-size:.68rem;font-weight:700;border-radius:6px;padding:1px 6px;flex:none;background:${x.cliente?"#202024":"#0F2A1A"};color:${x.cliente?"#A1A1AA":"#4ADE80"}">${x.cliente?"cliente":"loja"}</span><div style="flex:1;font-size:.84rem;white-space:pre-wrap;word-break:break-word">${esc(x.texto||"(anexo)")}</div></div>`).join("")}</div>`}).join(""):'<div class="small muted">Nenhuma favorita ainda. Toque na ☆ de uma mensagem ou no topo de uma conversa.</div>')+"</div>";
 o.addEventListener("click",ev=>{if(ev.target===o)o.remove()});document.body.appendChild(o)});

// ================= ATENDIMENTO EM 3 COLUNAS (computador ≥ 1200 px, site da DIANA) =================
// Esquerda: conversas (contagem, busca, Ao vivo/Aguardando, etapa de cada uma). Meio: etapas do funil + conversa + barra de envio.
// Direita: Detalhes (resumo da IA, copiloto, etapa do funil, linha do tempo). Celular continua como antes.
S.iaFases={};S.c3Stats=null;
const C3_ETAPAS=[["Início da conversa",["inicio_sem_resposta"]],["Cliente respondeu",["atendimento"]],["Orçamento passado",["orcamento"]],["Negociação",["negociacao"]],["Visita / compra combinada",["visita","compra_futura"]],["Comprou",["comprou","pos_venda"]]];
const C3_COR={comprou:"#22C55E",pos_venda:"#22C55E",perdido:"#EF4444",negociacao:"#F59E0B",orcamento:"#F59E0B",visita:"#60A5FA",compra_futura:"#A78BFA",atendimento:"#60A5FA",inicio_sem_resposta:"#929299",nao_era_venda:"#6B6B73"};
const c3Ativo=()=>MP_SITE&&typeof MP_DIANA!=="undefined"&&MP_DIANA&&matchMedia("(min-width:1200px)").matches&&(S.crmSub==="conversas"||!!S.crmChat);
let c3Pede=0;
function c3BuscaFases(){const L=((S.dc||{}).conv||{}).lista||[],ids=L.map(c=>String(c.id)).filter(id=>!/^g:/.test(id)&&!(id in S.iaFases));if(S.crmChat&&!/^g:/.test(String(S.crmChat.id)))ids.push(String(S.crmChat.id));
 if((!ids.length&&S.c3Stats)||Date.now()-c3Pede<4000)return;c3Pede=Date.now();ids.forEach(id=>{if(!(id in S.iaFases))S.iaFases[id]=null});
 fetch("/api/ads?op=ia_fases&ids="+encodeURIComponent(ids.slice(0,120).join(",")),{credentials:"same-origin"}).then(r=>r.ok?r.json():null).then(j=>{if(!j)return;Object.assign(S.iaFases,j.fases||{});S.c3Stats=j.stats||S.c3Stats;if(c3Ativo()){const el=document.getElementById("c3Stats");if(el)el.outerHTML=c3StatsHTML();const L2=document.getElementById("convLista");if(L2&&S.dc.conv){morfaHTML(L2,convListaHTML());ligaConvItens(L2)}const e2=document.getElementById("c3Etapas");if(e2&&S.crmChat)e2.outerHTML=c3Etapas(S.crmChat)}}).catch(()=>{})}
function c3Chip(c){if(c.grupo)return"";const f=S.iaFases[String(c.id)];if(!f||!f.fase)return"";const cor=C3_COR[f.fase]||"#929299";return`<span class="c3chip" style="color:${cor};border-color:${cor}55;background:${cor}18">${esc(f.nome||f.fase)}</span>`}
function c3StatsHTML(){const s=S.c3Stats;const b=(n,t,c)=>`<div class="c3st"><b style="color:${c}">${n==null?"…":Number(n).toLocaleString("pt-BR")}</b><small>${t}</small></div>`;return`<div id="c3Stats" class="c3stats" title="Conversas dos últimos 30 dias lidas pela IA">${b(s&&s.conversao,"Conversão","#60A5FA")}${b(s&&s.aberta,"Abertas","#22C55E")}${b(s&&s.perdida,"Perdidas","#EF4444")}</div>`}
// etapas do funil em cima da conversa (como na foto)
function c3Etapas(C){const s=(S.iaSug||{})[C.id]||{},f=s.fase||((S.iaFases||{})[String(C.id)]||{}).fase||"";if(/^g:/.test(String(C.id)))return'<div id="c3Etapas"></div>';
 const i=C3_ETAPAS.findIndex(e=>e[1].includes(f)),perd=f==="perdido";
 return`<div id="c3Etapas" class="c3etapas">${C3_ETAPAS.map((e,k)=>{const feito=i>=0&&k<i,atual=k===i;return`<div class="c3et${feito?" ok":""}${atual?" on":""}"><span class="c3bol">${feito?"✓":atual?"●":""}</span><small>${e[0]}</small></div>`}).join('<span class="c3lin"></span>')}${perd?'<span class="c3perd">✕ Perdido</span>':""}</div>`}
// barra em cima do campo: janela de 24 h do WhatsApp + Template (respostas prontas da IA e exemplos da loja)
function c3Barra(C){const M=((S.dc.chat||{}).msgs||[]).filter(m=>m.received),u=M.length?Math.max(...M.map(m=>Date.parse(m.createdAt)||0)):null,rest=u?u+864e5-Date.now():-1;
 const t=rest>0?`<span style="color:#22C55E">⏱ Janela de conversa aberta · ${Math.floor(rest/36e5)}h ${Math.floor(rest%36e5/6e4)}min restante</span>`:`<span style="color:#F59E0B">⏱ Mais de 24 h sem mensagem do cliente</span>`;
 return`<div class="c3barra">${t}<button type="button" class="ghost sm" data-c3tpl>📋 Template</button></div>`}
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-c3tpl],[data-c3usa]");if(!t)return;e.preventDefault();
 if(t.hasAttribute("data-c3usa")){const pp=document.getElementById("c3Tpl");if(pp&&pp.dataset.chat&&S.crmChat&&pp.dataset.chat!==String(S.crmChat.id)){pp.remove();toast("Essa sugestão era de outra conversa. Abra o Template de novo.");return}const ta=document.getElementById("chatMsg");if(ta){ta.value=t.dataset.c3usa;ta.dispatchEvent(new Event("input"));ta.focus()}const p=document.getElementById("c3Tpl");if(p)p.remove();return}
 const ant=document.getElementById("c3Tpl");if(ant){ant.remove();return}const C=S.crmChat;if(!C)return;const s=(S.iaSug||{})[C.id]||{};
 // 08/12/2026 (Paulo): pedido de avaliação no Google — no topo quando a conversa é de pós-compra
 const nm=String(C.nome||"").trim().split(/\s+/)[0]||"",nmB=nm&&!/^\+?\d/.test(nm)?nm.charAt(0).toUpperCase()+nm.slice(1).toLowerCase()+", s":"S",AVAL=["⭐ Pedir avaliação no Google",nmB+"eu feedback é muito importante para a Miami Place! 🙏\n\nSe puder, poste uma avaliação no nosso perfil do Google (leva 1 minutinho):\n👉 https://g.page/r/CTRiSzCL3TYXEBE/review\n\nObrigado pela confiança! 💛"];
 /* 14/12 (Paulo): PADRÃO DAS 4 PERGUNTAS no Template — boas-vindas já com a 1ª pergunta e a próxima que falta no topo */
 const vend=String(S.papel==="user"&&S.nome?S.nome:"Paulo").trim().split(/\s+/)[0],vendB=vend.charAt(0).toUpperCase()+vend.slice(1).toLowerCase(),nmV=nm&&!/^\+?\d/.test(nm)?" "+nm.charAt(0).toUpperCase()+nm.slice(1).toLowerCase():"";
 const PQ={valor:["📏 Padrão 1 · Faixa de valor","Qual faixa de valor você está pensando em investir no seu iPhone hoje?"],data:["📏 Padrão 2 · Quando","Entendi, top! E você está pensando em fazer esse investimento agora ou mês que vem? Qual data fica melhor pra você?"],troca:["📏 Padrão 3 · Troca","Está pensando em dar algum aparelho na troca? Se sim, me conta o modelo, quantos GB e a saúde da bateria 😉"],pagamento:["📏 Padrão 4 · Pagamento","Entendi. E você está pensando em pagar à vista ou parcelado? Qual fica melhor pra você hoje?"]};
 const pd=s.padrao,ordem=["valor","data","troca","pagamento"],falta=pd?ordem.filter(k=>!pd[k]):ordem;
 const BOAS=["👋 Boas-vindas + 1ª pergunta","Oii"+nmV+"! Tudo bem? Que bom que você chamou 😊 Eu sou "+vendB+", da Miami Place, no Serramar Shopping. Pra eu te ajudar a achar o iPhone ideal: qual faixa de valor você está pensando em investir no seu iPhone hoje?"];
 const PAD=S.crmConvF==="pos"?[]:[...(!pd||pd.feitas===0?[BOAS]:[]),...falta.map(k=>PQ[k])];
 const L=[...(S.crmConvF==="pos"?[AVAL]:[]),...PAD.slice(0,1),...(s.mensagem?[["🤖 Resposta da IA",s.mensagem]]:[]),...(s.alternativas||[]).map(a=>["🤖 Outra opção",a]),...Object.values(S.danFav||{}).filter(x=>!x.cliente&&x.em!=="conversa"&&x.texto&&x.texto.length>8).slice(0,12).map(x=>["⭐ Exemplo da loja",x.texto]),...PAD.slice(1),...(S.crmConvF==="pos"?[]:[AVAL])];
 const p=document.createElement("div");p.id="c3Tpl";p.className="c3tpl";p.dataset.chat=String(C.id);p.innerHTML=L.length?L.map(([k,x])=>`<button type="button" data-c3usa="${esc(x)}"><small>${k}</small><span>${esc(x)}</span></button>`).join(""):'<div class="small muted" style="padding:10px">Sem respostas prontas para esta conversa ainda.</div>';
 t.closest(".c3barra").appendChild(p)});
// ===== NOME EDITÁVEL + CAMPOS DO CLIENTE (07/12) — servidor: api/dc.js op=contato / contato_salva (tabela crm_contato_extra) =====
// O nome que você editar vale na lista, no CRM e no quadro. Se ninguém editar, a IA põe o nome que o cliente disser ("meu nome é Vitor").
S.cext=S.cext||{};
const CEXT_NOTA="Notas";const CEXT_SUG=["E-mail","CPF","Cidade","iPhone atual","Bateria do atual","Aniversário","Forma de pagamento","Indicado por"];
function cextT8(tel){return String(tel||"").replace(/[^0-9]/g,"").slice(-8)}
async function cextSalva(k,corpo){const r=await fetch("/api/dc?op=contato_salva",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({tel:k},corpo))});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
function cextCarrega(k){if(k.length<8||S.cext[k])return;S.cext[k]={carr:1,campos:[]};fetch("/api/dc?op=contato&tel="+k,{credentials:"same-origin"}).then(r=>r.json()).then(j=>{S.cext[k]=Object.assign({campos:[]},j.error?{erro:j.error.message}:j)}).catch(e=>{S.cext[k]={erro:e.message,campos:[]}}).finally(()=>cextPinta(k))}
function cextPinta(k){document.querySelectorAll('[data-cextbox="'+k+'"]').forEach(b=>{b.outerHTML=cextHTML(k)})}
function cextHTML(tel){const k=cextT8(tel);if(k.length<8)return"";cextCarrega(k);const X=S.cext[k]||{campos:[]},L=X.campos||[],sug=CEXT_SUG.filter(n=>!L.some(c=>c.k===n));
 const nt=(L.find(c=>c.k===CEXT_NOTA)||{}).v||"";
 return`<div class="c3sec cext" data-cextbox="${k}"><div class="c3tit">📝 Notas do cliente <span class="small muted" style="font-weight:400">· a IA lê</span></div><textarea data-cextnota rows="4" maxlength="2000" placeholder="Ex.: quer o 17 Pro Max laranja, recebe dia 5, tem um 13 com tela trocada, mãe também quer…" style="width:100%;box-sizing:border-box;background:#101016!important;border:1px solid #2A2A30!important;border-radius:8px;color:#E4E4E7!important;-webkit-text-fill-color:#E4E4E7!important;padding:8px;font:inherit;font-size:.82rem;resize:vertical;margin-bottom:10px"${X.carr?" disabled":""}>${esc(nt)}</textarea><div class="c3tit">🗂 Campos do cliente</div>${X.carr?'<div class="small muted">Carregando…</div>':X.erro?'<div class="small" style="color:#F87171">'+esc(X.erro)+'</div>':L.map((c,i)=>c.k===CEXT_NOTA?"":`<div class="cextl"><b>${esc(c.k)}</b><input data-cextv="${i}" value="${esc(c.v)}" placeholder="preencher"><button type="button" data-cextx="${i}" title="Excluir este campo">×</button></div>`).join("")||'<div class="small muted">Nenhum campo ainda.</div>'}
 <div class="cextnovo"><input data-cextnk placeholder="Criar campo (ex.: CPF)" maxlength="40"><button type="button" data-cextadd>+ Campo</button></div>
 ${sug.length?`<div class="cextsug">${sug.slice(0,6).map(n=>`<button type="button" data-cextsug="${esc(n)}">+ ${esc(n)}</button>`).join("")}</div>`:""}</div>
 <style>.cextl{display:flex;align-items:center;gap:6px;margin-top:5px}.cextl b{flex:0 0 38%;font-size:.76rem;color:#A1A1AA;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cextl input,.cextnovo input{flex:1;min-width:0;background:#101016!important;border:1px solid #2A2A30!important;border-radius:8px;color:#E4E4E7!important;-webkit-text-fill-color:#E4E4E7!important;padding:6px 8px;font:inherit;font-size:.8rem}.cextl button{border:0!important;background:none!important;color:#7A7A82!important;font-size:1rem;cursor:pointer;padding:2px 6px}.cextl button:hover{color:#F87171!important}.cextnovo{display:flex;gap:6px;margin-top:8px}.cextnovo button,.cextsug button{border:1px dashed #3A3A42!important;background:#16161B!important;color:#C4C4CC!important;-webkit-text-fill-color:#C4C4CC!important;border-radius:8px;padding:5px 9px;font-size:.74rem;cursor:pointer;white-space:nowrap}.cextsug{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.cnome{cursor:pointer}.cnome .cnomelapis{opacity:.45;font-size:.8em;font-weight:400}.cnome:hover .cnomelapis{opacity:1}.cnomein{background:#101016;border:1px solid #6D7CFF;border-radius:8px;color:#fff;padding:4px 8px;font:inherit;font-weight:700;width:100%}</style>`}
function cextMuda(k,fn,txt,desfaz){const X=S.cext[k];if(!X)return;const antes=JSON.parse(JSON.stringify(X.campos||[]));fn(X.campos=X.campos||[]);cextPinta(k);
 cextSalva(k,{campos:X.campos}).then(()=>{if(txt){if(desfaz&&typeof rcBarraDesfaz==="function")rcBarraDesfaz(txt,()=>{X.campos=antes;cextPinta(k);cextSalva(k,{campos:antes}).catch(()=>{})});else toast(txt)}}).catch(e=>{X.campos=antes;cextPinta(k);toast("Não salvou: "+e.message)})}
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-cextadd],[data-cextsug],[data-cextx],[data-cnomeed]");if(!t)return;e.preventDefault();e.stopPropagation();
 if(t.hasAttribute("data-cnomeed")){const v=t.dataset.cnomenm||"";t.outerHTML='<input class="cnomein" data-cnomein="'+esc(t.dataset.cnomeed)+'" data-cnomeid="'+esc(t.dataset.cnomeid||"")+'" data-cnomeant="'+esc(v)+'" value="'+esc(v)+'" maxlength="80" placeholder="Nome do cliente">';const i=document.querySelector("[data-cnomein]");if(i){i.focus();i.select()}return}
 const box=t.closest("[data-cextbox]");if(!box)return;const k=box.dataset.cextbox;
 if(t.hasAttribute("data-cextx")){const i=+t.dataset.cextx,c=(S.cext[k].campos||[])[i];return cextMuda(k,L=>L.splice(i,1),"Campo "+(c?c.k:"")+" excluído",true)}
 const nm=t.hasAttribute("data-cextsug")?t.dataset.cextsug:((box.querySelector("[data-cextnk]")||{}).value||"").trim();if(!nm)return toast("Escreva o nome do campo");
 if((S.cext[k].campos||[]).some(c=>c.k.toLowerCase()===nm.toLowerCase()))return toast("Esse campo já existe");
 cextMuda(k,L=>L.push({k:nm.slice(0,40),v:""}),"");setTimeout(()=>{const b=document.querySelector('[data-cextbox="'+k+'"]'),ins=b&&b.querySelectorAll("[data-cextv]");if(ins&&ins.length)ins[ins.length-1].focus()},40)},true);
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.closest||!t.hasAttribute("data-cextnota"))return;const box=t.closest("[data-cextbox]"),k=box&&box.dataset.cextbox,X=k&&S.cext[k];if(!X)return;X.campos=X.campos||[];
 let c=X.campos.find(x=>x.k===CEXT_NOTA);const v=t.value.trim();if((c?c.v:"")===v)return;const ant=c?c.v:null;if(c)c.v=v;else X.campos.unshift(c={k:CEXT_NOTA,v});
 cextSalva(k,{campos:X.campos}).then(()=>{toast("✓ Notas salvas · o Copiloto vai reler");const b=document.getElementById("dCop");if(b&&b.dataset.dcopid&&typeof danCopNova==="function")danCopNova(b.dataset.dcopid)}).catch(er=>{if(ant==null)X.campos=X.campos.filter(x=>x!==c);else c.v=ant;toast("Não salvou: "+er.message)})});
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.closest||!t.hasAttribute("data-cextv"))return;const box=t.closest("[data-cextbox]"),k=box&&box.dataset.cextbox,X=k&&S.cext[k];if(!X)return;const c=(X.campos||[])[+t.dataset.cextv];if(!c||c.v===t.value.trim())return;
 const ant=c.v;c.v=t.value.trim();cextSalva(k,{campos:X.campos}).then(()=>toast("✓ "+c.k+" salvo")).catch(er=>{c.v=ant;cextPinta(k);toast("Não salvou: "+er.message)})});
document.addEventListener("keydown",e=>{const t=e.target;if(!t||!t.hasAttribute)return;if(t.hasAttribute("data-cextnk")&&e.key==="Enter"){e.preventDefault();const b=t.closest("[data-cextbox]"),a=b&&b.querySelector("[data-cextadd]");if(a)a.click()}
 if(t.hasAttribute("data-cnomein")){if(e.key==="Enter"){e.preventDefault();t.blur()}else if(e.key==="Escape"){t.dataset.cancela="1";t.blur()}}});
function cnomeHTML(C,tel){return`<b class="cnome" data-cnomeed="${esc(tel||"")}" data-cnomeid="${esc(C.id||"")}" data-cnomenm="${esc(C.nome||"")}" title="Toque para editar o nome">${esc(C.nome||"Cliente")} <span class="cnomelapis">✎</span></b>`}
// troca o nome em todo lugar da tela que mostra essa conversa
function cnomeAplica(id,tel,nome){const k=cextT8(tel),bate=o=>o&&typeof o==="object"&&(o.id===id||(k.length===8&&cextT8(o.tel||o.contactId)===k));
 const anda=(o,d)=>{if(!o||typeof o!=="object"||d>4)return;if(Array.isArray(o)){o.forEach(x=>{if(bate(x)){if("name" in x)x.name=nome;if("contactName" in x)x.contactName=nome;if("nome" in x)x.nome=nome}else anda(x,d+1)})}else for(const v of Object.values(o))anda(v,d+1)};
 if(S.crmChat&&bate(S.crmChat))S.crmChat.nome=nome;if(S.dan&&S.dan.det&&(S.dan.det.id===id||bate({tel:S.dan.det.telCard})))S.dan.det.nomeCard=nome;anda(S.dc,0);anda(S.wq&&S.wq.d,0)}
document.addEventListener("focusout",e=>{const t=e.target;if(!t||!t.hasAttribute||!t.hasAttribute("data-cnomein"))return;const tel=t.dataset.cnomein,id=t.dataset.cnomeid,k=cextT8(tel),nome=t.value.replace(/\s+/g," ").trim();
 if(t.dataset.cancela||k.length<8){render();return}const ant=t.dataset.cnomeant||"";if(nome===ant){render();return}
 cnomeAplica(id,tel,nome||ant);render();cextSalva(k,{nome}).then(()=>{if(typeof rcBarraDesfaz==="function")rcBarraDesfaz(nome?"Nome mudado para "+nome:"Nome voltou ao do WhatsApp",()=>{cnomeAplica(id,tel,ant);render();cextSalva(k,{nome:ant}).catch(()=>{})});else toast("✓ Nome salvo")}).catch(er=>{cnomeAplica(id,tel,ant);render();toast("Não salvou: "+er.message)})});
// coluna da direita
function c3Detalhes(C){if(!C)return`<div class="c3vazio">Escolha uma conversa para ver os detalhes.</div>`;const s=(S.iaSug||{})[C.id]||{},w=String(C.id).startsWith("w:"),g=String(C.id).startsWith("g:");
 const tel=C.tel||C.contactId||"",cor=C3_COR[s.fase]||"#929299",M=(S.dc.chat||{}).msgs||[];
 const sec=(t,h)=>h?`<div class="c3sec"><div class="c3tit">${t}</div>${h}</div>`:"";
 const etapa=s.fase?C3_ETAPAS.map((e,k)=>{const i=C3_ETAPAS.findIndex(x=>x[1].includes(s.fase)),feito=i>=0&&k<i,atual=k===i;return`<div class="c3v${feito?" ok":""}${atual?" on":""}"><span class="c3bol">${feito?"✓":atual?"●":""}</span><div><b>${e[0]}</b>${atual&&s.conselho?`<div class="small muted">${esc(s.conselho)}</div><span class="c3chip" style="color:#60A5FA;border-color:#60A5FA55;background:#60A5FA18">Etapa atual</span>`:""}</div></div>`}).join("")+(s.fase==="perdido"?'<div class="c3v on"><span class="c3bol" style="border-color:#EF4444;color:#EF4444">✕</span><div><b style="color:#EF4444">Perdido</b></div></div>':""):"";
 const linha=[M.length?["Primeira mensagem",M[0].createdAt]:null,M.length?["Última mensagem",M[M.length-1].createdAt]:null,s.analisado_em?["Lida pela IA",s.analisado_em]:null].filter(Boolean).map(([k,d])=>`<div class="c3tl"><span>${k}</span><b>${new Date(d).toLocaleString("pt-BR",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</b></div>`).join("")
  +((s.historico||[]).slice(0,6).map(h=>`<div class="c3tl"><span>→ ${esc(h.fase)}${h.objecao?" · "+esc(h.objecao):""}</span><b>${new Date(h.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</b></div>`).join(""));
 return`<div class="c3cab"><span>Detalhes</span></div>
  <div class="c3quem">${avatar(C.nome||"?",C.foto,"")}<div>${cnomeHTML(C,tel)}<small>${esc(tel?fone(tel):"")}</small></div></div>
  <div class="c3chips">${s.faseNome?`<span class="c3chip" style="color:${cor};border-color:${cor}55;background:${cor}18">${esc(s.faseNome)}</span>`:""}${s.temperatura?`<span class="c3chip" style="color:${IA_TEMP[s.temperatura]};border-color:${IA_TEMP[s.temperatura]}55;background:${IA_TEMP[s.temperatura]}18">${s.temperatura==="quente"?"🔥 ":""}${esc(s.temperatura)}</span>`:""}</div>
  ${g?"":tagBox(C)}
  <div class="c3bts">${C.lead||tel?'<button type="button" class="ghost sm" data-crm="chatficha">↗ Página completa</button>':""}${!g?'<button type="button" class="ghost sm" data-iareler>🔄 Reler IA</button>':""}</div>
  ${s.resumo?`<div class="c3resumo"><div class="c3tit">✦ Resumo IA</div>${esc(s.resumo)}</div>`:""}
  <div class="c3info"><div>👤 <b id="c3quem">${esc(quemAtende(C)||"Sem vendedor")}</b><small>vendedor</small></div><div>🟢 <b>${w?"99794-8428":g?"Grupo":"99710-7799"}</b><small>WhatsApp</small></div></div>
  ${g?"":iaSugHTML(C)}
  ${g?"":cextHTML(tel)}
  ${sec("Etapa do funil",etapa)}${sec("Linha do tempo",linha)}`}
const C3_CSS=`<style>
#dianaConteudo:has(>.c3){padding:2px 4px 4px!important}
.c3{border-radius:10px!important}
.c3{display:grid;grid-template-columns:330px minmax(0,1fr) 340px;height:calc(100vh - 200px);min-height:520px;border:1px solid #232328;border-radius:14px;overflow:hidden;background:#0F0F13}
.c3>section{min-width:0;display:flex;flex-direction:column;overflow:hidden}.c3l{border-right:1px solid #232328}.c3r{border-left:1px solid #232328;overflow-y:auto!important;padding:0 14px 14px;display:block!important}
.c3l .c3top{padding:12px 12px 0}.c3l .c3top h3{margin:0 0 10px;font-size:1rem}.c3l #convLista{flex:1;overflow-y:auto;padding:0 8px 8px}.c3l .convbusca,.c3l .lseg,.c3l .row{margin-left:12px!important;margin-right:12px!important}.c3l #exBt{margin:0 12px 8px!important}
.c3stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}.c3st{background:#16161B;border:1px solid #26262C;border-radius:10px;padding:8px;text-align:center}.c3st b{display:block;font-size:1.05rem}.c3st small{color:#8A8A92;font-size:.68rem}
.c3 .convitem{border-radius:10px!important;padding:9px 10px!important}.c3 .convitem.c3sel{background:#1B1E33!important;box-shadow:inset 3px 0 0 #6D7CFF}
.c3chip{display:inline-block;align-self:flex-start;width:auto!important;font-size:.66rem;font-weight:700;border:1px solid;border-radius:6px;padding:1px 6px;margin:3px 6px 0 0}
.c3m .chattopo{position:static!important;margin:0!important;border-radius:0!important;padding:10px 14px!important;background:#121216!important;border-bottom:1px solid #232328}
.c3m .crmchat.full{flex:1 1 auto!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;border-radius:0!important;padding:10px 16px!important}
.c3m .crmenvia{position:static!important;margin:0!important;border-radius:0!important;padding:10px 12px!important;background:#121216!important;border-top:0}
.c3etapas{display:flex;align-items:flex-start;gap:4px;padding:10px 16px;border-bottom:1px solid #232328;background:#101014}.c3et{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:60px;text-align:center}.c3et small{font-size:.64rem;color:#7A7A82}.c3et.on small{color:#8EA2FF;font-weight:700}
.c3lin{flex:1;height:2px;background:#2A2A32;margin-top:9px}.c3bol{width:18px;height:18px;border-radius:50%;border:2px solid #34343C;display:inline-flex;align-items:center;justify-content:center;font-size:.6rem;color:#fff;flex:none}.c3et.ok .c3bol,.c3v.ok .c3bol{background:#4F63E7;border-color:#4F63E7}.c3et.on .c3bol,.c3v.on .c3bol{border-color:#8EA2FF;color:#8EA2FF}
.c3abas{display:flex;gap:6px;margin:0 0 10px}.c3abas button.on{border-color:#E5B94F!important;color:#FFD978!important}.c3perd{color:#EF4444;font-weight:700;font-size:.72rem;margin:2px 0 0 8px;white-space:nowrap}
.c3barra{position:relative;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 14px;border-top:1px solid #232328;background:#121216;font-size:.74rem}
.c3tpl{position:absolute;bottom:100%;right:10px;width:380px;max-height:340px;overflow-y:auto;background:#17171C;border:1px solid #2E2E36;border-radius:12px;box-shadow:0 12px 30px #000a;z-index:50;padding:6px}.c3tpl button{display:block;width:100%;text-align:left;background:none!important;border:0!important;border-radius:8px!important;padding:8px!important;color:#E4E4E7!important}.c3tpl button:hover{background:#22222A!important}.c3tpl small{display:block;color:#8A8A92;font-size:.66rem}
.c3cab{position:sticky;top:0;background:#0F0F13;padding:12px 0;font-weight:700;border-bottom:1px solid #232328;margin:0 -14px 12px;padding-left:14px;z-index:2}
.c3quem{display:flex;gap:10px;align-items:center}.c3quem b{display:block}.c3quem small{color:#8A8A92}.c3chips{margin:8px 0}.c3bts{display:flex;gap:6px;margin:6px 0 10px}.c3bts button{flex:1}
.c3resumo{background:#141419;border:1px solid #26262C;border-radius:10px;padding:10px;font-size:.8rem;color:#D4D4D8;margin-bottom:10px}.c3tit{font-size:.64rem;letter-spacing:.07em;text-transform:uppercase;color:#7A7A82;font-weight:700;margin-bottom:6px}
.c3info{display:grid;gap:6px;margin-bottom:10px}.c3info>div{background:#141419;border:1px solid #26262C;border-radius:10px;padding:8px 10px;font-size:.8rem}.c3info small{display:block;color:#7A7A82;font-size:.68rem}
.c3sec{margin-top:14px}.c3v{display:flex;gap:10px;align-items:flex-start;padding:5px 0;font-size:.8rem}.c3v b{font-weight:600}.c3v.on b{color:#8EA2FF}
.c3tl{display:flex;justify-content:space-between;gap:8px;font-size:.74rem;color:#A1A1AA;padding:3px 0}.c3tl b{color:#D4D4D8;font-weight:500;white-space:nowrap}
.c3vazio{display:flex;flex:1;align-items:center;justify-content:center;color:#6B6B73;font-size:.9rem;text-align:center;padding:20px}
.c3l .c3top{padding:10px 10px 0!important}.c3l .c3top h3{font-size:.95rem!important;margin:0 0 8px!important}
.c3stats{gap:5px!important;margin-bottom:8px!important}.c3st{padding:5px 4px!important;border-radius:8px!important}.c3st b{font-size:.92rem!important}.c3st small{font-size:.62rem!important}
.c3l #exBt{margin:0 10px 6px!important;padding:4px 10px!important;font-size:.74rem!important;min-height:0!important;height:auto!important}
.c3l .convbusca{margin:0 10px 6px!important;height:34px!important;min-height:0!important;border-radius:8px!important}.c3l .convbusca input{height:32px!important;font-size:.8rem!important;padding:0 8px!important;border:0!important;background:transparent!important}
.c3l .lseg{margin:0 10px 6px!important;height:32px!important;min-height:0!important;padding:2px!important;border-radius:8px!important;box-shadow:none!important}.c3l .lseg button{font-size:.76rem!important;padding:4px 6px!important;min-height:0!important;height:28px!important}.c3l .lsegb{border-radius:6px!important}
.c3l .row.sp{display:none!important}
.c3l #convLista{padding:0!important;border-top:1px solid #232328;display:block!important}#dianaConteudo{position:relative;padding-top:14px!important}.c3abas{position:absolute;top:14px;right:28px;margin:0!important;z-index:3}.c3abas button{padding:4px 10px!important;font-size:.76rem!important;min-height:0!important}
.c3 .convitem{border-radius:0!important;padding:8px 10px!important;gap:9px!important;background:transparent!important;border:0!important;border-bottom:1px solid #1C1C21!important;box-shadow:none!important;margin:0!important;flex:none!important;height:auto!important}
.c3 .convitem:hover{background:#16161B!important}.c3 .convitem .avatar,.c3 .convitem [class*=av]{width:34px!important;height:34px!important;min-width:34px!important;font-size:.8rem!important}
.c3 .convtx{gap:1px!important}.c3 .convl1 b{font-size:.82rem!important}.c3 .convl1 small{font-size:.66rem!important}.c3 .crmprev{font-size:.74rem!important}.c3 .convtx>small{font-size:.66rem!important}
.c3 .convorg{font-size:.62rem!important;padding:0 5px!important;margin:2px 0 0!important;display:inline-block!important;align-self:flex-start;max-width:100%}
.c3 .c3chip{font-size:.6rem!important;padding:0 5px!important;margin:2px 4px 0 0!important}
.c3 #iaSug{border:1px solid #26262C!important;background:#141419!important}
/* o campo de escrever fica DENTRO da conversa (as regras do celular "teclado aberto" prendiam ele embaixo da tela inteira) */
body.chatcheio.teclado .c3m .crmchat.full~.crmenvia,body.teclado .c3m .crmchat.full~.crmenvia,body.chatcheio .c3m .crmenvia,.c3 .c3m .crmenvia{position:static!important;left:auto!important;right:auto!important;bottom:auto!important;width:auto!important;margin:0!important;z-index:auto!important;transform:none!important}
/* botão Imprimir/PDF some nas Conversas (ficava por cima dos Detalhes) */
#btnImprime{display:none!important}
/* TELA LIMPA nas Conversas: topo sem sino/empresa/plano/perfil, busca menor; abas, contagem, cabeçalho do contato e etapas menores */
header:has(.dbusca){height:44px!important;padding:0 14px!important}
header:has(.dbusca) [aria-label="Notificações"],header:has(.dbusca) .dempresa,header:has(.dbusca) .dplanochip,header:has(.dbusca) .dperfil{display:none!important}
header:has(.dbusca) .dbusca{max-width:380px!important}header:has(.dbusca) .dbusca input{height:30px!important;font-size:.78rem!important;border-radius:8px!important}
#dianaConteudo{padding-top:8px!important}#dianaConteudo>div[data-noprint]{margin-bottom:8px!important}#dianaConteudo>div[data-noprint] [data-ddnav]{padding:3px 10px!important;font-size:.74rem!important}
.c3abas{top:8px!important}.c3abas button{padding:2px 9px!important;font-size:.72rem!important;min-height:0!important;height:26px!important}
.c3l .c3top{padding:6px 8px 0!important}.c3l .c3top h3{font-size:.84rem!important;margin:0 0 5px!important}
.c3stats{gap:4px!important;margin-bottom:5px!important}.c3st{padding:3px 2px!important;border-radius:6px!important;display:flex;align-items:baseline;justify-content:center;gap:4px}.c3st b{font-size:.8rem!important;display:inline!important}.c3st small{font-size:.58rem!important}
.c3l #exBt{margin:0 8px 5px!important;padding:2px 8px!important;font-size:.68rem!important;height:24px!important}
.c3m .chattopo{padding:5px 10px!important}.c3m .chattopo .avatar,.c3m .chattopo [class*=av]{width:30px!important;height:30px!important;min-width:30px!important;font-size:.75rem!important}.c3m .chattopo b{font-size:.84rem!important}.c3m .chattopo small{display:none!important}.c3m .chattopo button{min-height:0!important;padding:3px 8px!important}
.c3etapas{padding:4px 10px!important}.c3et{min-width:44px!important;gap:1px!important}.c3et small{font-size:.56rem!important}.c3bol{width:13px!important;height:13px!important;font-size:.5rem!important;border-width:1.5px!important}.c3lin{margin-top:6px!important}
.c3barra{padding:4px 10px!important;font-size:.68rem!important}.c3barra button{padding:2px 8px!important;font-size:.7rem!important;min-height:0!important}
.c3cab{padding:8px 0 8px 14px!important;margin-bottom:8px!important;font-size:.88rem}
</style>`;
function c3HTML(){S._c3=true;c3BuscaFases();const C=S.crmChat;let meio;
 try{meio=C?crmChatView():`<div class="c3vazio">💬<br>Escolha uma conversa à esquerda.</div>`}finally{}
 const lista=crmConversas().replace(/<div class="convbusca">/,'<div class="convbusca">');
 const abas=MP_DIANA?"":`<div class="c3abas">${SITE_CRM_MENU.map(x=>`<button type="button" class="ghost sm${x[0]===(S.crmSub||"conversas")?" on":""}" data-crmsite="${esc(x[0])}">${esc(x[1])}</button>`).join("")}</div>`;
 const h=`${C3_CSS}${abas}<div class="c3"><section class="c3l"><div class="c3top"><h3>Conversas</h3>${c3StatsHTML()}</div>${lista}</section><section class="c3m">${meio}</section><section class="c3r">${c3Detalhes(C)}</section></div>`;
 S._c3=false;return h}
{const _v=VIEWS.crm;VIEWS.crm=()=>{if(c3Ativo()){siteHashSync();return dianaShell("atendimento",c3HTML())}return _v()}}
// marca a conversa aberta na lista e redesenha ao mudar o tamanho da janela (3 colunas ⇄ normal)
let c3MoQ=false;new MutationObserver(()=>{if(c3MoQ||!c3Ativo())return;c3MoQ=true;requestAnimationFrame(()=>{c3MoQ=false;c3Marca()})}).observe(document.getElementById("main")||document.body,{childList:true,subtree:true});
function c3Marca(){const g=document.querySelector(".c3");if(g){const h=Math.max(480,Math.floor(innerHeight-g.getBoundingClientRect().top-4));if(g.style.height!==h+"px")g.style.height=h+"px"}const id=S.crmChat&&String(S.crmChat.id);document.querySelectorAll(".c3 .convitem").forEach(b=>{const on=b.dataset.chat===id;if(b.classList.contains("c3sel")!==on)b.classList.toggle("c3sel",on)})}
let c3Era=null;addEventListener("resize",()=>{const g=document.querySelector(".c3");if(g)g.style.height=Math.max(480,Math.floor(innerHeight-g.getBoundingClientRect().top-4))+"px";const a=matchMedia("(min-width:1200px)").matches;if(c3Era!==null&&a!==c3Era&&S.tab==="crm")render(true);c3Era=a});
// computador: Enter envia, Shift+Enter pula linha (como no WhatsApp Web). Só no campo do chat.
document.addEventListener("keydown",e=>{if(!e.target||e.target.id!=="chatMsg"||e.key!=="Enter"||e.shiftKey||e.isComposing||!matchMedia("(pointer:fine)").matches)return;e.preventDefault();const b=document.querySelector('[data-crm="chatenviar"]');if(b)b.click()});

// TEXTO PRONTO É DA CONVERSA ABERTA (27/11): ao trocar de conversa, texto pronto (não digitado) de outra conversa sai da caixa
document.addEventListener("click",()=>setTimeout(()=>{const C0=S.crmChat,pt=document.getElementById("c3Tpl");if(pt&&C0&&pt.dataset.chat&&pt.dataset.chat!==String(C0.id))pt.remove();const bn=document.querySelector("[data-c3tpl].iaNova");if(bn&&C0&&S.iaNovaId&&String(S.iaNovaId)!==String(C0.id))bn.classList.remove("iaNova");const ta=document.getElementById("chatMsg"),C=S.crmChat;if(!ta||!C)return;const k=String(C.id);
 if(ta.dataset.pre==="1"&&ta.dataset.prc&&ta.dataset.prc!==k){ta.value="";delete ta.dataset.pre;delete ta.dataset.prk;delete ta.dataset.prc;ta.dispatchEvent(new Event("input",{bubbles:true}));try{ta.style.height=""}catch(_){}}},60),true);
// ALTURA REAL DA TELA (03/12, print do PWA no iPhone: sobrava faixa preta embaixo logo ao abrir o app — o iOS informa a altura menor na partida e só corrige depois).
// Mede de novo na partida, ao voltar para o app, ao girar e ao mexer na barra; no app instalado usa a altura inteira da tela do aparelho.
function appAltura(){try{const standalone=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
  let h=Math.max(innerHeight||0,(window.visualViewport&&visualViewport.height)||0);/* só a altura que o iOS realmente mostra (antes eu forçava a altura da tela inteira e a caixa de escrever ficava cortada embaixo) */
  const pr=document.createElement("div");pr.style.cssText="position:fixed;top:0;left:0;width:1px;height:1px;visibility:hidden;padding-top:env(safe-area-inset-top,0px)";document.body.appendChild(pr);const real=parseFloat(getComputedStyle(pr).paddingTop)||0;pr.remove();
  /* topo: no app instalado o iOS às vezes informa área segura 0 e o cabeçalho fica atrás do relógio → se der 0, usa a medida do aparelho */
  document.documentElement.style.setProperty("--sat",real>0?real+"px":(standalone&&/iPhone/.test(navigator.userAgent)&&matchMedia("(orientation:portrait)").matches?(screen.height>=852?59:47)+"px":"0px"));
  if(h>200)document.documentElement.style.setProperty("--appH",Math.round(h)+"px")}catch(_){}}
appAltura();[0,150,500,1200,2500].forEach(t=>setTimeout(appAltura,t));
["resize","orientationchange","pageshow","focus","visibilitychange"].forEach(ev=>addEventListener(ev,()=>{appAltura();setTimeout(appAltura,300)}));

document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-wmais]");if(!b)return;e.preventDefault();const m=document.querySelector("[data-c3mid]");if(m)m.click()});

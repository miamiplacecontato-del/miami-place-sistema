// TROCA DE CONTATO FLUIDA: cada conversa aberta fica guardada na memória (S.msgCache) — ao voltar nela abre na hora,
// sem "Abrindo a conversa…", e atualiza por trás. Passar o mouse num contato já adianta o download das mensagens.
// A rolagem vai para o fim e continua no fim enquanto as fotos carregam (antes a conversa "pulava").
S.msgCache=S.msgCache||{};
{const _abre=abreChat;
 abreChat=function(C){const id=String(C&&C.id||""),cache=S.msgCache[id];
  if(!cache||/^g:/.test(id))return _abre(C);
  S.crmChat=C;S.dc.chat={id:C.id,msgs:cache,rolar:true};S.dc.rolarChat=true;
  history.pushState({gsChat:C.id},"",location.hash||"#crm");render(true);
  requestAnimationFrame(()=>requestAnimationFrame(()=>chatFim(id)));
  setTimeout(()=>{if(S.crmChat&&String(S.crmChat.id)===id)dcChat(true)},60)}}
// leva a conversa para o fim e segura no fim enquanto as imagens terminam de carregar
function chatFim(id){const cb=document.getElementById("chatBox");if(!cb||!S.crmChat||String(S.crmChat.id)!==id)return;
  const fim=()=>{if(S.dc.chat&&S.dc.chat.noFim===false)return;cb.scrollTop=cb.scrollHeight};fim();
  cb.querySelectorAll("img").forEach(x=>{if(!x.complete)x.addEventListener("load",fim,{once:true})});setTimeout(fim,250)}
// mouse parado em cima do contato por 0,25 s → baixa as mensagens antes do clique (no máximo 10 por minuto, para não estourar o DataCrazy)
{let tm=null,ult=[];const busca=new Set();
 document.addEventListener("mouseover",e=>{const it=e.target.closest&&e.target.closest(".convitem[data-chat]");clearTimeout(tm);if(!it)return;
  const id=it.dataset.chat;if(!id||S.msgCache[id]||busca.has(id)||/^g:/.test(id))return;
  tm=setTimeout(async()=>{const ag=Date.now();ult=ult.filter(t=>ag-t<60000);if(ult.length>=10)return;ult.push(ag);busca.add(id);
   try{const m=await dcDireto(id.startsWith("w:")?"op=wmsgs&chat="+encodeURIComponent(id):"op=msgs&id="+encodeURIComponent(id));if(Array.isArray(m)&&!S.msgCache[id])S.msgCache[id]=m.slice().reverse()}catch(_){}busca.delete(id)},250)},{passive:true})}
// BOLINHA DE NÃO LIDAS: abriu a conversa e viu a última mensagem → a bolinha some (fica guardado neste aparelho).
// Chegou mensagem nova depois disso → a bolinha volta.
S.vistos=(()=>{try{return JSON.parse(localStorage.getItem("gs_vistos")||"{}")}catch(_){return{}}})();
function convVisto(c){const id=String(c&&c.id||""),v=Math.max(S.vistos[id]||0,Date.parse(c&&c.lidaEm||0)||0);if(!v)return false; /* lidaEm = "Marcar como lida" da equipe (09/12) */const u=Date.parse(c.lastMessageDate||c.ultimaEm||c.ult||0);return !u||v>=u}
function marcaVisto(id){id=String(id||"");if(!id)return;const ch=S.dc&&S.dc.chat,M=ch&&ch.id===id&&ch.msgs||[],u=M.length?Date.parse(M[M.length-1].createdAt):Date.now();
  const novo=Math.max(u,Date.now()-5000);if((S.vistos[id]||0)>=novo)return;S.vistos[id]=novo;
  try{const ks=Object.keys(S.vistos);if(ks.length>800)ks.sort((a,b)=>S.vistos[a]-S.vistos[b]).slice(0,200).forEach(k=>delete S.vistos[k]);localStorage.setItem("gs_vistos",JSON.stringify(S.vistos))}catch(_){}
  if(S.dc&&S.dc.naoLidas&&S.dc.naoLidas[id])S.dc.naoLidas[id]=0;
  document.querySelectorAll('.convitem[data-chat="'+id.replace(/"/g,"")+'"] .wabadge').forEach(b=>b.remove())}
{const _cp=chatPinta;chatPinta=function(){const r=_cp.apply(this,arguments);if(r&&S.crmChat&&!document.hidden)marcaVisto(S.crmChat.id);return r}}
{const _ab=abreChat;abreChat=function(C){const r=_ab.apply(this,arguments);if(C&&C.id)setTimeout(()=>marcaVisto(C.id),300);return r}}
// COPILOTO AO VIVO: cada mensagem nova do cliente (com a conversa aberta) → a IA relê na hora (espera 6 s para juntar
// mensagens em sequência). A resposta nova entra no 📋 Template (com ✨) e já vem escrita na caixa se ela estiver vazia.
S.iaAuto={};
function iaAutoVer(C,ch){if(!C||!ch||!ch.msgs||!ch.msgs.length||/^g:/.test(String(C.id)))return;const u=ch.msgs[ch.msgs.length-1];const espera=u.received?3000:10000;
  const id=String(C.id),q=u.createdAt;const sug=(S.iaSug||{})[C.id];
  if(sug&&sug.ultima_msg&&Date.parse(sug.ultima_msg)>=Date.parse(q)-1500)return; // já é a resposta para essa mensagem
  if(S.iaAuto[id]&&S.iaAuto[id].q===q)return;clearTimeout((S.iaAuto[id]||{}).tm);
  if(sug&&u.received)iaBusca(C,true); // 27/12: sugestão guardada na tela é velha → pega a que o servidor já preparou
  S.iaAuto[id]={q,tm:setTimeout(()=>iaAutoRoda(C,q),espera)};iaAutoBotao(true)}
async function iaAutoRoda(C,q){const id=String(C.id);if(!S.crmChat||String(S.crmChat.id)!==id){iaAutoBotao(false);return}
  try{const r=await fetch("/api/ads?op=ia_auto",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,nome:C.nome||"",tel:C.tel||"",ate:q})});const j=await r.json().catch(()=>({}));
    if(j&&j.tem&&q&&j.ultima_msg&&Date.parse(j.ultima_msg)<Date.parse(q)-1500){const tn=(S.iaAuto[id]&&S.iaAuto[id].tn)||0;if(tn<3&&S.iaAuto[id]){S.iaAuto[id].tn=tn+1;setTimeout(()=>{if(S.crmChat&&String(S.crmChat.id)===id&&S.iaAuto[id]&&S.iaAuto[id].q===q)iaAutoRoda(C,q)},6000);return}}
    if(j&&j.tem){S.iaSug[C.id]=iaComNome(j);if(!S.crmChat||String(S.crmChat.id)!==id){iaAutoBotao(false);return}try{preResposta(C,S.dc.chat)}catch(_){}const r3=document.querySelector(".c3r");if(r3&&typeof c3Detalhes==="function"){const y=r3.scrollTop;morfaHTML(r3,c3Detalhes(C));r3.scrollTop=y}
      const b=document.getElementById("iaSug");if(b&&typeof iaSugHTML==="function")b.outerHTML=iaSugHTML(C);
      const p=document.getElementById("c3Tpl"),bt=document.querySelector("[data-c3tpl]");if(p&&bt){p.remove();bt.click()}else if(bt){bt.classList.add("iaNova");S.iaNovaId=id}}
    else if(j&&j.pulou)setTimeout(()=>{if(S.crmChat&&String(S.crmChat.id)===id&&S.iaAuto[id]&&S.iaAuto[id].q===q)iaAutoRoda(C,q);else iaBusca(C,true)},9000)}catch(_){}iaAutoBotao(false)}
function iaAutoBotao(on){S.iaPensaId=on&&S.crmChat?String(S.crmChat.id):null;const bt=document.querySelector("[data-c3tpl]");if(!bt)return;bt.classList.toggle("iaPensa",!!on)}
{const _cp2=chatPinta;chatPinta=function(){const r=_cp2.apply(this,arguments);try{if(r)iaAutoVer(S.crmChat,S.dc.chat)}catch(_){}return r}}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-c3tpl]");if(b){b.classList.remove("iaNova");S.iaNovaId=null}},true);
// o redesenho da tela mantém o "pensando…" e o "✨ nova" no botão Template
{const _b=c3Barra;c3Barra=function(C){const h=_b.apply(this,arguments),id=C&&String(C.id),cl=(S.iaPensaId===id?" iaPensa":"")+(S.iaNovaId===id?" iaNova":"");return cl?h.replace('class="ghost sm" data-c3tpl','class="ghost sm'+cl+'" data-c3tpl'):h}}
(()=>{const st=document.createElement("style");st.textContent='[data-c3tpl].iaPensa::after{content:" 🤖 pensando…";color:#A78BFA}[data-c3tpl].iaNova{border-color:#A78BFA!important;box-shadow:0 0 0 2px #A78BFA55}[data-c3tpl].iaNova::after{content:" ✨ nova";color:#C4B5FD}';document.head.appendChild(st)})();
// PRÉ-CARREGADO: as 15 conversas do topo da lista são baixadas por trás (1 a cada 5 s, para não estourar o limite do DataCrazy).
// Abrir qualquer uma delas é instantâneo; a versão nova chega por trás e só as mensagens novas entram na tela.
siVivo(async()=>{if(document.visibilityState!=="visible"||!document.getElementById("convLista")||S._preCarr)return;const C=S.dc&&S.dc.conv;if(!C||!C.lista)return;
  const alvo=C.lista.slice(0,15).find(c=>c&&c.id&&!c.grupo&&!/^g:/.test(String(c.id))&&!S.msgCache[c.id]);if(!alvo)return;S._preCarr=true;const id=String(alvo.id);
  try{const m=await dcDireto(id.startsWith("w:")?"op=wmsgs&chat="+encodeURIComponent(id):"op=msgs&id="+encodeURIComponent(id));if(Array.isArray(m)&&!S.msgCache[id])S.msgCache[id]=m.slice().reverse()}catch(_){}S._preCarr=false},5000);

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
function convVisto(c){const id=String(c&&c.id||""),v=S.vistos[id];if(!v)return false;const u=Date.parse(c.lastMessageDate||c.ultimaEm||c.ult||0);return !u||v>=u}
function marcaVisto(id){id=String(id||"");if(!id)return;const ch=S.dc&&S.dc.chat,M=ch&&ch.id===id&&ch.msgs||[],u=M.length?Date.parse(M[M.length-1].createdAt):Date.now();
  const novo=Math.max(u,Date.now()-5000);if((S.vistos[id]||0)>=novo)return;S.vistos[id]=novo;
  try{const ks=Object.keys(S.vistos);if(ks.length>800)ks.sort((a,b)=>S.vistos[a]-S.vistos[b]).slice(0,200).forEach(k=>delete S.vistos[k]);localStorage.setItem("gs_vistos",JSON.stringify(S.vistos))}catch(_){}
  if(S.dc&&S.dc.naoLidas&&S.dc.naoLidas[id])S.dc.naoLidas[id]=0;
  document.querySelectorAll('.convitem[data-chat="'+id.replace(/"/g,"")+'"] .wabadge').forEach(b=>b.remove())}
{const _cp=chatPinta;chatPinta=function(){const r=_cp.apply(this,arguments);if(r&&S.crmChat&&!document.hidden)marcaVisto(S.crmChat.id);return r}}
{const _ab=abreChat;abreChat=function(C){const r=_ab.apply(this,arguments);if(C&&C.id)setTimeout(()=>marcaVisto(C.id),300);return r}}

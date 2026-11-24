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

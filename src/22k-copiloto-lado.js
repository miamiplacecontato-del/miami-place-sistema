// 04/12/2026 — COPILOTO DE LADO no celular (pedido do Paulo): embaixo do nome fica só o progresso do lead;
// o Copiloto e as informações da conversa ficam num painel que sai da DIREITA: puxa a barrinha da lateral (ou toca nela).
// "Usar" coloca a resposta no campo e já abre o teclado; "Enviar" manda e fecha o painel.
function wLadoHTML(C){if(!C||/^g:/.test(String(C.id)))return"";S.iaAberto=true;if(S._wLadoC!==C.id){S._wLadoC=C.id;document.body.classList.remove("wladoab")}
  return`<button type="button" class="wpuxa" data-wlado aria-label="Abrir o Copiloto"><span></span></button>
  <div class="wladofundo" data-wladofecha></div>
  <aside class="wlado" id="wLado" aria-label="Copiloto"><div class="wladotop"><b>🤖 Copiloto</b><small>sobre esta conversa</small><button type="button" class="wladox" data-wladofecha aria-label="Fechar">✕</button></div>
  ${iaSugHTML(C)||'<div id="iaSug"></div>'}<div class="wladovazio">A IA ainda está lendo a conversa…</div></aside>`}
function wLado(abre){document.body.classList.toggle("wladoab",abre);if(abre&&typeof tique==="function")tique()}
document.addEventListener("click",e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest("[data-wlado]")){e.preventDefault();wLado(!document.body.classList.contains("wladoab"));return}
  if(t.closest("[data-wladofecha]")){e.preventDefault();wLado(false);return}
  if(t.closest("#wLado [data-iausa]")){setTimeout(()=>{wLado(false);const ta=document.getElementById("chatMsg");if(ta){ta.focus();try{ta.setSelectionRange(ta.value.length,ta.value.length)}catch(_){}}},60);return}
  if(t.closest("#wLado [data-iaenvia]"))setTimeout(()=>wLado(false),60)});
// gesto: puxar da borda direita da conversa para a esquerda abre; puxar o painel para a direita fecha
(function(){let x0=null,y0=0,modo="";
  addEventListener("touchstart",e=>{if(!document.body.classList.contains("chatcheio")||!document.getElementById("wLado"))return;const p=e.touches[0];
    const ab=document.body.classList.contains("wladoab");if(ab&&e.target.closest&&e.target.closest("#wLado,.wladofundo")){x0=p.clientX;y0=p.clientY;modo="fecha"}
    else if(!ab&&(p.clientX>innerWidth-28||(e.target.closest&&e.target.closest(".wpuxa")))){x0=p.clientX;y0=p.clientY;modo="abre"}else x0=null},{passive:true});
  addEventListener("touchend",e=>{if(x0===null)return;const p=e.changedTouches[0],dx=p.clientX-x0,dy=Math.abs(p.clientY-y0);x0=null;if(dy>Math.abs(dx))return;
    if(modo==="abre"&&dx<-40)wLado(true);else if(modo==="fecha"&&dx>60)wLado(false)},{passive:true});
})();
// sair da conversa fecha o painel
addEventListener("hashchange",()=>wLado(false));

// 04/12/2026 — ANIMAÇÕES DO APP DA GERÊNCIA NO CRM DO CELULAR (pedido do Paulo: "as mesmas animações do app da gerência")
// 1) troca de tela deslizando: lista → conversa → ficha entra pela direita; voltar entra pela esquerda (mesmo entraDir/entraEsq da Gerência)
// 2) vibração do iPhone no menu de baixo (mesmo interruptor invisível "hap" da Gerência)
// 3) o resto é CSS (fim do 01-estilo.css): aperto com quique, folhas subindo, bolha nova aparecendo.
(function(){
  const celular=()=>matchMedia("(max-width:760px)").matches;
  // em que "fundura" está a tela: 0 = lista, 1 = conversa, 2 = outra (ficha, etc.)
  const fundo=r=>r.querySelector(".sitecrm>.chattopo")?1:r.querySelector(".wtit,.convitem")?0:2;
  let ant=null,ultChat=null,ultAba=null;
  const abaIdx=r=>{const L=[...r.querySelectorAll(".dabasg .dabn")];return L.findIndex(x=>x.classList.contains("on"))};
  function olha(){const r=document.getElementById("dianaConteudo");if(!r||!celular())return;
    const f=fundo(r),chat=S.crmChat&&S.crmChat.id,ab=abaIdx(r);
    const trocouAba=ant!==null&&f===ant&&f!==1&&ab>=0&&ultAba>=0&&ab!==ultAba;
    if(ant!==null&&(f!==ant||(f===1&&chat!==ultChat)||trocouAba)&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
      const cls=trocouAba?(ab>ultAba?"wentra-dir":"wentra-esq"):(f>=ant?"wentra-dir":"wentra-esq");r.classList.remove("wentra-dir","wentra-esq");void r.offsetWidth;r.classList.add(cls);
      clearTimeout(olha._t);olha._t=setTimeout(()=>r.classList.remove(cls),380)}
    ant=f;ultChat=chat;if(f!==1)ultAba=ab;
    // vibração no menu de baixo (o .dabn é redesenhado a cada tela, então repõe)
    if(typeof toqueCfg==="function"&&toqueCfg().vib)r.querySelectorAll(".dabasg .dabn:not(.temhap)").forEach(el=>{
      const i=document.createElement("input");i.type="checkbox";i.setAttribute("switch","");i.className="hap";i.tabIndex=-1;i.setAttribute("aria-hidden","true");el.appendChild(i);el.classList.add("temhap")})}
  let mo=null;
  function liga(){const r=document.getElementById("dianaConteudo");if(!r){setTimeout(liga,500);return}
    if(mo)return;mo=new MutationObserver(()=>{if(liga._q)return;liga._q=requestAnimationFrame(()=>{liga._q=0;olha()})});
    mo.observe(r,{childList:true,subtree:true});olha()}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",liga);else liga();
  // arrastar para o lado na lista troca de aba do menu de baixo (como na Gerência)
  let x0=null,y0=0,t0=0;
  addEventListener("touchstart",e=>{x0=null;if(!celular()||document.body.classList.contains("chatcheio"))return;const r=document.getElementById("dianaConteudo");if(!r||!r.contains(e.target)||!r.querySelector(".dabasg"))return;
    if(e.target.closest&&e.target.closest(".wchips,.dabasg,input,textarea,select,.c3tpl,[data-noswipe]"))return;const p=e.touches[0];x0=p.clientX;y0=p.clientY;t0=Date.now()},{passive:true});
  addEventListener("touchend",e=>{if(x0===null)return;const p=e.changedTouches[0],dx=p.clientX-x0,dy=p.clientY-y0;x0=null;
    if(Math.abs(dx)<70||Math.abs(dy)>Math.abs(dx)*.6||Date.now()-t0>700)return;
    const r=document.getElementById("dianaConteudo");const L=[...r.querySelectorAll(".dabasg .dabn")],i=L.findIndex(x=>x.classList.contains("on"));if(i<0)return;
    const alvo=L[i+(dx<0?1:-1)];if(alvo){if(typeof tique==="function")tique();alvo.click()}},{passive:true});
})();
// 04/12/2026 — "não quero que seja URL, é um app": aberto pelo Safari do iPhone (fora do app instalado), mostra como instalar o DIANA CRM
(function(){const ios=/iPhone|iPad|iPod/.test(navigator.userAgent),solo=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
  if(!ios||solo||!/^diana[.-]/.test(location.hostname))return;
  try{if(Date.now()-(+localStorage.getItem("dInstalaVisto")||0)<3*864e5)return}catch(_){}
  setTimeout(()=>{if(document.getElementById("dInstala"))return;const d=document.createElement("div");d.id="dInstala";
    d.innerHTML=`<img src="/diana-180.png" alt=""><div><b>Instale o app DIANA CRM</b><small>Toque em <span class="dshare">⬆︎</span> Compartilhar e depois em <b>Adicionar à Tela de Início</b>. Ele abre como app, sem barra de endereço.</small></div><button type="button" aria-label="Fechar">✕</button>`;
    d.querySelector("button").onclick=()=>{d.remove();try{localStorage.setItem("dInstalaVisto",Date.now())}catch(_){}};document.body.appendChild(d)},2500)})();

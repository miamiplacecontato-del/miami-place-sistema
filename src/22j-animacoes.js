// 04/12/2026 — ANIMAÇÕES DO APP DA GERÊNCIA NO CRM DO CELULAR (pedido do Paulo: "as mesmas animações do app da gerência")
// 1) troca de tela deslizando: lista → conversa → ficha entra pela direita; voltar entra pela esquerda (mesmo entraDir/entraEsq da Gerência)
// 2) vibração do iPhone no menu de baixo (mesmo interruptor invisível "hap" da Gerência)
// 3) o resto é CSS (fim do 01-estilo.css): aperto com quique, folhas subindo, bolha nova aparecendo.
(function(){
  const celular=()=>matchMedia("(max-width:760px)").matches;
  // em que "fundura" está a tela: 0 = lista, 1 = conversa, 2 = outra (ficha, etc.)
  const fundo=r=>r.querySelector(".sitecrm>.chattopo")?1:r.querySelector(".wtit,.convitem")?0:2;
  let ant=null,ultChat=null;
  function olha(){const r=document.getElementById("dianaConteudo");if(!r||!celular())return;
    const f=fundo(r),chat=S.crmChat&&S.crmChat.id;
    if(ant!==null&&(f!==ant||(f===1&&chat!==ultChat))&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
      const cls=f>=ant?"wentra-dir":"wentra-esq";r.classList.remove("wentra-dir","wentra-esq");void r.offsetWidth;r.classList.add(cls);
      clearTimeout(olha._t);olha._t=setTimeout(()=>r.classList.remove(cls),380)}
    ant=f;ultChat=chat;
    // vibração no menu de baixo (o .dabn é redesenhado a cada tela, então repõe)
    if(typeof toqueCfg==="function"&&toqueCfg().vib)r.querySelectorAll(".dabasg .dabn:not(.temhap)").forEach(el=>{
      const i=document.createElement("input");i.type="checkbox";i.setAttribute("switch","");i.className="hap";i.tabIndex=-1;i.setAttribute("aria-hidden","true");el.appendChild(i);el.classList.add("temhap")})}
  let mo=null;
  function liga(){const r=document.getElementById("dianaConteudo");if(!r){setTimeout(liga,500);return}
    if(mo)return;mo=new MutationObserver(()=>{if(liga._q)return;liga._q=requestAnimationFrame(()=>{liga._q=0;olha()})});
    mo.observe(r,{childList:true,subtree:true});olha()}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",liga);else liga();
})();

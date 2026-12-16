// 04/12/2026 — TECLADO PRÓPRIO DO CRM (pedido do Paulo): no celular o teclado do iPhone vem com a barra "^ ˅ ✓" embaixo da caixa
// e esconde os atalhos. Aqui o CRM desenha o próprio teclado, encaixado na tela: a caixa de escrever e a barra de atalhos sobem junto.
// 16/12/2026 — TECLADO v2 (Paulo: "muito bug, feio e com atraso"). Reescrito:
//  • vários dedos ao mesmo tempo (antes, digitando rápido, a letra do 1º dedo sumia);
//  • não redesenha o teclado a cada tecla (só troca maiúscula/minúscula); cursor medido só quando muda o texto;
//  • toque no vão entre as teclas vale a tecla mais perto; dá para deslizar o dedo e corrigir antes de soltar;
//  • balão da letra igual ao iPhone; segurar vogal abre os acentos em cima da tecla (desliza e solta para escolher);
//  • ⇧, 123 e 😊 trocam na hora (no encostar); ⌫ segurado apaga letra e, depois de um tempo, palavra inteira.
// Dá para voltar ao teclado do iPhone em ⚙ Ajustes ("Teclado da DIANA").
const WKB={ab:false,camada:"abc",shift:1,trava:false,emoji:false,R:[],toque:false};
const WKB_MQ1=matchMedia("(max-width:760px)"),WKB_MQ2=matchMedia("(pointer:coarse)");
const wkbLigado=()=>{try{return localStorage.getItem("dTeclado")!=="0"}catch(_){return true}};
const wkbUsa=()=>wkbLigado()&&WKB_MQ1.matches&&WKB_MQ2.matches;
const WKB_L={abc:[["q","w","e","r","t","y","u","i","o","p"],["a","s","d","f","g","h","j","k","l"],["⇧","z","x","c","v","b","n","m","⌫"],["123","😊",",","␣",".","↵"]],
  "123":[["1","2","3","4","5","6","7","8","9","0"],["-","/",":",";","(",")","R$","&","@","\""],["#+=",".",",","?","!","'","%","⌫"],["ABC","😊","@","␣",".","↵"]],
  "#+=":[["[","]","{","}","#","%","^","*","+","="],["_","\\","|","~","<",">","€","$","•","°"],["123",".",",","?","!","'","*","⌫"],["ABC","😊","@","␣",".","↵"]]};
const WKB_AC={a:"á à â ã",e:"é ê è",i:"í î",o:"ó ô õ ò",u:"ú ü",c:"ç",n:"ñ"};
const WKB_EMO="😊 👍 🙏 ❤️ 😂 🥰 😉 👏 🔥 ✅ 📱 💛 🤝 😍 🙌 😁 💰 🎁".split(" ");
const WKB_ESP=["⇧","⌫","↵","␣","123","ABC","#+=","😊"];
const WKB_SVG={
  sh:'<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 4.5 4 13h4.5v6.5h7V13H20z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  shOn:'<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 4.5 4 13h4.5v6.5h7V13H20z" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  trava:'<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 3.5 4 11.5h4.5V16h7v-4.5H20z" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><rect x="8.5" y="18.3" width="7" height="2" rx=".6" fill="currentColor"/></svg>',
  del:'<svg viewBox="0 0 28 22" width="25" height="20"><path d="M9.5 2.5H24a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9.5L2.5 11z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m12.5 7.5 7 7m0-7-7 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  ret:'<svg viewBox="0 0 24 24" width="22" height="22"><path d="M19 5v6.5a2 2 0 0 1-2 2H6m0 0 4-4m-4 4 4 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
function wkbTa(){return document.getElementById("chatMsg")}
const wkbCap=()=>WKB.shift||WKB.trava;
const wkbLetra=k=>k.length===1&&!WKB_ESP.includes(k);
function wkbRot(k){if(k==="⇧")return WKB.trava?WKB_SVG.trava:WKB.shift?WKB_SVG.shOn:WKB_SVG.sh;if(k==="⌫")return WKB_SVG.del;if(k==="↵")return WKB_SVG.ret;if(k==="␣")return"espaço";
  return esc(WKB.camada==="abc"&&wkbCap()&&k.length===1?k.toUpperCase():k)}
function wkbFaixaHTML(){const f=WKB.emoji?WKB_EMO.map(e=>`<button type="button" data-wf="${e}">${e}</button>`).join(""):'<span class="wkdica">Segure a vogal para acentos</span>';
  return f+'<button type="button" class="wkfecha" data-wkfecha aria-label="Fechar teclado"><svg viewBox="0 0 24 24" width="22" height="22"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'}
function wkbMonta(){const el=document.getElementById("wkb");if(!el)return;const L=WKB_L[WKB.camada];
  el.innerHTML=`<div class="wkfaixa">${wkbFaixaHTML()}</div>`+L.map((r,i)=>`<div class="wkl wkl${i}">${r.map((k,j)=>{const c="wk"+(wkbLetra(k)?" wkle":" wkesp")+(k==="␣"?" wkspc":"")+(k==="↵"?" wkret":"")+(k==="⇧"&&wkbCap()?" on":"");
    return`<button type="button" class="${c}" data-i="${i},${j}">${wkbRot(k)}</button>`}).join("")}</div>`).join("")+'<div id="wkpop"></div><div id="wkac"></div>';
  WKB.R=[];if(WKB.ab&&document.body.classList.contains("wkbab"))wkbMede()}
function wkbMede(){const el=document.getElementById("wkb");if(!el||!WKB.ab)return;WKB.W=el.getBoundingClientRect();
  WKB.R=[...el.querySelectorAll(".wk")].map(b=>{const[i,j]=b.dataset.i.split(",").map(Number);return{el:b,k:WKB_L[WKB.camada][i][j],r:b.getBoundingClientRect()}})}
// só troca o que muda com o ⇧ (sem refazer o teclado)
function wkbCaps(){const el=document.getElementById("wkb");if(!el||WKB.camada!=="abc")return;const up=wkbCap();
  for(const o of WKB.R.length?WKB.R:[]){if(o.k==="⇧"){o.el.innerHTML=wkbRot("⇧");o.el.classList.toggle("on",!!up)}else if(wkbLetra(o.k)&&/[a-z]/.test(o.k))o.el.textContent=up?o.k.toUpperCase():o.k}}
function wkbPerto(x,y){let m=null,md=1e9;for(const o of WKB.R){const r=o.r,dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),d=dx*dx+dy*dy*2;if(d<md){md=d;m=o}}return md<=900?m:null}
function wkbAbre(){if(!wkbUsa())return;let k=document.getElementById("wkb");if(!k){k=document.createElement("div");k.id="wkb";k.setAttribute("data-noswipe","");document.body.appendChild(k);k.addEventListener("animationend",()=>wkbMede())}
  const ja=WKB.ab;WKB.ab=true;if(!ja){WKB.camada="abc";WKB.emoji=false;WKB.trava=false}const ta=wkbTa();WKB.shift=!ta||!ta.value.trim()||/[.!?\n]\s*$/.test(ta.value)?1:0;wkbMonta();
  document.body.classList.add("wkbab");requestAnimationFrame(()=>{document.documentElement.style.setProperty("--wkbh",k.offsetHeight+"px");wkbMede();const cb=document.getElementById("chatBox");if(cb)cb.scrollTop=cb.scrollHeight;wkbCaretJa()})}
function wkbFecha(){WKB.ab=false;WKB.P&&WKB.P.clear();document.body.classList.remove("wkbab");document.documentElement.style.setProperty("--wkbh","0px");wkbCaretJa()}
function wkbEscreve(t){const ta=wkbTa();if(!ta)return;ta.value=ta.value+t;ta.dispatchEvent(new Event("input",{bubbles:true}));ta.scrollTop=ta.scrollHeight;wkbCaretAgenda()}
function wkbApaga(n){const ta=wkbTa();if(!ta||!ta.value)return;const A=Array.from(ta.value);
  if(n==="palavra"){while(A.length&&/\s/.test(A[A.length-1]))A.pop();while(A.length&&!/\s/.test(A[A.length-1]))A.pop()}else A.pop();
  ta.value=A.join("");ta.dispatchEvent(new Event("input",{bubbles:true}));wkbCaretAgenda()}
function wkbAutoShift(){const ta=wkbTa(),v=ta?ta.value:"",n=!v.trim()||/[.!?]\s$/.test(v)||/\n$/.test(v)?1:0;if(!WKB.trava&&n!==WKB.shift){WKB.shift=n;wkbCaps()}}
// teclas que agem no ENCOSTAR o dedo (como no iPhone)
function wkbTeclaJa(k){
  if(k==="⇧"){const ag=Date.now();if(WKB.shift&&!WKB.trava&&ag-(WKB._sh||0)<350){WKB.trava=true}else if(WKB.trava){WKB.trava=false;WKB.shift=0}else WKB.shift=WKB.shift?0:1;WKB._sh=ag;return wkbCaps()}
  if(k==="123"||k==="ABC"||k==="#+="){WKB.camada=k==="ABC"?"abc":k;return wkbMonta()}
  if(k==="😊"){WKB.emoji=!WKB.emoji;const f=document.querySelector("#wkb .wkfaixa");if(f)f.innerHTML=wkbFaixaHTML();return}
  if(k==="⌫"){wkbApaga();return wkbAutoShift()}}
// teclas que escrevem ao SOLTAR (dá para deslizar e corrigir)
function wkbTecla(k){const ta=wkbTa();
  if(WKB_ESP.includes(k)&&!["␣","↵"].includes(k))return wkbTeclaJa(k);
  if(k==="␣"){const v=ta?ta.value:"";if(/\S $/.test(v)&&Date.now()-(WKB._esp||0)<400){wkbApaga();wkbEscreve(". ")}else wkbEscreve(" ");WKB._esp=Date.now();
    if(WKB.camada!=="abc"){WKB.camada="abc";wkbMonta()}return wkbAutoShift()}
  if(k==="↵"){wkbEscreve("\n");return wkbAutoShift()}
  let t=k;if(WKB.camada==="abc"&&k.length===1&&wkbCap())t=k.toUpperCase();wkbEscreve(t);
  if(/[.!?]/.test(k))return;if(WKB.shift&&!WKB.trava){WKB.shift=0;wkbCaps()}}
// ---------- toques (vários dedos) ----------
(function(){const P=WKB.P=new Map();
  const pop=()=>document.getElementById("wkpop"),acx=()=>document.getElementById("wkac");
  function mostra(p){const o=p.o;o.el.classList.add("ap");const b=pop();if(!b)return;
    if(!wkbLetra(o.k)||!WKB.W){b.style.display="none";return}const r=o.r,W=WKB.W,w=Math.max(r.width+16,46);
    b.textContent=WKB.camada==="abc"&&wkbCap()?o.k.toUpperCase():o.k;b.style.width=w+"px";b.style.left=Math.min(Math.max(r.left-W.left-(w-r.width)/2,2),W.width-w-2)+"px";b.style.top=(r.top-W.top-58)+"px";b.style.display="flex"}
  function some(p){p.o.el.classList.remove("ap");const b=pop();if(b)b.style.display="none"}
  function abreAc(p){const a=acx(),W=WKB.W;if(!a||!W)return;const up=wkbCap();p.ops=WKB_AC[p.o.k].split(" ").map(x=>up?x.toUpperCase():x);p.sel=0;p.ac=true;some(p);p.o.el.classList.add("ap");
    a.innerHTML=p.ops.map((x,i)=>`<span class="${i?"":"on"}">${x}</span>`).join("");a.style.display="flex";const r=p.o.r,w=a.offsetWidth;
    a.style.left=Math.min(Math.max(r.left-W.left+r.width/2-w/2,2),W.width-w-2)+"px";a.style.top=(r.top-W.top-58)+"px";p.acR=[...a.children].map(s=>s.getBoundingClientRect())}
  function acMove(p,x){if(!p.acR)return;let s=0;p.acR.forEach((r,i)=>{if(x>=r.left)s=i});if(s!==p.sel){p.sel=s;[...acx().children].forEach((e,i)=>e.classList.toggle("on",i===s))}}
  function fechaAc(){const a=acx();if(a)a.style.display="none"}
  function solta(p,escreve){clearTimeout(p.tm);some(p);if(p.ac){fechaAc();if(escreve){wkbEscreve(p.ops[p.sel]);if(WKB.shift&&!WKB.trava){WKB.shift=0;wkbCaps()}}return}
    if(escreve&&!p.ja)wkbTecla(p.o.k)}
  addEventListener("touchstart",e=>{const kb=document.getElementById("wkb");if(!WKB.ab||!kb||!kb.contains(e.target))return;WKB.toque=true;
    if(e.target.closest(".wkfaixa"))return; // faixa: emoji/fechar pelo clique normal (e dá para rolar)
    e.preventDefault();if(!WKB.R.length)wkbMede();
    for(const t of e.changedTouches){
      // outro dedo encostou: a letra do dedo anterior vale já (digitação rápida não perde letra)
      for(const[id,p]of P){if(!p.ja&&!p.ac&&wkbLetra(p.o.k)||!p.ja&&(p.o.k==="␣"||p.o.k==="↵")){solta(p,true);P.delete(id)}}
      const o=wkbPerto(t.clientX,t.clientY);if(!o)continue;const p={o,x:t.clientX};P.set(t.identifier,p);
      if(typeof somClique==="function")somClique();
      if(WKB_ESP.includes(o.k)&&!["␣","↵"].includes(o.k)){p.ja=true;o.el.classList.add("ap");wkbTeclaJa(o.k);
        if(o.k==="⌫"){let n=0;p.tm=setTimeout(function rep(){n++;wkbApaga(n>14?"palavra":undefined);wkbAutoShift();p.tm=setTimeout(rep,n>14?170:75)},420)}
        if(["123","ABC","#+="].includes(o.k)){const nv=wkbPerto(t.clientX,t.clientY);if(nv)p.o=nv}
        continue}
      mostra(p);if(WKB.camada==="abc"&&WKB_AC[o.k])p.tm=setTimeout(()=>abreAc(p),380)}},{passive:false});
  addEventListener("touchmove",e=>{if(!P.size)return;e.preventDefault();for(const t of e.changedTouches){const p=P.get(t.identifier);if(!p||p.ja)continue;
    if(p.ac){acMove(p,t.clientX);continue}const o=wkbPerto(t.clientX,t.clientY);
    if(o&&o!==p.o&&wkbLetra(o.k)===wkbLetra(p.o.k)){clearTimeout(p.tm);some(p);p.o=o;mostra(p);if(WKB.camada==="abc"&&WKB_AC[o.k])p.tm=setTimeout(()=>abreAc(p),380)}}},{passive:false});
  addEventListener("touchend",e=>{if(!P.size)return;let usou=false;for(const t of e.changedTouches){const p=P.get(t.identifier);if(!p)continue;usou=true;P.delete(t.identifier);
    if(p.ja){clearTimeout(p.tm);p.o.el.classList.remove("ap");continue}solta(p,true)}if(usou)e.preventDefault()},{passive:false});
  addEventListener("touchcancel",e=>{for(const t of e.changedTouches){const p=P.get(t.identifier);if(p){P.delete(t.identifier);if(p.ja){clearTimeout(p.tm);p.o.el.classList.remove("ap")}else{solta(p,false);fechaAc()}}}});
  // faixa (emoji, fechar) e mouse no computador
  document.addEventListener("click",e=>{if(!e.target.closest)return;if(e.target.closest("[data-wkfecha]"))return wkbFecha();
    const f=e.target.closest("#wkb [data-wf]");if(f)return wkbEscreve(f.dataset.wf);
    const b=e.target.closest("#wkb [data-i]");if(b&&!WKB.toque){const[i,j]=b.dataset.i.split(",").map(Number);const k=WKB_L[WKB.camada][i][j];if(WKB_ESP.includes(k)&&!["␣","↵"].includes(k))wkbTeclaJa(k);else wkbTecla(k)}});
  addEventListener("resize",()=>{if(WKB.ab)requestAnimationFrame(wkbMede)});
})();
// a caixa de escrever não chama mais o teclado do iPhone: tocar nela abre o da DIANA; tocar nas mensagens fecha
(function(){const prepara=()=>{const ta=wkbTa();if(!ta){if(WKB.ab)wkbFecha();return}const usa=wkbUsa();if(usa&&!ta._wkb){ta._wkb=1;ta.readOnly=true;ta.setAttribute("inputmode","none");
      ta.addEventListener("focus",()=>{if(wkbUsa()){ta.blur();if(!WKB.ab)wkbAbre()}});
      ta.addEventListener("touchstart",e=>{if(wkbUsa()){e.preventDefault();if(!WKB.ab)wkbAbre()}},{passive:false})}
    if(!usa&&ta._wkb){ta._wkb=0;ta.readOnly=false;ta.removeAttribute("inputmode")}
    if(WKB.ab&&!document.body.classList.contains("chatcheio"))wkbFecha()};
  setInterval(prepara,400);
  addEventListener("touchstart",e=>{if(WKB.ab&&e.target.closest&&e.target.closest("#chatBox,.chattopo,.c3etapas"))wkbFecha()},{passive:true});
  addEventListener("hashchange",wkbFecha)})();
// cursor piscando "|" no fim do texto (é sempre lá que o teclado escreve). Cor = cor dos botões de ⚙ Aparência.
// v2: medido só quando o texto muda (antes media 3x por segundo, mesmo parado → atraso).
(function(){const st=document.createElement("style");st.textContent="#wkcaret{position:fixed;z-index:9999;width:2px;border-radius:1px;background:var(--crmac,#E5B94F);pointer-events:none;display:none;animation:wkpisca 1.05s steps(1) infinite}@keyframes wkpisca{0%,55%{opacity:1}56%,100%{opacity:0}}#wkmir{position:absolute;visibility:hidden;left:-9999px;top:0;border-style:solid;white-space:pre-wrap;overflow-wrap:break-word;word-break:break-word}";document.head.appendChild(st)})();
let wkbUltTxt=null,wkbAgendado=false;
function wkbCaretAgenda(){if(wkbAgendado)return;wkbAgendado=true;requestAnimationFrame(()=>{wkbAgendado=false;wkbCaretJa()})}
function wkbCaretJa(){let c=document.getElementById("wkcaret");const ta=wkbTa();
  if(!WKB.ab||!ta||!document.body.classList.contains("chatcheio")||!ta.offsetWidth){if(c)c.style.display="none";wkbUltTxt=null;return}
  if(!c){c=document.createElement("i");c.id="wkcaret";document.body.appendChild(c)}
  let m=document.getElementById("wkmir");if(!m){m=document.createElement("div");m.id="wkmir";document.body.appendChild(m)}
  const cs=getComputedStyle(ta);
  ["fontFamily","fontSize","fontWeight","fontStyle","letterSpacing","lineHeight","textTransform","wordSpacing","paddingTop","paddingRight","paddingBottom","paddingLeft","borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth","boxSizing","textIndent"].forEach(p=>{m.style[p]=cs[p]});
  m.style.width=ta.offsetWidth+"px";m.textContent=ta.value;const s=document.createElement("span");s.textContent="​";m.appendChild(s);
  const r=ta.getBoundingClientRect(),fs=parseFloat(cs.fontSize)||16,lh=parseFloat(cs.lineHeight)||fs*1.3,h=Math.round(Math.min(lh,fs*1.35));
  let x=r.left+s.offsetLeft-ta.scrollLeft,y=r.top+s.offsetTop-ta.scrollTop+(lh-h)/2;
  x=Math.min(Math.max(x,r.left+2),r.right-4);y=Math.min(Math.max(y,r.top+2),r.bottom-h-2);
  c.style.left=x+"px";c.style.top=y+"px";c.style.height=h+"px";c.style.display="block";
  if(wkbUltTxt!==ta.value){wkbUltTxt=ta.value;c.style.animation="none";void c.offsetWidth;c.style.animation=""}}
// caixa muda de tamanho/posição sem digitar (ex.: Template colou texto): confere devagar, só com o teclado aberto
setInterval(()=>{if(WKB.ab){const ta=wkbTa();if(ta&&ta.value!==wkbUltTxt)wkbCaretAgenda()}},500);
document.addEventListener("input",e=>{if(WKB.ab&&e.target&&e.target.id==="chatMsg")wkbCaretAgenda()});

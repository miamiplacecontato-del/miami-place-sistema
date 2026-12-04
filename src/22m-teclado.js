// 04/12/2026 — TECLADO PRÓPRIO DO CRM (pedido do Paulo): no celular o teclado do iPhone vem com a barra "^ ˅ ✓" embaixo da caixa
// e esconde os atalhos. Aqui o CRM desenha o próprio teclado (preto e dourado), encaixado na tela: a caixa de escrever e a
// barra de atalhos (Ficha, Estoque, Calculadora, Áudio…) sobem junto. Segurar uma vogal ou o "c" mostra os acentos.
// Dá para voltar ao teclado do iPhone em ⚙ Ajustes ("Teclado da DIANA").
const WKB={ab:false,camada:"abc",shift:1,trava:false,emoji:false};
const wkbLigado=()=>{try{return localStorage.getItem("dTeclado")!=="0"}catch(_){return true}};
const wkbUsa=()=>wkbLigado()&&matchMedia("(max-width:760px)").matches&&matchMedia("(pointer:coarse)").matches;
const WKB_L={abc:[["q","w","e","r","t","y","u","i","o","p"],["a","s","d","f","g","h","j","k","l"],["⇧","z","x","c","v","b","n","m","⌫"],["123","😊",",","␣",".","↵"]],
  "123":[["1","2","3","4","5","6","7","8","9","0"],["-","/",":",";","(",")","R$","&","@","\""],["#+=",".",",","?","!","'","%","⌫"],["ABC","😊","@","␣",".","↵"]],
  "#+=":[["[","]","{","}","#","%","^","*","+","="],["_","\\","|","~","<",">","€","$","•","°"],["123",".",",","?","!","'","*","⌫"],["ABC","😊","@","␣",".","↵"]]};
const WKB_AC={a:"á à â ã",e:"é ê è",i:"í î",o:"ó ô õ ò",u:"ú ü",c:"ç",n:"ñ"};
const WKB_EMO="😊 👍 🙏 ❤️ 😂 🥰 😉 👏 🔥 ✅ 📱 💛 🤝 😍 🙌 😁 💰 🎁".split(" ");
function wkbTa(){return document.getElementById("chatMsg")}
function wkbHTML(){const L=WKB_L[WKB.camada],cap=WKB.shift||WKB.trava;
  const rot=k=>k==="⇧"?(WKB.trava?"⇪":"⇧"):k==="␣"?"espaço":k==="↵"?"↵":k.length===1&&WKB.camada==="abc"&&cap?k.toUpperCase():k;
  const faixa=WKB.emoji?WKB_EMO.map(e=>`<button type="button" data-wk="${e}">${e}</button>`).join(""):(WKB.acentos||[]).length?WKB.acentos.map(a=>`<button type="button" data-wk="${a}">${a}</button>`).join(""):'<span class="wkdica">Segure a vogal para acentos</span>';
  return`<div class="wkfaixa">${faixa}<button type="button" class="wkfecha" data-wkfecha aria-label="Fechar teclado">⌄</button></div>`+
   L.map((r,i)=>`<div class="wkl wkl${i}">${r.map(k=>`<button type="button" class="wk${k.length>1||/[⇧⌫↵␣]/.test(k)?" wkesp":""}${k==="␣"?" wkesp2":""}${k==="⇧"&&(WKB.shift||WKB.trava)?" on":""}" data-wk="${esc(k)}">${esc(rot(k))}</button>`).join("")}</div>`).join("")}
function wkbPinta(){const k=document.getElementById("wkb");if(k)k.innerHTML=wkbHTML()}
function wkbAbre(){if(!wkbUsa())return;let k=document.getElementById("wkb");if(!k){k=document.createElement("div");k.id="wkb";k.setAttribute("data-noswipe","");document.body.appendChild(k)}
  WKB.ab=true;WKB.camada="abc";WKB.emoji=false;WKB.acentos=null;const ta=wkbTa();WKB.shift=!ta||!ta.value.trim()||/[.!?]\s*$/.test(ta.value)?1:0;wkbPinta();
  document.body.classList.add("wkbab");requestAnimationFrame(()=>{document.documentElement.style.setProperty("--wkbh",k.offsetHeight+"px");const cb=document.getElementById("chatBox");if(cb)cb.scrollTop=cb.scrollHeight})}
function wkbFecha(){WKB.ab=false;document.body.classList.remove("wkbab");document.documentElement.style.setProperty("--wkbh","0px")}
function wkbEscreve(t){const ta=wkbTa();if(!ta)return;ta.value=ta.value+t;ta.dispatchEvent(new Event("input",{bubbles:true}));ta.scrollTop=ta.scrollHeight}
function wkbApaga(){const ta=wkbTa();if(!ta||!ta.value)return;const A=Array.from(ta.value);A.pop();ta.value=A.join("");ta.dispatchEvent(new Event("input",{bubbles:true}))}
function wkbTecla(k){const ta=wkbTa();
  if(k==="⇧"){const ag=Date.now();if(WKB.shift&&ag-(WKB._sh||0)<350){WKB.trava=true}else if(WKB.trava){WKB.trava=false;WKB.shift=0}else WKB.shift=WKB.shift?0:1;WKB._sh=ag;return wkbPinta()}
  if(k==="⌫"){wkbApaga();if(ta&&!ta.value)WKB.shift=1;return wkbPinta()}
  if(k==="123"||k==="ABC"||k==="#+="){WKB.camada=k==="ABC"?"abc":k;WKB.emoji=false;return wkbPinta()}
  if(k==="😊"){WKB.emoji=!WKB.emoji;return wkbPinta()}
  if(k==="␣"){const v=ta?ta.value:"";if(/\s$/.test(v)&&Date.now()-(WKB._esp||0)<400&&/\S\s$/.test(v)){wkbApaga();wkbEscreve(". ");WKB.shift=1}else wkbEscreve(" ");WKB._esp=Date.now();if(WKB.camada!=="abc"){WKB.camada="abc"}return wkbPinta()}
  if(k==="↵"){wkbEscreve("\n");WKB.shift=1;return wkbPinta()}
  let t=k;if(WKB.camada==="abc"&&k.length===1&&(WKB.shift||WKB.trava))t=k.toUpperCase();wkbEscreve(t);
  if(WKB.shift&&!WKB.trava){WKB.shift=0}if(/[.!?]/.test(k))WKB.shift=1;WKB.acentos=null;wkbPinta()}
// toques: dedo encosta → tecla acende; segurar vogal → acentos na faixa de cima; solta → escreve
(function(){let seg=null,alvo=null;
  const pega=e=>e.target.closest&&e.target.closest("#wkb [data-wk]");
  addEventListener("touchstart",e=>{const b=pega(e);if(!b)return;e.preventDefault();alvo=b;b.classList.add("ap");const k=b.dataset.wk;clearTimeout(seg);
    if(k==="⌫"){wkbTecla("⌫");seg=setTimeout(function rep(){wkbTecla("⌫");seg=setTimeout(rep,70)},450);b._rep=1;return}
    const base=k.toLowerCase();if(WKB_AC[base]&&b.closest(".wkl")){seg=setTimeout(()=>{const up=WKB.shift||WKB.trava;WKB.acentos=WKB_AC[base].split(" ").map(x=>up?x.toUpperCase():x);b._ac=1;wkbPinta()},380)}},{passive:false});
  addEventListener("touchend",e=>{if(!alvo)return;const b=alvo;alvo=null;clearTimeout(seg);b.classList.remove("ap");if(b._rep||b._ac){b._rep=b._ac=0;return}e.preventDefault();if(typeof somClique==="function")somClique();wkbTecla(b.dataset.wk)},{passive:false});
  addEventListener("touchcancel",()=>{clearTimeout(seg);if(alvo)alvo.classList.remove("ap");alvo=null});
  // mouse (computador/teste)
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("#wkb [data-wk]");if(b&&!("ontouchstart" in window)){wkbTecla(b.dataset.wk)}if(e.target.closest&&e.target.closest("[data-wkfecha]"))wkbFecha()});
  addEventListener("touchend",e=>{if(e.target.closest&&e.target.closest("[data-wkfecha]")){e.preventDefault();wkbFecha()}},{passive:false});
})();
// a caixa de escrever não chama mais o teclado do iPhone: tocar nela abre o da DIANA; tocar nas mensagens fecha
(function(){const prepara=()=>{const ta=wkbTa();if(!ta)return;const usa=wkbUsa();if(usa&&!ta._wkb){ta._wkb=1;ta.readOnly=true;ta.setAttribute("inputmode","none");
      ta.addEventListener("focus",()=>{if(wkbUsa()){ta.blur();wkbAbre()}});
      ta.addEventListener("touchstart",e=>{if(wkbUsa()){e.preventDefault();wkbAbre()}},{passive:false})}
    if(!usa&&ta._wkb){ta._wkb=0;ta.readOnly=false;ta.removeAttribute("inputmode")}
    if(WKB.ab&&(!document.body.classList.contains("chatcheio")||!ta))wkbFecha()};
  setInterval(prepara,400);
  addEventListener("touchstart",e=>{if(WKB.ab&&e.target.closest&&e.target.closest("#chatBox,.chattopo,.c3etapas"))wkbFecha()},{passive:true});
  addEventListener("hashchange",wkbFecha)})();
// (04/12) cursor piscando "|" na caixa, igual ao WhatsApp: com o teclado da DIANA a caixa fica sem o cursor do iPhone,
// então desenhamos um no fim do texto (é sempre lá que o teclado escreve). Cor = cor dos botões escolhida em ⚙ Aparência.
(function(){const st=document.createElement("style");st.textContent="#wkcaret{position:fixed;z-index:9999;width:2px;border-radius:1px;background:var(--crmac,#E5B94F);pointer-events:none;display:none;animation:wkpisca 1.05s steps(1) infinite}@keyframes wkpisca{0%,55%{opacity:1}56%,100%{opacity:0}}";document.head.appendChild(st)})();
let wkbUltTxt=null;
function wkbCaret(){let c=document.getElementById("wkcaret");const ta=wkbTa();
  if(!WKB.ab||!ta||!document.body.classList.contains("chatcheio")||!ta.offsetWidth){if(c)c.style.display="none";wkbUltTxt=null;return}
  if(!c){c=document.createElement("i");c.id="wkcaret";document.body.appendChild(c)}
  const cs=getComputedStyle(ta),m=document.createElement("div"),s=document.createElement("span");
  ["fontFamily","fontSize","fontWeight","fontStyle","letterSpacing","lineHeight","textTransform","wordSpacing","paddingTop","paddingRight","paddingBottom","paddingLeft","borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth","boxSizing","textIndent"].forEach(p=>{m.style[p]=cs[p]});
  m.style.cssText+=";position:absolute;visibility:hidden;left:0;top:0;border-style:solid;white-space:pre-wrap;overflow-wrap:break-word;word-break:break-word;width:"+ta.offsetWidth+"px";
  m.textContent=ta.value;s.textContent="​";m.appendChild(s);document.body.appendChild(m);
  const r=ta.getBoundingClientRect(),fs=parseFloat(cs.fontSize)||16,lh=parseFloat(cs.lineHeight)||fs*1.3,h=Math.round(Math.min(lh,fs*1.35));
  let x=r.left+s.offsetLeft-ta.scrollLeft,y=r.top+s.offsetTop-ta.scrollTop+(lh-h)/2;m.remove();
  x=Math.min(Math.max(x,r.left+2),r.right-4);y=Math.min(Math.max(y,r.top+2),r.bottom-h-2);
  c.style.left=x+"px";c.style.top=y+"px";c.style.height=h+"px";c.style.display="block";
  if(wkbUltTxt!==ta.value){wkbUltTxt=ta.value;c.style.animation="none";void c.offsetWidth;c.style.animation=""}} // digitou: fica aceso, depois volta a piscar
{const _p=wkbPinta;wkbPinta=function(){_p();requestAnimationFrame(wkbCaret)}}
{const _f=wkbFecha;wkbFecha=function(){_f();wkbCaret()}}
setInterval(()=>{if(WKB.ab||document.getElementById("wkcaret"))wkbCaret()},300);

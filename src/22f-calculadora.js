// 🧮 CALCULADORA DA DIANA: janelinha flutuante (arrastável), tema da DIANA, para conta rápida durante o atendimento.
// Aba "Venda": valor do aparelho, entrada, troca e as parcelas com as taxas da loja (as mesmas do Miami Phone).
// Aba "Básica": calculadora comum (aceita o teclado). Botão 🧮 ao lado de Mídia e Template, e também atalho Alt+C.
S.cf={aba:"completa",preco:"",ent:"",troca:"",rep:false,exp:""};
const cfN=v=>{v=String(v||"").replace(/[^\d,.-]/g,"");if(/,\d{1,2}$/.test(v)||/,/.test(v)&&!/\./.test(v))v=v.replace(/\./g,"").replace(",",".");else v=v.replace(/,/g,"");return +v||0};
const cfR=v=>"R$ "+Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
function cfLinhas(){const T=typeof taxas==="function"?taxas():TAXAS_PAD,p=cfN(S.cf.preco),ent=cfN(S.cf.ent),tr=cfN(S.cf.troca);if(!p)return[];
  const resto=Math.max(0,p-ent-tr),L=[{k:"vista",n:"À vista (PIX/dinheiro)",parc:resto,tot:resto,x:1}];
  const cart=(t,n)=>S.cf.rep?Math.max(0,(p-ent)/(1-t)-tr):resto; // repassar: igual ao Miami Phone (taxa sobre o valor cheio, troca sai depois)
  L.push({k:"debito",n:"Débito",parc:cart(T.debito/100),tot:cart(T.debito/100),x:1});
  for(let n=1;n<=18;n++){const c=cart((T[String(n)]||0)/100,n);L.push({k:String(n),n:n+"x",parc:c/n,tot:c,x:n})}return L}
function cfMsg(l){const p=cfN(S.cf.preco),ent=cfN(S.cf.ent),tr=cfN(S.cf.troca),pre=[ent?"entrada de "+cfR(ent):"",tr?"seu aparelho na troca ("+cfR(tr)+")":""].filter(Boolean).join(" + ");
  return l.k==="vista"?(pre?"Com "+pre+", fica "+cfR(l.tot)+" à vista no PIX.":cfR(l.tot)+" à vista no PIX."):(pre?"Com "+pre+", o restante fica ":"Fica ")+(l.x>1?l.x+"x de "+cfR(l.parc)+(S.cf.rep?"":" sem juros"):cfR(l.tot)+(l.k==="debito"?" no débito":" no crédito à vista"))+"."}
function cfVendaHTML(){const L=cfLinhas(),dest=["vista","10","12","18"];
  const campo=(k,r,ph)=>`<label class="cff"><span>${r}</span><input data-cf="${k}" inputmode="decimal" placeholder="${ph}" value="${esc(S.cf[k])}" autocomplete="off"></label>`;
  return`${campo("preco","Valor do aparelho","Ex.: 9.899,00")}<div class="cf2">${campo("ent","Entrada (PIX/dinheiro)","0,00")}${campo("troca","Aparelho na troca","0,00")}</div>
  <label class="cfrep"><input type="checkbox" data-cfrep ${S.cf.rep?"checked":""}> Repassar a taxa do cartão ao cliente</label>
  ${L.length?`<div class="cflist">${L.map(l=>`<div class="cfl${dest.includes(l.k)?" dest":""}"><span class="cfn">${l.n}</span><span class="cfv">${l.x>1?`<b>${l.x}x ${cfR(l.parc)}</b><small>total ${cfR(l.tot)}</small>`:`<b>${cfR(l.tot)}</b>`}</span><button type="button" data-cfusa="${l.k}" title="Escrever no chat">💬</button><button type="button" data-cfcopia="${l.k}" title="Copiar">📋</button></div>`).join("")}</div>`:`<div class="small muted" style="padding:10px 2px">Digite o valor do aparelho para ver à vista, débito e de 1x a 18x.</div>`}`}
const CF_TECLAS=["C","⌫","%","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",",","="];
function cfBasicaHTML(){return`<div class="cfvisor"><small>${esc(S.cf.hist||"")}</small><b>${esc(S.cf.exp||"0")}</b></div><div class="cfkeys">${CF_TECLAS.map(k=>`<button type="button" data-cfk="${k}" class="${/[÷×−+=]/.test(k)?"cfop":/[C⌫%]/.test(k)?"cffn":""}${k==="0"?" zero":""}">${k}</button>`).join("")}</div>`}
function cfConta(e){const s=String(e).replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/,/g,".").replace(/(\d+(?:\.\d+)?)%/g,"($1/100)");if(!/^[\d+\-*/().\s]+$/.test(s))return NaN;try{return Function('"use strict";return ('+s+")")()}catch(_){return NaN}}
function cfTecla(k){let e=S.cf.exp||"";if(k==="C"){e="";S.cf.hist=""}else if(k==="⌫")e=e.slice(0,-1);else if(k==="="){const r=cfConta(e);if(isFinite(r)){S.cf.hist=e+" =";e=String(Math.round(r*100)/100).replace(".",",")}}else e+=k;S.cf.exp=e;cfPinta()}
function cfPinta(){const w=document.getElementById("cfWin");if(!w)return;const ae=document.activeElement,dentro=ae&&w.contains(ae),foco=dentro&&ae.dataset&&ae.dataset.cf,idF=dentro&&ae.id&&ae.tagName!=="SELECT"?ae.id:"";let pos=null;try{pos=dentro?ae.selectionStart:null}catch(_){}
  const corpo=w.querySelector(".cfcorpo"),rol=corpo.scrollTop;w.classList.toggle("cfgrande",S.cf.aba==="completa");
  corpo.innerHTML=S.cf.aba==="completa"?cfCompletaHTML():S.cf.aba==="venda"?cfVendaHTML():cfBasicaHTML();corpo.scrollTop=rol;
  {const mx=innerWidth-w.offsetWidth-8;if(w.offsetLeft>mx)w.style.left=Math.max(8,mx)+"px"}
  if(idF){const i=document.getElementById(idF);if(i&&w.contains(i)){i.focus();try{if(pos!=null)i.setSelectionRange(pos,pos)}catch(_){}}}w.querySelectorAll("[data-cfaba]").forEach(b=>b.classList.toggle("on",b.dataset.cfaba===S.cf.aba));
  if(foco){const i=w.querySelector('[data-cf="'+foco+'"]');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(_){}}}}
function cfAbre(){let w=document.getElementById("cfWin");if(w){const oculta=w.style.display==="none";w.remove();if(!oculta)return}
  w=document.createElement("div");w.id="cfWin";let pos={};try{pos=JSON.parse(localStorage.getItem("gs_cfpos")||"{}")}catch(_){}
  w.style.left=Math.min(Math.max(8,pos.x??innerWidth-372),innerWidth-120)+"px";w.style.top=Math.min(Math.max(8,pos.y??90),innerHeight-80)+"px";
  w.innerHTML=`<div class="cfhead"><b>🧮 Calculadora</b><span class="cfabas"><button type="button" data-cfaba="completa">Completa</button><button type="button" data-cfaba="venda">Rápida</button><button type="button" data-cfaba="basica">Básica</button></span><button type="button" class="cfx" data-cfpino title="Encaixar na coluna Detalhes / soltar janela">📌</button><button type="button" class="cfx" data-cffecha aria-label="Fechar">✕</button></div><div class="cfcorpo"></div>`;
  document.body.appendChild(w);if(localStorage.getItem("gs_cfsolta")!=="1")w.classList.add("cfdock");cfDock();cfPinta();const i=w.querySelector('[data-cf="preco"],[data-calcbusca="est"]');if(i)i.focus();
  // arrastar pela barra de cima
  const h=w.querySelector(".cfhead");h.onpointerdown=ev=>{if(ev.target.closest("button")||w.classList.contains("cfdock"))return;const ox=ev.clientX-w.offsetLeft,oy=ev.clientY-w.offsetTop;h.setPointerCapture(ev.pointerId);
    h.onpointermove=m=>{w.style.left=Math.min(Math.max(0,m.clientX-ox),innerWidth-80)+"px";w.style.top=Math.min(Math.max(0,m.clientY-oy),innerHeight-40)+"px"};
    h.onpointerup=()=>{h.onpointermove=null;try{localStorage.setItem("gs_cfpos",JSON.stringify({x:w.offsetLeft,y:w.offsetTop}))}catch(_){}}}}
document.addEventListener("input",e=>{const k=e.target&&e.target.dataset&&e.target.dataset.cf;if(!k||!e.target.closest("#cfWin"))return;S.cf[k]=e.target.value;clearTimeout(S._cft);S._cft=setTimeout(cfPinta,250)});
document.addEventListener("change",e=>{if(e.target&&e.target.hasAttribute&&e.target.hasAttribute("data-cfrep")){S.cf.rep=e.target.checked;cfPinta()}});
document.addEventListener("click",async e=>{if(!e.target.closest)return;
  if(e.target.closest("[data-c3calc]")){e.preventDefault();cfAbre();return}
  if(!e.target.closest("#cfWin"))return;const t=e.target;
  if(t.closest("[data-cffecha]")){document.getElementById("cfWin").remove();return}
  const a=t.closest("[data-cfaba]");if(a){S.cf.aba=a.dataset.cfaba;cfPinta();return}
  const k=t.closest("[data-cfk]");if(k){cfTecla(k.dataset.cfk);return}
  const c=t.closest("[data-cfcopia],[data-cfusa]");if(c){const l=cfLinhas().find(x=>x.k===(c.dataset.cfcopia||c.dataset.cfusa));if(!l)return;const m=cfMsg(l);
    if(c.dataset.cfusa){const ta=document.getElementById("chatMsg");if(!ta){toast("Abra uma conversa para escrever no chat.");return}ta.value=(ta.value.trim()?ta.value.trim()+" ":"")+m;delete ta.dataset.pre;ta.dispatchEvent(new Event("input",{bubbles:true}));ta.focus();toast("✍️ No chat: "+m)}
    else{try{await navigator.clipboard.writeText(m);toast("📋 Copiado: "+m)}catch(_){toast(m)}}}});
// teclado na aba Básica (quando a janela está aberta e o foco não está num campo) + Alt+C abre/fecha
document.addEventListener("keydown",e=>{if(e.altKey&&(e.key==="c"||e.key==="C")){e.preventDefault();cfAbre();return}
  const w=document.getElementById("cfWin");if(!w||S.cf.aba!=="basica")return;const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName))return;
  const mapa={"*":"×","/":"÷","-":"−","+":"+",Enter:"=","=":"=",Backspace:"⌫",Escape:"C",".":",",",":",","%":"%"};const k=/^\d$/.test(e.key)?e.key:mapa[e.key];if(k){e.preventDefault();cfTecla(k)}});
// botão 🧮 ao lado de Mídia e Template
{const _b=c3Barra;c3Barra=function(C){return _b.apply(this,arguments).replace('<button type="button" class="ghost sm" data-c3mid>','<button type="button" class="ghost sm" data-c3calc>🧮 Calculadora</button><button type="button" class="ghost sm" data-c3mid>')}}
(()=>{const st=document.createElement("style");st.textContent=`.c3barra [data-c3calc]{margin-left:auto}.c3barra [data-c3mid]{margin-left:0!important}
#cfWin{position:fixed;z-index:400;width:350px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);display:flex;flex-direction:column;background:#15151B;border:1px solid #3A3226;border-radius:14px;box-shadow:0 18px 50px #000c;color:#E4E4E7;font-size:.8rem;overflow:hidden}
#cfWin .cfhead{display:flex;align-items:center;gap:8px;padding:8px 10px;background:linear-gradient(180deg,#1C1A14,#15151B);border-bottom:1px solid #2A2620;cursor:move;user-select:none;touch-action:none}
#cfWin .cfhead b{background:linear-gradient(180deg,#FFE7A3,#E5B94F 60%,#B7882C);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap}
#cfWin .cfabas{display:flex;gap:4px;margin-left:auto}#cfWin .cfabas button,#cfWin .cfx{background:#1D1D24;border:1px solid #2E2E36;color:#A1A1AA;border-radius:8px;padding:3px 9px;font-size:.72rem;cursor:pointer}
#cfWin .cfabas button.on{border-color:#E5B94F;color:#FFD978}#cfWin .cfx{padding:3px 7px}
#cfWin .cfcorpo{padding:10px;overflow:auto}#cfWin .cff{display:block;margin-bottom:8px}#cfWin .cff span{display:block;color:#8A8A92;font-size:.68rem;margin-bottom:3px}
#cfWin .cff input{width:100%;background:#0F0F13;border:1px solid #2A2A30;border-radius:9px;color:#F4F4F5;padding:8px 10px;font-size:.95rem;font-variant-numeric:tabular-nums}#cfWin .cff input:focus{border-color:#E5B94F;outline:none}
#cfWin .cf2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#cfWin .cfrep{display:flex;align-items:center;gap:6px;color:#A1A1AA;font-size:.72rem;margin:2px 0 8px}
#cfWin .cflist{display:flex;flex-direction:column;gap:3px;max-height:300px;overflow:auto}
#cfWin .cfl{display:grid;grid-template-columns:84px 1fr auto auto;align-items:center;gap:6px;padding:5px 7px;border-radius:8px;background:#101016;border:1px solid #1F1F26}
#cfWin .cfl.dest{border-color:#4A3D1C;background:#16140E}#cfWin .cfn{color:#8A8A92;font-size:.72rem}#cfWin .cfv b{display:block;font-variant-numeric:tabular-nums}#cfWin .cfv small{color:#71717A;font-size:.64rem}
#cfWin .cfl button{background:none;border:0;cursor:pointer;font-size:.85rem;padding:2px;opacity:.75}#cfWin .cfl button:hover{opacity:1}
#cfWin .cfvisor{background:#0F0F13;border:1px solid #2A2A30;border-radius:10px;padding:10px 12px;text-align:right;margin-bottom:8px;min-height:62px}
#cfWin .cfvisor small{display:block;color:#71717A;min-height:1em}#cfWin .cfvisor b{display:block;font-size:1.6rem;font-variant-numeric:tabular-nums;word-break:break-all}
#cfWin .cfkeys{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}#cfWin .cfkeys button{background:#1D1D24;border:1px solid #2A2A30;color:#F4F4F5;border-radius:10px;padding:11px 0;font-size:1rem;cursor:pointer}
#cfWin .cfkeys button:hover{background:#26262E}#cfWin .cfkeys .cfop{color:#FFD978;border-color:#4A3D1C}#cfWin .cfkeys .cffn{color:#A1A1AA}#cfWin .cfkeys .zero{grid-column:span 2}
#cfWin .cfkeys [data-cfk="="]{background:#E5B94F;color:#111;border-color:#E5B94F}`;document.head.appendChild(st)})();
// o tema geral do site pinta campos/botões de branco: aqui tudo fica no tema da DIANA (forçado)
(()=>{const st=document.createElement("style");st.textContent=`
#cfWin input[data-cf]{background:#0F0F13!important;color:#F4F4F5!important;border:1px solid #2A2A30!important;box-shadow:none!important;height:auto!important;min-height:0!important}
#cfWin input[data-cf]::placeholder{color:#52525B!important}
#cfWin input[type=checkbox]{appearance:auto!important;-webkit-appearance:checkbox!important;width:15px!important;height:15px!important;min-height:0!important;margin:0!important;padding:0!important;accent-color:#E5B94F;background:none!important;border:0!important;flex:none}
#cfWin .cfhead b{background:none!important;-webkit-text-fill-color:#FFD978!important;color:#FFD978!important}
#cfWin button{box-shadow:none!important;min-height:0!important;height:auto!important;width:auto;line-height:1.2!important}
#cfWin .cfabas button,#cfWin .cfx{background:#1D1D24!important;color:#A1A1AA!important;border:1px solid #2E2E36!important;border-radius:8px!important;padding:3px 9px!important;font-size:.72rem!important}
#cfWin .cfabas button.on{border-color:#E5B94F!important;color:#FFD978!important}
#cfWin .cfl button{background:none!important;border:0!important;padding:2px 3px!important;border-radius:6px!important;font-size:.85rem!important}
#cfWin .cfl button:hover{background:#22222A!important}
#cfWin .cfkeys button{background:#1D1D24!important;border:1px solid #2A2A30!important;color:#F4F4F5!important;border-radius:10px!important;padding:11px 0!important;font-size:1rem!important;width:100%!important}
#cfWin .cfkeys .cfop{color:#FFD978!important;border-color:#4A3D1C!important}#cfWin .cfkeys .cffn{color:#A1A1AA!important}
#cfWin .cfkeys [data-cfk="="]{background:#E5B94F!important;color:#111!important;border-color:#E5B94F!important}
.c3barra{flex-wrap:nowrap}.c3barra>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.c3barra>button{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:4px;white-space:nowrap!important;flex:none!important;width:auto!important}`;document.head.appendChild(st)})();

// ===== ABA "COMPLETA": a calculadora inteira do Miami Phone (estoque, orçamento, custo/piso e lucro, desconto, iPhone na troca,
// avaliação do usado, modelo da mensagem, todas as parcelas 1x–21x e as taxas), aqui dentro, no tema da DIANA. Mesmos dados (S.calc).
function cfCompletaHTML(){
  if(!S.estoque&&typeof mpGaranteEstoque==="function"&&!S._cfEst){S._cfEst=1;mpGaranteEstoque().then(()=>{S._cfEst=0;cfPinta()}).catch(()=>{S._cfEst=0})}
  let h;try{h=VIEWS.calc()}catch(e){return'<div class="small muted" style="padding:10px">Não abriu a calculadora completa: '+esc(e.message||e)+'</div>'}
  return'<div class="cfmp">'+h.split('<button class="sm" data-copy="calcMsg">Copiar</button>').join('<button class="sm" data-copy="calcMsg">📋 Copiar</button><button class="sm pri" data-cfmsgchat>💬 No chat</button>')+'</div>'}
const CF_MAPA={cDesc:"desconto",cPreco:"preco",cCusto:"custo",cEnt:"entrada",cUs:"usado",cRev:"revenda",cForma:"forma",cAcr:"acrescimo",cEst:"estado",cTrM:"trModelo",cTrG:"trGb",cTrC:"trCor"};
// o que a calculadora do Miami Phone redesenha (renderNow) vira redesenho só da janelinha quando o toque foi nela
let cfAg=0;["click","change","input","keydown","pointerdown"].forEach(t=>window.addEventListener(t,e=>{if(e.target&&e.target.closest&&e.target.closest("#cfWin .cfmp")){cfAg++;setTimeout(()=>cfAg--,0)}},true));
setTimeout(()=>{const _rn=renderNow;renderNow=function(){if(cfAg>0||S._cfAsync){cfPinta();return}return _rn.apply(this,arguments)}},0);
document.addEventListener("change",e=>{const el=e.target;if(!el||!el.closest||!el.closest("#cfWin .cfmp"))return;const k=CF_MAPA[el.id];if(k){S.calc[k]=el.value;setTimeout(cfPinta,0)}});
document.addEventListener("click",async e=>{const t=e.target;if(!t.closest||!t.closest("#cfWin .cfmp"))return;
  const ac=t.closest("[data-act]");if(ac&&typeof ACT!=="undefined"&&ACT[ac.dataset.act]){e.preventDefault();S._cfAsync=1;try{await ACT[ac.dataset.act](ac)}finally{S._cfAsync=0}cfPinta();return}
  const cp=t.closest("[data-copy]");if(cp){e.preventDefault();const el=document.querySelector("#cfWin #"+cp.dataset.copy);copyText(el?el.textContent:"",cp);return}
  if(t.closest("[data-cfmsgchat]")){e.preventDefault();const el=document.querySelector("#cfWin #calcMsg"),m=el?el.textContent.trim():"";if(!m)return;const ta=document.getElementById("chatMsg");
    if(!ta){toast("Abra uma conversa para escrever no chat.");return}ta.value=(ta.value.trim()?ta.value.trim()+"\n\n":"")+m;delete ta.dataset.pre;ta.dispatchEvent(new Event("input",{bubbles:true}));ta.focus();toast("✍️ Mensagem no chat")}});
(()=>{const st=document.createElement("style");st.textContent=`
#cfWin.cfgrande{width:600px}
#cfWin .cfmp .vh{display:none!important}
#cfWin .cfmp>.grid.g2{display:flex!important;flex-direction:column;gap:10px}
#cfWin .cfmp .grid{display:grid;gap:8px}#cfWin .cfmp .card .grid.g2{grid-template-columns:1fr 1fr}#cfWin .cfmp .grid.g4{grid-template-columns:repeat(4,1fr)}
#cfWin .cfmp .card{background:#101016!important;border:1px solid #23232A!important;border-radius:12px!important;padding:10px 12px!important;box-shadow:none!important;margin:0 0 10px!important;color:#E4E4E7!important}
#cfWin .cfmp h3{font-size:.8rem!important;color:#FFD978!important;margin:10px 0 6px!important}#cfWin .cfmp .card>h3:first-child{margin-top:0!important}#cfWin .cfmp h3 small{color:#71717A;font-weight:400}
#cfWin .cfmp label.f{display:flex;flex-direction:column;gap:3px;color:#8A8A92!important;font-size:.68rem!important;margin:0 0 6px}
#cfWin .cfmp input,#cfWin .cfmp select,#cfWin .cfmp textarea{width:100%!important;background:#0F0F13!important;color:#F4F4F5!important;border:1px solid #2A2A30!important;border-radius:9px!important;padding:7px 9px!important;font-size:.82rem!important;box-shadow:none!important;height:auto!important;min-height:0!important}
#cfWin .cfmp input:focus,#cfWin .cfmp select:focus,#cfWin .cfmp textarea:focus{border-color:#E5B94F!important;outline:none}
#cfWin .cfmp .calcres{display:flex;flex-direction:column;gap:3px;margin:-2px 0 6px;max-height:190px;overflow:auto}
#cfWin .cfmp .calcres button{display:flex!important;justify-content:space-between;gap:8px;text-align:left;background:#16161C!important;border:1px solid #26262C!important;color:#E4E4E7!important;border-radius:8px!important;padding:6px 9px!important;font-size:.76rem!important;width:100%!important;cursor:pointer}
#cfWin .cfmp .calcres button:hover{border-color:#5A4A1E!important}#cfWin .cfmp .calcres small{color:#FFD978}
#cfWin .cfmp .calcsel{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#16140E;border:1px solid #4A3D1C;border-radius:9px;padding:6px 9px;margin-bottom:8px;color:#FFE7A3}
#cfWin .cfmp .calcsel button{background:none!important;border:0!important;color:#A1A1AA!important;cursor:pointer}
#cfWin .cfmp .row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#cfWin .cfmp .row.sp{justify-content:space-between;margin-top:10px}
#cfWin .cfmp .sm{background:#1D1D24!important;border:1px solid #2E2E36!important;color:#D4D4D8!important;border-radius:8px!important;padding:4px 10px!important;font-size:.72rem!important;cursor:pointer;width:auto!important}
#cfWin .cfmp .sm.pri{background:#E5B94F!important;color:#111!important;border-color:#E5B94F!important}
#cfWin .cfmp .verdict{border-radius:10px;padding:8px 10px;font-size:.78rem;margin:4px 0;border:1px solid #2A2A30;background:#141418}
#cfWin .cfmp .verdict.good{border-color:#1E4A2E;background:#0F1A13;color:#86EFAC}#cfWin .cfmp .verdict.warn{border-color:#4A3D1C;background:#17140C;color:#FDE68A}#cfWin .cfmp .verdict.bad{border-color:#5A1E1E;background:#1A0F0F;color:#FCA5A5}
#cfWin .cfmp dl.res{display:grid;grid-template-columns:1fr auto;gap:4px 10px;margin:8px 0;font-size:.78rem}#cfWin .cfmp dl.res dt{color:#8A8A92}#cfWin .cfmp dl.res dd{margin:0;text-align:right;font-variant-numeric:tabular-nums;color:#F4F4F5}
#cfWin .cfmp .c-good{color:#86EFAC!important}#cfWin .cfmp .c-bad{color:#FCA5A5!important}
#cfWin .cfmp .bubble{white-space:pre-wrap;background:#0F1A13;border:1px solid #1E4A2E;border-radius:10px;padding:9px 11px;margin-top:6px;font-size:.8rem;color:#E4E4E7}
#cfWin .cfmp .empty{color:#71717A;padding:8px 0}#cfWin .cfmp .small{font-size:.72rem;color:#A1A1AA}#cfWin .cfmp .muted{color:#71717A}
#cfWin .cfmp .tw{max-height:260px;overflow:auto}#cfWin .cfmp table.tparc{width:100%;border-collapse:collapse;font-size:.74rem}#cfWin .cfmp .tparc th{color:#71717A;text-align:left;font-weight:500;position:sticky;top:0;background:#101016}
#cfWin .cfmp .tparc td,#cfWin .cfmp .tparc th{padding:4px 6px;border-bottom:1px solid #1C1C22;color:#D4D4D8}#cfWin .cfmp .tparc .n{text-align:right;font-variant-numeric:tabular-nums}
#cfWin .cfmp details.help{background:#101016;border:1px solid #23232A;border-radius:12px;padding:8px 12px;color:#A1A1AA;font-size:.74rem}#cfWin .cfmp details.help summary{cursor:pointer;color:#D4D4D8}
#cfWin .cfmp .calcmod{margin-top:8px;border-top:1px solid #23232A;padding-top:8px}#cfWin .cfmp .calcvars{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}`;document.head.appendChild(st)})();
// teclas da Básica: número/sinal bem no centro, todas do mesmo tamanho, sem a setinha do site
(()=>{const st=document.createElement("style");st.textContent=`#cfWin .cfkeys button{display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;height:52px!important;padding:0!important;font-size:1.15rem!important;font-weight:600!important;position:relative}
#cfWin .cfkeys button::before,#cfWin .cfkeys button::after{content:none!important;display:none!important}
#cfWin .cfkeys .cfop{font-size:1.35rem!important}#cfWin .cfvisor b{text-align:right}`;document.head.appendChild(st)})();

// 22/12/2026 (Paulo): a calculadora abre ENCAIXADA na coluna da direita (Detalhes) da conversa, como era antes; 📌 solta/encaixa.
function cfDock(){const w=document.getElementById("cfWin");if(!w)return;const r=document.querySelector(".c3r");
  // 27/12/2026: aberta na conversa, ela some ao ir para outra aba (Follow-up, Pipeline…) e volta, com os valores, ao voltar para a conversa
  if(w.classList.contains("cfdock")&&w.dataset.daconversa&&!r){w.style.setProperty("display","none","important");return}
  w.style.removeProperty("display");
  if(!w.classList.contains("cfdock")||!r||r.offsetWidth<200){if(w.classList.contains("cfencaixada")){w.classList.remove("cfencaixada");["left","top","width","height"].forEach(k=>w.style.removeProperty(k));w.style.left=Math.max(8,innerWidth-w.offsetWidth-12)+"px";w.style.top="90px"}return}
  w.dataset.daconversa="1";
  const b=r.getBoundingClientRect();w.classList.add("cfencaixada");w.style.setProperty("left",b.left+"px","important");w.style.setProperty("top",Math.max(0,b.top)+"px","important");
  w.style.setProperty("width",b.width+"px","important");w.style.setProperty("height",Math.min(innerHeight-Math.max(0,b.top),b.height)+"px","important")}
setInterval(cfDock,500);addEventListener("resize",cfDock);
document.addEventListener("click",e=>{const p=e.target.closest&&e.target.closest("[data-cfpino]");if(!p)return;e.preventDefault();const w=document.getElementById("cfWin");if(!w)return;
  const solta=w.classList.contains("cfdock");w.classList.toggle("cfdock",!solta);try{localStorage.setItem("gs_cfsolta",solta?"1":"0")}catch(_){}
  if(solta){["left","top","width","height"].forEach(k=>w.style.removeProperty(k));w.classList.remove("cfencaixada");w.style.left=Math.max(8,innerWidth-372)+"px";w.style.top="90px"}cfDock();cfPinta()},true);

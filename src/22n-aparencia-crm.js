// 04/12/2026 — APARÊNCIA DO APP DIANA CRM (pedido do Paulo): igual à Gerência, cada vendedor escolhe no ⚙ Ajustes
// o fundo (foto da galeria ou um dos prontos), a cor dos botões e o quanto a foto escurece. Vale só no aparelho dele.
// Fica separado do tema da Gerência ("gs-tema"), porque no endereço da DIANA esse tema é zerado a cada abertura.
// As fotos da galeria usam a mesma gaveta da Gerência (gs-fundos / FUNDOS_MEUS).
const CRMV_CORES={dourado:{n:"Dourado",c:"#E5B94F",c2:"#F2CB6B",tx:"#1d1a26"},roxo:{n:"Roxo",c:"#7c5cff",c2:"#9d85ff",tx:"#fff"},azul:{n:"Azul",c:"#2f7bff",c2:"#5a97ff",tx:"#fff"},
  verde:{n:"Verde",c:"#12b886",c2:"#3dd1a3",tx:"#fff"},rosa:{n:"Rosa",c:"#e8408a",c2:"#f06aa5",tx:"#fff"},laranja:{n:"Laranja",c:"#ff7a1a",c2:"#ff9a4d",tx:"#1d1a26"},
  vermelho:{n:"Vermelho",c:"#e5383b",c2:"#ef6466",tx:"#fff"},prata:{n:"Prata",c:"#c9ccd3",c2:"#e6e8ec",tx:"#1d1a26"}};
function crmvLe(){try{return JSON.parse(localStorage.getItem("crm-visual")||"{}")}catch(_){return{}}}
function crmvSalva(mud){const v=crmvLe();Object.assign(v,mud);try{localStorage.setItem("crm-visual",JSON.stringify(v))}catch(_){}crmvAplica()}
function crmvRgba(hex,a){const n=parseInt(hex.slice(1),16);return"rgba("+(n>>16&255)+","+(n>>8&255)+","+(n&255)+","+a+")"}
function crmvAplica(){let st=document.getElementById("crmVis");if(!st){st=document.createElement("style");st.id="crmVis"}
  document.body.appendChild(st); // sempre por último: ganha das regras douradas fixas
  {const k0=crmvLe().cor;const C0=CRMV_CORES[k0]||CRMV_CORES.dourado;document.documentElement.style.setProperty("--crmac",C0.c);document.documentElement.style.setProperty("--crmac2",C0.c2)}
  const v=crmvLe(),k=CRMV_CORES[v.cor]?v.cor:"dourado",C=CRMV_CORES[k],f=v.fundo&&typeof FUNDOS!=="undefined"?FUNDOS[v.fundo]:null;
  const esc=v.escuro===undefined||v.escuro===""?(f&&!f.escuro?65:55):+v.escuro,veu="rgba(0,0,0,"+Math.max(0,Math.min(95,esc))/100+")";
  const L="html.mpcrm body:not(.chatcheio)",LD="html.mpcrm.dds body:not(.chatcheio) #main #dianaConteudo",btn=`background:linear-gradient(180deg,${C.c2},${C.c})!important;border:0!important;box-shadow:0 3px 10px ${crmvRgba(C.c,.35)}!important`;
  let css=`
${LD} .wtools button{${btn}}
${LD} .wtools button::before{color:${C.tx}!important;-webkit-text-fill-color:${C.tx}!important}
html.mpcrm .wabadge{background:${C.c}!important;color:${C.tx}!important}
html.mpcrm .wchips button.on,html.mpcrm .wchips button[aria-pressed="true"]{background:${crmvRgba(C.c,.2)}!important;color:${C.c2}!important;-webkit-text-fill-color:${C.c2}!important;border-color:${crmvRgba(C.c,.65)}!important}
html.mpcrm .convitem .crmavatar{color:${C.c2}!important;-webkit-text-fill-color:${C.c2}!important;border-color:${crmvRgba(C.c,.6)}!important}
html body.chatcheio .crmenvia #chatMic,html body.chatcheio .crmenvia [data-crm="chatenviar"],html body.chatcheio #dianaConteudo .crmenvia #chatMic,html body.chatcheio #dianaConteudo .crmenvia [data-crm="chatenviar"]{background:linear-gradient(180deg,${C.c2},${C.c})!important;color:${C.tx}!important}
#crmAj input[type=checkbox],#crmAj input[type=range]{accent-color:${C.c}!important}
#crmAj .fundos{display:flex;gap:10px;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;padding:4px 2px 8px;margin-top:8px;scrollbar-width:none}#crmAj .fundos::-webkit-scrollbar{display:none}
#crmAj .fundoit{flex:0 0 88px;width:88px;position:relative}
#crmAj .fundos button.crmvfun{display:block!important;width:100%!important;height:auto!important;min-height:0!important;padding:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:inherit!important;text-align:center;border-radius:0!important}
#crmAj .fundos i{display:block;width:100%;aspect-ratio:9/16;border-radius:14px;background-size:cover;background-position:center;border:1px solid rgba(160,160,165,.45);box-sizing:border-box}
#crmAj .fundos .fundopad{background:linear-gradient(180deg,#1b1810,#0c0a05)}
#crmAj .fundos span{display:block;margin-top:6px;font-size:.68rem;font-weight:700;line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#crmAj .fundoadd{display:block;text-align:center;cursor:pointer;color:inherit}#crmAj .fundoadd i{display:flex;align-items:center;justify-content:center;font-style:normal;font-size:2rem;border-style:dashed!important;background:rgba(127,127,127,.12)}#crmAj .fundoadd input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
#crmAj .fundotira{position:absolute!important;top:4px;right:4px;width:24px!important;height:24px!important;min-height:0!important;padding:0!important;border-radius:50%!important;background:rgba(0,0,0,.7)!important;color:#fff!important;border:0!important;font-size:.7rem!important}
#crmAj .crmvcor[aria-pressed="true"] i,#crmAj .crmvfun[aria-pressed="true"] i{outline:3px solid ${C.c};outline-offset:2px}`;
  if(f){const img=`linear-gradient(${veu},${veu}),url("${f.img}")`;
    css+=`
${L},${L} .dshell,${LD}{background:transparent!important}
html.mpcrm:has(body:not(.chatcheio)){background:${img} center/cover no-repeat fixed,${f.cor||"#000"}!important}${L}{background:transparent!important}
html.mpcrm .crmchat.full.wa,html.mpcrm body.chatcheio .crmchat.full.wa{background:${img} center/cover no-repeat fixed,${f.cor||"#000"}!important}`}
  st.textContent=css}
// cartão do ⚙ Ajustes
function crmvCartao(){const v=crmvLe(),k=CRMV_CORES[v.cor]?v.cor:"dourado",fz=v.fundo||"",f=fz&&FUNDOS[fz],esc=v.escuro===undefined||v.escuro===""?(f&&!f.escuro?65:55):+v.escuro;
  const lista=[["","Original",""],...FUNDOS_MEUS.map(x=>[x.id,x.n,x.img,1]),...Object.entries(FUNDOS).filter(([id])=>!/^meu/.test(id)).map(([id,x])=>[id,x.n,x.img])];
  return`<div class="card"><h3>🎨 Aparência <small>vale só neste celular</small></h3>
   <div class="small muted">Fundo do app</div>
   <div class="fundos" data-noswipe><label class="fundoit fundoadd"><i>＋</i><span>Da galeria</span><input type="file" accept="image/*" data-crmvfoto></label>${lista.map(([id,n,img,meu])=>`<div class="fundoit"><button type="button" class="crmvfun" data-crmvfundo="${id}" aria-pressed="${fz===id}"><i${img?` style="background-image:url('${img}')"`:' class="fundopad"'}></i><span>${esc_(n)}</span></button>${meu?`<button type="button" class="fundotira" data-crmvtira="${id}" aria-label="Tirar esta foto">✕</button>`:""}</div>`).join("")}</div>
   ${f?`<div class="small muted" style="margin-top:12px">Escurecer a foto (para ler bem): <b id="crmvEscTxt">${esc}%</b></div><div class="row" style="gap:10px;flex-wrap:nowrap;align-items:center"><span class="small">Clara</span><input type="range" min="0" max="90" step="5" value="${esc}" data-crmvesc aria-label="Escurecer a foto"><span class="small">Escura</span></div>`:""}
   <div class="small muted" style="margin-top:12px">Cor dos botões e destaques</div>
   <div class="temacores">${Object.entries(CRMV_CORES).map(([id,c])=>`<button type="button" class="crmvcor" data-crmvcor="${id}" aria-pressed="${k===id}" style="--tc:${c.c}" aria-label="${c.n}"><i></i><span>${c.n}</span></button>`).join("")}</div></div>`}
function esc_(s){return typeof esc==="function"?esc(s):String(s)}
async function crmvFoto(arq){let im;try{im=await createImageBitmap(arq)}catch(_){throw new Error("Não consegui abrir essa foto. Tente outra.")}
  const k=Math.min(1,1170/im.width,2100/im.height),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);
  const mi=document.createElement("canvas");mi.width=mi.height=24;const mx=mi.getContext("2d");mx.drawImage(c,0,0,24,24);const d=mx.getImageData(0,0,24,24).data;let lum=0,r=0,g=0,b=0;
  for(let i=0;i<d.length;i+=4){lum+=.299*d[i]+.587*d[i+1]+.114*d[i+2];r+=d[i];g+=d[i+1];b+=d[i+2]}const n=d.length/4;lum/=n;
  const cor="#"+[r,g,b].map(x=>("0"+Math.round(x/n).toString(16)).slice(-2)).join(""),id="meu"+Date.now(),num=FUNDOS_MEUS.reduce((a,x)=>Math.max(a,+(/\d+$/.exec(x.n)||[0])[0]),0)+1;
  for(const q of[.78,.62,.48]){const fo={id,n:"Minha foto "+num,img:c.toDataURL("image/jpeg",q),cor,veu:"rgba(0,0,0,.4)",escuro:lum<150};if(fundosGrava([fo].concat(FUNDOS_MEUS))){FUNDOS[id]=fo;crmvSalva({fundo:id,escuro:""});return}}
  throw new Error("Sem espaço para guardar mais fotos neste aparelho. Toque no ✕ de uma foto sua e tente de novo.")}
function crmvRedesenha(o){const b=o.querySelector(".ajbox"),y=b?b.scrollTop:0;o.innerHTML=crmAjustesHTML();crmAjLiga(o);crmvLiga(o);const b2=o.querySelector(".ajbox");if(b2)b2.scrollTop=y}
function crmvLiga(o){
  o.querySelectorAll("[data-crmvfundo]").forEach(b=>b.onclick=()=>{crmvSalva({fundo:b.dataset.crmvfundo,escuro:""});tique();crmvRedesenha(o)});
  o.querySelectorAll("[data-crmvcor]").forEach(b=>b.onclick=()=>{crmvSalva({cor:b.dataset.crmvcor});tique();crmvRedesenha(o)});
  o.querySelectorAll("[data-crmvtira]").forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.crmvtira;fundosGrava(FUNDOS_MEUS.filter(x=>x.id!==id));delete FUNDOS[id];if(crmvLe().fundo===id)crmvSalva({fundo:""});else crmvAplica();tique();crmvRedesenha(o)});
  o.querySelectorAll("[data-crmvesc]").forEach(i=>{i.oninput=()=>{crmvSalva({escuro:+i.value});const t=o.querySelector("#crmvEscTxt");if(t)t.textContent=i.value+"%"}});
  o.querySelectorAll("[data-crmvfoto]").forEach(i=>i.onchange=async()=>{const f=i.files&&i.files[0];i.value="";if(!f)return;toast("Preparando a foto…");try{await crmvFoto(f);tique();toast("Fundo trocado");crmvRedesenha(o)}catch(e){toast(e.message)}})}
// liga no ⚙ Ajustes do CRM: o cartão entra logo depois do nome do vendedor
{const _h=crmAjustesHTML;crmAjustesHTML=function(){const h=_h();return h.replace('<div class="card"><h3>Teclado</h3>',()=>crmvCartao()+'<div class="card"><h3>Teclado</h3>')}}
{const _a=crmAjustesAbre;crmAjustesAbre=function(){_a();const o=document.getElementById("crmAj");if(o)crmvLiga(o)}}
crmvAplica();

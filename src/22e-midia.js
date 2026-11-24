// 🎬 MÍDIA (ao lado do 📋 Template): biblioteca de vídeos, fotos e áudios prontos para mandar ao lead em 1 toque.
// Guardada no Blob (pasta midia/) + Redis ("midia:lib"). Qualquer um sobe e manda; só o gerente tira.
S.midLib=null;S.midFiltro="todos";
const MID_IC={video:"📹",foto:"📸",audio:"🎤"};
async function midCarrega(){try{const j=await fetch("/api/ads?op=midia_lib",{credentials:"same-origin"}).then(r=>r.json());S.midLib=j.itens||[]}catch(_){S.midLib=S.midLib||[]}}
function midCard(x){const prev=x.tipo==="foto"?`<img src="${esc(x.url)}" loading="lazy" alt="">`:x.tipo==="video"?`<video src="${esc(x.url)}#t=0.5" preload="metadata" muted playsinline></video>`:`<div class="midaud">🎤</div>`;
  return`<div class="midcard"><div class="midprev" data-midver="${esc(x.id)}">${prev}<span class="midtag">${MID_IC[x.tipo]||"📎"}</span></div><div class="midnome" title="${esc(x.nome)}">${esc(x.nome)}</div>
  <div class="midbts"><button type="button" class="pri sm" data-midenv="${esc(x.id)}">Enviar</button>${mpEhVendApp()?"":`<button type="button" class="ghost sm" data-midtira="${esc(x.id)}" aria-label="Tirar">✕</button>`}</div></div>`}
function midPainel(){const L=(S.midLib||[]).filter(x=>S.midFiltro==="todos"||x.tipo===S.midFiltro);
  return`<div class="midtopo"><b>🎬 Mídia pronta</b><span class="midfil">${[["todos","Todos"],["video","📹 Vídeos"],["foto","📸 Fotos"],["audio","🎤 Áudios"]].map(([k,n])=>`<button type="button" class="ghost sm${S.midFiltro===k?" on":""}" data-midfil="${k}">${n}</button>`).join("")}</span>
   <label class="ghost sm midadd">+ Adicionar<input type="file" id="midArq" accept="video/*,image/*,audio/*" multiple hidden></label></div>
  ${S.midLib===null?'<div class="small muted" style="padding:10px">Carregando…</div>':L.length?`<div class="midgrade">${L.map(midCard).join("")}</div>`:`<div class="small muted" style="padding:10px">Nada aqui ainda. Toque em <b>+ Adicionar</b> e suba seus vídeos (aparelho na mão, unboxing), fotos reais e áudios de garantia — depois é só tocar em Enviar em qualquer conversa.</div>`}`}
function midAbre(bt){const ant=document.getElementById("c3Mid");if(ant){ant.remove();return}const t=document.getElementById("c3Tpl");if(t)t.remove();
  const p=document.createElement("div");p.id="c3Mid";p.className="c3tpl c3mid";p.innerHTML=midPainel();bt.closest(".c3barra").appendChild(p);
  if(S.midLib===null)midCarrega().then(()=>{const q=document.getElementById("c3Mid");if(q)q.innerHTML=midPainel()})}
function midRepinta(){const q=document.getElementById("c3Mid");if(q)q.innerHTML=midPainel()}
// subir arquivos para a biblioteca
async function midSobe(files){if(!files||!files.length)return;for(const f of files){const tipo=/^video\//.test(f.type)?"video":/^audio\//.test(f.type)?"audio":"foto";
  toast("Subindo "+f.name+"…");
  try{blobCli=blobCli||await import("https://esm.sh/@vercel/blob@2.8.2/client");const ext=(f.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"")||"bin";
    const up=await blobCli.upload("midia/"+tipo+"."+ext,f,{access:"public",handleUploadUrl:"/api/midia?op=blob",contentType:f.type||undefined,multipart:f.size>15*1024*1024});
    const r=await fetch("/api/ads?op=midia_lib_add",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:up.url,tipo,mime:f.type,nome:f.name.replace(/\.[^.]+$/,""),por:S.nome||"Paulo"})});
    const j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"erro");(S.midLib=S.midLib||[]).unshift(j);midRepinta();toast("✅ "+j.nome+" na biblioteca")}
  catch(e){toast("Não subiu "+f.name+": "+String(e.message||e).replace(/^Vercel Blob: /,""))}}}
// mandar para a conversa aberta
async function midEnvia(x){const C=S.crmChat;if(!C)return;document.getElementById("c3Mid")&&document.getElementById("c3Mid").remove();
  if(x.tipo==="video"){if(String(C.id).startsWith("w:")){toast("Vídeo pelo WhatsApp da DIANA ainda não dá — mande pelo número principal.");return}
    const e={id:Date.now().toString(36),conv:C.id,tipo:"VIDEO",leg:"",fase:"Mandando o vídeo…"};S.envios.push(e);const cb=$("#chatBox");if(cb){cb.insertAdjacentHTML("beforeend",envioHTML(e));cb.scrollTop=cb.scrollHeight}
    const tira=ms=>setTimeout(()=>{S.envios=S.envios.filter(y=>y!==e);chatPinta()||render()},ms);
    try{const r=await fetch("/api/midia",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tipo:"VIDEO",conv:C.id,url:x.url,legenda:"",manter:true})}),j=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);e.fase="Enviado ✓";envioAtualiza(e);tique();if(S.dc.chat)S.dc.chat.rolar=true;setTimeout(()=>dcChat(true),2500);tira(4000)}
    catch(err){e.erro=String(err.message||err);envioAtualiza(e);toast("Não foi: "+e.erro);tira(10000)}return}
  try{const b=await fetch(x.url).then(r=>{if(!r.ok)throw new Error("arquivo sumiu");return r.blob()});
    if(x.tipo==="foto")fotoEscolhida(new File([b],(x.nome||"foto")+".jpg",{type:b.type||"image/jpeg"}));
    else midiaManda("AUDIO",b,"",{})}catch(e){toast("Não deu: "+e.message)}}
document.addEventListener("click",async e=>{if(!e.target.closest)return;
  const bt=e.target.closest("[data-c3mid]");if(bt){e.preventDefault();midAbre(bt);return}
  const f=e.target.closest("[data-midfil]");if(f){S.midFiltro=f.dataset.midfil;midRepinta();return}
  const en=e.target.closest("[data-midenv]");if(en){const x=(S.midLib||[]).find(y=>y.id===en.dataset.midenv);if(x)midEnvia(x);return}
  const ver=e.target.closest("[data-midver]");if(ver){const x=(S.midLib||[]).find(y=>y.id===ver.dataset.midver);if(x&&x.tipo!=="audio")window.open(x.url,"_blank");else if(x){new Audio(x.url).play().catch(()=>{})}return}
  const ti=e.target.closest("[data-midtira]");if(ti){const id=ti.dataset.midtira,ant=(S.midLib||[]).find(y=>y.id===id);S.midLib=(S.midLib||[]).filter(y=>y.id!==id);midRepinta();
    let desfeito=false;if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("Mídia tirada",()=>{desfeito=true;S.midLib.unshift(ant);midRepinta()});
    setTimeout(()=>{if(!desfeito)fetch("/api/ads?op=midia_lib_tira",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})}).catch(()=>{})},6000);return}});
document.addEventListener("change",e=>{if(e.target&&e.target.id==="midArq"){const fs=[...e.target.files];e.target.value="";midSobe(fs)}});
// botão 🎬 Mídia ao lado do 📋 Template
{const _b=c3Barra;c3Barra=function(C){const h=_b.apply(this,arguments);return h.replace(/(<button type="button" class="[^"]*" data-c3tpl>)/,'<button type="button" class="ghost sm" data-c3mid>🎬 Mídia</button>$1')}}
(()=>{const st=document.createElement("style");st.textContent=`.c3barra{gap:6px}.c3barra [data-c3mid]{margin-left:auto}
.c3mid{left:8px!important;right:8px!important;width:auto!important;max-height:62vh!important;overflow:auto;padding:10px!important}
.midtopo{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}.midfil{display:flex;gap:4px;flex-wrap:wrap}.midfil .on{border-color:#A78BFA;color:#C4B5FD}.midadd{margin-left:auto;cursor:pointer}
.midgrade{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}
.midcard{background:#101016;border:1px solid #26262C;border-radius:10px;overflow:hidden;display:flex;flex-direction:column}
.midprev{position:relative;aspect-ratio:9/12;background:#0B0B0F;cursor:pointer}.midprev img,.midprev video{width:100%;height:100%;object-fit:cover;display:block}
.midaud{display:flex;align-items:center;justify-content:center;height:100%;font-size:2rem}.midtag{position:absolute;top:4px;left:4px;font-size:.8rem;background:#000a;border-radius:6px;padding:1px 4px}
.c3mid button{display:inline-flex!important;align-items:center;justify-content:center;width:auto!important;text-align:center;border:1px solid #2E2E36!important;padding:3px 8px!important;font-size:.7rem!important}.c3mid button.pri{background:#E5B94F!important;color:#111!important;border-color:#E5B94F!important}.c3mid .midfil .on{border-color:#A78BFA!important}
.midnome{font-size:.72rem;padding:5px 6px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#D4D4D8}.midbts{display:flex;gap:4px;padding:6px}.midbts .pri{flex:1}`;document.head.appendChild(st)})();
// 🧮 CALCULADORA (ao lado de Mídia e Template): a calculadora de venda e troca do Miami Phone, a mesma de lá (mesmas taxas e contas),
// numa gaveta do lado direito. Fica aberta por trás (abre na hora da 2ª vez em diante).
function calcGaveta(){let g=document.getElementById("calcGav");
  if(g){g.classList.toggle("on");return}
  const host=location.hostname.replace(/^(diana|sistema)\./,"miamiphone."),url=(/^miamiphone\./.test(host)?"https://"+host:location.origin)+"/#/calc";
  g=document.createElement("div");g.id="calcGav";g.className="on";
  g.innerHTML=`<div class="cgtopo"><b>🧮 Calculadora</b><span class="small muted">a mesma do Miami Phone</span><button type="button" class="ghost sm" data-calcgav>Fechar</button></div><iframe src="${esc(url)}" title="Calculadora" loading="eager"></iframe>`;
  document.body.appendChild(g)}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-c3calc],[data-calcgav]");if(!b)return;e.preventDefault();if(b.hasAttribute("data-calcgav")){const g=document.getElementById("calcGav");if(g)g.classList.remove("on")}else calcGaveta()});
{const _b2=c3Barra;c3Barra=function(C){return _b2.apply(this,arguments).replace('<button type="button" class="ghost sm" data-c3mid>','<button type="button" class="ghost sm" data-c3calc>🧮 Calculadora</button><button type="button" class="ghost sm" data-c3mid>')}}
(()=>{const st=document.createElement("style");st.textContent=`.c3barra [data-c3calc]{margin-left:auto}.c3barra [data-c3mid]{margin-left:0!important}
#calcGav{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:#0F0F13;border-left:1px solid #2A2A30;box-shadow:-12px 0 30px #000a;z-index:300;display:flex;flex-direction:column;transform:translateX(105%);transition:transform .2s}
#calcGav.on{transform:none}#calcGav .cgtopo{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #232328}#calcGav .cgtopo button{margin-left:auto}
#calcGav iframe{flex:1;border:0;width:100%;background:#0F0F13}`;document.head.appendChild(st)})();

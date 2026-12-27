// 🎬 MÍDIA (ao lado do 📋 Template): biblioteca de vídeos, fotos e áudios prontos para mandar ao lead em 1 toque.
// Guardada no Blob (pasta midia/) + Redis ("midia:lib"). Qualquer um sobe e manda; só o gerente tira.
S.midLib=null;S.midFiltro="todos";
const MID_IC={video:"📹",foto:"📸",audio:"🎤"};
async function midCarrega(){try{const j=await fetch("/api/ads?op=midia_lib",{credentials:"same-origin"}).then(r=>r.json());S.midLib=j.itens||[]}catch(_){S.midLib=S.midLib||[]}}
function midCard(x){const prev=x.tipo==="foto"?`<img src="${esc(x.url)}" loading="lazy" alt="">`:x.tipo==="video"?(/blob.vercel-storage/.test(x.url)?`<div class="midparado">⚠️<small>vídeo parado<br>suba de novo</small></div>`:`<video src="${esc(x.url)}#t=0.5" preload="metadata" muted playsinline></video>`):`<div class="midaud">🎤</div>`;
  return`<div class="midcard"><div class="midprev" data-midver="${esc(x.id)}">${prev}<span class="midtag">${MID_IC[x.tipo]||"📎"}</span></div><div class="midnome" title="${esc(x.nome)}">${esc(x.nome)}</div>
  <div class="midbts"><button type="button" class="pri sm" data-midenv="${esc(x.id)}">Enviar</button>${mpEhVendApp()?"":`<button type="button" class="ghost sm" data-midtira="${esc(x.id)}" aria-label="Tirar">✕</button>`}</div></div>`}
function midPainel(){const L=(S.midLib||[]).filter(x=>S.midFiltro==="todos"||x.tipo===S.midFiltro);
  return`<div class="midtopo"><b>🎬 Mídia pronta</b><button type="button" class="ghost sm midx" data-midfecha aria-label="Fechar">✕</button><span class="midfil">${[["todos","Todos"],["video","📹 Vídeos"],["foto","📸 Fotos"],["audio","🎤 Áudios"]].map(([k,n])=>`<button type="button" class="ghost sm${S.midFiltro===k?" on":""}" data-midfil="${k}">${n}</button>`).join("")}</span>
   <label class="ghost sm midadd">+ Adicionar<input type="file" id="midArq" accept="video/*,image/*,audio/*" multiple hidden></label></div>
  ${S.midLib===null?'<div class="small muted" style="padding:10px">Carregando…</div>':L.length?`<div class="midgrade">${L.map(midCard).join("")}</div>`:`<div class="small muted" style="padding:10px">Nada aqui ainda. Toque em <b>+ Adicionar</b> e suba seus vídeos (aparelho na mão, unboxing), fotos reais e áudios de garantia — depois é só tocar em Enviar em qualquer conversa.</div>`}`}
function midAbre(bt){const ant=document.getElementById("c3Mid");if(ant){ant.remove();return}const t=document.getElementById("c3Tpl");if(t)t.remove();
  const p=document.createElement("div");p.id="c3Mid";p.className="c3tpl c3mid";p.innerHTML=midPainel();bt.closest(".c3barra").appendChild(p);
  if(S.midLib===null)midCarrega().then(()=>{const q=document.getElementById("c3Mid");if(q)q.innerHTML=midPainel()})}
function midRepinta(){const q=document.getElementById("c3Mid");if(q)q.innerHTML=midPainel()}
// 27/12/2026: vídeo em 4K (iPhone) é diminuído AQUI, antes de subir — o servidor não aguenta converter. Leva o mesmo tempo do vídeo.
async function videoLeve(file,fase){const u=URL.createObjectURL(file),v=document.createElement("video");v.preload="auto";v.playsInline=true;let ac=null;
  try{const abriu=await new Promise(ok=>{v.onloadeddata=()=>ok(true);v.onerror=()=>ok(false);setTimeout(()=>ok(false),15000);v.src=u});
    const W=v.videoWidth,H=v.videoHeight,pesado=file.size>40*1024*1024;
    if(!abriu||!W){if(pesado)throw new Error("este navegador não abre esse vídeo. Grave em 1080p ou mande para você no WhatsApp e baixe de lá");return file}
    if(Math.max(W,H)<=1920&&!pesado)return file;
    const mt=["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/mp4;codecs=avc1,mp4a.40.2"].find(x=>window.MediaRecorder&&MediaRecorder.isTypeSupported(x));if(!mt)throw new Error("vídeo pesado demais: envie pelo Chrome do computador ou grave em 1080p");
    const dur=v.duration||0;if(!(dur>0&&dur<=180))throw new Error("vídeo pesado com mais de 3 minutos. Corte antes de enviar");
    const k=Math.min(1,720/Math.min(W,H)),c=document.createElement("canvas");c.width=Math.round(W*k/2)*2;c.height=Math.round(H*k/2)*2;const x=c.getContext("2d",{alpha:false});x.drawImage(v,0,0,c.width,c.height);
    const st=c.captureStream(30);ac=new AudioContext();await ac.resume();const ds=ac.createMediaStreamDestination();ac.createMediaElementSource(v).connect(ds);ds.stream.getAudioTracks().forEach(t=>st.addTrack(t));
    const P=[],r=new MediaRecorder(st,{mimeType:mt,videoBitsPerSecond:Math.min(3500000,Math.floor(12*8*1024*1024/dur)-128000),audioBitsPerSecond:128000});r.ondataavailable=e=>{if(e.data.size)P.push(e.data)};
    const fim=new Promise((ok,er)=>{r.onstop=ok;r.onerror=()=>er(new Error("não consegui diminuir o vídeo"))});let ult=0,avanco=Date.now(),pos=0;
    const pinta=()=>{x.drawImage(v,0,0,c.width,c.height);const p=Math.round(v.currentTime/dur*100);if(p>=ult+10){ult=p;fase("Diminuindo o vídeo "+p+"% (deixe esta tela aberta)")}if(!v.ended)v.requestVideoFrameCallback(pinta)};
    r.start(1000);v.requestVideoFrameCallback(pinta);await v.play();
    await new Promise((ok,er)=>{v.onended=ok;const i=setInterval(()=>{if(v.ended){clearInterval(i);return ok()}if(v.currentTime!==pos){pos=v.currentTime;avanco=Date.now()}else if(Date.now()-avanco>15000){clearInterval(i);er(new Error("o vídeo parou no meio. Deixe a tela aberta e tente de novo"))}},500)});
    r.stop();await fim;const b=new Blob(P,{type:"video/mp4"});if(!b.size||b.size>14*1024*1024)throw new Error("o vídeo ficou grande demais. Corte e tente de novo");
    return new File([b],file.name.replace(/\.[^.]+$/,"")+".mp4",{type:"video/mp4"})}
  finally{v.pause();v.removeAttribute("src");v.load();URL.revokeObjectURL(u);if(ac)ac.close().catch(()=>{})}}
// subir arquivos para a biblioteca
async function midSobe(files){if(!files||!files.length)return;for(let f of files){const tipo=arqTipo(f);
  toast("Subindo "+f.name+"…");
  // 01/12/2026: áudio e foto vão para o banco da loja (o Blob da Vercel está suspenso); vídeo ainda depende do Blob
  if(tipo!=="video"){try{let bl=f;if(tipo==="foto"&&f.size>3.5e6)bl=await fotoReduz(f);if(bl.size>4e6)throw new Error("arquivo grande demais (máx. 4 MB)");const nome=f.name.replace(/\.[^.]+$/,"");
    const r=await fetch("/api/midia?op=libsobe&tipo="+tipo+"&mime="+encodeURIComponent(bl.type||f.type||"")+"&nome="+encodeURIComponent(nome)+"&por="+encodeURIComponent(S.nome||"Paulo"),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream"},body:bl});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);(S.midLib=S.midLib||[]).unshift(j);midRepinta();toast("✅ "+j.nome+" na biblioteca")}
   catch(e){toast("Não subiu "+f.name+": "+String(e.message||e))}continue}
  // 04/12/2026: vídeo também vai para o banco da loja, em pedaços de 4 MB (o Blob da Vercel está suspenso e os vídeos antigos dão erro 403)
  try{const fase=t=>{const pr=document.getElementById("mgProg");if(pr)pr.textContent=f.name+": "+t;toast(t)};f=await videoLeve(f,fase);const T=4*1024*1024,n=Math.ceil(f.size/T),up=Date.now().toString(36)+Math.random().toString(36).slice(2,10);if(!n)throw new Error("vídeo vazio");if(f.size>300*1024*1024)throw new Error("vídeo grande demais (máx. 300 MB)");
    for(let i=0;i<n;i++){let ok=false,err="";for(let t=0;t<3&&!ok;t++){try{const r=await fetch("/api/midia?op=parte&up="+up+"&i="+i,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream"},body:f.slice(i*T,(i+1)*T)});if(r.ok)ok=true;else{const j=await r.json().catch(()=>({}));err=(j.error&&j.error.message)||"HTTP "+r.status;if(r.status===413||r.status===400)break}}catch(x){err=x.message}}
      if(!ok)throw new Error(err||"falhou o envio");const pr=document.getElementById("mgProg");if(pr)pr.textContent=f.name+": "+Math.round((i+1)/n*100)+"%";if(n>1)toast("Subindo "+f.name+" "+Math.round((i+1)/n*100)+"%")}
    toast("Preparando o vídeo…");
    const r=await fetch("/api/midia?op=libvideo",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({up,partes:n,mime:f.type||"",nome:f.name.replace(/\.[^.]+$/,""),por:S.nome||"Paulo"})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);(S.midLib=S.midLib||[]).unshift(j);midRepinta();if(typeof midGerPinta==="function"&&document.getElementById("mgModal"))midGerPinta();toast("✅ "+j.nome+" na biblioteca")}
  catch(e){toast("Não subiu "+f.name+": "+String(e.message||e))}continue;
  try{blobCli=blobCli||await import("https://esm.sh/@vercel/blob@2.8.2/client");const ext=(f.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"")||"bin";
    const up=await blobCli.upload("midia/"+tipo+"."+ext,f,{access:"public",handleUploadUrl:"/api/midia?op=blob",contentType:f.type||undefined,multipart:f.size>15*1024*1024});
    const r=await fetch("/api/ads?op=midia_lib_add",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:up.url,tipo,mime:f.type,nome:f.name.replace(/\.[^.]+$/,""),por:S.nome||"Paulo"})});
    const j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"erro");(S.midLib=S.midLib||[]).unshift(j);midRepinta();toast("✅ "+j.nome+" na biblioteca")}
  catch(e){const m=String(e.message||e).replace(/^Vercel Blob: /,"");toast("Não subiu "+f.name+": "+(/suspended/i.test(m)?"vídeo na biblioteca está parado (armazenamento da Vercel suspenso). Mande o vídeo direto pela conversa (📹).":m))}}}
// mandar para a conversa aberta
async function midEnvia(x){const C=S.crmChat;if(!C)return;document.getElementById("c3Mid")&&document.getElementById("c3Mid").remove();
  if(x.tipo==="video"||(x.tipo==="audio"&&String(C.id).startsWith("w:"))){const ehV=x.tipo==="video";
    const e={id:Date.now().toString(36),conv:C.id,tipo:ehV?"VIDEO":"AUDIO",leg:"",fase:ehV?"Mandando o vídeo…":"Mandando o áudio…"};S.envios.push(e);const cb=$("#chatBox");if(cb){cb.insertAdjacentHTML("beforeend",envioHTML(e));cb.scrollTop=cb.scrollHeight}
    const tira=ms=>setTimeout(()=>{S.envios=S.envios.filter(y=>y!==e);chatPinta()||render()},ms);
    try{const r=await fetch("/api/midia",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tipo:ehV?"VIDEO":"AUDIO",conv:C.id,url:x.url,mime:x.mime||"",legenda:x.tipo==="video"?(x.legenda||""):"",manter:true})}),j=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);e.fase="Enviado ✓";envioAtualiza(e);tique();if(S.dc.chat)S.dc.chat.rolar=true;setTimeout(()=>dcChat(true),2500);tira(4000)}
    catch(err){e.erro=String(err.message||err);envioAtualiza(e);toast("Não foi: "+e.erro);tira(10000)}return}
  try{const b=await fetch(x.url).then(r=>{if(!r.ok)throw new Error("arquivo sumiu");return r.blob()});
    if(x.tipo==="foto"){const fl=new File([b],(x.nome||"foto")+".jpg",{type:b.type||"image/jpeg"});if(x.legenda){const bl=await fotoReduz(fl);await midiaManda("IMAGE",bl,x.legenda,{});toast("📸 Foto enviada com a legenda")}else fotoEscolhida(fl)}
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

document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-midfecha]")){const q=document.getElementById("c3Mid");if(q)q.remove()}});

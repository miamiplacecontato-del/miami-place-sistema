// 🎬 BIBLIOTECA DE MÍDIA nas CONFIGURAÇÕES da DIANA: tela própria para subir (arrastar ou escolher), renomear e tirar
// os vídeos, fotos e áudios prontos. É a mesma biblioteca do botão 🎬 Mídia da conversa (Redis "midia:lib" + Blob).
function midGerHTML(){const L=(S.midLib||[]).filter(x=>S.midFiltro==="todos"||x.tipo===S.midFiltro),pode=!mpEhVendApp();
  const n=t=>(S.midLib||[]).filter(x=>t==="todos"||x.tipo===t).length;
  return`<div class="mgbox"><div class="mghead"><b>🎬 Biblioteca de mídia</b><button type="button" class="mgx" data-mgfecha aria-label="Fechar">✕</button></div>
  <div class="mgsub">Vídeos, fotos e áudios prontos para mandar ao cliente em 1 toque (botão <b>🎬 Mídia</b> na conversa). Ideias: aparelho na mão, unboxing, fotos reais do estoque, áudio explicando garantia e troca.</div>
  <label class="mgdrop" id="mgDrop"><input type="file" id="midArq" accept="video/*,image/*,audio/*" multiple hidden><span class="mgic">⬆️</span><b>Arraste os arquivos aqui</b><small>ou clique para escolher · vídeo, foto ou áudio · vários de uma vez</small><span id="mgProg" class="mgprog"></span></label>
  <div class="mgfil">${[["todos","Todos"],["video","📹 Vídeos"],["foto","📸 Fotos"],["audio","🎤 Áudios"]].map(([k,t])=>`<button type="button" class="${S.midFiltro===k?"on":""}" data-midfil="${k}">${t} <small>${n(k)}</small></button>`).join("")}</div>
  ${S.midLib===null?'<div class="mgvazio">Carregando…</div>':L.length?`<div class="mggrade">${L.map(x=>`<div class="mgcard"><div class="midprev" data-midver="${esc(x.id)}">${x.tipo==="foto"?`<img src="${esc(x.url)}" loading="lazy" alt="">`:x.tipo==="video"?(/blob.vercel-storage/.test(x.url)?`<div class="midparado">⚠️<small>vídeo parado<br>suba de novo</small></div>`:`<video src="${esc(x.url)}#t=0.5" preload="metadata" muted playsinline></video>`):'<div class="midaud">🎤</div>'}<span class="midtag">${MID_IC[x.tipo]||"📎"}</span></div>
    <input class="mgnome" data-mgnome="${esc(x.id)}" value="${esc(x.nome)}" ${pode?"":"disabled"} title="Toque para renomear">
    <div class="mgrod"><small>${esc(x.por||"")}${x.em?" · "+new Date(x.em).toLocaleDateString("pt-BR"):""}</small>${pode?`<button type="button" data-midtira="${esc(x.id)}" title="Tirar da biblioteca">✕</button>`:""}</div></div>`).join("")}</div>`:'<div class="mgvazio">Nada aqui ainda. Arraste o primeiro vídeo ali em cima 👆</div>'}</div>`}
function midGerAbre(){let o=document.getElementById("mgModal");if(!o){o=document.createElement("div");o.id="mgModal";document.body.appendChild(o)}
  o.innerHTML=midGerHTML();if(S.midLib===null)midCarrega().then(midGerPinta)}
function midGerPinta(){const o=document.getElementById("mgModal");if(o){const r=o.querySelector(".mgbox"),sc=r?r.scrollTop:0;o.innerHTML=midGerHTML();const r2=o.querySelector(".mgbox");if(r2)r2.scrollTop=sc}}
// a biblioteca repinta aqui também quando muda (subir, tirar, filtro)
{const _mr=midRepinta;midRepinta=function(){_mr.apply(this,arguments);midGerPinta()}}
// progresso: o midSobe avisa com toast; aqui mostramos também "Subindo 1 de 3…" dentro da área
{const _ms=midSobe;midSobe=async function(files){const L=[...(files||[])];for(let i=0;i<L.length;i++){const p=document.getElementById("mgProg");if(p)p.textContent="Subindo "+(i+1)+" de "+L.length+": "+L[i].name+"…";await _ms([L[i]])}const p=document.getElementById("mgProg");if(p)p.textContent=L.length?"✅ Pronto! "+L.length+" arquivo(s) na biblioteca.":""}}
document.addEventListener("click",e=>{if(!e.target.closest)return;if(e.target.closest("[data-midger]")){e.preventDefault();midGerAbre();return}
  const o=document.getElementById("mgModal");if(o&&(e.target===o||e.target.closest("[data-mgfecha]")))o.remove()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const o=document.getElementById("mgModal");if(o)o.remove()}});
// renomear: ao sair do campo / Enter
document.addEventListener("change",e=>{const i=e.target;if(!i||!i.dataset||!i.dataset.mgnome)return;const id=i.dataset.mgnome,nome=i.value.trim();if(!nome)return;const x=(S.midLib||[]).find(y=>y.id===id);if(x)x.nome=nome;
  fetch("/api/ads?op=midia_lib_nome",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,nome})}).then(r=>r.ok?toast("✅ Nome salvo"):toast("Não salvou o nome")).catch(()=>toast("Não salvou o nome"))});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target&&e.target.dataset&&e.target.dataset.mgnome){e.preventDefault();e.target.blur()}});
// arrastar e soltar
["dragenter","dragover"].forEach(t=>document.addEventListener(t,e=>{const d=e.target.closest&&e.target.closest("#mgDrop");if(!d)return;e.preventDefault();d.classList.add("sobre")}));
document.addEventListener("dragleave",e=>{const d=e.target.closest&&e.target.closest("#mgDrop");if(d)d.classList.remove("sobre")});
document.addEventListener("drop",e=>{const d=e.target.closest&&e.target.closest("#mgDrop");if(!d)return;e.preventDefault();d.classList.remove("sobre");const fs=[...(e.dataTransfer&&e.dataTransfer.files||[])].filter(f=>/^(video|image|audio)\//.test(f.type)||arqTipo(f)!=="foto");if(fs.length)midSobe(fs);else toast("Solte vídeo, foto ou áudio.")});
// linhas novas nas Configurações: Biblioteca de mídia e Tabela de preços
{const _dc=dianaConfig;dianaConfig=function(){const h=_dc.apply(this,arguments),bt=(a,t)=>`<button type="button" ${a} style="background:#202024;border:1px solid #303034;color:#D4D4D8;border-radius:9px;padding:7px 12px;cursor:pointer;font-size:.78rem">${t}</button>`;
  const lin=(ic,t,d,b)=>`<div style="display:flex;align-items:center;gap:13px;padding:14px 16px;border-bottom:1px solid #1E1E22"><div style="width:38px;height:38px;border-radius:10px;background:#e8b84a1a;display:flex;align-items:center;justify-content:center;flex:none;font-size:1.05rem">${ic}</div><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:.9rem">${t}</div><div style="color:#929299;font-size:.76rem">${d}</div></div>${b}</div>`;
  const novas=lin("🎬","Biblioteca de mídia","Vídeos, fotos e áudios prontos para mandar ao cliente",bt("data-midger","Abrir"))+lin("💲","Tabela de preços","Os preços que a IA usa nas respostas (12x sem juros)",bt("data-precos","Abrir"));
  return h.replace(/(<div style="background:#171719;border:1px solid #29292D;border-radius:16px;overflow:hidden;max-width:680px">)/,"$1"+novas)}}
(()=>{const st=document.createElement("style");st.textContent=`#mgModal{position:fixed;inset:0;z-index:300;background:#000b;display:flex;align-items:center;justify-content:center;padding:16px}
#mgModal .mgbox{background:#17171E;border:1px solid #2C2C36;border-radius:16px;width:min(980px,100%);max-height:92vh;overflow:auto;padding:18px;color:#E4E4E7}
#mgModal .mghead{display:flex;align-items:center;justify-content:space-between}#mgModal .mghead b{font-size:1.15rem;color:#FFD978}
#mgModal .mgx{background:#202028!important;border:1px solid #30303A!important;color:#A1A1AA!important;border-radius:9px!important;padding:5px 10px!important;cursor:pointer;width:auto!important}
#mgModal .mgsub{color:#929299;font-size:.8rem;margin:6px 0 14px}
#mgModal .mgdrop{display:flex;flex-direction:column;align-items:center;gap:4px;border:2px dashed #3A3420;border-radius:14px;padding:22px;cursor:pointer;background:#1B1912;text-align:center;transition:.15s}
#mgModal .mgdrop:hover,#mgModal .mgdrop.sobre{border-color:#E5B94F;background:#241F10}#mgModal .mgic{font-size:1.6rem}#mgModal .mgdrop small{color:#8A8A92}#mgModal .mgprog{color:#FFD978;font-size:.8rem;min-height:1em;margin-top:4px}
#mgModal .mgfil{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 10px}#mgModal .mgfil button{background:#1E1E26!important;border:1px solid #2E2E38!important;color:#C9CAD6!important;border-radius:999px!important;padding:5px 12px!important;font-size:.76rem!important;cursor:pointer;width:auto!important}
#mgModal .mgfil button.on{border-color:#E5B94F!important;color:#FFD978!important;background:#2A2410!important}#mgModal .mgfil small{color:#71717A}
#mgModal .mggrade{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
#mgModal .mgcard{background:#101016;border:1px solid #26262E;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
#mgModal .midprev{position:relative;aspect-ratio:9/12;background:#0B0B0F;cursor:pointer}#mgModal .midprev img,#mgModal .midprev video{width:100%;height:100%;object-fit:cover;display:block}
#mgModal .midaud{display:flex;align-items:center;justify-content:center;height:100%;font-size:2rem}#mgModal .midtag{position:absolute;top:5px;left:5px;font-size:.8rem;background:#000a;border-radius:6px;padding:1px 5px}
#mgModal .mgnome{margin:7px 7px 0;background:transparent!important;border:1px solid transparent!important;border-radius:7px!important;color:#F4F4F5!important;font-size:.8rem!important;padding:4px 6px!important;width:auto!important}
#mgModal .mgnome:hover,#mgModal .mgnome:focus{border-color:#3A3A46!important;outline:none;background:#16161D!important}
#mgModal .mgrod{display:flex;align-items:center;justify-content:space-between;padding:4px 9px 8px}#mgModal .mgrod small{color:#71717A;font-size:.66rem}
#mgModal .mgrod button{background:none!important;border:0!important;color:#71717A!important;cursor:pointer;padding:2px 4px!important;width:auto!important}#mgModal .mgrod button:hover{color:#F87171!important}
#mgModal .mgvazio{color:#71717A;padding:24px;text-align:center}`;document.head.appendChild(st)})();
// 🎤 ÁUDIO: botão próprio na barra da conversa (ao lado de 🎬 Mídia) — abre a biblioteca já só com os áudios gravados.
// 🎬 Mídia passa a mostrar vídeos e fotos. O nome de cada item (o que aparece no atalho) é editado em Configurações → Biblioteca de mídia.
{const _b=c3Barra;c3Barra=function(C){return _b.apply(this,arguments).replace('<button type="button" class="ghost sm" data-c3mid>','<button type="button" class="ghost sm" data-c3aud>🎤 Áudio</button><button type="button" class="ghost sm" data-c3mid>')}}
document.addEventListener("click",e=>{if(!e.target.closest)return;const a=e.target.closest("[data-c3aud]"),m=e.target.closest("[data-c3mid]");
  if(m&&!a){if(S.midFiltro==="audio")S.midFiltro="todos";return} // segue para o midAbre normal
  if(!a)return;e.preventDefault();e.stopImmediatePropagation();const aberto=document.getElementById("c3Mid");
  if(aberto&&S.midFiltro==="audio"){aberto.remove();return}S.midFiltro="audio";if(aberto)aberto.remove();midAbre(a)},true);
// no painel, áudio aparece como linha (nome grande + ▶ ouvir + Enviar) — mais rápido de achar que um quadrado
(()=>{const st=document.createElement("style");st.textContent=`.c3mid .midgrade:has(.midcard){}.c3barra [data-c3aud]{margin-left:0!important}`;document.head.appendChild(st)})();
{const _p=midPainel;midPainel=function(){if(S.midFiltro!=="audio")return _p.apply(this,arguments);const L=(S.midLib||[]).filter(x=>x.tipo==="audio");
  return`<div class="midtopo"><b>🎤 Áudios gravados</b><span class="small muted" style="margin-left:6px">toque ▶ para ouvir · Enviar manda na hora</span><label class="ghost sm midadd">+ Adicionar<input type="file" id="midArq" accept="audio/*" multiple hidden></label></div>
  ${S.midLib===null?'<div class="small muted" style="padding:10px">Carregando…</div>':L.length?`<div class="audlista">${L.map(x=>`<div class="audl"><button type="button" class="ghost sm" data-midver="${esc(x.id)}" title="Ouvir">▶</button><span class="audn" title="${esc(x.nome)}">${esc(x.nome)}</span><button type="button" class="pri sm" data-midenv="${esc(x.id)}">Enviar</button></div>`).join("")}</div>`:'<div class="small muted" style="padding:10px">Nenhum áudio ainda. Grave no celular (garantia, troca, como chegar na loja…) e suba em <b>Configurações → Biblioteca de mídia</b> ou em <b>+ Adicionar</b>.</div>'}`}}
(()=>{const st=document.createElement("style");st.textContent=`.c3mid .audlista{display:flex;flex-direction:column;gap:5px}.c3mid .audl{display:flex;align-items:center;gap:8px;background:#101016;border:1px solid #26262C;border-radius:10px;padding:6px 8px}
.c3mid .audn{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:.8rem;color:#E4E4E7}`;document.head.appendChild(st)})();
// RENOMEAR FÁCIL (25/11): o nome é o que aparece no atalho. Na Biblioteca vira uma caixa visível com ✏️; depois de subir,
// o cursor já vai para o nome do arquivo novo. Nos painéis 🎤/🎬 da conversa, o ✏️ troca o nome ali mesmo.
(()=>{const st=document.createElement("style");st.textContent=`#mgModal .mgrot{display:block;margin:8px 8px 2px;color:#8A8A92;font-size:.64rem}
#mgModal .mgnwrap{position:relative;margin:0 7px}#mgModal .mgnwrap::after{content:"✏️";position:absolute;right:7px;top:50%;transform:translateY(-50%);font-size:.7rem;pointer-events:none;opacity:.8}
#mgModal input.mgnome{display:block;width:100%!important;box-sizing:border-box;margin:0!important;background:#16161D!important;border:1px solid #34343F!important;padding:6px 24px 6px 8px!important}
#mgModal input.mgnome:focus{border-color:#E5B94F!important;box-shadow:0 0 0 3px #E5B94F22!important}
.c3mid .midren{background:none!important;border:0!important;cursor:pointer;padding:2px 4px!important;font-size:.75rem!important;opacity:.7;width:auto!important}.c3mid .midren:hover{opacity:1}
.c3mid input.midrenin{flex:1;min-width:0;background:#0F0F13!important;border:1px solid #E5B94F!important;border-radius:7px!important;color:#F4F4F5!important;font-size:.78rem!important;padding:4px 6px!important}`;document.head.appendChild(st)})();
{const _h=midGerHTML;midGerHTML=function(){return _h.apply(this,arguments).replace(/<input class="mgnome"([^>]*)>/g,'<span class="mgrot">Nome no atalho</span><div class="mgnwrap"><input class="mgnome" placeholder="ex.: iPhone 14 azul"$1></div>')}}
// depois de subir: foca o nome do mais novo
{const _ms=midSobe;midSobe=async function(){const antes=new Set((S.midLib||[]).map(x=>x.id));await _ms.apply(this,arguments);const novo=(S.midLib||[]).find(x=>!antes.has(x.id));
  if(novo)setTimeout(()=>{const i=document.querySelector('#mgModal [data-mgnome="'+novo.id+'"]');if(i){i.focus();i.select();toast("✏️ Dê um nome para o atalho (ex.: iPhone 14) e aperte Enter")}},300)}}
// ✏️ nos painéis da conversa
{const _c=midCard;midCard=function(x){return _c.apply(this,arguments).replace('<div class="midbts">','<div class="midbts"><button type="button" class="midren" data-midren="'+esc(x.id)+'" title="Renomear">✏️</button>')}}
{const _p=midPainel;midPainel=function(){const h=_p.apply(this,arguments);return S.midFiltro==="audio"?h.replace(/(<span class="audn"[^>]*>[^<]*<\/span>)/g,(m)=>{const id=(m.match(/title="[^"]*"/)||[""])[0];return m}).replace(/<button type="button" class="pri sm" data-midenv="([^"]+)">Enviar<\/button>/g,'<button type="button" class="midren" data-midren="$1" title="Renomear">✏️</button><button type="button" class="pri sm" data-midenv="$1">Enviar</button>'):h}}
function midRenSalva(id,nome){nome=String(nome||"").trim();const x=(S.midLib||[]).find(y=>y.id===id);if(!x||!nome||nome===x.nome){midRepinta();return}x.nome=nome;midRepinta();
  fetch("/api/ads?op=midia_lib_nome",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,nome})}).then(r=>toast(r.ok?"✅ Nome salvo: "+nome:"Não salvou o nome")).catch(()=>toast("Não salvou o nome"))}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-midren]");if(!b)return;e.preventDefault();e.stopPropagation();const id=b.dataset.midren,x=(S.midLib||[]).find(y=>y.id===id);if(!x)return;
  const alvo=b.closest(".audl")?b.closest(".audl").querySelector(".audn"):b.closest(".midcard")&&b.closest(".midcard").querySelector(".midnome");if(!alvo)return;
  const i=document.createElement("input");i.className="midrenin";i.value=x.nome;i.placeholder="ex.: iPhone 14";alvo.replaceWith(i);i.focus();i.select();let feito=false;const ok=()=>{if(feito)return;feito=true;midRenSalva(id,i.value)};
  i.addEventListener("keydown",k=>{if(k.key==="Enter"){k.preventDefault();ok()}else if(k.key==="Escape"){feito=true;midRepinta()}});i.addEventListener("blur",ok)},true);
// 📝 LEGENDA de vídeos e fotos salvos (vai junto no WhatsApp quando toca Enviar). Editada na Biblioteca, salva ao sair do campo.
{const _h=midGerHTML;midGerHTML=function(){let h=_h.apply(this,arguments);
  return h.replace(/(<input class="mgnome"[^>]*data-mgnome="([^"]+)"[^>]*><\/div>)/g,(m,tudo,id)=>{const x=(S.midLib||[]).find(y=>y.id===id);if(!x||x.tipo==="audio")return m;
    return tudo+`<span class="mgrot">Legenda (vai junto no WhatsApp)</span><textarea class="mgleg" data-mgleg="${esc(id)}" rows="2" placeholder="ex.: iPhone 14 128GB · bateria 89% · 12x sem juros" ${mpEhVendApp()?"disabled":""}>${esc(x.legenda||"")}</textarea>`})}}
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.mgleg)return;const id=t.dataset.mgleg,x=(S.midLib||[]).find(y=>y.id===id);if(!x)return;x.legenda=t.value.trim();
  fetch("/api/ads?op=midia_lib_nome",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,nome:x.nome,legenda:x.legenda})}).then(r=>toast(r.ok?"✅ Legenda salva":"Não salvou a legenda")).catch(()=>toast("Não salvou a legenda"))});
// no painel da conversa, mostra a legenda embaixo do nome (pra saber o que vai junto)
{const _c=midCard;midCard=function(x){const h=_c.apply(this,arguments);return x.legenda&&x.tipo!=="audio"?h.replace('<div class="midbts">','<div class="midleg" title="'+esc(x.legenda)+'">📝 '+esc(x.legenda)+'</div><div class="midbts">'):h}}
(()=>{const st=document.createElement("style");st.textContent=`#mgModal textarea.mgleg{display:block;width:calc(100% - 14px)!important;box-sizing:border-box;margin:0 7px!important;background:#16161D!important;border:1px solid #34343F!important;border-radius:7px!important;color:#E4E4E7!important;font-size:.74rem!important;padding:6px 8px!important;resize:vertical;min-height:44px}
#mgModal textarea.mgleg:focus{border-color:#E5B94F!important;outline:none}.c3mid .midleg{font-size:.64rem;color:#8A8A92;padding:2px 6px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;document.head.appendChild(st)})();

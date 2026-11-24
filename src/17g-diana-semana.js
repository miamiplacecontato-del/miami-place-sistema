// ---------- SEMANA DE CONTEÚDO (aba dentro de Tendências) — servidor: api/_tendencias.js (op=tend_semana*) ----------
// A IA aprende com os posts da loja + tendências + temas e monta 7 Reels (gravado na loja OU vídeo da IA).
// Vídeo da IA: feito AQUI no navegador (canvas + MediaRecorder em MP4 1080×1920), sem instalar nada.
// NADA vai para o Instagram sem o Paulo tocar em "Aprovar e agendar" (aí entra na Agenda, que publica na hora marcada).
S.sem=S.sem||{d:null,carr:false,erro:"",roda:{},abre:{}};
function semCarrega(){const M=S.sem;if(M.carr)return;M.carr=true;M.erro="";fetch("/api/ads?op=tend_semana",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);M.d=j.semana;const era=M.job&&M.job.status;M.job=j.job||null;if(era==="rodando"&&M.job&&M.job.status==="ok")toast("✓ Semana montada — revise e aprove cada dia");if(era==="rodando"&&M.job&&M.job.status==="erro")toast("Não deu para montar: "+M.job.erro)}).catch(e=>{M.erro=e.message}).finally(()=>{M.carr=false;if(S.dianaSub==="tendencias")mpVai(false)})}
function tdAbasTopo(){const a=S.tend.aba||"radar";return`<div style="display:flex;gap:6px;margin-bottom:14px">${tdBt('data-tdaba="radar"',"🔥 Radar de tendências",a==="radar")}${tdBt('data-tdaba="semana"',"📅 Semana de conteúdo",a==="semana")}</div>`}
const SEM_ST={rascunho:["Rascunho","#929299"],video_pronto:["Vídeo pronto · falta aprovar","#F59E0B"],agendado:["✅ Agendado","#22C55E"],publicado:["📣 Publicado","#60A5FA"],erro:["⚠ Erro ao publicar","#EF4444"]};
function semDia(d){const st=SEM_ST[d.status]||SEM_ST.rascunho,trav=d.status==="agendado"||d.status==="publicado",R=d.roteiro||{},rod=S.sem.roda[d.i],ab=S.sem.abre[d.i];
 const dt=new Date(d.data+"T12:00:00Z").toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"});
 return`<div style="${TDB};padding:14px;display:flex;flex-direction:column;gap:8px">
  <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap"><b style="text-transform:capitalize">${esc(dt)}</b><span style="font-size:.7rem;font-weight:700;color:${st[1]}">${st[0]}</span></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap"><span style="font-size:.7rem;border-radius:6px;padding:1px 7px;border:1px solid ${d.tipo==="ia"?"#A78BFA":"#E5B94F"};color:${d.tipo==="ia"?"#C4B5FD":"#FFD978"}">${d.tipo==="ia"?"🤖 Vídeo da IA":"🎥 Gravar na loja"}</span></div>
  <div style="font-size:.9rem;font-weight:700;color:#E4E4E7">${esc(d.tema||"")}</div>
  <div style="font-size:.74rem;color:#8A8A92">${esc(d.por_que||"")}</div>
  ${d.video?`<video src="${esc(d.video)}" controls playsinline preload="metadata" style="width:100%;aspect-ratio:9/16;max-height:360px;background:#000;border-radius:10px;object-fit:contain"></video>`:""}
  <details${ab?" open":""} data-semabre="${d.i}"><summary style="cursor:pointer;color:#FFD978;font-size:.76rem">${d.tipo==="ia"?"Telas do vídeo e legenda":"Roteiro para gravar e legenda"}</summary>
   ${d.tipo==="ia"?(d.ia_cenas||[]).map((c,k)=>`<div style="font-size:.78rem;margin-top:6px">🎞 ${k+1}. <b>${esc(c.texto)}</b> <span style="color:#A1A1AA">${esc(c.sub||"")}</span></div>`).join(""):(R.cenas||[]).map((c,k)=>`<div style="background:#101014;border:1px solid #26262C;border-radius:8px;padding:7px;margin-top:6px;font-size:.78rem"><b>Cena ${k+1}</b> <span style="color:#8A8A92">${esc(c.tempo||"")}</span><div>📷 ${esc(c.mostrar||"")}</div><div>🗣 “${esc(c.falar||"")}”</div>${c.texto_tela?`<div>🔤 ${esc(c.texto_tela)}</div>`:""}</div>`).join("")+(R.chamada?`<div style="font-size:.78rem;margin-top:6px">👉 ${esc(R.chamada)}</div>`:"")}
   <div style="font-size:.66rem;text-transform:uppercase;letter-spacing:.07em;color:#7A7A82;font-weight:700;margin-top:8px">Legenda (dá para editar)</div>
   <textarea data-semleg="${d.i}" rows="5"${trav?" disabled":""} style="width:100%;background:#101014;border:1px solid #303034;border-radius:8px;color:#E4E4E7;padding:8px;font:inherit;font-size:.8rem;resize:vertical">${esc(d.legenda||"")}</textarea>
   <div style="font-size:.74rem;color:#8EA2FF">${esc((d.hashtags||[]).join(" "))}</div></details>
  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:auto">
   <label style="font-size:.74rem;color:#A1A1AA">🕒 <input type="time" data-semhora="${d.i}" value="${esc(d.hora)}"${trav?" disabled":""} style="background:#101014;border:1px solid #303034;color:#E4E4E7;border-radius:6px;padding:3px 6px;width:auto!important"></label>
   ${trav?(d.link?`<a href="${esc(d.link)}" target="_blank" rel="noopener" style="color:#8EA2FF;font-size:.76rem">ver no Instagram ↗</a>`:""):`
   ${d.tipo==="ia"?tdBt(`data-semgera="${d.i}"${rod?" disabled":""}`,rod?esc(rod):d.video?"🔄 Gerar de novo":"🎬 Gerar vídeo"):tdBt(`data-semsobe="${d.i}"${rod?" disabled":""}`,rod?esc(rod):d.video?"🔄 Trocar vídeo":"📤 Subir vídeo gravado")}
   ${tdBt(`data-semcopia="${d.i}"`,"Copiar")}
   ${d.video?tdBt(`data-semagenda="${d.i}"`,"✅ Aprovar e agendar",true):""}`}
  </div>${d.erro?`<div style="color:#EF4444;font-size:.74rem">${esc(d.erro)}</div>`:""}</div>`}
function semTela(){const M=S.sem;if(M.d===null&&!M.carr&&!M.erro)semCarrega();const W=M.d,rod=M.roda.monta||(M.job&&M.job.status==="rodando"&&Date.now()-M.job.em<5*60000);
 const cab=`<div style="${TDB};padding:16px;margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><div><b style="font-size:1rem">📅 Semana de conteúdo</b><div style="color:#8A8A92;font-size:.78rem">A IA aprende com os seus posts, olha as tendências e monta 7 Reels: 🎥 para gravar na loja e 🤖 vídeos que ela mesma gera. <b style="color:#FFD978">Nada é publicado sem você tocar em “Aprovar e agendar”.</b></div></div>
  <div style="display:flex;gap:6px;align-items:center"><input type="date" id="semIni" value="${esc(W&&W.inicio&&W.inicio>new Date().toISOString().slice(0,10)?W.inicio:new Date(Date.now()+864e5).toISOString().slice(0,10))}" style="background:#101014;border:1px solid #303034;color:#E4E4E7;border-radius:8px;padding:6px;width:auto!important">${tdBt(`data-semmonta${rod?" disabled":""}`,rod?"⏳ Montando a semana… (pode sair da tela)":W?"🔄 Montar nova semana":"✨ Montar a semana",true)}</div></div>
  ${W&&W.aprendizado?`<div style="margin-top:10px;background:#101014;border:1px solid #26262C;border-radius:10px;padding:10px;font-size:.8rem;color:#D4D4D8"><b style="color:#FFD978">🧠 O que a IA aprendeu com os seus posts${W.meusLidos?" ("+W.meusLidos+" lidos)":""}:</b><div style="white-space:pre-wrap;margin-top:4px">${esc(W.aprendizado)}</div></div>`:""}</div>`;
 const corpo=M.erro?`<div style="${TDB};padding:16px;color:#F59E0B">Não carregou: ${esc(M.erro)}</div>`:M.carr&&!W?`<div style="${TDB};padding:16px;color:#8A8A92">Carregando…</div>`:!W?`<div style="${TDB};padding:20px;color:#8A8A92;text-align:center">Nenhuma semana montada ainda. Escolha o primeiro dia e toque em “✨ Montar a semana”.</div>`
  :`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px">${W.dias.map(semDia).join("")}</div>`;
 return cab+corpo+`<input type="file" id="semArq" accept="video/*" hidden>`}
// ---------- gerador de vídeo da IA (no navegador) ----------
function semQuebra(ctx,txt,larg){const P=String(txt||"").split(/\s+/),L=[];let l="";for(const p of P){const t=l?l+" "+p:p;if(ctx.measureText(t).width>larg&&l){L.push(l);l=p}else l=t}if(l)L.push(l);return L}
async function semGeraVideo(d,aviso){const W=1080,H=1920,FPS=30,POR=2.6,cenas=(d.ia_cenas||[]).length?d.ia_cenas:[{texto:d.tema,sub:""}];
 const tela=[...cenas,{texto:"Miami Place",sub:"Shopping Serramar · Caraguatatuba\nChama no direct 📲",fim:1}],dur=tela.length*POR;
 const tipos=["video/mp4;codecs=avc1.42E01F","video/mp4;codecs=avc1","video/mp4"],mime=tipos.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t));
 if(!mime)throw new Error("este navegador não grava MP4 — use o Google Chrome atualizado no computador");
 try{await document.fonts.ready}catch(_){}
 const cv=document.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d"),st=cv.captureStream(FPS),rec=new MediaRecorder(st,{mimeType:mime,videoBitsPerSecond:6e6}),pedacos=[];
 rec.ondataavailable=e=>{if(e.data&&e.data.size)pedacos.push(e.data)};const fim=new Promise(r=>rec.onstop=r);
 const desenha=t=>{const k=Math.min(tela.length-1,Math.floor(t/POR)),x=tela[k],lt=(t-k*POR)/POR,ent=Math.min(1,lt/0.18),sai=lt>0.88?Math.max(0,1-(lt-0.88)/0.12):1,a=ent*sai,ease=1-Math.pow(1-ent,3);
  const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,"#0B0B0F");g.addColorStop(1,x.fim?"#2a2008":"#16122a");c.fillStyle=g;c.fillRect(0,0,W,H);
  c.globalAlpha=.18;c.fillStyle="#E5B94F";c.beginPath();c.arc(W*.85,H*.18+Math.sin(t*1.2)*30,260,0,7);c.fill();c.fillStyle="#7C5CFF";c.beginPath();c.arc(W*.1,H*.82+Math.cos(t)*30,300,0,7);c.fill();c.globalAlpha=1;
  c.fillStyle="#E5B94F";c.font="800 44px Inter, Arial";c.textAlign="center";c.fillText("MIAMI PLACE",W/2,150);c.fillStyle="#929299";c.font="600 28px Inter, Arial";c.fillText("iPhone lacrado e seminovo",W/2,195);
  c.globalAlpha=a;c.fillStyle="#FFFFFF";c.font=`800 ${x.fim?120:104}px Inter, Arial`;const L=semQuebra(c,x.texto,W-160),lh=x.fim?130:118,y0=H/2-(L.length*lh)/2+(1-ease)*80;L.forEach((l,i)=>c.fillText(l,W/2,y0+i*lh+lh*.8));
  c.fillStyle="#FFD978";c.font="600 50px Inter, Arial";String(x.sub||"").split("\n").forEach((s,i)=>semQuebra(c,s,W-200).forEach((l,j)=>c.fillText(l,W/2,y0+L.length*lh+80+(i*2+j)*64)));c.globalAlpha=1;
  c.fillStyle="#26262C";c.fillRect(120,H-140,W-240,10);c.fillStyle="#E5B94F";c.fillRect(120,H-140,(W-240)*Math.min(1,t/dur),10)};
 desenha(0);rec.start(250);const ini=performance.now();
 await new Promise(r=>{const passo=()=>{const t=(performance.now()-ini)/1000;desenha(Math.min(t,dur));if(aviso)aviso("Gerando "+Math.min(100,Math.round(t/dur*100))+"%");if(t>=dur+0.2){r();return}requestAnimationFrame(passo)};requestAnimationFrame(passo)});
 rec.stop();await fim;st.getTracks().forEach(x=>x.stop());return new File([new Blob(pedacos,{type:"video/mp4"})],`miami-semana-${d.data}.mp4`,{type:"video/mp4"})}
async function semPost(corpo){const r=await fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);return j}
document.addEventListener("click",async e=>{if(!e.target.closest||S.dianaSub!=="tendencias")return;const t=e.target.closest("[data-tdaba],[data-semmonta],[data-semgera],[data-semsobe],[data-semagenda],[data-semcopia]");if(!t)return;e.preventDefault();const M=S.sem;
 if(t.hasAttribute("data-tdaba")){S.tend.aba=t.dataset.tdaba;return mpVai(false)}
 const dia=i=>((M.d||{}).dias||[])[+i];
 if(t.hasAttribute("data-semcopia")){const d=dia(t.dataset.semcopia);if(!d)return;const R=d.roteiro||{};const x=`📅 ${d.data} ${d.hora} · ${d.tema}\n\n`+(d.tipo==="ia"?(d.ia_cenas||[]).map((c,k)=>`${k+1}. ${c.texto} — ${c.sub||""}`).join("\n"):(R.cenas||[]).map((c,k)=>`CENA ${k+1} (${c.tempo})\n📷 ${c.mostrar}\n🗣 "${c.falar}"${c.texto_tela?"\n🔤 "+c.texto_tela:""}`).join("\n\n")+(R.chamada?"\n\n👉 "+R.chamada:""))+`\n\n✍️ ${d.legenda}\n${(d.hashtags||[]).join(" ")}`;try{await navigator.clipboard.writeText(x);toast("✓ Copiado")}catch(_){toast("Não consegui copiar")}return}
 if(t.hasAttribute("data-semmonta")){if(M.roda.monta)return;M.roda.monta=1;mpVai(false);try{const r=await semPost({op:"tend_semana",inicio:(document.getElementById("semIni")||{}).value});M.job=r.job;toast("⏳ Montando a semana no servidor — pode continuar usando a DIANA")}catch(er){toast("Não deu: "+er.message)}delete M.roda.monta;return mpVai(false)}
 if(t.hasAttribute("data-semsobe")){const i=t.dataset.semsobe,fi=document.getElementById("semArq");fi.dataset.i=i;fi.value="";fi.click();return}
 if(t.hasAttribute("data-semgera")){const i=t.dataset.semgera,d=dia(i);if(!d||M.roda[i])return;const av=x=>{M.roda[i]=x;const b=document.querySelector(`[data-semgera="${i}"]`);if(b)b.textContent=x};
  try{av("Gerando 0%");const f=await semGeraVideo(d,av);const urls=await igSobe([f],"reels",x=>x&&av(x));const r=await semPost({op:"tend_semana_dia",i,video:urls[0]});M.d=r;toast("✓ Vídeo pronto — assista e aprove")}catch(er){toast("Não deu: "+er.message)}delete M.roda[i];return mpVai(false)}
 if(t.hasAttribute("data-semagenda")){const i=t.dataset.semagenda,d=dia(i);if(!d)return;try{const r=await semPost({op:"tend_semana_agenda",i});M.d=r;toast(`✓ Agendado para ${new Date(d.data+"T12:00:00Z").toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})} às ${d.hora} — a Agenda publica sozinha`)}catch(er){toast("Não deu: "+er.message)}return mpVai(false)}},true);
document.addEventListener("change",async e=>{if(S.dianaSub!=="tendencias"||!e.target)return;const M=S.sem,el=e.target;
 if(el.id==="semArq"){const i=el.dataset.i,f=el.files&&el.files[0];if(!f)return;const av=x=>{M.roda[i]=x||"Enviando…";const b=document.querySelector(`[data-semsobe="${i}"]`);if(b)b.textContent=M.roda[i]};
  try{av("Enviando…");const urls=await igSobe([f],"reels",x=>x&&av(x));M.d=await semPost({op:"tend_semana_dia",i,video:urls[0]});toast("✓ Vídeo no dia — confira e aprove")}catch(er){toast("Não enviou: "+er.message)}delete M.roda[i];return mpVai(false)}
 if(el.matches("[data-semhora]")){try{M.d=await semPost({op:"tend_semana_dia",i:el.dataset.semhora,hora:el.value});toast("✓ Horário salvo")}catch(er){toast("Não deu: "+er.message)}}
 if(el.matches("[data-semleg]")){try{M.d=await semPost({op:"tend_semana_dia",i:el.dataset.semleg,legenda:el.value});toast("✓ Legenda salva")}catch(er){toast("Não deu: "+er.message)}}});
document.addEventListener("toggle",e=>{const t=e.target;if(t&&t.dataset&&t.dataset.semabre!=null)S.sem.abre[t.dataset.semabre]=t.open},true);

// enquanto a semana está sendo montada no servidor, confere a cada 6 s (só com a aba aberta)
setInterval(()=>{const M=S.sem;if(M.job&&M.job.status==="rodando"&&!document.hidden)semCarrega()},6000);
// PRÉ-CARREGA Tendências e Semana em segundo plano assim que a DIANA abre (ao clicar, aparece na hora)
setTimeout(()=>{try{if(typeof MP_DIANA!=="undefined"&&MP_DIANA){if(!S.tend.d&&!S.tend.carr)tdCarrega();if(S.sem.d===null&&!S.sem.carr)semCarrega()}}catch(_){}},3500);
setInterval(()=>{try{if(typeof MP_DIANA!=="undefined"&&MP_DIANA&&!document.hidden&&S.dianaSub!=="tendencias"){S.tend.d=null;tdCarrega();semCarrega()}}catch(_){}},10*60000);

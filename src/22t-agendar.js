// ⏰ AGENDAR MENSAGEM (26/12/2026, pedido do Paulo): botão na barra da conversa. Escreve, escolhe dia e hora, e o servidor manda na hora marcada.
// Guardado em public.msg_agendada (api/_agenda.js). Horário sempre de Brasília.
S.agd={chat:null,L:[],em:0,ed:null,todas:null};
const agdBR=d=>new Date(d.getTime()-3*36e5).toISOString(); // data/hora de Brasília em texto
const agdPost=async(op,chat,b)=>{const r=await fetch("/api/dc?op="+op+(chat?"&chat="+encodeURIComponent(chat):""),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j};
function agdQuando(iso){const b=agdBR(new Date(iso)),h=agdBR(new Date()),am=agdBR(new Date(Date.now()+864e5)),hr=b.slice(11,16),d=b.slice(0,10);
  if(d===h.slice(0,10))return"hoje às "+hr;if(d===am.slice(0,10))return"amanhã às "+hr;
  return["dom","seg","ter","qua","qui","sex","sáb"][new Date(d+"T12:00:00Z").getUTCDay()]+" "+d.slice(8)+"/"+d.slice(5,7)+" às "+hr}
const agdPend=()=>S.agd.L.filter(x=>x.status==="pendente"||x.status==="enviando");
function agdRotulo(C){if(!C||S.agd.chat!==String(C.id))return"⏰ Agendar";const n=agdPend().length,er=S.agd.L.some(x=>x.status==="erro");return er?"⚠️ Não saiu":n?"⏰ "+n+(n>1?" agendadas":" agendada"):"⏰ Agendar"}
function agdPintaBotao(){const t=agdRotulo(S.crmChat);document.querySelectorAll("[data-agd]").forEach(b=>{if(b.textContent!==t)b.textContent=t;b.classList.toggle("tem",t!=="⏰ Agendar")})}
async function agdCarrega(C,forca){if(!C)return;const id=String(C.id);if(!/^[wg]:/.test(id))return;if(!forca&&S.agd.chat===id&&Date.now()-S.agd.em<45000)return;
  if(S.agd.chat!==id){S.agd.chat=id;S.agd.L=[]}S.agd.em=Date.now();
  try{const j=await dcDireto("op=agenda_lista&chat="+encodeURIComponent(id));if(S.agd.chat!==id)return;S.agd.L=j.itens||[];agdPintaBotao();agdPintaLista()}catch(_){}}
// atalhos de horário (só os que ainda não passaram)
function agdAtalhos(){const ag=new Date(),h=agdBR(ag).slice(0,10),dia=n=>agdBR(new Date(ag.getTime()+n*864e5)).slice(0,10),L=[["Em 1 hora",agdBR(new Date(ag.getTime()+36e5)).slice(0,16)]];
  if(agdBR(ag).slice(11,16)<"17:45")L.push(["Hoje 18h",h+"T18:00"]);
  L.push(["Amanhã 10h",dia(1)+"T10:00"],["Amanhã 14h",dia(1)+"T14:00"],["Amanhã 18h",dia(1)+"T18:00"]);
  const ds=new Date(h+"T12:00:00Z").getUTCDay(),seg=(8-ds)%7||7;if(seg>1)L.push(["Segunda 10h",dia(seg)+"T10:00"]);return L}
const AGD_ST={pendente:["⏰","#E5B94F"],enviando:["📤 enviando","#60A5FA"],enviada:["✓ enviada","#22C55E"],erro:["⚠️ não saiu","#F87171"],respondeu:["↩️ não precisou: o cliente respondeu antes","#A1A1AA"]};
function agdItem(x,comNome){const st=AGD_ST[x.status]||["",""];
  return`<div class="agdit"><div class="agdq" style="color:${st[1]}">${st[0]} ${x.status==="pendente"?esc(agdQuando(x.quando)):"· "+esc(agdQuando(x.quando))}${x.por?`<small> · ${esc(String(x.por).split(" ")[0])}</small>`:""}</div>
  ${comNome?`<b class="agdn">${esc(x.nome||"Cliente")}</b>`:""}<div class="agdt">${esc(x.texto)}</div>${x.erro&&x.status!=="enviada"?`<div class="agde">${esc(x.erro)}</div>`:""}${x.se_responder&&x.status==="pendente"?'<div class="agds">Não sai se o cliente responder antes</div>':""}
  ${x.status==="pendente"||x.status==="erro"?`<div class="agdb">${x.status==="pendente"&&!comNome?`<button type="button" data-agded="${x.id}">Editar</button>`:""}<button type="button" data-agdx="${x.id}">${x.status==="erro"?"Já vi":"Cancelar"}</button></div>`:""}</div>`}
function agdPintaLista(){const q=document.getElementById("agdLista"),p=document.getElementById("agdBox");if(!q||!p)return;
  if(S.agd.todas){q.innerHTML=S.agd.todas==="carr"?'<div class="agdv">Carregando…</div>':S.agd.todas.length?S.agd.todas.map(x=>agdItem(x,true)).join(""):'<div class="agdv">Nenhuma mensagem agendada.</div>';return}
  if(p.dataset.chat!==S.agd.chat)return;q.innerHTML=S.agd.L.length?S.agd.L.map(x=>agdItem(x)).join(""):'<div class="agdv">Nada agendado para este cliente ainda.</div>'}
function agdAviso(){const p=document.getElementById("agdBox");if(!p)return;const d=p.querySelector("#agdDia").value,h=p.querySelector("#agdHora").value,a=p.querySelector("#agdAviso"),q=d&&h?new Date(d+"T"+h+":00-03:00"):null;
  p.querySelectorAll("[data-agdat]").forEach(b=>b.classList.toggle("on",b.dataset.agdat===d+"T"+h));
  if(!q||isNaN(q)){a.textContent="Escolha o dia e a hora";return}if(q<Date.now()){a.textContent="Esse horário já passou";return}a.textContent="Vai sair "+agdQuando(q.toISOString())}
function agdFecha(){const p=document.getElementById("agdBox");if(p)p.remove();S.agd.ed=null;S.agd.todas=null}
function agdAbre(){const C=S.crmChat;if(document.getElementById("agdBox")){agdFecha();return}if(!C)return;if(!/^[wg]:/.test(String(C.id))){toast("Esta conversa não é do WhatsApp da loja");return}
  for(const i of["c3Tpl","c3Mid"]){const e=document.getElementById(i);if(e)e.remove()}
  const ta=document.getElementById("chatMsg"),txt=ta?ta.value:"",[,q]=agdAtalhos().find(a=>a[0]==="Amanhã 10h"),p=document.createElement("div");if(ta)ta.blur();
  p.id="agdBox";p.setAttribute("data-noprint","");p.dataset.chat=String(C.id);p.dataset.nome=C.nome||"";p.dataset.txt=txt;
  p.innerHTML=`<div class="agdc"><div class="agdh"><b>⏰ Agendar mensagem</b><span>para ${esc(C.nome||"Cliente")}</span><button type="button" data-agdf aria-label="Fechar">✕</button></div>
  <textarea id="agdTxt" rows="4" maxlength="4000" placeholder="Escreva a mensagem que vai sair na hora marcada"></textarea>
  <div class="agda">${agdAtalhos().map(([n,v])=>`<button type="button" data-agdat="${v}">${n}</button>`).join("")}</div>
  <div class="agdd"><label>Dia<input type="date" id="agdDia" min="${agdBR(new Date()).slice(0,10)}" value="${q.slice(0,10)}"></label><label>Hora<input type="time" id="agdHora" value="${q.slice(11)}"></label></div>
  ${/^w:/.test(String(C.id))?'<label class="agdk"><input type="checkbox" id="agdSe"> Não enviar se o cliente responder antes</label>':""}
  <div class="agdp"><span id="agdAviso"></span><button type="button" class="agdok" data-agdok>Agendar</button></div>
  <div class="agdl"><b id="agdTit">Deste cliente</b><button type="button" data-agdtodas>Ver de todos</button></div><div id="agdLista"></div></div>`;
  document.body.appendChild(p);p.querySelector("#agdTxt").value=txt;agdAviso();agdPintaLista();agdCarrega(C,true);if(matchMedia("(pointer:fine)").matches)p.querySelector("#agdTxt").focus()}
document.addEventListener("input",e=>{if(e.target&&(e.target.id==="agdDia"||e.target.id==="agdHora"))agdAviso()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("agdBox")){e.stopPropagation();agdFecha()}},true);
document.addEventListener("click",async e=>{if(!e.target.closest)return;const t=e.target.closest("[data-agd],[data-agdf],[data-agdat],[data-agdok],[data-agded],[data-agdx],[data-agdtodas]");if(!t)return;e.preventDefault();
  if(t.hasAttribute("data-agd")){agdAbre();return}if(t.hasAttribute("data-agdf")){agdFecha();return}
  const p=document.getElementById("agdBox");if(!p)return;const chat=p.dataset.chat;
  if(t.dataset.agdat){p.querySelector("#agdDia").value=t.dataset.agdat.slice(0,10);p.querySelector("#agdHora").value=t.dataset.agdat.slice(11);agdAviso();return}
  if(t.hasAttribute("data-agdtodas")){const era=S.agd.todas;S.agd.todas=era?null:"carr";t.textContent=era?"Ver de todos":"Ver só deste cliente";p.querySelector("#agdTit").textContent=era?"Deste cliente":"Todas as agendadas";agdPintaLista();
    if(!era)try{const j=await dcDireto("op=agenda_lista");if(S.agd.todas){S.agd.todas=j.itens||[];agdPintaLista()}}catch(er){toast("Não carregou: "+er.message)}return}
  if(t.dataset.agded){const x=S.agd.L.find(y=>String(y.id)===t.dataset.agded);if(!x)return;S.agd.ed=x.id;const b=agdBR(new Date(x.quando));p.querySelector("#agdTxt").value=x.texto;p.querySelector("#agdDia").value=b.slice(0,10);p.querySelector("#agdHora").value=b.slice(11,16);const se=p.querySelector("#agdSe");if(se)se.checked=!!x.se_responder;p.querySelector("[data-agdok]").textContent="Salvar mudança";agdAviso();p.querySelector(".agdc").scrollTop=0;return}
  if(t.dataset.agdx){const id=t.dataset.agdx,x=(Array.isArray(S.agd.todas)?S.agd.todas:S.agd.L).find(y=>String(y.id)===id);t.disabled=true;
    try{await agdPost("agenda_cancela","",{id});S.agd.L=S.agd.L.filter(y=>String(y.id)!==id);if(Array.isArray(S.agd.todas))S.agd.todas=S.agd.todas.filter(y=>String(y.id)!==id);
      if(String(S.agd.ed)===id){S.agd.ed=null;p.querySelector("[data-agdok]").textContent="Agendar"}agdPintaLista();agdPintaBotao();
      if(x&&x.status==="pendente")rcBarraDesfaz("Agendamento cancelado",async()=>{try{await agdPost("agenda_volta","",{id});toast("✓ Voltou para a agenda");S.agd.em=0;if(Array.isArray(S.agd.todas)){S.agd.todas.push(x);S.agd.todas.sort((a,b)=>a.quando<b.quando?-1:1)}agdCarrega(S.crmChat,true);agdPintaLista()}catch(er){toast(er.message)}})
    }catch(er){t.disabled=false;toast(er.message);agdCarrega(S.crmChat,true)}return}
  // agendar / salvar mudança
  const txt=p.querySelector("#agdTxt").value.trim(),d=p.querySelector("#agdDia").value,h=p.querySelector("#agdHora").value,se=p.querySelector("#agdSe");
  if(!txt){toast("Escreva a mensagem");p.querySelector("#agdTxt").focus();return}if(!d||!h){toast("Escolha o dia e a hora");return}
  const rot=t.textContent;t.disabled=true;t.textContent="Agendando…";
  try{const ed=S.agd.ed,j=await agdPost("agenda_salva",chat,{id:ed||undefined,nome:p.dataset.nome,texto:txt,quando:d+"T"+h+":00-03:00",se_responder:!!(se&&se.checked)});
    if(S.agd.chat===chat){S.agd.L=S.agd.L.filter(y=>y.id!==j.item.id).concat(j.item).sort((a,b)=>a.quando<b.quando?-1:1)}
    const ta=document.getElementById("chatMsg");if(!ed&&ta&&p.dataset.txt.trim()&&ta.value===p.dataset.txt&&S.crmChat&&String(S.crmChat.id)===chat){ta.value="";ta.dispatchEvent(new Event("input",{bubbles:true}))}
    agdFecha();agdPintaBotao();const id=j.item.id,q=agdQuando(j.item.quando);
    if(ed)toast("✓ Mudança salva: "+q);else rcBarraDesfaz("⏰ Agendada para "+q,async()=>{try{await agdPost("agenda_cancela","",{id});S.agd.L=S.agd.L.filter(y=>y.id!==id);agdPintaBotao();toast("Agendamento desfeito");const t2=document.getElementById("chatMsg");if(t2&&!t2.value&&S.crmChat&&String(S.crmChat.id)===chat){t2.value=txt;t2.dispatchEvent(new Event("input",{bubbles:true}))}}catch(er){toast(er.message)}})
  }catch(er){t.disabled=false;t.textContent=rot;toast("Não agendou: "+er.message)}});
// botão na barra (computador e celular)
{const _b=c3Barra;c3Barra=function(C){const h=_b.apply(this,arguments);if(!C||!/^[wg]:/.test(String(C.id)))return h;setTimeout(()=>agdCarrega(C),0);const r=agdRotulo(C);
  return h.replace(/(<button )/,`<button type="button" class="ghost sm${r==="⏰ Agendar"?"":" tem"}" data-agd>${r}</button>$1`)}}
(()=>{const st=document.createElement("style");st.textContent=`.c3barra [data-agd]{margin-left:auto}.c3barra [data-agd]~button{margin-left:0!important}@media(min-width:761px){.c3barra{flex-wrap:wrap!important;row-gap:4px!important}}
#agdBox input::-webkit-calendar-picker-indicator{filter:none;opacity:.9;color-scheme:dark}.c3barra [data-agd].tem{border-color:#E5B94F!important;color:#E5B94F!important}
#agdBox{position:fixed;inset:0;z-index:85;background:#0009;display:flex;align-items:center;justify-content:center;padding:14px}
#agdBox .agdc{width:min(460px,100%);max-height:88vh;overflow:auto;background:#17171C;border:1px solid #2E2E36;border-radius:16px;padding:16px;color:#F4F4F5;box-shadow:0 20px 50px #000b;color-scheme:dark}
#agdBox .agdh{display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:1rem}#agdBox .agdh span{flex:1;min-width:0;color:#A1A1AA;font-size:.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#agdBox button{width:auto!important;min-height:36px!important;margin:0!important;padding:6px 12px!important;border:1px solid #33333C!important;border-radius:10px!important;background:#202027!important;color:#E4E4E7!important;font-size:.8rem!important;cursor:pointer}
#agdBox button.on{border-color:#E5B94F!important;color:#E5B94F!important}#agdBox button:disabled{opacity:.6}
#agdBox textarea,#agdBox input[type=date],#agdBox input[type=time]{width:100%!important;box-sizing:border-box;background:#0F0F13!important;border:1px solid #33333C!important;border-radius:10px!important;color:#F4F4F5!important;padding:10px 12px!important;font-size:16px!important;margin:0!important}
#agdBox textarea{resize:vertical;min-height:96px}#agdBox .agda{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
#agdBox .agdd{display:grid;grid-template-columns:1fr 1fr;gap:10px}#agdBox .agdd label{font-size:.76rem;color:#A1A1AA;display:grid;gap:4px;min-width:0}
#agdBox .agdk{display:flex!important;align-items:center;gap:8px;margin-top:12px;font-size:.84rem;color:#D4D4D8;cursor:pointer}#agdBox .agdk input{width:18px!important;height:18px!important;margin:0!important;accent-color:#E5B94F;flex:none}
#agdBox .agdp{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 0}#agdBox #agdAviso{font-size:.86rem;color:#E5B94F}
#agdBox button.agdok{background:#E5B94F!important;color:#111!important;border-color:#E5B94F!important;font-weight:800;padding:9px 20px!important;font-size:.92rem!important}
#agdBox .agdl{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #2A2A32;padding-top:12px;font-size:.84rem}
#agdBox .agdit{border:1px solid #2A2A32;border-radius:12px;padding:10px 12px;margin-top:8px;background:#121217}#agdBox .agdq{font-size:.8rem;font-weight:700}#agdBox .agdq small{color:#A1A1AA;font-weight:400}
#agdBox .agdn{display:block;font-size:.86rem;margin-top:4px}#agdBox .agdt{font-size:.86rem;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4px}#agdBox .agde{color:#F87171;font-size:.78rem;margin-top:4px}#agdBox .agds,#agdBox .agdv{color:#A1A1AA;font-size:.78rem;margin-top:6px}#agdBox .agdb{display:flex;gap:6px;margin-top:8px}
@media(max-width:760px){#agdBox{align-items:flex-start;padding:calc(env(safe-area-inset-top) + 10px) 10px 10px}#agdBox .agdc{max-height:80vh}}`;document.head.appendChild(st)})();

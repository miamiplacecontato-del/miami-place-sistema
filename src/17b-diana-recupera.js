// ---------- RECUPERAR VENDAS (DIANA): clientes que pararam, com a mensagem de retomada pronta ----------
// Vem da Análise do atendimento (api/_recupera.js). Manda pelo DataCrazy, na conversa de sempre, com o nome de quem mandou.
S.rc=S.rc||{dias:30,vend:"",motivo:"",aba:"pend",mostra:30,edit:{},enviando:{}};
const RC_COR={loja_nao_respondeu:"#ff5b5b",orcamento_sem_retorno:"#F59E0B",em_negociacao:"#3B82F6",perdido_preco:"#EF4444",cliente_sumiu:"#929299",vai_comprar:"#4ADE80"};
const RC_TEMP={quente:"🔥 quente",morno:"🌤️ morno",frio:"🧊 frio"};
function rcCarrega(silencioso){const R=S.rc;if(R.carr)return;R.carr=true;if(!silencioso)R.erro="";
 fetch("/api/ads?op=recupera&dias="+R.dias,{credentials:"same-origin"}).then(r=>r.json()).then(j=>{if(j.error)R.erro=j.error.message;else{R.d=j;R.em=Date.now();R.erro=""}}).catch(e=>{if(!R.d)R.erro=e.message}).finally(()=>{R.carr=false;if(S.dianaSub==="recupera")mpVai(false)})}
const rcPost=b=>fetch("/api/ads",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j});
const rcHa=t=>{const h=(Date.now()-Date.parse(t))/36e5;return h<24?Math.round(h)+" h":Math.round(h/24)+" dia"+(Math.round(h/24)>1?"s":"")};
function rcBarraDesfaz(txt,fn){const v=document.querySelector(".accdesf");if(v)v.remove();const b=document.createElement("div");b.className="accdesf";b.setAttribute("data-noprint","");b.style.cssText="position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:90;background:#202024;border:1px solid #3a3a48;color:#eee;border-radius:12px;padding:10px 14px;display:flex;gap:14px;align-items:center;box-shadow:0 10px 30px rgba(0,0,0,.4)";
 b.innerHTML=`<span>${esc(txt)}</span><div role="button" tabindex="0" style="color:#FFD978;font-weight:800;cursor:pointer">Desfazer</div>`;b.querySelector("[role=button]").onclick=()=>{b.remove();fn()};document.body.appendChild(b);setTimeout(()=>b.remove(),7000)}
function dianaRecupera(){
 const R=S.rc;if(!R.d&&!R.carr&&!R.erro)rcCarrega();
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:16px;margin-bottom:14px";
 const chip=(attr,v,n,on)=>`<button type="button" ${attr}="${esc(v)}" style="border:1px solid ${on?"#E5B94F":"#303034"}!important;background:${on?"linear-gradient(135deg,#FFD978,#E5B94F)":"#202024"}!important;color:${on?"#141006":"#D4D4D8"}!important;-webkit-text-fill-color:${on?"#141006":"#D4D4D8"}!important;border-radius:999px;padding:6px 12px;font-weight:700;cursor:pointer;font-size:.78rem">${n}</button>`;
 const per=[[7,"7 dias"],[30,"30 dias"],[90,"90 dias"]].map(([k,n])=>chip("data-rcdias",k,n,R.dias===k)).join("");
 const topo=`<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;margin-bottom:16px"><div><div style="color:#7f9cf5;font-size:.75rem;font-weight:700;letter-spacing:.08em"><i class="fa-solid fa-rotate-left"></i> VENDAS</div><h2 style="margin:4px 0 0;font-size:1.6rem;font-weight:900">Recuperar vendas</h2><div style="color:#929299;font-size:.82rem;margin-top:3px">Clientes que pararam de responder, orçamentos sem retorno e negociações paradas. A mensagem já vem pronta, feita a partir da conversa de cada um. Quem já comprou não aparece.</div></div><div style="display:flex;gap:6px;flex-wrap:wrap">${per}</div></div>`;
 if(R.erro&&!R.d)return dianaShell("recupera",topo+`<div style="${box};color:#F87171">Não carregou: ${esc(R.erro)}</div>`);
 if(!R.d)return dianaShell("recupera",topo+`<div style="${box};color:#A1A1AA;text-align:center;padding:40px"><i class="fa-solid fa-spinner fa-spin"></i> Separando os clientes para recuperar…</div>`);
 const d=R.d,todos=d.itens||[];
 const card=(ic,t,v,s,c)=>`<div style="background:#171719;border:1px solid #29292D;border-radius:14px;padding:14px"><div style="color:#929299;font-size:.74rem;display:flex;gap:7px;align-items:center"><i class="fa-solid fa-${ic}" style="color:#E5B94F"></i>${t}</div><div style="font-size:1.45rem;font-weight:900;margin-top:4px;color:${c||"#fff"}">${v}</div><div style="color:#929299;font-size:.72rem;margin-top:2px">${s||""}</div></div>`;
 const kpis=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:14px">
  ${card("user-clock","Para recuperar",d.pendentes,"nos últimos "+d.dias+" dias")}
  ${card("fire","Quentes",d.quentes,"estavam perto de comprar","#ff9b6b")}
  ${card("paper-plane","Mensagens mandadas",d.enviados,"por esta tela","#93C5FD")}
  ${card("reply","Responderam",d.responderam,d.enviados?Math.round(d.responderam/d.enviados*100)+"% de quem recebeu":"aparece quando o cliente responde","#22C55E")}</div>`;
 // filtros: vendedor e motivo
 const pend=todos.filter(i=>!i.feito),PV=d.porVendedor||{};
 const vend=`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${chip("data-rcvend","","Todos ("+pend.length+")",!R.vend)}${Object.entries(PV).sort((a,b)=>b[1]-a[1]).map(([n,q])=>chip("data-rcvend",n,esc(n)+" ("+q+")",R.vend===n)).join("")}</div>`;
 const MC={};pend.forEach(i=>MC[i.resultado]=(MC[i.resultado]||0)+1);
 const mot=`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${chip("data-rcmot","","Todos os motivos",!R.motivo)}${Object.entries(MC).sort((a,b)=>b[1]-a[1]).map(([k,q])=>chip("data-rcmot",k,esc((d.motivos||{})[k]||k)+" ("+q+")",R.motivo===k)).join("")}</div>`;
 const abas=`<div style="display:flex;gap:6px;margin-bottom:12px">${chip("data-rcaba","pend","Para mandar",R.aba==="pend")}${chip("data-rcaba","feito","Já mandados / resolvidos ("+todos.filter(i=>i.feito).length+")",R.aba==="feito")}</div>`;
 let L=todos.filter(i=>R.aba==="feito"?i.feito:!i.feito);if(R.vend)L=L.filter(i=>i.atendente===R.vend);if(R.motivo)L=L.filter(i=>i.resultado===R.motivo);if(R.busca)L=L.filter(i=>rcModeloBate(i.produto,R.busca));
 if(R.aba==="feito")L=L.slice().sort((a,b)=>b.feito.em-a.feito.em);
 const item=i=>{const cor=RC_COR[i.resultado]||"#888",msg=R.edit[i.id]!=null?R.edit[i.id]:i.mensagem,lac=/R\$\s*[XYZ]\b|\[[^\]]{1,40}\]|\b(XX+|X{1,2}\s?GB)\b|_{3,}/.test(msg),env=R.enviando[i.id];
  const meta=[i.produto&&"📱 "+esc(i.produto),i.valor&&"💰 "+esc(i.valor),i.objecao&&"⚖️ objeção: "+esc((DAN_NOMES_OBJ[i.objecao]||i.objecao))].filter(Boolean).join(" · ");
  return`<div style="background:#202024;border:1px solid #29292D;border-left:4px solid ${cor};border-radius:14px;padding:14px;margin-bottom:10px">
  <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div style="min-width:0"><b style="font-size:1.02rem">${esc(i.nome)}</b> <span style="color:#929299;font-size:.76rem">${esc(i.atendente)} · parado há ${rcHa(i.ultima)}</span>
   <div style="margin-top:5px;display:flex;gap:6px;flex-wrap:wrap"><span style="background:${cor}22;border:1px solid ${cor}66;color:${cor};border-radius:999px;padding:2px 9px;font-size:.72rem;font-weight:800">${esc(i.motivo)}</span>${i.temperatura?`<span style="background:#22222c;border:1px solid #33333f;border-radius:999px;padding:2px 9px;font-size:.72rem">${RC_TEMP[i.temperatura]||esc(i.temperatura)}</span>`:""}</div></div>
   <span title="prioridade" style="color:#E5B94F;font-weight:900;font-size:.85rem">${i.pontos} pts</span></div>
  ${meta?`<div style="color:#cfcfe0;font-size:.8rem;margin-top:8px">${meta}</div>`:""}
  ${i.resumo?`<div style="color:#9a9aa8;font-size:.78rem;margin-top:6px;line-height:1.4">${esc(i.resumo.length>260?i.resumo.slice(0,260)+"…":i.resumo)}</div>`:""}
  ${i.feito?`<div style="margin-top:10px;background:#0F1B33;border:1px solid #3B82F6;border-radius:10px;padding:9px 11px;font-size:.8rem;color:#cfe0ff">${i.feito.como==="enviado"?"📨 Mandada":"✅ Marcada como resolvida"} ${new Date(i.feito.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}${i.feito.por?" por "+esc(i.feito.por):""}${i.feito.como==="enviado"?(i.feito.respondeu?' · <b style="color:#22C55E">respondeu ✓</b>':' · aguardando resposta'):""}</div>
   <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" data-danconv="${esc(i.id)}" style="border:1px solid #303034!important;background:#171719!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;border-radius:999px;padding:6px 12px;font-size:.78rem;cursor:pointer">Ver conversa</button>${i.feito.como!=="enviado"?`<button type="button" data-rcvolta="${esc(i.id)}" style="border:1px solid #303034!important;background:#171719!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;border-radius:999px;padding:6px 12px;font-size:.78rem;cursor:pointer">Voltar para a lista</button>`:""}</div>`
  :`<label style="display:block;margin-top:10px;color:#929299;font-size:.72rem;font-weight:700;letter-spacing:.04em">MENSAGEM (pode editar)</label>
   <textarea data-rcmsg="${esc(i.id)}" rows="3" style="width:100%;box-sizing:border-box;margin-top:4px;background:#101016!important;border:1px solid ${lac?"#b8862a":"#303034"}!important;color:#ececf2!important;-webkit-text-fill-color:#ececf2!important;border-radius:10px;padding:9px 10px;font-size:.86rem;line-height:1.4;resize:vertical;font-family:inherit">${esc(msg)}</textarea>
   ${lac?`<div style="color:#FFD978;font-size:.74rem;margin-top:4px">⚠️ Complete o que está como "R$ X" ou entre colchetes antes de mandar.</div>`:`<div style="color:#7a7a88;font-size:.72rem;margin-top:4px">Confira valores e condições (parcelas, troca) antes de mandar. Vai com o seu nome em cima.</div>`}
   <div style="display:flex;gap:8px;margin-top:9px;flex-wrap:wrap"><button type="button" data-rcenvia="${esc(i.id)}" ${env||lac?"disabled":""} style="border:0!important;background:${lac?"#3a3a44":"linear-gradient(135deg,#22C55E,#24a356)"}!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border-radius:999px;padding:8px 16px;font-weight:800;font-size:.82rem;cursor:${lac?"not-allowed":"pointer"};opacity:${env?.6:1}"><i class="fa-brands fa-whatsapp"></i> ${env?"Mandando…":"Mandar no WhatsApp"}</button><button type="button" data-danconv="${esc(i.id)}" style="border:1px solid #303034!important;background:#171719!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;border-radius:999px;padding:8px 14px;font-size:.8rem;cursor:pointer">Ver conversa</button><button type="button" data-rcmarca="${esc(i.id)}" style="border:1px solid #303034!important;background:#171719!important;color:#a8a8b5!important;-webkit-text-fill-color:#a8a8b5!important;border-radius:999px;padding:8px 14px;font-size:.8rem;cursor:pointer">Já resolvi</button>${i.tel?`<button type="button" data-rcneg="${esc(i.tel)}" data-nome="${esc(i.nome||"")}" data-valor="${esc(i.valor||"")}" data-prod="${esc(i.produto||"")}" data-vend="${esc(i.atendente||"")}" style="border:1px solid #303034!important;background:#171719!important;color:#9bb0ff!important;-webkit-text-fill-color:#9bb0ff!important;border-radius:999px;padding:8px 14px;font-size:.8rem;cursor:pointer"><i class="fa-solid fa-briefcase"></i> Pôr no CRM</button>`:""}</div>`}
  </div>`};
 const vis=L.slice(0,R.mostra);
 const lista=`<div style="${box}">${abas}${rcBuscaHtml(pend,L)}${vend}${mot}${vis.length?vis.map(item).join(""):`<div style="color:#929299;text-align:center;padding:24px">${R.aba==="feito"?"Nenhuma mensagem mandada por aqui ainda.":"Ninguém para recuperar com esse filtro. 👏"}</div>`}${L.length>vis.length?`<button type="button" data-rcmais style="width:100%;margin-top:6px;border:1px solid #303034!important;background:#202024!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;border-radius:12px;padding:10px;cursor:pointer">Mostrar mais (${L.length-vis.length})</button>`:""}</div>`;
 const dica=`<div style="${box};background:#13201a;border-color:#245a3a;color:#bfe8cf;font-size:.82rem"><b>💡 Como usar:</b> comece pelos 🔥 quentes e pelos de 1 a 3 dias (eles ainda lembram da loja). Mande no máximo 20 por vez por vendedor e responda quem voltar na hora. Mensagem em massa igual para todo mundo derruba o número; aqui cada uma é diferente.</div>`;
 return dianaShell("recupera",topo+kpis+dica+lista+(S.dan&&S.dan.det?danDetHtml(S.dan.det):""))}
const DAN_NOMES_OBJ={preco:"achou caro",parcelamento:"parcelamento/entrada",troca_valor:"valor da troca",confianca:"confiança",disponibilidade:"não tinha o modelo",prazo:"prazo",pensar:"vai pensar",pesquisando:"só pesquisando",ir_loja:"ir até a loja",concorrencia:"mais barato em outro lugar",outra:"outra"};
// textarea: guarda o que foi digitado (o redesenho não apaga) e libera o botão quando a lacuna some
document.addEventListener("input",e=>{const t=e.target;if(!t.matches||!t.matches("[data-rcmsg]"))return;S.rc.edit[t.dataset.rcmsg]=t.value;
 const lac=/R\$\s*[XYZ]\b|\[[^\]]{1,40}\]|\b(XX+|X{1,2}\s?GB)\b|_{3,}/.test(t.value),b=document.querySelector('[data-rcenvia="'+CSS.escape(t.dataset.rcmsg)+'"]');if(b){b.disabled=lac;b.style.setProperty("background",lac?"#3a3a44":"linear-gradient(135deg,#22C55E,#24a356)","important");b.style.cursor=lac?"not-allowed":"pointer"}t.style.setProperty("border-color",lac?"#b8862a":"#303034","important")},true);
document.addEventListener("click",async e=>{if(!e.target.closest)return;const t=e.target.closest("[data-rcdias],[data-rcvend],[data-rcmot],[data-rcaba],[data-rcmais],[data-rcenvia],[data-rcmarca],[data-rcvolta]");if(!t)return;const R=S.rc;e.preventDefault();
 if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
 if(t.hasAttribute("data-rcdias")){R.dias=+t.dataset.rcdias;R.d=null;R.mostra=30;rcCarrega();return mpVai(false)}
 if(t.hasAttribute("data-rcvend")){R.vend=t.dataset.rcvend;R.mostra=30;return mpVai(false)}
 if(t.hasAttribute("data-rcmot")){R.motivo=t.dataset.rcmot;R.mostra=30;return mpVai(false)}
 if(t.hasAttribute("data-rcaba")){R.aba=t.dataset.rcaba;R.mostra=30;return mpVai(false)}
 if(t.hasAttribute("data-rcmais")){R.mostra+=30;return mpVai(false)}
 const id=t.dataset.rcenvia||t.dataset.rcmarca||t.dataset.rcvolta,it=(R.d&&R.d.itens||[]).find(x=>x.id===id);if(!it)return;
 if(t.hasAttribute("data-rcenvia")){if(R.enviando[id])return;const txt=(R.edit[id]!=null?R.edit[id]:it.mensagem).trim();if(!txt)return toast("Mensagem vazia");
  R.enviando[id]=true;mpVai(false);
  try{await rcPost({op:"recupera_envia",id,texto:txt});it.feito={em:Date.now(),como:"enviado",respondeu:false};d_rcConta();toast("Mandada para "+(it.nome||"o cliente")+" ✓")}catch(err){toast("Não foi: "+err.message)}
  delete R.enviando[id];return mpVai(false)}
 if(t.hasAttribute("data-rcmarca")){it.feito={em:Date.now(),como:"resolvido"};d_rcConta();mpVai(false);rcPost({op:"recupera_marca",id}).catch(err=>toast("Não salvou: "+err.message));
  rcBarraDesfaz((it.nome||"Cliente")+" saiu da lista",()=>{it.feito=null;d_rcConta();mpVai(false);rcPost({op:"recupera_desfaz",id}).catch(()=>{})});return}
 if(t.hasAttribute("data-rcvolta")){it.feito=null;d_rcConta();mpVai(false);rcPost({op:"recupera_desfaz",id}).catch(err=>toast("Não salvou: "+err.message))}
},true);
// recalcula os números do topo depois de mandar/resolver (sem ir ao servidor)
function d_rcConta(){const d=S.rc.d;if(!d)return;const p=d.itens.filter(i=>!i.feito),en=d.itens.filter(i=>i.feito&&i.feito.como==="enviado");d.pendentes=p.length;d.quentes=p.filter(i=>i.temperatura==="quente").length;d.enviados=en.length;d.responderam=en.filter(i=>i.feito.respondeu).length;const pv={};p.forEach(i=>pv[i.atendente]=(pv[i.atendente]||0)+1);d.porVendedor=pv}
// a cada 2 min, enquanto a tela está aberta, atualiza quem respondeu
setInterval(()=>{if(S.dianaSub==="recupera"&&!document.hidden&&!(document.activeElement&&document.activeElement.matches&&document.activeElement.matches("[data-rcmsg],[data-rcbusca],[data-rcmsgtodos]")))rcCarrega(true)},120000);


// ---- busca por iPhone de interesse (Paulo, 18/12/2026): "16 pro max" mostra só quem queria esse modelo ----
// Mesmo filtro do aviso de chegada (api/_chegada.js). "16 pro" não traz o 16 Pro Max; só "16" traz a família toda.
const rcToks=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/iphone/g," ").replace(/(\d+)\s*gb\b/g,"$1").replace(/pro\s*max/g,"pro max").replace(/(\d)(pro|max|plus|mini)/g,"$1 $2").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean).map(t=>t==="seminovo"||t==="seminova"?"semi":t==="lacrado"||t==="lacrada"?"novo":t);
const RC_VAR=["pro","max","plus","mini"];
const RC_SERVICO=/troca de|tampa|tela|bateria|conserto|reparo|pel[ií]cula|capinha|capa |carregador|cabo|fone|vidro|c[aâ]mera|face ?id|placa/i;
function rcModeloBate(produto,busca){if(RC_SERVICO.test(produto||""))return false;const q=rcToks(busca),p=rcToks(produto);if(!q.length||!p.length)return false;if(!q.every(t=>p.includes(t)))return false;
 if(q.length>1&&q.some(t=>/^\d/.test(t)))for(const v of RC_VAR)if(p.includes(v)&&!q.includes(v))return false;return true}
function rcChave(m){const t=rcToks(m),n=t.find(x=>/^\d{1,2}e?$/.test(x)||["se","xr","xs","x","air"].includes(x));return n?[n,...RC_VAR.filter(v=>t.includes(v))].join(" "):""}
const rcBonito=k=>"iPhone "+k.replace(/\b(pro|max|plus|mini|air|se|xr|xs)\b/g,w=>w==="se"||w==="xr"||w==="xs"?w.toUpperCase():w[0].toUpperCase()+w.slice(1));
const RC_MSG_PADRAO="Oi {nome}! Tudo bem? 😊 Chegou o {modelo} aqui na Miami Place e lembrei de você. Quer que eu te mande as fotos e as condições?";
function rcBuscaHtml(pend,L){const R=S.rc,C={};pend.forEach(i=>{const k=RC_SERVICO.test(i.produto||"")?"":rcChave(i.produto);if(k)C[k]=(C[k]||0)+1});
 const top=Object.entries(C).sort((a,b)=>b[1]-a[1]).slice(0,10);
 const ch=(k,n)=>{const on=R.busca===k;return`<button type="button" data-rcmod="${esc(k)}" style="border:1px solid ${on?"#E5B94F":"#303034"}!important;background:${on?"linear-gradient(135deg,#FFD978,#E5B94F)":"#202024"}!important;color:${on?"#141006":"#D4D4D8"}!important;-webkit-text-fill-color:${on?"#141006":"#D4D4D8"}!important;border-radius:999px;padding:5px 11px;font-size:.76rem;font-weight:700;cursor:pointer">${esc(rcBonito(k).replace("iPhone ",""))} <span style="opacity:.7">(${n})</span></button>`};
 const n=L.length,msg=R.msgTodos!=null?R.msgTodos:RC_MSG_PADRAO;
 return`<div style="background:#101016;border:1px solid #303034;border-radius:14px;padding:12px;margin-bottom:12px">
  <label style="display:block;color:#E5B94F;font-size:.74rem;font-weight:800;letter-spacing:.05em;margin-bottom:6px">📱 PROCURAR POR IPHONE DE INTERESSE</label>
  <div style="display:flex;gap:8px;align-items:center"><input data-rcbusca type="search" value="${esc(R.busca||"")}" placeholder="ex.: 16 pro max, 15 pro, 14 semi" autocomplete="off" style="flex:1;min-width:0;background:#171719!important;border:1px solid #303034!important;color:#ececf2!important;-webkit-text-fill-color:#ececf2!important;border-radius:10px;padding:9px 12px;font-size:.9rem">${R.busca?`<button type="button" data-rcmod="" style="border:1px solid #303034!important;background:#202024!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;border-radius:10px;padding:9px 12px;font-size:.8rem;cursor:pointer">Limpar</button>`:""}</div>
  ${top.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><span style="color:#929299;font-size:.74rem;align-self:center">Mais procurados:</span>${top.map(([k,q])=>ch(k,q)).join("")}</div>`:""}
  ${R.busca?`<div style="margin-top:12px;padding-top:12px;border-top:1px solid #29292D"><div style="color:#ececf2;font-size:.86rem;margin-bottom:6px"><b>${n}</b> ${n===1?"cliente queria":"clientes queriam"} <b>${esc(rcBonito(rcChave(R.busca)||R.busca))}</b>${R.aba==="feito"?" (já mandados)":""}</div>
   ${R.aba==="pend"&&n?`<label style="display:block;color:#929299;font-size:.72rem;font-weight:700;letter-spacing:.04em">MENSAGEM PARA TODOS DA BUSCA ({nome} vira o primeiro nome · {modelo} vira o iPhone)</label>
   <textarea data-rcmsgtodos rows="3" style="width:100%;box-sizing:border-box;margin-top:4px;background:#171719!important;border:1px solid #303034!important;color:#ececf2!important;-webkit-text-fill-color:#ececf2!important;border-radius:10px;padding:9px 11px;font-size:.86rem;line-height:1.4;resize:vertical">${esc(msg)}</textarea>
   <button type="button" data-rcusatodos style="margin-top:8px;border:0!important;background:linear-gradient(135deg,#FFD978,#E5B94F)!important;color:#141006!important;-webkit-text-fill-color:#141006!important;border-radius:10px;padding:9px 14px;font-weight:800;font-size:.84rem;cursor:pointer">Colocar essa mensagem nos ${n} ${n===1?"cliente":"clientes"}</button>
   <div style="color:#7a7a88;font-size:.72rem;margin-top:6px">Depois confira cada uma e aperte Enviar (um por um, para o WhatsApp não bloquear).</div>`:""}</div>`:""}</div>`}
let rcBuscaT=0;
document.addEventListener("input",e=>{const t=e.target;if(!t.matches)return;
 if(t.matches("[data-rcmsgtodos]")){S.rc.msgTodos=t.value;return}
 if(!t.matches("[data-rcbusca]"))return;S.rc.busca=t.value.trim();S.rc.mostra=30;clearTimeout(rcBuscaT);
 rcBuscaT=setTimeout(()=>{mpVai(false);const n=document.querySelector("[data-rcbusca]");if(n){n.focus();const L=n.value.length;try{n.setSelectionRange(L,L)}catch(_){}}},350)});
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-rcmod],[data-rcusatodos]");if(!b)return;e.preventDefault();const R=S.rc;
 if(b.hasAttribute("data-rcmod")){R.busca=R.busca===b.dataset.rcmod?"":b.dataset.rcmod;R.mostra=30;return mpVai(false)}
 const d=R.d;if(!d||!R.busca)return;const L=d.itens.filter(i=>!i.feito&&rcModeloBate(i.produto,R.busca)&&(!R.vend||i.atendente===R.vend)&&(!R.motivo||i.resultado===R.motivo));
 const base=R.msgTodos!=null?R.msgTodos:RC_MSG_PADRAO,mod=rcBonito(rcChave(R.busca)||R.busca),antes={};
 L.forEach(i=>{antes[i.id]=R.edit[i.id];const p=String(i.nome||"").replace(/[^\p{L}\s'-]/gu," ").trim().split(/\s+/)[0]||"",nome=p.length>=2?p[0].toUpperCase()+p.slice(1).toLowerCase():"";
  R.edit[i.id]=base.replace(/\{nome\}/g,nome).replace(/\{modelo\}/g,mod).replace(/^Oi\s+!/,"Oi!").replace(/\s+([!,.?])/g,"$1")});
 // o redesenho preserva o que está nas caixas: põe o texto nelas direto (e o "input" libera/trava o Enviar)
 const poe=()=>document.querySelectorAll("[data-rcmsg]").forEach(t=>{const it=d.itens.find(x=>x.id===t.dataset.rcmsg),v=R.edit[t.dataset.rcmsg]!=null?R.edit[t.dataset.rcmsg]:(it?it.mensagem:t.value);if(t.value!==v){t.value=v;t.dispatchEvent(new Event("input",{bubbles:true}))}});
 mpVai(false);poe();rcBarraDesfaz("Mensagem colocada em "+L.length+(L.length===1?" cliente":" clientes"),()=>{Object.entries(antes).forEach(([k,v])=>{if(v==null)delete R.edit[k];else R.edit[k]=v});mpVai(false);poe()})});

// "Pôr no CRM": cria o negócio na DIANA (ou abre o que já existe para esse telefone) e vai para a ficha
document.addEventListener("click",async e=>{const b=e.target.closest&&e.target.closest("[data-rcneg]");if(!b)return;e.preventDefault();e.stopPropagation();b.disabled=true;
 try{const r=await fetch("/api/dc?op=neg_de_conversa",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tel:b.dataset.rcneg,nome:b.dataset.nome,origem:"Recuperar vendas",produto:b.dataset.prod,valor:b.dataset.valor,vendedor:b.dataset.vend})}).then(async x=>{const j=await x.json();if(!x.ok||j.error)throw new Error((j.error&&j.error.message)||"erro");return j});
  toast(r.jaExistia?"Esse cliente já tem negócio aberto: abrindo":"✓ Negócio criado"+(r.vendedor?" · "+r.vendedor:""));S.ng.aba="quadro";S.ng.funil=r.funil_id;S.ng.d=null;S.dianaSub="negocios";ngCarrega();ngDet(r.id)}catch(er){toast("Não criou: "+er.message);b.disabled=false}},true);

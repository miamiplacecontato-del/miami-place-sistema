// ---------- 📊 PAINEL DA MANUTENÇÃO (Paulo, 08/12/2026) — Miami Phone › Ordens de Serviço › "📊 Painel da manutenção" ----------
// Servidor: api/_miami.js consulta osPainel (POST /api/crm {op:"mp",v:"osPainel",mes}). Só gerência (o vendedor do app não tem acesso).
S.osPn=S.osPn||{aberto:false,mes:"",d:{},carr:"",erro:""};
function osPnCarrega(){const P=S.osPn,m=P.mes||TODAY.slice(0,7);if(P.carr===m)return;P.carr=m;P.erro="";
 fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"osPainel",mes:m})}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);P.d[m]={em:Date.now(),j}})
  .catch(e=>{P.erro=e.message}).finally(()=>{P.carr="";if(S.tab==="mp")mpVai(false)})}
const osPnDias=d=>d?Math.max(0,Math.round((Date.parse(TODAY)-Date.parse(d))/864e5)):null;
// tipo do conserto pelo nome do serviço ou pelo defeito escrito
function osPnTipo(o){const t=((o.servicos||[]).join(" ")+" "+(o.defeito||"")).toLowerCase();
 return/tela|display|touch|vidro da frente|branca|riscos? na tela/.test(t)?"Tela":/bateria|sa[uú]de/.test(t)?"Bateria":/carreg|conector|lightning|usb/.test(t)?"Conector / carga":/c[aâ]mera|lente|foco/.test(t)?"Câmera":/tampa|traseira|vidro de tr[aá]s/.test(t)?"Tampa traseira":/face ?id|touch ?id|biometria/.test(t)?"Face ID / Touch ID":/n[aã]o liga|placa|reinicia|atualiz/.test(t)?"Não liga / placa":/som|alto.?falante|microfone|auricular/.test(t)?"Som / microfone":/sinal|rede|chip|wi-?fi/.test(t)?"Sinal / rede":"Outro"}
function osPainel(){const P=S.osPn,m=P.mes||TODAY.slice(0,7),c=P.d[m];if((!c||Date.now()-c.em>300000)&&!P.carr&&!P.erro)osPnCarrega();
 const card=(t,v,sub,cor)=>`<div class="card" style="padding:12px 14px;margin:0"><div class="small" style="font-weight:700;opacity:.75">${t}</div><div style="font-size:1.35rem;font-weight:800;${cor?"color:"+cor:""}">${v}</div>${sub?`<div class="small" style="opacity:.7">${sub}</div>`:""}</div>`;
 const topo=`<div class="row" style="align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><b style="font-size:1.05rem">📊 Painel da manutenção</b><input type="month" data-ospnmes value="${esc(m)}" max="${TODAY.slice(0,7)}" style="width:auto"></div>`;
 if(P.erro&&!c)return`<div class="card">${topo}<div style="color:#c62828">Não carregou: ${esc(P.erro)}</div></div>`;
 if(!c)return`<div class="card">${topo}<div class="small"><i class="fa-solid fa-spinner fa-spin"></i> Somando as ordens de serviço…</div></div>`;
 const j=c.j,f=j.fin,L=j.lista||[],cli=L.filter(o=>!o.loja),mesL=cli.filter(o=>(o.criada||"").slice(0,7)===m),finM=cli.filter(o=>(o.finalizada||"").slice(0,7)===m&&/finaliz/i.test(o.situacao));
 const abertas=cli.filter(o=>/andamento|aberta|aguard|or[cç]amento/i.test(o.situacao)).map(o=>({...o,dias:osPnDias(o.criada)})).sort((a,b)=>(b.dias||0)-(a.dias||0)),paradas=abertas.filter(o=>o.dias>7);
 const sit={};cli.forEach(o=>{sit[o.situacao]=(sit[o.situacao]||0)+1});
 const tipos={};mesL.forEach(o=>{const k=osPnTipo(o);tipos[k]=(tipos[k]||0)+1});
 const loja=L.filter(o=>o.loja&&(o.criada||"").slice(0,7)===m);
 const bar=(n,max,cor)=>`<div style="height:8px;border-radius:9px;background:rgba(0,0,0,.07);overflow:hidden;margin-top:3px"><span style="display:block;height:100%;width:${max?Math.round(n/max*100):0}%;background:${cor||"#0a1f75"}"></span></div>`;
 const mx=Math.max(1,...j.serie.map(s=>s.recebido));
 const serie=`<div style="display:flex;gap:10px;align-items:flex-end;height:130px;padding-top:8px">${j.serie.map(s=>`<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%"><div class="small" style="font-weight:700">${s.recebido?brl(s.recebido).replace(",00",""):"—"}</div><div style="width:70%;max-width:46px;height:${Math.max(2,Math.round(s.recebido/mx*90))}px;background:${s.mes===m?"#0a1f75":"#9aa7d6"};border-radius:6px 6px 0 0"></div><div class="small" style="opacity:.7">${["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][+s.mes.slice(5,7)-1]}</div></div>`).join("")}</div>`;
 const tk=f.n?f.recebido/f.n:0,tMax=Math.max(1,...Object.values(tipos)),sMax=Math.max(1,...Object.values(sit)),vMax=Math.max(1,...j.vend.map(v=>v.bruto));
 return`<div class="card">${topo}
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-bottom:12px">
   ${card("Recebido no mês",brl(f.recebido),f.n+" pagamento"+(f.n===1?"":"s")+" de OS")}
   ${card("Lucro da manutenção",brl(f.lucro),"recebido sem taxa − custo das peças",f.lucro>=0?"#15803d":"#c62828")}
   ${card("Ticket médio",brl(tk),"por OS paga")}
   ${card("Entraram no mês",String(mesL.length),finM.length+" finalizada"+(finM.length===1?"":"s")+" no mês")}
   ${card("Em andamento",String(abertas.length),paradas.length?`<b style="color:#c62828">${paradas.length} parada${paradas.length>1?"s":""} há mais de 7 dias</b>`:"nenhuma parada há mais de 7 dias")}
   ${card("Consertos da loja",String(loja.length),loja.length?"custo "+brl(f.consertoLoja||0):"aparelhos da loja no mês")}
  </div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px">
   <div class="card" style="margin:0"><b>Recebido nos últimos 6 meses</b>${serie}</div>
   <div class="card" style="margin:0"><b>O que mais entrou no mês</b>${Object.keys(tipos).length?Object.entries(tipos).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div style="margin-top:7px"><div style="display:flex;justify-content:space-between"><span>${esc(k)}</span><b>${n}</b></div>${bar(n,tMax,"#c98a12")}</div>`).join(""):`<div class="small" style="margin-top:8px">Nenhuma OS de cliente no mês.</div>`}</div>
   <div class="card" style="margin:0"><b>Por vendedor (OS pagas no mês)</b>${j.vend.length?j.vend.map(v=>`<div style="margin-top:7px"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(v.vendedor)} · ${v.n} OS</span><b>${brl(v.bruto)}</b></div>${bar(v.bruto,vMax,"#15803d")}<div class="small" style="opacity:.7">comissão 5%: ${brl(v.com)}</div></div>`).join(""):`<div class="small" style="margin-top:8px">Nenhuma OS paga no mês.</div>`}</div>
   <div class="card" style="margin:0"><b>Situação de todas as OS de cliente</b>${Object.entries(sit).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div style="margin-top:7px"><div style="display:flex;justify-content:space-between"><span>${esc(k)}</span><b>${n}</b></div>${bar(n,sMax,/cancel/i.test(k)?"#9ca3af":/finaliz/i.test(k)?"#15803d":"#0a1f75")}</div>`).join("")}</div>
  </div>
  <div class="card" style="margin:12px 0 0"><b>Em andamento — da mais antiga para a mais nova</b><div class="small" style="opacity:.7;margin-bottom:6px">Toque para abrir a OS. Mais de 7 dias fica em vermelho.</div>
   ${abertas.length?abertas.slice(0,40).map(o=>`<div data-mpabre="os1|${o.id}" style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid rgba(0,0,0,.07);cursor:pointer"><div><b>OS ${esc(o.codigo)}</b> · ${esc(o.cliente||"Sem cliente")}<div class="small" style="opacity:.75">${esc(o.defeito||o.aparelho||"")}</div></div><div style="text-align:right;white-space:nowrap"><b style="color:${o.dias>7?"#c62828":"inherit"}">${o.dias==null?"—":o.dias+" dia"+(o.dias===1?"":"s")}</b><div class="small">${o.total?brl(o.total):"sem valor"}</div></div></div>`).join(""):`<div class="small">Nenhuma OS de cliente em andamento.</div>`}</div>
 </div>`}
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-ospnabre]");if(!t)return;e.preventDefault();tique();S.osPn.aberto=!S.osPn.aberto;mpVai(false)},true);
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset||t.dataset.ospnmes==null)return;S.osPn.mes=t.value||"";mpVai(false)});

// ---------- 💲 CUSTOS DAS OS (Paulo, 20/12/2026: "custo de serviço no Miami Phone, pra eu atualizar, depois vou montar uma planilha") ----------
// Uma linha por serviço de cada OS. Digitou o custo e saiu do campo = salvo (sem confirmação), com "Desfazer". Baixa em CSV para a planilha.
// Servidor: POST /api/tool {op:"osCustoLista"} e {op:"osCustoSalva", id, i, custo}. Só muda o custo guardado no Miami Phone (o Mercado Fone não é mexido).
S.osCu=S.osCu||{aberto:false,itens:null,carr:false,erro:"",so0:true};
async function osCuPost(b){const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
function osCuCarrega(){const C=S.osCu;C.carr=true;C.erro="";osCuPost({op:"osCustoLista"}).then(j=>{C.itens=j.itens||[]}).catch(e=>{C.erro=e.message}).finally(()=>{C.carr=false;if(S.osCu.aberto)mpVai(false)})}
function osCustos(){const C=S.osCu;if(!C.itens&&!C.carr&&!C.erro)osCuCarrega();
 const topo=`<div class="row sp" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><h3 style="margin:0">💲 Custos das OS</h3><div class="row" style="gap:6px"><label class="small" style="display:flex;gap:4px;align-items:center;white-space:nowrap"><input type="checkbox" data-oscuso0 ${C.so0?"checked":""}> só sem custo</label><button type="button" class="ghost sm" data-oscucsv>⬇️ Baixar planilha</button></div></div>`;
 if(C.erro)return`<div class="card">${topo}<div class="small c-bad">Não carregou: ${esc(C.erro)}</div></div>`;
 if(!C.itens)return`<div class="card">${topo}<div class="small"><i class="fa-solid fa-spinner fa-spin"></i> Buscando os serviços das OS…</div></div>`;
 const L=C.so0?C.itens.filter(x=>!(x.custo>0)):C.itens,falta=C.itens.filter(x=>!(x.custo>0)).length;
 return`<div class="card">${topo}<div class="small muted" style="margin-bottom:8px">${falta?falta+" serviço"+(falta===1?"":"s")+" sem custo. Digite o custo e toque fora do campo: salva na hora.":"Todos os serviços têm custo. 👏"}</div>
  ${L.length?`<div class="tw"><table><thead><tr><th>OS</th><th>Data</th><th>Cliente</th><th>Serviço</th><th class="n">Cobrança</th><th class="n">Custo (R$)</th><th class="n">Lucro</th></tr></thead><tbody>${L.map(x=>`<tr><td><b>${esc(x.codigo)}</b></td><td>${x.dia?esc(x.dia.split("-").reverse().join("/")):""}</td><td>${esc(x.cliente)}</td><td>${esc(x.servico)}</td><td class="n">${brl(x.cobranca-x.desconto)}</td><td class="n"><input data-oscu="${esc(x.id)}|${x.i}" inputmode="decimal" value="${x.custo>0?String(x.custo).replace(".",","):""}" placeholder="0,00" style="width:90px;text-align:right"></td><td class="n">${x.custo>0?brl(x.cobranca-x.desconto-x.custo-x.taxa):"—"}</td></tr>`).join("")}</tbody></table></div>`:'<div class="small">Nada para mostrar.</div>'}</div>`}
async function osCuSalva(id,i,v,quieto){const C=S.osCu,x=(C.itens||[]).find(z=>z.id===id&&z.i===i);if(!x)return;const ant=x.custo;x.custo=v;try{await osCuPost({op:"osCustoSalva",id,i,custo:v});if(typeof osLimpaCache==="function"&&S.mp)osLimpaCache(S.mp);if(!quieto){toast("✓ Custo da OS "+x.codigo+" salvo");if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("Custo da OS "+x.codigo+": "+brl(v),()=>osCuSalva(id,i,ant,true).then(()=>{mpVai(false);toast("✓ Voltou")}))}}catch(e){x.custo=ant;toast("Não salvou: "+e.message);mpVai(false)}}
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-oscuabre],[data-oscucsv]");if(!t)return;e.preventDefault();tique();
 if(t.dataset.oscuabre!==undefined){S.osCu.aberto=!S.osCu.aberto;if(S.osCu.aberto){S.osCu.itens=null;S.osCu.erro=""}mpVai(false);return}
 const L=S.osCu.itens||[],cel=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"',num=v=>String(Math.round((+v||0)*100)/100).replace(".",",");
 const csv="\ufeff"+["OS;Data;Cliente;Técnico;Situação;Serviço;Cobrança;Desconto;Custo;Taxa;Lucro"].concat(L.map(x=>[cel(x.codigo),cel(x.dia),cel(x.cliente),cel(x.tecnico),cel(x.situacao),cel(x.servico),num(x.cobranca),num(x.desconto),num(x.custo),num(x.taxa),num(x.cobranca-x.desconto-x.custo-x.taxa)].join(";"))).join("\r\n");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="custos-das-os-"+TODAY+".csv";document.body.appendChild(a);a.click();a.remove()},true);
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.matches)return;
 if(t.matches("[data-oscuso0]")){S.osCu.so0=t.checked;mpVai(false);return}
 if(!t.matches("[data-oscu]"))return;const[id,i]=t.dataset.oscu.split("|"),tv=String(t.value||"0").trim(),v=Math.round(+(tv.includes(",")?tv.replace(/\./g,"").replace(",","."):tv)*100)/100;
 if(!isFinite(v)||v<0){toast("Custo inválido");return}osCuSalva(id,+i,v)});

// ---------- 🔧 Controle de manutenção (Paulo, 20/12/2026) ----------
// iPhones da loja que foram para reparo, como a planilha de Retorno. Situação escolhida à mão (sem confirmação; "Desfazer" no aviso).
const MC_ST=[["disponivel","✅ Disponível pra venda","#1f8a4c"],["tecnico","🔧 Técnico","#c27c0e"],["indisponivel","⛔ Indisponível","#b42318"],["vendido","💰 Vendido","#2563eb"]];
S.mc=S.mc||{itens:null,carr:false,erro:"",f:"todos",q:""};
function mcCarrega(){const C=S.mc;if(C.carr)return;C.carr=true;C.erro="";osCuPost({op:"osManutLista"}).then(j=>{C.itens=j.itens||[]}).catch(e=>{C.erro=e.message}).finally(()=>{C.carr=false;if(S.tab==="mp"&&mpS().sub==="manutctl")mpVai(false)})}
function mpManutCtl(){const C=S.mc;if(!C.itens&&!C.carr&&!C.erro)mcCarrega();
 if(C.erro)return`<div class="card"><b>Não carregou:</b> ${esc(C.erro)} <button type="button" class="ghost sm" data-mcrec>Tentar de novo</button></div>`;
 if(!C.itens)return`<div class="card"><div class="small muted">Carregando os iPhones que foram para reparo…</div></div>`;
 const cnt=k=>C.itens.filter(x=>k==="todos"||(k==="sem"?!x.status:x.status===k)).length,qq=prSemAc0(C.q);
 const L=C.itens.filter(x=>(C.f==="todos"||(C.f==="sem"?!x.status:x.status===C.f))&&(!qq||prSemAc0([x.codigo,x.aparelho,x.imei,x.servico,x.obs,x.tecnico].join(" ")).includes(qq)));
 const chip=(k,n,cor)=>`<button type="button" data-mcf="${k}" style="border-radius:999px;padding:5px 12px;border:1px solid ${C.f===k?(cor||"#123cc0"):"var(--line,#d6dbe6)"};background:${C.f===k?(cor||"#123cc0"):"transparent"}!important;color:${C.f===k?"#fff":"inherit"}!important;font-weight:600">${n} (${cnt(k)})</button>`;
 const tot=L.reduce((a,x)=>a+(+x.custo||0),0);
 return`<div class="card mcctl"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">🔧 Controle de manutenção</h3><div style="display:flex;gap:6px"><button type="button" class="ghost sm" data-mccsv>⬇️ Baixar planilha</button><button type="button" class="ghost sm" data-mcrec>↻ Atualizar</button></div></div>
 <div class="small muted" style="margin:4px 0 10px">iPhones da loja que foram para reparo (OS do cliente "REPARO LOJA" ou ligadas a um aparelho do estoque). Escolha a situação de cada um.</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${chip("todos","Todos")}${MC_ST.map(([k,n,c])=>chip(k,n,c)).join("")}${chip("sem","Sem situação","#6b7280")}</div>
 <input data-mcq placeholder="Buscar por OS, modelo, IMEI, serviço…" value="${esc(C.q)}" style="width:100%;margin-bottom:8px">
 <div class="tw"><table class="mptab"><thead><tr><th>OS</th><th>Entrada</th><th>Aparelho</th><th>Serviço</th><th>Técnico</th><th class="num">Custo</th><th>Situação</th><th>Observação</th></tr></thead><tbody>
 ${L.map(x=>{const st=MC_ST.find(z=>z[0]===x.status);return`<tr><td>${x.estoque?`<b>Estoque</b>`:`<a href="#" data-oseditar="${esc(x.id)}"><b>${esc(x.codigo)}</b></a>`}<div class="small muted">${esc(x.situacao)}</div></td><td>${x.entrada?esc(x.entrada.split("-").reverse().join("/")):""}${x.saida?`<div class="small muted">saiu ${esc(x.saida.split("-").reverse().join("/"))}</div>`:""}</td>
  <td>${esc(x.aparelho||"—")}${x.imei?`<div class="small muted">${esc(x.imei)}</div>`:""}</td><td>${esc(x.servico||"—")}</td><td>${esc(x.tecnico||"")}</td><td class="num">${brl(x.custo)}</td>
  <td><select data-mcst="${esc(x.id)}" style="font-weight:600;color:${st?st[2]:"inherit"};border-color:${st?st[2]:"var(--line,#d6dbe6)"}"><option value="">Escolher…</option>${MC_ST.map(([k,n])=>`<option value="${k}"${x.status===k?" selected":""}>${n}</option>`).join("")}</select>${x.auto?`<div class="small muted">OS em aberto</div>`:x.por?`<div class="small muted">${esc(x.por)} · ${esc(x.em)}</div>`:""}</td>
  <td><input data-mcobs="${esc(x.id)}" value="${esc(x.obs)}" placeholder="anotação" style="min-width:140px"></td></tr>`}).join("")||`<tr><td colspan="8" class="muted">Nenhum aparelho aqui.</td></tr>`}
 </tbody><tfoot><tr><td colspan="5"><b>${L.length} aparelho(s)</b></td><td class="num"><b>${brl(tot)}</b></td><td colspan="2"></td></tr></tfoot></table></div></div>`}
function prSemAc0(t){return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function mcSalva(id,campo,valor){const C=S.mc,x=(C.itens||[]).find(z=>String(z.id)===String(id));if(!x)return;const ant=x[campo],antAuto=x.auto;x[campo]=valor;if(campo==="status")x.auto=false;mpVai(false);
 osCuPost({op:"osManutSalva",id,[campo]:valor}).then(()=>{if(campo!=="status")return toast("✓ Anotação salva");const n=(MC_ST.find(z=>z[0]===valor)||[0,"sem situação"])[1];
  toast("✓ OS "+x.codigo+": "+n);if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("OS "+x.codigo+" → "+n,()=>{x.status=ant;x.auto=antAuto;mpVai(false);osCuPost({op:"osManutSalva",id,status:ant||""}).catch(()=>{})})})
  .catch(e=>{x[campo]=ant;x.auto=antAuto;mpVai(false);alert("Não salvou: "+e.message)})}
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset)return;if(t.dataset.mcst)mcSalva(t.dataset.mcst,"status",t.value);else if(t.dataset.mcobs)mcSalva(t.dataset.mcobs,"obs",t.value)});
document.addEventListener("input",e=>{const t=e.target;if(!t||!t.matches||!t.matches("[data-mcq]"))return;S.mc.q=t.value;clearTimeout(S.mc._t);S.mc._t=setTimeout(()=>{const p=t.selectionStart;mpVai(false);const i=document.querySelector("[data-mcq]");if(i){i.focus();try{i.setSelectionRange(p,p)}catch(_){}}},250)});
document.addEventListener("click",e=>{if(!e.target.closest)return;const f=e.target.closest("[data-mcf]");if(f){e.preventDefault();S.mc.f=f.dataset.mcf;return mpVai(false)}
 if(e.target.closest("[data-mcrec]")){e.preventDefault();S.mc.itens=null;S.mc.erro="";return mcCarrega()}
 if(e.target.closest("[data-mccsv]")){e.preventDefault();const L=S.mc.itens||[],c=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
  const csv="\ufeff"+[["OS","Situação da OS","Entrada","Saída","Aparelho","IMEI/Serial","Serviço","Técnico","Custo","Situação do aparelho","Observação"].join(";")].concat(L.map(x=>[x.codigo,x.situacao,x.entrada,x.saida,x.aparelho,x.imei,x.servico,x.tecnico,String(x.custo).replace(".",","),(MC_ST.find(z=>z[0]===x.status)||[0,""])[1].replace(/^\S+ /,""),x.obs].map(c).join(";"))).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="controle-manutencao.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}});

// ---------- 💰 Pagamento do técnico (Paulo, 20/12/2026) ----------
// OS finalizadas no mês, por técnico. Valor do técnico = a mesma conta da OS (osTot): custo do serviço digitado, ou 40% do lucro se estiver vazio.
S.ot=S.ot||{mes:new Date(Date.now()-3*3600e3).toISOString().slice(0,7),de:"",ate:"",at:"mes",itens:null,carr:false,erro:"",tec:"",f:"todos"};
function otPer(k){const h=new Date(Date.now()-3*3600e3),iso=d=>d.toISOString().slice(0,10),C=S.ot;C.at=k;if(k==="mes"){C.de=iso(new Date(Date.UTC(h.getUTCFullYear(),h.getUTCMonth(),1)));C.ate=iso(h)}else if(k==="passado"){C.de=iso(new Date(Date.UTC(h.getUTCFullYear(),h.getUTCMonth()-1,1)));C.ate=iso(new Date(Date.UTC(h.getUTCFullYear(),h.getUTCMonth(),0)))}else if(k==="15"){C.de=iso(new Date(h-14*864e5));C.ate=iso(h)}else if(k==="7"){C.de=iso(new Date(h-6*864e5));C.ate=iso(h)}C.itens=null;C.erro=""}
if(!S.ot.de)otPer("mes");
function otNorm(x){const n=v=>+String(v==null?0:v).replace(",",".")||0;return{servicos:(x.servicos||[]).map(s=>({...s,custo:n(s.custo),cobranca:n(s.cobranca),desconto:n(s.desconto),taxa:n(s.taxa)})),pecas:(x.pecas||[]).map(p=>({...p,custo:n(p.custo),q:n(p.q)||1,venda:n(p.venda),desconto:n(p.desconto),taxa:n(p.taxa)})),pagamentos:(x.pagamentos||[]).map(p=>({...p,valor:n(p.valor),parc:n(p.parc)||1,mov:p.mov||"Receita",sit:p.sit||"Pago"}))}}
function otValor(x){if(x.pago&&x.pagoValor!=null)return x.pagoValor;try{const t=osTot(otNorm(x));return Math.max(0,t.tec||0)}catch(_){return 0}}
function otCarrega(){const C=S.ot;if(C.carr)return;C.carr=true;C.erro="";osCuPost({op:"osTecLista",de:C.de,ate:C.ate}).then(j=>{C.itens=(j.itens||[]).filter(x=>String(x.tecnico||"").trim().toUpperCase()!=="PAULO");C.itens.forEach(x=>{x.valor=otValor(x);try{x.auto=!x.pago&&osTot(otNorm(x)).tecAuto}catch(_){}})}).catch(e=>{C.erro=e.message}).finally(()=>{C.carr=false;if(S.tab==="mp"&&mpS().sub==="ostec")mpVai(false)})}
function mpOsTec(){const C=S.ot;if(!C.itens&&!C.carr&&!C.erro)otCarrega();
 const br=d=>d?d.split("-").reverse().join("/"):"",pc=(k,n)=>`<button type="button" data-otper="${k}" style="border-radius:999px;padding:5px 12px;border:1px solid ${C.at===k?"#123cc0":"var(--line,#d6dbe6)"};background:${C.at===k?"#123cc0":"transparent"}!important;color:${C.at===k?"#fff":"inherit"}!important;font-weight:600">${n}</button>`;
 const topo=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">💰 Pagamento do técnico</h3><button type="button" class="ghost sm" data-otcsv>⬇️ Baixar planilha</button></div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0 4px">${pc("7","Últimos 7 dias")}${pc("15","Últimos 15 dias")}${pc("mes","Este mês")}${pc("passado","Mês passado")}<span class="small muted" style="margin-left:6px">De</span><input type="date" data-otde value="${esc(C.de)}"><span class="small muted">até</span><input type="date" data-otate value="${esc(C.ate)}"></div>
 <div class="small muted" style="margin:4px 0 10px">OS que entraram de ${br(C.de)} a ${br(C.ate)} e já foram finalizadas. Valor do técnico = custo do serviço da OS; quando está vazio, 40% do lucro (cobrado − peças − taxa da maquininha).</div>`;
 if(C.erro)return`<div class="card">${topo}<b>Não carregou:</b> ${esc(C.erro)}</div>`;
 if(!C.itens)return`<div class="card">${topo}<div class="small muted">Carregando as OS do mês…</div></div>`;
 const T={};C.itens.forEach(x=>{const t=T[x.tecnico]||(T[x.tecnico]={n:0,total:0,pago:0});t.n++;t.total+=x.valor;if(x.pago)t.pago+=x.valor});
 const tecs=Object.keys(T).sort();if(C.tec&&!T[C.tec])C.tec="";
 const cards=tecs.map(k=>{const t=T[k],pend=t.total-t.pago;return`<button type="button" data-ottec="${esc(k)}" class="otcard${C.tec===k?" on":""}${pend>0?"":" zero"}"><span>${esc(k)}</span><b>${brl(pend)}</b><small>${pend>0?"a pagar":"tudo pago"} · ${t.n} OS${t.pago?" · já pago "+brl(t.pago):""}</small></button>`}).join("");
 const L=C.itens.filter(x=>(!C.tec||x.tecnico===C.tec)&&(C.f==="todos"||(C.f==="pend"?!x.pago:x.pago)));
 const pend=L.filter(x=>!x.pago&&x.valor>0),totPend=pend.reduce((a,x)=>a+x.valor,0);
 const chip=(k,n)=>`<button type="button" data-otf="${k}" style="border-radius:999px;padding:5px 12px;border:1px solid ${C.f===k?"#123cc0":"var(--line,#d6dbe6)"};background:${C.f===k?"#123cc0":"transparent"}!important;color:${C.f===k?"#fff":"inherit"}!important;font-weight:600">${n}</button>`;
 return`<div class="card otctl">${topo}<div class="otcards">${cards||`<div class="small muted">Nenhuma OS finalizada neste mês.</div>`}</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0">${chip("todos","Todas")}${chip("pend","A pagar")}${chip("pago","Pagas")}<span style="flex:1"></span>${pend.length?`<button type="button" class="pri sm" data-otpagatudo>✓ Marcar ${pend.length} como pagas (${brl(totPend)})</button>`:""}</div>
 <div class="tw"><table class="mptab"><thead><tr><th>OS</th><th>Datas</th><th>Cliente</th><th>Manutenção</th><th>Técnico</th><th class="num">Valor do técnico</th><th>Pagamento</th></tr></thead><tbody>
 ${L.map(x=>`<tr class="${x.pago?"otpg":""}"><td><a href="#" data-oseditar="${esc(x.id)}"><b>${esc(x.codigo)}</b></a></td><td class="small"><div>Entrou ${esc(br(x.entrada||x.dia))}</div>${x.saida?`<div class="muted">Pronto ${esc(br(x.saida))}</div>`:""}</td><td>${esc(x.cliente)}</td>
  <td><b>${esc((x.servicos||[]).map(s=>s.servico).filter(Boolean).join(" + ")||"—")}</b>${x.aparelho?`<div class="small">📱 ${esc(x.aparelho)}</div>`:""}${x.defeito?`<div class="small muted">${esc(x.defeito)}</div>`:""}</td><td>${esc(x.tecnico)}</td>
  <td class="num"><b>${brl(x.valor)}</b>${x.auto?`<div class="small muted">40% do lucro</div>`:""}</td>
  <td>${x.pago?`<div class="c-good" style="font-weight:700;white-space:nowrap">✓ Pago ${esc(x.pagoEm)}</div>${x.pagoPor?`<div class="small muted">${esc(x.pagoPor)}</div>`:""}<button type="button" class="ghost sm" data-otdes="${esc(x.id)}" style="margin-top:4px">Desfazer</button>`:x.valor>0?`<button type="button" class="pri sm" data-otpg="${esc(x.id)}" style="white-space:nowrap">💵 Pagar ${brl(x.valor)}</button>`:`<span class="small muted">sem valor<br>(preencha o custo na OS)</span>`}</td></tr>`).join("")||`<tr><td colspan="7" class="muted">Nada aqui.</td></tr>`}
 </tbody><tfoot><tr><td colspan="5"><b>${L.length} OS</b></td><td class="num"><b>${brl(L.reduce((a,x)=>a+x.valor,0))}</b></td><td></td></tr></tfoot></table></div></div>`}
function otMarca(L,pago){if(!L.length)return;const ant=L.map(x=>[x,x.pago,x.pagoEm,x.pagoValor]),hoje=new Date().toLocaleDateString("pt-BR");
 L.forEach(x=>{x.pago=pago;x.pagoEm=pago?hoje:"";x.pagoValor=pago?x.valor:null;if(pago)x.auto=false});mpVai(false);
 const corpo=pago=>({op:"osTecPaga",pago,itens:L.map(x=>({id:x.id,valor:x.valor,tecnico:x.tecnico}))});
 osCuPost(corpo(pago)).then(()=>{const tot=L.reduce((a,x)=>a+x.valor,0),msg=(pago?"✓ Pago: ":"Desmarcado: ")+L.length+" OS ("+brl(tot)+")";toast(msg);
  if(typeof rcBarraDesfaz==="function")rcBarraDesfaz(msg,()=>{ant.forEach(([x,p,e,v])=>{x.pago=p;x.pagoEm=e;x.pagoValor=v});mpVai(false);osCuPost(corpo(!pago)).catch(()=>{})})})
  .catch(e=>{ant.forEach(([x,p,e2,v])=>{x.pago=p;x.pagoEm=e2;x.pagoValor=v});mpVai(false);alert("Não salvou: "+e.message)})}
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset)return;if("otde" in t.dataset||"otate" in t.dataset){const C=S.ot;if("otde" in t.dataset)C.de=t.value;else C.ate=t.value;if(C.de&&C.ate&&C.de>C.ate){const z=C.de;C.de=C.ate;C.ate=z}C.at="";C.itens=null;C.erro="";otCarrega()}});
document.addEventListener("click",e=>{if(!e.target.closest)return;const C=S.ot;let b;
 if(b=e.target.closest("[data-otper]")){e.preventDefault();otPer(b.dataset.otper);return otCarrega()}
 if(b=e.target.closest("[data-otpg],[data-otdes]")){e.preventDefault();const id=b.dataset.otpg||b.dataset.otdes,x=(C.itens||[]).find(z=>String(z.id)===id);if(x)otMarca([x],!!b.dataset.otpg);return}
 if(b=e.target.closest("[data-ottec]")){e.preventDefault();C.tec=C.tec===b.dataset.ottec?"":b.dataset.ottec;return mpVai(false)}
 if(b=e.target.closest("[data-otf]")){e.preventDefault();C.f=b.dataset.otf;return mpVai(false)}
 if(e.target.closest("[data-otpagatudo]")){e.preventDefault();return otMarca((C.itens||[]).filter(x=>(!C.tec||x.tecnico===C.tec)&&!x.pago&&x.valor>0),true)}
 if(e.target.closest("[data-otcsv]")){e.preventDefault();const L=(C.itens||[]).filter(x=>!C.tec||x.tecnico===C.tec),c=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
  const csv="\ufeff"+[["OS","Entrada","Pronto","Cliente","Manutenção","Aparelho","Técnico","Valor do técnico","Pago","Pago em"].join(";")].concat(L.map(x=>[x.codigo,x.entrada||x.dia,x.saida,x.cliente,(x.servicos||[]).map(s=>s.servico).join(" + "),x.aparelho,x.tecnico,String(x.valor.toFixed(2)).replace(".",","),x.pago?"sim":"não",x.pagoEm].map(c).join(";"))).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="pagamento-tecnico-"+C.de+"_a_"+C.ate+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}});

// 22/12/2026 (Paulo): cadastro de técnicos — adicionar, renomear, desativar. A lista do campo "Técnico" da OS vem daqui.
function tcCarrega(){const C=S.tc=S.tc||{};if(C.itens||C.carr)return C;C.carr=true;C.erro="";osCuPost({op:"osTecCad"}).then(j=>{C.itens=j.itens||[]}).catch(e=>{C.erro=e.message}).finally(()=>{C.carr=false;if(S.tab==="mp")mpVai(false)});return C}
function tcLista(atual){const C=tcCarrega();if(!C.itens||!C.itens.length)return null;const L=C.itens.filter(x=>x.ativo).map(x=>x.nome);if(atual&&!L.includes(atual))L.push(atual);return L}
function tcSalva(L,msg,volta){const C=S.tc;C.itens=L;mpVai(false);osCuPost({op:"osTecCadSalva",itens:L}).then(j=>{C.itens=j.itens||L;mpVai(false);if(msg)(volta&&typeof rcBarraDesfaz==="function")?rcBarraDesfaz(msg,volta):toast(msg)}).catch(e=>{toast("⚠️ Não salvou: "+e.message)})}
function mpTecCad(){const C=tcCarrega();if(C.erro)return`<div class="card"><h3>Técnicos</h3><div class="small" style="color:#b42318">Erro: ${esc(C.erro)}</div></div>`;if(!C.itens)return`<div class="card"><h3>Técnicos</h3><div class="small muted">Carregando…</div></div>`;
 const L=C.itens;return`<div class="card" style="max-width:640px"><div class="row sp"><h3 style="margin:0">🔧 Técnicos</h3><span class="small muted">${L.filter(x=>x.ativo).length} ativos</span></div>
 <div class="small muted" style="margin:4px 0 12px">Essa é a lista que aparece no campo <b>Técnico</b> da Ordem de Serviço. Desativado some da lista, mas as OS antigas continuam com o nome.</div>
 <div class="row" style="gap:8px;margin-bottom:12px"><input id="tcNovo" placeholder="Nome do técnico novo" autocapitalize="characters" style="flex:1"><button type="button" class="pri" data-tcadd>Adicionar</button></div>
 ${L.length?L.map((x,i)=>`<div class="row" style="gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line,#e2e8f0)"><input data-tcnome="${i}" value="${esc(x.nome)}" autocapitalize="characters" style="flex:1${x.ativo?"":";opacity:.5"}"><button type="button" class="ghost sm" data-tcativo="${i}">${x.ativo?"✅ Ativo":"⛔ Desativado"}</button><button type="button" class="ghost sm" data-tcdel="${i}" title="Remover">🗑</button></div>`).join(""):'<div class="small muted">Nenhum técnico ainda. Adicione o primeiro acima.</div>'}
 </div>`}
document.addEventListener("click",e=>{const C=S.tc;if(!C||!C.itens)return;const t=e.target.closest("[data-tcadd],[data-tcativo],[data-tcdel]");if(!t)return;const L=C.itens.map(x=>({...x})),antes=C.itens;
 if(t.hasAttribute("data-tcadd")){const i=document.getElementById("tcNovo"),n=String(i&&i.value||"").trim().toUpperCase();if(!n)return toast("Digite o nome do técnico.");if(L.some(x=>x.nome===n))return toast("Esse técnico já está na lista.");L.push({nome:n,ativo:true});return tcSalva(L,"✅ "+n+" adicionado")}
 if(t.hasAttribute("data-tcativo")){const x=L[+t.dataset.tcativo];x.ativo=!x.ativo;return tcSalva(L,x.nome+(x.ativo?" ativado":" desativado"),()=>tcSalva(antes))}
 if(t.hasAttribute("data-tcdel")){const x=L.splice(+t.dataset.tcdel,1)[0];return tcSalva(L,"🗑 "+x.nome+" removido",()=>tcSalva(antes))}});
document.addEventListener("change",e=>{const t=e.target.closest("[data-tcnome]");if(!t||!S.tc||!S.tc.itens)return;const n=t.value.trim().toUpperCase(),i=+t.dataset.tcnome,antes=S.tc.itens,L=antes.map(x=>({...x}));if(!n||L.some((x,j)=>j!==i&&x.nome===n)){t.value=L[i].nome;return toast(n?"Esse nome já existe.":"O nome não pode ficar vazio.")}const v=L[i].nome;L[i].nome=n;tcSalva(L,v+" → "+n,()=>tcSalva(antes))});

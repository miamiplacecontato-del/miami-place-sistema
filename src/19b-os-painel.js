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

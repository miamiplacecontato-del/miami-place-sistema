/* ============ CRM ============ */
function crmPainel(){const has=Object.keys(S.crm).length;if(!has)return srcErr(S.crmErr)+loadingCard(S.mcp?"Buscando o funil no DataCrazy…":"Conexões indisponíveis aqui.");
  const st=STAGES.map(s=>({...s,...(S.crm[s.id]||{data:[],count:0,total:0})}));const hot=st.filter(s=>s.hot);
  const all=st.flatMap(s=>s.data.map(b=>({...b,_st:s})));const semVal=all.filter(b=>!b.total).length,semAt=all.filter(b=>!b.attendantName).length;
  const parados=all.filter(b=>b._st.hot).map(b=>({b,d:daysBetween((b.lastMovedAt||"").slice(0,10)||TODAY,TODAY)})).sort((a,b)=>b.b.total-a.b.total);
  const pipes=[...new Set(st.map(s=>s.p))];
  return`<div class="row" style="justify-content:center"><button class="ghost sm" data-act="crmRefresh">Atualizar o painel</button></div>
  ${srcErr(S.crmErr)}
  ${caCard()}
  <div class="grid g4">${kpi("Pré-venda (Mercado Fone)",S.pv?kbrl(S.pv.reduce((a,v)=>a+(+v.totalVenda||0),0)):"…",S.pv?S.pv.length+" vendas salvas e não finalizadas":S.pvErr?"não consegui buscar":"buscando…","info")}
   ${kpi("Negociações quentes",kbrl(hot.reduce((a,s)=>a+(+s.total||0),0)),hot.reduce((a,s)=>a+(+s.count||0),0)+" no DataCrazy (negociação, boleto, fechamento)")}
   ${kpi("Orçamentos parados",kbrl(st.filter(s=>!s.hot).reduce((a,s)=>a+(+s.total||0),0)),st.filter(s=>!s.hot).reduce((a,s)=>a+(+s.count||0),0)+" negócios")}
   ${kpi("Sem valor preenchido",pct(all.length?semVal/all.length:0,0),"dos negócios listados",semVal/all.length>.4?"bad":"warn")}
   ${kpi("Sem vendedor",pct(all.length?semAt/all.length:0,0),"dos negócios listados",semAt/all.length>.4?"bad":"warn")}</div>
  <div class="card"><div class="row sp"><h3>Pré-vendas no Mercado Fone <small>salvas e ainda não finalizadas</small></h3></div>${S.pvErr?srcErr(S.pvErr):!S.pv?loadingCard("Buscando as pré-vendas…"):S.pv.length?`<div class="tw"><table><thead><tr><th>Desde</th><th>Cliente</th><th>Vendedor</th><th>O que é</th><th class="n">Valor</th></tr></thead><tbody>
   ${S.pv.map(v=>{const d=(v.dataVenda||"").slice(0,10),dd=d?daysBetween(d,TODAY):0;return`<tr><td class="mono">${d?fdate(d):"—"} <span class="small ${dd>7?"c-bad":"muted"}">${dd}d</span></td><td><b>${esc(v.clienteNome||"—")}</b>${v.telefone?`<div class="small muted">${esc(v.telefone)}</div>`:""}</td><td>${esc(vnome(v.vendedorNome||""))}</td><td class="small">${esc((v.itens||[]).map(i=>(i.quantidade>1?i.quantidade+"× ":"")+i.produtoNome).join(", "))}</td><td class="n">${brl(+v.totalVenda||0)}</td></tr>`}).join("")}</tbody></table></div><div class="small muted" style="margin-top:6px">Pré-venda parada há mais de 7 dias (em vermelho): ligar e fechar, ou cancelar no sistema.</div>`:'<div class="empty">Nenhuma pré-venda aberta no Mercado Fone agora.</div>'}</div>
  <div class="grid g3">${pipes.map(p=>`<div class="card"><h3>${esc(p)}</h3>${st.filter(s=>s.p===p).map(s=>`<div class="row sp"><span>${s.hot?'<span class="dot d-y"></span>':'<span class="dot" style="background:var(--line)"></span>'}${esc(s.n)}</span><span class="mono small">${num(s.count)} · ${kbrl(+s.total||0)}</span></div>`).join("")}</div>`).join("")}</div>
  <div class="card"><h3>Negociações quentes <small>maior valor primeiro</small></h3>${parados.length?`<div class="tw"><table><thead><tr><th>Cliente</th><th>Etapa</th><th>Vendedor</th><th class="n">Valor</th><th class="n">Parado há</th></tr></thead><tbody>${parados.slice(0,40).map(({b,d})=>`<tr><td><b>${esc(b.leadName)}</b></td><td>${esc(b._st.p+" · "+b._st.n)}</td><td>${esc(b.attendantName||"—")}</td><td class="n">${b.total?brl(b.total):'<span class="muted">sem valor</span>'}</td><td class="n ${d>7?"c-bad":d>2?"c-warn":""}">${d} dias</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Nenhuma negociação quente agora.</div>`}</div>
  <div class="card"><h3>Regra do CRM</h3><div class="small">Todo atendimento entra no mesmo dia com vendedor, modelo e valor. Negociação sem movimento há 2 dias vira cobrança. Orçamento sem resposta em 7 dias vai para Perdido com o motivo.</div></div>`}

/* ============ EQUIPE / ALINHAMENTO ============ */
function segunda(s){const d=dow(s);return addDays(s,-(d===0?6:d-1))}
S.per="semana_passada";S.vsel="LUIZ GUILHERME";
function periodo(k){const seg=segunda(TODAY);if(k==="semana_passada"){const a=addDays(seg,-7),b=addDays(seg,-1);return{a,b,pa:addDays(a,-7),pb:addDays(b,-7),n:"Semana passada ("+fdate(a)+" a "+fdate(b)+")",key:a}}
  if(k==="semana_atual"){const a=seg,b=TODAY;return{a,b,pa:addDays(a,-7),pb:addDays(b,-7),n:"Esta semana (até "+fdate(b)+")",key:a}}
  if(k==="mes_atual"){const a=monthStart(TODAY),b=TODAY,pa=addMonths(a,-1);return{a,b,pa,pb:addDays(pa,+TODAY.slice(8,10)-1),n:"Este mês (1 a "+TODAY.slice(8,10)+")",key:a}}
  const a=addMonths(TODAY,-1),b=monthEnd(a),pa=addMonths(a,-1);return{a,b,pa,pb:monthEnd(pa),n:"Mês passado ("+mesNome(a)+")",key:a}}
function flags(c,p){const f=[];const ch=(a,b)=>b?(a-b)/Math.abs(b):NaN;
  const add=(ok,txt)=>f.push([ok,txt]);
  if(p.fat){const d=ch(c.fat,p.fat);if(Math.abs(d)>=.1)add(d>0,`Faturamento ${d>0?"subiu":"caiu"} ${pct(Math.abs(d),0)} (${kbrl(p.fat)} → ${kbrl(c.fat)})`)}
  if(p.iph||c.iph){if(c.iph!==p.iph)add(c.iph>p.iph,`iPhones: ${p.iph} → ${c.iph}`)}
  if(isFinite(c.marg)&&isFinite(p.marg)&&Math.abs(c.marg-p.marg)>=.01)add(c.marg>p.marg,`Margem ${c.marg>p.marg?"subiu":"caiu"} ${((Math.abs(c.marg-p.marg))*100).toFixed(1)} pontos (${pct(p.marg)} → ${pct(c.marg)})`);
  if(p.ticket&&Math.abs(ch(c.ticket,p.ticket))>=.15)add(c.ticket>p.ticket,`Ticket médio: ${kbrl(p.ticket)} → ${kbrl(c.ticket)}`);
  if(c.vendasIph&&c.accFat/Math.max(1,c.vendasIph)<60)add(false,`Pouca venda à parte: ${kbrl(c.accFat)} em acessório/Blindagem para ${c.vendasIph} vendas de iPhone`);
  if(c.descPct>.04)add(false,`Desconto real alto: ${pct(c.descPct)} do faturado (${kbrl(c.desc)}), sem contar brindes`);
  if(c.soAcc>c.vendasIph&&c.vendas>=4)add(false,`Mais vendas só de acessório (${c.soAcc}) do que de iPhone (${c.vendasIph})`);
  if(c.canV)add(false,`${c.canV} venda(s) cancelada(s) no período`);
  return f}
const iphLacrado=r=>/NOVO/i.test(r.estado||"")&&!/SEMI/i.test(r.estado||"");
// Placar: iPhones lacrados × seminovos de cada vendedor no período (concluídas, sem brinde)
function eqPlacar(P){const conta=(a,b)=>{const G={};rowsBetween(a,b,r=>r.st==="concluido"&&r.iph&&!r.brinde).forEach(r=>{const g=G[r.vend]||(G[r.vend]={l:0,s:0});g[iphLacrado(r)?"l":"s"]+=(r.q||1)});return G};
  const c=conta(P.a,P.b);
  const L=[...new Set([...Object.keys(VEND),...Object.keys(c)])].map(k=>{const x=c[k]||{l:0,s:0};return{k,l:x.l,s:x.s,t:x.l+x.s}}).sort((a,b)=>b.t-a.t||b.l-a.l);
  const som=L.reduce((a,x)=>({l:a.l+x.l,s:a.s+x.s,t:a.t+x.t}),{l:0,s:0,t:0});
  return`<div class="card"><div class="row sp"><h3>Placar de iPhones <small>${esc(P.n)}</small></h3><button class="ghost sm" data-act="eqPlacar">Fechar</button></div>
   <div class="tw"><table><thead><tr><th>Vendedor</th><th class="n">🔒 Lacrados</th><th class="n">📱 Seminovos</th><th class="n">Total</th></tr></thead><tbody>
   ${L.map((x,i)=>`<tr><td>${i===0&&x.t?"🏆 ":""}${esc(vnome(x.k))}</td><td class="n">${x.l}</td><td class="n">${x.s}</td><td class="n"><b>${x.t}</b></td></tr>`).join("")}
   <tr><td><b>Total</b></td><td class="n"><b>${som.l}</b></td><td class="n"><b>${som.s}</b></td><td class="n"><b>${som.t}</b></td></tr></tbody></table></div>
   <div class="small muted">Só iPhones de vendas concluídas, sem brindes.</div></div>`}
VIEWS.equipe=()=>{if(!S.vendas)return srcErr(S.vendasErr)+loadingCard();
  const P=periodo(S.per);const team=Object.keys(VEND);const V=S.vsel;
  const cur=M(rowsBetween(P.a,P.b,r=>r.vend===V)),prv=M(rowsBetween(P.pa,P.pb,r=>r.vend===V));
  const fl=flags(cur,prv);const docId=(V.replace(/\W+/g,"_")+"_"+P.key);const al=S.alin[docId];if(al===undefined&&S.db){S.alin[docId]=null;S.db.doc("alinhamento/"+docId).get().then(s=>{S.alin[docId]=s.exists?s.data():{};render()}).catch(()=>{})}
  const A=al||{};const comb=A.combinados||[];
  const prevKey=P.key;const meses=[];for(let i=-3;i<=0;i++)meses.push(addMonths(TODAY,i));
  const dCorte=+TODAY.slice(8,10);
  const canais=[...new Set(rowsBetween(P.a,P.b,r=>r.vend===V&&r.st==="concluido").map(r=>r.canal))];
  const diarioV=(S.diario||[]).filter(d=>d.quem===vnome(V)&&d.dia>=P.a&&d.dia<=P.b);
  // iPhones lacrados (NOVO) × seminovos vendidos por ele no período e no anterior
  const iphQ=(a,b)=>{const R=rowsBetween(a,b,r=>r.vend===V&&r.st==="concluido"&&r.iph&&!r.brinde);const l=R.filter(iphLacrado).reduce((s,r)=>s+(r.q||1),0);return{l,s:R.reduce((s,r)=>s+(r.q||1),0)-l}};
  const iq=iphQ(P.a,P.b),iqp=iphQ(P.pa,P.pb);
  // vendas dele no período (uma linha por venda), para o botão do número de vendas
  const minhas=(()=>{const G={};rowsBetween(P.a,P.b,r=>r.vend===V&&r.st==="concluido").forEach(r=>{const v=G[r.vid]||(G[r.vid]={vid:r.vid,dia:r.dia,cli:r.cliente,itens:[],total:0,lucro:0});if(!r.brinde)v.itens.push((r.iph?(iphLacrado(r)?"🔒 ":"📱 "):"")+titCase(r.nome)+(r.gb?" "+r.gb:""));v.total+=r.total;v.lucro+=r.lucro});return Object.values(G).sort((a,b)=>a.dia<b.dia?1:-1)})();
  return`<div class="vh"><div><div class="eyebrow">Equipe · alinhamento de segunda</div><h2>Rendimento de cada um</h2></div></div>
  ${lseg("eqvend",team.map(k=>[k,vnome(k)]),V,"data-vsel")}
  ${lseg("eqper",[["semana_passada","Sem. passada"],["semana_atual","Esta semana"],["mes_atual","Este mês"],["mes_passado","Mês passado"]],S.per,"data-per")}
  <div class="small muted">${esc(P.n)} comparado com ${fdate(P.pa)} a ${fdate(P.pb)}. Brindes separados. Faturado já sem taxa do cartão.</div>
  <div class="row"><button class="${S.eqPlacar?"pri":"ghost"} sm" data-act="eqPlacar">🏆 Placar lacrados × seminovos</button></div>
  ${S.eqPlacar?eqPlacar(P):""}
  <div class="grid g4">${kpi("Faturado",kbrl(cur.fat),"antes "+kbrl(prv.fat)+" "+delta(cur.fat,prv.fat))}${kpi("Vendas / iPhones ›",cur.vendas+" / "+cur.iph,"antes "+prv.vendas+" / "+prv.iph+" · só acessório: "+cur.soAcc).replace('<div class="card kpi ','<div data-act="eqVendas" role="button" class="card kpi kpibt ')}${kpi("iPhones lacrados / seminovos",iq.l+" / "+iq.s,"antes "+iqp.l+" / "+iqp.s)}${kpi("Margem",margemTxt(cur.marg),"antes "+pct(prv.marg)+" · lucro "+kbrl(cur.lucro))}${kpi("Ticket médio",kbrl(cur.ticket),"antes "+kbrl(prv.ticket)+" · "+cur.ppv.toFixed(2).replace(".",",")+" produtos/venda")}
   ${kpi("Vendido à parte",kbrl(cur.accFat),cur.accQ+" itens fora o brinde")}${kpi("Desconto real",kbrl(cur.desc),pct(cur.descPct)+" do faturado")}${kpi("Brindes dados",kbrl(cur.brC),cur.brQ+" itens")}${kpi("Canceladas",cur.canV,cur.canV?kbrl(cur.canFat):"nenhuma",cur.canV?"warn":"")}</div>
  ${S.eqVer?`<div class="card"><div class="row sp"><h3>Vendas de ${esc(vnome(V))} <small>${esc(P.n)} · ${minhas.length}</small></h3><button class="ghost sm" data-act="eqVendas">Fechar</button></div>
   ${minhas.map(v=>`<div class="item"><div class="row sp"><b>${esc(v.cli||"Cliente")}</b><b class="mono">${brl(v.total)}</b></div><div class="small muted">${fdate(v.dia)} · lucro ${brl(v.lucro)} · nº ${esc(String(v.vid))}</div><div class="small">${esc(v.itens.join(" + ")||"—")}</div></div>`).join("")||'<div class="small muted">Nenhuma venda no período.</div>'}
   <div class="small muted">🔒 lacrado · 📱 seminovo</div></div>`:""}
  <div class="grid g2"><div class="card"><h3>Pontos fortes</h3>${fl.filter(f=>f[0]).map(f=>`<div class="flag up">${esc(f[1])}</div>`).join("")||'<div class="small muted">Nenhuma melhora relevante no período.</div>'}</div>
   <div class="card"><h3>Pontos de atenção</h3>${fl.filter(f=>!f[0]).map(f=>`<div class="flag down">${esc(f[1])}</div>`).join("")||'<div class="small muted">Nenhuma queda relevante no período.</div>'}</div></div>
  <div class="card"><h3>Origem das vendas</h3><div class="row">${canais.map(c=>{const x=M(rowsBetween(P.a,P.b,r=>r.vend===V&&r.canal===c));return`<span class="chip c-info">${esc(c)}: ${x.vendas} · ${kbrl(x.fat)}</span>`}).join("")||'<span class="small muted">Sem vendas no período.</span>'}</div></div>
  <div class="card"><h3>Histórico de 4 meses <small>dias 1 a ${dCorte} de cada mês, para comparar igual</small></h3><div class="tw"><table><thead><tr><th>Indicador</th>${meses.map(m=>`<th class="n">${mesNome(m).slice(0,3)}</th>`).join("")}</tr></thead><tbody>
   ${(()=>{const ms=meses.map(m=>M(rowsBetween(m,addDays(m,Math.min(dCorte,+monthEnd(m).slice(8,10))-1),r=>r.vend===V)));const L=[["Faturado",x=>brl(x.fat)],["Vendas",x=>x.vendas],["iPhones",x=>x.iph],["Só acessório",x=>x.soAcc],["Ticket médio",x=>brl(x.ticket)],["Lucro",x=>brl(x.lucro)],["Margem",x=>margemTxt(x.marg)],["Desconto real",x=>brl(x.desc)],["Vendido à parte",x=>brl(x.accFat)],["Produtos/venda",x=>x.ppv.toFixed(2).replace(".",",")]];return L.map(([n,f])=>`<tr><td>${n}</td>${ms.map(x=>`<td class="n">${f(x)}</td>`).join("")}</tr>`).join("")})()}</tbody></table></div></div>
  ${diarioV.length?`<div class="card"><h3>Ocorrências do período</h3>${diarioV.map(d=>`<div class="item"><b>${esc(d.tipo)} · ${fdate(d.dia)}</b><span>${esc(d.txt)}</span></div>`).join("")}</div>`:""}
  <div class="card"><div class="row sp"><h3>Combinados de 7 dias</h3><span class="small muted">salvo para ${vnome(V)} · ${esc(P.n)}</span></div>
   ${comb.map((c,i)=>`<label class="check"><input type="checkbox" data-comb="${i}" ${c.ok?"checked":""}><span class="t">${esc(c.prazo||"")}</span><span class="x">${esc(c.txt)} <span class="muted small">· ${esc(c.resp||"")}</span></span></label>`).join("")||'<div class="small muted">Nenhum combinado ainda.</div>'}
   <div class="row"><input id="cTxt" placeholder="Combinado (ex: registrar retorno de todo orçamento)" style="flex:2;min-width:200px"><input id="cResp" placeholder="Responsável" style="flex:1;min-width:110px" value="${esc(vnome(V))}"><input id="cPrazo" type="date" style="flex:1;min-width:140px" value="${addDays(TODAY,7)}"><button class="pri" data-act="addComb">Adicionar</button></div>
   <label class="f">Observações da conversa e retorno de ${vnome(V)}<textarea id="aObs">${esc(A.obs||"")}</textarea></label>
   <label class="f">Decisão e próximo acompanhamento<textarea id="aDec" style="min-height:60px">${esc(A.dec||"")}</textarea></label>
   <div class="row"><button class="pri" data-act="saveAlin">Salvar alinhamento</button></div></div>
  ${reclCard(V)}`};
/* ============ OBSERVAÇÕES / RECLAMAÇÕES DA SEMANA (fim da tela Equipe) — registra e pontua no alinhamento ============ */
function reclCarrega(op){if(S.reclInd&&!op)return;S.reclInd=1;return vnPost(op||{op:"reclLista"}).then(j=>{S.recl=j.itens||[];S.reclErr=null}).catch(e=>{S.reclErr=e.message;if(op)alert("Não salvou:\n\n"+e.message)}).finally(()=>{S.reclInd=0;render()})}
const reclSeg=d=>{const x=new Date(d+"T12:00:00"),w=(x.getDay()+6)%7;x.setDate(x.getDate()-w);return x.toISOString().slice(0,10)};
function reclCard(V){if(S.recl===undefined){S.recl=null;reclCarrega()}const L=S.recl,f=S.reclF||(S.reclF={sobre:vnome(V)}),team=Object.keys(VEND).map(vnome),ver=S.reclVer||"pend";
  const lista=(L||[]).filter(r=>ver==="todas"||!r.pontuada),G={};lista.forEach(r=>{const k=reclSeg(r.dia);(G[k]=G[k]||[]).push(r)});
  const segAtual=reclSeg(TODAY),nPend=(L||[]).filter(r=>!r.pontuada).length;
  return`<div class="card reclcard"><div class="row sp"><h3>Observações · reclamações da semana</h3><span class="small muted">${nPend} para pontuar no alinhamento</span></div>
   <label class="f">O que aconteceu<textarea id="reclTxt" placeholder="Ex: cliente reclamou que ficou 2 dias sem resposta no WhatsApp" style="min-height:70px">${esc(f.txt||"")}</textarea></label>
   <div class="row" style="gap:8px;flex-wrap:wrap"><select id="reclSobre" style="flex:1;min-width:150px">${["Equipe toda",...team].map(n=>`<option${n===f.sobre?" selected":""}>${esc(n)}</option>`).join("")}</select><input id="reclDia" type="date" value="${esc(f.dia||TODAY)}" style="flex:1;min-width:140px"><button class="pri" data-recl="salva">${f.id?"Salvar":"Registrar"}</button>${f.id?`<button class="ghost" data-recl="cancela">Cancelar</button>`:""}</div>
   ${lseg("reclver",[["pend","Para pontuar ("+nPend+")"],["todas","Todas"]],ver,"data-reclver")}
   ${L===null?(S.reclErr?srcErr(S.reclErr):loadingCard("Abrindo as observações…")):!lista.length?`<div class="small muted" style="margin-top:8px">${ver==="pend"?"Nada pendente. Tudo pontuado ✅":"Nenhuma observação registrada ainda."}</div>`:Object.keys(G).sort().reverse().map(k=>`<div class="reclsem">${k===segAtual?"Esta semana":"Semana de "+fdate(k)} · ${G[k].length}</div>${G[k].map(r=>`<div class="item reclit${r.pontuada?" ok":""}"><label class="check" style="margin:0"><input type="checkbox" data-reclok="${esc(r.id)}" ${r.pontuada?"checked":""}><span class="x"><b>${esc(r.sobre||"Equipe toda")}</b> · ${fdate(r.dia)}${r.pontuada?' · <span class="c-good">pontuada</span>':""}<br><span style="white-space:pre-wrap">${esc(r.txt)}</span><br><span class="small muted">anotado por ${esc(r.autor||"")}</span></span></label><span class="row" style="gap:4px;flex-wrap:nowrap"><button class="ghost sm" data-recled="${esc(r.id)}" title="Editar">✏️</button><button class="ghost sm" data-recldel="${esc(r.id)}" title="Apagar">🗑️</button></span></div>`).join("")}`).join("")}
  </div>`}
document.addEventListener("input",e=>{const t=e.target;if(!S.reclF)return;if(t.id==="reclTxt")S.reclF.txt=t.value;else if(t.id==="reclSobre")S.reclF.sobre=t.value;else if(t.id==="reclDia")S.reclF.dia=t.value},true);
document.addEventListener("change",e=>{const c=e.target.closest&&e.target.closest("[data-reclok]");if(!c)return;const r=(S.recl||[]).find(x=>x.id===c.dataset.reclok);if(r)r.pontuada=c.checked;tique();reclCarrega({op:"reclMarca",id:c.dataset.reclok,pontuada:c.checked});if(c.checked)toast("✓ Pontuada no alinhamento")},true);
document.addEventListener("click",e=>{if(!e.target.closest)return;const a=e.target.closest("[data-recl],[data-recled],[data-recldel],[data-reclver]");if(!a)return;e.preventDefault();e.stopPropagation();const f=S.reclF||{};
  if(a.dataset.reclver){S.reclVer=a.dataset.reclver;render();return}
  if(a.dataset.recl==="cancela"){S.reclF={sobre:f.sobre};render();return}
  if(a.dataset.recl==="salva"){const txt=String(($("#reclTxt")||{}).value||"").trim();if(!txt)return alert("Escreva a observação.");a.disabled=true;const sobre=($("#reclSobre")||{}).value||"Equipe toda",dia=($("#reclDia")||{}).value||TODAY;S.reclF={sobre};document.activeElement&&document.activeElement.blur&&document.activeElement.blur();reclCarrega({op:"reclSalva",id:f.id,txt,sobre,dia}).then(()=>{if(!S.reclErr)toast(f.id?"✓ Observação salva":"✓ Registrada")});return}
  if(a.dataset.recled){const r=(S.recl||[]).find(x=>x.id===a.dataset.recled);if(!r)return;S.reclF={id:r.id,txt:r.txt,sobre:r.sobre,dia:r.dia};render();setTimeout(()=>{const t=$("#reclTxt");if(t){t.focus();t.scrollIntoView({block:"center"})}},80);return}
  if(a.dataset.recldel){const r=(S.recl||[]).find(x=>x.id===a.dataset.recldel);if(!r)return;S.recl=S.recl.filter(x=>x.id!==r.id);render();reclCarrega({op:"reclApaga",id:r.id});const v=document.querySelector(".accdesf");if(v)v.remove();const bx=document.createElement("div");bx.className="accdesf";bx.innerHTML=`<span>Observação apagada</span><button type="button" class="sm">Desfazer</button>`;document.body.appendChild(bx);const t=setTimeout(()=>bx.remove(),20000);bx.querySelector("button").onclick=()=>{clearTimeout(t);bx.remove();reclCarrega({op:"reclSalva",txt:r.txt,sobre:r.sobre,dia:r.dia}).then(()=>{if(r.pontuada){const n=(S.recl||[]).find(x=>x.txt===r.txt&&x.dia===r.dia);if(n)reclCarrega({op:"reclMarca",id:n.id,pontuada:true})}})};return}},true);


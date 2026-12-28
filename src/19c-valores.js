// 💰 VALORES IPHONE (22/12/2026, Paulo): tabela de preços PRÓPRIA do sistema (sem depender da planilha do Google).
// Veio da planilha uma vez; agora muda pela lista do Tete no grupo (sozinha) e pela edição aqui. Mesma cara da tela Retorno.
// Editar: custo ou margem → refaz à vista / parcelado / 12x; à vista direto → refaz parcelado e 12x e mostra a margem real.
// Vendedor do app só vê (sem custo, margem e lucro). Apagar: na hora, com "Desfazer".
S.vl=S.vl||{aba:"semi",q:"",novo:false};
const VL_ABAS=[["semi","📱 Seminovos"],["lacr","📦 Lacrados"],["outros","🎧 iPad, Mac, Watch e outros"]];
const vlGrupo=x=>/IPHONE/.test(x.tipo||"")||/iphone/i.test(x.modelo||"")?(x.estado==="SEMINOVO"?"semi":"lacr"):"outros";
const vlNome=x=>String(x.modelo||"").replace(/^SN\s*-\s*/i,"").trim();
const vlDia=d=>d?d.slice(8,10)+"/"+d.slice(5,7):"—";
const vlIdade=d=>d?Math.floor((Date.parse(TODAY+"T12:00:00")-Date.parse(d+"T12:00:00"))/864e5):999;
const vlPct=m=>m>0?(Math.round(m*1000)/10).toString().replace(".",",")+"%":"—";
const vlEdita=()=>!mpEhVendApp();
function vlCarrega(forca){const V=S.vl;if(V.carr||(V.dados&&!forca))return;V.carr=true;V.erro="";
  fetch("/api/ads?op=valores",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"Erro "+r.status);return j})
   .then(j=>{V.dados=j;S.valTab={...j,em:Date.now()}}).catch(e=>{V.erro=e.message||"Sem conexão"}).finally(()=>{V.carr=false;if(S.tab==="mp"&&mpS().sub==="valores")mpVai(false)})}
async function vlPost(corpo){const r=await fetch("/api/ads?op=valores_salva",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"Erro "+r.status);S.valTab=null;return j}
function vlLinha(x){const ed=vlEdita(),id=esc(x.id),idade=vlIdade(x.data),cor=idade<=0?"vlhoje":idade>3?"vlvelho":"";
  const inp=(c,v,w,ph)=>`<input class="vlin" data-vlc="${c}" data-vlid="${id}" value="${esc(v)}" style="width:${w}px" inputmode="${c==="modelo"||c==="gb"?"text":"decimal"}" placeholder="${ph||""}" autocomplete="off">`;
  const num=v=>v?Number(v).toLocaleString("pt-BR",{maximumFractionDigits:2}):"";
  return`<tr data-vlrow="${id}" data-rtt="${esc(mpSemAc(vlNome(x)+" "+(x.gb||"")+" "+(x.tipo||"")))}">
   <td class="${cor}" title="${x.data?mpData(x.data)+(x.hora?" às "+x.hora:""):"sem data"}"><b>${vlDia(x.data)}</b>${x.hora?`<small> ${esc(x.hora)}</small>`:""}</td>
   <td>${ed?inp("modelo",vlNome(x),165):`<b>${esc(vlNome(x))}</b>`}${x.novoTete?` <span class="vlnovo" title="Modelo que veio na lista do Tete e não existia na tabela">novo</span>`:""}</td>
   <td>${ed?inp("gb",x.gb||"",70):esc(x.gb||"")}</td>
   ${ed?`<td class="num ${x.lucro>0?"c-ok":""}"><b>${brl(x.lucro||0)}</b></td><td class="num">${inp("custo",num(x.custo),80)}</td><td class="num">${inp("margem",x.margem>0?String(Math.round(x.margem*1000)/10).replace(".",","):"",54,"%")}</td>`:""}
   <td class="num">${ed?inp("avista",num(x.avista),80):`<b>${brl(x.avista||0)}</b>`}</td><td class="num">${brl(x.parcelado||0)}</td><td class="num">${x.x12?brl(x.x12,2):"—"}</td>
   <td><span class="vlfonte ${x.fonte==="Tete"?"tete":x.fonte==="Planilha"?"plan":"man"}">${esc(x.fonte==="Planilha"?"Planilha (início)":x.fonte==="Tete"?"Lista do Tete":"Editado: "+(x.fonte||""))}</span></td>
   ${ed?`<td><button type="button" class="ghost sm vlapaga" data-vlapaga="${id}" title="Apagar este modelo">🗑</button></td>`:""}</tr>`}
function mpValores(){const V=S.vl;vlCarrega();
  if(V.erro&&!V.dados)return`<div class="card alert bad"><span class="ic">!</span><div><b>Não abriu a tabela de valores</b>${esc(V.erro)}</div></div>`;
  if(!V.dados)return`<div class="card"><div class="small muted">Carregando a tabela de valores…</div></div>`;
  const D=V.dados,L=D.itens||[],ed=vlEdita(),U=D.ultimas||{},G={semi:[],lacr:[],outros:[]};L.forEach(x=>G[vlGrupo(x)].push(x));
  const ab=G[V.aba]?V.aba:"semi",lista=G[ab].slice().sort((a,b)=>vlNome(a).localeCompare(vlNome(b),"pt-BR",{numeric:true})||String(a.gb).localeCompare(String(b.gb),"pt-BR",{numeric:true}));
  const hoje=L.filter(x=>x.data===TODAY).length,velhos=L.filter(x=>vlIdade(x.data)>3).length,ult=e=>U[e]?vlDia(U[e].dia)+" às "+U[e].hora:"ainda não",resp=(e,p)=>{const r=(D.respostas||{})[e];return r&&r.dia===TODAY&&!(U[e]&&U[e].dia===TODAY)?"✅ "+esc(r.quem)+" hoje às "+esc(r.hora)+": "+(r.tipo==="usar_antiga"?"pode usar a antiga":"sem lista nova hoje"):p};
  const bt=(k,t)=>`<button type="button" class="ghost sm vlab${ab===k?" on":""}" data-vlaba="${k}" aria-pressed="${ab===k}">${t} (${G[k].length})</button>`;
  const cols=["Atualizado","Modelo","GB"].concat(ed?["Lucro","Custo","Margem %"]:[]).concat(["À vista","Parcelado","12x","Origem"]).concat(ed?[""]:[]);
  const nv=V.novo&&ed?`<div class="card vlnovobox"><h3 style="margin-top:0">Novo modelo</h3><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
     <label class="f" style="flex:2;min-width:200px">Modelo<input id="vlnM" placeholder="iPhone 15 Pro Max" autocomplete="off"></label><label class="f" style="width:90px">GB<input id="vlnG" placeholder="256GB" autocomplete="off"></label>
     <label class="f" style="width:140px">Estado<select id="vlnE"><option value="SEMINOVO"${ab==="semi"?" selected":""}>Seminovo</option><option value="LACRADO"${ab!=="semi"?" selected":""}>Lacrado</option></select></label>
     <label class="f" style="width:150px">Tipo<select id="vlnT">${["IPHONE","IPHONE SN","IPAD","MACBOOK","APPLE WATCH","AIR PODS","ACESSORIO"].map(t=>`<option${(ab==="semi"?"IPHONE SN":ab==="lacr"?"IPHONE":"IPAD")===t?" selected":""}>${t}</option>`).join("")}</select></label>
     <label class="f" style="width:110px">Custo (R$)<input id="vlnC" inputmode="decimal" autocomplete="off"></label><label class="f" style="width:90px">Margem %<input id="vlnP" inputmode="decimal" placeholder="padrão" autocomplete="off"></label>
     <button type="button" class="sm" data-vlnsalva>Salvar</button><button type="button" class="ghost sm" data-vlnovo>Cancelar</button></div></div>`:"";
  return`<div class="row sp" style="gap:8px;flex-wrap:wrap;margin-bottom:12px"><div><div class="eyebrow">Vendas · tabela da loja</div><h2 style="margin:0">💰 Valores iPhone</h2></div></div>
  <div class="rtk mpk">${kpi("Modelos na tabela",L.length,G.semi.length+" seminovos · "+G.lacr.length+" lacrados")}${kpi("Atualizados hoje",hoje,"pela lista do Tete ou editados")}${kpi("Lista do Tete · seminovos",ult("SEMINOVO"),resp("SEMINOVO","cobrança no grupo das 10h às 18h30, até chegar"))}${kpi("Lista do Tete · lacrados",ult("LACRADO"),resp("LACRADO","atualiza a tabela sozinha"))}${kpi("Mais de 3 dias",velhos,"conferir com o Tete",velhos?"warn":"")}</div>
  <div class="row vlabas" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">${VL_ABAS.map(([k,t])=>bt(k,t)).join("")}</div>${nv}
  <div class="card"><div class="row sp" style="gap:8px;flex-wrap:wrap"><input data-vlq value="${esc(V.q)}" placeholder="Buscar modelo (ex.: 15 pro max 256)" autocomplete="off" style="flex:1;min-width:220px">${ed?`<button type="button" class="sm" data-vlnovo><i class="fa-solid fa-plus"></i> Adicionar modelo</button>`:""}<button type="button" class="ghost sm" data-vlcsv><i class="fa-solid fa-file-arrow-down"></i> Baixar planilha</button></div></div>
  <div class="card mptabcard"><table class="mptab vltab"><thead><tr>${cols.map(c=>`<th class="${/Custo|Margem|Lucro|vista|Parcelado|12x/.test(c)?"num":""}">${c}</th>`).join("")}</tr></thead><tbody>${lista.map(vlLinha).join("")||`<tr><td colspan="${cols.length}"><div class="empty">Nenhum modelo aqui.</div></td></tr>`}</tbody></table></div>
  <div class="card small mpnota">A tabela é do sistema (a planilha do Google serviu só de ponto de partida). ${ed?"Mude o <b>custo</b> ou a <b>margem</b> e o sistema refaz à vista, parcelado e 12x; mude o <b>à vista</b> direto e ele refaz o parcelado e o 12x e mostra a margem real. Salva ao sair do campo (ou Enter). ":""}Quando o Tete manda a lista no grupo, os custos dos modelos da lista mudam sozinhos com a data do dia. Data <b style="color:#15803d">verde</b> = atualizado hoje; <b style="color:#c2410c">laranja</b> = mais de 3 dias. É desta tabela que a Calculadora puxa o preço quando o iPhone não tem no estoque. Lembrete: para o cliente vai <b>um</b> valor, nunca a lista.</div>`}
function vlFiltra(){const q=mpSemAc(S.vl.q||"").trim().split(/\s+/).filter(Boolean);document.querySelectorAll(".vltab tr[data-vlrow]").forEach(tr=>{const t=tr.dataset.rtt||"";tr.hidden=q.length?!q.every(p=>t.includes(p)):false})}
async function vlSalvaCampo(el){const id=el.dataset.vlid,c=el.dataset.vlc,D=S.vl.dados;if(!D)return;const x=D.itens.find(i=>i.id===id);if(!x)return;
  let v=el.value.trim();const atual=c==="modelo"?vlNome(x):c==="gb"?x.gb||"":c==="margem"?(x.margem>0?String(Math.round(x.margem*1000)/10).replace(".",","):""):String(Number(x[c]||0).toLocaleString("pt-BR",{maximumFractionDigits:2}));
  if(v===atual)return;const mud={};
  if(c==="margem"){const p=parseFloat(v.replace(",","."));if(!(p>=0&&p<90)){toast("Margem inválida");el.value=atual;return}mud.margem=p/100}
  else if(c==="modelo"){if(!v){el.value=atual;return}mud.modelo=(x.estado==="SEMINOVO"&&/^SN\s*-/i.test(x.modelo)?"SN - ":"")+v}else mud[c]=v;
  el.classList.add("vlsalvando");
  try{const j=await vlPost({id,mud});Object.assign(x,j.item);const tr=document.querySelector(`tr[data-vlrow="${CSS.escape(id)}"]`);
    if(tr){const ativo=document.activeElement,ac=ativo&&ativo.dataset&&ativo.dataset.vlid===id?ativo.dataset.vlc:null;tr.outerHTML=vlLinha(x);if(ac){const n=document.querySelector(`tr[data-vlrow="${CSS.escape(id)}"] [data-vlc="${ac}"]`);if(n)n.focus()}vlFiltra()}
    toast("✓ "+vlNome(x)+(c==="custo"||c==="margem"||c==="avista"?" · à vista "+brl(x.avista):"")+" salvo")}
  catch(e){toast("Não salvou: "+e.message);el.value=atual;el.classList.remove("vlsalvando")}}
document.addEventListener("change",e=>{const el=e.target;if(el&&el.dataset&&el.dataset.vlc&&el.closest(".vltab"))vlSalvaCampo(el)});
document.addEventListener("keydown",e=>{const el=e.target;if(e.key==="Enter"&&el&&el.dataset&&el.dataset.vlc){e.preventDefault();el.blur()}});
document.addEventListener("input",e=>{const el=e.target;if(el&&el.hasAttribute&&el.hasAttribute("data-vlq")){S.vl.q=el.value;vlFiltra()}});
document.addEventListener("click",async e=>{const t=e.target;if(!t.closest)return;
  const a=t.closest("[data-vlaba]");if(a){S.vl.aba=a.dataset.vlaba;mpVai(false);setTimeout(vlFiltra,0);return}
  if(t.closest("[data-vlnovo]")){S.vl.novo=!S.vl.novo;mpVai(false);setTimeout(()=>{const i=document.getElementById("vlnM");if(i)i.focus()},50);return}
  if(t.closest("[data-vlnsalva]")){const g=id=>(document.getElementById(id)||{}).value||"",p=parseFloat(g("vlnP").replace(",","."));
    try{const j=await vlPost({novo:{modelo:(g("vlnE")==="SEMINOVO"&&!/^SN\s*-/i.test(g("vlnM"))?"SN - ":"")+g("vlnM"),gb:g("vlnG"),estado:g("vlnE"),tipo:g("vlnT"),custo:g("vlnC"),margem:p>0?p/100:undefined}});
      S.vl.dados.itens.push(j.item);S.vl.novo=false;S.vl.aba=vlGrupo(j.item);mpVai(false);toast("✓ "+vlNome(j.item)+" entrou na tabela · à vista "+brl(j.item.avista))}catch(x){toast("Não salvou: "+x.message)}return}
  const d=t.closest("[data-vlapaga]");if(d){const id=d.dataset.vlapaga,D=S.vl.dados,i=D.itens.findIndex(x=>x.id===id);if(i<0)return;const it=D.itens[i];
    try{await vlPost({apaga:id});D.itens.splice(i,1);mpVai(false);setTimeout(vlFiltra,0);
      rcBarraDesfaz("🗑 "+vlNome(it)+" saiu da tabela",async()=>{try{await vlPost({volta:it});D.itens.push(it);mpVai(false);setTimeout(vlFiltra,0)}catch(x){toast("Não voltou: "+x.message)}})}catch(x){toast("Não apagou: "+x.message)}return}
  if(t.closest("[data-vlcsv]")){const D=S.vl.dados;if(!D)return;const ed=vlEdita(),cab=["Data","Modelo","Tipo","GB","Estado"].concat(ed?["Lucro","Custo","Margem"]:[]).concat(["A vista","Parcelado","12x","Origem"]);
    const n=v=>String(Math.round((+v||0)*100)/100).replace(".",","),q=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
    const lin=D.itens.slice().sort((a,b)=>vlGrupo(a).localeCompare(vlGrupo(b))||vlNome(a).localeCompare(vlNome(b),"pt-BR",{numeric:true})).map(x=>[x.data?mpData(x.data):"",x.modelo,x.tipo,x.gb,x.estado].concat(ed?[n(x.lucro),n(x.custo),vlPct(x.margem)]:[]).concat([n(x.avista),n(x.parcelado),n(x.x12),x.fonte]).map(q).join(";"));
    const b=new Blob(["\ufeff"+[cab.map(q).join(";")].concat(lin).join("\n")],{type:"text/csv;charset=utf-8"}),u=URL.createObjectURL(b),l=document.createElement("a");l.href=u;l.download="valores-iphone-"+TODAY+".csv";document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);return}});
(()=>{const st=document.createElement("style");st.textContent=`.vltab td{vertical-align:middle}.vltab .vlin{padding:5px 7px!important;border-radius:8px!important;font-size:.85rem!important;min-height:0!important;text-align:right}
.vltab .vlin[data-vlc=modelo],.vltab .vlin[data-vlc=gb]{text-align:left}.vltab .vlin.vlsalvando{opacity:.5}
.vltab td.vlhoje b{color:#15803d}.vltab td.vlvelho b{color:#c2410c}.vltab small{color:#64748b}
.vlfonte{font-size:.7rem;padding:2px 8px;border-radius:10px;white-space:nowrap}.vlfonte.tete{background:#dcfce7;color:#166534}.vlfonte.plan{background:#f1f5f9;color:#475569}.vlfonte.man{background:#dbeafe;color:#1e3a8a}
.vlnovo{font-size:.66rem;background:#fef3c7;color:#92400e;padding:1px 6px;border-radius:8px}.vltab .vlapaga{padding:3px 8px!important;min-height:0!important}
html #main button.vlab.on{background:#123cc0!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border-color:#123cc0!important}
.vltab th,.vltab td{padding-left:5px!important;padding-right:5px!important}`;document.head.appendChild(st)})();

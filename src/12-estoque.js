/* ============ ESTOQUE ============ */
// AMET: as proteções (películas e capas) que trazem "GARANTIA" ou "SEM GARANTIA" no nome
const ehAmet=x=>/GARANTIA/i.test(x.descricao||x.nome||"");
const AMET="AMET · proteções com e sem garantia";
function accDaLinha(acc,k){return k===AMET?acc.filter(ehAmet):acc.filter(x=>linhaAcc(x)===k)}
// trava a página de trás enquanto há janela aberta; ao fechar volta ao mesmo ponto
(function(){let y=0,on=false;const ver=()=>{const a=!!document.querySelector(".vdmodal,.vdlado,.scanvivo");if(a===on)return;on=a;const s=document.body.style;document.documentElement.classList.toggle("travado",a);
  if(a){y=window.scrollY;s.position="fixed";s.top=-y+"px";s.left="0";s.right="0";s.width="100%"}else{s.position=s.top=s.left=s.right=s.width="";window.scrollTo(0,y)}};
  new MutationObserver(ver).observe(document.documentElement,{childList:true,subtree:true});
  {const sh=document.getElementById("sheet");if(sh)sh.addEventListener("touchmove",e=>e.preventDefault(),{passive:false})}})();
(function(){const SEL=".kpi .v,.opg b,.opv,.vntot b,.mono[style*='2.2rem']";let fila=0;
  const cabe=()=>{fila=0;document.querySelectorAll(SEL).forEach(e=>{if(e.dataset.fs===undefined)e.dataset.fs=e.style.fontSize;e.style.removeProperty("font-size");if(e.dataset.fs)e.style.fontSize=e.dataset.fs;const p=e.closest(".kpi,.opg>div,.vntot>div,.metaind,.op,.card")||e.parentElement,c=getComputedStyle(p),lim=p.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight);if(lim<=0)return;const r=document.createRange();r.selectNodeContents(e);const w=r.getBoundingClientRect().width;if(w>lim)e.style.setProperty("font-size",Math.max(11,parseFloat(getComputedStyle(e).fontSize)*lim/w*.97)+"px","important")})};
  const pede=()=>{if(!fila)fila=requestAnimationFrame(cabe)};
  document.addEventListener("DOMContentLoaded",pede);window.addEventListener("resize",pede);window.addEventListener("load",pede);
  const liga=()=>{const m=document.getElementById("main");if(!m)return setTimeout(liga,200);new MutationObserver(L=>{if(!L.some(r=>r.target===m||(r.target.nodeType===3?r.target.parentElement:r.target)?.closest(SEL)||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(SEL)||n.querySelector(SEL)))))return;if(fila)cancelAnimationFrame(fila);cabe()}).observe(m,{childList:true,subtree:true,characterData:true});cabe()};liga();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(pede)})();
S.accPend={};S.accQ="";
const accTodos=()=>(S.estoque||[]).filter(x=>!x.excluido&&x.tipoProdutoDescricao!=="IPHONE"&&!x.imei&&!/ASSIST/i.test(x.tipoProdutoDescricao||""));
function accPassos(x){const d=S.accPend[x.id]||0,q=(+x.quantidade||0)+d;return`<span class="accpassos" data-accbox="${x.id}"><button type="button" class="ghost sm" data-accq="${x.id}|-1" aria-label="Tirar um">−</button><b class="mono ${q<=1?"c-bad":q<=3?"c-warn":""}">${q}</b><button type="button" class="ghost sm" data-accq="${x.id}|1" aria-label="Somar um">+</button>${d?`<button type="button" class="pri sm" data-accsalva="${x.id}">Salvar</button>`:""}</span>`}
function accResHTML(){const P=normNome(S.accQ).split(" ").filter(Boolean);if(!P.length)return"";const R=accTodos().filter(x=>P.every(p=>normNome((x.descricao||"").replace(/^\d+ - /,"")+" "+(x.aparelhoDescricao||"")+" "+(x.tipoProdutoDescricao||"")).includes(p))).slice(0,25);
  return accProdHTML(R).replace('<div class="small muted">Nenhum produto.</div>',`<div class="small muted" style="margin:8px 0">Não achei esse produto no estoque.</div><button type="button" class="sm" data-prodnovo="${esc(S.accQ)}">+ Criar "${esc(S.accQ)}"</button>`)}
function accDetFiltra(m){const box=m.querySelector("#accDetLista");if(!box)return;const P=normNome(S.accDetQ||"").split(" ").filter(Boolean);let n=0;box.querySelectorAll(".accprod").forEach(e=>{const ok=P.every(p=>(e.dataset.acbusca||"").includes(p));e.hidden=!ok;if(ok)n++});box.querySelectorAll(".card").forEach(c=>{c.hidden=P.length>0&&!c.querySelector(".accprod:not([hidden])")});const i=m.querySelector("#accDetInfo");if(i){i.hidden=!P.length;i.textContent=n?n+(n===1?" produto encontrado":" produtos encontrados"):"Nenhum produto com esse nome nesta lista."}}
function accLigaBusca(m){const dq=m.querySelector("#accDetBusca");if(dq){dq.oninput=()=>{S.accDetQ=dq.value;accDetFiltra(m)};accDetFiltra(m)}const q=m.querySelector("#accBusca");if(!q)return;const res=m.querySelector("#accRes"),liga=()=>res.querySelectorAll("[data-estedit]").forEach(b=>b.onclick=e=>{e.stopPropagation();estEditar(b.dataset.estedit)});liga();q.oninput=()=>{S.accQ=q.value;res.innerHTML=accResHTML();liga()}}
// Apagar acessório: zera a quantidade no Mercado Fone (ele some do estoque; o histórico de vendas fica). Aparelho com IMEI não entra.
const accSemImei=()=>(S.estoque||[]).filter(x=>!x.excluido&&x.tipoProdutoDescricao!=="IPHONE"&&x.disponibilidade==="Disponível para venda"&&!/ASSIST/i.test(x.tipoProdutoDescricao||""));
async function accPost(c){const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(c)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);return j}
function accDesfazBarra(n,antes){const v=document.querySelector(".accdesf");if(v)v.remove();const b=document.createElement("div");b.className="accdesf";b.innerHTML=`<span>${n===1?"Produto apagado":n+" produtos apagados"}</span><button type="button" class="sm">Desfazer</button>`;document.body.appendChild(b);const t=setTimeout(()=>b.remove(),20000);
  b.querySelector("button").onclick=async ev=>{const bt=ev.currentTarget;bt.disabled=true;bt.textContent="…";try{const j=await accPost({op:"estRestaurar",produtos:antes});clearTimeout(t);b.remove();(j.produtos||[]).forEach(p=>{if(!S.estoque.some(x=>x.id===p.id))S.estoque.unshift(p)});try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}tique();toast(j.feitos===antes.length?"Voltou para o estoque":"Voltaram "+j.feitos+" de "+antes.length);render(true)}catch(er){bt.disabled=false;bt.textContent="Desfazer";alert("Não desfez:\n\n"+er.message)}}}
async function accApaga(L,titulo,bt){if(!L.length)return alert("Não há o que apagar aqui. Aparelhos com IMEI saem pela edição do produto.");  const h=bt.innerHTML;bt.disabled=true;bt.textContent="…";try{const j=await accPost({op:"estExcluir",ids:L.map(x=>x.id)}),ok=new Set(j.feitos||[]);S.estoque=S.estoque.filter(x=>!ok.has(x.id));ok.forEach(id=>delete S.accPend[id]);try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}tique();render(true);if(ok.size)accDesfazBarra(ok.size,j.antes||[]);if((j.erros||[]).length)alert("Não apagou "+j.erros.length+" produto(s):\n\n"+j.erros.slice(0,5).map(x=>x.motivo).join("\n"))}catch(er){bt.disabled=false;bt.innerHTML=h;alert("Não apagou:\n\n"+er.message)}}
document.addEventListener("click",e=>{const bp=e.target.closest&&e.target.closest("[data-lixoprod]"),bl=e.target.closest&&e.target.closest("[data-lixolinha]");if(!bp&&!bl)return;e.preventDefault();e.stopPropagation();
  if(bp){const x=(S.estoque||[]).find(z=>z.id==bp.dataset.lixoprod);if(x)accApaga(!x.imei?[x]:[],(x.descricao||x.nome||"").replace(/^\d+ - /,""),bp)}
  else{const k=bl.dataset.lixolinha;accApaga(accDaLinha(accSemImei(),k).filter(x=>!x.imei),"Categoria: "+k,bl)}},true);
document.addEventListener("click",async e=>{const pn=e.target.closest("[data-prodnovo]");if(pn){MP_SITE?mpCadProduto({kind:"acessorio",nome:pn.dataset.prodnovo||""}):prodNovoAbre({nome:pn.dataset.prodnovo||""});return}
  const b=e.target.closest("[data-accq]");if(b){const[id,d]=b.dataset.accq.split("|"),x=(S.estoque||[]).find(z=>z.id==id);if(!x)return;const nv=(S.accPend[id]||0)+ +d;if((+x.quantidade||0)+nv<0)return;if(nv)S.accPend[id]=nv;else delete S.accPend[id];tique();document.querySelectorAll('[data-accbox="'+id+'"]').forEach(c=>c.outerHTML=accPassos(x));return}
  const sv=e.target.closest("[data-accsalva]");if(!sv)return;const id=sv.dataset.accsalva,x=(S.estoque||[]).find(z=>z.id==id),d=S.accPend[id];if(!x||!d)return;sv.disabled=true;sv.textContent="…";
  try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estoqueEditar",id:x.id,mud:{somar:d}})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
    x.quantidade=j.depois.quantidade;delete S.accPend[id];try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}tique();toast("Agora tem "+x.quantidade+" no estoque");document.querySelectorAll('[data-accbox="'+id+'"]').forEach(c=>c.outerHTML=accPassos(x))}
  catch(er){sv.disabled=false;sv.textContent="Salvar";alert("Não salvou:\n\n"+er.message)}});
// criar produto que não é aparelho: nome, tipo, quantidade e preços. Se o nome já existir no Mercado Fone, só soma a quantidade.
async function prodNovoAbre({nome="",aoCriar}={}){const o=document.createElement("div");o.className="vdmodal cadpag";
  o.innerHTML=`<div class="vdmbox"><div class="row sp" style="margin-bottom:8px"><b>+ Criar produto</b><button type="button" class="ghost sm" data-fecha>Cancelar</button></div>
   <div class="small muted" style="margin-bottom:8px">Capa, película, cabo, carregador e outros. Aparelho com IMEI entra em 📷 Cadastrar.</div>
   <label class="f">Nome do produto<input data-p="nome" autocapitalize="characters" autocomplete="off" value="${esc(nome)}" placeholder="🔎 digite: capa 17, película, cabo…"></label><div data-p="sug" class="prodsug"></div>
   <label class="f">Tipo<select data-p="tipo"><option value="">carregando…</option></select></label>
   <label class="f">Quantidade<input data-p="qtd" inputmode="numeric" placeholder="ex.: 10"></label>
   <div class="row" style="gap:8px"><label class="f" style="flex:1;min-width:0">Custo<input data-p="custo" inputmode="decimal" placeholder="R$"></label><label class="f" style="flex:1;min-width:0">Venda 1<input data-p="v1" inputmode="decimal"></label><label class="f" style="flex:1;min-width:0">Venda 2<input data-p="v2" inputmode="decimal"></label></div>
   ${cadMaisHTML(false)}
   <button type="button" class="pri" data-salva style="width:100%;margin-top:10px">Salvar</button></div>`;
  document.body.appendChild(o);const P=k=>o.querySelector('[data-p="'+k+'"]'),n=s=>+String(s||"").replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",",".")||0;
  o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]"))o.remove()};
  // BUSCA NO NOME: vai mostrando os produtos que já existem; tocar em um preenche tudo e o salvar só soma a quantidade
  let escolhido=null;const sugPinta=()=>{const box=P("sug"),Q=normNome(P("nome").value).split(" ").filter(Boolean);if(escolhido&&normNome(P("nome").value)!==normNome(escolhido)){escolhido=null}
    if(escolhido){box.innerHTML='<div class="small" style="margin:-2px 0 8px;color:#1b7a3a">✓ Esse produto já está cadastrado: ao salvar, a quantidade <b>entra no estoque dele</b> (não cria outro).</div>';return}
    if(!Q.length){box.innerHTML="";return}if(!S.estoque){box.innerHTML='<div class="small muted" style="margin:-2px 0 8px">Carregando o estoque…</div>';if(typeof mpGaranteEstoque==="function"&&S.mcp)mpGaranteEstoque().then(sugPinta).catch(()=>{});return}
    const R=accTodos().filter(x=>Q.every(q=>normNome((x.descricao||"").replace(/^\d+ - /,"")+" "+(x.aparelhoDescricao||"")+" "+(x.tipoProdutoDescricao||"")).includes(q))).sort((a,b)=>(+b.quantidade||0)-(+a.quantidade||0)).slice(0,8);
    const tem=new Set(accTodos().map(x=>normNome((x.descricao||"").replace(/^\d+ - /,""))));
    const Z=(o._cat||[]).filter(m=>!tem.has(normNome(m.nome))&&Q.every(q=>normNome(m.nome+" "+(m.tipo||"")).includes(q))).slice(0,8);
    const zHTML=Z.length?'<div class="small muted" style="margin:6px 0 4px">Sem estoque (já cadastrados) — toque para usar:</div>'+Z.map(m=>`<button type="button" class="prodsugit zero" data-sugz="${esc(m.nome)}" data-sugt="${esc(m.tipo||"")}"><b>${esc(m.nome)}</b><span>0 no estoque${m.tipo?" · "+esc(m.tipo):""}</span></button>`).join(""):"";
    const rHTML=R.length?'<div class="small muted" style="margin:-2px 0 4px">No estoque — toque para usar:</div>'+R.map(x=>`<button type="button" class="prodsugit" data-sug="${x.id}"><b>${esc((x.descricao||"").replace(/^\d+ - /,""))}</b><span>${+x.quantidade||0} no estoque · custo ${brl(+x.valorCusto||0)} · venda ${brl(+x.valorVenda||0)}</span></button>`).join(""):"";
    const ap=/^(IPHONE|IPAD|APPLE WATCH|MACBOOK|MAC MINI|IMAC)/.test(normNome(P("nome").value))?'<div class="prodsugap"><div>📱 <b>Aparelho</b> (iPhone, iPad…): escolha memória, cor e estado na próxima tela.</div><div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="pri sm" data-sugcad="enc">📦 Encomenda (sem IMEI)</button><button type="button" class="sm" data-sugcad>📷 Com IMEI</button></div></div>':"";
    box.innerHTML=ap+rHTML+zHTML||'<div class="small muted" style="margin:-2px 0 8px">Nenhum produto com esse nome: vai ser criado um novo.</div>'};
  P("nome").addEventListener("input",sugPinta);
  P("sug").addEventListener("click",e=>{const sc=e.target.closest("[data-sugcad]");if(sc){const nm=P("nome").value;o.remove();estCadastroAbre({encomenda:sc.dataset.sugcad==="enc"});let n=0;const tenta=()=>{const q=document.querySelector(".vdmodal [data-modbusca]");if(q){q.value=nm;q.dispatchEvent(new Event("input",{bubbles:true}));const s=q.closest(".vdmodal").querySelector("select");if(s&&s.options.length>2)return}if(++n<15)setTimeout(tenta,400)};setTimeout(tenta,300);return}
    const z=e.target.closest("[data-sugz]");if(z){escolhido=z.dataset.sugz;P("nome").value=escolhido;const t=z.dataset.sugt,s=P("tipo");if([...s.options].some(o=>o.value===t))s.value=t;else o._tipo=t;sugPinta();P("qtd").focus();return}
    const b=e.target.closest("[data-sug]");if(!b)return;const x=(S.estoque||[]).find(z=>String(z.id)===b.dataset.sug);if(!x)return;
    escolhido=(x.descricao||"").replace(/^\d+ - /,"").trim();P("nome").value=escolhido;const f=v=>v?String(+v).replace(".",","):"";
    if(!P("custo").value)P("custo").value=f(x.valorCusto);if(!P("v1").value)P("v1").value=f(x.valorVenda);if(!P("v2").value)P("v2").value=f(x.valorVenda2);
    const t=x.tipoProdutoDescricao||"",pt=()=>{const s=P("tipo");if([...s.options].some(o=>o.value===t||o.text===t)){s.value=t;return true}};if(!pt())o._tipo=t;
    sugPinta();P("qtd").focus()});
  sugPinta();
  try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estCatalogo"})}),j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
    o._cat=(j.modelos||[]).filter(m=>!m.aparelho&&m.nome);const tipos=[...new Set((j.modelos||[]).filter(m=>!m.aparelho&&m.tipoId).map(m=>m.tipo))].sort((a,b)=>a.localeCompare(b,"pt"));P("tipo").innerHTML='<option value="">— escolha —</option>'+tipos.map(t=>`<option>${esc(t)}</option>`).join("");if(o._tipo&&tipos.includes(o._tipo))P("tipo").value=o._tipo;sugPinta()}
  catch(e){P("tipo").innerHTML='<option value="">não carregou</option>';alert("Não consegui abrir a lista de tipos:\n\n"+e.message)}
  o.querySelector("[data-salva]").onclick=async ev=>{const bt=ev.currentTarget,d={op:"estProdutoNovo",nome:P("nome").value.trim(),tipo:P("tipo").value,qtd:Math.round(n(P("qtd").value)),custo:n(P("custo").value),v1:n(P("v1").value),v2:n(P("v2").value),...cadMaisLe(o)};
    if(d.nome.length<3)return alert("Coloque o nome do produto.");if(!d.tipo)return alert("Escolha o tipo.");if(d.qtd<1)return alert("Coloque a quantidade.");if(!d.custo||!d.v1)return alert("Coloque o custo e a venda 1.");
    bt.disabled=true;bt.textContent="Salvando…";
    try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      if(S.estoque&&j.produto){const i=S.estoque.findIndex(x=>x.id===j.produto.id);if(i>=0)S.estoque[i]=j.produto;else S.estoque.unshift(j.produto)}try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}
      o.remove();tique();toast(j.somou?"Esse produto já existia: agora tem "+j.quantidade+" no estoque":"Produto criado no Mercado Fone");if(aoCriar&&j.produto)aoCriar(j.produto);else render(true)}
    catch(e){bt.disabled=false;bt.textContent="Salvar";alert("Não salvou:\n\n"+e.message)}}}
function accProdHTML(L){return L.slice().sort((a,b)=>(+b.quantidade||0)-(+a.quantidade||0)).map(x=>{const q=+x.quantidade||0,c=+x.valorCusto||0,v=+x.valorVenda||0,d=daysBetween(x.dataEntrada||TODAY,TODAY);
  return`<div class="item accprod" data-acbusca="${esc(normNome((x.descricao||x.nome||"").replace(/^\d+ - /,"")+" "+(x.corDescricao||"")))}"><div class="row sp"><b>${esc((x.descricao||x.nome||"").replace(/^\d+ - /,""))}</b>${accPassos(x)}</div>
   <div class="row sp"><span class="small muted">custo ${brl(c)} · venda ${brl(v)} · margem ${v?Math.round((v-c)/v*100)+"%":"—"} · parado há ${d} dia${d===1?"":"s"}</span><span class="accacoes"><button type="button" class="ghost sm" data-estedit="${x.id}">✎</button>${x.imei?"":`<button type="button" class="ghost sm acclixo" data-lixoprod="${x.id}" aria-label="Apagar este produto"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>`}</span></div></div>`}).join("")||'<div class="small muted">Nenhum produto.</div>'}
function accDetalhe(acc){const k=S.accLinha,L=accDaLinha(acc,k),q=L.reduce((s,x)=>s+(+x.quantidade||0),0),c=L.reduce((s,x)=>s+(+x.valorCusto||0)*(+x.quantidade||0),0),v=L.reduce((s,x)=>s+(+x.valorVenda||0)*(+x.quantidade||0),0);
  const corpo=k===AMET?[["Com garantia (6 meses de tela)",L.filter(x=>!/SEM GARANTIA/i.test(x.descricao||""))],["Sem garantia",L.filter(x=>/SEM GARANTIA/i.test(x.descricao||""))]].map(([n,P])=>`<div class="card"><div class="row sp"><h3>${n}</h3><span class="small muted">${P.length} produtos · ${P.reduce((s,x)=>s+(+x.quantidade||0),0)} un.</span></div>${accProdHTML(P)}</div>`).join(""):`<div class="card">${accProdHTML(L)}</div>`;
  return`<div class="row"><button class="ghost sm" data-act="accFecha">‹ Acessórios</button></div><div class="vh"><div><div class="eyebrow">Estoque · acessórios</div><h2>${esc(k)}</h2></div></div>
   <div class="grid g4 kpi2">${kpi("Produtos",L.length,"modelos diferentes")}${kpi("Unidades",num(q))}${kpi("Custo parado",brl(c))}${kpi("Valor de venda",brl(v),v?"margem "+Math.round((v-c)/v*100)+"%":"")}</div><div class="card accdetbusca"><input id="accDetBusca" type="search" autocomplete="off" placeholder="🔎 Buscar o modelo: 16 pro max, 13…" value="${esc(S.accDetQ||"")}"><div class="small muted" id="accDetInfo" hidden></div></div><div id="accDetLista">${corpo}</div>`}
// linha Apple lacrada: iPhone/iPad novos, Apple Watch e acessórios Apple (Magic Mouse, Pencil, AirTag…)
const ehLacrado=x=>x.disponibilidade==="Disponível para venda"&&((/IPHONE|IPAD/i.test(x.tipoProdutoDescricao||"")&&x.estadoProdutoDescricao==="NOVO")||/APPLE WATCH/i.test(x.tipoProdutoDescricao||"")||/MAGIC (MOUSE|KEYBOARD|TRACKPAD)|APPLE PENCIL|AIRTAG|MACBOOK/i.test(x.descricao||""));
const nomeProd=x=>(x.aparelhoDescricao||String(x.descricao||"").replace(/^\d+ - /,"").replace(/\s*-\s*SN:.*$/i,"")).trim();
async function estEditar(id,x0){const x=x0||(S.estoque||[]).find(z=>z.id==id);if(!x)return;const o=document.createElement("div");o.className="vdmodal estpag";
  const brn=v=>v==null||v===""?"":String(v).replace(".",","),n=s=>{const t=String(s==null?"":s).trim();if(!t)return null;return +t.replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",",".")},tem=v=>v==null?"":String(v);
  const apar=!!x.imei||!!x.imei2||!!x.gbId||/IPHONE|IPAD|CELULAR|APPLE WATCH|MACBOOK/i.test(x.tipoProdutoDescricao||"");
  const cl=(rot,k,val,attr="",cls="")=>`<label class="f ${cls}">${rot}<input data-e="${k}" value="${esc(tem(val))}" ${attr}></label>`,so=(rot,val,cls="")=>`<label class="f ${cls}">${rot}<input value="${esc(tem(val)||"—")}" readonly></label>`;
  const bloco=(tit,corpo)=>`<details class="estbl" open><summary>${tit}</summary><div class="estlin estlin3">${corpo}</div></details>`;
  o.innerHTML=`<div class="vdmbox"><div class="esttopo"><button type="button" class="ghost sm" data-fecha>‹ Voltar</button><b>${esc(nomeProd(x))} ${esc(x.gbDescricao||"")}</b><span class="small muted" style="margin-left:auto">Código ${esc(tem(x.id))}</span></div>
   <div class="estcorpo"><div class="estgrade"><div class="estesq">
    ${bloco("Identificação",(apar?cl("IMEI","imei",x.imei,'inputmode="numeric" maxlength="15"')+cl("IMEI 2","imei2",x.imei2,'inputmode="numeric" maxlength="15"'):"")
      +(apar?so("Modelo do aparelho",x.aparelhoDescricao)+so("Tipo de produto",x.tipoProdutoDescricao):`<label class="f">Modelo (o nome define a categoria)<input data-e="modeloNome" list="estModelos" autocapitalize="characters" autocomplete="off" value="${esc(tem(x.aparelhoDescricao))}"><datalist id="estModelos"></datalist></label><label class="f">Tipo de produto<select data-e="tipo"><option>${esc(x.tipoProdutoDescricao||"")}</option></select></label>`)
      +cl("Código de barras","codEan",x.codEan,'inputmode="numeric"')+cl("SKU","sku",x.sku)+(apar?cl("Serial number","serialNumber",x.serialNumber,'autocapitalize="characters"'):""))}
    ${apar?bloco("Dados do aparelho",`<label class="f">Armazenamento<select data-e="gbId"><option value="${x.gbId||""}">${esc(x.gbDescricao||"—")}</option></select></label>`+cl("Memória RAM (GB)","ram",x.ram,'inputmode="numeric"')
      +`<label class="f">Estado do aparelho<select data-e="estadoProdutoId"><option value="24286"${x.estadoProdutoId==24286?" selected":""}>NOVO</option><option value="24287"${x.estadoProdutoId==24287?" selected":""}>SEMINOVO</option></select></label>`+cl("Saúde da bateria %","saudeBateria",x.saudeBateria,'inputmode="numeric"')):""}
    ${bloco("Classificação",[["Categoria",x.categoriaDescricao],["Subcategoria",x.subCategoriaDescricao],["Marca",x.marcaDescricao]].filter(([r,v])=>v).map(([r,v])=>so(r,v)).join("")+(apar?`<label class="f">Cor<select data-e="corId"><option value="${x.corId||""}">${esc(x.corDescricao||"—")}</option></select></label>`:""))}
    ${bloco("Estoque",`<label class="f">Disponibilidade<select data-e="situacao"><option value="1"${x.produtoDisponibilidadeId==1?" selected":""}>Disponível para venda</option><option value="2"${x.produtoDisponibilidadeId==2?" selected":""}>Laboratório</option></select></label>`+cl("Quantidade","quantidade",+x.quantidade||0,'inputmode="numeric"')+cl("Quantidade mínima","quantidadeMinima",x.quantidadeMinima,'inputmode="numeric"'))}
    ${bloco("Outras informações",cl("Data de entrada","dataEntrada",String(x.dataEntrada||"").slice(0,10),'type="date"')+so("Fornecedor",x.fornecedorNome)+so("Última venda",x.dataUltimaVenda?fdate(String(x.dataUltimaVenda).slice(0,10)):"")+`<label class="f inteiro">Observação<textarea data-e="obs" rows="3">${esc(x.obs||"")}</textarea></label>`)}
    <div data-manutbl></div>
    <div class="small muted" style="margin:6px 2px">Categoria, marca, garantia, tags, despesas, anexos e checklist só mudam no Mercado Fone.</div>
   </div><div class="estdir"><div class="estpm"><b>Preço e margem</b>
     <div class="estlin">${cl("Valor de custo","valorCusto",brn(x.valorCusto),'inputmode="decimal"')}${cl("Valor de venda","valorVenda",brn(x.valorVenda),'inputmode="decimal"')}</div>
     <label class="f">Mark-up (%)<input data-mk inputmode="decimal" value=""></label><div class="small muted" style="margin:2px 0 8px">Ao mudar o mark-up, o valor de venda é recalculado.</div>
     <div class="estcalc" data-calc></div><div class="estbar"><i data-bar></i></div><div class="row sp small muted" style="margin:2px 0 10px"><span>Custo</span><span>Lucro</span></div>
     <div data-manut></div>
     <div class="small muted" style="margin-bottom:4px">Outros preços</div><div class="estlin">${cl("Venda 2","valorVenda2",brn(x.valorVenda2),'inputmode="decimal"')}${cl("Venda 3","valorVenda3",brn(x.valorVenda3),'inputmode="decimal"')}</div>
   </div></div></div>
   </div><div class="estpe"><button type="button" class="pri" data-salva style="width:100%">Salvar</button></div></div>`;
  document.body.appendChild(o);const $e=k=>o.querySelector('[data-e="'+k+'"]');
  // manutenção feita neste aparelho (OS ligadas a ele): lista e soma no custo real
  fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"produtoficha",id:x.id})}).then(r=>r.json()).then(j=>{const L=j.os_vinculadas||(j.dados&&j.dados.os_vinculadas)||[];if(!L.length||!o.isConnected)return;
    const obs0=prSemAcE(x.obs||""),ja=z=>new RegExp("\\bos\\s*#?\\s*"+String(z.codigo)+"\\b").test(obs0)||(/custo total/.test(obs0)&&!!z.servicos&&obs0.includes(prSemAcE(z.servicos)));L.forEach(z=>z.ja=ja(z));o._manut=L.filter(z=>!z.ja).reduce((a,z)=>a+(+z.custo||0),0);
    o.querySelector("[data-manutbl]").innerHTML=`<details class="estbl" open><summary>🔧 Manutenção feita (${L.length} OS)</summary><div class="tw"><table><thead><tr><th>OS</th><th>Data</th><th>Serviço</th><th class="n">Peça</th><th class="n">Serviço (técnico)</th><th class="n">Total</th></tr></thead><tbody>${L.map(z=>`<tr><td><b>${esc(z.codigo)}</b>${z.situacao?`<div class="small muted">${esc(z.situacao)}</div>`:""}</td><td>${z.dia?esc(z.dia.split("-").reverse().join("/")):""}</td><td>${esc(z.servicos||"—")}${z.pecas_nomes?`<div class="small muted">${esc(z.pecas_nomes)}</div>`:""}</td><td class="n">${brl(z.custo_pecas)}</td><td class="n">${brl(z.custo_servico)}</td><td class="n"><b>${brl(z.custo)}</b>${z.ja?`<div class="small c-good">já no custo</div>`:""}</td></tr>`).join("")}</tbody></table></div></details>`;
    o._manutL=L;try{calc()}catch(_){}}).catch(()=>{});
  o.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-manutsoma]");if(!b||!o._manut)return;e.preventDefault();
    const c0=n($e("valorCusto").value)||0,tot=Math.round((c0+o._manut)*100)/100,serv=(o._manutL||[]).filter(z=>!z.ja).map(z=>(z.servicos||"manutenção").toLowerCase()+" (OS "+z.codigo+") "+brl(z.custo)).join(" + ");
    $e("valorCusto").value=String(tot).replace(".",",");const ob=$e("obs");if(ob)ob.value=(ob.value?ob.value.trim()+"\n":"")+"Custo original "+brl(c0)+" + "+serv+" = custo total "+brl(tot);
    (o._manutL||[]).forEach(z=>z.ja=true);o._manut=0;o._manutSomou=1;calc();toast("✓ Manutenção somada no custo: "+brl(tot)+". Toque em Salvar")});
  function prSemAcE(t){return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
  // gesto de voltar do iPhone fecha só esta tela
  history.pushState({gsEstEd:1},"",location.href);let fechada=false;const aoVoltar=()=>{if(fechada)return;fechada=true;window.removeEventListener("popstate",aoVoltar);o.remove()};window.addEventListener("popstate",aoVoltar);
  const fecha=()=>{if(fechada)return;const volta=(history.state||{}).gsEstEd;aoVoltar();if(volta)history.back()};
  o.querySelector("[data-fecha]").onclick=fecha;
  const calc=()=>{const c=n($e("valorCusto").value)||0,v=n($e("valorVenda").value)||0,mk=o.querySelector("[data-mk]"),br=o.querySelector("[data-bar]");if(mk&&document.activeElement!==mk)mk.value=c?String(Math.round((v/c-1)*1000)/10).replace(".",","):"";if(br)br.style.width=(v>0?Math.max(0,Math.min(100,Math.round((v-c)/v*100))):0)+"%";{const mt=o.querySelector("[data-manut]");if(mt)mt.innerHTML=!o._manut&&(o._manutL||[]).length?`<div class="estmanut"><div class="small c-good">✓ A manutenção deste aparelho já está somada no custo.</div></div>`:o._manut?`<div class="estmanut"><div><span>Custo do aparelho</span><b>${brl(c)}</b></div><div><span>+ Manutenção (peça + serviço)</span><b>${brl(o._manut)}</b></div><div><span>Custo real</span><b>${brl(c+o._manut)}</b></div><div><span>Lucro real</span><b class="${v-c-o._manut>=0?"c-good":"c-bad"}">${brl(v-c-o._manut)}</b></div>${o._manutSomou?`<div class="small c-good">✓ Somado no custo. Toque em Salvar para gravar.</div>`:`<button type="button" class="ghost sm" data-manutsoma style="width:100%;margin-top:6px">➕ Somar manutenção no custo</button>`}</div>`:""}o.querySelector("[data-calc]").innerHTML=`<div><span>Lucro</span><b class="${v-c>=0?"c-good":"c-bad"}">${brl(v-c)}</b></div><div><span>Mark-up</span><b>${c?Math.round((v/c-1)*100)+"%":"—"}</b></div><div><span>Margem</span><b>${v?Math.round((v-c)/v*100)+"%":"—"}</b></div>`};{const mk=o.querySelector("[data-mk]");if(mk)mk.oninput=()=>{const c=n($e("valorCusto").value)||0,p=n(mk.value);if(c&&p!=null&&isFinite(p)){$e("valorVenda").value=String(Math.round(c*(1+p/100)*100)/100).replace(".",",");calc()}}}calc();$e("valorCusto").oninput=$e("valorVenda").oninput=calc;
  let cat=null;{try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estCatalogo"})}),j=await r.json();if(r.ok&&!fechada&&!apar){cat=j;const A=(j.modelos||[]).filter(m=>!m.aparelho),T=[...new Set(A.filter(m=>m.tipoId).map(m=>m.tipo).concat(String(x.tipoProdutoDescricao||"")))].filter(Boolean).sort((a,b)=>a.localeCompare(b,"pt"));$e("tipo").innerHTML=T.map(t=>`<option${t===x.tipoProdutoDescricao?" selected":""}>${esc(t)}</option>`).join("");o.querySelector("#estModelos").innerHTML=A.map(m=>`<option value="${esc(m.nome)}"></option>`).join("")}if(r.ok&&!fechada&&apar){cat=j;const sel=(k,L,at)=>{$e(k).innerHTML='<option value="">—</option>'+L.map(i=>`<option value="${i.id}"${i.id==at?" selected":""}>${esc(i.nome)}</option>`).join("")};sel("gbId",j.gbs||[],x.gbId);sel("corId",(j.cores||[]).concat(x.corId&&!(j.cores||[]).some(c=>+c.id===+x.corId)?[{id:+x.corId,nome:x.corDescricao||"Cor "+x.corId}]:[]),x.corId)}}catch(_){}}
  const ROT={aparelhoId:"Modelo",tipoProdutoId:"Tipo",quantidade:"Quantidade",quantidadeMinima:"Quantidade mínima",valorCusto:"Custo",valorVenda:"Venda à vista",valorVenda2:"Venda 2",valorVenda3:"Venda 3",situacao:"Disponibilidade",sku:"SKU",codEan:"Código de barras",imei:"IMEI",imei2:"IMEI 2",serialNumber:"Serial",gbId:"Memória",corId:"Cor",estadoProdutoId:"Estado",saudeBateria:"Saúde da bateria",ram:"Memória RAM",dataEntrada:"Data de entrada",obs:"Observação"};
  o.querySelector("[data-salva]").onclick=async()=>{const mud={},ver=[];const nome=(k,L)=>{const i=(L||[]).find(z=>z.id==$e(k).value);return i?i.nome:$e(k).selectedOptions[0].textContent};
    for(const k of ["quantidade","quantidadeMinima","valorCusto","valorVenda","valorVenda2","valorVenda3","saudeBateria"]){if(!$e(k))continue;const v=n($e(k).value),a=x[k]==null||x[k]===""?null:+x[k];if(v!==a&&!(k==="quantidade"&&v===null)){if(["quantidade","valorCusto","valorVenda"].includes(k)&&v===null)continue;mud[k]=v;ver.push(ROT[k]+": "+(v==null?"(vazio)":v))}}
    for(const k of ["sku","codEan","imei","imei2","serialNumber","ram","obs"]){if(!$e(k))continue;const v=$e(k).value.trim();if(v!==(x[k]==null?"":String(x[k]))){mud[k]=v;ver.push(ROT[k]+": "+(v||"(vazio)"))}}
    {const v=$e("dataEntrada").value;if(v&&v!==String(x.dataEntrada||"").slice(0,10)){mud.dataEntrada=v;ver.push(ROT.dataEntrada+": "+fdate(v))}}
    if(+$e("situacao").value!==+x.produtoDisponibilidadeId){mud.situacao=+$e("situacao").value;ver.push("Disponibilidade: "+$e("situacao").selectedOptions[0].textContent)}
    if(apar){if($e("gbId").value&&+$e("gbId").value!==+x.gbId){mud.gbId=+$e("gbId").value;mud.gbNome=nome("gbId",cat&&cat.gbs);ver.push("Memória: "+mud.gbNome)}if($e("corId").value&&+$e("corId").value!==+x.corId){mud.corId=+$e("corId").value;mud.corNome=nome("corId",cat&&cat.cores);ver.push("Cor: "+mud.corNome)}if(+$e("estadoProdutoId").value!==+x.estadoProdutoId&&(x.estadoProdutoId||$e("estadoProdutoId").value!=="24286")){mud.estadoProdutoId=+$e("estadoProdutoId").value;ver.push("Estado: "+$e("estadoProdutoId").selectedOptions[0].textContent)}}
    if(!apar){const nm=$e("modeloNome").value.trim().toUpperCase().replace(/\s+/g," ");if(nm.length<3)return alert("Coloque o nome do modelo.");if(nm!==String(x.aparelhoDescricao||"").toUpperCase().replace(/\s+/g," ").trim()){mud.modeloNome=nm;ver.push("Modelo: "+nm);if((S.estoque||[]).some(z=>z.id!==x.id&&String(z.aparelhoDescricao||"").toUpperCase()===nm))ver.push("(já existe outro item com esse nome: os dois ficam separados no estoque)")}const ti=$e("tipo").value;if(ti&&ti!==x.tipoProdutoDescricao){mud.tipo=ti;ver.push("Tipo: "+ti)}}
    if(!Object.keys(mud).length){fecha();return}
    
    const bt=o.querySelector("[data-salva]");bt.disabled=true;bt.textContent="Salvando…";
    try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estoqueEditar",id:x.id,mud})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      if(j.produto)Object.assign(x,j.produto);if(mud.situacao!==undefined){x.produtoDisponibilidadeId=mud.situacao;x.disponibilidade=mud.situacao==1?"Disponível para venda":"Laboratório"}
      try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}fecha();tique();toast(j.pendente?"✓ Salvo no Miami Phone · vai para o Mercado Fone sozinho quando ele voltar":"Salvo no Mercado Fone");render(true);if(j.naoSalvou&&j.naoSalvou.length)alert("O Mercado Fone não gravou: "+j.naoSalvou.map(k=>ROT[k]||k).join(", ")+". Mude esses campos no Mercado Fone.")}
    catch(e){bt.disabled=false;bt.textContent="Salvar";alert("Não salvou:\n\n"+e.message)}}}
function linhaAcc(x){const d=(x.descricao||x.nome||x.aparelhoDescricao||"").toUpperCase();const t=(x.tipoProdutoDescricao||"OUTROS").toUpperCase();
  let m=d.match(/(?:CAPA|PELICULA|PELÍCULA)\s+([A-ZÇÃ0-9]+)/);let l=m?m[1]:"";if(/MATCH/.test(d))l="MATCH";if(/IPHONE/.test(l))l="";return (t+(l?" "+l:"")).trim()}
S.estF="iphone";
/* ---- Estoque: cadastrar iPhone pela foto da caixa (lê código de barras e o texto da etiqueta; o Paulo só digita o custo) ---- */
const LIB_ZXING="https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.4/dist/iife/reader/index.js",LIB_OCR="https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";
const carregaLib=(url,global)=>window[global]?Promise.resolve(window[global]):new Promise((ok,erro)=>{const s=document.createElement("script");s.src=url;s.onload=()=>window[global]?ok(window[global]):erro(new Error("biblioteca não carregou"));s.onerror=()=>erro(new Error("sem internet para o leitor"));document.head.appendChild(s)});
const luhnOk=s=>{let t=0;for(let i=0;i<s.length;i++){let d=+s[s.length-1-i];if(i%2){d*=2;if(d>9)d-=9}t+=d}return t%10===0};
// cores da etiqueta (inglês) → nomes que o Mercado Fone usa
const COR_EN={BLACK:["PRETO","BLACK"],WHITE:["BRANCO","WHITE"],BLUE:["AZUL","BLUE"],PINK:["PINK","ROSA"],GREEN:["VERDE","GREEN"],PURPLE:["ROXO","PURPLE"],YELLOW:["AMARELO","YELLOW"],RED:["VERMELHO","RED"],SILVER:["SILVER","PRATA"],GOLD:["DOURADO","GOLD"],MIDNIGHT:["MIDNIGHT","PRETO"],STARLIGHT:["ESTELAR","STARLIGHT","BRANCO"],
  "NATURAL TITANIUM":["TITÂNIO NATURAL","NATURAL TITANIUM"],"BLACK TITANIUM":["TITÂNIO PRETO","BLACK TITANIUM"],"WHITE TITANIUM":["TITÂNIO BRANCO","WHITE TITANIUM"],"DESERT TITANIUM":["TITÂNIO DESERTO","DESERT TITANIUM"],"BLUE TITANIUM":["TITÂNIO AZUL","BLUE TITANIUM"],
  "DEEP BLUE":["DEEP BLUE"],"COSMIC ORANGE":["COSMIC ORANGE"],"DEEP PURPLE":["DEEP PURPLE"],LAVENDER:["LAVENDER"],"SPACE BLACK":["PRETO ESPACIAL","SPACE BLACK","PRETO"],"SAGE":["SAGE","VERDE"],"MIST BLUE":["MIST BLUE","AZUL"],ULTRAMARINE:["ULTRAMARINE","AZUL"],TEAL:["TEAL","VERDE"]};
const normNome=s=>String(s||"").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/\s+/g," ").trim();
// o que dá para tirar das leituras: IMEIs (15 números que batem no dígito verificador), serial ("S" + 10 ou 12), UPC e a linha "iPhone 17 Pro Max, Silver, 256GB"
function cadInterpreta(codigos,texto){const r={imeis:[],serial:"",upc:"",modelo:null};
  for(const c of codigos){const t=String(c).trim();if(/^\d{15}$/.test(t)&&luhnOk(t)&&!r.imeis.includes(t))r.imeis.push(t);
    else if(/^S[A-Z0-9]{10}$|^S[A-Z0-9]{12}$/.test(t)&&/[A-Z]/.test(t.slice(1))&&!r.serial)r.serial=t.slice(1);
    else if(/^\d{12,13}$/.test(t)&&!r.upc)r.upc=t}
  const tx=String(texto||"").replace(/\r/g,"");
  // texto: "IMEI/MEID 35 801586 463495 7" (caixa), "IMEI 35 052996 572471 3" e "IMEI2 …" (tela de Ajustes), "MEID …"; números com espaço, conferidos pelo dígito verificador
  const poe=d=>{if(d.length===15&&luhnOk(d)&&!r.imeis.includes(d)&&r.imeis.length<2)r.imeis.push(d)};
  for(const m of tx.matchAll(/(?:IMEI\s*2?|MEID)\s*(?:\/\s*MEID)?\s*[:.]?\s*((?:\d[ \t]*){14,17})/gi)){const d=m[1].replace(/\D/g,"");poe(d.slice(0,15));if(d.length>15&&!r.imeis.includes(d.slice(0,15)))poe(d.slice(1,16))}
  // sem rótulo legível: qualquer sequência de 15 números que começa como IMEI (35/01/86/99) e bate no verificador
  if(!r.imeis.length)for(const m of tx.matchAll(/(?:\d[ \t]*){15,18}/g)){const d=m[0].replace(/\D/g,"");for(let i=0;i+15<=d.length;i++){const s=d.slice(i,i+15);if(/^(35|01|86|99)/.test(s))poe(s)}}
  if(!r.serial){const m=tx.match(/Serial\s*No\.?\s*[:.]?\s*([A-Z0-9]{10}|[A-Z0-9]{12})\b/i);if(m){r.serial=m[1].toUpperCase();r.serialTexto=true}}
  const sob=tx.match(/Nome\s+do\s+Modelo\W+iPhone\s*(\d{1,2})\s*(Pro\s*Max|Pro|Plus|mini|Air|e)?\b/i),cap=tx.match(/Capacidade\W+(\d{2,4})\s*(GB|TB)/i);
  const seriais=[...tx.matchAll(/N.{0,3}mero\s+de\s+S.rie\W+([A-Z0-9]{8,14})\b/gi)].map(x=>x[1].toUpperCase());
  if(seriais.length){r.sobre=true;if(!r.serial){r.serial=seriais[0];r.serialTexto=true}r.serialDuvida=new Set(seriais).size>1}
  r.partes=[...new Set([...tx.matchAll(/N.{0,3}\s*do\s+Modelo\W+([A-Z][A-Z0-9]{3,4})[A-Z0-9]{0,3}\/[A-Z]/gi)].map(x=>x[1].toUpperCase().slice(0,5)))];
  if(sob||cap||seriais.length||/SIMs\s+dispon/i.test(tx))r.sobre=true;
  if(sob||cap)r.modelo={n:sob?sob[1]:"",tier:sob?(sob[2]||"").replace(/\s+/g," ").trim():"",cor:"",mem:cap?cap[1]+cap[2].toUpperCase():""};
  const m=tx.match(/iPhone\s*(\d{1,2})\s*(Pro\s*Max|Pro|Plus|mini|Air|e)?\s*,\s*([A-Za-z ]+?)\s*,\s*(\d{2,4})\s*(GB|TB)/i);
  if(m)r.modelo={n:m[1],tier:(m[2]||"").replace(/\s+/g," ").trim(),cor:m[3].trim(),mem:m[4]+m[5].toUpperCase()};
  return r}
function cadAchaCatalogo(C,r){const out={};if(!C)return out;
  if(r.upc&&C.upc&&C.upc[r.upc]){try{Object.assign(out,JSON.parse(C.upc[r.upc]))}catch(_){}}
  for(const pa of r.partes||[])if(C.upc&&C.upc[pa]){try{Object.assign(out,JSON.parse(C.upc[pa]));break}catch(_){}}
  if(r.modelo){const alvo=normNome("IPHONE "+r.modelo.n+(r.modelo.tier?" "+r.modelo.tier:""));const md=r.modelo.n?C.modelos.find(x=>normNome(x.nome)===alvo):null;if(md)out.aparelhoId=md.id;
    const g=C.gbs.find(x=>normNome(x.nome)===normNome(r.modelo.mem));if(g)out.gbId=g.id;
    const en=normNome(r.modelo.cor),cand=(COR_EN[en]||[]).concat([en]);for(const c of cand){const k=C.cores.find(x=>normNome(x.nome)===normNome(c));if(k){out.corId=k.id;break}}}
  return out}
const precoX99=v=>Math.max(99,Math.ceil(v/100)*100-1);
async function cadLeFoto(arq,st){const codigos=[];let texto="";
  st("Lendo os códigos de barras…");
  try{const Z=await carregaLib(LIB_ZXING,"ZXingWASM");const op={tryHarder:true,formats:["Code128","UPCA","EAN13"],maxNumberOfSymbols:12};
    let res=await Z.readBarcodes(arq,op);
    // foto grande demais ou pequena demais: tenta de novo em 1600 px
    if(!res.some(x=>/^\d{15}$/.test(x.text))){const im=await createImageBitmap(arq),k=1600/Math.max(im.width,im.height),cv=document.createElement("canvas");cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);const cx=cv.getContext("2d");cx.drawImage(im,0,0,cv.width,cv.height);res=res.concat(await Z.readBarcodes(cx.getImageData(0,0,cv.width,cv.height),op))}
    res.forEach(x=>codigos.push(x.text))}catch(e){st("Leitor de código não abriu ("+e.message+"). Tentando pelo texto…")}
  st("Lendo o texto da etiqueta… (até 15 s na 1ª vez)");
  try{const T=await carregaLib(LIB_OCR,"Tesseract");const im=await createImageBitmap(arq),k=Math.min(1,2200/Math.max(im.width,im.height)),cv=document.createElement("canvas");cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);
    const{data}=await T.recognize(cv,"eng");texto=data.text||"";
    if(/Nome do Modelo|N.{0,3}mero de S.rie|Capacidade|IME[I|l1]\s*2?\s*\d/i.test(texto)){st("Conferindo os números…");const z=Math.min(2.2,2600/Math.max(im.width,im.height)),c2=document.createElement("canvas");c2.width=Math.round(im.width*z);c2.height=Math.round(im.height*z);const x=c2.getContext("2d");x.drawImage(im,0,0,c2.width,c2.height);const D=x.getImageData(0,0,c2.width,c2.height),p=D.data;for(let i=0;i<p.length;i+=4){const g=.3*p[i]+.59*p[i+1]+.11*p[i+2],v=Math.max(0,Math.min(255,(g-128)*1.8+128));p[i]=p[i+1]=p[i+2]=v}x.putImageData(D,0,0);const r2=await T.recognize(c2,"eng");texto+="\n"+(r2.data.text||"")}}catch(e){}
  return{codigos,texto}}
// leitor ao vivo: a câmera fica aberta lendo os códigos de barras (como leitor de loja); apita a cada código novo
function bipe(){try{navigator.vibrate&&navigator.vibrate(60);const A=window.__ac||(window.__ac=new (window.AudioContext||window.webkitAudioContext)()),o=A.createOscillator(),g=A.createGain();o.frequency.value=1800;g.gain.value=.08;o.connect(g);g.connect(A.destination);o.start();o.stop(A.currentTime+.09)}catch(_){}}
async function cadEscaneia(aoLer){const Z=await carregaLib(LIB_ZXING,"ZXingWASM");
  const ov=document.createElement("div");ov.className="scanvivo";
  ov.innerHTML='<video playsinline muted autoplay></video><div class="scanmira"></div><div class="scaninfo"><div class="small" data-dica>Etiqueta da caixa: aproxime um código de barras por vez. Tela de Ajustes: deixe o número do IMEI dentro do quadro verde, a uns 15 cm (sem encostar, para focar). Ele apita quando lê.</div><div class="small" data-ocr></div><div class="scanchips" data-chips></div><button type="button" class="pri" data-pronto style="width:100%;margin-top:8px">Pronto</button></div>';
  document.body.appendChild(ov);const vid=ov.querySelector("video"),cv=document.createElement("canvas"),cx=cv.getContext("2d",{willReadFrequently:true}),vistos=new Set();let rodando=true,stream=null,ultimo=null,leitor=null;
  const fecha=()=>{rodando=false;if(stream)stream.getTracks().forEach(t=>t.stop());ov.remove();if(leitor)leitor.then(w=>w&&w.terminate()).catch(()=>{})};
  const fim=new Promise(ok=>{ov.querySelector("[data-pronto]").onclick=()=>{try{if(vid.videoWidth){cv.width=vid.videoWidth;cv.height=vid.videoHeight;cx.drawImage(vid,0,0);ultimo=cv.toDataURL("image/jpeg",.92)}}catch(_){}fecha();ok(ultimo)};ov.fechaAuto=()=>{fecha();ok(ultimo)}});
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});vid.srcObject=stream;await vid.play()}
  catch(e){fecha();throw new Error("não consegui abrir a câmera ("+(e.name==="NotAllowedError"?"permita a câmera para o app nos Ajustes":e.message)+")")}
  // foco contínuo quando o aparelho deixa (ajuda a ler número de tela)
  try{const tr=stream.getVideoTracks()[0],cap=tr.getCapabilities?tr.getCapabilities():{};if((cap.focusMode||[]).includes("continuous"))await tr.applyConstraints({advanced:[{focusMode:"continuous"}]})}catch(_){}
  const anota=(t)=>{if(!t||vistos.has(t))return false;vistos.add(t);const rot=aoLer(t);if(!rot)return false;const c=document.createElement("span");c.textContent="✓ "+rot;ov.querySelector("[data-chips]").appendChild(c);return true};
  const pronto=()=>{bipe();if(aoLer.completo&&aoLer.completo())setTimeout(()=>ov.fechaAuto&&ov.fechaAuto(),700)};
  const op={tryHarder:true,formats:["Code128","UPCA","EAN13"],maxNumberOfSymbols:8};
  // 1) códigos de barras: 4 vezes por segundo
  (async function laco(){while(rodando){if(vid.videoWidth){cv.width=vid.videoWidth;cv.height=vid.videoHeight;cx.drawImage(vid,0,0);
      try{const res=await Z.readBarcodes(cx.getImageData(0,0,cv.width,cv.height),op);let novo=false;
        for(const x of res)if(anota(String(x.text).trim()))novo=true;
        if(novo){ultimo=cv.toDataURL("image/jpeg",.9);pronto()}}catch(_){}}
    await new Promise(r=>setTimeout(r,250))}})();
  // 2) número escrito (tela de Ajustes, *#06#): lê o texto da faixa do meio a cada ~1,5 s, só números
  if(!aoLer.semTexto){leitor=carregaLib(LIB_OCR,"Tesseract").then(async T=>{const w=await T.createWorker("eng");await w.setParameters({tessedit_char_whitelist:"0123456789 "});return w}).catch(()=>null);
    const oc=document.createElement("canvas"),ocx=oc.getContext("2d");
    (async function lacoTexto(){const w=await leitor;if(!w)return;const info=ov.querySelector("[data-ocr]");
      while(rodando){if(vid.videoWidth&&!(aoLer.basta&&aoLer.basta())){const W=vid.videoWidth,H=vid.videoHeight,y0=Math.round(H*.28),h=Math.round(H*.44),k=Math.min(2,1600/W);
          oc.width=Math.round(W*k);oc.height=Math.round(h*k);ocx.filter="grayscale(1) contrast(1.5)";ocx.drawImage(vid,0,y0,W,h,0,0,oc.width,oc.height);
          try{info.textContent="lendo número…";const{data}=await w.recognize(oc);info.textContent="";let novo=false;
            for(const i of cadInterpreta([],"IMEI "+String(data.text||"").replace(/\n/g," IMEI ")).imeis)if(anota(i))novo=true;
            if(novo){cv.width=W;cv.height=H;cx.drawImage(vid,0,0);ultimo=cv.toDataURL("image/jpeg",.9);pronto()}}catch(_){info.textContent=""}}
        await new Promise(r=>setTimeout(r,700))}})()}
  return fim}
// Checar IMEI: lê pela câmera/foto (ou digita), confere se o número é válido e abre a consulta oficial de aparelho impedido (Anatel/ABR Telecom).
// A consulta oficial tem "não sou robô": o app copia o IMEI e abre o site; o Paulo cola e confirma lá.
const IMEI_OFICIAL="https://www.consultaaparelhoimpedido.com.br/public-web/welcome";
// Comprovante (PDF) da checagem de IMEI: registro da loja com o IMEI, o aparelho, a data, o resultado que o Paulo viu na consulta oficial e o print dela.
// O app não vê a consulta oficial (tem "não sou robô"); por isso o resultado é o informado por quem consultou, e o print é a prova.
const LIB_PDF="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const lerImagem=arq=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1400/Math.max(im.width,im.height)),cv=document.createElement("canvas");cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);ok({url:cv.toDataURL("image/jpeg",.85),w:cv.width,h:cv.height})};im.onerror=erro;im.src=r.result};r.onerror=erro;r.readAsDataURL(arq)});
function imeiPdfForm(box,imei){const no=(S.estoque||[]).find(x=>!x.excluido&&[x.imei,x.imei2].includes(imei));
  box.innerHTML=`<div class="item" style="margin-top:8px"><b>📄 Comprovante da checagem</b>
   <label class="f">Resultado da consulta oficial<select data-pr><option value="">— escolha o que apareceu —</option><option value="ok">✅ Sem restrição (não consta bloqueio)</option><option value="bloq">⛔ Com restrição (roubo, furto ou perda)</option></select></label>
   <label class="f">Aparelho<input data-pa value="${esc(no?(no.aparelhoDescricao||"")+" "+(no.gbDescricao||"")+" "+(no.corDescricao||""):"")}" placeholder="ex.: iPhone 13 128GB preto"></label>
   <label class="f">Cliente / observação (opcional)<input data-po placeholder="ex.: troca do cliente João"></label>
   <label class="btn sm" style="text-align:center;margin-top:6px">📎 Anexar print da consulta oficial<input type="file" accept="image/*" data-pp hidden></label><div class="small muted" data-ppn>Recomendado: é a prova do resultado.</div>
   <button type="button" class="pri" data-pg style="width:100%;margin-top:8px">Gerar PDF</button></div>`;
  let print=null;box.querySelector("[data-pp]").onchange=async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;try{print=await lerImagem(f);box.querySelector("[data-ppn]").textContent="✓ Print anexado"}catch(_){box.querySelector("[data-ppn]").textContent="Não consegui ler essa imagem"}};
  box.querySelector("[data-pg]").onclick=async()=>{const res=box.querySelector("[data-pr]").value;if(!res)return alert("Escolha o resultado que apareceu na consulta oficial.");
    const bt=box.querySelector("[data-pg]");bt.disabled=true;bt.textContent="Gerando…";
    try{await carregaLib(LIB_PDF,"jspdf");const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"}),agora=new Date(),quando=agora.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
      const sem=s=>String(s||"").normalize("NFC");let y=20;
      doc.setFont("helvetica","bold");doc.setFontSize(18);doc.text("Miami Place",20,y);doc.setFontSize(11);doc.setFont("helvetica","normal");doc.text("Registro de checagem de IMEI",20,y+7);
      doc.setDrawColor(124,92,255);doc.setLineWidth(.8);doc.line(20,y+11,190,y+11);y+=22;
      const linha=(r,v,neg)=>{doc.setFont("helvetica","normal");doc.setFontSize(10);doc.setTextColor(110);doc.text(r,20,y);doc.setTextColor(20);doc.setFont("helvetica",neg?"bold":"normal");doc.setFontSize(neg?15:12);const L=doc.splitTextToSize(sem(v),170);doc.text(L,20,y+6);y+=(neg?15:13)+(L.length-1)*5};
      linha("IMEI",imei.replace(/(\d{2})(\d{6})(\d{6})(\d)/,"$1 $2 $3 $4"),true);
      if(box.querySelector("[data-pa]").value.trim())linha("Aparelho",box.querySelector("[data-pa]").value.trim());
      linha("Data e hora da checagem",quando);
      linha("Onde foi consultado","consultaaparelhoimpedido.com.br (consulta pública de aparelhos impedidos - ABR Telecom / Anatel)");
      doc.setFontSize(10);doc.setFont("helvetica","normal");doc.setTextColor(110);doc.text("Resultado informado por quem consultou",20,y);y+=4;
      if(res==="ok"){doc.setFillColor(225,250,238);doc.setTextColor(10,120,80)}else{doc.setFillColor(255,230,236);doc.setTextColor(170,20,60)}
      doc.roundedRect(20,y,170,13,3,3,"F");doc.setFont("helvetica","bold");doc.setFontSize(13);doc.text(res==="ok"?"SEM RESTRIÇÃO - não consta bloqueio para este IMEI":"COM RESTRIÇÃO - consta bloqueio (roubo, furto ou perda)",25,y+8.5);y+=20;doc.setTextColor(20);
      const obs=box.querySelector("[data-po]").value.trim();if(obs)linha("Observação",obs);
      if(print){doc.setFont("helvetica","normal");doc.setFontSize(10);doc.setTextColor(110);doc.text("Print da consulta oficial",20,y);y+=3;const mw=170,mh=297-y-25,k=Math.min(mw/print.w,mh/print.h);doc.addImage(print.url,"JPEG",20,y,print.w*k,print.h*k);y+=print.h*k+6}
      else{doc.setFontSize(10);doc.setTextColor(150);doc.text("(sem print da consulta anexado)",20,y);y+=8}
      doc.setFontSize(8);doc.setTextColor(140);doc.text(doc.splitTextToSize("Documento interno da loja Miami Place. Não é documento oficial da Anatel nem da ABR Telecom: registra a consulta pública feita na data acima. A situação de um IMEI pode mudar depois da consulta. Bloqueio de iCloud (Buscar iPhone) não aparece nessa consulta.",170),20,285);
      const nome="Checagem IMEI "+imei+" "+agora.toISOString().slice(0,10)+".pdf",blob=doc.output("blob"),arq=new File([blob],nome,{type:"application/pdf"});
      if(navigator.canShare&&navigator.canShare({files:[arq]})){try{await navigator.share({files:[arq],title:nome})}catch(_){}}
      else{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
      toast("PDF gerado");tique()}
    catch(e){alert("Não gerou o PDF: "+e.message)}bt.disabled=false;bt.textContent="Gerar PDF"}}
async function imeiChecaAbre(){const o=document.createElement("div");o.className="vdmodal";let lidos=[];
  o.innerHTML=`<div class="vdmbox cadbox"><div class="row sp" style="margin-bottom:8px"><b>🔍 Checar IMEI (bloqueio)</b><button type="button" class="ghost sm" data-fecha>Fechar</button></div>
   <div class="small muted">Leia o IMEI da caixa ou da tela do aparelho (Ajustes → Geral → Sobre, ou disque *#06#). Foto da tela de Ajustes também funciona. O app confere o número e abre a consulta oficial de aparelho com restrição (roubo, furto, perda).</div>
   <button type="button" class="pri" data-scan style="width:100%;margin-top:10px">🔦 Escanear (câmera ao vivo)</button>
   <div class="row" style="gap:8px;margin:8px 0"><label class="btn sm" style="flex:1;text-align:center">📷 Tirar foto<input type="file" accept="image/*" capture="environment" data-foto hidden></label><label class="btn sm" style="flex:1;text-align:center">🖼️ Escolher foto<input type="file" accept="image/*" data-foto hidden></label></div>
   <label class="f">ou digite o IMEI<input data-imei inputmode="numeric" maxlength="17" placeholder="15 números"></label>
   <div class="small" data-st></div><div data-res></div></div>`;
  document.body.appendChild(o);o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]"))o.remove()};
  const st=t=>{o.querySelector("[data-st]").textContent=t};
  const mostra=()=>{const R=o.querySelector("[data-res]");if(!lidos.length){R.innerHTML="";return}
    R.innerHTML=lidos.map(i=>{const no=(S.estoque||[]).find(x=>!x.excluido&&[x.imei,x.imei2].includes(i));return`<div class="item" style="margin-top:8px"><div class="row sp"><b class="mono">${i}</b><span class="chip c-good">✓ número válido</span></div>
      ${no?`<div class="small" style="margin-top:4px">📦 Já está no seu estoque: ${esc(no.descricao||"")}</div>`:""}
      <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="pri sm" data-oficial="${i}">Consultar bloqueio (oficial)</button><button type="button" class="sm" data-copia="${i}">Copiar</button><button type="button" class="sm" data-pdf="${i}">📄 Comprovante PDF</button></div><div data-pdfbox></div></div>`}).join("")+
     `<div class="small muted" style="margin-top:8px">Na consulta oficial: cole o IMEI (já copiado), marque "não sou robô" e veja se aparece restrição. iCloud (Buscar iPhone) não aparece lá: confira no aparelho em Ajustes → seu nome, que precisa estar sem conta.</div>`;
    R.querySelectorAll("[data-copia]").forEach(b=>b.onclick=()=>copyText(b.dataset.copia,b));
    R.querySelectorAll("[data-pdf]").forEach(b=>b.onclick=()=>imeiPdfForm(b.closest(".item").querySelector("[data-pdfbox]"),b.dataset.pdf));
    R.querySelectorAll("[data-oficial]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.oficial)}catch(_){}toast("IMEI copiado: cole na consulta");window.open(IMEI_OFICIAL,"_blank","noopener")})};
  const junta=L=>{L.forEach(i=>{if(!lidos.includes(i))lidos.push(i)});mostra();st(lidos.length?"":"Não achei IMEI válido. Tente mais de perto ou digite.")};
  o.querySelector("[data-imei]").oninput=e=>{const d=e.target.value.replace(/\D/g,"");if(d.length===15){if(luhnOk(d))junta([d]);else st("Esse número não é um IMEI válido (confira os 15 dígitos).")}};
  o.querySelector("[data-scan]").onclick=async()=>{const aoLer=t=>{const r=cadInterpreta([t],"");if(r.imeis[0]&&!lidos.includes(r.imeis[0])){junta(r.imeis);return "IMEI "+r.imeis[0].slice(-4)}return null};aoLer.completo=()=>lidos.length>=1;aoLer.basta=()=>lidos.length>=1;
    try{const q=await cadEscaneia(aoLer);if(!lidos.length&&q){st("Lendo o número na imagem…");const b=await (await fetch(q)).blob(),r=await cadLeFoto(b,st);junta(cadInterpreta(r.codigos,r.texto).imeis)}}catch(e){st(e.message)}};
  o.querySelectorAll("[data-foto]").forEach(inp=>inp.onchange=async()=>{const f=inp.files&&inp.files[0];inp.value="";if(!f)return;const r=await cadLeFoto(f,st);junta(cadInterpreta(r.codigos,r.texto).imeis)})}
// Campos extras do cadastro, os mesmos da tela de edição. Marca, categoria e subcategoria vêm do modelo escolhido.
function cadMaisHTML(aparelho){const F=[...new Map((S.estoque||[]).filter(x=>x.fornecedorId&&x.fornecedorNome).map(x=>[x.fornecedorId,x.fornecedorNome])).entries()];
  return`<div class="cadmais"><h4>Mais detalhes</h4><div class="estlin">
   <label class="f inteiro">Disponibilidade<select data-cm="situacao"><option value="1">Disponível para venda</option><option value="2">Laboratório</option></select></label>
   <label class="f">Venda 3<input data-cm="v3" inputmode="decimal"></label><label class="f">Quantidade mínima<input data-cm="qtdMin" inputmode="numeric"></label>
   <label class="f">SKU<input data-cm="sku"></label><label class="f">Código de barras<input data-cm="codEan" inputmode="numeric"></label>
   ${aparelho?'<label class="f">Memória RAM (GB)<input data-cm="ram" inputmode="numeric"></label>':""}<label class="f ${aparelho?"":"inteiro"}">Data de entrada<input data-cm="dataEntrada" type="date" value="${TODAY}"></label>
   ${F.length?`<label class="f inteiro">Fornecedor<select data-cm="fornecedorId"><option value="">—</option>${F.map(([i,n])=>`<option value="${i}">${esc(n)}</option>`).join("")}</select></label>`:""}
   <label class="f inteiro">Observação<textarea data-cm="obs" rows="3"></textarea></label></div></div>`}
function cadMaisLe(o){const d={},g=k=>{const e=o.querySelector('[data-cm="'+k+'"]');return e?e.value.trim():""};for(const k of ["situacao","v3","qtdMin","sku","codEan","ram","dataEntrada","obs"])d[k]=g(k);const f=o.querySelector('[data-cm="fornecedorId"]');if(f&&f.value){d.fornecedorId=+f.value;d.fornecedorNome=f.selectedOptions[0].textContent}return d}
/* ---- Site: "Cadastrar Produto em Estoque" no mesmo formato do Mercado Fone (pedido do Paulo 06/11) ---- */
async function mpCadProduto(abre={}){const o=document.createElement("div");o.className="vdmodal cadpag mfcadm";let C=null,kind=abre.kind||"aparelho",modSel=null,novoNome="";
  const num=s=>+String(s||"").replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",",".")||0;
  const fmt=v=>v?String(Math.round(v*100)/100).replace(".",","):"";
  const tipoPeca=new Set((S.estoque||[]).filter(x=>+x.snPeca===1).map(x=>String(x.tipoProdutoId)));
  const kindDe=m=>m.aparelho?"aparelho":tipoPeca.has(String(m.tipoId))||/ASSIST|PE[CÇ]A/i.test(m.tipo)?"peca":"acessorio";
  const L=(t,c,obr)=>`<label class="mfl">${obr?'<i>*</i>':""}${t}:</label>${c}`;
  const F=(k,ex="")=>`<input data-m="${k}" ${ex}>`;
  o.innerHTML=`<div class="vdmbox mfcad"><div class="mfhead"><b>Cadastrar Produto em Estoque</b><button type="button" class="ghost sm" data-fecha aria-label="Fechar">✕</button></div>
   <div class="mftabs"><span class="on">Dados gerais</span></div>
   <div class="mfgrid">
    ${L("Código",'<input disabled placeholder="automático">')}
    <div class="mfseg"><button type="button" data-k="aparelho">Aparelho</button><button type="button" data-k="acessorio">Acessório</button><button type="button" data-k="peca">Peça</button></div>
    ${L("Tipo",'<select data-m="tipo"><option value="">Selecionar</option></select>',1)}${L("SKU",F("sku"))}
    ${L("IMEI",F("imei",'inputmode="numeric" maxlength="15" class="soap"'))}${L("Código de Barras",F("codEan",'inputmode="numeric"'))}
    ${L("IMEI 2",F("imei2",'inputmode="numeric" maxlength="15"'))}${L("Disponibilidade",'<select data-m="situacao"><option value="1">Disponível para venda</option><option value="2">Laboratório</option></select>',1)}
    ${L("Modelo Aparelho",'<div class="mfmod"><input data-m="modbusca" type="search" autocomplete="off" placeholder="Buscar"><div class="mfsug" data-m="sug" hidden></div></div>',1)}${L("GB",'<select data-m="gbId"></select>')}
    ${L("Serial number",F("serial",'autocapitalize="characters"'))}${L("Memória RAM",F("ram",'inputmode="numeric" placeholder="GB"'))}
    ${L("Cor",'<select data-m="corId"></select>')}${L("Marca",'<input disabled data-m="marca" placeholder="vem do modelo">')}
    ${L("Categoria",'<input disabled data-m="categoria" placeholder="vem do modelo">')}${L("Subcategoria",'<input disabled data-m="subcat" placeholder="vem do modelo">')}
    ${L("Saúde bateria",F("bateria",'inputmode="numeric" placeholder="%"'))}${L("Ciclo bateria",F("ciclo",'inputmode="numeric"'))}
    ${L("Estado do Aparelho",'<select data-m="estadoId" class="mfwide"><option value="24286">NOVO</option><option value="24287">SEMINOVO</option></select>')}
    ${L("Quantidade",F("qtd",'inputmode="numeric" value="1"'))}${L("Quantidade mínima",F("qtdMin",'inputmode="numeric"'))}
    ${L("Valor custo",F("custo",'inputmode="decimal" placeholder="R$"'),1)}${L("Valor venda",F("v1",'inputmode="decimal" placeholder="R$"'),1)}
    ${L("Mark-Up %",F("mk",'inputmode="decimal"'))}${L("Margem %",F("mg",'inputmode="decimal"'))}
    ${L("Lucro $",'<input disabled data-m="lucro">')}<span></span><span></span>
    ${L("Data de Entrada",F("dataEntrada",`type="date" value="${TODAY}"`))}${L("Dias de Garantia",F("garantia",'inputmode="numeric"'))}
    ${L("Valor venda 2",F("v2",'inputmode="decimal"'))}${L("Valor venda 3",F("v3",'inputmode="decimal"'))}
    ${L("Observação",'<textarea data-m="obs" rows="2"></textarea>')}${L("Tags",F("tags",'placeholder="Buscar"'))}
    ${(()=>{const FO=[...new Map((S.estoque||[]).filter(x=>x.fornecedorId&&x.fornecedorNome).map(x=>[x.fornecedorId,x.fornecedorNome])).entries()];return FO.length?L("Fornecedor",`<select data-m="fornecedorId"><option value="">—</option>${FO.map(([i,n])=>`<option value="${i}">${esc(n)}</option>`).join("")}</select>`):""})()}
   </div>
   <label class="cadenc mfenc"><input type="checkbox" data-m="encomenda"${abre.encomenda?" checked":""}> <span><b>📦 Encomenda (sem IMEI)</b> <small>— para deixar na pré-venda quando o cliente encomenda. O IMEI e o serial entram depois, em ✎ Editar, quando o aparelho chegar.</small></span></label>
   <div class="small" data-m="info"></div>
   <div class="mffoot"><button type="button" class="ghost" data-fecha>Cancelar</button><button type="button" class="pri" data-m="salva">Salvar</button></div></div>`;
  document.body.appendChild(o);const $=k=>o.querySelector('[data-m="'+k+'"]'),row=k=>{const e=$(k);return e?[e.closest(".mfmod")||e,(e.closest(".mfmod")||e).previousElementSibling]:[]};
  o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]"))o.remove()};
  const info=t=>{$("info").innerHTML=t||""};
  const tiposDo=k=>{const T=new Map();(C?C.modelos:[]).filter(m=>kindDe(m)===k&&m.tipoId).forEach(m=>T.set(String(m.tipoId),m.tipo));return[...T.entries()].sort((a,b)=>a[1].localeCompare(b[1],"pt"))};
  const pintaKind=()=>{o.querySelectorAll(".mfseg button").forEach(b=>b.classList.toggle("on",b.dataset.k===kind));const ap=kind==="aparelho";
    for(const k of ["imei","imei2","serial","ram","bateria","ciclo","estadoId"])row(k).forEach(e=>e&&(e.hidden=!ap));o.querySelector(".mfenc").hidden=!ap;/* GB e Cor aparecem também em Acessório e Peça (pedido do Paulo 07/11) */
    $("qtd").disabled=ap;if(ap)$("qtd").value="1";const sel=$("tipo").value;$("tipo").innerHTML='<option value="">Selecionar</option>'+tiposDo(kind).map(([i,n])=>`<option value="${i}"${i===sel?" selected":""}>${esc(n)}</option>`).join("")};
  const lucro=()=>{const c=num($("custo").value),v=num($("v1").value);$("lucro").value=c&&v?brl(v-c):"";if(document.activeElement!==$("mk"))$("mk").value=c&&v?fmt((v/c-1)*100):"";if(document.activeElement!==$("mg"))$("mg").value=c&&v?fmt((1-c/v)*100):""};
  const precoSug=()=>{if(!C||!modSel||!modSel.aparelho)return;const p=C.precos[[modSel.id,$("gbId").value,$("estadoId").value].join("|")];if(p&&p.v1){$("v1").value=p.v1;$("v2").value=p.v2||precoX99(p.v1*1.084);if(!$("custo").value&&p.custo)$("custo").value=p.custo;lucro();info(`Preço igual ao último ${p.de==="estoque"?"do estoque":"vendido"}.`)}};
  const escolhe=m=>{modSel=m;novoNome="";$("modbusca").value=m.nome;$("sug").hidden=true;kind=kindDe(m);pintaKind();$("tipo").value=String(m.tipoId||"");
    $("marca").value=m.aparelho?"APPLE":"";$("categoria").value=m.tipo||"";
    if(!m.aparelho){if(m.custo&&!$("custo").value)$("custo").value=m.custo;if(m.v1){$("v1").value=m.v1;$("v2").value=m.v2||""}lucro();acInfo()}
    else{info("");precoSug()}};
  /* acessório/peça: soma no estoque só quando é o mesmo modelo, a mesma cor e o mesmo GB escolhidos (sem cor = como antes) */
  const acInfo=()=>{if(!modSel||modSel.aparelho)return;const cor=+$("corId").value,gb=+$("gbId").value,nm=k=>{const e=$(k);return e.value?e.selectedOptions[0].textContent:""};
    const L=(S.estoque||[]).filter(x=>!x.excluido&&+x.aparelhoId===modSel.id&&!x.imei&&(!cor||+x.corId===cor)&&(!gb||+x.gbId===gb));
    const q=L.length?L.reduce((s,x)=>s+(+x.quantidade||0),0):(!cor&&!gb?modSel.qtd:null),de=[nm("corId"),nm("gbId")].filter(Boolean).join(" · ");
    info(q!=null?`Já tem <b>${q}</b> no estoque${de?" ("+esc(de)+")":""}: a quantidade que você colocar é <b>somada</b> nele (não cria outro).`:`${de?"Nessa cor/GB ("+esc(de)+") ainda não tem estoque":"Esse modelo ainda não tem estoque"}: vai entrar como produto novo com a quantidade que você colocar.`)};
  const sugPinta=()=>{const q=$("modbusca").value,P=normNome(q).split(" ").filter(Boolean),box=$("sug");if(modSel&&normNome(q)!==normNome(modSel.nome))modSel=null;if(!C||!P.length||modSel){box.hidden=true;return}
    const tp=$("tipo").value,R=C.modelos.filter(m=>kindDe(m)===kind&&(!tp||String(m.tipoId)===tp)&&P.every(p=>normNome(m.nome+" "+m.tipo).includes(p))).sort((a,b)=>((b.qtd||0)-(a.qtd||0))||a.nome.localeCompare(b.nome,"pt",{numeric:true})).slice(0,30);
    box.innerHTML=R.map(m=>`<div data-mid="${m.id}"><b>${esc(m.nome)}</b><span>${esc(m.tipo)}${!m.aparelho?" · "+(m.qtd||0)+" no estoque":""}</span></div>`).join("")+(kind!=="aparelho"&&!R.some(m=>normNome(m.nome)===normNome(q))?`<div data-novo class="mfnovo">+ Criar modelo novo: <b>${esc(q.toUpperCase())}</b></div>`:"")+(!R.length&&kind==="aparelho"?'<div class="mfmsg">Nenhum aparelho com esse nome.</div>':"");box.hidden=false};
  $("modbusca").addEventListener("input",sugPinta);$("modbusca").addEventListener("focus",sugPinta);
  $("sug").addEventListener("mousedown",e=>{e.preventDefault();const d=e.target.closest("[data-mid]");if(d){escolhe(C.modelos.find(m=>m.id===+d.dataset.mid));return}
    if(e.target.closest("[data-novo]")){novoNome=$("modbusca").value.trim().toUpperCase();modSel=null;$("sug").hidden=true;info(`Vai criar o modelo novo <b>${esc(novoNome)}</b> no Mercado Fone${$("tipo").value?"":" — escolha o <b>Tipo</b>"}.`)}});
  $("modbusca").addEventListener("blur",()=>setTimeout(()=>{$("sug").hidden=true},150));
  o.querySelectorAll(".mfseg button").forEach(b=>b.onclick=()=>{if(kind===b.dataset.k)return;kind=b.dataset.k;modSel=null;novoNome="";$("modbusca").value="";$("tipo").value="";info("");pintaKind()});
  $("tipo").onchange=()=>{if(modSel&&String(modSel.tipoId)!==$("tipo").value){modSel=null;$("modbusca").value=""}sugPinta()};
  $("custo").oninput=$("v1").oninput=lucro;
  $("mk").oninput=()=>{const c=num($("custo").value),k=num($("mk").value);if(c&&$("mk").value!==""){$("v1").value=fmt(c*(1+k/100));lucro()}};
  $("mg").oninput=()=>{const c=num($("custo").value),g=num($("mg").value);if(c&&$("mg").value!==""&&g<100){$("v1").value=fmt(c/(1-g/100));lucro()}};
  $("estadoId").onchange=()=>{if($("estadoId").value==="24286")$("bateria").value="100";else if($("bateria").value==="100")$("bateria").value="";precoSug()};$("gbId").onchange=()=>{precoSug();acInfo()};$("corId").onchange=acInfo;
  pintaKind();$("bateria").value="100";
  try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estCatalogo"})}),j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);C=j;
    const op=Lx=>'<option value="">Selecionar</option>'+Lx.map(x=>`<option value="${x.id}">${esc(x.nome)}</option>`).join("");$("gbId").innerHTML=op(C.gbs);$("corId").innerHTML=op(C.cores);pintaKind();
    if(abre.nome){$("modbusca").value=abre.nome;const ex=C.modelos.find(m=>normNome(m.nome)===normNome(abre.nome));if(ex)escolhe(ex);else sugPinta()}}
  catch(e){info("Não consegui abrir a lista de modelos: "+esc(e.message))}
  $("salva").onclick=async()=>{const bt=$("salva"),ap=kind==="aparelho",enc=ap&&$("encomenda").checked,v=k=>($(k)&&$(k).value||"").trim();
    if(!modSel&&!novoNome)return alert("Escolha o Modelo Aparelho na lista (digite e toque nele).");
    if(novoNome&&!$("tipo").value)return alert("Escolha o Tipo do produto novo.");
    const custo=num(v("custo")),v1=num(v("v1"));if(!custo||!v1)return alert("Coloque o Valor custo e o Valor venda.");
    const extra=[v("ciclo")&&"Ciclo bateria: "+v("ciclo"),v("garantia")&&"Garantia: "+v("garantia")+" dias",v("tags")&&"Tags: "+v("tags")].filter(Boolean).join(" · ");
    const d={custo,v1,v2:num(v("v2")),v3:v("v3"),qtdMin:v("qtdMin"),sku:v("sku"),codEan:v("codEan"),dataEntrada:v("dataEntrada"),situacao:v("situacao"),obs:[v("obs"),extra].filter(Boolean).join(" · "),peca:kind==="peca"};
    const fo=$("fornecedorId");if(fo&&fo.value){d.fornecedorId=+fo.value;d.fornecedorNome=fo.selectedOptions[0].textContent}
    if(ap){const nm=(k,Lx)=>{const x=(Lx||[]).find(i=>i.id===+$(k).value);return x?x.nome:""};
      Object.assign(d,{op:"estCadastrar",aparelhoId:modSel.id,aparelhoNome:modSel.nome,gbId:+v("gbId"),gbNome:nm("gbId",C.gbs),corId:+v("corId"),corNome:nm("corId",C.cores),estadoId:+v("estadoId"),bateria:v("bateria"),ram:v("ram"),
        imei:v("imei").replace(/\D/g,""),imei2:v("imei2").replace(/\D/g,""),serial:v("serial")});
      if(!d.gbId||!d.corId)return alert("Escolha o GB e a Cor.");
      if(d.imei&&(d.imei.length!==15||!luhnOk(d.imei)))return alert("O IMEI precisa ter 15 números (confira na caixa).");
      if(enc)d.encomenda=true;else{if(/IPHONE|CELULAR/i.test(modSel.tipo)&&!d.imei)return alert("Coloque o IMEI, ou marque 📦 Encomenda (sem IMEI).");if(!d.imei&&!d.serial)return alert("Coloque o IMEI ou o serial.");if(d.estadoId===24287&&!d.bateria)return alert("Coloque a saúde da bateria.")}}
    else{d.qtd=Math.round(num(v("qtd")));if(!d.qtd)return alert("Coloque a quantidade.");
      for(const [k,n] of [["corId","corNome"],["gbId","gbNome"]])if(+v(k)){d[k]=+v(k);d[n]=$(k).selectedOptions[0].textContent.trim()}
      if(modSel)Object.assign(d,{op:"estCadastrar",aparelhoId:modSel.id});else Object.assign(d,{op:"estProdutoNovo",nome:novoNome,tipo:$("tipo").selectedOptions[0].textContent})}
    bt.disabled=true;bt.textContent="Salvando…";
    try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      if(S.estoque&&j.produto){const i=S.estoque.findIndex(x=>x.id===j.produto.id);if(i>=0)S.estoque[i]=j.produto;else S.estoque.unshift(j.produto)}if(j.somou&&modSel)modSel.qtd=j.quantidade;try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}
      tique();toast("✓ Deu tudo certo: "+(j.somou?"agora tem "+j.quantidade+" no estoque":j.pendente?"produto no estoque do Miami Phone · vai para o Mercado Fone sozinho quando ele voltar":"produto cadastrado (nº "+j.id+")"));o.remove();render(true)}
    catch(e){bt.disabled=false;bt.textContent="Salvar";alert("Não salvou:\n\n"+e.message)}}}
async function estCadastroAbre(abre={}){const o=document.createElement("div");o.className="vdmodal cadpag";let C=null,lido={imeis:[],serial:"",upc:"",parte:"",sobre:false};
  const opts=(L,sel)=>'<option value="">— escolha —</option>'+L.map(x=>`<option value="${x.id}" ${+sel===x.id?"selected":""}>${esc(x.nome)}</option>`).join("");
  let filtroMod="";
  const optsMod=sel=>{const G={},P=normNome(filtroMod).split(" ").filter(Boolean);C.modelos.filter(m=>!P.length||+sel===m.id||P.every(p=>normNome(m.nome+" "+m.tipo).includes(p))).forEach(m=>(G[m.aparelho?"📱 "+m.tipo:"🧩 "+m.tipo]=G[m.aparelho?"📱 "+m.tipo:"🧩 "+m.tipo]||[]).push(m));
    return'<option value="">— escolha —</option>'+Object.entries(G).map(([t,L])=>`<optgroup label="${esc(t)}">${L.map(x=>`<option value="${x.id}" ${+sel===x.id?"selected":""}>${esc(x.nome)}${!x.aparelho&&x.qtd!=null?" ("+x.qtd+" no estoque)":""}</option>`).join("")}</optgroup>`).join("")};
  const optsGb=sel=>{const L=C.gbs.slice(),tem=n=>L.some(g=>normNome(g.nome)===n);return opts(L,sel)+["1TB","2TB"].filter(n=>!tem(n)).map(n=>`<option disabled>${n} (crie no Mercado Fone)</option>`).join("")};
  const modelo=()=>C&&C.modelos.find(m=>m.id===+$("aparelhoId").value);
  const modo=()=>{const m=modelo(),ac=!!(m&&!m.aparelho);o.querySelector("[data-soap]").hidden=ac;o.querySelector("[data-soac]").hidden=!ac;const inf=o.querySelector("[data-acinfo]");inf.hidden=!ac;
    if(ac){inf.innerHTML=m.qtd!=null?`Já tem <b>${m.qtd}</b> no estoque · a quantidade que chegou é <b>somada</b>.`:"Ainda não existe no estoque: vai ser criado com a quantidade que chegou.";if(m.custo&&!$("custo").value)$("custo").value=m.custo;if(m.v1){$("v1").value=m.v1;$("v2").value=m.v2||""}}
    o.querySelector("[data-cad]").textContent=ac?"Somar no estoque do Mercado Fone":"Cadastrar no Mercado Fone"};
  o.innerHTML=`<div class="vdmbox cadbox"><div class="row sp" style="margin-bottom:8px"><b>📷 Cadastrar no estoque</b><button type="button" class="ghost sm" data-fecha>Fechar</button></div>
   <div class="small muted"><b>Seminovo:</b> mande as 2 fotos de Ajustes › Geral › Sobre (a de cima e a do IMEI). <b>Novo:</b> foto da etiqueta da caixa. O app preenche sozinho, e você só coloca a bateria, o custo e as vendas.</div>
   <button type="button" class="pri" data-scan style="width:100%;margin-top:10px">🔦 Escanear a etiqueta (câmera ao vivo)</button>
   <div class="small muted" style="margin-top:6px;text-align:center">ou pela foto:</div>
   <div class="row" style="gap:8px;margin:6px 0 10px"><label class="btn sm" style="flex:1;text-align:center">📷 Tirar foto<input type="file" accept="image/*" capture="environment" data-foto hidden></label><label class="btn sm" style="flex:1;text-align:center">🖼️ Escolher foto<input type="file" accept="image/*" multiple data-foto hidden></label></div>
   <div class="small" data-st></div><div class="cadfotos" data-fotos></div>
   <div class="cadform">
    <label class="f">Modelo (todos do Mercado Fone)<input data-modbusca type="search" placeholder="🔎 Buscar modelo: ex. 17 pro max, capa 16, pelicula" autocomplete="off"><select data-c="aparelhoId"><option>carregando…</option></select></label>
    <div class="small muted" data-acinfo hidden></div>
    <label class="f" data-soac hidden>Quantidade que chegou<input data-c="qtd" inputmode="numeric" placeholder="ex.: 10"></label>
    <div data-soap><div class="row" style="gap:8px"><label class="f" style="flex:1">Memória<select data-c="gbId"></select></label><label class="f" style="flex:1">Cor<select data-c="corId"></select></label></div>
    <div class="row" style="gap:8px"><label class="f" style="flex:1">Estado<select data-c="estadoId"><option value="24286">NOVO (lacrado)</option><option value="24287">SEMINOVO</option></select></label><label class="f" style="flex:1">Saúde da bateria %<input data-c="bateria" inputmode="numeric" placeholder="ex.: 92" value="100"></label></div>
    <label class="cadenc"><input type="checkbox" data-encomenda${abre.encomenda?" checked":""}> <span><b>📦 Encomenda (sem IMEI)</b><br><small>Para deixar na pré-venda quando o cliente encomenda. O IMEI e o serial entram depois, em ✎ Editar, quando o aparelho chegar.</small></span></label>
    <label class="f">IMEI<input data-c="imei" inputmode="numeric" maxlength="15" placeholder="15 números"></label>
    <label class="f">IMEI 2 (opcional)<input data-c="imei2" inputmode="numeric" maxlength="15"></label>
    <label class="f">Serial<input data-c="serial" autocapitalize="characters" placeholder="ex.: K972WHVJTJ"></label></div>
    <div class="row" style="gap:8px"><label class="f" style="flex:1">Custo<input data-c="custo" inputmode="decimal" placeholder="R$"></label><label class="f" style="flex:1">Venda 1<input data-c="v1" inputmode="decimal"></label><label class="f" style="flex:1">Venda 2<input data-c="v2" inputmode="decimal"></label></div>
    <div class="small" data-lucro></div>
    ${cadMaisHTML(true)}
    <button type="button" class="pri" data-cad style="width:100%;margin-top:10px">Cadastrar no Mercado Fone</button></div></div>`;
  document.body.appendChild(o);
  const $=k=>o.querySelector('[data-c="'+k+'"]'),st=t=>{o.querySelector("[data-st]").textContent=t},num=s=>+String(s||"").replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",",".");
  const sugere=(forca)=>{if(!C)return;const mm=modelo();if(mm&&!mm.aparelho){const c=num($("custo").value),v1=num($("v1").value);o.querySelector("[data-lucro]").innerHTML=c&&v1?`Lucro por unidade: <b class="${v1-c>0?"c-good":"c-bad"}">${brl(v1-c)}</b> (${Math.round((v1/c-1)*100)}%)`:"";return}const k=[$("aparelhoId").value,$("gbId").value,$("estadoId").value].join("|"),p=C.precos[k],c=num($("custo").value);
    if(p&&(forca||!$("v1").value)){$("v1").value=p.v1||"";$("v2").value=p.v2||(p.v1?precoX99(p.v1*1.084):"")}
    else if(!p&&c&&(forca||!$("v1").value)){const v=precoX99(c*1.16);$("v1").value=v;$("v2").value=precoX99(v*1.084)}
    const v1=num($("v1").value);o.querySelector("[data-lucro]").innerHTML=c&&v1?`Lucro na venda 1: <b class="${v1-c>0?"c-good":"c-bad"}">${brl(v1-c)}</b> (${Math.round((v1/c-1)*100)}%)${p?` · preço igual ao último ${p.de==="estoque"?"do estoque":"vendido"}`:" · preço sugerido pela margem"}`:""};
  const preenche=(sel={})=>{if(!C)return;$("aparelhoId").innerHTML=optsMod(sel.aparelhoId||$("aparelhoId").value);$("gbId").innerHTML=optsGb(sel.gbId||$("gbId").value);modo();$("corId").innerHTML=opts(C.cores,sel.corId||$("corId").value);sugere(true)};
  o.onclick=e=>{if(e.target===o||e.target.closest("[data-fecha]"))o.remove()};
  $("estadoId").onchange=()=>{if($("estadoId").value==="24286")$("bateria").value="100";else if($("bateria").value==="100")$("bateria").value="";sugere(true)};
  $("aparelhoId").onchange=()=>{modo();sugere(true)};
  o.querySelector("[data-modbusca]").oninput=e=>{if(!C)return;filtroMod=e.target.value;const P=normNome(filtroMod).split(" ").filter(Boolean),ach=C.modelos.filter(m=>P.length&&P.every(p=>normNome(m.nome+" "+m.tipo).includes(p)));
    $("aparelhoId").innerHTML=optsMod(ach.length===1?ach[0].id:$("aparelhoId").value);if(ach.length===1){$("aparelhoId").value=String(ach[0].id);modo();sugere(true)}};$("gbId").onchange=()=>sugere(true);$("custo").oninput=()=>sugere(false);$("v1").oninput=()=>sugere(false);
  try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estCatalogo"})}),j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);C=j;preenche()}
  catch(e){st("Não consegui abrir a lista de modelos: "+e.message)}
  o.querySelectorAll("[data-foto]").forEach(inp=>inp.onchange=async()=>{const fs=[...(inp.files||[])];inp.value="";if(!fs.length)return;
    const box=o.querySelector("[data-fotos]");fs.forEach(f=>{const im=document.createElement("img");im.src=URL.createObjectURL(f);box.appendChild(im)});
    let cods=[],txt="";for(const f of fs){const r=await cadLeFoto(f,st);cods=cods.concat(r.codigos);txt+="\n"+r.texto}
    const r=cadInterpreta(cods,txt),ach=cadAchaCatalogo(C,r);lido={imeis:[...new Set(lido.imeis.concat(r.imeis))],serial:r.serial||lido.serial,upc:r.upc||lido.upc,partes:[...new Set((lido.partes||[]).concat(r.partes||[]))],sobre:r.sobre||lido.sobre};
    if(lido.imeis[0])$("imei").value=lido.imeis[0];if(lido.imeis[1])$("imei2").value=lido.imeis[1];if(lido.serial)$("serial").value=lido.serial;$("serial").classList.toggle("conferir",r.sobre?!!r.serialDuvida:!!(r.serialTexto&&!cods.some(c=>/^S[A-Z0-9]{10,12}$/.test(c))));if(lido.sobre&&$("estadoId").value!=="24287"){$("estadoId").value="24287";$("bateria").value=""}preenche(ach);
    const falta=[!lido.imeis[0]&&"IMEI",!lido.serial&&"serial",!ach.aparelhoId&&!$("aparelhoId").value&&"modelo",!ach.corId&&!$("corId").value&&"cor",!ach.gbId&&!$("gbId").value&&"memória"].filter(Boolean);
    if(lido.sobre){const nome=[...$("aparelhoId").selectedOptions].map(o=>o.textContent).join(""),gb=[...$("gbId").selectedOptions].map(o=>o.textContent).join("");st((falta.length?"Li "+[$("aparelhoId").value&&nome,$("gbId").value&&gb].filter(Boolean).join(" · ")+". Falta: "+falta.join(", ")+".":"✓ "+nome+" · "+gb+".")+(falta.includes("cor")?" A cor não aparece nessa tela: escolha uma vez e nas próximas iguais eu já preencho.":"")+(lido.imeis.length<2?" IMEI 2 não deu para ler, é opcional.":"")+(r.serialDuvida?" ⚠️ Confira o serial: as leituras deram diferentes.":""));tique();(falta.includes("cor")?$("corId"):$("bateria")).focus();return}
    st(falta.length?`Li ${r.imeis.length?"o IMEI":""}${r.serial?(r.imeis.length?", ":"")+"o serial":""}${r.modelo?" e "+r.modelo.n+" "+r.modelo.tier+" "+r.modelo.cor+" "+r.modelo.mem:""}. Falta: ${falta.join(", ")} — preencha ou tire outra foto mais de perto e reta.`:"✓ Tudo lido. Confira e coloque o custo.");
    if(r.modelo&&!ach.aparelhoId)st(o.querySelector("[data-st]").textContent+` (o modelo "iPhone ${r.modelo.n} ${r.modelo.tier}" ainda não existe no Mercado Fone: peça ao Claude para criar)`);
    if($("serial").classList.contains("conferir"))st(o.querySelector("[data-st]").textContent+" ⚠️ O serial foi lido do texto (pode trocar letra por número): confira com a caixa.");
    tique();$("custo").focus()});
  $("serial").oninput=()=>$("serial").classList.remove("conferir");
  // leitor ao vivo: cada código lido já vai para o campo; depois tenta ler modelo/cor/memória do último quadro
  o.querySelector("[data-scan]").onclick=async()=>{const aoLer=t=>{const r=cadInterpreta([t],"");
      if(r.imeis[0]){if(!lido.imeis.includes(r.imeis[0]))lido.imeis.push(r.imeis[0]);$("imei").value=lido.imeis[0];if(lido.imeis[1])$("imei2").value=lido.imeis[1];return lido.imeis.length>1?"IMEI 2":"IMEI"}
      if(r.serial){lido.serial=r.serial;$("serial").value=r.serial;$("serial").classList.remove("conferir");return "Serial"}
      if(r.upc){lido.upc=r.upc;const a=cadAchaCatalogo(C,r);if(a.aparelhoId)preenche(a);return a.aparelhoId?"Modelo (já conhecido)":"Código da caixa"}
      return null};
    aoLer.completo=()=>lido.imeis.length&&lido.serial&&(lido.upc||$("aparelhoId").value);aoLer.basta=()=>lido.imeis.length>0;
    let quadro=null;try{quadro=await cadEscaneia(aoLer)}catch(e){st(e.message);return}
    if(!$("aparelhoId").value&&quadro){try{const b=await (await fetch(quadro)).blob(),r=await cadLeFoto(b,st),i=cadInterpreta(r.codigos,r.texto);preenche(cadAchaCatalogo(C,i))}catch(_){}}
    const falta=[!$("imei").value&&"IMEI",!$("serial").value&&"serial",!$("aparelhoId").value&&"modelo",!$("corId").value&&"cor",!$("gbId").value&&"memória"].filter(Boolean);
    st(falta.length?"Lido. Falta: "+falta.join(", ")+" — escolha na lista ou escaneie de novo.":"✓ Tudo lido. Confira e coloque o custo.");tique();$("custo").focus()};
  o.querySelector("[data-cad]").onclick=async()=>{const nm=(k,L)=>{const x=(L||[]).find(i=>i.id===+$(k).value);return x?x.nome:""};
    const d={op:"estCadastrar",aparelhoId:+$("aparelhoId").value,aparelhoNome:nm("aparelhoId",C&&C.modelos),gbId:+$("gbId").value,gbNome:nm("gbId",C&&C.gbs),corId:+$("corId").value,corNome:nm("corId",C&&C.cores),estadoId:+$("estadoId").value,bateria:$("bateria").value,
      imei:$("imei").value.replace(/\D/g,""),imei2:$("imei2").value.replace(/\D/g,""),serial:$("serial").value.trim(),custo:num($("custo").value),v1:num($("v1").value),v2:num($("v2").value),upc:lido.upc,partes:lido.partes||[]};Object.assign(d,cadMaisLe(o));
    const mm=modelo();if(!mm)return alert("Escolha o modelo.");
    if(!mm.aparelho){d.qtd=Math.round(num($("qtd").value));if(!d.qtd)return alert("Coloque a quantidade que chegou.");if(mm.qtd==null&&(!d.custo||!d.v1))return alert("Produto novo no estoque: coloque custo e venda 1.");
      }
    else{
    if(!d.gbId||!d.corId)return alert("Escolha memória e cor.");
    const enc=!!(o.querySelector("[data-encomenda]")||{}).checked;if(enc){d.encomenda=true;if(d.imei&&(d.imei.length!==15||!luhnOk(d.imei)))return alert("O IMEI precisa ter 15 números (ou deixe vazio na encomenda).");if(!d.custo||!d.v1)return alert("Coloque o custo e a venda 1.")}else{
    const precisaImei=/IPHONE|CELULAR/i.test(mm.tipo);if(d.imei&&(d.imei.length!==15||!luhnOk(d.imei)))return alert("O IMEI precisa ter 15 números (confira na caixa).");if(precisaImei&&!d.imei)return alert("Coloque o IMEI.");if(!d.imei&&!d.serial)return alert("Coloque o IMEI ou o serial.");
    if(d.estadoId===24287&&!String(d.bateria||"").trim())return alert("Coloque a saúde da bateria.");if(!d.custo||!d.v1)return alert("Coloque o custo e a venda 1.");
    }}
    const bt=o.querySelector("[data-cad]");bt.disabled=true;bt.textContent="Cadastrando…";
    try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      if(S.estoque&&j.produto){const i=S.estoque.findIndex(x=>x.id===j.produto.id);if(i>=0)S.estoque[i]=j.produto;else S.estoque.unshift(j.produto)}if(j.somou&&mm){mm.qtd=j.quantidade}try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}tique();toast(j.somou?"✓ Somado: agora tem "+j.quantidade+" no estoque":j.pendente?"✓ Cadastrado no Miami Phone · vai para o Mercado Fone sozinho quando ele voltar":"✓ Cadastrado no Mercado Fone (nº "+j.id+")");render(true);
      // outra caixa igual: mantém modelo, cor, memória e preços; limpa IMEI, serial e fotos
      o.remove()}
    catch(e){bt.disabled=false;bt.textContent="Cadastrar no Mercado Fone";alert("Não cadastrou:\n\n"+e.message)}}}
/* ---- Estoque: lista para mandar ao dono e o que precisa pedir ---- */
// originais da Apple que nunca podem ficar com menos de 5 (pedido do Paulo, 29/10); o pedido sugerido completa até 10
const ORIGINAIS=[["Adaptador 20W USB-C Apple original",/ADAPTADOR.*APPLE ORIGINAL/],["Cabo USB-C para Lightning Apple original",/CABO USB-C LIGHTNING APPLE ORIGINAL/],["Cabo USB-C (C-C) Apple original",/CABO USB-C APPLE ORIGINAL/]];
const ORIG_MIN=5,ORIG_ALVO=10;
const estDesc=x=>(x.descricao||x.nome||x.aparelhoDescricao||"").toUpperCase();
const estModelo=t=>{const m=/IPHONE\s*(\d{1,2})\s*(PRO\s*MAX|PRO|PLUS|AIR|MINI|E\b)?/i.exec(String(t||""));return m?"iPhone "+m[1]+(m[2]?" "+titCase(m[2].replace(/\s+/g," ")):""):null};
function estPedir(){if(!S.estoque)return null;const disp=S.estoque.filter(x=>x.disponibilidade==="Disponível para venda"),out=[];
  for(const[n,re]of ORIGINAIS){const q=disp.filter(x=>re.test(estDesc(x))).reduce((s,x)=>s+(+x.quantidade||0),0);if(q<ORIG_MIN)out.push({grupo:"Originais Apple",nome:n,tem:q,motivo:`mínimo ${ORIG_MIN}`,pedir:ORIG_ALVO-q})}
  // capinhas e películas: o que vendeu nos últimos 30 dias por modelo; os iPhones que mais saem precisam ter pelo menos 3
  const TIPOS={CAPA:"Capinha",PELICULA:"Película"},estq={},saiu={};
  disp.forEach(x=>{const t=(x.tipoProdutoDescricao||"").toUpperCase(),m=estModelo(estDesc(x));if(TIPOS[t]&&m)estq[t+"|"+m]=(estq[t+"|"+m]||0)+(+x.quantidade||0)});
  const V=S.vendas||[],d30=addDays(TODAY,-30);
  V.filter(r=>r.st==="concluido"&&r.dia>=d30).forEach(r=>{const t=(r.tipo||"").toUpperCase(),m=estModelo(r.nome);if(TIPOS[t]&&m)saiu[t+"|"+m]=(saiu[t+"|"+m]||0)+r.q});
  const top={};V.filter(r=>r.st==="concluido"&&r.iph&&r.dia>=addDays(TODAY,-60)).forEach(r=>{const m=estModelo(r.nome);if(m)top[m]=(top[m]||0)+r.q});
  const topM=Object.keys(top).sort((a,b)=>top[b]-top[a]).slice(0,6);
  const chaves=new Set([...Object.keys(saiu),...topM.flatMap(m=>Object.keys(TIPOS).map(t=>t+"|"+m))]);
  for(const k of chaves){const[t,m]=k.split("|"),v=saiu[k]||0,tem=estq[k]||0,precisa=Math.max(v,topM.includes(m)?3:0);
    if(precisa>=2&&tem<Math.max(2,Math.ceil(precisa/2)))out.push({grupo:"Capinhas e películas que mais saem",nome:TIPOS[t]+" "+m,tem,motivo:v?`saíram ${v} em 30 dias`:"modelo que mais vende",pedir:Math.max(2,precisa-tem)})}
  return out.sort((a,b)=>a.grupo.localeCompare(b.grupo)||a.tem-b.tem)}
function estTextoPedido(P){const g={};P.forEach(x=>(g[x.grupo]=g[x.grupo]||[]).push(x));
  return`*PEDIDO DE REPOSIÇÃO · Miami Place* (${fdate(TODAY)})\n`+Object.entries(g).map(([n,L])=>`\n*${n}*\n`+L.map(x=>`• ${x.nome}: pedir ${x.pedir} (tem ${x.tem})`).join("\n")).join("\n")}
// lista de iPhones para o dono: aparelho, bateria, custo, venda à vista e lucro
/* Copiar laboratório: mesmo jeito do "Copiar estoque", com os iPhones que estão no laboratório (mais antigo primeiro). */
function estTextoLab(){const lab=S.estoque.filter(x=>x.tipoProdutoDescricao==="IPHONE"&&x.disponibilidade==="Laboratório").map(x=>({x,d:daysBetween(x.dataEntrada,TODAY)})).sort((a,b)=>b.d-a.d);
  const fm=n=>{n=Math.round((+n||0)*100)/100;return n.toLocaleString("pt-BR",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})};
  const nome=x=>{const t=titCase(x.aparelhoDescricao||nomeProd(x)).replace(/^Iphone/i,"iPhone"),gb=x.gbDescricao&&!new RegExp(x.gbDescricao,"i").test(t)?" "+x.gbDescricao:"",cor=x.corDescricao?" "+titCase(x.corDescricao):"";return t+gb+cor};
  const sit=d=>d>14?"🔴 cobrar hoje":d>7?"🟡 atrasado":"🟢 no prazo";
  const cab="🔧 LABORATÓRIO MIAMI PLACE – "+TODAY.slice(8,10)+"/"+TODAY.slice(5,7);
  if(!lab.length)return cab+"\n\nNenhum aparelho no laboratório.";
  const c=lab.reduce((s,{x})=>s+(+x.valorCusto||0),0);
  return cab+" ("+lab.length+")\n\n"+lab.map(({x,d})=>nome(x)+(x.saudeBateria?" – bateria "+x.saudeBateria+"%":"")+"\n"+d+(d===1?" dia":" dias")+" · "+sit(d)+"\nIMEI: "+(x.imei||"não cadastrado")+" | Serial: "+(x.serialNumber||"não cadastrado")+"\nCusto: "+fm(x.valorCusto)+" | À vista: "+fm(x.valorVenda)).join("\n\n")+"\n\n💰 CUSTO PARADO NO LABORATÓRIO\n"+fm(c)}
function estTextoDono(){const disp=S.estoque.filter(x=>x.disponibilidade==="Disponível para venda"),lac=disp.filter(ehLacrado),semi=disp.filter(x=>x.tipoProdutoDescricao==="IPHONE"&&!ehLacrado(x));
  const fm=n=>{n=Math.round((+n||0)*100)/100;return n.toLocaleString("pt-BR",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})};
  const rank=x=>{const m=/(\d{1,2})\s*(PRO\s*MAX|PRO|PLUS|MAX|MINI|E\b)?/i.exec(nomeProd(x));return m?+m[1]*10+(/MAX/i.test(m[2]||"")?3:/PRO/i.test(m[2]||"")?2:/PLUS/i.test(m[2]||"")?1:0):0};
  const grupo=x=>/IPHONE/i.test(x.tipoProdutoDescricao)?0:/IPAD/i.test(x.tipoProdutoDescricao)?1:2;
  const ord=L=>L.slice().sort((a,b)=>grupo(a)-grupo(b)||(grupo(a)===0?rank(b)-rank(a):0)||(+b.valorVenda||0)-(+a.valorVenda||0));
  const nome=x=>{const t=titCase(nomeProd(x)).replace(/^Iphone/i,"iPhone").replace(/^Ipad/i,"iPad"),gb=x.gbDescricao&&!new RegExp(x.gbDescricao,"i").test(t)?" "+x.gbDescricao:"",cor=x.corDescricao?" "+titCase(x.corDescricao):"";return t+gb+cor};
  const linha=(x,semi)=>{const c=+x.valorCusto||0,v=+x.valorVenda||0;return nome(x)+(semi&&x.saudeBateria?" – bateria "+x.saudeBateria+"%":!semi&&/IPAD/i.test(x.tipoProdutoDescricao)?" (lacrado)":"")+"\nCusto: "+fm(c)+" | À vista: "+fm(v)+" | Lucro: "+fm(v-c)};
  const soma=L=>L.reduce((s,x)=>({c:s.c+(+x.valorCusto||0)*(/IPHONE|IPAD/i.test(x.tipoProdutoDescricao)?1:Math.max(1,+x.quantidade||1)),v:s.v+(+x.valorVenda||0)*(/IPHONE|IPAD/i.test(x.tipoProdutoDescricao)?1:Math.max(1,+x.quantidade||1))}),{c:0,v:0});
  const tl=soma(lac),ts=soma(semi),tot=n=>"Custo: "+fm(n.c)+" | À vista: "+fm(n.v)+" | Lucro: "+fm(n.v-n.c),nIph=L=>L.filter(x=>x.tipoProdutoDescricao==="IPHONE").length;
  return "📦 ESTOQUE MIAMI PLACE – "+TODAY.slice(8,10)+"/"+TODAY.slice(5,7)+"\n\n🔒 iPHONES LACRADOS ("+nIph(lac)+")\n\n"+ord(lac).map(x=>linha(x,false)).join("\n\n")+"\n\nTOTAL LACRADOS\n"+tot(tl)+
    "\n\n📱 iPHONES SEMINOVOS ("+semi.length+")\n\n"+ord(semi).map(x=>linha(x,true)).join("\n\n")+"\n\nTOTAL SEMINOVOS\n"+tot(ts)+"\n\n💰 TOTAL GERAL\n"+tot({c:tl.c+ts.c,v:tl.v+ts.v})}
function vendEstoque(){const all=S.estoque,ip=all.filter(x=>x.tipoProdutoDescricao==="IPHONE"),disp=ip.filter(x=>x.disponibilidade==="Disponível para venda"),lacr=disp.filter(x=>ehLacrado(x));
  const acc=all.filter(x=>x.tipoProdutoDescricao!=="IPHONE"&&x.disponibilidade==="Disponível para venda"&&!/ASSIST/i.test(x.tipoProdutoDescricao||"")&&(+x.quantidade||0)>0),f=S.vEstF||"iphone",q=(S.vEstQ||"").toLowerCase();
  const bate=x=>!q||(nomeProd(x)+" "+(x.gbDescricao||"")+" "+(x.corDescricao||"")).toLowerCase().includes(q);
  const linha=x=>{const d=daysBetween(x.dataEntrada||TODAY,TODAY);return`<tr><td class="estcel"><span class="estnome"><b>${esc(nomeProd(x))}</b> ${esc(x.gbDescricao||"")} <span class="muted">${esc((x.corDescricao||"").toLowerCase())}${x.saudeBateria?" · bat "+x.saudeBateria+"%":""}</span></span></td><td>${x.estadoProdutoDescricao==="NOVO"?"Lacrado":"Seminovo"}</td><td class="n">${d}</td><td class="n">${brl(+x.valorVenda||0)}</td><td class="n">${x.valorVenda2?brl(x.valorVenda2):"—"}</td></tr>`};
  return`<div class="vh"><div><div class="eyebrow">Estoque</div><h2>O que tem para vender</h2></div></div>
  <div class="grid g4 kpi2">${kpi("iPhones à venda",disp.length,"seminovos e lacrados")}${kpi("Lacrados",lacr.length,"linha Apple")}${kpi("Acessórios",num(acc.reduce((s,x)=>s+(+x.quantidade||0),0)),acc.length+" produtos")}</div>
  <div class="seg" style="margin:4px 0 10px">${[["iphone","iPhones"],["acc","Acessórios"]].map(([k,n])=>`<button type="button" data-vestf="${k}" aria-pressed="${f===k}">${n}</button>`).join("")}</div>
  <input id="vEstQ" type="search" autocomplete="off" placeholder="🔎 Buscar: 15 pro, 256, azul…" value="${esc(S.vEstQ||"")}" style="margin-bottom:10px">
  ${f==="iphone"?`<div class="tw"><table><thead><tr><th>Aparelho</th><th>Estado</th><th class="n">Dias</th><th class="n">À vista</th><th class="n">Parcelado</th></tr></thead><tbody>
   ${[["🔒 Lacrados (linha Apple)",lacr.filter(bate)],["📱 Seminovos",disp.filter(x=>!ehLacrado(x)).filter(bate)]].map(([tt,LL])=>`<tr class="secrow"><td colspan="5"><b>${tt} (${LL.length})</b></td></tr>`+LL.slice().sort((a,b)=>(+a.valorVenda||0)-(+b.valorVenda||0)).map(linha).join("")).join("")}</tbody></table></div>`
  :`<div class="tw"><table><thead><tr><th>Produto</th><th class="n">Qtd</th><th class="n">Preço</th></tr></thead><tbody>${acc.filter(bate).sort((a,b)=>nomeProd(a).localeCompare(nomeProd(b))).map(x=>`<tr><td>${esc(nomeProd(x))} <span class="muted">${esc((x.corDescricao||"").toLowerCase())}</span></td><td class="n">${num(+x.quantidade||0)}</td><td class="n">${brl(+x.valorVenda||0)}</td></tr>`).join("")||'<tr><td colspan="3" class="muted">Nada encontrado.</td></tr>'}</tbody></table></div>`}`}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-vestf]");if(!b)return;S.vEstF=b.dataset.vestf;tique();render()});
document.addEventListener("input",e=>{if(e.target&&e.target.id==="vEstQ"){S.vEstQ=e.target.value;clearTimeout(S._vEstT);S._vEstT=setTimeout(()=>{const p=e.target.selectionStart;render();const i=document.getElementById("vEstQ");if(i){i.focus();try{i.setSelectionRange(p,p)}catch(_){}}},250)}});
VIEWS.estoque=()=>{if(!S.estoque)return srcErr(S.estoqueErr)+loadingCard();if(mpEhVendApp())return vendEstoque();
  if(S.accLinha)return accDetalhe(S.estoque.filter(x=>x.tipoProdutoDescricao!=="IPHONE"&&x.disponibilidade==="Disponível para venda"&&!/ASSIST/i.test(x.tipoProdutoDescricao||"")));
  const all=S.estoque,ip=all.filter(x=>x.tipoProdutoDescricao==="IPHONE"),lacr=all.filter(ehLacrado);const disp=ip.filter(x=>x.disponibilidade==="Disponível para venda"),lab=ip.filter(x=>x.disponibilidade==="Laboratório");
  const acc=all.filter(x=>x.tipoProdutoDescricao!=="IPHONE"&&x.disponibilidade==="Disponível para venda"&&!/ASSIST/i.test(x.tipoProdutoDescricao||""));
  const cIph=disp.reduce((s,x)=>s+(+x.valorCusto||0),0),cLab=lab.reduce((s,x)=>s+(+x.valorCusto||0),0),cAcc=acc.reduce((s,x)=>s+(+x.valorCusto||0)*(+x.quantidade||0),0);
  const vIph=disp.reduce((s,x)=>s+(+x.valorVenda||0),0);
  const sold=S.vendas?S.vendas.filter(r=>r.st==="concluido"&&r.iph&&r.dia>=addDays(TODAY,-60)):[];const giro=sold.length?sold.reduce((s,r)=>s+Math.max(0,daysBetween(r.entrada||r.dia,r.dia)),0)/sold.length:NaN;
  const sem=d=>d<=30?"d-g":d<=60?"d-y":"d-r";
  const grupos={};acc.forEach(x=>{const k=linhaAcc(x);const g=grupos[k]||(grupos[k]={k,q:0,c:0,v:0,itens:0,old:0});g.q+=+x.quantidade||0;g.c+=(+x.valorCusto||0)*(+x.quantidade||0);g.v+=(+x.valorVenda||0)*(+x.quantidade||0);g.itens++;g.old=Math.max(g.old,daysBetween(x.dataEntrada||TODAY,TODAY))});
  const G=Object.values(grupos).sort((a,b)=>b.c-a.c);
  {const A=acc.filter(ehAmet);if(A.length)G.unshift({k:AMET,q:A.reduce((s,x)=>s+(+x.quantidade||0),0),c:A.reduce((s,x)=>s+(+x.valorCusto||0)*(+x.quantidade||0),0),v:A.reduce((s,x)=>s+(+x.valorVenda||0)*(+x.quantidade||0),0),itens:A.length,old:Math.max(...A.map(x=>daysBetween(x.dataEntrada||TODAY,TODAY))),amet:true})}
  const f=S.estF,P=estPedir();
  return`<div class="vh"><div><div class="eyebrow">Estoque · ao vivo do Mercado Fone</div><h2>Quanto dinheiro está na loja</h2></div><div class="row" style="gap:6px;flex-wrap:nowrap"><button class="sm" data-act="imeiCheca" aria-label="Checar IMEI">🔍 IMEI</button><button class="sm" data-act="estCadastro">📷 Cadastrar</button><button class="pri sm" data-act="copiaEstoque">${S.estF==="lab"?"Copiar laboratório":"Copiar estoque"}</button></div></div>
  ${srcErr(S.estoqueErr)}
  ${P&&P.length&&f!=="pedir"?`<button class="pedbanner" data-estf="pedir"><b>⚠️ ${P.length} ${P.length===1?"item precisa":"itens precisam"} de pedido</b><span>Toque para ver a lista ›</span></button>`:""}
  <div class="grid g4 kpi2">${kpi("iPhones à venda",disp.length,`custo ${kbrl(cIph)} · tabela ${kbrl(vIph)}`,disp.length<10?"warn":"")}${kpi("No laboratório",lab.length,"custo parado "+kbrl(cLab),lab.length?"warn":"")}${kpi("Acessórios",num(acc.reduce((s,x)=>s+(+x.quantidade||0),0))+" un.","custo "+kbrl(cAcc))}${kpi("Capital total",kbrl(cIph+cLab+cAcc),isFinite(giro)?`iPhone leva em média ${Math.round(giro)} dias para vender`:"")}</div>
  ${lseg("estf",[["iphone","iPhones"],["lab","Laboratório"],["acc","Acessórios"],["pedir","Pedir"+(P&&P.length?" ("+P.length+")":"")]],f,"data-estf")}
  ${f==="iphone"?`<div class="tw"><table><thead><tr><th>Aparelho</th><th>Estado</th><th class="n">Dias</th><th class="n">Custo</th><th class="n">À vista</th><th class="n">Parcelado</th><th class="n">Piso</th><th class="n">Lucro na tabela</th><th class="n">Desconto possível</th></tr></thead><tbody>
   ${[["🔒 Lacrados (linha Apple)",lacr],["📱 Seminovos",disp.filter(x=>!ehLacrado(x))]].map(([tt,LL])=>`<tr class="secrow"><td colspan="9"><b>${tt} (${LL.length})</b></td></tr>`+LL.map(x=>({x,d:daysBetween(x.dataEntrada,TODAY)})).sort((a,b)=>b.d-a.d).map(({x,d})=>{const c=+x.valorCusto||0,v=+x.valorVenda||0,p=piso(c,x.estadoProdutoDescricao);return`<tr><td class="estcel"><div class="estlinha"><span class="estnome"><span class="dot ${sem(d)}"></span><b>${esc(nomeProd(x))}</b> ${esc(x.gbDescricao||"")} <span class="muted">${esc((x.corDescricao||"").toLowerCase())}${x.saudeBateria?" · bat "+x.saudeBateria+"%":""} · cód ${x.id}</span></span><div class="estacoes"><button type="button" class="ghost sm" data-estsit="${x.id}|2" title="Mandar para o laboratório">🔧 Lab</button><button type="button" class="ghost sm" data-estedit="${x.id}">✎</button></div></div></td><td>${x.estadoProdutoDescricao==="NOVO"?"Lacrado":"Seminovo"}</td><td class="n">${d}</td><td class="n">${brl(c)}</td><td class="n">${brl(v)}</td><td class="n">${x.valorVenda2?brl(x.valorVenda2):'<span class="c-bad">falta</span>'}</td><td class="n">${brl(p)}</td><td class="n">${brl(v-c)} <span class="muted">${pct(v?(v-c)/v:0,0)}</span></td><td class="n ${v<p?"c-bad":""}">${v<p?"abaixo do piso":brl(v-p)}</td></tr>`}).join("")).join("")}
   </tbody></table></div><div class="small muted"><span class="dot d-g"></span>até 30 dias <span class="dot d-y" style="margin-left:10px"></span>31 a 60 <span class="dot d-r" style="margin-left:10px"></span>mais de 60 · Piso = lacrado 12% de margem · seminovo R$ 800 de lucro.</div>
   <div class="card"><h3>Regra de giro</h3><div class="small">30 dias: entra como oferta do dia · 45 dias: pode descer até o piso · 60 dias: você decide (preço de custo, troca ou devolução). Aparelho parado é dinheiro que não volta.</div></div>`:""}
  ${f==="lab"?(lab.length?`<div class="tw"><table><thead><tr><th>Aparelho</th><th class="n">Dias</th><th class="n">Custo</th><th class="n">Preço cadastrado</th><th>Situação</th></tr></thead><tbody>${lab.map(x=>({x,d:daysBetween(x.dataEntrada,TODAY)})).sort((a,b)=>b.d-a.d).map(({x,d})=>`<tr><td class="estcel"><div class="estlinha estlablin"><span class="estnome"><span class="dot ${d>14?"d-r":d>7?"d-y":"d-g"}"></span><b>${esc(x.aparelhoDescricao)}</b> ${esc(x.gbDescricao||"")} <span class="muted">${esc((x.corDescricao||"").toLowerCase())}${x.saudeBateria?" · bat "+x.saudeBateria+"%":""} · cód ${x.id}</span></span><div class="small muted estlabid">IMEI ${esc(x.imei||"não cadastrado")} · Serial ${esc(x.serialNumber||"não cadastrado")}</div><div class="estacoes"><button type="button" class="pri sm" data-estsit="${x.id}|1">✓ Disponível</button><button type="button" class="ghost sm" data-estedit="${x.id}">✎ Editar</button></div></div></td><td class="n">${d}</td><td class="n">${brl(+x.valorCusto||0)}</td><td class="n">${brl(+x.valorVenda||0)}</td><td>${d>14?'<span class="chip c-bad">cobrar hoje</span>':d>7?'<span class="chip c-warn">atrasado</span>':'<span class="chip c-good">no prazo</span>'}</td></tr>`).join("")}</tbody></table></div><div class="small muted">Meta: nenhum aparelho mais de 7 dias no laboratório. Voltou do conserto? Toque em ✓ Disponível e ele volta para a venda.</div>`:`<div class="empty">Nenhum aparelho no laboratório.</div>`):""}
  ${f==="acc"?`<div class="card"><div class="row sp"><h3>Mexer nos produtos</h3><button type="button" class="pri sm" data-prodnovo="">+ Criar produto</button></div><input id="accBusca" type="search" autocomplete="off" placeholder="🔎 Buscar: capa 17, película, cabo…" value="${esc(S.accQ)}"><div id="accRes">${accResHTML()}</div></div><div class="tw"><table><thead><tr><th>Linha</th><th class="n">Itens</th><th class="n">Unidades</th><th class="n">Custo parado</th><th class="n">Valor de venda</th><th class="n">Mais antigo</th><th>Situação</th><th class="acclixotd"></th></tr></thead><tbody>${G.map(g=>`<tr class="acclin${g.amet?" amet":""}" data-accabre="${esc(g.k)}"><td><b>${esc(g.k)}</b> <span class="c-info">›</span></td><td class="n">${g.itens}</td><td class="n">${num(g.q)}</td><td class="n">${brl(g.c)}</td><td class="n">${brl(g.v)}</td><td class="n">${g.old} dias</td><td>${g.old>180&&g.q>=20?'<span class="chip c-bad">queimar</span>':g.old>90?'<span class="chip c-warn">lento</span>':'<span class="chip c-good">ok</span>'}</td><td class="acclixotd"><button type="button" class="ghost sm acclixo" data-lixolinha="${esc(g.k)}" aria-label="Apagar a categoria ${esc(g.k)}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button></td></tr>`).join("")}</tbody></table></div>
   <div class="small muted">Linhas marcadas para queimar entram no projeto <a href="#projeto-capas">Queima de capas</a>.</div>`:""}
  ${f==="pedir"?(P&&P.length?`<div class="card"><div class="row sp"><h3>O que precisa pedir</h3><button class="pri sm" data-act="copiaPedido">Copiar pedido</button></div>
   ${[...new Set(P.map(x=>x.grupo))].map(g=>`<h3>${esc(g)}</h3>${P.filter(x=>x.grupo===g).map(x=>`<div class="item"><div class="row sp"><b>${esc(x.nome)}</b><span class="mono ${x.tem?"c-warn":"c-bad"}">tem ${x.tem}</span></div><span class="small muted">${esc(x.motivo)} · pedir ${x.pedir}</span></div>`).join("")}`).join("")}</div>
   <div class="small muted">Originais Apple: mínimo ${ORIG_MIN} de cada. Capinhas e películas: conta o que saiu nos últimos 30 dias e os 6 iPhones que mais vendem.</div>`:`<div class="empty">Nada para pedir agora. ✓</div>`):""}`};

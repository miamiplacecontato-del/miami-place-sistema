/* ============ CALCULADORA ============ */
S.calc={item:"",estado:"SEMINOVO",preco:"",custo:"",entrada:"",usado:"",revenda:"",forma:"12",acrescimo:"repassar"};
// 16/11: 12x passou a receber 0,90 (taxa 10%). Tabelas salvas antes (taxasV 3) ganham o 12x novo; salvar de novo grava como v4.
function taxas(){const v=(S.cfg&&S.cfg.taxasV)||0,t=Object.assign({},TAXAS_PAD,(v>=3&&S.cfg.taxas)||{});if(v<4)t["12"]=TAXAS_PAD["12"];return t}
/* orçamento de produto fora do estoque: só os nomes (o preço é digitado) */
const CAT_ORC=["Mac mini M6 16/256GB","Mac mini M4 16/256GB","Mac mini M4 24/512GB","iPhone 18 Pro Max 256GB","iPhone 18 Pro Max 1TB","iPhone 18 Pro 256GB","iPhone 18 Pro 512GB","iPhone 17 Pro Max 256GB","iPhone 17 Pro Max 512GB","iPhone 17 Pro Max 2TB","iPhone 17 Pro 512GB","iPhone 17 Air 256GB","iPhone 17 Air 512GB","iPhone 16 Pro Max 256GB","iPhone 14 512GB CPO","iPhone 13 256GB CPO","Apple Watch S9 45mm","Apple Watch SE 2 44mm","Garmin FR 170","Garmin 165","Garmin Vivoactive 5","Garmin Vivoactive 6","Garmin FR 570","Garmin FR 965","Garmin FR 970","Google Fitbit Air","iPad 11 128GB Wi-Fi","iPad 11 256GB Wi-Fi","iPad mini 6 256GB","iPad mini 7 A17 128GB","iPad Air M4 11\" 256GB Wi-Fi","iPad Air M3 13\" 128GB","iPad Air M3 11\" 256GB","iPad Pro M5 11\" 256GB","iPad Pro M4 13\" 256GB Wi-Fi + Cellular","MacBook Neo 13\" 8/256GB","MacBook Neo 13\" 8/512GB Touch ID","MacBook Air M5 13\" 16/512GB","MacBook Air M5 13\" 24/1TB","MacBook Air M5 15\" 16/512GB","MacBook Air M4 15\" 16/512GB","MacBook Air M4 15\" 24/512GB","MacBook Pro M5 14\" 24/1TB","MacBook Pro M5 Pro 16\" 48/1TB (sem caixa)","MacBook Pro M5 Max 16\" 36/2TB","MacBook Pro M4 Pro 16\" 24/512GB","AirPods Max USB-C 2024","AirPods 5","AirPods 5 com estojo de carregamento","AirPods 4 ANC","AirPods Pro 3","Magic Trackpad","Magic Mouse 2","Magic Mouse 3 USB-C","Magic Keyboard com Touch ID","Magic Keyboard numérico com Touch ID","Teclado iPad Air M3/M4 11\"","Teclado iPad Pro M4/M5 11\"","Apple Pencil USB-C","Apple Pencil 2","Apple Pencil 1 com adaptador"];
// todos os iPhones com os armazenamentos de fábrica (orçamento de aparelho fora do estoque)
const IPH_GB={"11":"64,128,256","11 Pro":"64,256,512","11 Pro Max":"64,256,512","12 mini":"64,128,256","12":"64,128,256","12 Pro":"128,256,512","12 Pro Max":"128,256,512","13 mini":"128,256,512","13":"128,256,512","13 Pro":"128,256,512,1TB","13 Pro Max":"128,256,512,1TB","14":"128,256,512","14 Plus":"128,256,512","14 Pro":"128,256,512,1TB","14 Pro Max":"128,256,512,1TB","15":"128,256,512","15 Plus":"128,256,512","15 Pro":"128,256,512,1TB","15 Pro Max":"256,512,1TB","16e":"128,256,512","16":"128,256,512","16 Plus":"128,256,512","16 Pro":"128,256,512,1TB","16 Pro Max":"256,512,1TB","17":"256,512","17 Air":"256,512,1TB","17 Pro":"256,512,1TB","17 Pro Max":"256,512,1TB,2TB","18 Pro":"256,512,1TB","18 Pro Max":"256,512,1TB,2TB"};
const CAT_ORC_IPH=Object.entries(IPH_GB).flatMap(([m,g])=>g.split(",").map(x=>"iPhone "+m+" "+(/TB$/.test(x)?x:x+"GB")));
S.calcB={est:"",orc:""};
const calcDisp=()=>(S.estoque||[]).filter(x=>x.tipoProdutoDescricao==="IPHONE"&&x.disponibilidade==="Disponível para venda");
const calcNorm=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const calcBate=(texto,q)=>{const n=calcNorm(texto);return calcNorm(q).split(/\s+/).filter(Boolean).every(p=>n.includes(p))};
function calcRes(tipo){const q=(S.calcB[tipo]||"").trim();if(!q)return"";
  if(tipo==="est"){const L=calcDisp().filter(x=>calcBate(x.aparelhoDescricao+" "+(x.gbDescricao||"")+" "+(x.corDescricao||"")+" "+(x.estadoProdutoDescricao||""),q)).slice(0,8);
    const TV=valRes(q,6);return L.length?L.map(x=>`<button type="button" data-calcest="${x.id}">${esc(x.aparelhoDescricao+" "+(x.gbDescricao||"")+" "+(x.corDescricao||"").toLowerCase())}<small>${brl(+x.valorVenda||0)}</small></button>`).join(""):'<div class="small muted">Nada no estoque com esse nome'+(TV?' — da tabela de valores:':'.')+'</div>'+TV}
  const CAT=[...new Set(CAT_ORC_IPH.concat(CAT_ORC))],L=CAT.filter(n=>calcBate(n,q)).slice(0,14),exato=CAT.some(n=>calcNorm(n)===calcNorm(q));
  return valRes(q,10)+L.map(n=>`<button type="button" data-calcorc="${esc(n)}">${esc(n)}</button>`).join("")+(exato?"":`<button type="button" data-calcorc="${esc(q)}">Usar "${esc(q)}"</button>`)}
document.addEventListener("input",e=>{const i=e.target;const tipo=i&&i.dataset&&i.dataset.calcbusca;if(!tipo)return;S.calcB[tipo]=i.value;const r=document.getElementById(tipo==="est"?"cResEst":"cResOrc");if(r)r.innerHTML=calcRes(tipo)});
document.addEventListener("click",e=>{const t=e.target;if(!t.closest)return;const a=t.closest("[data-calcest]"),b=t.closest("[data-calcorc]"),c=t.closest("[data-calctira]");if(!a&&!b&&!c)return;e.preventDefault();e.stopPropagation();const C=S.calc;
  C.val=null;if(a){C.item=a.dataset.calcest;C.nome="";C.preco="";C.custo=""}else if(b){C.nome=b.dataset.calcorc;C.item="";C.preco="";C.custo="";C.estado="NOVO"}else{C.item="";C.nome=""}
  S.calcB={est:"",orc:""};renderNow()},true);
// modelo da mensagem da calculadora (padrão da loja; editável em "✎ Editar modelo" e salvo para todos)
const IPHONES_TODOS=["iPhone 7","iPhone 7 Plus","iPhone 8","iPhone 8 Plus","iPhone X","iPhone XR","iPhone XS","iPhone XS Max","iPhone SE (2ª geração)","iPhone SE (3ª geração)","iPhone 11","iPhone 11 Pro","iPhone 11 Pro Max","iPhone 12 mini","iPhone 12","iPhone 12 Pro","iPhone 12 Pro Max","iPhone 13 mini","iPhone 13","iPhone 13 Pro","iPhone 13 Pro Max","iPhone 14","iPhone 14 Plus","iPhone 14 Pro","iPhone 14 Pro Max","iPhone 15","iPhone 15 Plus","iPhone 15 Pro","iPhone 15 Pro Max","iPhone 16e","iPhone 16","iPhone 16 Plus","iPhone 16 Pro","iPhone 16 Pro Max","iPhone 17","iPhone Air","iPhone 17 Pro","iPhone 17 Pro Max"],GBS_TODOS=["64GB","128GB","256GB","512GB","1TB","2TB"];
const CALC_MODELO="📱 {aparelho}\n{pagamento}\nMiami Place · Serramar Shopping";
const CALC_VARS=[["aparelho","iPhone 15 128GB azul"],["pagamento","linha pronta: à vista, débito ou 12x de R$ …"],["parcelas","12x"],["valor_parcela","R$ 450,00"],["a_vista","preço à vista"],["total","total que o cliente paga"],["entrada","entrada em dinheiro/Pix"],["troca","valor do iPhone na troca"],["cartao","valor no cartão"]];
// linha com marcação vazia (ex.: {entrada} quando não tem entrada) some da mensagem
function calcTrocaNome(C){return[C.trModelo,C.trGb,C.trCor].map(x=>String(x||"").trim()).filter(Boolean).join(" ")}
function calcMensagem(v){const t=(S.cfg&&S.cfg.calcModelo)||CALC_MODELO;return t.split("\n").filter(l=>!(l.match(/\{(\w+)\}/g)||[]).some(m=>{const k=m.slice(1,-1);return k in v&&!v[k]})).map(l=>l.replace(/\{(\w+)\}/g,(m,k)=>k in v?v[k]:m)).join("\n").trim()}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-calcvar]");if(!b)return;e.preventDefault();const ta=document.getElementById("calcModeloTa");if(!ta)return;const s=ta.selectionStart??ta.value.length,f=ta.selectionEnd??s,x="{"+b.dataset.calcvar+"}";ta.value=ta.value.slice(0,s)+x+ta.value.slice(f);ta.focus();ta.setSelectionRange(s+x.length,s+x.length)},true);
const CALC_PERTO=150; // até R$ 150 acima do piso = amarelo (perto do limite)
VIEWS.calc=()=>{const C=S.calc;const T=taxas();const disp=calcDisp();
  const it=disp.find(x=>String(x.id)===C.item);const precoCheio=+C.preco||(it?+it.valorVenda:0),dsc=Math.min(precoCheio,calcDescVal(C.desconto,precoCheio)),preco=precoCheio-dsc,custo=+C.custo||(it?+it.valorCusto:0);
  const ent=+C.entrada||0,us=+C.usado||0,rev=+C.revenda||0;const forma=C.forma;const t=forma==="vista"?0:(forma==="debito"?T.debito:T[forma]||0)/100;const nP=+forma||1;
  const est=it?it.estadoProdutoDescricao:C.estado;const pisoR=custo?piso(custo,est):0;
  // repassar: Pix/dinheiro de entrada sai antes da taxa; o iPhone da troca sai DEPOIS da taxa (a taxa vale sobre o valor cheio)
  const restoVista=Math.max(0,preco-ent-us),cartaoTroca=t1=>Math.max(0,(preco-ent)/(1-t1)-us);const cartaoCli=forma==="vista"?restoVista:(C.acrescimo==="repassar"?cartaoTroca(t):restoVista);
  const recebido=ent+us+cartaoCli*(1-t);const lucro=recebido-custo;const marg=recebido?lucro/recebido:0;const totalCli=ent+us+cartaoCli;
  const okP=custo&&recebido>=pisoR;const minCli=custo?(forma==="vista"?Math.max(0,pisoR-ent-us):Math.max(0,(pisoR-ent-us)/(1-t))):0;
  const lucUs=rev?rev-us:NaN;const pisoUs=us?us+800:0;
  // mensagem pelo modelo salvo (Editar modelo): as marcações {..} trocam pelos valores da conta
  const cv={aparelho:it?(it.aparelhoDescricao+" "+(it.gbDescricao||"")+" "+((it.corDescricao||"").toLowerCase())).trim():(C.nome||"iPhone"),
    pagamento:[us?`🔄 Entrada: ${calcTrocaNome(C)||"seu iPhone usado"}`:"",ent?`💵 Entrada: ${brl(ent,2)}`:"",(forma==="vista"?"✅ ":"💳 ")+(us||ent?"RESTANTE: ":"")+(forma==="vista"?`À vista ${brl(cartaoCli,2)}`:forma==="debito"?"No débito "+brl(cartaoCli,2):nP+"x de "+brl(cartaoCli/nP,2)+" sem juros")].filter(Boolean).join("\n"),troca_aparelho:us?calcTrocaNome(C):"",
    parcelas:forma==="vista"||forma==="debito"?"":nP+"x",valor_parcela:forma==="vista"||forma==="debito"?"":brl(cartaoCli/nP,2),a_vista:brl(preco,2),
    total:brl(ent+cartaoCli,2),entrada:ent?brl(ent,2):"",troca:us?brl(us,2):"",cartao:forma==="vista"?"":brl(cartaoCli,2)};
  const msg=preco?calcMensagem(cv):"";
  const simParc=restoVista>0?`<div class="card"><h3>Todas as parcelas <small>${us?"taxa sobre "+brl(preco-ent,2)+", menos "+brl(us,2)+" do usado":"para receber "+brl(restoVista,2)+" à vista"}</small></h3><div class="tw"><table class="tparc"><thead><tr><th>Forma</th><th class="n">Taxa</th><th class="n">Cliente paga</th><th class="n">Parcela</th></tr></thead><tbody><tr><td>Pix</td><td class="n">0%</td><td class="n">${brl(restoVista,2)}</td><td class="n">—</td></tr><tr><td>Débito</td><td class="n">${String(T.debito).replace(".",",")}%</td><td class="n">${brl(cartaoTroca(T.debito/100),2)}</td><td class="n">—</td></tr>${Array.from({length:21},(_,i)=>i+1).map(n=>{const tt=cartaoTroca(T[n]/100);return`<tr><td>${n}x</td><td class="n">${String(T[n]).replace(".",",")}%</td><td class="n">${brl(tt,2)}</td><td class="n">${brl(tt/n,2)}</td></tr>`}).join("")}</tbody></table></div></div>`:"";
  return`<div class="vh"><div><div class="eyebrow">Calculadora de venda e troca</div><h2>Quanto sobra em cada condição</h2></div></div>
  <div class="grid g2"><div class="card"><h3>1. Aparelho</h3>
   ${it||C.nome?`<div class="calcsel"><span>${esc(it?it.aparelhoDescricao+" "+(it.gbDescricao||"")+" "+(it.corDescricao||"").toLowerCase():C.nome)}</span><button type="button" data-calctira aria-label="Tirar produto">✕</button></div>`:""}
   <label class="f">Pesquisar iPhone no estoque<input data-calcbusca="est" type="search" autocomplete="off" placeholder="🔎 iPhone 15, 256, azul…" value="${esc(S.calcB.est)}"></label><div class="calcres" id="cResEst" data-noswipe>${calcRes("est")}</div>
   <label class="f">Pesquisar produto para orçamento<input data-calcbusca="orc" type="search" autocomplete="off" placeholder="🔎 MacBook, iPad, Apple Watch…" value="${esc(S.calcB.orc)}"></label><div class="calcres" id="cResOrc" data-noswipe>${calcRes("orc")}</div>
   <div class="grid g2"><label class="f">Preço à vista (R$)<input id="cPreco" type="number" value="${C.preco||(it?it.valorVenda:"")}"></label>${mpEhVendApp()?"":`<label class="f">Custo (R$)<input id="cCusto" type="number" value="${C.custo||(it?it.valorCusto:"")}"></label>`}</div>
   ${!it&&C.val?valAviso(C.val):""}${it?"":`<label class="f">Estado<select id="cEst"><option value="SEMINOVO" ${C.estado!=="NOVO"?"selected":""}>Seminovo (mín. R$ 800 de lucro)</option><option value="NOVO" ${C.estado==="NOVO"?"selected":""}>Lacrado (mín. 12% de margem)</option></select></label>`}
   <h3>2. Pagamento</h3>
   <div class="grid g2"><label class="f">Entrada em dinheiro/Pix (R$)<input id="cEnt" type="number" value="${esc(C.entrada)}"></label><label class="f">Desconto (R$ ou %)<input id="cDesc" type="text" inputmode="decimal" value="${esc(C.desconto||"")}" placeholder="Ex.: 200 ou 10%" autocomplete="off"><span class="calcdescchips">${["5%","10%","15%"].map(p=>`<button type="button" ${String(C.desconto||"").replace(/\s/g,"")===p&&forma==="vista"?`class="on" aria-pressed="true" style="background:${document.documentElement.classList.contains("mpdiana")?"#E5B94F;color:#15151B;-webkit-text-fill-color:#15151B;border-color:#E5B94F":"#123cc0;color:#fff;-webkit-text-fill-color:#fff;border-color:#123cc0"}"`:""} data-calcdesc="${p}">${p} no Pix</button>`).join("")}${C.desconto?`<button type="button" data-calcdesc="">✕</button>`:""}</span>${/%/.test(C.desconto||"")&&precoCheio?`<small class="calcdescinfo">${esc(String(C.desconto).trim())} de ${brl(precoCheio,2)} = <b>${brl(dsc,2)}</b> de desconto · fica <b>${brl(preco,2)}</b></small>`:""}</label>
   <label class="f">Forma do restante<select id="cForma"><option value="vista" ${forma==="vista"?"selected":""}>À vista (Pix/dinheiro)</option><option value="debito" ${forma==="debito"?"selected":""}>Débito (${T.debito}%)</option>${Array.from({length:21},(_,i)=>i+1).map(n=>`<option value="${n}" ${forma===String(n)?"selected":""}>Crédito ${n}x (${T[n]}%)</option>`).join("")}</select></label></div>
   <label class="f">Taxa da maquininha<select id="cAcr"><option value="repassar" ${C.acrescimo==="repassar"?"selected":""}>Repassar para o cliente (loja recebe o preço à vista)</option><option value="absorver" ${C.acrescimo==="absorver"?"selected":""}>Loja absorve a taxa (cliente paga o preço à vista)</option></select></label>
   <h3>3. iPhone na troca</h3>
   <div class="grid g2"><label class="f">Modelo do iPhone na troca<select id="cTrM"><option value="">— sem iPhone na troca —</option>${IPHONES_TODOS.map(n=>`<option${C.trModelo===n?" selected":""}>${n}</option>`).join("")}</select></label><label class="f">Armazenamento<select id="cTrG"><option value="">—</option>${GBS_TODOS.map(n=>`<option${C.trGb===n?" selected":""}>${n}</option>`).join("")}</select></label>
   <label class="f">Cor (se quiser)<input id="cTrC" value="${esc(C.trCor||"")}" placeholder="ex.: roxo"></label><label class="f">Valor pago pelo usado (R$)<input id="cUs" type="number" value="${esc(C.usado)}"></label><label class="f">Quanto ele vende depois (R$)<input id="cRev" type="number" value="${esc(C.revenda)}" placeholder="preço de seminovo"></label></div>
   <div class="row"><button class="ghost sm" data-act="calcReset">Limpar</button></div></div>
  <div class="card"><h3>Resultado</h3>${!preco||(!custo&&!mpEhVendApp())?`<div class="empty">Escolha um produto e digite preço e custo.</div>`:`
   ${mpEhVendApp()?"":(()=>{const folga=recebido-pisoR,cor=folga<0?"bad":folga<CALC_PERTO?"warn":"good";
     return`<div class="verdict ${cor}">${cor==="good"?`🟢 Pode fechar: lucro de ${brl(lucro)} (${pct(marg)})`:cor==="warn"?`🟡 Perto do piso: lucro de ${brl(lucro)} (${pct(marg)}). Segure o preço.`:`🔴 Abaixo do piso: lucro de ${brl(lucro)} (${pct(marg)}). Chame o Paulo.`}</div>
     <div class="small" style="margin:8px 2px 2px">${folga>=0?`Ainda dá para dar até <b>${brl(Math.floor(folga))}</b> de desconto no preço sem passar do piso.`:`Faltam <b>${brl(Math.ceil(-folga))}</b> para chegar no piso (mínimo de ${brl(pisoR)} recebidos).`}${dsc?` Desconto dado: ${brl(dsc)}.`:""}</div>`})()}
   <dl class="res"><dt>Cliente paga no total</dt><dd>${brl(totalCli,2)}</dd>${us?`<dt>Usado entra por</dt><dd>${brl(us,2)}</dd>`:""}${ent?`<dt>Entrada</dt><dd>${brl(ent,2)}</dd>`:""}
   <dt>${forma==="vista"?"Restante à vista":forma==="debito"?"No débito":"No cartão ("+nP+"x)"}</dt><dd>${brl(cartaoCli,2)}${forma!=="vista"&&forma!=="debito"?" = "+nP+"x "+brl(cartaoCli/nP,2):""}</dd>
   <dt>Taxa da maquininha</dt><dd>${brl(cartaoCli*t,2)} (${pct(t)})</dd>${mpEhVendApp()?"":`<dt>Loja recebe (líquido)</dt><dd>${brl(recebido,2)}</dd><dt>Custo do aparelho</dt><dd>${brl(custo,2)}</dd><dt>Lucro na venda</dt><dd class="${lucro>=0?"c-good":"c-bad"}">${brl(lucro,2)}</dd><dt>Margem</dt><dd class="${lucro>=0?"c-good":"c-bad"}" title="Lucro ÷ o que a loja recebe sem a taxa">${recebido>0?pct(lucro/recebido):"—"}</dd>`}
   ${mpEhVendApp()?"":`<dt>Piso (à vista recebido)</dt><dd>${brl(pisoR)}</dd><dt>Menor valor ${forma==="vista"?"à vista":"no cartão"} nesta condição</dt><dd>${forma!=="vista"&&forma!=="debito"?nP+"x "+brl(minCli/nP,2):brl(minCli,2)}</dd><dt>Total</dt><dd>${brl(ent+us+minCli,2)}</dd>${ent||us?`<dt>Restante</dt><dd>${brl(minCli,2)}</dd>`:""}`}</dl>
   ${us&&!mpEhVendApp()?`<div class="verdict ${!rev?"warn":lucUs>=800?"good":"bad"}">${!rev?"Informe por quanto o usado vende depois para conferir a avaliação.":lucUs>=800?`Avaliação do usado ok: vai render ${brl(lucUs)} quando vender.`:`Avaliação do usado alta: rende só ${brl(lucUs)}. Para ter R$ 800 de lucro nele, pague no máximo ${brl(Math.max(0,rev-800))}.`}</div>`:""}
   <div class="row sp"><b>Mensagem para o cliente</b><div class="row" style="gap:6px"><button class="sm ghost" data-act="calcModeloAbre">✎ Editar modelo</button><button class="sm" data-copy="calcMsg">Copiar</button></div></div><div class="bubble" id="calcMsg">${esc(msg)}</div>`}
   ${S.calcModEd?`<div class="calcmod"><b>Modelo da mensagem</b><div class="small muted">Escreva do seu jeito. As marcações entre chaves trocam sozinhas pelos valores da conta. Linha com marcação vazia (ex.: {entrada} sem entrada) some.</div>
    <textarea id="calcModeloTa" rows="7">${esc((S.cfg&&S.cfg.calcModelo)||CALC_MODELO)}</textarea>
    <div class="calcvars">${CALC_VARS.map(([k,d])=>`<button type="button" class="sm ghost" data-calcvar="${k}" title="${esc(d)}">{${k}}</button>`).join("")}</div>
    <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="sm pri" data-act="calcModeloSalva">Salvar como padrão</button><button class="sm ghost" data-act="calcModeloOriginal">Voltar ao original</button><button class="sm ghost" data-act="calcModeloFecha">Fechar</button></div></div>`:""}</div></div>
  ${simParc}<details class="help"><summary>Taxas da maquininha usadas no cálculo</summary><p>Tabela nova da maquininha (Ton, acima de R$ 80 mil). Se mudar, ajuste aqui e salve: a calculadora passa a usar os seus números.</p>
   <div class="grid g4" style="margin-top:10px">${["debito",...Array.from({length:21},(_,i)=>String(i+1))].map(k=>`<label class="f">${k==="debito"?"Débito":k+"x"} (%)<input data-taxa="${k}" type="number" step="0.01" value="${T[k]}"></label>`).join("")}</div><div class="row" style="margin-top:10px"><button class="pri sm" data-act="saveTaxas">Salvar taxas</button></div></details>`};

/* ============ PROCESSO ============ */
S.procDia=wd;
VIEWS.processo=()=>{const d=S.procDia;const it=procDia(d);const e=ESCALA[d];
  return`<div class="vh"><div><div class="eyebrow">Processo da semana</div><h2>O mesmo roteiro, toda semana</h2></div></div>
  <p class="lead">Cada dia tem uma escala, um foco e um roteiro com horário. O roteiro do dia aparece na aba Hoje como checklist. Edite aqui: uma linha por tarefa, no formato <span class="mono">horário|tarefa</span>.</p>
  <div class="seg">${[2,3,4,5,6,0,1].map(i=>`<button data-pdia="${i}" aria-pressed="${i===d}">${DIAS[i]}${i===wd?" (hoje)":""}</button>`).join("")}</div>
  <div class="grid g2"><div class="card"><h3>${DIAS[d]}</h3><div class="small"><b>Escala:</b> ${esc(e.q)}</div><div class="small"><b>Foco:</b> ${esc(e.f)}</div>
   <div class="checks">${it.map(c=>{const[t,x]=c.includes("|")?c.split("|"):["",c];return`<div class="check" style="cursor:default"><span></span><span class="t">${esc(t)}</span><span class="x">${esc(x)}</span></div>`}).join("")}</div></div>
   <div class="card"><h3>Editar roteiro de ${DIAS[d].toLowerCase()}</h3><textarea id="procEdit" style="min-height:240px">${esc(it.join("\n"))}</textarea><div class="row"><button class="pri" data-act="saveProc">Salvar roteiro</button><button class="ghost" data-act="resetProc">Voltar ao padrão</button></div>
   <h3>Cobranças fixas (todo dia)</h3><textarea id="cobEdit" style="min-height:120px">${esc(cobrancas().join("\n"))}</textarea><div class="row"><button class="pri sm" data-act="saveCob">Salvar cobranças</button></div></div></div>`};

/* ============ PROJETOS ============ */
const PROJ={
 capas:{n:"Queima de capas (Match e Space)",c:"--p6",tag:"estoque",
  why:"Tem muita capa parada. Cada capa vendida com custo baixo vira caixa e libera espaço. A Match acabou de chegar e precisa girar desde o início.",
  passos:["Separar as capas por modelo de iPhone e contar o estoque real","Definir preço da queima: nunca abaixo de custo ÷ 0,89 (veja a tabela ao vivo abaixo)","Combo: 2 capas por um preço fechado (uma para trocar, uma reserva)","Mensagem para quem comprou iPhone há mais de 3 meses: capa nova para o modelo dele","Expositor de capas no balcão com preço grande","Toda venda de iPhone: mostrar a Match como upgrade da capa de brinde (cliente paga a diferença)","Story semanal: capa da semana com preço","Conferir toda segunda quantas capas saíram e ajustar o preço"],
  msg:"Oi [nome]! Aqui é da Miami Place 😊\nChegaram capas novas para o seu [modelo]: a linha Match. Essa semana estão por [preço] (ou 2 por [preço combo]).\nQuer que eu separe a sua cor?",live:"capas"},
 vip:{n:"Grupo VIP no WhatsApp",c:"--p4",tag:"clientes",
  why:"Um canal direto com quem já comprou, sem depender do Instagram. Quem está no grupo vê os seminovos antes e compra primeiro.",
  passos:["Criar o grupo com nome e foto da loja; só admins postam","Convidar os clientes de 2026 (começar pelos que mais compraram)","Mensagem de boas-vindas com as regras: 1 post por dia, ofertas só do grupo","Todo seminovo que chega vai primeiro no grupo, 24h antes do Instagram","1 oferta exclusiva por semana (sexta), sempre acima do piso","Todo cliente que compra entra no grupo na hora do fechamento","Medir toda segunda: membros novos e vendas que vieram do grupo"],
  msg:"[nome], você agora faz parte dos clientes Miami Place 😊\nTemos um Grupo VIP no WhatsApp: os seminovos aparecem lá 24h antes do Instagram e toda semana tem uma oferta só para o grupo.\nPosso te adicionar?"},
 bf:{n:"Black Friday (27/11)",c:"--p3",tag:"promoção",
  why:"Maior data de compra do ano. Quem prepara antes vende o mês inteiro; quem improvisa só dá desconto.",
  passos:["Até 03/11: escolher os aparelhos da Black (parados + modelos com mais saída) e garantir estoque","Até 07/11: preços da Black, todos acima do piso (lacrado 12%, seminovo R$ 800)","Até 10/11: lista de espera no Grupo VIP e no Instagram ('avise-me na Black')","Semana de 17/11: esquenta no Instagram (contagem regressiva, reels de cada aparelho)","24 a 26/11: liberar para o Grupo VIP antes do público","27/11: oferta para a base inteira às 8h, loja com equipe completa","28/11 a 30/11: estender para quem não fechou (Black Week)","01/12: medir resultado e lista de quem não comprou para o Natal"],
  ideias:["Troca premiada: na Black, o usado vale um bônus fixo na troca","Kit Black: iPhone + Blindagem + capa Match com preço fechado","Parcelamento longo com a taxa embutida no preço (use a Calculadora)","Sorteio de AirPods para quem comprar na semana (custo fixo, gera indicação)","Preço especial só para quem está na lista de espera"],
  msg:"🔥 Black Friday Miami Place\nEntre na lista e receba as ofertas antes de todo mundo: [link do grupo]\nTroca do seu iPhone, parcelamento e brinde em todo aparelho."},
 indicacao:{n:"Programa de indicação",c:"--p2",tag:"clientes",
  why:"Cliente satisfeito traz cliente que chega confiando. Hoje a origem 'Indicação' já aparece no Mercado Fone: dá para medir.",
  passos:["Definir o prêmio de quem indica (sugestão: película cerâmica + capa Match, ou crédito na próxima compra)","Definir o brinde do indicado na primeira compra","Pedir indicação em todo pós-venda (5 a 20 dias)","Lançar a venda com origem 'Indicação' no Mercado Fone sempre","Registrar no CRM quem indicou","Agradecer publicamente (story) quem indicar, com autorização"],
  msg:"Oi [nome], tudo certo com o seu [modelo]? 😊\nSe você indicar alguém que comprar com a gente, você ganha [prêmio], e a pessoa também.\nÉ só ela falar seu nome aqui no WhatsApp."},
 crmlimpo:{n:"Limpeza do CRM",c:"--p5",tag:"processo",
  why:"Com centenas de negócios parados, ninguém sabe o que está quente. CRM limpo = plano do dia certeiro.",
  passos:["Toda negociação sem valor: preencher modelo e valor ou mover para Perdido","Todo negócio sem vendedor: atribuir","Orçamentos de mais de 30 dias: uma última mensagem; sem resposta em 7 dias vai para Perdido com motivo","Criar motivos de perda padrão (preço, comprou em outro lugar, desistiu, sem contato)","Regra fixa: atendimento entra no CRM no mesmo dia"]},
 crmproprio:{n:"CRM próprio (futuro)",c:"--p7",tag:"futuro",
  why:"Cortar o custo do CRM mantendo o WhatsApp funcionando. Começa pelo funil dentro deste app.",
  passos:["Levantar quanto a loja paga hoje no DataCrazy","Funil e cadastro de leads dentro deste app","Comparar custo de um fornecedor de WhatsApp (API oficial) com a mensalidade atual","Migrar só quando o funil próprio estiver redondo"]},
 comissao:{n:"Comissão por faixa de meta (futuro)",c:"--p7",tag:"futuro",
  why:"Proposta do César: comissão por faixa de atingimento da meta (ex: 30% da meta = R$ 250 fixo). Base sem taxa de cartão e sem brinde.",
  passos:["Definir as faixas e valores com o César","Definir a meta individual de cada vendedor","Ligar o cálculo ao vivo no app (base = faturado líquido de taxa, sem brinde, sem cancelada)","Mostrar para cada vendedor quanto já ganhou e quanto falta para a próxima faixa"]}
};
VIEWS.projetos=()=>{if(S.sub&&PROJ[S.sub])return projDetail(S.sub);
  return`<div class="vh"><div><div class="eyebrow">Projetos</div><h2>O que está em andamento</h2></div></div>
  <div class="grid g2">${Object.entries(PROJ).map(([k,p])=>{const st=S.projetos[k]||{};const done=Object.values(st.passos||{}).filter(Boolean).length;
   return`<a class="card proj" href="#projeto-${k}" style="border-left:4px solid var(${p.c})"><div class="row sp"><h3>${esc(p.n)}</h3><span class="chip" style="color:var(${p.c})">${esc(st.status||p.tag)}</span></div><div class="small muted">${esc(p.why)}</div><div class="bar"><span style="width:${done/p.passos.length*100}%;background:var(${p.c})"></span></div><div class="small mono">${done}/${p.passos.length} passos</div></a>`}).join("")}</div>`};
function capasLive(){if(!S.estoque)return loadingCard("Buscando capas no estoque…");const caps=S.estoque.filter(x=>(x.tipoProdutoDescricao||"").toUpperCase()==="CAPA"&&x.disponibilidade==="Disponível para venda"&&(+x.quantidade||0)>0);
  if(!caps.length)return`<div class="empty">Nenhuma capa encontrada no estoque.</div>`;
  const rows=caps.map(x=>({x,l:linhaAcc(x).replace("CAPA ",""),d:daysBetween(x.dataEntrada||TODAY,TODAY),c:+x.valorCusto||0,v:+x.valorVenda||0,q:+x.quantidade||0})).sort((a,b)=>(b.l==="MATCH")-(a.l==="MATCH")||b.q*b.c-a.q*a.c);
  const lin={};rows.forEach(r=>{const g=lin[r.l]||(lin[r.l]={q:0,c:0});g.q+=r.q;g.c+=r.q*r.c});
  return`<div class="row">${Object.entries(lin).sort((a,b)=>b[1].c-a[1].c).map(([l,g])=>`<span class="chip ${l==="MATCH"?"c-info":l==="SPACE"?"c-warn":"c-mut"}">${esc(l||"outras")}: ${num(g.q)} un · ${kbrl(g.c)}</span>`).join("")}</div>
  <div class="tw"><table><thead><tr><th>Capa</th><th class="n">Qtd</th><th class="n">Dias</th><th class="n">Custo</th><th class="n">Preço hoje</th><th class="n">Preço mínimo</th><th class="n">Sugestão queima</th></tr></thead><tbody>
  ${rows.map(r=>{const min=Math.max(pisoAcc(r.c),r.c+5);const sug=Math.max(min,Math.round((r.v*0.6)/5)*5-0.01);return`<tr><td>${esc(r.x.aparelhoDescricao||r.x.descricao)}</td><td class="n">${r.q}</td><td class="n">${r.d}</td><td class="n">${brl(r.c,2)}</td><td class="n">${brl(r.v,2)}</td><td class="n">${brl(min,2)}</td><td class="n">${brl(sug,2)}</td></tr>`}).join("")}</tbody></table></div>
  <div class="small muted">Sugestão de queima = 60% do preço atual, nunca abaixo do mínimo (11% de margem).</div>`}
function projDetail(k){const p=PROJ[k];const st=S.projetos[k]||{};const ps=st.passos||{};const done=Object.values(ps).filter(Boolean).length;
  return`<div class="row"><a href="#projetos" class="btn ghost sm">← Projetos</a></div>
  <div class="vh"><div><div class="eyebrow">Projeto</div><h2>${esc(p.n)}</h2></div><div class="seg">${["ideia","em andamento","pausado","concluído"].map(s=>`<button data-pstatus="${s}" aria-pressed="${(st.status||"ideia")===s}">${s}</button>`).join("")}</div></div>
  <p class="lead">${esc(p.why)}</p>
  ${p.live==="capas"?`<div class="card"><h3>Capas no estoque agora</h3>${capasLive()}</div>`:""}
  <div class="grid g2"><div class="card"><h3>Passo a passo <small>${done}/${p.passos.length}</small></h3><div class="checks">${p.passos.map((x,i)=>`<label class="check"><input type="checkbox" data-ppasso="${i}" ${ps[i]?"checked":""}><span class="t">${i+1}</span><span class="x">${esc(x)}</span></label>`).join("")}</div></div>
   <div class="card">${p.ideias?`<h3>Ideias</h3><ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px">${p.ideias.map(i=>`<li>${esc(i)}</li>`).join("")}</ul>`:""}
    ${p.msg?`<div class="row sp"><h3>Mensagem pronta</h3><button class="sm" data-copy="pmsg">Copiar</button></div><div class="bubble" id="pmsg">${esc(p.msg)}</div>`:""}
    <label class="f">Suas anotações<textarea id="pNotas">${esc(st.notas||"")}</textarea></label><div class="row"><button class="pri sm" data-act="savePNotas">Salvar anotações</button></div></div></div>`}

/* ============ LIDERANÇA ============ */
/* ---- Liderança: o dia de cada vendedor (o Paulo preenche todo dia) ---- */
const EQUIPE=[{k:"luiz",nome:"Luiz",vend:/^LUIZ/i,folga:3},{k:"lia",nome:"Lívia",vend:/^L[IÍ]VIA/i,folga:2}];
const CRIT=[["atend","Atendimento"],["crm","Lista do CRM / prospecção"],["loja","Loja arrumada"],["postura","Postura e energia"]];
const lidDias=()=>(S.lid&&S.lid.dias)||{};
function lidVendas(p,ini,fim){if(!S.vendas)return null;const R=S.vendas.filter(r=>r.st==="concluido"&&r.dia>=ini&&r.dia<=fim&&p.vend.test(r.vend));
  return{vendas:new Set(R.map(r=>r.vid)).size,iph:R.filter(r=>r.iph).reduce((s,r)=>s+r.q,0),fat:R.reduce((s,r)=>s+r.total,0),lucro:R.reduce((s,r)=>s+r.lucro,0)}}
// resumo de um período: média de cada nota, atrasos, o que fez bem e o que precisa melhorar
function lidResumo(p,ini,fim){const D=lidDias(),fichas=Object.keys(D).filter(d=>d>=ini&&d<=fim&&D[d][p.k]).sort().map(d=>({dia:d,...D[d][p.k]}));
  const med={};CRIT.forEach(([c])=>{const n=fichas.map(f=>(f.notas||{})[c]).filter(Boolean);med[c]=n.length?n.reduce((a,b)=>a+b,0)/n.length:null});
  return{fichas,med,atrasos:fichas.filter(f=>f.hora==="nao").length,melhorar:fichas.filter(f=>f.melhorar).map(f=>({dia:f.dia,t:f.melhorar})),bem:fichas.filter(f=>f.bem).map(f=>({dia:f.dia,t:f.bem}))}}
function lidAtencao(){const out=[],sem=addDays(TODAY,-6),hora=+new Intl.DateTimeFormat("pt-BR",{timeZone:TZ,hour:"2-digit",hour12:false}).format(new Date());
  for(const p of EQUIPE){const r=lidResumo(p,sem,TODAY);
    if(dow(TODAY)!==p.folga&&hora>=17&&!(lidDias()[TODAY]||{})[p.k])out.push(["warn",`Falta preencher o dia de hoje ${p.k==="lia"?"da":"do"} ${p.nome}`]);
    CRIT.forEach(([c,n])=>{if(r.med[c]!==null&&r.med[c]<=2.5)out.push(["bad",`${p.nome}: ${n} com média ${r.med[c].toFixed(1).replace(".",",")} nos últimos 7 dias`])});
    if(r.atrasos>=2)out.push(["bad",`${p.nome} chegou atrasado(a) ${r.atrasos} vezes nos últimos 7 dias`]);
    if(S.vendas){const ult=S.vendas.filter(x=>x.st==="concluido"&&p.vend.test(x.vend)).map(x=>x.dia).sort().pop();const d=ult?daysBetween(ult,TODAY):99;if(d>=3)out.push(["warn",`${p.nome} está há ${d>=99?"muitos":d} dias sem venda`])}}
  const oo=(S.lid||{}).oneonones||[];
  EQUIPE.forEach(p=>{const u=oo.filter(o=>o.quem===p.nome).pop();if(u&&u.prox&&u.prox<TODAY)out.push(["warn",`Conversa 1:1 com ${p.nome} venceu em ${fdate(u.prox)}`])});
  return out}
const lidNotaCor=m=>m===null?"":m>=4?"c-good":m<=2.5?"c-bad":"c-warn";
const lidMed=m=>m===null?"—":m.toFixed(1).replace(".",",");
function lidForm(){const p=EQUIPE.find(x=>x.k===S.lidForm),dia=S.lidDia||TODAY,f=(lidDias()[dia]||{})[p.k]||{},v=lidVendas(p,dia,dia);
  const t=S.lidTmp||(S.lidTmp={hora:f.hora||"",notas:Object.assign({},f.notas||{})});
  const ch=(grp,val,txt)=>`<button type="button" class="lidchip" data-lidgrp="${grp}" data-lidval="${val}" aria-pressed="${grp==="hora"?t.hora===val:t.notas[grp]===+val}">${txt}</button>`;
  return`<div class="vh"><div><div class="eyebrow">Liderança · ${fdate(dia)}${dow(dia)===p.folga?" · dia de folga":""}</div><h2>Dia ${p.k==="lia"?"da":"do"} ${p.nome}</h2></div><button class="ghost sm" data-act="lidFecha">‹ Voltar</button></div>
  <div class="row"><span class="small muted">Dia</span><input type="date" id="lidData" value="${dia}" max="${TODAY}" style="max-width:170px"></div>
  ${v?`<div class="grid g3">${kpi("Vendas no dia",v.vendas,v.iph+" iPhone"+(v.iph===1?"":"s"))}${kpi("Faturou",kbrl(v.fat))}${kpi("Lucro",kbrl(v.lucro))}</div>`:""}
  <div class="card"><h3>Chegou no horário?</h3><div class="lidchips">${ch("hora","sim","Sim")}${ch("hora","nao","Não")}</div>
   ${CRIT.map(([c,n])=>`<h3>${n}</h3><div class="lidchips">${[1,2,3,4,5].map(i=>ch(c,i,i)).join("")}</div>`).join("")}
   <div class="small muted">1 = ruim · 3 = ok · 5 = excelente</div>
   <h3>O que fez bem</h3><textarea id="lidBem" placeholder="Ex: fechou a troca do 15 Pro sem dar desconto">${esc(f.bem||"")}</textarea>
   <h3>O que precisa melhorar</h3><textarea id="lidMelhorar" placeholder="Ex: demorou para responder no WhatsApp à tarde">${esc(f.melhorar||"")}</textarea>
   <div class="row"><button class="pri" data-act="lidSalva">Salvar o dia</button></div></div>`}
VIEWS.lideranca=()=>{if(S.lidAval)return avalView();if(S.lidForm)return lidForm();
  const L=S.lid||{},per=S.lidPer||"semana",ini=per==="mes"?monthStart(TODAY):addDays(TODAY,-6),hoje=lidDias()[TODAY]||{};
  const oo=L.oneonones||[],rec=L.reconhecimentos||[],chefe=L.chefe||[],dev=L.dev||"";
  return`<div class="vh"><div><div class="eyebrow">Liderança</div><h2>Como a equipe está indo</h2></div></div>
  <div class="grid g2">${EQUIPE.map(p=>`<button class="lidbtn" data-lidabre="${p.k}"><b>Dia ${p.k==="lia"?"da":"do"} ${p.nome}</b><span class="small ${hoje[p.k]?"c-good":"muted"}">${hoje[p.k]?"✓ hoje preenchido":dow(TODAY)===p.folga?"folga hoje":"toque para preencher hoje"}</span></button>`).join("")}</div>
  <button type="button" class="card trafcard" data-act="avalAbre"><div class="row sp"><b>📊 Avaliação individual</b><span class="small c-info">abrir ›</span></div><div class="small muted">Da lista de clientes do CRM: quantos cada um recebeu, quantos receberam mensagem, quantos responderam e quantos compraram.</div></button>
  ${lseg("lidper",[["semana","Últimos 7 dias"],["mes","Este mês"]],per,"data-lidper")}
  <div class="grid g2">${EQUIPE.map(p=>{const r=lidResumo(p,ini,TODAY),v=lidVendas(p,ini,TODAY);return`<div class="card"><div class="row sp"><h3>${p.nome}</h3><span class="small muted">${r.fichas.length} dia${r.fichas.length===1?"":"s"} avaliado${r.fichas.length===1?"":"s"}</span></div>
    ${v?`<div class="small">${v.vendas} vendas · ${v.iph} iPhones · faturou ${kbrl(v.fat)} · lucro ${kbrl(v.lucro)}</div>`:""}
    ${CRIT.map(([c,n])=>`<div class="row sp"><span>${n}</span><b class="mono ${lidNotaCor(r.med[c])}">${lidMed(r.med[c])}</b></div>`).join("")}
    <div class="row sp"><span>Atrasos</span><b class="mono ${r.atrasos?"c-bad":"c-good"}">${r.atrasos}</b></div>
    ${r.melhorar.length?`<h3>Precisa melhorar</h3>${r.melhorar.slice(-4).reverse().map(x=>`<div class="item"><span class="small muted">${fdate(x.dia)}</span> ${esc(x.t)}</div>`).join("")}`:""}
    ${r.bem.length?`<h3>Fez bem</h3>${r.bem.slice(-3).reverse().map(x=>`<div class="item"><span class="small muted">${fdate(x.dia)}</span> ${esc(x.t)}</div>`).join("")}`:""}
    ${r.fichas.length?"":'<div class="small muted">Ainda sem dias preenchidos neste período.</div>'}</div>`}).join("")}</div>
  <details class="card"><summary><b>Conversas 1:1, reconhecimentos e cobranças do dono</b></summary>
   <h3>Conversa individual (1:1)</h3><div class="row"><select id="ooQuem" style="max-width:130px"><option>Luiz</option><option>Lívia</option></select><input id="ooTxt" placeholder="O que foi conversado e combinado" style="flex:1;min-width:180px"><input id="ooProx" type="date" value="${addDays(TODAY,14)}" style="max-width:160px"><button class="pri" data-act="addOO">Registrar</button></div>
    ${oo.slice(-4).reverse().map(o=>`<div class="item"><div class="row sp"><b>${esc(o.quem)} · ${fdate(o.dia)}</b><span class="small muted">próxima ${o.prox?fdate(o.prox):"—"}</span></div><span>${esc(o.txt)}</span></div>`).join("")||'<div class="small muted">15 minutos a cada 2 semanas com cada vendedor, sobre a pessoa e não só sobre números.</div>'}
   <h3>Reconhecimento</h3><div class="row"><select id="rcQuem" style="max-width:130px"><option>Luiz</option><option>Lívia</option></select><input id="rcTxt" placeholder="O que a pessoa fez bem (com dado)" style="flex:1;min-width:180px"><button class="pri" data-act="addRec">Registrar</button></div>
    ${rec.slice(-4).reverse().map(o=>`<div class="item"><b>${esc(o.quem)} · ${fdate(o.dia)}</b><span>${esc(o.txt)}</span></div>`).join("")}
   <h3>Cobranças do César / do dono</h3><div class="row"><input id="chTxt" placeholder="Ex: relatório de vendas toda segunda" style="flex:1;min-width:180px"><button class="pri" data-act="addChefe">Adicionar</button></div>
    ${chefe.map((c,i)=>`<label class="check"><input type="checkbox" data-chefe="${i}" ${c.ok?"checked":""}><span class="t">${esc(c.freq||"")}</span><span class="x">${esc(c.txt)}</span></label>`).join("")}
   <h3>Seu desenvolvimento</h3><textarea id="devTxt" placeholder="O que quer melhorar como gerente (revise todo mês)">${esc(dev)}</textarea><div class="row"><button class="pri sm" data-act="saveDev">Salvar</button></div></details>`};

/* ============ ESTUDOS (leitura: livros de desenvolvimento pessoal com índice e páginas, e uma leitura por dia) ============ */
// O conteúdo fica em /estudos-conteudo.js (carregado só quando a página abre). Progresso no aparelho (estudos/main):
// pos[livro] = página em que parou · max[livro] = página mais longe lida · dias[AAAA-MM-DD] = leu algo nesse dia · feitos[dia] = leitura do dia lida
const EST_CAT=[["hoje","Hoje"],["livros","Livros"],["progresso","Meu progresso"]];
const EST_CATS=[["todos","Todos"],["pessoal","Desenvolvimento pessoal"],["vendas","Vendas e negociação"],["lideranca","Liderança"],["mente","Mente e decisões"],["dinheiro","Dinheiro"]];
const EST_CAT_ANT={atomicos:"pessoal",mindset:"pessoal",covey:"pessoal",goleman:"mente",focado:"pessoal",carnegie:"vendas"};
// junta as partes do conteúdo; as páginas de aprofundamento (EST_EXTRA) entram no fim de cada capítulo
function estJunta(){const A=window.EST_CONTEUDO,B=window.EST_CONTEUDO2,X=window.EST_EXTRA||{};if(!A||!B||A._junto)return;A.livros.forEach(b=>{b.cat=b.cat||EST_CAT_ANT[b.id]||"pessoal"});
  A.livros=A.livros.concat(B.livros);A.leituras=A.leituras.concat(B.leituras);
  A.livros.forEach(b=>{b._orig=b.caps.map(c=>c.pags.length);(X[b.id]||[]).forEach((pp,ci)=>{if(b.caps[ci])b.caps[ci].pags=b.caps[ci].pags.concat(pp)})});A._junto=true}
// o marcador antigo (antes do aprofundamento) apontava para outra numeração: converte para a mesma página do mesmo capítulo
function estMigra(){const D=S.est;if(!D||D.v>=2||!(window.EST_CONTEUDO&&window.EST_CONTEUDO._junto))return;
  const conv=(b,i)=>{let ini=0;for(let ci=0;ci<b._orig.length;ci++){if(i<ini+b._orig[ci]){let n=0;for(let k=0;k<ci;k++)n+=b.caps[k].pags.length;return n+(i-ini)}ini+=b._orig[ci]}return i};
  estSalva(N=>{for(const k of ["pos","max"])for(const id in N[k]||{}){const b=estLivros().find(x=>x.id===id);if(b)N[k][id]=conv(b,N[k][id])}N.v=2},true)}
function estCarrega(){if((window.EST_CONTEUDO&&window.EST_CONTEUDO._junto)||S.estCarregando)return;S.estCarregando=true;
  const poe=src=>new Promise((ok,erro)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=erro;document.head.appendChild(s)});
  Promise.all([window.EST_CONTEUDO?0:poe("/estudos-conteudo.js?v=3"),window.EST_CONTEUDO2?0:poe("/estudos-conteudo2.js?v=1"),...(window.EST_EXTRA&&window.EST_EXTRA.kahneman?[]:["/estudos-extra1.js?v=1","/estudos-extra2.js?v=1","/estudos-extra3.js?v=1"].map(poe))]).then(()=>{estJunta();S.estCarregando=false;render()})
   .catch(()=>{S.estCarregando=false;toast("Não consegui abrir os estudos (sem internet?)")})}
const estDoc=()=>S.est||{};
const estLivros=()=>(window.EST_CONTEUDO||{livros:[]}).livros;
const estPags=b=>b.caps.flatMap((c,ci)=>c.pags.map(txt=>({ci,cap:c.t,txt})));
const estLeitura=()=>{const L=(window.EST_CONTEUDO||{leituras:[]}).leituras,d=Math.floor(Date.parse(TODAY+"T12:00:00Z")/864e5);return L.length?L[d%L.length]:null};
// dia com leitura = abriu alguma página do livro OU marcou a leitura do dia
const estLeu=d=>!!((estDoc().dias||{})[d]||(estDoc().feitos||{})[d]);
const estSeq=()=>{let n=0,d=estLeu(TODAY)?TODAY:addDays(TODAY,-1);while(estLeu(d)){n++;d=addDays(d,-1)}return n};
const estPct=b=>{const m=(estDoc().max||{})[b.id];return m==null?0:Math.round((m+1)/estPags(b).length*100)};
// resposta do "Para refletir" de cada página (fica salva no aparelho em estudos/main → resp)
const estResp=k=>k?`<textarea class="estresp" data-estresp="${esc(k)}" placeholder="Escreva sua resposta…">${esc(((S.est||{}).resp||{})[k]||"")}</textarea><button type="button" class="ghost sm" data-estrespsalva="${esc(k)}">Salvar resposta</button>`:"";
const estParag=(t,k)=>t.split("\n\n").map(p=>p.startsWith("Para refletir:")?`<div class="estreflete"><b>Para refletir</b><p>${esc(p.slice(14).trim())}</p>${estResp(k)}</div>`:`<p>${esc(p).replace(/\n/g,"<br>")}</p>`).join("");
const estBarra=p=>`<div class="estbarra"><i style="width:${p}%"></i></div>`;
function estCapa(b,grande){const p=estPct(b),pos=(estDoc().pos||{})[b.id],N=estPags(b).length;
  return`<button type="button" class="estcapa${grande?" grande":""}" data-estabre="${b.id}" style="--cor:${b.cor}"><span class="estcapat"><em>${esc((EST_CATS.find(c=>c[0]===b.cat)||["",""])[1])}</em><b>${esc(b.t)}</b><small>${esc(b.a)}</small></span>
   ${estBarra(p)}<span class="small muted">${p>=100?"Concluído ✓":pos==null?"Não começado · "+N+" páginas":"Página "+(pos+1)+" de "+N+" · "+p+"%"}</span></button>`}
// leitor: uma página por vez, marca onde parou
let estFonte=(()=>{try{return +localStorage.getItem("gsFonte")||1.06}catch(_){return 1.06}})();
const estTemVoz=()=>"speechSynthesis" in window&&typeof SpeechSynthesisUtterance!=="undefined";
function estPara(){S.estOuvindo=false;try{speechSynthesis.cancel()}catch(_){}}
function estFala(){const b=estLivros().find(x=>x.id===S.estLivro);if(!b||!estTemVoz())return;const P=estPags(b),i=S.estPag||0,pg=P[i];
  try{speechSynthesis.cancel()}catch(_){}const txt=(i===0||P[i-1].ci!==pg.ci?"Capítulo "+(pg.ci+1)+". "+pg.cap+". ":"")+pg.txt.replace("Para refletir:","Para refletir.");
  const u=new SpeechSynthesisUtterance(txt);u.lang="pt-BR";u.rate=1;const v=speechSynthesis.getVoices().find(x=>/pt[-_]BR/i.test(x.lang));if(v)u.voice=v;
  u.onend=()=>{if(!S.estOuvindo||S.estLivro!==b.id||S.estPag!==i)return;if(i<P.length-1){estVaiPag(i+1,true);estFala()}else{S.estOuvindo=false;render()}};
  S.estOuvindo=true;speechSynthesis.speak(u);render()}
function estLeitorView(){const b=estLivros().find(x=>x.id===S.estLivro);if(!b)return"";const P=estPags(b),i=Math.max(0,Math.min(P.length-1,S.estPag||0)),pg=P[i],ult=i===P.length-1;
  return`<div class="row sp estleitortopo"><button class="ghost sm" data-act="estIndice">‹ Índice</button><span class="estferr">${estTemVoz()?`<button class="ghost sm" data-act="${S.estOuvindo?"estPara":"estOuve"}">${S.estOuvindo?"⏸ Parar":"🔊 Ouvir"}</button>`:""}<button class="ghost sm" data-estfonte="-1" aria-label="Letra menor">A−</button><button class="ghost sm" data-estfonte="1" aria-label="Letra maior">A+</button></span></div>
  <div class="small muted" style="text-align:right;margin:-4px 2px 6px">Página ${i+1} de ${P.length}</div>
  <div class="estpagina" style="--cor:${b.cor}"><div class="eyebrow">${esc(b.t)} · Capítulo ${pg.ci+1}</div><h2>${esc(pg.cap)}</h2>${estBarra(Math.round((i+1)/P.length*100))}
   <div class="esttexto" style="font-size:${estFonte}rem">${estParag(pg.txt,b.id+":"+i)}</div></div>
  <div class="estnav"><button class="ghost" data-estpag="${i-1}" ${i?"":"disabled"}>‹ Anterior</button><button class="pri" data-estpag="${ult?"fim":i+1}">${ult?"Concluir livro 🎉":"Próxima ›"}</button></div>
  <div class="small muted" style="text-align:center;margin:8px 0">Dica: arraste para o lado para virar a página.</div>`}
function estIndiceView(){const b=estLivros().find(x=>x.id===S.estLivro);if(!b)return"";const D=estDoc(),pos=(D.pos||{})[b.id],mx=(D.max||{})[b.id],P=estPags(b);let k=0;
  return`<div class="row"><button class="ghost sm" data-act="estFechaLivro">‹ Livros</button></div>
  <div class="card estcab" style="--cor:${b.cor}"><div class="eyebrow">${esc(b.a)}</div><h2 style="margin:4px 0 8px">${esc(b.t)}</h2><div class="small">${esc(b.sobre)}</div>
   ${estBarra(estPct(b))}<div class="small muted">${pos==null?P.length+" páginas · guia de estudo baseado no livro":"Você parou na página "+(pos+1)+" de "+P.length}</div>
   <button class="pri" data-estvai="${pos==null?0:pos}" style="width:100%;margin-top:10px">${pos==null?"Começar a ler":"Continuar da página "+(pos+1)}</button></div>
  <div class="card"><h3>Índice</h3>${b.caps.map((c,ci)=>{const ini=k;k+=c.pags.length;const lido=mx!=null&&mx>=k-1,aqui=pos!=null&&pos>=ini&&pos<k;
    return`<button type="button" class="estcap${aqui?" aqui":""}" data-estvai="${ini}"><span class="estcapn">${ci+1}</span><span class="estcapt"><b>${esc(c.t)}</b><small>Páginas ${ini+1}${c.pags.length>1?"–"+k:""}${aqui?" · você está aqui":""}</small></span><span>${lido?"✓":"›"}</span></button>`}).join("")}</div>
  <div class="card"><h3>Minhas anotações</h3><textarea data-estnota="${b.id}" placeholder="O que você quer lembrar deste livro: ideias, frases, o que vai colocar em prática">${esc((D.notas||{})[b.id]||"")}</textarea><button class="ghost sm" data-estsalvanota="${b.id}">Salvar anotação</button></div>
  <div class="small muted" style="margin:0 4px 12px">Guia de estudo com as ideias do livro explicadas com outras palavras. Para ler a obra completa, procure a edição em livro, e-book ou audiolivro.</div>`}
VIEWS.estudos=()=>{estCarrega();if(S.est===undefined&&S.db){S.est=null;S.db.doc("estudos/main").get().then(s=>{S.est=s.exists?s.data():{};render()}).catch(()=>{S.est={}})}
  if(!(window.EST_CONTEUDO&&window.EST_CONTEUDO._junto))return`<div class="vh"><div><div class="eyebrow">Estudos</div><h2>Aprender todo dia</h2></div></div>${loadingCard("Abrindo a biblioteca…")}`;
  estMigra();
  if(S.estLivro&&S.estLeitor)return estLeitorView();
  if(S.estLivro)return estIndiceView();
  const cat=S.estCat||"hoje",D=estDoc(),Ls=estLivros();let corpo="";
  if(cat==="hoje"){const L=estLeitura(),feito=!!(D.feitos||{})[TODAY],ult=Ls.find(b=>b.id===D.ult);
    corpo=`${L?`<div class="card estleitura"><div class="small muted">Leitura do dia · ${fdate(TODAY)}</div><h2 style="margin:6px 0 4px">${esc(L.t)}</h2><div class="small muted">Baseado em: ${esc(L.base)}</div>
      <div class="esttexto">${estParag(L.txt)}</div><div class="estreflete"><b>Para refletir</b><p>${esc(L.r)}</p>${estResp("dia:"+TODAY)}</div>
      <button class="${feito?"ghost":"pri"}" data-act="estFeito" style="width:100%;margin-top:10px">${feito?"✓ Lido hoje":"Marcar como lido"}</button></div>`:""}
     <div class="grid g3">${kpi("Sequência",estSeq()+" dia"+(estSeq()===1?"":"s"),"lendo sem parar")}${kpi("Páginas lidas",Ls.reduce((s,b)=>s+(((D.max||{})[b.id]??-1)+1),0))}${kpi("Livros concluídos",Ls.filter(b=>estPct(b)>=100).length+" de "+Ls.length)}</div>
     <h3 style="margin:14px 4px 6px">${ult?"Continue lendo":"Comece um livro"}</h3>${ult?estCapa(ult,true):estCapa(Ls[0],true)}`}
  else if(cat==="livros"){const fi=S.estFiltro||"todos",V=Ls.filter(b=>fi==="todos"||b.cat===fi);
    corpo=`<div class="estcats estfiltro">${EST_CATS.map(([k,n])=>`<button type="button" data-estfiltro="${k}" aria-pressed="${k===fi}">${n} <span class="muted">${k==="todos"?Ls.length:Ls.filter(b=>b.cat===k).length}</span></button>`).join("")}</div>
     <div class="small muted" style="margin:0 4px 10px">${V.length} livro${V.length===1?"":"s"} · toque para ver o índice e começar a ler.</div><div class="estgrade">${V.map(b=>estCapa(b)).join("")}</div>`}
  else{const dias=Array.from({length:28},(_,i)=>addDays(TODAY,-i)).filter(estLeu).length;
    corpo=`<div class="grid g3">${kpi("Sequência",estSeq()+" dia"+(estSeq()===1?"":"s"))}${kpi("Dias com leitura",dias,"nos últimos 28 dias")}${kpi("Leituras do dia",Object.values(D.feitos||{}).filter(Boolean).length,"lidas no total")}</div>
     <div class="card"><h3>Cada livro</h3>${Ls.map(b=>{const N=estPags(b).length,pos=(D.pos||{})[b.id];return`<button type="button" class="estprog" data-estabre="${b.id}"><span><b>${esc(b.t)}</b><small>${pos==null?"não começado":"parou na página "+(pos+1)+" de "+N}</small></span><b>${estPct(b)}%</b></button>${estBarra(estPct(b))}`}).join("")}</div>
     <div class="card"><h3>Últimos 28 dias</h3><div class="estcal">${Array.from({length:28},(_,i)=>{const d=addDays(TODAY,i-27),on=estLeu(d);return`<i class="${on?"on":""}${d===TODAY?" hoje":""}" title="${fdate(d)}"></i>`}).join("")}</div><div class="small muted">Cada quadrado é um dia. Roxo = leu alguma coisa.</div></div>`}
  return`<div class="vh"><div><div class="eyebrow">Estudos · desenvolvimento pessoal</div><h2>Aprender todo dia</h2></div></div>
  <div class="estcats">${EST_CAT.map(([k,n])=>`<button type="button" data-estcat="${k}" aria-pressed="${k===cat}">${n}</button>`).join("")}</div>${corpo}`};
// abre um livro (índice) ou uma página; cada página aberta vira "onde parei"
function estAbreLivro(id){S.estLivro=id;S.estLeitor=false;history.pushState({gsEst:"indice"},"",location.hash||"#estudos");window.scrollTo(0,0);render(true)}
function estVaiPag(i,ouvindo){if(!ouvindo)estPara();const b=estLivros().find(x=>x.id===S.estLivro);if(!b)return;const N=estPags(b).length;i=Math.max(0,Math.min(N-1,i));
  if(!S.estLeitor){S.estLeitor=true;history.pushState({gsEst:"leitor"},"",location.hash||"#estudos")}S.estPag=i;window.scrollTo(0,0);render(true);
  estSalva(D=>{D.pos=D.pos||{};D.max=D.max||{};D.dias=D.dias||{};D.pos[b.id]=i;D.max[b.id]=Math.max(D.max[b.id]??-1,i);D.ult=b.id;D.dias[TODAY]=true},true)}

async function estSalva(mudar,quieto){const D=JSON.parse(JSON.stringify(S.est||{}));mudar(D);S.est=D;if(!quieto)render();return save("estudos/main",D)}
/* ============ GUIA ============ */
const PILARES=[["Recompra","--p1","Quem já comprou volta: troca de aparelho, Blindagem, aniversário, reativação.","Domingo e segunda"],["Indicação","--p2","Cliente satisfeito traz cliente. Prêmio barato para quem indica.","Quarta"],["Promoção","--p3","Orçamentos parados, iPhone parado vira oferta, datas fortes. Terça é queima de estoque no PIX.","Terça, quinta e sexta"],["Grupo VIP","--p4","Canal direto com clientes: seminovo primeiro, oferta exclusiva.","Sexta"],["Novos clientes","--p5","Instagram diário, tráfego pago, Google, vitrine do shopping.","Todo dia"],["Ticket médio","--p6","Blindagem e acessório em toda venda, combos.","Sábado e toda venda"],["Laboratório","--p7","Futuro: manutenção própria, revisão dos seminovos.","Fase 2"]];
const MSGS=[["Troca de aparelho","Oi [nome], tudo bem? Aqui é o [vendedor] da Miami Place 😊\nSeu [modelo] já está com quase 1 ano. Hoje ele vale como entrada num iPhone mais novo, e a diferença dá para parcelar.\nQuer que eu avalie o seu agora? É só me mandar uma foto e a saúde da bateria."],
 ["Reativação","Oi [nome], tudo bem? [vendedor] da Miami Place aqui 😊\nFaz tempo que você não passa na loja! Essa semana estou com [oferta] e película + capa de presente.\nPosso te mandar as fotos?"],
 ["Pós-venda + indicação","Oi [nome], tudo certo com o seu [modelo]? 😊\nSe você indicar alguém que comprar com a gente, você ganha [prêmio], e a pessoa também.\nÉ só ela falar seu nome aqui no WhatsApp."],
 ["Blindagem","Oi [nome]! Seu [modelo] merece proteção 😊\nTemos a Blindagem com garantia de tela. Se cair e quebrar, a tela está coberta.\nQuer que eu reserve a do seu modelo?"],
 ["Resgate de orçamento","Oi [nome], tudo bem? [vendedor] da Miami Place 😊\nVocê tinha visto o [modelo] com a gente. Hoje consigo uma condição melhor: [preço] à vista, com película e capa de presente. E seu iPhone atual pode entrar na troca.\nAinda tem interesse?"],
 ["Oferta do fim de semana","🔥 Oferta do fim de semana na Miami Place\n[modelo] por [preço] à vista\nPelícula + capa de presente e aceitamos seu iPhone na troca.\nSó até domingo ou enquanto durar o estoque."],
 ["Primeira resposta de lead","Oi [nome]! Aqui é o [vendedor] da Miami Place, no Serramar Shopping 😊\nQual modelo você procura? Temos lacrados e seminovos revisados com garantia, e seu iPhone atual pode entrar na troca."]];
const CAL=[["2026-11-09","5º dia útil (pagamento)","Ofertas para quem recebe: parcelamento e troca."],["2026-11-20","Consciência Negra (feriado)","Shopping cheio: escala completa e oferta do dia."],["2026-11-27","Black Friday","Ver o projeto Black Friday."],["2026-11-30","1ª parcela do 13º","Campanha 'use o 13º no seu iPhone novo'."],["2026-12-07","5º dia útil (pagamento)","Ofertas de Natal para quem recebe."],["2026-12-18","2ª parcela do 13º","Último empurrão de Natal."],["2026-12-25","Natal","Até 24/12: presente, embalagem e entrega rápida."]];
VIEWS.guia=()=>`<div class="vh"><div><div class="eyebrow">Guia</div><h2>Estratégia, mensagens e regras</h2></div><a class="btn ghost" href="https://claude.ai/artifact/HUSps6sFj2jkmGaBN9w4KY" target="_blank" rel="noopener">Tabela de Piso ↗</a></div>
  <div class="card"><h3>Faturamento = clientes × ticket × frequência</h3><div class="grid g3">${PILARES.map(([n,c,d,q])=>`<div class="item" style="border-left:4px solid var(${c})"><b>${n}</b><span class="small">${d}</span><span class="small muted">${q}</span></div>`).join("")}</div></div>
  <div class="card"><h3>Calendário comercial</h3>${CAL.filter(c=>c[0]>=TODAY).map(([d,n,t])=>`<div class="row sp item" style="flex-direction:row"><div><b>${n}</b><div class="small muted">${t}</div></div><span class="chip ${daysBetween(TODAY,d)<=14?"c-bad":"c-info"}">${fdate(d)} · ${daysBetween(TODAY,d)} dias</span></div>`).join("")}</div>
  <div class="card"><h3>Regras de preço</h3><div class="small">Margem = lucro ÷ valor que a loja recebe. Piso à vista: <b>lacrado</b> = <span class="mono">custo ÷ 0,88</span> (12% de margem); <b>seminovo</b> = custo + R$ 800 de lucro. Usado na troca: pagar no máximo o preço de revenda − R$ 800. No cartão, use a Calculadora: ela já inclui a taxa da maquininha.<br><b>Pode sem pedir:</b> desconto até o piso, à vista ou cartão, brinde padrão, avaliar usado. <b>Precisa de autorização:</b> abaixo do piso, troca fora da tabela, desconto + brinde extra.</div></div>
  <div class="grid g2">${MSGS.map(([t,m],i)=>`<div class="card"><div class="row sp"><h3>${esc(t)}</h3><button class="sm" data-copy="msg${i}">Copiar</button></div><div class="bubble" id="msg${i}">${esc(m)}</div></div>`).join("")}</div>`;

/* ============ AJUDA ============ */
VIEWS.ajuda=()=>`<div class="vh"><div><div class="eyebrow">Ajuda</div><h2>Sua rotina com o app</h2></div></div>
  <a class="card" href="#guia" style="display:block;text-decoration:none;color:inherit"><div class="row sp"><h3>📘 Guia da loja</h3><span class="small muted">abrir ›</span></div><div class="small muted">Estratégia, mensagens prontas e regras de preço</div></a>
 <div class="grid g2">
  ${[["Toda manhã (5 min)","Abra a aba Hoje. Copie o plano do dia e mande no grupo. Olhe os alertas: são eles que viram cobrança."],
     ["Durante o dia","Marque as cobranças conforme acontecem. Registre no Diário qualquer ocorrência (elogio, problema, atraso)."],
     ["Antes de fechar uma negociação","Use a Calculadora: escolha o iPhone, a forma de pagamento e o usado. Ela diz se está acima do piso e já monta a mensagem para o cliente."],
     ["Toda segunda","Aba Equipe → Semana passada. Leia pontos fortes e de atenção de cada vendedor, registre os combinados e o retorno. Na segunda seguinte, confira o que foi cumprido."],
     ["Uma vez por mês","Aba Metas: cadastre a meta do mês. Aba Liderança: revise seu desenvolvimento e as cobranças do dono."],
     ["Quando algo estiver estranho","O topo mostra o horário da última atualização de cada fonte. Use 'Atualizar agora' na aba Metas ou CRM."]].map(([t,d])=>`<div class="card"><h3>${t}</h3><div class="small">${d}</div></div>`).join("")}
 </div>
 <details class="help"><summary>De onde vem cada número</summary><p>Vendas, lucro, descontos e brindes: consulta de lucro por item do Mercado Fone, dos últimos 4 meses, atualizada a cada 5 minutos com o app aberto. Estoque: Mercado Fone, a cada 10 minutos. Funil: DataCrazy. Metas, processos, combinados, diário e anotações: salvos só neste iPhone, sem nuvem. Faça um backup de vez em quando: se apagar o app da tela de início, os dados vão junto.</p></details>
 <details class="help"><summary>Por que o faturado é diferente do relatório do sistema</summary><p>Aqui o faturado é o que a loja recebeu, já sem a taxa do cartão, e os brindes não contam como desconto. Isso deixa a margem e a comissão mais próximas da realidade.</p></details>
 <div class="card"><h3>Backup dos seus dados</h3><div class="small muted">Tudo que você salva fica só neste aparelho. Baixe um backup (vai para o app Arquivos ou para onde você escolher) e use Restaurar se trocar de iPhone.</div><div class="row" style="margin-top:8px"><button class="pri sm" data-act="backup">Baixar backup</button><button class="ghost sm" data-act="restore">Restaurar backup</button></div></div>
 <div class="row"><button class="ghost sm" data-act="logout">Sair deste aparelho</button></div>`;

// 22/12/2026 (Paulo): TABELA DE VALORES (planilha do Google + lista do Tete no grupo) dentro da calculadora.
// Ao pesquisar o produto do orçamento (ou um iPhone que não tem no estoque) aparece o preço da tabela; escolheu → preço, custo e estado
// preenchidos e o aviso "custo atualizado em dd/mm" (de onde veio: lista do Tete ou planilha).
S.valTab=null;
function valCarrega(forca){if(S._valCarr||(!forca&&S.valTab&&Date.now()-S.valTab.em<10*60000))return;S._valCarr=1;
  fetch("/api/ads?op=valores"+(forca?"&forca=1":""),{credentials:"same-origin"}).then(r=>r.json()).then(j=>{if(j&&j.itens){S.valTab={...j,em:Date.now()};
    ["cResEst","cResOrc"].forEach(id=>{const r=document.getElementById(id);if(r)r.innerHTML=calcRes(id==="cResEst"?"est":"orc")})}}).catch(()=>{}).finally(()=>{S._valCarr=0})}
const valNome=x=>String(x.modelo||"").replace(/^SN\s*-\s*/i,"").trim();
const valDia=d=>d?d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4):"";
function valRes(q,max){valCarrega();const T=S.valTab;if(!T||!q)return"";
  const L=T.itens.map((x,i)=>({x,i})).filter(({x})=>calcBate(valNome(x)+" "+x.gb+" "+(x.estado==="SEMINOVO"?"seminovo semi sn":"lacrado novo")+" "+x.tipo,q)).slice(0,max);
  return L.map(({x,i})=>`<button type="button" data-calcval="${i}" class="calcvalit">${esc(valNome(x))} <i class="calcvaltag ${x.estado==="SEMINOVO"?"semi":"lacr"}">${x.estado==="SEMINOVO"?"seminovo":"lacrado"}</i><small>${brl(x.avista)} à vista · custo ${valDia(x.data)||"sem data"}${x.fonte==="Tete"?" (Tete)":""}</small></button>`).join("")}
// 28/12/2026: o Tete respondeu "usar antiga" hoje e o preço veio da última lista dele → vale como confirmado
function valConf(v){const T=S.valTab||{},r=(T.respostas||{})[v.estado],u=(T.ultimas||{})[v.estado];return!!(r&&u&&r.dia===TODAY&&r.tipo==="usar_antiga"&&v.fonte==="Tete"&&v.data===u.dia&&u.dia!==TODAY)}
function valAviso(v){const tot12=v.avista/(1-taxas()["12"]/100),velho=v.data&&(Date.now()-Date.parse(v.data+"T12:00:00-03:00"))/864e5>3&&!valConf(v);
  return`<div class="calcvalav${velho?" velho":""}">💰 <b>Custo atualizado em ${valDia(v.data)||"—"}</b>${v.fonte==="Tete"?" · lista do Tete"+(v.hora?" às "+v.hora:""):" · planilha de valores"}${velho?" — <b>confira com o Tete, está com mais de 3 dias</b>":valConf(v)?" — ✅ <b>confirmado hoje no grupo: pode usar a lista antiga</b>":""}<br><span>À vista ${brl(v.avista,2)} · 12x de ${brl(tot12/12,2)} (total ${brl(tot12,2)})</span></div>`}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-calcval]");if(!b||!S.valTab)return;e.preventDefault();e.stopPropagation();
  const x=S.valTab.itens[+b.dataset.calcval];if(!x)return;const C=S.calc;C.item="";C.nome=valNome(x);C.preco=x.avista;C.custo=x.custo;C.estado=x.estado==="SEMINOVO"?"SEMINOVO":"NOVO";
  C.val={estado:x.estado,data:x.data,hora:x.hora,fonte:x.fonte,avista:x.avista,parcelado:x.parcelado,x12:x.x12};S.calcB={est:"",orc:""};renderNow()},true);

// 22/12/2026 (Paulo): desconto em R$ ou em % do valor total ("10%" → 10% do preço). Botões "5% / 10% / 15% no Pix" já põem a forma em à vista.
function calcDescVal(d,total){const t=String(d==null?"":d).trim();if(!t)return 0;const n=parseFloat(t.replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."))||0;
  return Math.max(0,/%/.test(t)?Math.round(total*Math.min(n,100))/100:n)}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-calcdesc]");if(!b)return;e.preventDefault();e.stopPropagation();const C=S.calc;
  C.desconto=b.dataset.calcdesc;if(b.dataset.calcdesc)C.forma="vista";renderNow()},true);
(()=>{const st=document.createElement("style");st.textContent=`.calcdescchips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.calcdescchips button{all:unset;cursor:pointer;font-size:.74rem;padding:3px 10px;border-radius:999px;border:1px solid #bfdbfe;background:#eff6ff;color:#1e3a8a}
.calcdescchips button.on{background:#123cc0;border-color:#123cc0;color:#fff}.calcdescinfo{display:block;margin-top:5px;font-size:.75rem;color:#047857}
html.mpdiana .calcdescchips button{border-color:#3A3226;background:#1D1D24;color:#E5B94F}html.mpdiana .calcdescchips button.on{background:#E5B94F;color:#15151B}html.mpdiana .calcdescinfo{color:#86efac}`;document.head.appendChild(st)})();

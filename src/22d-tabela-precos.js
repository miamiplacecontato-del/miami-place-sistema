// 💲 TABELA DE PREÇOS (Conversas): a mesma tabela que a IA usa para responder. O gerente edita aqui e salva —
// a IA passa a usar os valores novos em até 1 minuto. O vendedor só vê (serve de consulta rápida durante o atendimento).
S.precos=null;
const prBRL=v=>Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
function precosBotao(){return`<button type="button" data-precos class="ghost sm" style="margin:0 0 8px 6px;border-color:#1E4A2E;color:#7EE2A8">💲 Tabela de preços</button>`}
async function precosAbre(){const r=await fetch("/api/ads?op=precos",{credentials:"same-origin"}).then(x=>x.json()).catch(()=>null);if(!r||!r.tabela)return toast("Não consegui abrir a tabela.");
  S.precos=r.tabela.map(x=>({...x}));const est=await fetch("/api/ads?op=precos_estoque",{credentials:"same-origin"}).then(x=>x.json()).catch(()=>null);const estL=(est&&est.linhas)||[];const pode=!mpEhVendApp();
  const linha=(x,i)=>`<tr data-i="${i}"><td><input data-k="modelo" value="${esc(x.modelo)}" ${pode?"":"disabled"} placeholder="iPhone 17 Pro"></td><td><input data-k="memoria" value="${esc(x.memoria)}" ${pode?"":"disabled"} style="width:70px" placeholder="256GB"></td><td><select data-k="estado" ${pode?"":"disabled"}><option${x.estado==="lacrado"?" selected":""}>lacrado</option><option${x.estado==="seminovo"?" selected":""}>seminovo</option></select></td><td><input data-k="preco" value="${x.preco?prBRL(x.preco):""}" ${pode?"":"disabled"} style="width:100px" inputmode="decimal" placeholder="9.899,00"></td><td class="prparc" style="color:#A1A1AA;white-space:nowrap">${x.preco?"12x "+prBRL(Math.round(x.preco/12*100)/100):""}</td>${pode?`<td><button type="button" class="ghost sm" data-prtira="${i}" aria-label="Tirar">✕</button></td>`:""}</tr>`;
  const o=document.createElement("div");o.id="prModal";o.style.cssText="position:fixed;inset:0;background:#000a;z-index:200;display:flex;align-items:center;justify-content:center;padding:16px";
  const pinta=()=>{o.innerHTML=`<div style="background:#15151B;border:1px solid #2A2A30;border-radius:14px;max-width:680px;width:100%;max-height:90vh;overflow:auto;padding:16px">
   <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>💲 Preços</b><button type="button" class="ghost sm" data-prfecha>Fechar</button></div>
   <div class="small muted" style="margin:6px 0 10px">A IA do Copiloto só manda preço desta tabela (ou que a loja já passou na conversa). Atualizada em ${esc(r.atualizado||"")}${r.por?" por "+esc(r.por):""}.${pode?" Mudou a etiqueta? Mude aqui e salve.":""}</div>
   ${estL.length?`<div style="margin:0 0 12px"><b style="font-size:.84rem">📦 No estoque agora (${estL.length})</b><div class="small muted" style="margin:2px 0 6px">Puxado do estoque do Miami Phone, com a mesma conta da IA. À vista só se o cliente pedir.</div>${estL.map(x=>`<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #26262c;font-size:.8rem"><span><b>${esc(x.modelo)} ${esc(x.memoria)}</b> · ${x.estado}${x.q>1?" ×"+x.q:""}<br><span class="muted">${esc(x.cores||"")}${x.bat?" · bat "+esc(x.bat)+"%":""}</span></span><span style="text-align:right;white-space:nowrap">${x.semPreco?"<span class=muted>sem preço</span>":`<b>12x ${prBRL(x.parcela)}</b><br><span class="muted">à vista ${prBRL(x.avista)}</span>`}</span></div>`).join("")}</div></div>`:""}<table style="width:100%;border-collapse:collapse;font-size:.82rem"><thead><tr style="color:#7A7A82;text-align:left"><th>Modelo</th><th>Memória</th><th>Condição</th><th>À vista (R$)</th><th>Cartão</th>${pode?"<th></th>":""}</tr></thead><tbody>${S.precos.map(linha).join("")}</tbody></table>
   <div style="margin-top:12px"><div class="small muted" style="margin-bottom:4px">Modelos que <b>não existem mais lacrados</b> no mercado — a IA explica e oferece o mesmo modelo seminovo ou o lacrado atual:</div><textarea id="prSemL" rows="2" ${pode?"":"disabled"} style="width:100%;font-size:.8rem">${esc(r.semLacrado||"")}</textarea></div>
   ${pode?`<div style="display:flex;gap:8px;margin-top:12px;justify-content:space-between"><button type="button" class="ghost sm" data-prmais>+ Modelo</button><button type="button" class="pri sm" data-prsalva>Salvar tabela</button></div>`:""}</div>`};
  pinta();document.body.appendChild(o);
  o.addEventListener("input",e=>{const tr=e.target.closest("tr[data-i]");if(!tr)return;const x=S.precos[+tr.dataset.i];const k=e.target.dataset.k;
    if(k==="preco"){x.preco=+String(e.target.value).replace(/[^\d,]/g,"").replace(",",".")||0;tr.querySelector(".prparc").textContent=x.preco?"12x "+prBRL(Math.round(x.preco/12*100)/100):""}else x[k]=e.target.value});
  o.addEventListener("change",e=>{const tr=e.target.closest("tr[data-i]");if(tr&&e.target.dataset.k==="estado")S.precos[+tr.dataset.i].estado=e.target.value});
  o.addEventListener("click",async e=>{const t=e.target;if(t===o||t.closest("[data-prfecha]")){o.remove();return}
    if(t.closest("[data-prmais]")){S.precos.push({modelo:"",memoria:"",estado:"lacrado",preco:0});pinta();return}
    const tira=t.closest("[data-prtira]");if(tira){const i=+tira.dataset.prtira,ant=S.precos[i];S.precos.splice(i,1);pinta();if(typeof rcBarraDesfaz==="function")rcBarraDesfaz("Modelo tirado (salve para valer)",()=>{S.precos.splice(i,0,ant);pinta()});return}
    if(t.closest("[data-prsalva]")){t.disabled=true;t.textContent="Salvando…";
      try{const rr=await fetch("/api/ads?op=precos_salva",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({tabela:S.precos,quem:S.nome||"Paulo",semLacrado:(document.getElementById("prSemL")||{}).value})});const j=await rr.json();if(!rr.ok)throw new Error((j.error&&j.error.message)||"erro");
        r.atualizado=j.atualizado;r.por=j.por;r.semLacrado=j.semLacrado;S.precos=j.tabela;pinta();toast("✅ Tabela salva — a IA já usa os preços novos")}catch(err){toast("Não salvou: "+err.message);t.disabled=false;t.textContent="Salvar tabela"}}})}
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-precos]")){e.preventDefault();precosAbre()}});
// o botão entra ao lado de "⭐ Exemplos da loja"
{const _ex=exemplosBotao;exemplosBotao=function(){if(S._c3){favGaranta();return""}return _ex()+precosBotao()}}
// tela de 3 colunas: ⭐ e 💲 viram dois ícones pequenos no canto de cima, ao lado de "Conversas" (lista mais limpa)
{const _c=c3HTML;c3HTML=function(){const h=_c.apply(this,arguments),n=Object.keys(S.danFav||{}).length;
  const ic='<span class="c3mini"><button type="button" data-exemplos title="Exemplos da loja (respostas favoritas)">⭐'+(n?"<sup>"+n+"</sup>":"")+'</button><button type="button" data-precos title="Tabela de preços">💲</button></span>';
  return h.replace("<h3>Conversas</h3>",'<h3 style="display:flex;justify-content:space-between;align-items:center">Conversas'+ic+"</h3>")}}
(()=>{const st=document.createElement("style");st.textContent=".c3mini{display:flex;gap:4px}.c3mini button{width:26px;height:26px;padding:0;border-radius:8px;border:1px solid #2A2A30;background:#17171C;font-size:.78rem;line-height:1;cursor:pointer;position:relative}.c3mini button:hover{border-color:#5A4A1E}.c3mini sup{position:absolute;top:-5px;right:-5px;background:#5A4A1E;color:#FFD978;border-radius:8px;font-size:.55rem;padding:1px 4px}";document.head.appendChild(st)})();
// ÍCONE E NOME DA ABA: na DIANA aparece a logo da DIANA (barras douradas); no Miami Phone volta o ícone de sempre
const DIANA_ICO="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".6" stop-color="#E5B94F"/><stop offset="1" stop-color="#B7882C"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="#15151B"/><rect x="13" y="34" width="9" height="17" rx="3" fill="url(#g)"/><rect x="27.5" y="24" width="9" height="27" rx="3" fill="url(#g)"/><rect x="42" y="13" width="9" height="38" rx="3" fill="url(#g)"/></svg>');
let abaEra=null;
function abaMarca(){const naDiana=MP_DIANA||(!/^miamiphone\./.test(location.hostname)&&!!document.querySelector(".dshell"));if(naDiana===abaEra)return;abaEra=naDiana;
  let l=document.querySelector('link[rel="icon"]');if(!l){l=document.createElement("link");l.rel="icon";document.head.appendChild(l)}
  if(!l.dataset.orig)l.dataset.orig=l.getAttribute("href")||"/icon-192.png";
  if(naDiana){l.type="image/svg+xml";l.href=DIANA_ICO;document.title="DIANA CRM"}else{l.type="image/png";l.href=l.dataset.orig;document.title=MP_SITE?"Miami Phone":"Gerência"}}
{const _r2=render;render=function(){const x=_r2.apply(this,arguments);requestAnimationFrame(()=>requestAnimationFrame(()=>{try{abaMarca()}catch(_){}}));return x}}
setTimeout(()=>{try{abaMarca()}catch(_){}},1500);
// TELAS DA DIANA NO MESMO PADRÃO DA TELA DE CONVERSAS (computador): bordas mínimas e tudo um pouco mais compacto,
// para caber mais coisa sem rolar. A tela de conversas (3 colunas) já é compacta e não muda. Celular não muda.
(()=>{const st=document.createElement("style");st.textContent=`@media (min-width:900px){
 #dianaConteudo{padding:8px 12px 8px!important}
 body.dAtend #btnImprime{display:none!important}}`;document.head.appendChild(st)})();
// telas de atendimento (Conversas, CRM/Negócios): sem o botão flutuante "Imprimir / PDF" por cima do quadro
{const _ab=abaMarca;abaMarca=function(){abaEra=abaEra;const r=_ab.apply(this,arguments);try{document.body.classList.toggle("dAtend",!!document.querySelector(".c3")||["negocios","analise","atendimento"].includes(S.dianaSub))}catch(_){}return r}}

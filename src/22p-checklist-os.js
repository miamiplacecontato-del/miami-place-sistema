// ===== CHECKLIST DE ENTRADA DA OS + TERMO PARA O CLIENTE ASSINAR (Paulo, 07/12/2026) =====
// Na OS › aba Checklist: "📋 Checklist de entrada" abre uma folha com cada função (Funciona / Não funciona / Não testado),
// o estado físico, acessórios e o serviço. "Salvar checklist" grava na própria OS (extra.checkEntrada). "Imprimir termo" gera a folha para o cliente assinar.
// Display sem imagem → as outras funções ficam "não deu para testar" e o termo muda para o TERMO DE TELA QUEBRADA.
const CK_FUNC=[
 ["Tela",[["display","Display liga e mostra imagem"],["touch","Touch (toque) em toda a tela"],["brilho","Brilho / True Tone"],["prox","Sensor de proximidade"]]],
 ["Biometria e câmeras",[["faceid","Face ID / Touch ID"],["camtras","Câmera traseira (todas as lentes)"],["camfront","Câmera frontal"],["flash","Flash / lanterna"]]],
 ["Som",[["auricular","Alto-falante de ligação (auricular)"],["vivavoz","Alto-falante viva-voz"],["micro","Microfone"],["vibra","Vibração"]]],
 ["Botões",[["power","Botão Power (lateral)"],["volume","Botões de volume"],["silencio","Chave silencioso / Botão de Ação"]]],
 ["Conexões e carga",[["sinal","Sinal da operadora / chip"],["wifi","Wi-Fi"],["bt","Bluetooth"],["carga","Carrega no cabo (conector)"],["magsafe","Carregamento sem fio / MagSafe"]]]];
const CK_FIS=[["telaTrinc","Tela trincada ou riscada"],["tampaTrinc","Tampa traseira trincada"],["lentes","Lentes da câmera trincadas"],["lateral","Marcas de uso / arranhões na lateral"],["amassado","Amassado ou torto"],["umidade","Sinais de líquido / oxidação"],["aberto","Já foi aberto ou tem peça trocada"]];
const CK_ACS=[["capa","Capa"],["pelicula","Película"],["chip","Chip"],["carregador","Carregador / cabo"]];
const CK_ST={ok:["Funciona","#15803d"],nao:["Não funciona","#c62828"],nt:["Não testado","#6b7280"]};
const ckNovo=()=>({itens:{},fis:{},acs:{},bateria:"",senhaOk:"",icloud:"",servico:"",obs:"",em:"",por:""});
const ckForm=()=>{const m=mpS();return m&&m.form};
const ckSemTela=c=>c&&c.itens&&c.itens.display==="nao";
function ckAparelho(f){const a=(f.aparelhos||[])[0];if(!a)return"";if(typeof a==="string")return a;return[a.descricao||a.modelo,a.gb,a.cor].filter(Boolean).join(" ")+(a.imei?" · IMEI "+a.imei:a.serial?" · série "+a.serial:"")}
function ckVendedor(f){const L=(S.vnOp&&S.vnOp.vendedores)||[],v=L.find(x=>String(x[0])===String(f.vendedorId));return v?v[1]:""}
// resumo na aba Checklist da OS
function ckResumoOS(f){const c=f.checkEntrada,n=c?Object.values(c.itens||{}).filter(Boolean).length:0,ruins=c?Object.entries(c.itens||{}).filter(([,v])=>v==="nao").map(([k])=>(CK_FUNC.flatMap(g=>g[1]).find(x=>x[0]===k)||[,k])[1]):[];
 return`<div class="ckos"><button type="button" class="pri" data-ckabre>📋 ${c?"Abrir":"Fazer"} checklist de entrada</button>${c?`<button type="button" class="ghost" data-ckimprime>🖨 Imprimir termo para assinar</button>`:""}
  <div class="small" style="margin-top:6px">${c?`${ckSemTela(c)?"<b style='color:#c62828'>Display sem imagem</b> · termo de tela quebrada · ":""}${n} itens conferidos${ruins.length?" · <b style='color:#c62828'>não funciona:</b> "+esc(ruins.join(", ")):""}${c.em?" · feito "+new Date(c.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):""}`:"Confira o aparelho com o cliente antes de receber: cada função, o estado físico e os acessórios. Depois imprima o termo para ele assinar."}</div></div>`}
// a folha (janela por cima da OS)
function ckFolha(){const f=ckForm();if(!f||!S.ckAberto)return"";const c=S.ckRas||(S.ckRas=JSON.parse(JSON.stringify(f.checkEntrada||ckNovo()))),sem=ckSemTela(c);
 const seg=(k,v)=>`<div class="ckseg">${Object.entries(CK_ST).map(([s,[n,cor]])=>`<button type="button" data-ckit="${k}" data-ckv="${s}" aria-pressed="${v===s}" style="--c:${cor}">${n}</button>`).join("")}</div>`;
 const func=CK_FUNC.map(([g,L])=>`<div class="ckgr">${esc(g)}</div>`+L.map(([k,n])=>{const bloq=sem&&k!=="display";return`<div class="ckl${bloq?" ckbloq":""}"><span>${esc(n)}</span>${bloq?'<em>não deu para testar (tela sem imagem)</em>':seg(k,c.itens[k])}</div>`}).join("")).join("");
 const sn=(grupo,k,v)=>`<div class="ckseg">${[["sim","Sim","#c62828"],["nao","Não","#15803d"]].map(([s,n,cor])=>`<button type="button" data-ck${grupo}="${k}" data-ckv="${s}" aria-pressed="${v===s}" style="--c:${cor}">${n}</button>`).join("")}</div>`;
 return`<div class="ckfundo" data-ckfecha><div class="ckfolha" data-ckcaixa>
  <div class="cktopo"><div><b>📋 Checklist de entrada</b><small>OS ${esc(f.codigoMf||f.codigo||f.id||"nova")} · ${esc((f.cli&&f.cli.nome)||"cliente")} · ${esc(ckAparelho(f)||"aparelho")}</small></div><button type="button" class="ckx" data-ckfecha aria-label="Fechar">✕</button></div>
  <div class="ckcorpo">
   ${sem?`<div class="ckaviso">⚠️ <b>Display sem imagem:</b> não dá para testar as outras funções. O termo vai sair como <b>TERMO DE TELA QUEBRADA</b> — o cliente confirma que o aparelho chegou só com a tela quebrada e que o resto não pôde ser testado.</div>`:""}
   <div class="cksec">Funções</div>${func}
   <div class="cksec">Estado físico</div>${CK_FIS.map(([k,n])=>`<div class="ckl"><span>${esc(n)}</span>${sn("fis",k,c.fis[k])}</div>`).join("")}
   <div class="cksec">Informações</div>
   <div class="ckl"><span>Saúde da bateria (%)</span><input data-ckcampo="bateria" value="${esc(c.bateria)}" inputmode="numeric" placeholder="ex.: 87" ${sem?"disabled":""}></div>
   <div class="ckl"><span>Cliente passou a senha do aparelho</span>${sn("info","senhaOk",c.senhaOk)}</div>
   <div class="ckl"><span>Buscar iPhone (iCloud) desativado</span>${sn("info","icloud",c.icloud)}</div>
   <div class="cksec">Acessórios que ficaram com a loja</div><div class="ckacs">${CK_ACS.map(([k,n])=>`<label><input type="checkbox" data-ckacs="${k}" ${c.acs[k]?"checked":""}> ${esc(n)}</label>`).join("")}</div>
   <div class="cksec">O que vai ser feito / avaliado</div><textarea data-ckcampo="servico" rows="2" placeholder="ex.: troca de tela; avaliar bateria">${esc(c.servico||(f.servicos||[]).map(s=>s.servico).filter(Boolean).join(", ")||f.defeito||"")}</textarea>
   <div class="cksec">Observações</div><textarea data-ckcampo="obs" rows="2" placeholder="ex.: risco na lateral esquerda; cliente já sabia do Face ID">${esc(c.obs)}</textarea>
  </div>
  <div class="ckbts"><button type="button" class="ghost" data-ckfecha>Fechar</button><button type="button" class="ghost" data-ckimprime>🖨 Imprimir termo</button><button type="button" class="pri" data-cksalva>✓ Salvar checklist na OS</button></div>
 </div></div>${CK_CSS}`}
const CK_CSS=`<style>.ckos{margin:0 0 12px}.ckos button{margin:0 8px 6px 0}
.ckfundo{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}
.ckfolha{width:min(760px,100%);max-height:94vh;display:flex;flex-direction:column;background:#fff;color:#111;border-radius:14px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.4)}
.cktopo{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e5e7eb;background:#f8fafc}.cktopo b{font-size:1.05rem;color:#111}.cktopo small{display:block;color:#555;font-size:.78rem;margin-top:2px}
.ckx{border:0!important;background:#eef0f4!important;color:#333!important;border-radius:50%;width:34px;height:34px;cursor:pointer}
.ckcorpo{overflow-y:auto;padding:6px 18px 14px}.cksec{margin:16px 0 6px;font-weight:800;font-size:.76rem;letter-spacing:.06em;text-transform:uppercase;color:#0a1f75}.ckgr{margin:10px 0 2px;font-size:.74rem;font-weight:700;color:#6b7280}
.ckl{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px dashed #e5e7eb}.ckl span{font-size:.88rem;color:#111}.ckl em{font-size:.76rem;color:#9ca3af}.ckl input{width:110px;border:1px solid #d1d5db!important;background:#fff!important;color:#111!important;-webkit-text-fill-color:#111!important;border-radius:8px;padding:6px 8px}
.ckbloq span{color:#9ca3af}.ckseg{display:flex;gap:4px;flex:none}.ckseg button{border:1px solid #d1d5db!important;background:#fff!important;color:#374151!important;-webkit-text-fill-color:#374151!important;border-radius:8px;padding:5px 9px;font-size:.76rem;cursor:pointer;white-space:nowrap}
.ckseg button[aria-pressed=true]{background:var(--c)!important;border-color:var(--c)!important;color:#fff!important;-webkit-text-fill-color:#fff!important;font-weight:700}
.ckacs{display:flex;flex-wrap:wrap;gap:14px;font-size:.88rem;color:#111}.ckcorpo textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db!important;background:#fff!important;color:#111!important;-webkit-text-fill-color:#111!important;border-radius:8px;padding:8px;font:inherit;font-size:.88rem}
.ckaviso{margin-top:12px;background:#fef2f2;border:1px solid #fecaca;color:#7f1d1d;border-radius:10px;padding:10px 12px;font-size:.84rem}
.ckbts{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid #e5e7eb;background:#f8fafc}
@media (max-width:560px){.ckl{flex-direction:column;align-items:flex-start}.ckseg button{padding:7px 10px}}</style>`;
// janela por cima da tela do Miami Phone (a OS fica embaixo, do jeito que estava)
function ckPinta(){let w=document.getElementById("ckWrap");if(!S.ckAberto){if(w)w.remove();return}if(!w){w=document.createElement("div");w.id="ckWrap";document.body.appendChild(w)}const y=(w.querySelector(".ckcorpo")||{}).scrollTop||0;w.innerHTML=ckFolha();const c=w.querySelector(".ckcorpo");if(c)c.scrollTop=y}
document.addEventListener("click",e=>{if(!e.target.closest)return;const t=e.target.closest("[data-ckabre],[data-ckfecha],[data-ckcaixa],[data-ckit],[data-ckfis],[data-ckinfo],[data-cksalva],[data-ckimprime]");if(!t)return;
 if(t.hasAttribute("data-ckcaixa")&&t===e.target.closest("[data-ckabre],[data-ckfecha],[data-ckcaixa],[data-ckit],[data-ckfis],[data-ckinfo],[data-cksalva],[data-ckimprime]"))return; // clique dentro da folha, fora de botão
 e.preventDefault();e.stopPropagation();const f=ckForm();if(!f)return;
 if(t.hasAttribute("data-ckabre")){S.ckAberto=true;S.ckRas=null;return ckPinta()}
 if(t.hasAttribute("data-ckfecha")){S.ckAberto=false;S.ckRas=null;return ckPinta()}
 const c=S.ckRas;
 if(t.hasAttribute("data-ckimprime"))return ckImprime(f,c||f.checkEntrada);
 if(!c)return;
 if(t.hasAttribute("data-ckit")){const k=t.dataset.ckit;c.itens[k]=c.itens[k]===t.dataset.ckv?"":t.dataset.ckv;return ckPinta()}
 if(t.hasAttribute("data-ckfis")){const k=t.dataset.ckfis;c.fis[k]=c.fis[k]===t.dataset.ckv?"":t.dataset.ckv;return ckPinta()}
 if(t.hasAttribute("data-ckinfo")){const k=t.dataset.ckinfo;c[k]=c[k]===t.dataset.ckv?"":t.dataset.ckv;return ckPinta()}
 if(t.hasAttribute("data-cksalva")){if(!c.itens.display)return toast("Marque primeiro se o display liga e mostra imagem");
  c.em=new Date().toISOString();c.por=(typeof S.nomeUser==="string"&&S.nomeUser)||ckVendedor(f)||"";f.checkEntrada=JSON.parse(JSON.stringify(c));S.ckAberto=false;S.ckRas=null;ckPinta();mpVai(false);
  // grava na OS (mesmo botão "Salvar" da OS, sem fechar); OS ainda sem cliente/situação fica guardada no formulário até salvar
  setTimeout(()=>{const b=document.querySelector('[data-ossalva="1"]');if(b&&f.cli&&+f.situacaoId){b.click();toast("✓ Checklist salvo na OS")}else toast("✓ Checklist guardado — salve a OS para gravar")},60)}},true);
document.addEventListener("input",e=>{const t=e.target;if(!t||!t.hasAttribute||!S.ckRas)return;if(t.hasAttribute("data-ckcampo"))S.ckRas[t.dataset.ckcampo]=t.value;else if(t.hasAttribute("data-ckacs"))S.ckRas.acs[t.dataset.ckacs]=t.checked});
document.addEventListener("change",e=>{const t=e.target;if(t&&t.hasAttribute&&t.hasAttribute("data-ckacs")&&S.ckRas)S.ckRas.acs[t.dataset.ckacs]=t.checked});
// ---------- termo impresso ----------
function ckImprime(f,c){if(!c||!c.itens||!c.itens.display)return toast("Faça o checklist primeiro (pelo menos o display)");
 const sem=ckSemTela(c),cli=(f.cli&&f.cli.nome)||"",ap=ckAparelho(f)||"",os=f.codigoMf||f.codigo||f.id||"",hoje=new Date().toLocaleDateString("pt-BR"),vend=ckVendedor(f)||c.por||"";
 const st=v=>v?CK_ST[v][0]:"—",fis=v=>v==="sim"?"SIM":v==="nao"?"Não":"—";
 const linhasF=CK_FUNC.map(([g,L])=>`<tr class="g"><td colspan="2">${esc(g)}</td></tr>`+L.map(([k,n])=>`<tr><td>${esc(n)}</td><td class="${c.itens[k]==="nao"?"r":""}">${sem&&k!=="display"?"Não testado (tela sem imagem)":st(c.itens[k])}</td></tr>`).join("")).join("");
 const linhasFis=CK_FIS.map(([k,n])=>`<tr><td>${esc(n)}</td><td class="${c.fis[k]==="sim"?"r":""}">${fis(c.fis[k])}</td></tr>`).join("");
 const acs=CK_ACS.filter(([k])=>c.acs[k]).map(([,n])=>n).join(", ")||"nenhum";
 const termo=sem?`<h2>TERMO DE TELA QUEBRADA — TESTES IMPOSSIBILITADOS</h2>
  <p>Eu, <b>${esc(cli)||"_______________________"}</b>, declaro que entreguei à MIAMI PLACE o aparelho <b>${esc(ap)||"_______________________"}</b> com a <b>tela/display danificado e sem imagem</b>, motivo pelo qual <b>não foi possível testar as demais funções</b> (touch, Face ID/Touch ID, câmeras, alto-falantes, microfone, botões, sinal, Wi-Fi, carregamento e outras).</p>
  <p>Confirmo que, até onde sei, o aparelho apresenta <b>apenas o defeito de tela</b> informado nesta ordem de serviço. Estou ciente de que, após a troca da tela, outras funções podem apresentar defeitos <b>já existentes</b> que não puderam ser verificados na entrada; esses defeitos não decorrem do serviço da Miami Place e, se eu quiser consertá-los, serão orçados à parte e só serão feitos com a minha autorização.</p>`
 :`<h2>TERMO DE ENTRADA E CONFERÊNCIA DO APARELHO</h2>
  <p>Eu, <b>${esc(cli)||"_______________________"}</b>, declaro que entreguei à MIAMI PLACE o aparelho <b>${esc(ap)||"_______________________"}</b> e que <b>conferi junto com o atendente</b> o estado descrito neste checklist, com o qual concordo. As funções marcadas como "Não funciona" ou "Não testado" e as marcas físicas indicadas <b>já existiam na entrada</b> e não são de responsabilidade da loja.</p>`;
 const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Checklist OS ${esc(os)} — ${esc(cli)}</title><style>
  body{font:12px/1.45 Arial,Helvetica,sans-serif;color:#111;margin:22px}h1{font-size:17px;margin:0}h2{font-size:13px;margin:16px 0 6px;border-top:2px solid #111;padding-top:10px}.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:8px}
  .info{display:grid;grid-template-columns:1fr 1fr;gap:3px 18px;margin:10px 0}.col{display:grid;grid-template-columns:1fr 1fr;gap:16px}table{width:100%;border-collapse:collapse;margin-top:4px}td{border-bottom:1px solid #ddd;padding:3px 4px}td:last-child{text-align:right;font-weight:bold;white-space:nowrap}
  tr.g td{background:#f1f3f7;font-weight:bold;text-align:left}.r{color:#b91c1c}p{margin:6px 0;text-align:justify}ul{margin:4px 0 0 16px;padding:0}li{margin:2px 0}
  .ass{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:38px}.ass div{border-top:1px solid #111;padding-top:4px;text-align:center}@media print{body{margin:10mm}}</style></head><body>
  <div class="top"><div><h1>MIAMI PLACE</h1><div>Shopping Serramar · Caraguatatuba/SP</div></div><div style="text-align:right"><b>CHECKLIST DE ENTRADA · OS ${esc(os)}</b><div>${hoje}</div></div></div>
  <div class="info"><div><b>Cliente:</b> ${esc(cli)}</div><div><b>Atendente:</b> ${esc(vend)}</div><div><b>Aparelho:</b> ${esc(ap)}</div><div><b>Bateria:</b> ${sem?"não testada":esc(c.bateria?c.bateria+"%":"—")}</div><div><b>Senha informada:</b> ${fis(c.senhaOk)}</div><div><b>Buscar iPhone desativado:</b> ${fis(c.icloud)}</div><div style="grid-column:1/3"><b>Serviço / avaliação:</b> ${esc(c.servico||(f.servicos||[]).map(s=>s.servico).join(", ")||f.defeito||"")}</div><div style="grid-column:1/3"><b>Acessórios que ficaram na loja:</b> ${esc(acs)}</div>${c.obs?`<div style="grid-column:1/3"><b>Observações:</b> ${esc(c.obs)}</div>`:""}</div>
  <div class="col"><div><b>FUNÇÕES</b><table>${linhasF}</table></div><div><b>ESTADO FÍSICO</b><table>${linhasFis}</table></div></div>
  ${termo}
  <p><b>Condições do serviço</b> (Código de Defesa do Consumidor — Lei 8.078/1990):</p><ul>
   <li>Nenhum serviço além do autorizado será feito sem a minha aprovação prévia do orçamento (art. 40 do CDC).</li>
   <li>A garantia do serviço e das peças trocadas é de 90 dias a partir da retirada (art. 26, II, do CDC) e não cobre queda, contato com líquido, mau uso ou abertura do aparelho por terceiros.</li>
   <li>Aparelhos com sinais de queda, líquido ou oxidação podem apresentar novos defeitos durante ou depois do reparo, sem relação com o serviço executado.</li>
   <li>Recomendo fazer backup antes do serviço: a loja não se responsabiliza por perda de dados (fotos, contatos, aplicativos). Os dados do aparelho serão acessados só o necessário para o teste e o reparo, conforme a LGPD (Lei 13.709/2018).</li>
   <li>Depois do aviso de que o aparelho está pronto, devo retirá-lo em até 90 dias.</li></ul>
  <p>Li, conferi e concordo com o estado do aparelho descrito acima e com estas condições.</p>
  <div class="ass"><div>${esc(cli)||"Cliente"}<br>Assinatura do cliente · CPF: ____________________</div><div>${esc(vend)||"Atendente"}<br>Miami Place</div></div>
  <p style="margin-top:14px;color:#666;font-size:10px">Caraguatatuba, ${hoje}. Documento gerado pelo Miami Phone.</p>
  <script>setTimeout(()=>print(),300)<\/script></body></html>`;
 const w=window.open("","_blank");if(!w)return toast("O navegador bloqueou a janela de impressão — libere pop-ups para este site");w.document.open();w.document.write(html);w.document.close()}

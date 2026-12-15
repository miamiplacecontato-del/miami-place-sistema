// 04/12/2026 — MINHA OPERAÇÃO (pedido do Paulo): a 1ª tela do app DIANA CRM é o painel do próprio vendedor, com o que a DIANA
// mostra na Análise do atendimento: nota (IEC) de hoje e do mês, conversas do dia, acertos e erros de cada conversa, onde melhorar,
// objeções do dia e do mês, o que fazer agora e o placar. Embaixo continua a barra (Início, Conversas, CRM, Follow-up, Pós-compra).
// Servidor: GET /api/ads?op=minha_op (api/_minhaop.js), só do vendedor logado.
S.mo=S.mo||{d:null,carr:false,erro:"",per:"hoje",em:0};
function moCarrega(forca){const M=S.mo;if(M.carr)return;if(!forca&&M.d&&Date.now()-M.em<60000)return;M.carr=true;M.erro="";
  fetch("/api/ads?op=minha_op",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);M.d=j;M.em=Date.now()})
   .catch(e=>{M.erro=e.message}).finally(()=>{M.carr=false;if(S.tab==="crm"&&S.crmSub==="inicio"&&!S.crmChat&&!S.crmLead)render()})}
const moCor=n=>n==null?"#71717A":n>=90?"#22C55E":n>=80?"#84CC16":n>=70?"#EAB308":n>=60?"#F59E0B":n>=40?"#F97316":"#EF4444";
const moR=x=>"R$ "+Math.round(+x||0).toLocaleString("pt-BR");
const moPct=x=>x==null?"—":Math.round(x*100)+"%";
function moHTML(){const M=S.mo;moCarrega(false);
  const nome=esc(String(S.nome||"").split(/\s+/)[0]||"vendedor"),h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const topo=`<div class="motopo"><div><div class="mosauda">${sauda}, ${nome} 👋</div><div class="mosub">Como está a sua operação no WhatsApp</div></div><button type="button" class="moatu" data-moatu aria-label="Atualizar">↻</button></div>
   <div class="moseg">${[["hoje","Hoje"],["mes","Este mês"]].map(([k,n])=>`<button type="button" data-moper="${k}" aria-pressed="${M.per===k}">${n}</button>`).join("")}</div>`;
  if(!M.d)return`<div class="mo">${topo}<div class="mocard mocentro">${M.erro?"Não carreguei agora: "+esc(M.erro)+'<br><button type="button" class="mobt" data-moatu>Tentar de novo</button>':'<span class="mospin"></span> Lendo as suas conversas…'}</div></div>`;
  const P=M.d[M.per]||{},E=P.eu,N=P.nomes||{},hoje=M.per==="hoje";
  if(P.erro)return`<div class="mo">${topo}<div class="mocard mocentro">Não deu para ler a avaliação: ${esc(P.erro)}</div></div>`;
  let h2=topo;
  // 1. nota e números
  if(!E)h2+=`<div class="mocard mocentro">${hoje?"Ainda não tem conversa sua avaliada hoje. Assim que você atender, a DIANA avalia e aparece aqui.":"Ainda não tem conversa sua avaliada neste mês."}</div>`;
  else{const c=moCor(E.iec),dif=E.iec!=null&&P.iecLoja!=null?E.iec-P.iecLoja:null;
    h2+=`<div class="mocard monota"><div class="moanel" style="--c:${c};--p:${Math.max(0,Math.min(100,E.iec||0))}"><b>${E.iec==null?"—":Math.round(E.iec)}</b><span>de 100</span></div>
      <div class="monotatx"><div class="mofaixa" style="color:${c}">${esc(E.faixa||"")}</div><div class="mopeq">Nota do seu atendimento ${hoje?"hoje":"no mês"}</div>${dif!=null?`<div class="mopeq">${dif>=0?"▲ "+Math.round(dif)+" acima":"▼ "+Math.round(-dif)+" abaixo"} da média da loja (${Math.round(P.iecLoja)})</div>`:""}</div></div>
     <div class="monums">${[["💬",E.conversas,hoje?"conversas hoje":"conversas"],["💰",E.orcamentos,"orçamentos"],["↩️",E.retorno,"responderam o orçamento"],["⏱",E.tResp!=null?E.tResp+" min":"—","1ª resposta (média)"],["🔥",(E.leads||{}).quente||0,"leads quentes"],["✅",E.vendas,E.vendas?"vendas · "+moR(E.fat):"vendas"]].map(([i,v,t])=>`<div class="monum"><span>${i}</span><b>${v==null?"—":v}</b><small>${t}</small></div>`).join("")}</div>`}
  // 2. o que fazer agora
  const A=(P.acao||[]);if(A.length)h2+=`<div class="mocard"><h3>👉 O que fazer agora</h3>${A.map(a=>`<div class="moacao" role="button" tabindex="0" data-moabre="${esc(a.id)}" data-monome="${esc(a.cliente||"")}"><div class="moacl"><b>${esc(a.cliente||"Cliente")}</b>${a.produto?` · ${esc(a.produto)}`:""}<span class="mochip ${a.prioridade==="alta"?"alta":""}">${a.lead==="quente"?"🔥 quente":esc(a.lead||"")}</span></div><div class="mopeq">${esc(a.acao||"")}</div></div>`).join("")}</div>`;
  // 3. texto da IA (quando a gerência gerou a avaliação)
  const T=P.texto;if(T)h2+=`<div class="mocard"><h3>🧠 Recado da DIANA</h3>${T.elogio?`<p class="mobom">👏 ${esc(T.elogio)}</p>`:""}${(T.prioridade_hoje||[]).length?`<div class="mopeq" style="margin:8px 0 4px"><b>Foque nisso:</b></div><ul class="molista">${T.prioridade_hoje.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}${T.correcao?`<p><b>Como corrigir:</b> ${esc(T.correcao)}</p>`:""}${T.treino?`<p><b>Treino:</b> ${esc(T.treino)}</p>`:""}${T.meta?`<p><b>Meta:</b> ${esc(T.meta)}</p>`:""}</div>`;
  // 4. critérios: o que acertou e o que errou
  if(E&&E.criterios){const CL=P.criteriosLoja||{};h2+=`<div class="mocard"><h3>📊 Seu atendimento, ponto a ponto</h3>
    ${(E.forte||[]).length||(E.fraco||[]).length?`<div class="mofr">${(E.forte||[]).map(x=>`<span class="mochip bom">✓ ${esc(x)}</span>`).join("")}${(E.fraco||[]).map(x=>`<span class="mochip ruim">✗ ${esc(x)}</span>`).join("")}</div>`:""}
    ${Object.keys(N).map(k=>{const v=E.criterios[k],l=CL[k];return`<div class="mocrit"><div class="mocritt"><span>${esc(N[k])}</span><b style="color:${moCor(v)}">${v==null?"—":Math.round(v)}</b></div><div class="mobarra"><i style="width:${Math.max(0,Math.min(100,v||0))}%;background:${moCor(v)}"></i>${l!=null?`<em style="left:${Math.max(0,Math.min(100,l))}%" title="média da loja"></em>`:""}</div></div>`}).join("")}
    <div class="mopeq" style="margin-top:6px">O tracinho branco é a média da loja.</div></div>`}
  // 5. objeções
  if(E){const O=E.objecoes||[],PE=E.perdas||[];h2+=`<div class="mocard"><h3>🛡️ Objeções ${hoje?"de hoje":"do mês"}</h3>${O.length?O.map(([n,q])=>`<div class="molin"><span>${esc(n)}</span><b>${q}</b></div>`).join(""):'<div class="mopeq">Nenhuma objeção nas conversas avaliadas.</div>'}
    ${PE.length?`<div class="mopeq" style="margin:10px 0 4px"><b>Por que perdeu:</b></div>${PE.map(([n,q])=>`<div class="molin"><span>${esc(n)}</span><b>${q}</b></div>`).join("")}`:""}
    ${hoje?'<button type="button" class="mobt" data-moper="mes" style="margin-top:10px">Ver objeções do mês</button>':""}</div>`}
  // 6. placar
  const R=P.ranking||[],PL=M.d.placar||{};
  if(R.length||(PL.vendas||[]).length)h2+=`<div class="mocard"><h3>🏆 Placar</h3>${R.length?`<div class="mopeq" style="margin-bottom:6px">Nota do atendimento ${hoje?"hoje":"no mês"}</div>${R.map((x,i)=>`<div class="molin${x.eu?" eu":""}"><span>${i===0?"🥇":i===1?"🥈":i===2?"🥉":i+1+"º"} ${esc(x.nome)}${x.eu?" (você)":""}</span><b style="color:${moCor(x.iec)}">${x.iec==null?"—":Math.round(x.iec)}</b></div>`).join("")}`:""}
    ${(PL.vendas||[]).length?`<div class="mopeq" style="margin:12px 0 6px">${PL.fonte==="miamiphone"&&PL.vde?`Vendas do mês (${PL.vde.slice(8,10)}/${PL.vde.slice(5,7)} a ${PL.vate.slice(8,10)}/${PL.vate.slice(5,7)}) · direto do Miami Phone · bruto, limpo (sem a taxa da maquininha) e margem`:"Vendas dos últimos 7 dias"}</div>${PL.vendas.map((x,i)=>`<div class="molin${x.eu?" eu":""}"><span>${i+1}º ${esc(x.nome.charAt(0)+x.nome.slice(1).toLowerCase())}</span><span style="text-align:right"><b>${x.vendas} · ${moR(x.total)}</b>${x.margem!=null?`<br><small style="color:${x.margem>=25?"#22C55E":x.margem>=18?"#EAB308":"#EF4444"};font-weight:700">limpo ${moR(x.limpo)} · margem ${String(x.margem).replace(".",",")}% · lucro ${moR(x.lucro)}</small>`:""}</span></div>`).join("")}${PL.totalVendas?`<div class="molin" style="border-top:1px solid #2A2A30;margin-top:4px"><span><b>Loja</b></span><span style="text-align:right"><b>${PL.totalVendas} · ${moR(PL.totalValor)}</b>${PL.totalMargem!=null?`<br><small style="color:#A1A1AA;font-weight:700">limpo ${moR(PL.totalLimpo)} · margem ${String(PL.totalMargem).replace(".",",")}% · lucro ${moR(PL.totalLucro)}</small>`:""}</span></div>`:""}`:""}
    ${PL.loja?`<div class="mopeq" style="margin-top:10px">Loja na semana: 1ª resposta em ${PL.loja.respostaMin??"—"} min · ${moPct(PL.loja.orcRespondidos)} dos orçamentos responderam · ${moPct(PL.loja.followRespondidos)} dos follow-ups responderam</div>`:""}</div>`;
  // 7. conversa por conversa
  const C=P.conversas||[];if(C.length)h2+=`<div class="mocard"><h3>🔎 Conversa por conversa</h3>${C.map(c=>`<div class="moconv"><div class="mocritt"><span><b>${esc(c.cliente||"Cliente")}</b>${c.produto?" · "+esc(c.produto):""}${c.comprou?' <span class="mochip bom">comprou</span>':""}</span><b style="color:${moCor(c.nota10==null?null:c.nota10*10)}">${c.nota10==null?"—":c.nota10+"/10"}</b></div>
     ${c.resumo?`<div class="mopeq">${esc(c.resumo)}</div>`:""}${(c.acertos||[]).map(x=>`<div class="moac">✓ ${esc(x)}</div>`).join("")}${(c.erros||[]).map(x=>`<div class="moer">✗ ${esc(x)}</div>`).join("")}
     ${c.objecao&&!/sem obje/i.test(c.objecao)?`<div class="mopeq">🛡️ ${esc(c.objecao)}${c.objecao_trecho?`: “${esc(c.objecao_trecho)}”`:""}</div>`:""}</div>`).join("")}</div>`;
  h2+=`<div class="mopeq" style="text-align:center;margin:6px 0 18px">A DIANA avalia cada conversa sozinha, poucos minutos depois da última mensagem.</div>`;
  return`<div class="mo">${h2}</div>`}
(function(){const st=document.createElement("style");st.textContent=`
.mo{padding:calc(var(--sat,0px) + 10px) 14px 110px;color:#F4F4F5;max-width:720px;margin:0 auto}
.mo .motopo{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.mo .mosauda{font-size:1.55rem;font-weight:800;letter-spacing:-.02em;color:#fff}.mo .mosub{color:#A1A1AA;font-size:.85rem}
.mo .moatu{width:40px;height:40px;border-radius:50%;border:0;background:linear-gradient(180deg,var(--crmac2,#F2CB6B),var(--crmac,#E5B94F));color:#1d1a26;font-size:1.2rem;font-weight:800;flex:none}
.mo .moseg{display:flex;gap:6px;background:rgba(255,255,255,.07);border-radius:14px;padding:4px;margin-bottom:12px}
.mo .moseg button{flex:1;border:0;border-radius:11px;padding:9px;background:transparent;color:#D4D4D8;font-weight:700}
.mo .moseg button[aria-pressed="true"]{background:var(--crmac,#E5B94F);color:#1d1a26}
.mo .mocard{background:rgba(23,23,25,.86);border:1px solid rgba(255,255,255,.09);border-radius:18px;padding:16px;margin-bottom:12px;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.mo .mocard h3{margin:0 0 10px;font-size:1rem;color:#fff}.mo .mocard p{margin:8px 0 0;font-size:.88rem;line-height:1.45;color:#E4E4E7}
.mo .mocentro{text-align:center;color:#A1A1AA;padding:28px 16px}
.mo .monota{display:flex;align-items:center;gap:16px}
.mo .moanel{--c:#E5B94F;--p:0;width:96px;height:96px;flex:none;border-radius:50%;background:radial-gradient(circle,#141416 0 39px,transparent 40px),conic-gradient(var(--c) calc(var(--p)*1%),rgba(255,255,255,.1) 0);display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative}
.mo .moanel b,.mo .moanel span{position:relative}.mo .moanel b{font-size:1.9rem;line-height:1;color:#fff!important;-webkit-text-fill-color:#fff!important}.mo .moanel span{font-size:.65rem;color:#A1A1AA}
.mo .mofaixa{font-size:1.25rem;font-weight:800}.mo .mopeq{color:#A1A1AA;font-size:.8rem;line-height:1.4}
.mo .monums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.mo .monum{background:rgba(23,23,25,.86);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:10px 8px;text-align:center;display:flex;flex-direction:column;gap:2px}
.mo .monum b{font-size:1.2rem;color:#fff}.mo .monum small{font-size:.66rem;color:#A1A1AA;line-height:1.2}
.mo .moacao{padding:10px 0;border-top:1px solid rgba(255,255,255,.07);cursor:pointer}.mo .moacao:first-of-type{border-top:0}
.mo .moacl{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px}
.mo .mochip{display:inline-block;font-size:.66rem;font-weight:800;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,.1);color:#D4D4D8}
.mo .mochip.alta{background:rgba(239,68,68,.18);color:#FCA5A5}.mo .mochip.bom{background:rgba(34,197,94,.16);color:#86EFAC}.mo .mochip.ruim{background:rgba(239,68,68,.16);color:#FCA5A5}
.mo .mofr{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.mo .mocrit{margin:9px 0}.mo .mocritt{display:flex;justify-content:space-between;gap:8px;font-size:.86rem;margin-bottom:4px}
.mo .mobarra{position:relative;height:8px;border-radius:9px;background:rgba(255,255,255,.08)}.mo .mobarra i{display:block;height:100%;border-radius:9px}
.mo .mobarra em{position:absolute;top:-3px;width:2px;height:14px;background:#fff;border-radius:1px;margin-left:-1px}
.mo .molin{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid rgba(255,255,255,.06);font-size:.88rem}
.mo .molin.eu{color:var(--crmac2,#FFD978);font-weight:700}
.mo .moconv{padding:12px 0;border-top:1px solid rgba(255,255,255,.07)}.mo .moconv:first-of-type{border-top:0}
.mo .moac{color:#86EFAC;font-size:.84rem;margin-top:4px}.mo .moer{color:#FCA5A5;font-size:.84rem;margin-top:4px}
.mo .molista{margin:0;padding-left:18px;font-size:.88rem;line-height:1.5}.mo .mobom{color:#BBF7D0}
.mo .mobt{border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.06);color:#fff;border-radius:12px;padding:9px 14px;font-weight:700;width:100%}
.mo .mospin{display:inline-block;width:16px;height:16px;border:2px solid rgba(255,255,255,.2);border-top-color:var(--crmac,#E5B94F);border-radius:50%;animation:mogira .8s linear infinite;vertical-align:-3px;margin-right:6px}
@keyframes mogira{to{transform:rotate(360deg)}}
html.mpcrm body #main #dianaConteudo .mo .moseg button{flex:1!important;min-height:0!important;height:auto!important;border:0!important;border-radius:11px!important;padding:9px!important;background:transparent!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8!important;font-weight:700!important;box-shadow:none!important;font-size:.9rem!important;text-align:center!important;justify-content:center!important}
html.mpcrm body #main #dianaConteudo .mo .moseg button[aria-pressed="true"]{background:var(--crmac,#E5B94F)!important;color:#1d1a26!important;-webkit-text-fill-color:#1d1a26!important}
html.mpcrm body #main #dianaConteudo .mo .moatu{width:40px!important;height:40px!important;min-height:0!important;padding:0!important;border-radius:50%!important;border:0!important;background:linear-gradient(180deg,var(--crmac2,#F2CB6B),var(--crmac,#E5B94F))!important;color:#1d1a26!important;-webkit-text-fill-color:#1d1a26!important;font-size:1.2rem!important;display:inline-flex!important;align-items:center;justify-content:center}
html.mpcrm body #main #dianaConteudo .mo .moanel b{color:#fff!important;-webkit-text-fill-color:#fff!important}html.mpcrm body #main #dianaConteudo .mo .moanel span{color:#A1A1AA!important;-webkit-text-fill-color:#A1A1AA!important}
html.mpcrm body #main #dianaConteudo .mo .mobt{width:100%!important;min-height:0!important;border:1px solid rgba(255,255,255,.15)!important;background:rgba(255,255,255,.06)!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border-radius:12px!important;padding:9px 14px!important;font-weight:700!important;justify-content:center!important}`;document.head.appendChild(st)})();
// cliques
document.addEventListener("click",e=>{const t=e.target&&e.target.closest&&e.target.closest("[data-moper],[data-moatu],[data-moabre]");if(!t||!t.closest(".mo"))return;e.preventDefault();
  if(t.hasAttribute("data-moper")){S.mo.per=t.dataset.moper;if(typeof tique==="function")tique();render(true);return}
  if(t.hasAttribute("data-moatu")){if(typeof tique==="function")tique();moCarrega(true);render();return}
  if(t.hasAttribute("data-moabre")){S.crmSub="conversas";history.pushState({},"","#crm/conversas");S.semAnim=true;route();abreChat({id:t.dataset.moabre,tel:"",nome:t.dataset.monome||"",quem:"",foto:""})}});
// a tela entra no CRM do vendedor como a aba "Início" (#crm/inicio)
{const _v=VIEWS.crm;VIEWS.crm=()=>{if(mpEhCrm()&&S.crmSub==="inicio"&&!S.crmChat&&!S.crmLead){siteHashSync();return dianaShell("inicio",moHTML())}return _v()}}
// 14/12 (Paulo: "tem que atualizar sempre todas as vendas toda hora"): com a tela Início aberta, o placar e a avaliação recarregam sozinhos a cada 1 min
siVivo(()=>{if(S.tab==="crm"&&S.crmSub==="inicio"&&!S.crmChat&&!S.crmLead&&!document.hidden)moCarrega(true)},60000);
siVivo(()=>{if(S.dianaSub==="avaliacao"&&!document.hidden)avCarrega(true)},120000);

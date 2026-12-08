// ---------- 🐞 RASTREADOR (Paulo, 08/12/2026: "a DIANA no Mac está dando bug, quero rastrear absolutamente tudo") ----------
// DIANA › Rastreador (só o gerente). Mostra o que public/rastro.js gravou de cada aparelho: erros de tela, chamadas que
// falharam, demoras, travamentos, tela branca e cada abertura — com aparelho, navegador, quem estava logado e os cliques
// antes do problema. Servidor: api/_rastro.js (POST /api/auth?rastro=1 {op:"lista"}).
S.rastro=S.rastro||{dias:1,disp:"",tipo:"problemas",q:"",usuario:"",sessao:"",d:null,carr:false,erro:"",aberto:{}};
const RA_COR={erro:"#F87171",api:"#FB923C",lento:"#FACC15","travou":"#F472B6","arquivo":"#C084FC","tela branca":"#F87171",console:"#94A3B8",abriu:"#4ADE80",aviso:"#60A5FA"};
const RA_NOME={erro:"Erro na tela",api:"Servidor falhou",lento:"Demorou","travou":"Travou","arquivo":"Arquivo não carregou","tela branca":"Tela branca",console:"Aviso interno",abriu:"Abriu",aviso:"Aviso"};
function raCarrega(){const R=S.rastro;if(R.carr)return;R.carr=true;R.erro="";
 fetch("/api/auth?rastro=1",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"lista",dias:R.dias,disp:R.disp,tipo:R.tipo,q:R.q,usuario:R.usuario,sessao:R.sessao})})
  .then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);R.d=j;R.em=Date.now()})
  .catch(e=>{R.erro=e.message}).finally(()=>{R.carr=false;if(S.dianaSub==="rastreador")mpVai(false)})}
const raHora=t=>{const d=new Date(t);return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})+" "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"})};
const raTag=t=>`<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:.7rem;font-weight:800;background:${RA_COR[t]||"#60A5FA"}22;color:${RA_COR[t]||"#60A5FA"};border:1px solid ${RA_COR[t]||"#60A5FA"}55;white-space:nowrap">${esc(RA_NOME[t]||t)}</span>`;
const RA_ICO={Mac:"🖥️",Windows:"💻",iPhone:"📱",iPad:"📲",Android:"🤖",Linux:"🐧",Outro:"❔"};
// texto para colar no Claude: o que está filtrado na tela, com detalhes
function raTexto(){const d=S.rastro.d;if(!d)return"";const L=["RASTREADOR DIANA — "+new Date().toLocaleString("pt-BR")+" — filtro: "+JSON.stringify({dias:S.rastro.dias,aparelho:S.rastro.disp||"todos",tipo:S.rastro.tipo,busca:S.rastro.q,sessao:S.rastro.sessao}),"","MAIS FREQUENTES:"];
 d.resumo.slice(0,20).forEach(r=>L.push("- "+r.n+"x ["+r.tipo+"] "+r.msg+" · aparelhos: "+(r.disps||[]).join(", ")+" · quem: "+(r.usuarios||[]).join(", ")));
 L.push("","ÚLTIMOS (detalhes):");
 d.itens.slice(0,40).forEach(x=>{L.push("• "+raHora(x.em)+" ["+x.tipo+"] "+x.msg+" | "+x.disp+" · "+x.nav+" | "+x.usuario+" | tela "+x.tela+" | "+(x.versao||"?")+" | sessão "+x.sessao);const g=x.dados||{};
  for(const k of ["arquivo","linha","coluna","ms","resposta","pilha"])if(g[k]!=null&&g[k]!=="")L.push("    "+k+": "+String(g[k]).replace(/\n/g," ⏎ ").slice(0,700));
  if(g.passos&&g.passos.length)L.push("    passos: "+g.passos.join(" → "));if(g.ua)L.push("    ua: "+g.ua)});
 return L.join("\n")}
function dianaRastreador(){const R=S.rastro;if(!R.d&&!R.carr&&!R.erro)raCarrega();const d=R.d;
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:16px;margin-bottom:14px";
 const inp="background:#202024;border:1px solid #303034;color:#F4F4F5;border-radius:10px;padding:8px 10px;font-size:.85rem";
 const bt=(attr,t,pri)=>`<button type="button" ${attr} style="border:1px solid ${pri?"#E5B94F":"#303034"};background:${pri?"linear-gradient(135deg,#FFD978,#E5B94F)":"#202024"};color:${pri?"#141006":"#E4E4E7"};border-radius:10px;padding:8px 14px;font-weight:800;cursor:pointer;font-size:.82rem">${t}</button>`;
 const chip=(v,t)=>`<button type="button" data-radisp="${esc(v)}" style="border:1px solid ${R.disp===v?"#E5B94F":"#303034"};background:${R.disp===v?"#E5B94F22":"#202024"};color:${R.disp===v?"#FFD978":"#D4D4D8"};border-radius:999px;padding:6px 12px;font-weight:700;cursor:pointer;font-size:.8rem">${t}</button>`;
 const pd=(d&&d.porDisp)||[];
 const topo=`<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px"><div><div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em">🐞 RASTREADOR · TUDO QUE ACONTECE EM CADA APARELHO</div><h2 style="margin:4px 0 0;font-size:1.5rem;font-weight:800;color:#F4F4F5">O que deu errado, onde e com quem</h2><div style="color:#A1A1AA;font-size:.82rem;margin-top:4px">Erros da tela, servidor que falhou, demora, travamento e tela branca — com o aparelho, o navegador e os cliques antes do problema.</div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">${bt("data-racopia","📋 Copiar para o Claude",1)}${bt("data-raatualiza",R.carr?"Atualizando…":"↻ Atualizar")}</div></div>
  <div style="${box};display:flex;flex-direction:column;gap:10px">
   <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${chip("","Todos os aparelhos")}${pd.map(x=>chip(x.disp,(RA_ICO[x.disp]||"❔")+" "+esc(x.disp)+` <span style="opacity:.7">· ${x.problemas} problema${x.problemas===1?"":"s"} · ${x.sessoes} abertura${x.sessoes===1?"":"s"}</span>`)).join("")}</div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <select data-radias style="${inp};width:auto">${[[1,"Últimas 24 horas"],[2,"Últimos 2 dias"],[7,"Últimos 7 dias"],[30,"Últimos 30 dias"]].map(([v,t])=>`<option value="${v}"${+R.dias===v?" selected":""}>${t}</option>`).join("")}</select>
    <select data-ratipo style="${inp};width:auto">${[["problemas","Só problemas"],["tudo","Tudo (inclui aberturas)"],...Object.keys(RA_NOME).map(k=>[k,RA_NOME[k]])].map(([v,t])=>`<option value="${esc(v)}"${R.tipo===v?" selected":""}>${esc(t)}</option>`).join("")}</select>
    <select data-rausu style="${inp};width:auto"><option value="">Todas as pessoas</option>${((d&&d.usuarios)||[]).map(u=>`<option value="${esc(u.usuario)}"${R.usuario===u.usuario?" selected":""}>${esc(u.usuario)} (${u.n})</option>`).join("")}</select>
    <input data-raq value="${esc(R.q)}" placeholder="Buscar no erro, tela ou navegador… (Enter)" style="${inp};flex:1;min-width:220px">
    ${R.sessao?bt("data-rasemsessao","✕ Sair desta sessão ("+esc(R.sessao)+")"):""}</div></div>`;
 if(R.erro&&!d)return dianaShell("rastreador",topo+`<div style="${box};color:#F87171">Não carregou: ${esc(R.erro)}</div>`);
 if(!d)return dianaShell("rastreador",topo+`<div style="${box};text-align:center;color:#A1A1AA;padding:40px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo o rastro dos aparelhos…</div>`);
 const resumo=d.resumo.length?d.resumo.map(r=>`<div data-raq2="${esc(r.msg)}" role="button" tabindex="0" style="display:flex;gap:10px;align-items:flex-start;padding:10px;border-radius:12px;cursor:pointer;border:1px solid #232327;margin-bottom:6px;background:#1B1B1F">
   <div style="min-width:44px;text-align:center;font-weight:900;font-size:1.1rem;color:#F4F4F5">${r.n}<div style="font-size:.62rem;color:#71717A;font-weight:600">vezes</div></div>
   <div style="flex:1;min-width:0"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:3px">${raTag(r.tipo)}<span style="color:#71717A;font-size:.74rem">último ${raHora(r.ultimo)} · ${(r.disps||[]).map(x=>(RA_ICO[x]||"")+" "+esc(x)).join(", ")} · ${(r.usuarios||[]).map(esc).join(", ")}</span></div><div style="color:#E4E4E7;font-size:.86rem;word-break:break-word">${esc(r.msg)}</div></div></div>`).join(""):`<div style="color:#4ADE80;text-align:center;padding:20px">✓ Nenhum problema nesse filtro.</div>`;
 const det=x=>{const g=x.dados||{},lin=(k,v)=>v==null||v===""?"":`<div style="margin-top:6px"><span style="color:#A1A1AA;font-weight:700;font-size:.74rem">${k}</span><div style="color:#D4D4D8;font-size:.78rem;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,Menlo,Consolas,monospace;background:#111113;border-radius:8px;padding:6px 8px;margin-top:2px">${esc(String(v))}</div></div>`;
  return`<div style="margin:6px 0 2px 0;padding:8px 10px;border-left:3px solid ${RA_COR[x.tipo]||"#60A5FA"};background:#141416;border-radius:0 10px 10px 0">
   <div style="color:#A1A1AA;font-size:.76rem">Versão ${esc(x.versao||"?")} · tela <b style="color:#E4E4E7">${esc(x.tela||"")}</b> · ${bt(`data-rasessao="${esc(x.sessao)}"`,"Ver tudo desta sessão")}</div>
   ${g.passos&&g.passos.length?lin("O que a pessoa fez antes (do mais antigo ao mais novo)",g.passos.join("\n")):""}${lin("Resposta do servidor",g.resposta)}${lin("Tempo",g.ms!=null?(g.ms/1000).toFixed(1)+" s":"")}${lin("Arquivo / linha",g.arquivo?g.arquivo+":"+g.linha+":"+g.coluna:"")}${lin("Pilha do erro",g.pilha)}${lin("Navegador completo",g.ua)}${lin("Tela do aparelho",g.tela_px)}${g.online===false?lin("Internet","sem internet naquele momento"):""}</div>`};
 const itens=d.itens.map(x=>`<div style="border-bottom:1px solid #222226;padding:8px 2px"><div data-raabre="${x.id}" role="button" tabindex="0" style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">
   <div style="color:#71717A;font-size:.74rem;min-width:112px;padding-top:2px">${raHora(x.em)}</div>
   <div style="flex:1;min-width:0"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${raTag(x.tipo)}<span style="color:#E4E4E7;font-weight:700;font-size:.8rem">${RA_ICO[x.disp]||""} ${esc(x.disp)}</span><span style="color:#A1A1AA;font-size:.76rem">${esc(x.nav||"")}</span><span style="color:#E5B94F;font-size:.76rem;font-weight:700">${esc(x.usuario||"")}</span></div>
   <div style="color:#D4D4D8;font-size:.84rem;margin-top:3px;word-break:break-word">${esc(x.msg)}</div></div><div style="color:#71717A">${R.aberto[x.id]?"▾":"▸"}</div></div>${R.aberto[x.id]?det(x):""}</div>`).join("")||`<div style="color:#A1A1AA;text-align:center;padding:20px">Nada registrado nesse filtro ainda.</div>`;
 return dianaShell("rastreador",topo+`<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:0">
  <div style="${box}"><div style="font-weight:800;color:#F4F4F5;margin-bottom:10px">🔁 Mais frequentes <span style="color:#71717A;font-weight:600;font-size:.78rem">(clique para ver só esse)</span></div>${resumo}</div>
  <div style="${box}"><div style="font-weight:800;color:#F4F4F5;margin-bottom:6px">🕒 Linha do tempo <span style="color:#71717A;font-weight:600;font-size:.78rem">(${d.itens.length}${d.itens.length>=300?"+":""} · clique para ver os detalhes e os passos)</span></div>${itens}</div></div>`)}
document.addEventListener("click",e=>{if(!e.target.closest||S.dianaSub!=="rastreador")return;const t=e.target.closest("[data-radisp],[data-raatualiza],[data-racopia],[data-raabre],[data-rasessao],[data-rasemsessao],[data-raq2]");if(!t)return;const R=S.rastro;
 if(t.hasAttribute("data-rasessao")){e.stopPropagation();R.sessao=t.dataset.rasessao;R.tipo="tudo";R.q="";R.d=null;raCarrega();return mpVai(false)}
 if(t.hasAttribute("data-raabre")){R.aberto[t.dataset.raabre]=!R.aberto[t.dataset.raabre];return mpVai(false)}
 if(t.hasAttribute("data-racopia")){const tx=raTexto();(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(tx):Promise.reject()).then(()=>toast("✓ Copiado — cole na conversa com o Claude"),()=>{const a=document.createElement("textarea");a.value=tx;document.body.appendChild(a);a.select();try{document.execCommand("copy");toast("✓ Copiado")}catch(_){alert(tx.slice(0,3000))}a.remove()});return}
 if(t.hasAttribute("data-radisp"))R.disp=t.dataset.radisp;
 if(t.hasAttribute("data-rasemsessao")){R.sessao="";R.tipo="problemas"}
 if(t.hasAttribute("data-raq2"))R.q=t.dataset.raq2.slice(0,100);
 R.d=null;raCarrega();mpVai(false)});
document.addEventListener("change",e=>{if(S.dianaSub!=="rastreador"||!e.target.matches)return;const R=S.rastro,t=e.target;
 if(t.matches("[data-radias]"))R.dias=+t.value;else if(t.matches("[data-ratipo]"))R.tipo=t.value;else if(t.matches("[data-rausu]"))R.usuario=t.value;else if(t.matches("[data-raq]"))R.q=t.value.trim();else return;
 R.d=null;raCarrega();mpVai(false)});
document.addEventListener("keydown",e=>{if(e.key!=="Enter"||S.dianaSub!=="rastreador"||!e.target.matches||!e.target.matches("[data-raq]"))return;e.preventDefault();e.target.blur()});

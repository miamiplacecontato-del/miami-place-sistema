// ---------- PLACAR DA SEMANA (aba Análise do atendimento) — servidor: api/_placar.js (op=placar) ----------
// Últimos 7 dias contra os 7 anteriores: 1ª resposta, orçamentos e follow-ups respondidos, vendas por origem/gatilho, ticket por vendedor, dias até a venda.
S.pl=S.pl||{d:null,carr:false,erro:""};
function plCarrega(){const P=S.pl;if(P.carr)return;P.carr=true;fetch("/api/ads?op=placar",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);P.d=j;P.em=Date.now();P.erro=""}).catch(e=>{P.erro=e.message}).finally(()=>{P.carr=false;if(S.dianaSub==="analise")mpVai(false)})}
function plHtml(){
 const P=S.pl;if(!P.d&&!P.carr&&!P.erro)plCarrega();else if(P.d&&Date.now()-(P.em||0)>600000&&!P.carr)plCarrega();
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:18px;margin-bottom:16px";
 if(P.erro&&!P.d)return`<div style="${box};color:#F87171">Placar da semana não carregou: ${esc(P.erro)}</div>`;
 if(!P.d)return`<div style="${box};color:#A1A1AA;text-align:center"><i class="fa-solid fa-spinner fa-spin"></i> Montando o placar da semana…</div>`;
 const A=P.d.atual,B=P.d.anterior,pc=v=>v==null?"—":Math.round(v*100)+"%",rs=v=>v==null?"—":"R$ "+Math.round(v).toLocaleString("pt-BR"),min=v=>v==null?"—":v<60?Math.round(v)+" min":(v/60).toFixed(1).replace(".",",")+" h",dd=v=>v==null?"—":v<1?"no mesmo dia":(Math.round(v*10)/10+"").replace(".",",")+" dias";
 // seta: melhor = verde. menor=true quando número menor é melhor (tempo, dias)
 const seta=(a,b,menor)=>{if(a==null||b==null||a===b)return"";const bom=menor?a<b:a>b;return`<span style="color:${bom?"#22C55E":"#EF4444"};font-size:.78rem">${a>b?"▲":"▼"}</span>`};
 const card=(t,v,sub,s)=>`<div style="background:#1d1d20;border:1px solid #29292D;border-radius:14px;padding:14px"><div style="color:#929299;font-size:.74rem;font-weight:700;letter-spacing:.05em">${t}</div><div style="font-size:1.6rem;font-weight:900;color:#F4F4F5;-webkit-text-fill-color:#F4F4F5;margin:3px 0">${v} ${s||""}</div><div style="color:#A1A1AA;font-size:.76rem">${sub}</div></div>`;
 const lin=(L,tot)=>L.length?L.slice(0,8).map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;border-top:1px solid #202024;padding:6px 0;font-size:.82rem"><span style="color:#E4E4E7">${esc(x.nome)}</span><span style="color:#A1A1AA">${x.vendas} venda${x.vendas>1?"s":""} · ${tot==="ticket"?"ticket "+rs(x.ticket):rs(x.total)}</span></div>`).join(""):`<div style="color:#6b6680;font-size:.8rem">Nada ainda.</div>`;
 const V=A.vendas;
 return`<div style="${box}"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px"><div><div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em"><i class="fa-solid fa-trophy"></i> PLACAR DA SEMANA</div><div style="color:#929299;font-size:.8rem">Últimos 7 dias · seta = comparação com os 7 dias antes</div></div></div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
 ${card("1ª RESPOSTA (mediana)",min(A.resposta.medianaMin),pc(A.resposta.ate15)+" em até 15 min · "+A.resposta.n+" conversas",seta(A.resposta.medianaMin,B.resposta.medianaMin,true))}
 ${card("ORÇAMENTOS RESPONDIDOS",pc(A.orcamentos.pct),A.orcamentos.respondidos+" de "+A.orcamentos.n+" (em até 24 h)",seta(A.orcamentos.pct,B.orcamentos.pct))}
 ${card("FOLLOW-UPS RESPONDIDOS",pc(A.followups.pct),A.followups.respondidos+" de "+A.followups.n+" (em até 48 h)",seta(A.followups.pct,B.followups.pct))}
 ${card("DIAS DO 1º ORÇAMENTO À VENDA",dd(A.diasAteVenda.medianaDias),A.diasAteVenda.mesmoDia==null?"sem dado":pc(A.diasAteVenda.mesmoDia)+" fecham no mesmo dia · "+A.diasAteVenda.n+" vendas medidas",seta(A.diasAteVenda.medianaDias,B.diasAteVenda.medianaDias,true))}
 ${card("VENDAS (acima de R$ 300)",V.n,rs(V.total)+" · ticket "+rs(V.ticket),seta(V.n,B.vendas.n))}
 </div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:14px">
 <div><div style="color:#929299;font-size:.74rem;font-weight:700;margin-bottom:4px">VENDAS POR ORIGEM</div>${lin(V.porOrigem)}</div>
 <div><div style="color:#929299;font-size:.74rem;font-weight:700;margin-bottom:4px">TICKET POR VENDEDOR</div>${lin(V.porVendedor.slice().sort((a,b)=>b.ticket-a.ticket),"ticket")}</div>
 <div><div style="color:#929299;font-size:.74rem;font-weight:700;margin-bottom:4px">VENDAS POR GATILHO</div>${V.porGatilho.length?lin(V.porGatilho):`<div style="color:#6b6680;font-size:.8rem">Ainda não marcado: ${V.semGatilho} venda${V.semGatilho===1?"":"s"} sem gatilho. Falta o campo "Motivo do fechamento" na venda.</div>`}</div>
 </div></div>`}

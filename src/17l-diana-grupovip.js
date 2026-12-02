// ---------- GRUPO VIP: análise completa (aba em Marketing) — servidor: api/_vipanalise.js (op=vip_analise) ----------
S.gv=S.gv||{d:null,carr:false,erro:""};
function gvCarrega(){const G=S.gv;if(G.carr)return;G.carr=true;fetch("/api/ads?op=vip_analise",{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);G.d=j;G.em=Date.now();G.erro=""}).catch(e=>{G.erro=e.message}).finally(()=>{G.carr=false;if(S.dianaSub==="grupovip")mpVai(false)})}
function dianaGrupoVip(){
 const G=S.gv;if(!G.d&&!G.carr&&!G.erro)gvCarrega();else if(G.d&&Date.now()-(G.em||0)>300000&&!G.carr)gvCarrega();
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:18px;margin-bottom:16px",tit=(t,s)=>`<div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em;margin-bottom:2px">${t}</div>${s?`<div style="color:#929299;font-size:.8rem;margin-bottom:10px">${s}</div>`:""}`;
 const topo=`<div style="margin-bottom:16px"><div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em"><i class="fa-solid fa-gem"></i> MARKETING</div><h2 style="margin:4px 0 0;font-size:1.6rem;font-weight:900;color:#F4F4F5;-webkit-text-fill-color:#F4F4F5">Grupo VIP · análise completa</h2><div style="color:#929299;font-size:.82rem;margin-top:3px">Quem entra, quem sai, convites, anúncio do grupo e o que o grupo vende.</div></div>`;
 if(G.erro&&!G.d)return dianaShell("grupovip",topo+`<div style="${box};color:#F87171">Não carregou: ${esc(G.erro)}</div>`);
 if(!G.d)return dianaShell("grupovip",topo+`<div style="${box};color:#A1A1AA;text-align:center;padding:30px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo o grupo, as mensagens e o anúncio…</div>`);
 const D=G.d,M=D.movimento,C=D.convites,F=D.funil,A=D.anuncio||{},T=D.atividade,V=D.vendas;
 const n=v=>v==null?"—":(+v).toLocaleString("pt-BR"),rs=v=>v==null?"—":"R$ "+(+v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}),rs0=v=>v==null?"—":"R$ "+Math.round(v).toLocaleString("pt-BR"),pc=v=>v==null?"—":String(v).replace(".",",")+"%";
 const card=(t,v,s,cor)=>`<div style="background:#1d1d20;border:1px solid #29292D;border-radius:14px;padding:14px"><div style="color:#929299;font-size:.72rem;font-weight:700;letter-spacing:.05em">${t}</div><div style="font-size:1.6rem;font-weight:900;color:${cor||"#F4F4F5"};-webkit-text-fill-color:${cor||"#F4F4F5"};margin:3px 0">${v}</div><div style="color:#A1A1AA;font-size:.76rem">${s||""}</div></div>`;
 const grade=x=>`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">${x}</div>`;
 const dia=d=>{const t=new Date(d);return isNaN(t)?"":t.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})};
 const barras=(L,campo,cor)=>{const mx=Math.max(1,...L.map(x=>x[campo]));return`<div style="display:flex;align-items:flex-end;gap:3px;height:70px;margin-top:6px">${L.map(x=>`<div title="${dia(x.dia)}: ${x[campo]}" style="flex:1;background:${cor};opacity:.85;border-radius:3px 3px 0 0;height:${Math.max(3,x[campo]/mx*100)}%"></div>`).join("")}</div>`};
 const medindo=M.medindoDesde?`medindo desde ${new Date(M.medindoDesde).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}`:"";
 const aviso=`<div style="background:#2a2108;border:1px solid #5a4614;border-radius:12px;padding:12px;font-size:.82rem;color:#E5B94F;margin-bottom:16px"><i class="fa-solid fa-circle-info"></i> O WhatsApp não guarda quem entrou e quem saiu antes de hoje. A contagem de entradas e saídas começou agora (${medindo}) e fica mais certa a cada dia. O resto abaixo usa o histórico que já existe.</div>`;
 const sec1=`<div style="${box}">${tit("O GRUPO AGORA","Criado em 17/03/2026 · "+esc(D.grupo.nome||""))}${grade(
  card("MEMBROS",n(D.grupo.membros),"hoje no grupo")+
  card("ENTRARAM",n(M.entraram),"desde que começamos a medir","#22C55E")+
  card("SAÍRAM",n(M.sairam),"desde que começamos a medir","#EF4444")+
  card("SALDO",(M.saldo>0?"+":"")+n(M.saldo),"entraram − saíram")+
  card("MÉDIA POR DIA",n(M.mediaEntramDia)+" / "+n(M.mediaSaemDia),"entram / saem · "+n(M.diasMedidos)+" dia(s) medido(s)")+
  card("ÚLTIMAS 24 H",n(M.ult24h.entraram)+" / "+n(M.ult24h.sairam),"entraram / saíram"))}
  ${M.porDia&&M.porDia.length?`<div style="margin-top:12px;color:#929299;font-size:.74rem;font-weight:700">ENTRADAS POR DIA</div>${barras(M.porDia,"entraram","#22C55E")}<div style="margin-top:8px;color:#929299;font-size:.74rem;font-weight:700">SAÍDAS POR DIA</div>${barras(M.porDia,"sairam","#EF4444")}`:""}</div>`;
 const sec2=`<div style="${box}">${tit("CONVITES ENVIADOS","Mensagens da loja com o link do grupo, uma por conversa")}${grade(
  card("CONVITES",n(C.enviados),"conversas que receberam o link")+
  card("ENTRARAM",n(C.entraramDeles),pc(C.pctEntrou)+" dos convidados estão no grupo hoje")+
  card("MAIOR DIA",C.maiorDia?n(C.maiorDia.chats):"—",C.maiorDia?dia(C.maiorDia.dia):""))}
  ${C.porDia&&C.porDia.length?`<div style="margin-top:12px;color:#929299;font-size:.74rem;font-weight:700">CONVITES POR DIA (últimos 30 dias com envio)</div>${barras(C.porDia.map(x=>({dia:x.dia,chats:x.chats})),"chats","#A855F7")}`:""}</div>`;
 const aq=A.erro?`<div style="color:#F87171">Meta: ${esc(A.erro)}</div>`:`${grade(
  card("GASTO",rs(A.gasto),esc(A.nome||"")+" · "+(A.status==="ACTIVE"?"ativa":esc(A.status||"")))+
  card("CONVERSAS INICIADAS",n(A.conversas),"custo "+rs(A.custoConversa)+" por conversa")+
  card("CLIQUES NO LINK",n(A.cliques),"custo "+rs(A.custoClique)+" por clique · alcance "+n(A.alcance))+
  card("CUSTO POR MEMBRO",A.custoPorMembro?rs(A.custoPorMembro):"—","gasto desde "+(A.desdeMedicao?A.desdeMedicao.desde.split("-").reverse().slice(0,2).join("/"):"")+" ÷ quem chamou e está no grupo","#E5B94F"))}
  ${A.porDia&&A.porDia.length?`<div style="margin-top:12px;color:#929299;font-size:.74rem;font-weight:700">CONVERSAS POR DIA (Meta)</div>${barras(A.porDia,"conversas","#3B82F6")}`:""}`;
 const sec3=`<div style="${box}">${tit("O ANÚNCIO DO GRUPO RENDE?","Campanha no Meta e o que aconteceu com quem clicou")}${aq}
  <div style="margin-top:14px;color:#929299;font-size:.74rem;font-weight:700">DEPOIS DO CLIQUE (conversas guardadas no sistema desde ${F.primeiroLead?dia(F.primeiroLead):"—"})</div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:8px">
  ${card("CHAMARAM",n(F.chamaram),"pelo anúncio do grupo")}${card("LOJA RESPONDEU",n(F.loja_respondeu),pc(F.chamaram?Math.round(F.loja_respondeu/F.chamaram*1000)/10:null))}${card("RECEBERAM O LINK",n(F.receberamLink),pc(F.chamaram?Math.round(F.receberamLink/F.chamaram*1000)/10:null),F.receberamLink/Math.max(1,F.chamaram)<.5?"#EF4444":"#22C55E")}${card("ESTÃO NO GRUPO",n(F.estaoNoGrupo),pc(F.chamaram?Math.round(F.estaoNoGrupo/F.chamaram*1000)/10:null))}</div>
  ${F.semLink>0?`<div style="margin-top:12px;background:#2a0f10;border:1px solid #5a1a1c;border-radius:12px;padding:12px;font-size:.84rem;color:#FCA5A5"><b>${n(F.semLink)} de ${n(F.chamaram)}</b> pessoas clicaram no anúncio do grupo e a loja <b>não mandou o link</b>. É dinheiro pago que não vira membro. Mande o link na primeira resposta.</div>`:""}</div>`;
 const sec4=`<div style="${box}">${tit("O GRUPO POR DENTRO E QUANTO VENDE")}${grade(
  card("FALAM NO GRUPO",n(T.falantes),pc(T.pctFalam)+" dos membros · "+n(T.msgsMembros)+" mensagens")+
  card("POSTS DA LOJA",n(T.postsLoja),"mensagens da loja desde "+dia(T.desde))+
  card("VENDAS DE MEMBROS",n(V.deMembros),"de "+n(V.totalLoja)+" vendas ("+pc(V.pct)+") desde "+dia(V.desde))+
  card("FATURAMENTO DE MEMBROS",rs0(V.faturamentoMembros),"de "+rs0(V.faturamentoLoja)+" no total","#22C55E"))}
  <div style="color:#6b6680;font-size:.75rem;margin-top:8px">${esc(V.aviso||"")}</div></div>`;
 return dianaShell("grupovip",`<div class="dmeta">`+topo+aviso+sec1+sec2+sec3+sec4+`</div>`)}

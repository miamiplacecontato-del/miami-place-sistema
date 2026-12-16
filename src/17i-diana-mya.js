// ---------- MyA · AVALIAÇÃO DOS VENDEDORES (01/12/2026) — DIANA › Atendimento › 🧠 Avaliação MyA ----------
// Servidor: api/_mya.js (GET /api/ads?op=mya&tipo=dia|semana|mes&dia=AAAA-MM-DD; &gerar=1 refaz com o texto da IA).
// IEC = Índice de Execução Comercial (0–100) com os pesos do documento do Paulo. Qualidade do processo e resultado ficam separados.
S.mya=S.mya||{tipo:"dia",dia:"",d:{},carr:"",erro:""};
const myaK=()=>S.mya.tipo+":"+(S.mya.dia||TODAY);
function myaCarrega(gerar){const M=S.mya,k=myaK();if(M.carr===k&&!gerar)return;M.carr=k;M.erro="";
 fetch("/api/ads?op=mya&tipo="+M.tipo+"&dia="+(M.dia||TODAY)+(gerar?"&gerar=1":""),{credentials:"same-origin"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);M.d[k]=j})
  .catch(e=>{M.erro=e.message}).finally(()=>{M.carr="";M.gerando=0;if(S.dianaSub==="mya")mpVai(false)})}
const myaCor=n=>n==null?"#71717A":n>=90?"#22C55E":n>=80?"#84CC16":n>=70?"#EAB308":n>=60?"#F59E0B":n>=40?"#F97316":"#EF4444";
const myaN=n=>n==null?"—":String(Math.round(n));
function myaBarra(n){return`<div style="height:6px;border-radius:9px;background:#29292D;overflow:hidden;margin-top:4px"><span style="display:block;height:100%;width:${Math.max(0,Math.min(100,n||0))}%;background:${myaCor(n)}"></span></div>`}
function dianaMya(){const M=S.mya,k=myaK(),d=M.d[k];if(!d&&!M.carr&&!M.erro)myaCarrega();
 const box="background:#171719;border:1px solid #29292D;border-radius:16px;padding:16px;margin-bottom:14px",h3=t=>`<div style="font-weight:800;font-size:1rem;margin-bottom:10px">${t}</div>`;
 const chip=(v,n)=>`<button type="button" data-myatipo="${v}" style="border:1px solid ${M.tipo===v?"#E5B94F":"#303034"};background:${M.tipo===v?"linear-gradient(135deg,#FFD978,#E5B94F)":"#202024"};color:${M.tipo===v?"#141006":"#D4D4D8"};border-radius:999px;padding:7px 14px;font-weight:700;cursor:pointer;font-size:.8rem">${n}</button>`;
 const topo=`<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:16px"><div><div style="color:#E5B94F;font-size:.75rem;font-weight:700;letter-spacing:.08em">🧠 MyA · INTELIGÊNCIA COMERCIAL</div><h2 style="margin:4px 0 0;font-size:1.5rem;font-weight:900">Avaliação dos vendedores</h2><div style="color:#929299;font-size:.8rem;margin-top:4px">Nota do <b>processo</b> (como conduziu), separada do resultado (se vendeu). Gera sozinha às 22h.</div></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${chip("dia","Dia")}${chip("semana","7 dias")}${chip("mes","Mês")}<input type="date" data-myadia value="${esc(M.dia||TODAY)}" max="${TODAY}" style="background:#202024;border:1px solid #303034;color:#fff;border-radius:10px;padding:6px 8px"><label title="Meta de conversão: vendas ÷ orçamentos enviados" style="display:flex;align-items:center;gap:4px;color:#A1A1AA;font-size:.75rem">Meta conv.<input type="number" min="1" max="100" data-myametaconv value="${myaMetaConv()}" style="width:52px;background:#202024;border:1px solid #303034;color:#fff;border-radius:10px;padding:6px">%</label><button type="button" data-myafolha style="border:1px solid #E5B94F;background:#202024;color:#FFD978;border-radius:999px;padding:7px 14px;font-weight:800;cursor:pointer;font-size:.8rem"><i class="fa-solid fa-print"></i> ${S.mya.dia&&S.mya.dia<TODAY?"Imprimir folha de "+fdate(S.mya.dia):"Imprimir folha de ontem"}</button><button type="button" data-myagera ${M.gerando?"disabled":""} style="border:0;background:#7C5CFF;color:#fff;border-radius:10px;padding:8px 12px;font-weight:800;cursor:pointer">${M.gerando?"⏳ Analisando…":"✨ Gerar avaliação"}</button></div></div>`;
 if(M.erro&&!d)return dianaShell("mya",topo+`<div style="${box};color:#F87171">Não carregou: ${esc(M.erro)}</div>`);
 if(!d)return dianaShell("mya",topo+`<div style="${box};text-align:center;color:#A1A1AA;padding:40px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo as conversas…</div>`);
 const t=d.tot||{},T=d.texto,P=d.periodo||{},NM=d.nomes||{},per=P.de===P.ate?fdate(P.de):fdate(P.de)+" a "+fdate(P.ate);
 const kp=(n,v,s,c)=>`<div style="background:#202024;border:1px solid #29292D;border-radius:14px;padding:12px;min-width:0"><div style="color:#929299;font-size:.72rem">${n}</div><div style="font-size:1.35rem;font-weight:900;color:${c||"#fff"}">${v}</div><div style="color:#71717A;font-size:.7rem">${s||""}</div></div>`;
 let h=topo+`<div style="${box}">${h3("Resumo · "+esc(per))}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px">${kp("IEC da equipe",myaN(t.iec),t.iec==null?"sem notas ainda":"",myaCor(t.iec))}${kp("Conversas",t.conversas||0,(t.avaliadas||0)+" avaliadas ("+(t.conversas?Math.round(t.avaliadas/t.conversas*100):0)+"%)")}${kp("Leads quentes",t.quentes||0,(t.mornos||0)+" mornos · "+(t.frios||0)+" frios")}${kp("Vendas",t.vendas||0,brl(t.fat||0))}${kp("Em aberto",t.abertas||0,"oportunidades")}${kp("Perdidas",t.perdidas||0,(t.perdas||[]).slice(0,1).map(x=>x[0]).join("")||"")}</div>
  ${t.gac?`<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:.8rem;color:#D4D4D8"><b style="color:#E5B94F">GAC</b> ${[["Oportunidades",t.gac.oportunidades],["Orçamentos enviados",t.gac.orcamentos],["Vendas",t.gac.vendas+(t.gac.taxa!=null?" ("+String(t.gac.taxa).replace(".",",")+"% dos orçamentos)":"")],["Retorno pendente",t.gac.retornoPendente]].map(([a,b])=>`<span style="background:#202024;border:1px solid #29292D;border-radius:999px;padding:4px 10px">${a}: <b>${b}</b></span>`).join(" › ")}</div>`:""}
  ${T&&T.resumo?`<div style="margin-top:12px;color:#D4D4D8;line-height:1.5">${esc(T.resumo)}</div>`:!t.avaliadas?`<div style="margin-top:12px;color:#A1A1AA;font-size:.85rem">Ainda não há conversas avaliadas com as notas da MyA neste período. Elas entram conforme a IA analisa cada conversa (a partir de 01/12).</div>`:`<div style="margin-top:12px;color:#A1A1AA;font-size:.85rem">${d.erroTexto?"A IA não conseguiu escrever agora ("+esc(d.erroTexto)+"). ":""}Toque em <b>✨ Gerar avaliação</b> para a MyA escrever o diagnóstico e o plano de ação.</div>`}</div>`;
 // painel IEC por vendedor
 const V=(d.vendedores||[]).filter(v=>v.nome!=="Sem vendedor definido"||v.avaliadas);
 h+=`<div style="${box}">${h3("IEC por vendedor")}<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.82rem;min-width:620px"><thead><tr style="color:#929299;text-align:left"><th style="padding:6px;color:#929299">Vendedor</th><th style="color:#929299">IEC</th>${Object.keys(d.pesos||{}).map(c=>`<th style="color:#929299" title="peso ${d.pesos[c]}">${esc(NM[c]||c)}</th>`).join("")}<th style="color:#929299">1ª resp.</th><th style="color:#929299">Vendas</th><th style="color:#929299">Abertas</th><th style="color:#929299">Perdidas</th></tr></thead><tbody>
  ${V.map(v=>`<tr style="border-top:1px solid #29292D"><td style="padding:8px 6px"><b>${esc(v.nome)}</b><div style="color:#71717A;font-size:.7rem">${v.avaliadas}/${v.conversas} avaliadas</div></td><td><b style="color:${myaCor(v.iec)};font-size:1.05rem">${myaN(v.iec)}</b><div style="color:#71717A;font-size:.68rem">${esc(v.faixa||"")}</div></td>${Object.keys(d.pesos||{}).map(c=>`<td style="min-width:62px"><span style="color:${myaCor(v.criterios[c])};font-weight:700">${myaN(v.criterios[c])}</span>${v.criterios[c]==null?"":myaBarra(v.criterios[c])}</td>`).join("")}<td>${v.tResp==null?"—":Math.round(v.tResp)+" min"}</td><td>${v.vendas}</td><td>${v.abertas}</td><td>${v.perdidas}</td></tr>`).join("")||`<tr><td colspan="14" style="padding:10px;color:#A1A1AA">Nenhum vendedor com conversa no período.</td></tr>`}
  </tbody></table></div><div style="color:#71717A;font-size:.72rem;margin-top:8px">0–100 por critério · "—" = não se aplicou (ex.: follow-up ainda não era necessário). Não compare só a nota: veja quantas conversas cada um avaliou.</div></div>`;
 if(T){const PV=T.por_vendedor||[];if(PV.length)h+=`<div style="${box}">${h3("Desenvolvimento de cada vendedor")}${PV.map(p=>`<div style="border:1px solid #29292D;border-radius:12px;padding:12px;margin-bottom:10px"><b style="color:#E5B94F">${esc(p.nome)}</b>${[["Diagnóstico",p.diagnostico],["Evidência",p.evidencia],["Impacto",p.impacto],["Correção",p.correcao],["Treino",p.treino],["Meta",p.meta]].map(([a,b])=>b?`<div style="margin-top:6px;font-size:.84rem;line-height:1.45"><span style="color:#929299;font-weight:700">${a}:</span> ${esc(b)}</div>`:"").join("")}</div>`).join("")}</div>`;
  const ach=id=>[...(d.melhores||[]),...(d.piores||[])].find(x=>x.id===id)||{},cab=x=>`<b>${esc(x.cliente||"Cliente")}</b> · ${esc(x.vend||"")}${x.produto?" · "+esc(x.produto):""} <span style="color:${myaCor(x.iec)};font-weight:800">IEC ${myaN(x.iec)}</span>`,abre=id=>`<button type="button" data-danconv="${esc(id)}" style="margin-top:6px;border:1px solid #303034;background:#202024;color:#D4D4D8;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.75rem">Abrir conversa ›</button>`;
  if((T.melhores||[]).length)h+=`<div style="${box}">${h3("🏆 Melhores atendimentos")}${T.melhores.map(m=>`<div style="border-left:3px solid #22C55E;padding:4px 0 8px 10px;margin-bottom:8px">${cab(ach(m.id))}<div style="font-size:.84rem;margin-top:4px">${esc(m.porque)}</div><div style="font-size:.8rem;color:#A3E635;margin-top:3px">Replicar: ${esc(m.replicar)}</div>${abre(m.id)}</div>`).join("")}</div>`;
  if((T.piores||[]).length)h+=`<div style="${box}">${h3("🛠️ Atendimentos que precisam melhorar")}${T.piores.map(m=>`<div style="border-left:3px solid #F97316;padding:4px 0 8px 10px;margin-bottom:8px">${cab(ach(m.id))}<div style="font-size:.84rem;margin-top:4px"><b>Erro:</b> ${esc(m.erro)}</div><div style="font-size:.84rem"><b>Impacto:</b> ${esc(m.impacto)}</div><div style="font-size:.84rem;color:#FCD34D"><b>Como devia:</b> ${esc(m.como_devia)}</div>${abre(m.id)}</div>`).join("")}</div>`;
  const lista=(t2,L,cor)=>L&&L.length?`<div style="flex:1;min-width:220px;border:1px solid #29292D;border-radius:12px;padding:12px"><b style="color:${cor}">${t2}</b><ul style="margin:8px 0 0 16px;padding:0;font-size:.84rem;line-height:1.5">${L.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:"";
  h+=`<div style="${box}">${h3("✅ Plano de ação")}<div style="display:flex;gap:10px;flex-wrap:wrap">${lista("Corrigir hoje",T.corrigir_hoje,"#F87171")}${lista("Aproveitar hoje",T.aproveitar_hoje,"#22C55E")}${lista("Treinar hoje",T.treinar_hoje,"#7C9CFF")}</div>${(T.padroes||[]).length?`<div style="margin-top:10px;font-size:.84rem"><b style="color:#E5B94F">Padrões da equipe:</b> ${T.padroes.map(esc).join(" · ")}</div>`:""}</div>`}
 const AC=d.acao||[];if(AC.length)h+=`<div style="${box}">${h3("🎯 Oportunidades que precisam de ação")}${AC.map(a=>`<div style="display:flex;justify-content:space-between;gap:10px;border-top:1px solid #29292D;padding:8px 0;flex-wrap:wrap"><div style="min-width:0;flex:1"><b>${esc(a.cliente)}</b> · ${esc(a.vend)}${a.produto?" · "+esc(a.produto):""}<div style="color:#A1A1AA;font-size:.78rem">${esc(a.acao||"")}</div></div><div style="text-align:right"><span style="font-size:.72rem;font-weight:800;color:${a.prioridade==="alta"?"#F87171":"#FCD34D"}">${a.prioridade==="alta"?"ALTA":"MÉDIA"} · lead ${esc(a.lead)}</span><br><button type="button" data-danconv="${esc(a.id)}" style="margin-top:4px;border:1px solid #303034;background:#202024;color:#D4D4D8;border-radius:8px;padding:4px 9px;cursor:pointer;font-size:.74rem">Abrir ›</button></div></div>`).join("")}</div>`;
 if(d.em)h+=`<div style="color:#71717A;font-size:.72rem;text-align:right">Avaliação gerada em ${new Date(d.em).toLocaleString("pt-BR")}</div>`;
 return dianaShell("mya",h)}
document.addEventListener("click",e=>{if(!e.target.closest||S.dianaSub!=="mya")return;const t=e.target.closest("[data-myatipo],[data-myagera]");if(!t)return;e.preventDefault();const M=S.mya;tique();
 if(t.dataset.myatipo){M.tipo=t.dataset.myatipo;mpVai(false);return}
 if(t.dataset.myagera!=null){if(M.gerando)return;M.gerando=1;delete M.d[myaK()];mpVai(false);myaCarrega(true);return}
},true);
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset||t.dataset.myadia==null||S.dianaSub!=="mya")return;S.mya.dia=t.value||"";mpVai(false)});
// ---------- FOLHA DIÁRIA PARA IMPRIMIR (01/12/2026, pedido do Paulo) ----------
// 1ª página: a equipe (onde a equipe precisa melhorar). Depois uma página por vendedor, Gabriel, Luiz e Lívia primeiro:
// meta do mês (mesma conta da Comissão Justa), meta de conversão, GAC do dia, as 8 notas da sondagem comercial, onde melhorar,
// clientes para retornar hoje e a rotina do caderno (DIÁRIO) para marcar à mão. Servidor: GET /api/ads?op=myafolha&dia=.
const MYA_PRIO=["GABRIEL","LUIZ","LIVIA"],MYA_FORA=["SEM","MIAMI","LOJA","NEILTON","PAULO"] /* Paulo (dono) não entra na folha — pedido dele 01/12 */;
const myaChave=n=>String(n||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toUpperCase().trim().split(/\s+/)[0]||"";
const myaNomeBonito={GABRIEL:"Gabriel",LUIZ:"Luiz",LIVIA:"Lívia",PAULO:"Paulo"};
function myaMetaConv(){try{const v=+localStorage.getItem("myaMetaConv");return v>0&&v<=100?v:20}catch(_){return 20}}
const MYA_DICA={apresentacao:"Na 1ª mensagem: cumprimente pelo nome, diga seu nome e a loja. Áudio curto ajuda a criar confiança.",
 agilidade:"Responder em até 5 minutos. Ninguém sai da loja sem zerar o WhatsApp.",
 sondagem:"Antes do preço, qualifique o lead com 2 perguntas: 1) Qual iPhone você está buscando e em qual faixa de valor? 2) Quando você vai comprar?",
 qualidade:"Mensagem clara e sem erro, foto/vídeo real do aparelho. Nada de tabela: atendimento personalizado e 1 pergunta por vez.",
 valor:"Antes do preço, mostre o que o cliente ganha: garantia, procedência, saúde da bateria, nota fiscal e suporte da loja.",
 objecoes:"Descubra o que pesa (preço, prazo, confiança), responda e ofereça saída: troca, parcelamento ou outro modelo.",
 followup:"Todo orçamento sem resposta recebe retorno no mesmo dia e no dia seguinte, sempre com um motivo novo.",
 fechamento:"Peça o fechamento: sinal no Pix para separar o aparelho no nome do cliente. Loja só em último caso."};
const MYA_ELOGIO={apresentacao:"Abre bem a conversa: nome, simpatia e confiança logo no início.",agilidade:"Responde rápido, o cliente não fica esperando.",sondagem:"Faz as perguntas certas antes do preço e entende o que o cliente quer.",qualidade:"Mensagens claras, com foto e vídeo real e atenção ao cliente.",valor:"Mostra o valor (garantia, bateria, procedência) antes de falar o preço.",objecoes:"Contorna as objeções com calma e oferece alternativa.",followup:"Retorna os clientes no tempo certo, sem deixar esfriar.",fechamento:"Pede o fechamento e conduz para o sinal no Pix."};
const MYA_ROTINA=[["EAP","porta, cada um na sua função"],["L.D","limpeza e organização"],["Boa tarde em pé","daily com todos: GAC e objetivo = vendas"],["EAP Marketing","10h bom dia · 11h aparelho · 12h enquete"],["Sondagem","qualificar cada lead (qual iPhone/faixa · quando compra)"],["Planilha UP","preencher"],["Avaliação Google","pedir para cada cliente atendido"],["Stories / Status","postar"],["Manutenção","acompanhar as OS"],["Zerar o WhatsApp","ninguém sem resposta"],["Follow-up","retornar os orçamentos pendentes"],["PA","plano de ação do dia seguinte"]];
const myaOntem=()=>new Date(Date.parse(TODAY+"T12:00:00Z")-864e5).toISOString().slice(0,10);
// pedido do Paulo: a folha é do DIA ANTERIOR (dado completo). Se ele escolheu uma data passada no calendário, vale ela.
const myaDiaFolha=()=>S.mya.dia&&S.mya.dia<TODAY?S.mya.dia:myaOntem();
async function myaFolha(bt){const M=S.mya,dia=myaDiaFolha(),ov=rcGerando("Montando a folha do dia…");
 try{const r=await fetch("/api/ads?op=myafolha&gerar=1&dia="+dia,{credentials:"same-origin"}),j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"Erro "+r.status);
  const doc=await myaFolhaMonta(j);ov.remove();await reciboEntrega(doc,"Folha MyA "+dia.split("-").reverse().join("-")+".pdf","Folha diária dos vendedores");tique()}
 catch(e){ov.remove();alert("Não montou a folha:\n\n"+e.message)}ov.remove()}
async function myaFolhaMonta(F){await carregaLib(LIB_PDF,"jspdf");let logo=null;try{logo=await reciboImg("/recibo/logo.png?v=1")}catch(_){}
 const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4"}),X0=36,X1=559,W=X1-X0,HB=806;let y=36,pg=0;
 const f=(t,e="normal")=>{doc.setFont("helvetica",e);doc.setFontSize(t)},tx=(t,x,yy,o)=>doc.text(String(t==null?"":t),x,yy,o||{});
 const cor=n=>n==null?[150,150,150]:n>=80?[34,160,80]:n>=70?[200,160,20]:n>=60?[230,130,20]:[210,50,50];
 const br=n=>"R$ "+Math.round(+n||0).toLocaleString("pt-BR"),pc=n=>n==null?"—":String(Math.round(n*10)/10).replace(".",",")+"%";
 const quebra=h=>{if(y+h>HB){doc.addPage();y=36}};
 const sec=t=>{quebra(40);f(9.5,"bold");doc.setTextColor(150,110,20);tx(t,X0,y);doc.setTextColor(0);y+=4;doc.setDrawColor(200);doc.line(X0,y,X1,y);y+=12};
 const par=(t,tam=8.6,e="normal",rec=0)=>{f(tam,e);doc.splitTextToSize(String(t||""),W-rec).forEach(l=>{quebra(12);tx(l,X0+rec,y);y+=tam+2.6})};
 const caixa=(x,w,tit,val,sub,c)=>{doc.setDrawColor(210);doc.setFillColor(247,247,248);doc.roundedRect(x,y,w,54,4,4,"FD");f(7);doc.setTextColor(110);tx(tit,x+7,y+11);f(14,"bold");doc.setTextColor(...(c||[0,0,0]));tx(val,x+7,y+28);f(6.8);doc.setTextColor(120);doc.splitTextToSize(String(sub||""),w-12).slice(0,2).forEach((l,n)=>doc.text(l,x+7,y+39+n*8.4));doc.setTextColor(0)};
 const P=F.d||{},MS=F.mes||{},T=P.texto||null,NM=P.nomes||{},PE=P.pesos||{},dia=String(F.dia||"").split("-").reverse().join("/"),metaC=myaMetaConv();
 const topo=(t1,t2)=>{if(pg++)doc.addPage();y=36;if(logo)try{doc.addImage(logo,"PNG",X0,y,110,24)}catch(_){}f(13,"bold");tx(t1,X1,y+11,{align:"right"});f(8.5);doc.setTextColor(90);tx(t2,X1,y+24,{align:"right"});doc.setTextColor(0);y+=36;doc.setDrawColor(60);doc.line(X0,y,X1,y);y+=16};
 const crits=Object.keys(PE).length?Object.keys(PE):["apresentacao","agilidade","sondagem","qualidade","valor","objecoes","followup","fechamento"];
 // onde melhorar: critérios abaixo de 70, do que mais pesa no IEC para o que menos pesa
 const melhorar=c=>crits.filter(k=>c&&c[k]!=null&&c[k]<70).map(k=>({k,n:c[k],perda:(100-c[k])*(PE[k]||10)})).sort((a,b)=>b.perda-a.perda).slice(0,3);
 const vDia={},vMes={},meta={};(P.vendedores||[]).forEach(v=>vDia[myaChave(v.nome)]=v);(MS.vendedores||[]).forEach(v=>vMes[myaChave(v.nome)]=v);(F.metas||[]).forEach(m=>{if(m.vendedor)meta[myaChave(m.vendedor)]=m});
 MYA_PRIO.forEach(k=>{const m=meta[k]||{};if(!m.meta)meta[k]={...m,vendedor:k,meta:200000,vendido:m.vendido||0,ating:(m.vendido||0)/200000}}); // Gabriel, Luiz e Lívia sempre com a meta individual padrão
 const outros=[...new Set([...Object.keys(vDia),...Object.keys(vMes)])].filter(k=>k&&!MYA_PRIO.includes(k)&&!MYA_FORA.includes(k));
 const ordem=[...MYA_PRIO,...outros],nomeDe=k=>myaNomeBonito[k]||((vDia[k]||vMes[k]||{}).nome)||k;
 const taxa=v=>v&&v.orcamentos?v.vendas/v.orcamentos*100:null;
 const ultimoDia=+new Date(+F.dia.slice(0,4),+F.dia.slice(5,7),0).getDate(),hojeN=+F.dia.slice(8,10),restam=Math.max(1,ultimoDia-hojeN+1);
 // ===== FOLHA v2 (01/12/2026, pedido do Paulo): notas de 0 a 10, sem siglas e sem pesos, "conversa do gerente" com
 // exemplos reais, comentário por nota, objeções de cada um, meta do DIA (meta do mês ÷ dias do mês) e o que priorizar hoje.
 const n10=v=>v==null?"—":(Math.round(v)/10).toFixed(1).replace(".",","),semAc=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
 const vendDia={};(F.vendasDia||[]).forEach(r=>{const k=myaChave(r.vend);vendDia[k]=vendDia[k]||{n:0,fat:0};vendDia[k].n+=+r.n||0;vendDia[k].fat+=+r.fat||0});
 const metaDia=m=>m&&m.meta?m.meta/ultimoDia:null;
 const caixa2=(x,w,tit,val,sub,c)=>{doc.setDrawColor(210);doc.setFillColor(247,247,248);doc.roundedRect(x,y,w,56,5,5,"FD");f(7,"bold");doc.setTextColor(110);tx(tit,x+8,y+12);f(15,"bold");doc.setTextColor(...(c||[0,0,0]));tx(val,x+8,y+31);f(7);doc.setTextColor(110);doc.splitTextToSize(String(sub||""),w-14).slice(0,2).forEach((l,n)=>tx(l,x+8,y+42+n*8.2));doc.setTextColor(0)};
 // ===== PÁGINA DA EQUIPE =====
 topo("FOLHA DIÁRIA DA EQUIPE","Atendimentos de "+dia+" · avaliação da MyA");
 const t=P.tot||{},g=t.gac||{},cw=(W-24)/5,vendTot=Object.entries(vendDia).filter(([k])=>!MYA_FORA.includes(k)).reduce((a,[,v])=>({n:a.n+v.n,fat:a.fat+v.fat}),{n:0,fat:0});
 [["NOTA DO ATENDIMENTO",n10(t.iec)+" / 10","média das 8 notas da equipe",cor(t.iec)],["CONVERSAS",g.oportunidades||0,"clientes atendidos no WhatsApp"],["ORÇAMENTOS",g.orcamentos||0,"enviados aos clientes"],["VENDAS NO WHATSAPP",g.vendas||0,"conversão "+pc(g.taxa)+" (meta "+metaC+"%)",g.taxa!=null&&g.taxa>=metaC?[34,160,80]:[210,50,50]],["VENDIDO NO SISTEMA",br(vendTot.fat),vendTot.n+" venda(s) da equipe no dia"]].forEach((c,i)=>caixa2(X0+i*(cw+6),cw,...c));y+=68;
 sec("CADA VENDEDOR NO DIA");
 const cols=[["Vendedor",X0],["Nota (0 a 10)",X0+92],["Conversas",X0+165],["Orçamentos",X0+218],["Vendas",X0+278],["Vendeu (sistema)",X0+322],["Meta do dia",X0+405],["Bateu?",X1]];
 f(7.5,"bold");doc.setTextColor(110);cols.forEach(([n,x])=>tx(n,x,y,x===X1?{align:"right"}:{}));doc.setTextColor(0);y+=5;doc.setDrawColor(220);doc.line(X0,y,X1,y);y+=12;
 ordem.forEach(k=>{const v=vDia[k]||{},m=meta[k]||{},vd=vendDia[k]||{n:0,fat:0},md=metaDia(m);f(9,MYA_PRIO.includes(k)?"bold":"normal");tx(nomeDe(k),X0,y);doc.setTextColor(...cor(v.iec));f(9,"bold");tx(n10(v.iec),X0+92,y);doc.setTextColor(0);f(9);tx(v.conversas||0,X0+165,y);tx(v.orcamentos||0,X0+218,y);tx(v.vendas||0,X0+278,y);tx(br(vd.fat),X0+322,y);tx(md?br(md):"—",X0+405,y);f(9,"bold");doc.setTextColor(...(md==null?[150,150,150]:vd.fat>=md?[34,160,80]:[210,50,50]));tx(md==null?"—":vd.fat>=md?"SIM":"NÃO",X1,y,{align:"right"});doc.setTextColor(0);y+=14});
 y+=2;f(7);doc.setTextColor(120);tx("Meta do dia = meta do mês ÷ "+ultimoDia+" dias. \"Vendeu (sistema)\" = vendas lançadas no Miami Phone nesse dia.",X0,y);doc.setTextColor(0);y+=14;
 {const quem=ordem.filter(k=>vDia[k]&&vDia[k].avaliadas);if(quem.length){sec("AS 8 NOTAS DE CADA UM (0 A 10)");const cx=k=>X0+150+k*((W-150)/(quem.length+1));
  f(7.8,"bold");doc.setTextColor(110);tx("Critério",X0,y);quem.forEach((k,i)=>tx(nomeDe(k),cx(i),y));tx("Equipe",cx(quem.length),y);doc.setTextColor(0);y+=4;doc.setDrawColor(220);doc.line(X0,y,X1,y);y+=11;
  crits.forEach(c=>{f(8.8,"bold");tx(NM[c]||c,X0,y);quem.forEach((k,i)=>{const n=(vDia[k].criterios||{})[c];doc.setTextColor(...cor(n));tx(n10(n),cx(i),y)});const ne=(t.criterios||{})[c];doc.setTextColor(...cor(ne));tx(n10(ne),cx(quem.length),y);doc.setTextColor(0);y+=12.5});
  f(9,"bold");tx("Nota do atendimento",X0,y+2);quem.forEach((k,i)=>{doc.setTextColor(...cor(vDia[k].iec));tx(n10(vDia[k].iec),cx(i),y+2)});doc.setTextColor(...cor(t.iec));tx(n10(t.iec),cx(quem.length),y+2);doc.setTextColor(0);y+=16}}
 {const ld={quente:0,morno:0,frio:0};(P.vendedores||[]).forEach(v=>{for(const k in ld)ld[k]+=((v.leads||{})[k]||0)});const pd=(t.perdas||[]).map(([a,b])=>a+" ("+b+")").join(" · ");
  sec("CLIENTES DO DIA");par("Leads quentes: "+ld.quente+"   ·   mornos: "+ld.morno+"   ·   frios: "+ld.frio+"   ·   ficaram para retornar: "+(g.retornoPendente||0),8.8,"bold");if(pd)par("Motivos de perda: "+pd,8.6);if((t.addOport||[]).length)par("Venda de acessório que dava para fazer: "+t.addOport.map(([a,b])=>a+" ("+b+")").join(" · "),8.6)}
 const bomL=c=>crits.filter(k=>c&&c[k]!=null&&c[k]>=80).sort((a,b)=>c[b]-c[a]).slice(0,3);
 const mPor={};(P.melhores||[]).forEach(x=>mPor[x.id]=x);
 sec("O QUE A EQUIPE FEZ DE BOM — ELOGIAR");{const B=bomL(t.criterios),ML=((T&&T.melhores)||[]).map(m=>({...m,...(mPor[m.id]||{})})).filter(m=>!MYA_FORA.includes(myaChave(m.vend)));
  B.forEach(k=>par("• "+(NM[k]||k)+" — nota "+n10(t.criterios[k])+": "+MYA_ELOGIO[k],8.6));
  ML.slice(0,3).forEach(m=>{quebra(24);f(8.8,"bold");doc.setTextColor(34,130,70);tx("» "+(m.vend||"")+" com "+(m.cliente||"cliente")+(m.produto?" ("+m.produto+")":""),X0,y);doc.setTextColor(0);y+=11;if(m.porque)par(m.porque,8.4,"normal",12)});
  if(!B.length&&!ML.length)par("Sem destaque registrado neste dia.",8.4,"italic")}
 if((t.objecoes||[]).length){sec("OBJEÇÕES QUE A EQUIPE MAIS OUVIU");par(t.objecoes.map(([a,b])=>a+" ("+b+")").join("   ·   "),8.8)}
 sec("ONDE A EQUIPE PRECISA MELHORAR");
 const tm=melhorar(t.criterios);if(!tm.length)par(t.avaliadas?"Nenhuma nota da equipe abaixo de 7. Manter o padrão.":"Ainda sem conversas avaliadas neste dia.");
 tm.forEach((x,i)=>{quebra(30);f(9.2,"bold");doc.setTextColor(...cor(x.n));tx((i+1)+". "+(NM[x.k]||x.k)+" — nota "+n10(x.n)+" de 10",X0,y);doc.setTextColor(0);y+=11;par(MYA_DICA[x.k]||"",8.6,"normal",12);y+=3});
 if(T){const lst=(tt,L)=>{if(!L||!L.length)return;quebra(24);f(9.2,"bold");tx(tt,X0,y);y+=11;L.slice(0,3).forEach(z=>par("•  "+z,8.6,"normal",8));y+=3};
  sec("PLANO DE HOJE");lst("Corrigir",T.corrigir_hoje);lst("Aproveitar",T.aproveitar_hoje);lst("Treinar (10 min no Boa tarde em pé)",T.treinar_hoje);
  if((T.padroes||[]).length)lst("Erros que se repetem na equipe",T.padroes)}
 // ===== UMA PÁGINA POR VENDEDOR =====
 ordem.forEach(k=>{const v=vDia[k]||null,vm=vMes[k]||null,m=meta[k]||{},nome=nomeDe(k),PV=((T&&T.por_vendedor)||[]).find(p=>myaChave(p.nome)===k),vd=vendDia[k]||{n:0,fat:0},md=metaDia(m);
  topo("FOLHA DO VENDEDOR","Atendimentos de "+dia+" · avaliação da MyA");
  f(22,"bold");tx(nome,X0,y+8);if(v&&v.iec!=null){f(8.5);doc.setTextColor(110);tx("Nota do atendimento (média das 8 notas)",X1,y-6,{align:"right"});f(24,"bold");doc.setTextColor(...cor(v.iec));tx(n10(v.iec)+" / 10",X1,y+16,{align:"right"});doc.setTextColor(0)}y+=30;
  const c4=(W-18)/4,tx2=taxa(v);
  [["META DO DIA",md?br(md):"—",m.meta?"meta do mês "+br(m.meta)+" · no mês: "+br(m.vendido)+" ("+pc(m.ating*100)+")":"sem meta individual"],
   ["VENDEU NO DIA",br(vd.fat),(vd.n||0)+" venda(s) no sistema"+(md?(vd.fat>=md?" · bateu a meta do dia":" · faltou "+br(md-vd.fat)):""),md==null?null:vd.fat>=md?[34,160,80]:[210,50,50]],
   ["CONVERSAS",(v&&v.conversas)||0,"clientes atendidos"+(v&&v.tResp!=null?" · respondeu em "+v.tResp+" min (metade)":"")],
   ["ORÇAMENTOS / VENDAS",((v&&v.orcamentos)||0)+" / "+((v&&v.vendas)||0),"conversão "+pc(tx2)+" (meta "+metaC+"%)",tx2==null?null:tx2>=metaC?[34,160,80]:[210,50,50]]].forEach((c,i)=>caixa2(X0+i*(c4+6),c4,...c));y+=66;
  if(v){const ld=v.leads||{};f(8.4,"bold");doc.setTextColor(80);tx("Leads: "+(ld.quente||0)+" quentes · "+(ld.morno||0)+" mornos · "+(ld.frio||0)+" frios   ·   para retornar: "+(v.retorno||0)+"   ·   perdidos: "+(v.perdidas||0)+(v.tResp!=null?"   ·   resposta (metade dos clientes): "+v.tResp+" min":""),X0,y);doc.setTextColor(0);y+=14}
  if(!v||!v.avaliadas){sec("CONVERSA DO GERENTE");par("Ainda sem conversas avaliadas neste dia. Para entrar aqui, o atendimento precisa estar no WhatsApp da loja com você como atendente (ou você se apresentar pelo nome na conversa).",9,"italic")}
  else{
   sec("CONVERSA DO GERENTE COM "+nome.toUpperCase());
   const conv=PV&&PV.conversa?PV.conversa:(PV&&PV.diagnostico)||"";const L=doc.splitTextToSize(String(conv||"A MyA ainda não escreveu a avaliação deste dia (toque em Gerar avaliação na DIANA)."),W-20);quebra(L.length*12.4+14);doc.setFillColor(250,246,234);doc.setDrawColor(229,185,79);doc.roundedRect(X0,y-4,W,L.length*12.4+12,5,5,"FD");f(9.6);L.forEach((l,i)=>tx(l,X0+10,y+9+i*12.4));y+=L.length*12.4+16;
   if(PV&&PV.elogio){f(9,"bold");doc.setTextColor(34,130,70);par("Parabéns: "+PV.elogio,9,"bold");doc.setTextColor(0)}
   sec("AS 8 NOTAS (0 A 10)");
   const CM={};((PV&&PV.criterios)||[]).forEach(c=>{CM[semAc(c.criterio).replace(/[^a-z]/g,"")]=c.comentario});
   const chave={apresentacao:"apresentacao",agilidade:"agilidade",sondagem:"sondagem",qualidade:"qualidade",valor:"geracaodevalor",objecoes:"objecoes",followup:"followup",fechamento:"fechamento"};
   f(7,"bold");doc.setTextColor(120);tx("no dia",X0+108,y-2,{align:"right"});tx("no mês",X0+150,y-2,{align:"right"});doc.setTextColor(0);y+=9;
   crits.forEach(c=>{const nn=v.criterios?v.criterios[c]:null,nm=vm&&vm.criterios?vm.criterios[c]:null,com=CM[chave[c]]||CM[semAc(NM[c]||c).replace(/[^a-z]/g,"")]||"";const Lc=doc.splitTextToSize(com,W-170);quebra(Math.max(1,Lc.length)*10.4+4);
    f(9,"bold");tx(NM[c]||c,X0,y);doc.setTextColor(...cor(nn));f(11,"bold");tx(n10(nn),X0+108,y,{align:"right"});doc.setTextColor(140);f(9);tx(n10(nm),X0+150,y,{align:"right"});doc.setTextColor(0);f(8.4);Lc.forEach((l,i)=>tx(l,X0+164,y+i*10.4));y+=Math.max(1,Lc.length)*10.4+3.2});
   if(PV&&(PV.melhor||PV.pior)){sec("MELHOR E PIOR ATENDIMENTO DO DIA");
    if(PV.melhor&&PV.melhor.o_que_fez){quebra(24);f(9,"bold");doc.setTextColor(34,130,70);tx("Melhor: "+(PV.melhor.cliente||""),X0,y);doc.setTextColor(0);y+=11;par(PV.melhor.o_que_fez,8.6,"normal",10)}
    if(PV.pior&&PV.pior.o_que_aconteceu&&!/sem outro atendimento/i.test(PV.pior.o_que_aconteceu)){quebra(24);f(9,"bold");doc.setTextColor(200,50,50);tx("Precisava melhorar: "+(PV.pior.cliente||""),X0,y);doc.setTextColor(0);y+=11;par(PV.pior.o_que_aconteceu,8.6,"normal",10);if(PV.pior.como_devia)par("Como devia ser: "+PV.pior.como_devia,8.6,"italic",10)}}
   if((v.lista||[]).length){sec("SEUS ATENDIMENTOS DO DIA ("+v.conversas+")");const C2=[["Cliente",X0,70],["Aparelho",X0+72,92],["Nota",X0+168,24],["Resultado",X0+196,72],["Objeção",X0+270,86],["Próximo passo",X0+358,W-358]];
    f(7.2,"bold");doc.setTextColor(110);C2.forEach(([n,x])=>tx(n,x,y));doc.setTextColor(0);y+=3;doc.setDrawColor(225);doc.line(X0,y,X1,y);y+=9;
    v.lista.slice(0,10).forEach(r=>{quebra(11);const cel=(txt,x,w)=>{let z=String(txt||"—");while(z.length>2&&doc.getTextWidth(z)>w)z=z.slice(0,-2);if(z!==String(txt||"—"))z=z.replace(/\s*\S*$/,"")+"…";tx(z,x,y)};
     f(7.6,"bold");cel(r.cliente,X0,68);f(7.6);cel(r.produto,X0+72,90);doc.setTextColor(...cor(r.nota));f(7.6,"bold");tx(n10(r.nota),X0+168,y);doc.setTextColor(...(r.comprou?[34,140,70]:[0,0,0]));f(7.6,r.comprou?"bold":"normal");cel(r.comprou?"Comprou":r.fase,X0+196,70);doc.setTextColor(0);f(7.6);cel(r.objecao,X0+270,84);cel(r.proximo,X0+358,W-360);y+=10.6})}
   if((v.addLista||[]).length){f(8.4,"bold");doc.setTextColor(150,110,20);par("Acessório que dava para vender junto: "+v.addLista.join(" · "),8.4,"bold");doc.setTextColor(0)}
   if((v.objecoes||[]).length||(PV&&PV.objecoes)){sec("OBJEÇÕES QUE VOCÊ RECEBEU");if((v.objecoes||[]).length)par(v.objecoes.map(([a,b])=>a+" ("+b+")").join("   ·   "),8.8,"bold");if(PV&&PV.objecoes)par(PV.objecoes,8.8)}
   sec("O QUE PRIORIZAR HOJE");
   const pr=(PV&&PV.prioridade_hoje&&PV.prioridade_hoje.length)?PV.prioridade_hoje:melhorar(v.criterios).map(x=>(NM[x.k]||x.k)+": "+(MYA_DICA[x.k]||""));
   pr.slice(0,3).forEach((z,i)=>{quebra(16);f(9.4,"bold");tx((i+1)+".",X0,y);const Lp=doc.splitTextToSize(String(z),W-16);f(9.2);Lp.forEach((l,j)=>{if(j)quebra(11);tx(l,X0+14,y);y+=11.4});y+=2})}
  {const ys=Math.max(y+26,796);if(ys>826){doc.addPage();y=70}else y=ys}doc.setDrawColor(60);doc.line(X0,y,X0+200,y);doc.line(X1-200,y,X1,y);f(8);tx(nome,X0+100,y+11,{align:"center"});tx("Gerência",X1-100,y+11,{align:"center"});
 });
 return doc}
document.addEventListener("click",e=>{if(!e.target.closest||S.dianaSub!=="mya")return;const t=e.target.closest("[data-myafolha]");if(!t)return;e.preventDefault();tique();myaFolha(t)},true);
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.dataset||t.dataset.myametaconv==null)return;try{localStorage.setItem("myaMetaConv",String(Math.max(1,Math.min(100,+t.value||20))))}catch(_){}toast("• Meta de conversão: "+myaMetaConv()+"%")});

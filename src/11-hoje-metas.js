/* ============ HOJE ============ */
function procDia(d){const p=S.proc[String(d)];return (p&&p.itens)||PROC_PAD[d]}
function cobrancas(){const c=(S.cfg&&S.cfg.cobrancas)||COBR_PAD;return c}
function alertas(){const a=[];
  if(S.estoque){const ip=S.estoque.filter(x=>x.tipoProdutoDescricao==="IPHONE");
    const disp=ip.filter(x=>x.disponibilidade==="Disponível para venda");const lab=ip.filter(x=>x.disponibilidade==="Laboratório");
    const par=disp.map(x=>({x,d:daysBetween(x.dataEntrada,TODAY)})).filter(o=>o.d>=30).sort((p,q)=>q.d-p.d);
    if(par.length)a.push(["bad",par.length,"iPhones parados há 30+ dias",par.slice(0,4).map(o=>`${o.x.aparelhoDescricao} ${o.x.gbDescricao||""} ${o.x.corDescricao?"("+o.x.corDescricao.toLowerCase()+")":""} – ${o.d} dias`).join(" · ")+(par.length>4?" …":""),"estoque"]);
    const labOld=lab.filter(x=>daysBetween(x.dataEntrada,TODAY)>7);if(labOld.length)a.push(["warn",labOld.length,"Aparelhos no laboratório há mais de 7 dias",brl(labOld.reduce((s,x)=>s+(+x.valorCusto||0),0))+" de custo parado esperando revisão","estoque"]);
    const semV2=disp.filter(x=>!x.valorVenda2);if(semV2.length)a.push(["info",semV2.length,"iPhone sem valor parcelado (valor 2) no Mercado Fone",semV2.map(x=>x.aparelhoDescricao+" cód "+x.id).join(" · "),"estoque"]);
    const abaixo=disp.filter(x=>x.valorVenda&&x.valorVenda<piso(+x.valorCusto||0,x.estadoProdutoDescricao));if(abaixo.length)a.push(["bad",abaixo.length,"iPhone com preço abaixo do piso",abaixo.map(x=>x.aparelhoDescricao+" "+brl(x.valorVenda)).join(" · "),"estoque"]);
    if(disp.length<10)a.push(["warn",disp.length,"Poucos iPhones à venda","Com menos de 10 aparelhos a loja perde venda por falta de opção. Ver reposição.","estoque"]);}
  if(S.vendas){const hoje=M(rowsBetween(TODAY,TODAY));const mm=metaMes(TODAY.slice(0,7));const ms=M(rowsBetween(monthStart(TODAY),TODAY));
    if(mm.fat){const falta=Math.max(0,mm.fat-ms.fat),porDia=falta/diasUteisRest();const h=+new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"numeric",hour12:false}).format(new Date());
      if(h>=16&&hoje.iph===0)a.push(["bad","16h","Nenhum iPhone vendido hoje até agora","Disparar a lista de reativação e as ofertas do dia agora, sem esperar amanhã.","hoje"]);
      a.push([hoje.fat>=porDia?"good":"info",kbrl(hoje.fat),"Faturado hoje",`Para bater a meta do mês faltam ${kbrl(falta)}: ${kbrl(porDia)} por dia até o fim do mês.`,"metas"])}
    const can=M(rowsBetween(addDays(TODAY,-6),TODAY));if(can.canV)a.push(["warn",can.canV,"Vendas canceladas nos últimos 7 dias","Perguntar o motivo de cada uma no fechamento.","equipe"]);}
  const hot=STAGES.filter(s=>s.hot).map(s=>S.crm[s.id]).filter(Boolean);if(hot.length){const parados=hot.flatMap(x=>x.data).filter(b=>daysBetween((b.lastMovedAt||"").slice(0,10)||TODAY,TODAY)>2);
    if(parados.length)a.push(["warn",parados.length,"Negociações quentes paradas há mais de 2 dias no CRM",parados.slice(0,5).map(b=>b.leadName+(b.total?" ("+kbrl(b.total)+")":"")).join(", ")+(parados.length>5?"…":""),"crm"])}
  return a}
VIEWS={};
// Motivação do dia (pessoal, para a vida): uma frase por dia, na ordem, sem repetir por 60 dias.
const MOTIV=[
 "Você já sobreviveu a todos os dias difíceis que teve até hoje. Este também vai passar.",
 "Não precisa ver a escada inteira. Só suba o próximo degrau.",
 "Cair faz parte. Ficar no chão é que é escolha.",
 "Tem dias em que vencer é só levantar da cama e continuar. Isso já conta.",
 "Seja paciente com você. Ninguém floresce em um dia.",
 "As fases ruins não definem quem você é. A forma como você atravessa, sim.",
 "Você não está atrasado. Está no seu tempo.",
 "Respira. Um problema de cada vez.",
 "O que hoje pesa, amanhã pode virar a sua força.",
 "Coragem não é não ter medo. É ir com medo mesmo.",
 "Cuide da sua cabeça como você cuida das coisas que mais ama.",
 "Pequenos passos todos os dias levam mais longe do que grandes saltos de vez em quando.",
 "Nem todo dia vai ser bom, mas sempre existe algo bom no dia.",
 "Você é mais forte do que aquilo que está tentando te derrubar.",
 "Descansar também é parte do caminho. Não confunda pausa com desistência.",
 "Gratidão muda o olhar: hoje, pense em três coisas boas que você tem.",
 "A vida não fica mais fácil. Você é que fica mais forte.",
 "Perdoe-se pelos erros de ontem. Você fez o melhor que sabia naquele momento.",
 "O que você planta em silêncio, um dia aparece.",
 "Não compare o seu bastidor com o palco dos outros.",
 "Quem tem um porquê enfrenta quase qualquer como.",
 "Dias nublados também fazem parte da paisagem. O sol continua lá.",
 "Seja a pessoa que você precisava quando era mais novo.",
 "A dor ensina o que o conforto nunca vai ensinar.",
 "Você pode recomeçar quantas vezes precisar.",
 "Faça as pazes com o que não pode mudar e tenha coragem para mudar o que pode.",
 "Família, saúde e paz: quando estão bem, o resto se resolve.",
 "Valorize quem fica do seu lado nos dias ruins.",
 "Às vezes a melhor decisão é desacelerar.",
 "Toda grande história tem capítulos difíceis. Continue escrevendo a sua.",
 "Você não precisa carregar tudo sozinho. Pedir ajuda também é força.",
 "Hoje é um bom dia para ser gentil com alguém, inclusive com você.",
 "O medo fala alto, mas não tem razão em tudo que diz.",
 "Tudo que você conquistou um dia foi só um sonho. Continue sonhando.",
 "Disciplina é lembrar do que você quer de verdade.",
 "Não é sobre ser perfeito. É sobre não desistir.",
 "Você pode estar cansado, mas não está derrotado.",
 "Afaste-se do que tira a sua paz. Aproxime-se do que te faz crescer.",
 "A tempestade passa. E você sai dela diferente, mais sábio.",
 "Acredite no processo, mesmo quando ainda não dá para ver o resultado.",
 "Hoje, faça algo pelo seu futuro que ele vai te agradecer.",
 "Seu valor não diminui porque alguém não conseguiu enxergar.",
 "O tempo cura, mas é você quem decide o que fazer com ele.",
 "A felicidade mora nas coisas simples: um café, um abraço, uma risada.",
 "Ninguém volta atrás para fazer um novo começo, mas todo mundo pode começar agora um novo fim.",
 "Problemas são temporários. Desistir é que deixa marcas permanentes.",
 "Cuide do seu corpo. É o único lugar que você tem para viver.",
 "Você é exemplo para alguém, mesmo sem perceber.",
 "Fé é dar o primeiro passo, mesmo sem ver o caminho todo.",
 "Não deixe o barulho do mundo calar a sua voz interior.",
 "O mais difícil é começar. Depois, o caminho vai se abrindo.",
 "Sua história ainda não acabou. O melhor capítulo pode estar por vir.",
 "Aceite o que sente, sem se culpar. Sentir faz parte de ser humano.",
 "Quem você está se tornando importa mais do que onde você está agora.",
 "Ser forte não é nunca chorar. É continuar mesmo depois de chorar.",
 "Abrace quem você ama hoje. O amanhã não é garantido.",
 "Você não controla o vento, mas pode ajustar as velas.",
 "Desafios aparecem para revelar a força que você nem sabia que tinha.",
 "Viva um dia de cada vez. Ontem já foi e o amanhã ainda não chegou.",
 "Você merece a vida boa que está construindo. Continue."
];
const motivDia=()=>MOTIV[Math.floor(Date.parse(TODAY+"T12:00:00Z")/86400000)%MOTIV.length];
// Painel da operação: primeira coisa ao abrir. Mesmas contas da aba Metas (faturado, projeção, ritmo).
// Bloco de um vendedor: vendas de aparelhos × meta individual, faixa e comissão simulada
function metaIndBloco(k,m){const c=comJusta(k,m),cur=m===TODAY.slice(0,7),ini=m+"-01",dm=+monthEnd(ini).slice(8,10),dia=cur?+TODAY.slice(8,10):dm,rest=cur?Math.max(1,diasUteisRest()):0,proj=c.vendido/dia*dm,falta=Math.max(0,c.meta-c.vendido),esp=dia/dm,aberto=!!(S.metaAberta||{})[k];
  const st=c.ating>=1?'<span class="opst ok">Meta batida 🎉</span>':cur?(proj>=c.meta?'<span class="opst ok">No ritmo</span>':'<span class="opst bad">Abaixo do ritmo</span>'):'<span class="opst bad">Não bateu</span>';
  const parte=(tit,val,mt,sub)=>{const p=mt?val/mt:0,f=Math.max(0,mt-val),ritmo=!cur||val/dia*dm>=mt,sit=!mt?"":p>=1?'<span class="c-good">Meta batida</span>':cur?(ritmo?'<span class="c-good">Perto: no ritmo de bater</span>':'<span class="c-bad">Longe: fora do ritmo</span>'):'<span class="c-bad">Não bateu</span>';
    return`<div class="metaparte"><div class="row sp"><b>${tit}</b><b class="oppct">${mt?pct(p,1):"—"}</b></div><div class="metaval"><b>${brl(val)}</b> de ${brl(mt)}${sub?" · "+sub:""}</div><div class="opbar"><span style="width:${Math.min(100,p*100)}%"></span>${cur?`<i style="left:${Math.min(100,esp*100)}%"></i>`:""}</div><div class="row sp small"><span>${sit}</span><span>${f?"falta "+brl(f):""}</span></div></div>`};
  return`<div class="metaind">${c.confere?"":`<div class="alert bad" style="margin-bottom:8px"><span class="ic">!</span><div><b>Conta da meta não bate</b>Aparelhos + acessórios (${brl(c.vendido)}) é diferente do total recebido nas vendas (${brl(c.somaLiq)}). Não use esse número; avise o suporte.</div></div>`}<div class="row sp"><b class="metanome">${esc(vnome(k))} <small>${k===META_GERENTE?"Gerente":COM_FAIXAS[c.nivel].n}</small></b>${st}</div>
   <div class="opv">${brl(c.vendido)}</div><div class="ops">vendidos${c.os&&c.os.n?` (com <b>${brl(c.os.liq)}</b> de manutenção)`:""}, de <b>${brl(c.meta)}</b> de meta</div>
   <div class="opbar"><span style="width:${Math.min(100,c.ating*100)}%"></span>${cur?`<i style="left:${Math.min(100,esp*100)}%" title="Onde deveria estar hoje"></i>`:""}</div>
   <div class="row sp ops"><span><b class="oppct">${pct(c.ating,1)}</b> da meta</span>${cur?`<span>faltam ${rest} ${rest===1?"dia":"dias"}</span>`:""}</div>
   <button type="button" class="ghost sm metabt" data-metaabre="${k}" aria-expanded="${aberto}">${aberto?"Fechar detalhes ▴":"Ver iPhones, acessórios e manutenção ▾"}</button>
   ${aberto?`${parte("iPhones e aparelhos",c.apar,c.metaApar,c.iph+(c.iph===1?" iPhone":" iPhones"))}${parte("Acessórios",c.acc,c.metaAcc,"")}<div class="metaparte"><div class="row sp"><b>Manutenção (OS)</b><b class="oppct">${c.os&&c.os.n?c.os.n+" OS":"—"}</b></div><div class="metaval"><b>${brl((c.os&&c.os.liq)||0)}</b> de valor limpo · conta na meta total</div></div>
   <div class="opg"><div><span>Falta no total</span><b>${brl(falta)}</b></div><div><span>${cur?"Por dia":"Vendas"}</span><b>${cur?brl(falta/rest):c.L.length}</b></div><div><span>${cur?"Projeção":"Vendido"}</span><b>${brl(cur?proj:c.vendido)}</b></div>${k===META_GERENTE?"":`<div><span>Comissão simulada</span><b>${brl(c.total)}</b></div>`}</div>`:""}</div>`}
function metaIndCard(){const m=TODAY.slice(0,7);return`<div class="op opmeta"><div class="row sp"><div class="opk">Metas de ${mesNome(TODAY)} · individual</div><a class="small" href="#metas">ver análise ›</a></div>${metaPessoasTela(m).map(k=>metaIndBloco(k,m)).join("")}</div>`}
// Tela inicial: bruto, lucro limpo e porcentagem de cada vendedor. Mesma conta do Caixa: custo e taxa real da maquininha já descontados.
function vendFinCard(){if(!S.vendas)return"";const mesA=TODAY.slice(0,7),mesP=addMonths(TODAY,-1).slice(0,7),m=S.vfMes==="ant"?mesP:mesA,vs=cxVendas(m);const g={};vs.forEach(v=>{const k=v.vend||"—",x=g[k]||(g[k]={k,n:0,bruto:0,liq:0,lucro:0,sem:0});x.n++;x.bruto+=+v.bruto||0;x.liq+=+v.liq||0;x.lucro+=+v.lucro||0;if(v.fonte==="sem")x.sem++});const L=Object.values(g).sort((a,b)=>b.bruto-a.bruto),tb=L.reduce((a,x)=>a+x.bruto,0),tq=L.reduce((a,x)=>a+x.liq,0),tl=L.reduce((a,x)=>a+x.lucro,0),tn=L.reduce((a,x)=>a+x.n,0),sem=L.reduce((a,x)=>a+x.sem,0),p=(a,b)=>b?(a/b*100).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})+"%":"—";
  return`<div class="card vfcard"><div class="row sp" style="gap:8px"><h3 style="margin:0">Faturamento por vendedor</h3><div class="seg"><button type="button" data-vfmes="" aria-pressed="${S.vfMes!=="ant"}">${mesNome(mesA+"-01").slice(0,3)}</button><button type="button" data-vfmes="ant" aria-pressed="${S.vfMes==="ant"}">${mesNome(mesP+"-01").slice(0,3)}</button></div></div>
  <div class="vftotal"><div><span>Bruto</span><b>${brl(tb)}</b></div><div><span>Lucro limpo</span><b class="${tl<0?"c-bad":"c-good"}">${brl(tl)}</b></div><div><span>Margem</span><b>${margemTxt(tq?tl/tq:NaN)}</b></div></div>
  ${L.length?L.map(x=>`<div class="vflin"><div class="row sp" style="flex-wrap:nowrap;gap:8px"><b>${esc(x.k)}</b><span class="small muted">${x.n} venda${x.n===1?"":"s"} · ${p(x.bruto,tb)} do total</span></div><div class="vfnums"><div><span>Bruto</span><b>${brl(x.bruto)}</b></div><div><span>Lucro limpo</span><b class="${x.lucro<0?"c-bad":""}">${brl(x.lucro)}</b></div><div><span>Margem</span><b>${margemTxt(x.liq?x.lucro/x.liq:NaN)}</b></div></div></div>`).join(""):`<div class="empty">Nenhuma venda neste mês.</div>`}
  <div class="small muted" style="margin-top:8px">Lucro limpo = o que entrou (sem a taxa da maquininha) − custo. Margem = lucro limpo ÷ faturamento limpo (mínimo ${Math.round(MARGEM_MIN*100)}%).${sem?` ${sem} venda${sem===1?"":"s"} ainda sem pagamento no caixa: usa${sem===1?"":"m"} o lucro do Mercado Fone.`:""} ${tn} venda${tn===1?"":"s"} no mês.</div></div>`}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-vfmes]");if(!b)return;S.vfMes=b.dataset.vfmes;tique();render()});
function opCard(ms,mm){
  if(ms&&TODAY.slice(0,7)>=META_IND_INI)return metaIndCard();
  if(!ms)return`<div class="op"><div class="opk">Operação de ${mesNome(TODAY)}</div><div class="opv">${S.vendasErr?"—":"…"}</div><div class="ops">${S.vendasErr?esc(errText(S.vendasErr,"Mercado Fone")):"Buscando as vendas do mês…"}</div></div>`;
  const hj=M(rowsBetween(TODAY,TODAY)),rest=diasUteisRest(),dia=+TODAY.slice(8,10),dm=+monthEnd(TODAY).slice(8,10);
  const proj=ms.fat/dia*dm,falta=Math.max(0,mm.fat-ms.fat),p=mm.fat?ms.fat/mm.fat:0,esperado=dia/dm;
  const st=!mm.fat?"":p>=1?`<span class="opst ok">Meta batida 🎉</span>`:proj>=mm.fat?`<span class="opst ok">No ritmo</span>`:`<span class="opst bad">Abaixo do ritmo</span>`;
  return`<a class="op" href="#metas"><div class="row sp"><div class="opk">Operação de ${mesNome(TODAY)}</div>${st}</div>
   <div class="opv">${brl(ms.fat)}</div>
   <div class="ops">${mm.fat?`vendido de <b>${brl(mm.fat)}</b> de meta`:"vendido no mês · defina a meta na aba Metas"}</div>
   ${mm.fat?`<div class="opbar"><span style="width:${Math.min(100,p*100)}%"></span><i style="left:${Math.min(100,esperado*100)}%" title="Onde deveria estar hoje"></i></div>
   <div class="row sp ops"><span><b class="oppct">${pct(p,0)}</b> da meta</span><span>faltam ${rest} ${rest===1?"dia":"dias"}</span></div>`:""}
   <div class="opg">
    <div><span>Falta</span><b>${mm.fat?kbrl(falta):"—"}</b></div>
    <div><span>Por dia</span><b>${mm.fat&&falta?kbrl(falta/rest):"—"}</b></div>
    <div><span>iPhones</span><b>${ms.iph}${mm.iph?" / "+mm.iph:""}</b></div>
    <div><span>Hoje</span><b>${kbrl(hj.fat)}</b></div>
    <div><span>Projeção</span><b>${kbrl(proj)}</b></div>
    <div><span>Margem</span><b>${ms.fat?margemTxt(ms.marg):"—"}</b></div>
   </div></a>`}
// atalhos que puxam informação das outras telas: anúncios de hoje e a leitura do dia
function atalhosExtra(){const R=(S.ads.hoje||{}).resumo;if(!S.ads.hoje&&!S.adsCarregando)loadAds();if(!S._estAgendado){S._estAgendado=1;setTimeout(estCarrega,2500)}const L=window.EST_CONTEUDO&&window.EST_CONTEUDO._junto?estLeitura():null,lido=!!((S.est||{}).feitos||{})[TODAY];
  return[["ads","Anúncios hoje",R?adsBrl(R.hoje)+" · "+R.convHoje+" conversa"+(R.convHoje===1?"":"s"):"Ver campanhas"],["estudos",lido?"Leitura do dia ✓":"Leitura do dia",L?esc(L.t):"5 minutos para aprender"]]}
// valor limpo e lucro limpo de cada venda do vendedor, calculados no servidor (mesma conta da gerência): é o que conta na meta
async function vendLiqCarrega(){try{const r=await fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"vendapp",mes:TODAY.slice(0,7)})}),j=await r.json();if(!r.ok)return;const L={},U={};(j.itens||[]).forEach(x=>{if(x.liquido!=null)L[x.id]=+x.liquido;if(x.lucro!=null)U[x.id]=+x.lucro});S.vliq=L;S.vluc=U;render()}catch(_){}}
function vendHoje(){const e=ESCALA[wd],k=vendChave(),m=TODAY.slice(0,7);
  const ms=S.vendas?M(rowsBetween(monthStart(TODAY),TODAY)):null,hj=S.vendas?M(rowsBetween(TODAY,TODAY)):null;
  const parados=(S.estoque||[]).filter(x=>x.tipoProdutoDescricao==="IPHONE"&&x.disponibilidade==="Disponível para venda").length;
  const at=[["vendas","Minhas vendas"],["estoque","Estoque"],["calc","Calculadora"],["comissoes","Comissões"],["artes","Artes"]].filter(([k])=>vendPode(k));
  return`${S.vmsg?`<div class="card"><h3>📌 Recado do gestor</h3><div>${esc(S.vmsg)}</div></div>`:""}
  ${S.vendas?`<div class="op opmeta"><div class="row sp"><div class="opk">Minha meta de ${mesNome(TODAY)}</div><a class="small" href="#comissoes">comissão ›</a></div>${metaIndBloco(k,m)}</div>`:`<div class="op"><div class="opk">Minha meta de ${mesNome(TODAY)}</div><div class="opv">${S.vendasErr?"—":"…"}</div><div class="ops">${S.vendasErr?esc(errText(S.vendasErr,"Mercado Fone")):"Buscando as suas vendas do mês…"}</div></div>`}
  ${ms?`<div class="grid g4">${kpi("Vendido no mês (limpo)",kbrl(ms.fat),"sem a taxa da maquininha")}${kpi("iPhones",ms.iph,"no mês")}${kpi("Hoje",kbrl(hj.fat),"vendido hoje")}${kpi("Minha margem",margemTxt(ms.marg),"lucro limpo "+kbrl(ms.lucro)+" ÷ limpo "+kbrl(ms.fat))}</div>`:""}
  <div class="atalhos">${at.map(([k,n])=>`<a class="atalho" href="#${k}">${ico(k)}<span><b>${n}</b></span></a>`).join("")}</div>
  <div class="hero" style="grid-template-columns:1fr"><div><span class="pill">Foco de ${DIAS[wd].toLowerCase()}</span><div class="big" style="margin-top:8px">${esc(e.f)}</div><div class="meta" style="margin-top:6px">${esc(e.q)}</div><div class="motivt" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">✨ ${esc(motivDia())}</div></div></div>`}
VIEWS.hoje=()=>{if(mpEhVendApp())return vendHoje();const e=ESCALA[wd];const proc=procDia(wd);const pl=S.plano;const chk=S.chk||{};const al=alertas();const cob=cobrancas();
  const mm=metaMes(TODAY.slice(0,7));const ms=S.vendas?M(rowsBetween(monthStart(TODAY),TODAY)):null;
  const cx=S.vendas?cxHoje():null;
  return`${opCard(ms,mm)}
  ${fdCard(monthStart(TODAY),TODAY,mesNome(TODAY)+", até hoje")}
  ${vendFinCard()}
  <div class="atalhos">${atalhosHoje(cx).concat(atalhosExtra()).filter(([k])=>k!=="caixa"&&k!=="estudos").map(([k,n,s])=>`<a class="atalho" href="#${k}">${ico(k)}<span><b>${n}</b></span></a>`).join("")}</div>
  ${cx&&cx.n?`<a class="card" href="#caixa" style="display:block;text-decoration:none;color:inherit"><div class="row sp"><h3>Caixa de hoje</h3><span class="small muted">ver Caixa ›</span></div><div class="row" style="gap:18px;flex-wrap:wrap"><span>PIX/dinheiro <b class="c-good">${kbrl(cx.hora)}</b></span><span>Cartão <b>${kbrl(cx.cartao)}</b></span><span>Troca <b class="${cx.troca?"c-warn":""}">${kbrl(cx.troca)}</b></span></div></a>`:""}
  <div class="hero" style="grid-template-columns:1fr"><div><span class="pill">Foco de ${DIAS[wd].toLowerCase()}</span><div class="big" style="margin-top:8px">${esc(e.f)}</div><div class="meta" style="margin-top:6px">${esc(e.q)}</div><div class="motivt" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">✨ ${esc(motivDia())}</div></div></div>
  <div class="grid g2">
   <details class="card planodobra"><summary class="row sp"><h3>📋 Plano do dia</h3><span class="small muted">${pl&&pl.texto?"toque para ver ›":"ainda não chegou ›"}</span></summary>${pl&&pl.texto?`<div class="row"><button class="pri sm" data-copy="plano">Copiar plano</button></div>`:""}
    ${pl&&pl.texto?`<div class="plan" id="planoTxt">${esc(pl.texto)}</div><div class="small muted">${esc(pl.origem||"")}</div>`:`<div class="empty">O plano de hoje ainda não chegou. A tarefa das 8h47 grava ele aqui. Se preferir, cole um plano abaixo.</div>`}
    <details class="help"><summary>${pl&&pl.texto?"Editar plano":"Colar ou escrever um plano"}</summary><textarea id="planoEdit" style="margin-top:8px;min-height:160px">${esc(pl&&pl.texto||"")}</textarea><div class="row" style="margin-top:8px"><button class="pri sm" data-act="savePlano">Salvar plano de hoje</button></div></details>
   </details>
   <div class="card"><h3>Cobranças do dia <small>${Object.values(chk.cob||{}).filter(Boolean).length}/${cob.length}</small></h3><div class="checks">
    ${cob.map((c,i)=>{const[t,x]=c.split("|");return`<label class="check"><input type="checkbox" data-chk="cob.${i}" ${chk.cob&&chk.cob[i]?"checked":""}><span class="t">${esc(t)}</span><span class="x">${esc(x)}</span></label>`}).join("")}</div>
    <h3 style="margin-top:6px">Processo de ${DIAS[wd].toLowerCase()} <small><a href="#processo">editar</a></small></h3><div class="checks">
    ${proc.map((c,i)=>{const[t,x]=c.includes("|")?c.split("|"):["",c];return`<label class="check"><input type="checkbox" data-chk="proc.${i}" ${chk.proc&&chk.proc[i]?"checked":""}><span class="t">${esc(t)}</span><span class="x">${esc(x)}</span></label>`}).join("")}</div></div>
  </div>
  <div class="card"><div class="row sp"><h3>Diário do gerente</h3><span class="small muted">Ocorrências entram no alinhamento de segunda</span></div>
   <div class="row" style="align-items:stretch"><select id="dTipo" style="max-width:190px"><option>Ocorrência</option><option>Elogio</option><option>Cliente insatisfeito</option><option>Problema com aparelho</option><option>Atraso / falta</option><option>Ideia</option></select><select id="dQuem" style="max-width:150px"><option value="">Loja</option><option>Luiz</option><option>Lívia</option><option>Paulo</option></select><input id="dTxt" placeholder="O que aconteceu?" style="flex:1;min-width:180px"><button class="pri" data-act="addDiario">Registrar</button></div>
   ${(S.diario||[]).slice(0,6).map(d=>`<div class="item"><div class="row sp"><b>${esc(d.tipo)}${d.quem?" · "+esc(d.quem):""}</b><span class="small muted mono">${fdate(d.dia)}</span></div><span>${esc(d.txt)}</span></div>`).join("")||`<div class="small muted">Nada registrado ainda.</div>`}
  </div>`};

// Atalhos da tela Início com o número que interessa agora
function atalhosHoje(cx){
  const parados=(S.estoque||[]).filter(x=>x.tipoProdutoDescricao==="IPHONE"&&x.disponibilidade==="Disponível para venda"&&daysBetween(x.dataEntrada||TODAY,TODAY)>60).length;
  const meus=S.ca?(S.ca.feitos||[]).filter(f=>f.atend==="Paulo"&&!f.pulado&&f.tipo!=="blindagem").length:null;
  return[["caixa","Caixa",cx&&cx.n?"PIX hoje "+kbrl(cx.hora):"Quanto virou dinheiro"],
    ["estoque","Estoque",S.estoque?(parados?parados+" parado"+(parados>1?"s":"")+" há +60 dias":"Nada parado há +60 dias"):"Parados e preços"],
    ["crm","Meu CRM",meus===null?"Clientes para chamar":meus?meus+" cliente"+(meus>1?"s":"")+" para chamar hoje":"Nenhum cliente hoje"],
    ["calc","Calculadora","Venda e troca"]]}
/* ============ COMPARATIVO DE VENDEDORES (só gerente): 3 meses, do dia 1 até o mesmo dia ============ */
S.cmp={dia:null,mes:null,dados:{},erro:{},busca:{}};
const CMP_LIN=[["bruto","Faturamento bruto","brl"],["liquido","Faturamento limpo","brl"],["lucro","Lucro limpo","brl"],["pLiq","Margem (lucro ÷ faturamento limpo)","pct"],["vendas","Vendas","n"],["ticket","Ticket médio","brl"],["desc","Descontos dados","brl"],["iph","iPhones vendidos","n"],["semi","· seminovos","n"],["lacr","· lacrados","n"],["outros","Outros aparelhos (iPad, Watch, Mac)","n"],["acc","Acessórios (unidades)","n"],["accFat","Acessórios (R$)","brl"],["pa","Produtos por venda (sem brinde, ideal 2)","d2"],["v2","Vendas com 2 ou mais produtos","n"],["pV2","· % das vendas","pct"],["accIph","PA","d2"],["brindes","Brindes (capa/película de graça)","n"],["amet","AMET vendidas (unidades)","n"],["ametFat","AMET faturamento","brl"],["ametCusto","AMET custo","brl"],["ametLuc","AMET lucro","brl"]];
const PA_IDEAL=2;
function cmpCalc(o){if(!o)return null;return{...o,pBruto:o.bruto?o.lucro/o.bruto:NaN,pLiq:o.liquido?o.lucro/o.liquido:NaN,ticket:o.vendas?o.bruto/o.vendas:NaN,pa:o.vendas?(o.prod||0)/o.vendas:NaN,pV2:o.vendas?(o.v2||0)/o.vendas:NaN,accIph:o.iph?o.acc/o.iph:NaN,ametLuc:(o.ametFat||0)-(o.ametCusto||0)}}
function cmpFmt(v,t){if(v===undefined||v===null||Number.isNaN(v))return"—";return t==="brl"?brl(v):t==="pct"?pct(v,1):t==="d2"?v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):num(v)}
const paTxt=v=>isFinite(v)?`<span class="${v<PA_IDEAL?"c-bad":"c-good"}">${cmpFmt(v,"d2")}</span>${v<PA_IDEAL?`<span class="margbaixa">abaixo do ideal (${PA_IDEAL})</span>`:""}`:"—";
function cmpChave(){const c=S.cmp;return(c.mes||"")+"|"+(c.dia||"")}
async function cmpBusca(){const c=S.cmp,k=cmpChave();if(c.busca[k])return;c.busca[k]=1;delete c.erro[k];
  try{const r=await fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"comparativo",mes:c.mes||undefined,dia:c.dia||undefined})}),j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);c.dados[k]=j}
  catch(e){c.erro[k]=e.message}finally{delete c.busca[k];if(MP_SITE&&typeof mpPinta==="function")mpPinta();else render()}}
function cmpMesNome(m){const n=mesNome(m+"-01");return n[0].toUpperCase()+n.slice(1)}
function cmpBloco(titulo,lista,meses,cls){const ult=lista[lista.length-1],pen=lista[lista.length-2];
  return`<div class="card cmpcard ${cls||""}"><h3>${esc(titulo)}</h3><div class="tw"><table class="cmptab"><thead><tr><th>Indicador</th>${meses.map(m=>`<th class="n">${cmpMesNome(m.mes).slice(0,3)}<small> 1–${+m.ate.slice(8,10)}</small></th>`).join("")}<th class="n">vs mês passado</th></tr></thead><tbody>
  ${CMP_LIN.map(([k,n,t])=>{const a=ult?ult[k]:NaN,b=pen?pen[k]:NaN;const dl=t==="d2"?(Number.isFinite(a)&&Number.isFinite(b)?`<span class="${a>=b?"c-good":"c-bad"}">${a>=b?"+":""}${(a-b).toLocaleString("pt-BR",{maximumFractionDigits:2})}</span>`:"—"):t==="pct"?(Number.isFinite(a)&&Number.isFinite(b)?`<span class="${a>=b?"c-good":"c-bad"}">${a>=b?"+":""}${((a-b)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})} p.p.</span>`:"—"):(Number.isFinite(a)&&Number.isFinite(b)&&b?delta(a,b):"—");
    return`<tr class="${n.startsWith("·")?"cmpsub":""}"><td>${n}</td>${lista.map(o=>`<td class="n">${o?(k==="pLiq"?margemTxt(o[k]):k==="pa"?paTxt(o[k]):cmpFmt(o[k],t)):"—"}</td>`).join("")}<td class="n">${dl||"—"}</td></tr>`}).join("")}</tbody></table></div></div>`}
function cmpMonta(d){const meses=d.meses,nomes=[...new Set(meses.flatMap(m=>m.vendedores.map(v=>v.nome)))],atual=meses[meses.length-1];
  nomes.sort((a,b)=>((atual.vendedores.find(v=>v.nome===b)||{}).bruto||0)-((atual.vendedores.find(v=>v.nome===a)||{}).bruto||0));
  return{meses,loja:meses.map(m=>cmpCalc(m.total)),vend:nomes.map(n=>[n,meses.map(m=>cmpCalc(m.vendedores.find(v=>v.nome===n)))])}}
function cmpTela(){const c=S.cmp,k=cmpChave(),d=c.dados[k],e=c.erro[k];if(!d&&!e)cmpBusca();
  const diaAt=c.dia||+TODAY.slice(8,10),topo=`<div class="vh"><div><div class="eyebrow">Comparativo de vendedores · só gerente</div><h2>Do dia 1 ao dia ${diaAt} de cada mês</h2></div></div>
  <div class="card cmpfiltro"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><label class="f">Até o dia<input type="number" min="1" max="31" data-cmpdia value="${diaAt}" style="width:90px"></label><label class="f">Último mês<input type="month" data-cmpmes value="${c.mes||TODAY.slice(0,7)}"></label><label class="f">Vendedor<select data-cmpvend><option value="">Todos (loja + cada um)</option><option value="__loja"${c.vend==="__loja"?" selected":""}>Só a loja inteira</option>${d?cmpMonta(d).vend.map(([n])=>`<option value="${esc(n)}"${c.vend===n?" selected":""}>${esc(titCase(n))}</option>`).join(""):""}</select></label><button type="button" class="ghost sm" data-cmphoje>Hoje</button><button type="button" class="pri sm" data-cmppdf ${d?"":"disabled"}>📄 Gerar PDF / imprimir</button></div>
  <div class="small muted" style="margin-top:8px">Os 3 meses sempre no mesmo pedaço do mês (ex.: 1 a ${diaAt}), para comparar de igual para igual. Faturamento limpo = bruto sem a taxa da maquininha. Lucro limpo = faturamento limpo − custo. Margem = lucro limpo ÷ faturamento limpo.</div></div>`;
  if(e)return topo+`<div class="card small">Não consegui buscar: ${esc(e)} <button type="button" class="ghost sm" data-cmpdenovo>Tentar de novo</button></div>`;
  if(!d)return topo+loadingCard("Somando as vendas dos 3 meses…");
  const M=cmpMonta(d),semPag=M.meses.reduce((a,m)=>a+m.total.semPag,0);
  const sel=c.vend||"",VV=sel&&sel!=="__loja"?M.vend.filter(([n])=>n===sel):sel==="__loja"?[]:M.vend;
  return topo+(sel&&sel!=="__loja"?"":cmpBloco("🏬 Loja inteira",M.loja,M.meses,"cmploja"))+VV.map(([n,L])=>cmpBloco("👤 "+titCase(n),L,M.meses)).join("")+(semPag?`<div class="small muted">${semPag} venda${semPag===1?"":"s"} ainda sem pagamento lançado no caixa: o lucro delas usa o valor da venda menos o custo.</div>`:"")}
VIEWS.comparativo=()=>cmpTela();
// Artes dos iPhones: o gerador (artes.js) e a tela (artes-ui.js) só carregam quando abre
let artesCarregando=null;
function artesCarrega(){if(window.artesTela&&window.ARTES)return Promise.resolve();if(!artesCarregando){const sc=src=>new Promise((ok,no)=>{const e=document.createElement("script");e.src=src;e.onload=ok;e.onerror=()=>no(new Error("sem internet"));document.head.appendChild(e)});artesCarregando=sc("/artes.js?v=14").then(()=>sc("/artes-ui.js?v=15")).then(()=>window.ARTES.fontes()).catch(e=>{artesCarregando=null;throw e})}return artesCarregando}
// arte automática dos seminovos: com o app ou o site da gerência aberto, confere 40 s depois de abrir e a cada 10 min
function artesAutoRoda(){if(!mpEhGerente()||document.visibilityState!=="visible")return;artesCarrega().then(()=>window.artesAutoGera&&window.artesAutoGera(4)).catch(()=>{})}
setTimeout(artesAutoRoda,40000);setInterval(artesAutoRoda,600000);
function artesAbre(){if(window.artesTela&&window.ARTES)return window.artesTela();if(!artesCarregando){const sc=src=>new Promise((ok,no)=>{const e=document.createElement("script");e.src=src;e.onload=ok;e.onerror=()=>no(new Error("sem internet"));document.head.appendChild(e)});artesCarregando=sc("/artes.js?v=14").then(()=>sc("/artes-ui.js?v=15")).then(()=>{window.ARTES.fontes();if(MP_SITE)mpPinta();else render()}).catch(e=>{artesCarregando=null;alert("Não abriu o gerador de artes: "+e.message)})}return loadingCard("Abrindo o gerador de artes…")}
VIEWS.artes=()=>mpEhGerente()||(mpEhVendApp()&&vendPode("artes"))?artesAbre():"";
// chavinhas do Acesso (tipo APP): o que o vendedor vê no app
function vendChaves(){const t=Array.isArray(S.telas)?S.telas:[];return t.length?t:["vendas","comissao","estoque","calc"]}
function vendPode(h){const t=vendChaves();return h==="hoje"||h==="config"||(h==="vendas"||h==="atencao")&&t.includes("vendas")||h==="estoque"&&t.includes("estoque")||h==="calc"&&t.includes("calc")||h==="comissoes"&&t.includes("comissao")||h==="artes"&&t.includes("artes")}
VIEWS.acesso=()=>mpEhGerente()?`<div class="mp acapp">${mpAcesso()}</div>`:"";
document.addEventListener("change",e=>{const t=e.target;if(!t||!t.closest)return;if(t.matches("[data-cmpdia]")){const v=Math.min(31,Math.max(1,+t.value||1));S.cmp.dia=v;cmpRepinta()}else if(t.matches("[data-cmpvend]")){S.cmp.vend=t.value||null;cmpRepinta()}else if(t.matches("[data-cmpmes]")){S.cmp.mes=/^\d{4}-\d\d$/.test(t.value)?t.value:null;cmpRepinta()}});
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-cmphoje],[data-cmppdf],[data-cmpdenovo]");if(!b)return;e.preventDefault();
  if(b.matches("[data-cmphoje]")){S.cmp.dia=null;S.cmp.mes=null;cmpRepinta()}else if(b.matches("[data-cmpdenovo]")){delete S.cmp.erro[cmpChave()];cmpRepinta()}else cmpPdf()});
function cmpRepinta(){tique();if(MP_SITE&&typeof mpPinta==="function")mpPinta();else render()}
// Impressão direta já DEITADA (paisagem): a página de impressão diz ao navegador "A4 landscape", sem depender da escolha na tela de impressão
function cmpImprimir(M,blocos,dia){const h=x=>esc(String(x));
  const pg=([tit,L])=>{const at=L[L.length-1]||{},mAt=M.meses[M.meses.length-1],ruim=isFinite(at.pLiq)&&at.pLiq<MARGEM_MIN;
    return`<section><header><div><h1>${h(tit)}</h1><p>Miami Place · Comparativo do dia 1 ao dia ${dia} de cada mês · gerado em ${h(new Date().toLocaleString("pt-BR",{timeZone:TZ}))}</p></div>
    <div class="big"><div><small>Faturamento limpo ${h(cmpMesNome(mAt.mes).slice(0,3))}</small><b>${h(cmpFmt(at.liquido,"brl"))}</b></div><div><small>Lucro limpo</small><b>${h(cmpFmt(at.lucro,"brl"))}</b></div><div><small>Margem</small><b class="${ruim?"bad":""}">${h(cmpFmt(at.pLiq,"pct"))}</b></div></div></header>
    <table><thead><tr><th>Indicador</th>${M.meses.map(m=>`<th>${h(cmpMesNome(m.mes))} 1–${+m.ate.slice(8,10)}</th>`).join("")}<th>vs mês anterior</th></tr></thead><tbody>
    ${CMP_LIN.map(([k,n,t])=>{const a=L[2]?L[2][k]:NaN,b=L[1]?L[1][k]:NaN;let dl="—",cl="";if(Number.isFinite(a)&&Number.isFinite(b)){if(t==="pct"){dl=(a>=b?"+":"")+((a-b)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+" p.p."}else if(b){dl=(a>=b?"+":"")+((a/b-1)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}const melhor=k==="desc"||k==="brindes"?a<=b:a>=b;cl=dl==="—"?"":melhor?"good":"bad"}
      return`<tr class="${["bruto","liquido","lucro","pLiq"].includes(k)?"forte":""}${n.startsWith("·")?" sub":""}"><td>${h(n)}</td>${L.map(o=>{const v=o?o[k]:NaN,bx=isFinite(v)&&(k==="pLiq"&&v<MARGEM_MIN||k==="pa"&&v<PA_IDEAL);return`<td class="${bx?"bad":""}">${h(o?cmpFmt(v,t):"—")}${bx?" (abaixo)":""}</td>`}).join("")}<td class="${cl}">${h(dl)}</td></tr>`}).join("")}</tbody></table>
    <footer>Margem = lucro limpo ÷ faturamento limpo (mínimo ${Math.round(MARGEM_MIN*100)}%). Faturamento limpo = bruto sem a taxa da maquininha. Brinde = capa/película dada de graça (não conta). Descontos = descontos dados no preço.</footer></section>`};
  const css=`@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  section{width:281mm;height:190mm;overflow:hidden;display:flex;flex-direction:column;page-break-after:always;break-after:page}section:last-child{page-break-after:auto;break-after:auto}
  header{display:flex;justify-content:space-between;align-items:flex-start;gap:10mm;margin-bottom:3mm}h1{font-size:30pt;margin:0;line-height:1;color:#14143a}header p{margin:2mm 0 0;font-size:10pt;color:#555}
  .big{display:flex;gap:9mm;text-align:right}.big small{display:block;font-size:9pt;color:#555}.big b{font-size:18pt}.bad{color:#c62828!important}.good{color:#1b7a3a}
  table{width:100%;border-collapse:collapse;font-size:11.5pt}th{background:#1e1e3c;color:#fff;text-align:right;padding:2mm 3mm;font-size:12pt}th:first-child{text-align:left}
  td{padding:.7mm 3mm;text-align:right;border-bottom:.2mm solid #e3e3ee}td:first-child{text-align:left}tr:nth-child(even) td{background:#f1f1f8}tr.forte td{font-weight:700}tr.sub td:first-child{padding-left:8mm;color:#444}
  footer{font-size:8pt;color:#777;margin-top:2mm}`;
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comparativo</title><style>${css}</style></head><body>${blocos.map(pg).join("")}</body></html>`;
  let fr=document.getElementById("cmpPrintFr");if(fr)fr.remove();fr=document.createElement("iframe");fr.id="cmpPrintFr";fr.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0";document.body.appendChild(fr);
  const dd=fr.contentWindow.document;dd.open();dd.write(html);dd.close();setTimeout(()=>{try{fr.contentWindow.focus();fr.contentWindow.print()}catch(_){const w=window.open("","_blank");if(w){w.document.write(html);w.document.close();w.print()}}},400)}
async function cmpPdf(){const d=S.cmp.dados[cmpChave()];if(!d)return;toast("Gerando o PDF…");
  try{await carregaLib(LIB_PDF,"jspdf");const doc=new window.jspdf.jsPDF({orientation:"landscape",unit:"mm",format:"a4"}),W=297,E=12,M=cmpMonta(d),dia=d.dia;let y=14;
    const sem=t=>String(t).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\u00C0-\u00FF]/g,"");
    // uma página DEITADA (A4 paisagem) por vendedor, ocupando a folha toda, letra grande e o nome bem grande no topo
    const H=210,larg=W-2*E,col=[E,E+108,E+150,E+192];let pag=0;
    const bloco=(tit,L)=>{if(pag++)doc.addPage();y=16;
      const at=L[L.length-1]||{},mAt=M.meses[M.meses.length-1];
      doc.setFont("helvetica","bold");doc.setFontSize(30);doc.setTextColor(20,20,50);doc.text(sem(tit),E,y+6);
      doc.setFont("helvetica","normal");doc.setFontSize(11);doc.setTextColor(90);doc.text("Miami Place  |  Comparativo do dia 1 ao dia "+dia+" de cada mes  |  gerado em "+new Date().toLocaleString("pt-BR",{timeZone:TZ}),E,y+13);
      // números principais do mês atual, grandes, no canto direito
      const big=[["Faturamento limpo",cmpFmt(at.liquido,"brl")],["Lucro limpo",cmpFmt(at.lucro,"brl")],["Margem",cmpFmt(at.pLiq,"pct")]];
      big.forEach(([r,v],i)=>{const x=W-E-(2-i)*62;doc.setFontSize(9.5);doc.setTextColor(90);doc.text(sem(r+" "+cmpMesNome(mAt.mes).slice(0,3)),x,y,{align:"right"});const ruim=r==="Margem"&&isFinite(at.pLiq)&&at.pLiq<MARGEM_MIN;doc.setFont("helvetica","bold");doc.setFontSize(17);doc.setTextColor(ruim?200:20,ruim?30:20,ruim?30:50);doc.text(sem(v),x,y+8,{align:"right"});doc.setFont("helvetica","normal")});
      doc.setTextColor(0);y+=20;
      const n=CMP_LIN.length,rh=Math.min(8,(H-y-10-9)/n),fs=Math.min(13,rh*1.75);
      doc.setFillColor(30,30,60);doc.rect(E,y,larg,9,"F");doc.setTextColor(255);doc.setFont("helvetica","bold");doc.setFontSize(12);doc.text("Indicador",E+3,y+6.3);
      M.meses.forEach((m,i)=>doc.text(sem(cmpMesNome(m.mes))+" 1-"+(+m.ate.slice(8,10)),col[i+1]+40,y+6.3,{align:"right"}));doc.text("vs mes anterior",W-E-3,y+6.3,{align:"right"});doc.setTextColor(0);y+=9;
      CMP_LIN.forEach(([k,nm,t],ri)=>{if(ri%2){doc.setFillColor(240,240,248);doc.rect(E,y,larg,rh,"F")}const forte=k==="lucro"||k==="bruto"||k==="liquido"||k==="pLiq";doc.setFont("helvetica",forte?"bold":"normal");doc.setFontSize(fs);const by=y+rh*0.7;doc.text(sem(nm.replace("·","  -")),E+3,by);
        L.forEach((o,i)=>{const bx=o&&isFinite(o[k])&&(k==="pLiq"&&o[k]<MARGEM_MIN||k==="pa"&&o[k]<PA_IDEAL);if(bx)doc.setTextColor(200,30,30);doc.text(sem(o?cmpFmt(o[k],t):"-")+(bx?" (abaixo)":""),col[i+1]+40,by,{align:"right"});doc.setTextColor(0)});
        const a=L[2]?L[2][k]:NaN,b=L[1]?L[1][k]:NaN;let dl="-";if(Number.isFinite(a)&&Number.isFinite(b)){if(t==="pct")dl=(a>=b?"+":"")+((a-b)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+" p.p.";else if(b)dl=(a>=b?"+":"")+((a/b-1)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}
        doc.setTextColor(dl.startsWith("+")?20:dl==="-"?90:190,dl.startsWith("+")?130:dl==="-"?90:40,dl.startsWith("+")?70:dl==="-"?90:40);doc.text(dl,W-E-3,by,{align:"right"});doc.setTextColor(0);y+=rh});
      doc.setFontSize(8.5);doc.setTextColor(120);doc.text("Margem = lucro limpo / faturamento limpo (minimo "+Math.round(MARGEM_MIN*100)+"%). Faturamento limpo = bruto sem a taxa da maquininha. Brinde = capa/pelicula dada de graca (nao conta).",E,H-6);doc.setTextColor(0)};
    const sel=S.cmp.vend||"";if(!sel||sel==="__loja")bloco("Loja inteira",M.loja);M.vend.filter(([n])=>!sel?true:n===sel).forEach(([n,L])=>bloco(titCase(n),L));
    const nomeArq=sel&&sel!=="__loja"?"Comparativo "+titCase(sel):sel==="__loja"?"Comparativo loja":"Comparativo vendedores";
    const blocos=[];if(!sel||sel==="__loja")blocos.push(["Loja inteira",M.loja]);M.vend.filter(([n])=>!sel?true:n===sel).forEach(([n,L])=>blocos.push([titCase(n),L]));
    await reciboEntrega(doc,nomeArq+" "+TODAY+".pdf",sel&&sel!=="__loja"?"Comparativo · "+titCase(sel):"Comparativo de vendedores",{imprimir:()=>cmpImprimir(M,blocos,dia)});tique()}catch(e){alert("Não gerou o PDF: "+e.message)}}
/* ============ METAS ============ */
S.mesSel=TODAY.slice(0,7);
VIEWS.metas=()=>{if(!S.vendas)return srcErr(S.vendasErr)+loadingCard();
  // Prioridade: os números principais do mês; logo abaixo, os acessórios; depois a análise. Editar meta: Configuração.
  const m=S.mesSel,ini=m+"-01",fim=m===TODAY.slice(0,7)?TODAY:monthEnd(ini),cur=m===TODAY.slice(0,7);
  const R=rowsBetween(ini,fim),mt=M(R),mm=metaMes(m);const diaAt=+fim.slice(8,10),diasMes=+monthEnd(ini).slice(8,10);
  const proj=cur?mt.fat/diaAt*diasMes:mt.fat,falta=Math.max(0,mm.fat-mt.fat),rest=cur?diasUteisRest():0;
  const l7=M(rowsBetween(addDays(TODAY,-6),TODAY)),p7=M(rowsBetween(addDays(TODAY,-13),addDays(TODAY,-7)));
  const days=[];for(let d=ini;d<=fim;d=addDays(d,1))days.push([d,M(rowsBetween(d,d)).fat]);
  const meses=[];for(let i=-4;i<=0;i++){const s=addMonths(TODAY,i);if(s>=HIST_INI.slice(0,8)+"01")meses.push(s.slice(0,7))}
  const vends=[...new Set(R.filter(r=>r.st==="concluido").map(r=>r.vend))].sort((a,b)=>M(R.filter(r=>r.vend===b)).fat-M(R.filter(r=>r.vend===a)).fat);
  const canais=[...new Set(R.filter(r=>r.st==="concluido").map(r=>r.canal))].map(c=>[c,M(R.filter(r=>r.canal===c))]).sort((a,b)=>b[1].fat-a[1].fat);
  const prevIni=addMonths(ini,-1),prevFim=cur?addDays(prevIni,diaAt-1):monthEnd(prevIni),pm=M(rowsBetween(prevIni,prevFim));
  const nomeMes=mesNome(ini)[0].toUpperCase()+mesNome(ini).slice(1),nomeAnt=mesNome(prevIni);
  // iPhones mais vendidos
  const mod={};R.filter(r=>r.st==="concluido"&&r.iph).forEach(r=>{const k=(r.nome+" "+r.gb).replace(/\s+/g," ").trim().toUpperCase();const x=mod[k]||(mod[k]={n:k,q:0,fat:0,luc:0});x.q+=r.q;x.fat+=r.total;x.luc+=r.lucro});
  const top=Object.values(mod).sort((a,b)=>b.q-a.q||b.fat-a.fat).slice(0,6);
  // melhores dias da semana (média por dia em que a loja abriu)
  const sem=[0,1,2,3,4,5,6].map(w=>{const ds=days.filter(([d])=>dow(d)===w);const tot=ds.reduce((s,[,f])=>s+f,0);return{w,n:ds.length,med:ds.length?tot/ds.length:0}});
  const maxSem=Math.max(1,...sem.map(s=>s.med));
  const ehAcc=r=>r.st==="concluido"&&!r.brinde&&!r.iph&&!/^(IPAD|APPLE ?WATCH|MAC|CELULAR|ASSIST)/i.test(r.tipo||"");
  const acc=rows=>{const L=rows.filter(ehAcc);const fat=L.reduce((s,r)=>s+r.total,0),luc=L.reduce((s,r)=>s+r.lucro,0),q=L.reduce((s,r)=>s+r.q,0);return{L,fat,luc,q,marg:fat?luc/fat:NaN}};
  const am=acc(R),ap=acc(rowsBetween(prevIni,prevFim));
  const accMes=meses.map(x=>{const i0=x+"-01",f0=x===TODAY.slice(0,7)?TODAY:monthEnd(i0);return[x,acc(rowsBetween(i0,f0))]});const accMax=Math.max(1,...accMes.map(([,a])=>a.fat));
  const tipos={};am.L.forEach(r=>{const k=titCase(r.tipo||"Outros");const t=tipos[k]||(tipos[k]={k,q:0,fat:0,luc:0});t.q+=r.q;t.fat+=r.total;t.luc+=r.lucro});
  const accTipos=Object.values(tipos).sort((a,b)=>b.fat-a.fat);
  const cmp=(n,a,b,fmt,inv)=>`<div class="cmprow"><span>${n}</span><span class="cmpv"><b>${fmt(a)}</b><small>${nomeAnt.slice(0,3)}: ${fmt(b)}</small></span><span class="cmpd">${delta(a,b,inv)||"—"}</span></div>`;
  return`<div class="vh"><div><div class="eyebrow">Metas · análise do mês</div><h2>${nomeMes} de ${ini.slice(0,4)}</h2></div>
   <div class="seg">${meses.map(x=>`<button data-mes="${x}" aria-pressed="${x===m}">${mesNome(x+"-01").slice(0,3)}</button>`).join("")}</div></div>
  ${srcErr(S.vendasErr)}
  ${m>=META_IND_INI?`<div class="op opmeta"><div class="opk">Meta individual · ${brl(metaIndiv(m))}</div>${metaPessoasTela(m).map(k=>metaIndBloco(k,m)).join("")}</div>`:cur?"":`<div class="card"><h3>Resultado de ${mesNome(ini)}</h3>${mm.fat?`<div class="big ${mt.fat>=mm.fat?"c-good":"c-bad"}">${mt.fat>=mm.fat?"Meta batida 🎉":"Meta não batida"}</div>
    <div class="bar" style="margin-top:8px"><span style="width:${Math.min(100,mt.fat/mm.fat*100)}%"></span></div><div class="row sp small muted"><span>${pct(mt.fat/mm.fat,0)} da meta</span><span>${kbrl(mt.fat)} de ${kbrl(mm.fat)}${mm.iph?" · "+mt.iph+" de "+mm.iph+" iPhones":""}</span></div>`
    :`<div class="small muted">Não tinha meta cadastrada. Vendeu ${kbrl(mt.fat)} e ${mt.iph} iPhones.</div>`}</div>`}
  <div class="grid g4">
   ${kpi(m>=META_IND_INI?"Faturado da loja (sem meta)":"Faturado (líquido de taxa)",kbrl(mt.fat),`${mt.vendas} vendas · ticket ${kbrl(mt.ticket)} ${delta(mt.fat,pm.fat)}`,mm.fat?(proj>=mm.fat?"good":"warn"):"")}
   ${kpi("Projeção do mês",kbrl(proj),cur?`no ritmo atual · ${mm.fat?(proj>=mm.fat?"bate a meta":"faltariam "+kbrl(mm.fat-proj)):""}`:"mês fechado",mm.fat?(proj>=mm.fat?"good":"bad"):"")}
   ${m>=META_IND_INI?"":kpi("Precisa por dia",cur&&mm.fat?kbrl(falta/Math.max(1,rest)):"—",cur?`${rest} dias até o fim do mês`:"")}
   ${kpi("Lucro",kbrl(mt.lucro),"margem "+pct(mt.marg)+" "+delta(mt.marg,pm.marg))}
   ${kpi("iPhones vendidos",mt.iph+(mm.iph?" / "+mm.iph:""),`${mt.vendasIph} vendas com iPhone · ${mt.soAcc} só acessório`)}
   ${kpi("Brindes",kbrl(mt.brC),`${mt.brQ} itens de presente (capa e película)`)}
   ${kpi("Taxa de cartão",kbrl(mt.taxa),`${pct(mt.pago?mt.taxa/mt.pago:0)} do valor pago pelo cliente`)}
   ${cur?kpi("Últimos 7 dias",kbrl(l7.fat),`${l7.vendas} vendas · semana anterior ${kbrl(p7.fat)} ${delta(l7.fat,p7.fat)}`):kpi("Canceladas",mt.canV,mt.canV?kbrl(mt.canFat)+" em vendas desfeitas":"nenhuma",mt.canV?"warn":"")}
  </div>
  ${fdCard(ini,fim,mesNome(ini)+(cur?", até hoje":""))}
  <div class="card"><div class="row sp"><h3>Acessórios <small>${mesNome(ini)}${cur?", até hoje":""}</small></h3><span class="small">${delta(am.fat,ap.fat)||""}</span></div>
   <div class="grid g3 kpi3">${kpi("Faturado",kbrl(am.fat),`${pct(mt.fat?am.fat/mt.fat:0,0)} do faturamento da loja`)}${kpi("Lucro",kbrl(am.luc),"margem "+pct(am.marg,0))}${kpi("Unidades",num(am.q),`${nomeAnt.slice(0,3)}: ${num(ap.q)} un. · ${kbrl(ap.fat)}`)}</div>
   <h3 style="margin-top:12px">Mês a mês</h3>
   ${accMes.map(([x,a])=>`<div class="row" style="gap:10px;margin:6px 0"><span style="width:38px" class="small">${mesNome(x+"-01").slice(0,3)}</span><div class="bar" style="flex:1;margin:0"><span style="width:${a.fat/accMax*100}%"></span></div><span class="mono small" style="width:78px;text-align:right">${kbrl(a.fat)}</span></div>`).join("")}
   <div class="small muted">${cur?"O mês atual vai até hoje. ":""}Brindes (capa e película de presente) não entram: aqui é só o que foi vendido.</div>
   ${accTipos.length?`<h3 style="margin-top:12px">Por tipo</h3>${accTipos.map(t=>`<div class="cmprow"><span>${esc(t.k)}</span><span class="cmpv"><b>${kbrl(t.fat)}</b><small>${num(t.q)} un. · lucro ${kbrl(t.luc)}</small></span><span class="cmpd small muted">${pct(am.fat?t.fat/am.fat:0,0)}</span></div>`).join("")}`:""}</div>
  <div class="card"><h3>Comparado a ${nomeAnt} <small>${cur?"até o mesmo dia ("+diaAt+")":"mês inteiro"}</small></h3><div>
   ${cmp("Faturado",mt.fat,pm.fat,kbrl)}${cmp("Vendas",mt.vendas,pm.vendas,num)}${cmp("iPhones",mt.iph,pm.iph,num)}${cmp("Ticket médio",mt.ticket,pm.ticket,kbrl)}${cmp("Lucro",mt.lucro,pm.lucro,kbrl)}${cmp("Margem",mt.marg,pm.marg,x=>margemTxt(x))}${cmp("Desconto dado",mt.desc,pm.desc,kbrl,true)}</div></div>
  <div class="card"><h3>Faturamento por dia</h3>${barChart(days,mm.fat?mm.fat/(+monthEnd(ini).slice(8,10)):0)}</div>
  <div class="grid g2">
   <div class="card"><h3>iPhones mais vendidos <small>${mesNome(ini)}${cur?", até hoje":""} · ${mt.iph} un.</small></h3>${top.length?top.map((t,i)=>`<div class="item"><div class="row sp"><b>${i+1}. ${esc(titCase(t.n))}</b><span class="mono">${t.q} un.</span></div><span class="small muted">${kbrl(t.fat)} · lucro ${kbrl(t.luc)}</span></div>`).join(""):'<div class="small muted">Nenhum iPhone vendido neste mês.</div>'}</div>
   <div class="card"><h3>Melhores dias da semana <small>média por dia</small></h3>${[1,2,3,4,5,6,0].map(w=>sem[w]).map(s=>`<div class="row" style="gap:10px;margin:6px 0"><span style="width:62px" class="small">${DIAS[s.w].slice(0,3)}</span><div class="bar" style="flex:1;margin:0"><span style="width:${s.med/maxSem*100}%"></span></div><span class="mono small" style="width:70px;text-align:right">${s.n?kbrl(s.med):"—"}</span></div>`).join("")}</div>
  </div>
  <div class="card"><h3>Por vendedor <small>${mesNome(ini)}, até ${fdate(fim)}</small></h3><div class="tw"><table><thead><tr><th>Vendedor</th><th class="n">Faturado</th><th class="n">Vendas</th><th class="n">iPhones</th><th class="n">Ticket</th><th class="n">Lucro</th><th class="n">Margem</th><th class="n">À parte</th><th class="n">Desconto real</th><th class="n">Brindes</th></tr></thead><tbody>
   ${vends.map(v=>{const x=M(R.filter(r=>r.vend===v));return`<tr><td><b>${esc(vnome(v))}</b>${VEND[v]&&VEND[v].ger?' <span class="chip c-mut">gerente</span>':""}</td><td class="n">${brl(x.fat)}</td><td class="n">${x.vendas}</td><td class="n">${x.iph}</td><td class="n">${brl(x.ticket)}</td><td class="n">${brl(x.lucro)}</td><td class="n">${pct(x.marg)}</td><td class="n">${brl(x.accFat)}</td><td class="n">${brl(x.desc)} <span class="muted">${pct(x.descPct)}</span></td><td class="n">${brl(x.brC)}</td></tr>`}).join("")}
   <tr class="tot"><td>Total</td><td class="n">${brl(mt.fat)}</td><td class="n">${mt.vendas}</td><td class="n">${mt.iph}</td><td class="n">${brl(mt.ticket)}</td><td class="n">${brl(mt.lucro)}</td><td class="n">${pct(mt.marg)}</td><td class="n">${brl(mt.accFat)}</td><td class="n">${brl(mt.desc)}</td><td class="n">${brl(mt.brC)}</td></tr></tbody></table></div>
   <div class="small muted">Faturado = o que a loja recebeu, já sem a taxa do cartão. Brindes (capa e película de presente) saem do desconto e aparecem separados.</div></div>
  <div class="card"><h3>De onde vieram as vendas</h3><div class="tw"><table><thead><tr><th>Origem</th><th class="n">Vendas</th><th class="n">iPhones</th><th class="n">Faturado</th><th class="n">Lucro</th><th class="n">% do mês</th></tr></thead><tbody>
   ${canais.map(([c,x])=>`<tr><td>${esc(c)}</td><td class="n">${x.vendas}</td><td class="n">${x.iph}</td><td class="n">${brl(x.fat)}</td><td class="n">${brl(x.lucro)}</td><td class="n">${pct(mt.fat?x.fat/mt.fat:0,0)}</td></tr>`).join("")}</tbody></table></div></div>`};
const titCase=s=>String(s||"").toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase()).replace(/(\d+)gb/i,"$1GB").replace(/\bIphone\b/g,"iPhone");

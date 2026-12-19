/* ============ COMISSÕES ============ */
// Comissão: 1% em iPhone e outros aparelhos, 10% em acessórios, sobre o valor já sem a taxa da maquininha (taxa da planilha RETORNO).
// DEZ/2026 (Paulo, 07/12): volta 1% iPhone + 10% acessório (sem Comissão Justa) + 5% manutenção + bônus Pix (10% da diferença valor 2 − valor 1). Manutenção e Pix vêm do servidor (api/_financas.js comExtras).
const COM_VOLTA="2026-12";
const COM_APARELHO=0.01,COM_ACESSORIO=0.10,COM_INICIO="2026-10-01"; // antes de outubro/2026 a taxa era 1% em tudo
const comEhAparelho=t=>/IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR/i.test(t||"");
// Divide o valor da venda entre os itens (brinde vale zero). Meses só da planilha não têm os itens: ficam em 1%.
function comVenda(v){if((v.dia||"")<COM_INICIO)return{apar:v.liq*COM_APARELHO,acc:0,com:v.liq*COM_APARELHO,semItens:false};
  const it=(v.prods||[]).filter(p=>!p.brinde&&p.total>0),base=it.reduce((s,p)=>s+p.total,0);
  if(!base)return{apar:v.liq*COM_APARELHO,acc:0,com:v.liq*COM_APARELHO,semItens:!(v.prods||[]).length};
  const parte=it.filter(p=>comEhAparelho(p.tipo)).reduce((s,p)=>s+p.total,0)/base;
  const apar=v.liq*parte*COM_APARELHO,acc=v.liq*(1-parte)*((v.dia||"")>=META_IND_INI+"-01"&&(v.dia||"")<COM_VOLTA+"-01"?COM_APARELHO:COM_ACESSORIO);return{apar,acc,com:apar+acc,semItens:false}} // de nov/2026 em diante não há mais 10% em acessório
const comSoma=L=>L.reduce((a,v)=>{const c=comVenda(v);a.apar+=c.apar;a.acc+=c.acc;a.com+=c.com;if(c.semItens)a.sem++;return a},{apar:0,acc:0,com:0,sem:0});
// Variável = base da faixa × multiplicador do atingimento (vendas de aparelhos ÷ meta individual), interpolado entre os pontos da tabela.
const COM_FAIXAS=[{n:"Consultor",base:1500},{n:"Especialista",base:2000},{n:"Elite",base:2700}],COM_PONTOS=[[.4,.2],[.5,.3],[.6,.4],[.7,.5],[.8,.65],[.9,.85],[1,1]],COM_FIXO=2200;
function comMult(a){if(a<.4)return 0;if(a>=1)return 1;for(let i=1;i<COM_PONTOS.length;i++){const[a1,m1]=COM_PONTOS[i-1],[a2,m2]=COM_PONTOS[i];if(a<=a2)return m1+(a-a1)/(a2-a1)*(m2-m1)}return 1}
// valor vendido de aparelhos e de acessórios (desfaz a comissão com a MESMA taxa que comVenda usou: de nov/2026 em diante acessório também é 1%)
function comPartes(L){return L.reduce((o,v)=>{const c=comVenda(v),tAcc=(v.dia||"")>=META_IND_INI+"-01"&&(v.dia||"")<COM_VOLTA+"-01"?COM_APARELHO:COM_ACESSORIO;o.apar+=c.apar/COM_APARELHO;o.acc+=c.acc/tAcc;return o},{apar:0,acc:0})}
// A faixa do mês vem do fechamento do mês anterior: bateu 100% sobe, não bateu desce (nunca recalcula o que passou)
function comNivel(k,m){let n=0,x=META_IND_INI;while(x<m){const q=comPartes(cxVendas(x).filter(v=>v.vend===vnome(k))),p=q.apar+q.acc;n=p/metaIndiv(x)>=1?Math.min(2,n+1):Math.max(0,n-1);x=addMonths(x+"-01",1).slice(0,7)}return n}
// 16/12/2026 (Paulo: "as OS também entram na meta total"): manutenção (OS) de cada vendedor soma no "vendido" da meta individual.
// Vem do servidor (op mp osmeta), a mesma conta do Retorno da Manutenção: valor limpo, sem contar em dobro.
function osMetaCarrega(){if(S.osMeta||S.osMetaInd)return;S.osMetaInd=1;fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"osmeta"})}).then(r=>r.ok?r.json():{meses:{}}).catch(()=>({meses:{}})).then(j=>{S.osMeta=(j&&j.meses)||{};S.osMetaInd=0;if(S.tab==="mp"&&typeof mpVai==="function")mpVai(false);else if(typeof render==="function")render()})}
function osVendMes(k,m){if(!S.osMeta){osMetaCarrega();return{liq:0,n:0}}const o=S.osMeta[m]||{},p=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toUpperCase().split(/\s+/)[0],eu=p(vnome(k));for(const[n,v]of Object.entries(o))if(p(n)===eu)return v;return{liq:0,n:0}}
function comJusta(k,m,Lx){const L=Lx||cxVendas(m).filter(v=>v.vend===vnome(k)),p=comPartes(L),os=osVendMes(k,m),meta=metaIndiv(m)*(k===META_GERENTE?META_GER_FATOR:1),metaAcc=Math.min(meta,metaAcess(m)),metaApar=meta-metaAcc,vendido=p.apar+p.acc+(+os.liq||0),ating=vendido/meta,nivel=comNivel(k,m),mult=comMult(ating),variavel=Math.round(COM_FAIXAS[nivel].base*mult*100)/100,prox=ating>=1?Math.min(2,nivel+1):Math.max(0,nivel-1);
  // conferência: aparelhos + acessórios tem que dar o total recebido das vendas (se não der, a tela avisa em vez de mostrar número errado)
  const somaLiq=L.reduce((s,v)=>s+(+v.liq||0),0),confere=Math.abs(p.apar+p.acc-somaLiq)<=Math.max(1,somaLiq*0.001);
  return{L,somaLiq,confere,os,apar:p.apar,acc:p.acc,vendido,meta,metaAcc,metaApar,ating,nivel,mult,variavel,total:variavel,atual:comSoma(L).com,prox,iph:L.filter(v=>v.iph).length}}
const comMerito=(n,m)=>m>=META_IND_INI&&m<COM_VOLTA&&META_PESSOAS.some(k=>vnome(k)===n);
const comKey=n=>META_PESSOAS.find(k=>vnome(k)===n);
// manutenção (5%) e bônus Pix por vendedor, calculados no servidor com o caixa e o cadastro (valor 1 e valor 2)
S.comEx=S.comEx||{};
function comEx(m,n){if(m<COM_VOLTA)return null;const E=S.comEx[m],z={os:{n:0,liq:0,com:0,itens:[]},pix:{n:0,dif:0,com:0,itens:[]}};
 if(!E){S.comEx[m]={carr:1,L:[]};fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"comissao",mes:m})}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);S.comEx[m]={L:j.linhas||[]}}).catch(e=>{S.comEx[m]={erro:e.message,L:[]}}).finally(()=>{if(S.tab==="comissoes")render()});return z}
 const N=s=>String(s||"").trim().toUpperCase(),L=E.L||[],x=L.find(l=>N(l.vendedor)===N(n))||L.find(l=>N(l.vendedor).split(" ")[0]===N(n).split(" ")[0]);return x?{os:x.os||z.os,pix:x.pix||z.pix}:z}
const comExTot=e=>e?(e.os.com||0)+(e.pix.com||0):0;
const comDe=(n,m,L)=>comExTot(comEx(m,n))+comMerito(n,m)?comJusta(comKey(n),m).total:comSoma(L).com;
/* PERDA (ideia da aula "Simulador Mobile"): quanto de comissão o vendedor deixou de ganhar por causa dos descontos.
   Mesma regra oficial (1%/10% ou Comissão Justa): calcula de novo como se cada venda tivesse saído sem desconto e compara.
   O desconto é bruto (antes da taxa); o líquido cresce na mesma proporção (liq × (bruto+desc)/bruto). Brinde não entra. */
function vendaCheia(v){const d=+v.desc||0;if(d<=0||!(v.bruto>0)||!v.prods)return v;const f=(v.bruto+d)/v.bruto;
  return{...v,liq:v.liq*f,prods:v.prods.map(p=>p.brinde?p:{...p,total:p.total+(+p.desc||0)})}}
function comPerda(n,m,L){if(!L.some(v=>v.desc>0))return 0;const cheia=L.map(vendaCheia);
  const r=comMerito(n,m)?comJusta(comKey(n),m,cheia).total-comJusta(comKey(n),m,L).total:comSoma(cheia).com-comSoma(L).com;return Math.max(0,r)}
// Taxa de anexo: das vendas com iPhone, em quantas saiu acessório PAGO junto. E quantos brindes (capa/película de graça) foram dados.
function comAnexo(L){const iph=L.filter(v=>v.iph&&v.prods),com=iph.filter(v=>v.prods.some(p=>!p.brinde&&p.total>0&&!comEhAparelho(p.tipo)));
  return{iph:iph.length,com:com.length,taxa:iph.length?com.length/iph.length:0,brindes:L.reduce((s,v)=>s+(v.prods||[]).filter(p=>p.brinde).reduce((a,p)=>a+(p.q||1),0),0),desc:L.reduce((s,v)=>s+(+v.desc||0),0)}}
VIEWS.comissoes=()=>{if(!S.vendas&&!S.cxHist)return srcErr(S.vendasErr)+loadingCard();
  const meses=cxMeses();if(!meses.length)return srcErr(S.vendasErr)+loadingCard();
  // comissão é calculada mês a mês: aqui o "Ano" das outras telas vira o mês atual
  const ano=null,m=meses.includes(S.cxMes)?S.cxMes:meses[meses.length-1],cur=m===TODAY.slice(0,7),nome=mesNome(m+"-01");
  const vs=ano?meses.filter(x=>x.startsWith(ano)).flatMap(x=>cxVendas(x)):cxVendas(m),tot=vs.reduce((s,v)=>s+v.liq,0),sem=vs.filter(v=>v.fonte==="sem").length;
  const P=[...new Set(vs.map(v=>v.vend))].map(n=>{const L=vs.filter(v=>v.vend===n).sort((a,b)=>a.dia<b.dia?1:-1);const liq=L.reduce((s,v)=>s+v.liq,0),c=comSoma(L),j=comMerito(n,m)?comJusta(comKey(n),m):null;const ex=comEx(m,n);return{n,L,liq,j,ex,com:(j?j.total:c.com)+comExTot(ex),apar:c.apar,acc:c.acc,iph:L.filter(v=>v.iph).length,perda:comPerda(n,m,L),ax:comAnexo(L)}}).sort((a,b)=>b.com-a.com);
  const ant=addMonths(m+"-01",-1).slice(0,7),pAnt={};if(meses.includes(ant)){const LA=cxVendas(ant);[...new Set(LA.map(v=>v.vend))].forEach(n=>{pAnt[n]=comDe(n,ant,LA.filter(v=>v.vend===n))})}
  const merito=m>=META_IND_INI,totC=comSoma(vs),totGeral=merito?P.reduce((s,p)=>s+p.com,0):totC.com,totPerda=P.reduce((s,p)=>s+p.perda,0),totAx=comAnexo(vs);
  return`<div class="vh"><div><div class="eyebrow">Comissões · ${m>=COM_VOLTA?"1% iPhone · 10% acessório · 5% manutenção · bônus Pix":merito?"simulação Comissão Justa":m+"-01"<COM_INICIO?"1% das vendas (taxa da época)":m>=META_IND_INI?"1% das vendas":"1% em iPhone · 10% em acessório (regra até outubro)"}</div></div>
   ${mesesSeg(meses,m,"vdmes",true)}</div>
  ${srcErr(S.vendasErr)}
  ${P.map(p=>{const a=pAnt[p.n];return`<details class="card cmv"><summary><span class="crmavatar sm">${esc(String(p.n).charAt(0).toUpperCase())}</span><span class="cmvq"><b>${esc(p.n)}</b><small>${p.j?`${COM_FAIXAS[p.j.nivel].n} · ${pct(p.j.ating,1)} da meta · vendeu ${kbrl(p.j.vendido)}`:`${p.L.length} vendas · ${p.iph} com iPhone · vendeu ${kbrl(p.liq)}${merito?" · regra anterior":""}`}</small></span>
     <span class="cmvv"><b class="mono">${brl(p.com)}</b><small>${a!==undefined?nomeMesCurto(ant)+": "+kbrl(a):""}</small>${p.perda>=1?`<small class="c-bad">perda −${kbrl(p.perda)}</small>`:""}</span></summary>
     <div class="cmvlista">${p.ex?`<div class="cmjusta"><div><span>iPhones e aparelhos (1%)</span><b>${brl(p.apar)}</b></div><div><span>Acessórios (10%)</span><b>${brl(p.acc)}</b></div><div><span>🔧 Manutenção (5% de ${brl(p.ex.os.liq||0)} em ${p.ex.os.n||0} OS)</span><b>${brl(p.ex.os.com||0)}</b></div><div><span>💸 Bônus Pix (10% de ${brl(p.ex.pix.dif||0)} acima do valor 1)</span><b>${brl(p.ex.pix.com||0)}</b></div>${(p.ex.pix.itens||[]).map(i=>`<div class="small"><span>· ${esc(String(i.produto||"").slice(0,40))} — pago ${brl(i.pago)} no Pix (valor 1 ${brl(i.valor1)} · valor 2 ${brl(i.valor2)})</span><b>+${brl(i.bonus)}</b></div>`).join("")}${(p.ex.os.itens||[]).map(i=>`<div class="small"><span>· OS #${esc(i.os||"")} ${esc(String(i.cliente||"").slice(0,24))} — ${brl(i.liquido)} limpo</span><b>+${brl(i.comissao)}</b></div>`).join("")}</div>`:""}${p.perda>=1||p.ax.iph||p.ax.brindes?`<div class="cmjusta">${p.perda>=1?`<div><span>⚠️ Perda (comissão que deixou de ganhar)</span><b class="c-bad">−${brl(p.perda)}</b></div><div><span>Descontos dados no mês</span><b>${brl(p.ax.desc)}</b></div>`:""}${p.ax.iph?`<div><span>Acessório junto com iPhone</span><b>${p.ax.com} de ${p.ax.iph} (${pct(p.ax.taxa)})</b></div>`:""}${p.ax.brindes?`<div><span>Brindes dados de graça</span><b>${p.ax.brindes}</b></div>`:""}</div>`:""}${p.j?`<div class="cmjusta"><div><span>Faixa do mês</span><b>${COM_FAIXAS[p.j.nivel].n} · base ${brl(COM_FAIXAS[p.j.nivel].base)}</b></div><div><span>Atingimento</span><b>${(p.j.ating*100).toLocaleString("pt-BR",{maximumFractionDigits:2})}% de ${brl(p.j.meta)}</b></div><div><span>Multiplicador</span><b>${p.j.mult.toLocaleString("pt-BR",{maximumFractionDigits:3})}×</b></div><div><span>iPhones e aparelhos</span><b>${brl(p.j.apar)}</b></div><div><span>Acessórios</span><b>${brl(p.j.acc)}</b></div><div><span>Total de comissão</span><b class="c-good">${brl(p.j.total)}</b></div><div><span>Com o fixo de ${brl(COM_FIXO)}</span><b>${brl(p.j.total+COM_FIXO)}</b></div><div><span>Modelo anterior (1% + 10%)</span><b>${brl(p.j.atual)}</b></div></div><div class="small muted" style="padding:6px 0">${p.j.ating<.4?"Abaixo de 40% da meta, a simulação não paga variável. ":""}Fechando assim, ${addMonths(m+"-01",1).slice(0,7)>m?"no mês seguinte fica "+COM_FAIXAS[p.j.prox].n:""}.</div>`:m+"-01"<COM_INICIO?"":`<div class="small muted" style="padding:6px 0">iPhones e aparelhos ${brl(p.apar)} · acessórios ${brl(p.acc)}</div>`}${p.L.map(v=>`<div class="vdl"><span>${esc(v.cli||"Cliente")}<small>${fdate(v.dia)} · ${esc((v.itens&&v.itens.length?v.itens.join(", "):(v.prods||[]).filter(x=>!x.brinde).map(x=>x.n).join(", "))||"venda "+v.vid)}${v.fonte==="sem"?" · provisória":""}</small></span><b class="mono">${p.j?brl(v.liq):brl(comVenda(v).com)}<small>${p.j?(comVenda(v).acc>0?(comVenda(v).apar>0?"aparelho e acessório":"acessório"):"aparelho"):"de "+kbrl(v.liq)}</small></b></div>`).join("")}</div></details>`}).join("")||'<div class="card small muted">Nenhuma venda neste mês.</div>'}
  ${merito?`<details class="help"><summary>Como funciona a Comissão Justa</summary><p><b>Variável</b> = base da faixa × multiplicador. Consultor R$ 1.500, Especialista R$ 2.000, Elite R$ 2.700.<br><b>Atingimento</b> = tudo o que vendeu (aparelhos e acessórios) ÷ meta individual, já sem a taxa do cartão. Acessório conta na meta e não paga 10% à parte.<br><b>Multiplicador:</b> 40% = 0,2 · 50% = 0,3 · 60% = 0,4 · 70% = 0,5 · 80% = 0,65 · 90% = 0,85 · 100% = 1. Entre os pontos, cresce proporcionalmente.<br><b>Faixa:</b> o fechamento define o mês seguinte. Bateu 100%, sobe. Não bateu, desce um nível (Consultor continua Consultor).<br><br><b>Ainda em decisão no PDF, por isso a simulação assume:</b> abaixo de 40% paga zero; acima de 100% fica em 1×; quem não é Luiz, Lívia ou Gabriel segue a regra anterior. Prêmio Elite não entra na conta.</p></details>`:""}<details class="help"><summary>Como é feita a conta</summary><p><b>Comissão</b> (desde novembro/2026) = Comissão Justa para quem tem meta; acessório conta na meta e <b>não paga mais 10%</b>. Quem não tem meta: 1% de tudo. Até outubro era 1% em iPhone, iPad, Apple Watch e MacBook, e 10% em acessórios, sobre o valor já sem a taxa da maquininha (tabela nova da maquininha desde novembro/2026; até outubro, a da planilha RETORNO).<br>Numa venda com iPhone e acessório, o valor é dividido pela parte de cada item. Brinde não gera comissão.<br><b>Perda</b> = quanto de comissão o vendedor deixaria de ganhar por causa dos descontos: a mesma conta é refeita como se cada venda tivesse saído sem desconto. Brinde não entra.<br><b>Acessório junto</b> = das vendas com iPhone, em quantas saiu capa, película ou outro acessório pago.<br>Essa regra vale a partir de outubro de 2026. Até setembro, a comissão é 1% de toda a venda.<br>O iPhone que entra na troca conta como parte da venda.<br>Vendas tiradas da conta do caixa (botão "ignorar" na tela Caixa) também ficam fora da comissão.<br>Meses antigos vêm da planilha "operação miami".</p></details>`};
const nomeMesCurto=m=>mesNome(m+"-01").slice(0,3);

/* ============ NOTIFICAÇÕES (aviso de venda) ============ */
// O servidor confere as vendas de hoje a cada minuto (automação do n8n) e manda um aviso para cada aparelho inscrito.
// Com o app fechado o iPhone toca o som padrão; com o app aberto toca o toque escolhido aqui.
// Toques próprios: coloque o arquivo em public/sons/ e acrescente em SONS (id, nome, arquivo).
const SONS=[
 {id:"registradora",n:"Registradora",arquivo:"/sons/registradora.mp3"},
 {id:"caixa",n:"Caixa registradora",notas:[[1568,0,.08],[2093,.09,.08],[2637,.2,.35]]},
 {id:"moeda",n:"Moeda",notas:[[988,0,.09],[1319,.09,.45]]},
 {id:"sino",n:"Sino",notas:[[1047,0,.9],[1568,0,.9],[2093,.02,.7]]},
 {id:"vitoria",n:"Vitória",notas:[[784,0,.12],[988,.12,.12],[1175,.24,.12],[1568,.36,.5]]}
];
S.nt={hist:null,ultima:null,aparelhos:0,pronto:false,sub:null,erro:null,ocupado:false,semBanco:false};
// tons de cada tipo: o que estiver guardado por cima dos padrões (assim um tipo novo, como mensagem, já vem com som)
function ntPrefs(){const p=ntPrefs0();p.tons=Object.assign({venda:"registradora",iphone:"registradora",pix:"registradora",msg:"sino"},p.tons||{});return p}
function ntPrefs0(){try{return Object.assign({modo:"todas",minimo:0,tom:"registradora",tons:{venda:"registradora",iphone:"registradora",pix:"registradora",msg:"sino"},msgs:true,som:true},JSON.parse(localStorage.getItem("gsNotif")||"{}"))}catch(_){return{modo:"todas",minimo:0,tom:"registradora",tons:{venda:"registradora",iphone:"registradora",pix:"registradora",msg:"sino"},msgs:true,som:true}}}
function ntSalvaLocal(p){try{localStorage.setItem("gsNotif",JSON.stringify(p))}catch(_){}}
let audioCtx=null;
// O iPhone só deixa tocar som depois de um toque na tela: o primeiro toque destrava o áudio
addEventListener("pointerdown",()=>{try{if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume()}catch(_){}},{passive:true});
function tocar(id){const s=SONS.find(x=>x.id===id)||SONS[0];
  if(s.arquivo){const a=new Audio(s.arquivo);a.play().catch(()=>{});return}
  try{if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();const t0=audioCtx.currentTime+.02;
    s.notas.forEach(([f,ini,dur])=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sine";o.frequency.value=f;
      g.gain.setValueAtTime(0,t0+ini);g.gain.linearRampToValueAtTime(.22,t0+ini+.01);g.gain.exponentialRampToValueAtTime(.001,t0+ini+dur);
      o.connect(g).connect(audioCtx.destination);o.start(t0+ini);o.stop(t0+ini+dur+.05)})}catch(_){}}
const ntApi=async(op,body)=>{const r=await fetch("/api/push"+(body?"":"?op="+op),body?{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({op},body))}:{credentials:"same-origin"});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error((j.error&&j.error.message)||"HTTP "+r.status),{code:j.error&&j.error.code});return j};
const ntSuporta=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
const ntInstalado=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const b64uKey=s=>{const p="=".repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(r,c=>c.charCodeAt(0))};
async function ntCarregar(){
  try{const j=await ntApi("hist");Object.assign(S.nt,{hist:j.hist,ultima:j.ultima,aparelhos:j.aparelhos,pronto:j.pronto,erro:null,semBanco:false})}
  catch(e){S.nt.erro=e.message;S.nt.semBanco=e.code==="not_configured"}
  if(ntSuporta()){try{const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,n)=>setTimeout(()=>n(new Error("sw")),3000))]);S.nt.sub=await reg.pushManager.getSubscription()}catch(_){}}
  render()}
async function ntAtivar(){if(!ntSuporta())return toast("Este aparelho não aceita notificações por aqui.");
  try{const perm=await Notification.requestPermission();if(perm!=="granted"){render();return toast("Notificação bloqueada. Libere em Ajustes → Notificações → Gerência.")}
    const {key}=await ntApi("key");if(!key)return toast("O servidor ainda não tem as chaves de notificação.");
    const reg=await navigator.serviceWorker.ready;const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uKey(key)});
    const p=ntPrefs();await ntApi("subscribe",{sub:sub.toJSON(),prefs:{modo:p.modo,minimo:+p.minimo||0,msgs:p.msgs!==false},nome:navigator.platform||""});
    S.nt.sub=sub;toast("Avisos de venda ativados");ntCarregar()}
  catch(e){toast("Não consegui ativar: "+e.message)}}
async function ntDesativar(){try{const sub=S.nt.sub;if(sub){await ntApi("unsubscribe",{endpoint:sub.endpoint}).catch(()=>{});await sub.unsubscribe()}S.nt.sub=null;toast("Avisos desativados neste aparelho");ntCarregar()}catch(e){toast("Não consegui desativar: "+e.message)}}
async function ntTeste(){if(!S.nt.sub)return toast("Ative os avisos primeiro.");try{await ntApi("test",{endpoint:S.nt.sub.endpoint});toast("Teste enviado: deve chegar em segundos")}catch(e){toast(e.message)}}
async function ntPrefsSalvar(p){ntSalvaLocal(p);render();if(S.nt.sub){try{await ntApi("prefs",{endpoint:S.nt.sub.endpoint,prefs:{modo:p.modo,minimo:+p.minimo||0,msgs:p.msgs!==false}});toast("Preferências salvas")}catch(e){toast("Não salvou: "+e.message)}}}
// Aviso chegou com o app aberto: toca o toque escolhido e atualiza as vendas
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",ev=>{const m=ev.data||{};if(m.tipo!=="aviso")return;const p=ntPrefs();
  const qual=m.aviso&&m.aviso.tipo==="msg"?"msg":m.aviso&&m.aviso.pix?"pix":m.aviso&&m.aviso.iph?"iphone":"venda";if(p.som)tocar((p.tons||{})[qual]||p.tom);toast((m.aviso&&m.aviso.title)||"Nova venda");if(m.aviso&&m.aviso.tipo==="venda"){loadVendas(false,true);loadFluxo(true)}if(m.aviso&&m.aviso.tipo==="msg")crmAoVivo(true,m.aviso.lead);ntCarregar()});
// Com o app aberto, ele mesmo pede ao servidor para conferir as vendas (assim avisa mesmo se a automação do n8n parar)
siVivo(()=>{if(document.visibilityState==="visible"&&!S.nt.semBanco)ntApi("check",{}).catch(e=>{if(e.code==="not_configured")S.nt.semBanco=true})},90000);
const ago=ms=>{const m=Math.round((Date.now()-ms)/60000);return m<1?"agora":m<60?"há "+m+" min":m<1440?"há "+Math.round(m/60)+" h":"há "+Math.round(m/1440)+" dias"};
VIEWS.notif=()=>{const N=S.nt,p=ntPrefs();if(N.hist===null&&!N.erro){if(!N.carregando){N.carregando=true;ntCarregar().finally(()=>{N.carregando=false})}return loadingCard("Abrindo as notificações…")}
  const ativo=!!N.sub,perm=("Notification" in window)?Notification.permission:"default";
  const u=N.ultima,parada=!u||Date.now()-u.em>5*60000;
  const passo=!ntSuporta()?`<div class="alert warn"><span class="ic">!</span><div><b>Este navegador não recebe avisos</b>No iPhone precisa do iOS 16.4 ou mais novo, com o app aberto pelo ícone da tela de início.</div></div>`
   :!ntInstalado()?`<div class="alert warn"><span class="ic">!</span><div><b>Abra pelo ícone da tela de início</b>No iPhone, os avisos só funcionam com o app instalado: Safari → Compartilhar → Adicionar à Tela de Início, e abra por lá.</div></div>`:"";
  return`<div class="vh"><div><div class="eyebrow">Notificações</div><h2>Aviso a cada venda da loja</h2></div></div>
  ${N.semBanco?`<div class="alert bad"><span class="ic">!</span><div><b>Falta ligar o banco do servidor</b>Os avisos precisam do Upstash Redis no projeto da Vercel (Storage → Upstash → Connect). Depois disso esta tela funciona sozinha.</div></div>`:N.erro?srcErr(N.erro):""}
  <div class="card" style="border-left:4px solid ${ativo?"var(--acc)":"var(--line)"}"><div class="row sp"><h3>Avisos neste iPhone</h3><span class="chip ${ativo?"c-good":"c-mut"}">${ativo?"ligado":"desligado"}</span></div>
   ${passo}
   <div class="small muted">${ativo?"Cada venda finalizada no Mercado Fone chega aqui como notificação, com valor, aparelho e vendedor.":perm==="denied"?"As notificações estão bloqueadas. Libere em Ajustes → Notificações → Gerência e toque em Ativar de novo.":"Toque em Ativar e aceite a permissão do iPhone."}</div>
   <div class="row" style="margin-top:10px">${ativo?`<button class="pri" data-nt="teste">Enviar teste</button><button class="ghost" data-nt="desativar">Desativar</button>`:`<button class="pri" data-nt="ativar" ${!ntSuporta()||N.semBanco?"disabled":""}>Ativar avisos de venda</button>`}</div></div>
  <div class="card"><h3>O que avisar</h3>
   <label class="cfgsw" style="border-top:0"><span><b>Mensagens de clientes</b><small>Cliente mandou mensagem no WhatsApp e está esperando resposta</small></span><input type="checkbox" switch data-ntmsgs ${p.msgs!==false?"checked":""}></label>
   <div class="seg">${[["todas","Toda venda"],["iphone","Só venda com iPhone"]].map(([k,n])=>`<button data-ntmodo="${k}" aria-pressed="${p.modo===k}">${n}</button>`).join("")}</div>
   <div class="row" style="margin-top:10px"><label class="f" style="flex-direction:row;align-items:center;gap:8px">Só a partir de R$ <input id="ntMin" type="number" step="100" value="${+p.minimo||""}" placeholder="0" style="width:110px"></label><button class="sm" data-nt="min">Salvar</button></div></div>
  <div class="card"><h3>Sons das vendas <small>com o app aberto</small></h3>
   ${[["venda","Venda realizada","💳"],["iphone","Venda com iPhone","📱"],["pix","Venda no PIX/dinheiro","🟢"],["msg","Mensagem de cliente","💬"]].map(([k,n,ic])=>{const t=SONS.find(s=>s.id===((p.tons||{})[k]||p.tom))||SONS[0];return`<div class="item somrow"><span class="somic">${ic}</span><div class="somtx"><span class="small muted">Som atual para:</span><b>${n}</b><select data-ntev="${k}">${SONS.map(s=>`<option value="${s.id}" ${s.id===t.id?"selected":""}>🔊 ${esc(s.n)}</option>`).join("")}</select></div><button class="pri somplay" data-ntouvir="${t.id}" aria-label="Ouvir ${esc(t.n)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg></button></div>`}).join("")}
   <label class="row" style="margin-top:10px;gap:10px;cursor:pointer;align-items:center"><input type="checkbox" data-ntsom ${p.som?"checked":""} style="width:20px;height:20px;accent-color:#6d36fb"><span>Tocar o som quando chegar venda com o app aberto</span></label>
   <div class="small muted" style="margin-top:6px">Com o app fechado, o iPhone usa o som de notificação dele (a Apple não deixa app instalado pelo Safari trocar esse som). Quer mais toques? Mande os arquivos de áudio que eu coloco nesta lista.</div></div>
  <div class="card"><div class="row sp"><h3>Automação</h3><span class="chip ${parada?"c-warn":"c-good"}">${u?(parada?"parada":"rodando"):"não começou"}</span></div>
   <div class="small">${u?`Última conferência das vendas: <b>${ago(u.em)}</b>${u.ok?` · ${u.vendas} vendas hoje`:` · erro: ${esc(u.erro||"")}`}`:"O servidor ainda não conferiu nenhuma venda."} · ${N.aparelhos} aparelho(s) recebendo.</div>
   ${parada?`<div class="small muted" style="margin-top:6px">Com o app aberto ele confere sozinho a cada 1,5 min. Para avisar com o app fechado, a automação do n8n precisa estar ligada (chama o servidor a cada minuto).</div>`:""}</div>
  <div class="card"><h3>Últimos avisos</h3>${(N.hist||[]).length?(N.hist||[]).map(h=>`<div class="item"><div class="row sp"><b>${esc(h.title)}</b><span class="small muted mono">${new Date(h.em).toLocaleString("pt-BR",{timeZone:TZ,day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span></div><span class="small">${esc(h.body)}${h.tipo==="teste"?' <span class="chip c-mut">teste</span>':""}</span></div>`).join(""):'<div class="empty">Nenhum aviso ainda. A primeira venda depois de ativar aparece aqui.</div>'}</div>`};

/* ============ AUTOMAÇÃO DO CRM (lista do dia no DataCrazy) ============ */
S.ca=null;S.caErr=null;S.caRodando=false;
async function caCarregar(){try{const r=await fetch("/api/crm?op=hoje",{credentials:"same-origin"});const j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);S.ca=j;S.caErr=null}catch(e){S.caErr=e.message}render()}
async function caRodar(body,msg){if(S.caRodando)return;S.caRodando=true;render();toast(msg||"Buscando clientes no sistema…");
  try{let j;for(let i=0;i<6;i++){const r=await fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(i?{op:"rodar"}:body)});j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);if(!j.pendentes)break}
    toast(j.pendentes?"Parte feita, o resto continua na próxima rodada":"Pronto: clientes no CRM")}catch(e){toast("Não deu: "+e.message)}
  S.caRodando=false;caCarregar()}
const caWa=(tel,msg)=>"https://wa.me/"+tel+"?text="+encodeURIComponent(msg||"");
const CA_NOME={luiz:"Luiz",lia:"Lívia",paulo:"Paulo"};
function caLista(feitos,quem){const L=feitos.filter(f=>f.atend===CA_NOME[quem]&&!f.pulado&&f.tipo!=="blindagem");if(!L.length)return'<div class="small muted">Nada para hoje.</div>';
  return L.map((f,i)=>`<div class="item"><div class="row sp"><b>${esc(f.nome)}</b><span class="chip ${f.tipo==="blindagem"?"c-warn":"c-mut"}">${f.tipo==="blindagem"?"blindagem":f.tipo==="acessorio"?"acessório":"reativar"}${f.novo?" · novo":""}</span></div>
   <span class="small muted">Comprou ${fdate(f.quando)}: ${esc((f.ultima||"").slice(0,80))}</span>${f.oferta?`<span class="small">Oferecer: <b>${esc(f.oferta)}</b></span>`:""}
   <div class="row" style="margin-top:6px"><a class="btn sm pri" href="${caWa(f.tel,f.msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="ghost sm" data-copy="caMsg${quem}${i}">Copiar mensagem</button></div><div id="caMsg${quem}${i}" hidden>${esc(f.msg||"")}</div></div>`).join("")}
function caCard(){const A=S.ca;if(!A&&!S.caErr){caCarregar();return loadingCard("Abrindo a lista do CRM…")}
  if(S.caErr)return srcErr(S.caErr);const F=A.feitos||[],cont=q=>F.filter(f=>f.atend===CA_NOME[q]&&!f.pulado&&f.tipo!=="blindagem").length;
  return`<div class="card"><div class="row sp"><h3>Automação do CRM <small>${A.vazio?"ainda não rodou hoje":"atualizado "+new Date(A.em).toLocaleTimeString("pt-BR",{timeZone:TZ,hour:"2-digit",minute:"2-digit"})}</small></h3>${A.folga?`<span class="chip c-mut">${esc(A.folga)} de folga</span>`:""}</div>
   <div class="small muted">Todo dia de manhã o sistema pega clientes que já compraram, cria ou acha no DataCrazy, escreve nas Notas o que compraram e o que oferecer do estoque, e põe no funil de quem trabalha (Luiz GDS → Prospectar · Lia → Reativar · PAULO → Prospectar).</div>
   <div class="grid g3" style="margin-top:10px">${kpi("Luiz",cont("luiz"),"para prospectar")}${kpi("Lívia",cont("lia"),"para reativar")}${kpi("Paulo",cont("paulo"),"para prospectar")}</div>${A.pendentes||(A.erros&&A.erros.length)?`<div class="small muted" style="margin-top:6px">${A.pendentes||0} pendente(s) · ${(A.erros||[]).length} com erro</div>`:""}
   <h3 style="margin-top:12px">Pedir mais agora</h3><div class="row" style="flex-wrap:wrap">
    <button class="pri sm" data-ca="reativar:luiz" ${S.caRodando?"disabled":""}>+5 para o Luiz</button><button class="pri sm" data-ca="reativar:lia" ${S.caRodando?"disabled":""}>+5 para a Lívia</button><button class="pri sm" data-ca="reativar:paulo" ${S.caRodando?"disabled":""}>+5 para o Paulo</button>
    <button class="sm" data-ca="acessorio:" ${S.caRodando?"disabled":""}>+5 quem só comprou acessório</button>
    ${A.vazio?`<button class="sm" data-ca="rodar" ${S.caRodando?"disabled":""}>Montar a lista de hoje</button>`:""}</div>
   ${S.caRodando?'<div class="small muted" style="margin-top:6px">Procurando no sistema e criando no DataCrazy… pode levar até 1 minuto.</div>':""}</div>
  <div class="grid g3"><div class="card"><h3>Luiz <small>Luiz GDS · Prospectar</small></h3>${caLista(F,"luiz")}</div><div class="card"><h3>Lívia <small>Lia · Reativar</small></h3>${caLista(F,"lia")}</div><div class="card"><h3>Paulo <small>PAULO · Prospectar</small></h3>${caLista(F,"paulo")}</div></div>
  ${A.erros&&A.erros.length?`<details class="help"><summary>${A.erros.length} cliente(s) com erro</summary><p>${A.erros.map(e=>esc(e.nome+": "+e.erro)).join("<br>")}</p></details>`:""}`}
function caResumoHoje(){const A=S.ca;if(!A){if(!S.caErr)caCarregar();return""}const F=(A.feitos||[]).filter(f=>!f.pulado&&f.tipo!=="blindagem");if(!F.length)return"";
  const c=q=>F.filter(f=>f.atend===q).length;
  return`<a class="card" href="#crm" style="display:block;text-decoration:none;color:inherit"><div class="row sp"><h3>CRM de hoje</h3><span class="small muted">ver lista ›</span></div><div class="small">Luiz: <b>${c("Luiz")}</b> · Lívia: <b>${c("Lívia")}</b> · Paulo: <b>${c("Paulo")}</b>. Cada um já está no funil, com as Notas dizendo o que oferecer.</div></a>`}

/* ============ CONFIGURAÇÃO ============ */
VIEWS.config=()=>{const c=toqueCfg(),m1=TODAY.slice(0,7),m2=addMonths(TODAY,1).slice(0,7),vend=mpEhVendApp();
  const meta=m=>{const x=metaMes(m);if(m>=META_IND_INI)return`<div class="item"><div class="row sp"><b>${mesNome(m+"-01")[0].toUpperCase()+mesNome(m+"-01").slice(1)} de ${m.slice(0,4)}</b><button class="pri sm" data-cfgmeta="${m}">Salvar</button></div><div class="grid g2" style="margin-top:6px"><label class="f">Meta total de cada um (R$)<input id="cfgInd${m}" type="number" step="1000" value="${metaIndiv(m)}"></label><label class="f">Parte de acessórios (R$)<input id="cfgAcc${m}" type="number" step="500" value="${metaAcess(m)}"></label></div></div>`;return`<div class="item"><div class="row sp"><b>${mesNome(m+"-01")[0].toUpperCase()+mesNome(m+"-01").slice(1)} de ${m.slice(0,4)}</b><button class="pri sm" data-cfgmeta="${m}">Salvar</button></div>
   <div class="grid g2" style="margin-top:6px"><label class="f">Faturamento (R$)<input id="cfgFat${m}" type="number" step="1000" value="${x.fat||""}" placeholder="ex: 280000"></label><label class="f">iPhones<input id="cfgIph${m}" type="number" value="${x.iph||""}" placeholder="ex: 40"></label></div></div>`};
  const linha=(href,ic,n,s)=>`<a class="cfglink" href="${href}"><span class="cfgic">${ico(ic)}</span><span class="cfgtx"><b>${n}</b><small>${s}</small></span><span class="cfgseta">›</span></a>`;
  const tm=temaLe(),tmodo=tm.modo||"escuro",tcor=TEMA_CORES[tm.cor]?tm.cor:"roxo";
  return`<div class="vh"><div><div class="eyebrow">Configuração</div><h2>Ajustes do app</h2></div></div>
  <div class="card"><h3>🎨 Aparência <small>vale só neste celular</small></h3>
   <div class="small muted">Tema</div>
   <div class="estcats">${[["dourado","🥇 Dourado"],["miami","✨ Miami claro"],["escuro","🌙 Escuro"],["claro","☀️ Claro"],["auto","🌓 Automático"]].map(([k,n])=>`<button type="button" data-temamodo="${k}" aria-pressed="${tmodo===k}">${n}</button>`).join("")}</div>
   ${tmodo==="auto"?'<div class="small muted" style="margin-top:4px">Automático segue o iPhone (claro de dia, escuro à noite, conforme os Ajustes do iPhone).</div>':""}
   <div class="small muted" style="margin-top:12px">Fundo do app</div><div class="fundos" data-noswipe><label class="fundoit fundoadd"><i>＋</i><span>Da galeria</span><input type="file" accept="image/*" data-fundofoto></label>${[["","Original",""],...FUNDOS_MEUS.map(f=>[f.id,f.n,f.img,1]),...Object.entries(FUNDOS).filter(([k])=>!/^meu/.test(k)).map(([k,f])=>[k,f.n,f.img])].map(([k,n,img,meu])=>`<div class="fundoit"><button type="button" data-temafundo="${k}" aria-pressed="${(tm.fundo||"")===k}"><i${img?` style="background-image:url('${img}')"`:' class="fundopad"'}></i><span>${n}</span></button>${meu?`<button type="button" class="fundotira" data-fundotira="${k}" aria-label="Tirar esta foto">✕</button>`:""}</div>`).join("")}</div><div class="small muted" style="margin-top:12px">Cor dos botões e destaques: toque para mudar</div>${tmodo==="dourado"||tmodo==="miami"?`<div class="miamipal">${["#ffffff","#d9d9d6","#a9aaad","#8c8d90","#d6b38c","#302d2d"].map(c=>`<button type="button" data-tempal="${c}" aria-pressed="${(tm.pal||"")===c}" aria-label="Cor ${c}"><i style="background:${c}"></i></button>`).join("")}<label class="palout" aria-label="Escolher outra cor"><i style="background:${/^#/.test(tm.pal||"")&&!["#ffffff","#d9d9d6","#a9aaad","#8c8d90","#d6b38c","#302d2d"].includes(tm.pal)?tm.pal:"conic-gradient(#ff5a5a,#ffc44d,#4fd68a,#4da3ff,#b46cff,#ff5a5a)"}"></i><input type="color" data-tempalout value="${/^#/.test(tm.pal||"")?tm.pal:"#d6b38c"}"></label></div>${tm.pal?`<button type="button" class="ghost sm" data-tempal="" style="margin-top:8px">Voltar à cor original</button>`:""}`:""}
   <div class="small muted" style="margin-top:14px">Transparência dos cartões: <b id="cfgVidroTxt">${tm.vidro===undefined||tm.vidro===""?"padrão":tm.vidro+"%"}</b></div><div class="row" style="gap:10px;flex-wrap:nowrap;align-items:center"><span class="small">Fechado</span><input type="range" min="0" max="100" step="5" value="${tm.vidro===undefined||tm.vidro===""?25:tm.vidro}" data-cfgvidro aria-label="Transparência dos cartões"><span class="small">Vidro</span></div>${tm.vidro===undefined||tm.vidro===""?"":'<button type="button" class="ghost sm" data-cfgvidropad style="margin-top:6px">Voltar ao padrão</button>'}
   <div class="temacores" ${tmodo==="miami"||tmodo==="dourado"?"hidden":""}>${Object.entries(TEMA_CORES).map(([k,c])=>`<button type="button" data-temacor="${k}" aria-pressed="${tcor===k}" style="--tc:${c.c}" aria-label="${c.n}"><i></i><span>${c.n}</span></button>`).join("")}</div></div>
  ${vend?"":`<div class="card"><h3>Metas do mês</h3><div class="small muted">A partir de novembro de 2026, a meta é de cada vendedor: o total soma aparelhos e acessórios.</div>${meta(m1)}${meta(m2)}</div>`}
  <div class="card"><h3>Toque e som</h3>
   <label class="cfgsw"><span><b>Vibração ao tocar</b><small>O "tique" do iPhone na barra de baixo e no Mais (nas telas fica o som, para a rolagem não travar)</small></span><input type="checkbox" switch data-cfgtoque="vib" ${c.vib?"checked":""}></label>
   <label class="cfgsw"><span><b>Som de clique</b><small>Um "tic" curtinho a cada toque (some no modo silencioso)</small></span><input type="checkbox" switch data-cfgtoque="som" ${c.som?"checked":""}></label>
   <div class="cfgvol"><div class="row sp"><b>Volume do clique</b><b class="mono" id="cfgVolTxt">${Math.round(c.vol*100)}%</b></div>
    <div class="cfgvolrow"><button class="sm cfgpasso" data-cfgvolpasso="-1" aria-label="Diminuir volume">−</button><input type="range" min="0" max="10" step="1" value="${Math.round(c.vol*10)}" data-cfgvol aria-label="Volume do clique"><button class="sm cfgpasso" data-cfgvolpasso="1" aria-label="Aumentar volume">+</button></div></div>
   <div class="row" style="margin-top:8px"><button class="sm" data-act="testeClique">Testar o toque</button></div>
</div>
  ${vend?"":`<div class="card cfglista">${linha("#notif","notif","Notificações","Aviso a cada venda, sons das vendas")}${linha("#ajuda","ajuda","Ajuda","Como usar o app, backup e o guia da loja")}${linha("#processo","processo","Processo","Rotina da loja: o que fazer em cada dia")}</div>`}
  <div class="card"><h3>App</h3><div class="small muted">Versão ${CACHE_VER} · gerencia-sucesso.vercel.app</div>
   <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="sm" data-act="atualizarApp">Atualizar o app agora</button>${vend?"":'<button class="sm" data-act="backup">Baixar backup</button>'}</div>
   <button class="cfgsair" data-act="logout">Sair do app</button></div>`};
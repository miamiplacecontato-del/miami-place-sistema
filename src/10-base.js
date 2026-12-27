/* ============ base ============ */
const MP_SITE=/^(sistema|miamiphone|diana)[.-]/.test(location.hostname)||new URLSearchParams(location.search).has("mpsite");
const MP_DIANA=/^diana[.-]/.test(location.hostname);
let dianaInicio=false;
// No app, todo texto que aparece na tela diz "Miami Phone" no lugar do nome do sistema antigo, inclusive mensagens do servidor. O site continua igual.
if(!MP_SITE){const VELHO=/Mercado Fone/gi,NOVO="Miami Phone",troca=t=>t.replace(VELHO,NOVO),tem=t=>!!t&&t.search(VELHO)>=0;
  const noTexto=n=>{if(tem(n.nodeValue))n.nodeValue=troca(n.nodeValue)};
  const noElem=el=>{if(!tem(el.textContent))return;const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))noTexto(n)};
  new MutationObserver(L=>{for(const m of L){if(m.type==="characterData")noTexto(m.target);else m.addedNodes.forEach(n=>{if(n.nodeType===3)noTexto(n);else if(n.nodeType===1)noElem(n)})}}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  const al=window.alert.bind(window),cf=window.confirm.bind(window),pr=window.prompt.bind(window);window.alert=m=>al(troca(String(m)));window.confirm=m=>cf(troca(String(m)));window.prompt=(m,d)=>pr(troca(String(m)),d)}
if(MP_SITE){document.documentElement.classList.add("mpsite");document.title="Miami Phone";{const f=document.createElement("link");f.rel="stylesheet";f.href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css";document.head.appendChild(f);const g=document.createElement("link");g.rel="stylesheet";g.href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap";document.head.appendChild(g)}const si=window.setInterval.bind(window);window.siVivo=si;window.setInterval=(f,ms,...a)=>ms>=5000?0:si(f,ms,...a)}
// relógio que SEMPRE roda (o site corta os relógios ≥5 s para economizar; o atendimento ao vivo e a atualização do app precisam deles)
// 27/12/2026: o Windows às vezes não diz o tipo do arquivo (.MOV do iPhone vinha vazio e virava "foto") → olha também o final do nome
function arqTipo(f){const t=String(f&&f.type||""),n=String(f&&f.name||"");return/^video\//.test(t)||!/^(image|audio)\//.test(t)&&/\.(mov|mp4|m4v|webm|3gp|avi|mkv|hevc)$/i.test(n)?"video":/^audio\//.test(t)||!/^image\//.test(t)&&/\.(mp3|m4a|ogg|oga|opus|wav|aac)$/i.test(n)?"audio":"foto"}
if(!window.siVivo)window.siVivo=window.setInterval.bind(window);
// 12/12 (Lia): no celular, se o app vai para segundo plano no meio de uma busca, ela pode nunca terminar e a lista de conversas para de atualizar.
// Toda leitura (GET) das conversas desiste em 20 s; assim o relógio solta a trava e tenta de novo.
if(!window.__fetchLimite){window.__fetchLimite=1;const f0=window.fetch.bind(window);window.fetch=function(u,o){try{const s=typeof u==="string"?u:(u&&u.url)||"";if(/^\/api\/(dc|conversas)\b/.test(s)&&!/op=wamidia/.test(s)&&!(o&&(o.signal||(o.method&&o.method!=="GET")))){const ac=new AbortController();setTimeout(()=>ac.abort(),20000);return f0(u,Object.assign({},o||{},{signal:ac.signal}))}}catch(_){}return f0(u,o)}}
// 22/12/2026 (Paulo: "que não aconteça mais nenhum problema"): no Render grátis o servidor reinicia ~1 min a cada publicação ou falta de memória e responde 502.
// Em vez de "Não salvou: HTTP 502", o app espera o servidor voltar (/saude) e repete o pedido — só os que não duplicam nada: leituras (GET, op "mp") e edições (com id).
// Criação nova (sem id) não repete sozinha: avisa para conferir antes de salvar de novo.
if(!window.__fetchVolta){window.__fetchVolta=1;const f1=window.fetch.bind(window),dorme=ms=>new Promise(r=>setTimeout(r,ms));
 const espera=async()=>{for(let i=0;i<25;i++){try{const r=await f1("/saude?t="+Date.now(),{cache:"no-store"});if(r.ok)return true}catch(_){}await dorme(3000)}return false};
 const caiu=r=>r&&(r.status===502||r.status===503||r.status===504)&&!/json/i.test((r.headers&&r.headers.get&&r.headers.get("content-type"))||"");
 const aviso=t=>{try{if(typeof toast==="function")toast(t)}catch(_){}};
 window.fetch=async function(u,o){const s=typeof u==="string"?u:(u&&u.url)||"";if(!/^\/api\//.test(s)||(o&&o.signal&&o.signal.aborted))return f1(u,o);
  const m=String((o&&o.method)||"GET").toUpperCase(),b=o&&typeof o.body==="string"?o.body:"",
   seguro=m==="GET"||/"op":"mp"/.test(b)||/"(id|editId|vid|idVenda)":"?[1-9]/.test(b);
  for(let n=0;;n++){let r,err=null;try{r=await f1(u,o)}catch(e){err=e}
   if(!err&&!caiu(r))return r;if(o&&o.signal&&o.signal.aborted){if(err)throw err;return r}
   if(!seguro||n>=2){if(!seguro)aviso("⚠️ O servidor reiniciou nesse momento. Confira se salvou antes de tentar de novo.");if(err)throw err;return r}
   aviso("⏳ Servidor reiniciando… tentando de novo sozinho");if(!(await espera())){if(err)throw err;return r}}}}
const MF="MERCADO_FONE", DC="DATACRAZY";
const CACHE_VER="v77";
const TZ="America/Sao_Paulo";
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const brl=(n,d=2)=>(n<0?"−":"")+"R$ "+Math.abs(n||0).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});
const kbrl=n=>brl(n);
const pct=(n,d=1)=>isFinite(n)?(n*100).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d})+"%":"—";
const num=n=>(n||0).toLocaleString("pt-BR");
const up10=x=>Math.ceil(x/10)*10;
function ymd(d){return new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).format(d)}
const TODAY=ymd(new Date());
function addDays(s,n){const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function dow(s){return new Date(s+"T12:00:00Z").getUTCDay()}
function daysBetween(a,b){return Math.round((new Date(b+"T12:00:00Z")-new Date(a+"T12:00:00Z"))/864e5)}
function monthStart(s){return s.slice(0,8)+"01"}
function monthEnd(s){const d=new Date(s.slice(0,8)+"01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);return d.toISOString().slice(0,10)}
function addMonths(s,n){const d=new Date(s.slice(0,8)+"01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10)}
const MESES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const DIAS=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
function mesNome(s){return MESES[+s.slice(5,7)-1]}
function fdate(s){return s.slice(8,10)+"/"+s.slice(5,7)}
// Piso: lacrado = 12% de margem sobre o que a loja recebe; seminovo = R$ 800 de lucro
function lacrado(e){return !!e&&!/SEMI/i.test(e)&&/NOVO|LACRADO/i.test(e)}
function piso(c,e){return up10(lacrado(e)?c/0.88:c+800)}
function pisoAcc(c){return up10(c/0.89)}
async function copyText(t,btn){try{await navigator.clipboard.writeText(t);if(btn){const o=btn.textContent;btn.textContent="Copiado";btn.classList.add("ok");setTimeout(()=>{btn.textContent=o;btn.classList.remove("ok")},1500)}}catch(e){const ta=document.createElement("textarea");ta.value=t;document.body.appendChild(ta);ta.select();if(btn)btn.textContent="Texto selecionado, copie";setTimeout(()=>ta.remove(),4000)}}

/* ============ configuração padrão ============ */
const VEND={ "LUIZ GUILHERME":{n:"Luiz",time:true}, "LIVIA":{n:"Lívia",time:true}, "PAULO":{n:"Paulo",time:false,ger:true}, "GABRIEL":{n:"Gabriel",time:true} };
function vnome(k){return (VEND[k]&&VEND[k].n)||(k?k.charAt(0)+k.slice(1).toLowerCase():"—")}
const ESCALA={
 0:{q:"Luiz abre 9h30 · Lívia à tarde e fecha",abre:"Luiz",fecha:"Lívia",foco:"recompra",f:"Clientes de acessório → troca"},
 1:{q:"Luiz abre 9h30 · Lívia à tarde e fecha",abre:"Luiz",fecha:"Lívia",foco:"recompra",f:"Reativação + meta da semana + alinhamento"},
 2:{q:"Paulo abre · Luiz 13h30–22h · Lívia folga",abre:"Paulo",fecha:"Luiz",foco:"promocao",f:"Queima de estoque: girar parados e fazer caixa"},
 3:{q:"Paulo abre · Lívia 13h30–22h · Luiz folga",abre:"Paulo",fecha:"Lívia",foco:"indicacao",f:"Pós-venda + Blindagem + indicação"},
 4:{q:"Luiz abre 9h30 · Lívia à tarde e fecha",abre:"Luiz",fecha:"Lívia",foco:"promocao",f:"Resgate de orçamentos"},
 5:{q:"Luiz abre 9h30 · Lívia à tarde e fecha",abre:"Luiz",fecha:"Lívia",foco:"promocao",f:"Oferta do fim de semana + Grupo VIP"},
 6:{q:"Luiz abre 9h30 · Lívia à tarde e fecha",abre:"Luiz",fecha:"Lívia",foco:"ticket",f:"Balcão: Blindagem e acessório em toda venda"}
};
const PROC_PAD={
 1:["09h30|Abrir loja, vitrine com preço, conferir estoque de iPhone","10h|Disparar reativação: clientes sem compra há 1 ano+","11h|Alinhamento de segunda: números da semana e combinados","14h|Responder quem voltou + 1 story de oferta","18h|Cobrança: contatos feitos / respostas / vendas","21h30|Atualizar CRM e fechar caixa"],
 2:["09h30|Paulo abre: vitrine, estoque e plano do dia","10h|Paulo: separar os aparelhos mais antigos e dar preço de queima no PIX","11h|Paulo: cobrar prazo do laboratório","13h30|Luiz chega: ler plano e a lista de queima","14h|Chamar quem já está conversando com o preço de queima","16h|Orçamentos com valor → oferecer aparelho que temos em estoque","17h|Story + Grupo VIP: queima até domingo (repetir 20h)","19h|Checkpoint: vendidos e sinal de R$ 300 para quem vai pensar","21h30|CRM + números no grupo (quanto entrou em PIX/dinheiro)"],
 3:["09h30|Paulo abre: vitrine, estoque e plano do dia","13h30|Lívia chega: ler plano e conferir parados","14h|Pós-venda: clientes de 5 a 20 dias (Blindagem + indicação)","16h|Convidar clientes para o Grupo VIP","18h|Retomar orçamentos da Lívia no CRM","21h30|Atualizar CRM e mandar números no grupo"],
 4:["09h30|Luiz abre: vitrine, estoque e plano","10h|Resgate: orçamentos de maior valor (Luiz)","14h|Lívia: resgate da sua lista + follow-up da manhã","16h|Reels de aparelho parado","18h|Cobrança da tarde","21h30|Lívia fecha: CRM e números no grupo"],
 5:["09h30|Luiz abre: vitrine e oferta do fim de semana","10h|Mandar oferta do fim de semana para a base","12h|Oferta exclusiva no Grupo VIP","15h|Lívia: reels + responder interessados","18h|Cobrança: quem confirmou visita no sábado","21h30|Lívia fecha: CRM e números no grupo"],
 6:["09h30|Luiz abre: loja impecável, vitrine com preço","10h|Story ao vivo da loja","Todo atendimento|Oferecer Blindagem e acessório em toda venda","15h|Lívia: confirmar quem disse que vinha","18h|Cobrança do sábado","21h30|Lívia fecha: CRM e números no grupo"],
 0:["09h30|Luiz abre: vitrine e estoque","10h|Clientes que só compraram acessório: oferecer troca","14h|Lívia: follow-up + story","17h|Preparar lista de reativação da segunda","21h30|Lívia fecha: CRM e números no grupo"]
};
const COBR_PAD=["09h30|Loja aberta e vitrine com preço","10h|Plano do dia mandado no grupo","14h|Primeira leva de contatos feita","18h|Números da tarde no grupo","21h30|CRM atualizado e caixa fechado"];
const TAXAS_PAD={debito:0.74,"1":2.68,"2":3.93,"3":4.45,"4":4.97,"5":5.48,"6":5.98,"7":6.5,"8":6.98,"9":7.5,"10":7.98,"11":8.48,"12":10,"13":11.98,"14":12.46,"15":12.96,"16":13.48,"17":14.01,"18":14.58,"19":15.22,"20":15.86,"21":16.5};

/* ============ estado ============ */
const S={tab:"hoje",vendas:null,vendasErr:null,vendasAt:null,estoque:null,estoqueErr:null,estoqueAt:null,crm:{},crmErr:null,crmAt:null,
  cfg:null,proc:{},plano:null,chk:{},projetos:{},lid:null,diario:null,alin:{},db:null,mcp:null,uid:null,
  papel:null,telas:null,nome:null,acLista:null,acMsg:null};

/* ============ conexões ============ */
const ERRMSG={needs_reauth:s=>s+" recusou a chave de acesso. Confira o token na Vercel.",server_not_connected:s=>s+" ainda não foi configurado no servidor (variáveis na Vercel).",
 not_allowed:s=>"Essa consulta a "+s+" não está liberada no app.",server_unavailable:s=>s+" não respondeu agora. Tento de novo na próxima atualização.",
 tool_error:s=>s+" devolveu um erro.",not_configured:s=>"O servidor do app ainda não está configurado."};
function errText(e,s){const f=ERRMSG[e&&e.code];return f?f(s):(s+": "+((e&&e.message)||"falha ao buscar"))}
function parsePayload(r){let p=r&&("payload" in r)?r.payload:r;if(typeof p==="string"){const i=p.search(/[\[{]/);try{p=JSON.parse(p.slice(i))}catch(_){}}
  if(Array.isArray(p))p=p[0];if(p&&p.type==="text"&&p.text){try{p=JSON.parse(p.text)}catch(_){}}return p}
function setSrc(){const m=(n,ok,err,at)=>`<span class="src ${err?"err":ok?"ok":"load"}" title="${esc(err||"")}"><i></i>${n}${ok&&at?" · "+new Date(at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:TZ}):err?" · erro":" · carregando"}</span>`;
  const sd=$("#srcdot");if(sd){const errs=[S.vendasErr,S.estoqueErr,S.crmErr].filter(Boolean),ok=!!S.vendas&&!!S.estoque;const viv=ok&&S.aoVivo;sd.className=errs.length||S.aoVivoErr?"err":viv?"":"load";sd.querySelector("span").textContent=errs.length?"erro":S.aoVivoErr?S.aoVivoErr:viv?"ao vivo":ok?"atualizando…":"carregando";
    sd.onclick=()=>toast([["Mercado Fone",S.vendas,S.vendasErr],["Estoque",S.estoque,S.estoqueErr],["DataCrazy",Object.keys(S.crm).length,S.crmErr]].map(([n,o,e])=>n+": "+(e?"erro":o?"ok":"carregando")).join(" · "))}
  $("#sources").innerHTML=m("Mercado Fone",!!S.vendas,S.vendasErr,S.vendasAt)+m("Estoque",!!S.estoque,S.estoqueErr,S.estoqueAt)+m("DataCrazy",Object.keys(S.crm).length>0,S.crmErr,S.crmAt)+(S.db?`<span class="src ok"><i></i>Dados no aparelho</span>`:`<span class="src load"><i></i>Dados no aparelho</span>`)}

const HIST_INI=addMonths(TODAY,-4);
const JAN_INI=addDays(TODAY,-13); // daqui em diante o app relê sempre; o resto vem de uma vez só em loadHist
function normVendas(p){const it=(p&&p.data&&p.data.itens)||(p&&p.itens)||[];return it.map(x=>{const q=+x.quantidade||1;const total=+x.valorTotal||0;const brinde=total<=0.009&&(+x.desconto||0)>0;
  const valor=+x.valor||0,vc=+x.valorCliente||valor;return{vid:x.vendaId,dt:x.dataVenda||"",dia:(x.dataVenda||"").slice(0,10),st:x.statusVenda,vend:x.vendedorNome||"—",tipo:x.tipoProdutoDescricao||"",
  iph:(x.tipoProdutoDescricao||"").toUpperCase()==="IPHONE",nome:x.aparelhoDescricao||x.produtoDescricao||"",gb:x.gbDescricao||"",cor:x.corDescricao||"",cid:x.clienteId||"",imei:x.imei1||"",sn:x.serialNumber||"",obs:x.obsItem||"",estado:x.estadoProdutoDescricao||"",q,total,
  custo:(+x.valorCusto||0)*q,lucro:+x.lucro||0,desc:brinde||!/IPHONE|IPAD|APPLE ?WATCH|MACBOOK|CELULAR/i.test(x.tipoProdutoDescricao||"")?0:(+x.desconto||0),brinde,taxa:brinde?0:Math.max(0,(vc-valor))*q,pago:brinde?0:vc*q,canal:x.tipoVendaDescricao||"Sem origem",cliente:x.clienteNome||"",entrada:x.dataEntrada||""}})}
function normEstoque(p){const it=(p&&p.data&&p.data.itens)||(p&&p.itens)||[];return it.filter(x=>!x.excluido)}

async function mpSessao(){try{const r=await fetch("/api/auth",{credentials:"same-origin"});if(r.ok){const j=await r.json();S.papel=j.papel||"gerente";S.nome=j.nome||null;S.uid=j.uid||null;S.telas=Array.isArray(j.telas)?j.telas:null;S.vtipo=j.tipo||null;S.vmeta=+j.meta||0;S.vmetaTipo=j.metaTipo||"individual";S.vmsg=j.mensagem||"";}}catch(_){}try{document.documentElement.classList.toggle("vendapp",S.papel==="user"&&S.vtipo==="app")}catch(_){}if(S.papel==="user"&&S.vtipo==="app"){const t=vendChaves();BAR=["hoje"].concat(["vendas","estoque","calc"].filter(k=>t.includes(k)));MAIS=[["Minhas telas",[t.includes("comissao")?"comissoes":null,t.includes("artes")?"artes":null].filter(Boolean)]];if(!MAIS[0][1].length)MAIS=[]}}
function mpEhVendApp(){return S.papel==="user"&&S.vtipo==="app";}
// abas que o vendedor vê no portal (dentro da aba Miami Phone)
const VEND_SUBS=[["painel","Início"],["pdvrapido","Vender"],["clientes","Clientes"],["calc","Calc"],["estoque","Estoque"],["meurel","Relatório"]];
// Papéis: gerente/equipe/api veem tudo; só "user" (acesso individual) é limitado às telas escolhidas.
function mpEhMidias(){return S.papel==="user"&&S.vtipo==="midias";}
// acesso "CRM": vendedor que só enxerga as Conversas da DIANA (o servidor também recusa tudo o que não for do CRM)
function mpEhCrm(){return S.papel==="user"&&S.vtipo==="crm";}
function mpTelas(){return S.papel==="user"&&Array.isArray(S.telas)?S.telas:null;}
function mpEhGerente(){return S.papel==="gerente";}
function mpMenuVis(){const t=mpTelas(),G=t?MP_MENU.filter(g=>t.includes(g.n)):MP_MENU;return mpEhGerente()?G:G.map(g=>({...g,g:g.g.filter(([k])=>k!=="comparativo"&&k!=="artes")}));}
// Pode abrir esta tela? Sem limite => sim. Telas de detalhe (venda, cliente…) sempre liberadas; telas de menu só se a seção estiver liberada.
function mpPodeSub(k){if(k==="artesprontas"||k==="grupovip"||k==="cupons")return mpEhGerente();if(k==="artes")return mpEhGerente()&&!MP_SITE;if(k==="comparativo")return mpEhGerente();if(mpEhVendApp())return ["painel","pdvrapido","clientes","calc","estoque","meurel","cliente","venda"].includes(k);const t=mpTelas();if(!t)return true;if(k==="painel")return true;if(k==="acesso"||k==="diana")return false;const secs=MP_MENU.filter(g=>g.g.some(i=>i[0]===k));return secs.length?secs.some(g=>t.includes(g.n)):true;}
async function boot(){
  await mpSessao();
  if(mpEhCrm())document.documentElement.classList.add("mpcrm"); // vendedor SÓ CRM: telas compactas no celular
  if(mpEhCrm())history.replaceState({},"","#crm/inicio"); // (04/12) o app do vendedor abre na Minha operação
  renderTabs();route();setSrc();
  const mcp=await claude.use("mcp").catch(()=>null);S.mcp=mcp;
  if(MP_SITE&&mpEhCrm()){setTimeout(()=>{try{crmAoVivo(true)}catch(_){}},0);return} // vendedor só CRM: sem as pré-cargas de vendas/estoque
  if(MP_SITE){setSrc();if(S.tab==="crm")setTimeout(()=>{try{crmAoVivo(true)}catch(_){}},0);mpGaranteEstoque().catch(()=>{});mpPreCarrega();mpAbreDoApp();setInterval(()=>{if(document.visibilityState==="visible")mpPreCarrega(true)},300000);return}
  if(!mcp){S.vendasErr=S.estoqueErr=S.crmErr="Conexões indisponíveis agora.";setSrc();render();}
  else{
    // abre na hora com o que está guardado no iPhone; a internet atualiza logo em seguida
    loadHist();abrirDoIphone(mcp).finally(()=>atualizaAoAbrir());
    setInterval(()=>{if(document.visibilityState==="visible"){loadVendas(false,true);if(!mpEhVendApp())loadFluxo(true)}},60000);
    // venda feita no site aparece no app na hora: confere o sinal do servidor a cada 8 s e ao voltar para o app
    setInterval(()=>{if(document.visibilityState==="visible")vendasConfere()},30000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")vendasConfere()});vendasConfere();
    mcp.watchTool(MF,"Consultar_Estoque",{input:JSON.stringify({page:1,limit:2000})},ev=>{
      if(ev.type==="data"){S.estoque=normEstoque(parsePayload(ev.result));S.estoqueErr=null;S.estoqueAt=(ev.result.cache&&ev.result.cache.storedAt)||Date.now();}
      else{S.estoqueErr=errText(ev.error,"Mercado Fone (estoque)");}
      setSrc();render();},{refetchInterval:600000,cache:{staleTime:540000,gcTime:86400000}});
    if(!mpEhVendApp()){loadCRM(false);loadPreVenda(false)}
  }
  if(!mpEhVendApp())loadCxHist();else{S.cxHist={};vendLiqCarrega();setInterval(()=>{if(document.visibilityState==="visible")vendLiqCarrega()},120000)}
  const db=await claude.use("db").catch(()=>null);S.db=db;const user=await claude.use("user").catch(()=>null);
  if(user){try{S.uid=await user.id()}catch(_){}}
  if(db){
    db.doc("config/main").onSnapshot(s=>{S.cfg=s.exists?s.data():{};render()},()=>{});
    db.collection("processos").onSnapshot(q=>{S.proc={};q.docs.forEach(d=>S.proc[d.id]=d.data());render()},()=>{});
    db.doc("plano/"+TODAY).onSnapshot(s=>{S.plano=s.exists?s.data():null;render()},()=>{});
    db.doc("checklist/"+TODAY).onSnapshot(s=>{S.chk=s.exists?s.data():{};render()},()=>{});
    db.collection("projetos").onSnapshot(q=>{S.projetos={};q.docs.forEach(d=>S.projetos[d.id]=d.data());render()},()=>{});
    db.collection("diario").orderBy("dia","desc").limit(30).onSnapshot(q=>{S.diario=q.docs.map(d=>({id:d.id,...d.data()}));render()},()=>{});
    db.doc("lideranca/main").onSnapshot(s=>{S.lid=s.exists?s.data():{};render()},()=>{});
    db.doc("caixa/pagamentos").onSnapshot(s=>{S.cxPag=s.exists?s.data():{};mergePag({})},()=>{});
  }
  setSrc();render();
}
const STAGES=[
 {id:"2865c038-5165-4b8a-a744-99c0145f0396",n:"Em negociação",p:"Vendas Loja",hot:1},
 {id:"cc650f67-a733-478a-890a-ccafacb3028d",n:"Boleto",p:"Vendas Loja",hot:1},
 {id:"f0c264ec-4ba2-4779-928a-f85555252655",n:"Orçamento passado",p:"Vendas Loja"},
 {id:"eadc0a2d-e69a-43de-9b3c-44feda490820",n:"Contato feito",p:"Vendas Loja"},
 {id:"6f78f497-74f3-4abf-8306-48a7f2374e4b",n:"Interessado/Negociação",p:"Luiz GDS",hot:1},
 {id:"ce9a68c0-a0ae-47d0-a498-c4c7eaf9f8df",n:"Orçamento passado",p:"Luiz GDS"},
 {id:"be6fd73a-3236-4467-9667-e10205da7351",n:"Aguardando retorno",p:"Luiz GDS"},
 {id:"6695663f-55e6-4343-a399-e8c3507de52c",n:"Negociação",p:"Lia",hot:1},
 {id:"f6eff4b0-c193-40d5-93b1-6a44ba80983d",n:"Enrolando",p:"Lia"},
 {id:"0a5020d8-11f9-49bd-9321-d058856d9d3d",n:"Reativar",p:"Lia"},
 {id:"4f4f642c-62f3-4ffb-bf86-15f5bab0e5b2",n:"Negociação",p:"Paulo",hot:1},
 {id:"0f7d7a85-baca-4363-9e49-e9e7c6f8b1da",n:"Orçamento passado",p:"Paulo"},
 {id:"af81535d-d5ab-4945-8812-158e30bf03e7",n:"Orçamento Apple",p:"Blindagem"},
 {id:"64168f5a-49ad-41de-b5c9-dd7b405f88e8",n:"Fechamento",p:"Blindagem",hot:1}
];
/* vendas: a consulta devolve no máximo 100 itens por chamada, então busca em janelas de 7 dias e divide quando enche */
const VW={};let vLoading=false;
async function fetchWin(a,b,fresh,soCache){const isCur=b>=addDays(TODAY,-1)||fresh==="tudo";
  const r=await S.mcp.callTool(MF,"Consultar_Venda_Detalhe",{dataVendaInicial:a,dataVendaFinal:b},{cache:soCache?{onlyCache:true}:{staleTime:isCur?(fresh?0:240000):21600000,gcTime:604800000,refresh:!!fresh&&isCur}});
  const rows=normVendas(parsePayload(r));
  if(rows.length>=100&&a<b){const n=daysBetween(a,b),mid=addDays(a,Math.floor(n/2));return (await fetchWin(a,mid,fresh,soCache)).concat(await fetchWin(addDays(mid,1),b,fresh,soCache))}
  return rows}
async function abrirDoIphone(mcp){
  try{const wins=[];for(let a=JAN_INI;a<=TODAY;a=addDays(a,7))wins.push([a,addDays(a,6)<TODAY?addDays(a,6):TODAY]);
    const res=await Promise.all(wins.map(([a,b])=>fetchWin(a,b,false,true).then(r=>[a,r]).catch(()=>null)));
    if(res.every(Boolean)&&!S.vendas){res.forEach(([a,r])=>VW[a]=r);S.vendas=Object.keys(VW).sort().flatMap(k=>VW[k]);S.vendasAt=null;setSrc();render()}}catch(_){}
  try{const e=await mcp.callTool(MF,"Consultar_Estoque",{input:JSON.stringify({page:1,limit:2000})},{cache:{onlyCache:true}});if(!S.estoque){S.estoque=normEstoque(parsePayload(e));S.estoqueAt=e.cache&&e.cache.storedAt;setSrc();render()}}catch(_){}}
let vFila=Promise.resolve();
function loadVendas(force,onlyCur){if(vLoading&&!force)return vFila;return vFila=vFila.then(()=>loadVendasJa(force,onlyCur))}
let vendasVerUlt=null,vendasConferindo=false;
async function vendasConfere(){if(vendasConferindo||!S.mcp)return;vendasConferindo=true;try{const j=await vnPost({op:"vendasVer"}),v=+(j&&j.v)||0;
  if(vendasVerUlt!==null&&v!==vendasVerUlt){const rele=()=>{loadVendas(true,true);if(!mpEhVendApp()){loadFluxo(true);loadPreVenda(true)}else if(typeof vendLiqCarrega==="function")vendLiqCarrega()};rele();setTimeout(rele,6000)}
  vendasVerUlt=v}catch(_){}vendasConferindo=false}
async function loadVendasJa(force,onlyCur){if(!S.mcp)return;vLoading=true;
  const wins=[];for(let a=JAN_INI;a<=TODAY;a=addDays(a,7))wins.push([a,addDays(a,6)<TODAY?addDays(a,6):TODAY]);
  const todo=onlyCur?wins.slice(-1):wins;let err=null;
  await Promise.all(todo.map(async([a,b])=>{try{VW[a]=await fetchWin(a,b,force||onlyCur)}catch(e){err=e}}));
  if(Object.keys(VW).length){S.vendas=Object.keys(VW).sort().flatMap(k=>VW[k]);S.vendasAt=Date.now()}
  S.vendasErr=err?errText(err,"Mercado Fone")+(Object.keys(VW).length?" Alguns períodos podem estar incompletos.":""):null;
  if(err&&["needs_reauth","server_not_connected","blocked_by_policy","not_in_manifest"].includes(err.code)&&!Object.keys(VW).length)S.vendas=null;
  vLoading=false;setSrc();render()}
/* meses antigos (desde a abertura) vêm de uma vez só do banco e ficam guardados no aparelho; a chave "0000" fica antes das janelas recentes */
const HIST_DE="2025-12-01";S.histPag=null;
async function loadHist(fresh){if(!S.mcp)return;try{const j=parsePayload(await S.mcp.callTool(MF,"Miami_Historico",{de:HIST_DE,ate:JAN_INI},{cache:{staleTime:fresh?0:21600000,gcTime:604800000,refresh:!!fresh}}));
    const P={};(j.pag||[]).forEach(x=>{const v=P[x.vid]||(P[x.vid]={v:2,pix:0,din:0,deb:0,cc:0,parc:0,troca:0,outro:0,dia:x.dia});v[formaCx(x.forma)]+=+x.valor||0});
    VW["0000"]=normVendas({itens:j.itens||[]});S.histPag=P;
    if(S.vendas){S.vendas=Object.keys(VW).sort().flatMap(k=>VW[k]);render()}}
  catch(_){toast("Vendas antigas indisponíveis agora")}}
/* pré-venda = venda salva no Mercado Fone e ainda não finalizada (status "orcamento") */
S.pv=null;S.pvErr=null;
async function loadPreVenda(fresh){if(!S.mcp)return;
  try{const r=await S.mcp.callTool(MF,"Consultar_Vendas",{input:JSON.stringify({page:1,limit:300,order:"id",direction:"desc"})},{cache:{staleTime:fresh?0:300000,gcTime:86400000,refresh:!!fresh}});
    const p=parsePayload(r);S.pv=((p&&p.data&&p.data.itens)||[]).sort((a,b)=>(b.totalVenda||0)-(a.totalVenda||0));S.pvErr=null}
  catch(e){S.pvErr=errText(e,"Mercado Fone (pré-venda)")}render()}
let crmLoading=false;
async function loadCRM(force){if(!S.mcp||crmLoading)return;crmLoading=true;S.crmErr=null;setSrc();
  const errs=[];
  await Promise.all(STAGES.map(async st=>{try{const p=await dcCall("DATACRAZY_business_list_by_stage",{stageId:st.id,limit:50})||{};S.crm[st.id]={data:p.data||[],count:p.count??(p.data||[]).length,total:p.total??0};}catch(e){errs.push(e)}}));
  if(errs.length){S.crmErr=errText(errs[0],"CRM")+(errs.length<STAGES.length?" ("+errs.length+" etapas falharam)":"")}
  S.crmAt=Date.now();crmLoading=false;setSrc();render();}
async function refreshAll(){if(!S.mcp)return;try{await S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}loadCRM(true);if(!MP_SITE){S.aoVivo=false;setSrc();await (abrindo||Promise.resolve());await miamiAtualiza(120);return atualizaAoAbrir()}loadVendas(false,true);loadFluxo(true);loadPreVenda(true)}
/* o banco copia do sistema de vendas enquanto o app está aberto; o servidor segura para não repetir antes do tempo */
const MIAMI_CADA=900;let miamiRodando=false,miamiFalhas=0;
/* ABRIR OU VOLTAR PARA O APP: mostra o guardado com "atualizando…", copia o Mercado Fone para o banco (se a última cópia tem mais de 3 min),
   relê vendas, caixa e estoque sem cache e só então mostra "ao vivo". Assim o número na tela nunca fica velho sem avisar. */
const ABRIR_SE=180;let abrindo=null;S.aoVivo=false;S.aoVivoErr=false;
function atualizaAoAbrir(){if(!S.mcp)return Promise.resolve();if(abrindo)return abrindo;S.aoVivo=false;setSrc();
  return abrindo=(async()=>{let ok=true;
    // a cópia do Mercado Fone roda junto; enquanto isso já mostra o que está no banco
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),30000);
    const sync=fetch("/api/crm?op=cron&sync=1&se="+ABRIR_SE,{credentials:"same-origin",cache:"no-store",signal:ac.signal}).then(async r=>{const j=await r.json().catch(()=>({}));return r.ok&&(j.ok||j.pulou)?j:null}).catch(()=>null).finally(()=>clearTimeout(tm));
    const leTudo=async()=>{try{await S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}
    await Promise.all([loadVendas("tudo"),loadFluxo(true),loadPreVenda(true),S.mcp.callTool(MF,"Consultar_Estoque",{input:JSON.stringify({page:1,limit:2000})},{cache:{staleTime:0,refresh:true,gcTime:86400000}}).then(e=>{S.estoque=normEstoque(parsePayload(e));S.estoqueErr=null;S.estoqueAt=Date.now()})].map(p=>Promise.resolve(p).catch(()=>{ok=false})));render()};
    await leTudo();const j=await sync;if(!j)ok=false;else if(j.ok){ok=true;await leTudo()} // copiou coisa nova: lê de novo
    if(S.vendasErr)ok=false;S.aoVivoErr=ok?false:navigator.onLine?"não atualizou":"sem internet";S.aoVivo=ok;S.atualizadoEm=Date.now();setSrc();render();abrindo=null})()}
let escondidoEm=0;document.addEventListener("visibilitychange",()=>{if(MP_SITE)return;if(document.visibilityState==="hidden"){escondidoEm=Date.now();return}
  if(ymd(new Date())!==TODAY){location.reload();return} // virou o dia com o app aberto: recomeça com a data certa
  if(escondidoEm&&Date.now()-escondidoEm>20000){S.aoVivo=false;setSrc();atualizaAoAbrir()}});
addEventListener("pageshow",e=>{if(e.persisted&&!MP_SITE){if(ymd(new Date())!==TODAY)location.reload();else atualizaAoAbrir()}});
addEventListener("online",()=>{if(!MP_SITE&&!S.aoVivo)atualizaAoAbrir()});
setInterval(()=>{if(!MP_SITE&&!S.aoVivo&&!abrindo&&document.visibilityState==="visible")atualizaAoAbrir()},60000); // não atualizou: tenta de novo a cada minuto
async function miamiAtualiza(se){if(miamiRodando||!S.mcp)return;miamiRodando=true;try{const r=await fetch("/api/crm?op=cron&sync=1&se="+(se||MIAMI_CADA),{credentials:"same-origin"}),j=await r.json().catch(()=>({}));
    if(j.ok){miamiFalhas=0;try{await S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}loadVendas(true,true);loadFluxo(true);loadPreVenda(true);if(typeof loadEstoque==="function")loadEstoque()}
    else if(!j.pulou&&++miamiFalhas===2)toast("As vendas novas não estão chegando. Avise o suporte.")}catch(_){}miamiRodando=false}
setInterval(()=>{if(!MP_SITE&&document.visibilityState==="visible")miamiAtualiza()},300000);
// (o app já relê vendas e caixa a cada 1 min no boot; a cópia do Mercado Fone segue a cada 15 min)

/* ============ cálculo de métricas ============ */
// Valor limpo de cada venda (sem a taxa real da maquininha) e lucro limpo: vem da conta do Caixa (cxVendasTodas).
// Cada item recebe a parte dele: limpo do item = limpo da venda × (valor do item ÷ valor da venda); lucro do item = limpo do item − custo do item.
let LIMPO={k:null,m:{}};
function limpoMapa(){const V=S.vendas||[],k=V.length+"|"+(S.vendasAt||0)+"|"+Object.keys(S.cxPag||{}).length+"|"+Object.keys(S.vliq||{}).length+"|"+Object.keys(S.cxHist||{}).length+"|"+Object.keys(S.histPag||{}).length;
  if(LIMPO.k===k)return LIMPO.m;const m={},tot={};V.forEach(r=>{if(r.st==="concluido")tot[r.vid]=(tot[r.vid]||0)+(+r.total||0)});
  [...new Set(V.map(r=>(r.dia||"").slice(0,7)).filter(Boolean))].forEach(mes=>{try{cxVendasTodas(mes).forEach(v=>{if(v.liq!=null&&isFinite(v.liq))m[v.vid]={liq:+v.liq,t:tot[v.vid]||0}})}catch(_){}});
  LIMPO={k,m};return m}
function rowLimpo(r,mp){const x=mp[r.vid];if(!x||!x.t)return{liq:+r.total||0,luc:(+r.total||0)-(+r.custo||0)};const liq=x.liq*(+r.total||0)/x.t;return{liq,luc:liq-(+r.custo||0)}}
// margem mínima da loja: abaixo disso aparece "abaixo da margem" em vermelho
const MARGEM_MIN=0.20;
const margemAviso=m=>isFinite(m)&&m<MARGEM_MIN?`<span class="margbaixa">abaixo da margem (${Math.round(MARGEM_MIN*100)}%)</span>`:"";
const margemTxt=(m,d)=>isFinite(m)?`<span class="${m<MARGEM_MIN?"c-bad":""}">${pct(m,d===undefined?1:d)}</span>${margemAviso(m)}`:"—";
function M(rows){const ok=rows.filter(r=>r.st==="concluido"),can=rows.filter(r=>r.st==="cancelada"),mp=limpoMapa(),L=new Map(ok.map(r=>[r,rowLimpo(r,mp)]));
  const fat=ok.reduce((a,r)=>a+L.get(r).liq,0),lucro=ok.reduce((a,r)=>a+L.get(r).luc,0),vendas=new Set(ok.map(r=>r.vid)).size;
  const iphR=ok.filter(r=>r.iph),iph=iphR.reduce((a,r)=>a+r.q,0),fatIph=iphR.reduce((a,r)=>a+L.get(r).liq,0),lucIph=iphR.reduce((a,r)=>a+L.get(r).luc,0);
  const acc=ok.filter(r=>!r.iph&&!r.brinde),accQ=acc.reduce((a,r)=>a+r.q,0),accFat=acc.reduce((a,r)=>a+L.get(r).liq,0),accLuc=acc.reduce((a,r)=>a+L.get(r).luc,0);
  const br=ok.filter(r=>r.brinde),brQ=br.reduce((a,r)=>a+r.q,0),brC=br.reduce((a,r)=>a+r.custo,0);
  const desc=ok.reduce((a,r)=>a+r.desc,0),taxa=ok.reduce((a,r)=>a+r.taxa,0),pago=ok.reduce((a,r)=>a+r.pago,0);
  const prod=ok.filter(r=>!r.brinde).reduce((a,r)=>a+r.q,0);
  const vendasIph=new Set(iphR.map(r=>r.vid)).size,soAcc=vendas-vendasIph;
  const canV=new Set(can.map(r=>r.vid)).size,canFat=can.filter(r=>!r.brinde).reduce((a,r)=>a+(r.total||r.pago),0);
  return{fat,lucro,marg:fat?lucro/fat:NaN,vendas,ticket:vendas?fat/vendas:0,iph,fatIph,lucIph,margIph:fatIph?lucIph/fatIph:NaN,accQ,accFat,accLuc,brQ,brC,desc,descPct:fat?desc/fat:NaN,taxa,pago,prod,ppv:vendas?prod/vendas:0,vendasIph,soAcc,canV,canFat,lucVenda:vendas?lucro/vendas:0}}
function rowsBetween(a,b,f){return (S.vendas||[]).filter(r=>r.dia>=a&&r.dia<=b&&(!f||f(r)))}
const META_IND_INI="2026-11",META_IND_PADRAO=200000,META_ACC_PADRAO=7000,META_PESSOAS=["LUIZ GUILHERME","LIVIA","GABRIEL"];
// 18/12/2026 (Paulo): meta própria do gerente = metade da meta dos vendedores (dez/2026: 100 mil). Só aparece na tela; fora da comissão e da folha.
const META_GERENTE="PAULO",META_GER_FATOR=.5,META_GER_INI="2026-12",metaPessoasTela=m=>m>=META_GER_INI?[...META_PESSOAS,META_GERENTE]:META_PESSOAS;
const metaIndiv=m=>(typeof mpEhVendApp==="function"&&mpEhVendApp()&&S.vmeta)?S.vmeta:+(((S.cfg||{}).metas||{})[m]||{}).ind||META_IND_PADRAO;
const metaAcess=m=>{const a=((S.cfg||{}).metas||{})[m]||{};return a.acc===undefined?META_ACC_PADRAO:+a.acc||0};
function metaMes(m){if(m>=META_IND_INI)return{fat:0,iph:0,vend:{}};const c=S.cfg||{};const mm=(c.metas||{})[m]||{};return{fat:+mm.fat||0,iph:+mm.iph||0,vend:mm.vend||{}}}
function diasUteisRest(){const fim=monthEnd(TODAY);return daysBetween(TODAY,fim)+1}

/* ============ navegação ============ */
const TABS=[["hoje","Início"],["vendas","Vendas"],["metas","Metas"],["caixa","Caixa"],["ads","Ads"],["comissoes","Comissões"],["estoque","Estoque"],["mp","Miami Phone"],["crm","CRM"],["equipe","Equipe"],["calc","Calculadora"],["processo","Processo"],["projetos","Projetos"],["lideranca","Liderança"],["estudos","Estudos"],["guia","Guia"],["notif","Notificações"],["ajuda","Como usar"],["config","Configuração"],["atencao","Lucro baixo"],["comparativo","Comparativo"],["acesso","Acesso"],["artes","Artes"]];
// No iPhone: barra fixa embaixo com as 5 telas do dia a dia + "Mais" (folha com as outras).
// Vendas no lugar de Metas (28/10): a meta do mês fica no topo do Início e a tela Metas no Mais
let BAR=["hoje","vendas","caixa","ads","crm"];
// o Mais em grupos, para achar cada coisa sem lista comprida (o que não está aqui fica dentro de outra tela)
let MAIS=[["Operação",["estoque","artes","comissoes","calc"]],["Equipe",["comparativo","acesso","equipe","lideranca","estudos"]]];
// app do vendedor: mesma cara do app do gerente, só com as telas dele (os dados já chegam filtrados pelo servidor)
const VEND_BAR=["hoje","vendas","estoque","calc"],VEND_MAIS=[["Minhas vendas",["comissoes"]]],VEND_TABS=["hoje","vendas","estoque","comissoes","calc","mp","config","atencao"];
function vendChave(){const n=String(S.nome||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().trim();const r=(S.vendas||[]).find(x=>x.vend&&x.vend!=="—");return r?r.vend:n}
const ICO={mp:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6"/><path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/>',estudos:'<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5A2.5 2.5 0 014 20.5z"/><path d="M9 7h7M9 10.5h5"/>',ads:'<path d="M3 10v4a1 1 0 001 1h3l5 4V5L7 9H4a1 1 0 00-1 1z"/><path d="M16 8.5a5 5 0 010 7"/><path d="M19 5.5a9 9 0 010 13"/>',hoje:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',metas:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',estoque:'<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',crm:'<path d="M20.5 11.6a8.4 8.4 0 01-12.4 7.4L3.5 20.5l1.5-4.4a8.4 8.4 0 1115.5-4.5z"/><path d="M8.4 11.8h.01M12 11.8h.01M15.6 11.8h.01" stroke-width="2.6"/>',equipe:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 2 5 5"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',processo:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',projetos:'<path d="M3 7h7l2 2h9v10H3z"/>',lideranca:'<path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z"/>',guia:'<path d="M4 4h6a3 3 0 013 3v13a2 2 0 00-2-2H4z"/><path d="M20 4h-6a3 3 0 00-3 3"/><path d="M20 4v14h-7"/>',ajuda:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1.2-1.5 2.5"/><path d="M12 17.5v.01"/>',caixa:'<circle cx="12" cy="12" r="9.5"/><path d="M15.2 9c-.6-1.1-1.8-1.7-3.2-1.7-1.8 0-3.2 1-3.2 2.4 0 3.4 6.5 1.9 6.5 5.1 0 1.5-1.4 2.6-3.3 2.6-1.5 0-2.8-.7-3.4-1.8"/><path d="M12 5.4v1.9M12 16.7v1.9"/>',notif:'<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',config:'<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',comissoes:'<circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/><path d="M18.5 5.5l-13 13"/>',vendas:'<path d="M5.5 8h13l-1.1 12.2H6.6z"/><path d="M9 10.5V7a3 3 0 016 0v3.5"/>',mais:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'};
ICO.artes='<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>';ICO.comparativo='<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>';ICO.acesso='<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M18 5l2 2"/>';
const ico=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("#tabbar [data-k]");if(!a||a.getAttribute("aria-current")!=="page")return;const ind=$(".tabind");if(ind&&indX!==null&&!matchMedia("(prefers-reduced-motion: reduce)").matches)gotaTreme(ind,indX)});
function renderTabs(){$("#tabs").innerHTML=TABS.map(([k,n])=>`<a href="#${k}" data-k="${k}">${n}</a>`).join("");
  $("#tabbar").innerHTML=BAR.map(k=>`<a href="#${k}" data-k="${k}" aria-label="${TABS.find(t=>t[0]===k)[1]}">${ico(k)}<span>${TABS.find(t=>t[0]===k)[1]}</span></a>`).join("")+`<button type="button" data-k="mais" id="maisBtn" aria-label="Mais">${ico("mais")}<span>Mais</span></button><span class="tabind" aria-hidden="true"></span>`;
  $("#maisGrid").innerHTML=MAIS.map(([g,ks])=>`<div class="maissec">${g}</div>`+ks.filter(k=>TABS.some(t=>t[0]===k)&&!BAR.includes(k)).map(k=>`<a href="#${k}" data-k="${k}">${ico(k)}<span>${TABS.find(t=>t[0]===k)[1]}</span></a>`).join("")).join("");
  poeHap($("#tabbar"));poeHap($("#maisGrid"));{const g=$("#cfgTop");if(g)g.innerHTML=ico("config")}
  const sh=$("#sheet");$("#maisBtn").onclick=()=>{sh.hidden=false};sh.onclick=e=>{if(e.target===sh||e.target.closest("a"))sh.hidden=true}}
function saudacao(){const hr=+new Date().toLocaleString("en-US",{timeZone:TZ,hour:"numeric",hour12:false})%24;return(hr<12?"Bom dia":hr<18?"Boa tarde":"Boa noite")+", "+(S.papel==="user"&&S.nome?titCase(String(S.nome).split(" ")[0]):"Paulo")} // qualquer acesso liberado vê o próprio nome (12/12)
function route(){if(typeof estPara==="function"&&S.estOuvindo&&location.hash!=="#estudos")estPara();let h=MP_SITE?(siteLeHash()):location.hash.slice(1)||"hoje";S.sub=null;if(h.startsWith("projeto-")){S.sub=h.slice(8);h="projetos"}if(!TABS.some(t=>t[0]===h))h="hoje";if(mpEhVendApp()&&!vendPode(h))h="hoje";if((h==="comparativo"||h==="acesso")&&!mpEhGerente())h="hoje";if(h==="artes"&&!mpEhGerente()&&!vendPode("artes"))h="hoje";
  if(S.tab&&S.tab!==h)guardaPos();
  const ordem=TABS.map(t=>t[0]),de=ordem.indexOf(S.tab),para=ordem.indexOf(h);if(S.semAnim)S.semAnim=false;else if(S.tab&&de!==para&&de>=0)S.anim=para>de?"entra-dir":"entra-esq";S.tab=h;
  document.querySelectorAll("nav.tabs a,#tabbar a,#maisGrid a").forEach(a=>a.setAttribute("aria-current",a.dataset.k===h?"page":"false"));
  const mb=$("#maisBtn");if(mb)mb.setAttribute("aria-current",BAR.includes(h)?"false":"page");moveInd();
  $("#ttl").textContent=h==="hoje"?saudacao():TABS.find(t=>t[0]===h)[1];render(true)}
addEventListener("hashchange",route);
// zoom de dois dedos bloqueado também no iPhone (o Safari ignora o user-scalable sozinho)
["gesturestart","gesturechange"].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
// puxar para atualizar: no topo da tela, arrastar para baixo e soltar
// (04/12) no CRM quem rola é a lista (#dianaConteudo), não a página: só vale se a parte que rola também estiver no topo
(function(){let y0=null,dy=0,el=null,alvo=null;const pode=()=>window.scrollY<=0&&!S.crmChat&&!document.querySelector(".vdmodal,.sheet:not([hidden])");
  const noTopo=t=>{for(let e=t;e&&e!==document.body&&e.nodeType===1;e=e.parentElement)if(e.scrollTop>0)return false;return true};
  addEventListener("touchstart",e=>{if(e.touches.length!==1||!pode()||!noTopo(e.target)||(e.target.closest&&e.target.closest(".calcres"))){y0=null;return}alvo=e.target;y0=e.touches[0].clientY;dy=0},{passive:true});
  addEventListener("touchmove",e=>{if(y0===null)return;dy=e.touches[0].clientY-y0;if(dy<=0||window.scrollY>0||!noTopo(alvo)){if(el)el.style.opacity=0;return}
    if(!el){el=document.createElement("div");el.id="ptr";document.body.appendChild(el)}const p=Math.min(1,dy/90);el.style.opacity=p;el.style.transform="translate(-50%,"+Math.min(70,dy*.5)+"px) rotate("+Math.round(p*270)+"deg)";el.textContent=p>=1?"↻":"↓"},{passive:true});
  addEventListener("touchend",()=>{if(y0===null)return;const ok=dy>=90&&window.scrollY<=0&&noTopo(alvo);y0=null;alvo=null;if(el){el.style.opacity=0}if(ok)atualizaTela()},{passive:true})})();
function atualizaTela(){tique();toast("Atualizando…");try{refreshAll()}catch(_){}
  if(S.tab==="ads"){S.ads={};S.trafDia={};S.adsSug=null;S.adsIa=null;S.capi=null;loadAds(true);if(S.adsCamp)loadAdsDet(true)}
  if(S.tab==="crm"){try{crmAoVivo(true)}catch(_){}S.qd.dados={};S.qd.funis=null}
  if(S.tab==="vendas"&&S.vdPag==="pre")loadPreVenda(true);
  if(S.tab==="lideranca"&&S.lidAval)loadAval(true);
  render(true)}
addEventListener("popstate",()=>{const st=history.state||{};
  if(S.crmLead&&!st.gsFicha){S.crmLead=null;S.crmPerder=null;if(S.voltaChat&&st.gsChat)S.crmChat=S.voltaChat;S.voltaChat=null;render(true)}
  else if(S.crmChat&&!st.gsChat){S.crmChat=null;S.dc.chat=null;render(true)}
  else if(S.an&&!st.gsAdsNovo){if(S.anProg){history.pushState({gsAdsNovo:1},"",location.hash||"#ads");return}S.an=null;render(true)}
  else if(S.estLivro&&S.estLeitor&&st.gsEst!=="leitor"){estPara();S.estLeitor=false;render(true)}
  else if(S.estLivro&&!S.estLeitor&&st.gsEst!=="indice"){S.estLivro=null;render(true)}
  else if(S.traf&&!st.gsTraf){S.traf=null;render(true)}
  else if(S.vdPag&&!st.gsVdPag){S.vdPag=null;render(true)}
  else if(S.accLinha&&!st.gsAcc){S.accLinha=null;render(true)}
  else if(S.lidAval&&!st.gsAval){S.lidAval=false;render(true)}
  else if(S.adsMelhor&&!st.gsAdsMelhor){S.adsMelhor=false;render(true)}
  else if(S.adsCamp&&!st.gsAds){S.adsCamp=null;S.adsDet=null;render(true)}});
// Arrastar para o lado, como carrossel: a tela vizinha já aparece ao lado e as duas andam com o dedo.
// Passando do ponto (ou num arrasto rápido) a vizinha encaixa; senão as duas voltam.
(function(){let x0=0,y0=0,t0=0,eixo=null,dx=0,ativo=false,viz=-1,ghost=null,W=0,indA=null,indB=null;const main=()=>$("#main");
  const ignora=el=>document.querySelector(".vdlado,.vdmodal,.scanvivo")||el.closest("input:not(.hap),textarea,select,.seg,.tw,.sheet,[data-noswipe],.vdlado,.vdmodal,.scanvivo")||(()=>{for(let e=el;e&&e!==document.body;e=e.parentElement){if(e.scrollWidth>e.clientWidth+4&&/auto|scroll/.test(getComputedStyle(e).overflowX))return true}return false})();
  const posIcone=k=>{const a=document.querySelector('#tabbar [data-k="'+k+'"]');return a?a.offsetLeft:null};
  function montaVizinha(i){if(ghost)ghost.remove();ghost=null;viz=i;if(i<0||i>=BAR.length)return;
    const k=BAR[i];let html="";try{html=VIEWS[k]()}catch(_){html=""}
    const hd=document.querySelector(".apptop"),top=Math.max(main().getBoundingClientRect().top,hd?hd.getBoundingClientRect().bottom:0);ghost=document.createElement("div");ghost.className="wrap telaviz";
    ghost.style.cssText="position:fixed;left:0;right:0;top:"+Math.max(0,top)+"px;bottom:0;overflow:hidden;z-index:4;pointer-events:none;will-change:transform";
    ghost.innerHTML='<section class="view">'+html+'</section>';document.body.appendChild(ghost);ghost.scrollTop=POS[k]||0;
    indA=posIcone(S.tab);indB=posIcone(k)}
  function posiciona(d,anima,semGota){const m=main(),tr=anima?"transform .3s cubic-bezier(.25,.85,.3,1)":"none";m.style.transition=tr;m.style.transform="translateX("+d+"px)";
    if(ghost){ghost.style.transition=tr;ghost.style.transform="translateX("+(d+(viz>BAR.indexOf(S.tab)?W:-W))+"px)"}
    const ind=$(".tabind");if(!semGota&&ind&&indA!==null&&indB!==null){const p=Math.min(1,Math.abs(d)/W);ind.style.transition=anima?"transform .3s cubic-bezier(.25,.85,.3,1)":"none";const sq=Math.sin(Math.PI*p);ind.style.transform="translateX("+(indA+(indB-indA)*p)+"px) scale("+(1+.32*sq)+","+(1-.18*sq)+")"}}
  function limpa(){const m=main();m.style.transition="";m.style.transform="";m.style.visibility="";const ind=$(".tabind");if(ind)ind.style.transition="";if(ghost){ghost.remove();ghost=null}viz=-1}
  addEventListener("touchstart",e=>{if(e.touches.length!==1||!BAR.includes(S.tab)||S.crmChat||S.adsCamp||S.an||S.adsMelhor||S.traf||e.touches[0].clientX<24||ignora(e.target)||ghost||Date.now()-ultimoScroll<220){ativo=false;return}const t=e.touches[0];x0=t.clientX;y0=t.clientY;t0=Date.now();eixo=null;dx=0;ativo=true;W=innerWidth},{passive:true});
  addEventListener("touchmove",e=>{if(!ativo)return;const t=e.touches[0],ddx=t.clientX-x0,ddy=t.clientY-y0;
    // só vale arrastar de lado se o movimento for claramente horizontal; qualquer descida primeiro = rolagem
    if(!eixo){if(Math.abs(ddy)>=10&&Math.abs(ddy)>=Math.abs(ddx))eixo="y";else if(Math.abs(ddx)>=16&&Math.abs(ddx)>Math.abs(ddy)*2)eixo="x";else return;if(eixo!=="x")return}
    if(eixo!=="x")return;const i=BAR.indexOf(S.tab),alvo=ddx<0?i+1:i-1;
    if(alvo!==viz)montaVizinha(alvo);
    dx=(alvo<0||alvo>=BAR.length)?ddx*.22:ddx;posiciona(dx,false)},{passive:true});
  addEventListener("touchend",()=>{if(!ativo||eixo!=="x"){ativo=false;return}ativo=false;
    const vel=Math.abs(dx)/Math.max(1,Date.now()-t0),vai=ghost&&(Math.abs(dx)>W*.32||(vel>.5&&Math.abs(dx)>55));
    if(!vai){posiciona(0,true);setTimeout(limpa,310);return}
    const alvo=BAR[viz];tique();posiciona(dx<0?-W:W,true);
    setTimeout(()=>{const m=main();m.style.visibility="hidden";m.style.transition="none";m.style.transform="";
      S.semAnim=true;indX=indB;S.gotaChega=true;S.aposArrasto=()=>{limpa()};location.hash="#"+alvo},300)},{passive:true});
  document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("#tabbar a[data-k]");if(!a)return;const k=a.dataset.k,de=BAR.indexOf(S.tab),para=BAR.indexOf(k);
    if(de===para&&para>=0){e.preventDefault();window.scrollTo({top:0,behavior:"smooth"});return}
    if(de<0||para<0||ghost||matchMedia("(prefers-reduced-motion: reduce)").matches)return;e.preventDefault();
    W=innerWidth;montaVizinha(para);if(!ghost){location.hash="#"+k;return}
    document.querySelectorAll("#tabbar [data-k]").forEach(x=>x.setAttribute("aria-current",x===a?"page":"false"));moveInd();
    posiciona(0,false,true);main().getBoundingClientRect();if(ghost)ghost.getBoundingClientRect();posiciona(para>de?-W:W,true,true);
    setTimeout(()=>{const m=main();m.style.visibility="hidden";m.style.transition="none";m.style.transform="";S.semAnim=true;S.aposArrasto=()=>{limpa()};location.hash="#"+k},300)});
})();
// Gota chegando ou tocada de novo: tremidinha de gelatina no lugar
function gotaTreme(ind,x){if(!ind||!ind.animate)return;ind.animate([{transform:`translateX(${x}px) scale(1,1)`},{transform:`translateX(${x}px) scale(1.14,.86)`,offset:.25},{transform:`translateX(${x}px) scale(.93,1.07)`,offset:.55},{transform:`translateX(${x}px) scale(1.03,.97)`,offset:.8},{transform:`translateX(${x}px) scale(1,1)`}],{duration:460,easing:"ease-out"})}
// Bolha de vidro da barra: desliza até o ícone tocado e estica no meio do caminho, como uma gota
let indX=null;
function moveInd(){const ind=$(".tabind"),el=document.querySelector("#tabbar [aria-current=page]");if(!ind||!el||!el.offsetWidth)return;
  const x=el.offsetLeft,w=el.offsetWidth;ind.style.width=w+"px";
  const calmo=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(indX!==null&&indX!==x&&!calmo&&ind.animate)gotaAnda(ind,indX,x);
  else if(S.gotaChega&&!calmo)gotaTreme(ind,x);S.gotaChega=false;
  ind.style.transform=`translateX(${x}px)`;indX=x}
addEventListener("resize",()=>{indX=null;moveInd()});
let renderQ=false,keepScroll=false;
// Toque tátil ("tique" do iPhone) ao apertar botões, abas, atalhos e cartões
// iPhone (iOS 18+): um interruptor criado na hora, clicado e apagado, dispara o tátil do sistema (mesmo método da lib ios-haptics)
function tique(){try{if(navigator.vibrate)navigator.vibrate(10);const l=document.createElement("label");l.ariaHidden="true";l.style.display="none";
  const i=document.createElement("input");i.type="checkbox";i.setAttribute("switch","");l.appendChild(i);document.head.appendChild(l);l.click();document.head.removeChild(l)}catch(_){}}
const TOCAVEL="button,a[href],summary,label.check,label.row,input[type=checkbox],input[type=radio],select,[data-act],[data-copy],[data-k],[role=button],#srcdot";
// Toque x arrasto: se o dedo andou mais de 8 px (ou a tela rolou) desde que encostou, não é clique
const dedo={x:0,y:0,andou:false};
addEventListener("touchstart",e=>{const t=e.touches[0];if(t){dedo.x=t.clientX;dedo.y=t.clientY;dedo.andou=false}},{passive:true,capture:true});
addEventListener("touchmove",e=>{const t=e.touches[0];if(t&&(Math.abs(t.clientX-dedo.x)>8||Math.abs(t.clientY-dedo.y)>8))dedo.andou=true},{passive:true,capture:true});
addEventListener("scroll",()=>{dedo.andou=true},{passive:true,capture:true});
// Preferências de toque (Configuração): vibração, som de clique e volume — ficam no aparelho
function toqueCfg(){try{return Object.assign({vib:true,som:true,vol:.6},JSON.parse(localStorage.getItem("gsToque")||"{}"))}catch(_){return{vib:true,som:true,vol:.6}}}
let clickBuf=null;
// "tic" curtinho, como o teclado do iPhone (respeita a chave de silencioso do iPhone)
function somClique(){const c=toqueCfg();if(!c.som||!c.vol)return;try{if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();
  if(!clickBuf){const n=Math.floor(audioCtx.sampleRate*.012);clickBuf=audioCtx.createBuffer(1,n,audioCtx.sampleRate);const d=clickBuf.getChannelData(0);for(let k=0;k<n;k++)d[k]=(Math.random()*2-1)*Math.exp(-k/(n*.12))}
  const s=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();s.buffer=clickBuf;f.type="highpass";f.frequency.value=1800;g.gain.value=.9*c.vol;s.connect(f).connect(g).connect(audioCtx.destination);s.start()}catch(_){}}
document.addEventListener("click",e=>{if(!e.isTrusted||dedo.andou)return;const t=e.target;if(t&&(t.classList&&t.classList.contains("hap")||(t.closest&&t.closest(TOCAVEL))))somClique()},true);
// iOS 27 só vibra quando o DEDO aciona um interruptor de verdade: cada botão/aba/atalho/cartão/link ganha um interruptor
// invisível por cima. O toque liga o interruptor (o iPhone vibra) e o app repassa o clique para o botão de verdade.
const HAPS="#tabbar a[href],#tabbar button,#maisGrid a[href]";
function poeHap(raiz){if(!raiz||!toqueCfg().vib)return;raiz.querySelectorAll(HAPS).forEach(el=>{if(el.classList.contains("temhap")||el.closest(".telaviz"))return;
  const i=document.createElement("input");i.type="checkbox";i.setAttribute("switch","");i.className="hap";i.tabIndex=-1;i.setAttribute("aria-hidden","true");
  el.appendChild(i);el.classList.add("temhap")})}
document.addEventListener("click",e=>{const i=e.target;if(!i||!i.classList||!i.classList.contains("hap"))return;
  if(dedo.andou&&e.isTrusted){e.preventDefault();e.stopImmediatePropagation();i.blur();return}
  e.stopImmediatePropagation();i.blur();const host=i.parentElement;if(host)host.click()},true);
// tudo que dá para tocar: botões, links, abas, cartões, caixinhas, opções, listas que abrem
document.addEventListener("click",e=>{if(!e.isTrusted||(e.target.classList&&e.target.classList.contains("hap")))return;const t=e.target.closest&&e.target.closest(TOCAVEL);if(t&&!t.disabled)tique()},true);
// Hora da última rolagem: enquanto a tela rola, nada redesenha e o arrastar de lado não conta
let ultimoScroll=0;addEventListener("scroll",()=>{ultimoScroll=Date.now()},{passive:true});
// Cada tela lembra onde parou, como as abas do iPhone
const POS={};
// Paulo (29/10): toda tela abre sempre no começo (antes cada uma lembrava até onde tinha rolado)
function guardaPos(){if(!S.tab)return;POS[S.tab]=0;try{localStorage.removeItem("gsPos")}catch(_){}}
let posT=null;addEventListener("scroll",()=>{clearTimeout(posT);posT=setTimeout(guardaPos,150)},{passive:true});
addEventListener("pagehide",guardaPos);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")guardaPos()});
// o dedo na tela cancela a volta automática para a posição guardada
addEventListener("touchstart",()=>{S.alvoScroll=null},{passive:true});
function aplicaScroll(){if(S.alvoScroll==null)return;const alvo=S.alvoScroll,max=document.documentElement.scrollHeight-innerHeight;
  if(max>=alvo-2){window.scrollTo(0,alvo);S.alvoScroll=null}}
let renderAdiado=null;
// MORFA: aplica a tela nova em cima da atual mudando só o que é diferente.
// Mantém: estilo/classe colocados depois por código quando a tela nova não traz (altura da coluna, cor ajustada), valor de campo de texto, foto/vídeo/áudio com o mesmo endereço.
function morfa(a,b){
  if(a.nodeType!==b.nodeType||a.nodeName!==b.nodeName||(a.nodeType===1&&a.id!==b.id)){a.replaceWith(b);return}
  if(a.nodeType!==1){if(a.nodeValue!==b.nodeValue)a.nodeValue=b.nodeValue;return}
  // style novo apaga a cor que o corretor de contraste pôs (data-ctr): devolve a cor na hora, senão o texto fica azul-escuro ilegível
  for(const at of [...b.attributes]){if(a.getAttribute(at.name)!==at.value){a.setAttribute(at.name,at.value);if(at.name==="style"&&a.dataset.ctr){a.style.setProperty("color",a.dataset.ctr,"important");a.style.setProperty("-webkit-text-fill-color",a.dataset.ctr,"important")}}}
  for(const at of [...a.attributes]){if(!b.hasAttribute(at.name)&&!/^(style|data-ctr|data-sig|data-prk|data-pre|data-prc|data-dono|data-k)$/.test(at.name)&&at.name!=="class")a.removeAttribute(at.name)}
  if(!b.hasAttribute("class")&&a.hasAttribute("class")&&!a.className.trim())a.removeAttribute("class");
  if(/^(TEXTAREA|INPUT|SELECT)$/.test(a.nodeName)){if(a.nodeName==="SELECT"&&a.innerHTML!==b.innerHTML){a.innerHTML=b.innerHTML;a.value=b.value}return}
  if(/^(IMG|VIDEO|AUDIO|IFRAME|CANVAS|svg)$/i.test(a.nodeName))return;
  // casa cada parte pelo tipo + id + 1ª classe; conversa da lista casa pelo número dela (se subiu na lista, só é movida).
  // Uma parte que foi levada para outro lugar (ex.: abas no topo) não desalinha o resto.
  const A=[...a.childNodes],B=[...b.childNodes],usado=new Set(),porChave=new Map();
  A.forEach(x=>{const k=x.nodeType===1&&x.getAttribute("data-chat");if(k&&!porChave.has(k))porChave.set(k,x)});
  let r=0;const ancora=()=>{while(r<A.length&&usado.has(A[r]))r++;return A[r]||null};
  for(const y of B){const k=y.nodeType===1&&y.getAttribute("data-chat");let x=null;
    if(k){x=porChave.get(k)||null;if(x&&(usado.has(x)||!morfaCasa(x,y)))x=null}
    else for(let t=r,v=0;t<A.length&&v<6;t++){if(usado.has(A[t]))continue;v++;if(morfaCasa(A[t],y)){x=A[t];break}}
    const an=ancora();if(!x){a.insertBefore(y,an);continue}
    usado.add(x);if(x!==an)a.insertBefore(x,an);morfa(x,y)}
  A.forEach(x=>{if(!usado.has(x)&&x.parentNode===a)x.remove()})}
function morfaCasa(x,y){if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName)return false;if(x.nodeType!==1)return true;
  const c1=e=>(e.getAttribute("class")||"").trim().split(/\s+/)[0];return x.id===y.id&&c1(x)===c1(y)&&(x.getAttribute("data-chat")||"")===(y.getAttribute("data-chat")||"")}
// mesma ideia para trocar o conteúdo de UMA parte (lista, painel da direita) sem apagar tudo
function morfaHTML(el,html){const t=el.cloneNode(false);t.innerHTML=html;morfa(el,t)}
function render(top){if(S.qdArrastando){clearTimeout(renderAdiado);renderAdiado=setTimeout(()=>render(top),400);return}if(top!==true&&Date.now()-ultimoScroll<320){clearTimeout(renderAdiado);renderAdiado=setTimeout(()=>render(),360);return}
  if(top===true){S.alvoScroll=POS[S.tab]||0}
  if(renderQ)return;renderQ=true;requestAnimationFrame(()=>{renderQ=false;
    if(document.activeElement&&["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)&&!document.activeElement.classList.contains("hap")&&document.activeElement.closest("#main")&&!top){return}
    const h=VIEWS[S.tab](),mesmaAba=S._ultAba===S.tab,igual=top!==true&&mesmaAba&&S._ultHtml===h&&$("#main").querySelector(":scope>section.view");S._ultAba=S.tab;S._ultHtml=h;if(igual)S.anim="";else{if(typeof dScrollGuarda==="function")dScrollGuarda();const sv=$("#main").querySelector(":scope>section.view");
      // mesma tela: troca SÓ o que mudou (fotos, rolagem e texto digitado ficam; nada pisca). Tela nova: desenha do zero.
      if(typeof MP_DIANA!=="undefined"&&MP_DIANA&&mesmaAba&&sv&&!S.anim&&!S.semMorfa){const nv=document.createElement("section");nv.className="view";nv.innerHTML=h;try{morfa(sv,nv)}catch(e){$("#main").innerHTML='<section class="view">'+h+'</section>'}}
      else $("#main").innerHTML='<section class="view '+(S.anim||"")+'">'+h+'</section>';S.anim="";bind();aplicaScroll();if(typeof dScrollVolta==="function")dScrollVolta()}if(S.aposArrasto){const fn=S.aposArrasto;S.aposArrasto=null;fn()}})}
const wd=dow(TODAY);
$("#hdate").textContent="Miami Place · "+DIAS[wd]+", "+fdate(TODAY)+" de "+mesNome(TODAY);

/* ============ salvar ============ */
async function save(path,data,merge){if(!S.db){toast("Banco do app indisponível agora.");return false}
  try{const ref=S.db.doc(path);if(merge){const cur=await ref.get();if(cur.exists){await ref.update(data);return true}}await ref.set(data);return true}catch(e){toast("Não salvou: "+(e.message||e.code));return false}}
function toast(t){let el=$("#toast");if(!el){el=document.createElement("div");el.id="toast";el.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(104px + env(safe-area-inset-bottom,0px));background:#1b1c20;color:#ffffff;-webkit-text-fill-color:#ffffff;border:1px solid rgba(255,255,255,.22);box-shadow:0 8px 24px rgba(0,0,0,.35);padding:11px 18px;border-radius:14px;font-weight:700;font-size:.92rem;text-align:center;z-index:9500;width:max-content;max-width:88vw";document.body.appendChild(el)}el.textContent=t;el.hidden=false;clearTimeout(el._t);el._t=setTimeout(()=>el.hidden=true,2600)}

/* ============ componentes ============ */
function kpi(l,v,s,cls){return`<div class="card kpi ${cls||""}"><div class="l">${l}</div><div class="v">${v}</div>${s?`<div class="s">${s}</div>`:""}</div>`}
function loadingCard(t){if(MP_DIANA&&t)t=String(t).replace(/ (no|do) DataCrazy/g,"");return`<div class="empty">${t||"Buscando dados ao vivo…"}</div>`}
function srcErr(e){return e?`<div class="alert bad"><span class="ic">!</span><div><b>Não consegui buscar os dados</b>${esc(e)}</div></div>`:""}
function delta(a,b,inv){if(!b)return"";const d=(a-b)/Math.abs(b);if(Math.abs(d)<.005)return`<span class="muted small mono">=</span>`;const good=inv?d<0:d>0;return`<span class="${good?"c-good":"c-bad"} small mono">${d>0?"▲":"▼"} ${pct(Math.abs(d),0)}</span>`}
function barChart(days,meta){const W=760,H=220,l=46,r=10,t=12,b=26;const max=Math.max(meta*1.25,...days.map(d=>d[1]),1000);const bw=(W-l-r)/days.length;
  let s="";const step=max>40000?20000:max>20000?10000:5000;for(let v=0;v<=max;v+=step){const y=t+(H-t-b)*(1-v/max);s+=`<line x1="${l}" x2="${W-r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${l-6}" y="${y+4}" text-anchor="end" font-size="10.5" fill="var(--mut)" font-family="IBM Plex Mono,monospace">${v/1000}k</text>`}
  days.forEach(([d,v],i)=>{const h=(H-t-b)*v/max,x=l+i*bw+bw*.16,w=bw*.68;const hit=meta&&v>=meta;s+=`<rect x="${x}" y="${H-b-h}" width="${w}" height="${Math.max(h,1)}" rx="3" fill="${hit?"var(--acc)":"var(--mut)"}" opacity="${hit?1:.45}"><title>${fdate(d)}: ${brl(v)}</title></rect>`;
    if(days.length<=31&&(i%(days.length>16?2:1)===0||i===days.length-1))s+=`<text x="${x+w/2}" y="${H-b+15}" text-anchor="middle" font-size="10" fill="var(--mut)" font-family="IBM Plex Mono,monospace">${d.slice(8,10)}</text>`});
  if(meta){const y=t+(H-t-b)*(1-meta/max);s+=`<line x1="${l}" x2="${W-r}" y1="${y}" y2="${y}" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5"/><text x="${W-r}" y="${y-6}" text-anchor="end" font-size="11" font-weight="700" fill="var(--warn)" font-family="Archivo,sans-serif">meta do dia ${kbrl(meta)}</text>`}
  return`<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Faturamento por dia">${s}</svg></div>`}

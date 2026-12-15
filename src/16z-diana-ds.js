// ---------- DIANA · SISTEMA DE DESIGN (redesign premium: preto profundo, dourado metálico, cinza) ----------
// Paleta oficial, fonte Inter, ícones Lucide e componentes padrão (botões, cartões, campos, badges, skeleton).
// Só visual: nenhuma regra de negócio mora aqui. Vale apenas em diana.* (MP_DIANA).
const DS={bg:"#080808",bg2:"#101012",card:"#171719",elev:"#202024",borda:"#29292D",bordaCampo:"#303034",ouro:"#E5B94F",ouroClaro:"#FFD978",ouroEscuro:"#A77A25",txt:"#F5F5F5",txt2:"#929299",ok:"#22C55E",erro:"#EF4444",info:"#3B82F6",ia:"#A855F7",atencao:"#F59E0B"};
if(MP_DIANA){document.documentElement.classList.add("dds");
 for(const href of ["https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap","https://cdn.jsdelivr.net/npm/lucide-static@0.460.0/font/lucide.css"]){const l=document.createElement("link");l.rel="stylesheet";l.href=href;document.head.appendChild(l)}
 const st=document.createElement("style");st.id="dianaDS";st.textContent=`
html.dds .dshell{font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;font-feature-settings:"cv11","ss01"}
html.dds .dshell :where(button,input,select,textarea){font-family:inherit}
html.dds .dshell [class^="icon-"],html.dds .dshell [class*=" icon-"]{font-style:normal;line-height:1;display:inline-flex;align-items:center;justify-content:center}
html.dds .dshell ::-webkit-scrollbar{width:10px;height:10px}html.dds .dshell ::-webkit-scrollbar-thumb{background:#2A2A2F;border-radius:10px;border:2px solid #080808}html.dds .dshell ::-webkit-scrollbar-track{background:transparent}
html.dds .dshell :where(button,[role=button],a,[role=menuitem]){transition:background-color .16s ease,border-color .16s ease,color .16s ease,filter .16s ease,transform .1s ease}
html.dds .dshell :where(button,[role=button]):not(:disabled):hover{filter:brightness(1.1)}
html.dds .dshell :where(button,[role=button]):not(:disabled):active{transform:scale(.98)}
html.dds .dshell :where(button,[role=button],a,input,select,textarea,[tabindex]):focus-visible{outline:2px solid #E5B94F;outline-offset:2px}
html.dds .dshell :where(button):disabled{opacity:.5;cursor:not-allowed}
html.dds .dshell :is(input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea):focus{border-color:#E5B94F!important;outline:none;box-shadow:0 0 0 3px rgba(229,185,79,.14)}
html.dds .dshell ::placeholder{color:#6B6B73}
/* botões antigos (sem .dbtn): ficam no padrão "secundário" do design — o estilo do Miami Phone deixava eles brancos/azuis.
   Botão com cor própria marcada com !important no próprio botão (ex.: filtro selecionado) continua com a cor dele. */
html.dds #main .dshell button:not(.dbtn):not(.dsx1):not(.dsx2):not(.dsx3),html.dds .dshell button:not(.dbtn):not(.dsx1):not(.dsx2){background:#202024!important;background-image:none!important;color:#E4E4E7!important;-webkit-text-fill-color:#E4E4E7!important;border:1px solid #2E2E33!important;box-shadow:none!important}
html.dds #main .dshell button:not(.dbtn):not(.dsx1):not(.dsx2):not(.dsx3):hover{border-color:#3A3A40!important;background:#26262A!important}
/* campos antigos: padrão do design (fundo #101012, borda #303034, foco dourado) */
html.dds #main .dshell :is(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),select,textarea):not(.dsx1):not(.dsx2),html.dds .dshell :is(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),select,textarea):not(.dsx1){background:#101012!important;background-image:none!important;color:#F5F5F5!important;-webkit-text-fill-color:#F5F5F5!important;border:1px solid #303034!important;color-scheme:dark}
/* componentes */
html.dds .dbtn,html.dds #main .dshell button.dbtn,html.dds #main .dshell a.dbtn{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;height:44px!important;padding:0 18px!important;border-radius:12px!important;font-weight:600!important;font-size:14px!important;cursor:pointer!important;border:1px solid transparent!important;white-space:nowrap!important;text-decoration:none!important}
html.dds .dbtn.sm,html.dds #main .dshell button.dbtn.sm{height:36px!important;padding:0 13px!important;font-size:13px!important;border-radius:10px!important}
html.dds .dbtn.dpri,html.dds #main .dshell button.dbtn.dpri,html.dds #main .dshell a.dbtn.dpri{background:linear-gradient(180deg,#F0C862,#E5B94F 55%,#D4A63E)!important;color:#141006!important;-webkit-text-fill-color:#141006!important;box-shadow:0 1px 0 rgba(255,255,255,.25) inset,0 6px 18px rgba(229,185,79,.18)}
html.dds .dbtn.dsec,html.dds #main .dshell button.dbtn.dsec,html.dds #main .dshell a.dbtn.dsec{background:#202024!important;color:#F5F5F5!important;-webkit-text-fill-color:#F5F5F5!important;border-color:#2E2E33!important}
html.dds .dbtn.dsec:hover,html.dds #main .dshell button.dbtn.dsec:hover,html.dds #main .dshell a.dbtn.dsec:hover{border-color:#3A3A40!important}
html.dds .dbtn.dghost,html.dds #main .dshell button.dbtn.dghost,html.dds #main .dshell a.dbtn.dghost{background:transparent!important;color:#C4C4CC!important;-webkit-text-fill-color:#C4C4CC!important}
html.dds .dbtn.dghost:hover,html.dds #main .dshell button.dbtn.dghost:hover,html.dds #main .dshell a.dbtn.dghost:hover{background:#1A1A1D!important;color:#F5F5F5!important}
html.dds .dbtn.ddanger,html.dds #main .dshell button.dbtn.ddanger,html.dds #main .dshell a.dbtn.ddanger{background:#2A1313!important;color:#FCA5A5!important;-webkit-text-fill-color:#FCA5A5!important;border-color:#4A1D1D!important}
html.dds .dbtn.carregando,html.dds #main .dshell button.dbtn.carregando,html.dds #main .dshell a.dbtn.carregando{pointer-events:none;opacity:.8}.dbtn.carregando::after{content:"";width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:dgira .7s linear infinite}
@keyframes dgira{to{transform:rotate(360deg)}}
.dxcard{background:#171719;border:1px solid #29292D;border-radius:16px;padding:20px;box-shadow:0 1px 2px rgba(0,0,0,.35)}
.dxcard.hov{transition:border-color .18s ease,transform .18s ease}.dxcard.hov:hover{border-color:#38383E}
.dxcard h3,.dtit{margin:0;font-size:17px;font-weight:700;color:#F5F5F5;letter-spacing:-.01em;display:flex;align-items:center;gap:10px}
.dsub{color:#929299;font-size:13px}
html.dds #main .dshell input.dinput,html.dds #main .dshell select.dinput,html.dds #main .dshell textarea.dinput{background:#101012!important;background-image:none!important;color:#F5F5F5!important;-webkit-text-fill-color:#F5F5F5!important;border:1px solid #303034!important;box-shadow:none}
.dinput{width:100%;box-sizing:border-box;height:44px;background:#101012;border:1px solid #303034;color:#F5F5F5;border-radius:10px;padding:0 14px;font-size:14px}
.dbadge{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:#202024;color:#C4C4CC;border:1px solid #2E2E33}
.dbadge.ok{background:rgba(34,197,94,.12);color:#4ADE80;border-color:rgba(34,197,94,.25)}.dbadge.erro{background:rgba(239,68,68,.12);color:#F87171;border-color:rgba(239,68,68,.25)}.dbadge.ouro{background:rgba(229,185,79,.12);color:#FFD978;border-color:rgba(229,185,79,.28)}
.dico{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none;font-size:20px}
.dskel{background:linear-gradient(90deg,#18181B 0%,#222226 50%,#18181B 100%);background-size:200% 100%;animation:dskel 1.3s ease-in-out infinite;border-radius:10px}
@keyframes dskel{to{background-position:-200% 0}}
@keyframes dsobe{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.danim{animation:dsobe .28s ease both}
/* menu lateral */
.dnav{display:flex;align-items:center;gap:12px;height:40px;padding:0 12px;border-radius:10px;cursor:pointer;color:#A1A1AA;font-weight:500;font-size:13.5px;margin-bottom:2px;white-space:nowrap;overflow:hidden}
.dnav i{font-size:18px;width:20px;flex:none}
.dnav:hover{background:#1A1A1D;color:#F5F5F5}
.dnav.on{background:linear-gradient(135deg,#F2CC66,#E5B94F 60%,#C99A35);color:#141006;font-weight:650;box-shadow:0 4px 14px rgba(229,185,79,.16)}
.dside.mini .dnav{justify-content:center;padding:0}.dside.mini .dnav span,.dside.mini .dmarca-txt,.dside.mini .dplano,.dside.mini .dperf-txt{display:none!important}
.dbuscares{position:absolute;left:0;right:0;top:calc(100% + 6px);background:#171719;border:1px solid #29292D;border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.55);padding:6px;z-index:70;max-height:60vh;overflow-y:auto}
.dbuscares .it{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;cursor:pointer;font-size:13.5px;color:#E4E4E7}
.dbuscares .it:hover,.dbuscares .it.sel{background:#202024}
.dbuscares .grp{color:#6B6B73;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:8px 10px 4px}
@media (max-width:1100px){.dgrid2{grid-template-columns:1fr!important}}
@media (max-width:760px){.dkpis{grid-template-columns:1fr 1fr!important}.dbanner{padding:22px 18px!important}.dbanner-arte{opacity:.35}}
@media (max-width:420px){.dkpis{grid-template-columns:1fr!important}.dqa{grid-template-columns:1fr!important}}
`;document.head.appendChild(st)}
// ícone Lucide (fonte lucide-static)
const dIc=(n,st)=>`<i class="icon-${n}" aria-hidden="true"${st?` style="${st}"`:""}></i>`;
// mini gráfico de linha (só com dados reais; com menos de 3 pontos não desenha)
function dSpark(vals,cor){if(!vals||vals.length<3)return"";const W=78,H=34,mx=Math.max(...vals),mn=Math.min(...vals),r=mx-mn||1,x=i=>i*(W/(vals.length-1)),y=v=>H-3-(v-mn)/r*(H-8);
 const p=vals.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" "),id="sg"+Math.random().toString(36).slice(2,7);
 return`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" style="flex:none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity=".28"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></linearGradient></defs><polygon points="0,${H} ${p} ${W},${H}" fill="url(#${id})"/><polyline points="${p}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`}

// ---------- menu recolhível (lembra a escolha neste aparelho) ----------
try{S.dMini=localStorage.getItem("diana_mini")==="1"}catch(_){}
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-dmini]");if(!t)return;e.preventDefault();e.stopPropagation();S.dMini=!S.dMini;try{localStorage.setItem("diana_mini",S.dMini?"1":"0")}catch(_){}mpVai(false)},true);

// ---------- busca do topo: páginas, relatórios, automações, campanhas e contatos ----------
const DBUSCA_PAG=[["dashboard","Dashboard","house"],["tendencias","Tendências · posts em alta e temas do momento com roteiro","flame"],["metaads","Meta Ads · anúncios e qualidade dos leads","megaphone"],["instagram","Instagram · análise da semana","instagram",{aba:"analise"}],["instagram","Instagram · agenda de posts","calendar",{aba:"agenda"}],["instagram","Instagram · automações de comentário e direct","zap",{aba:"auto"}],["analise","Atendimento · painel, conversão e iPhone na troca","message-square-text"],["atendimento","Atendimento · conversas","messages-square"],["negocios","CRM · negócios","briefcase"],["fluxos","Fluxos de automação","workflow"],["recupera","Recuperar vendas","rotate-ccw"],["funis","Modelos prontos","layout-grid"],["contatos","Contatos","users"],["campanhas","Campanhas","send"],["relatorios","Relatórios","chart-column"],["integracoes","Integrações / MCP","plug"],["config","Configurações","settings"]];
const dNorm=t=>String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
let dBuscaSel=0,dBuscaItens=[];
function dBuscaContatos(){const B=S.dBuscaBase;if(B||S.dBuscaCarr||typeof dPost!=="function")return;S.dBuscaCarr=1;dPost({acao:"contatos",tipo:"todos",limite:500}).then(r=>{S.dBuscaBase=r.itens||[];const el=document.getElementById("dBusca");if(el&&el.value)dBuscaMostra(el.value)}).catch(()=>{S.dBuscaBase=[]}).finally(()=>{S.dBuscaCarr=0})}
function dBuscaMostra(q){const box=document.getElementById("dBuscaRes");if(!box)return;const n=dNorm(q).trim();if(n.length<2){box.hidden=true;return}
 dBuscaContatos();const has=t=>dNorm(t).includes(n),dig=n.replace(/\D/g,"");
 const P=DBUSCA_PAG.filter(p=>has(p[1])).slice(0,6).map(p=>({g:"Páginas e relatórios",ic:p[2],t:p[1],ir:()=>{if(p[3]&&p[3].aba)S.ig.aba=p[3].aba;S.dianaAutoId=null;S.dianaSub=p[0];if(p[0]==="atendimento"&&typeof dianaAtendimento==="function"){mpVai(false)}else mpVai(false)}}));
 const A=(S.dianaAutos||[]).filter(a=>has(a.nome)).slice(0,6).map(a=>({g:"Automações",ic:"workflow",t:a.nome,s:a.ativo?"ligada":"desligada",ir:()=>{S.dianaSub="fluxos";S.dianaAutoId=a.id;S.dianaSel=null;mpVai(false)}}));
 const Cp=(typeof dCampLista==="function"?dCampLista():[]).filter(c=>has(c.nome||c.titulo)).slice(0,4).map(c=>({g:"Campanhas",ic:"send",t:c.nome||c.titulo||"Campanha",ir:()=>{S.dianaAutoId=null;S.dianaSub="campanhas";mpVai(false)}}));
 const Ct=(S.dBuscaBase||[]).filter(c=>has(c.nome)||(dig.length>=4&&String(c.telefone||c.tel||"").replace(/\D/g,"").includes(dig))).slice(0,6).map(c=>({g:"Contatos",ic:"user",t:c.nome||c.telefone||"Contato",s:c.comprador?"cliente":"lead",ir:()=>dBuscaAbreContato(c)}));
 dBuscaItens=[...P,...A,...Cp,...Ct];dBuscaSel=0;let g="";
 box.innerHTML=dBuscaItens.length?dBuscaItens.map((x,i)=>{const cab=x.g!==g?`<div class="grp">${esc(x.g)}</div>`:"";g=x.g;return cab+`<div class="it${i===0?" sel":""}" role="option" data-dbit="${i}">${dIc(x.ic,"color:#929299;font-size:16px")}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.t)}</span>${x.s?`<span class="dbadge">${esc(x.s)}</span>`:""}</div>`}).join(""):`<div style="padding:14px;color:#929299;font-size:13px">${S.dBuscaCarr?"Procurando nos contatos…":"Nada encontrado para “"+esc(q)+"”."}</div>`;
 box.hidden=false}
const dBuscaVai=i=>{const x=dBuscaItens[i];if(!x)return;const el=document.getElementById("dBusca");if(el)el.value="";const box=document.getElementById("dBuscaRes");if(box)box.hidden=true;x.ir()};
document.addEventListener("input",e=>{if(e.target&&e.target.id==="dBusca")dBuscaMostra(e.target.value)},true);
document.addEventListener("keydown",e=>{if(!e.target||e.target.id!=="dBusca")return;const box=document.getElementById("dBuscaRes");if(!box||box.hidden)return;
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();dBuscaSel=Math.max(0,Math.min(dBuscaItens.length-1,dBuscaSel+(e.key==="ArrowDown"?1:-1)));box.querySelectorAll(".it").forEach((el,i)=>el.classList.toggle("sel",i===dBuscaSel))}
 else if(e.key==="Enter"){e.preventDefault();dBuscaVai(dBuscaSel)}else if(e.key==="Escape"){box.hidden=true}},true);
document.addEventListener("click",e=>{if(!e.target.closest)return;const it=e.target.closest("[data-dbit]");if(it){e.preventDefault();e.stopPropagation();dBuscaVai(+it.dataset.dbit);return}
 if(!e.target.closest(".dbusca")){const box=document.getElementById("dBuscaRes");if(box)box.hidden=true}},true);
// atalho: "/" foca a busca
document.addEventListener("keydown",e=>{if(e.key!=="/"||!MP_DIANA)return;const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;const el=document.getElementById("dBusca");if(el){e.preventDefault();el.focus()}});

// ---------- DIANA · ACABAMENTO PREMIUM (v509) — ideias do Magic UI e do Uiverse (MIT), feitas só com CSS ----------
// Brilho passando nos botões dourados, cartões que sobem com borda dourada, foco dourado nos campos,
// fundo com luz sutil, seleção dourada e entrada suave do menu. Respeita "reduzir movimento" do aparelho.
if(MP_DIANA){const st2=document.createElement("style");st2.id="dianaDS2";st2.textContent=`
html.dds .dshell{background-image:radial-gradient(1100px 480px at 88% -12%,rgba(229,185,79,.075),transparent 60%),radial-gradient(900px 520px at -12% 112%,rgba(168,85,247,.055),transparent 62%)!important;background-attachment:fixed!important}
html.dds ::selection{background:rgba(229,185,79,.35);color:#fff}
html.dds .dshell :where(input,select,textarea):focus,html.dds .dshell :where(input,select,textarea):focus-visible{outline:none!important;border-color:#E5B94F!important;box-shadow:0 0 0 3px rgba(229,185,79,.18)!important}
html.dds .dshell :where(button,a):focus-visible{outline:2px solid rgba(229,185,79,.7);outline-offset:2px}
html.dds .dshell button[style*="FFD978"],html.dds #main .dshell .dbtn.dpri,html.dds .dbtn.dpri{position:relative!important;overflow:hidden!important;box-shadow:0 6px 22px rgba(229,185,79,.22),inset 0 1px 0 rgba(255,255,255,.35)!important}
html.dds .dxcard,html.dds .dxcard.hov{transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}
html.dds .dxcard.hov:hover{border-color:rgba(229,185,79,.42)!important;box-shadow:0 14px 34px rgba(0,0,0,.5),0 0 0 1px rgba(229,185,79,.10)}
html.dds .dnav{transition:background .18s ease,color .18s ease,transform .18s ease}
html.dds .dnav:hover{transform:translateX(2px)}
html.dds .dnav.on{box-shadow:0 6px 20px rgba(229,185,79,.25),inset 0 1px 0 rgba(255,255,255,.3)}
html.dds .dbadge{letter-spacing:.01em}
@media (prefers-reduced-motion:no-preference){
 html.dds .dshell button[style*="FFD978"]::before,html.dds #main .dshell .dbtn.dpri::before,html.dds .dbtn.dpri::before{content:""!important;display:block!important;position:absolute!important;top:0;left:-70%;width:45%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent)!important;transform:skewX(-20deg);animation:dsBrilho 4.2s ease-in-out infinite!important;pointer-events:none}
 html.dds .dxcard.hov:hover{transform:translateY(-3px)}
 html.dds .dshell button[style*="FFD978"]:not(:disabled):hover,html.dds .dbtn.dpri:not(:disabled):hover{transform:translateY(-1px);filter:brightness(1.05)}
}
@keyframes dsBrilho{0%,68%{left:-70%}100%{left:135%}}
`;document.head.appendChild(st2)}

// 15/12/2026: clicar num contato da busca abre a CONVERSA dele (antes ia para a aba Contatos e parecia que nada acontecia)
async function dBuscaAbreContato(c){const tel=String(c.telefone||c.tel||"").replace(/\D/g,""),vaiContatos=()=>{S.dianaAutoId=null;S.dianaContab=c.comprador?"compradores":"leads";S.dianaSub="contatos";mpVai(false)};
 if(tel.length<8||typeof abreChat!=="function")return vaiContatos();
 try{if(typeof toast==="function")toast("Abrindo conversa de "+(c.nome||tel)+"…");const r=await fetch("/api/dc?op=wconvs&take=5&q="+encodeURIComponent(tel.slice(-8)),{credentials:"same-origin"}).then(x=>x.json());
  const L=(r&&r.data)||[],x=L.find(v=>String(v.tel||v.telefone||"").replace(/\D/g,"").slice(-8)===tel.slice(-8));
  if(!x||!x.id)return vaiContatos();
  S.crmSub="conversas";S.tab="crm";history.pushState({},"","#crm/conversas");if(typeof route==="function")route();abreChat({id:x.id,tel:x.tel||tel,nome:x.name||x.nome||c.nome||"",quem:x.vendedor||x.quem||"",foto:x.foto||""})}
 catch(_){vaiContatos()}}

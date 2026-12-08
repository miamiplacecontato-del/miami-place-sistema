// VISUAL DAS CONVERSAS (computador): as abas "Painel · Conversas · CRM" e "Conversas de hoje · Conversas · Quadro…" sobem para a
// linha da busca (topo) — o espaço que sobra vai todo para o WhatsApp. Cores um pouco mais claras (grafite azulado, menos preto),
// cabeçalho do cliente sem caixas vazias e barra de digitar mais bonita. Celular não muda.
function topoAbas(){const box0=document.getElementById("dTopAbas");
  if(!document.querySelector(".c3")||innerWidth<900){if(box0)box0.remove();return}
  const bu=document.querySelector("header .dbusca"),hd=bu&&bu.closest("header");if(!hd)return; // sem :has() — no Safari do Mac (14/15) ele dava erro e a tela parava aqui (08/12/2026)let box=box0;
  if(!box||box.parentElement!==hd){if(box)box.remove();box=document.createElement("div");box.id="dTopAbas";const b=hd.querySelector(".dbusca");b?b.after(box):hd.appendChild(box)}
  const grp=[...document.querySelectorAll("#dianaConteudo>div[data-noprint]")].find(x=>x.querySelector("[data-ddnav]")),ab=document.querySelector("#dianaConteudo .c3abas");
  let mudou=false;if(grp){box.querySelectorAll("div[data-noprint]").forEach(x=>x!==grp&&x.remove());if(grp.parentElement!==box){box.prepend(grp);mudou=true}}
  if(ab){box.querySelectorAll(".c3abas").forEach(x=>x!==ab&&x.remove());if(ab.parentElement!==box){box.appendChild(ab);mudou=true}}
  if(mudou&&typeof c3Marca==="function")requestAnimationFrame(()=>{try{c3Marca()}catch(_){}})}
{new MutationObserver(()=>{try{topoAbas()}catch(_){}}).observe(document.documentElement,{childList:true,subtree:true})} // na hora (antes de pintar): as abas não "pulam" para o topo um quadro depois
addEventListener("resize",()=>{try{topoAbas()}catch(_){}});
(()=>{const st=document.createElement("style");st.textContent=`@media (min-width:900px){
/* abas no topo, ao lado da busca */
#dTopAbas{display:flex;align-items:center;gap:8px;flex:1;min-width:0;margin-left:10px}
#dTopAbas>div[data-noprint]{margin:0!important;flex:none;flex-wrap:nowrap!important;gap:4px!important}
#dTopAbas>div[data-noprint] [data-ddnav]{padding:3px 9px!important;font-size:.68rem!important;white-space:nowrap}
#dTopAbas .c3abas{position:static!important;display:flex;gap:4px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;flex:0 1 auto;min-width:0;margin-left:auto!important}
#dTopAbas .c3abas button{height:26px!important;padding:0 9px!important;font-size:.68rem!important;border-radius:999px!important;white-space:nowrap;background:#1E1F2A!important;border:1px solid #30313E!important;color:#C9CAD6!important}
#dTopAbas .c3abas button.on{background:#2A2410!important;border-color:#E5B94F!important;color:#FFD978!important}
header:has(#dTopAbas) .dbusca{max-width:200px!important;flex:0 1 200px!important}
#dianaConteudo:has(.c3){padding:4px 6px 6px!important}
/* menos preto: grafite azulado, com profundidade */
body:has(.c3) .dshell,body:has(.c3) #dianaConteudo{background:#14151D!important}
body:has(.c3) header:has(.dbusca){background:linear-gradient(180deg,#1A1B25,#15161F)!important;border-bottom:1px solid #262735!important}
.c3{background:#191A24!important;border:1px solid #2A2B38!important;border-radius:14px!important;box-shadow:0 10px 30px #0006}
.c3l,.c3r{background:linear-gradient(180deg,#1C1D28,#181922)!important}.c3l{border-right:1px solid #2A2B38!important}.c3r{border-left:1px solid #2A2B38!important}
.c3st{background:#21222E!important;border-color:#2F3040!important}
.c3l .convbusca input,.c3l input[type=search]{background:#14151D!important;border-color:#2F3040!important}
.c3 .convitem{border-bottom:1px solid #23243050!important}.c3 .convitem:hover{background:#22232F!important}
.c3 .convitem.c3sel{background:linear-gradient(90deg,#2A2614,#1F2030)!important;box-shadow:inset 3px 0 0 #E5B94F!important}
.c3r .c3sec,.c3r>div>div[class]{border-color:#2C2D3A!important}
/* cabeçalho do cliente: uma faixa só, sem caixas vazias */
.c3m .chattopo{display:flex!important;align-items:center!important;gap:8px!important;padding:10px 12px!important;background:linear-gradient(180deg,#1E1F2B,#1A1B25)!important;border-bottom:1px solid #2A2B38!important;min-height:0!important}
.c3m .chattopo>button,.c3m .chattopo .chatquem{box-shadow:none!important}
.c3 .c3m .chattopo.wa button.chatquem,.c3m .chattopo .chatquem{outline:0!important;flex:1;display:flex!important;align-items:center;gap:10px;background:none!important;border:0!important;padding:0!important;margin:0!important;text-align:left;justify-content:flex-start!important;min-width:0;height:auto!important;border-radius:0!important}
.c3m .chattopo .chatquem b{font-size:.95rem!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.c3m .chattopo .crmavatar{width:36px!important;height:36px!important;min-width:36px!important;font-size:.9rem!important}
.c3m .chattopo>button:not(.chatquem){width:32px!important;height:32px!important;min-width:32px!important;padding:0!important;border-radius:50%!important;display:inline-flex!important;align-items:center;justify-content:center;background:#24253200!important;border:1px solid #30313E!important}
.c3etapas{background:#181922!important;border-bottom:1px solid #2A2B38!important;padding:6px 22px 6px 14px!important;box-sizing:border-box;max-width:100%;overflow:hidden}
html body .c3etapas{flex:0 0 auto!important}html body .c3et{flex:1 1 0!important;min-width:0!important}html body .c3et small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;display:block}html body .c3lin{flex:0 0 6px!important}
/* barra de digitar */
.c3barra{background:#181922!important;border-top:1px solid #262735!important}
.c3m .crmenvia{display:flex!important;align-items:flex-end!important;gap:8px!important;padding:8px 12px 10px!important;background:#1A1B25!important;border-top:1px solid #262735!important}
.c3m .crmenvia #chatMsg{flex:1;background:#232432!important;border:1px solid #33344A!important;border-radius:22px!important;padding:11px 16px!important;color:#F4F4F5!important;font-size:.88rem!important;line-height:1.35!important;min-height:44px!important;box-shadow:inset 0 1px 0 #ffffff08!important;resize:none}
.c3m .crmenvia #chatMsg:focus{border-color:#E5B94F!important;outline:none!important;box-shadow:0 0 0 3px #E5B94F22!important}
.c3m .crmenvia #chatMsg::placeholder{color:#7A7B8C!important}
.c3m .crmenvia>button,.c3m .crmenvia>label{width:44px!important;height:44px!important;min-width:44px!important;border-radius:50%!important;padding:0!important;display:inline-flex!important;align-items:center;justify-content:center;background:#232432!important;border:1px solid #33344A!important;color:#D4D4D8!important;flex:none;box-shadow:none!important}
.c3m .crmenvia>button:last-child{background:linear-gradient(180deg,#F2CD6B,#D9A93A)!important;border-color:#E5B94F!important;color:#111!important}
.c3m .crmenvia>button:hover,.c3m .crmenvia>label:hover{filter:brightness(1.12)}
}`;document.head.appendChild(st)})();
// reforço: o tema geral do site (html.mpsite #main button…) pinta todo botão; aqui os da tela de conversas ganham
(()=>{const P="html body #main ",st=document.createElement("style");st.textContent=`@media (min-width:900px){
${P}.c3 .c3m .chattopo button.chatquem{background:none!important;border:0!important;padding:0!important;border-radius:0!important;box-shadow:none!important}
${P}.c3 .c3m .chattopo>button:not(.chatquem){background:transparent!important;border:1px solid #30313E!important;border-radius:50%!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8}
${P}#dTopAbas .c3abas button{background:#1E1F2A!important;border:1px solid #30313E!important;color:#C9CAD6!important;-webkit-text-fill-color:#C9CAD6;border-radius:999px!important}
${P}#dTopAbas .c3abas button.on{background:#2A2410!important;border-color:#E5B94F!important;color:#FFD978!important;-webkit-text-fill-color:#FFD978}
${P}.c3 .c3m .crmenvia>button,${P}.c3 .c3m .crmenvia>label{background:#232432!important;border:1px solid #33344A!important;border-radius:50%!important;color:#D4D4D8!important;-webkit-text-fill-color:#D4D4D8}
${P}.c3 .c3m .crmenvia>button:last-child{background:linear-gradient(180deg,#F2CD6B,#D9A93A)!important;border-color:#E5B94F!important;color:#111!important;-webkit-text-fill-color:#111}}`;document.head.appendChild(st)})();
// o topo divide o espaço com outros itens que crescem: aqui só a faixa das abas cresce
(()=>{const st=document.createElement("style");st.textContent=`@media (min-width:900px){header:has(#dTopAbas)>*:not(.dbusca):not(#dTopAbas){flex:0 0 auto!important;min-width:0}header:has(#dTopAbas)>#dTopAbas{flex:1 1 0!important;width:auto!important;max-width:none!important}header:has(#dTopAbas){gap:8px!important}}`;document.head.appendChild(st)})();
// a tela de conversas não rola por trás da barra de cima (cortava a bolinha do cliente e os ícones ⭐💲): quadro sempre preso no topo
(()=>{const st=document.createElement("style");st.textContent=`@media (min-width:900px){#dianaConteudo:has(.c3){overflow:hidden!important}}`;document.head.appendChild(st)})();
{const zera=()=>{const d=document.getElementById("dianaConteudo");if(d&&d.querySelector(".c3")&&innerWidth>=900){if(d.scrollTop)d.scrollTop=0;const p=d.parentElement;if(p&&p.scrollTop)p.scrollTop=0}};
 addEventListener("scroll",zera,true);setInterval(zera,1500)}
// ---------- a lista de conversas NÃO volta para o topo quando a tela é redesenhada (abrir conversa, mensagem nova, IA) ----------
{const _rd=render;render=function(){const pega=()=>{const L=document.getElementById("convLista");if(!L)return null;return[L,L.closest(".c3l"),L.parentElement].filter(Boolean).map(x=>({sel:x.id?"#"+x.id:x.classList.contains("c3l")?".c3l":null,y:x.scrollTop})).filter(o=>o.sel&&o.y>0)};
  const antes=arguments[0]&&!(typeof c3Ativo==="function"&&c3Ativo())?null:pega(),r=_rd.apply(this,arguments);if(antes&&antes.length){const volta=()=>antes.forEach(o=>{const x=document.querySelector(o.sel);if(x&&Math.abs(x.scrollTop-o.y)>2)x.scrollTop=o.y});volta();requestAnimationFrame(()=>requestAnimationFrame(volta))}return r}}
// ---------- cores certas já no desenho (antes o ajuste automático de contraste corrigia 120 ms depois e as letras "piscavam" a cada atualização) ----------
{const st=document.createElement("style");st.textContent=`html body .c3 :is(b,strong,h3,h4):not([style*="color"]){color:#ECEAF2!important;-webkit-text-fill-color:#ECEAF2!important}
html body .c3 small:not([style*="color"]){color:#A1A1AA!important;-webkit-text-fill-color:#A1A1AA!important}
html body .c3 :is(.small.muted,span.muted):not([style*="color"]){color:#9AA3C7!important;-webkit-text-fill-color:#9AA3C7!important}
html body .c3 .wabadge{color:#062B14!important;-webkit-text-fill-color:#062B14!important}
html body .c3 .crmavatar{color:#fff!important;-webkit-text-fill-color:#fff!important}`;document.head.appendChild(st)}
// ---------- posição da lista e do painel da direita aplicada ANTES de a tela aparecer (sem "pula e volta") ----------
// Guarda a rolagem enquanto você rola; quando a tela é redesenhada, a lista nova já nasce na mesma posição (o observador roda antes da pintura).
{const POSV={};let ult={};
 document.addEventListener("scroll",e=>{const t=e.target;if(!t||t.nodeType!==1)return;if(t.id==="convLista")POSV.lista=t.scrollTop;else if(t.classList&&t.classList.contains("c3r")){POSV.dir=t.scrollTop;POSV.dirId=S.crmChat&&S.crmChat.id}},true);
 new MutationObserver(()=>{const L=document.getElementById("convLista");if(L&&L!==ult.L){ult.L=L;if(POSV.lista&&Math.abs(L.scrollTop-POSV.lista)>2)L.scrollTop=POSV.lista}
   const R=document.querySelector(".c3r");if(R&&R!==ult.R){ult.R=R;if(POSV.dir&&S.crmChat&&POSV.dirId===S.crmChat.id)R.scrollTop=POSV.dir}}).observe(document.body,{childList:true,subtree:true})}
// ---------- foto e vídeo já ocupam o espaço certo ANTES de carregar (a conversa não fica "descendo" enquanto as fotos chegam) ----------
{const st=document.createElement("style");st.textContent=`html body #chatBox .msg img[data-fotozoom]{height:260px!important;max-height:260px!important;object-fit:cover;background:#0B0D1A}
html body #chatBox video.msgvid{height:300px!important;max-height:300px!important;object-fit:contain}`;document.head.appendChild(st)}

{const st=document.createElement("style");st.textContent=`html body #chatBox .msg :is(.txt,span):not(.hora):not([style*="color"]){color:#E9EDEF!important;-webkit-text-fill-color:#E9EDEF!important}html body #chatBox .msg .hora{color:#A7B0B8!important;-webkit-text-fill-color:#A7B0B8!important}`;document.head.appendChild(st)}
// ---------- tamanhos fixos no chat: cabeçalho, etapas e caixa de mensagem não mudam de altura quando a conversa carrega ou a IA põe o texto pronto ----------
{const st=document.createElement("style");st.textContent=`html body .c3m .chattopo{flex:0 0 57px!important;height:57px!important;min-height:57px!important;box-sizing:border-box}
html body .c3m #c3Etapas,html body .c3m .c3barra{flex-shrink:0!important}
html body .c3m .crmenvia{flex:0 0 auto!important}
html body .c3m .crmenvia #chatMsg{height:66px!important;min-height:66px!important;max-height:66px!important;overflow-y:auto!important;resize:none!important}`;document.head.appendChild(st)}

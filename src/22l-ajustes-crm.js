// 04/12/2026 — AJUSTES DO VENDEDOR NO APP DIANA CRM (pedido do Paulo): sai o menu lateral (só tinha "Conversas") e entra o ⚙
// com as configurações do app da Gerência: vibração, som do clique, volume, testar o toque, atualizar o app e sair.
// Reaproveita a própria tela de Configuração da Gerência (VIEWS.config) e mostra só os cartões que valem para o vendedor.
function crmAjustesHTML(){let h="";try{h=VIEWS.config()}catch(_){h=""}
  const d=document.createElement("div");d.innerHTML=h;
  const fica=[...d.querySelectorAll(".card")].filter(c=>{const t=(c.querySelector("h3")||{}).textContent||"";return /Toque e som|^App/.test(t.trim())});
  fica.forEach(c=>c.querySelectorAll(".small.muted").forEach(x=>{x.innerHTML=x.innerHTML.replace("gerencia-sucesso.vercel.app","diana-crm.vercel.app")}));
  fica.forEach(c=>c.querySelectorAll('[data-act="backup"]').forEach(x=>x.remove()));
  const nome=esc(S.nome||"Vendedor");
  return`<div class="ajbox" role="dialog" aria-label="Ajustes"><div class="ajtopo"><b>Ajustes</b><button type="button" class="ajx" data-crmajfecha aria-label="Fechar">✕</button></div>
   <div class="card ajeu"><span class="ajav">${nome.slice(0,1).toUpperCase()}</span><div><b>${nome}</b><small>Vendedor · CRM da Miami Place</small></div></div>
   <div class="card"><h3>Teclado</h3><label class="cfgsw"><span><b>Teclado da DIANA</b><small>Teclado próprio do CRM, encaixado na tela: a caixa e os atalhos sobem junto. Desligado, volta o teclado do iPhone (com ditado e correção automática).</small></span><input type="checkbox" switch data-wkbliga ${wkbLigado()?"checked":""}></label></div>
   ${fica.map(c=>c.outerHTML).join("")}</div>`}
function crmAjustesAbre(){let o=document.getElementById("crmAj");if(!o){o=document.createElement("div");o.id="crmAj";document.body.appendChild(o)}
  o.innerHTML=crmAjustesHTML();crmAjLiga(o);o.onclick=e=>{if(e.target===o||e.target.closest("[data-crmajfecha]"))o.remove()}}
// mesmos controles da Configuração da Gerência (lá eles são ligados na tela principal; aqui, na folha)
function crmAjLiga(o){
  o.querySelectorAll("[data-cfgtoque]").forEach(i=>i.onchange=()=>{const c=toqueCfg();c[i.dataset.cfgtoque]=i.checked;try{localStorage.setItem("gsToque",JSON.stringify(c))}catch(_){}
    if(i.dataset.cfgtoque==="vib"&&!i.checked)document.querySelectorAll("input.hap").forEach(x=>{x.parentElement&&x.parentElement.classList.remove("temhap");x.remove()});
    toast(i.checked?"Ligado":"Desligado")});
  const volGrava=n=>{n=Math.max(0,Math.min(10,Math.round(n)));const c=toqueCfg();c.vol=n/10;try{localStorage.setItem("gsToque",JSON.stringify(c))}catch(_){};const r=o.querySelector("[data-cfgvol]"),t=o.querySelector("#cfgVolTxt");if(r)r.value=n;if(t)t.textContent=n*10+"%";somClique()};
  o.querySelectorAll("[data-cfgvol]").forEach(i=>{i.oninput=()=>{const t=o.querySelector("#cfgVolTxt");if(t)t.textContent=(+i.value)*10+"%"};i.onchange=()=>volGrava(+i.value)});
  o.querySelectorAll("[data-cfgvolpasso]").forEach(b=>b.onclick=()=>{const r=o.querySelector("[data-cfgvol]");volGrava((r?+r.value:Math.round(toqueCfg().vol*10))+(+b.dataset.cfgvolpasso))});
  o.querySelectorAll("[data-wkbliga]").forEach(i=>i.onchange=()=>{try{localStorage.setItem("dTeclado",i.checked?"1":"0")}catch(_){}toast(i.checked?"Teclado da DIANA ligado":"Teclado do iPhone ligado")});
  o.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{if(typeof ACT!=="undefined"&&ACT[b.dataset.act])ACT[b.dataset.act](b)})}
document.addEventListener("click",e=>{const t=e.target&&e.target.closest&&e.target.closest("[data-crmajustes]");if(!t)return;e.preventDefault();crmAjustesAbre()});

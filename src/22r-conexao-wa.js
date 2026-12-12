// 12/12/2026 — CONEXÃO DO WHATSAPP PARA OS VENDEDORES (pedido do Paulo): no app DIANA CRM (aba Início) todo vendedor vê se o
// WhatsApp da loja está conectado e, se caiu, reconecta pelo QR sem depender do Paulo. Na mesma janela: "Puxar mensagens antigas"
// (2, 7 ou 30 dias), que traz as conversas que o WhatsApp guardou e grava sem duplicar. Servidor: /api/crm op=wa (acao qr/status/hist).
// Janela própria (fora do redesenho da tela), para não piscar nem perder o QR.
S.wc={st:null,me:null,em:0,carr:false};
function wcStatus(forca){const W=S.wc;if(W.carr||(!forca&&Date.now()-W.em<60000))return;W.carr=true;
  waPost("status").then(s=>{W.st=s.erro?"ERRO":s.status||"?";W.me=s.me||null;W.em=Date.now()}).finally(()=>{W.carr=false;wcPinta();if(mpEhCrm()&&S.crmSub==="inicio"&&!S.crmChat&&!S.crmLead)render()})}
function wcCard(){wcStatus(false);const W=S.wc,ok=W.st==="WORKING",carreg=W.st==null;
  const cor=ok?"#16a34a":carreg?"#71717a":"#dc2626",txt=ok?"WhatsApp da loja conectado":carreg?"Conferindo o WhatsApp da loja…":"WhatsApp da loja DESCONECTADO";
  return `<div style="display:flex;align-items:center;gap:10px;border:1px solid ${cor}55;background:${cor}14;border-radius:12px;padding:10px 12px;margin:0 0 12px">
   <i class="fa-brands fa-whatsapp" style="font-size:1.4rem;color:${cor}"></i><div style="flex:1;min-width:0"><b style="color:${cor}">${txt}</b>${ok&&W.me?`<div class="small muted">${esc(W.me.pushName||"")} · ${esc(String(W.me.id||"").replace(/@.*/,""))}</div>`:!ok&&!carreg?`<div class="small muted">Toque em Conexão e leia o QR com o celular da loja.</div>`:""}</div>
   <button type="button" data-wcabre style="background:${ok?"transparent":"#16a34a"};color:${ok?cor:"#fff"};border:1px solid ${ok?cor:"#16a34a"};border-radius:10px;padding:8px 12px;font-weight:700;cursor:pointer;white-space:nowrap"><i class="fa-solid fa-link"></i> Conexão</button></div>`}
{const _mo=moHTML;moHTML=function(){return wcCard()+_mo()}}

// ---- janela
let wcTimer=null;const WC={qr:null,erro:"",gerando:false,hist:null,puxando:false,horas:48};
function wcFecha(){const o=document.getElementById("wcjan");if(o)o.remove();if(wcTimer){clearInterval(wcTimer);wcTimer=null}}
function wcAbre(){WC.qr=null;WC.erro="";WC.gerando=false;wcPinta(true);wcStatus(true);waPost("hist_status").then(h=>{if(h&&!h.erro){WC.hist=h;wcPinta()}})}
function wcPinta(criar){let o=document.getElementById("wcjan");if(!o&&!criar)return;
  if(!o){o=document.createElement("div");o.id="wcjan";o.style.cssText="position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px";document.body.appendChild(o)}
  const W=S.wc,ok=W.st==="WORKING",B="border-radius:10px;padding:11px 16px;font-weight:700;cursor:pointer;font-size:.92rem;border:1px solid ",h=WC.hist||{},u=h.ultimo,p=h.pendente;
  const quando=x=>new Date(x).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
  const conex=ok?`<div style="text-align:center;padding:14px 0"><div style="font-size:2.6rem">✅</div><div style="color:#4ADE80;font-weight:800;font-size:1.05rem">Conectado</div>${W.me?`<div style="color:#A1A1AA;font-size:.85rem;margin-top:4px">${esc(W.me.pushName||"")} · ${esc(String(W.me.id||"").replace(/@.*/,""))}</div>`:""}</div>`
   :`<div style="color:#d8d2ea;font-size:.85rem;margin-bottom:12px;line-height:1.5">No <b style="color:#fff">celular da loja</b>: WhatsApp → <b style="color:#fff">Configurações → Aparelhos conectados → Conectar aparelho</b> e leia o QR abaixo.</div>
    ${WC.qr?`<div style="background:#fff;border-radius:12px;padding:12px;text-align:center"><img src="${WC.qr}" style="width:250px;max-width:100%"></div><div style="text-align:center;color:#F59E0B;font-size:.82rem;margin-top:8px">⏳ Esperando a leitura… <button type="button" data-wcqr style="background:none;border:0;color:#93C5FD;text-decoration:underline;cursor:pointer;font-size:.82rem">gerar outro</button></div>`
    :`<div style="text-align:center"><button type="button" data-wcqr class="wcb wcverde" style="${B}#16803C"><i class="fa-solid fa-qrcode"></i> ${WC.gerando?"Gerando…":"Gerar QR"}</button></div>`}`;
  const hist=`<div style="border-top:1px solid #2e2a3a;margin-top:16px;padding-top:14px"><b style="color:#fff"><i class="fa-solid fa-clock-rotate-left"></i> Mensagens antigas</b>
   <div style="color:#A1A1AA;font-size:.8rem;margin:4px 0 10px">Traz para a DIANA as conversas que estão no WhatsApp da loja (sem duplicar). Depois de reconectar, as últimas 48 h já vêm sozinhas.</div>
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[[48,"2 dias"],[168,"7 dias"],[720,"30 dias"]].map(([hh,n])=>`<button type="button" data-wchoras="${hh}" class="wcb ${WC.horas===hh?"wcon":"wcoff"}" style="flex:1;${B}#3f3a4f;padding:8px">${n}</button>`).join("")}</div>
   <button type="button" data-wcpuxa ${!ok||WC.puxando?"disabled":""} class="wcb ${ok?"wcon":"wcoff"}" style="width:100%;${B}#7c3aed;opacity:${!ok?.5:1}">${WC.puxando?'<i class="fa-solid fa-spinner fa-spin"></i> Puxando… pode deixar aberto':'<i class="fa-solid fa-download"></i> Puxar mensagens antigas'}</button>
   ${!ok?`<div style="color:#A1A1AA;font-size:.78rem;margin-top:6px">Conecte o WhatsApp primeiro.</div>`:""}
   <div id="wchistres" style="color:#c4b5fd;font-size:.82rem;margin-top:8px">${WC.res||(p?`Puxada em andamento (${p.feitas} conversas até agora).`:u?`Última puxada: ${quando(u.em)} · ${u.conversas} conversas.`:"")}</div></div>`;
  o.innerHTML=`<style>#wcjan .wcb.wcon{background:#7c3aed!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border-color:#7c3aed!important}#wcjan .wcb.wcoff{background:#14121b!important;color:#d4d4d8!important;-webkit-text-fill-color:#d4d4d8!important}#wcjan .wcb.wcverde{background:#0F2A1A!important;color:#4ADE80!important;-webkit-text-fill-color:#4ADE80!important}#wcjan b{color:#fff;-webkit-text-fill-color:#fff}</style><div data-wcbox style="width:420px;max-width:94vw;max-height:90vh;overflow-y:auto;background:#1d1a26;border:1px solid #2e2a3a;border-radius:16px;padding:20px;color:#fff;box-shadow:0 20px 60px rgba(0,0,0,.6)">
   <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><b style="font-size:1.1rem"><i class="fa-brands fa-whatsapp" style="color:#25D366"></i> Conexão com a DIANA</b><button type="button" data-wcfecha style="background:none;border:0;color:#929299;cursor:pointer;font-size:1.2rem">✕</button></div>
   ${W.st==null?`<div style="text-align:center;color:#A1A1AA;padding:18px">Conferindo…</div>`:conex}
   ${WC.erro?`<div style="background:#2a1414;border:1px solid #5a2a2a;border-radius:9px;padding:9px 11px;color:#f0a0a0;font-size:.82rem;margin-top:10px">${esc(WC.erro)}</div>`:""}${hist}</div>`}
async function wcGeraQr(){if(WC.gerando)return;WC.gerando=true;WC.erro="";WC.qr=null;wcPinta();const j=await waPost("qr");WC.gerando=false;
  if(j.erro)WC.erro=j.erro;if(j.status==="WORKING"){S.wc.st="WORKING";S.wc.me=j.me;wcPinta();return}WC.qr=j.qr||null;wcPinta();if(!WC.qr)return;
  if(wcTimer)clearInterval(wcTimer);const ini=Date.now();
  wcTimer=setInterval(async()=>{if(!document.getElementById("wcjan")||Date.now()-ini>180000){clearInterval(wcTimer);wcTimer=null;return}const s=await waPost("status");
    if(s.status==="WORKING"){clearInterval(wcTimer);wcTimer=null;S.wc.st="WORKING";S.wc.me=s.me;S.wc.em=Date.now();WC.qr=null;toast("✅ WhatsApp conectado!");wcPinta();render();setTimeout(()=>wcPuxa(true,48),4000)}},3000)}
// puxa em rodadas de ~45 s até acabar (o servidor guarda onde parou)
async function wcPuxa(novo,horas){if(WC.puxando)return;WC.puxando=true;WC.res="";wcPinta();let tc=0,tm=0,n=0,r;
  try{do{r=await waPost("hist",n===0&&novo?{novo:true,horas:horas||WC.horas}:{});if(r.erro||r.ok===false&&!r.espera)throw new Error(r.erro||"não puxou");
      if(r.espera){WC.res="O WhatsApp ainda está organizando as conversas… tentando de novo.";wcPinta();await new Promise(z=>setTimeout(z,8000))}
      tc+=r.conversas||0;tm+=r.mensagens||0;n++;if(!r.acabou&&!r.nada){WC.res=`Puxando… ${tc} conversas, ${tm} mensagens até agora.`;wcPinta()}}
    while(!r.acabou&&!r.nada&&n<40&&document.getElementById("wcjan"));
    WC.res=r.acabou||r.nada?`✅ Pronto: ${tc} conversas, ${tm} mensagens trazidas.`:`Parou em ${tc} conversas; continua sozinho no servidor.`;S.dc&&(S.dc.convAt=0)}
  catch(e){WC.res="⚠️ "+(e.message||"erro")}WC.puxando=false;wcPinta()}
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("[data-wcabre],[data-wcfecha],[data-wcqr],[data-wcpuxa],[data-wchoras],#wcjan");if(!a)return;
  if(a.hasAttribute("data-wcabre")){e.preventDefault();wcAbre();return}
  if(a.id==="wcjan"){if(!e.target.closest("[data-wcbox]"))wcFecha();return}
  if(a.hasAttribute("data-wcfecha"))return wcFecha();
  if(a.hasAttribute("data-wcqr"))return wcGeraQr();
  if(a.hasAttribute("data-wchoras")){WC.horas=+a.dataset.wchoras;return wcPinta()}
  if(a.hasAttribute("data-wcpuxa")&&!a.disabled)return wcPuxa(true)},true);

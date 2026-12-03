/* RELATÓRIO DO INSTAGRAM PARA O MARKETING (03/12/2026): período × mesmo período do mês passado, em PDF e em texto para colar no grupo.
   Servidor: GET /api/ads?op=ig_relatorio (api/_igrelatorio.js). Nada é enviado sozinho: o texto é copiado ou passa pelo "Compartilhar" do celular. */
S.ig=S.ig||{};S.ig.rel=S.ig.rel||{modo:"mes",de:"",ate:"",carr:false,erro:"",d:null};
const igHojeBR=()=>new Date(Date.now()-3*36e5).toISOString().slice(0,10);
const igSomaDia=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*864e5).toISOString().slice(0,10);
function igRelPeriodo(){const r=S.ig.rel,hoje=igHojeBR();
  if(r.modo==="7")return{de:igSomaDia(hoje,-6),ate:hoje};
  if(r.modo==="custom"&&/^\d{4}-\d{2}-\d{2}$/.test(r.de||"")&&/^\d{4}-\d{2}-\d{2}$/.test(r.ate||""))return{de:r.de,ate:r.ate};
  return{de:hoje.slice(0,8)+"01",ate:hoje}}
const igRelVar=l=>{if(l.pct==null)return l.atual!=null&&l.anterior==null?"sem registro":(l.atual!=null&&l.anterior===0?"novo":"—");return(l.pct>0?"+":"")+l.pct+"%"};
const igRelBom=l=>l.pct==null?null:(l.k==="deixou"?l.pct<=0:l.pct>=0);
const igRelV=(l,v)=>v==null?"—":l.tipo==="%"?String(v).replace(".",",")+"%":(+v).toLocaleString("pt-BR");
function igRelBox(){const r=S.ig.rel,R=r.d,hoje=igHojeBR(),p=igRelPeriodo();
  const modos=[["mes","Este mês (dia 1 até hoje)"],["7","Últimos 7 dias"],["custom","Escolher datas"]].map(([k,n])=>igBtn(`data-igrelmodo="${k}"`,n,r.modo===k)).join("");
  let corpo="";
  if(r.erro)corpo=`<div style="color:#F87171;font-size:.85rem;margin-top:10px">Não gerou: ${esc(r.erro)}</div>`;
  else if(r.carr)corpo=`<div style="color:#A1A1AA;margin-top:12px"><i class="fa-solid fa-spinner fa-spin"></i> Lendo o Instagram e montando o relatório… (até 40 segundos)</div>`;
  else if(R){
    const linhas=R.linhas.filter(l=>l.atual!=null||l.anterior!=null).map(l=>{const b=igRelBom(l);return`<div style="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:6px;padding:6px 0;border-bottom:1px solid #26262C;font-size:.8rem;align-items:center"><span>${esc(l.nome)}</span><b style="text-align:right">${igRelV(l,l.atual)}</b><span style="text-align:right;color:#A1A1AA">${igRelV(l,l.anterior)}</span><b style="text-align:right;color:${b==null?"#A1A1AA":b?"#22C55E":"#EF4444"}">${igRelVar(l)}</b></div>`}).join("");
    corpo=`<div style="margin-top:14px"><div style="font-size:.78rem;color:#A1A1AA;margin-bottom:6px">📅 <b style="color:#F4F4F5">${esc(R.rotulo)}</b> × ${esc(R.rotuloAnt)} (mesmo período do mês passado)${R.porIA?"":" · análise por regras (sem IA agora)"}</div>
     ${R.destaque?`<div style="background:#221d0c;border:1px solid #3a3010;border-radius:12px;padding:10px 12px;font-size:.88rem;margin-bottom:10px">⭐ ${esc(R.destaque)}</div>`:""}
     <div style="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:6px;font-size:.68rem;color:#7A7A82;text-transform:uppercase;letter-spacing:.05em;padding-bottom:4px"><span>Métrica</span><span style="text-align:right">Agora</span><span style="text-align:right">Mês passado</span><span style="text-align:right">Variação</span></div>${linhas}
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 8px"><button type="button" class="pri" data-igrelcopia style="flex:1 1 160px;min-height:44px">📋 Copiar texto (grupo)</button><button type="button" data-igrelzap style="flex:1 1 160px;min-height:44px">💬 Enviar no WhatsApp</button><button type="button" data-igrelpdf style="flex:1 1 140px;min-height:44px">📄 Baixar PDF</button></div>
     <textarea readonly data-igreltxt style="width:100%;min-height:220px;font-size:.78rem;line-height:1.45;background:#101014;border:1px solid #29292D;border-radius:12px;color:#E4E4E7;padding:10px">${esc(R.texto)}</textarea>
     ${(R.avisos||[]).length?`<div style="font-size:.7rem;color:#A1A1AA;margin-top:6px">Avisos da Meta: ${esc(R.avisos.join(" · "))}</div>`:""}</div>`}
  return`<div style="${IGB};border-color:#3b5bdb;background:linear-gradient(180deg,#14183a,#14141a)"><div style="font-weight:800;font-size:1rem">📤 Relatório para o marketing</div>
   <div style="font-size:.8rem;color:#A1A1AA;margin:2px 0 10px">Compara com o <b>mesmo período do mês passado</b> e diz onde melhorar. Sai em PDF e em texto pronto para o grupo.</div>
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${modos}</div>
   ${r.modo==="custom"?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><label class="f" style="flex:1 1 140px;margin:0"><small>De</small><input type="date" data-igrelde value="${esc(r.de||p.de)}" max="${hoje}"></label><label class="f" style="flex:1 1 140px;margin:0"><small>Até</small><input type="date" data-igrelate value="${esc(r.ate||p.ate)}" max="${hoje}"></label></div>`:`<div style="font-size:.78rem;color:#A1A1AA;margin-bottom:10px">Período: <b style="color:#F4F4F5">${p.de.split("-").reverse().join("/")}</b> até <b style="color:#F4F4F5">${p.ate.split("-").reverse().join("/")}</b></div>`}
   <button type="button" class="pri" data-igrelgera ${r.carr?"disabled":""} style="min-height:44px;width:100%">${R?"🔄 Gerar de novo":"Gerar relatório"}</button>${corpo}</div>`}

async function igRelGera(fresca){const r=S.ig.rel;if(r.carr)return;
  if(r.modo==="custom"){const de=document.querySelector("[data-igrelde]"),ate=document.querySelector("[data-igrelate]");if(de)r.de=de.value;if(ate)r.ate=ate.value;if(!r.de||!r.ate)return toast("Escolha as duas datas")}
  const p=igRelPeriodo();r.carr=true;r.erro="";mpVai(false);
  try{const j=await fetch("/api/ads?op=ig_relatorio&de="+p.de+"&ate="+p.ate+(fresca?"&fresca=1":""),{credentials:"same-origin"}).then(async x=>{const o=await x.json().catch(()=>({}));if(!x.ok)throw new Error((o.error&&o.error.message)||"Erro "+x.status);return o});r.d=j}
  catch(e){r.erro=e.message}
  r.carr=false;mpVai(false)}

// PDF (jsPDF, o mesmo do estoque): A4, sem emoji (a fonte do PDF não tem)
async function igRelPdf(){const R=S.ig.rel.d;if(!R)return;
  await carregaLib(LIB_PDF,"jspdf");const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"}),W=210,M=16;let y=18;
  const sem=s=>String(s==null?"":s).replace(/[^\x20-\x7EÀ-ÿ]/g,"").normalize("NFC");
  const novaPag=n=>{if(y+n>284){doc.addPage();y=18}};
  const cor=(r,g,b)=>doc.setTextColor(r,g,b);
  doc.setFillColor(20,24,58);doc.rect(0,0,W,30,"F");cor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(17);doc.text("Instagram - Relatorio do marketing",M,13);
  doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text(sem("Miami Place  |  @"+R.conta.usuario+"  |  "+R.conta.seguidores.toLocaleString("pt-BR")+" seguidores"),M,21);y=40;
  cor(30,30,30);doc.setFont("helvetica","bold");doc.setFontSize(12);doc.text(sem(R.rotulo+"  x  "+R.rotuloAnt+" (mesmo periodo do mes passado)"),M,y);y+=7;
  if(R.destaque){doc.setFont("helvetica","normal");doc.setFontSize(10);const L=doc.splitTextToSize(sem(R.destaque),W-2*M-8);doc.setFillColor(255,248,225);doc.roundedRect(M,y-4,W-2*M,L.length*5+6,2,2,"F");cor(90,70,10);doc.text(L,M+4,y+1);y+=L.length*5+10}
  // tabela
  doc.setFillColor(238,240,250);doc.rect(M,y-4.5,W-2*M,7,"F");cor(60,60,90);doc.setFont("helvetica","bold");doc.setFontSize(9);
  const cx=[M+2,M+92,M+122,M+152];doc.text("Metrica",cx[0],y);doc.text("Agora",cx[1],y,{align:"right"});doc.text("Mes passado",cx[2]+14,y,{align:"right"});doc.text("Variacao",cx[3]+22,y,{align:"right"});y+=7;
  doc.setFont("helvetica","normal");doc.setFontSize(10);
  for(const l of R.linhas.filter(l=>l.atual!=null||l.anterior!=null)){novaPag(7);const b=igRelBom(l);
    cor(30,30,30);doc.text(sem(l.nome),cx[0],y);doc.setFont("helvetica","bold");doc.text(sem(igRelV(l,l.atual)),cx[1],y,{align:"right"});doc.setFont("helvetica","normal");cor(110,110,120);doc.text(sem(igRelV(l,l.anterior)),cx[2]+14,y,{align:"right"});
    if(b==null)cor(110,110,120);else if(b)cor(16,140,80);else cor(200,40,60);doc.setFont("helvetica","bold");doc.text(sem(igRelVar(l)),cx[3]+22,y,{align:"right"});doc.setFont("helvetica","normal");
    doc.setDrawColor(228,228,236);doc.line(M,y+2,W-M,y+2);y+=7}
  y+=4;
  const titulo=t=>{novaPag(14);cor(20,24,58);doc.setFont("helvetica","bold");doc.setFontSize(12);doc.text(sem(t),M,y);y+=6;doc.setFont("helvetica","normal");doc.setFontSize(10);cor(40,40,50)};
  const itens=(L,marca)=>{for(const t of L){const P=doc.splitTextToSize(sem(t),W-2*M-6);novaPag(P.length*5+2);doc.text(marca,M,y);doc.text(P,M+5,y);y+=P.length*5+2}y+=3};
  if(R.top.length){titulo("Melhores posts do periodo");for(const [i,p] of R.top.entries()){novaPag(12);doc.setFont("helvetica","bold");doc.text(sem((i+1)+". "+p.tipoNome+" de "+p.data.split("-").reverse().slice(0,2).join("/")+": "+p.reach.toLocaleString("pt-BR")+" de alcance, "+p.inter.toLocaleString("pt-BR")+" interacoes"),M,y);y+=5;doc.setFont("helvetica","normal");if(p.link){cor(40,90,200);doc.textWithLink(sem(p.link),M+4,y,{url:p.link});cor(40,40,50);y+=6}else y+=2}y+=2}
  titulo("Onde melhorar");itens(R.melhorar,"-");
  if(R.plano.length){titulo("Plano dos proximos dias");itens(R.plano,"-")}
  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);cor(140,140,150);doc.text(sem("Gerado pela DIANA em "+new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"})+"  |  hoje ainda parcial na Meta  |  pag. "+i+"/"+n),M,291)}
  const nome="Instagram Relatorio "+R.de+" a "+R.ate+".pdf",blob=doc.output("blob"),arq=new File([blob],nome,{type:"application/pdf"});
  if(navigator.canShare&&navigator.canShare({files:[arq]})){try{await navigator.share({files:[arq],title:nome})}catch(_){}}
  else{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
  toast("PDF gerado")}

document.addEventListener("click",async e=>{const t=e.target,b=t&&t.closest&&t.closest("[data-igrelmodo],[data-igrelgera],[data-igrelcopia],[data-igrelzap],[data-igrelpdf]");if(!b)return;const r=S.ig.rel;
  if(b.hasAttribute("data-igrelmodo")){r.modo=b.dataset.igrelmodo;r.d=null;r.erro="";mpVai(false);return}
  if(b.hasAttribute("data-igrelgera")){igRelGera(!!r.d);return}
  if(!r.d)return;
  if(b.hasAttribute("data-igrelcopia")){const ta=document.querySelector("[data-igreltxt]");let ok=false;try{await navigator.clipboard.writeText(r.d.texto);ok=true}catch(_){if(ta){ta.focus();ta.select();try{ok=document.execCommand("copy")}catch(_){}}}toast(ok?"✓ Texto copiado: é só colar no grupo":"Não consegui copiar: selecione o texto e copie");return}
  if(b.hasAttribute("data-igrelzap")){if(navigator.share){try{await navigator.share({text:r.d.texto})}catch(_){}}else window.open("https://wa.me/?text="+encodeURIComponent(r.d.texto),"_blank","noopener");return}
  if(b.hasAttribute("data-igrelpdf")){b.disabled=true;const tx=b.textContent;b.textContent="Gerando…";try{await igRelPdf()}catch(er){toast("Não gerou o PDF: "+er.message)}b.disabled=false;b.textContent=tx}});

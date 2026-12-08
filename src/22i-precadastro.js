/* PRÉ-CADASTRO DE FECHAMENTO (03/12/2026): o cliente responde o formulário (Nome completo, Data de nascimento, CEP e número, CPF, Telefone, Email)
   e aparece, dentro da conversa, um cartão com os dados já separados: 1 toque cadastra o cliente no Mercado Fone e outro cola o Pix do sinal. */
const PIX_SINAL="*Pix Miami Place*\n57303483000110\nCNPJ\nC. SILVA COSTA";
const PRECAD_FORM="Nome completo :\nData de nascimento:\ncep e número da casa :\nCPF:\nTelefone:\nEmail:";
S.precad=S.precad||{};
function precadLe(msgs,tel){
  const R=(msgs||[]).filter(m=>m.received&&m.body).slice(-10).map(m=>String(m.body)).join("\n"),D=s=>String(s||"").replace(/\D/g,"");
  const ult=(re,g)=>{let r="",m;const rg=new RegExp(re.source,re.flags.includes("g")?re.flags:re.flags+"g");while((m=rg.exec(R)))r=(m[g||1]||"").trim();return r};
  const d={nome:ult(/nome\s*completo\s*[:\-]\s*([^\n]+)/i),nasc:"",cep:"",numero:"",cpf:"",tel:"",email:""};
  const nasc=ult(/nascimento\s*[:\-]?\s*([^\n]+)/i),mN=(nasc||R).match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2,4})/);if(mN)d.nasc=mN[1].padStart(2,"0")+"/"+mN[2].padStart(2,"0")+"/"+(mN[3].length===2?(+mN[3]>30?"19":"20")+mN[3]:mN[3]);
  const cl=ult(/cep[^:\n]*[:\-]\s*([^\n]+)/i),mC=cl?cl.match(/(?:^|[^0-9])(\d{5})\s*-?\s*(\d{3})(?!\d)\s*[,\-]?\s*(?:n[ºo°.]*\s*)?([^\n]*)/i):R.match(/(?:^|[^0-9])(\d{5})-(\d{3})(?!\d)/);if(mC){d.cep=mC[1]+mC[2];d.numero=(mC[3]||"").replace(/^[,\s\-]+/,"").trim()}
  const cp=ult(/cpf\s*[:\-]?\s*([\d.\-\s]{11,18})/i),mP=(cp||R).match(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);if(mP)d.cpf=D(mP[0]);
  const tl=ult(/telefone\s*[:\-]?\s*([^\n]+)/i);d.tel=D(tl).slice(-11)||D(tel).slice(-11);
  if(!d.nome){const ls=R.split(/\n/).map(x=>x.trim()).filter(x=>/^[A-Za-zÀ-ÿ'. ]{5,}$/.test(x)&&x.split(/\s+/).length>=2&&!/cpf|e-?mail|cep|nascimento|telefone/i.test(x));if(ls.length)d.nome=ls[ls.length-1]}
  const mE=R.match(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/);if(mE)d.email=mE[0].toLowerCase();
  return d}
const precadOk=d=>d.cpf&&d.cpf.length===11&&(d.nome||"").trim().split(/\s+/).length>=2;
function precadHTML(C,M){
  if(!C||String(C.id).startsWith("g:")||!M||!M.length)return"";
  const st=S.precad[C.id]||(S.precad[C.id]={});
  if(st.feito===undefined&&!st._ler){st._ler=true;fetch("/api/dc?op=precad&chat="+encodeURIComponent(C.id),{credentials:"same-origin"}).then(r=>r.json()).then(j=>{if(j&&j.feito){Object.assign(st,j);/* não redesenha com o vendedor digitando (fechava o teclado): espera ele parar */const pinta=()=>{if(!S.crmChat||S.crmChat.id!==C.id)return;const a=document.activeElement;if(a&&a.id==="chatMsg"&&a.value.trim()){setTimeout(pinta,1500);return}render()};pinta()}else st.feito=false}).catch(()=>{st.feito=false})}
  if(st.feito)return`<div class="precad ok"><span>✓ <b>${esc(st.nome||"")}</b> ${st.existe?"já estava no Miami Phone":"cadastrado no Miami Phone"} (#${esc(st.id)})${st.por?" · "+esc(st.por):""}</span><button type="button" class="sm" data-pcpix>Colar Pix do sinal</button></div>`;
  const d=Object.assign(precadLe(M,C.tel||C.contactId),st.ed||{});if(!precadOk(d)&&!st.ab)return"";
  const f=(k,l,ph)=>`<label class="pcf"><small>${l}</small><input data-pcf="${k}" value="${esc(d[k]||"")}" placeholder="${ph||""}" inputmode="${/cpf|tel|cep|nasc/.test(k)?"numeric":"text"}"></label>`;
  return`<div class="precad" data-pcchat="${esc(C.id)}"><div class="pctop"><b>📋 Pré-cadastro recebido</b><span class="pcres">${esc(d.nome||"sem nome")} · CPF ${esc(d.cpf?d.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,"$1.$2.$3-$4"):"—")}</span></div>
   ${st.ab?`<div class="pcgrid">${f("nome","Nome completo")}${f("nasc","Nascimento","dd/mm/aaaa")}${f("cep","CEP")}${f("numero","Número")}${f("cpf","CPF")}${f("tel","Telefone")}${f("email","E-mail")}</div>`:""}
   <div class="pcbts"><button type="button" class="pri" data-pcsalva ${st.salvando?"disabled":""}>${st.salvando?"Cadastrando…":"✓ Cadastrar cliente"}</button><button type="button" class="sm" data-pcedita>${st.ab?"Recolher":"Conferir/editar"}</button><button type="button" class="sm" data-pcpix>Pix do sinal</button></div>${st.erro?`<div class="pcerr">${esc(st.erro)}</div>`:""}</div>`}
document.addEventListener("click",async e=>{
  const t=e.target,b=t&&t.closest&&t.closest("[data-pcsalva],[data-pcedita],[data-pcpix]");if(!b)return;const C=S.crmChat;if(!C)return;const st=S.precad[C.id]||(S.precad[C.id]={});
  if(b.hasAttribute("data-pcpix")){const ta=$("#chatMsg");if(ta){ta.value=(ta.value?ta.value+"\n":"")+PIX_SINAL;ta.dispatchEvent(new Event("input",{bubbles:true}));ta.focus();toast("Pix do sinal colado: confira e envie")}return}
  const caixa=b.closest(".precad");
  const lerCampos=()=>{const o={};caixa.querySelectorAll("[data-pcf]").forEach(i=>o[i.dataset.pcf]=i.value.trim());return o};
  if(b.hasAttribute("data-pcedita")){if(st.ab)st.ed=Object.assign(st.ed||{},lerCampos());st.ab=!st.ab;render();return}
  if(st.salvando)return;const M=S.dc.chat&&S.dc.chat.id===C.id?S.dc.chat.msgs:[],d=Object.assign(precadLe(M,C.tel||C.contactId),st.ed||{},st.ab?lerCampos():{});
  st.salvando=true;st.erro="";render();
  try{const r=await fetch("/api/dc?op=precad",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({chat:C.id},d))});const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error((j.error&&j.error.message)||"Erro "+r.status);
    Object.assign(st,j,{salvando:false,erro:""});toast(j.existe?"Esse CPF já está no Miami Phone":"✓ Cliente cadastrado no Miami Phone"+(j.aviso?" (veja o aviso)":""));if(j.aviso)console.info("aviso:",j.aviso)}
  catch(err){st.salvando=false;st.erro=err.message;st.ab=true;st.ed=d}
  render()});

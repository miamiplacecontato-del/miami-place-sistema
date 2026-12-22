/* ---- Nova venda (como a tela "Venda › Nova" do Mercado Fone): dados, itens do estoque, pagamentos, finalizar ---- */
S.vn=null;
const vnNovo=()=>({descGeral:0,cli:null,vendedorId:"",tipoVendaId:"",entrega:2,data:"",itens:[],pags:[],obs:"",status:"concluido"});
// cliente veio de anúncio (marcado pelo WhatsApp)? já escolhe "Trafego pago" no tipo de venda — o vendedor pode trocar
function vnOrigemAuto(V,pinta){const tel=V.cli&&(V.cli.tel||V.cli.telefone)||"";if(!tel||V.tipoVendaId)return;vnPost({op:"origemCliente",tel}).then(j=>{if(!j||!j.anuncio||V.tipoVendaId||!V.cli)return;const t=((S.vnOp&&S.vnOp.tipos)||[]).find(([id,n])=>/tr[aá]fego pago/i.test(n));if(!t)return;V.tipoVendaId=t[0];V.origemAuto=j.nome;toast("📣 Cliente veio do anúncio “"+j.nome+"”: tipo de venda marcado como Tráfego pago");pinta()}).catch(()=>{})}
async function vnPost(corpo){const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);if(j&&j.formasInfo)window.FORMAS_INFO=j.formasInfo;return j}
const formaParc=id=>{const f=(window.FORMAS_INFO||[]).find(x=>x.id===+id);return f?!!f.parc:[33138,34083].includes(+id)};
const formaIcone=n=>/PIX/i.test(n)?"fa-qrcode":/DINHEIRO/i.test(n)?"fa-money-bill":/BOLETO/i.test(n)?"fa-barcode":/LINK/i.test(n)?"fa-link":/TROCA|APARELHO/i.test(n)?"fa-mobile-screen":/TRANSF|TED|CONTA/i.test(n)?"fa-building-columns":"fa-credit-card";
/* editar venda pelo app: os dados da venda (produtos e pagamentos continuam no Mercado Fone) */
function vdEditaFecha(){const d=document.getElementById("vdEdita");if(d)d.remove()}
async function vdEditaAbre(id){toast("Abrindo a venda…");try{
  const[o,v]=await Promise.all([S.vnOp?Promise.resolve(S.vnOp):vnPost({op:"vendaOpcoes"}),fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"venda",id})}).then(r=>r.json())]);
  S.vnOp=o;if(v.error)throw new Error(v.error.message);const V=v.venda;if(!V)throw new Error("Venda não achada no banco");
  const ach=(L,n)=>{const x=L.find(y=>String(y[1]).toUpperCase()===String(n||"").toUpperCase());return x?String(x[0]):""};
  const f={id,st:V.status,vendedorId:ach(o.vendedores,V.vendedor),tipoVendaId:ach(o.tipos,V.tipo_venda),tipoEntregaId:/entrega/i.test(V.entrega||"")?"1":"2",dataVenda:(V.data||"").slice(0,16),observacao:V.observacao||""};f.ini=Object.assign({},f);
  const sel=(k,L,atual)=>`<select data-vdec="${k}">${f[k]?"":`<option value="" selected>${esc(atual||"—")} (fora da lista)</option>`}${L.map(([x,n])=>`<option value="${x}"${String(f[k])===String(x)?" selected":""}>${esc(n)}</option>`).join("")}</select>`;
  vdEditaFecha();const d=document.createElement("div");d.className="vdmodal";d.id="vdEdita";d._f=f;
  d.innerHTML=`<div class="vdmbox vdedbox"><div class="row sp"><h3 style="margin:0">Editar venda ${id}</h3><button type="button" class="ghost sm" data-vdefecha>Fechar</button></div>
   <div class="small muted" style="margin:6px 0 12px">${esc(V.cliente_nome||"")} · produtos e pagamentos ficam como estão.</div>
   ${V.status==="cancelada"?`<div class="alert warn"><div>Esta venda já está cancelada.</div></div>`:`
   <label class="f">Vendedor${sel("vendedorId",o.vendedores,V.vendedor)}</label>
   <label class="f">Origem da venda${sel("tipoVendaId",o.tipos,V.tipo_venda)}</label>
   <label class="f">Entrega<select data-vdec="tipoEntregaId"><option value="2"${f.tipoEntregaId==="2"?" selected":""}>Retirada</option><option value="1"${f.tipoEntregaId==="1"?" selected":""}>Entrega</option></select></label>
   <label class="f">Data da venda<input type="datetime-local" data-vdec="dataVenda" value="${esc(f.dataVenda)}"></label>
   <label class="f">Observação<textarea data-vdec="observacao" rows="3">${esc(f.observacao)}</textarea></label>
   <button type="button" class="pri" data-vdesalva style="width:100%;margin-top:6px">Salvar</button>
   <button type="button" class="ghost vdecanc" data-vdecanc style="width:100%;margin-top:14px">Cancelar a venda</button>`}</div>`;
  document.body.appendChild(d)}catch(e){toast("Não abriu: "+e.message)}}
async function vdDepois(){try{await fetch("/api/crm?op=cron&sync=1",{credentials:"same-origin"})}catch(_){}try{loadHist(true)}catch(_){}try{loadVendas(true,true)}catch(_){}try{loadFluxo(true)}catch(_){}}
["input","change"].forEach(t=>document.addEventListener(t,e=>{const c=e.target.closest&&e.target.closest("[data-vdec]");const d=document.getElementById("vdEdita");if(c&&d)d._f[c.dataset.vdec]=c.value},true));
document.addEventListener("click",async e=>{const t=e.target;if(!t.closest)return;
  const ab=t.closest("[data-vdedita]");if(ab){e.preventDefault();e.stopPropagation();location.href="/?mpsite&volta=1&editar="+(+ab.dataset.vdedita);return}
  const d=document.getElementById("vdEdita");if(!d)return;
  if(t===d||t.closest("[data-vdefecha]")){e.preventDefault();vdEditaFecha();return}
  const f=d._f,sv=t.closest("[data-vdesalva]"),cc=t.closest("[data-vdecanc]");
  if(sv){e.preventDefault();const mud={};for(const k of ["vendedorId","tipoVendaId","tipoEntregaId","dataVenda","observacao"]){if(String(f[k])===String(f.ini[k]))continue;if(/Id$/.test(k)&&!f[k])continue;mud[k]=/Id$/.test(k)?+f[k]:f[k]}
    if(!Object.keys(mud).length){toast("Nada mudou");return}
    sv.disabled=true;sv.textContent="Salvando…";try{const j=await vnPost({op:"vendaEditar",id:f.id,status:f.st,mud});tique();toast("✓ Deu tudo certo: venda "+f.id+" salva");vdEditaFecha();if(j.aviso)console.info("aviso:",j.aviso);vdDepois()}catch(er){sv.disabled=false;sv.textContent="Salvar";alert("Não salvou:\n\n"+er.message)}return}
  if(cc){e.preventDefault();if(!cc.dataset.ok){cc.dataset.ok="1";cc.textContent="Toque de novo para cancelar";cc.classList.add("vdeconf");return}
    cc.disabled=true;cc.textContent="Cancelando…";try{const j=await vnPost({op:"vendaCancelar",id:f.id});tique();toast("✓ Deu tudo certo: venda "+f.id+" cancelada");vdEditaFecha();if(j.aviso)console.info("aviso:",j.aviso);vdDepois()}catch(er){cc.disabled=false;cc.textContent="Cancelar a venda";alert("Não cancelou:\n\n"+er.message)}}},true);

function vnView(){return`<div class="row"><button class="ghost sm" data-act="vdPagFecha">‹ Vendas</button></div><div class="vh"><div><div class="eyebrow">Venda › Nova</div><h2>Nova venda</h2></div></div><div id="vnova"><div class="card">${loadingCard("Abrindo…")}</div></div>`}
const UFS="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
// Todos os campos que a ligação com o Mercado Fone consegue gravar. Categoria, origem, gênero, tags, crédito e arquivos não têm campo nela.
function vnCliForm(V){const C=V.nc=V.nc||{tipoCliente:"Pessoa Física"},val=k=>esc(C[k]||""),pj=C.tipoCliente==="Pessoa Jurídica",c=(rot,k,attr="",est="")=>`<label class="f" style="${est}">${rot}<input data-vnc="${k}" value="${val(k)}" ${attr}></label>`;
  return`<div class="item vncliform"><h4>Identificação</h4>
   <div class="row vnpar"><label class="f">Tipo<select data-vnc="tipoCliente">${["Pessoa Física","Pessoa Jurídica"].map(t=>`<option ${C.tipoCliente===t?"selected":""}>${t}</option>`).join("")}</select></label>${c(pj?"CNPJ":"CPF","cpfCnpj",'inputmode="numeric"')}</div>
   ${c(pj?"Razão social *":"Nome completo *","nome",'autocapitalize="words"')}
   ${pj?c("Inscrição estadual","ie",'inputmode="numeric"'):`<div class="row vnpar">${c("Data de nascimento","dataNascimento",'type="date"')}${c("Profissão","profissao")}</div>`}
   <h4>Contato</h4>
   <div class="row">${c("Telefone com DDD *","telefone",'inputmode="tel"')}${c("Telefone alternativo","telefoneSecundario",'inputmode="tel"')}</div>
   <div class="row">${c("E-mail","email",'type="email" autocapitalize="none"')}${c("Instagram","instagram",'autocapitalize="none"')}</div>
   <h4>Endereço</h4>
   <div class="row" style="align-items:flex-end">${c("CEP","cep",'inputmode="numeric" maxlength="9"')}<button type="button" class="sm" data-vn="buscacep" style="flex:none">🔎 Buscar</button></div>
   ${c("Rua","rua")}
   <div class="row">${c("Número","numero",'','flex:0 0 34%')}${c("Complemento","complemento")}</div>
   ${c("Bairro","bairro")}
   <div class="row">${c("Cidade","cidade")}<label class="f" style="flex:0 0 34%">Estado<select data-vnc="estado"><option value="">—</option>${UFS.map(u=>`<option ${C.estado===u?"selected":""}>${u}</option>`).join("")}</select></label></div>
   <h4>Observações</h4><textarea data-vnc="observacao" rows="2">${val("observacao")}</textarea>
   <button type="button" class="pri sm" data-vn="salvacli">Cadastrar cliente</button></div>`}
async function vnApPreenche(){const cat=S.pdCat||await pdApCat()||{},poe=(k,L,rot)=>{const e=document.querySelector('[data-vna="'+k+'"]');if(!e||e.dataset.ok)return;e.dataset.ok="1";e.innerHTML='<option value="">'+rot+'</option>'+(L||[]).map(o=>'<option>'+esc(o)+'</option>').join("")+'<option value="__novo">+ Adicionar outro</option>';e.onchange=()=>{const n=document.querySelector('[data-vna="'+k+'N"]');if(n){n.hidden=e.value!=="__novo";if(!n.hidden)n.focus()}}};poe("modelo",cat.modelos,"Modelo *");poe("cor",cat.cores,"Cor")}
async function vnMonta(box){if(S.vnFeita){const f=S.vnFeita;box.innerHTML=`<div class="card"><h3>✓ Venda salva</h3><div class="small">Venda nº <b>${f.id}</b> · ${brl(f.total)} gravada no Mercado Fone${f.pre?" como pré-venda":""}. Confira no Mercado Fone se ficou do jeito certo.</div>${f.pre?`<button type="button" class="pri" data-encomenda="${f.id}" style="margin-top:10px;width:100%">📦 Comprovante de encomenda</button>`:""}<button type="button" class="pri" data-recibo="${f.id}" style="margin-top:10px;width:100%">Gerar PDF com a garantia</button><button type="button" class="pri" data-vnoutra style="margin-top:10px">+ Fazer outra venda</button></div>`;box.querySelector("[data-vnoutra]").onclick=()=>{S.vnFeita=null;S.vn=vnNovo();vnMonta(box)};return}if(!S.vn)S.vn=vnNovo();const V=S.vn;
  if(!S.vnOp){try{S.vnOp=await vnPost({op:"vendaOpcoes"})}catch(e){box.innerHTML='<div class="card">'+srcErr(e.message)+"</div>";return}}
  const O=S.vnOp,opt=(L,sel,ph)=>`<option value="">${ph||"Selecionar"}</option>`+L.map(([id,n])=>`<option value="${id}" ${+sel===id?"selected":""}>${esc(n)}</option>`).join("");
  const tot=()=>{const bruto=V.itens.reduce((s,i)=>s+Math.max(0,i.valor*i.q-(i.desc||0)),0),dg=Math.min(bruto,+V.descGeral||0),p=bruto-dg,g=V.pags.reduce((s,x)=>s+x.valor,0);return{p,g,dg,s:Math.round((p-g)*100)/100}};
  const ehParc=id=>formaParc(id);
  const pinta=()=>{const t=tot(),disp=(S.estoque||[]).filter(x=>!x.excluido&&x.disponibilidade==="Disponível para venda"&&(+x.quantidade||0)>0);
    box.innerHTML=`<div class="vntot"><div><span>Produtos</span><b>${brl(t.p)}</b></div><div><span>Pagamentos</span><b>${brl(t.g)}</b></div><div class="${Math.abs(t.s)<.01?"c-good":"c-bad"}"><span>Saldo</span><b>${brl(t.s)}</b></div></div>
     <div class="card"><h3>Dados da venda</h3>
      <div class="f"><span>Cliente *</span>${V.cli?`<div class="vncli"><b>${esc(V.cli.nome)}</b><span class="small muted">${esc(V.cli.tel?fone(V.cli.tel):"")}</span><button type="button" class="ghost sm" data-vn="tirarcli">trocar</button></div>`:`<input data-vnq="cli" type="search" placeholder="Buscar por nome ou telefone" autocomplete="off"><div data-vnres="cli"></div><button type="button" class="ghost sm" data-vn="novocli" style="align-self:flex-start">+ Cliente novo</button>${V.ncAberto?vnCliForm(V):""}`}</div>
      <div class="row" style="gap:8px"><label class="f" style="flex:1">Vendedor *<select data-vnf="vendedorId">${opt(O.vendedores,V.vendedorId)}</select></label><label class="f" style="flex:1">Tipo de venda *<select data-vnf="tipoVendaId">${opt(O.tipos,V.tipoVendaId)}</select>${V.origemAuto?`<small style="color:#2f7cf6">📣 veio do anúncio “${esc(V.origemAuto)}”</small>`:""}</label></div>
      <div class="row" style="gap:8px"><label class="f" style="flex:1;min-width:0">Data da venda<input type="datetime-local" data-vnf="data" value="${esc(V.data)}" style="width:100%;min-width:0"></label><label class="f" style="flex:1;min-width:0">Entrega<select data-vnf="entrega">${opt(O.entregas,V.entrega,"Retirada")}</select></label></div></div>
     <div class="card"><h3>Itens da venda</h3>
      <input data-vnq="prod" type="search" placeholder="🔎 Buscar no estoque: modelo, IMEI, capa, película…" autocomplete="off"><div data-vnres="prod"></div>
      ${V.itens.map((i,k)=>`<div class="item vnit"><div class="row sp"><b>${esc(i.nome)}</b><button type="button" class="ghost sm" data-vnrm="i${k}">✕</button></div>
        <div class="row" style="gap:6px"><label class="f" style="flex:0 0 70px">Qtd<input inputmode="numeric" data-vni="${k}|q" value="${i.q}"></label><label class="f" style="flex:1">Valor (R$)<input inputmode="decimal" data-vni="${k}|valor" value="${String(i.valor).replace(".",",")}"></label><label class="f" style="flex:1">Desconto<input inputmode="decimal" data-vni="${k}|desc" value="${i.desc?String(i.desc).replace(".",","):""}" placeholder="0"></label></div>
        <div class="small muted">custo ${brl(i.custo*i.q)} · lucro ${brl(i.valor*i.q-(i.desc||0)-i.custo*i.q)}${i.desc>=i.valor*i.q&&i.valor?" · 🎁 brinde":""}</div></div>`).join("")||'<div class="small muted">Nenhum produto ainda. Busque acima e toque para adicionar.</div>'}</div>
     <div class="card"><h3>Pagamento</h3>
      <div class="row" style="gap:8px"><label class="f" style="flex:1.4;min-width:0">Forma<select data-vnp="forma">${opt(O.formas,"")}</select></label><label class="f" style="flex:0 0 74px" data-vnparc hidden>Parcelas<select data-vnp="parc">${[...Array(21)].map((_,k)=>`<option>${k+1}</option>`).join("")}</select></label></div>
      <div class="row" style="gap:8px"><label class="f" style="flex:1;min-width:0">Valor<input data-vnp="valor" inputmode="decimal" placeholder="${t.s>0?String(t.s).replace(".",","):"0"}"></label><label class="f" style="flex:1;min-width:0">Desconto (R$)<input data-vndesc inputmode="decimal" placeholder="0" value="${V.descGeral?String(V.descGeral).replace(".",","):""}"></label></div>
      <div data-vnap hidden class="card" style="margin:0;padding:10px;display:grid;gap:6px"><b>📱 Aparelho na troca</b><select data-vna="modelo"><option value="">Modelo *</option></select><input data-vna="modeloN" hidden placeholder="Digite o modelo *"><input data-vna="serial" placeholder="Número de série *" autocapitalize="characters"><input data-vna="imei" inputmode="numeric" placeholder="IMEI"><div class="row" style="gap:6px"><select data-vna="cap" style="flex:1;min-width:0"><option value="">Capacidade</option>${AP_GB.map(g=>`<option>${g}</option>`).join("")}</select><select data-vna="cor" style="flex:1;min-width:0"><option value="">Cor</option></select></div><input data-vna="corN" hidden placeholder="Digite a cor"><input data-vna="bat" inputmode="numeric" placeholder="Bateria %"></div>
      <input data-vnp="det" placeholder="Detalhes (opcional) — ex.: troca iPhone 11 do cliente">
      <button type="button" class="sm" data-vn="addpag" style="align-self:flex-start">+ Adicionar pagamento</button>
      ${V.pags.map((p,k)=>`<div class="item row sp"><span><b>${esc(p.nome)}</b>${p.parcela?" · "+p.parcela+"x":""}${p.detalhes?` <span class="small muted">${esc(p.detalhes)}</span>`:""}</span><span class="row" style="gap:6px"><b class="mono">${brl(p.valor)}</b><button type="button" class="ghost sm" data-vnrm="p${k}">✕</button></span></div>`).join("")}</div>
     <div class="card"><label class="f">Observação<textarea data-vnf="obs" rows="2" placeholder="opcional">${esc(V.obs)}</textarea></label>
      <div class="estcats"><button type="button" data-vnst="concluido" aria-pressed="${V.status==="concluido"}">✅ Venda concluída</button><button type="button" data-vnst="orcamento" aria-pressed="${V.status==="orcamento"}">🧾 Pré-venda (orçamento)</button></div>
      <button type="button" class="pri" data-vn="finalizar" style="width:100%;margin-top:8px">✔ Finalizar venda</button></div>`;
    liga(disp)};
  const liga=disp=>{const $=s=>box.querySelector(s);
    box.querySelectorAll("[data-vnf]").forEach(el=>el.onchange=el.oninput=()=>{V[el.dataset.vnf]=el.value});
    box.querySelectorAll("[data-vnst]").forEach(b=>b.onclick=()=>{V.status=b.dataset.vnst;pinta()});
    box.querySelectorAll("[data-vni]").forEach(el=>el.onchange=()=>{const[k,c]=el.dataset.vni.split("|"),v=+String(el.value).replace(/\./g,"").replace(",",".")||0;V.itens[+k][c]=c==="q"?Math.max(1,Math.round(v)):v;pinta()});
    box.querySelectorAll("[data-vnrm]").forEach(b=>b.onclick=()=>{const t=b.dataset.vnrm;(t[0]==="i"?V.itens:V.pags).splice(+t.slice(1),1);pinta()});
    {const dd=$("[data-vndesc]");if(dd)dd.onchange=()=>{V.descGeral=Math.max(0,+String(dd.value).replace(/\./g,"").replace(",",".")||0);pinta()}}
    const fp=$('[data-vnp="forma"]');if(fp)fp.onchange=()=>{$("[data-vnparc]").hidden=!ehParc(fp.value);const n=$("[data-vnap]");if(n){n.hidden=+fp.value!==25414;if(!n.hidden)vnApPreenche()}};
    // cliente novo: guarda o que foi digitado (a tela redesenha ao adicionar item ou pagamento)
    box.querySelectorAll("[data-vnc]").forEach(el=>el.oninput=el.onchange=()=>{(V.nc=V.nc||{})[el.dataset.vnc]=el.value;if(el.dataset.vnc==="cep"&&el.value.replace(/\D/g,"").length===8)vnCep(false);if(el.dataset.vnc==="tipoCliente")pinta()});
    const vnCep=async avisa=>{const c=((V.nc||{}).cep||"").replace(/\D/g,"");if(c.length!==8){if(avisa)alert("O CEP tem 8 números.");return}
      try{const r=await fetch("https://viacep.com.br/ws/"+c+"/json/"),j=await r.json();if(j.erro)throw 0;Object.assign(V.nc,{rua:j.logradouro||V.nc.rua||"",bairro:j.bairro||V.nc.bairro||"",cidade:j.localidade||"",estado:j.uf||"",ibge:j.ibge||""});pinta();const nr=$('[data-vnc="numero"]');if(nr)nr.focus()}catch(_){if(avisa)alert("Não achei esse CEP. Preencha o endereço à mão.")}};
    // produto do estoque
    const qp=$('[data-vnq="prod"]');if(qp)qp.oninput=()=>{const P=normNome(qp.value).split(" ").filter(Boolean),R=P.length?disp.filter(x=>P.every(p=>normNome((x.descricao||"")+" "+(x.aparelhoDescricao||"")+" "+(x.imei||"")).includes(p))).slice(0,8):[];
      $('[data-vnres="prod"]').innerHTML=R.map(x=>`<button type="button" class="vnopc" data-vnadd="${x.id}"><b>${esc((x.descricao||x.aparelhoDescricao||"").replace(/^\d+ - /,"").slice(0,90))}</b><small>${brl(+x.valorVenda||0)} · ${+x.quantidade||0} no estoque</small></button>`).join("")+(qp.value.trim().length>=3&&!R.length?`<div class="small muted" style="margin:6px 0">Não achei no estoque.</div><button type="button" class="sm" data-vncria>+ Criar "${esc(qp.value.trim())}"</button>`:"");
      {const cr=box.querySelector("[data-vncria]");if(cr)cr.onclick=()=>prodNovoAbre({nome:qp.value.trim(),aoCriar:x=>{V.itens.push({produtoId:x.id,nome:(x.descricao||x.aparelhoDescricao||"").replace(/^\d+ - /,"").slice(0,90),q:1,valor:+x.valorVenda||0,desc:0,custo:+x.valorCusto||0});pinta()}})}
      box.querySelectorAll("[data-vnadd]").forEach(b=>b.onclick=()=>{const x=disp.find(z=>z.id==b.dataset.vnadd);if(!x)return;if(V.itens.some(i=>i.produtoId===x.id&&x.imei))return toast("Esse aparelho já está na venda");
        V.itens.push({produtoId:x.id,nome:(x.descricao||x.aparelhoDescricao||"").replace(/^\d+ - /,"").slice(0,90),q:1,valor:+x.valorVenda||0,desc:0,custo:+x.valorCusto||0});tique();pinta()})};
    // cliente
    const qc=$('[data-vnq="cli"]');let tc=null;if(qc)qc.oninput=()=>{clearTimeout(tc);const q=qc.value.trim();if(q.length<3){$('[data-vnres="cli"]').innerHTML="";return}
      tc=setTimeout(async()=>{$('[data-vnres="cli"]').innerHTML='<div class="small muted">buscando…</div>';try{const L=await vnPost({op:"clienteBusca",q});
        $('[data-vnres="cli"]').innerHTML=L.map(c=>`<button type="button" class="vnopc" data-vncli="${c.id}"><b>${esc(c.nome)}</b><small>${esc(c.tel?fone(c.tel):"")}</small></button>`).join("")||'<div class="small muted">Não achei. Use "+ Cliente novo".</div>';
        box.querySelectorAll("[data-vncli]").forEach(b=>b.onclick=()=>{const c=L.find(z=>z.id==b.dataset.vncli);V.cli=c;tique();pinta();vnOrigemAuto(V,pinta)})}catch(e){$('[data-vnres="cli"]').innerHTML=srcErr(e.message)}},450)};
    box.querySelectorAll("[data-vn]").forEach(b=>b.onclick=async()=>{const a=b.dataset.vn;
      if(a==="tirarcli"){V.cli=null;pinta()}
      if(a==="novocli"){V.ncAberto=!V.ncAberto;pinta()}
      if(a==="buscacep")vnCep(true);
      if(a==="salvacli"){const C=V.nc||{};if((C.nome||"").trim().length<3)return alert("Coloque o nome do cliente.");if((C.telefone||"").replace(/\D/g,"").length<10)return alert("Coloque o telefone com DDD.");b.disabled=true;b.textContent="Cadastrando…";try{const j=await vnPost({op:"clienteNovo",...C});V.cli={id:j.id,nome:j.nome,tel:j.tel};V.nc={};V.ncAberto=false;toast("✓ Deu tudo certo: cliente cadastrado");pinta();if(j.aviso)console.info("aviso:",j.aviso)}catch(e){b.disabled=false;b.textContent="Cadastrar cliente";alert(e.message)}}
      if(a==="addpag"){const f=$('[data-vnp="forma"]').value,vt=$('[data-vnp="valor"]').value,t=tot(),v=vt?+String(vt).replace(/\./g,"").replace(",","."):t.s;if(!f)return alert("Escolha a forma de pagamento");if(!(v>0))return alert("Coloque o valor");
        let aparelho=null;if(+f===25414){const c=k=>($('[data-vna="'+k+'"]').value||"").trim(),esc2=k=>c(k)==="__novo"?c(k+"N"):c(k);if(!esc2("modelo"))return alert("Aparelho na troca: coloque o modelo.");if(c("serial").length<5)return alert("Aparelho na troca: coloque o número de série.");aparelho={modelo:esc2("modelo"),serial:c("serial").toUpperCase(),imei:c("imei"),cap:c("cap"),cor:esc2("cor"),bat:c("bat")};if(S.pdCat){if(!S.pdCat.modelos.includes(aparelho.modelo))S.pdCat.modelos.push(aparelho.modelo);if(aparelho.cor&&!S.pdCat.cores.includes(aparelho.cor))S.pdCat.cores.push(aparelho.cor)}}V.pags.push({formaPagamentoId:+f,nome:(O.formas.find(x=>x[0]===+f)||[])[1]||"",valor:Math.round(v*100)/100,parcela:ehParc(f)?$('[data-vnp="parc"]').value:null,detalhes:$('[data-vnp="det"]').value.trim()||(aparelho?aparelho.modelo+" série "+aparelho.serial:""),aparelho});pinta()}
      if(a==="finalizar"){const t=tot();if(!V.cli)return alert("Escolha o cliente");if(!V.vendedorId)return alert("Escolha o vendedor");if(!V.tipoVendaId)return alert("Escolha o tipo de venda");if(!V.itens.length)return alert("Adicione pelo menos um produto");
        if(V.status==="concluido"&&Math.abs(t.s)>.01)return alert("O saldo precisa ficar zerado: pagamentos "+brl(t.g)+" × produtos "+brl(t.p));
        
        b.disabled=true;b.textContent="Salvando no Mercado Fone…";
        try{const r=await vnPost({op:"vendaCriar",clienteId:V.cli.id,vendedorId:+V.vendedorId,tipoVendaId:+V.tipoVendaId,tipoEntregaId:+V.entrega||2,dataVenda:V.data,observacao:V.obs,status:V.status,
            itens:(()=>{let r=t.dg;const L=V.itens.map(i=>({i,d:i.desc||0}));L.slice().sort((a,b)=>(b.i.valor*b.i.q-b.d)-(a.i.valor*a.i.q-a.d)).forEach(x=>{const u=Math.min(r,Math.max(0,x.i.valor*x.i.q-x.d));x.d=Math.round((x.d+u)*100)/100;r=Math.round((r-u)*100)/100});return L.map(({i,d})=>({produtoId:i.produtoId,quantidade:i.q,valorCliente:i.valor,valorUnitario:i.valor,desconto:d}))})(),pagamentos:V.pags.map(p=>({formaPagamentoId:p.formaPagamentoId,valor:p.valor,parcela:p.parcela,detalhes:p.detalhes})),clienteNome:V.cli.nome,aparelhos:V.pags.filter(p=>p.aparelho).map(p=>({...p.aparelho,valor:p.valor}))});
          tique();toast("✓ Venda nº "+r.id+(MP_SITE?(r.editada?" atualizada":" salva no Miami Phone"):" salva no Mercado Fone"));if(!MP_SITE)vdDepois();if(S.mp)fetch("/api/crm?op=cron&sync=1",{credentials:"same-origin"}).finally(()=>{S.mp.dados={};if(S.tab==="mp"&&document.getElementById("mpCorpo"))mpPinta()});S.vnFeita={id:r.id,total:r.total,pre:V.status==="orcamento"};S.vn=null;try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}if(typeof loadVendas==="function")loadVendas(true,true);if(V.status==="orcamento")loadPreVenda(true);
          box.innerHTML=`<div class="card"><h3>✓ Venda salva</h3><div class="small">Venda nº <b>${r.id}</b> · ${brl(r.total)} ${MP_SITE?(r.editada?"atualizada no Miami Phone.":"salva no Miami Phone. O estoque baixou aqui e no Mercado Fone."):"gravada no Mercado Fone. Confira no Mercado Fone se ficou do jeito certo."}</div>${V.status==="orcamento"?`<button type="button" class="pri" data-encomenda="${r.id}" style="margin-top:10px;width:100%">📦 Comprovante de encomenda</button>`:""}<button type="button" class="pri" data-recibo="${r.id}" style="margin-top:10px;width:100%">Gerar PDF com a garantia</button><button type="button" class="pri" data-vn="outra" style="margin-top:10px">+ Fazer outra venda</button></div>`;box.querySelector('[data-vn="outra"]').onclick=()=>{S.vn=vnNovo();pinta()}}
        catch(e){b.disabled=false;b.textContent="✔ Finalizar venda";alert("Não salvou:\n\n"+e.message)}}})};
  pinta()}
/* ---- Vendas: menu lateral (☰) com Pré-vendas, Clientes e atalhos ---- */
function vdMenu(){const o=document.createElement("div");o.className="vdlado";const pv=(S.pv||[]).length;
  o.innerHTML=`<nav class="vdladobox"><div class="row sp"><b>Vendas</b><button type="button" class="ghost sm" data-fecha>✕</button></div>
   ${[["nova","➕","Nova venda","lançar no Mercado Fone"],["pre","🧾","Pré-vendas",pv?pv+" abertas":"orçamentos salvos"],["clientes","👥","Clientes","quem comprou e o quê"],["#atencao","⚠️","Lucro baixo","vendas abaixo do esperado"],["#comissoes","💸","Comissões","comissão do mês"],["#caixa","💰","Caixa (retorno)","dinheiro × troca"],["traf","📊","Controle de tráfego","vendas que vieram de anúncio"],["#calc","🧮","Calculadora","venda e troca"]].filter(([k])=>!mpEhVendApp()||!["#caixa","traf"].includes(k)).map(([k,i,n,s])=>`<button type="button" class="vdladoit" data-vdir="${k}"><span>${i}</span><span><b>${n}</b><small>${s}</small></span></button>`).join("")}</nav>`;
  document.body.appendChild(o);requestAnimationFrame(()=>o.classList.add("aberto"));
  const fecha=()=>{const bx=o.querySelector(".vdladobox");bx.style.transition="";bx.style.transform="";o.classList.remove("aberto");setTimeout(()=>o.remove(),250)};
  {const bx=o.querySelector(".vdladobox");let x0=null,y0=0,dx=0,horiz=null;
   o.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0;horiz=null},{passive:true});
   o.addEventListener("touchmove",e=>{if(x0===null)return;const ddx=e.touches[0].clientX-x0,ddy=e.touches[0].clientY-y0;if(horiz===null&&(Math.abs(ddx)>8||Math.abs(ddy)>8))horiz=Math.abs(ddx)>Math.abs(ddy);
     if(!horiz)return;e.preventDefault();dx=Math.max(0,ddx);bx.style.transition="none";bx.style.transform="translateX("+dx+"px)";o.style.background="rgba(3,5,20,"+(.55*Math.max(0,1-dx/bx.offsetWidth))+")"},{passive:false});
   o.addEventListener("touchend",()=>{if(x0===null)return;x0=null;if(!horiz)return;bx.style.transition="";o.style.background="";if(dx>70){o.classList.remove("aberto");bx.style.transform="translateX(100%)";setTimeout(()=>o.remove(),250)}else bx.style.transform=""})}
  o.onclick=e=>{const it=e.target.closest("[data-vdir]");if(it){fecha();const k=it.dataset.vdir;
      if(k==="pre"||k==="clientes"||k==="nova"){S.vdPag=k;history.pushState({gsVdPag:1},"",location.hash||"#vendas");window.scrollTo(0,0);if(k==="pre")loadPreVenda(true);render(true)}
      else if(k==="traf"){location.hash="#ads";setTimeout(()=>ACT.trafAbre(),300)}else location.hash=k;return}
    if(e.target===o||e.target.closest("[data-fecha]"))fecha()}}
function vdPreView(){return`<div class="row"><button class="ghost sm" data-act="vdPagFecha">‹ Vendas</button></div><div class="vh"><div><div class="eyebrow">Vendas · pré-vendas</div><h2>Orçamentos salvos no Mercado Fone</h2></div></div>
  ${S.pvErr?srcErr(S.pvErr):!S.pv?loadingCard("Buscando as pré-vendas…"):S.pv.length?`<div class="grid g3">${kpi("Em aberto",S.pv.length)}${kpi("Valor",kbrl(S.pv.reduce((a,v)=>a+(+v.totalVenda||0),0)))}${kpi("Paradas há +7 dias",S.pv.filter(v=>daysBetween((v.dataVenda||TODAY).slice(0,10),TODAY)>7).length)}</div>`+
   S.pv.map(v=>{const d=(v.dataVenda||"").slice(0,10),dd=d?daysBetween(d,TODAY):0;return`<div class="card"><div class="row sp"><b>${esc(v.clienteNome||"—")}</b><b>${brl(+v.totalVenda||0)}</b></div><div class="small muted">${d?fdate(d):"—"} · <span class="${dd>7?"c-bad":""}">${dd} dia${dd===1?"":"s"}</span> · ${esc(vnome(v.vendedorNome||""))}</div><div class="small">${esc((v.itens||[]).map(i=>(i.quantidade>1?i.quantidade+"× ":"")+i.produtoNome).join(", "))}</div></div>`}).join(""):'<div class="empty">Nenhuma pré-venda aberta no Mercado Fone agora.</div>'}
  <div class="small muted" style="margin:6px 4px 12px">Pré-venda parada há mais de 7 dias: ligar e fechar, ou cancelar no sistema.</div>`}
function vdClientesView(){if(!S.vendas)return loadingCard();const G={};
  S.vendas.filter(r=>r.st==="concluido"&&!/consumidor/i.test(r.cliente||"")).forEach(r=>{const k=r.cid||r.cliente;if(!k)return;const c=G[k]||(G[k]={nome:r.cliente,vendas:{},total:0,lucro:0,iph:[],ult:"",vend:r.vend});
    const v=c.vendas[r.vid]||(c.vendas[r.vid]={dia:r.dia,itens:[],total:0});if(!r.brinde)v.itens.push(titCase(r.nome));v.total+=r.total;c.total+=r.total;c.lucro+=r.lucro;if(r.iph)c.iph.push(titCase(r.nome));if(r.dia>c.ult){c.ult=r.dia;c.vend=r.vend}});
  const b=semAcento(S.vdCliBusca||""),ord=S.vdCliOrd||"ult";
  const L=Object.values(G).filter(c=>!b||semAcento(c.nome).includes(b)).sort((x,y)=>ord==="valor"?y.total-x.total:ord==="vezes"?Object.keys(y.vendas).length-Object.keys(x.vendas).length:(x.ult<y.ult?1:-1));
  return`<div class="row"><button class="ghost sm" data-act="vdPagFecha">‹ Vendas</button></div><div class="vh"><div><div class="eyebrow">Vendas · clientes</div><h2>Quem comprou na loja</h2></div></div>
   <input id="vdCliBusca" placeholder="Buscar cliente pelo nome" value="${esc(S.vdCliBusca||"")}" style="width:100%;box-sizing:border-box;margin-bottom:8px">
   <div class="estcats">${[["ult","Mais recentes"],["valor","Quem mais gastou"],["vezes","Mais compras"]].map(([k,n])=>`<button type="button" data-vdcliord="${k}" aria-pressed="${k===ord}">${n}</button>`).join("")}</div>
   <div class="small muted" style="margin:0 4px 8px">${L.length} clientes desde ${fdate(S.histPag?HIST_DE:HIST_INI)}</div>
   ${L.slice(0,150).map(c=>{const V=Object.values(c.vendas).sort((x,y)=>x.dia<y.dia?1:-1);return`<details class="card"><summary><div class="row sp"><b>${esc(c.nome)}</b><b>${kbrl(c.total)}</b></div><div class="small muted">${V.length} compra${V.length===1?"":"s"} · última ${fdate(c.ult)} · ${esc(vnome(c.vend))}${c.iph.length?" · 📱 "+esc(c.iph[0]):""}</div></summary>
     ${V.map(v=>`<div class="item"><div class="row sp"><b>${fdate(v.dia)}</b><span>${brl(v.total)}</span></div><span class="small">${esc(v.itens.join(" + "))}</span></div>`).join("")}</details>`}).join("")}`}

/* ============ CAIXA (retorno em dinheiro de cada venda) ============ */
// Mesma conta da planilha "RETORNO": quanto de cada venda virou dinheiro e quanto virou aparelho de troca.
// Formas de pagamento vêm do fluxo de caixa do Mercado Fone (só as ~100 últimas linhas), então cada leitura é guardada no aparelho (caixa/pagamentos).
// Meses antigos vêm da planilha "operação miami" (/api/caixa).
S.cxMes=TODAY.slice(0,7);S.cxF="todas";S.cxPag=null;S.cxHist=null;S.fluxoErr=null;S.fluxoAt=null;
// Taxa do cartão: o Mercado Fone desconta a tabela antiga (12x = 91,01%) e não desconta nada no "CARTÃO DE CREDITO".
// O caixa usa a tabela atual da planilha (aba CALCULO DE VENDA/DESCONTO). Índice = parcelas. Débito entra como 1x, igual a planilha faz.
const TX_MF=[.9925,.9731,.9606,.9554,.9502,.9451,.9401,.9349,.9301,.9249,.9201,.9151,.9101,.8461,.8399,.8335,.8269,.82,.8542,.8064,.80,.7936];
const TX_REAL=[.9864,.9686,.9462,.9389,.9316,.9244,.9173,.9102,.9032,.8963,.8895,.8827,.8761,.8461,.8399,.8335,.8269,.82,.8128,.8064,.80,.7936];
// Pelo quanto o Mercado Fone descontou, descobre em quantas vezes foi parcelado (a maquininha parcela até 21x)
// Tabela nova da maquininha (Ton, acima de R$ 80 mil), para vendas de novembro/2026 em diante: posição 0 = débito, depois 1x a 21x
const TX_NOVA=[0.9926,0.9732,0.9607,0.9555,0.9503,0.9452,0.9402,0.935,0.9302,0.925,0.9202,0.9152,0.9102,0.8802,0.8754,0.8704,0.8652,0.8599,0.8542,0.8478,0.8414,0.835],TX_NOVA_DESDE="2026-11-01";
function parcelasMF(ratio){let n=1,d=9;for(let i=1;i<=21;i++){const e=Math.abs(TX_MF[i]-ratio);if(e<d){d=e;n=i}}return n}
// Vendas que não entram na conta do caixa: as do botão "ignorar" + as que o Paulo mandou tirar (Kahuê, 21/10)
const CX_IGN_PAD=["8633543"];
// Vendas lançadas como APARELHO no Mercado Fone que na verdade foram PIX (Paulo confirmou: Israel, 11/10, sem iPhone na troca)
const CX_SEM_TROCA=["8482113"];
function cxIgn(){const c=S.cfg||{};const s=new Set([...(c.cxIgnorar||[]),...CX_IGN_PAD].map(String));(c.cxContar||[]).concat(CX_SEM_TROCA).forEach(v=>s.delete(String(v)));return s}
function formaCx(f){f=(f||"").toUpperCase();if(f.includes("APARELHO"))return"troca";if(f.includes("PIX"))return"pix";if(f.includes("DINHEIRO"))return"din";if(f.includes("DEBITO")||f.includes("DÉBITO"))return"deb";if(f.includes("PARCELAMENTO"))return"parc";if(f.includes("CREDITO")||f.includes("CRÉDITO"))return"cc";return"outro"}
async function loadFluxo(fresh){if(!S.mcp)return;
  try{const r=await S.mcp.callTool(MF,"Consultar_FluxoCaixa",{input:JSON.stringify({page:1,limit:1000})},{cache:{staleTime:fresh?0:240000,gcTime:604800000,refresh:!!fresh}});
    const p=parsePayload(r);const it=(p&&p.data&&p.data.itens)||(p&&p.itens)||[];const by={},dMin=it.map(x=>String(x.dataTransacao||"").slice(0,10)).filter(Boolean).sort()[0]||"";
    it.forEach(x=>{const m=/Venda #(\d+)/.exec(x.observacao||"");if(!m||x.origem!=="Vendas")return;const v=by[m[1]]||(by[m[1]]={v:2,pix:0,din:0,deb:0,cc:0,parc:0,troca:0,outro:0,dia:x.dataTransacao});v[formaCx(x.formaPagamentoDescricao)]+=+x.valor||0;if(String(x.dataTransacao||"").slice(0,10)===dMin)v.parcial=1});
    S.fluxoErr=null;S.fluxoAt=Date.now();mergePag(by)}
  catch(e){S.fluxoErr=errText(e,"Mercado Fone (fluxo de caixa)");render()}}
const sumPag=v=>v?v.pix+v.din+v.deb+(v.cc||0)+(v.parc||0)+(v.cred||0)+v.troca+v.outro:0;
let pagPend=null;
// Junta a leitura nova com o que já estava guardado; só troca uma venda se a leitura nova estiver mais completa (ou se a guardada for do formato antigo)
function mergePag(by){pagPend=Object.assign(pagPend||{},by);if(!S.db||S.cxPag===null){render();return}
  const cur=Object.assign({},S.cxPag);let mud=false;
  for(const[k,v]of Object.entries(pagPend)){const o=cur[k];if(!o||o.v!==2||(Math.abs(sumPag(o)-sumPag(v))>0.5&&(sumPag(v)>=sumPag(o)||!v.parcial))){const{parcial,...nv}=v;cur[k]=nv;mud=true}}
  pagPend=null;S.cxPag=cur;if(mud)S.db.doc("caixa/pagamentos").set(cur).catch(()=>{});render()}
async function loadCxHist(){try{const r=await fetch("/api/caixa",{credentials:"same-origin"});S.cxHist=r.ok?((await r.json()).meses||{}):{}}catch(_){S.cxHist={}}render()}
// Recalcula a venda com a taxa da planilha a partir das formas de pagamento do Mercado Fone
function cxTaxa(v,p){if(CX_SEM_TROCA.includes(String(v.vid))&&p.troca)p=Object.assign({},p,{pix:p.pix+p.troca,troca:0});const parcL=(p.parc||0)+(p.cred||0),cc=p.cc||0;
  const outros=p.pix+p.din+p.deb+p.troca+p.outro+cc;let parcB=v.bruto-outros;if(parcL>0&&parcB<parcL)parcB=parcL;
  const n=parcL>0?parcelasMF(parcL/parcB):0,ncc=v.iph?12:1;
  v.parcelas=parcL>0?n:cc>0?ncc:0;
  // valor cheio do parcelado = o que o Mercado Fone lançou ÷ a taxa antiga dele; depois aplica a taxa da planilha
  const nova=(v.dia||"")>=TX_NOVA_DESDE,TX=nova?TX_NOVA:TX_REAL,deb=p.deb*(nova?TX_NOVA[0]:TX_REAL[1]),cart=(parcL>0?parcL/TX_MF[n]*TX[n]:0)+cc*TX[ncc];
  v.hora=p.pix+p.din+p.outro+deb;v.cartao=cart;v.troca=p.troca;v.liq=v.hora+v.cartao+v.troca;v.lucro=v.liq-v.custo;v.fonte="sistema"}
// Uma linha por venda do mês: do sistema (com a forma de pagamento guardada) ou da planilha
// O app usa a MESMA conta do Miami Phone (servidor: taxa pelas parcelas reais, troca, custo, lucro). A conta antiga daqui só vale sem internet.
S.rtSrv=S.rtSrv||{};
function rtSrvCarrega(m){if(!/^\d{4}-\d\d$/.test(m))return;const c=S.rtSrv[m];if(c&&(c.carr||Date.now()-(c.em||0)<5*60000))return;S.rtSrv[m]=Object.assign({},c||{},{carr:true});
 fetch("/api/crm",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"mp",v:"retorno",mes:m})}).then(r=>r.json()).then(j=>{if(j.error||!Array.isArray(j.itens))throw new Error("sem retorno");S.rtSrv[m]={em:Date.now(),it:j.itens}}).catch(()=>{S.rtSrv[m]={em:Date.now(),erro:1,it:c&&c.it}}).finally(()=>render())}
function rtSrvAplica(m,L){if(m+"-01"<HIST_INI)return L; // meses antigos: vale a planilha, como antes
 const c=S.rtSrv[m];if(!c||Date.now()-(c.em||0)>5*60000)rtSrvCarrega(m);const it=c&&c.it;if(!it)return L;const by={},vis=new Set();it.forEach(x=>{by[String(x.id)]=x});
 const num=x=>({liq:+x.liquido||0,troca:+x.troca||0,hora:+x.hora||0,cartao:Math.max(0,(+x.liquido||0)-(+x.hora||0)-(+x.troca||0)),custo:+x.custo||0,lucro:+x.lucro||0,parcelas:+x.parcelas||0,fonte:x.semPag?"sem":"sistema"});
 L.forEach(v=>{const x=by[String(v.vid)];if(!x)return;vis.add(String(v.vid));Object.assign(v,num(x));if(x.vendedor)v.vend=vnome(String(x.vendedor).toUpperCase())}); // 16/12: vale o vendedor do Miami Phone (trocado no site), igual ao Relatório do vendedor
 // vendas que o app ainda não tinha (ex.: feitas no site do Miami Phone) entram também
 it.forEach(x=>{if(vis.has(String(x.id)))return;L.push(Object.assign({vid:x.id,dia:String(x.data||"").slice(0,10),vend:vnome(String(x.vendedor||"").toUpperCase()),cli:x.cliente||"",bruto:+x.cobrado||0,iph:(+x.custo||0)>=1000,itens:[],prods:[],desc:0},num(x)))});
 return L.sort((a,b)=>a.dia<b.dia?1:-1)}
function cxVendasTodas(m){return rtSrvAplica(m,cxVendasTodas0(m))}
function cxVendasTodas0(m){const hist=((S.cxHist||{})[m])||[];const hv={};hist.forEach(h=>hv[h.vid]=h);
  const antigo=m+"-01"<HIST_INI,live=S.vendas&&(!antigo||S.histPag);
  const daPlanilha=(v,h)=>Object.assign(v,{liq:h.liq,custo:h.custo,lucro:h.lucro,troca:h.troca,hora:Math.min(h.pix,h.ret),cartao:Math.max(0,h.ret-Math.min(h.pix,h.ret)),parcelas:h.parc||0,fonte:"planilha"});
  if(!live)return hist.map(h=>daPlanilha({vid:h.vid,dia:h.dia,vend:vnome((h.vend||"").toUpperCase()),cli:h.cli,iph:h.custo>=1000},h)).sort((a,b)=>a.dia<b.dia?1:-1);
  const g={};rowsBetween(m+"-01",monthEnd(m+"-01"),r=>r.st==="concluido").forEach(r=>{const v=g[r.vid]||(g[r.vid]={vid:r.vid,dia:r.dia,vend:vnome(r.vend),cli:r.cliente,liq:0,bruto:0,custo:0,lucro:0,lucroMF:0,desc:0,iph:false,itens:[],prods:[]});v.liq+=r.total;v.desc+=r.desc||0;v.bruto+=r.pago;v.custo+=r.custo;v.lucro+=r.lucro;v.lucroMF+=r.lucro;if(r.iph){v.iph=true;v.itens.push((r.nome+" "+r.gb).trim())}if(/^IPAD/i.test(r.tipo||""))v.ipad=true;
    if(r.cid)v.cid=r.cid;
    v.prods.push({tipo:r.tipo,nome:r.nome,gb:r.gb,cor:r.cor,estado:r.estado,imei:r.imei,sn:r.sn,pago:r.pago,iph:r.iph,n:(r.iph?r.nome+" "+r.gb+(r.estado?" · "+r.estado.toLowerCase():""):titCase(r.nome||r.tipo||"Produto")).replace(/\s+/g," ").trim(),q:r.q,total:r.total,custo:r.custo,brinde:r.brinde,desc:r.desc||0})});
  // mês antigo: a planilha continua valendo no que ela tem; o banco completa o resto
  if(antigo)hist.forEach(h=>{if(!g[h.vid])g[h.vid]={vid:h.vid,dia:h.dia,vend:vnome((h.vend||"").toUpperCase()),cli:h.cli,iph:h.custo>=1000}});
  return Object.values(g).map(v=>{const p=(S.cxPag||{})[v.vid]||(pagPend||{})[v.vid],h=hv[v.vid],hp=(S.histPag||{})[v.vid];
    if(antigo&&h)daPlanilha(v,h);
    else if(p)cxTaxa(v,p);
    else if(h)daPlanilha(v,h);
    else if(hp)cxTaxa(v,hp);
    else{v.troca=0;v.hora=0;v.cartao=0;v.fonte="sem"}
    if(v.fonte==="sem"&&S.vliq&&S.vliq[v.vid]!=null){v.liq=S.vliq[v.vid];if(S.vluc&&S.vluc[v.vid]!=null)v.lucro=S.vluc[v.vid]}
    return v}).sort((a,b)=>a.dia<b.dia?1:-1)}
function cxVendas(m){const ig=cxIgn();return cxVendasTodas(m).filter(v=>!ig.has(String(v.vid)))}
function cxCalc(vs){const t={n:vs.length,liq:0,custo:0,lucro:0,troca:0,hora:0,cartao:0,nTroca:0,sem:0};
  vs.forEach(v=>{v.ret=v.liq-v.troca;v.bal=v.ret-v.custo;t.liq+=v.liq;t.custo+=v.custo;t.lucro+=v.lucro;t.troca+=v.troca;if(v.fonte==="sem")t.sem++;else{t.hora+=v.hora;t.cartao+=v.cartao}if(v.troca>0)t.nTroca++});
  t.ret=t.liq-t.troca;t.bal=t.ret-t.custo;return t}
function cxMeses(){const s=new Set(Object.keys(S.cxHist||{}));if(S.vendas)for(let d=S.histPag?HIST_DE:HIST_INI;d<=TODAY;d=addMonths(d,1))s.add(d.slice(0,7));return[...s].sort()}
// seletor: a data é um botão; ao tocar abre um leque com os anos e os meses
function mesesSeg(meses,m,attr,semAno){const anos=[...new Set(meses.map(x=>x.slice(0,4)))].reverse(),ehAno=/^ano:/.test(m),nome=ehAno?"Ano de "+m.slice(4):mesNome(m+"-01")+" de "+m.slice(0,4);
  return`<div class="mesleque${S.mesLeque?" aberto":""}"><h2 class="mesh"><button type="button" class="mesbtn" data-mesleque aria-expanded="${!!S.mesLeque}">${esc(nome[0].toUpperCase()+nome.slice(1))}<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></h2>
   <div class="mespop">${anos.map(a=>`<div class="mesano"><div class="mesanot"><b>${a}</b>${semAno?"":`<button type="button" data-${attr}="ano:${a}" aria-pressed="${m==="ano:"+a}">Ano todo</button>`}</div><div class="mesgrid">${meses.filter(x=>x.startsWith(a)).map(x=>`<button type="button" data-${attr}="${x}" aria-pressed="${x===m}">${mesNome(x+"-01").slice(0,3)}</button>`).join("")}</div></div>`).join("")}</div></div>`}
document.addEventListener("click",e=>{const t=e.target;if(!t.closest)return;
  if(t.closest("[data-mesleque]")){e.preventDefault();e.stopPropagation();S.mesLeque=!S.mesLeque;const c=t.closest(".mesleque");c.classList.toggle("aberto",S.mesLeque);c.querySelector(".mesbtn").setAttribute("aria-expanded",S.mesLeque);return}
  if(!S.mesLeque)return;
  if(t.closest(".mespop")&&!t.closest("button"))return;
  S.mesLeque=false;document.querySelectorAll(".mesleque.aberto").forEach(c=>{c.classList.remove("aberto");c.querySelector(".mesbtn").setAttribute("aria-expanded","false")})},true);
function cxHoje(){return cxCalc(cxVendas(TODAY.slice(0,7)).filter(v=>v.dia===TODAY))}
const sinal=v=>(v<0?"− ":"+ ")+kbrl(Math.abs(v));
VIEWS.caixa=()=>{if(!S.vendas&&!S.cxHist)return srcErr(S.vendasErr)+loadingCard();
  const meses=cxMeses();if(!meses.length)return srcErr(S.vendasErr)+loadingCard();
  const ano=/^ano:\d{4}$/.test(S.cxMes||"")?S.cxMes.slice(4):null,m=ano?S.cxMes:meses.includes(S.cxMes)?S.cxMes:meses[meses.length-1];const cur=m===TODAY.slice(0,7);
  const vs=ano?meses.filter(x=>x.startsWith(ano)).flatMap(x=>cxVendas(x)):cxVendas(m),t=cxCalc(vs);const nome=ano?"Ano de "+ano:mesNome(m+"-01");
  const pTroca=t.liq?t.troca/t.liq:0,pHora=t.liq?t.hora/t.liq:0,pCart=t.liq?t.cartao/t.liq:0,semV=Math.max(0,t.liq-t.troca-t.hora-t.cartao),pSem=t.liq?semV/t.liq:0;
  const neg=t.bal<0;
  const ig=cxIgn(),ignoradas=(ano?meses.filter(x=>x.startsWith(ano)).flatMap(x=>cxVendasTodas(x)):cxVendasTodas(m)).filter(v=>ig.has(String(v.vid)));
  const F=S.cxF,lista=vs.filter(v=>F==="troca"?v.troca>0:F==="neg"?v.bal<0:F==="iph"?v.iph:true);
  const vends=[...new Set(vs.map(v=>v.vend))].map(n=>[n,cxCalc(vs.filter(v=>v.vend===n))]).sort((a,b)=>b[1].liq-a[1].liq);
  const E=(S.estoque||[]).filter(x=>!/ASSIST/i.test(x.tipoProdutoDescricao||""));
  const cst=f=>E.filter(f).reduce((a,x)=>a+(+x.valorCusto||0)*(+x.quantidade||1),0);
  const aparelho=x=>!x.snAcessorio&&!x.snPeca&&!x.snServico;
  const eVenda=cst(x=>aparelho(x)&&x.disponibilidade==="Disponível para venda"),eLab=cst(x=>aparelho(x)&&/labor/i.test(x.disponibilidade||"")),eAcc=cst(x=>x.snAcessorio);
  let acum=0;const hist=meses.map(mm=>{const x=cxCalc(cxVendas(mm));acum+=x.bal;return[mm,x,acum]});
  const H=cur?cxHoje():null;
  const corBal=v=>v<0?"c-bad":"c-good";
  return`<div class="vh"><div><div class="eyebrow">Caixa · quanto das vendas virou dinheiro</div></div>
   ${mesesSeg(meses,m,"cxmes")}</div>
  ${srcErr(S.vendasErr)}${S.fluxoErr&&cur?`<div class="alert warn"><span class="ic">!</span><div><b>Formas de pagamento indisponíveis agora</b>${esc(S.fluxoErr)} Uso o que já estava guardado no aparelho.</div></div>`:""}
  <div class="card" style="border-left:4px solid ${neg?"var(--bad)":"var(--p5)"}">
   <div class="small muted">Balanço de caixa do mês${cur?" até hoje":""}</div>
   <div class="mono ${corBal(t.bal)}" style="font-size:2.2rem;font-weight:800;line-height:1.2">${sinal(t.bal)}</div>
   <div style="margin-top:6px">${neg?`Vendemos <b>${kbrl(t.liq)}</b>, mas <b>${kbrl(t.troca)}</b> entraram como iPhone usado na troca (${pct(pTroca,0)} das vendas). O dinheiro que entrou não cobriu o custo do que saiu da loja. O lucro de <b>${kbrl(t.lucro)}</b> está preso nos aparelhos de troca até eles serem vendidos.`:`Vendemos <b>${kbrl(t.liq)}</b> e o dinheiro que entrou cobriu o custo do que saiu: sobraram <b>${kbrl(t.bal)}</b> no caixa.${t.troca?` Outros <b>${kbrl(t.troca)}</b> entraram como iPhone usado (${pct(pTroca,0)} das vendas).`:""}`}</div>
   <div style="display:flex;height:14px;border-radius:999px;overflow:hidden;margin-top:12px;background:var(--soft)">
    <span title="PIX, dinheiro e débito" style="width:${pHora*100}%;background:var(--p5)"></span><span title="Cartão de crédito" style="width:${pCart*100}%;background:var(--info)"></span><span title="Aparelho na troca" style="width:${pTroca*100}%;background:var(--warn)"></span><span title="Sem forma de pagamento ainda" style="width:${pSem*100}%;background:var(--p7)"></span></div>
   <div class="row small" style="gap:14px;margin-top:6px;flex-wrap:wrap"><span><span class="dot" style="background:var(--p5)"></span> PIX/dinheiro/débito ${kbrl(t.hora)}</span><span><span class="dot" style="background:var(--info)"></span> Cartão ${kbrl(t.cartao)}</span><span><span class="dot" style="background:var(--warn)"></span> Troca ${kbrl(t.troca)}</span>${semV>1?`<span><span class="dot" style="background:var(--p7)"></span> Sem informação ${kbrl(semV)}</span>`:""}</div>
   ${t.sem?`<div class="small muted" style="margin-top:6px">${t.sem} venda(s) ainda sem forma de pagamento no app (cinza). Até chegar a informação, entram no balanço como se fossem pagas em dinheiro.</div>`:""}
   <a class="btn vdbtn" href="#vendas">Ver todas as vendas · lucro real<span aria-hidden="true">›</span></a></div>
  ${H?`<div class="card"><div class="row sp"><h3>Hoje</h3><span class="small muted">${H.n} vendas</span></div><div class="grid g3">
   ${kpi("Entrou em PIX/dinheiro",kbrl(H.hora),"já está na conta","good")}${kpi("Cartão",kbrl(H.cartao),"cai depois, pela maquininha")}${kpi("Troca",kbrl(H.troca),H.troca?"vira estoque, não caixa":"nenhuma hoje",H.troca?"warn":"")}</div></div>`:""}
  <div class="grid g3">
   ${kpi("Vendemos",kbrl(t.liq),`${t.n} vendas · já sem a taxa do cartão`)}
   ${kpi("Entrou em dinheiro",kbrl(t.ret),`${pct(t.liq?t.ret/t.liq:0,0)} do vendido · PIX/dinheiro ${kbrl(t.hora)}`,"good")}
   ${kpi("Virou aparelho de troca",kbrl(t.troca),`${t.nTroca} vendas com troca`,t.troca?"warn":"")}
   ${kpi("Custo do que saiu",kbrl(t.custo),"aparelhos + brindes")}
   ${kpi("Lucro",kbrl(t.lucro),"margem "+pct(t.liq?t.lucro/t.liq:NaN))}
   ${kpi("Balanço de caixa",sinal(t.bal),"dinheiro que entrou − custo",neg?"bad":"good")}
  </div>
  <div class="card"><h3>Onde está o dinheiro agora <small>custo do estoque</small></h3>${S.estoque?`<div class="grid g4">
   ${kpi("Aparelhos à venda",kbrl(eVenda),"vender = virar caixa","warn")}${kpi("No laboratório",kbrl(eLab),"parado, sem poder vender",eLab?"bad":"")}${kpi("Acessórios",kbrl(eAcc),"capas, películas, cabos")}${kpi("Total parado",kbrl(eVenda+eLab+eAcc),"")}</div>`:loadingCard("Buscando o estoque…")}</div>
  <div class="card"><h3>Por vendedor <small>${nome}</small></h3><div class="tw"><table><thead><tr><th>Vendedor</th><th class="n">Vendeu</th><th class="n">Troca</th><th class="n">% troca</th><th class="n">Entrou em dinheiro</th><th class="n">Lucro</th><th class="n">Balanço</th></tr></thead><tbody>
   ${vends.map(([n,x])=>`<tr><td><b>${esc(n)}</b></td><td class="n">${brl(x.liq)}</td><td class="n">${brl(x.troca)}</td><td class="n ${x.liq&&x.troca/x.liq>0.25?"c-warn":""}">${pct(x.liq?x.troca/x.liq:0,0)}</td><td class="n">${brl(x.ret)}</td><td class="n">${brl(x.lucro)}</td><td class="n ${corBal(x.bal)}">${brl(x.bal)}</td></tr>`).join("")}
   <tr class="tot"><td>Total</td><td class="n">${brl(t.liq)}</td><td class="n">${brl(t.troca)}</td><td class="n">${pct(pTroca,0)}</td><td class="n">${brl(t.ret)}</td><td class="n">${brl(t.lucro)}</td><td class="n ${corBal(t.bal)}">${brl(t.bal)}</td></tr></tbody></table></div></div>
  <div class="card"><div class="row sp"><h3>Vendas do mês</h3><div class="seg">${[["todas","Todas"],["iph","iPhone"],["troca","Com troca"],["neg","Tiraram do caixa"]].map(([k,n])=>`<button data-cxf="${k}" aria-pressed="${F===k}">${n}</button>`).join("")}</div></div>
   <div class="tw"><table><thead><tr><th>Dia</th><th>Cliente</th><th>Vendedor</th><th class="n">Vendeu</th><th class="n">Troca</th><th class="n">Entrou em dinheiro</th><th class="n">Custo</th><th class="n">Lucro</th><th class="n">Balanço</th><th></th></tr></thead><tbody>
   ${lista.map(v=>`<tr><td class="mono">${fdate(v.dia)}</td><td>${esc(v.cli||"—")}${v.itens&&v.itens.length?`<div class="small muted">${esc(v.itens.join(", "))}</div>`:""}${v.fonte==="sem"?' <span class="chip c-mut">sem pagamento</span>':""}</td><td>${esc(v.vend)}</td><td class="n">${brl(v.liq)}${v.parcelas?`<div class="small muted">${v.parcelas}x no cartão</div>`:""}</td><td class="n ${v.troca?"c-warn":""}">${v.troca?brl(v.troca):"—"}</td><td class="n">${brl(v.ret)}</td><td class="n">${brl(v.custo)}</td><td class="n">${brl(v.lucro)}</td><td class="n ${corBal(v.bal)}"><b>${brl(v.bal)}</b></td><td><button class="ghost sm" data-cxign="${v.vid}" title="Tirar esta venda da conta do caixa">ignorar</button></td></tr>`).join("")||`<tr><td colspan="10" class="muted">Nenhuma venda neste filtro.</td></tr>`}</tbody></table></div>
   ${ignoradas.length?`<div class="small muted" style="margin-top:10px"><b>Fora da conta:</b> ${ignoradas.map(v=>`${esc(v.cli||"venda "+v.vid)} (${fdate(v.dia)}, ${brl(v.liq)}) <button class="ghost sm" data-cxvolta="${v.vid}">voltar a contar</button>`).join(" · ")}</div>`:""}</div>
  <div class="card"><h3>Mês a mês</h3><div class="tw"><table><thead><tr><th>Mês</th><th class="n">Vendeu</th><th class="n">Troca</th><th class="n">% troca</th><th class="n">Lucro</th><th class="n">Balanço</th><th class="n">Acumulado</th></tr></thead><tbody>
   ${hist.slice().reverse().map(([mm,x,a])=>`<tr${mm===m?' class="tot"':""}><td><a href="#caixa" data-cxmes="${mm}">${mesNome(mm+"-01")}</a></td><td class="n">${brl(x.liq)}</td><td class="n">${brl(x.troca)}</td><td class="n">${pct(x.liq?x.troca/x.liq:0,0)}</td><td class="n">${brl(x.lucro)}</td><td class="n ${corBal(x.bal)}">${brl(x.bal)}</td><td class="n ${corBal(a)}">${brl(a)}</td></tr>`).join("")}</tbody></table></div>
   <div class="small muted" style="margin-top:8px">Acumulado = quanto de dinheiro as vendas deixaram no caixa desde ${mesNome(meses[0]+"-01")}. Lucro alto com acumulado baixo quer dizer que o lucro foi para aparelhos de troca.</div></div>
  <details class="help"><summary>Como ler esta tela</summary><p><b>Entrou em dinheiro</b> = o que o cliente pagou em PIX, dinheiro, débito e cartão (já sem a taxa). O iPhone usado que entra na troca não conta, porque ele ainda precisa ser vendido.<br><b>Taxa do cartão:</b> de novembro/2026 em diante, a tabela nova da maquininha (recebe 12x = 91,02%; 1x = 97,32%; débito = 99,26%). Até outubro, a da planilha (12x = 87,61%; 1x e débito = 96,86%). Não é a do Mercado Fone. O app descobre em quantas vezes foi parcelado pelo desconto que o Mercado Fone lançou; quando a venda está como "cartão de crédito" sem parcelas, conta 12x se tiver iPhone e 1x se for só acessório.<br><b>Balanço de caixa</b> = dinheiro que entrou − custo do que saiu da loja (aparelho + brindes). Negativo quer dizer que a venda tirou dinheiro do caixa: o aparelho vendido custou mais do que o dinheiro que entrou, e a diferença ficou num iPhone usado.<br>É a mesma conta que <b>lucro − troca</b>.<br>Formas de pagamento: fluxo de caixa do Mercado Fone, guardado no aparelho a cada leitura. Meses antigos: planilha "operação miami", abas RETORNO.</p></details>`};

/* ============ VENDAS · LUCRO REAL ============ */
// Todas as vendas do mês com o lucro de verdade: o que entrou (com a taxa de cartão da planilha, e o iPhone da troca pelo valor que entrou)
// menos o custo do aparelho e dos brindes. Mesmos números da tela Caixa.
S.vdF="todas";S.vdOrd="data";S.vdQ="";S.vdVend="";
// Venda que foge do nosso lucro: prejuízo em qualquer venda, ou iPhone/iPad com lucro real abaixo de LUCRO_MIN (a média dos iPhones é ~R$ 1.000)
const LUCRO_MIN=550;
// Recibo: mesmo desenho do PDF do Mercado Fone. Só mudam os dados da venda; os termos vêm exatos de /recibo/termos.js.
const reciboImg=u=>fetch(u).then(r=>r.blob()).then(b=>new Promise((ok,er)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=er;f.readAsDataURL(b)}));
const reciboTermosBase=()=>window.RECIBO_TERMOS?Promise.resolve():new Promise((ok,er)=>{const e=document.createElement("script");e.src="/recibo/termos.js?v=1";e.onload=ok;e.onerror=()=>er(new Error("Não abriu o termo"));document.head.appendChild(e)});
const termosExtra=async forca=>{if(window.TERMOS_EXTRA&&!forca)return window.TERMOS_EXTRA;try{const r=await fetch("/api/db?path=config/termos",{credentials:"same-origin"}),j=r.ok?await r.json():{};window.TERMOS_EXTRA=((j&&j.data&&j.data.itens)||[])}catch(_){window.TERMOS_EXTRA=window.TERMOS_EXTRA||[]}return window.TERMOS_EXTRA};
const termoPar=t=>String(t||"").split(/\n\s*\n|\r\n\s*\r\n/).map(x=>x.replace(/\s*\n\s*/g," ").trim()).filter(Boolean);
const reciboTermos=()=>Promise.all([reciboTermosBase(),termosExtra()]).then(()=>{(window.TERMOS_EXTRA||[]).forEach(t=>{window.RECIBO_TERMOS[t.id]=termoPar(t.texto)})});
const reciboMoeda=n=>(+n||0)?"R$ "+(+n).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):"R$";
const reciboMoedaT=n=>"R$ "+(+n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
async function reciboMonta(D){await carregaLib(LIB_PDF,"jspdf");await reciboTermos();const[qr,logo]=await Promise.all([reciboImg("/recibo/qr.png?v=1"),reciboImg("/recibo/logo.png?v=1")]);
  const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4"}),X0=34.5,X1=561,H=842,B=36,num="MP"+String(D.vid).padStart(10,"0");doc.setLineWidth(.5);doc.setDrawColor(90);doc.setTextColor(0);let y=34;
  const fonte=(t,est="normal",f="helvetica")=>{doc.setFont(f,est);doc.setFontSize(t)};const quebra=h=>{if(y+h>H-B){doc.addPage();y=42}};
  const tx=(t,x,yy,o)=>doc.text(String(t==null?"":t),x,yy,o||{});
  // canhoto
  doc.rect(X0,y,X1-X0,14.5);fonte(8.2,"bold");tx("RECIBO DE MIAMI PLACE OS PRODUTOS E/OU SERVIÇOS CONSTANTES NO PEDIDO",X0+1.5,y+10);y+=14.5;doc.rect(X0,y,X1-X0,14.5);doc.line(192,y,192,y+14.5);doc.line(429,y,429,y+14.5);tx("Data de recebimento",X0+1.5,y+10);tx("Identificação e assinatura do recebedor",193.5,y+10);tx("Recibo da venda: "+num,430.5,y+10);y+=21;
  doc.setLineDashPattern([1,1.5],0);doc.setLineWidth(1);doc.line(X0,y,X1,y);doc.setLineDashPattern([],0);doc.setLineWidth(.5);y+=8;
  // cabeçalho
  doc.rect(X0,y,X1-X0,69);doc.line(170,y,170,y+69);doc.line(427,y,427,y+69);doc.addImage(qr,"PNG",76,y+8,54,56);doc.addImage(logo,"PNG",235,y+21,130,28);const cx=(427+X1)/2;fonte(8.2,"bold");tx(D.data,cx,y+22,{align:"center"});{const a="VENDEDOR: ",b=String(D.vendedor||"");fonte(8.2,"bold");const w1=doc.getTextWidth(a);fonte(8.2);const w2=doc.getTextWidth(b),ini=cx-(w1+w2)/2;fonte(8.2,"bold");tx(a,ini,y+33);fonte(8.2);tx(b,ini+w1,y+33)}fonte(8.2,"bold");tx(D.status==="orcamento"?"PRÉ-VENDA:":"RECIBO DA VENDA:",cx,y+44,{align:"center"});fonte(8.2);tx(num,cx,y+55,{align:"center"});y+=69+21;
  // tabela genérica
  const tabela=(cols,cab,linhas,opt={})=>{const xs=[X0];cols.forEach(w=>xs.push(xs[xs.length-1]+w));const celula=(i,yy,h,t,al,neg)=>{fonte(neg?8:7.9,neg?"bold":"normal");const mx=cols[i]-4,L=doc.splitTextToSize(String(t==null?"":t),mx),ly=8.9;let by=yy+(h-L.length*ly)/2+6.6;L.forEach(l=>{if(al==="c")tx(l,xs[i]+cols[i]/2,by,{align:"center"});else if(al==="r")tx(l,xs[i+1]-2,by,{align:"right"});else tx(l,xs[i]+2,by);by+=ly})};
    const linhaH=r=>{fonte(7.9);let m=1;r.forEach((t,i)=>{m=Math.max(m,doc.splitTextToSize(String(t==null?"":t),cols[i]-4).length)});return Math.max(opt.h||14,m*8.9+5)};
    const cabec=()=>{quebra(15+14);doc.setFillColor(233,237,237);doc.rect(X0,y,X1-X0,opt.hc||14,"FD");xs.slice(1,-1).forEach(x=>doc.line(x,y,x,y+(opt.hc||14)));cab.forEach((t,i)=>celula(i,y,opt.hc||14,t,"c",true));y+=opt.hc||14};cabec();
    linhas.forEach(r=>{const h=linhaH(r);if(y+h>H-B){doc.addPage();y=42;cabec()}doc.rect(X0,y,X1-X0,h);xs.slice(1,-1).forEach(x=>doc.line(x,y,x,y+h));r.forEach((t,i)=>celula(i,y,h,t,(opt.al||[])[i]||"l"));y+=h})};
  const secao=t=>{quebra(30);fonte(8.2,"bold");tx(t,X0,y);y+=3};
  secao("DESTINATÁRIO/REMETENTE");const c=D.cli||{},end=[c.rua,c.numero,c.bairro].filter(Boolean).join(", ");tabela([226.5,124,100,76],["Nome/Razão social","Telefone","CPF","E-mail"],[[c.nome,c.tel,c.cpf,c.email]],{h:14});tabela([226.5,124,100,76],["Endereço","CEP","Cidade","Estado"],[[end,c.cep,c.cidade,c.uf]],{h:14});y+=20;
  secao("DADOS DO PRODUTO");const I=D.itens||[],soma=k=>I.reduce((a,x)=>a+(+x[k]||0),0),tBr=I.reduce((a,x)=>a+(+x.unit||0)*(+x.q||1),0);
  tabela([39.5,249.5,25.5,76,76,60],["Cód","Produto","Qtd","Valor Unitário","Desconto","Valor Total"],I.map(x=>[x.cod,x.desc,x.q,reciboMoeda(x.unit),reciboMoeda(x.descV),reciboMoeda(x.total)]),{al:["l","l","r","r","r","r"]});
  {const xs=[X0+314.5,X0+390.5,X0+466.5,X1];quebra(14);doc.rect(X0,y,X1-X0,14);xs.slice(0,3).forEach(x=>doc.line(x,y,x,y+14));fonte(8,"bold");tx("Total",xs[0]-2,y+10,{align:"right"});fonte(7.9);tx(reciboMoedaT(tBr),xs[1]-2,y+10,{align:"right"});tx(reciboMoedaT(soma("descV")),xs[2]-2,y+10,{align:"right"});tx(reciboMoedaT(soma("total")),xs[3]-2,y+10,{align:"right"});y+=14}y+=20;
  secao("PAGAMENTO");const G=D.pags||[];tabela([174.5,163,144,45],["Forma de Pagamento","Detalhes","Valor Pago","Parcelas"],G.map(p=>[p.forma,p.detalhes||"",reciboMoedaT(p.valor),p.parcela||""]),{al:["l","l","r","c"]});
  {quebra(14);const xa=X0+337.5,xb=X0+481.5;doc.rect(X0,y,X1-X0,14);doc.line(xa,y,xa,y+14);doc.line(xb,y,xb,y+14);fonte(8,"bold");tx("Total",xa-2,y+10,{align:"right"});fonte(7.9);tx(reciboMoedaT(G.reduce((a,p)=>a+(+p.valor||0),0)),xb-2,y+10,{align:"right"})}y+=26;
  fonte(8.2,"bold");quebra(14);tx("OBSERVAÇÃO",X0,y);y+=11;if(D.obs){fonte(8);doc.splitTextToSize(String(D.obs),X1-X0).forEach(l=>{quebra(10);tx(l,X0,y);y+=10})}y+=9;
  const tipo=D.termo||(I.some(x=>/SEMI/i.test(x.estado||""))?"semi":I.some(x=>/NOVO/i.test(x.estado||""))?"lacr":"");
  fonte(8.2,"bold");quebra(14);tx("DADOS ADICIONAIS",X0,y);y+=18;
  if(tipo)for(const p of ((typeof matPar==="function"&&matPar(tipo,D.data))||window.RECIBO_TERMOS[tipo])){fonte(8);const L=doc.splitTextToSize(p,X1-X0);quebra(L.length*9.6+4);L.forEach(l=>{tx(l,X0,y);y+=9.6});y+=8.6}
  // assinaturas
  quebra(62);y+=22;doc.line(X0,y,279,y);doc.line(298,y,X1,y);y+=16;fonte(8);tx(c.nome||"",(X0+279)/2,y,{align:"center"});tx("MIAMI PLACE",(298+X1)/2,y,{align:"center"});y+=14;fonte(8.2,"normal","times");tx("OBRIGADO PELA PREFERÊNCIA.",(X0+X1)/2,y,{align:"center"});
  // FICHA DE ATIVAÇÃO AMET (ULTRASHIELD) no fim de todo recibo com termo, já preenchida com os dados do cliente (Paulo, 12/12/2026).
  // Fundo = public/recibo/ultrashield.jpg (o PDF da AMET com os dados da loja); por cima: nome, CPF, cidade/UF, data e modelo do iPhone.
  // 22/12/2026 (Paulo): a folha da AMET só sai quando a venda tem o kit AMET/Ultrashield (ou se pedir: D.amet).
  if(tipo&&(D.amet||(I||[]).some(x=>/KIT ULTRA|ULTRASHIELD|AMET/i.test(x.desc||"")))){try{const fundo=await reciboImg("/recibo/ultrashield.jpg?v=1");doc.addPage();doc.addImage(fundo,"JPEG",0,0,595.28,841.89);
    const k=595.28/1624,campo=(t,x,yy,tam)=>{if(!t)return;fonte(tam||10.5);doc.setTextColor(25,25,60);tx(String(t).toUpperCase(),x*k,yy*k);doc.setTextColor(0)};
    const dm=String(D.data||"").match(/(\d{2})\/(\d{2})\/(\d{4})/)||[];
    const kit=I.find(x=>/KIT ULTRA|ULTRASHIELD|AMET/i.test(x.desc||"")),cel=I.find(x=>/IPHONE/i.test(x.desc||"")&&!/KIT|CAPA|CASE|PELICULA|CABO|FONTE|ADAPTADOR|CARREGADOR/i.test(x.desc||""));
    const mod=kit?((String(kit.desc).match(/IPHONE\s+[0-9A-Z][0-9A-Z ]*?(?=\s*-|$)/i)||[""])[0]):cel?String(cel.desc).split(" - ")[0]:"";
    campo(c.nome,665,1283);campo(c.cpf,412,1348);campo([c.cidade,c.uf].filter(Boolean).join("/"),640,1406);
    campo(dm[1],672,1478,11);campo(dm[2],772,1478,11);campo(dm[3],880,1478,11);campo(mod.trim(),1158,1546,9);
  }catch(_){}}
  return{doc,nome:"Recibo "+num+".pdf",tipo}}
// Todo PDF (recibo com o termo, recibo 80mm, OS, listas) abre primeiro numa pré-visualização, como no Mercado Fone; daí Baixar, Compartilhar ou Imprimir.
async function reciboEntrega(doc,nome,titulo,op){const blob=doc.output("blob"),f=new File([blob],nome,{type:"application/pdf"}),url=URL.createObjectURL(blob),podeComp=!!(navigator.canShare&&navigator.canShare({files:[f]}));
  const o=document.createElement("div");o.className="vdmodal pdfprev";o.innerHTML=`<div class="vdmbox" style="width:min(980px,96vw);height:min(92vh,1200px);display:flex;flex-direction:column;padding:12px"><div class="row sp" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><b style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(titulo||"PDF")} · ${esc(nome)}</b><span class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="pri sm" data-pdfbaixa><i class="fa-solid fa-download"></i> Baixar PDF</button>${podeComp?'<button type="button" class="ghost sm" data-pdfcomp><i class="fa-solid fa-share-nodes"></i> Compartilhar</button>':""}<button type="button" class="ghost sm" data-pdfimp><i class="fa-solid fa-print"></i> Imprimir</button><button type="button" class="ghost sm" data-pdffecha>✕ Fechar</button></span></div><iframe title="Pré-visualização do PDF" src="${url}#view=FitH" style="flex:1;width:100%;border:1px solid var(--line,#ccc);border-radius:8px;background:#fff"></iframe><div class="small muted" style="margin-top:6px">Confira o documento antes de baixar. No iPhone, se não aparecer inteiro, use Compartilhar.</div></div>`;
  document.body.appendChild(o);const fecha=()=>{o.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)};
  o.addEventListener("click",async e=>{if(e.target===o||e.target.closest("[data-pdffecha]"))return fecha();
    if(e.target.closest("[data-pdfbaixa]")){const a=document.createElement("a");a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();toast("✓ PDF baixado");return}
    if(e.target.closest("[data-pdfcomp]")){try{await navigator.share({files:[f],title:titulo})}catch(_){}return}
    if(e.target.closest("[data-pdfimp]")){if(op&&op.imprimir){try{op.imprimir();return}catch(_){}}try{o.querySelector("iframe").contentWindow.print()}catch(_){window.open(url,"_blank")}}})}
// COMPROVANTE DE ENCOMENDA (pré-venda, 01/12/2026): o cliente encomendou e pagou um sinal; apresenta este papel para retirar.
// Uma página: dados do cliente, o que encomendou, quanto pagou e quanto falta, regras da retirada e assinaturas.
async function encomendaMonta(D){await carregaLib(LIB_PDF,"jspdf");const logo=await reciboImg("/recibo/logo.png?v=1");
  const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4"}),X0=40,X1=555,W=X1-X0,num="MP"+String(D.vid).padStart(10,"0");let y=40;
  const f=(t,e="normal")=>{doc.setFont("helvetica",e);doc.setFontSize(t)},tx=(t,x,yy,o)=>doc.text(String(t==null?"":t),x,yy,o||{});
  const br=n=>"R$ "+(+n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
  doc.setDrawColor(60);doc.setLineWidth(.6);doc.addImage(logo,"PNG",X0,y,130,28);f(15,"bold");tx("COMPROVANTE DE ENCOMENDA",X1,y+14,{align:"right"});f(9);tx("Pedido "+num+"  ·  "+(D.data||""),X1,y+28,{align:"right"});y+=48;
  doc.line(X0,y,X1,y);y+=18;
  const bloco=(tit,linhas)=>{f(9.5,"bold");tx(tit,X0,y);y+=6;const h=linhas.length*15+8;doc.setFillColor(246,247,248);doc.rect(X0,y,W,h,"FD");let yy=y+15;linhas.forEach(([a,b])=>{f(9,"bold");tx(a,X0+8,yy);f(9);doc.text(doc.splitTextToSize(String(b||"—"),W-130)[0]||"—",X0+118,yy);yy+=15});y+=h+16};
  const c=D.cli||{};bloco("CLIENTE",[["Nome",c.nome],["CPF",c.cpf],["Telefone",c.tel],["Endereço",[c.rua,c.numero,c.bairro,c.cidade,c.uf].filter(Boolean).join(", ")]]);
  f(9.5,"bold");tx("PRODUTO ENCOMENDADO",X0,y);y+=6;const I=D.itens||[];
  doc.setFillColor(233,237,237);doc.rect(X0,y,W,16,"FD");f(8.5,"bold");tx("Produto",X0+6,y+11);tx("Qtd",X0+370,y+11);tx("Valor",X1-6,y+11,{align:"right"});y+=16;
  I.forEach(x=>{f(8.5);const L=doc.splitTextToSize(String(x.desc||""),350),h=Math.max(16,L.length*10+6);doc.rect(X0,y,W,h);L.forEach((l,n)=>tx(l,X0+6,y+11+n*10));tx(x.q||1,X0+370,y+11);tx(br(x.total),X1-6,y+11,{align:"right"});y+=h});y+=16;
  const tot=I.reduce((a,x)=>a+(+x.total||0),0),G=D.pags||[],pago=G.reduce((a,p)=>a+(+p.valor||0),0),falta=Math.max(0,Math.round((tot-pago)*100)/100);
  bloco("PAGAMENTO",[["Valor do pedido",br(tot)],...(G.length?G.map(p=>["Pago ("+(p.forma||"")+")",br(p.valor)+(p.detalhes?"  ·  "+p.detalhes:"")+(p.parcela?"  ·  "+p.parcela+"x":"")]):[["Pago","nada pago ainda"]]),["Falta pagar na retirada",br(falta)]]);
  {doc.setFillColor(falta>0?255:232,falta>0?244:247,falta>0?229:236);doc.rect(X0,y-6,W,30,"FD");f(11,"bold");tx(falta>0?"FALTA PAGAR NA RETIRADA: "+br(falta):"PEDIDO QUITADO — É SÓ RETIRAR",X0+W/2,y+13,{align:"center"});y+=40}
  if(D.obs){f(9.5,"bold");tx("OBSERVAÇÃO",X0,y);y+=13;f(9);doc.splitTextToSize(String(D.obs),W).forEach(l=>{tx(l,X0,y);y+=12});y+=8}
  f(9.5,"bold");tx("RETIRADA",X0,y);y+=13;f(8.6);["Apresente este comprovante (impresso ou no celular) e um documento com foto na retirada.","Avisamos pelo WhatsApp quando o produto estiver disponível na loja.","O valor pago como sinal fica reservado para este pedido e é abatido do total.","Miami Place · Shopping Serramar · Caraguatatuba/SP"].forEach(l=>{doc.splitTextToSize("• "+l,W).forEach(z=>{tx(z,X0,y);y+=11.5})});
  y=Math.max(y+40,700);doc.line(X0,y,X0+220,y);doc.line(X1-220,y,X1,y);f(8.5);tx(c.nome||"Cliente",X0+110,y+13,{align:"center"});tx("MIAMI PLACE"+(D.vendedor?" · "+D.vendedor:""),X1-110,y+13,{align:"center"});
  return{doc,nome:"Encomenda "+num+".pdf"}}
// 16/12/2026 (Paulo: "crie um termo de iPhone reservado"): TERMO DE RESERVA — aparelho separado com sinal, prazo de retirada e política do sinal se o cliente desistir.
// Prazo e política são escolhidos na hora (a loja ainda não tem regra fixa — playbook 09) e ficam lembrados no aparelho.
const RES_POL={credito:"Se o cliente desistir, o valor do sinal vira CRÉDITO na Miami Place, válido por 90 dias para qualquer produto da loja. Não há devolução em dinheiro.",devolve:"Se o cliente desistir dentro do prazo, o sinal é DEVOLVIDO integralmente pela mesma forma de pagamento em até 7 dias úteis.",retido:"Se o cliente desistir ou não retirar no prazo, o valor do sinal fica RETIDO pela loja como compensação pelo período em que o aparelho ficou separado e fora de venda."};
function reservaVenda(vid){document.querySelectorAll(".resbox").forEach(x=>x.remove());const c=JSON.parse(localStorage.getItem("resCfg")||'{"dias":3,"pol":"credito"}'),o=document.createElement("div");o.className="resbox";
 o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px";
 o.innerHTML=`<style>.resbox select,.resbox button{display:block!important;visibility:visible!important;opacity:1!important;width:100%!important;height:auto!important;min-height:40px!important;box-sizing:border-box!important;font:inherit!important;font-size:.92rem!important;-webkit-appearance:auto!important;appearance:auto!important}.resbox select{background:#fff!important;color:#111!important;-webkit-text-fill-color:#111!important;border:1px solid #bbb!important;border-radius:8px!important;padding:8px!important;margin:0 0 12px!important}.resbox select option{color:#111!important;background:#fff!important}.resbox .resbts{display:flex!important;gap:8px!important}.resbox .resbts button{flex:1!important;border-radius:10px!important;padding:10px!important;cursor:pointer!important}.resbox [data-resfecha]{background:#f4f4f5!important;color:#111!important;-webkit-text-fill-color:#111!important;border:1px solid #ccc!important}.resbox [data-resgera]{flex:2!important;background:#E5B94F!important;color:#111!important;-webkit-text-fill-color:#111!important;border:0!important;font-weight:800!important}.resbox label{display:block!important;color:#111!important;-webkit-text-fill-color:#111!important}</style><div style="background:#fff;color:#111;border-radius:14px;padding:18px;max-width:420px;width:100%;font-size:.9rem"><b style="font-size:1.05rem">📱 Termo de iPhone reservado</b><div style="color:#555;margin:4px 0 12px">Venda nº ${esc(String(vid))}</div>
 <label style="display:block;font-weight:700;margin-bottom:4px">Prazo para retirar</label><select data-resdias style="width:100%;padding:8px;border-radius:8px;border:1px solid #ccc;margin-bottom:12px">${[1,2,3,5,7,10,15].map(n=>`<option value="${n}"${+c.dias===n?" selected":""}>${n} dia${n>1?"s":""}</option>`).join("")}</select>
 <label style="display:block;font-weight:700;margin-bottom:4px">Se o cliente desistir, o sinal…</label><select data-respol style="width:100%;padding:8px;border-radius:8px;border:1px solid #ccc;margin-bottom:14px"><option value="credito"${c.pol==="credito"?" selected":""}>vira crédito na loja (90 dias)</option><option value="devolve"${c.pol==="devolve"?" selected":""}>é devolvido</option><option value="retido"${c.pol==="retido"?" selected":""}>fica retido pela loja</option></select>
 <div class="resbts"><button type="button" data-resfecha style="flex:1;padding:10px;border-radius:10px;border:1px solid #ccc;background:#f4f4f5;color:#111">Fechar</button><button type="button" data-resgera style="flex:2;padding:10px;border-radius:10px;border:0;background:#E5B94F;color:#111;font-weight:800">Gerar termo</button></div></div>`;
 document.body.appendChild(o);o.onclick=async e=>{if(e.target===o||e.target.closest("[data-resfecha]"))return o.remove();if(!e.target.closest("[data-resgera]"))return;const cfg={dias:+o.querySelector("[data-resdias]").value,pol:o.querySelector("[data-respol]").value};localStorage.setItem("resCfg",JSON.stringify(cfg));o.remove();
  const ov=rcGerando("Gerando o termo de reserva…");try{const r=await fetch("/api/nota",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({vid,recibo:true})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);const{doc,nome}=await reservaMonta(j,cfg);ov.remove();await reciboEntrega(doc,nome,"Termo de reserva");tique()}catch(er){ov.remove();alert("Não gerou o PDF:\n\n"+er.message)}}}
async function reservaMonta(D,cfg){await carregaLib(LIB_PDF,"jspdf");const logo=await reciboImg("/recibo/logo.png?v=1");
  const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4"}),X0=40,X1=555,W=X1-X0,num="MP"+String(D.vid).padStart(10,"0");let y=40;
  const f=(t,e="normal")=>{doc.setFont("helvetica",e);doc.setFontSize(t)},tx=(t,x,yy,o)=>doc.text(String(t==null?"":t),x,yy,o||{});
  const br=n=>"R$ "+(+n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
  const hoje=new Date(),lim=new Date(hoje.getTime()+cfg.dias*864e5),dd=d=>d.toLocaleDateString("pt-BR");
  doc.setDrawColor(60);doc.setLineWidth(.6);doc.addImage(logo,"PNG",X0,y,130,28);f(15,"bold");tx("TERMO DE RESERVA DE iPHONE",X1,y+14,{align:"right"});f(9);tx("Reserva "+num+"  ·  "+dd(hoje),X1,y+28,{align:"right"});y+=48;
  doc.line(X0,y,X1,y);y+=18;
  const bloco=(tit,linhas)=>{f(9.5,"bold");tx(tit,X0,y);y+=6;const h=linhas.length*15+8;doc.setFillColor(246,247,248);doc.rect(X0,y,W,h,"FD");let yy=y+15;linhas.forEach(([a,b])=>{f(9,"bold");tx(a,X0+8,yy);f(9);doc.text(doc.splitTextToSize(String(b||"—"),W-130)[0]||"—",X0+118,yy);yy+=15});y+=h+16};
  const c=D.cli||{};bloco("CLIENTE",[["Nome",c.nome],["CPF",c.cpf],["Telefone",c.tel]]);
  f(9.5,"bold");tx("APARELHO RESERVADO",X0,y);y+=6;const I=D.itens||[];
  doc.setFillColor(233,237,237);doc.rect(X0,y,W,16,"FD");f(8.5,"bold");tx("Produto",X0+6,y+11);tx("IMEI / Série",X0+300,y+11);tx("Valor",X1-6,y+11,{align:"right"});y+=16;
  I.forEach(x=>{f(8.5);const L=doc.splitTextToSize(String(x.desc||"")+(x.estado?" · "+x.estado:""),285),h=Math.max(16,L.length*10+6);doc.rect(X0,y,W,h);L.forEach((l,n)=>tx(l,X0+6,y+11+n*10));tx(x.imei||x.serial||"separado na loja",X0+300,y+11);tx(br(x.total),X1-6,y+11,{align:"right"});y+=h});y+=16;
  const tot=I.reduce((a,x)=>a+(+x.total||0),0),G=D.pags||[],pago=G.reduce((a,p)=>a+(+p.valor||0),0),falta=Math.max(0,Math.round((tot-pago)*100)/100);
  bloco("VALORES",[["Valor do aparelho",br(tot)],...(G.length?G.map(p=>["Sinal ("+(p.forma||"")+")",br(p.valor)+(p.detalhes?"  ·  "+p.detalhes:"")]):[["Sinal","nenhum valor pago ainda"]]),["Saldo na retirada",br(falta)]]);
  {doc.setFillColor(255,244,229);doc.rect(X0,y-6,W,30,"FD");f(11,"bold");tx("RESERVADO ATÉ "+dd(lim)+" ("+cfg.dias+" dia"+(cfg.dias>1?"s":"")+")  ·  SALDO: "+br(falta),X0+W/2,y+13,{align:"center"});y+=40}
  f(9.5,"bold");tx("CONDIÇÕES DA RESERVA",X0,y);y+=13;f(8.6);
  ["A Miami Place separa o aparelho acima exclusivamente para o cliente, retirando-o da venda, a partir do pagamento do sinal.","O cliente deve retirar o aparelho e pagar o saldo até "+dd(lim)+", no horário de funcionamento da loja. O sinal é abatido do valor total.","Depois do prazo sem retirada nem combinação de nova data, a reserva se encerra e o aparelho volta para a venda.",RES_POL[cfg.pol]||RES_POL.credito,"O preço do aparelho fica garantido durante o prazo da reserva, mesmo que o valor de tabela mude.","Na retirada, o cliente confere o aparelho na loja; a garantia começa na data da retirada, conforme o termo de garantia da venda.","Miami Place · Shopping Serramar · Caraguatatuba/SP"].forEach((l,i,A)=>{doc.splitTextToSize((i<A.length-1?(i+1)+". ":"")+l,W).forEach(z=>{tx(z,X0,y);y+=11.5});y+=2});
  if(D.obs){y+=6;f(9.5,"bold");tx("OBSERVAÇÃO",X0,y);y+=13;f(9);doc.splitTextToSize(String(D.obs),W).forEach(l=>{tx(l,X0,y);y+=12})}
  y=Math.max(y+40,720);doc.line(X0,y,X0+220,y);doc.line(X1-220,y,X1,y);f(8.5);tx(c.nome||"Cliente",X0+110,y+13,{align:"center"});tx("MIAMI PLACE"+(D.vendedor?" · "+D.vendedor:""),X1-110,y+13,{align:"center"});
  return{doc,nome:"Reserva "+num+".pdf"}}
async function encomendaVenda(vid){const ov=rcGerando("Gerando o comprovante de encomenda…");try{const r=await fetch("/api/nota",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({vid,recibo:true})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);const{doc,nome}=await encomendaMonta(j);ov.remove();await reciboEntrega(doc,nome,"Comprovante de encomenda");tique()}catch(e){ov.remove();alert("Não gerou o PDF:\n\n"+e.message)}ov.remove()}
async function reciboVenda(vid,bt,amet){const h=bt&&bt.innerHTML;if(bt){bt.disabled=true;bt.textContent="…"}const ov=rcGerando("Gerando o recibo…");try{const r=await fetch("/api/nota",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({vid,recibo:true})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);if(amet)j.amet=true;const{doc,nome}=await reciboMonta(j);ov.remove();await reciboEntrega(doc,nome,"Recibo da venda");tique()}catch(e){ov.remove();alert("Não gerou o PDF:\n\n"+e.message)}ov.remove();if(bt){bt.disabled=false;bt.innerHTML=h}}
function rcGerando(t){const o=document.createElement("div");o.className="rcgera";o.setAttribute("role","status");o.innerHTML=`<div><span class="rcroda"></span>${esc(t)}</div>`;document.body.appendChild(o);return o}
// Lista de todas as vendas que estão na tela, respeitando mês e filtros
async function reciboLista(bt){const L=S.vdLista||[];if(!L.length)return alert("Nenhuma venda nesta tela.");const h=bt.innerHTML;bt.disabled=true;bt.textContent="…";try{await carregaLib(LIB_PDF,"jspdf");const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4",orientation:"landscape"}),W=842,X0=30,X1=W-30,cols=[52,62,180,262,70,74.0],cab=["Data","Recibo","Cliente","Produtos","Vendedor","Valor"];let y=36;const f=(t,e="normal")=>{doc.setFont("helvetica",e);doc.setFontSize(t)};
   const topo=()=>{f(13,"bold");doc.text("Miami Place · Vendas",X0,y);f(9);doc.text(S.vdTitulo||"",X1,y,{align:"right"});y+=16;doc.setFillColor(233,237,237);doc.rect(X0,y,X1-X0,15,"F");f(8,"bold");let x=X0;cab.forEach((c,i)=>{if(i===5)doc.text(c,x+cols[i]-3,y+10.5,{align:"right"});else doc.text(c,x+3,y+10.5);x+=cols[i]});y+=15};topo();const soma=L.reduce((a,v)=>a+(+v.liq||0),0);
   for(const v of L){const pr=(v.prods||[]).filter(p=>!p.brinde).map(p=>p.n).join(" + ")||(v.itens||[]).join(", ");f(8);const lin=[fdate(v.dia),"MP"+String(v.vid).padStart(10,"0"),String(v.cli||""),pr,String(v.vend||""),brl(v.liq)],Q=lin.map((t,i)=>i===5?[t]:doc.splitTextToSize(t,cols[i]-6)),hh=Math.max(...Q.map(q=>q.length))*9.5+5;if(y+hh>595-30){doc.addPage();y=36;topo();f(8)}let x=X0;Q.forEach((q,i)=>{q.forEach((l,k)=>{if(i===5)doc.text(l,x+cols[i]-3,y+9+k*9.5,{align:"right"});else doc.text(l,x+3,y+9+k*9.5)});x+=cols[i]});y+=hh;doc.setDrawColor(215);doc.line(X0,y,X1,y)}
   if(y+20>595-30){doc.addPage();y=36}y+=14;f(9,"bold");doc.text(L.length+(L.length===1?" venda":" vendas"),X0,y);doc.text("Total sem a taxa do cartão: "+brl(soma),X1-3,y,{align:"right"});await reciboEntrega(doc,"Vendas Miami Place.pdf","Vendas");tique()}catch(e){alert("Não gerou o PDF:\n\n"+e.message)}bt.disabled=false;bt.innerHTML=h}
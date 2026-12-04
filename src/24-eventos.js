/* ============ eventos ============ */
function bind(){const m=$("#main");
  m.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>{const id=b.dataset.copy;const el=id==="plano"?$("#planoTxt"):$("#"+id);copyText(el?el.textContent:"",b)});
  m.querySelectorAll("[data-chk]").forEach(c=>c.onchange=async()=>{const[g,i]=c.dataset.chk.split(".");const cur=JSON.parse(JSON.stringify(S.chk||{}));cur[g]=cur[g]||{};cur[g][i]=c.checked;S.chk=cur;await save("checklist/"+TODAY,cur)});
  m.querySelectorAll("[data-mes]").forEach(b=>b.onclick=()=>{S.mesSel=b.dataset.mes;render()});
  m.querySelectorAll("[data-cxmes]").forEach(b=>b.onclick=e=>{e.preventDefault();S.cxMes=b.dataset.cxmes;render(true)});
  m.querySelectorAll("[data-cxf]").forEach(b=>b.onclick=()=>{S.cxF=b.dataset.cxf;render()});
  m.querySelectorAll("[data-vdmes]").forEach(b=>b.onclick=()=>{S.cxMes=b.dataset.vdmes;render(true)});
  m.querySelectorAll("[data-vdfs]").forEach(b=>b.onchange=()=>{S.vdF=b.value;b.blur();tique();render()});
  m.querySelectorAll("[data-vdvend]").forEach(b=>b.onchange=()=>{S.vdVend=b.value;b.blur();tique();render()});
  m.querySelectorAll("[data-vdords]").forEach(b=>b.onchange=()=>{S.vdOrd=b.value;b.blur();tique();render()});
  m.querySelectorAll(".vd[data-vd]").forEach(c=>c.onclick=()=>{c.classList.toggle("open")});
  m.querySelectorAll("[data-nota]").forEach(b=>b.onclick=e=>{e.stopPropagation();notaAbre(b.dataset.nota)});
  const vq=$("#vdQ");if(vq){let tq=null;vq.oninput=()=>{S.vdQ=vq.value;clearTimeout(tq);tq=setTimeout(vdFiltra,220)};vq.onsearch=()=>{S.vdQ=vq.value;vdFiltra()};vdFiltra()}
  m.querySelectorAll("[data-crmpessoa]").forEach(b=>b.onclick=()=>{S.crmPessoa=S.crmPessoa===b.dataset.crmpessoa?null:b.dataset.crmpessoa;render()});
  m.querySelectorAll("[data-crmsub]").forEach(b=>b.onclick=()=>{S.crmSub=b.dataset.crmsub;S.crmNovo=false;render()});
  m.querySelectorAll("[data-crmpipe]").forEach(b=>b.onclick=()=>{S.crmPipe=b.dataset.crmpipe;S.crmStage=b.dataset.crmstagego||null;if(b.dataset.crmstagego)S.crmSub="funil";render(true)});
  m.querySelectorAll("[data-crmstage]").forEach(b=>b.onclick=()=>{S.crmStage=b.dataset.crmstage;render()});
  m.querySelectorAll("[data-convf]").forEach(b=>b.onclick=()=>{S.crmConvF=b.dataset.convf;render()});
  m.querySelectorAll("[data-convfonte]").forEach(b=>b.onclick=()=>{S.crmFonte=b.dataset.convfonte;try{localStorage.setItem("crmFonte",S.crmFonte)}catch(_){}S.dc.conv=null;render()});
  const cbu=$("#convBusca");if(cbu)cbu.oninput=()=>{clearTimeout(window._cbu);window._cbu=setTimeout(()=>{S.crmConvQ=cbu.value;dcConv()},450)};
  lsegLiga();
  document.body.classList.toggle("chatcheio",S.tab==="crm"&&!!S.crmChat);
  m.querySelectorAll("[data-fotozoom]").forEach(b=>b.onclick=()=>fotoZoom(b.dataset.fotozoom));
  wavLiga(m);
  m.querySelectorAll("[data-lead]").forEach(b=>b.onclick=()=>{if(b.dataset.chat){abreChat({id:b.dataset.chat,lead:b.dataset.lead||null,tel:b.dataset.tel||"",nome:b.dataset.nome,quem:b.dataset.quem,foto:b.dataset.foto||""});return}if(b.dataset.lead)crmAbre(b.dataset.lead);else toast("Conversa sem cliente no CRM")});
  // conversa aberta: desce para a última mensagem quando abre ou chega mensagem nova
  const cb2=$("#chatBox");if(cb2&&S.dc.chat&&S.dc.chat.msgs){const ch=S.dc.chat,n=ch.msgs.length,fim=()=>{cb2.scrollTop=cb2.scrollHeight};
    // abre no fim (última mensagem); se você subiu para ler, a atualização automática não te tira do lugar
    if(S.dc.rolarChat||ch.rolar||n!==ch.vistos||ch.noFim!==false){fim();requestAnimationFrame(fim);setTimeout(fim,150);setTimeout(fim,600);
      cb2.querySelectorAll("img,audio").forEach(x=>x.addEventListener(x.tagName==="IMG"?"load":"loadedmetadata",()=>{if(ch.noFim!==false)fim()},{once:true}))}
    else cb2.scrollTop=ch.topo||0;
    S.dc.rolarChat=false;ch.rolar=false;ch.vistos=n;
    cb2.onscroll=()=>{ch.topo=cb2.scrollTop;ch.noFim=cb2.scrollTop+cb2.clientHeight>=cb2.scrollHeight-80}}
  chatMidiaBind();
  m.querySelectorAll("[data-crm],[data-crmwon],[data-crmlost],[data-crmlostok],[data-crmtotal]").forEach(b=>b.onclick=()=>crmAcao(b));
  m.querySelectorAll("[data-crmmove],[data-crmbatt],[data-crmlatt],[data-crmnovopipe]").forEach(s=>s.onchange=()=>crmMuda(s));
  const cb=$("#crmBusca");if(cb)cb.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();cb.blur();dcBuscar(cb.value)}};
  m.querySelectorAll("[data-cfgmeta]").forEach(b=>b.onclick=async()=>{const mm=b.dataset.cfgmeta;const c=JSON.parse(JSON.stringify(S.cfg||{}));c.metas=c.metas||{};c.metas[mm]=Object.assign({},c.metas[mm]||{},mm>=META_IND_INI?{ind:+v("cfgInd"+mm)||META_IND_PADRAO,acc:Math.max(0,+v("cfgAcc"+mm)||0)}:{fat:+v("cfgFat"+mm)||0,iph:+v("cfgIph"+mm)||0});S.cfg=c;if(await save("config/main",c))toast("Meta de "+mesNome(mm+"-01")+" salva")});
  m.querySelectorAll("[data-cfgtoque]").forEach(i=>i.onchange=()=>{const c=toqueCfg();c[i.dataset.cfgtoque]=i.checked;try{localStorage.setItem("gsToque",JSON.stringify(c))}catch(_){};if(i.dataset.cfgtoque==="vib"&&!i.checked)document.querySelectorAll("input.hap").forEach(x=>{x.parentElement&&x.parentElement.classList.remove("temhap");x.remove()});if(i.dataset.cfgtoque==="vib"&&i.checked){poeHap($("#tabbar"));poeHap($("#maisGrid"))}render()});
  // volume de 10 em 10: arrastando já muda o número; ao soltar (ou nos botões − +) grava e toca o clique
  const volGrava=n=>{n=Math.max(0,Math.min(10,Math.round(n)));const c=toqueCfg();c.vol=n/10;try{localStorage.setItem("gsToque",JSON.stringify(c))}catch(_){};const r=m.querySelector("[data-cfgvol]"),t=m.querySelector("#cfgVolTxt");if(r)r.value=n;if(t)t.textContent=n*10+"%";somClique()};
  m.querySelectorAll("[data-cfgvol]").forEach(i=>{i.oninput=()=>{const t=m.querySelector("#cfgVolTxt");if(t)t.textContent=(+i.value)*10+"%"};i.onchange=()=>volGrava(+i.value)});
  m.querySelectorAll("[data-cfgvolpasso]").forEach(b=>b.onclick=()=>{const r=m.querySelector("[data-cfgvol]");volGrava((r?+r.value:Math.round(toqueCfg().vol*10))+(+b.dataset.cfgvolpasso))});
  m.querySelectorAll("[data-ca]").forEach(b=>b.onclick=()=>{const v=b.dataset.ca;if(v==="rodar")return caRodar({op:"rodar"},"Montando a lista de hoje…");const[tipo,para]=v.split(":");caRodar({op:"tarefa",tipo,para,qtd:5})});
  m.querySelectorAll("[data-nt]").forEach(b=>b.onclick=()=>{const a=b.dataset.nt;if(a==="ativar")ntAtivar();else if(a==="desativar")ntDesativar();else if(a==="teste")ntTeste();else if(a==="min"){const p=ntPrefs();p.minimo=+$("#ntMin").value||0;ntPrefsSalvar(p)}});
  m.querySelectorAll("[data-ntmsgs]").forEach(i=>i.onchange=()=>{const p=ntPrefs();p.msgs=i.checked;ntPrefsSalvar(p)});
  m.querySelectorAll("[data-ntmodo]").forEach(b=>b.onclick=()=>{const p=ntPrefs();p.modo=b.dataset.ntmodo;ntPrefsSalvar(p)});
  m.querySelectorAll("[data-ntev]").forEach(b=>b.onchange=()=>{const p=ntPrefs();p.tons=Object.assign({},p.tons,{[b.dataset.ntev]:b.value});ntSalvaLocal(p);tocar(b.value);render()});
  m.querySelectorAll("[data-ntouvir]").forEach(b=>b.onclick=()=>tocar(b.dataset.ntouvir));
  m.querySelectorAll("[data-ntsom]").forEach(b=>b.onchange=()=>{const p=ntPrefs();p.som=b.checked;ntSalvaLocal(p)});
  m.querySelectorAll("[data-cxign],[data-cxvolta]").forEach(b=>b.onclick=async()=>{const c=S.cfg||{},ign=new Set((c.cxIgnorar||[]).map(String)),cont=new Set((c.cxContar||[]).map(String)),id=b.dataset.cxign||b.dataset.cxvolta;if(b.dataset.cxign){ign.add(id);cont.delete(id)}else{ign.delete(id);cont.add(id)}const ch={cxIgnorar:[...ign],cxContar:[...cont]};S.cfg=Object.assign({},c,ch);render();if(await save("config/main",ch,true))toast(b.dataset.cxign?"Venda fora da conta do caixa":"Venda voltou para a conta")});
  m.querySelectorAll("[data-estf]").forEach(b=>b.onclick=()=>{S.estF=b.dataset.estf;render()});
  m.querySelectorAll("[data-estedit]").forEach(b=>b.onclick=e=>{e.stopPropagation();estEditar(b.dataset.estedit)});accLigaBusca(m);
  // um toque: muda a situação no Mercado Fone e o aparelho já troca de lista
  m.querySelectorAll("[data-estsit]").forEach(b=>b.onclick=async e=>{e.stopPropagation();const[id,sit]=b.dataset.estsit.split("|"),x=(S.estoque||[]).find(z=>z.id==id);if(!x||b.disabled)return;b.disabled=true;b.textContent="…";
    try{const r=await fetch("/api/tool",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"estoqueEditar",id:x.id,mud:{situacao:+sit}})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&j.error.message)||"HTTP "+r.status);
      x.produtoDisponibilidadeId=+sit;x.disponibilidade=+sit===1?"Disponível para venda":"Laboratório";if(+sit===2)x.dataEntrada=TODAY;try{S.mcp.invalidate(MF,"Consultar_Estoque")}catch(_){}tique();toast(+sit===1?"✓ "+(x.aparelhoDescricao||"")+" voltou para a venda":"🔧 "+(x.aparelhoDescricao||"")+" foi para o laboratório");render()}
    catch(err){b.disabled=false;b.textContent=+sit===1?"✓ Disponível":"🔧 Lab";toast("Não mudou: "+err.message)}});
  m.querySelectorAll("[data-estresp]").length&&m.querySelectorAll("[data-estrespsalva]").forEach(b=>b.onclick=()=>{const k=b.dataset.estrespsalva,t=m.querySelector('[data-estresp="'+k+'"]');estSalva(D=>{D.resp=D.resp||{};D.resp[k]=t?t.value:""},true).then(ok=>ok&&toast("Resposta salva"))});
  m.querySelectorAll("[data-accabre]").forEach(b=>b.onclick=()=>{S.accDetQ="";S.accLinha=b.dataset.accabre;history.pushState({gsAcc:1},"",location.hash||"#estoque");window.scrollTo(0,0);render(true)});
  m.querySelectorAll("[data-lidabre]").forEach(b=>b.onclick=()=>{S.lidForm=b.dataset.lidabre;S.lidDia=TODAY;S.lidTmp=null;window.scrollTo(0,0);render(true)});
  m.querySelectorAll("[data-lidper]").forEach(b=>b.onclick=()=>{S.lidPer=b.dataset.lidper;render()});
  // notas do formulário: só marca o botão (sem redesenhar a tela, para não apagar o que já foi escrito)
  m.querySelectorAll("[data-lidgrp]").forEach(b=>b.onclick=()=>{const g=b.dataset.lidgrp,t=S.lidTmp;if(!t)return;const val=g==="hora"?b.dataset.lidval:+b.dataset.lidval;
    if(g==="hora")t.hora=t.hora===val?"":val;else t.notas[g]=t.notas[g]===val?undefined:val;
    m.querySelectorAll('[data-lidgrp="'+g+'"]').forEach(x=>x.setAttribute("aria-pressed",String(g==="hora"?t.hora===x.dataset.lidval:t.notas[g]===+x.dataset.lidval)))});
  const ld=m.querySelector("#lidData");if(ld)ld.onchange=()=>{if(!ld.value)return;S.lidDia=ld.value;S.lidTmp=null;render(true)};
  m.querySelectorAll("[data-vsel]").forEach(b=>b.onclick=()=>{S.vsel=b.dataset.vsel;render()});
  m.querySelectorAll("[data-adsper]").forEach(b=>b.onclick=()=>{S.adsPer=b.dataset.adsper;render();if(S.adsCamp)loadAdsDet();else loadAds()});
  m.querySelectorAll("[data-adscamp]").forEach(b=>b.onclick=()=>abreAdsCamp(b.dataset.adscamp));
  // quadro do CRM
  m.querySelectorAll("[data-tempal]").forEach(b=>b.onclick=()=>{salvaTema({pal:b.dataset.tempal});tique();render()});
  m.querySelectorAll("[data-tempalout]").forEach(b=>{b.oninput=()=>salvaTema({pal:b.value});b.onchange=()=>{salvaTema({pal:b.value});b.blur();render()}});
  m.querySelectorAll("[data-cfgvidro]").forEach(i=>{i.oninput=()=>{const t=temaLe();t.vidro=+i.value;try{localStorage.setItem("gs-tema",JSON.stringify(t))}catch(_){}temaVidro();const x=m.querySelector("#cfgVidroTxt");if(x)x.textContent=i.value+"%"};i.onchange=()=>{i.blur();render()}});
  m.querySelectorAll("[data-cfgvidropad]").forEach(b=>b.onclick=()=>{salvaTema({vidro:""});tique();render()});
  m.querySelectorAll("[data-fundofoto]").forEach(i=>i.onchange=async()=>{const f=i.files&&i.files[0];i.value="";if(!f)return;toast("Preparando a foto…");try{await fundoDaFoto(f);tique();toast("Fundo trocado");render()}catch(e){alert(e.message)}});
  m.querySelectorAll("[data-fundotira]").forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.fundotira;fundosGrava(FUNDOS_MEUS.filter(x=>x.id!==id));delete FUNDOS[id];const t=temaLe();salvaTema(t.fundo===id?{fundo:""}:{});tique();render()});
  m.querySelectorAll("[data-temafundo]").forEach(b=>b.onclick=()=>{salvaTema({fundo:b.dataset.temafundo});tique();render()});
  m.querySelectorAll("[data-metaabre]").forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();const k=b.dataset.metaabre;S.metaAberta=S.metaAberta||{};S.metaAberta[k]=!S.metaAberta[k];tique();render()});
  m.querySelectorAll("[data-temamodo]").forEach(b=>b.onclick=()=>{salvaTema({modo:b.dataset.temamodo});tique();render()});
  m.querySelectorAll("[data-temacor]").forEach(b=>b.onclick=()=>{salvaTema({cor:b.dataset.temacor});tique();render()});
  m.querySelectorAll("[data-qpipe]").forEach(b=>b.onclick=()=>{S.qd.pipe=b.dataset.qpipe;S.crmPipe=S.qd.pipe;S.qd.atend="todos";render(true)});
  m.querySelectorAll("[data-qnovo]").forEach(b=>b.onclick=()=>{S.qd.novo=S.qd.novo||{};render();setTimeout(()=>{const i=document.getElementById("qnNome");if(i)i.focus()},60)});
  m.querySelectorAll("[data-qnovofecha]").forEach(b=>b.onclick=()=>{S.qd.novo=null;render()});
  m.querySelectorAll("#qnNome,#qnEtapas").forEach(i=>i.oninput=()=>{if(S.qd.novo)S.qd.novo[i.id==="qnNome"?"nome":"etapas"]=i.value});
  m.querySelectorAll("[data-qnovosalva]").forEach(b=>b.onclick=async()=>{const nome=(document.getElementById("qnNome").value||"").trim(),et=(document.getElementById("qnEtapas").value||"").split(/\n/).map(x=>x.replace(/,/g," ").trim()).filter(Boolean);
    if(!nome)return alert("Dê um nome ao quadro.");if(!et.length)return alert("Coloque pelo menos uma etapa.");if((S.qd.funis||[]).some(f=>semAcento(f.nome)===semAcento(nome)))return alert("Já existe um quadro com esse nome.");
    b.disabled=true;b.textContent="Criando…";try{const r=await dcCall("DATACRAZY_pipeline_create",{name:nome,stages:et.join(","),group:"Comercial"});const id=r.id||(r.data&&r.data.id);
      S.qd.novo=null;S.qd.funis=null;S.dc._pipes=false;S.dc.pipes=null;await dcLimpa("DATACRAZY_pipeline_list","DATACRAZY_pipeline_stage_list");try{await dcDireto("op=pipes&fresco=1")}catch(_){}if(id){S.qd.pipe=id;S.crmPipe=id}toast("✓ Quadro "+nome+" criado");render(true)}
    catch(e){b.disabled=false;b.textContent="Criar quadro";alert("Não criou o quadro:\n\n"+e.message)}});
  m.querySelectorAll("[data-qatend]").forEach(b=>b.onclick=()=>{S.qd.atend=b.dataset.qatend;render()});
  m.querySelectorAll("[data-qmove]").forEach(b=>b.onclick=e=>{e.stopPropagation();qdEscolheEtapa(b.dataset.qmove)});
  m.querySelectorAll(".qcard[data-qlead]").forEach(c=>c.onclick=()=>{if(c.classList.contains("arrastando")||document.querySelector(".qfant"))return;S.crmPipe=S.qd.pipe;qdAbreConversa(c.dataset.qcard)});
  {const qb=m.querySelector("#qdBusca");if(qb)qb.oninput=()=>{S.qd.busca=qb.value;const t=semAcento(qb.value),d=qb.value.replace(/\D/g,"");m.querySelectorAll(".qcard").forEach(c=>{const tx=semAcento(c.textContent);c.style.display=!t||tx.includes(t)||(d&&c.textContent.replace(/\D/g,"").includes(d))?"":"none"})}}
  qdArrasta(m);
  // páginas do menu de Vendas
  {const vb=m.querySelector("#vdCliBusca");if(vb)vb.oninput=()=>{S.vdCliBusca=vb.value;const t=semAcento(vb.value);m.querySelectorAll("details.card").forEach(d=>{d.style.display=!t||semAcento(d.querySelector("summary").textContent).includes(t)?"":"none"})}}
  {const vb=m.querySelector("#vnova");if(vb&&!vb.dataset.ok){vb.dataset.ok="1";vnMonta(vb)}}
  m.querySelectorAll("[data-vdcliord]").forEach(b=>b.onclick=()=>{S.vdCliOrd=b.dataset.vdcliord;render(true)});
  m.querySelectorAll("[data-trafmes]").forEach(b=>b.onclick=()=>{S.traf.mes=b.dataset.trafmes;render(true)});
  m.querySelectorAll("[data-avaldias]").forEach(b=>b.onclick=()=>{S.avalDias=b.dataset.avaldias;render();loadAval(true)});
  m.querySelectorAll("[data-estcat]").forEach(b=>b.onclick=()=>{S.estCat=b.dataset.estcat;window.scrollTo(0,0);render(true)});
  m.querySelectorAll("[data-estabre]").forEach(b=>b.onclick=()=>estAbreLivro(b.dataset.estabre));
  m.querySelectorAll("[data-estfiltro]").forEach(b=>b.onclick=()=>{S.estFiltro=b.dataset.estfiltro;render(true)});
  m.querySelectorAll("[data-estfonte]").forEach(b=>b.onclick=()=>{estFonte=Math.max(.9,Math.min(1.6,Math.round((estFonte+(+b.dataset.estfonte)*.1)*100)/100));try{localStorage.setItem("gsFonte",estFonte)}catch(_){}const t=m.querySelector(".esttexto");if(t)t.style.fontSize=estFonte+"rem"});
  m.querySelectorAll("[data-estsalvanota]").forEach(b=>b.onclick=()=>{const id=b.dataset.estsalvanota,t=m.querySelector('[data-estnota="'+id+'"]');estSalva(D=>{D.notas=D.notas||{};D.notas[id]=t?t.value:""},true).then(ok=>ok&&toast("Anotação salva"))});
  m.querySelectorAll("[data-estvai]").forEach(b=>b.onclick=()=>estVaiPag(+b.dataset.estvai));
  m.querySelectorAll("[data-estpag]").forEach(b=>b.onclick=()=>{if(b.dataset.estpag==="fim"){toast("Livro concluído! 🎉 Parabéns pela leitura.");ACT.estIndice();return}estVaiPag(+b.dataset.estpag)});
  // arrastar para o lado vira a página
  const pgEl=m.querySelector(".estpagina");if(pgEl){let x0=null,y0=0;pgEl.ontouchstart=e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY};
    pgEl.ontouchend=e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){const b=estLivros().find(z=>z.id===S.estLivro),N=b?estPags(b).length:0,i=S.estPag||0;
      if(dx<0&&i<N-1)estVaiPag(i+1);else if(dx>0&&i>0)estVaiPag(i-1)}}}
  // formulário de criar anúncio: guarda cada campo ao digitar (sem redesenhar a tela); escolhas de lista redesenham
  m.querySelectorAll("[data-an]").forEach(i=>{const k=i.dataset.an;i.oninput=()=>{if(S.an)S.an[k]=i.value};
    if(i.tagName==="SELECT")i.onchange=()=>{if(!S.an)return;S.an[k]=i.value;if(k==="camp"){if(i.value==="nova")S.an.conjModo="novo";anCarregaConj()}render(true)}});
  m.querySelectorAll("[data-anconj]").forEach(b=>b.onclick=()=>{if(S.an){S.an.conjModo=b.dataset.anconj;render(true)}});
  for(const[at,k]of[["data-anso","so"],["data-andisp","disp"],["data-anloc","locModo"]])m.querySelectorAll("["+at+"]").forEach(b=>b.onclick=()=>{if(S.an){S.an[k]=b.getAttribute(at);render(true)}});
  m.querySelectorAll("[data-anposm]").forEach(b=>b.onclick=()=>{if(S.an){S.an.posAuto=b.dataset.anposm==="auto";render(true)}});
  m.querySelectorAll("[data-anpos]").forEach(b=>b.onclick=()=>{const A=S.an;if(!A)return;const[g,k]=b.dataset.anpos.split(":"),L=A[g];const i=L.indexOf(k);if(i>=0)L.splice(i,1);else L.push(k);b.setAttribute("aria-pressed",String(i<0))});
  m.querySelectorAll("[data-ancidpoe]").forEach(b=>b.onclick=()=>{const A=S.an;if(!A||A.cidades.some(c=>c.key===b.dataset.ancidpoe))return;A.cidades.push({key:b.dataset.ancidpoe,nome:b.dataset.ancidnome,raio:25});A.busca=null;render(true)});
  m.querySelectorAll("[data-ancidtira]").forEach(b=>b.onclick=()=>{if(S.an){S.an.cidades.splice(+b.dataset.ancidtira,1);render(true)}});
  m.querySelectorAll("[data-anraio]").forEach(s=>s.onchange=()=>{if(S.an)S.an.cidades[+s.dataset.anraio].raio=+s.value});
  const cidB=m.querySelector("#anCidBusca");if(cidB)cidB.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();ACT.anCidBusca()}};
  m.querySelectorAll("[data-adssug]").forEach(b=>b.onclick=()=>{const x=((S.adsSug||{}).itens||[])[+b.dataset.adssug];if(!x||!x.acao||S.adsMexendo)return;
    if(!confirm(x.titulo+"?\n\n"+x.porque))return;b.disabled=true;adsMexe(x.acao.op==="liga"?{op:"liga",id:x.acao.id,ativo:x.acao.ativo}:{op:"orcamento",id:x.acao.id,valor:x.acao.valor},"Feito: "+x.acao.rotulo).then(()=>{S.adsSug=null;loadAdsExtra(true)})});
  m.querySelectorAll("[data-iaap]").forEach(b=>b.onclick=()=>{const I=S.adsIa,x=((I||{}).itens||[])[+b.dataset.iaap];if(!x||!x.acao||S.adsMexendo)return;
    if(!confirm(x.titulo+"?\n\n"+x.porque))return;b.disabled=true;adsMexe(x.acao.op==="liga"?{op:"liga",id:x.acao.id,ativo:x.acao.ativo}:{op:"orcamento",id:x.acao.id,valor:x.acao.valor},"Feito: "+x.acao.rotulo).then(()=>{x.aplicada=true;iaPost({op:"ia_aplicou",em:I.em,i:x.i!=null?x.i:+b.dataset.iaap}).catch(()=>{});render()})});
  m.querySelectorAll("[data-iacria]").forEach(b=>b.onclick=()=>{const x=((S.adsIa||{}).itens||[])[+b.dataset.iacria];if(!x)return;const cs=(S.ads[S.adsPer]||{campanhas:[]}).campanhas;
    abreCriarAnuncio(x.criar&&x.criar.conjunto?{camp:(cs.find(c=>c.rodando)||cs[0]||{}).id,conjunto:x.criar.conjunto}:null)});
  m.querySelectorAll("[data-capimodo]").forEach(b=>b.onclick=()=>{const md=b.dataset.capimodo;if(md==="ligado"&&!confirm("Ligar de verdade? As vendas passam a contar nas campanhas do Facebook."))return;capiPost({op:"capi_cfg",modo:md}).then(c=>{S.capi={...S.capi,...c};render()}).catch(e=>toast(e.message))});
  m.querySelectorAll("[data-iacopia]").forEach(b=>b.onclick=()=>{const t=((S.adsIa||{}).textos||[])[+b.dataset.iacopia];if(t)copyText(t.texto,b)});
  m.querySelectorAll("[data-iaesq]").forEach(b=>b.onclick=()=>{const l=((S.adsIa||{}).licoes||[])[+b.dataset.iaesq];if(!l||!confirm("Esquecer esta lição?\n\n"+l.t))return;iaPost({op:"ia_esquece",i:+b.dataset.iaesq}).then(r=>{S.adsIa.licoes=r.licoes;render()}).catch(e=>toast(e.message))});
  m.querySelectorAll("[data-adssugcria]").forEach(b=>b.onclick=()=>{const x=((S.adsSug||{}).itens||[])[+b.dataset.adssugcria];if(!x)return;const cs=(S.ads[S.adsPer]||{campanhas:[]}).campanhas;
    abreCriarAnuncio(x.criar&&x.criar.conjunto?{camp:(cs.find(c=>c.rodando)||cs[0]||{}).id,conjunto:x.criar.conjunto}:null)});
  const aq=m.querySelector("#anArq");if(aq)aq.onchange=()=>anLeArquivo(aq.files&&aq.files[0]);
  const al=m.querySelector("[data-anliga]");if(al)al.onclick=()=>{if(S.an){S.an.ligado=!S.an.ligado;render(true)}};
  // chavinha: um toque liga/pausa direto (pedido do Paulo, 31/10); para voltar, é só tocar de novo
  m.querySelectorAll("[data-adsliga]").forEach(b=>b.onclick=e=>{e.stopPropagation();if(S.adsMexendo)return;const liga=b.getAttribute("aria-checked")!=="true";
    b.setAttribute("aria-checked",String(liga));adsMexe({op:"liga",id:b.dataset.adsliga,ativo:liga},(liga?"Ligado: ":"Pausado: ")+b.dataset.adsnome)});
  m.querySelectorAll("[data-adsorc]").forEach(b=>b.onclick=()=>{if(S.adsMexendo)return;const at=+b.dataset.adsval||0;
    const v=prompt("Novo orçamento por dia (R$) para \""+b.dataset.adsnome+"\""+(at?"\nHoje: R$ "+at.toFixed(2).replace(".",","):""),at?String(at).replace(".",","):"");if(v===null)return;
    const n=+String(v).replace(/[^\d,\.]/g,"").replace(/\.(?=\d{3})/g,"").replace(",",".");if(!(n>=5&&n<=3000)){toast("Valor entre R$ 5 e R$ 3.000");return}
    if(!confirm("Mudar o orçamento para R$ "+n.toFixed(2).replace(".",",")+" por dia?"))return;adsMexe({op:"orcamento",id:b.dataset.adsorc,valor:n},"Orçamento agora R$ "+n.toFixed(2).replace(".",",")+"/dia")});
  m.querySelectorAll("[data-per]").forEach(b=>b.onclick=()=>{S.per=b.dataset.per;render()});
  m.querySelectorAll("[data-pdia]").forEach(b=>b.onclick=()=>{S.procDia=+b.dataset.pdia;render()});
  m.querySelectorAll("[data-pstatus]").forEach(b=>b.onclick=async()=>{const k=S.sub;const st=Object.assign({},S.projetos[k]||{},{status:b.dataset.pstatus});S.projetos[k]=st;render();await save("projetos/"+k,st)});
  m.querySelectorAll("[data-ppasso]").forEach(c=>c.onchange=async()=>{const k=S.sub;const st=JSON.parse(JSON.stringify(S.projetos[k]||{}));st.passos=st.passos||{};st.passos[c.dataset.ppasso]=c.checked;if(!st.status)st.status="em andamento";S.projetos[k]=st;await save("projetos/"+k,st)});
  m.querySelectorAll("[data-comb]").forEach(c=>c.onchange=async()=>{const id=curAlinId();const A=JSON.parse(JSON.stringify(S.alin[id]||{}));A.combinados[c.dataset.comb].ok=c.checked;S.alin[id]=A;await save("alinhamento/"+id,A)});
  m.querySelectorAll("[data-chefe]").forEach(c=>c.onchange=async()=>{const L=JSON.parse(JSON.stringify(S.lid||{}));L.chefe[c.dataset.chefe].ok=c.checked;S.lid=L;await save("lideranca/main",L)});
  // calculadora: campos atualizam sem perder foco
  const cmap={cDesc:"desconto",cPreco:"preco",cCusto:"custo",cEnt:"entrada",cUs:"usado",cRev:"revenda",cForma:"forma",cAcr:"acrescimo",cEst:"estado",cTrM:"trModelo",cTrG:"trGb",cTrC:"trCor"};
  Object.entries(cmap).forEach(([id,k])=>{const el=$("#"+id);if(!el)return;el.onchange=()=>{S.calc[k]=el.value;clearTimeout(window._ct);window._ct=setTimeout(()=>{const ae=document.activeElement,a=ae&&ae.tagName!=="SELECT"&&ae.id;renderNow();if(a&&$("#"+a))$("#"+a).focus()},0)}});
  m.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>ACT[b.dataset.act]&&ACT[b.dataset.act](b))}
function renderNow(){$("#main").innerHTML='<section class="view">'+VIEWS[S.tab]()+'</section>';bind()}
function curAlinId(){const P=periodo(S.per);return S.vsel.replace(/\W+/g,"_")+"_"+P.key}
const v=id=>($("#"+id)||{}).value||"";
const ACT={
 logout:()=>{if(confirm("Sair do app neste iPhone? Para entrar de novo vai pedir a senha."))gsLogout()},
 testeClique:()=>{toast(toqueCfg().som?"Clique de teste":"Som de clique desligado")},
 calcModeloAbre:()=>{S.calcModEd=!S.calcModEd;renderNow()},
 calcModeloFecha:()=>{S.calcModEd=false;renderNow()},
 calcModeloSalva:async()=>{const ta=$("#calcModeloTa");if(!ta)return;const t=ta.value.trim();if(!t)return alert("Escreva o modelo da mensagem.");const c=JSON.parse(JSON.stringify(S.cfg||{}));c.calcModelo=t===CALC_MODELO?"":t;S.cfg=c;if(await save("config/main",c)){toast("✓ Deu tudo certo: modelo salvo como padrão");S.calcModEd=false;renderNow()}},
 calcModeloOriginal:async()=>{const c=JSON.parse(JSON.stringify(S.cfg||{}));c.calcModelo="";S.cfg=c;if(await save("config/main",c)){toast("✓ Voltou ao modelo original");renderNow()}},
 atualizarApp:async()=>{toast("Atualizando…");try{const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));const r=await navigator.serviceWorker.getRegistration();if(r)await r.update()}catch(_){}location.reload()},
 backup:()=>gsBackup().catch(()=>toast("Não gerou o backup")),
 restore:()=>{if(!confirm("Restaurar apaga o que está no aparelho agora e coloca o conteúdo do backup. Continuar?"))return;gsRestore().then(n=>toast("Backup restaurado ("+n+" itens)"),e=>toast("Não restaurou: "+(e.message||e)))},
 refresh:()=>{refreshAll();toast("Atualizando…")}, crmRefresh:()=>{loadCRM(true);loadPreVenda(true);toast("Atualizando o funil…")},
 savePlano:async()=>{const t=v("planoEdit").trim();if(!t)return;if(await save("plano/"+TODAY,{texto:t,origem:"Editado por você em "+new Date().toLocaleTimeString("pt-BR",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}),dia:TODAY}))toast("Plano salvo")},
 addDiario:async()=>{const t=v("dTxt").trim();if(!t||!S.db)return;try{await S.db.collection("diario").add({dia:TODAY,tipo:v("dTipo"),quem:v("dQuem"),txt:t,em:Date.now()});$("#dTxt").value="";toast("Registrado")}catch(e){toast("Não salvou")}},
 saveMeta:async()=>{const m=S.mesSel;const c=JSON.parse(JSON.stringify(S.cfg||{}));c.metas=c.metas||{};c.metas[m]=Object.assign({},c.metas[m]||{},{fat:+v("metaFat")||0,iph:+v("metaIph")||0});S.cfg=c;if(await save("config/main",c))toast("Meta salva")},
 saveTaxas:async()=>{const c=JSON.parse(JSON.stringify(S.cfg||{}));c.taxas={};c.taxasV=4;document.querySelectorAll("[data-taxa]").forEach(i=>c.taxas[i.dataset.taxa]=+i.value||0);S.cfg=c;if(await save("config/main",c))toast("Taxas salvas")},
 calcReset:()=>{S.calcB={est:"",orc:""};S.calc={item:"",nome:"",preco:"",custo:"",entrada:"",usado:"",revenda:"",forma:"12",acrescimo:"repassar",trModelo:"",trGb:"",trCor:""};renderNow()},
 saveProc:async()=>{const it=v("procEdit").split("\n").map(s=>s.trim()).filter(Boolean);if(await save("processos/"+S.procDia,{itens:it}))toast("Roteiro salvo")},
 resetProc:async()=>{if(S.db){try{await S.db.doc("processos/"+S.procDia).delete();toast("Voltou ao padrão")}catch(_){}}},
 saveCob:async()=>{const c=JSON.parse(JSON.stringify(S.cfg||{}));c.cobrancas=v("cobEdit").split("\n").map(s=>s.trim()).filter(Boolean);if(await save("config/main",c))toast("Cobranças salvas")},
 savePNotas:async()=>{const k=S.sub;const st=Object.assign({},S.projetos[k]||{},{notas:v("pNotas")});if(await save("projetos/"+k,st))toast("Anotações salvas")},
 addComb:async()=>{const t=v("cTxt").trim();if(!t)return;const id=curAlinId();const A=JSON.parse(JSON.stringify(S.alin[id]||{}));A.combinados=A.combinados||[];A.combinados.push({txt:t,resp:v("cResp"),prazo:v("cPrazo")?fdate(v("cPrazo")):"",ok:false});A.vend=S.vsel;A.periodo=periodo(S.per).n;S.alin[id]=A;if(await save("alinhamento/"+id,A)){render()}},
 saveAlin:async()=>{const id=curAlinId();const A=Object.assign({},S.alin[id]||{},{obs:v("aObs"),dec:v("aDec"),vend:S.vsel,periodo:periodo(S.per).n});S.alin[id]=A;if(await save("alinhamento/"+id,A))toast("Alinhamento salvo")},
 addOO:async()=>{const t=v("ooTxt").trim();if(!t)return;const L=JSON.parse(JSON.stringify(S.lid||{}));(L.oneonones=L.oneonones||[]).push({quem:v("ooQuem"),txt:t,prox:v("ooProx"),dia:TODAY});if(await save("lideranca/main",L))toast("Registrado")},
 addRec:async()=>{const t=v("rcTxt").trim();if(!t)return;const L=JSON.parse(JSON.stringify(S.lid||{}));(L.reconhecimentos=L.reconhecimentos||[]).push({quem:v("rcQuem"),txt:t,dia:TODAY});if(await save("lideranca/main",L))toast("Registrado")},
 addClima:async()=>{const L=JSON.parse(JSON.stringify(S.lid||{}));(L.clima=L.clima||[]).push({quem:v("clQuem"),nota:+v("clNota"),txt:v("clTxt"),sem:segunda(TODAY),dia:TODAY});if(await save("lideranca/main",L))toast("Registrado")},
 addChefe:async()=>{const t=v("chTxt").trim();if(!t)return;const L=JSON.parse(JSON.stringify(S.lid||{}));(L.chefe=L.chefe||[]).push({txt:t,ok:false});if(await save("lideranca/main",L))toast("Adicionado")},
 adsAtualiza:()=>{S.ads[S.adsPer]&&(S.ads[S.adsPer].em=0);loadAds(true);render()},
 estFeito:()=>estSalva(D=>{D.feitos=D.feitos||{};D.feitos[TODAY]=!D.feitos[TODAY]}).then(ok=>ok&&(S.est.feitos||{})[TODAY]&&toast("Boa! Sequência de "+estSeq()+" dia"+(estSeq()===1?"":"s")+" lendo 🔥")),
 estOuve:()=>estFala(),
 estPara:()=>{estPara();render()},
 estIndice:()=>{estPara();if((history.state||{}).gsEst==="leitor"){history.back();return}S.estLeitor=false;window.scrollTo(0,0);render(true)},
 estFechaLivro:()=>{estPara();if((history.state||{}).gsEst==="indice"){history.back();return}S.estLivro=null;S.estLeitor=false;window.scrollTo(0,0);render(true)},
 anAbre:()=>abreCriarAnuncio(),
 vdMenu:()=>vdMenu(),
 eqVendas:()=>{S.eqVer=!S.eqVer;tique();render()},
 eqPlacar:()=>{S.eqPlacar=!S.eqPlacar;tique();render()},
 vnAbre:()=>{S.vdPag="nova";history.pushState({gsVdPag:1},"",location.hash||"#vendas");window.scrollTo(0,0);render(true)},
 vdPagFecha:()=>{S.vnFeita=null;if((history.state||{}).gsVdPag){history.back();return}S.vdPag=null;render(true)},
 accFecha:()=>{if((history.state||{}).gsAcc){history.back();return}S.accLinha=null;render(true)},
 trafAbre:()=>{S.traf={mes:TODAY.slice(0,7)};history.pushState({gsTraf:1},"",location.hash||"#ads");window.scrollTo(0,0);render(true)},
 trafFecha:()=>{if((history.state||{}).gsTraf){history.back();return}S.traf=null;render(true)},
 avalAbre:()=>{S.lidAval=true;history.pushState({gsAval:1},"",location.hash||"#lideranca");window.scrollTo(0,0);render(true);loadAval()},
 avalFecha:()=>{if((history.state||{}).gsAval){history.back();return}S.lidAval=false;render(true)},
 adsMelhor:()=>{S.adsMelhor=true;history.pushState({gsAdsMelhor:1},"",location.hash||"#ads");window.scrollTo(0,0);render(true);loadAdsExtra()},
 iaRoda:()=>iaRoda(),
 estCadastro:()=>estCadastroAbre(),
 imeiCheca:()=>imeiChecaAbre(),
 capiSalvaCod:()=>{const v=(document.getElementById("capiCod")||{}).value||"";capiPost({op:"capi_cfg",codigo:v}).then(c=>{S.capi={...S.capi,...c};toast("Código salvo");render()}).catch(e=>toast(e.message))},
 capiAgora:()=>{toast("Mandando as vendas para o Meta…");capiPost({op:"capi_rodar"}).then(r=>{toast(r.aviso||(r.enviadas?r.enviadas+" venda(s) enviada(s)":"Nenhuma venda nova para mandar"));S.capi=null;loadCapi()}).catch(e=>toast(e.message))},
 iaEnsina:()=>{const el=document.getElementById("iaLicao"),t=(el&&el.value||"").trim();if(!t)return;iaPost({op:"ia_licao",texto:t}).then(r=>{S.adsIa.licoes=r.licoes;toast("Ela vai lembrar disso");render()}).catch(e=>toast(e.message))},
 adsMelhorFecha:()=>{if((history.state||{}).gsAdsMelhor){history.back();return}S.adsMelhor=false;render(true)},
 anCidBusca:async()=>{const A=S.an,i=$("#anCidBusca");if(!A||!i||i.value.trim().length<2)return;const q=i.value.trim();A.busca="...";render(true);
  try{A.busca=await adsGet("op=local&q="+encodeURIComponent(q))}catch(e){A.busca=[];toast(e.message)}render(true)},
 anFecha:()=>{if(S.anProg)return;if((history.state||{}).gsAdsNovo){history.back();return}S.an=null;render(true)},
 anPublica:()=>anPublica(),
 adsVolta:()=>{if((history.state||{}).gsAds){history.back();return}S.adsCamp=null;S.adsDet=null;render(true)},
 copiaEstoque:b=>{if(!S.estoque){toast("Estoque ainda carregando");return}copyText(S.estF==="lab"?estTextoLab():estTextoDono(),b)},
 copiaPedido:b=>{const P=estPedir();if(P&&P.length)copyText(estTextoPedido(P),b)},
 lidFecha:()=>{S.lidForm=null;S.lidTmp=null;render(true)},
 lidSalva:async()=>{const t=S.lidTmp||{notas:{}},dia=S.lidDia||TODAY,k=S.lidForm;const notas={};CRIT.forEach(([c])=>{if(t.notas[c])notas[c]=t.notas[c]});
  const ficha={hora:t.hora||"",notas,bem:v("lidBem").trim(),melhorar:v("lidMelhorar").trim(),em:Date.now()};
  if(!ficha.hora&&!Object.keys(notas).length&&!ficha.bem&&!ficha.melhorar){toast("Marque pelo menos uma nota");return}
  const L=JSON.parse(JSON.stringify(S.lid||{}));L.dias=L.dias||{};L.dias[dia]=Object.assign({},L.dias[dia],{[k]:ficha});
  if(await save("lideranca/main",L)){S.lid=L;toast("Dia salvo");S.lidForm=null;S.lidTmp=null;render(true)}},
 saveDev:async()=>{const L=Object.assign({},S.lid||{},{dev:v("devTxt")});if(await save("lideranca/main",L))toast("Salvo")}
};
gsLogin().then(boot);
// Atualização automática do app (todos os acessos): procura versão nova a cada 2 min e ao voltar para o app;
// quando a versão nova assume, recarrega sozinho — mas não no meio de uma digitação (espera sair do campo ou o app ir para o fundo).
if("serviceWorker" in navigator){navigator.serviceWorker.register("/sw.js").catch(()=>{});let _swRel=false,_swPend=false;
  // caixa de mensagem do chat vazia (ou só com a pré-resposta automática) não conta como "digitando": no Atendimento o cursor fica sempre nela e o app nunca atualizava
  const digitando=()=>{const a=document.activeElement;if(a&&a.id==="chatMsg"&&(!a.value.trim()||a.dataset.pre==="1"))return!!document.querySelector(".vdmodal,#prModal");if(a&&a.isContentEditable)return true;return!!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&String(a.value||"").trim())||!!document.querySelector(".vdmodal,#prModal")};
  siVivo(()=>{if(_swPend&&!_swRel&&!digitando()){_swRel=true;location.reload()}},5000);
  const recarrega=()=>{if(_swRel)return;if(document.visibilityState==="visible"&&digitando()){_swPend=true;return}_swRel=true;location.reload()};
  if(navigator.serviceWorker.controller)navigator.serviceWorker.addEventListener("controllerchange",recarrega);
  const procura=()=>navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{});
  siVivo(()=>{if(document.visibilityState==="visible")procura()},120000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")procura();else if(_swPend){_swRel=true;location.reload()}});
  document.addEventListener("focusout",()=>{if(_swPend)setTimeout(()=>{if(!digitando())recarrega()},400)});}
// Copiloto no celular: toque na barrinha abre e fecha (recolhido deixa a caixa de escrever sempre à vista)
document.addEventListener("click",e=>{const t=e.target,b=t&&t.closest&&t.closest("#iaSug");if(!b||!document.body.classList.contains("chatcheio")||!matchMedia("(max-width:760px)").matches)return;if(t.closest("button,a,textarea,input,select"))return;b.classList.toggle("ab")});

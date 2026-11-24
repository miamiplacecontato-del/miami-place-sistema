// PRÉ-RESPOSTA AUTOMÁTICA (1º contato): quando o cliente chega (anúncio, site, formulário) e ninguém respondeu ainda,
// o campo de mensagem já abre com a apresentação pronta: "Letícia, prazer! Meu nome é Paulo..." — é só revisar e mandar junto com as tabelas.
// Não manda nada sozinho. Se a pessoa já começou a digitar, não mexe.
S.preResp={};
const PR_AUTO=/bem[- ]?vindo|mensagem de sauda|aus[eê]ncia|obrigad[oa] (por|pelo) (seu )?contato|em breve (um|nossa|retornaremos)/i;
function prPrimeiro(n){n=String(n||"").trim().split(/\s+/)[0]||"";if(!n||/\d|^\+|^cliente$/i.test(n))return"";return n.charAt(0).toUpperCase()+n.slice(1).toLowerCase()}
// nome do cliente: "Nome:" do formulário → "meu nome é…" → mensagem só com o nome ("William") → o que a IA achou → nome do contato
const PR_NAO_NOME=/^(oi+|ola|olá|sim|nao|não|ok|okay|obrigad[oa]|bom|boa|tudo|blz|beleza|valeu|show|top|certo|opa|hmm+|isso|pode|quero|quanto|qual|cade|cadê|bem|otimo|ótimo|perfeito|massa|tranquilo|claro|aguardo|vlw|tmj|amem|amém|iphone|pix|cartao|cartão|dinheiro|lacrado|seminovo)$/i;
function prNomeCli(C,msgs){const rec=msgs.filter(m=>m.received),tudo=rec.map(m=>String(m.body||"")).join("\n");
  const sug=(S.iaSug||{})[C.id]||{};
  return prPrimeiro(prCampo(tudo,"Nome"))||prPrimeiro((tudo.match(/(?:meu nome [eé]|me chamo|aqui [eé] (?:a|o)|sou (?:a|o))\s+([A-Za-zÀ-ú]{3,})/i)||[])[1])
   ||prPrimeiro((rec.map(m=>String(m.body||"").trim()).reverse().find(b=>/^[A-ZÀ-Ú][a-zà-ú]{2,15}$/.test(b)&&!PR_NAO_NOME.test(b))||""))
   ||prPrimeiro(sug.nome)||prPrimeiro(C.nome)}
function prCampo(txt,rot){const m=String(txt||"").match(new RegExp("(?:^|\\n)\\s*"+rot+"\\s*:\\s*([^\\n]+)","i"));return m?m[1].trim().replace(/[.!]+$/,""):""}
function prTexto(C,msgs){
  const rec=msgs.filter(m=>m.received),env=msgs.filter(m=>!m.received);
  // só no começo: nenhuma resposta nossa depois que o cliente escreveu (saudação automática não conta)
  const primRec=rec[0];if(!primRec)return"";
  const humanas=env.filter(m=>!PR_AUTO.test(String(m.body||""))&&Date.parse(m.createdAt)>=Date.parse(primRec.createdAt));
  if(humanas.length)return"";
  if(!msgs[msgs.length-1].received)return"";
  const tudo=rec.map(m=>String(m.body||"")).join("\n");
  const anterior=env.some(m=>!PR_AUTO.test(String(m.body||""))&&Date.parse(m.createdAt)<Date.parse(primRec.createdAt));
  const cli=prNomeCli(C,msgs);
  const eu=prPrimeiro(S.nome)||"Paulo";
  let quer=prCampo(tudo,"Procuro")||prCampo(tudo,"Modelo")||"";
  const mod=(quer+" "+tudo).match(/iphone\s*\d{1,2}\s*(?:pro\s*max|pro|plus|max|mini|e)?/i);
  const especifico=mod&&/\d/.test(mod[0])?mod[0].replace(/\s+/g," ").replace(/iphone/i,"iPhone").replace(/\b(pro|max|plus|mini)\b/gi,w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).trim():"";
  const ola=(cli?cli+", prazer! ":"Olá, prazer! ")+"Meu nome é "+eu+" 😊 ";
  const acao=anterior?"Vou dar continuidade no seu atendimento.":"Vou dar início no seu atendimento.";
  const fim=especifico?" Vi que você tem interesse no "+especifico+", já vou te mandar as opções que tenho aqui na loja! Tem preferência de cor ou armazenamento?":" Vou te apresentar todos os iPhones da loja. Me fala qual modelo específico você tem interesse que eu te mando aqui!";
  return ola+acao+fim}
// TROCA DE ATENDENTE: a conversa vinha com outro vendedor (mensagens assinadas "*Luiz GDS:*") e quem está logado ainda não
// falou com esse cliente → começa se apresentando ("…meu nome é Paulo, vou dar continuidade no seu atendimento") + a resposta do Copiloto.
const prSemAc=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
function prTroca(C,msgs,sug){const u=msgs[msgs.length-1];if(!u||!u.received)return"";
  const eu=prPrimeiro(S.nome)||"Paulo",loja=msgs.filter(m=>!m.received&&!PR_AUTO.test(String(m.body||"")));
  const ass=loja.map(m=>(String(m.body||"").match(/^\s*\*([^*:\n]{2,40}):\*/)||[])[1]).filter(Boolean);
  if(!ass.length||ass.some(a=>prSemAc(a).split(/\s+/)[0]===prSemAc(eu)))return"";
  const tudo=msgs.filter(m=>m.received).map(m=>String(m.body||"")).join("\n");
  const cli=prNomeCli(C,msgs);
  const intro=(cli?cli+", tudo bem? ":"Oi, tudo bem? ")+"Prazer, meu nome é "+eu+" 😊 Vou dar continuidade no seu atendimento por aqui!";
  const ok=sug&&sug.mensagem&&Date.parse(sug.analisado_em||0)>=Date.parse(u.createdAt);
  const resto=ok?String(sug.mensagem).replace(/^\s*(oi+|ol[aá]|fala|opa|e a[ií]|bom dia|boa tarde|boa noite)\b[^!?.\n]*[!?.,]+\s*/i,"").replace(/^./,c=>c.toUpperCase()):"";
  return intro+(resto?"\n\n"+resto:"")}
// quem está atendendo de verdade = quem assinou a última mensagem da loja ("*Paulo Cesar:*"); sem assinatura, o atendente do DataCrazy
function quemAtende(C){const ch=S.dc&&S.dc.chat;if(C&&ch&&ch.id===C.id&&ch.msgs)for(let i=ch.msgs.length-1;i>=0;i--){const m=ch.msgs[i];if(m.received)continue;const a=(String(m.body||"").match(/^\s*\*([^*:\n]{2,40}):\*/)||[])[1];if(a)return a.trim()}
  const env=(S.envios||[]).filter(e=>C&&e.conv===C.id);if(env.length)return S.nome||"Paulo Cesar";return C&&C.quem||""}
function preResposta(C,ch){try{const q=document.getElementById("c3quem"),n=quemAtende(C)||"Sem vendedor";if(q&&q.textContent!==n)q.textContent=n}catch(_){}if(!C||!ch||!ch.msgs||!ch.msgs.length||/^g:/.test(String(C.id)))return;
  const sug=(S.iaSug||{})[C.id],k=String(C.id),chave=ch.msgs.length+"|"+(sug&&sug.mensagem||"");if(S.preResp[k]===chave)return;S.preResp[k]=chave;
  const ta=document.getElementById("chatMsg");if(!ta||(ta.value.trim()&&ta.dataset.pre!=="1"))return;
  // 2º caso: a loja falou por último e o cliente sumiu há 20+ min → a reativação do Copiloto (com contexto) já vem escrita
  const u=ch.msgs[ch.msgs.length-1],sil=u&&!u.received?Date.now()-Date.parse(u.createdAt):0;
  const t=prTexto(C,ch.msgs)||prTroca(C,ch.msgs,sug)||(sil>=20*60000&&sil<3*36e5&&sug&&sug.mensagem&&Date.parse(sug.analisado_em||0)>Date.parse(u.createdAt)+15*60000?sug.mensagem:"");if(!t)return;
  ta.value=t;ta.dataset.pre="1";ta.dispatchEvent(new Event("input",{bubbles:true}));
  try{ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,160)+"px"}catch(_){}}
// mexeu no texto pronto: vira texto seu (a IA não sobrescreve mais e o app não se atualiza no meio)
document.addEventListener("input",e=>{if(e.isTrusted&&e.target&&e.target.id==="chatMsg")delete e.target.dataset.pre},true);

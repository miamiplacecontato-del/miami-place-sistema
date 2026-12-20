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
// modelos que não existem mais lacrados (mesma lista da 💲 Tabela de preços; padrão = a do servidor)
const PR_SEM_LAC="iPhone 11, 12, 13, 14, 14 Plus, 14 Pro, 14 Pro Max, 15, 15 Plus, 15 Pro, 15 Pro Max, 16 Pro, 16 Pro Max";
function prModNorm(t){return String(t||"").toLowerCase().replace(/iphone/g,"").replace(/\s+/g," ").trim()}
function prSoSeminovo(mod){const lista=String((S.precosSemL!=null?S.precosSemL:PR_SEM_LAC)).split(",").map(prModNorm).filter(Boolean),m=prModNorm(mod);return lista.includes(m)}
// LANÇAMENTO ATUAL: ainda não existe seminovo no mercado (regra do Paulo, 03/12: "o iPhone 18 Pro Max não tem semi ainda") → nunca perguntar "lacrado ou seminovo".
// Quando o seminovo do 18 chegar (estoque com seminovo dele), a regra se desliga sozinha; no lançamento do 19, subir PR_GER_NOVA para 19.
const PR_GER_NOVA=18;
function prSoLacrado(mod){const n=+((String(mod||"").match(/\d{1,2}/)||[])[0]||0);if(!n||n<PR_GER_NOVA)return false;
  const m=prModNorm(mod),semi=(S.estoque||[]).some(x=>x.tipoProdutoDescricao==="IPHONE"&&prModNorm(x.aparelhoDescricao)===m&&/semi/i.test(x.estadoProdutoDescricao||""));return !semi}
if(S.precosSemL==null)fetch("/api/ads?op=precos",{credentials:"same-origin"}).then(r=>r.json()).then(j=>{if(j&&typeof j.semLacrado==="string")S.precosSemL=j.semLacrado}).catch(()=>{});
// tem esse modelo no estoque disponível para venda (Laboratório não conta)? {n, lac:tem lacrado}
function prNoEstoque(mod){if(!S.estoque){if(typeof mpGaranteEstoque==="function"&&!S._prEst){S._prEst=1;mpGaranteEstoque().then(()=>{try{render()}catch(_){}}).catch(()=>{})}return null}
  const m=prModNorm(mod),L=S.estoque.filter(x=>x.disponibilidade==="Disponível para venda"&&x.tipoProdutoDescricao==="IPHONE"&&prModNorm(x.aparelhoDescricao)===m);
  return L.length?{n:L.length,lac:L.some(x=>/novo|lacrad/i.test(x.estadoProdutoDescricao||"")&&!/semi/i.test(x.estadoProdutoDescricao||""))}:null}
function prTexto(C,msgs){
  const rec=msgs.filter(m=>m.received),env=msgs.filter(m=>!m.received);
  // só no começo: nenhuma resposta nossa depois que o cliente escreveu (saudação automática não conta)
  const primRec=rec[0];if(!primRec)return"";
  const humanas=env.filter(m=>!PR_AUTO.test(String(m.body||""))&&Date.parse(m.createdAt)>=Date.parse(primRec.createdAt));
  if(humanas.length)return"";
  if(!msgs[msgs.length-1].received)return"";
  const tudo=rec.map(m=>String(m.body||"")).join("\n");
  const anterior=env.some(m=>!PR_AUTO.test(String(m.body||""))&&Date.parse(m.createdAt)<Date.parse(primRec.createdAt));
  // 20/12/2026 (Paulo, conversa do Emerson — manutenção): a loja já falou com o cliente nos últimos 7 dias = conversa em andamento
  // (pós-venda, manutenção, retorno). Não entra apresentação de vendas ("lacrado ou seminovo?"); fica a resposta da IA, que lê a conversa.
  if(env.some(m=>!PR_AUTO.test(String(m.body||""))&&Date.now()-Date.parse(m.createdAt)<7*864e5))return"";
  // eu (o vendedor logado) já falei com esse cliente — mensagem assinada "*Paulo…:*" ou "meu nome é/sou o Paulo" — → não me apresento de novo
  const euP=prSemAc(prPrimeiro(S.nome)||"Paulo");
  if(env.some(m=>{const b=prSemAc(m.body);return !PR_AUTO.test(String(m.body||""))&&(b.startsWith("*"+euP)||new RegExp("(meu nome e|me chamo|sou|aqui e)\\s+(o\\s+|a\\s+)?"+euP).test(b))}))return"";
  const cli=prNomeCli(C,msgs);
  const eu=prPrimeiro(S.nome)||"Paulo";
  let quer=prCampo(tudo,"Procuro")||prCampo(tudo,"Modelo")||"";
  // "iPhone 15 Pro Max", ou só "o 17 pro" / "15 pro max" (número seguido de pro/plus/max/mini)
  const mod=(quer+" "+tudo).match(/iphone\s*\d{1,2}(?:e\b|\s*(?:pro\s*max|pro|plus|max|mini))?|\b1[1-9]\s*(?:pro\s*max|pro|plus|max|mini)\b/i);
  const especifico=mod&&/\d/.test(mod[0])?mod[0].replace(/\s+/g," ").replace(/^(\d)/,"iPhone $1").replace(/iphone/i,"iPhone").replace(/\b(pro|max|plus|mini)\b/gi,w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).trim():"";
  // MÉTODO: apresentação + UMA pergunta de diagnóstico (nunca catálogo/preço na 1ª mensagem). Texto varia por conversa (não parece robô).
  const v=[...String(C.id||"")].reduce((a,c)=>a+c.charCodeAt(0),0)%3,txt2=prSemAc(tudo);
  const cond=/lacrad/.test(txt2)?"lacrado":/semi ?nov|usad/.test(txt2)?"seminovo":"";
  const temTroca=/entrada|troca|meu (iphone|aparelho|celular)/.test(txt2)&&!/nao (tenho|vou dar)|sem (troca|entrada)/.test(txt2);
  // artigo "o" só para o Paulo (gerente); os vendedores se apresentam sem artigo ("Aqui é Lia…") para não errar o gênero de ninguém
  const art=S.papel==="user"?"":"o ";
  const ola=[(cli?cli+", prazer! ":"Oi, prazer! ")+"Aqui é "+art+eu+", da Miami Place 😊",(cli?cli+", tudo bem? ":"Tudo bem? ")+"Sou "+art+eu+", especialista aqui da Miami Place 😊",(cli?cli+", que bom falar com você! ":"Que bom falar com você! ")+"Sou "+art+eu+" da Miami Place 😊"][v];
  const acao=anterior?" Vou dar continuidade no seu atendimento por aqui.":[" Vou te ajudar a escolher o iPhone certo pra você."," Vou cuidar do seu atendimento e te ajudar a achar o melhor iPhone pra você."," Vou dar início no seu atendimento."][v];
  // CLIENTE OFERECE O APARELHO DELE NA TROCA ("Tenho um iPhone 17 Pro Max… Procuro um iPhone 16 lacrado"): o 1º iPhone do texto é o DELE, não o que ele quer
  const fmtM=x=>x?x.replace(/\s+/g," ").replace(/^(\d)/,"iPhone $1").replace(/iphone/i,"iPhone").replace(/\b(pro|max|plus|mini)\b/gi,w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).trim():"";
  const reM=/iphone\s*\d{1,2}(?:e\b|\s*(?:pro\s*max|pro|plus|max|mini))?|\b1[1-9]\s*(?:pro\s*max|pro|plus|max|mini)\b/i;
  const apos=re=>{const m=tudo.match(re);const x=m&&(m[1].match(reM)||[])[0];return x&&/\d/.test(x)?fmtM(x):""};
  const meuAp=apos(/(?:\btenho (?:um |o |uma )?|\btroco (?:o |meu |um )?|\bmeu )([^\n.!?]{0,45})/i);
  const alvoAp=fmtM(((String(quer||"").match(reM)||[])[0])||"")||apos(/(?:\bprocuro (?:um |o )?|\bquero (?:um |o )?|\bbusco (?:um |o )?|\bpor (?:um |o )?)([^\n.!?]{0,45})/i);
  if(meuAp&&alvoAp&&prSemAc(meuAp)!==prSemAc(alvoAp)){
    const condA=/(procuro|quero|busco|por)[^\n]{0,40}lacrad/.test(txt2)?" lacrado":/(procuro|quero|busco|por)[^\n]{0,40}seminov/.test(txt2)?" seminovo":"";
    const jaDeu=/ciclo|saude da bateria|bateria[: ]+\d/.test(txt2);
    return ola+(anterior?" Vou dar continuidade no seu atendimento.":" Vou cuidar da sua proposta de troca.")+" Vi que você quer trocar o seu "+meuAp+" por um "+alvoAp+condA+" 📲"
      +(jaDeu?" Obrigado por já mandar a saúde da bateria e os ciclos! Só me confirma: ele já teve alguma peça trocada (tela, bateria, câmera) e você tem a caixa e a nota?"
             :" Pra eu avaliar o seu "+meuAp+", me passa a memória (GB), a saúde da bateria e se já foi trocada alguma peça.")
      +" Com isso eu já te passo a proposta certinha."}
  // CLIENTE QUER VENDER o aparelho dele: a loja NÃO compra iPhone, só pega na TROCA (iPhone 13 ou mais novo) → vira oportunidade de upgrade
  const vende=/\b(voces|vcs|vc|voce) (compra|compram|pega|pegam)\b(?! (pra|para) (mim|eu))|\bquero vender\b|\bqueria vender\b|\bvender (o |meu |um |minha )|\bvendo (o |meu |um )|\bcompram (iphone|aparelho|celular)|\bcompra(m)? usado/.test(txt2);
  // CLIENTE QUER AVALIAR o aparelho dele ("quero avaliar meu iPhone 13", "quanto vale o meu…"): se apresenta e já faz as perguntas da avaliação
  const avalia=/\bavalia(r|cao|ção)?\b|\bavaliacao\b|\bquanto (vale|paga|pagam|da|voces dao|vcs dao|sai) (o |no |pelo |meu |minha )|\bquanto o meu\b/.test(txt2);
  if(avalia){const n=+((especifico.match(/\d{1,2}/)||[])[0]||0),apar=especifico?"o seu "+especifico:"o seu iPhone";
    const perg=" Pra eu avaliar "+apar+", me passa:"+(especifico?"":" qual o modelo,")+" a memória (GB), a saúde da bateria (Ajustes > Bateria > Saúde da Bateria), se ele tem algum defeito ou marca e se já foi trocada alguma peça (tela, bateria, câmera)?";
    if(n&&n<13)return ola+" Na avaliação pra troca a gente aceita a partir do iPhone 13, então "+apar+" não entra 😕 Mas consigo te ajudar a ir pra um iPhone mais novo com ótimas condições (até 12x sem juros). Qual modelo você tem em mente?";
    return ola+(anterior?" Vou dar continuidade no seu atendimento.":" Vou cuidar da sua avaliação.")+perg}
  if(vende){const n=+((especifico.match(/\d{1,2}/)||[])[0]||0),apar=especifico?"o seu "+especifico:"o seu iPhone";    if(n&&n<13)return ola+" Aqui na loja a gente não compra aparelho: trabalhamos com troca, e aceitamos a partir do iPhone 13. Então "+apar+" não entra na troca, mas consigo te ajudar a pegar um iPhone mais novo com ótimas condições (dá pra parcelar em até 12x sem juros). Qual modelo você tem em mente?";
    return ola+" Aqui na loja a gente não compra aparelho, mas pega ele na troca: "+apar+" entra como parte do pagamento de um iPhone mais novo 📲 Me conta: "+(especifico?"qual a memória dele e a saúde da bateria? E":"qual iPhone você tem (modelo e memória)? E")+" você pensa em ir pra qual modelo?"}
  // MALÍCIA + ENVOLVIMENTO: modelo antigo não existe lacrado (não pergunta "lacrado ou seminovo"); se tem no estoque, já fala;
  // depois uma pergunta pessoal para envolver o cliente (de onde é, se já usa iPhone) — o preço vem depois
  const envolve=[" Me conta: você é aqui de Caraguá? Já usa iPhone ou vai ser o seu primeiro?"," Você é aqui da região? E já usa iPhone hoje ou vai ser o seu primeiro?"," Me conta uma coisa: você já usa iPhone ou vai ser o seu primeiro? É aqui de Caraguá?"][v];
  const so=especifico?prSoSeminovo(especifico):false,tem=especifico?prNoEstoque(especifico):null;
  // lançamento atual (só lacrado): não pergunta "lacrado ou seminovo"; se ele pediu seminovo, explica que ainda não existe
  if(especifico&&!so&&prSoLacrado(especifico)){
    const avisoSemi=(cond==="seminovo"||/seminov/.test(txt2))?" O "+especifico+" é lançamento, então ainda não existe seminovo dele: ele é vendido lacrado, com a garantia Apple.":"";
    const est2=tem?" Tenho o "+especifico+" aqui no estoque, disponível pra venda ✅":"";
    return ola+acao+est2+avisoSemi+(est2||avisoSemi?"":" Vou te ajudar com o "+especifico+" 📲")+envolve}
  if(especifico&&(so||tem)&&!(cond==="lacrado"&&!so&&!tem.lac)){
    const est=tem?(so||cond==="seminovo"?" Tenho o "+especifico+" seminovo aqui no estoque, disponível pra venda ✅":" Tenho o "+especifico+" aqui no estoque, disponível pra venda ✅"):"";
    // "não é mais fabricado lacrado" só se o cliente pediu/perguntou de lacrado (regra do Paulo, 02/12)
    const aviso=so&&(cond==="lacrado"||/lacrad/.test(txt2))?(tem?" Ele não é mais fabricado lacrado, então o que existe hoje é seminovo — e com garantia da loja de 9 meses.":" O "+especifico+" não é mais fabricado lacrado, hoje só existe seminovo — e eu consigo um pra você com garantia da loja de 9 meses."):"";
    const condP=!so&&tem&&!cond?" Você procura ele lacrado ou seminovo?":"";
    return ola+acao+est+aviso+condP+(condP?" E me conta: já usa iPhone ou vai ser o seu primeiro?":envolve)}
  // CLIENTE PEDE TABELA/LISTA (regra do dono, 27/11): a loja NÃO trabalha com tabela — atendimento personalizado pra escolher o modelo certo
  const pedeTabela=!especifico&&/\b(tabela|tabelinha|lista de (preco|valor)|catalogo|todos os (preco|valor)|os valores|seus valores|precos)\b/.test(txt2);
  if(pedeTabela){const condT=cond==="seminovo"?" entre os seminovos":cond==="lacrado"?" entre os lacrados":"";
    return ola+" Aqui na Miami Place a gente não trabalha com tabela: prefiro fazer um atendimento personalizado pra te ajudar a escolher o iPhone certo pra você"+condT+" 😉"
      +[" Me conta: qual iPhone você usa hoje e o que mais pesa pra você no novo: câmera, bateria ou memória?"," Pra eu te indicar o melhor: qual iPhone você tem hoje e quanto pensa em investir?"," Me fala: você já usa iPhone hoje? E o que é mais importante pra você: câmera, bateria ou espaço?"][v]
      +(cond?"":" E você prefere lacrado ou seminovo?")}
  const perg=especifico&&!cond?" Vi que você tem interesse no "+especifico+": você procura ele lacrado ou seminovo?"
   :especifico&&cond?" Vi que você procura o "+especifico+" "+cond+". Tem algum aparelho pra dar como parte do pagamento?"
   :temTroca?" Me conta: qual modelo você tem em mente? E qual é o seu aparelho atual, pra eu já ver a avaliação?"
   :cond?" Vi que você procura "+cond+". Me conta: já tem algum modelo em mente? E qual iPhone você usa hoje?"
   :[" Me conta: você procura lacrado ou seminovo, e já tem algum modelo em mente?"," Pra eu te mostrar as melhores opções: você procura lacrado ou seminovo? Tem algum modelo em mente?"," Me fala: qual modelo você tem em mente, e procura lacrado ou seminovo?"][v];
  return ola+acao+perg}
// TROCA DE ATENDENTE: a conversa vinha com outro vendedor (mensagens assinadas "*Luiz GDS:*") e quem está logado ainda não
// falou com esse cliente → começa se apresentando ("…meu nome é Paulo, vou dar continuidade no seu atendimento") + a resposta do Copiloto.
const prSemAc=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
function prTroca(C,msgs,sug){const u=msgs[msgs.length-1];if(!u||!u.received)return"";
  const eu=prPrimeiro(S.nome)||"Paulo",loja=msgs.filter(m=>!m.received&&!PR_AUTO.test(String(m.body||"")));
  const ass=loja.map(m=>(String(m.body||"").match(/^\s*\*([^*:\n]{2,40})(?::\*|\*:)/)||[])[1]).filter(Boolean);
  if(!ass.length||ass.some(a=>prSemAc(a).split(/\s+/)[0]===prSemAc(eu)))return"";
  // JÁ ME APRESENTEI? (regra do Paulo, 27/11): se eu já disse meu nome ("meu nome é/sou o/aqui é o Paulo") ou já falei com o cliente
  // depois do outro atendente — inclusive por ÁUDIO/foto, que não levam assinatura — não me apresento de novo: só continuo o atendimento
  const meApresentei=loja.some(m=>new RegExp("(meu nome e|me chamo|sou|aqui e)\\s+(o\\s+|a\\s+)?"+prSemAc(eu)).test(prSemAc(m.body)));
  const assDe=m=>(String(m.body||"").match(/^\s*\*([^*:\n]{2,40})(?::\*|\*:)/)||[])[1]||"";
  let ultOutro=-1;msgs.forEach((m,i)=>{const a=!m.received&&assDe(m);if(a&&prSemAc(a).split(/\s+/)[0]!==prSemAc(eu))ultOutro=i});
  const faleiDepois=ultOutro>=0&&msgs.slice(ultOutro+1).some(m=>!m.received&&!PR_AUTO.test(String(m.body||""))&&!assDe(m));
  if(meApresentei||faleiDepois)return"";
  const tudo=msgs.filter(m=>m.received).map(m=>String(m.body||"")).join("\n");
  const cli=prNomeCli(C,msgs);
  const intro=(cli?cli+", tudo bem? ":"Tudo bem? ")+"Prazer, meu nome é "+eu+" 😊 Vou dar continuidade no seu atendimento por aqui!";
  const ok=sug&&sug.mensagem&&Date.parse(sug.analisado_em||0)>=Date.parse(u.createdAt);
  const resto=ok?String(sug.mensagem).replace(/^\s*(oi+|ol[aá]|fala|opa|e a[ií]|bom dia|boa tarde|boa noite)\b[^!?.\n]*[!?.,]+\s*/i,"").replace(/^./,c=>c.toUpperCase()):"";
  return intro+(resto?"\n\n"+resto:"")}
// quem está atendendo de verdade = quem assinou a última mensagem da loja ("*Paulo Cesar:*"); sem assinatura, o atendente do DataCrazy
function quemAtende(C){const ch=S.dc&&S.dc.chat;if(C&&ch&&ch.id===C.id&&ch.msgs)for(let i=ch.msgs.length-1;i>=0;i--){const m=ch.msgs[i];if(m.received)continue;const a=(String(m.body||"").match(/^\s*\*([^*:\n]{2,40})(?::\*|\*:)/)||[])[1];if(a)return a.trim()}
  const env=(S.envios||[]).filter(e=>C&&e.conv===C.id);if(env.length)return S.nome||"Paulo Cesar";return C&&C.quem||""}
function preResposta(C,ch){try{prDono()}catch(_){}try{const q=document.getElementById("c3quem"),n=quemAtende(C)||"Sem vendedor";if(q&&q.textContent!==n)q.textContent=n}catch(_){}if(!C||!ch||!ch.msgs||!ch.msgs.length||/^g:/.test(String(C.id)))return;
  if(S.crmChat&&String(S.crmChat.id)!==String(C.id))return;if(ch.id!=null&&String(ch.id)!==String(C.id))return;
  const sug=(S.iaSug||{})[C.id],k=String(C.id),chave=ch.msgs.length+"|"+(sug&&sug.mensagem||"");
  const ta0=document.getElementById("chatMsg");if(ta0&&ta0.dataset.pre==="1"&&ta0.dataset.prc&&ta0.dataset.prc!==k){ta0.value="";delete ta0.dataset.pre;delete ta0.dataset.prk;delete ta0.dataset.prc;ta0.dispatchEvent(new Event("input",{bubbles:true}));try{ta0.style.height=""}catch(_){}}
  const ta=document.getElementById("chatMsg");if(!ta||ta.dataset.prk===k+"|"+chave||(ta.value.trim()&&ta.dataset.pre!=="1"))return;ta.dataset.prk=k+"|"+chave;
  // o texto pronto que já apareceu FICA (mesmo se a IA reler e escrever diferente) até chegar mensagem nova nesta conversa
  S.preFeito=S.preFeito||{};const pf=S.preFeito[k];if(pf&&pf.n===ch.msgs.length&&pf.t){if(ta.value!==pf.t&&(!ta.value.trim()||ta.dataset.pre==="1")){ta.value=pf.t;ta.dataset.pre="1";ta.dataset.prc=k;ta.dispatchEvent(new Event("input",{bubbles:true}));try{ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,160)+"px"}catch(_){}}return}
  // 2º caso: a loja falou por último e o cliente sumiu há 20+ min → a reativação do Copiloto (com contexto) já vem escrita
  const u=ch.msgs[ch.msgs.length-1],sil=u&&!u.received?Date.now()-Date.parse(u.createdAt):0;
  const t=prTexto(C,ch.msgs)||prTroca(C,ch.msgs,sug)||(sil>=20*60000&&sil<3*36e5&&sug&&sug.mensagem&&Date.parse(sug.analisado_em||0)>Date.parse(u.createdAt)+15*60000?sug.mensagem:"")
   // 3º caso (atendimento com a IA): o cliente falou por último e a IA já leu essa mensagem → a resposta recomendada vem escrita
   ||(u&&u.received&&sug&&sug.mensagem&&Date.parse(sug.ultima_msg||sug.analisado_em||0)>=Date.parse(u.createdAt)-1500?sug.mensagem:"");
  // chegou mensagem nova e ainda não há resposta para ELA: o texto pronto antigo sai da caixa (a IA já está pensando na nova)
  if(!t){if(ta.dataset.pre==="1"&&pf&&pf.n!==ch.msgs.length){ta.value="";delete ta.dataset.pre;delete S.preFeito[k];ta.dispatchEvent(new Event("input",{bubbles:true}));try{ta.style.height=""}catch(_){}}return}
  ta.value=t;ta.dataset.pre="1";ta.dataset.prc=k;S.preFeito[k]={n:ch.msgs.length,t};ta.dispatchEvent(new Event("input",{bubbles:true}));
  try{ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,160)+"px"}catch(_){}}
// mexeu no texto pronto: vira texto seu (a IA não sobrescreve mais e o app não se atualiza no meio)
document.addEventListener("input",e=>{if(!e.target||e.target.id!=="chatMsg")return;if(e.isTrusted)delete e.target.dataset.pre;if(S.crmChat&&!e.target._prTroca&&(e.isTrusted||!e.target.dataset.dono))e.target.dataset.dono=String(S.crmChat.id)},true);
// CADA CONVERSA TEM O SEU RASCUNHO (bug 01/12: texto do Kayk apareceu na conversa do Urbano). A caixa de texto é reaproveitada
// entre conversas; o texto sabe de qual conversa é (dataset.dono). Trocou de conversa: o texto da outra sai e fica guardado
// para quando voltar nela; esta recebe o rascunho dela (ou vazio). Texto pronto da IA não é guardado (ela escreve de novo).
function prDono(){const ta=document.getElementById("chatMsg"),C=S.crmChat;if(!ta||!C)return;const k=String(C.id),d=ta.dataset.dono;
  if(!d){ta.dataset.dono=k;return}if(d===k)return;S.rasc=S.rasc||{};
  if(ta.dataset.pre!=="1"&&ta.value.trim())S.rasc[d]=ta.value;else delete S.rasc[d];
  ta._prTroca=1;ta.value=S.rasc[k]||"";delete S.rasc[k];delete ta.dataset.pre;delete ta.dataset.prk;delete ta.dataset.prc;ta.dataset.dono=k;
  try{ta.dispatchEvent(new Event("input",{bubbles:true}))}finally{ta._prTroca=0}try{ta.style.height=""}catch(_){}}
// a IA escreve {VENDEDOR} onde entra o nome de quem atende → troca pelo primeiro nome de quem está logado
function iaComNome(j){if(!j||!j.tem)return j;const eu=prPrimeiro(S.nome)||"Paulo",tr=t=>String(t||"").replace(/\{\s*VENDEDOR\s*\}/gi,eu).replace(/\b(sou|aqui [eé]) (o|a) (consultor|consultora|atendente|vendedor|vendedora|especialista)( d[ao] Miami Place)?/gi,(m,a,b,c,d)=>a+" o "+eu+(d||"")).replace(/\b([Ss]ou|[Aa]qui [eé]) (o|a) ([A-ZÁÉÍÓÚÂÊÔÃÕ][a-záéíóúâêôãõç]+)\b/g,(m,x,y,n)=>n===eu||/^(Miami|Place)$/.test(n)?m:x+" o "+eu);
  return{...j,mensagem:tr(j.mensagem),alternativas:(j.alternativas||[]).map(tr),midiaRoteiro:tr(j.midiaRoteiro)}}
// depois de cada redesenho da tela, a caixa nova recebe de volta o texto pronto (se continuar valendo)
{const _r=render;render=function(){const x=_r.apply(this,arguments);requestAnimationFrame(()=>requestAnimationFrame(()=>{try{prDono()}catch(_){}try{if(S.crmChat&&S.dc&&S.dc.chat&&S.dc.chat.id===S.crmChat.id)preResposta(S.crmChat,S.dc.chat)}catch(_){}}));return x}}

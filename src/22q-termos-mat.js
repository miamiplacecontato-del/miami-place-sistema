// ===== TERMOS DA BLINDAGEM MAT (Paulo, 07/12/2026) =====
// 4 termos: seminovo/lacrado × 6/18 meses. Cada um = termo de garantia do aparelho (semi ou lacr) + cláusulas da MAT.
// As datas ({INI}, {RET6}, {FIM6}, {FIM18}) saem calculadas pela data da venda no PDF; na tela de Termos aparecem como "[data]".
const MAT_T=[["mat6s","MAT 6m · Seminovo"],["mat6l","MAT 6m · Lacrado"],["mat18s","MAT 18m · Seminovo"],["mat18l","MAT 18m · Lacrado"]];
const MAT_ID={mat6s:{m:6,b:"semi"},mat6l:{m:6,b:"lacr"},mat18s:{m:18,b:"semi"},mat18l:{m:18,b:"lacr"}};
if(typeof PD_TERMOS!=="undefined")MAT_T.forEach(([k,n])=>{if(!PD_TERMOS.some(x=>x[0]===k))PD_TERMOS.push([k,"TERMO "+n.toUpperCase()])});
function matData(d){if(!d)return null;let x;const s=String(d),b=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);if(b)x=new Date(+b[3],+b[2]-1,+b[1]);else{x=new Date(s.length<=10?s+"T12:00:00":s)}return isNaN(x)?null:x}
function matMais(x,m){const d=new Date(x.getTime());const dia=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+m);const ult=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(dia,ult));return d}
function matPar(k,data){const c=MAT_ID[k];if(!c)return null;const T=window.RECIBO_TERMOS||{},base=T[c.b]||[],x=matData(data),f=d=>d?d.toLocaleDateString("pt-BR"):"[data]";
 const ini=f(x),r6=f(x&&matMais(x,6)),f18=f(x&&matMais(x,18)),lac=c.b==="lacr";
 const cob="A Blindagem MAT protege a tela com película. Ela não é seguro e não cobre: troca do display (tela do aparelho), quebra da tampa traseira ou das lentes da câmera, contato com líquido, perda, furto ou roubo, nem defeitos de software.";
 const gar=lac?"A garantia do fabricante (Apple), de 1 (um) ano a partir da compra, cobre apenas defeitos de fabricação e não cobre queda nem tela quebrada. Se o aparelho for aberto ou consertado (por exemplo, para trocar a tela) fora da rede autorizada Apple, a garantia do fabricante deixa de valer. A Blindagem MAT existe justamente para evitar isso: a troca feita pela loja é só da película, o aparelho não é aberto e a garantia do fabricante continua valendo."
  :"A garantia deste aparelho seminovo é a descrita nas cláusulas acima e cobre defeitos de funcionamento, não queda nem tela quebrada. Se o aparelho for aberto ou consertado por terceiros (por exemplo, para trocar a tela), essa garantia deixa de valer. A Blindagem MAT existe justamente para evitar isso: a troca feita pela loja é só da película, o aparelho não é aberto e a garantia continua valendo.";
 const fim="Para usar uma troca, o comprador leva o aparelho à loja física (Shopping Serramar, Caraguatatuba), no horário de atendimento, e informa o número da venda ou apresenta este termo. A Blindagem MAT é vinculada a este aparelho (IMEI informado no recibo) e não pode ser transferida para outro aparelho.";
 const L=c.m===6?[
  "DA BLINDAGEM MAT – COMBO 6 MESES",
  `Cláusula MAT 1ª: O comprador contratou a Blindagem MAT de 6 (seis) meses, válida de ${ini} até ${f(x&&matMais(x,6))}, com pagamento em até 6x no cartão.`,
  "Cláusula MAT 2ª: Estão incluídas a película de tela instalada pela loja no ato da compra e até 2 (duas) trocas da película dentro do período: se a película quebrar, trincar ou descolar, a loja instala uma nova sem custo.",
  "Cláusula MAT 3ª: Cada troca usada fica registrada pela loja. Depois das 2 (duas) trocas, ou depois do fim do período, uma nova película é cobrada à parte.",
  "Cláusula MAT 4ª: "+cob]
 :[
  "DA BLINDAGEM MAT – COMBO 18 MESES",
  `Cláusula MAT 1ª: O comprador contratou a Blindagem MAT de 18 (dezoito) meses, no valor de R$ 1.699,00, com pagamento em até 18x no cartão, válida de ${ini} até ${f18}, dividida em duas fases (6 meses + 12 meses).`,
  `Cláusula MAT 2ª: Fase 1 (de ${ini} até ${r6}): película de tela instalada pela loja no ato da compra, com troca sem custo sempre que a película quebrar, trincar ou descolar.`,
  `Cláusula MAT 3ª: Retorno para renovar: o comprador deve voltar à loja até ${r6}. Nesse retorno a loja instala a película Safira Shield, com 1 (um) ano de garantia de tela, e entrega o kit 360 (capa, película de câmera e película de tela).`,
  `Cláusula MAT 4ª: Fase 2 (de ${r6} até ${f18}): proteção pela Safira Shield e pelo kit 360. Se o comprador voltar depois de ${r6}, a renovação continua garantida, mas a Blindagem termina do mesmo jeito em ${f18}.`,
  "Cláusula MAT 5ª: No período todo (18 meses) estão incluídas até 4 (quatro) trocas de película de tela, cada uma registrada pela loja. Depois das 4 (quatro) trocas, ou depois do fim do período, uma nova película é cobrada à parte.",
  "Cláusula MAT 6ª: "+cob];
 return base.concat(L,[lac?"DA DIFERENÇA PARA A GARANTIA DO FABRICANTE":"DA DIFERENÇA PARA A GARANTIA DO APARELHO","Cláusula MAT final: "+gar,fim])}
// a tela de Termos mostra os da MAT como os outros (datas como [data])
function matGarante(){if(!window.RECIBO_TERMOS)return;for(const k in MAT_ID)window.RECIBO_TERMOS[k]=matPar(k,null)}

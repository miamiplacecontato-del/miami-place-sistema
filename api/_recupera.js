// RECUPERAÇÃO DE VENDAS (DIANA): clientes que pararam de responder, orçamentos sem retorno, negociações paradas.
// Usa o que a Análise do atendimento já guardou (resultado, temperatura, produto, objeção e a mensagem de retomada
// escrita pela IA em "proximo_passo"). Manda pelo DataCrazy, na mesma conversa, para a equipe ver tudo no lugar de sempre.
const A = require("./_analise");

const RES = {
  loja_nao_respondeu: { peso: 3.2, nome: "A loja não respondeu" },
  orcamento_sem_retorno: { peso: 3, nome: "Orçamento sem retorno" },
  em_negociacao: { peso: 2.6, nome: "Negociação parada" },
  perdido_preco: { peso: 2.4, nome: "Achou caro" },
  cliente_sumiu: { peso: 2, nome: "Cliente sumiu" },
  vai_comprar: { peso: 3, nome: "Disse que vai comprar" }
};
const TEMP = { quente: 3, morno: 1.8, frio: 0.6 };
const H = 36e5;

const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const primeiro = n => { const p = String(n || "").replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/)[0] || ""; return p.length >= 2 ? p[0].toUpperCase() + p.slice(1).toLowerCase() : ""; };

// mensagem de retomada: a da IA; se não tiver, uma padrão com o produto e o nome
function mensagem(r) {
  const d = r.dados || {}, nome = primeiro(r.nome);
  let m = String(d.proximo_passo || "").trim();
  // a IA às vezes escreve a instrução ("Retomar contato oferecendo…") em vez da mensagem: aí usa a padrão
  if (!m || /^(retomar|ligar|enviar|mandar|oferecer|perguntar|fazer|entrar em contato|aguardar|acompanhar)\b/i.test(m)) {
    const prod = d.produto ? "o " + d.produto : "o iPhone";
    m = `Oi${nome ? ", " + nome : ""}! Tudo bem? Aqui é da Miami Place. Ainda está procurando ${prod}? Consigo uma condição especial pra você hoje, no à vista ou parcelado em até 21x, e avalio seu usado na troca. Posso te mandar?`;
  }
  return m;
}
// lacuna que a IA deixou para preencher ("R$ X", "[valor]", "XX GB"): o vendedor tem que completar antes de mandar
const LACUNA = /R\$\s*[XYZ]\b|\[[^\]]{1,40}\]|\b(XX+|X{1,2}\s?GB)\b|_{3,}/;
const temLacuna = t => LACUNA.test(String(t || ""));
const limpaValor = v => /^(nao_informado|não informado|nenhum|n\/a)/i.test(String(v || "").trim()) ? "" : String(v || "");

async function feitos(db) {
  const h = (await db.hgetall("recup:feito").catch(() => ({}))) || {}, out = {};
  for (const [k, v] of Object.entries(h)) { try { out[k] = JSON.parse(v); } catch (_) {} }
  return out;
}

// lista priorizada. o.dias: até quantos dias atrás (padrão 30). Mostra só conversa parada há mais de 12 h.
async function lista(db, o = {}) {
  const dias = Math.min(120, Math.max(3, +o.dias || 30)), k = await A._int.pg();
  let rows;
  try {
    rows = (await k.query(`select conv_id, tel, nome, atendente, funil, inicio, ultima_msg, dados from public.conv_analise
      where erro is null and dados->>'resultado' = any($1) and ultima_msg > now() - ($2 || ' days')::interval and ultima_msg < now() - interval '12 hours'
      order by ultima_msg desc limit 1500`, [Object.keys(RES), String(dias)])).rows;
  } finally { await k.end().catch(() => {}); }
  // negociação só entra se está parada há mais de 1 dia
  rows = rows.filter(r => r.dados.resultado !== "em_negociacao" || Date.now() - +new Date(r.ultima_msg) > 24 * H);
  const de = new Date(Date.now() - (dias + 5) * 864e5).toISOString().slice(0, 10);
  const V = await A._int.vendasDe(rows.map(r => r.tel).filter(Boolean), de, hojeBR());
  const F = await feitos(db), agora = Date.now();
  const itens = [];
  for (const r of rows) {
    const d = r.dados || {}, fim = String(r.tel || "").slice(-8);
    // comprou depois (ou durante): não é para recuperar
    if ((V[fim] || []).length) continue;
    const f = F[r.conv_id];
    const horas = (agora - +new Date(r.ultima_msg)) / H;
    // pontos: tipo de perda + temperatura + valor citado; os de 1 a 3 dias valem mais (ainda lembram da loja)
    const recencia = horas < 72 ? 1.5 : horas < 7 * 24 ? 0.8 : horas < 15 * 24 ? 0.2 : -0.4;
    const pontos = (RES[d.resultado] || {}).peso + (TEMP[d.temperatura] || 1) + (d.valor_citado ? 0.8 : 0) + (d.produto ? 0.4 : 0) + recencia;
    itens.push({ id: r.conv_id, tel: r.tel || "", nome: r.nome || "Cliente", atendente: r.atendente || "Sem vendedor definido", ultima: r.ultima_msg,
      resultado: d.resultado, motivo: (RES[d.resultado] || {}).nome || d.resultado, temperatura: d.temperatura || "", produto: d.produto || "", valor: limpaValor(d.valor_citado),
      objecao: d.objecao_principal && d.objecao_principal !== "nenhuma" ? d.objecao_principal : "", resumo: d.resumo || "", mensagem: mensagem(r), lacuna: temLacuna(mensagem(r)), pontos: Math.round(pontos * 10) / 10,
      feito: f ? { em: f.em, por: f.por || "", como: f.como, respondeu: +new Date(r.ultima_msg) > f.em + 60000 } : null });
  }
  itens.sort((a, b) => (!!a.feito - !!b.feito) || b.pontos - a.pontos);
  const pend = itens.filter(i => !i.feito), env = itens.filter(i => i.feito && i.feito.como === "enviado");
  const porVend = {};
  for (const i of pend) porVend[i.atendente] = (porVend[i.atendente] || 0) + 1;
  return { dias, itens, total: itens.length, pendentes: pend.length, quentes: pend.filter(i => i.temperatura === "quente").length,
    enviados: env.length, responderam: env.filter(i => i.feito.respondeu).length, porVendedor: porVend, motivos: Object.fromEntries(Object.entries(RES).map(([k, v]) => [k, v.nome])) };
}

// manda a mensagem na conversa do DataCrazy (com o nome de quem mandou em cima, como no chat do app)
async function envia(db, { id, texto, assina }) {
  id = String(id || ""); texto = String(texto || "").trim();
  if (!/^([\w-]{6,80}|w:[\w.-]+@(c\.us|lid|s\.whatsapp\.net))$/.test(id)) throw Object.assign(new Error("Conversa inválida"), { code: "valor" });
  if (!texto) throw Object.assign(new Error("Mensagem vazia"), { code: "valor" });
  if (temLacuna(texto)) throw Object.assign(new Error("Complete a mensagem antes de mandar (tem um espaço para preencher, como R$ X)."), { code: "valor" });
  const L = require("./_lib"), corpo = L.assina(assina || null, texto);
  if (process.env.CRM_FONTE === "datacrazy" && !id.startsWith("w:")) await require("./_dc").dcGet("/conversations/" + encodeURIComponent(id) + "/messages", { body: corpo });
  else { // 26/11: sai pelo WhatsApp próprio (WAHA). Conversa antiga do DataCrazy: acha o telefone na análise
    let alvo = id.startsWith("w:") ? id.slice(2) : null;
    if (!alvo) { const k = await A._int.pg(); try { alvo = ((await k.query("select tel from public.conv_analise where conv_id=$1", [id])).rows[0] || {}).tel || null; } finally { await k.end().catch(() => {}); } }
    if (!alvo) throw Object.assign(new Error("Não achei o telefone dessa conversa"), { code: "valor" });
    const cfg = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
    const r = await require("./_dianamotor").waTexto(cfg, alvo, corpo); if (!r.ok) throw new Error("WhatsApp não enviou: " + r.erro);
  }
  await db.hset("recup:feito", id, JSON.stringify({ em: Date.now(), por: assina || "", como: "enviado", texto: corpo.slice(0, 500) }));
  return { ok: true };
}
// "já resolvi" (some da lista) e desfazer
async function marca(db, { id, por }) { await db.hset("recup:feito", String(id), JSON.stringify({ em: Date.now(), por: por || "", como: "resolvido" })); return { ok: true }; }
async function desfaz(db, { id }) { await db.hdel("recup:feito", String(id)); return { ok: true }; }

module.exports = { lista, envia, marca, desfaz, mensagem };

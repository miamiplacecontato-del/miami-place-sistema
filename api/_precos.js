// TABELA OFICIAL DE PREÇOS (etiquetas da loja). Editável na DIANA (Conversas → 💲 Tabela de preços), guardada no Redis
// (hash "precos", campo "tabela"). Sem nada salvo, vale a tabela de 24/11/2026 abaixo. 12x sem juros = preço ÷ 12.
const SEM_LACRADO = "iPhone 11, 12, 13, 14, 14 Plus, 14 Pro, 14 Pro Max, 15, 15 Plus, 15 Pro, 15 Pro Max, 16 Pro, 16 Pro Max";
const PADRAO = { atualizado: "24/11/2026", semLacrado: SEM_LACRADO, tabela: [
  { modelo: "iPhone 16", memoria: "128GB", estado: "lacrado", preco: 6399 },
  { modelo: "iPhone 17e", memoria: "256GB", estado: "lacrado", preco: 5699 },
  { modelo: "iPhone 17 Pro", memoria: "256GB", estado: "lacrado", preco: 9899 },
  { modelo: "iPhone 17 Pro Max", memoria: "256GB", estado: "lacrado", preco: 10199 },
  { modelo: "iPhone 18 Pro Max", memoria: "256GB", estado: "lacrado", preco: 11699 },
] };
let atual = PADRAO, lidoEm = 0;
// 27/12/2026 (Paulo): o Copiloto disse que o iPhone 16 não é mais fabricado. O 16 NORMAL segue à venda na Apple; só saíram 16 Plus, 16e, 16 Pro e 16 Pro Max.
const AINDA_LACRADO = "iPhone 16 (o normal, sem Pro nem Plus), 17, 17e, 17 Pro, 17 Pro Max, Air, 18 Pro, 18 Pro Max";
// true = o texto diz que saiu de linha um modelo que ainda existe lacrado (e não cita nenhum que saiu mesmo)
function foraDeLinhaErrado(t) {
  return String(t || "").split(/[.!?\n]+/).some(f => {
    if (!/(n[aã]o|parou|deixou|pararam)[^,;]{0,30}(fabric|produz)|(fora|saiu) de linha|descontinuad|n[aã]o existem? mais[^,;]{0,15}lacrad/i.test(f)) return false;
    if (/\b1[1-5]\b(?!\s*(x|%|h|dias|meses|mil))|\b16\s*(e\b|pro|plus)/i.test(f)) return false;
    return /\b(16|17|18)\b(?!\s*(x|%|h\b|dias|meses|mil))|\b17\s*e\b|iphone\s+air/i.test(f); });
}
const brl = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parcela = p => Math.round(p / 12 * 100) / 100;
// 27/12/2026 (Paulo: "o valor da mensagem está diferente da calculadora"): a tabela da IA agora É a VALORES IPHONE (lista do Tete + tela do Paulo),
// com a MESMA conta da calculadora: 12x = preço à vista com a taxa de 12x (10%) repassada. Só lacrado com custo dos últimos 30 dias.
const TAXA12 = 0.10;
function deValores(itens, semLac, agora = Date.now()) {
  const nm = s => String(s || "").toLowerCase().replace(/iphone/g, "").replace(/\s+/g, " ").trim(), fora = new Set(String(semLac || SEM_LACRADO).split(",").map(nm)), M = new Map();
  for (const x of itens || []) {
    if (String(x.tipo).toUpperCase() !== "IPHONE" || x.estado !== "LACRADO" || !(+x.avista > 0) || !x.data || agora - Date.parse(x.data + "T12:00:00-03:00") > 30 * 864e5) continue;
    if (/\b(cpo|anatel|usa|as{1,2} ?is|open box|vitrine|bord[oô])\b|bord[oô]/i.test(x.modelo)) continue;
    const modelo = String(x.modelo).replace(/\b\d+\s*(gb|tb)\b|\btb\s*\d\b/gi, "").replace(/\s+/g, " ").trim().replace(/duo/i, "Duo"), memoria = String(x.gb || "").toUpperCase().replace(/\s/g, ""); if (!memoria || fora.has(nm(modelo))) continue;
    const k = nm(modelo) + "|" + memoria, a = M.get(k), q = x.data + (x.hora || ""); if (a && a.q >= q) continue;
    M.set(k, { q, modelo, memoria, estado: "lacrado", preco: Math.round(x.avista / (1 - TAXA12) * 100) / 100, data: x.data });
  }
  return [...M.values()].map(({ q, ...r }) => r).sort((a, b) => (parseInt(b.modelo.replace(/\D+/, "")) || 99) - (parseInt(a.modelo.replace(/\D+/, "")) || 99) || a.modelo.localeCompare(b.modelo) || a.preco - b.preco);
}
// lê do Redis (guarda 1 min na memória do servidor)
async function carrega(db) {
  if (Date.now() - lidoEm < 60000) return atual;
  try { if (!db) db = require("./_lib").store(); const raw = db ? await db.hget("precos", "tabela") : null; if (raw) { const j = JSON.parse(raw); if (Array.isArray(j.tabela)) atual = j; } else atual = PADRAO;
    const V = db ? JSON.parse((await db.hget("valores:tabela", "v")) || "null") : null, L = V ? deValores(V.itens, atual.semLacrado) : [];
    if (L.length) { const d = L.map(x => x.data).sort().pop(); atual = { atualizado: d.split("-").reverse().join("/"), por: "", semLacrado: atual.semLacrado || SEM_LACRADO, tabela: L, deValores: true }; }
    lidoEm = Date.now(); } catch (_) {}
  return atual;
}
function limpa(lista) {
  return (Array.isArray(lista) ? lista : []).map(x => ({ modelo: String(x.modelo || "").trim().slice(0, 40), memoria: String(x.memoria || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 10), estado: /semi/i.test(x.estado || "") ? "seminovo" : "lacrado", preco: Math.round(+String(x.preco || "").replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".") * 100) / 100 }))
    .filter(x => x.modelo && x.preco >= 300 && x.preco <= 50000).slice(0, 60);
}
async function salva(db, lista, quem, semLacrado) {
  const t = limpa(lista); if (!t.length) throw new Error("Tabela vazia ou sem preço válido.");
  const j = { atualizado: new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), por: String(quem || "").slice(0, 40), semLacrado: String(semLacrado == null ? (atual.semLacrado || SEM_LACRADO) : semLacrado).replace(/s+/g, " ").trim().slice(0, 600), tabela: t };
  await db.hset("precos", "tabela", JSON.stringify(j)); atual = j; lidoEm = 0; return carrega(db);
}
function texto() {
  return `TABELA OFICIAL DE PREÇOS DA LOJA (atualizada em ${atual.atualizado}; aparelho que está no ORÇAMENTO DO ESTOQUE usa o valor de lá) — único lugar de onde você pode tirar preço além da própria conversa:\n` +
    atual.tabela.map(x => `- ${x.modelo} ${x.memoria} ${x.estado}: 12x de R$ ${brl(parcela(x.preco))} sem juros (etiqueta R$ ${brl(x.preco)} no cartão; à vista tem desconto — só se o cliente pedir)`).join("\n") +
    `\nMODELOS QUE NÃO EXISTEM MAIS LACRADOS NO MERCADO (a Apple parou de fabricar — só seminovo; só comente isso se o cliente escreveu "lacrado"): ${atual.semLacrado || SEM_LACRADO}.` +
    `\nMODELOS QUE CONTINUAM EXISTINDO LACRADOS: ${AINDA_LACRADO}. NUNCA diga que um destes não é mais fabricado ou saiu de linha. ATENÇÃO: "iPhone 16" sozinho é diferente de "16 Pro" e "16 Pro Max" — o 16 normal existe lacrado; se não estiver no estoque, diga que verifica a disponibilidade.` +
    `\nModelo, memória ou condição que NÃO está nesta tabela: não tem preço oficial aqui — não estime; diga que já passa o valor certinho e avise o vendedor.`;
}
function centavos() { const s = new Set(); for (const x of atual.tabela) { s.add(Math.round(x.preco * 100)); s.add(Math.round(parcela(x.preco) * 100)); } return s; }
module.exports = { deValores, get DE_VALORES() { return !!atual.deValores; }, foraDeLinhaErrado, get TABELA() { return atual.tabela; }, get ATUALIZADO() { return atual.atualizado; }, PADRAO, carrega, salva, texto, centavos, parcela };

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
const brl = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parcela = p => Math.round(p / 12 * 100) / 100;
// lê do Redis (guarda 1 min na memória do servidor)
async function carrega(db) {
  if (Date.now() - lidoEm < 60000) return atual;
  try { if (!db) db = require("./_lib").store(); const raw = db ? await db.hget("precos", "tabela") : null; if (raw) { const j = JSON.parse(raw); if (Array.isArray(j.tabela)) atual = j; } else atual = PADRAO; lidoEm = Date.now(); } catch (_) {}
  return atual;
}
function limpa(lista) {
  return (Array.isArray(lista) ? lista : []).map(x => ({ modelo: String(x.modelo || "").trim().slice(0, 40), memoria: String(x.memoria || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 10), estado: /semi/i.test(x.estado || "") ? "seminovo" : "lacrado", preco: Math.round(+String(x.preco || "").replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".") * 100) / 100 }))
    .filter(x => x.modelo && x.preco >= 300 && x.preco <= 50000).slice(0, 60);
}
async function salva(db, lista, quem, semLacrado) {
  const t = limpa(lista); if (!t.length) throw new Error("Tabela vazia ou sem preço válido.");
  const j = { atualizado: new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), por: String(quem || "").slice(0, 40), semLacrado: String(semLacrado == null ? (atual.semLacrado || SEM_LACRADO) : semLacrado).replace(/s+/g, " ").trim().slice(0, 600), tabela: t };
  await db.hset("precos", "tabela", JSON.stringify(j)); atual = j; lidoEm = Date.now(); return j;
}
function texto() {
  return `TABELA OFICIAL DE PREÇOS DA LOJA (etiquetas, atualizada em ${atual.atualizado}) — único lugar de onde você pode tirar preço além da própria conversa:\n` +
    atual.tabela.map(x => `- ${x.modelo} ${x.memoria} ${x.estado}: 12x de R$ ${brl(parcela(x.preco))} sem juros (etiqueta R$ ${brl(x.preco)} no cartão; à vista tem desconto — só se o cliente pedir)`).join("\n") +
    `\nMODELOS QUE NÃO EXISTEM MAIS LACRADOS NO MERCADO (a Apple parou de fabricar — só seminovo; só comente isso se o cliente escreveu "lacrado"): ${atual.semLacrado || SEM_LACRADO}.` +
    `\nModelo, memória ou condição que NÃO está nesta tabela: não tem preço oficial aqui — não estime; diga que já passa o valor certinho e avise o vendedor.`;
}
function centavos() { const s = new Set(); for (const x of atual.tabela) { s.add(Math.round(x.preco * 100)); s.add(Math.round(parcela(x.preco) * 100)); } return s; }
module.exports = { get TABELA() { return atual.tabela; }, get ATUALIZADO() { return atual.atualizado; }, PADRAO, carrega, salva, texto, centavos, parcela };

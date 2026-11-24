"use strict";
// CHAVES DO GEMINI EM RODÍZIO — quando uma chave acaba a cota (429) ou é recusada, passa para a próxima.
// Chaves: GEMINI_API_KEYS (várias, separadas por vírgula, espaço ou linha) + GEMINI_API_KEY (a antiga). Nunca aparecem em tela ou log.
// Cada chave bloqueada fica de lado por um tempo (cota: 10 min; recusada: 6 h) só nesta instância do servidor.
const URL = m => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
const fora = new Map(); // chave -> até quando fica de lado
let vez = 0;

function chaves() {
  const L = String(process.env.GEMINI_API_KEYS || "").split(/[\s,;]+/).concat(process.env.GEMINI_API_KEY || "").map(s => s.trim()).filter(Boolean);
  return [...new Set(L)];
}
const tem = () => chaves().length > 0;
const quantas = () => { const L = chaves(), t = Date.now(); return { total: L.length, livres: L.filter(c => !(fora.get(c) > t)).length }; };

// chama um modelo; tenta as chaves em rodízio. Devolve { r (status/ok), j (json) } da última tentativa.
async function chama(modelo, corpo, ms = 40000) {
  const L = chaves(); if (!L.length) throw new Error("Sem chave do Gemini");
  const t = Date.now(); let livres = L.filter(c => !(fora.get(c) > t)); if (!livres.length) livres = L; // todas de lado: tenta assim mesmo
  const ini = vez++ % livres.length, ordem = livres.slice(ini).concat(livres.slice(0, ini));
  let ult = null, ultCota = null;
  for (const c of ordem) {
    const r = await fetch(URL(modelo), { method: "POST", signal: AbortSignal.timeout(ms), headers: { "x-goog-api-key": c, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({})), msg = String((j.error && (j.error.message || j.error.status)) || "");
    ult = { r: { ok: r.ok, status: r.status }, j };
    if (r.ok) return ult;
    const recusada = r.status === 401 || r.status === 403 || (r.status === 400 && /api key|API_KEY|free tier is not available|billing/i.test(msg));
    const cota = r.status === 429 && /quota|exhaust|limit/i.test(msg + " " + JSON.stringify(j.error && j.error.details || ""));
    if (recusada) { fora.set(c, Date.now() + 6 * 36e5); continue; }
    if (cota) { fora.set(c, Date.now() + 10 * 60000); ultCota = ult; continue; }
    return ult; // outro erro (modelo sobrecarregado, pedido inválido): quem chamou decide
  }
  // todas falharam: se alguma foi por cota, devolve essa (o motivo real é "acabou a cota", não a chave sem plano)
  if (ultCota) { ultCota.j = { ...ultCota.j, error: { ...(ultCota.j.error || {}), message: "acabou a cota grátis do Gemini em todas as chaves (volta sozinha de madrugada)" } }; return ultCota; }
  return ult;
}

module.exports = { tem, chama, quantas, chaves };

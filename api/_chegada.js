// AVISO DE CHEGADA (Paulo, 18/12/2026): quando um iPhone fica "Disponível para venda" no estoque, conta quem queria
// esse modelo (Recuperar vendas, últimos 60 dias) e avisa no celular da equipe: "Chegou 16 Pro Max: 7 clientes querem".
// NÃO manda nada para cliente: o aviso abre a tela Recuperar vendas já filtrada e o vendedor aperta Enviar em cada um.
const A = require("./_analise");

// ---- mesmo filtro da tela (src/17b-diana-recupera.js: rcModeloBate) ----
const toks = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/iphone/g, " ")
  .replace(/(\d+)\s*gb\b/g, "$1").replace(/pro\s*max/g, "pro max").replace(/(\d)(pro|max|plus|mini)/g, "$1 $2").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
  .map(t => t === "seminovo" || t === "seminova" ? "semi" : t === "lacrado" || t === "lacrada" ? "novo" : t);
const VAR = ["pro", "max", "plus", "mini"];
const SERVICO = /troca de|tampa|tela|bateria|conserto|reparo|pel[ií]cula|capinha|capa |carregador|cabo|fone|vidro|c[aâ]mera|face ?id|placa/i;
function bate(produto, busca) {
  if (SERVICO.test(produto || "")) return false;           // conserto/acessório não é interesse de compra
  const q = toks(busca), p = toks(produto); if (!q.length || !p.length) return false;
  if (!q.every(t => p.includes(t))) return false;
  // "16 pro" não traz o 16 Pro Max; só "16" traz a família toda
  if (q.length > 1 && q.some(t => /^\d/.test(t))) for (const v of VAR) if (p.includes(v) && !q.includes(v)) return false;
  return true;
}
// nome curto do aparelho para o aviso e para a busca: "16 pro max"
function chave(modelo) {
  const t = toks(modelo), n = t.find(x => /^\d{1,2}e?$/.test(x) || ["se", "xr", "xs", "x", "air"].includes(x)); if (!n) return "";
  return [n, ...VAR.filter(v => t.includes(v))].join(" ");
}
const bonito = k => "iPhone " + k.replace(/\b(pro|max|plus|mini|air|se|xr|xs)\b/g, w => w === "se" || w === "xr" || w === "xs" ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));

async function tick(db) {
  const k = await A._int.pg();
  let rows;
  try {
    rows = (await k.query(`select id_mf, modelo, coalesce(memoria,'') memoria, coalesce(estado,'') estado from public.produtos
      where quantidade > 0 and upper(coalesce(tipo,'')) = 'IPHONE' and coalesce(disponibilidade,'') = 'Disponível para venda'`)).rows;
  } finally { await k.end().catch(() => {}); }
  const ids = rows.map(r => String(r.id_mf)), raw = await db.hget("chegada:vistos", "ids").catch(() => null);
  await db.hset("chegada:vistos", "ids", JSON.stringify(ids));
  if (!raw) return { base: ids.length };                       // 1ª vez: só guarda o que já está no estoque
  const antes = new Set(JSON.parse(raw)), novos = rows.filter(r => !antes.has(String(r.id_mf)));
  if (!novos.length) return { novos: 0 };
  const L = (await require("./_recupera").lista(db, { dias: 60 })).itens.filter(i => !i.feito && i.produto);
  const avisos = [];
  const grupos = {};
  for (const r of novos) { const c = chave(r.modelo); if (c) (grupos[c] = grupos[c] || []).push(r); }
  for (const [c, P] of Object.entries(grupos)) {
    const quem = L.filter(i => bate(i.produto, c));
    const desc = bonito(c) + (P[0].memoria ? " " + P[0].memoria : "") + (/semi/i.test(P[0].estado) ? " seminovo" : /novo/i.test(P[0].estado) ? " lacrado" : "");
    const reg = { em: Date.now(), modelo: desc, busca: c, clientes: quem.length, nomes: quem.slice(0, 5).map(i => i.nome) };
    await db.hset("chegada:hist", String(Date.now()) + "-" + c, JSON.stringify(reg)).catch(() => {});
    if (!quem.length) { avisos.push({ ...reg, avisou: false }); continue; }
    const title = "📱 Chegou " + desc, body = quem.length + (quem.length === 1 ? " cliente queria" : " clientes queriam") + " esse modelo: " + reg.nomes.join(", ") + (quem.length > 5 ? "…" : ".") + " Toque para chamar.";
    const push = require("./push"), a = { title, body, tag: "chegada-" + c.replace(/\s/g, "") + "-" + Date.now(), tipo: "alerta", url: "https://diana.miamiplace.com.br/#diana/recupera/" + encodeURIComponent(c) };
    await db.hset("p:hist", "alerta-" + Date.now(), JSON.stringify({ em: Date.now(), title, body, tipo: "alerta" })).catch(() => {});
    const ok = await push.mandar(db, a).catch(() => 0);
    avisos.push({ ...reg, avisou: ok });
  }
  return { novos: novos.length, avisos };
}

module.exports = { tick, bate, chave };

"use strict";
// META (ANÚNCIOS) PELO APP (02/12/2026, pedido do Paulo: "um lugar para só colar o token e ele fazer o resto"):
// DIANA › Integrações tem uma caixa para colar o token. Aqui o servidor confere o token na Meta, acha a conta de anúncios
// (prefere a MIAMI PLACE), faz um teste de leitura e guarda no Redis (meta:cfg). O token NUNCA volta para a tela.
// _lib.aplicaMeta() copia o token do Redis para process.env.META_ACCESS_TOKEN (e META_AD_ACCOUNT) em cada requisição.
const GRAPH = "https://graph.facebook.com/v21.0/";
const erro = m => Object.assign(new Error(m), { code: "meta" });

async function g(caminho, tok) {
  const r = await fetch(GRAPH + caminho + (caminho.includes("?") ? "&" : "?") + "access_token=" + encodeURIComponent(tok), { signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (j.error) throw erro("Meta: " + String(j.error.message || "erro").replace(/access_token=[^&\s]+/g, "").slice(0, 160));
  return j;
}
async function confere(tok) {
  const d = ((await g("debug_token?input_token=" + encodeURIComponent(tok), tok)).data) || {};
  const sc = d.scopes || [];
  return { valido: !!d.is_valid, tipo: d.type || "", app: d.application || "", expira: d.expires_at ? new Date(d.expires_at * 1000).toISOString() : "nunca",
    leitura: sc.includes("ads_read"), gestao: sc.includes("ads_management") };
}

async function estado(db) {
  const c = (db && await db.hgetall("meta:cfg").catch(() => null)) || {};
  const tok = c.token || process.env.META_ACCESS_TOKEN || "";
  if (!tok) return { ligado: false };
  const out = { ligado: true, origem: c.token ? "app" : "servidor", em: +c.em || 0 };
  try {
    Object.assign(out, await confere(tok));
    const conta = String(c.conta || process.env.META_AD_ACCOUNT || "").replace(/\D/g, "");
    if (conta) { const a = await g("act_" + conta + "?fields=name,account_status", tok).catch(() => null); out.conta = { id: conta, nome: a ? a.name : c.nome || "", ativa: a ? a.account_status === 1 : null }; }
  } catch (e) { out.valido = false; out.erro = e.message; }
  return out;
}

async function conecta(db, bruto) {
  if (!db) throw erro("Sem banco para guardar.");
  const tok = String(bruto || "").replace(/\s+/g, "");
  if (!/^EA[A-Za-z0-9]{40,}$/.test(tok)) throw erro("Isso não parece um token da Meta (ele começa com EA e é bem longo). Cole só o token, sem aspas.");
  const v = await confere(tok);
  if (!v.valido) throw erro("A Meta diz que esse token não vale mais (venceu ou foi revogado). Gere outro.");
  if (!v.leitura) throw erro("Esse token não tem a permissão ads_read. Gere de novo marcando ads_read e read_insights.");
  const contas = ((await g("me/adaccounts?fields=name,account_id,account_status&limit=50", tok)).data) || [];
  if (!contas.length) throw erro("Esse token não enxerga nenhuma conta de anúncios. Dê a conta MIAMI PLACE ao usuário do sistema e gere o token de novo.");
  const atual = String(process.env.META_AD_ACCOUNT || "").replace(/\D/g, "");
  const conta = contas.find(c => /miami/i.test(c.name || "")) || contas.find(c => c.account_id === atual) || (contas.length === 1 ? contas[0] : contas.find(c => c.account_status === 1) || contas[0]);
  // teste de leitura: gasto dos últimos 7 dias
  let teste = null;
  try { const i = (await g("act_" + conta.account_id + "/insights?date_preset=last_7d&fields=spend,impressions", tok)).data || []; teste = { gasto7d: i[0] ? +i[0].spend : 0, impressoes7d: i[0] ? +i[0].impressions : 0 }; } catch (e) { teste = { erro: e.message }; }
  await db.hset("meta:cfg", "token", tok); await db.hset("meta:cfg", "conta", conta.account_id); await db.hset("meta:cfg", "nome", conta.name || "");
  await db.hset("meta:cfg", "tipo", v.tipo); await db.hset("meta:cfg", "expira", v.expira); await db.hset("meta:cfg", "em", String(Date.now()));
  process.env.META_ACCESS_TOKEN = tok; process.env.META_AD_ACCOUNT = conta.account_id;
  return { ...(await estado(db)), teste, contasVistas: contas.length, vencendo: v.expira !== "nunca" };
}

async function tira(db) {
  for (const k of ["token", "conta", "nome", "tipo", "expira", "em"]) await db.hdel("meta:cfg", k).catch(() => {});
  await require("./_lib").aplicaMeta(true); // volta para a chave da Vercel (ou nenhuma)
  return estado(db);
}

module.exports = { estado, conecta, tira };

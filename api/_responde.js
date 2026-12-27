"use strict";
// ✨ RESPOSTA PRONTA (27/12/2026, pedido do Paulo): a IA lê a mensagem do cliente assim que chega e deixa a resposta escrita, sem ninguém abrir a conversa.
// NÃO envia nada ao cliente: só prepara a sugestão (conv_analise). Quem manda é sempre o vendedor.
// O gerente (scripts/servidor.js) pergunta a cada 20 s quem está sem resposta pronta e roda "prepara" num processo separado.
const ESPERA_S = 15, HORAS = 24, MAX = 4, MAX_TENT = 3;
// conversas em que o cliente falou por último (há 15 s ou mais, para juntar mensagens em sequência) e a análise ainda não leu essa mensagem
async function fila(k) {
  return (await k.query(`with u as (select distinct on (chat) chat, de_mim, criado_em from public.wa_mensagens where criado_em > now() - ($1 || ' hours')::interval and chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' order by chat, criado_em desc)
    select 'w:' || u.chat id, u.criado_em em from u left join public.conv_analise a on a.conv_id = 'w:' || u.chat
    where not u.de_mim and u.criado_em < now() - ($2 || ' seconds')::interval
      and (a.conv_id is null or a.ultima_msg < u.criado_em - interval '2 seconds' or (a.erro is not null and a.analisado_em < now() - interval '5 minutes'))
    order by u.criado_em desc limit 30`, [String(HORAS), String(ESPERA_S)])).rows.map(r => ({ id: r.id, em: +new Date(r.em) }));
}
// escolhe até 4 por vez; a mesma mensagem é tentada no máximo 3 vezes, com 2 min entre uma e outra (não gasta a cota da IA à toa)
const tent = new Map();
function escolhe(L, agora = Date.now()) {
  for (const [c, t] of tent) if (agora - t.ult > HORAS * 36e5) tent.delete(c);
  const out = L.filter(x => { const t = tent.get(x.id + "|" + x.em); return !t || t.n < MAX_TENT && agora - t.ult > 120000; }).slice(0, MAX);
  return out;
}
const marca = (L, agora = Date.now()) => L.forEach(x => { const c = x.id + "|" + x.em, t = tent.get(c) || { n: 0 }; tent.set(c, { n: t.n + 1, ult: agora }); });
let vendo = false;
async function tickGerente(roda) {
  if (vendo || !process.env.SUPABASE_DB_URL) return; vendo = true; let k;
  try { k = new (require("pg").Client)({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 9000 }); k.on("error", () => {}); await k.connect();
    const L = escolhe(await fila(k)); if (L.length && roda(L.map(x => x.id))) marca(L); }
  finally { vendo = false; if (k) k.end().catch(() => {}); }
}
async function prepara(db, ids, maxMs = 100000) {
  const A = require("./_analise")._int, ate = Date.now() + maxMs, quer = new Set((ids || []).slice(0, MAX)), L = (await A.listaW(3)).filter(c => quer.has(c.id)); if (!L.length) return { feitas: 0 };
  const F = await A.funis(db).catch(() => ({})), hj = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), V = await A.vendasDe(L.map(c => c.tel).filter(Boolean), new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10), hj);
  let feitas = 0, erros = 0;
  for (const c of L) { if (Date.now() > ate) break; try { const r = await A.analisaUma(db, c, F, { compras: V[String(c.tel).slice(-8)] || [] }); feitas++; if (r.erro) erros++; } catch (e) { erros++; if (e.status === 429) break; } }
  return { feitas, erros };
}
module.exports = { fila, escolhe, marca, tickGerente, prepara };

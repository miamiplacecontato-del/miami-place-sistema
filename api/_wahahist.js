"use strict";
// HISTÓRICO DO WHATSAPP (padrão desde 27/11/2026, pedido do Paulo: "deixe isso padrão")
// 1) garanteStore: a sessão do WAHA sempre com armazenamento + sincronização completa ligados
//    (sem isso, o histórico que o WhatsApp manda na vinculação é jogado fora).
// 2) Quando o WhatsApp conecta (aviso session.status = WORKING), marca "puxar histórico"; o relógio do servidor
//    vai puxando as conversas das últimas 48 h aos poucos (até ~50 s por rodada) e grava sem duplicar (id da mensagem).
const { cfgWa } = require("./_dianamotor");

async function garanteStore(url, sessao, H) {
  try {
    const s = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H }).then(r => r.ok ? r.json() : null);
    if (!s) return { criada: false };
    const st = ((s.config || {}).noweb || {}).store || {};
    if (st.enabled && st.fullSync) return { ok: true, ja: true };
    const cfg = Object.assign({}, s.config || {}); cfg.noweb = Object.assign({}, cfg.noweb || {}, { store: { enabled: true, fullSync: true } });
    const r = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { method: "PUT", headers: H, body: JSON.stringify({ name: sessao, config: cfg }) });
    return { ok: r.ok, ligou: true };
  } catch (e) { return { ok: false, erro: e.message }; }
}
const CONFIG_NOVA = { noweb: { store: { enabled: true, fullSync: true } } };

// marca para puxar (chamado no aviso de conexão)
// 16/12/2026: depois de ler o QR o celular manda o histórico AOS POUCOS (conversas vão aparecendo por vários minutos). Com `repeteMin`
// a puxada não termina na 1ª passada: repassa a cada 10 min até esse prazo, só nas conversas novas ou que mudaram (não duplica: id da mensagem).
async function marca(db, horas, repeteMin) { if (db) await db.hset("waha:hist", "pendente", JSON.stringify({ em: Date.now(), horas: horas || 48, feitos: [], vistos: {}, repeteAte: repeteMin ? Date.now() + repeteMin * 60000 : 0 })); }

// uma rodada (relógio): puxa até acabar o tempo; guarda quais conversas já foram
async function tick(db, maxMs) {
  if (!db) return { ok: false };
  let P; try { P = JSON.parse((await db.hget("waha:hist", "pendente")) || "null"); } catch { P = null; }
  if (!P) return { ok: true, nada: true };
  if (P.prox && Date.now() < P.prox) return { ok: true, esperando: Math.round((P.prox - Date.now()) / 1000) };
  const vistos = P.vistos || {}, ate = Date.now() + (maxMs || 50000), desde = P.em / 1000 - (P.horas || 48) * 3600, feitos = new Set(P.feitos || []);
  const w = cfgWa(JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {});
  const H = { "X-Api-Key": w.key }, base = `${w.url}/api/${encodeURIComponent(w.sessao)}`;
  const r = await fetch(`${base}/chats?limit=400&sortBy=conversationTimestamp&sortOrder=desc`, { headers: H });
  if (!r.ok) { // armazenamento ainda sincronizando ou desligado: tenta de novo na próxima rodada (desiste depois de 1 h)
    if (Date.now() - P.em > 3600e3) await db.hdel("waha:hist", "pendente");
    return { ok: false, espera: r.status };
  }
  const chats = await r.json(), { salvar } = require("./_mensagens");
  let conv = 0, msgs = 0, acabou = true;
  for (const c of chats) {
    const id = String((c.id && (c.id._serialized || c.id)) || ""), ts = +c.conversationTimestamp || +c.timestamp || 0;
    if (!id || feitos.has(id) || /status@|@newsletter|@broadcast|@g\.us/.test(id)) continue;
    if (ts && ts < desde) { feitos.add(id); continue; }
    if (ts && vistos[id] === ts) { feitos.add(id); continue; } // repassada: conversa igual à da última vez
    if (Date.now() > ate) { acabou = false; break; }
    const L = await fetch(`${base}/chats/${encodeURIComponent(id)}/messages?limit=${(P.horas || 48) > 48 ? 400 : 80}&downloadMedia=false`, { headers: H }).then(x => x.ok ? x.json() : []).catch(() => []);
    for (const m of (L || []).filter(m => +m.timestamp >= desde)) { try { await salvar({ event: "message.any", session: w.sessao, payload: m }); msgs++; } catch (_) {} }
    feitos.add(id); conv++; if (ts) vistos[id] = ts;
  }
  if (acabou && P.repeteAte && Date.now() < P.repeteAte) { // histórico ainda chegando do celular: repassa daqui a 10 min
    await db.hset("waha:hist", "pendente", JSON.stringify({ ...P, feitos: [], vistos, prox: Date.now() + 600000, total: (P.total || 0) + msgs }));
    return { ok: true, conversas: conv, mensagens: msgs, repassa: true };
  }
  if (acabou) { await db.hdel("waha:hist", "pendente"); await db.hset("waha:hist", "ultimo", JSON.stringify({ em: Date.now(), conversas: feitos.size })); }
  else await db.hset("waha:hist", "pendente", JSON.stringify({ ...P, feitos: [...feitos], vistos }));
  return { ok: true, conversas: conv, mensagens: msgs, acabou };
}

// AVISO DE MENSAGEM NOVA (webhook): ao reconectar pelo QR a sessão nasce sem ele e o sistema para de receber mensagens de clientes
// (aconteceu em 02/12/2026, das 11:14 às 13:00). Aqui a sessão sempre fica com o webhook certo.
async function garanteWebhook(db, url, sessao, H) {
  try {
    let chave = await db.hget("waha:status", "chave"); if (!chave) return { ok: false, erro: "sem chave" };
    const alvo = "https://diana.miamiplace.com.br/api/dc?op=waha&k=" + chave;
    const s = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { headers: H }).then(r => r.ok ? r.json() : null);
    if (!s) return { ok: false, erro: "sessão não existe" };
    const cfg = Object.assign({}, s.config || {});
    if ((cfg.webhooks || []).some(w => w && w.url === alvo)) return { ok: true, ja: true };
    cfg.webhooks = [{ url: alvo, events: ["message.any", "session.status"] }];
    const r = await fetch(`${url}/api/sessions/${encodeURIComponent(sessao)}`, { method: "PUT", headers: H, body: JSON.stringify({ name: sessao, config: cfg }) });
    return { ok: r.ok, ligou: true };
  } catch (e) { return { ok: false, erro: e.message }; }
}

module.exports = { garanteStore, garanteWebhook, CONFIG_NOVA, marca, tick };

// ALERTA DE CLIENTE ESPERANDO (roda no relógio do servidor, a cada ~2 min).
// Das 10h às 22h: cliente mandou mensagem e ninguém respondeu há 5 min → aviso no celular do vendedor da conversa
// (sem vendedor: para todos). Há 15 min → avisa também o gerente. Um aviso de cada nível por mensagem do cliente.
const { horaBR } = require("./_vigia");
const MIN = 6e4, N1 = 5 * MIN, N2 = 15 * MIN, MAX = 3 * 60 * MIN; // depois de 3 h sem resposta para de avisar (vira caso da Recuperação)

const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const primeiro = s => norm(s).split(/\s+/)[0] || "";

async function inscritos(db) {
  const subs = (await db.hgetall("p:subs").catch(() => ({}))) || {};
  const us = (await db.hgetall("usuarios").catch(() => ({}))) || {};
  const vend = new Set(Object.values(us).map(r => { try { const u = JSON.parse(r); return u.tipo === "app" ? primeiro(u.nome) : null; } catch { return null; } }).filter(Boolean));
  return Object.entries(subs).map(([id, raw]) => { try { const s = JSON.parse(raw); const p = primeiro(s.nome); return { id, sub: s.sub, nome: p, vendedor: vend.has(p) }; } catch { return null; } }).filter(Boolean);
}

async function manda(db, alvos, msg) {
  const { sendPush } = require("./_push"); let ok = 0;
  for (const a of alvos) { try { const st = await sendPush(a.sub, msg); if (st === 404 || st === 410) await db.hdel("p:subs", a.id); else if (st < 300) ok++; } catch (_) {} }
  return ok;
}

// conversas em que o cliente falou por último nas últimas 24 h (mesmo formato do DataCrazy: id, contactName, attendants…)
async function esperandoWaha() {
  const k = await require("./_mensagens").conecta();
  try {
    const R = (await k.query(`with u as (select distinct on (chat) chat, de_mim, tipo, texto, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - interval '24 hours' order by chat, criado_em desc)
      select u.*, (select contato from public.wa_mensagens n where n.chat = u.chat and not n.de_mim and coalesce(n.contato,'') <> '' order by criado_em desc limit 1) contato, v.vendedor
      from u left join public.conv_vendedor v using (chat) where not u.de_mim order by u.criado_em desc limit 60`)).rows;
    return { data: R.map(r => ({ id: "w:" + r.chat, name: r.contato || "Cliente", contactName: r.contato || "Cliente", isGroup: false, lastFromClient: true, lastMessageDate: new Date(r.criado_em).toISOString(),
      lastMessageBody: r.texto || (r.tipo && r.tipo !== "texto" ? "📎 " + r.tipo : ""), attendants: r.vendedor ? String(r.vendedor).split(/,\s*/).filter(Boolean).map(name => ({ name })) : [] })) };
  } finally { await k.end().catch(() => {}); }
}
async function tick(db, agora = Date.now()) {
  const h = horaBR(); if (h < 10 || h >= 22) return { fora: true };
  // 26/11: lê do WhatsApp próprio (WAHA → Supabase); o DataCrazy só se CRM_FONTE=datacrazy
  const r = process.env.CRM_FONTE === "datacrazy" ? await require("./_dc").conversas({ status: "waiting", take: 60 }) : await esperandoWaha();
  const esperando = r.data.filter(c => !c.isGroup && c.lastFromClient && c.lastMessageDate).map(c => ({ ...c, ha: agora - Date.parse(c.lastMessageDate) })).filter(c => c.ha >= N1 && c.ha <= MAX);
  if (!esperando.length) return { esperando: 0 };
  const ja = (await db.hgetall("espera:avisado").catch(() => ({}))) || {}, subs = await inscritos(db), out = { esperando: esperando.length, avisos: 0 };
  for (const c of esperando) {
    const marca = c.lastMessageDate, nivel = c.ha >= N2 ? 2 : 1, ant = (() => { try { return JSON.parse(ja[c.id] || "null"); } catch { return null; } })();
    if (ant && ant.m === marca && ant.n >= nivel) continue; // já avisado neste nível para esta mensagem
    const donos = (c.attendants || []).map(a => primeiro(a.name)).filter(Boolean);
    const doVendedor = subs.filter(s => s.vendedor && (donos.length ? donos.includes(s.nome) : true));
    const gerentes = subs.filter(s => !s.vendedor);
    const alvos = nivel === 2 ? [...doVendedor, ...gerentes] : (doVendedor.length ? doVendedor : gerentes);
    const min = Math.round(c.ha / MIN), quem = c.contactName || c.name || "Cliente";
    const n = await manda(db, alvos, { title: (nivel === 2 ? "🔴 " : "⏰ ") + quem + " esperando há " + min + " min", body: (c.lastMessageBody || "Mensagem nova").slice(0, 120) + (donos.length ? "" : " · sem vendedor"), tag: "espera-" + c.id, url: "/#crm" });
    out.avisos += n;
    await db.hset("espera:avisado", c.id, JSON.stringify({ m: marca, n: nivel, em: agora })).catch(() => {});
  }
  // limpa marcas velhas (1 dia)
  if (Math.random() < 0.05) for (const [k, v] of Object.entries(ja)) { try { if (agora - JSON.parse(v).em > 864e5) await db.hdel("espera:avisado", k); } catch { await db.hdel("espera:avisado", k).catch(() => {}); } }
  return out;
}

module.exports = { esperandoWaha, tick, inscritos };

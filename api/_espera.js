// ALERTA DE CLIENTE ESPERANDO (roda no relógio do servidor, a cada ~2 min).
// Das 10h às 22h: cliente mandou mensagem e ninguém respondeu há 5 min → aviso no celular do vendedor da conversa
// (sem vendedor: para todos). Há 15 min → avisa também o gerente. Um aviso de cada nível por mensagem do cliente.
const { horaBR } = require("./_vigia");
const MIN = 6e4, N1 = 5 * MIN, N2 = 15 * MIN, MAX = 3 * 60 * MIN; // depois de 3 h sem resposta para de avisar (vira caso da Recuperação)

// OBJEÇÃO SEM RESPOSTA (Paulo, 14/12/2026 — caso Paula: "aqui na minha cidade está 4.600" ficou sem resposta): o aviso vira
// "🛑 Objeção" com a resposta pronta do Copiloto, e continua valendo até 16 h (objeção da noite é avisada às 10h do dia seguinte).
const OBJ = /(t[aá]|ta|ficou|muito|bem|meio) caro|caro demais|mais barato|achei (por|a|um|mais)|na minha cidade|em outr[ao] (loja|lugar)|outra loja|vou pensar|vou ver|vou analisar|deixa eu ver|falar com (meu|minha|a|o)|ver com (meu|minha|a|o)|n[aã]o compensa|t[aá] puxado|fora do (meu )?or[cç]amento|sem condi[cç]|depois eu (vejo|te falo|te chamo)|mais pra frente|m[eê]s que vem|n[aã]o tenho (o )?valor|bateria trocada|pe[çc]a trocada|recondicionad|[eé] original\?|n[aã]o vale a pena|muito alto|desconto|faz por|consegue (fazer )?por|abaixa|melhorar (o|esse) valor/i;
const MAXOBJ = 16 * 60 * MIN;
async function sugestaoDe(id, desde) { try { const k = await require("./_mensagens").conecta(); try { const r = (await k.query("select dados->>'mensagem_sugerida' m, analisado_em from public.conv_analise where conv_id=$1", [id])).rows[0]; return r && r.m && +new Date(r.analisado_em) >= +new Date(desde) - 60000 ? r.m : ""; } finally { await k.end().catch(() => {}); } } catch (_) { return ""; } }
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
  const esperando = r.data.filter(c => !c.isGroup && c.lastFromClient && c.lastMessageDate).map(c => ({ ...c, ha: agora - Date.parse(c.lastMessageDate) })).map(c => ({ ...c, obj: OBJ.test(c.lastMessageBody || "") })).filter(c => c.ha >= N1 && (c.ha <= MAX || (c.obj && c.ha <= MAXOBJ)));
  if (!esperando.length) return { esperando: 0 };
  const ja = (await db.hgetall("espera:avisado").catch(() => ({}))) || {}, subs = await inscritos(db), out = { esperando: esperando.length, avisos: 0 };
  for (const c of esperando) {
    const marca = c.lastMessageDate, nivel = c.ha > MAX ? 3 : c.ha >= N2 ? 2 : 1, ant = (() => { try { return JSON.parse(ja[c.id] || "null"); } catch { return null; } })();
    if (ant && ant.m === marca && ant.n >= nivel) continue; // já avisado neste nível para esta mensagem
    const donos = (c.attendants || []).map(a => primeiro(a.name)).filter(Boolean);
    const doVendedor = subs.filter(s => s.vendedor && (donos.length ? donos.includes(s.nome) : true));
    const gerentes = subs.filter(s => !s.vendedor);
    const alvos = nivel >= 2 ? [...doVendedor, ...gerentes] : (doVendedor.length ? doVendedor : gerentes);
    const min = Math.round(c.ha / MIN), quem = c.contactName || c.name || "Cliente";
    const tempo = min < 120 ? min + " min" : Math.round(min / 60) + " h";
    const sug = c.obj ? await sugestaoDe(c.id, c.lastMessageDate) : "";
    const msg = c.obj ? { title: "🛑 Objeção sem resposta · " + quem + " · há " + tempo, body: ("\"" + String(c.lastMessageBody || "").slice(0, 70) + "\" → " + (sug || "Acolha, pergunte o que pesa mais e mostre o valor (garantia 9 meses, loja no shopping). Em áudio!")).slice(0, 170), tag: "espera-" + c.id, url: "/#crm" }
      : { title: (nivel === 2 ? "🔴 " : "⏰ ") + quem + " esperando há " + min + " min", body: (c.lastMessageBody || "Mensagem nova").slice(0, 120) + (donos.length ? "" : " · sem vendedor"), tag: "espera-" + c.id, url: "/#crm" };
    const n = await manda(db, alvos, msg);
    out.avisos += n;
    await db.hset("espera:avisado", c.id, JSON.stringify({ m: marca, n: nivel, em: agora })).catch(() => {});
  }
  // limpa marcas velhas (1 dia)
  if (Math.random() < 0.05) for (const [k, v] of Object.entries(ja)) { try { if (agora - JSON.parse(v).em > 864e5) await db.hdel("espera:avisado", k); } catch { await db.hdel("espera:avisado", k).catch(() => {}); } }
  return out;
}

module.exports = { esperandoWaha, tick, inscritos, manda };

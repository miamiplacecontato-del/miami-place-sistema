"use strict";
// GRUPO VIP (regra do Paulo, 27/11/2026): o 21x e as ofertas do grupo são EXCLUSIVOS de quem está no Grupo VIP.
// Este módulo diz à IA se o cliente está no grupo e o que a loja postou lá nos últimos 7 dias.
// Membros e nome do grupo vêm do WhatsApp (WAHA) e ficam 10 min guardados no Redis ("waha:vip").
const { store } = require("./_lib");
const { cfgWa } = require("./_dianamotor");
const so8 = s => String(s || "").replace(/\D/g, "").slice(-8);

async function info(db) {
  db = db || store();
  try { const c = JSON.parse((db && await db.hget("waha:vip", "v")) || "null"); if (c && Date.now() - c.em < 6e5) return c; } catch (_) {}
  const out = { em: Date.now(), gid: "", nome: "", fones: [], ids: [] };
  try {
    const w = cfgWa(JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}), H = { "X-Api-Key": w.key };
    const g = await fetch(`${w.url}/api/${encodeURIComponent(w.sessao)}/groups?limit=200`, { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.ok ? r.json() : []);
    for (const x of Array.isArray(g) ? g : Object.values(g || {})) {
      const id = String((x.id && (x.id._serialized || x.id)) || x.JID || ""), n = String(x.subject || x.name || (x.groupMetadata || {}).subject || "");
      if (id && /vip/i.test(n) && /miami/i.test(n)) { out.gid = id; out.nome = n; break; }
    }
    if (out.gid) {
      const P = await fetch(`${w.url}/api/${encodeURIComponent(w.sessao)}/groups/${encodeURIComponent(out.gid)}/participants`, { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.ok ? r.json() : []);
      for (const p of Array.isArray(P) ? P : []) {
        const id = String((p.id && (p.id._serialized || p.id)) || p.JID || p.jid || ""), pn = String(p.phoneNumber || p.pn || "");
        if (id) out.ids.push(id);
        const f = so8(/@c\.us|@s\.whatsapp\.net/.test(id) ? id : pn); if (f) out.fones.push(f);
      }
    }
    // 12/12: lista vazia (WhatsApp demorou ou ainda sincronizando) NÃO fica guardada — antes guardava e o painel mostrava 0 membros
    if (db && out.fones.length) { await db.hset("waha:vip", "v", JSON.stringify(out)); await db.hset("waha:vip", "ok", JSON.stringify(out)); }
  } catch (_) {}
  if (!out.fones.length && db) { try { const ok = JSON.parse((await db.hget("waha:vip", "ok")) || "null"); if (ok && ok.fones && ok.fones.length) return { ...ok, velho: true }; } catch (_) {} }
  return out;
}

// texto para a IA: está no grupo? + ofertas postadas no grupo (7 dias)
async function contexto(db, k, cv) {
  const I = await info(db); if (!I.gid) return "";
  const chat = String(cv && cv.id || "").replace(/^w:/, ""), fone = so8(cv && (cv.tel || cv.contactId) || (/@c\.us$/.test(chat) ? chat : ""));
  const esta = (fone && I.fones.includes(fone)) || (chat && I.ids.includes(chat));
  if (!esta) return `\n\nGRUPO VIP: o cliente NÃO está no Grupo VIP da loja. As condições das ofertas do grupo (ex.: 21x, preço especial no Pix) são só para quem está lá: para ele, use o orçamento normal (até 12x).`;
  let of = [];
  try { of = (await k.query("select texto, criado_em from public.wa_mensagens where chat=$1 and coalesce(texto,'') <> '' and criado_em > now() - interval '7 days' and texto ~* '(r\\$ ?[0-9]|[0-9]+x de)' order by criado_em desc limit 12", [I.gid])).rows; } catch (_) {}
  const L = of.map(r => "- " + new Date(+new Date(r.criado_em) - 3 * 3600e3).toISOString().slice(5, 10).split("-").reverse().join("/") + ": " + String(r.texto).replace(/\s+/g, " ").slice(0, 220));
  return `\n\nGRUPO VIP: o cliente ESTÁ no Grupo VIP da loja (${I.nome}). Para ele valem as condições das OFERTAS POSTADAS no grupo (cada oferta tem a sua; o que não foi postado segue o orçamento normal).` + (L.length ? "\nOFERTAS QUE A LOJA POSTOU NO GRUPO VIP (últimos 7 dias):\n" + L.join("\n") : "");
}

module.exports = { info, contexto };

// Vigia do WhatsApp da DIANA (roda no relógio do servidor, a cada 2 min).
// O WAHA às vezes fica "WORKING" mas para de mandar as mensagens para o sistema.
// Em horário de loja (10h–22h), se passar 40 min sem nenhum aviso do WhatsApp, reinicia a sessão
// (o número continua conectado, sem QR code) e avisa o gerente no celular.
const SEM_AVISO_MS = 40 * 60 * 1000, ENTRE_REINICIOS_MS = 40 * 60 * 1000, ATRASO_MAX_S = 15 * 60;
// atraso: quanto tempo as últimas mensagens levaram entre o WhatsApp e o sistema (mediana das últimas 8 dos últimos 30 min)
async function atrasoAtual(desde) {
  let k; try {
    k = await require("./_mensagens").conecta();
    const r = (await k.query("select extract(epoch from salvo_em - criado_em)::int s from public.wa_mensagens where salvo_em > greatest(now() - interval '30 minutes', to_timestamp($1 / 1000.0) + interval '3 minutes') and criado_em > now() - interval '6 hours' order by salvo_em desc limit 8", [desde || 0])).rows.map(x => x.s).sort((a, b) => a - b);
    return r.length >= 3 ? r[Math.floor(r.length / 2)] : null;
  } catch (_) { return null; } finally { if (k) await k.end().catch(() => {}); }
}

const horaBR = () => +new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }) % 24;

async function cfgWaha(db) {
  const cfg = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
  return {
    url: String(cfg.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, ""),
    key: String(cfg.key || process.env.WAHA_API_KEY || "miami2026xyz "),
    sessao: String(cfg.sessao || "default")
  };
}

// avisa só quem não é vendedor (o vendedor não precisa saber de problema técnico)
async function avisaGerente(db, title, body) {
  const { sendPush } = require("./_push");
  const subs = (await db.hgetall("p:subs").catch(() => ({}))) || {};
  const us = (await db.hgetall("usuarios").catch(() => ({}))) || {};
  const vend = new Set(Object.values(us).map(r => { try { const u = JSON.parse(r); return u.tipo === "app" ? String(u.nome || "").trim().toUpperCase() : null; } catch { return null; } }).filter(Boolean));
  let ok = 0;
  for (const [id, raw] of Object.entries(subs)) {
    try {
      const s = JSON.parse(raw);
      if (vend.has(String(s.nome || "").trim().toUpperCase())) continue;
      const st = await sendPush(s.sub, { title, body, tag: "vigia-wa", url: "/#crm" });
      if (st === 404 || st === 410) await db.hdel("p:subs", id); else if (st < 300) ok++;
    } catch (_) {}
  }
  return ok;
}

async function tick(db, agora = Date.now()) {
  const h = horaBR();
  if (h < 10 || h >= 22) return { fora: true };
  const ult = JSON.parse((await db.hget("waha:status", "ultimo").catch(() => null)) || "null");
  const semAviso = ult && ult.em ? agora - ult.em : Infinity;
  const ultReinicio = +(await db.hget("waha:status", "reinicio").catch(() => 0)) || 0;
  const atraso = semAviso < SEM_AVISO_MS ? await atrasoAtual(ultReinicio) : null;
  if (semAviso < SEM_AVISO_MS && !(atraso > ATRASO_MAX_S)) return { ok: true, minSemAviso: Math.round(semAviso / 60000), atrasoS: atraso };
  if (agora - ultReinicio < ENTRE_REINICIOS_MS) return { esperando: true, minSemAviso: Math.round(semAviso / 60000) };
  await db.hset("waha:status", "reinicio", String(agora));
  const w = await cfgWaha(db), H = { "X-Api-Key": w.key, "Content-Type": "application/json" };
  let status = "?";
  try {
    const r = await fetch(`${w.url}/api/sessions/${encodeURIComponent(w.sessao)}/restart`, { method: "POST", headers: H, signal: AbortSignal.timeout(30000) });
    status = (await r.json().catch(() => ({}))).status || String(r.status);
    // 14/12: sessão PARADA não volta com restart → tenta start (não desconecta o celular)
    if (!/WORKING|STARTING/.test(status)) { const r2 = await fetch(`${w.url}/api/sessions/${encodeURIComponent(w.sessao)}/start`, { method: "POST", headers: H, signal: AbortSignal.timeout(30000) }); status += " → start " + ((await r2.json().catch(() => ({}))).status || r2.status); }
  } catch (e) { status = "falhou: " + String(e.message || e).slice(0, 80); }
  const min = Number.isFinite(semAviso) ? Math.round(semAviso / 60000) : null;
  await db.hset("waha:status", "vigia", JSON.stringify({ em: agora, minSemAviso: min, atrasoS: atraso, status })).catch(() => {});
  const motivo = atraso > ATRASO_MAX_S ? "As mensagens estavam chegando com " + Math.round(atraso / 60) + " min de atraso." : "Ficou " + (min != null ? min + " min" : "muito tempo") + " sem receber mensagens.";
  const n = await avisaGerente(db, "⚠️ WhatsApp da DIANA reiniciado", `${motivo} Reiniciei a sessão sozinho (${status}). Se continuar, abra DIANA › WhatsApp.`).catch(() => 0);
  return { reiniciou: true, minSemAviso: min, atrasoS: atraso, status, avisados: n };
}

module.exports = { tick, horaBR, avisaGerente };

// Puxa do WhatsApp (WAHA com armazenamento ligado) as conversas recentes e grava no banco da DIANA
// sem duplicar (a gravação usa o id da mensagem). Uso: node scripts/puxar-historico-waha.js [horas=48]
// Criado em 27/11/2026: o WhatsApp parou de repassar mensagens das 08:38 até a reconexão.
process.chdir(__dirname + "/..");
const fs = require("fs");
for (const f of [".env.local", ".env.segredos"]) { try { for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch (_) {} }
const { store } = require("../api/_lib");
const { cfgWa } = require("../api/_dianamotor");
const { salvar } = require("../api/_mensagens");
(async () => {
  const horas = +process.argv[2] || 48, desde = Date.now() / 1000 - horas * 3600;
  const db = store(), w = cfgWa(JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {});
  const H = { "X-Api-Key": w.key }, base = `${w.url}/api/${encodeURIComponent(w.sessao)}`;
  const chats = await fetch(`${base}/chats?limit=400&sortBy=conversationTimestamp&sortOrder=desc`, { headers: H }).then(async r => { if (!r.ok) throw new Error("chats " + r.status + " " + (await r.text()).slice(0, 160)); return r.json(); });
  let conv = 0, gravadas = 0, novas = 0;
  for (const c of chats) {
    const id = String((c.id && (c.id._serialized || c.id)) || ""), ts = +c.conversationTimestamp || +c.timestamp || 0;
    if (!id || /status@|@newsletter|@broadcast|@g\.us/.test(id)) continue;
    if (ts && ts < desde) continue;
    const msgs = await fetch(`${base}/chats/${encodeURIComponent(id)}/messages?limit=80&downloadMedia=false`, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
    const rec = (msgs || []).filter(m => +m.timestamp >= desde); if (!rec.length) continue; conv++;
    for (const m of rec) { try { const r = await salvar({ event: "message.any", session: w.sessao, payload: m }); gravadas++; if (r && r.novo) novas++; } catch (_) {} }
  }
  console.log(`conversas com mensagem nas últimas ${horas} h: ${conv} | mensagens conferidas/gravadas: ${gravadas}`);
  process.exit(0);
})().catch(e => { console.error("ERRO:", e.message); process.exit(1); });

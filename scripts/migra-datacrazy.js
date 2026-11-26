// MIGRAÇÃO DataCrazy → WhatsApp próprio (WAHA / Supabase wa_mensagens) — 26/11/2026, pedido do Paulo: "passe tudo para o WAHA".
// Uso (na pasta gerencia-app):  node scripts/migra-datacrazy.js [--so-backup] [--max N]
//   1) importa as conversas que o backup já baixou (SEGUNDO CEREBRO\Backups\2026-11-25 Conversas DIANA\_andamento.json) — sem gastar DataCrazy
//   2) lê a lista atual do DataCrazy e baixa só o que falta (conversas novas e as que mudaram depois do backup), das mais recentes para as antigas
// • Não duplica: mensagem que o WAHA já guardou (mesmo lado, mesmo texto, até 2 min de diferença) é pulada; id fixo "dc:<hash>" (rodar de novo não repete).
// • Grava o vendedor de cada conversa (atendentes do DataCrazy) em public.conv_vendedor.
// • Pode parar e rodar de novo: continua de onde parou (_migracao.json na pasta do backup).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
for (const l of fs.readFileSync(path.join(__dirname, "..", ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const dc = require("../api/_dc"), M = require("../api/_mensagens");
const PASTA = "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/Backups/2026-11-25 Conversas DIANA", BK = path.join(PASTA, "_andamento.json"), PROG = path.join(PASTA, "_migracao.json");
const SO_BACKUP = process.argv.includes("--so-backup"), MAX = +(process.argv[process.argv.indexOf("--max") + 1] || 0) || Infinity;
const dorme = ms => new Promise(r => setTimeout(r, ms));
async function dcLe(p) { for (let t = 0; t < 8; t++) { try { return await dc.dcGet(p); } catch (e) { if (e.status === 429 || e.status >= 500) { await dorme(((e.espera || 20) + 2) * 1000); continue; } throw e; } } throw new Error("DataCrazy não respondeu: " + p); }
const norm = t => String(t || "").replace(/^\*[^*\n]{1,40}:\*\s*/, "").replace(/\s+/g, " ").trim().toLowerCase();
const TIPO = { AUDIO: ["audio", "audio/ogg"], IMAGE: ["imagem", "image/jpeg"], VIDEO: ["video", "video/mp4"], DOCUMENT: ["arquivo", "application/octet-stream"], STICKER: ["figurinha", "image/webp"] };

(async () => {
  const k = await M.conecta();
  await k.query("create table if not exists public.conv_vendedor (chat text primary key, vendedor text, em timestamptz not null default now(), origem text); alter table public.conv_vendedor enable row level security;");
  await k.query("revoke all on public.conv_vendedor from anon, authenticated").catch(() => {});
  // telefone (últimos 8 dígitos) → conversa que o WAHA já usa (pode ser @lid, ou número sem o 9)
  const mapa = new Map(); for (const r of (await k.query("select distinct on (right(telefone,8)) right(telefone,8) f, chat from public.wa_mensagens where coalesce(telefone,'')<>'' and chat !~ '@g\\.us$' order by right(telefone,8), criado_em desc")).rows) mapa.set(r.f, r.chat);
  const P = fs.existsSync(PROG) ? JSON.parse(fs.readFileSync(PROG, "utf8")) : { feitas: {}, msgs: 0, conv: 0 };
  const salva = () => fs.writeFileSync(PROG, JSON.stringify(P));

  async function importa(chaveDc, c) { // c = {nome, tel, atend, msgs:[{em, cliente, interna, texto, anexos:[{tipo,url,nome}]}]}
    const tel = String(c.tel || "").replace(/\D/g, ""); if (tel.length < 10) return 0;
    const chat = mapa.get(tel.slice(-8)) || tel + "@c.us";
    const ja = (await k.query("select de_mim, texto, criado_em from public.wa_mensagens where chat=$1", [chat])).rows;
    const linhas = [];
    for (const m of c.msgs || []) { if (m.interna) continue; const em = Date.parse(m.em); if (!em) continue; const deMim = !m.cliente, tx = norm(m.texto), an = (m.anexos || [])[0];
      if (ja.some(x => x.de_mim === deMim && Math.abs(+new Date(x.criado_em) - em) < 120000 && (norm(x.texto) === tx || (!tx && !norm(x.texto))))) continue;
      const t = an && TIPO[String(an.tipo || "").toUpperCase()] || (an ? ["arquivo", "application/octet-stream"] : ["texto", null]);
      linhas.push(["dc:" + crypto.createHash("sha1").update(tel + "|" + m.em + "|" + deMim + "|" + (m.texto || "") + "|" + (an ? an.url : "")).digest("hex").slice(0, 28), chat, tel, deMim ? null : (c.nome || null), deMim, t[0], m.texto || null, an ? an.url || null : null, an ? t[1] : null, an ? an.nome || null : null, new Date(em).toISOString()]); }
    for (let i = 0; i < linhas.length; i += 200) { const L = linhas.slice(i, i + 200), V = [], A = [];
      L.forEach((l, j) => { V.push("(" + l.map((_, n) => "$" + (j * 11 + n + 1)).join(",") + ",'datacrazy')"); A.push(...l); });
      await k.query("insert into public.wa_mensagens (id, chat, telefone, contato, de_mim, tipo, texto, midia_url, midia_tipo, midia_nome, criado_em, origem) values " + V.join(",") + " on conflict (id) do nothing", A); }
    if (c.atend) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'datacrazy') on conflict (chat) do nothing", [chat, String(c.atend).slice(0, 80)]);
    if (!mapa.has(tel.slice(-8))) mapa.set(tel.slice(-8), chat);
    P.feitas[chaveDc] = c.ultima || new Date().toISOString(); P.msgs += linhas.length; P.conv++; return linhas.length;
  }

  // 1) o que o backup já tem
  if (fs.existsSync(BK)) { const B = JSON.parse(fs.readFileSync(BK, "utf8")), F = B.feitas || {}; let i = 0;
    for (const [id, c] of Object.entries(F)) { i++; if (c.grupo || P.feitas[id]) continue; await importa(id, c); if (i % 100 === 0) { salva(); console.log(`backup ${i}/${Object.keys(F).length} · ${P.msgs} mensagens novas no banco`); } }
    salva(); console.log(`backup ok · ${P.conv} conversas · ${P.msgs} mensagens importadas`); }
  if (SO_BACKUP) { await k.end(); return; }
  // 2) DataCrazy: só o que falta (novas ou com mensagem depois do que foi importado), das mais recentes para as antigas
  const L = []; for (let skip = 0; ; skip += 100) { const j = await dcLe("/conversations?take=100&skip=" + skip), d = (j && j.data) || []; L.push(...d); if (d.length < 100) break; await dorme(2200); }
  L.sort((a, b) => Date.parse(b.lastMessageDate || 0) - Date.parse(a.lastMessageDate || 0));
  const falta = L.filter(x => !x.isGroup && (!P.feitas[x.id] || Date.parse(x.lastMessageDate || 0) > Date.parse(P.feitas[x.id]) + 1000));
  console.log(`DataCrazy: ${L.length} conversas, faltam ${falta.length}`); let n = 0;
  for (const x of falta) { if (n++ >= MAX) break;
    const Ms = []; for (let skip = 0; ; skip += 250) { await dorme(2200); const j = await dcLe(`/conversations/${encodeURIComponent(x.id)}/messages?take=250&skip=${skip}`), d = (j && (j.messages || j.data)) || (Array.isArray(j) ? j : []); const nv = d.filter(m => !Ms.some(y => y.id === m.id)); Ms.push(...nv); if (d.length < 250 || !nv.length || skip > 20000) break; }
    const tel = String((x.contact && (x.contact.contactId || x.contact.phoneNumber)) || x.contactId || "").replace(/\D/g, "");
    await importa(x.id, { nome: (x.contact && x.contact.name) || x.name || "", tel, ultima: x.lastMessageDate, atend: (x.attendants || []).map(a => a.name).filter(Boolean).join(", "),
      msgs: Ms.map(m => ({ em: m.createdAt, cliente: !!m.received, interna: !!m.isInternal, texto: m.body || "", anexos: (m.attachments || []).map(a => ({ tipo: a.type, url: a.url, nome: a.fileName })) })) });
    if (n % 10 === 0) { salva(); console.log(`DataCrazy ${n}/${falta.length} · ${P.msgs} mensagens no total`); } }
  salva(); console.log(`PRONTO · ${P.conv} conversas · ${P.msgs} mensagens importadas`); await k.end();
})().catch(e => { console.error("FALHOU", e.message); process.exit(1); });

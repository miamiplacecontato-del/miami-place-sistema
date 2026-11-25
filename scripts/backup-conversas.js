// Backup de TODAS as conversas da DIANA: DataCrazy (número antigo) + WhatsApp próprio (WAHA, Supabase wa_mensagens).
// Uso: node scripts/backup-conversas.js   (lê .env.segredos; pode parar e rodar de novo — continua de onde parou)
// Saída: SEGUNDO CEREBRO\Backups\<data> Conversas DIANA\  → contatos.csv, conversas\*.txt (legível), dados.json (completo)
const fs = require("fs"), path = require("path");
for (const l of fs.readFileSync(path.join(__dirname, "..", ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const dc = require("../api/_dc");
const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const OUT = path.join("C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/Backups", dia + " Conversas DIANA"), CV = path.join(OUT, "conversas"), PROG = path.join(OUT, "_andamento.json");
fs.mkdirSync(CV, { recursive: true });
const dorme = ms => new Promise(r => setTimeout(r, ms));
const hora = s => s ? new Date(s).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";
const nomeArq = s => String(s || "sem nome").replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
async function dcLe(p) { for (let t = 0; t < 8; t++) { try { return await dc.dcGet(p); } catch (e) { if (e.status === 429 || e.status >= 500) { await dorme(((e.espera || 20) + 2) * 1000); continue; } throw e; } } throw new Error("DataCrazy não respondeu: " + p); }
const anexo = m => (m.attachments || []).map(a => "[" + (a.type || "anexo") + (a.url ? " " + a.url : "") + "]").join(" ");

(async () => {
  const P = fs.existsSync(PROG) ? JSON.parse(fs.readFileSync(PROG, "utf8")) : { convs: null, feitas: {} };
  // 1) lista de todas as conversas do DataCrazy
  if (!P.convs) { const L = []; for (let skip = 0; ; skip += 100) { const j = await dcLe("/conversations?take=100&skip=" + skip), d = (j && j.data) || []; L.push(...d); console.log("lista DataCrazy:", L.length); if (d.length < 100) break; await dorme(2200); }
    P.convs = L; fs.writeFileSync(PROG, JSON.stringify(P)); }
  // 2) mensagens de cada conversa (todas as páginas)
  let i = 0; for (const x of P.convs) { i++; if (P.feitas[x.id]) continue;
    const M = []; for (let skip = 0; ; skip += 250) { await dorme(2200); const j = await dcLe(`/conversations/${encodeURIComponent(x.id)}/messages?take=250&skip=${skip}`), d = (j && (j.messages || j.data)) || (Array.isArray(j) ? j : []); const novos = d.filter(m => !M.some(y => y.id === m.id)); M.push(...novos); if (d.length < 250 || !novos.length || skip > 20000) break; }
    const vistos = new Set(), MS = M.filter(m => !vistos.has(m.id) && vistos.add(m.id)).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const c = dc._conv ? dc._conv(x) : x, nome = (x.contact && x.contact.name) || x.name || "", tel = String((x.contact && (x.contact.contactId || x.contact.phoneNumber)) || "").replace(/\D/g, "");
    P.feitas[x.id] = { nome, tel, grupo: !!x.isGroup, n: MS.length, primeira: MS[0] ? MS[0].createdAt : "", ultima: x.lastMessageDate || "", atend: (x.attendants || []).map(a => a.name).filter(Boolean).join(", "), msgs: MS.map(m => ({ em: m.createdAt, cliente: !!m.received, interna: !!m.isInternal, texto: m.body || "", anexos: (m.attachments || []).map(a => ({ tipo: a.type, url: a.url, nome: a.fileName })) })) };
    fs.writeFileSync(path.join(CV, nomeArq((nome || "sem nome") + " - " + (tel || x.id)) + " (DataCrazy).txt"),
      `${nome} · ${tel}\nOrigem: DataCrazy (número 99710-7799)${x.isGroup ? " · GRUPO" : ""}\nAtendentes: ${P.feitas[x.id].atend}\nMensagens: ${MS.length}\n\n` + MS.map(m => `[${hora(m.createdAt)}] ${m.received ? "CLIENTE" : m.isInternal ? "NOTA INTERNA" : "LOJA"}: ${m.body || ""} ${anexo(m)}`.trim()).join("\n"));
    if (i % 10 === 0 || i === P.convs.length) { fs.writeFileSync(PROG, JSON.stringify(P)); console.log(`DataCrazy ${i}/${P.convs.length}`); } }
  fs.writeFileSync(PROG, JSON.stringify(P));
  // 3) WhatsApp próprio (WAHA) — está todo no Supabase
  const k = await require("../api/_mensagens").conecta(); let W = [];
  try { W = (await k.query("select * from public.wa_mensagens order by chat, criado_em")).rows; } finally { await k.end().catch(() => {}); }
  const porChat = {}; for (const m of W) (porChat[m.chat] = porChat[m.chat] || []).push(m);
  const wa = Object.entries(porChat).map(([chat, ms]) => { const tel = (ms.find(m => m.telefone) || {}).telefone || String(chat).split("@")[0], nome = (ms.find(m => m.contato && !m.de_mim) || {}).contato || "";
    fs.writeFileSync(path.join(CV, nomeArq((nome || "sem nome") + " - " + tel) + " (WhatsApp loja).txt"),
      `${nome} · ${chat}\nOrigem: WhatsApp da loja (99794-8428)\nMensagens: ${ms.length}\n\n` + ms.map(m => `[${hora(m.criado_em)}] ${m.de_mim ? "LOJA" : "CLIENTE"}: ${m.texto || ""}${m.midia_url ? " [" + (m.midia_tipo || m.tipo || "mídia") + " " + m.midia_url + "]" : ""}`).join("\n"));
    return { chat, tel, nome, n: ms.length, primeira: ms[0].criado_em, ultima: ms[ms.length - 1].criado_em, msgs: ms }; });
  // 4) planilha de contatos + arquivo completo
  const q = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
  const linhas = [["Nome", "Telefone", "Origem", "Mensagens", "Primeira mensagem", "Última mensagem", "Atendentes", "Grupo"].map(q).join(";")]
    .concat(Object.values(P.feitas).map(c => [c.nome, c.tel, "DataCrazy 99710-7799", c.n, hora(c.primeira), hora(c.ultima), c.atend, c.grupo ? "sim" : ""].map(q).join(";")))
    .concat(wa.map(c => [c.nome, c.tel, "WhatsApp loja 99794-8428", c.n, hora(c.primeira), hora(c.ultima), "", /@g\.us$/.test(c.chat) ? "sim" : ""].map(q).join(";")));
  fs.writeFileSync(path.join(OUT, "contatos.csv"), "\uFEFF" + linhas.join("\r\n"));
  fs.writeFileSync(path.join(OUT, "dados.json"), JSON.stringify({ feito_em: new Date().toISOString(), datacrazy: P.feitas, whatsapp_loja: wa }));
  const tot = Object.values(P.feitas).reduce((s, c) => s + c.n, 0) + W.length;
  fs.writeFileSync(path.join(OUT, "LEIA-ME.md"), `# Backup das conversas da DIANA — ${dia}\n\n- **${Object.keys(P.feitas).length}** conversas do DataCrazy (número 99710-7799)\n- **${wa.length}** conversas do WhatsApp da loja (99794-8428)\n- **${tot}** mensagens no total\n\nArquivos:\n- \`contatos.csv\` — todos os números (abre no Excel)\n- \`conversas/\` — uma conversa por arquivo, legível\n- \`dados.json\` — tudo completo (para restaurar/importar)\n\nFotos, áudios e vídeos ficam como link (URL) dentro das conversas.\n`);
  fs.unlinkSync(PROG);
  console.log("PRONTO:", OUT, "|", Object.keys(P.feitas).length, "DataCrazy +", wa.length, "WhatsApp loja |", tot, "mensagens");
})().catch(e => { console.error("ERRO:", e.message); process.exit(1); });

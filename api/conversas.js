// "Conversas de hoje" do CRM: lê as conversas do WhatsApp próprio da loja (WAHA → Supabase) que tiveram mensagem hoje,
// confere as mensagens de cada uma e devolve, por atendente: quantos clientes chamou, quantos responderam, quem está esperando,
// pontos de atenção (por conversa) e pontos a melhorar (do dia). Também a contagem de mensagens por hora (gráfico).
// GET ?fresh=1 → recalcula agora; sem fresh usa o cálculo de até 45 s atrás (o app pergunta a cada 30 s).
// Desde 09/12/2026 lê direto do banco (public.wa_mensagens + public.conv_vendedor); antes era o DataCrazy, que foi desligado.
// Observação: o vendedor da conversa vem de conv_vendedor; conversa sem dono conta para "Sem atendente".
const { send, requireAuth, store } = require("./_lib");

const TZ = "America/Sao_Paulo";
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const horaBR = iso => +new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date(iso)) % 24;
const QUEM = n => /luiz/i.test(n) ? "luiz" : /^lia\b|l[ií]via/i.test(n) ? "lia" : /paulo/i.test(n) ? "paulo" : null;
const NOMES = { paulo: "Paulo", lia: "Lívia", luiz: "Luiz", sem: "Sem atendente" };
const PRECO = /quanto|valor|pre[cç]o|parcel|à vista|a vista|\bpix\b|desconto/i;

function analisa(c, msgs, ini, agora) {
  const L = (Array.isArray(msgs) ? msgs : []).filter(m => !m.isInternal && !m.deleted).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const H = L.filter(m => Date.parse(m.createdAt) >= ini);
  const env = H.filter(m => !m.received), rec = H.filter(m => m.received);
  const t1 = env.length ? Date.parse(env[0].createdAt) : null;
  const respondeu = t1 !== null && rec.some(m => Date.parse(m.createdAt) > t1);
  const ult = L[L.length - 1] || null;
  // mensagens seguidas do cliente no fim (como as "não lidas" do WhatsApp) e há quanto tempo ele espera
  let naoLidas = 0; for (let i = L.length - 1; i >= 0 && L[i].received; i--) naoLidas++;
  const esperandoMin = naoLidas ? Math.max(0, Math.round((agora - Date.parse(L[L.length - naoLidas].createdAt)) / 60000)) : null;
  let seguidas = 0; for (let i = L.length - 1; i >= 0 && !L[i].received; i--) seguidas++;
  // tempo de resposta hoje: do 1º recado do cliente até a próxima mensagem da loja
  const tempos = []; let desde = null;
  for (const m of H) { if (m.received) { if (desde === null) desde = Date.parse(m.createdAt); } else if (desde !== null) { tempos.push((Date.parse(m.createdAt) - desde) / 60000); desde = null; } }
  const iniciou = H.length ? (H[0].received ? "cliente" : "loja") : null;
  const alertas = [];
  const fimCliente = naoLidas ? L.slice(-naoLidas) : [];
  if (esperandoMin !== null && esperandoMin >= 15) alertas.push(`Esperando resposta há ${esperandoMin < 60 ? esperandoMin + " min" : Math.round(esperandoMin / 60) + " h"}`);
  if (fimCliente.some(m => PRECO.test(m.body || ""))) alertas.push("Perguntou preço/condição e está sem resposta");
  else if (esperandoMin >= 5 && fimCliente.some(m => /\?/.test(m.body || ""))) alertas.push("Fez uma pergunta e está sem resposta");
  if (seguidas >= 3 && !respondeu) alertas.push(`Loja mandou ${seguidas} mensagens seguidas sem resposta`);
  const atend = (c.attendants || []).map(a => QUEM(a.name || "")).filter(Boolean);
  if (!atend.length && naoLidas) alertas.push("Cliente sem atendente");
  const resumo = ult ? (ult.body ? String(ult.body).slice(0, 90) : (ult.attachments || []).some(a => a.type === "AUDIO") ? "🎤 Áudio" : (ult.attachments || []).some(a => a.type === "IMAGE") ? "📷 Foto" : "📎 Anexo") : "";
  return {
    id: c.id, leadId: c.leadId || null, tel: c.contactId || "", foto: c.foto || "", nome: c.contactName || c.name || c.contactId || "Cliente", atend: atend.length ? [...new Set(atend)] : ["sem"],
    env: env.length, rec: rec.length, respondeu, iniciou, naoLidas, esperandoMin, seguidas,
    tempoResp: tempos.length ? tempos.reduce((s, x) => s + x, 0) / tempos.length : null, tempos,
    ultima: resumo, ultimaDe: ult ? (ult.received ? "cliente" : "loja") : null, ultimaEm: ult ? ult.createdAt : c.lastMessageDate, alertas,
    horas: H.map(m => [horaBR(m.createdAt), m.received ? 1 : 0])
  };
}

function melhorar(a, agoraH) {
  const out = [];
  if (a.tempoMedio !== null && a.tempoMedio > 10) out.push(`Responder mais rápido: hoje a média foi ${Math.round(a.tempoMedio)} min (o ideal é até 5 min).`);
  if (a.chamou >= 5 && a.responderam / a.chamou < 0.3) out.push(`Só ${Math.round(a.responderam / a.chamou * 100)}% responderam. Mude a primeira mensagem: pergunte algo fácil (ex.: "me manda a saúde da bateria?").`);
  if (a.esperando >= 3) out.push(`${a.esperando} clientes esperando agora: zere a fila antes de chamar gente nova.`);
  if (a.precoSemResp) out.push(`${a.precoSemResp} cliente(s) perguntaram preço e estão sem resposta: preço respondido rápido vende.`);
  if (a.insistiu) out.push(`Em ${a.insistiu} conversa(s) foram 3+ mensagens seguidas sem resposta: espere, ou mande um áudio curto e pessoal.`);
  if (a.k !== "sem" && a.chamou === 0 && !a.esperando && agoraH >= 11) out.push("Nenhum cliente chamado hoje: puxe os clientes do funil (Prospectar/Reativar).");
  return out;
}

async function calcula(db) {
  const d = hoje(), ini = Date.parse(d + "T03:00:00.000Z"), agora = Date.now();
  const ctx = new Date(agora - 48 * 3600e3).toISOString(); // 48 h de contexto (para "esperando há..." e sequência de mensagens)
  // lê direto do banco: conversas individuais do WhatsApp próprio com mensagem hoje, e o vendedor de cada uma
  const M = require("./_mensagens"), pg = await M.conecta();
  const porChat = new Map(); let ativos = [];
  try {
    const act = (await pg.query("select distinct chat from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em >= $1", [new Date(ini).toISOString()])).rows.map(r => r.chat);
    if (act.length) {
      const R = (await pg.query("select chat, texto, tipo, de_mim, contato, telefone, criado_em from public.wa_mensagens where chat = any($1) and criado_em >= $2 order by chat, criado_em asc", [act, ctx])).rows;
      for (const r of R) { let a = porChat.get(r.chat); if (!a) porChat.set(r.chat, a = []); a.push(r); }
      const V = (await pg.query("select chat, vendedor from public.conv_vendedor where chat = any($1)", [act])).rows;
      const vend = Object.fromEntries(V.map(r => [r.chat, r.vendedor || ""]));
      // "Finalizar" (09/12): conversa finalizada sai da fila até chegar mensagem nova
      let fz = {}; try { fz = Object.fromEntries((await pg.query("select chat, em from public.conv_finalizada where chat = any($1)", [act])).rows.map(r => [r.chat, +new Date(r.em)])); } catch (_) {}
      ativos = act.map(chat => ({ chat, vendedor: vend[chat] || "", fz: fz[chat] || 0 }));
    }
  } finally { await pg.end().catch(() => {}); }
  const tipoAnx = t => t === "audio" ? "AUDIO" : (t === "imagem" || t === "figurinha") ? "IMAGE" : t === "video" ? "VIDEO" : (t && t !== "texto") ? "DOCUMENT" : null;
  const res = [];
  for (const { chat, vendedor, fz } of ativos) {
    const rows = porChat.get(chat) || [];
    if (fz && rows.length && fz >= +new Date(rows[rows.length - 1].criado_em)) continue;
    let contato = "", tel = ""; for (const r of rows) { if (r.contato) contato = r.contato; if (r.telefone) tel = r.telefone; }
    const msgs = rows.map(r => { const ax = tipoAnx(r.tipo); return { createdAt: new Date(r.criado_em).toISOString(), body: String(r.texto || "").slice(0, 300), received: !r.de_mim, isInternal: false, deleted: false, attachments: ax ? [{ type: ax }] : [] }; });
    const nome = contato || (tel ? "+" + tel : "Cliente");
    const c = { id: "w:" + chat, leadId: null, contactId: tel, contactName: nome, name: nome, foto: "", lastMessageDate: msgs.length ? msgs[msgs.length - 1].createdAt : new Date(ini).toISOString(), attendants: vendedor ? String(vendedor).split(/,\s*/).filter(Boolean).map(name => ({ name })) : [] };
    res.push(analisa(c, msgs, ini, agora));
  }
  res.sort((a, b) => (b.esperandoMin ?? -1) - (a.esperandoMin ?? -1) || Date.parse(b.ultimaEm) - Date.parse(a.ultimaEm));
  const agoraH = horaBR(new Date(agora).toISOString());
  const pessoas = {};
  for (const k of ["paulo", "lia", "luiz", "sem"]) {
    const C = res.filter(x => x.atend.includes(k)), chamadas = C.filter(x => x.env > 0), tempos = C.flatMap(x => x.tempos);
    const a = { k, nome: NOMES[k], conversas: C.length, chamou: chamadas.length, responderam: chamadas.filter(x => x.respondeu).length,
      enviadas: C.reduce((t, x) => t + x.env, 0), recebidas: C.reduce((t, x) => t + x.rec, 0), esperando: C.filter(x => x.naoLidas).length,
      tempoMedio: tempos.length ? tempos.reduce((t, x) => t + x, 0) / tempos.length : null,
      precoSemResp: C.filter(x => x.alertas.some(t => /preço/.test(t))).length, insistiu: C.filter(x => x.alertas.some(t => /seguidas/.test(t))).length,
      alertas: C.reduce((t, x) => t + x.alertas.length, 0), lista: C.map(x => x.id) };
    a.melhorar = melhorar(a, agoraH);
    if (k !== "sem" || C.length) pessoas[k] = a;
  }
  const horas = []; for (let h = 8; h <= 22; h++) horas.push({ h, env: 0, rec: 0 });
  for (const x of res) for (const [h, r] of x.horas) { const b = horas.find(y => y.h === h); if (b) b[r ? "rec" : "env"]++; }
  const tot = { conversas: res.length, chamou: res.filter(x => x.env > 0).length, responderam: res.filter(x => x.env > 0 && x.respondeu).length, esperando: res.filter(x => x.naoLidas).length, alertas: res.reduce((t, x) => t + x.alertas.length, 0) };
  res.forEach(x => { delete x.horas; delete x.tempos; });
  return { dia: d, em: new Date(agora).toISOString(), tot, pessoas, horas, conversas: res };
}

module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  if (await require("./_lib").bloqueiaVendApp(req, res)) return; // CRM/conversas: só gerência
  const q = new URL(req.url, "http://x").searchParams, db = store();
  try {
    if (db && !q.get("fresh")) {
      const raw = await db.hget("crm:convhoje", "dados");
      const c = raw ? JSON.parse(raw) : null;
      if (c && c.dia === hoje() && Date.now() - Date.parse(c.em) < 45000) return send(res, 200, c);
    }
    const r = await calcula(db);
    if (db) await db.hset("crm:convhoje", "dados", JSON.stringify(r)).catch(() => {});
    send(res, 200, r);
  } catch (e) {
    send(res, e.code === "server_not_connected" ? 503 : 502, { error: { code: e.code || "server_unavailable", message: e.message || String(e) } });
  }
};

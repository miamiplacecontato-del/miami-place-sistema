// "Conversas de hoje" do CRM (aba CRM → Hoje): lê as conversas do WhatsApp da loja no DataCrazy que tiveram mensagem hoje,
// confere as mensagens de cada uma e devolve, por atendente: quantos clientes chamou, quantos responderam, quem está esperando,
// pontos de atenção (por conversa) e pontos a melhorar (do dia). Também a contagem de mensagens por hora (gráfico).
// GET ?fresh=1 → recalcula agora; sem fresh usa o cálculo de até 45 s atrás (o app pergunta a cada 30 s).
// Lê direto na API do DataCrazy (api/_dc.js), não pelo n8n: no n8n cada leitura gasta uma execução do plano.
// Observação: o DataCrazy não diz QUEM da equipe mandou cada mensagem; a conversa conta para os atendentes dela.
const { send, requireAuth, store } = require("./_lib");
const dc = require("./_dc");

const TZ = "America/Sao_Paulo";
const INST = "6a6cc719c9e62c85f261f39a"; // WhatsApp da loja
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const horaBR = iso => +new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date(iso)) % 24;
const QUEM = n => /luiz/i.test(n) ? "luiz" : /^lia\b|l[ií]via/i.test(n) ? "lia" : /paulo/i.test(n) ? "paulo" : null;
const NOMES = { paulo: "Paulo", lia: "Lívia", luiz: "Luiz", sem: "Sem atendente" };
const PRECO = /quanto|valor|pre[cç]o|parcel|à vista|a vista|\bpix\b|desconto/i;

// respostas do DataCrazy: texto JSON, às vezes embrulhado em [{type:"text", text:"..."}]; aqui listas continuam listas
function ler(p) {
  if (typeof p === "string") { const i = p.search(/[[{]/); if (i < 0) return null; p = JSON.parse(p.slice(i)); }
  if (Array.isArray(p) && p.length === 1 && p[0] && p[0].type === "text" && typeof p[0].text === "string") return ler(p[0].text);
  if (p && p.type === "text" && typeof p.text === "string") return ler(p.text);
  return p;
}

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

// guarda só o que a análise usa (as listas de preço dos fornecedores são enormes)
const enxuga = L => L.map(m => ({ createdAt: m.createdAt, body: String(m.body || "").slice(0, 300), received: m.received, isInternal: m.isInternal, deleted: m.deleted, attachments: (m.attachments || []).map(a => ({ type: a.type })) }));

async function calcula(db) {
  const d = hoje(), ini = Date.parse(d + "T03:00:00.000Z"), agora = Date.now();
  // lista direto no DataCrazy (vem da mais recente para a mais antiga): para quando chega em ontem
  let convs = [];
  for (let skip = 0; skip < 200; skip += 50) {
    const L = (await dc.conversas({ status: "all", take: 50, skip })).data; convs.push(...L);
    if (L.length < 50 || Date.parse(L[L.length - 1].lastMessageDate) < ini) break;
  }
  convs = convs.filter(x => !x.isGroup && (!x.instanceId || x.instanceId === INST) && Date.parse(x.lastMessageDate) >= ini);
  // mensagens: reaproveita as já lidas; só busca de novo a conversa que teve mensagem nova (limite de ~30 leituras/min do DataCrazy)
  const cache = db ? await db.hgetall("crm:msgs").catch(() => ({})) : {};
  const res = [], fila = []; let lidas = 0, falhas = 0, limite = false, i = 0;
  for (const cv of convs) { let c = null; try { c = cache[cv.id] ? JSON.parse(cache[cv.id]) : null; } catch (_) {} if (c && c.u === cv.lastMessageDate) res.push(analisa(cv, c.msgs, ini, agora)); else fila.push({ cv, c }); }
  async function trabalha() {
    while (i < fila.length) {
      const { cv, c } = fila[i++];
      if (limite || lidas >= 20) { if (c) res.push(analisa(cv, c.msgs, ini, agora)); else falhas++; continue; }
      try {
        lidas++;
        const msgs = enxuga(await dc.mensagens(cv.id, 40));
        res.push(analisa(cv, msgs, ini, agora));
        if (db) await db.hset("crm:msgs", cv.id, JSON.stringify({ u: cv.lastMessageDate, msgs, em: agora })).catch(() => {});
      } catch (e) { if (e.status === 429) limite = true; if (c) res.push(analisa(cv, c.msgs, ini, agora)); else falhas++; }
    }
  }
  await Promise.all([trabalha(), trabalha(), trabalha()]);
  // limpa do cache as conversas de mais de 2 dias
  if (db) for (const [id, raw] of Object.entries(cache)) { try { if (agora - JSON.parse(raw).em > 2 * 864e5) db.hdel("crm:msgs", id).catch(() => {}); } catch (_) {} }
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
  return { dia: d, em: new Date(agora).toISOString(), tot, pessoas, horas, conversas: res, falhas, lidas, limite };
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

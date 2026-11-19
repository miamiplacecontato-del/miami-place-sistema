// API direta do DataCrazy (chave DATACRAZY_API_TOKEN), sem passar pelo n8n: cada leitura pelo n8n gasta uma execução do plano.
// Limite do DataCrazy: ~30 leituras por minuto por rota (responde 429 quando passa).
const API = () => (process.env.DATACRAZY_API_URL || "https://api.g1.datacrazy.io/api/v1").replace(/\/$/, "");
const tok = () => (process.env.DATACRAZY_API_TOKEN || "").trim();

class DcErro extends Error { constructor(status, msg, espera) { super(msg); this.status = status; this.espera = espera || 0; } }

async function dcGet(path, corpo) {
  if (!tok()) throw new DcErro(503, "Chave da API do DataCrazy não configurada no servidor");
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(API() + path, corpo ? { method: "POST", headers: { Authorization: "Bearer " + tok(), "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: ctrl.signal } : { headers: { Authorization: "Bearer " + tok() }, signal: ctrl.signal });
    if (r.status === 429) throw new DcErro(429, "DataCrazy pediu para esperar (limite de leituras por minuto)", +(r.headers.get("retry-after") || 30));
    if (!r.ok) throw new DcErro(r.status, `DataCrazy respondeu ${r.status}: ${(await r.text()).slice(0, 160)}`);
    return await r.json();
  } catch (e) {
    if (e instanceof DcErro) throw e;
    throw new DcErro(502, e.name === "AbortError" ? "DataCrazy demorou demais para responder" : "Não consegui falar com o DataCrazy: " + e.message);
  } finally { clearTimeout(t); }
}

const anexoTxt = m => { const a = (m && m.attachments) || []; return a.some(x => x.type === "AUDIO") ? "🎤 Áudio" : a.some(x => x.type === "IMAGE") ? "📷 Foto" : a.some(x => x.type === "VIDEO") ? "🎥 Vídeo" : a.length ? "📎 Anexo" : ""; };

// conversa no mesmo formato que o app já usava (o da ferramenta do n8n)
function conv(x) {
  const lm = x.lastMessage || {};
  return {
    id: x.id, name: x.name, contactName: (x.contact && x.contact.name) || x.name || "", contactId: (x.contact && (x.contact.contactId || x.contact.phoneNumber)) || "",
    lastMessageDate: x.lastMessageDate, lastMessageBody: lm.body === "unknown_message_type" ? "💬 figurinha ou reação" : lm.body || anexoTxt(lm), lastFromClient: !!lm.received,
    attendants: (x.attendants || []).map(a => ({ name: a.name || "", userId: a.userId || "" })),
    foto: x.imageURL || (x.contact && x.contact.imageURL) || "",
    // o contato guarda o id do lead em externalId (vazio = contato novo, ainda sem cadastro no CRM)
    instanceId: (x.instance && x.instance.id) || "", isGroup: !!x.isGroup, waiting: (x.statuses || []).includes("waiting"), leadId: (x.contact && x.contact.externalId) || null
  };
}
function msg(m) {
  return { id: m.id, createdAt: m.createdAt, body: m.body || "", received: !!m.received, status: m.status, isInternal: !!m.isInternal, deleted: !!m.deleted,
    attachments: (m.attachments || []).map(a => ({ type: a.type, mimeType: a.mimeType, url: a.url, fileName: a.fileName })) };
}

// conversas da mais recente para a mais antiga; status: waiting | opened | finished | all
async function conversas({ status, take = 50, skip = 0, search = "" } = {}) {
  const q = new URLSearchParams({ take: String(take), skip: String(skip) });
  if (search) q.set("search", String(search).slice(0, 60));
  if (status && status !== "all") q.set("filter[status]", status);
  const j = await dcGet("/conversations?" + q);
  return { count: j.count || 0, data: (j.data || []).map(conv) };
}
// mensagens da mais nova para a mais antiga
async function mensagens(id, take = 40) {
  const j = await dcGet(`/conversations/${encodeURIComponent(id)}/messages?take=${take}`);
  return ((j && (j.messages || j.data)) || (Array.isArray(j) ? j : [])).map(msg);
}

module.exports = { dcGet, conversas, mensagens, DcErro };

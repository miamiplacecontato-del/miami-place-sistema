"use strict";
// ANÁLISE DO ATENDIMENTO — lê cada conversa do WhatsApp (DataCrazy), transcreve os áudios (AI Gateway da Vercel),
// pede ao Claude o sentido real da conversa (resultado, erros e acertos do vendedor, só-orçamento, objeções) e guarda no banco.
// Rotas em api/ads.js: GET op=analise | op=analise_conversa&id= · POST op=analise_aquece | op=analise_refaz {id}
const dc = require("./_dc");
const MODELO = "claude-opus-5-5", MODELO_GW = "anthropic/claude-opus-5.5", TRANSCRICAO = "openai/gpt-transcribe";
const VEND = { "PAULO": "Paulo", "LIA": "Lívia", "LUIZ GDS": "Luiz" };
const ERROS = {
  demorou_responder: "Demorou para responder", sem_follow_up: "Não voltou a chamar o cliente", so_mandou_preco: "Só mandou o preço e parou",
  nao_perguntou_necessidade: "Não perguntou o que o cliente precisa", nao_ofereceu_parcelamento: "Não ofereceu parcelamento", nao_ofereceu_troca: "Não ofereceu a troca do aparelho usado",
  nao_convidou_loja: "Não convidou para ir à loja", nao_quebrou_objecao: "Não contornou a objeção", nao_respondeu_duvida: "Deixou pergunta do cliente sem resposta",
  resposta_fria: "Resposta fria ou curta demais", nao_pediu_fechamento: "Não pediu o fechamento", informacao_errada: "Passou informação errada ou confusa", outro: "Outro"
};
const OBJECOES = {
  preco: "Achou caro / preço", parcelamento: "Parcelamento / juros / entrada", troca_valor: "Valor da troca do usado", confianca: "Confiança (seminovo, garantia, procedência)",
  disponibilidade: "Não tinha o modelo / cor / memória", prazo: "Prazo / urgência / entrega", pensar: "Vai pensar / falar com alguém", pesquisando: "Só pesquisando preço",
  ir_loja: "Distância / ir até a loja", concorrencia: "Achou mais barato em outro lugar", outra: "Outra objeção", nenhuma: "Sem objeção"
};
const RESULTADOS = {
  comprou: "Comprou", vai_comprar: "Vai comprar / combinou visita", em_negociacao: "Em negociação", orcamento_sem_retorno: "Só orçamento, sem retorno",
  perdido_preco: "Perdido por preço", perdido_outro: "Perdido por outro motivo", cliente_sumiu: "Cliente parou de responder", loja_nao_respondeu: "Loja não respondeu",
  nao_era_venda: "Não era venda (suporte, outro assunto)"
};
const SCHEMA = { type: "object", additionalProperties: false, required: ["resumo", "vendedor_na_conversa", "resultado", "objecao_principal", "objecao_trecho", "so_orcamento", "produto", "valor_citado", "temperatura", "objecoes", "nota_atendimento", "erros", "acertos", "proximo_passo"],
  properties: {
    resumo: { type: "string", description: "2 a 3 frases: o que o cliente queria, o que a loja fez e como terminou" },
    vendedor_na_conversa: { type: "string", enum: ["Lívia", "Luiz", "Paulo", "César", "Camila", "nao_identificado"], description: "Quem da loja atendeu, se a pessoa se apresentou ou assinou na conversa (ex.: 'aqui é a Lívia', 'Luiz:'). Mensagem automática 'equipe Miami Place' não conta. Se não der para saber: nao_identificado" },
    resultado: { type: "string", enum: Object.keys(RESULTADOS) },
    objecao_principal: { type: "string", enum: Object.keys(OBJECOES), description: "A objeção que mais pesou para o cliente não fechar (ou 'nenhuma')" },
    objecao_trecho: { type: "string", description: "Trecho curto do cliente que mostra a objeção (vazio se nenhuma)" },
    so_orcamento: { type: "boolean", description: "true se a loja passou preço/orçamento e a conversa acabou ali, sem a loja conduzir ao fechamento nem voltar a chamar" },
    produto: { type: "string", description: "Produto de interesse (ex.: iPhone 16 Pro 256GB), vazio se não houver" },
    valor_citado: { type: "string", description: "Valor que a loja passou, vazio se não passou" },
    temperatura: { type: "string", enum: ["quente", "morno", "frio"] },
    objecoes: { type: "array", items: { type: "string" }, description: "Objeções do cliente (preço, parcelamento, confiança, prazo…)" },
    nota_atendimento: { type: "integer", description: "0 a 10: quão bem a loja conduziu a venda" },
    erros: { type: "array", items: { type: "object", additionalProperties: false, required: ["tipo", "detalhe"], properties: { tipo: { type: "string", enum: Object.keys(ERROS) }, detalhe: { type: "string", description: "o que aconteceu, citando a conversa" } } } },
    acertos: { type: "array", items: { type: "string" } },
    proximo_passo: { type: "string", description: "o que o vendedor deve fazer agora com esse cliente (mensagem curta pronta, se fizer sentido)" }
  } };
const SISTEMA = `Você avalia atendimentos de WhatsApp da Miami Place, loja de iPhone (lacrados e seminovos) no Shopping Serramar em Caraguatatuba-SP. Vende à vista, no PIX, parcelado no cartão e aceita aparelho usado na troca.
Leia a conversa inteira (os áudios já vêm transcritos, marcados com 🎤) e diga o que realmente aconteceu.
Regras:
- A loja funciona das 10h às 22h, todos os dias. Mensagem que chegou com a loja fechada e foi respondida logo depois que a loja abriu NÃO é demora; só aponte "demorou_responder" se a demora foi dentro do horário da loja.
- Avalie a LOJA (o vendedor), não o cliente. Mensagens automáticas de boas-vindas não contam como resposta do vendedor.
- "so_orcamento" = a loja só passou preço/orçamento e não conduziu (não perguntou a necessidade, não ofereceu parcelamento/troca, não convidou para a loja, não pediu o fechamento e não voltou a chamar).
- Só aponte erro que aparece na conversa, com o trecho ou o fato. Não invente.
- Se o cliente comprou (informado no fim), o resultado é "comprou".
- nota_atendimento: 9-10 conduziu muito bem; 6-8 bom com falhas; 3-5 fraco; 0-2 abandonou o cliente.
- Escreva em português do Brasil, direto e curto.`;

let esq = false;
async function pg() {
  const k = await require("./_mensagens").conecta();
  if (!esq) {
    await k.query(`create table if not exists public.conv_audio (url text primary key, texto text, segundos real, erro text, em timestamptz default now());
      create table if not exists public.conv_analise (conv_id text primary key, tel text, nome text, atendente text, funil text, inicio timestamptz, ultima_msg timestamptz, analisado_em timestamptz, n_msgs int, n_audios int, t_resp int, dados jsonb, erro text);
      create index if not exists conv_analise_ult on public.conv_analise (ultima_msg desc);
      create table if not exists public.conv_hist (id text primary key, tel text not null, criado_em timestamptz not null, cliente boolean, interna boolean, texto text, anexos jsonb, salvo_em timestamptz default now());`);
    for (const t of ["conv_audio", "conv_analise", "conv_hist"]) await k.query(`revoke all on public.${t} from anon, authenticated`).catch(() => {});
    esq = true;
  }
  return k;
}
const ehAudio = a => /audio|ptt|voice/i.test(String((a && (a.type || "")) + " " + (a && (a.mimeType || "")))) || /\.(ogg|oga|opus|mp3|m4a|wav|aac)(\?|$)/i.test(String((a && (a.fileName || a.url)) || ""));
const quando = t => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// minutos entre dois momentos contando só o horário da loja (10h às 22h, Brasília, todos os dias)
const minutosLoja = (a, b) => { a = +a; b = +b; if (!(b > a)) return 0; let m = 0; const passo = 60000; for (let t = a, fim = Math.min(b, a + 45 * 864e5); t < fim; t += passo) { const h = +new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(t); if (h >= 10 && h < 22) m++; } return m; };
// ---------- transcrição (AI Gateway da Vercel; guarda o texto de cada áudio para não pagar duas vezes) ----------
async function transcreve(k, url, tok) {
  const c = (await k.query("select texto, erro from public.conv_audio where url=$1", [url])).rows[0]; if (c && (c.texto || /grande|vazio/.test(c.erro || ""))) return c.texto || "";
  if (!tok && !process.env.GEMINI_API_KEY) throw new Error("Transcrição sem acesso à IA (falta GEMINI_API_KEY ou o AI Gateway)");
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error("áudio não baixou (" + r.status + ")");
  const buf = Buffer.from(await r.arrayBuffer()), mt = String(r.headers.get("content-type") || "audio/ogg").split(";")[0];
  if (!buf.length || buf.length > 18 * 1024 * 1024) { await k.query("insert into public.conv_audio (url, erro) values ($1,$2) on conflict (url) do update set erro=excluded.erro", [url, buf.length ? "grande demais" : "vazio"]); return ""; }
  // com a chave do Gemini: transcreve pelo Google (plano grátis)
  if (process.env.GEMINI_API_KEY) {
    const j = await gemini(GEM_AUDIO, { contents: [{ role: "user", parts: [{ inline_data: { mime_type: mt, data: buf.toString("base64") } }, { text: "Transcreva este áudio de WhatsApp em português do Brasil, exatamente como foi falado (sem resumir, sem comentar). Se não houver fala, responda [sem fala]." }] }] });
    const texto = gemTexto(j).trim();
    await k.query("insert into public.conv_audio (url, texto) values ($1,$2) on conflict (url) do update set texto=excluded.texto, erro=null", [url, texto]);
    return texto;
  }
  const g = await fetch("https://ai-gateway.vercel.sh/v4/ai/transcription-model", { method: "POST", signal: AbortSignal.timeout(90000),
    headers: { Authorization: "Bearer " + tok, "ai-gateway-protocol-version": "0.0.1", "ai-transcription-model-specification-version": "4", "ai-model-id": TRANSCRICAO, "Content-Type": "application/json" },
    body: JSON.stringify({ audio: buf.toString("base64"), mediaType: mt }) });
  const tx = await g.text(); let j = {}; try { j = JSON.parse(tx); } catch (_) {}
  if (!g.ok) throw new Error("transcrição falhou (" + g.status + "): " + String((j.error && (j.error.message || j.error)) || tx).slice(0, 160));
  const texto = String(j.text || "").trim();
  await k.query("insert into public.conv_audio (url, texto, segundos) values ($1,$2,$3) on conflict (url) do update set texto=excluded.texto, segundos=excluded.segundos, erro=null", [url, texto, +j.durationInSeconds || null]);
  return texto;
}
const tokGateway = () => process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || "";

// ---------- Google Gemini (chave grátis do AI Studio): tenta o próximo modelo quando um está sobrecarregado ----------
const GEM_AUDIO = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-3.8-flash"];
const GEM_ANALISE = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-3.8-flash"];
const gemTexto = j => (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || "").join("");
async function gemini(modelos, corpo) {
  let ult = "";
  // passa por todos os modelos; se todos estiverem sobrecarregados, espera 20 s e tenta mais uma volta
  for (let volta = 0; volta < 2; volta++) { if (volta) await new Promise(z => setTimeout(z, 20000));
  for (const m of modelos) for (let t = 0; t < 2; t++) {
    let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", signal: AbortSignal.timeout(40000), headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(corpo) }); }
    catch (e) { ult = m + ": demorou demais / sem conexão"; break; } // travou: tenta o próximo modelo
    const j = await r.json().catch(() => ({}));
    if (r.ok && (j.candidates || []).length) { j._modelo = m; return j; }
    ult = m + ": " + ((j.error && j.error.message) || ("HTTP " + r.status)) + ((j.promptFeedback && j.promptFeedback.blockReason) ? " (bloqueado: " + j.promptFeedback.blockReason + ")" : "");
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error("Gemini recusou: " + ult.slice(0, 200));
    if (r.status === 404 || r.status === 503 || r.status >= 500) break; // não existe ou está sobrecarregado: vai para o próximo modelo
    await new Promise(z => setTimeout(z, r.status === 429 ? 4000 : 1500));
  } }
  throw new Error("Gemini ocupado: " + ult.slice(0, 200));
}
// o Gemini não aceita "additionalProperties" no esquema: tira antes de mandar
const semAdd = o => Array.isArray(o) ? o.map(semAdd) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== "additionalProperties").map(([k, v]) => [k, semAdd(v)])) : o;

// ---------- quem atendeu: atendente da conversa ou o funil com o nome do vendedor ----------
async function funis(db) {
  const raw = db ? await db.hget("dc:pipes", "v").catch(() => null) : null; let L = raw ? (JSON.parse(raw).lista || []) : null;
  if (!L) L = ((await dc.dcGet("/pipelines?take=100")).data || []).map(p => ({ id: p.id, name: p.name }));
  return Object.fromEntries(L.map(p => [p.id, p.name]));
}
const nomeVend = n => { const t = String(n || ""); return /luiz/i.test(t) ? "Luiz" : /^l[ií]a\b|l[ií]via/i.test(t) ? "Lívia" : /paulo/i.test(t) ? "Paulo" : /c[eé]sar/i.test(t) ? "César" : /camila/i.test(t) ? "Camila" : t; };
function vendedor(cv, F, pipeIds) {
  const at = ((cv.attendants || []).map(a => a.name).filter(Boolean))[0]; if (at) return { atendente: nomeVend(at), funil: "" };
  const ps = ((pipeIds && pipeIds.length ? pipeIds : (cv.contact && cv.contact.externalInfo && cv.contact.externalInfo.pipelineIds)) || []).map(id => F[id]).filter(Boolean);
  const v = ps.map(n => VEND[String(n).toUpperCase()]).find(Boolean);
  return { atendente: v || "Sem vendedor definido", funil: ps.join(", ") };
}

// ---------- lista das conversas com movimento no período (DataCrazy), guardada 10 min ----------
async function listaConvs(db, dias) {
  const ck = "lista:" + dias, raw = db ? await db.hget("analise:cache", ck).catch(() => null) : null, c = raw ? JSON.parse(raw) : null;
  if (c && Date.now() - c.em < 10 * 60000) return c.L;
  const corte = Date.now() - dias * 864e5, L = [];
  let parcial = false;
  for (let skip = 0; skip < 3000; skip += 100) {
    let j; try { j = await dc.dcGet(`/conversations?take=100&skip=${skip}`); } catch (e) { if (e.status === 429) { parcial = true; if (!L.length && c) return c.L; if (!L.length) throw e; break; } throw e; }
    const P = j.data || [];
    for (const x of P) { if (x.isGroup) continue; const t = Date.parse(x.lastMessageDate || 0); if (t < corte) continue;
      L.push({ id: x.id, nome: x.name || (x.contact && x.contact.name) || "", tel: String((x.contact && (x.contact.contactId || x.contact.phoneNumber)) || "").replace(/\D/g, ""), ult: x.lastMessageDate, attendants: (x.attendants || []).map(a => ({ name: a.name })), contact: { externalInfo: { pipelineIds: ((x.contact && x.contact.externalInfo) || {}).pipelineIds || [] } } }); }
    if (P.length < 100 || Date.parse((P[P.length - 1] || {}).lastMessageDate || 0) < corte) break;
  }
  if (db && !parcial) await db.hset("analise:cache", ck, JSON.stringify({ em: Date.now(), L })).catch(() => {});
  return L;
}

// ---------- analisa UMA conversa ----------
const Q_AUTO = /bem-?vind|como (vc|voc[eê]) se chama|um consultor entrar|qual (o )?seu nome|obrigad[oa] pelo contato|em breve (um|nossa)/i;
async function analisaUma(db, cv, F, o = {}) {
  const k = await pg();
  try {
    const jr = await dc.dcGet("/conversations/" + encodeURIComponent(cv.id) + "/messages?take=250"), RAW = (jr && (jr.messages || jr.data)) || (Array.isArray(jr) ? jr : []);
    const pipeIds = ((RAW.find(m => m.contact && m.contact.externalInfo && (m.contact.externalInfo.pipelineIds || []).length) || {}).contact || { externalInfo: {} }).externalInfo.pipelineIds || [];
    const M = RAW.filter(m => !m.deleted).map(m => ({ id: m.id, createdAt: m.createdAt, body: m.body || "", received: !!m.received, isInternal: !!m.isInternal, attachments: (m.attachments || []).map(a => ({ type: a.type, mimeType: a.mimeType, url: a.url, fileName: a.fileName })) })).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    // guarda o histórico (abrir a conversa fica instantâneo)
    if (M.length) { const v = [], p = []; M.slice(-300).forEach((m, i) => { p.push(`($${i * 7 + 1},$${i * 7 + 2},$${i * 7 + 3},$${i * 7 + 4},$${i * 7 + 5},$${i * 7 + 6},$${i * 7 + 7})`); v.push(String(m.id), cv.tel || "", m.createdAt, !!m.received, !!m.isInternal, String(m.body || "").slice(0, 20000), JSON.stringify(m.attachments || [])); });
      await k.query(`insert into public.conv_hist (id, tel, criado_em, cliente, interna, texto, anexos) values ${p.join(",")} on conflict (id) do update set texto=excluded.texto, anexos=excluded.anexos`, v).catch(() => {}); }
    const cli = M.filter(m => m.received && !m.isInternal), vd = vendedor(cv, F, pipeIds);
    // só a parte recente (a última conversa: depois de 30 dias parado começa outra)
    let ini = 0; for (let i = 1; i < M.length; i++) if (Date.parse(M[i].createdAt) - Date.parse(M[i - 1].createdAt) > 30 * 864e5) ini = i;
    const R = M.slice(ini).slice(-160), tok = tokGateway();
    let nAud = 0, falhaAud = "";
    const linhas = [];
    // modo Gemini: os áudios vão JUNTO com a conversa num pedido só (1 pedido por conversa, cabe na cota grátis);
    // áudio que já tem transcrição guardada entra como texto
    const modoGem = !process.env.ANTHROPIC_API_KEY && !!process.env.GEMINI_API_KEY, audios = [], urlsAud = [];
    for (const m of R) for (const a of m.attachments || []) if (ehAudio(a) && a.url) urlsAud.push(a.url);
    const jaTx = urlsAud.length ? Object.fromEntries((await k.query("select url, texto from public.conv_audio where url = any($1) and texto is not null", [urlsAud])).rows.map(r => [r.url, r.texto])) : {};
    let bytesAud = 0;
    for (const m of R) {
      if (m.isInternal) { linhas.push(`[${quando(m.createdAt)}] (anotação interna) ${m.body || ""}`); continue; }
      let t = String(m.body || "").trim();
      for (const a of m.attachments || []) {
        if (ehAudio(a) && a.url && modoGem) { nAud++; if (jaTx[a.url] != null) { t += (t ? " " : "") + `🎤 "${jaTx[a.url]}"`; continue; }
          let b64 = null, mt = "audio/ogg"; if (audios.length < 60 && bytesAud < 14 * 1024 * 1024) { try { const r = await fetch(a.url, { signal: AbortSignal.timeout(15000) }); if (r.ok) { const buf = Buffer.from(await r.arrayBuffer()); if (buf.length && bytesAud + buf.length < 14 * 1024 * 1024) { b64 = buf.toString("base64"); bytesAud += buf.length; mt = String(r.headers.get("content-type") || a.mimeType || "audio/ogg").split(";")[0]; } } } catch (_) {} }
          if (b64) { audios.push({ n: audios.length + 1, url: a.url, b64, mt }); t += (t ? " " : "") + `🎤 [ÁUDIO #${audios.length}]`; } else t += (t ? " " : "") + "🎤 [áudio sem transcrição]"; continue; }
        if (ehAudio(a) && a.url) { nAud++; let tx = ""; if (nAud <= 40) { try { tx = await transcreve(k, a.url, tok); } catch (e) { falhaAud = e.message; } } t += (t ? " " : "") + (tx ? `🎤 "${tx}"` : "🎤 [áudio sem transcrição]"); }
        else t += (t ? " " : "") + (/IMAGE|image/.test(a.type || a.mimeType || "") ? "[foto]" : /VIDEO|video/.test(a.type || a.mimeType || "") ? "[vídeo]" : "[arquivo " + (a.fileName || "") + "]");
      }
      if (!t) continue;
      linhas.push(`[${quando(m.createdAt)}] ${m.received ? "CLIENTE" : "LOJA"}: ${t}`);
    }
    const t0c = R.find(m => m.received), t0 = t0c ? Date.parse(t0c.createdAt) : null, hum = t0 ? R.find(m => !m.received && Date.parse(m.createdAt) - t0 > 20000 && !Q_AUTO.test(m.body || "")) : null;
    const tResp = hum ? minutosLoja(t0, Date.parse(hum.createdAt)) : null;
    const base = { conv_id: cv.id, tel: cv.tel, nome: cv.nome, atendente: vd.atendente, funil: vd.funil, inicio: R[0] ? R[0].createdAt : null, ultima_msg: M.length ? M[M.length - 1].createdAt : cv.ult, n_msgs: R.length, n_audios: nAud, t_resp: tResp };
    let dados = null, erro = null;
    if (!cli.length || linhas.length < 2) dados = { resumo: "Sem conversa do cliente para avaliar.", resultado: "nao_era_venda", objecao_principal: "nenhuma", objecao_trecho: "", so_orcamento: false, produto: "", valor_citado: "", temperatura: "frio", objecoes: [], nota_atendimento: null, erros: [], acertos: [], proximo_passo: "", vazio: true };
    else {
      const compras = o.compras || [];
      const txt = `Cliente: ${cv.nome || "?"} · vendedor responsável: ${vd.atendente}${vd.funil ? " (funil " + vd.funil + ")" : ""}\nTempo até a 1ª resposta de uma pessoa da loja (contando só o horário da loja, 10h às 22h): ${tResp == null ? "a loja não respondeu" : tResp + " min"}\n${compras.length ? "COMPROU NA LOJA: " + compras.map(v => v.produtos + " R$ " + v.total).join("; ") : "Não há compra registrada desse cliente no período."}\n\nCONVERSA:\n${linhas.join("\n").slice(-60000)}`;
      // ordem: chave do Claude no servidor → Gemini (chave grátis) → AI Gateway da Vercel
      const Anthropic = require("@anthropic-ai/sdk"), direto = !!process.env.ANTHROPIC_API_KEY, gtok = tokGateway();
      if (!direto && process.env.GEMINI_API_KEY) {
        try {
          const sch = semAdd(SCHEMA); if (audios.length) { sch.properties = { ...sch.properties, transcricoes: { type: "array", description: "Transcrição de cada ÁUDIO #n, exatamente como foi falado", items: { type: "object", required: ["n", "texto"], properties: { n: { type: "integer" }, texto: { type: "string" } } } } }; sch.required = [...sch.required, "transcricoes"]; }
          const partes = [{ text: txt + (audios.length ? "\n\nOs áudios marcados como [ÁUDIO #n] vêm a seguir, na ordem. Ouça todos, use o que foi falado na análise e devolva a transcrição de cada um em 'transcricoes'." : "") }];
          for (const x of audios) { partes.push({ text: `ÁUDIO #${x.n}:` }); partes.push({ inline_data: { mime_type: x.mt, data: x.b64 } }); }
          const j = await gemini(GEM_ANALISE, { systemInstruction: { parts: [{ text: SISTEMA }] }, contents: [{ role: "user", parts: partes }], generationConfig: { responseMimeType: "application/json", responseSchema: sch, temperature: 0.2 } });
          dados = JSON.parse(gemTexto(j) || "{}"); dados.modelo = j._modelo; if (compras.length) dados.resultado = "comprou";
          // guarda a transcrição de cada áudio (para mostrar embaixo do tocador e não ouvir de novo)
          for (const t of dados.transcricoes || []) { const x = audios.find(y => y.n === +t.n); if (x && t.texto) await k.query("insert into public.conv_audio (url, texto) values ($1,$2) on conflict (url) do update set texto=excluded.texto, erro=null", [x.url, String(t.texto).slice(0, 5000)]).catch(() => {}); }
          delete dados.transcricoes;
          if (!dados.resultado) { erro = "a IA não devolveu a análise"; dados = null; }
        } catch (e) { erro = String(e.message || e).slice(0, 200); }
      }
      else if (!direto && !gtok) { erro = "sem acesso à IA (falta ANTHROPIC_API_KEY, GEMINI_API_KEY ou o AI Gateway)"; }
      const usaClaude = direto || !process.env.GEMINI_API_KEY;
      const client = !usaClaude ? null : direto ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120000, maxRetries: 1 }) : new Anthropic({ authToken: gtok, apiKey: null, baseURL: "https://ai-gateway.vercel.sh", timeout: 120000, maxRetries: 1 });
      if (usaClaude && !erro) try {
        const pedido = { model: direto ? MODELO : MODELO_GW, max_tokens: 4000, output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } }, system: SISTEMA, messages: [{ role: "user", content: txt }] };
        const r = direto ? await client.beta.messages.create({ ...pedido, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }) : await client.messages.create(pedido);
        if (r.stop_reason === "refusal") erro = "a IA recusou analisar";
        else { const b = (r.content || []).find(x => x.type === "text"); dados = JSON.parse(b ? b.text : "{}"); if (compras.length) dados.resultado = "comprou"; }
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) erro = "chave da IA recusada"; else if (e instanceof Anthropic.RateLimitError) erro = "IA ocupada (limite)"; else if (/credit card|credit balance|cr[eé]dito/i.test(e.message)) erro = "IA sem crédito (cadastre o cartão no AI Gateway da Vercel)"; else erro = String(e.message || e).slice(0, 200);
      }
    }
    if (dados && falhaAud) dados.aviso_audio = falhaAud;
    if (dados && base.atendente === "Sem vendedor definido" && dados.vendedor_na_conversa && dados.vendedor_na_conversa !== "nao_identificado") { base.atendente = dados.vendedor_na_conversa; dados.vendedor_pela_conversa = true; }
    await k.query(`insert into public.conv_analise (conv_id, tel, nome, atendente, funil, inicio, ultima_msg, analisado_em, n_msgs, n_audios, t_resp, dados, erro) values ($1,$2,$3,$4,$5,$6,$7,now(),$8,$9,$10,$11,$12)
      on conflict (conv_id) do update set tel=excluded.tel, nome=excluded.nome, atendente=excluded.atendente, funil=excluded.funil, inicio=excluded.inicio, ultima_msg=excluded.ultima_msg, analisado_em=now(), n_msgs=excluded.n_msgs, n_audios=excluded.n_audios, t_resp=excluded.t_resp, dados=coalesce(excluded.dados, public.conv_analise.dados), erro=excluded.erro`,
      [base.conv_id, base.tel, base.nome, base.atendente, base.funil, base.inicio, base.ultima_msg, base.n_msgs, base.n_audios, base.t_resp, dados ? JSON.stringify(dados) : null, erro]);
    return { ...base, dados, erro };
  } finally { await k.end().catch(() => {}); }
}

// vendas do Miami Phone desses telefones (para saber quem comprou de verdade)
async function vendasDe(tels, de, ate) {
  if (!process.env.SUPABASE_DB_URL || !tels.length) return {};
  try { const V = (await require("./_miami").miami({ v: "anuncioVendas", de, ate, tels })).itens || [], out = {}; for (const v of V) (out[v.fim] = out[v.fim] || []).push(v); return out; } catch (_) { return {}; }
}
const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

// ---------- aquece: analisa as conversas novas/alteradas aos poucos ----------
async function aquece(db, o = {}) {
  const ate = Date.now() + (o.maxMs || 50000), dias = o.dias || 90, L = await listaConvs(db, dias), F = await funis(db);
  const k = await pg(); let R; try { R = Object.fromEntries((await k.query("select conv_id, ultima_msg, analisado_em, erro from public.conv_analise where conv_id = any($1)", [L.map(c => c.id)])).rows.map(r => [r.conv_id, r])); } finally { await k.end().catch(() => {}); }
  const precisa = L.filter(c => { const r = R[c.id]; if (!r) return true; if (r.erro && Date.now() - Date.parse(r.analisado_em) > 5 * 60000) return true;
    return Date.parse(c.ult) > Date.parse(r.ultima_msg || 0) + 60000 && Date.now() - Date.parse(r.analisado_em) > 30 * 60000; });
  const V = await vendasDe(precisa.slice(0, 20).map(c => c.tel).filter(Boolean), new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10), hojeBR());
  let feitas = 0, erros = 0;
  for (const c of precisa) { if (Date.now() > ate || feitas >= (o.max ?? 4)) break;
    try { const r = await analisaUma(db, c, F, { compras: V[String(c.tel).slice(-8)] || [] }); feitas++; if (r.erro) erros++; } catch (e) { erros++; if (e.status === 429) break; } }
  return { conversas: L.length, faltavam: precisa.length, feitas, erros, faltam: Math.max(0, precisa.length - feitas) };
}

// ---------- relatório ----------
async function relatorio(db, o = {}) {
  // período em dias de calendário (Brasília): "hoje" = hoje inteiro, "ontem" = ontem inteiro, ou de/até escolhidos
  const hj = hojeBR(), menos = (d, n) => new Date(Date.parse(d + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10), ehDia = s => /^\d{4}-\d\d-\d\d$/.test(String(s || ""));
  let de, ate; if (ehDia(o.de)) { de = o.de; ate = ehDia(o.ate) ? o.ate : o.de; if (ate < de) [de, ate] = [ate, de]; } else if (o.dias === "ontem") { de = ate = menos(hj, 1); } else { const n = Math.min(120, Math.max(1, +o.dias || 30)); de = menos(hj, n - 1); ate = hj; }
  if (ate > hj) ate = hj;
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) + 1, ini = new Date(de + "T00:00:00-03:00").toISOString(), fim = new Date(ate + "T23:59:59.999-03:00").toISOString(), corte = ini, k = await pg();
  let rows; try { rows = (await k.query("select conv_id, tel, nome, atendente, funil, inicio, ultima_msg, analisado_em, n_msgs, n_audios, t_resp, dados, erro from public.conv_analise where ultima_msg >= $1 and coalesce(inicio, ultima_msg) <= $2 order by ultima_msg desc limit 3000", [ini, fim])).rows; } finally { await k.end().catch(() => {}); }
  const V = await vendasDe(rows.map(r => r.tel).filter(Boolean), de, ate);
  const conv = rows.map(r => { const d = r.dados || {}, comp = V[String(r.tel || "").slice(-8)] || [];
    return { id: r.conv_id, tel: r.tel, nome: r.nome, atendente: r.atendente || "Sem vendedor definido", ultima: r.ultima_msg, nMsgs: r.n_msgs, nAudios: r.n_audios, tResp: r.t_resp, erro: r.erro,
      resultado: comp.length ? "comprou" : d.resultado || null, soOrcamento: !comp.length && !!d.so_orcamento, nota: d.nota_atendimento ?? null, temperatura: d.temperatura || "", produto: d.produto || "", valor: d.valor_citado || "",
      resumo: d.resumo || "", objecao: d.objecao_principal || "", objecaoTrecho: d.objecao_trecho || "", erros: (d.erros || []).map(e => e.tipo).filter(e => !(e === "demorou_responder" && r.t_resp != null && r.t_resp <= 15)), vazio: !!d.vazio, comprou: comp.length > 0, fat: comp.reduce((s, v) => s + (v.total || 0), 0) }; });
  const validas = conv.filter(c => !c.vazio && c.resultado && c.resultado !== "nao_era_venda");
  const med = L => { const x = L.filter(v => v != null).sort((a, b) => a - b); return x.length ? x[Math.floor(x.length / 2)] : null; }, media = L => { const x = L.filter(v => v != null); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null; };
  const conta = L => { const m = {}; L.forEach(c => c.erros.forEach(e => m[e] = (m[e] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([tipo, n]) => ({ tipo, nome: ERROS[tipo] || tipo, n })); };
  const A = {}; for (const c of validas) (A[c.atendente] = A[c.atendente] || []).push(c);
  const atendentes = Object.entries(A).map(([nome, L]) => { const nota = media(L.map(c => c.nota)), conv_ = L.filter(c => c.comprou).length / L.length, so = L.filter(c => c.soOrcamento).length / L.length, tr = med(L.map(c => c.tResp));
    const pontos = Math.round(Math.max(0, Math.min(100, (nota || 0) * 6 + conv_ * 100 * 0.25 + (1 - so) * 10 - (tr == null ? 10 : tr > 60 ? 10 : tr > 15 ? 5 : 0) + 5)));
    return { nome, atendimentos: L.length, nota, conversao: conv_, vendas: L.filter(c => c.comprou).length, fat: L.reduce((s, c) => s + c.fat, 0), soOrcamento: so, tResp: tr, pontos, erros: conta(L).slice(0, 5),
      resultados: L.reduce((m, c) => (m[c.resultado] = (m[c.resultado] || 0) + 1, m), {}) }; }).sort((a, b) => b.pontos - a.pontos);
  const comObj = validas.filter(c => c.objecao), ob = {};
  for (const c of comObj) { const g = ob[c.objecao] = ob[c.objecao] || { tipo: c.objecao, nome: OBJECOES[c.objecao] || c.objecao, n: 0, compraram: 0, exemplos: [] }; g.n++; if (c.comprou) g.compraram++; if (c.objecaoTrecho && g.exemplos.length < 8) g.exemplos.push({ id: c.id, nome: c.nome, atendente: c.atendente, trecho: c.objecaoTrecho }); }
  const objecoes = Object.values(ob).map(g => ({ ...g, pct: comObj.length ? g.n / comObj.length : 0 })).sort((a, b) => (a.tipo === "nenhuma") - (b.tipo === "nenhuma") || b.n - a.n);
  const resultados = validas.reduce((m, c) => (m[c.resultado] = (m[c.resultado] || 0) + 1, m), {});
  const travadas = conv.filter(c => !c.resultado && c.erro), naoVenda = conv.filter(c => c.vazio || c.resultado === "nao_era_venda").length;
  return { dias, de, ate, total: conv.length, analisadas: validas.length, semVenda: naoVenda, travadas: travadas.length, erroIA: travadas.length ? travadas[0].erro : "", notaMedia: media(validas.map(c => c.nota)), soOrcamento: validas.filter(c => c.soOrcamento).length, compraram: validas.filter(c => c.comprou).length,
    tResp: med(validas.map(c => c.tResp)), lentas: validas.filter(c => c.tResp != null && c.tResp > 30).length, erros: conta(validas), objecoes, comObjecao: comObj.length, resultados, atendentes, conversas: conv, NOMES: { ERROS, RESULTADOS, OBJECOES } };
}

// ---------- detalhe de uma conversa: mensagens (com áudio transcrito) + análise ----------
async function detalhe(db, id) {
  const k = await pg();
  try {
    const a = (await k.query("select * from public.conv_analise where conv_id=$1", [id])).rows[0] || null;
    let M = [];
    try { M = (await dc.mensagens(id, 250)).filter(m => !m.deleted).sort((x, y) => Date.parse(x.createdAt) - Date.parse(y.createdAt)); } catch (_) {
      if (a && a.tel) M = (await k.query("select id, criado_em as \"createdAt\", cliente as received, interna as \"isInternal\", texto as body, anexos as attachments from public.conv_hist where right(tel,8)=$1 order by criado_em", [String(a.tel).slice(-8)])).rows; }
    const urls = M.flatMap(m => (m.attachments || []).filter(ehAudio).map(x => x.url)).filter(Boolean);
    const T = urls.length ? Object.fromEntries((await k.query("select url, texto from public.conv_audio where url = any($1)", [urls])).rows.map(r => [r.url, r.texto])) : {};
    return { analise: a, nomes: { ERROS, RESULTADOS, OBJECOES }, mensagens: M.map(m => ({ em: m.createdAt, cliente: !!m.received, interna: !!m.isInternal, texto: m.body || "", anexos: (m.attachments || []).map(x => ({ ...x, audio: ehAudio(x), transcricao: T[x.url] || "" })) })) };
  } finally { await k.end().catch(() => {}); }
}
async function refaz(db, id) { const L = await listaConvs(db, 120).catch(() => []), c = L.find(x => x.id === id); if (!c) throw new Error("Conversa não está na lista dos últimos 120 dias"); const F = await funis(db); const V = await vendasDe([c.tel], new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10), hojeBR()); return analisaUma(db, c, F, { compras: V[String(c.tel).slice(-8)] || [] }); }
// teste da transcrição (para conferir o acesso ao AI Gateway)
async function testaTranscricao(url) { const k = await pg(); try { await k.query("delete from public.conv_audio where url=$1", [url]); return { texto: await transcreve(k, url, tokGateway()), token: tokGateway() ? (process.env.AI_GATEWAY_API_KEY ? "chave" : "oidc") : "nenhum" }; } finally { await k.end().catch(() => {}); } }

module.exports = { minutosLoja, _int: { listaConvs, analisaUma, funis, vendasDe, pg }, OBJECOES, aquece, relatorio, detalhe, refaz, testaTranscricao, ehAudio, ERROS, RESULTADOS };

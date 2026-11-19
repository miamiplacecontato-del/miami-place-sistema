// Automações que rodam sozinhas (chamadas pelo app a cada ~3 min e pela tarefa da manhã):
// 1) leads: toda conversa nova do WhatsApp vira lead no DataCrazy e entra no funil de quem atende (1ª etapa)
// 2) origem: lê a 1ª mensagem do cliente e descobre de qual anúncio ele veio (cada anúncio novo do app tem um código)
// 3) Pixel: manda as vendas concluídas do Mercado Fone para o Meta (API de Conversões), com o telefone criptografado
const crypto = require("crypto");
const dc = require("./_dc");
const mcp = require("./tool");

const TZ = "America/Sao_Paulo";
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const so = t => String(t || "").replace(/\D/g, "");
const tel55 = t => { let d = so(t); if (d.length === 10 || d.length === 11) d = "55" + d; return d.length >= 12 && d.length <= 13 ? d : null; };
const LOJA_TELS = ["5512997107799"];
// quem atende → funil (userId do DataCrazy). Sem atendente depois de 30 min: Vendas Loja
const FUNIL_DE = { s0p47XG7xVaqlEkIOzdeyOmkXiB2: "Luiz GDS", QRr5ObMQfWf2cyX8dgpIaNIMfMr2: "Lia", COGwSfwCZdaqIYyBhSYJbPaTboy1: "PAULO" };
const ATEND_ID = { s0p47XG7xVaqlEkIOzdeyOmkXiB2: "0c15656e-ce5a-4c0d-bab2-7a84a845508d", QRr5ObMQfWf2cyX8dgpIaNIMfMr2: "4fca3409-42d2-4322-85a5-3ed0a4bf5460", COGwSfwCZdaqIYyBhSYJbPaTboy1: "8277bd25-4eb8-48bf-82d4-f0341ea3de39" };
// contatos da própria equipe e da loja: nunca viram lead
const INTERNO = /^(miami ?place|outros|lia|l[ií]via|luiz( gds)?|paulo( cesar)?)$/i;
const ANUNCIO_PADRAO = /tenho interesse e queria mais informa/i;

/* ---------- código do anúncio na mensagem pronta do WhatsApp ---------- */
const semAcento = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function novoCodigo() { const L = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let c = ""; for (let i = 0; i < 3; i++) c += L[crypto.randomInt(L.length)]; return c; }
// texto que o cliente manda ao tocar no anúncio; o código no fim identifica o anúncio
const mensagemPronta = (tema, cod) => `Olá! Vi o anúncio${tema ? " do " + String(tema).slice(0, 40) : ""} e quero mais informações 😁 (cód. ${cod})`;
function origemDe(texto, cods) {
  const t = String(texto || ""), m = /c[oó]d\.?\s*([A-Z0-9]{3})\b/i.exec(t);
  if (m && cods[m[1].toUpperCase()]) return { ...cods[m[1].toUpperCase()], codigo: m[1].toUpperCase() };
  // cliente apagou o código: tenta pelo texto inteiro
  const n = semAcento(t).replace(/\W+/g, " ").trim();
  for (const [cod, a] of Object.entries(cods)) if (a.msg && semAcento(a.msg).replace(/\(c[oó]d\.? \w+\)/, "").replace(/\W+/g, " ").trim() === n) return { ...a, codigo: cod };
  if (ANUNCIO_PADRAO.test(t)) return { generico: true, nome: "Anúncio (mensagem padrão do Facebook)" };
  return null;
}

/* ---------- 1 e 2: leads automáticos + origem ---------- */
let etapas1 = null;
async function primeiraEtapa(nomeFunil) {
  if (!etapas1) { etapas1 = {}; const P = (await dc.dcGet("/pipelines?take=100")).data || []; for (const p of P) etapas1[p.name] = p.id; }
  const pid = etapas1[nomeFunil] || etapas1["Vendas Loja"]; if (!pid) return null;
  const st = await dc.dcGet(`/pipelines/${pid}/stages`), L = (st.data || st || []).sort((a, b) => a.index - b.index);
  return L[0] ? { pipeline: pid, stage: L[0].id, nome: L[0].name, funil: nomeFunil in etapas1 ? nomeFunil : "Vendas Loja" } : null;
}
async function acharLead(c) {
  if (c.leadId) { try { return await dc.dcGet("/leads/" + encodeURIComponent(c.leadId)); } catch (e) { if (e.status !== 404) throw e; } }
  const tel = so(c.contactId); if (tel.length < 10) return null;
  const L = (await dc.dcGet("/leads?take=5&search=" + tel.slice(-8))).data || [];
  return L.find(x => so(x.phone || x.rawPhone).endsWith(tel.slice(-8))) || null;
}
// db: Redis do app. Faz no máximo `max` conversas por rodada (limite de ~30 leituras/min do DataCrazy)
async function autoLeads(db, { max = 5, simular = false, espera = 30 * 60000 } = {}) {
  const agora = Date.now(), trava = await db.hget("auto:trava", "leads");
  if (trava && agora - +trava < 100000) return { ocupado: true };
  await db.hset("auto:trava", "leads", String(agora));
  const out = { vistos: 0, criados: [], noFunil: [], origens: [], pulados: 0, erros: [] };
  try {
    const cods = JSON.parse((await db.hget("ads:codigos", "todos")) || "{}");
    const C = (await dc.conversas({ status: "all", take: 30 })).data.filter(c => !c.isGroup);
    let feitos = 0;
    for (const c of C) {
      if (feitos >= max) break;
      const marca = await db.hget("auto:conv", c.id);
      if (marca && marca !== "esperando") continue;
      out.vistos++;
      // só conversa recente (últimos 3 dias) e de cliente
      const nome = (c.contactName || c.name || "").trim(), tel = tel55(c.contactId);
      if (Date.now() - Date.parse(c.lastMessageDate || 0) > 3 * 864e5 || INTERNO.test(nome) || !tel || LOJA_TELS.includes(tel)) { if (!simular) await db.hset("auto:conv", c.id, "pulado"); out.pulados++; continue; }
      // sem atendente ainda: espera até 30 min para cair no funil certo
      const at = (c.attendants || []).find(a => FUNIL_DE[a.userId]);
      if (!at) { const primeira = +((await db.hget("auto:primeira", c.id)) || 0); if (!primeira && espera) { if (!simular) await db.hset("auto:primeira", c.id, String(agora)); continue; } if (agora - primeira < espera) continue; }
      feitos++;
      try {
        let lead = await acharLead(c), criado = false;
        if (!lead) {
          if (simular) { out.criados.push(nome + " (simulado)"); continue; }
          lead = await dc.dcGet("/leads", { name: nome.slice(0, 80) || "Cliente " + tel.slice(-4), phone: tel }); criado = true; out.criados.push(lead.name);
        }
        // de onde veio: 1ª mensagem do cliente
        const M = await dc.mensagens(c.id, 60), pri = M.filter(m => m.received && m.body).pop();
        // o WAHA já disse de qual anúncio veio (mais certo); senão, pelo texto da 1ª mensagem
        const pelaEtiqueta = await db.hget("origem:tel", tel).catch(() => null);
        const org = pelaEtiqueta ? JSON.parse(pelaEtiqueta) : pri ? origemDe(pri.body, cods) : null;
        if (org && !simular) { const o2 = { ...org, dia: org.dia || String((pri && pri.createdAt) || "").slice(0, 10), msg: pri ? String(pri.body).slice(0, 160) : "" }; await db.hset("lead:origem", lead.id, JSON.stringify({ ...o2, tel })); if (!pelaEtiqueta) await db.hset("origem:tel", tel, JSON.stringify({ ...o2, via: "codigo", contato: nome.slice(0, 60) })); out.origens.push(lead.name + " ← " + org.nome); }
        // no funil? (negócio em andamento)
        const B = (await dc.dcGet(`/leads/${encodeURIComponent(lead.id)}/businesses?take=20`)).data || [];
        if (!B.some(b => b.status === "in_process" || !b.status)) {
          const e = await primeiraEtapa(at ? FUNIL_DE[at.userId] : "Vendas Loja");
          if (e && !simular) {
            const s = await mcp.session(mcp.cfg("DATACRAZY"));
            const r = await s.call("DATACRAZY_business_create", { leadId: lead.id, stageId: e.stage });
            let bid = (JSON.stringify(r).match(/\\?"id\\?"\s*:\s*\\?"([0-9a-f-]{20,})/) || [])[1] || "";
            if (!bid) bid = (((await dc.dcGet(`/leads/${encodeURIComponent(lead.id)}/businesses?take=20`)).data || []).find(b => b.status === "in_process") || {}).id || "";
            if (bid && at) await s.call("DATACRAZY_business_update_attendant", { id: bid, userId: at.userId }).catch(() => {});
            out.noFunil.push(lead.name + " → " + e.funil + " / " + e.nome);
          } else if (e) out.noFunil.push(lead.name + " → " + e.funil + " (simulado)");
        }
        if (!simular) { await db.hset("auto:conv", c.id, hoje() + (criado ? " criado" : "")); await db.hdel("auto:primeira", c.id).catch(() => {}); }
      } catch (e) { out.erros.push(nome + ": " + e.message); if (e.status === 429) break; }
    }
  } finally { await db.hdel("auto:trava", "leads").catch(() => {}); }
  if (!simular) { const h = JSON.parse((await db.hget("auto:log", hoje())) || "{}"); for (const k of ["criados", "noFunil", "origens"]) h[k] = (h[k] || []).concat(out[k]).slice(-200); await db.hset("auto:log", hoje(), JSON.stringify(h)); }
  return out;
}

/* ---------- 3: vendas para o Pixel (API de Conversões do Meta) ---------- */
const sha = v => crypto.createHash("sha256").update(String(v)).digest("hex");
// cfg de cada Pixel (Redis capi:cfg campo "px", lista): id, nome, pixel, modo desligado|teste|ligado, codigo de teste, dias (1 a 7), fontes {mf, site},
// valor venda|dinheiro, minimo, dados {email, nome, nasc, local}, token (chave própria, opcional; nunca volta para a tela)
const CAPI_PADRAO = { modo: "teste", codigo: "", pixel: "", dias: 7, fontes: { mf: true, site: true }, valor: "venda", minimo: 0, dados: { email: true, nome: true, nasc: true, local: true } };
const capiNorm = c => ({ ...CAPI_PADRAO, ...c, fontes: { ...CAPI_PADRAO.fontes, ...(c.fontes || {}) }, dados: { ...CAPI_PADRAO.dados, ...(c.dados || {}) } });
const capiPixel = c => String(c.pixel || process.env.META_PIXEL_ID || "1468987574902268").replace(/\D/g, "");
async function capiPixels(db) {
  const raw = await db.hget("capi:cfg", "px");
  if (raw) return JSON.parse(raw).map(capiNorm);
  // primeira vez: a configuração única de antes vira o "Pixel principal"
  const v = JSON.parse((await db.hget("capi:cfg", "v")) || "{}");
  return [capiNorm({ ...v, id: "principal", nome: "Pixel principal", pixel: capiPixel(v) })];
}
async function capiSalvaPixels(db, L) { await db.hset("capi:cfg", "px", JSON.stringify(L)); const p = L.find(x => x.id === "principal") || L[0]; if (p) { const { token, ...sem } = p; await db.hset("capi:cfg", "v", JSON.stringify(sem)); } }
// compatível com a tela do app: devolve o Pixel principal
async function capiCfg(db) { const L = await capiPixels(db); return L.find(x => x.id === "principal") || L[0]; }
async function capiHist(db, id, lg) { const k = "hist:" + id, h = JSON.parse((await db.hget("capi:cfg", k)) || (id === "principal" ? (await db.hget("capi:cfg", "hist")) || "[]" : "[]")); h.unshift(lg); await db.hset("capi:cfg", k, JSON.stringify(h.slice(0, 20))); await db.hset("capi:cfg", "ultimo:" + id, JSON.stringify(lg)); if (id === "principal") { await db.hset("capi:cfg", "hist", JSON.stringify(h.slice(0, 20))); if (lg.enviadas) await db.hset("capi:cfg", "ultimo", JSON.stringify(lg)); } }
// vendas: formato do Consultar_Vendas (cliente com telefone, email, dataNascimento, cidade, estado, cep); v.origem "site" para as do site; v.troca = valor do aparelho na troca
// opt.px = id de um Pixel (senão, todos os que não estão desligados); opt.simular = só a prévia
async function capiEnviar(db, vendas, opt = {}) {
  const L = (await capiPixels(db)).filter(p => opt.px ? p.id === opt.px : p.modo !== "desligado");
  if (opt.px && !L.length) throw Object.assign(new Error("Pixel não encontrado"), { status: 400 });
  const res = []; for (const p of L) res.push(await capiEnviaUm(db, vendas, p, opt));
  if (opt.px || opt.simular) return res[0] || { enviadas: 0 };
  return { porPixel: res, enviadas: res.reduce((s, r) => s + (r.enviadas || 0), 0), recebidas: res.reduce((s, r) => s + (r.recebidas || 0), 0), total: res.reduce((s, r) => s + (r.total || 0), 0) };
}
async function capiEnviaUm(db, vendas, cfg, opt) {
  const pixel = capiPixel(cfg), simular = !!opt.simular, dados = cfg.dados, token = String(cfg.token || process.env.META_ACCESS_TOKEN || "").trim(), base = { pixel: cfg.id, nome: cfg.nome };
  if (!simular) { if (cfg.modo === "desligado" || !token) return { ...base, modo: cfg.modo, enviadas: 0, aviso: token ? "" : "Sem chave do Meta" }; if (cfg.modo === "teste" && !cfg.codigo) return { ...base, modo: "teste", enviadas: 0, aviso: "Falta o código de teste do Gerenciador de Eventos" }; }
  const pre = cfg.id === "principal" ? "" : "px:" + cfg.id + ":";
  const dias = Math.min(7, Math.max(1, +cfg.dias || 7)), limite = Date.now() - dias * 864e5, ev = [], ctwa = [], ids = [], previa = [], pulou = { status: 0, consumidor: 0, periodo: 0, enviada: 0, telefone: 0, minimo: 0, fonte: 0 };
  for (const v of vendas || []) {
    const site = v.origem === "site"; if (site ? !cfg.fontes.site : !cfg.fontes.mf) { pulou.fonte++; continue; }
    if (v.status !== "concluido") { pulou.status++; continue; } if (/consumidor/i.test(v.clienteNome || "")) { pulou.consumidor++; continue; }
    const quando = Date.parse(String(v.dataVenda || "").replace(" ", "T") + (String(v.dataVenda).length <= 10 ? "T12:00:00-03:00" : "-03:00")); if (!(quando > limite)) { pulou.periodo++; continue; }
    const chave = pre + (cfg.modo === "teste" ? "t:" : "") + (site ? "site:" : "") + v.id;
    if (cfg.modo !== "teste" && await db.hget("capi:enviadas", chave)) { pulou.enviada++; continue; }
    const tel = tel55(v.cliente && v.cliente.telefone), nomes = semAcento(v.clienteNome).replace(/[^a-z ]/g, " ").trim().split(/\s+/);
    if (!tel || LOJA_TELS.includes(tel)) { pulou.telefone++; continue; }
    const total = +(+v.totalVenda || 0), valor = Math.max(0, cfg.valor === "dinheiro" ? total - (+v.troca || 0) : total);
    if (valor < (+cfg.minimo || 0)) { pulou.minimo++; continue; }
    const ud = { ph: [sha(tel)], country: [sha("br")], external_id: [sha("mf-" + (v.clienteId || (v.cliente && v.cliente.id) || tel))] }, foi = ["telefone"];
    const cl = v.cliente || {}, em = String(cl.email || "").trim().toLowerCase(), nasc = so(String(cl.dataNascimento || "").slice(0, 10));
    if (dados.email && /^[^@\s]+@[^@\s]+\.\w+$/.test(em)) { ud.em = [sha(em)]; foi.push("e-mail"); }
    if (dados.nasc && /^\d{4}-\d\d-\d\d/.test(String(cl.dataNascimento || "")) && !nasc.startsWith("1900")) { ud.db = [sha(nasc)]; foi.push("nascimento"); }
    if (dados.nome && nomes[0]) { ud.fn = [sha(nomes[0])]; if (nomes.length > 1) ud.ln = [sha(nomes[nomes.length - 1])]; foi.push("nome"); }
    if (dados.local) { const ct = semAcento(cl.cidade).replace(/[^a-z]/g, ""), st = semAcento(cl.estado).replace(/[^a-z]/g, "").slice(0, 2), zp = so(cl.cep).slice(0, 8); if (ct) ud.ct = [sha(ct)]; if (st.length === 2) ud.st = [sha(st)]; if (zp.length === 8) ud.zp = [sha(zp)]; if (ct || zp) foi.push("cidade/CEP"); }
    const itens = (v.itens || []).filter(i => +i.valorTotal > 0 || +i.valorCliente > 0);
    // veio de anúncio de WhatsApp? (o receptor do WhatsApp guarda o clique do anúncio pelo telefone)
    let org = null; try { org = JSON.parse((await db.hget("origem:tel", tel)) || "null"); } catch (_) {}
    if (org && org.ctwaClid) { ctwa.push({ event_name: "Purchase", event_time: Math.floor(Math.min(quando, Date.now()) / 1000), event_id: (site ? "site-venda-" : "mf-venda-") + v.id, action_source: "business_messaging", messaging_channel: "whatsapp", user_data: { ...ud, ctwa_clid: org.ctwaClid }, custom_data: { currency: "BRL", value: +valor.toFixed(2), content_name: itens.map(i => i.produtoNome).join(" + ").slice(0, 200) } }); foi.push("anúncio: " + String(org.nome || org.adId || "WhatsApp").slice(0, 40)); }
    ev.push({ event_name: "Purchase", event_time: Math.floor(Math.min(quando, Date.now()) / 1000), event_id: (site ? "site-venda-" : "mf-venda-") + v.id, action_source: "physical_store", user_data: ud,
      custom_data: { currency: "BRL", value: +valor.toFixed(2), content_type: "product", content_name: itens.map(i => i.produtoNome).join(" + ").slice(0, 200),
        contents: itens.map(i => ({ id: String(i.produtoId || i.produtoNome || "item"), quantity: +i.quantidade || 1, item_price: +i.valorCliente || +i.valorTotal || 0 })) } });
    ids.push(chave); previa.push({ id: v.id, origem: site ? "site" : "loja", data: String(v.dataVenda || "").slice(0, 16), cliente: String(v.clienteNome || "").split(" ")[0], valor: +valor.toFixed(2), dados: foi, produto: itens.map(i => i.produtoNome).join(" + ").slice(0, 80) });
  }
  if (simular) return { ...base, previa, pulou, pixelNum: pixel, dias, modo: cfg.modo, total: previa.reduce((s, p) => s + p.valor, 0) };
  if (!ev.length) { const lg = { em: Date.now(), modo: cfg.modo, enviadas: 0, recebidas: 0, total: 0, pulou }; await capiHist(db, cfg.id, lg); return { ...base, ...lg }; }
  // primeiro as vendas que vieram de anúncio, com o clique do anúncio (mesmo event_id: o Meta junta com a de loja e não conta duas vezes)
  let ctwaRes = null;
  if (ctwa.length) { try { const c2 = new URLSearchParams({ data: JSON.stringify(ctwa), access_token: token }); if (cfg.modo === "teste") c2.set("test_event_code", cfg.codigo); const r2 = await fetch(`https://graph.facebook.com/${process.env.META_API_VERSION || "v23.0"}/${pixel}/events`, { method: "POST", body: c2 }), j2 = await r2.json().catch(() => ({})); ctwaRes = r2.ok && !j2.error ? { enviadas: ctwa.length, recebidas: j2.events_received || 0 } : { enviadas: 0, erro: String((j2.error && (j2.error.error_user_msg || j2.error.message)) || r2.status).slice(0, 200) }; } catch (e) { ctwaRes = { enviadas: 0, erro: e.message }; } await db.hset("capi:ctwa", "ultimo", JSON.stringify({ em: Date.now(), ...ctwaRes })).catch(() => {}); }
  const corpo = new URLSearchParams({ data: JSON.stringify(ev), access_token: token });
  if (cfg.modo === "teste") corpo.set("test_event_code", cfg.codigo);
  const r = await fetch(`https://graph.facebook.com/${process.env.META_API_VERSION || "v23.0"}/${pixel}/events`, { method: "POST", body: corpo }), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) { const msg = String((j.error && (j.error.error_user_msg || j.error.message)) || r.status).slice(0, 200); await capiHist(db, cfg.id, { em: Date.now(), modo: cfg.modo, enviadas: 0, erro: msg }).catch(() => {}); throw Object.assign(new Error((cfg.nome || "Pixel") + ": o Meta recusou as vendas: " + msg), { status: 502 }); }
  if (cfg.modo !== "teste") for (const k of ids) await db.hset("capi:enviadas", k, String(Date.now()));
  const log = { em: Date.now(), modo: cfg.modo, enviadas: ev.length, recebidas: j.events_received || 0, total: ev.reduce((s, e) => s + e.custom_data.value, 0), pulou, anuncio: ctwaRes };
  await capiHist(db, cfg.id, log); if (cfg.id === "principal") await db.hdel("capi:cfg", "erro").catch(() => {});
  return { ...base, ...log };
}

/* ---------- 4: WAHA (WhatsApp conectado como mais um aparelho, só ouvindo) ----------
   Mensagem que vem de anúncio traz a "etiqueta" do anúncio (id do anúncio, título, ctwa_clid). O formato muda conforme o motor
   do WAHA (GOWS, NOWEB, WEBJS), então procura as chaves em qualquer lugar do pacote. */
function acha(o, nomes, fundo = 0) {
  if (!o || typeof o !== "object" || fundo > 12) return null;
  for (const [k, v] of Object.entries(o)) if (nomes.includes(k.toLowerCase()) && v != null && v !== "" && typeof v !== "object") return v;
  for (const v of Object.values(o)) { const r = acha(v, nomes, fundo + 1); if (r != null) return r; }
  return null;
}
function etiquetaAnuncio(p) {
  const adId = acha(p, ["sourceid", "source_id"]), clid = acha(p, ["ctwaclid", "ctwa_clid"]), tipo = String(acha(p, ["sourcetype", "source_type"]) || "").toLowerCase();
  const conv = String(acha(p, ["conversionsource", "conversion_source"]) || "");
  const ep = String(acha(p, ["entrypointconversionsource"]) || ""), app = String(acha(p, ["entrypointconversionapp"]) || "").toLowerCase();
  if (!adId && !clid && !/ad/.test(tipo) && !/ads?$/i.test(conv) && !/ctwa_ad/i.test(ep)) return null;
  return { adId: adId ? String(adId).replace(/\D/g, "") : "", plataforma: app || (/instagram/i.test(conv) ? "instagram" : /fb|facebook/i.test(conv) ? "facebook" : ""), generico: !adId, ctwaClid: clid ? String(clid) : "", titulo: String(acha(p, ["title"]) || "").slice(0, 120), url: String(acha(p, ["sourceurl", "source_url"]) || "").slice(0, 300), fonte: conv || tipo };
}
async function nomeDoAnuncio(adId) {
  if (!adId || !process.env.META_ACCESS_TOKEN) return "";
  const r = await fetch(`https://graph.facebook.com/${process.env.META_API_VERSION || "v23.0"}/${adId}?fields=name,adset{name}&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN.trim())}`).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return j.name ? j.name + (j.adset && j.adset.name && j.adset.name !== j.name ? " · " + j.adset.name : "") : "";
}
// corpo do webhook do WAHA: {event, session, payload:{from, fromMe, body, _data...}}
// NOWEB: muitos contatos chegam como "xxxx@lid" (código interno). O telefone de verdade vem em outro campo (remoteJidAlt, senderPn…): procura no corpo todo
const MEU_WA = ["5512997948428"];
function telDoPayload(p) {
  const direto = tel55(String(p.from || "").replace(/@(c\.us|s\.whatsapp\.net)$/, "")); if (/@(c\.us|s\.whatsapp\.net)$/.test(String(p.from || "")) && direto) return direto;
  const achados = []; (function anda(o, f) { if (!o || f > 10) return; if (typeof o === "string") { const m = o.match(/^(\d{12,13})(:\d+)?@(c\.us|s\.whatsapp\.net)$/); if (m) achados.push(m[1]); return; } if (typeof o === "object") for (const v of Object.values(o)) anda(v, f + 1); })(p, 0);
  return achados.map(tel55).find(t => t && !MEU_WA.includes(t) && !LOJA_TELS.includes(t)) || null;
}
async function wahaEvento(db, b, reprocessa) {
  if (!reprocessa) await db.hset("waha:status", "ultimo", JSON.stringify({ em: Date.now(), evento: b.event || "", sessao: b.session || "" }));
  const p = b.payload || {};
  if ((b.event !== "message" && b.event !== "message.any") || p.fromMe || /@g\.us|@newsletter|status@/.test(String(p.from || ""))) return { ok: true, ignorado: true };
  let et = etiquetaAnuncio(p);
  // código do anúncio na mensagem pronta (#XXXX): diz exatamente de qual anúncio veio, mesmo quando o Meta não manda
  const txtCod = String(p.body || (p._data && p._data.message && (p._data.message.conversation || (p._data.message.extendedTextMessage || {}).text)) || ""), mc = txtCod.match(/#([A-Z0-9]{4})(?![A-Z0-9])/i);
  if (mc && (!et || !et.adId)) { const cod = await db.hget("ads:codigos", "#" + mc[1].toUpperCase()).then(v => v ? JSON.parse(v) : null).catch(() => null); if (cod) et = { ...(et || {}), adId: String(cod.adId), generico: false, titulo: cod.nome || (et && et.titulo) || "", fonte: "codigo-mensagem" }; }
  if (!et) return { ok: true, anuncio: false };
  // guarda uma amostra para conferir o formato (só as 3 primeiras)
  const n = +((await db.hget("waha:status", "amostras")) || 0); if (!reprocessa && n < 3) { await db.hset("waha:amostra", String(n), JSON.stringify(p).slice(0, 20000)); await db.hset("waha:status", "amostras", String(n + 1)); }
  const tel = telDoPayload(p); if (!tel) { await db.hset("waha:semtel", String(Date.now()), JSON.stringify({ from: String(p.from || ""), anuncio: et.adId || et.titulo || "" })).catch(() => {}); return { ok: true, semTelefone: true }; }
  // não estraga uma origem boa com uma pior (as mensagens seguintes chegam só com "FB_Ads", sem o código do anúncio)
  const antes = await db.hget("origem:tel", tel).then(v => v ? JSON.parse(v) : null).catch(() => null);
  if (antes && antes.adId && !et.adId) { if (!antes.plataforma && et.plataforma) { antes.plataforma = et.plataforma; await db.hset("origem:tel", tel, JSON.stringify(antes)); } return { ok: true, jaTinha: true, anuncio: antes.nome }; }
  const nome = (await nomeDoAnuncio(et.adId)) || et.titulo || (et.generico ? "Anúncio do " + (et.plataforma === "instagram" ? "Instagram" : "Facebook") + " (o Meta não informou qual)" : "Anúncio do Facebook");
  const quando = +p.timestamp ? new Date(+p.timestamp * 1000) : new Date(), diaMsg = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(quando);
  if (reprocessa && await db.hget("origem:tel", tel)) return { ok: true, jaTinha: true };
  const org = { ...et, nome, dia: antes && antes.dia && antes.dia < diaMsg ? antes.dia : diaMsg, via: "waha", contato: String(acha(p, ["pushname", "notifyname"]) || "").slice(0, 60) };
  await db.hset("origem:tel", tel, JSON.stringify(org));
  // se o cliente já tem lead, já marca na ficha
  try { const L = (await dc.dcGet("/leads?take=5&search=" + tel.slice(-8))).data || [], lead = L.find(x => so(x.phone || x.rawPhone).endsWith(tel.slice(-8))); if (lead) await db.hset("lead:origem", lead.id, JSON.stringify(org)); } catch (_) {}
  return { ok: true, anuncio: nome };
}

// leads antigos (origem pelo código do anúncio, guardada por lead): copia para o telefone, para o painel Meta Ads (aos poucos, 25 por vez)
async function origemBackfill(db) {
  if (!db) return;
  // as mensagens de anúncio guardadas como amostra (chegaram antes da correção do @lid) passam de novo, 1 vez
  if (!(await db.hget("origem:bf", "amostras2"))) { await db.hset("origem:bf", "amostras2", "1"); const A = (await db.hgetall("waha:amostra").catch(() => ({}))) || {}; for (const v of Object.values(A)) { try { await wahaEvento(db, { event: "message", payload: JSON.parse(v) }, true); } catch (_) {} } }
  if (await db.hget("origem:bf", "feito")) return;
  const L = (await db.hgetall("lead:origem").catch(() => ({}))) || {}; let n = 0;
  for (const id of Object.keys(L)) {
    if (await db.hget("origem:bf", id)) continue; if (n++ >= 25) return;
    try { const o = JSON.parse(L[id]); let tel = tel55(o.tel); if (!tel) { const r = await dc.dcGet("/leads/" + encodeURIComponent(id)), ld = (r && r.data && !Array.isArray(r.data) ? r.data : r) || {}; tel = tel55(ld.phone || ld.rawPhone); }
      if (tel && !LOJA_TELS.includes(tel) && !(await db.hget("origem:tel", tel))) { const { tel: _t, ...resto } = o; await db.hset("origem:tel", tel, JSON.stringify({ ...resto, via: o.via || "codigo" })); } } catch (_) {}
    await db.hset("origem:bf", id, "1");
  }
  await db.hset("origem:bf", "feito", "1");
}


// refaz o rastreio: (1) mensagens já gravadas (fica com a melhor marca de cada telefone) e (2) etiqueta ANUNCIO/instagram/facebook do DataCrazy (histórico desde julho)
async function rastreioRefaz(db, o = {}) {
  if (!db) throw new Error("sem banco");
  const out = { mensagens: 0, datacrazy: 0, jaTinha: 0, paginas: 0, fim: false };
  const dia = d => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(d));
  const grava = async (tel, org, pode) => { const v = await db.hget("origem:tel", tel).catch(() => null), a = v ? JSON.parse(v) : null;
    if (a && (a.adId || !org.adId) && !pode) { out.jaTinha++; return false; }
    await db.hset("origem:tel", tel, JSON.stringify({ ...(a || {}), ...org, dia: a && a.dia && a.dia < org.dia ? a.dia : org.dia })); return true; };
  // 1) mensagens guardadas
  if (!o.soDatacrazy) {
    const k = await require("./_mensagens").conecta();
    try {
      const R = (await k.query(`select telefone, anuncio, contato, criado_em from public.wa_mensagens where anuncio is not null and telefone is not null and not de_mim order by (coalesce(anuncio->>'adId','')<>'') desc, criado_em asc`)).rows;
      const visto = {};
      for (const r of R) { const tel = tel55(r.telefone); if (!tel || visto[tel]) continue; visto[tel] = 1; const et = r.anuncio || {};
        const nome = (et.adId && await nomeDoAnuncio(et.adId).catch(() => "")) || et.titulo || (et.adId ? "Anúncio do Facebook" : "Anúncio do " + (et.plataforma === "instagram" ? "Instagram" : "Facebook") + " (o Meta não informou qual)");
        if (await grava(tel, { ...et, generico: !et.adId, nome, dia: dia(r.criado_em), via: "waha", contato: String(r.contato || "").slice(0, 60) }, !!et.adId)) out.mensagens++; }
    } finally { await k.end().catch(() => {}); }
  }
  // 2) DataCrazy: leads com a etiqueta ANUNCIO (a automação "entrada_leads_anuncio" põe nela quem chega por anúncio)
  const T = ((await dc.dcGet("/tags?take=200")).data || []), achaTag = re => T.find(t => re.test(t.name || ""));
  const tAn = achaTag(/^an[uú]ncio$/i), tIg = achaTag(/^instagram$/i), tFb = achaTag(/^facebook$/i);
  if (tAn) {
    let skip = +(await db.hget("origem:bf", "dcSkip").catch(() => 0)) || 0; const ate = Date.now() + (o.maxMs || 200000);
    while (Date.now() < ate) {
      const j = await dc.dcGet(`/leads?take=100&skip=${skip}&filter[tags]=${tAn.id}`); const L = j.data || []; out.paginas++;
      for (const ld of L) { const tel = tel55(ld.phone || ld.rawPhone); if (!tel || LOJA_TELS.includes(tel)) continue; const tg = (ld.tags || []).map(t => t.id), pl = tIg && tg.includes(tIg.id) ? "instagram" : tFb && tg.includes(tFb.id) ? "facebook" : "";
        if (await grava(tel, { adId: "", generico: true, plataforma: pl, nome: "Anúncio do " + (pl === "instagram" ? "Instagram" : pl === "facebook" ? "Facebook" : "Meta") + " (o Meta não informou qual)", dia: dia(ld.createdAt), via: "datacrazy-etiqueta", contato: String(ld.name || "").slice(0, 60) }, false)) out.datacrazy++; }
      skip += L.length; await db.hset("origem:bf", "dcSkip", String(skip)).catch(() => {});
      if (L.length < 100) { out.fim = true; await db.hset("origem:bf", "dcSkip", "0").catch(() => {}); break; }
    }
  } else out.semEtiqueta = true;
  return out;
}

module.exports = { rastreioRefaz, origemBackfill, CAPI_PADRAO, capiNorm, capiPixel, capiPixels, capiSalvaPixels, autoLeads, capiEnviar, capiCfg, mensagemPronta, novoCodigo, origemDe, wahaEvento, etiquetaAnuncio };

"use strict";
// Motor de execução da DIANA — caminha pelo fluxo e envia de verdade pelo WhatsApp (gateway próprio).
// Independente de n8n/DataCrazy. Usado pelo op "diana" do crm.js (ações testar/disparar/rodarfila).

function cfgWa(cfg) {
  cfg = cfg || {};
  return {
    url: String(cfg.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, ""),
    key: String(cfg.key != null && cfg.key !== "" ? cfg.key : "miami2026xyz "), // chave com espaço no fim (Railway)
    sessao: String(cfg.sessao || "default")
  };
}

// telefone -> chatId do WhatsApp (55 + DDD + número, só dígitos, @c.us)
// 26/11 (migração do DataCrazy): cliente antigo que só existia no DataCrazy vem como "55DDD9XXXXXXXX@c.us", mas no WhatsApp
// muita conta antiga é sem o 9 (ou é @lid). Pergunta ao WAHA qual é a conversa certa antes de mandar (guarda 1 dia).
const _chatOk = new Map();
async function confirmaChat(w, cid) {
  if (!cid || !/@c\.us$/.test(cid)) return cid;
  const c = _chatOk.get(cid); if (c && Date.now() - c.em < 864e5) return c.id;
  try { const r = await fetch(`${w.url}/api/contacts/check-exists?phone=${cid.replace(/\D/g, "")}&session=${encodeURIComponent(w.sessao)}`, { headers: { "X-Api-Key": w.key }, signal: AbortSignal.timeout(8000) });
    const j = await r.json().catch(() => ({})); const id = j && j.numberExists && j.chatId ? j.chatId : cid; _chatOk.set(cid, { id, em: Date.now() }); return id; } catch (_) { return cid; }
}
function chatId(fone) {
  if (/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net|g\.us)$/.test(String(fone || ""))) return String(fone);
  let d = String(fone || "").replace(/\D+/g, "");
  if (!d) return null;
  if (d.length <= 11) d = "55" + d;           // sem DDI -> assume Brasil
  if (d.length === 12 && d[4] !== "9") { }     // fixo/antigo, deixa como está
  return d + "@c.us";
}

function vars(texto, c) {
  c = c || {};
  const pri0 = (c.nome || "").trim().split(/\s+/)[0] || "", pri = pri0 ? pri0.charAt(0).toUpperCase() + pri0.slice(1).toLowerCase() : "";
  const map = {
    nome: c.nome || "", primeiro_nome: pri, primeiroNome: pri,
    telefone: c.telefone || "", email: c.email || "",
    produto: c.ultimo_produto || c.produto || "", ultimo_produto: c.ultimo_produto || "",
    loja: "Miami Place", empresa: "Miami Place",
    leadfirstname: pri, firstname: pri, leadname: c.nome || "", name: c.nome || "", leadphone: c.telefone || "", phone: c.telefone || "", leademail: c.email || ""
  };
  return String(texto || "").replace(/(\{(?:leadFirstName|leadName|firstName|nome|primeiro_nome|primeiroNome)\}),(?=\S)/gi, "$1, ").replace(/^\s*(🎤 \[áudio\]|🎬 \[vídeo\]|📎 \[arquivo\]|⏳ \[pausa\])\s*$/gmu, "").replace(/^\n+/, "").replace(/\{([^}]+)\}/g, (m, k) => {
    const kk = String(k).trim().toLowerCase();
    return (map[kk] != null && map[kk] !== "") ? map[kk] : (map[k] != null ? map[k] : m);
  });
}

// mostra "digitando…" no WhatsApp do cliente por um tempo proporcional ao texto (como uma pessoa) — falha aqui nunca impede o envio
async function digitando(cfg, fone, texto) {
  try {
    const w = cfgWa(cfg), cid = chatId(fone); if (!cid) return 0;
    const ms = Math.max(1800, Math.min(9000, String(texto || "").length * 45)) + Math.floor(Math.random() * 900);
    const corpo = JSON.stringify({ session: w.sessao, chatId: cid }), h = { "X-Api-Key": w.key, "Content-Type": "application/json" };
    await fetch(`${w.url}/api/startTyping`, { method: "POST", headers: h, body: corpo }).catch(() => {});
    await new Promise(r => setTimeout(r, process.env.DIANA_RAPIDO ? 0 : ms));
    await fetch(`${w.url}/api/stopTyping`, { method: "POST", headers: h, body: corpo }).catch(() => {});
    return ms;
  } catch (_) { return 0; }
}
async function waTexto(cfg, fone, texto) {
  const w = cfgWa(cfg), cid = await confirmaChat(w, chatId(fone));
  if (!cid) return { ok: false, erro: "telefone inválido" };
  const r = await fetch(`${w.url}/api/sendText`, {
    method: "POST",
    headers: { "X-Api-Key": w.key, "Content-Type": "application/json" },
    body: JSON.stringify({ session: w.sessao, chatId: cid, text: texto })
  });
  if (r.status === 401) return { ok: false, erro: "whatsapp não autenticado (chave)" };
  if (!r.ok) { const t = await r.text().catch(() => ""); return { ok: false, erro: "falha ao enviar (" + r.status + ") " + t.slice(0, 120) }; }
  const j = await r.json().catch(() => ({}));
  return { ok: true, id: (j && (j.id || (j._data && j._data.id))) || null };
}

function ext(url) { const m = String(url || "").split("?")[0].match(/\.([a-z0-9]{2,5})$/i); return m ? m[1].toLowerCase() : ""; }
function tipoMidia(url) {
  const e = ext(url);
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(e)) return "image";
  if (["mp4", "mov", "webm", "m4v"].includes(e)) return "video";
  if (["mp3", "ogg", "oga", "opus", "m4a", "wav", "aac"].includes(e)) return "voice";
  return "file";
}

async function tipoPeloServidor(url) {
  for (const metodo of ["HEAD", "GET"]) {
    try {
      const r = await fetch(url, { method: metodo, headers: metodo === "GET" ? { Range: "bytes=0-0" } : {}, redirect: "follow" });
      const ct = String(r.headers.get("content-type") || "").toLowerCase(); try { r.body && r.body.cancel && r.body.cancel(); } catch (_) {}
      if (ct.startsWith("video/")) return { t: "video", mime: ct.split(";")[0] };
      if (ct.startsWith("image/")) return { t: "image", mime: ct.split(";")[0] };
      if (ct.startsWith("audio/")) return { t: "voice", mime: ct.split(";")[0] };
      if (ct && ct !== "application/octet-stream" && r.ok) return { t: "file", mime: ct.split(";")[0] };
    } catch (_) {}
  }
  return { t: "file", mime: "" };
}
async function waMidia(cfg, fone, url, legenda, dica) {
  const w = cfgWa(cfg), cid = await confirmaChat(w, chatId(fone));
  if (!cid) return { ok: false, erro: "telefone inválido" };
  let t = tipoMidia(url), mimeSrv = "";
  const dm = String((dica && dica.mime) || "").toLowerCase();
  if (dm) { mimeSrv = dm.split(";")[0]; t = dm.startsWith("video/") ? "video" : dm.startsWith("image/") ? "image" : dm.startsWith("audio/") ? "voice" : "file"; }
  else if (t === "file" && !ext(url)) { const x = await tipoPeloServidor(url); t = x.t; mimeSrv = x.mime; }
  const endpoint = t === "image" ? "sendImage" : t === "video" ? "sendVideo" : t === "voice" ? "sendVoice" : "sendFile";
  // o WhatsApp só mostra como vídeo/foto/áudio de verdade quando recebe o tipo certo; vídeo e áudio passam pela conversão do WAHA (mp4/opus)
  const e = ext(url), MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/mp4", mp3: "audio/mpeg", ogg: "audio/ogg; codecs=opus", oga: "audio/ogg; codecs=opus", opus: "audio/ogg; codecs=opus", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", pdf: "application/pdf" };
  const nome = String((dica && dica.nome) || String(url).split("?")[0].split("/").pop() || "arquivo").replace(/-[A-Za-z0-9]{20,}(?=\.)/, "").slice(0, 80);
  const EXT = { "video/mp4": "mp4", "video/quicktime": "mov", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/ogg": "ogg" };
  const nomeF = !ext(nome) && EXT[mimeSrv] ? nome + "." + EXT[mimeSrv] : nome;
  const body = { session: w.sessao, chatId: cid, file: { url, mimetype: MIME[e] || mimeSrv || "application/octet-stream", filename: nomeF } };
  if (dica && dica.data) { delete body.file.url; body.file.data = dica.data; } // arquivo dentro do pedido (sem link; Blob suspenso desde 28/11/2026)
  if (t === "video") { body.file.mimetype = "video/mp4"; body.asNote = false; }
  if (t === "voice") { body.file.mimetype = "audio/ogg; codecs=opus"; body.convert = !/^(ogg|oga|opus)$/.test(e); }
  if (legenda && t !== "voice") body.caption = legenda;
  const manda = (ep, b) => fetch(`${w.url}/api/${ep}`, { method: "POST", headers: { "X-Api-Key": w.key, "Content-Type": "application/json" }, body: JSON.stringify(b) });
  // vídeo: MP4 comum vai direto (o conversor do WAHA trava em vídeo grande); se falhar, tenta convertendo; por último vai como arquivo
  const tentativas = t === "video" ? [[endpoint, { ...body, convert: !/^(mp4|m4v)$/.test(e) && mimeSrv !== "video/mp4" }], [endpoint, { ...body, convert: true }], ["sendFile", { ...body, convert: undefined, asNote: undefined }]] : [[endpoint, body]];
  let ult = "";
  for (const [ep, b] of tentativas) {
    const r = await manda(ep, b);
    if (r.status === 401) return { ok: false, erro: "whatsapp não autenticado (chave)" };
    if (r.ok) return { ok: true, via: ep !== endpoint ? "arquivo" : b.convert ? "convertido" : "direto" };
    ult = "falha mídia (" + r.status + ") " + (await r.text().catch(() => "")).slice(0, 120);
    if (r.status < 500 && r.status !== 422) break;
  }
  return { ok: false, erro: ult };
}

const ms = { segundos: 1e3, minutos: 6e4, horas: 36e5, dias: 864e5 };

// Caminha pelo fluxo a partir do gatilho e envia. opts: {teste, cfgWaha, maxEspera, onPasso}
async function rodaFluxo(auto, contato, opts) {
  opts = opts || {};
  const cfgWaha = opts.cfgWaha || {};
  const flow = (auto && auto.flow) || {};
  const nodes = flow.nodes || [], edges = flow.edges || [];
  const porId = {}; nodes.forEach(n => porId[n.id] = n);
  const passos = [];
  const reg = (tipo, det) => { passos.push(Object.assign({ tipo }, det || {})); if (opts.onPasso) try { opts.onPasso(passos[passos.length - 1]); } catch (_) {} };
  const prox = (id, saida) => {
    const es = edges.filter(e => e.from === id);
    if (saida) { const m = es.find(e => (e.saida || "") === saida); if (m) return m.to; }
    const s = es.find(e => !e.saida || e.saida === "sucesso" || e.saida === "principal" || e.saida === "sim");
    return s ? s.to : (es[0] ? es[0].to : null);
  };

  let atual = nodes.find(n => n.tipo === "gatilho");
  if (!atual) { reg("erro", { msg: "sem gatilho" }); return { ok: false, passos }; }
  let id = atual.id, guarda = 0, enviados = 0;

  while (id && guarda++ < 200) {
    const n = porId[id]; if (!n) break;
    const cfg = n.cfg || {};
    if (n.tipo === "gatilho") { id = prox(id); continue; }
    if (n.tipo === "fim") { reg("fim", {}); break; }
    if (n.tipo === "espera") {
      const unidade = cfg.unidade || "dias", qtd = +cfg.qtd || 0;
      const espMs = qtd * (ms[unidade] || ms.dias);
      if (opts.teste) { reg("espera", { pulada: true, qtd, unidade }); id = prox(id); continue; }
      // em produção a espera é agendada pela fila (não bloqueia aqui)
      reg("espera", { agenda: espMs, qtd, unidade });
      return { ok: true, passos, enviados, agendar: { to: prox(id), em: Date.now() + espMs } };
    }
    if (n.tipo === "mensagem") {
      const mt = cfg.mtipo || "texto";
      let r;
      if (mt === "anexo" || mt === "audio") {
        const url = vars(cfg.midia || cfg.texto, contato);
        r = await waMidia(cfgWaha, contato.telefone, url, mt === "anexo" ? vars(cfg.texto, contato) : "");
      } else if (mt === "dinamico") {
        const url = vars(cfg.texto, contato);
        r = /^https?:\/\//.test(url) ? await waMidia(cfgWaha, contato.telefone, url, "") : await waTexto(cfgWaha, contato.telefone, url);
      } else {
        // texto que é só o link de uma foto/vídeo/áudio: manda a mídia de verdade (não o link)
        const tx = vars(cfg.texto, contato).trim();
        r = /^https?:\/\/\S+$/.test(tx) && tipoMidia(tx) !== "file" ? await waMidia(cfgWaha, contato.telefone, tx, "") : await waTexto(cfgWaha, contato.telefone, tx);
      }
      if (r.ok) enviados++;
      reg("mensagem", { ok: r.ok, erro: r.erro, titulo: cfg.titulo || "", preview: vars(cfg.texto || "", contato).slice(0, 80) });
      if (!r.ok && !opts.teste) return { ok: false, passos, enviados, erro: r.erro };
      id = prox(id, r.ok ? "sucesso" : "erro") || prox(id);
      continue;
    }
    if (n.tipo === "condicao") {
      // avaliação simples: no teste segue "sim"; em produção decide por campos do contato
      let ok = true;
      const alvo = cfg.alvo || cfg.lista || "", tipo = cfg.ctipo || cfg.sub || "";
      if (tipo === "comprou" || tipo === "compra") ok = !!contato.comprador;
      else if (tipo === "em_lista") ok = (contato.tags || []).includes(alvo);
      else if (tipo === "valor_maior") ok = (+contato.gasto || 0) > (+cfg.valor || 0);
      reg("condicao", { resultado: ok ? "sim" : "nao" });
      id = prox(id, ok ? "sim" : "nao") || prox(id);
      continue;
    }
    if (n.tipo === "randomizador") {
      const r = Math.random() < 0.5 ? "a" : "b"; reg("randomizador", { ramo: r }); id = prox(id, r) || prox(id); continue;
    }
    // acao / ia / api / codigo: no teste apenas registra e segue
    reg(n.tipo, { titulo: cfg.titulo || "", nota: "executado (simulado)" });
    id = prox(id, "sucesso") || prox(id);
  }
  return { ok: true, passos, enviados };
}

module.exports = { digitando, rodaFluxo, waTexto, waMidia, vars, chatId, cfgWa };

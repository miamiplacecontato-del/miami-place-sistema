"use strict";
// GROQ — reserva (e "tarefas simples") da IA da DIANA. Grátis, rápido, API no formato da OpenAI.
// Divisão combinada com o Paulo (24/11/2026):
//   • Gemini = o mais inteligente / o único que ASSISTE vídeo, vê imagem e pesquisa no Google → tarefas complexas.
//   • Groq   = tarefas simples (direto) + RESERVA de tudo quando a cota do Gemini acaba.
//     forte  = openai/gpt-oss-120b (raciocina bem) · rapido = openai/gpt-oss-20b · audio = whisper-large-v3-turbo
// Recebe o pedido no formato do Gemini e devolve no formato do Gemini (quem chama não precisa mudar).
const BASE = "https://api.groq.com/openai/v1", MOD = { forte: "openai/gpt-oss-120b", rapido: "openai/gpt-oss-20b" };
const tem = () => !!String(process.env.GROQ_API_KEY || "").trim();
const hdr = () => ({ Authorization: "Bearer " + String(process.env.GROQ_API_KEY || "").trim() });

// áudio → texto (Whisper)
async function transcreve(buf, mime) {
  const fd = new FormData(), ext = /mpeg|mp3/.test(mime || "") ? "mp3" : /mp4|m4a|aac/.test(mime || "") ? "m4a" : /wav/.test(mime || "") ? "wav" : "ogg";
  fd.append("file", new Blob([buf], { type: mime || "audio/ogg" }), "audio." + ext); fd.append("model", "whisper-large-v3-turbo"); fd.append("language", "pt"); fd.append("response_format", "json");
  const r = await fetch(BASE + "/audio/transcriptions", { method: "POST", headers: hdr(), body: fd, signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error("Groq áudio: " + ((j.error && j.error.message) || r.status)); return String(j.text || "").trim();
}

// pedido no formato Gemini → Groq → resposta no formato Gemini. o.nivel = "forte" | "rapido"
async function comoGemini(corpo, o = {}) {
  if (!tem()) throw new Error("sem chave do Groq");
  if (corpo.tools && corpo.tools.length) throw new Error("o Groq não pesquisa no Google (só o Gemini)");
  const sis = ((corpo.systemInstruction && corpo.systemInstruction.parts) || []).map(p => p.text || "").join("\n");
  let txt = "", semMidia = false, nAud = 0;
  for (const c of corpo.contents || []) for (const p of c.parts || []) {
    if (p.text) { txt += (txt ? "\n" : "") + p.text; continue; }
    const d = p.inline_data || p.inlineData; if (!d) continue;
    if (/^audio\//.test(d.mime_type || d.mimeType || "")) { nAud++; try { txt += `\n(transcrição do áudio: "${await transcreve(Buffer.from(d.data, "base64"), d.mime_type || d.mimeType)}")`; } catch (e) { txt += "\n(áudio sem transcrição)"; } }
    else semMidia = true; // vídeo/imagem: o Groq não vê — quem chama fica sabendo por j._semMidia
  }
  const gc = corpo.generationConfig || {}, esquema = gc.responseSchema;
  const msgs = [];
  if (sis || esquema) msgs.push({ role: "system", content: (sis || "") + (esquema ? `\n\nResponda SOMENTE com um JSON válido que siga exatamente este esquema (todos os campos "required" presentes):\n${JSON.stringify(esquema)}` : "") });
  msgs.push({ role: "user", content: txt.slice(-90000) + (semMidia ? "\n\n(Atenção: a imagem/vídeo do post NÃO está disponível para você — use só o texto.)" : "") });
  const modelo = MOD[o.nivel] || MOD.forte, pede = async (m, curto, solto) => {
    const body = { model: m, messages: curto ? [msgs[0], { role: "user", content: msgs[msgs.length - 1].content.slice(-12000) }].filter(Boolean) : msgs, temperature: solto ? 0.2 : gc.temperature ?? 0.4, max_completion_tokens: esquema ? 3500 : 8000 }; // plano grátis conta a resposta máxima no limite por minuto
    if (!solto && (esquema || /json/i.test(gc.responseMimeType || ""))) body.response_format = { type: "json_object" };
    const r = await fetch(BASE + "/chat/completions", { method: "POST", headers: { ...hdr(), "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
    const j = await r.json().catch(() => ({})); return { r, j };
  };
  let { r, j } = await pede(modelo);
  if (r.status === 413 || (r.status === 429 && /token|TPM|too large/i.test(JSON.stringify(j)))) ({ r, j } = await pede(modelo, true)); // conversa grande demais: manda o final
  if (!r.ok && o.nivel !== "rapido" && r.status === 429) ({ r, j } = await pede(MOD.rapido, true));   // limite do modelo forte: tenta o rápido
  // o Groq recusou o JSON que o próprio modelo gerou: tenta de novo sem a trava de formato e recorta o { ... }
  if (r.status === 400 && /validate JSON|json_validate/i.test(JSON.stringify(j))) ({ r, j } = await pede(modelo, false, true));
  if (!r.ok) throw new Error("Groq: " + ((j.error && j.error.message) || "HTTP " + r.status).slice(0, 400));
  let out = String(((j.choices || [])[0] || {}).message ? j.choices[0].message.content || "" : "").replace(/^```(json)?\s*|\s*```$/g, "");
  if (esquema && out.trim()[0] !== "{") { const a = out.indexOf("{"), b = out.lastIndexOf("}"); if (a >= 0 && b > a) out = out.slice(a, b + 1); }
  return { candidates: [{ content: { parts: [{ text: out }] } }], _modelo: "groq/" + (j.model || modelo), _semMidia: semMidia, _audios: nAud };
}
module.exports = { tem, comoGemini, transcreve, MOD };

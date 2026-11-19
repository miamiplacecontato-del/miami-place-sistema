// Avisos de venda no iPhone.
// GET  ?op=key                 → chave pública para o aparelho se inscrever
// GET  ?op=hist                → últimos avisos + quando o servidor conferiu as vendas pela última vez
// POST {op:"subscribe", sub, prefs, nome} · {op:"prefs", endpoint, prefs} · {op:"unsubscribe", endpoint}
// POST {op:"test", endpoint}   → manda um aviso de teste para este aparelho
// POST {op:"check"}            → confere as vendas de hoje no Mercado Fone e avisa as novas.
//                                Chamado a cada minuto pela automação do n8n (Bearer API_TOKEN) e pelo app quando está aberto.
const crypto = require("crypto");
const { send, readBody, requireAuth, store } = require("./_lib");
const { sendPush, vapidKeys } = require("./_push");
const mcp = require("./tool");

const TZ = "America/Sao_Paulo";
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const subId = endpoint => crypto.createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 24);
const brl = n => "R$ " + Math.round(n).toLocaleString("pt-BR");
const VEND = { "LUIZ GUILHERME": "Luiz", LIVIA: "Lívia", PAULO: "Paulo", CESAR: "César", CAMILA: "Camila", LOJA: "Loja" };
const primeiro = s => { const w = String(s || "").trim().split(/\s+/)[0] || ""; return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""; };
// as respostas do DataCrazy vêm embrulhadas [{type:"text", text:"{...}"}]
const parse = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); if (i < 0) return {}; p = JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text" && typeof p.text === "string") return parse(p.text); return p || {}; };

// Vendas finalizadas de hoje, uma por código de venda
async function vendasDeHoje() {
  const c = mcp.cfg("MERCADO_FONE");
  if (!c) throw Object.assign(new Error("Mercado Fone não configurado"), { code: "server_not_connected" });
  const s = await mcp.session(c);
  const d = hoje();
  const p = parse(await s.call("Consultar_Venda_Detalhe", { dataVendaInicial: d, dataVendaFinal: d }));
  const g = {};
  for (const x of (p && p.data && p.data.itens) || []) {
    if (x.statusVenda !== "concluido") continue;
    const v = g[x.vendaId] || (g[x.vendaId] = { vid: String(x.vendaId), quando: x.dataVenda, valor: 0, iphones: [], outros: 0, vend: x.vendedorNome, cli: x.clienteNome });
    const q = +x.quantidade || 1, brinde = (+x.valorTotal || 0) <= 0.009 && (+x.desconto || 0) > 0;
    if (brinde) continue;
    v.valor += (+x.valorCliente || +x.valor || 0) * q;
    if (String(x.tipoProdutoDescricao).toUpperCase() === "IPHONE") v.iphones.push(((x.aparelhoDescricao || "iPhone") + " " + (x.gbDescricao || "")).trim());
    else v.outros += q;
  }
  // forma de pagamento: o fluxo de caixa traz as últimas linhas, com o código da venda na observação
  try {
    const f = parse(await s.call("Consultar_FluxoCaixa", { input: JSON.stringify({ page: 1, limit: 1000 }) }));
    for (const l of (f && f.data && f.data.itens) || []) {
      const m = /Venda #(\d+)/.exec(l.observacao || ""); const v = m && g[m[1]]; if (!v) continue;
      const fp = String(l.formaPagamentoDescricao || "").toUpperCase(), val = +l.valor || 0;
      v.pag = v.pag || { dinheiro: 0, cartao: 0, troca: 0 };
      if (fp.includes("APARELHO")) v.pag.troca += val; else if (fp.includes("PIX") || fp.includes("DINHEIRO")) v.pag.dinheiro += val; else v.pag.cartao += val;
    }
  } catch (_) {}
  return Object.values(g);
}

function aviso(v) {
  const oque = v.iphones.length ? v.iphones.join(" + ") + (v.outros ? ` + ${v.outros} acessório${v.outros > 1 ? "s" : ""}` : "") : `${v.outros || 1} acessório${v.outros > 1 ? "s" : ""}`;
  const quem = [VEND[String(v.vend).toUpperCase()] || primeiro(v.vend), /consumidor/i.test(v.cli || "") ? "" : primeiro(v.cli)].filter(Boolean).join(" · ");
  const p = v.pag, formas = p ? [p.dinheiro > 0 && "PIX/dinheiro", p.cartao > 0 && "cartão", p.troca > 0 && "troca"].filter(Boolean).join(" + ") : "";
  const soDinheiro = !!p && p.dinheiro > 0 && !p.cartao && !p.troca;
  return { title: `${soDinheiro ? "🟢" : "💰"} Venda de ${brl(v.valor)}${soDinheiro ? " no PIX" : ""}`, body: oque + (quem ? " · " + quem : "") + (formas ? " · " + formas : ""), tag: "venda-" + v.vid, url: "/#caixa", vid: v.vid, valor: v.valor, iph: v.iphones.length > 0, pix: soDinheiro, tipo: "venda" };
}
const quer = (prefs, a) => !(prefs && ((prefs.modo === "iphone" && !a.iph) || (+prefs.minimo > 0 && a.valor < +prefs.minimo)));

async function mandar(db, a, filtrar) {
  const subs = await db.hgetall("p:subs");
  let ok = 0;
  await Promise.all(Object.entries(subs).map(async ([id, raw]) => {
    const s = JSON.parse(raw);
    if (filtrar && !filtrar(s)) return;
    try {
      const st = await sendPush(s.sub, a);
      if (st === 404 || st === 410) await db.hdel("p:subs", id); else if (st < 300) ok++;
    } catch (_) {}
  }));
  return ok;
}

// Clientes esperando resposta no WhatsApp (DataCrazy): avisa cada mensagem nova uma vez
async function mensagensNovas(db, agora) {
  const c = mcp.cfg("DATACRAZY"); if (!c) return { msgs: 0 };
  const s = await mcp.session(c);
  const r = parse(await s.call("DATACRAZY_conversation_list", { status: "waiting", limit: 40 }));
  const lista = (r && r.data) || [];
  const vistas = await db.hgetall("p:conv"), iniciado = await db.hget("p:meta", "convIniciado");
  let avisadas = 0;
  for (const cv of lista) {
    const quando = String(cv.lastMessageDate || ""); if (!quando || vistas[cv.id] === quando) continue;
    await db.hset("p:conv", cv.id, quando);
    if (!iniciado || agora - Date.parse(quando) > 30 * 60000) continue; // primeira vez só marca; nada com mais de 30 min
    const quem = (cv.attendants || []).map(a => a.name).filter(Boolean).join(", ");
    const txt = String(cv.lastMessageBody || "").trim();
    const a = { title: "💬 " + (cv.contactName || cv.name || "Cliente"), body: (txt ? '"' + txt.slice(0, 110) + '"' : "🎤 áudio ou anexo") + (quem ? " · " + quem : ""), tag: "msg-" + cv.id, url: "/#crm", tipo: "msg", lead: cv.leadId || null };
    await db.hset("p:hist", "msg-" + cv.id + "-" + quando, JSON.stringify({ em: agora, title: a.title, body: a.body, tipo: "msg" }));
    avisadas += await mandar(db, a, sb => !(sb.prefs && sb.prefs.msgs === false));
  }
  if (!iniciado) await db.hset("p:meta", "convIniciado", String(agora));
  // limpeza: conversas que já não estão esperando
  const atuais = new Set(lista.map(x => x.id));
  for (const k of Object.keys(vistas)) if (!atuais.has(k)) await db.hdel("p:conv", k);
  return { msgs: avisadas };
}

async function conferir(db) {
  const agora = Date.now();
  const trava = +(await db.hget("p:meta", "trava")) || 0;
  if (agora - trava < 40000) return { ocupado: true };
  await db.hset("p:meta", "trava", String(agora));
  try {
    const vendas = await vendasDeHoje();
    const vistas = await db.hgetall("p:vistas");
    const iniciado = await db.hget("p:meta", "iniciado");
    let novas = 0, avisadas = 0;
    for (const v of vendas) {
      if (vistas[v.vid]) continue;
      novas++;
      await db.hset("p:vistas", v.vid, String(agora));
      const t = Date.parse(String(v.quando).replace(" ", "T") + "-03:00");
      // Na primeira vez só marca o que já existe; depois, só avisa venda das últimas 3 horas (evita enxurrada se a automação ficar parada)
      if (!iniciado || !(agora - t < 3 * 3600e3)) continue;
      const a = aviso(v);
      await db.hset("p:hist", v.vid, JSON.stringify({ em: agora, title: a.title, body: a.body, tipo: "venda" }));
      avisadas += await mandar(db, a, s => quer(s.prefs, a));
    }
    if (!iniciado) await db.hset("p:meta", "iniciado", String(agora));
    // limpeza: vendas vistas há mais de 4 dias e histórico além de 60 avisos
    for (const [k, ts] of Object.entries(vistas)) if (agora - +ts > 4 * 864e5) await db.hdel("p:vistas", k);
    const hist = Object.entries(await db.hgetall("p:hist")).sort((x, y) => JSON.parse(y[1]).em - JSON.parse(x[1]).em);
    for (const [k] of hist.slice(60)) await db.hdel("p:hist", k);
    await db.hset("p:meta", "ultima", JSON.stringify({ em: agora, ok: true, vendas: vendas.length, novas }));
    let m = { msgs: 0 }; try { m = await mensagensNovas(db, agora); } catch (_) {}
    return { vendasHoje: vendas.length, novas, avisadas, primeiraVez: !iniciado, mensagensAvisadas: m.msgs };
  } catch (e) {
    await db.hset("p:meta", "ultima", JSON.stringify({ em: agora, ok: false, erro: String(e.message || e).slice(0, 200) }));
    throw e;
  } finally {
    await db.hset("p:meta", "trava", "0");
  }
}

// aviso do próprio sistema (falha da cópia, da atualização, do envio ao Meta): vai para todos os aparelhos com notificação ligada
async function alerta(db, title, body) { const a = { title, body, tag: "alerta-" + Date.now(), tipo: "alerta" }; await db.hset("p:hist", "alerta-" + Date.now(), JSON.stringify({ em: Date.now(), title, body, tipo: "alerta" })).catch(() => {}); return mandar(db, a); }
module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  const db = store();
  if (!db) return send(res, 500, { error: { code: "not_configured", message: "Banco não configurado (conecte o Upstash Redis no projeto da Vercel)." } });
  const keys = vapidKeys();
  try {
    if (req.method === "GET") {
      const op = new URL(req.url, "http://x").searchParams.get("op");
      if (op === "key") return send(res, 200, { key: keys ? keys.pub : null });
      if (op === "hist") {
        const hist = Object.values(await db.hgetall("p:hist")).map(s => JSON.parse(s)).sort((a, b) => b.em - a.em).slice(0, 40);
        const ultima = await db.hget("p:meta", "ultima");
        const subs = Object.keys(await db.hgetall("p:subs")).length;
        return send(res, 200, { hist, ultima: ultima ? JSON.parse(ultima) : null, aparelhos: subs, pronto: !!keys });
      }
      return send(res, 400, { error: { code: "bad_op", message: "op desconhecida" } });
    }
    const b = await readBody(req).catch(() => ({}));
    if (b.op === "check") return send(res, 200, await conferir(db));
    if (!keys) return send(res, 500, { error: { code: "not_configured", message: "Chaves de notificação (VAPID) não configuradas." } });
    if (b.op === "subscribe") {
      if (!b.sub || !b.sub.endpoint || !b.sub.keys) return send(res, 400, { error: { code: "bad_sub", message: "Inscrição inválida" } });
      await db.hset("p:subs", subId(b.sub.endpoint), JSON.stringify({ sub: b.sub, prefs: b.prefs || { modo: "todas", minimo: 0 }, nome: String(b.nome || "").slice(0, 40), em: Date.now() }));
      return send(res, 200, { ok: true });
    }
    // teste para todos os aparelhos inscritos (sem endpoint)
    if (b.op === "test" && !b.endpoint) {
      const a = { title: "💰 Venda de R$ 7.199 no PIX", body: "Teste · iPhone 17 Pro 256GB Cosmic Orange · Luiz", tag: "teste-todos", url: "/#notif", tipo: "teste", pix: true };
      const n = await mandar(db, a);
      await db.hset("p:hist", "teste-" + Date.now(), JSON.stringify({ em: Date.now(), title: a.title, body: a.body, tipo: "teste" }));
      return send(res, 200, { enviados: n });
    }
    const id = subId(b.endpoint), cur = await db.hget("p:subs", id);
    if (b.op === "unsubscribe") { await db.hdel("p:subs", id); return send(res, 200, { ok: true }); }
    if (!cur) return send(res, 404, { error: { code: "not_subscribed", message: "Este aparelho não está inscrito." } });
    if (b.op === "prefs") { const s = JSON.parse(cur); s.prefs = b.prefs || s.prefs; await db.hset("p:subs", id, JSON.stringify(s)); return send(res, 200, { ok: true }); }
    if (b.op === "test") {
      const a = { title: "💰 Venda de R$ 8.399", body: "Teste · iPhone 17 Pro 256GB · Lívia", tag: "teste", url: "/#notif", tipo: "teste" };
      const st = await sendPush(JSON.parse(cur).sub, a);
      if (st === 404 || st === 410) { await db.hdel("p:subs", id); return send(res, 410, { error: { code: "gone", message: "A inscrição deste aparelho expirou. Ative de novo." } }); }
      await db.hset("p:hist", "teste-" + Date.now(), JSON.stringify({ em: Date.now(), title: a.title, body: a.body, tipo: "teste" }));
      return send(res, st < 300 ? 200 : 502, st < 300 ? { ok: true } : { error: { code: "push_failed", message: "O servidor da Apple recusou (HTTP " + st + ")." } });
    }
    return send(res, 400, { error: { code: "bad_op", message: "op desconhecida" } });
  } catch (e) {
    return send(res, 500, { error: { code: e.code || "erro", message: String(e.message || e).slice(0, 300) } });
  }
};

module.exports.alerta = alerta;

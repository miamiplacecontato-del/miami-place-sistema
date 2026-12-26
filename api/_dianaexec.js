// DIANA — motor que roda as automações no formato do DataCrazy (os blocos originais, sem perder nada)
// Cada cliente que entra numa automação vira uma "execução" guardada no banco (public.diana_exec):
// manda as mensagens em sequência (texto, áudio, vídeo, foto, arquivo, pausas), espera (segundos a dias,
// ou só no horário comercial), espera a resposta dos botões, testa etiquetas/campos, põe e tira etiquetas,
// move no funil, comenta, chama APIs. Os gatilhos: manual, etiqueta adicionada, mensagem recebida,
// negócio criado/entrou na etapa/ganho (venda no Miami Phone), aniversário e webhook.
const { store } = require("./_lib");
const motor = require("./_dianamotor");
const { conecta } = require("./_mensagens");

const ESQ = `create table if not exists public.diana_exec (id bigserial primary key, auto_id text not null, auto_nome text, tel text not null, nome text, bloco text, status text not null default 'pronto',
  acordar_em timestamptz default now(), aguarda jsonb, dados jsonb default '{}'::jsonb, log jsonb default '[]'::jsonb, origem text, criado_em timestamptz default now(), atualizado_em timestamptz default now());
create index if not exists diana_exec_fila on public.diana_exec (status, acordar_em);
create index if not exists diana_exec_tel on public.diana_exec (tel, status);
create index if not exists diana_exec_auto on public.diana_exec (auto_id, criado_em desc);
alter table public.diana_exec enable row level security;
create table if not exists public.diana_contato (tel text primary key, nome text, tags jsonb default '[]'::jsonb, funil text, etapa text, campos jsonb default '{}'::jsonb, notas jsonb default '[]'::jsonb, atualizado_em timestamptz default now());
alter table public.diana_contato enable row level security;`;
let esq = false;
async function pg(f) {
  const k = await conecta();
  try { if (!esq) { await k.query(ESQ); await k.query("revoke all on public.diana_exec, public.diana_contato from anon, authenticated").catch(() => {}); esq = true; } return await f(k); }
  finally { await k.end().catch(() => {}); }
}
const dorme = ms => new Promise(r => setTimeout(r, process.env.DIANA_RAPIDO ? 0 : ms));
const tel55 = t => { let d = String(t || "").replace(/\D/g, ""); if (!d) return ""; if (d.length <= 11) d = "55" + d; return d; };
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const tagsDe = o => ((o && o.resolvedReferences && o.resolvedReferences.tags) || []).map(t => t.name).filter(Boolean);
const etapaDe = o => ((o && o.resolvedReferences && o.resolvedReferences.stages) || [])[0] || null;

async function autosAtivas(db) {
  const h = (await db.hgetall("diana:autos").catch(() => ({}))) || {};
  return Object.values(h).map(v => { try { return JSON.parse(v); } catch { return null; } }).filter(a => a && a.dc && Array.isArray(a.dc.blocks));
}
async function autoPorId(db, id) { try { return JSON.parse(await db.hget("diana:autos", String(id)) || "null"); } catch { return null; } }

// ---------- contato (etiquetas, funil, campos) ----------
async function contato(k, tel, nome) {
  const r = (await k.query("select * from public.diana_contato where tel=$1", [tel])).rows[0];
  if (r) { if (nome && !r.nome) { r.nome = nome; await k.query("update public.diana_contato set nome=$2 where tel=$1", [tel, nome]); } r._existia = true; return r; }
  let nm = nome || null;
  if (!nm) { try { nm = (await k.query("select nome from public.clientes where right(regexp_replace(coalesce(telefone,''),'\\D','','g'),8)=right($1,8) limit 1", [tel])).rows[0]?.nome || null; } catch (_) {} }
  await k.query("insert into public.diana_contato (tel, nome) values ($1,$2) on conflict (tel) do nothing", [tel, nm]);
  return { tel, nome: nm, tags: [], funil: null, etapa: null, campos: {}, notas: [], _existia: false };
}
async function salvaContato(k, c) {
  await k.query("update public.diana_contato set nome=$2, tags=$3, funil=$4, etapa=$5, campos=$6, notas=$7, atualizado_em=now() where tel=$1",
    [c.tel, c.nome, JSON.stringify([...new Set(c.tags || [])]), c.funil, c.etapa, JSON.stringify(c.campos || {}), JSON.stringify((c.notas || []).slice(-50))]);
}

// ---------- variáveis: {leadFirstName}, {Nome do lead|leadName}, {body|[Purchase-2]body} ----------
function valor(chave, c, e) {
  const nome = String(c.nome || (e && e.nome) || "").trim(), p0 = nome.split(/\s+/)[0] || "", pri = p0 ? p0[0].toUpperCase() + p0.slice(1).toLowerCase() : "";
  const k = String(chave).trim(), kk = k.replace(/^\[[^\]]*\]/, "").toLowerCase();
  const m = { leadname: nome, name: nome, nome: nome, leadfirstname: pri, firstname: pri, primeiro_nome: pri, primeironome: pri, leadphone: c.tel, phone: c.tel, telefone: c.tel,
    leademail: (c.campos || {}).email || "", email: (c.campos || {}).email || "", businessname: nome, loja: "Miami Place", empresa: "Miami Place" };
  const ds = (e && e.dados && e.dados.ds) || {}, mds = /^\[([^\]]+)\](.*)$/.exec(k);
  if (!(mds && ds[mds[1]] != null) && m[kk] != null) return m[kk];
  if (mds) { let v = ds[mds[1]]; for (const p of mds[2].split(".").filter(Boolean)) v = v == null ? v : v[p]; if (v != null) return typeof v === "object" ? JSON.stringify(v) : String(v); }
  if ((c.campos || {})[k] != null) return String(c.campos[k]);
  return null;
}
function vars(t, c, e) {
  return String(t || "").replace(/\{([^{}]+)\}/g, (all, dentro) => { const ch = dentro.includes("|") ? dentro.split("|").pop() : dentro; const v = valor(ch, c, e); return v == null ? (/^lead|^business|^\[/i.test(ch) ? "" : all) : v; })
    .replace(/^(\s*[A-Za-zÀ-ú]+),(?=\S)/, "$1, ");
}
// campo de uma mensagem recebida: "[Message-1]key.contextInfo.externalAdReply.sourceUrl"
function campoMsg(param, e) {
  const p = String(param || "").replace(/^\[[^\]]*\]/, ""), raiz = (e.dados && e.dados.msg) || {};
  const tenta = [raiz, raiz._data || {}, (raiz._data || {}).message || {}];
  for (const r of tenta) { let v = r; for (const s of p.split(".").filter(Boolean)) { v = v == null ? v : (v[s] !== undefined ? v[s] : v[s[0].toLowerCase() + s.slice(1)]); } if (v != null && v !== "") return typeof v === "object" ? JSON.stringify(v) : String(v); }
  if (/sourceurl/i.test(p)) { const s = JSON.stringify(raiz); const m = s.match(/"source_?url"\s*:\s*"([^"]+)"/i); if (m) return m[1]; }
  if (/rawMessage|body|text/i.test(p)) return String(raiz.body || "");
  return "";
}
function avalia(cd, c, e) {
  const o = cd.options || {};
  if (cd.name === "lead-has-tag-condition") { const want = tagsDe(o).map(norm), tem = (c.tags || []).map(norm); return want.some(t => tem.includes(t)); }
  if (cd.name === "field-contains-condition") return norm(campoMsg(o.parameter, e)).includes(norm(o.contains));
  if (cd.name === "field-has-value-condition") return !!campoMsg(o.parameter, e);
  if (cd.name === "lead-exists-condition") return !!c._existia;
  return false;
}
// operação de campo: preenche nome, e-mail e campos do contato (ou de uma fonte de dados) com o que veio do gatilho
function campos(ops, c, e, L) {
  for (const op of ops || []) {
    const o = op.options || {};
    if (op.name === "parse-phone-field-operation") { let t = String(vars(o.phone || "", c, e)).replace(/\D/g, ""); if (t && t.length <= 11) t = "55" + t; e.dados = e.dados || {}; e.dados.ds = { ...(e.dados.ds || {}), [o.datasourceName || "phone-1"]: { phone: t } }; L && L("campo", "telefone tratado: " + t); continue; }
    if (op.name !== "set-field-operation") { L && L("campo", op.name); continue; }
    const v = String(vars(o.value || "", c, e)).trim(), p = String(o.parameter || ""); if (!v || /^\{.*\}$/.test(v)) continue;
    c.campos = c.campos || {};
    if (/^leadName$/i.test(p)) c.nome = v;
    else if (/^leadPhone$/i.test(p)) c.campos.telefone = v;
    else if (/^leadEmail$/i.test(p)) c.campos.email = v;
    else { const m = /^additional-field\[(.+)\]$/.exec(p), d = /^\[([^\]]+)\](.+)$/.exec(p); if (m) c.campos[m[1]] = v; else if (d) { e.dados = e.dados || {}; e.dados.ds = { ...(e.dados.ds || {}), [d[1]]: { ...((e.dados.ds || {})[d[1]] || {}), [d[2]]: v } }; } else c.campos[p] = v; }
    L && L("campo", (CAMPO[p] || p.replace(/^additional-field\[(.+)\]$/, "$1")) + " = " + v.slice(0, 60));
  }
}
const CAMPO = { leadName: "nome", leadPhone: "telefone", leadEmail: "e-mail" };
// webhook (página, formulário): acha telefone e nome no corpo e coloca a pessoa na automação
function chaveGancho(id) { return require("crypto").createHash("sha256").update(String(process.env.API_TOKEN || process.env.APP_PASSWORD || "diana") + "|gancho|" + id).digest("hex").slice(0, 24); }
async function gancho(autoId, chave, corpo, teste) {
  const db = store(); const a = await autoPorId(db, autoId); if (!a || !a.dc) throw new Error("Automação não encontrada.");
  if (chave !== chaveGancho(a.id)) { const x = new Error("chave inválida"); x.status = 401; throw x; }
  const tb = a.dc.blocks.find(b => b.type === "trigger"), tg = ((tb && tb.options.triggers) || []).find(t => t.name === "json-http-request-trigger");
  if (!tg) throw new Error("Essa automação não começa por webhook.");
  const ds = { [(tg.options || {}).datasourceName || "Api-request-1"]: corpo || {} }, e = { dados: { ds } }, c = { tel: "", nome: "", campos: {} };
  for (const b of a.dc.blocks) if (b.type === "field-operation") campos(b.options.fieldOperations, c, e);
  const plano = x => { const f = {}; const anda = (o, p) => { if (o && typeof o === "object") for (const k in o) anda(o[k], p ? p + "." + k : k); else f[p.toLowerCase()] = o; }; anda(x, ""); return f; }, P = plano(corpo);
  const pega = re => { for (const k in P) if (re.test(k.split(".").pop()) && P[k] != null && String(P[k]).trim()) return String(P[k]).trim(); return ""; };
  const tel = tel55(c.campos.telefone || pega(/^(telefone|phone|whatsapp|celular|fone|tel)$/)), nome = c.nome || pega(/^(nome|name|fullname|nome_completo)$/);
  if (!tel) throw new Error("Não achei o telefone no que a página mandou.");
  const r = await pg(k => dispara(k, db, { tipo: "webhook" }, { tel, nome }, { soId: a.id, forcaId: teste ? a.id : null, teste: !!teste, dados: { ds } }));
  if (r.some(x => x.exec)) await cutuca(); return { ok: true, tel, nome, disparou: r, ativa: !!a.ativo };
}

// espera "só no horário": 12:30Z–01:00Z = 9h30 às 22h (Brasília), nos dias marcados (0 = domingo)
function proximoHorario(op) {
  const hm = s => { const d = new Date(s); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const ini = hm(op.startTime), fim = hm(op.endTime), dias = Array.isArray(op.daysOfWeek) && op.daysOfWeek.length ? op.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
  const dentro = (min, dow) => dias.includes(dow) && (ini <= fim ? min >= ini && min < fim : min >= ini || min < fim);
  let t = Math.ceil(Date.now() / 60000) * 60000;
  for (let i = 0; i < 8 * 24 * 60; i += 5) { const d = new Date(t + i * 60000); const brt = new Date(d.getTime() - 3 * 3600e3); if (dentro(d.getUTCHours() * 60 + d.getUTCMinutes(), brt.getUTCDay())) return i === 0 ? 0 : t + i * 60000; }
  return 0;
}
function msDelay(b) {
  const o = b.options || {};
  if (b.type === "wait") return (+o.amount || 0) * ({ seconds: 1e3, minutes: 6e4, hours: 36e5, days: 864e5, weeks: 7 * 864e5, months: 30 * 864e5 }[o.unit] || 864e5);
  const d = o.delay || {}, op = d.options || {};
  if (d.name === "time-interval-delay") { const t = proximoHorario(op); return t ? t - Date.now() : 0; }
  return (+op.seconds || 0) * 1e3 + (+op.minutes || 0) * 6e4 + (+op.hours || 0) * 36e5 + (+op.days || 0) * 864e5 + (+op.weeks || 0) * 7 * 864e5 + (+op.months || 0) * 30 * 864e5;
}

// ---------- gatilhos ----------
function casaGatilho(t, ev) {
  const o = t.options || {};
  if (ev.tipo === "manual") return t.name === "manually-lead-trigger";
  if (ev.tipo === "tag") return t.name === "lead-tag-added-trigger" && tagsDe(o).map(norm).includes(norm(ev.tag));
  if (ev.tipo === "msg") { if (t.name !== "message-received-trigger") return false; const kw = (o.keywords || []).map(norm).filter(Boolean), tx = norm(ev.texto); if (!kw.length) return true; return o.type === "equals" ? kw.includes(tx) : kw.some(k => tx.includes(k) || k.includes(tx) && tx.length > 15); }
  if (ev.tipo === "etapa") { if (!/business-(entered|created)-trigger/.test(t.name)) return false; const s = etapaDe(o); return !!s && norm(s.name) === norm(ev.etapa); }
  if (ev.tipo === "ganho") return t.name === "business-won-trigger";
  if (ev.tipo === "aniver") return t.name === "lead-birthday-trigger";
  if (ev.tipo === "webhook") return t.name === "json-http-request-trigger";
  if (ev.tipo === "tagoff") return t.name === "lead-tag-removed-trigger" && tagsDe(o).map(norm).includes(norm(ev.tag));
  return false;
}
// coloca o contato nas automações ATIVAS cujo gatilho bate (não repete se ele já está rodando nela)
async function dispara(k, db, ev, ctt, extra) {
  const tel = tel55(ctt.tel); if (!tel) return [];
  const out = [];
  if (ev.tipo === "msg") { try { const r = (await k.query("select campos from public.diana_contato where tel=$1", [tel])).rows[0]; if (r && r.campos && r.campos.automacoes_off) return [{ pulou: "automações de chat desligadas para esse contato" }]; } catch (_) {} }
  for (const a of await autosAtivas(db)) {
    if (!a.ativo && !(extra && extra.forcaId === a.id)) continue;
    if (extra && extra.soId && extra.soId !== a.id) continue;
    const tb = a.dc.blocks.find(b => b.type === "trigger"); if (!tb) continue;
    if (!(tb.options.triggers || []).some(t => casaGatilho(t, ev))) continue;
    const ja = (await k.query("select 1 from public.diana_exec where auto_id=$1 and tel=$2 and status in ('pronto','rodando','resposta') limit 1", [a.id, tel])).rows.length;
    if (ja) { out.push({ auto: a.nome, pulou: "já está rodando" }); continue; }
    const r = await k.query("insert into public.diana_exec (auto_id, auto_nome, tel, nome, bloco, dados, origem) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [a.id, a.nome, tel, ctt.nome || null, tb.options.nextBlockId || null, JSON.stringify({ ...(extra && extra.dados || {}), teste: !!(extra && extra.teste) }), ev.tipo]);
    out.push({ auto: a.nome, exec: r.rows[0].id });
  }
  return out;
}

// ---------- apoio das ações novas (listas, outra automação, aviso no celular) ----------
const listasDe = o => (Array.isArray(o.lists) ? o.lists : String(o.lists || o.listName || "").split(",")).map(x => String(x.name || x).trim()).filter(Boolean);
async function entraEm(k, db, autoId, tel, nome, e) {
  const a = await autoPorId(db, autoId); if (!a || !a.dc) return "outra automação não encontrada";
  const tb = a.dc.blocks.find(b => b.type === "trigger");
  const ja = (await k.query("select 1 from public.diana_exec where auto_id=$1 and tel=$2 and status in ('pronto','rodando','resposta') limit 1", [a.id, tel])).rows.length;
  if (ja) return "já estava em " + a.nome;
  await k.query("insert into public.diana_exec (auto_id, auto_nome, tel, nome, bloco, dados, origem) values ($1,$2,$3,$4,$5,$6,'automacao')", [a.id, a.nome, tel, nome || null, tb && tb.options.nextBlockId, JSON.stringify({ teste: !!(e.dados && e.dados.teste) })]);
  return "colocado em " + a.nome;
}
async function avisaEquipe(db, title, body) {
  if (!db) return 0; const { sendPush } = require("./_push"); const subs = await db.hgetall("p:subs").catch(() => ({})) || {}; let ok = 0;
  await Promise.all(Object.entries(subs).map(async ([id, raw]) => { try { const st = await sendPush(JSON.parse(raw).sub, { title, body: String(body).slice(0, 180), tag: "diana-" + Date.now(), url: "/#crm" }); if (st === 404 || st === 410) await db.hdel("p:subs", id); else if (st < 300) ok++; } catch (_) {} }));
  return ok;
}

// ---------- anda uma execução até esperar / terminar ----------
async function anda(k, db, e, a, cfgW, ate) {
  const B = {}; a.dc.blocks.forEach(b => B[b.id] = b);
  const c = await contato(k, e.tel, e.nome); let id = e.bloco, guarda = 0; const log = [], teste = !!(e.dados && e.dados.teste);
  const L = (tipo, txt) => log.push({ em: Date.now(), tipo, txt: String(txt || "").slice(0, 200), b: id || undefined });
  const fecha = async (st, extra) => { await salvaContato(k, c); await k.query("update public.diana_exec set status=$2, bloco=$3, acordar_em=$4, aguarda=$5, dados=$6, log=(log || $7::jsonb), atualizado_em=now() where id=$1",
    [e.id, st, extra.bloco || null, extra.acordar || new Date(), extra.aguarda ? JSON.stringify(extra.aguarda) : null, JSON.stringify(e.dados || {}), JSON.stringify(log)]); return st; };
  const novasTags = [], novasEtapas = []; let pararAqui = false;
  try {
    while (id && guarda++ < 120) {
      if (Date.now() > ate) return await fecha("pronto", { bloco: id });
      const b = B[id]; if (!b) { L("erro", "bloco não encontrado"); break; }
      const o = b.options || {};
      if (b.type === "trigger") { id = o.nextBlockId; continue; }
      if (b.type === "chat") {
        // regras de envio (Fase 1): só no horário permitido e no máximo N blocos de mensagem por cliente por dia.
        // Não vale para resposta a mensagem do cliente (origem "msg") nem para teste.
        if (!teste && e.origem !== "msg" && db) {
          const rg = await regrasEnvio(db);
          if (rg.ligado) {
            const ag = brtAgora();
            if (ag.min < hmMin(rg.ini) || ag.min >= hmMin(rg.fim)) { L("espera", "fora do horário permitido (" + rg.ini + " às " + rg.fim + "), volta às " + rg.ini); return await fecha("pronto", { bloco: id, acordar: new Date(proximaAbertura(rg.ini)) }); }
            if (rg.maxDia > 0) {
              const raw = String((await db.hget("diana:envios", e.tel).catch(() => "")) || ""), [dd, nn] = raw.split(":"), n = dd === ag.dia ? (+nn || 0) : 0;
              if (n >= rg.maxDia) { L("espera", "limite de " + rg.maxDia + " envios por dia para esse cliente, volta amanhã às " + rg.ini); return await fecha("pronto", { bloco: id, acordar: new Date(proximaAbertura(rg.ini)) }); }
              await db.hset("diana:envios", e.tel, ag.dia + ":" + (n + 1));
            }
          }
        }
        let botoes = null, falhou = null;
        for (const m of o.messages || []) {
          const mo = m.options || {};
          if (m.name === "delay-message") { const s = Math.min(+mo.seconds || 0, 60); if (!teste) await dorme(s * 1000); continue; }
          let r = { ok: true };
          if (m.name === "send-text-message") {
            let t = vars(mo.text, c, e).trim();
            if ((mo.buttons || []).length) { botoes = mo.buttons; t = (t ? t + "\n\n" : "") + mo.buttons.map((x, i) => `*${i + 1}* - ${x.text}`).join("\n") + "\n\n_Responda com o número ou o texto da opção._"; }
            if (t) { if (!teste) await motor.digitando(cfgW, e.tel, t); r = await motor.waTexto(cfgW, e.tel, t); L("texto", t.slice(0, 120)); }
          } else if (m.name === "send-file-message" && mo.url) {
            // 24/12/2026: arquivo da biblioteca (/api/midia?op=libarq&id=…) mora no banco e exige login; vai dentro do pedido, sem link
            const la = /[?&]op=libarq&id=([a-f0-9]{24})/.exec(mo.url), arqL = la ? (await k.query("select mime, dados from public.midia_lib_arq where id=$1", [la[1]])).rows[0] : null;
            if (la && !arqL) r = { ok: false, erro: "esse arquivo não está mais na biblioteca" };
            else if (arqL) { const og = arqL.mime === "audio/ogg"; r = await motor.waMidia(cfgW, e.tel, "biblioteca-" + la[1] + (og ? ".ogg" : ""), vars(mo.text || "", c, e).trim(), { mime: arqL.mime, nome: mo.filename || (og ? "audio.ogg" : "arquivo"), data: arqL.dados.toString("base64") }); }
            else r = await motor.waMidia(cfgW, e.tel, mo.url, vars(mo.text || "", c, e).trim(), { mime: mo.mimeType, nome: mo.filename });
            L(/audio/.test(mo.mimeType || "") ? "audio" : /video/.test(mo.mimeType || "") ? "video" : /image/.test(mo.mimeType || "") ? "foto" : "arquivo", mo.filename || mo.url);
          }
          if (!r.ok) { falhou = r.erro || "falhou"; break; }
          if (!teste) await dorme(1500 + Math.floor(Math.random() * 2500)); // entre um envio e outro: intervalo aleatório (1,5 a 4 s), como gente — anti-banimento
        }
        if (falhou) { L("erro", falhou); if (o.errorNextBlockId) { id = o.errorNextBlockId; continue; } return await fecha("erro", { bloco: id }); }
        // 26/12/2026: grava na hora que este bloco já foi enviado; se o processo morrer, a volta continua do próximo e não repete a mensagem
        if (!botoes) await k.query("update public.diana_exec set bloco=$2, dados=$3, log=(log || $4::jsonb), atualizado_em=now() where id=$1 and status='rodando'", [e.id, o.nextBlockId || null, JSON.stringify(e.dados || {}), JSON.stringify(log.splice(0))]);
        if (botoes) { L("espera", "esperando a resposta do cliente"); return await fecha("resposta", { bloco: id, aguarda: { botoes: botoes.map(x => ({ t: x.text, to: x.nextBlockId || null })), senao: o.nextBlockId || null, desde: Date.now(),
          // 15/12/2026 (funil de Natal): "se não responder em X horas, segue para outro bloco" — mensagem com noReplyNextBlockId + noReplyHours
          ...(o.noReplyNextBlockId ? { semResp: o.noReplyNextBlockId, prazo: Date.now() + Math.max(1, +o.noReplyHours || 24) * 36e5 } : {}) } }); }
        id = o.nextBlockId; continue;
      }
      if (b.type === "delay" || b.type === "wait") {
        const ms = msDelay(b), prox = (o.nextBlockId) || null;
        if (ms <= 0 || teste) { id = prox; continue; }
        if (ms <= 25000 && Date.now() + ms < ate) { await dorme(ms); id = prox; continue; }
        L("espera", "volta em " + new Date(Date.now() + ms).toISOString()); return await fecha("pronto", { bloco: prox, acordar: new Date(Date.now() + ms) });
      }
      if (b.type === "condition") {
        let alvo; const cs = o.conditions || [];
        for (const cd of cs) { if (avalia(cd, c, e)) { alvo = cd.nextBlockId || o.trueNextBlockId || null; L("condicao", "sim: " + (tagsDe(cd.options).join(", ") || cd.name)); break; } }
        if (alvo === undefined) { alvo = o.falseNextBlockId || null; L("condicao", "não"); }
        id = alvo; continue;
      }
      if (b.type === "action") {
        for (const ac of o.actions || []) {
          const ao = ac.options || {};
          if (ac.name === "add-tag-action") { const ts = tagsDe(ao).concat(ao.tagName && !tagsDe(ao).length ? [ao.tagName] : []); ts.forEach(t => { if (!(c.tags || []).map(norm).includes(norm(t))) { c.tags = (c.tags || []).concat(t); novasTags.push(t); } }); L("etiqueta", "+ " + ts.join(", ")); }
          else if (ac.name === "remove-tag-action") { const ts = tagsDe(ao).map(norm); c.tags = (c.tags || []).filter(t => !ts.includes(norm(t))); L("etiqueta", "− " + tagsDe(ao).join(", ")); }
          else if (ac.name === "move-business-action" || ac.name === "create-business-action") { const s = etapaDe(ao); if (s) { c.funil = s.pipelineName || c.funil; c.etapa = s.name; novasEtapas.push(s.name); L("funil", (ac.name === "create-business-action" ? "negócio criado em " : "movido para ") + s.name); } }
          else if (ac.name === "add-lead-comment-action") { c.notas = (c.notas || []).concat({ em: Date.now(), txt: vars(ao.comment || "", c, e).slice(0, 2000) }); L("comentario", "anotação no contato"); }
          else if (ac.name === "create-tag-action") { const t = String(ao.name || "").trim(); if (t && !(c.tags || []).map(norm).includes(norm(t))) { c.tags = (c.tags || []).concat(t); novasTags.push(t); } L("etiqueta", "+ " + t); }
          else if (ac.name === "create-lead-action") L("acao", c._existia ? "lead já existia" : "lead criado");
          else if (ac.name === "delete-lead-action") { if (c._existia) { await k.query("delete from public.diana_contato where tel=$1", [c.tel]); } c.tags = []; c.campos = {}; c.notas = []; c.funil = null; c.etapa = null; L("acao", "lead apagado"); }
          else if (ac.name === "add-list-action" || ac.name === "create-list-action") { const ls = listasDe(ao); c.campos = c.campos || {}; const cur = new Set(c.campos.listas || []); ls.forEach(x => cur.add(x)); c.campos.listas = [...cur]; L("acao", "+ lista " + ls.join(", ")); }
          else if (ac.name === "remove-list-action") { const ls = listasDe(ao).map(norm); c.campos = c.campos || {}; c.campos.listas = (c.campos.listas || []).filter(x => !ls.includes(norm(x))); L("acao", "− lista " + listasDe(ao).join(", ")); }
          else if (ac.name === "distribute-attendant-action") { const at = String(ao.attendants || "").split(/\n|,/).map(x => x.trim()).filter(Boolean); if (at.length) { let n = 1; if (db) { const ch = a.id + "|" + b.id; n = (+(await db.hget("diana:distrib", ch).catch(() => 0)) || 0) + 1; await db.hset("diana:distrib", ch, String(n)).catch(() => {}); } c.campos = c.campos || {}; c.campos.atendente = at[(n - 1) % at.length]; L("acao", "atendente: " + c.campos.atendente); } }
          else if (ac.name === "transfer-attendant-lead-action" || ac.name === "transfer-attendant-business-action" || ac.name === "transfer-attendant-conversation-action") { const n = String(ao.attendantName || "").trim(); if (n) { c.campos = c.campos || {}; c.campos.atendente = n; } L("acao", "atendente: " + (n || "?")); }
          else if (ac.name === "remove-attendant-lead-action" || ac.name === "remove-attendant-business-action") { c.campos = c.campos || {}; delete c.campos.atendente; L("acao", "sem atendente"); }
          else if (ac.name === "win-business-action" || ac.name === "lose-business-action" || ac.name === "restore-business-action") { c.campos = c.campos || {}; c.campos.negocio = ac.name === "win-business-action" ? "ganho" : ac.name === "lose-business-action" ? "perdido" : "em andamento"; if (ao.reason) c.campos.motivo_perda = vars(ao.reason, c, e); L("funil", "negócio " + c.campos.negocio); }
          else if (ac.name === "duplicate-business-action") L("funil", "negócio duplicado");
          else if (ac.name === "add-product-business-action" || ac.name === "remove-product-business-action") { const p = String(ao.product || "").trim(); c.campos = c.campos || {}; const L0 = c.campos.produtos || []; c.campos.produtos = ac.name === "add-product-business-action" ? L0.concat(p ? [{ nome: p, valor: +ao.price || 0 }] : []) : L0.filter(x => norm(x.nome) !== norm(p)); L("funil", (ac.name.startsWith("add") ? "+ produto " : "− produto ") + p); }
          else if (ac.name === "create-product-action") L("acao", "produto: " + (ao.product || ""));
          else if (ac.name === "start-attendance-action" || ac.name === "finish-attendance-action") { c.campos = c.campos || {}; c.campos.atendimento = ac.name === "start-attendance-action" ? "aberto" : "finalizado"; L("acao", "atendimento " + c.campos.atendimento); }
          else if (ac.name === "add-reply-suggestion-action") { c.campos = c.campos || {}; c.campos.sugestao_resposta = vars(ao.text || "", c, e).slice(0, 1000); L("acao", "sugestão de resposta"); }
          else if (ac.name === "transfer-department-action") { c.campos = c.campos || {}; c.campos.departamento = String(ao.department || ""); L("acao", "departamento: " + c.campos.departamento); }
          else if (ac.name === "disable-chat-automations-action" || ac.name === "enable-chat-automations-action") { c.campos = c.campos || {}; if (ac.name.startsWith("disable")) c.campos.automacoes_off = true; else delete c.campos.automacoes_off; L("acao", ac.name.startsWith("disable") ? "automações de chat desligadas" : "automações de chat ligadas"); }
          else if (ac.name === "assign-contact-lead-action") L("acao", "contato ligado ao lead");
          else if (ac.name === "create-activity-action") { const dias = +ao.days || 0, quando = new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10); c.notas = (c.notas || []).concat({ em: Date.now(), atividade: true, para: quando, txt: vars(ao.title || "Atividade", c, e).slice(0, 500) }); L("acao", "atividade para " + quando); }
          else if (ac.name === "run-automation-action") { const out = await entraEm(k, db, String(ao.automationId || ""), c.tel, c.nome, e); L("acao", out); }
          else if (ac.name === "stop-automation-action") { pararAqui = true; }
          else if (ac.name === "notify-team-action") { const n = await avisaEquipe(db, "🤖 " + a.nome, vars(ao.text || "Novo aviso da automação", c, e)); L("acao", "aviso para " + n + " aparelho(s)"); }
          else L("acao", ac.name);
        }
        if (pararAqui) { L("fim", "automação encerrada pela ação"); return await fecha("fim", {}); }
        id = o.nextBlockId; continue;
      }
      if (b.type === "api") {
        let erro = null;
        for (const ap of o.apis || []) {
          const ao = ap.options || {};
          try {
            const u = new URL(vars(ao.url, c, e)); (ao.query || []).forEach(q => u.searchParams.set(q.key, vars(q.value, c, e)));
            const h = {}; (ao.headers || []).forEach(x => h[x.key] = vars(x.value, c, e));
            const body = ao.body ? vars(ao.body, c, e) : undefined; if (body && !h["Content-Type"]) h["Content-Type"] = "application/json";
            const r = await fetch(u, { method: ao.method || "GET", headers: h, body: /GET|HEAD/.test(ao.method || "GET") ? undefined : body });
            const tx = await r.text(); let j = tx; try { j = JSON.parse(tx); } catch (_) {}
            e.dados = e.dados || {}; e.dados.ds = { ...(e.dados.ds || {}), [ao.datasourceName || "Api"]: j };
            L("api", (ao.method || "GET") + " " + u.host + " → " + r.status); if (!r.ok) erro = "HTTP " + r.status;
          } catch (x) { erro = x.message; L("erro", "api: " + x.message); }
        }
        id = erro && o.errorNextBlockId ? o.errorNextBlockId : o.nextBlockId; continue;
      }
      if (b.type === "javascript") { L("acao", "código do DataCrazy não é executado aqui (a DIANA já faz isso sozinha)"); id = o.nextBlockId; continue; }
      if (b.type === "ai") { L("acao", "IA: pulada (ainda não ligada na DIANA)"); id = o.nextBlockId; continue; }
      if (b.type === "field-operation") { campos(o.fieldOperations, c, e, L); id = o.nextBlockId || null; continue; }
      id = o.nextBlockId || null; // outros
    }
    L("fim", "terminou");
    return await fecha("fim", {});
  } finally {
    // etiquetas e etapas novas podem disparar outras automações
    for (const t of novasTags) await dispara(k, db, { tipo: "tag", tag: t }, c).catch(() => {});
    for (const s of novasEtapas) await dispara(k, db, { tipo: "etapa", etapa: s }, c).catch(() => {});
  }
}

// ---------- fila: roda o que está na hora (chamado pelo webhook do WhatsApp, pelo app aberto e pela rotina) ----------
async function tick(maxMs) {
  const db = store(); if (!db || !process.env.SUPABASE_DB_URL) return { ok: false, motivo: "sem banco" };
  const agora = Date.now(), tr = +(await db.hget("diana:tick", "em")) || 0;
  if (agora - tr < Math.max(120000, (maxMs || 240000) + 50000) && !(await db.hget("diana:tick", "livre"))) return { ok: true, ocupado: true };
  await db.hset("diana:tick", "em", String(agora)); await db.hdel("diana:tick", "livre");
  const ate = agora + (maxMs || 240000); let feitas = 0, resta = 0;
  try {
    const cfgW = JSON.parse((await db.hget("waha:cfg", "dados")) || "null") || {};
    await pg(async k => {
      await vendasNovas(k, db).catch(() => {});
      await aniversarios(k, db).catch(() => {});
      await k.query("update public.diana_exec set status='fim', log=log||'[{\"tipo\":\"fim\",\"txt\":\"sem resposta em 7 dias\"}]'::jsonb where status='resposta' and atualizado_em < now() - interval '7 days'");
      await k.query("update public.diana_exec set status='pronto' where status='rodando' and atualizado_em < now() - interval '10 minutes'");
      // não respondeu no prazo: segue o caminho "sem resposta" do funil
      await k.query("update public.diana_exec set status='pronto', bloco=aguarda->>'semResp', acordar_em=now(), aguarda=null, log=log||'[{\"tipo\":\"resposta\",\"txt\":\"sem resposta no prazo: seguiu o funil\"}]'::jsonb where status='resposta' and coalesce(aguarda->>'semResp','') <> '' and (aguarda->>'prazo')::bigint <= $1", [Date.now()]);
      const autos = {};
      while (Date.now() < ate - 20000) {
        const e = (await k.query("update public.diana_exec set status='rodando', atualizado_em=now() where id = (select id from public.diana_exec where status='pronto' and acordar_em <= now() order by acordar_em limit 1 for update skip locked) returning *")).rows[0];
        if (!e) break;
        const a = autos[e.auto_id] || (autos[e.auto_id] = await autoPorId(db, e.auto_id));
        if (!a || !a.dc || (!a.ativo && !(e.dados && (e.dados.teste || e.dados.manual)))) { await k.query("update public.diana_exec set status='parado', log=log||'[{\"tipo\":\"fim\",\"txt\":\"automação pausada ou apagada\"}]'::jsonb where id=$1", [e.id]); continue; }
        await anda(k, db, e, a, cfgW, ate); feitas++;
      }
      resta = +(await k.query("select count(*) n from public.diana_exec where status='pronto' and acordar_em <= now()")).rows[0].n;
    });
  } finally { await db.hset("diana:tick", "livre", "1"); }
  return { ok: true, feitas, resta };
}
// chama outra rodada sem esperar (o webhook responde rápido)
function cutuca() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL; const tok = process.env.API_TOKEN; if (!host || !tok) return Promise.resolve();
  return fetch(`https://${host}/api/crm`, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ op: "diana", acao: "tick" }), signal: AbortSignal.timeout(1500) }).catch(() => {});
}

// mensagem que chegou no WhatsApp: responde botão de quem está esperando e dispara "mensagem recebida"
async function recebida(corpo) {
  const p = (corpo && corpo.payload) || {}; if (p.fromMe || !/^message(\.any)?$/.test(String(corpo.event || ""))) return { ok: true, ignorado: true };
  if (/@g\.us|status@|@newsletter|@broadcast/.test(String(p.from || ""))) return { ok: true, ignorado: true };
  const tel = tel55(require("./_mensagens").telDe(p)); if (!tel) return { ok: true, semTel: true };
  const db = store(); if (!db || !process.env.SUPABASE_DB_URL) return { ok: false };
  const texto = String(p.body || ""), nome = String((p._data && (p._data.pushName || p._data.notifyName)) || "").slice(0, 80) || null;
  let acordou = 0, novas = [];
  await pg(async k => {
    for (const e of (await k.query("select * from public.diana_exec where tel=$1 and status='resposta'", [tel])).rows) {
      const ag = e.aguarda || {}, bt = ag.botoes || [], n = parseInt(texto.trim(), 10), tx = norm(texto);
      let esc = (n >= 1 && n <= bt.length && /^\s*\d+\s*$/.test(texto)) ? bt[n - 1] : bt.find(x => norm(x.t) === tx) || bt.find(x => tx && (norm(x.t).includes(tx) || tx.includes(norm(x.t))));
      const to = esc ? esc.to : ag.senao;
      if (!to && !esc) continue; // resposta fora das opções e sem caminho "outra": continua esperando
      await k.query("update public.diana_exec set status=$2, bloco=$3, acordar_em=now(), aguarda=null, log=log||$4::jsonb where id=$1", [e.id, to ? "pronto" : "fim", to, JSON.stringify([{ em: Date.now(), tipo: "resposta", txt: (esc ? "escolheu: " + esc.t : "respondeu: " + texto).slice(0, 200) }])]);
      acordou++;
    }
    novas = await dispara(k, db, { tipo: "msg", texto }, { tel, nome }, { dados: { msg: p } });
  });
  if (acordou || novas.some(x => x.exec)) await cutuca();
  return { ok: true, acordou, novas };
}

// venda concluída no Miami Phone = "negócio ganho" e "entrou na etapa Comprou/Pago"
async function vendasNovas(k, db) {
  const V = (await k.query("select v.id_mf id, v.cliente_nome nome, c.telefone, v.data, (select string_agg(coalesce(i.produto,''), ' | ') from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) itens from public.vendas v left join public.clientes c on c.id_mf=v.cliente_id_mf and c.loja_id=v.loja_id where v.status='concluido' and v.data > now() - interval '2 days'")).rows;
  const ini = await db.hget("diana:vendas", "_ini");
  for (const v of V) {
    if (!(await db.hsetnx("diana:vendas", String(v.id), String(Date.now())))) continue;
    if (!ini || !v.telefone) continue; // na 1ª vez só marca as que já existiam
    const ctt = { tel: v.telefone, nome: v.nome };
    try { await etiquetasDaVenda(k, db, v); } catch (_) {}
    await dispara(k, db, { tipo: "ganho" }, ctt);
    const etapas = new Set(); for (const a of await autosAtivas(db)) for (const t of ((a.dc.blocks.find(b => b.type === "trigger") || {}).options || {}).triggers || []) { const s = etapaDe(t.options); if (s && /comprou|pago|ganh|retirad|vendid/i.test(s.name)) etapas.add(s.name); }
    for (const s of etapas) await dispara(k, db, { tipo: "etapa", etapa: s }, ctt);
  }
  if (!ini) await db.hset("diana:vendas", "_ini", String(Date.now()));
}
// ---------- regras de envio (horário permitido e limite por cliente) ----------
const REGRAS_PADRAO = { ligado: true, ini: "08:00", fim: "21:00", maxDia: 4 };
async function regrasEnvio(db) { try { return Object.assign({}, REGRAS_PADRAO, JSON.parse((await db.hget("diana:regras", "v")) || "{}")); } catch { return { ...REGRAS_PADRAO }; } }
async function regrasSalva(db, r) {
  const ok = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ""));
  const v = { ligado: r.ligado !== false, ini: ok(r.ini) ? r.ini : REGRAS_PADRAO.ini, fim: ok(r.fim) ? r.fim : REGRAS_PADRAO.fim, maxDia: Math.max(0, Math.min(20, Math.round(+r.maxDia || 0))) };
  if (hmMin(v.fim) <= hmMin(v.ini)) throw new Error("O fim do horário tem que ser depois do começo.");
  await db.hset("diana:regras", "v", JSON.stringify(v)); return v;
}
function hmMin(s) { const p = String(s || "0:0").split(":"); return (+p[0] || 0) * 60 + (+p[1] || 0); }
function brtAgora() { const d = new Date(Date.now() - 3 * 3600e3); return { min: d.getUTCHours() * 60 + d.getUTCMinutes(), dia: d.toISOString().slice(0, 10) }; }
// próximo "ini" (horário de Brasília) + até 10 min de folga aleatória, para não sair tudo no mesmo segundo
function proximaAbertura(ini) {
  const d = new Date(Date.now() - 3 * 3600e3), m = hmMin(ini);
  let alvo = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Math.floor(m / 60), m % 60) + 3 * 3600e3;
  if (alvo <= Date.now()) alvo += 864e5;
  return alvo + Math.floor(Math.random() * 10 * 6e4);
}

// Fase 1: cada venda concluída põe etiquetas no cliente e dispara as automações dessas etiquetas
function tagsDaVenda(itens, troca) {
  // item por item: "IPHONE 17 PRO MAX…" é aparelho; "CAPA MAGSAFE IPHONE 17 PRO" é acessório
  const T = ["comprou"], L = String(itens || "").split("|").map(x => x.trim()).filter(Boolean);
  for (const x of L) {
    if (/^(apple\s+)?iphone\b/i.test(x)) { T.push("comprou-iphone");
      // 15/12/2026: etiqueta do modelo no padrão da BLINDAGEM ("17 PRO MAX", "16 PRO", "15 COMUM"), para o pós-venda puxar o kit certo
      const md = /iphone\s*(\d{2})\s*(pro\s*max|pro|plus|e)?\b/i.exec(x);
      if (md) { const v = (md[2] || "").toLowerCase().replace(/\s+/g, " "); T.push(md[1] + " " + (v === "pro max" ? "PRO MAX" : v === "pro" ? "PRO" : v === "plus" ? "PLUS" : "COMUM")); } }
    else if (/^(apple\s+)?watch\b|^apple watch/i.test(x)) T.push("comprou-apple-watch");
    else if (/^(apple\s+)?(ipad|macbook|imac|airpods)\b/i.test(x)) T.push("comprou-outro-apple");
    else T.push("comprou-acessorio");
  }
  if (troca) T.push("fez-troca");
  return [...new Set(T)];
}
async function etiquetasDaVenda(k, db, v) {
  const tel = tel55(v.telefone); if (!tel) return [];
  let troca = false; try { troca = (await k.query("select 1 from public.trocas where venda_id_mf=$1 limit 1", [v.id])).rows.length > 0; } catch (_) {}
  const c = await contato(k, tel, v.nome || null); c.campos = c.campos || {};
  if (v.itens) c.campos.produto_comprado = String(v.itens).slice(0, 300);
  c.campos.ultima_compra = new Date(v.data || Date.now()).toISOString().slice(0, 10);
  const T = tagsDaVenda(v.itens, troca);
  for (const z of T) if (!(c.tags || []).map(norm).includes(norm(z))) c.tags = (c.tags || []).concat(z);
  await salvaContato(k, c);
  // dispara para todas (inclusive quem já tinha a etiqueta de uma compra antiga): cada compra nova roda o pós-venda de novo
  for (const z of T) await dispara(k, db, { tipo: "tag", tag: z }, c);
  return T;
}
// aniversário: uma vez por dia, a partir da hora marcada no gatilho (padrão 10h)
async function aniversarios(k, db) {
  const brt = new Date(Date.now() - 3 * 3600e3), dia = brt.toISOString().slice(0, 10), hh = brt.getUTCHours() * 60 + brt.getUTCMinutes();
  const autos = (await autosAtivas(db)).filter(a => a.ativo && ((a.dc.blocks.find(b => b.type === "trigger") || {}).options || {}).triggers?.some(t => t.name === "lead-birthday-trigger"));
  for (const a of autos) {
    const t = a.dc.blocks.find(b => b.type === "trigger").options.triggers.find(x => x.name === "lead-birthday-trigger"), [h, m] = String((t.options || {}).executeAt || "10:00").split(":").map(Number);
    if (hh < h * 60 + (m || 0) || !(await db.hsetnx("diana:aniver", a.id + "|" + dia, "1"))) continue;
    const L = (await k.query("select nome, telefone from public.clientes where coalesce(telefone,'')<>'' and to_char(nascimento,'MM-DD')=to_char(now() at time zone 'America/Sao_Paulo','MM-DD')")).rows;
    for (const c of L) await dispara(k, db, { tipo: "aniver" }, { tel: c.telefone, nome: c.nome }, { soId: a.id });
  }
}

// ---------- usados pela tela ----------
async function manual(autoId, tel, nome, teste, semCutuca) {
  const db = store(); const a = await autoPorId(db, autoId); if (!a) throw new Error("Automação não encontrada.");
  if (!a.dc) throw new Error("Essa automação foi feita na DIANA (sem os blocos do DataCrazy). Use Testar/Disparar.");
  const r = await pg(async k => {
    const tb = a.dc.blocks.find(b => b.type === "trigger"); const t = tel55(tel); if (!t) throw new Error("Telefone inválido.");
    await k.query("update public.diana_exec set status='parado' where auto_id=$1 and tel=$2 and status in ('pronto','resposta')", [a.id, t]);
    return (await k.query("insert into public.diana_exec (auto_id, auto_nome, tel, nome, bloco, dados, origem) values ($1,$2,$3,$4,$5,$6,'manual') returning id", [a.id, a.nome, t, nome || null, tb && tb.options.nextBlockId, JSON.stringify({ teste: !!teste, manual: true })])).rows[0].id;
  });
  if (!semCutuca) await cutuca(); return { exec: r };
}
async function etiqueta(tel, nome, tag, remover) {
  const db = store(); const t = tel55(tel); if (!t || !tag) throw new Error("Faltou o telefone ou a etiqueta.");
  return pg(async k => { const c = await contato(k, t, nome); if (remover) c.tags = (c.tags || []).filter(x => norm(x) !== norm(tag)); else if (!(c.tags || []).map(norm).includes(norm(tag))) c.tags = (c.tags || []).concat(tag); await salvaContato(k, c);
    const parados = remover ? await pararPorTag(k, db, t, [tag]) : 0;
    const d = await dispara(k, db, { tipo: remover ? "tagoff" : "tag", tag }, c); if (d.some(x => x.exec)) await cutuca(); return { tags: c.tags, disparou: d, parados }; });
}
async function execs(autoId, lim) {
  return pg(async k => (await k.query("select id, tel, nome, status, bloco, acordar_em, criado_em, atualizado_em, origem, log from public.diana_exec where ($1::text is null or auto_id=$1) order by atualizado_em desc limit $2", [autoId || null, Math.min(+lim || 60, 300)])).rows
    .map(r => ({ ...r, log: (r.log || []).slice(-25) })));
}
async function parar(id) { return pg(async k => (await k.query("update public.diana_exec set status='parado', log=log||'[{\"tipo\":\"fim\",\"txt\":\"parado à mão\"}]'::jsonb where id=$1 and status in ('pronto','resposta','rodando')", [+id])).rowCount); }
async function contatoVer(tel) { return pg(async k => (await k.query("select * from public.diana_contato where tel=$1", [tel55(tel)])).rows[0] || null); }

// ---------- FASE 1 · ENTRADA NO PADRÃO SELLFLUX ----------
// POST /api/dc?op=sellflux&k=<chave> com o JSON do webhook da SellFlux (name, phone, email, status, payment_method, url,
// product_name, transaction_value, tags[], remove_tags[], tracking...). Cria/atualiza o contato, guarda os dados nos campos
// (viram variáveis: {produto} {valor} {link_pagamento} {forma_pagamento} {rastreio}...), põe e tira etiquetas e dispara
// as automações. O status vira etiqueta (ex.: "aguardando-pagamento"); pagou → etiqueta "pagou" e saem as de cobrança.
const PAGO = /^(compra-realizada|pago|paga|paid|aprovad[oa]|approved|completo|complete|concluid[oa]|confirmad[oa])$/;
const COBRANCA = ["aguardando-pagamento", "abandonou-carrinho", "pix-gerado", "gerou-pix", "boleto-gerado", "gerou-boleto", "pagamento-recusado", "cancelado"];
function chaveSellflux() { return chaveGancho("sellflux-entrada"); }
// para as execuções em andamento das automações que começam pela etiqueta que saiu (como a SellFlux faz)
async function pararPorTag(k, db, tel, tiradas) {
  const T = (tiradas || []).map(norm).filter(Boolean); if (!T.length) return 0; let n = 0;
  for (const a of await autosAtivas(db)) {
    const tb = a.dc.blocks.find(b => b.type === "trigger"); if (!tb) continue;
    if (!(tb.options.triggers || []).some(g => g.name === "lead-tag-added-trigger" && tagsDe(g.options || {}).map(norm).some(z => T.includes(z)))) continue;
    n += (await k.query("update public.diana_exec set status='parado', log=log||$3::jsonb, atualizado_em=now() where auto_id=$1 and tel=$2 and status in ('pronto','resposta','rodando')",
      [a.id, tel, JSON.stringify([{ em: Date.now(), tipo: "fim", txt: "parou: saiu a etiqueta " + tiradas.join(", ") }])])).rowCount;
  }
  return n;
}
async function sellflux(chave, corpo, teste) {
  const a = Buffer.from(String(chave || "")), b = Buffer.from(chaveSellflux());
  if (a.length !== b.length || !require("crypto").timingSafeEqual(a, b)) { const e = new Error("chave inválida"); e.status = 401; throw e; }
  corpo = corpo && typeof corpo === "object" ? corpo : {};
  const tel = tel55(corpo.phone || corpo.telefone || corpo.whatsapp || corpo.celular);
  if (!tel || tel.length < 12) throw new Error("Faltou o telefone (campo phone).");
  const nome = String(corpo.name || corpo.nome || "").trim().slice(0, 120);
  const lista = v => (Array.isArray(v) ? v : String(v || "").split(",")).map(z => String(z || "").trim().slice(0, 60)).filter(Boolean);
  const add = lista(corpo.tags), rem = lista(corpo.remove_tags);
  const st = norm(corpo.status).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (st) add.push(st);
  if (PAGO.test(st)) { add.push("pagou"); rem.push(...COBRANCA); }
  const db = store();
  return pg(async k => {
    const c = await contato(k, tel, nome || null); c.campos = c.campos || {};
    const F = { email: corpo.email, produto: corpo.product_name, produto_id: corpo.product_id, valor: corpo.transaction_value, link_pagamento: corpo.url,
      forma_pagamento: corpo.payment_method, status_pagamento: corpo.status, transacao: corpo.transaction_id, oferta: corpo.offer_id, vencimento: corpo.expiration_date,
      data_pagamento: corpo.payment_date, rastreio: corpo.tracking, rastreio_url: corpo.tracking_url, rastreio_status: corpo.tracking_status,
      transportadora: corpo.shipping_company, envio: corpo.shipping_method, origem_venda: corpo.gateway, endereco: corpo.add && corpo.add.address };
    for (const [kk, v] of Object.entries(F)) if (v != null && String(v).trim() !== "") c.campos[kk] = String(v).slice(0, 500);
    if (Array.isArray(corpo.itens) && corpo.itens.length) c.campos.itens = corpo.itens.slice(0, 20).map(i => (i && i.quantity ? i.quantity + "x " : "") + String((i && i.name) || "")).join(", ").slice(0, 500);
    if (!c.nome && nome) c.nome = nome;
    const remN = rem.map(norm);
    const tiradas = (c.tags || []).filter(z => remN.includes(norm(z)));
    c.tags = (c.tags || []).filter(z => !remN.includes(norm(z)));
    const novas = [];
    for (const z of add) if (!remN.includes(norm(z)) && !c.tags.map(norm).includes(norm(z))) { c.tags.push(z); novas.push(z); }
    await salvaContato(k, c);
    const parados = await pararPorTag(k, db, tel, tiradas);
    const extra = { teste: !!teste, dados: { sellflux: corpo } }, disparou = [];
    for (const z of tiradas) disparou.push(...await dispara(k, db, { tipo: "tagoff", tag: z }, c, extra));
    for (const z of novas) disparou.push(...await dispara(k, db, { tipo: "tag", tag: z }, c, extra));
    if (disparou.some(z => z.exec)) await cutuca();
    return { ok: true, tel, nome: c.nome, etiquetas: c.tags, novas, tiradas, parados, disparou };
  });
}

module.exports = { regrasEnvio, regrasSalva, proximaAbertura, brtAgora, tagsDaVenda, etiquetasDaVenda, sellflux, chaveSellflux, pararPorTag, gancho, chaveGancho, tick, recebida, manual, etiqueta, execs, parar, contatoVer, dispara, vars, cutuca, msDelay, proximoHorario };

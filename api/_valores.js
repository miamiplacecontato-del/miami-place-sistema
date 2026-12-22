// 22/12/2026 (Paulo): TABELA DE VALORES na DIANA (calculadora).
// Base = planilha "VALORES" do Google (mesmas colunas: data de atualização, modelo, tipo, GB, estado, custo, margem, à vista, parcelado, 12x).
// Por cima: a LISTA DO TETE no grupo "Geral Miami Place" (seminovos e lacrados). Quando ele manda, o custo do modelo vira o da lista,
// com a data de hoje, e à vista / parcelado / 12x são recalculados com a MESMA margem da linha da planilha.
// Todo dia (seg-sáb) às 10h o WhatsApp da loja pede a lista no grupo; sem resposta, cobra de novo às 11h30 e às 14h. Chegou → avisa o Paulo no app.
const PLANILHA = "https://docs.google.com/spreadsheets/d/15owgGkR886xeBX4oi-gWQrhcdg-3vUz109s1PFPeGa4/export?format=csv&gid=437099498";
const GRUPO = "120363405254128660@g.us", TETE = "Tete Prado";
const COBRA = [[10, 0], [11, 30], [14, 0]];
const MSG_COBRA = ["Bom dia, Tete! 🙏 Pode mandar a lista de hoje de *seminovos* e de *lacrados*, por favor?",
  "Tete, conseguiu ver a lista de hoje? Precisamos dos valores de *seminovo* e *lacrado* para passar aos clientes 🙏",
  "Tete, ainda estamos sem a lista de hoje (*seminovo* e *lacrado*). Consegue mandar quando puder? Obrigado! 🙏"];

const agoraBR = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date()).map(x => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute, dow: p.weekday }; };
const dinheiro = s => { const t = String(s || "").replace(/[^0-9,.-]/g, ""); if (!t) return 0; return +(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t) || 0; };
const pct = s => { const v = dinheiro(s); return v > 1 ? v / 100 : v; };
const dataIso = s => { const m = String(s || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : ""; };
// chave de casamento: "16 pro max|256gb|SEMINOVO"
function gbDe(s) { const t = String(s || "").toLowerCase().replace(/\s+/g, " "); let m = t.match(/(\d+)\s*(tb|t)\b/) || t.match(/\btb\s*(\d)\b/); if (m) return (m[1]) + "tb"; m = t.match(/(\d{2,4})\s*(gb|g)\b/) || t.match(/\b(64|128|256|512)\b/); return m ? m[1] + "gb" : ""; }
function modeloDe(s) {
  let t = String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^sn\s*-\s*/, "").replace(/\(.*?\)/g, " ")
    .replace(/e-?sim|open box|lacrad[oa]s?|seminov[oa]s?|novo|vitrine|garantia.*$/g, " ").replace(/\b\d+\s*(gb|g|tb|t)\b|\btb\s*\d\b|\b(64|128|256|512)\b/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\biphone\b/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^air$/, "17 air").replace(/^(\d+)\s*e$/, "$1e");
  return t;
}
const chave = (mod, gb, est) => modeloDe(mod) + "|" + (gb || gbDe(mod)).toLowerCase().replace(/\s/g, "") + "|" + (/semi|^sn/i.test(est || "") ? "SEMINOVO" : "LACRADO");
const precos = (custo, m) => { const av = Math.round(custo / (1 - m) / 10) * 10, pa = Math.floor(custo / (1 - m) * 1.1 / 10) * 10; return { avista: av, parcelado: pa, x12: Math.round(pa / 12 * 100) / 100, lucro: av - custo }; };

function csv(txt) {
  const L = []; let row = [], cel = "", q = false;
  for (let i = 0; i < txt.length; i++) { const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(cel); cel = ""; } else if (c === "\n") { row.push(cel); L.push(row); row = []; cel = ""; } else if (c !== "\r") cel += c; }
  if (cel || row.length) { row.push(cel); L.push(row); } return L;
}
async function lePlanilha(db, forca) {
  const c = JSON.parse((await db.hget("valores:planilha", "v").catch(() => null)) || "null");
  if (c && !forca && Date.now() - c.t < 30 * 60000) return c;
  try {
    const r = await fetch(PLANILHA, { signal: AbortSignal.timeout(20000), redirect: "follow" }); if (!r.ok) throw new Error("planilha " + r.status);
    const L = csv(await r.text()), cab = L.shift() || [], M = {}; // margem padrão por tipo (colunas do lado: TIPO | margem)
    L.forEach(l => { if (l[14] && l[15] && /%/.test(l[15])) M[l[14].trim().toUpperCase()] = pct(l[15]); });
    const itens = L.filter(l => (l[1] || "").trim() && dinheiro(l[5]) > 0).map(l => { const tipo = (l[2] || "").trim().toUpperCase(), estado = /semi/i.test(l[4]) || /SN/.test(tipo) ? "SEMINOVO" : "LACRADO", custo = dinheiro(l[5]), margem = pct(l[6]) || M[tipo] || (estado === "SEMINOVO" ? .2 : .15);
      return { modelo: l[1].trim(), tipo, gb: (l[3] || "").trim().toUpperCase(), estado, custo, margem, avista: dinheiro(l[8]), parcelado: dinheiro(l[9]), x12: dinheiro(l[10]), data: dataIso(l[0]), mercado: dinheiro(l[12]), obs: (l[11] || "").trim() }; });
    const v = { t: Date.now(), itens, cab: cab.slice(0, 13) }; await db.hset("valores:planilha", "v", JSON.stringify(v)).catch(() => {}); return v;
  } catch (e) { if (c) return { ...c, erro: e.message }; throw e; }
}

// ---- lista do Tete (texto do WhatsApp) → [{modelo, gb, estado, custo}] ----
function leLista(txt) {
  const T = String(txt || ""), semi = /SEMI ?NOVO/i.test(T.slice(0, 200)), lacr = /Atualiza[çc][ãa]o IPhone|NOVOS LACRADOS|LACRAD/i.test(T.slice(0, 200));
  if (!semi && !lacr) return null;
  const estado = semi ? "SEMINOVO" : "LACRADO", out = [], linhas = T.split(/\n/);
  let atual = null;
  const fecha = () => { if (atual && atual.precos.length) out.push({ modelo: atual.modelo, gb: atual.gb, estado, custo: Math.min(...atual.precos), aberto: atual.aberto }); atual = null; };
  for (const l0 of linhas) {
    const l = l0.replace(/[*_`~]/g, "").trim(); if (!l) continue;
    const ehModelo = /iphone/i.test(l) && /\d/.test(l) && !/R\s?\$|\s-\s*\d{3,}/.test(l) || /^\W*(1[1-9]|2\d)\s*(e|pro|plus|max|air|mini)?\b.*\b\d+\s*(gb|g|tb|t)\b/i.test(l) && !/\s-\s*\d{3,}/.test(l);
    if (ehModelo) { fecha(); const gb = gbDe(l), mod = modeloDe(l); if (gb && mod && /^\d|duo|air/.test(mod)) atual = { modelo: mod, gb, precos: [], aberto: /open box|vitrine|asis|as is/i.test(l) }; continue; }
    if (!atual) continue;
    if (/mac ?book|ipad|watch|airpods|fonte|cabo/i.test(l)) { fecha(); continue; }
    const m = l.match(/R\W{0,3}\$?\W{0,2}([\d.]{3,7})(?:,\d{2})?/i) || l.match(/[-–]\s*([\d.]{3,7})\s*$/);
    if (m) { const v = dinheiro(m[1]); if (v >= 300 && v <= 60000) atual.precos.push(v); }
  }
  fecha(); return out.filter(x => !x.aberto).length ? { estado, itens: out.filter(x => !x.aberto) } : null;
}

async function pg() { const { Client } = require("pg"); const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); return k; }
// lê as listas novas do Tete no grupo e grava o custo por modelo (com a data)
async function puxaTete(db, { dias = 3, avisa = true } = {}) {
  const k = await pg(); let R;
  try { R = (await k.query(`select id::text id, texto, to_char(criado_em at time zone 'America/Sao_Paulo','YYYY-MM-DD') dia, to_char(criado_em at time zone 'America/Sao_Paulo','HH24:MI') hora
      from public.wa_mensagens where chat=$1 and contato=$2 and length(coalesce(texto,''))>150 and criado_em > now() - ($3 || ' days')::interval order by criado_em`, [GRUPO, TETE, String(dias)])).rows; }
  finally { await k.end().catch(() => {}); }
  const feitas = new Set(JSON.parse((await db.hget("valores:tete", "feitas").catch(() => null)) || "[]")), O = JSON.parse((await db.hget("valores:tete", "v").catch(() => null)) || "{}");
  const ult = JSON.parse((await db.hget("valores:tete", "ultimas").catch(() => null)) || "{}"), novas = [];
  for (const r of R) {
    if (feitas.has(r.id)) continue; feitas.add(r.id); const L = leLista(r.texto); if (!L) continue;
    for (const x of L.itens) O[chave(x.modelo, x.gb, x.estado)] = { custo: x.custo, data: r.dia, hora: r.hora, modelo: x.modelo, gb: x.gb, estado: x.estado };
    ult[L.estado] = { dia: r.dia, hora: r.hora, n: L.itens.length }; novas.push({ estado: L.estado, n: L.itens.length, dia: r.dia, hora: r.hora });
  }
  await db.hset("valores:tete", "v", JSON.stringify(O)); await db.hset("valores:tete", "feitas", JSON.stringify([...feitas].slice(-400))); await db.hset("valores:tete", "ultimas", JSON.stringify(ult));
  if (novas.length && avisa) {
    const tab = await tabela(db).catch(() => null), mud = tab ? tab.itens.filter(i => i.fonte === "Tete" && i.data === agoraBR().dia).length : 0;
    try { await require("./push").alerta(db, "📋 Lista do Tete chegou", novas.map(n => (n.estado === "SEMINOVO" ? "Seminovos" : "Lacrados") + " às " + n.hora + " (" + n.n + " modelos)").join(" · ") + (mud ? " — " + mud + " preços atualizados na calculadora." : "")); } catch (_) {}
  }
  return { lidas: R.length, novas };
}

async function tabela(db, { forca } = {}) {
  const P = await lePlanilha(db, forca), O = JSON.parse((await db.hget("valores:tete", "v").catch(() => null)) || "{}"), ult = JSON.parse((await db.hget("valores:tete", "ultimas").catch(() => null)) || "{}");
  const itens = P.itens.map(x => { const k = chave(x.modelo, x.gb, x.estado), o = O[k];
    if (o && (!x.data || o.data > x.data) && Math.abs(o.custo - x.custo) > 0.5) return { ...x, custoPlanilha: x.custo, custo: o.custo, ...precos(o.custo, x.margem), data: o.data, hora: o.hora, fonte: "Tete" };
    if (o && (!x.data || o.data > x.data)) return { ...x, data: o.data, hora: o.hora, fonte: "Tete" };
    return { ...x, fonte: "Planilha" }; });
  return { itens, ultimas: ult, planilhaLida: P.t, erroPlanilha: P.erro || null };
}

// envia no grupo pelo WhatsApp da loja (WAHA)
async function mandaGrupo(db, texto) {
  const cfg = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}, w = require("./_dianamotor").cfgWa(cfg);
  const r = await fetch(`${w.url}/api/sendText`, { method: "POST", signal: AbortSignal.timeout(20000), headers: { "X-Api-Key": w.key, "Content-Type": "application/json" }, body: JSON.stringify({ session: w.sessao, chatId: GRUPO, text: texto }) });
  if (!r.ok) throw new Error("WhatsApp " + r.status + " " + (await r.text().catch(() => "")).slice(0, 120)); return true;
}
// relógio (a cada ~2 min): puxa lista nova; nos horários, cobra se ainda não veio a de hoje
async function tick(db) {
  const out = {}; try { out.tete = await puxaTete(db); } catch (e) { out.erroTete = e.message; }
  const a = agoraBR(); if (a.dow === "Sun") return out;
  const ult = JSON.parse((await db.hget("valores:tete", "ultimas").catch(() => null)) || "{}"), temSemi = ult.SEMINOVO && ult.SEMINOVO.dia === a.dia, temLacr = ult.LACRADO && ult.LACRADO.dia === a.dia;
  if (temSemi && temLacr) return out;
  const cob = JSON.parse((await db.hget("valores:cobranca", a.dia).catch(() => null)) || "[]"), min = a.h * 60 + a.m;
  const i = COBRA.findIndex(([h, m], j) => min >= h * 60 + m && min < h * 60 + m + 50 && !cob.includes(j)); if (i < 0) return out;
  const falta = !temSemi && !temLacr ? "" : !temSemi ? "\n(a de *lacrados* já chegou, falta a de *seminovos*)" : "\n(a de *seminovos* já chegou, falta a de *lacrados*)";
  try { await mandaGrupo(db, MSG_COBRA[i] + falta); cob.push(i); await db.hset("valores:cobranca", a.dia, JSON.stringify(cob)); out.cobrou = i + 1; } catch (e) { out.erroCobranca = e.message; }
  return out;
}
module.exports = { tabela, tick, puxaTete, leLista, lePlanilha, chave, modeloDe, gbDe, precos, GRUPO };

// Webhooks: avisa endereços cadastrados pelo Paulo quando entra venda nova. Só HTTPS, nunca rede interna.
const crypto = require("crypto");
const CH = "mp:webhooks", ENV = "mp:wh:enviadas";

async function lista(db) { try { return JSON.parse((await db.hget(CH, "v")) || "[]"); } catch { return []; } }
async function grava(db, L) { await db.hset(CH, "v", JSON.stringify(L)); }
function urlOk(u) {
  let x; try { x = new URL(String(u || "").trim()); } catch { throw new Error("Endereço inválido"); }
  if (x.protocol !== "https:") throw new Error("Use um endereço que comece com https://");
  const h = x.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || /^(\d+\.){3}\d+$/.test(h) || h.includes(":")) throw new Error("Use o endereço público do serviço (com nome, não número IP)");
  return x.toString();
}
async function adiciona(db, url) {
  const L = await lista(db); if (L.length >= 5) throw new Error("No máximo 5 webhooks");
  const u = urlOk(url); if (L.some(w => w.url === u)) throw new Error("Esse endereço já está cadastrado");
  const w = { id: crypto.randomBytes(6).toString("hex"), nome: "", ativo: true, eventos: ["venda.nova"], url: u, segredo: crypto.randomBytes(18).toString("base64url"), criado: new Date().toISOString(), ultimo: null };
  L.push(w); await grava(db, L); return w;
}
const EVENTOS = ["venda.nova", "venda.editada", "venda.cancelada"];
async function edita(db, id, m) {
  const L = await lista(db), w = L.find(x => x.id === id); if (!w) throw new Error("Webhook não encontrado");
  if (m.url != null) { const u = urlOk(m.url); if (L.some(x => x.id !== id && x.url === u)) throw new Error("Esse endereço já está cadastrado"); w.url = u; }
  if (m.nome != null) w.nome = String(m.nome).trim().slice(0, 60);
  if (m.ativo != null) w.ativo = !!m.ativo;
  if (Array.isArray(m.eventos)) { const e = m.eventos.filter(x => EVENTOS.includes(x)); if (!e.length) throw new Error("Escolha pelo menos um evento"); w.eventos = e; }
  if (m.novoSegredo) w.segredo = crypto.randomBytes(18).toString("base64url");
  await grava(db, L); return w;
}
const quer = (w, ev) => w.ativo !== false && (w.eventos || ["venda.nova"]).includes(ev);
// Evento avulso (venda do site editada ou cancelada, ou nova)
async function dispara(db, evento, dados) { let n = 0; for (const w of await lista(db)) { if (!quer(w, evento)) continue; if (evento === "venda.nova" && dados.venda && !(await db.hsetnx(ENV, w.id + ":" + dados.venda.id, "1").catch(() => true))) continue; const r = await envia(w, { evento, enviado_em: new Date().toISOString(), ...dados }); await registra(db, w.id, r); n++; } return n; }
async function remove(db, id) { await grava(db, (await lista(db)).filter(w => w.id !== id)); }
async function envia(w, corpo) {
  const txt = JSON.stringify(corpo), ass = crypto.createHmac("sha256", w.segredo).update(txt).digest("hex");
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(w.url, { method: "POST", redirect: "manual", signal: ctl.signal, headers: { "Content-Type": "application/json", "X-MiamiPhone-Evento": corpo.evento, "X-MiamiPhone-Assinatura": "sha256=" + ass }, body: txt }); return { ok: r.ok, status: r.status }; }
  catch (e) { return { ok: false, status: 0, erro: e.name === "AbortError" ? "demorou mais de 8s" : String(e.message).slice(0, 80) }; }
  finally { clearTimeout(t); }
}
async function registra(db, id, r) { const L = await lista(db), w = L.find(x => x.id === id); if (w) { w.ultimo = { em: new Date().toISOString(), ...r }; await grava(db, L); } }
async function testa(db, id) {
  const w = (await lista(db)).find(x => x.id === id); if (!w) throw new Error("Webhook não encontrado");
  const r = await envia(w, { evento: "teste", enviado_em: new Date().toISOString(), mensagem: "Teste do Miami Phone" }); await registra(db, id, r); return r;
}
// Vendas concluídas depois que cada webhook foi criado e ainda não avisadas. q = consulta no banco próprio.
async function disparaNovas(db, q) {
  const L = await lista(db); if (!L.length) return { enviados: 0 };
  const desde = L.map(w => w.criado).sort()[0];
  const V = await q("select v.id_mf id, to_char(v.data,'YYYY-MM-DD\"T\"HH24:MI:SS') data, v.status, v.total::float8 total, v.cliente_nome cliente, v.vendedor, v.tipo_venda, coalesce(json_agg(json_build_object('produto',i.produto,'quantidade',i.quantidade::float8,'valor',i.valor_total::float8)) filter (where i.id is not null),'[]') itens from public.vendas v left join public.venda_itens i on i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf where v.loja_id=1 and v.status='concluido' and v.data >= ($1::timestamptz at time zone 'America/Sao_Paulo') - interval '1 day' group by v.id_mf order by v.data limit 50", [desde]);
  let n = 0;
  for (const w of L) for (const v of V) {
    if (!quer(w, "venda.nova")) continue;
    if (v.data < w.criado.slice(0, 19)) continue;
    if (!(await db.hsetnx(ENV, w.id + ":" + v.id, "1").catch(() => false))) continue;
    const r = await envia(w, { evento: "venda.nova", enviado_em: new Date().toISOString(), venda: v }); await registra(db, w.id, r); n++;
  }
  return { enviados: n };
}
module.exports = { lista, adiciona, remove, testa, disparaNovas, urlOk, edita, dispara, EVENTOS };

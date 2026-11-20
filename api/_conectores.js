// CONECTORES DA DIANA: SellFlux (leads e etiquetas para remarketing) e Metrito (venda atribuída à campanha).
// Os dois recebem por um endereço de webhook da conta da loja, colado em DIANA › Integrações.
// - Metrito ("integração personalizada"): cada venda concluída no Miami Phone vai como transação aprovada (valor em centavos,
//   cliente, produtos, forma de pagamento e a UTM do anúncio de onde o cliente veio); venda cancelada depois vai como "refunded".
// - SellFlux (webhook de lead personalizado): venda concluída (etiqueta compra-realizada) e o caminho no CRM da DIANA
//   (negócio criado, etapa, ganho, perdido), cada um com etiquetas para as automações de lá.
// Nada é enviado antes do conector ser ligado, e só vendas a partir do momento em que foi ligado (sem despejar o histórico).
const { conecta } = require("./_mensagens");
const H = "conect:cfg", ENV = "conect:env";
const NOMES = { sellflux: "SellFlux", metrito: "Metrito" };

const so = s => String(s || "").replace(/\D/g, "");
const tel55 = t => { let d = so(t); if (!d) return ""; if (d.length <= 11) d = "55" + d; return d; };
const slug = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const centavos = v => Math.round((+v || 0) * 100);
const isoBR = d => { const x = new Date(d); if (isNaN(x)) return new Date().toISOString(); return new Date(x.getTime() - 3 * 3600e3).toISOString().slice(0, 19) + "-03:00"; };

function urlOk(nome, u) {
  let x; try { x = new URL(String(u || "").trim()); } catch { throw Object.assign(new Error("Endereço inválido"), { status: 400 }); }
  if (x.protocol !== "https:") throw Object.assign(new Error("Use o endereço que começa com https://"), { status: 400 });
  const h = x.hostname.toLowerCase();
  const ok = nome === "sellflux" ? /(^|\.)sellflux\.(app|com|com\.br)$/.test(h) : /(^|\.)metrito\.com$/.test(h);
  if (!ok) throw Object.assign(new Error(nome === "sellflux" ? "Cole o webhook do SellFlux (endereço sellflux.app)" : "Cole o webhook do Metrito (endereço metrito.com)"), { status: 400 });
  return x.toString();
}

async function cfg(db) {
  const h = (await db.hgetall(H).catch(() => ({}))) || {}, out = {};
  for (const n of Object.keys(NOMES)) { let c = {}; try { c = JSON.parse(h[n] || "{}"); } catch (_) {} out[n] = { ligado: false, url: "", desde: null, enviados: 0, ultimo: null, ...c }; }
  return out;
}
async function grava(db, nome, c) { await db.hset(H, nome, JSON.stringify(c)); }
// para a tela: o endereço aparece mascarado (é a chave da conta)
const publico = C => Object.fromEntries(Object.entries(C).map(([n, c]) => [n, { ...c, url: c.url ? c.url.replace(/([^/]{6})[^/]{6,}$/, "$1…") : "", temUrl: !!c.url }]));

async function salva(db, { nome, url, ligado }) {
  if (!NOMES[nome]) throw Object.assign(new Error("Conector desconhecido"), { status: 400 });
  const C = await cfg(db), c = C[nome];
  if (url != null && String(url).trim()) c.url = urlOk(nome, url);
  if (ligado != null) { if (ligado && !c.url) throw Object.assign(new Error("Cole o endereço do webhook antes de ligar"), { status: 400 }); if (ligado && !c.ligado) c.desde = new Date().toISOString(); c.ligado = !!ligado; }
  await grava(db, nome, c); return publico(await cfg(db));
}

async function post(url, corpo) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
  try { const r = await fetch(url, { method: "POST", redirect: "manual", signal: ctl.signal, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(corpo) }); const tx = r.ok ? "" : (await r.text().catch(() => "")).slice(0, 160); return { ok: r.ok, status: r.status, erro: tx || undefined }; }
  catch (e) { return { ok: false, status: 0, erro: e.name === "AbortError" ? "demorou mais de 9 s" : String(e.message).slice(0, 100) }; }
  finally { clearTimeout(t); }
}
async function registra(db, nome, r, oque) {
  const C = await cfg(db), c = C[nome]; c.ultimo = { em: new Date().toISOString(), oque, ...r }; if (r.ok) c.enviados = (c.enviados || 0) + 1;
  c.hist = [{ em: c.ultimo.em, oque, ok: r.ok, status: r.status, erro: r.erro }, ...(c.hist || [])].slice(0, 12);
  await grava(db, nome, c);
}

// ---------- montagem dos envios ----------
const metodo = f => { const x = String(f || "").toUpperCase(); return /PIX/.test(x) ? "pix" : /CR[EÉ]DITO|PARCELAMENTO|VISA|ELO|MASTER/.test(x) && !/CLIENTE/.test(x) ? "credit_card" : "unknown"; };
async function origemPorTel(db) {
  const O = (await db.hgetall("origem:tel").catch(() => ({}))) || {}, out = {};
  for (const [t, v] of Object.entries(O)) { try { out[so(t).slice(-8)] = JSON.parse(v); } catch (_) {} }
  return out;
}
const utmDe = o => o ? { source: /insta/i.test(o.plataforma || "") ? "instagram" : "facebook", medium: "cpc", campaign: String(o.campanha || o.nome || "").slice(0, 120), content: String(o.adId || "").slice(0, 60), term: String(o.nome || "").slice(0, 120) } : { source: "loja", medium: "organico", campaign: "", content: "", term: "" };

function metritoVenda(v, o, status) {
  return {
    transaction: {
      id: "miami-" + v.id, status, currency: "BRL", value: centavos(v.total),
      customer: { name: v.cliente || "Cliente", email: v.email || "", phone: v.tel ? "+" + tel55(v.tel) : "", address: { city: v.cidade || "", state: v.estado || "", country: "BR" } },
      products: (v.itens || []).map((i, k) => ({ id: String(i.id || v.id + "-" + k), product_name: i.produto || "Produto", quantity: Math.max(1, Math.round(+i.quantidade || 1)), value: centavos(i.valor) })),
      payment: { method: metodo(v.forma), installments: 1 },
      commission_currency: "BRL", commission_value: centavos(v.total),
      created_at: isoBR(v.data), updated_at: isoBR(Date.now()),
    },
    utm: utmDe(o),
  };
}
function sellfluxLead(url, d) {
  const code = (String(url).split("/").filter(Boolean).pop() || "").split("?")[0];
  return { name: d.nome || "Cliente", email: d.email || "", phone: tel55(d.tel), ID: String(d.id || ""), tags: d.tags, convert_to_lead: true, create_lead: true, auto_convert: true, reque_code: code, origin: "custom",
    produtos_lista: d.produtos || "", valor_total: d.valor != null ? (+d.valor || 0).toFixed(2) : "", data_pedido: d.data || new Date().toISOString(),
    custom_fields: { loja: "Miami Place", origem: d.origem || "", vendedor: d.vendedor || "", etapa: d.etapa || "", funil: d.funil || "", motivo_perda: d.motivo || "" } };
}

// ---------- relógio: vendas concluídas (e canceladas) desde que cada conector foi ligado ----------
async function tick(db) {
  const C = await cfg(db), ativos = Object.entries(C).filter(([, c]) => c.ligado && c.url && c.desde);
  if (!ativos.length) return { ligados: 0 };
  const desde = ativos.map(([, c]) => c.desde).sort()[0], out = {};
  const k = await conecta();
  let V;
  try {
    V = (await k.query(`select v.id_mf id, v.data, v.status, v.total::float8 total, v.cliente_nome cliente, v.vendedor, c.telefone tel, c.email, c.cidade, c.estado,
        (select string_agg(distinct x.forma, ',') from public.caixa x where x.loja_id=v.loja_id and x.venda_id_mf=v.id_mf) forma,
        coalesce((select json_agg(json_build_object('id', i.id, 'produto', i.produto, 'quantidade', i.quantidade::float8, 'valor', i.valor_total::float8)) from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf), '[]') itens
      from public.vendas v left join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf
      where v.status in ('concluido','cancelada') and (v.data >= $1::timestamptz - interval '3 hours' or v.status='cancelada' and v.data > now() - interval '30 days') order by v.data limit 200`, [desde])).rows;
  } finally { await k.end().catch(() => {}); }
  const org = await origemPorTel(db);
  for (const [nome, c] of ativos) {
    let n = 0;
    for (const v of V) {
      if (n >= 15) break; // no máximo 15 por rodada e conector (o relógio volta em 2 min)
      const cancel = v.status === "cancelada";
      if (!cancel && new Date(v.data) < new Date(Date.parse(c.desde) - 3 * 3600e3)) continue;
      const ch = nome + ":" + v.id + (cancel ? ":c" : "");
      if (cancel && !(await db.hget(ENV, nome + ":" + v.id))) continue; // só avisa cancelamento do que foi enviado como venda
      if (!(await db.hsetnx(ENV, ch, String(Date.now())).catch(() => false))) continue;
      const o = org[so(v.tel).slice(-8)] || null, prods = (v.itens || []).map(i => i.produto).filter(Boolean).join(" + ");
      const r = nome === "metrito"
        ? await post(c.url, metritoVenda(v, o, cancel ? "refunded" : "approved"))
        : await post(c.url, sellfluxLead(c.url, { id: "venda-" + v.id, nome: v.cliente, tel: v.tel, email: v.email, produtos: prods, valor: v.total, data: new Date(v.data).toISOString(), vendedor: v.vendedor, origem: o ? "anuncio" : "loja",
            tags: cancel ? ["miami-phone", "venda-cancelada"] : ["miami-phone", "compra-realizada", ...(o ? ["veio-do-anuncio"] : []), ...[...new Set((v.itens || []).map(i => slug(String(i.produto || "").split(/\s+/).slice(0, 3).join(" "))).filter(Boolean))].slice(0, 3).map(s => "comprou-" + s)] }));
      if (!r.ok) await db.hdel(ENV, ch).catch(() => {}); // tenta de novo na próxima rodada
      await registra(db, nome, r, (cancel ? "Cancelamento" : "Venda") + " #" + v.id); n++;
      if (!r.ok && r.status !== 0 && r.status < 500) break; // endereço errado: não insiste com as outras
    }
    out[nome] = n;
  }
  return out;
}

// ---------- CRM da DIANA → SellFlux (chamado por api/_negocios.js) ----------
async function negocio(db, ev, n, extra = {}) {
  try {
    const c = (await cfg(db)).sellflux; if (!c.ligado || !c.url || !n || !n.tel) return;
    const tags = ["diana-crm", ev === "criado" ? "negocio-novo" : ev === "etapa" ? "etapa-" + slug(extra.etapa) : ev === "ganho" ? "negocio-ganho" : ev === "perdido" ? "negocio-perdido" : "negocio-" + slug(ev)];
    if (ev === "perdido" && extra.motivo) tags.push("perdido-" + slug(extra.motivo));
    const r = await post(c.url, sellfluxLead(c.url, { id: "neg-" + n.id, nome: n.nome, tel: n.tel, produtos: n.produto || "", valor: n.valor, vendedor: n.vendedor, origem: n.origem, etapa: extra.etapa || "", funil: extra.funil || "", motivo: extra.motivo || "", tags }));
    await registra(db, "sellflux", r, "CRM: " + tags[1] + " · " + (n.nome || "cliente"));
  } catch (_) {}
}

async function testa(db, { nome }) {
  const c = (await cfg(db))[nome]; if (!c || !c.url) throw Object.assign(new Error("Cole o endereço do webhook primeiro"), { status: 400 });
  const agora = new Date().toISOString();
  const r = nome === "metrito"
    ? await post(c.url, metritoVenda({ id: "teste-" + Date.now(), total: 1, cliente: "Teste DIANA", tel: "", email: "", data: agora, forma: "PIX", itens: [{ id: "teste", produto: "Teste de integração", quantidade: 1, valor: 1 }] }, null, "pending"))
    : await post(c.url, sellfluxLead(c.url, { id: "teste-" + Date.now(), nome: "Teste DIANA", tel: "5512999999999", tags: ["diana-teste"] }));
  await registra(db, nome, r, "Teste");
  return { ...r, conectores: publico(await cfg(db)) };
}

module.exports = { cfg: async db => publico(await cfg(db)), salva, testa, tick, negocio, _int: { metritoVenda, sellfluxLead, metodo, urlOk } };

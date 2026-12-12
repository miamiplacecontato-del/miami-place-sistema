// CRM NATIVO DA DIANA — substitui as ferramentas do DataCrazy (03/12/2026, pedido do Paulo: "ter um sistema independente").
// A tela do CRM (ficha do cliente, funil, ganhar/perder, notas, vendedor) já falava o "idioma" do DataCrazy (DATACRAZY_business_move_stage etc.).
// Em vez de reescrever a tela, este módulo responde as MESMAS operações, no MESMO formato, usando o banco da loja (Supabase):
//   crm_funil / crm_negocio / crm_ativ (api/_negocios.js) · wa_mensagens (conversas) · conv_vendedor (vendedor da conversa) · Redis (notas e origem).
// Identificação: o "lead" é o telefone com DDI (ex.: 5512988758254). O "negócio" é o id do crm_negocio.
const { conecta } = require("./_mensagens");
const N = require("./_negocios");

const so = s => String(s || "").replace(/\D/g, "");
const tel55 = t => { let d = so(t); if (!d) return ""; if (d.length <= 11) d = "55" + d; return d; };
const f8 = t => so(t).slice(-8);
const erro = (m, status = 400, code = "valor") => Object.assign(new Error(m), { status, code });
const cap = s => String(s || "").trim().toLowerCase().replace(/(^|\s)(\S)/g, (m, e, c) => e + c.toUpperCase());
const STATUS = { aberto: "in_process", ganho: "won", perdido: "lost" };

async function db1(f) { const k = await conecta(); try { return await f(k); } finally { await k.end().catch(() => {}); } }
const funisDe = async k => (await k.query("select id, nome, ordem, etapas from public.crm_funil order by ordem, criado_em")).rows;
const funilDaEtapa = (F, etapa) => F.find(f => (f.etapas || []).some(e => e.id === etapa));

// negócio do CRM próprio → "business" do DataCrazy (o que a tela já sabe ler)
const biz = n => ({ id: String(n.id), status: STATUS[n.status] || "in_process", stageId: n.etapa_id, pipelineId: n.funil_id, total: +n.valor || 0,
  leadId: n.tel || ("n" + n.id), leadName: n.nome || n.titulo || "Sem nome", attendantId: n.vendedor || "", attendantName: cap(n.vendedor || ""),
  lastMovedAt: n.movido_em ? new Date(n.movido_em).toISOString() : "", updatedAt: n.movido_em ? new Date(n.movido_em).toISOString() : "", createdAt: n.criado_em ? new Date(n.criado_em).toISOString() : "",
  lossReason: n.motivo ? { name: n.motivo } : null, title: n.titulo || "", product: n.produto || "" });

// ---------- lista de funis com etapas (formato do DataCrazy: stages[{id,name,index,color}]) ----------
async function pipes() {
  return db1(async k => (await funisDe(k)).map(f => ({ id: f.id, name: f.nome, stages: (f.etapas || []).map((e, i) => ({ id: e.id, name: e.nome, index: i, color: e.cor || "" })) })));
}

// vendedores (atendentes): quem já tem negócio + quem tem acesso no app
async function atendentes(db) {
  const nomes = new Map();
  await db1(async k => { for (const r of (await k.query("select distinct upper(vendedor) v from public.crm_negocio where coalesce(vendedor,'')<>''")).rows) nomes.set(r.v.split(/\s+/)[0], 1); });
  try { const us = (await db.hgetall("usuarios")) || {}; for (const raw of Object.values(us)) { const u = JSON.parse(raw); if (u.tipo === "app" || u.tipo === "crm") nomes.set(String(u.nome).toUpperCase().split(/\s+/)[0], 1); } } catch (_) {}
  for (const b of ["PAULO", "LUIZ", "LIA"]) nomes.set(b, 1);
  return [...nomes.keys()].filter(Boolean).sort().map(v => ({ id: v, userId: v, name: cap(v) }));
}

// ---------- o cliente (lead) a partir do telefone ----------
async function achaLead(db, id, tel) {
  const t = tel55(tel || id), a = f8(t);
  if (a.length < 8) return null;
  return db1(async k => {
    const m = (await k.query("select chat, contato from public.wa_mensagens where right(telefone,8)=$1 order by criado_em desc limit 40", [a])).rows;
    const n = (await k.query("select nome, tel, vendedor from public.crm_negocio where right(tel,8)=$1 order by movido_em desc limit 1", [a])).rows[0];
    const chat = (m.find(x => /@(c\.us|lid|s\.whatsapp\.net)$/.test(x.chat)) || m[0] || {}).chat || "";
    const contato = (m.find(x => x.contato) || {}).contato || "";
    let vend = ""; if (m.length) { const cv = (await k.query("select vendedor from public.conv_vendedor where chat = any($1) limit 1", [[...new Set(m.map(x => x.chat))]])).rows[0]; vend = cv ? String(cv.vendedor).split(/,\s*/)[0] : ""; }
    if (!vend && n && n.vendedor) vend = cap(n.vendedor);
    const nome = (n && n.nome) || contato || "";
    if (!m.length && !n) return null;
    const notes = db ? await db.hget("lead:notas", t).catch(() => null) : null;
    return { chat, lead: { id: t, name: nome || "Cliente " + t.slice(-4), phone: "+" + t, rawPhone: t, notes: notes || "", image: "", attendant: vend ? { userId: vend.toUpperCase().split(/\s+/)[0], name: vend } : null } };
  });
}
async function ficha(db, { id, tel, conv, criar, nome }) {
  let L = await achaLead(db, id, tel);
  if (!L && criar === "1" && so(tel).length >= 10) { const t = tel55(tel); L = { chat: "", lead: { id: t, name: String(nome || "").trim().slice(0, 80) || "Cliente " + t.slice(-4), phone: "+" + t, rawPhone: t, notes: "", image: "", attendant: null, criado: true } }; }
  if (!L) throw erro("Cliente não achado no CRM", 404, "nao_achado");
  const a = f8(L.lead.id);
  const B = await db1(async k => (await k.query("select * from public.crm_negocio where right(tel,8)=$1 order by (status='aberto') desc, movido_em desc limit 50", [a])).rows);
  const o = db ? await db.hget("lead:origem", L.lead.id).catch(() => null) : null;
  const c = conv ? { id: conv } : L.chat ? { id: "w:" + L.chat } : null;
  return { lead: L.lead, biz: B.map(biz), conv: c, origem: o ? JSON.parse(o) : null };
}

// ---------- as "ferramentas" (mesmos nomes e formatos do DataCrazy) ----------
async function ferramenta(db, tool, args, por) {
  args = args || {};
  const lista = (data, extra) => ({ data, count: data.length, ...(extra || {}) });
  switch (tool) {
    case "DATACRAZY_pipeline_list": return lista((await pipes()).map(p => ({ id: p.id, name: p.name })));
    case "DATACRAZY_pipeline_stage_list": { const p = (await pipes()).find(x => x.id === args.pipelineId); return lista(p ? p.stages : []); }
    case "DATACRAZY_attendant_list": return lista(await atendentes(db));
    case "DATACRAZY_loss_reason_list": return lista((await N.motivos(db)).map(m => ({ id: m, name: m })));
    case "DATACRAZY_business_list_by_stage": {
      const lim = Math.min(200, +args.limit || 60), ab = await db1(async k => {
        const F = await funisDe(k), f = funilDaEtapa(F, args.stageId);
        const q = await k.query("select * from public.crm_negocio where etapa_id=$1 and status='aberto' " + (f ? "and funil_id=$2 " : "") + "order by movido_em desc limit $" + (f ? 3 : 2), f ? [args.stageId, f.id, lim] : [args.stageId, lim]);
        const c = await k.query("select count(*)::int n from public.crm_negocio where etapa_id=$1 and status='aberto' " + (f ? "and funil_id=$2" : ""), f ? [args.stageId, f.id] : [args.stageId]);
        return { rows: q.rows, n: c.rows[0].n };
      });
      return { data: ab.rows.map(biz), count: ab.n };
    }
    case "DATACRAZY_lead_list": {
      const s = String(args.search || "").trim(), d = so(s), lim = Math.min(30, +args.limit || 20);
      const R = await db1(async k => {
        const porTel = d.length >= 6 ? (await k.query("select distinct on (right(telefone,8)) telefone, contato from public.wa_mensagens where telefone like '%'||$1||'%' order by right(telefone,8), criado_em desc limit $2", [d.length > 11 ? d.slice(2) : d, lim])).rows : [];
        const porNome = s.length >= 3 && !d ? (await k.query("select distinct on (right(tel,8)) tel as telefone, nome as contato from public.crm_negocio where nome ilike '%'||$1||'%' and tel is not null order by right(tel,8), movido_em desc limit $2", [s, lim])).rows : [];
        const porCont = s.length >= 3 && !d ? (await k.query("select distinct on (right(telefone,8)) telefone, contato from public.wa_mensagens where contato ilike '%'||$1||'%' and telefone is not null order by right(telefone,8), criado_em desc limit $2", [s, lim])).rows : [];
        return [...porTel, ...porNome, ...porCont];
      });
      const vistos = new Set(), out = [];
      for (const r of R) { const t = tel55(r.telefone); if (!t || vistos.has(f8(t))) continue; vistos.add(f8(t)); out.push({ id: t, name: r.contato || "Cliente " + t.slice(-4), phone: "+" + t, rawPhone: t, attendant: null }); if (out.length >= lim) break; }
      return lista(out);
    }
    case "DATACRAZY_lead_create": { const t = tel55(args.phone); if (!t) throw erro("Informe o telefone do cliente"); return { id: t, name: String(args.name || "").slice(0, 80) || "Cliente " + t.slice(-4), phone: "+" + t, rawPhone: t }; }
    case "DATACRAZY_lead_update_notes": { const t = tel55(args.id); if (!t || !db) throw erro("Cliente inválido"); await db.hset("lead:notas", t, String(args.notes || "").slice(0, 8000)); await require("./_dcespelho").poe(db, { t: "leadnota", tel: t, texto: String(args.notes || "") }); return { ok: true }; }
    case "DATACRAZY_lead_update_attendant": {
      const t = tel55(args.id), nome = cap(args.userId); if (!t || !nome) throw erro("Escolha o vendedor");
      await db1(async k => { const ch = (await k.query("select distinct chat from public.wa_mensagens where right(telefone,8)=$1 and chat !~ '@g.us$'", [f8(t)])).rows;
        for (const c of ch) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'crm') on conflict (chat) do update set vendedor=excluded.vendedor", [c.chat, nome]); });
      await require("./_dcespelho").poe(db, { t: "leadvend", tel: t, vendedor: nome });
      return { ok: true };
    }
    case "DATACRAZY_business_create": {
      const t = tel55(args.leadId), L = await achaLead(db, t, t), F = await db1(funisDe), f = funilDaEtapa(F, args.stageId);
      if (!f) throw erro("Etapa inválida");
      const n = await N.salva(db, { funil: f.id, etapa: args.stageId, tel: t, nome: L ? L.lead.name : "", origem: "CRM", vendedor: L && L.lead.attendant ? L.lead.attendant.userId : "", distribuir: !(L && L.lead.attendant) }, por);
      return { id: String(n.id), data: { id: String(n.id) } };
    }
    case "DATACRAZY_business_move_stage": { const F = await db1(funisDe), f = funilDaEtapa(F, args.destinationStageId); if (!f) throw erro("Etapa inválida"); await N.move(db, { id: args.id, etapa: args.destinationStageId, funil: f.id }, por); return { ok: true }; }
    case "DATACRAZY_business_won": await N.fecha(db, { id: args.id, status: "ganho" }, por); return { ok: true };
    case "DATACRAZY_business_lose": await N.fecha(db, { id: args.id, status: "perdido", motivo: args.lossReasonId || "Outro", obs: args.justification }, por); return { ok: true };
    case "DATACRAZY_business_update_total": await N.salva(db, { id: args.id, valor: String(+args.total || 0).replace(".", ",") }, por); return { ok: true };
    case "DATACRAZY_business_update_attendant": await N.salva(db, { id: args.id, vendedor: String(args.userId || "").toUpperCase().split(/\s+/)[0] }, por); return { ok: true };
    case "DATACRAZY_conversation_find_or_create_by_phone": {
      const t = tel55(args.phone), L = await achaLead(db, t, t); return { id: "w:" + ((L && L.chat) || t + "@c.us") };
    }
    default: throw erro("Essa operação não existe mais depois que o DataCrazy foi desligado (" + tool + ")", 410, "desligado");
  }
}
module.exports = { ficha, pipes, ferramenta, achaLead };

// CRM PRÓPRIO DA DIANA — NEGÓCIOS (fase 2 da independência do DataCrazy)
// Ideias tiradas do Frappe CRM e do Krayin (quadro por etapa, histórico, tarefas, ganho/perdido com motivo, prazo por etapa,
// distribuição entre vendedores) e do visitas.redeliceu (visita agendada na loja com lembrete).
// Guarda tudo no banco da loja (Supabase): crm_funil, crm_negocio, crm_ativ.
// Enquanto o DataCrazy estiver ligado: "Importar do DataCrazy" copia funis, etapas, motivos de perda e negócios em andamento;
// o relógio sincroniza a cada 30 min; mover/ganhar/perder aqui também move lá (negócios que vieram de lá).
// Liga com o resto: venda concluída no Miami Phone vira "ganho" sozinha; mover etapa e ganhar disparam as automações da DIANA.
const { conecta } = require("./_mensagens");

const ESQ = `create table if not exists public.crm_funil (id text primary key, nome text not null, ordem int default 0, etapas jsonb not null default '[]'::jsonb, dc_id text, criado_em timestamptz default now());
create table if not exists public.crm_negocio (id bigserial primary key, funil_id text not null, etapa_id text not null, tel text, nome text, titulo text, valor numeric default 0, produto text, vendedor text, origem text,
  status text not null default 'aberto', motivo text, dc_id text unique, criado_em timestamptz default now(), movido_em timestamptz default now(), fechado_em timestamptz, venda_id bigint, campos jsonb default '{}'::jsonb);
create index if not exists crm_negocio_quadro on public.crm_negocio (funil_id, status);
create index if not exists crm_negocio_tel on public.crm_negocio (right(tel, 8));
create table if not exists public.crm_ativ (id bigserial primary key, negocio_id bigint not null, tipo text not null, texto text, quando timestamptz, feito boolean default false, avisado boolean default false, por text, criado_em timestamptz default now());
create index if not exists crm_ativ_neg on public.crm_ativ (negocio_id, criado_em desc);
create index if not exists crm_ativ_agenda on public.crm_ativ (feito, quando) where quando is not null;
alter table public.crm_funil enable row level security; alter table public.crm_negocio enable row level security; alter table public.crm_ativ enable row level security;`;
let esq = false;
async function pg(f) {
  const k = await conecta();
  try {
    if (!esq) { await k.query(ESQ); await k.query("revoke all on public.crm_funil, public.crm_negocio, public.crm_ativ from anon, authenticated").catch(() => {}); esq = true; }
    return await f(k);
  } finally { await k.end().catch(() => {}); }
}

const so = s => String(s || "").replace(/\D/g, "");
const tel55 = t => { let d = so(t); if (!d) return ""; if (d.length <= 11) d = "55" + d; return d; };
const novoId = () => Math.random().toString(36).slice(2, 9);
const txt = (s, n = 300) => String(s == null ? "" : s).trim().slice(0, n);
const erro = (m, code = "valor") => Object.assign(new Error(m), { code, status: 400 });

// funil que nasce quando ainda não existe nenhum (o caminho de uma venda de iPhone na loja)
const PADRAO = { id: "vendas", nome: "Vendas", etapas: [
  { id: "novo", nome: "Novo contato", cor: "#5aa9ff", sla_h: 2 },
  { id: "atend", nome: "Em atendimento", cor: "#9b8cff", sla_h: 24 },
  { id: "orc", nome: "Orçamento enviado", cor: "#ffb03a", sla_h: 48 },
  { id: "visita", nome: "Visita agendada", cor: "#f4d06a", sla_h: 72 },
  { id: "negoc", nome: "Negociação", cor: "#ff7b7b", sla_h: 48 },
] };
const MOTIVOS = ["Preço", "Comprou em outro lugar", "Sumiu / não respondeu", "Sem o modelo em estoque", "Não aprovou crédito / parcelamento", "Desistiu da compra", "Só pesquisando"];

async function funis(k) {
  let L = (await k.query("select id, nome, ordem, etapas, dc_id from public.crm_funil order by ordem, criado_em")).rows;
  if (!L.length) { await k.query("insert into public.crm_funil (id, nome, ordem, etapas) values ($1,$2,0,$3) on conflict do nothing", [PADRAO.id, PADRAO.nome, JSON.stringify(PADRAO.etapas)]); L = [{ ...PADRAO, ordem: 0, dc_id: null }]; }
  return L;
}
async function ativ(k, negocio_id, tipo, texto, por, extra = {}) {
  return (await k.query("insert into public.crm_ativ (negocio_id, tipo, texto, por, quando, feito) values ($1,$2,$3,$4,$5,$6) returning *",
    [negocio_id, tipo, txt(texto, 2000), por || null, extra.quando || null, extra.feito == null ? (tipo !== "tarefa" && tipo !== "visita") : extra.feito])).rows[0];
}

// ---------- automações e DataCrazy (sempre "melhor esforço": nunca impedem a mudança aqui) ----------
async function dispara(db, ev, n) {
  if (!n.tel) return;
  try { const X = require("./_dianaexec"), k = await conecta(); try { const d = await X.dispara(k, db, ev, { tel: n.tel, nome: n.nome }); if ((d || []).some(x => x.exec)) await X.cutuca().catch(() => {}); } finally { await k.end().catch(() => {}); } } catch (_) {}
}
async function dcAcao(acao, corpo) {
  if (!process.env.DATACRAZY_API_TOKEN) return { pulou: true };
  try { await require("./_dc").dcGet("/businesses/actions/" + acao, corpo); return { ok: true }; } catch (e) { return { erro: e.message }; }
}

// ---------- quadro ----------
async function quadro(db, { funil, vendedor } = {}) {
  return pg(async k => {
    const F = await funis(k); let f = F.find(x => x.id === funil);
    if (!f) { const top = (await k.query("select funil_id, count(*)::int n from public.crm_negocio where status='aberto' group by 1 order by 2 desc limit 1")).rows[0]; f = (top && F.find(x => x.id === top.funil_id)) || F[0]; }
    const N = (await k.query(`select n.*, (select min(a.quando) from public.crm_ativ a where a.negocio_id=n.id and not a.feito and a.quando is not null) prox,
        (select a.tipo from public.crm_ativ a where a.negocio_id=n.id and not a.feito and a.quando is not null order by a.quando limit 1) prox_tipo
      from public.crm_negocio n where n.funil_id=$1 and n.status='aberto' ${vendedor ? "and upper(coalesce(n.vendedor,''))=upper($2)" : ""} order by n.movido_em desc limit 1500`, vendedor ? [f.id, vendedor] : [f.id])).rows;
    // 16/12 (Paulo: "valor por cliente, saber quanto em dinheiro está parado em cada lugar"): negócio sem valor recebe
    // uma ESTIMATIVA da conversa (valor negociado pela IA ou o preço citado), marcada como estimada (~)
    const sem8 = [...new Set(N.filter(n => !(+n.valor > 0) && n.tel).map(n => String(n.tel).replace(/\D/g, "").slice(-8)).filter(x => x.length === 8))];
    if (sem8.length) { try {
      const E = (await k.query(`select distinct on (t8) t8, vn, vc, iph from (select right(regexp_replace(coalesce(tel,''),'\\D','','g'),8) t8, dados->>'valor_negociado' vn, dados->>'valor_citado' vc, dados->>'iphone_procurado' iph, ultima_msg from public.conv_analise where right(regexp_replace(coalesce(tel,''),'\\D','','g'),8) = any($1::text[])) x order by t8, ultima_msg desc`, [sem8])).rows;
      const M8 = {}; for (const e of E) { let v = +e.vn > 0 ? Math.round(+e.vn) : 0;
        if (!v && e.vc) { const L = (String(e.vc).match(/\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d{3,5}(?:,\d{2})?/g) || []).map(x => +x.replace(/\./g, "").replace(",", ".")).filter(x => x >= 300 && x <= 25000); if (L.length) v = Math.round(Math.max(...L)); }
        if (v) M8[e.t8] = v; }
      for (const n of N) if (!(+n.valor > 0) && n.tel) { const v = M8[String(n.tel).replace(/\D/g, "").slice(-8)]; if (v) n.valor_est = v; }
    } catch (e) { console.info("valor estimado:", e.message); } }
    const R = (await k.query(`select status, count(*)::int n, coalesce(sum(valor),0)::float8 v from public.crm_negocio where funil_id=$1 and status<>'aberto' and fechado_em > now() - interval '30 days' group by status`, [f.id])).rows;
    const vend = (await k.query("select distinct vendedor from public.crm_negocio where vendedor is not null and vendedor<>'' and status='aberto'")).rows.map(r => r.vendedor).sort();
    const res = s => R.find(r => r.status === s) || { n: 0, v: 0 };
    return { funis: F.map(({ id, nome, etapas, dc_id }) => ({ id, nome, etapas, dc: !!dc_id })), funil: f.id, negocios: N.map(limpa), vendedores: vend, motivos: await motivos(db),
      mes: { ganhos: res("ganho"), perdidos: res("perdido") }, dcLigado: !!process.env.DATACRAZY_API_TOKEN, sync: db ? JSON.parse((await db.hget("crm:sync", "ult").catch(() => null)) || "null") : null };
  });
}
const limpa = n => ({ ...n, id: +n.id, valor: +n.valor || 0, valor_est: +n.valor_est || 0, venda_id: n.venda_id ? +n.venda_id : null });

async function motivos(db) {
  const raw = db ? await db.hget("crm:cfg", "motivos").catch(() => null) : null; let L = null; try { L = JSON.parse(raw || "null"); } catch (_) {}
  return Array.isArray(L) && L.length ? L : MOTIVOS;
}

// ---------- ficha do negócio: dados, histórico, conversa e compras do cliente ----------
async function detalhe(id) {
  return pg(async k => {
    const n = (await k.query("select * from public.crm_negocio where id=$1", [+id])).rows[0]; if (!n) throw erro("Negócio não encontrado", "nao_achado");
    const A = (await k.query("select * from public.crm_ativ where negocio_id=$1 order by coalesce(quando, criado_em) desc, id desc limit 200", [n.id])).rows.map(a => ({ ...a, id: +a.id }));
    const f8 = so(n.tel).slice(-8); let msgs = [], compras = [], outros = [];
    if (f8.length === 8) {
      msgs = (await k.query("select de_mim, tipo, left(coalesce(texto,''),400) texto, criado_em from public.wa_mensagens where right(telefone,8)=$1 order by criado_em desc limit 25", [f8]).catch(() => ({ rows: [] }))).rows.reverse();
      compras = (await k.query(`select v.id_mf id, to_char(v.data,'YYYY-MM-DD') dia, v.total::float8 total, v.vendedor, (select string_agg(i.produto, ' + ') from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) itens
        from public.vendas v join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.status='concluido' and right(regexp_replace(coalesce(c.telefone,''),'\\D','','g'),8)=$1 order by v.data desc limit 8`, [f8]).catch(() => ({ rows: [] }))).rows;
      outros = (await k.query("select id, titulo, status, valor::float8 valor, criado_em from public.crm_negocio where right(tel,8)=$1 and id<>$2 order by criado_em desc limit 10", [f8, n.id])).rows.map(x => ({ ...x, id: +x.id }));
    }
    return { negocio: limpa(n), atividades: A, mensagens: msgs, compras, outros };
  });
}

// ---------- gravar ----------
async function salva(db, b, por) {
  const F = await pg(funis);
  return pg(async k => {
    const campos = { titulo: txt(b.titulo, 120), nome: txt(b.nome, 120), tel: b.tel != null ? tel55(b.tel) : undefined, valor: b.valor != null ? Math.max(0, +String(b.valor).replace(/\./g, "").replace(",", ".") || 0) : undefined,
      produto: txt(b.produto, 160), vendedor: txt(b.vendedor, 60), origem: txt(b.origem, 80) };
    if (b.id) {
      const ant = (await k.query("select * from public.crm_negocio where id=$1", [+b.id])).rows[0]; if (!ant) throw erro("Negócio não encontrado", "nao_achado");
      const mud = []; for (const [c, v] of Object.entries(campos)) if (v !== undefined && b[c] !== undefined && String(v) !== String(ant[c] == null ? "" : ant[c])) mud.push([c, v]);
      if (!mud.length) return limpa(ant);
      await k.query(`update public.crm_negocio set ${mud.map(([c], i) => c + "=$" + (i + 2)).join(", ")} where id=$1`, [ant.id, ...mud.map(x => x[1])]);
      if (mud.some(([c]) => c === "vendedor")) { await ativ(k, ant.id, "sistema", "Vendedor: " + (campos.vendedor || "ninguém"), por); await require("./_dcespelho").poe(db, { t: "neg", acao: "vendedor", id: ant.id }); }
      return limpa((await k.query("select * from public.crm_negocio where id=$1", [ant.id])).rows[0]);
    }
    const f = F.find(x => x.id === b.funil) || F[0], et = (f.etapas.find(e => e.id === b.etapa) || f.etapas[0] || {}).id;
    if (!et) throw erro("O funil não tem etapas");
    if (!campos.nome && !campos.tel) throw erro("Informe o nome ou o telefone do cliente");
    const vendedor = campos.vendedor || (b.distribuir ? await proximoVendedor(db) : "");
    const n = (await k.query("insert into public.crm_negocio (funil_id, etapa_id, tel, nome, titulo, valor, produto, vendedor, origem) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *",
      [f.id, et, campos.tel || null, campos.nome || null, campos.titulo || campos.produto || null, campos.valor || 0, campos.produto || null, vendedor || null, campos.origem || null])).rows[0];
    await ativ(k, n.id, "sistema", "Negócio criado" + (vendedor ? " · vendedor " + vendedor : ""), por);
    dispara(db, { tipo: "etapa", etapa: (f.etapas.find(e => e.id === et) || {}).nome || "" }, n);
    await require("./_conectores").negocio(db, "criado", n, { funil: f.nome, etapa: (f.etapas.find(e => e.id === et) || {}).nome || "" });
    await require("./_dcespelho").poe(db, { t: "neg", acao: "criado", id: n.id });
    return limpa(n);
  });
}

// distribuição em rodízio entre os vendedores com acesso ao app (como as "regras de atribuição" do Krayin/Frappe)
async function proximoVendedor(db) {
  if (!db) return "";
  const us = (await db.hgetall("usuarios").catch(() => ({}))) || {};
  const V = Object.values(us).map(r => { try { const u = JSON.parse(r); return u.tipo === "app" && !u.inativo ? u.nome : null; } catch { return null; } }).filter(Boolean).sort();
  if (!V.length) return "";
  const n = (+(await db.hget("crm:cfg", "rodizio").catch(() => 0)) || 0) + 1; await db.hset("crm:cfg", "rodizio", String(n)).catch(() => {}); const i = n % V.length;
  return String(V[i]).split(/\s+/)[0].toUpperCase();
}

async function move(db, { id, etapa, funil }, por) {
  const F = await pg(funis);
  const r = await pg(async k => {
    const n = (await k.query("select * from public.crm_negocio where id=$1", [+id])).rows[0]; if (!n) throw erro("Negócio não encontrado", "nao_achado");
    const f = F.find(x => x.id === (funil || n.funil_id)); const e = f && f.etapas.find(x => x.id === etapa); if (!e) throw erro("Etapa inválida");
    if (n.etapa_id === e.id && n.funil_id === f.id && n.status === "aberto") return { n, e, f, igual: true };
    const de = ((F.find(x => x.id === n.funil_id) || { etapas: [] }).etapas.find(x => x.id === n.etapa_id) || {}).nome || "";
    await k.query("update public.crm_negocio set funil_id=$2, etapa_id=$3, movido_em=now(), status='aberto', motivo=null, fechado_em=null where id=$1", [n.id, f.id, e.id]);
    await ativ(k, n.id, "etapa", (de ? de + " → " : "") + e.nome + (f.id !== n.funil_id ? " (funil " + f.nome + ")" : ""), por);
    return { n, e, f, de: { funil: n.funil_id, etapa: n.etapa_id, status: n.status } };
  });
  if (r.igual) return { ok: true };
  dispara(db, { tipo: "etapa", etapa: r.e.nome }, r.n);
  await require("./_conectores").negocio(db, "etapa", r.n, { etapa: r.e.nome, funil: r.f.nome });
  await require("./_dcespelho").poe(db, { t: "neg", acao: "etapa", id: r.n.id }); // DataCrazy: pela fila (api/_dcespelho.js)
  return { ok: true, antes: r.de, dc: r.dc };
}

async function fecha(db, { id, status, motivo, valor, obs }, por) {
  if (!["ganho", "perdido", "aberto"].includes(status)) throw erro("Situação inválida");
  if (status === "perdido" && !txt(motivo)) throw erro("Escolha o motivo da perda");
  const r = await pg(async k => {
    const n = (await k.query("select * from public.crm_negocio where id=$1", [+id])).rows[0]; if (!n) throw erro("Negócio não encontrado", "nao_achado");
    const v = valor != null && valor !== "" ? Math.max(0, +String(valor).replace(/\./g, "").replace(",", ".") || 0) : +n.valor;
    await k.query("update public.crm_negocio set status=$2, motivo=$3, valor=$4, fechado_em=$5 where id=$1", [n.id, status, status === "perdido" ? txt(motivo, 120) : null, v, status === "aberto" ? null : new Date()]);
    await ativ(k, n.id, status === "aberto" ? "sistema" : status, status === "ganho" ? "Ganho" + (v ? " · R$ " + v.toLocaleString("pt-BR") : "") + (obs ? " · " + txt(obs) : "") : status === "perdido" ? "Perdido · " + txt(motivo, 120) + (obs ? " · " + txt(obs) : "") : "Reaberto", por);
    return { n, antes: { status: n.status, motivo: n.motivo, valor: +n.valor } };
  });
  if (status === "ganho") dispara(db, { tipo: "ganho" }, r.n);
  if (status !== "aberto") await require("./_conectores").negocio(db, status, r.n, { motivo });
  await require("./_dcespelho").poe(db, { t: "neg", acao: "fecha", id: r.n.id, obs });
  if (false) {
    if (status === "ganho") r.dc = await dcAcao("win", { ids: [r.n.dc_id] });
    else if (status === "aberto") r.dc = await dcAcao("restore", { ids: [r.n.dc_id] });
    else { const M = db ? JSON.parse((await db.hget("crm:cfg", "motivosDc").catch(() => null)) || "{}") : {}; const mid = M[txt(motivo, 120)] || Object.values(M)[0]; if (mid) r.dc = await dcAcao("lose", { ids: [r.n.dc_id], lossReasonId: mid, justification: txt(obs || motivo, 200) }); }
  }
  return { ok: true, antes: r.antes, dc: r.dc };
}

async function nota(db, { id, tipo, texto, quando }, por) {
  if (!["nota", "tarefa", "visita", "ligacao"].includes(tipo)) throw erro("Tipo inválido");
  if (!txt(texto) && tipo !== "visita") throw erro("Escreva o texto");
  if ((tipo === "tarefa" || tipo === "visita") && !(quando && !isNaN(Date.parse(quando)))) throw erro("Escolha a data e a hora");
  return pg(async k => {
    const n = (await k.query("select id from public.crm_negocio where id=$1", [+id])).rows[0]; if (!n) throw erro("Negócio não encontrado", "nao_achado");
    const a = await ativ(k, n.id, tipo, txt(texto, 2000) || "Visita à loja", por, { quando: quando ? new Date(quando) : null });
    await require("./_dcespelho").poe(db, { t: "nota", id: n.id, tipo, texto: txt(texto, 2000) || "Visita à loja", quando: quando || null, por: por || "" });
    return { ...a, id: +a.id };
  });
}
async function ativFeita(db, { aid, feito }) { return pg(async k => { await k.query("update public.crm_ativ set feito=$2 where id=$1", [+aid, feito !== false]); return { ok: true }; }); }
async function ativApaga(db, { aid }) { return pg(async k => { const a = (await k.query("delete from public.crm_ativ where id=$1 and tipo in ('nota','tarefa','visita','ligacao') returning *", [+aid])).rows[0]; return { ok: true, apagada: a || null }; }); }
async function ativVolta(db, { a }) { return pg(async k => { if (!a || !a.negocio_id) throw erro("Nada para desfazer"); await k.query("insert into public.crm_ativ (negocio_id, tipo, texto, quando, feito, por, criado_em) values ($1,$2,$3,$4,$5,$6,$7)", [+a.negocio_id, a.tipo, a.texto, a.quando, !!a.feito, a.por, a.criado_em]); return { ok: true }; }); }
async function apaga(db, { id }) { return pg(async k => { const n = (await k.query("delete from public.crm_negocio where id=$1 returning *", [+id])).rows[0]; const A = n ? (await k.query("delete from public.crm_ativ where negocio_id=$1 returning *", [n.id])).rows : []; return { ok: true, apagado: n ? { n, A } : null }; }); }
async function volta(db, { apagado }) {
  return pg(async k => {
    const { n, A } = apagado || {}; if (!n || !n.id) throw erro("Nada para desfazer");
    const cols = ["id", "funil_id", "etapa_id", "tel", "nome", "titulo", "valor", "produto", "vendedor", "origem", "status", "motivo", "dc_id", "criado_em", "movido_em", "fechado_em", "venda_id", "campos"];
    await k.query(`insert into public.crm_negocio (${cols.join(",")}) values (${cols.map((_, i) => "$" + (i + 1)).join(",")}) on conflict (id) do nothing`, cols.map(c => c === "campos" ? JSON.stringify(n[c] || {}) : n[c]));
    for (const a of A || []) await k.query("insert into public.crm_ativ (negocio_id, tipo, texto, quando, feito, avisado, por, criado_em) values ($1,$2,$3,$4,$5,$6,$7,$8)", [n.id, a.tipo, a.texto, a.quando, a.feito, a.avisado, a.por, a.criado_em]);
    return { ok: true };
  });
}

// ---------- agenda: tarefas e visitas em aberto (atrasadas, hoje, próximas) ----------
async function agenda(db, { vendedor } = {}) {
  return pg(async k => (await k.query(`select a.id, a.tipo, a.texto, a.quando, a.por, n.id negocio_id, n.nome, n.tel, n.titulo, n.vendedor from public.crm_ativ a join public.crm_negocio n on n.id=a.negocio_id
    where not a.feito and a.quando is not null and a.quando < now() + interval '30 days' ${vendedor ? "and upper(coalesce(n.vendedor,''))=upper($1)" : ""} order by a.quando limit 300`, vendedor ? [vendedor] : [])).rows.map(r => ({ ...r, id: +r.id, negocio_id: +r.negocio_id })));
}

// ---------- relatório: o funil em números (conversão por etapa, motivos de perda, por vendedor, tempo até fechar) ----------
async function relatorio(db, { funil, dias = 30 } = {}) {
  dias = Math.min(365, Math.max(1, +dias || 30));
  return pg(async k => {
    const F = await funis(k), f = F.find(x => x.id === funil) || F[0];
    const ab = (await k.query("select etapa_id, count(*)::int n, coalesce(sum(valor),0)::float8 v from public.crm_negocio where funil_id=$1 and status='aberto' group by etapa_id", [f.id])).rows;
    const fech = (await k.query(`select status, coalesce(vendedor,'(sem vendedor)') vendedor, coalesce(motivo,'') motivo, count(*)::int n, coalesce(sum(valor),0)::float8 v,
      avg(extract(epoch from (fechado_em - criado_em))/86400)::float8 dias from public.crm_negocio where funil_id=$1 and status<>'aberto' and fechado_em > now() - ($2 || ' days')::interval group by 1,2,3`, [f.id, String(dias)])).rows;
    const criados = (await k.query("select count(*)::int n from public.crm_negocio where funil_id=$1 and criado_em > now() - ($2 || ' days')::interval", [f.id, String(dias)])).rows[0].n;
    const passou = (await k.query(`select a.texto from public.crm_ativ a join public.crm_negocio n on n.id=a.negocio_id where n.funil_id=$1 and a.tipo='etapa' and a.criado_em > now() - ($2 || ' days')::interval`, [f.id, String(dias)])).rows;
    const porEtapa = f.etapas.map(e => { const a = ab.find(x => x.etapa_id === e.id) || { n: 0, v: 0 }; return { id: e.id, nome: e.nome, cor: e.cor, abertos: a.n, valor: a.v, entraram: passou.filter(p => (p.texto || "").split(" → ").pop().replace(/ \(funil.*$/, "") === e.nome).length }; });
    const soma = (L, c) => L.reduce((s, x) => s + (+x[c] || 0), 0);
    const G = fech.filter(x => x.status === "ganho"), P = fech.filter(x => x.status === "perdido");
    const agrupa = (L, ch) => Object.values(L.reduce((o, x) => { const c = x[ch] || "—"; o[c] = o[c] || { nome: c, n: 0, v: 0 }; o[c].n += x.n; o[c].v += x.v; return o; }, {})).sort((a, b) => b.n - a.n);
    const vend = {}; for (const x of fech) { const v = vend[x.vendedor] = vend[x.vendedor] || { nome: x.vendedor, ganhos: 0, perdidos: 0, valor: 0 }; if (x.status === "ganho") { v.ganhos += x.n; v.valor += x.v; } else v.perdidos += x.n; }
    const nG = soma(G, "n"), nP = soma(P, "n");
    return { funil: f.id, dias, criados, ganhos: nG, perdidos: nP, valorGanho: soma(G, "v"), taxa: nG + nP ? nG / (nG + nP) : 0, ticket: nG ? soma(G, "v") / nG : 0,
      cicloDias: nG ? G.reduce((s, x) => s + x.dias * x.n, 0) / nG : 0, porEtapa, motivos: agrupa(P, "motivo"), vendedores: Object.values(vend).sort((a, b) => b.ganhos - a.ganhos) };
  });
}

// ---------- funis: editar nomes, etapas, cores e prazo de cada etapa ----------
async function funisSalva(db, { lista }) {
  if (!Array.isArray(lista) || !lista.length) throw erro("Mande pelo menos um funil");
  return pg(async k => {
    const atuais = await funis(k), ids = new Set();
    for (const [i, f] of lista.entries()) {
      const id = String(f.id || novoId()).replace(/[^\w-]/g, "").slice(0, 40) || novoId(); ids.add(id);
      const et = (f.etapas || []).map(e => ({ id: String(e.id || novoId()).replace(/[^\w-]/g, "").slice(0, 40) || novoId(), nome: txt(e.nome, 60) || "Etapa", cor: /^#[0-9a-f]{3,8}$/i.test(e.cor || "") ? e.cor : "#9b8cff", sla_h: Math.max(0, Math.min(2000, +e.sla_h || 0)) || null, ...(e.dc_id ? { dc_id: String(e.dc_id) } : {}) }));
      if (!et.length) throw erro("O funil " + (f.nome || "") + " ficou sem etapas");
      const ant = atuais.find(x => x.id === id);
      if (ant) for (const e of ant.etapas) if (!et.some(x => x.id === e.id)) { const q = +(await k.query("select count(*) from public.crm_negocio where funil_id=$1 and etapa_id=$2 and status='aberto'", [id, e.id])).rows[0].count; if (q) throw erro(`A etapa "${e.nome}" tem ${q} negócio(s): mova-os antes de apagar`); }
      await k.query("insert into public.crm_funil (id, nome, ordem, etapas) values ($1,$2,$3,$4) on conflict (id) do update set nome=$2, ordem=$3, etapas=$4", [id, txt(f.nome, 60) || "Funil", i, JSON.stringify(et)]);
    }
    for (const f of atuais) if (!ids.has(f.id)) { const q = +(await k.query("select count(*) from public.crm_negocio where funil_id=$1", [f.id])).rows[0].count; if (q) throw erro(`O funil "${f.nome}" tem ${q} negócio(s): não dá para apagar`); await k.query("delete from public.crm_funil where id=$1", [f.id]); }
    return { ok: true, funis: await funis(k) };
  });
}

// ---------- importar / sincronizar do DataCrazy ----------
async function importaDC(db, { completo } = {}) {
  if (!process.env.DATACRAZY_API_TOKEN) throw erro("DataCrazy não configurado");
  const dc = require("./_dc"), t0 = Date.now();
  const P = (await dc.dcGet("/pipelines?take=100")).data || [];
  // motivos de perda do DataCrazy viram a lista daqui (com o id de lá para "perder" lá também)
  try { const M = (await dc.dcGet("/business-loss-reasons?take=100")).data || []; if (M.length && db) { const mapa = {}; for (const m of M) if (m.name) mapa[m.name] = m.id; await db.hset("crm:cfg", "motivosDc", JSON.stringify(mapa)); if (!(await db.hget("crm:cfg", "motivos"))) await db.hset("crm:cfg", "motivos", JSON.stringify([...new Set([...Object.keys(mapa), ...MOTIVOS])])); } } catch (_) {}
  const out = { funis: 0, novos: 0, atualizados: 0, fechados: 0 };
  await pg(async k => {
    await funis(k);
    const vistos = new Set(), ja = new Map((await k.query("select dc_id, funil_id, etapa_id, valor::float8 valor, vendedor, status from public.crm_negocio where dc_id is not null")).rows.map(r => [r.dc_id, r]));
    for (const [i, p] of P.entries()) {
      const st = await dc.dcGet(`/pipelines/${p.id}/stages`), S = ((st.data || st) || []).sort((a, b) => a.index - b.index);
      if (!S.length) continue;
      const ant = (await k.query("select * from public.crm_funil where dc_id=$1", [p.id])).rows[0], fid = ant ? ant.id : "dc-" + String(p.id).slice(0, 8);
      // mantém o prazo (sla) que já foi ajustado aqui; nome, cor e ordem vêm de lá
      const et = S.map(s => { const e0 = ant && ant.etapas.find(x => x.dc_id === s.id); return { id: e0 ? e0.id : "e" + String(s.id).slice(0, 8), nome: s.name, cor: s.color || "#9b8cff", sla_h: e0 ? e0.sla_h : null, dc_id: s.id }; });
      await k.query("insert into public.crm_funil (id, nome, ordem, etapas, dc_id) values ($1,$2,$3,$4,$5) on conflict (id) do update set nome=$2, etapas=$4, dc_id=$5", [fid, p.name, ant ? ant.ordem : 10 + i, JSON.stringify(et), p.id]);
      out.funis++;
      for (let skip = 0; skip < 3000; skip += 200) {
        const j = await dc.dcGet(`/businesses?take=200&skip=${skip}&filter[status]=in_process&filter[stages]=${S.map(s => s.id).join(",")}`), L = j.data || [];
        for (const b of L) {
          vistos.add(b.id);
          const e = et.find(x => x.dc_id === b.stageId); if (!e) continue;
          const o = ja.get(b.id), vd = b.attendant && b.attendant.name ? String(b.attendant.name).split(/\s+/)[0].toUpperCase() : null;
          if (o && o.funil_id === fid && o.etapa_id === e.id && (+o.valor === (+b.total || 0) || !(+b.total)) && (o.vendedor || null) === (vd || o.vendedor || null)) { out.iguais = (out.iguais || 0) + 1; continue; }
          const l = b.lead || {}, ct = (l.contacts || []).find(c => c.platform === "WHATSAPP") || {}, tel = tel55(l.phone || l.rawPhone || ct.contactId || "");
          const r = await k.query(`insert into public.crm_negocio (funil_id, etapa_id, tel, nome, titulo, valor, vendedor, origem, dc_id, criado_em, movido_em, status)
            values ($1,$2,$3,$4,$5,$6,$7,'DataCrazy',$8,$9,$10,'aberto')
            on conflict (dc_id) do update set funil_id=$1, etapa_id=$2, tel=coalesce(excluded.tel, crm_negocio.tel), nome=coalesce(excluded.nome, crm_negocio.nome), valor=case when excluded.valor>0 then excluded.valor else crm_negocio.valor end,
              vendedor=coalesce(excluded.vendedor, crm_negocio.vendedor), movido_em=greatest(crm_negocio.movido_em, excluded.movido_em), status=case when crm_negocio.status='aberto' then 'aberto' else crm_negocio.status end
            returning (xmax = 0) novo, id`,
            [fid, e.id, tel || null, l.name || null, b.code ? "#" + b.code : null, +b.total || 0, b.attendant && b.attendant.name ? String(b.attendant.name).split(/\s+/)[0].toUpperCase() : null, b.id, b.createdAt || new Date(), b.lastMovedAt || b.createdAt || new Date()]);
          if (r.rows[0].novo) { out.novos++; await ativ(k, r.rows[0].id, "sistema", "Importado do DataCrazy", "DIANA"); } else out.atualizados++;
        }
        if (L.length < 200) break;
      }
    }
    // o que estava aberto aqui, veio de lá e não está mais em andamento lá: fechou lá (ganho/perdido) → fecha aqui também
    if (completo !== false && vistos.size) {
      const A = (await k.query("select id, dc_id from public.crm_negocio where status='aberto' and dc_id is not null")).rows.filter(x => !vistos.has(x.dc_id));
      for (const x of A.slice(0, 40)) {
        let st = null; try { const b = await dc.dcGet("/businesses/" + encodeURIComponent(x.dc_id)); st = b && (b.status || (b.data && b.data.status)); } catch (_) {}
        if (st === "won" || st === "lost") { await k.query("update public.crm_negocio set status=$2, fechado_em=now(), motivo=$3 where id=$1", [x.id, st === "won" ? "ganho" : "perdido", st === "lost" ? "Perdido no DataCrazy" : null]); await ativ(k, x.id, st === "won" ? "ganho" : "perdido", (st === "won" ? "Ganho" : "Perdido") + " no DataCrazy", "DIANA"); out.fechados++; }
      }
    }
  });
  out.ms = Date.now() - t0; out.em = Date.now();
  if (db) await db.hset("crm:sync", "ult", JSON.stringify(out)).catch(() => {});
  return out;
}

// ---------- relógio (a cada ~2 min): venda no Miami Phone = ganho; lembretes de tarefa e visita; sincroniza com o DataCrazy ----------
// ---------- CONVERSA NOVA → NEGÓCIO (13/12/2026, como o DataCrazy fazia) ----------
// Contato que falou pela 1ª vez no WhatsApp nos últimos 7 dias e nunca teve negócio vira negócio em "Vendas Loja › LEAD ZERO",
// com o vendedor da conversa. NÃO dispara automação, SellFlux nem mensagem para o cliente: só aparece no Pipeline.
async function novosDaConversa() {
  const F = await pg(funis);
  const f = F.find(x => /vendas loja/i.test(x.nome)) || F.find(x => x.id === "vendas") || F[0]; if (!f) return 0;
  const et = (f.etapas.find(e => /lead zero/i.test(e.nome)) || f.etapas[0] || {}).id; if (!et) return 0;
  return pg(async k => {
    const L = (await k.query(`with m as (select right(regexp_replace(telefone,'\\D','','g'),8) t8, criado_em, chat, contato, de_mim, anuncio from public.wa_mensagens
        where coalesce(telefone,'') <> '' and chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$'),
      x as (select t8, min(criado_em) prim, (array_agg(chat order by criado_em desc))[1] chat,
          (array_agg(contato order by criado_em desc) filter (where not de_mim and coalesce(contato,'') <> ''))[1] nome, bool_or(anuncio is not null) anuncio
        from m group by t8 having min(criado_em) > now() - interval '7 days' and bool_or(not de_mim))
      select x.t8, x.prim, x.t8 tel8, x.chat, x.nome, x.anuncio, (select max(telefone) from public.wa_mensagens w where w.chat = x.chat and coalesce(w.telefone,'') <> '') tel from x
      where length(x.t8) = 8 and not exists (select 1 from public.crm_negocio n where right(n.tel,8) = x.t8)
      order by x.prim limit 40`)).rows;
    let n = 0;
    for (const c of L) {
      const t = tel55(c.tel); if (!t) continue;
      const v = (await k.query("select vendedor from public.conv_vendedor where chat=$1", [c.chat])).rows[0];
      const vend = v && v.vendedor ? String(v.vendedor).split(",")[0].trim().split(/\s+/)[0].toUpperCase() : null;
      const neg = (await k.query(`insert into public.crm_negocio (funil_id, etapa_id, tel, nome, titulo, valor, vendedor, origem, criado_em, movido_em, status)
        values ($1,$2,$3,$4,$4,0,$5,$6,$7,$7,'aberto') returning id`, [f.id, et, t, txt(c.nome, 120) || null, vend, c.anuncio ? "ANUNCIO" : "WhatsApp", c.prim])).rows[0];
      await ativ(k, neg.id, "sistema", "Negócio criado sozinho: conversa nova no WhatsApp" + (vend ? " · vendedor " + vend : ""), "DIANA");
      n++;
    }
    return n;
  });
}

async function tick(db) {
  const out = {};
  try { out.novos = await novosDaConversa(); } catch (e) { out.novosErro = e.message; }
  await pg(async k => {
    // 1) venda concluída nos últimos 2 dias para um cliente com negócio aberto → ganho, com o valor da venda
    const V = (await k.query(`select v.id_mf id, v.total::float8 total, v.vendedor, right(regexp_replace(coalesce(c.telefone,''),'\\D','','g'),8) f8,
        (select string_agg(i.produto, ' + ') from public.venda_itens i where i.loja_id=v.loja_id and i.venda_id_mf=v.id_mf) itens
      from public.vendas v join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.status='concluido' and v.data > now() - interval '2 days'
        and not exists (select 1 from public.crm_negocio n where n.venda_id=v.id_mf)`).catch(() => ({ rows: [] }))).rows.filter(v => v.f8 && v.f8.length === 8);
    out.ganhosAuto = 0;
    for (const v of V) {
      const n = (await k.query("select * from public.crm_negocio where status='aberto' and right(tel,8)=$1 order by movido_em desc limit 1", [v.f8])).rows[0];
      if (!n) continue;
      await k.query("update public.crm_negocio set status='ganho', fechado_em=now(), valor=$2, venda_id=$3, produto=coalesce(produto,$4), vendedor=coalesce(vendedor,$5) where id=$1", [n.id, v.total || n.valor, v.id, v.itens, v.vendedor ? String(v.vendedor).split(/\s+/)[0].toUpperCase() : null]);
      await ativ(k, n.id, "ganho", "Venda #" + v.id + " concluída no Miami Phone · R$ " + (+v.total || 0).toLocaleString("pt-BR") + (v.itens ? " · " + v.itens : ""), "DIANA");
      await require("./_dcespelho").poe(db, { t: "neg", acao: "fecha", id: n.id });
      out.ganhosAuto++; // a automação "negócio ganho" já é disparada pela venda (motor da DIANA), aqui não repete
    }
    // 2) lembretes: tarefa/visita que vence nos próximos 15 min (ou já venceu e ninguém foi avisado) → celular do vendedor
    const T = (await k.query(`select a.id, a.tipo, a.texto, a.quando, n.id nid, n.nome, n.vendedor from public.crm_ativ a join public.crm_negocio n on n.id=a.negocio_id
      where not a.feito and not a.avisado and a.quando is not null and a.quando < now() + interval '15 minutes' and a.quando > now() - interval '1 day' limit 30`)).rows;
    out.lembretes = 0;
    if (T.length) {
      const { inscritos } = require("./_espera"), subs = await inscritos(db), { sendPush } = require("./_push");
      for (const a of T) {
        const dono = String(a.vendedor || "").split(/\s+/)[0].toUpperCase();
        let alvos = subs.filter(s => s.vendedor && dono && s.nome === dono); if (!alvos.length) alvos = subs.filter(s => !s.vendedor);
        const hr = new Date(a.quando).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
        for (const s of alvos) { try { const st = await sendPush(s.sub, { title: (a.tipo === "visita" ? "🏬 Visita às " : "📌 Tarefa às ") + hr + " · " + (a.nome || "Cliente"), body: String(a.texto || "").slice(0, 120), tag: "crm-" + a.id, url: "/#diana" }); if (st === 404 || st === 410) await db.hdel("p:subs", s.id); } catch (_) {} }
        await k.query("update public.crm_ativ set avisado=true where id=$1", [a.id]); out.lembretes++;
      }
    }
  });
  // 3) sincroniza com o DataCrazy a cada 30 min (só depois da primeira importação)
  try {
    const ult = db ? JSON.parse((await db.hget("crm:sync", "ult").catch(() => null)) || "null") : null;
    if (ult && Date.now() - ult.em > 30 * 60000 && (await db.hsetnx("crm:sync", "trava:" + Math.floor(Date.now() / 1800000), "1"))) out.sync = await importaDC(db);
  } catch (e) { out.syncErro = e.message; }
  return out;
}

// ---------- CRM AUTOMÁTICO: a análise da IA move o negócio sozinha ----------
// Fase da conversa → etapa do funil do negócio (procura pelo NOME da etapa, então serve para qualquer funil, inclusive os do DataCrazy).
// Só anda para frente; nunca tira de etapa final (convertido, pós-venda, perdido). Ganho continua vindo da venda no Miami Phone.
const ETAPA_DA_FASE = {
  atendimento: /contato (feito|realizado)|em atendimento/i,
  orcamento: /or[cç]amento/i,
  negociacao: /negocia/i,
  visita: /visita/i,
  compra_futura: /futur|reativ|aguardando retorno|n[aã]o quero agora|depois/i,
  perdido: [/perdid/i, /n[aã]o comprou/i, /sem interesse/i],
};
const ETAPA_FINAL = /convertid|comprou|retirad|pago|p[oó]s[- ]?(venda|compra)|perdid|n[aã]o comprou|outro lugar|sem interesse|n[aã]o quero agora/i;
const horaLoja = dias => { // daqui a N dias, às 10h30 (Brasília)
  const d = new Date(Date.now() + dias * 864e5), dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
  return new Date(dia + "T10:30:00-03:00").toISOString();
};
async function daAnalise(db, { tel, nome, conv_id, dados: d }) {
  const t8 = so(tel).slice(-8); if (t8.length < 8 || !d) return null;
  const F = await pg(funis);
  const n = await pg(async k => (await k.query("select * from public.crm_negocio where status='aberto' and right(tel,8)=$1 order by movido_em desc limit 1", [t8])).rows[0]);
  if (!n) return null;
  const f = F.find(x => x.id === n.funil_id); if (!f) return null;
  const out = {}, ci = f.etapas.findIndex(e => e.id === n.etapa_id), atual = f.etapas[ci] || {};
  // 1) etapa
  let rx = ETAPA_DA_FASE[d.fase];
  if (d.fase === "perdido" && d.objecao_principal === "concorrencia" && f.etapas.some(e => /outro lugar/i.test(e.nome))) rx = /outro lugar/i;
  if (rx && !ETAPA_FINAL.test(atual.nome || "")) {
    let ti = -1; for (const r of [].concat(rx)) { ti = f.etapas.findIndex(e => r.test(e.nome)); if (ti >= 0) break; } // em ordem de preferência
    const pode = ti >= 0 && ti !== ci && (ti > ci || d.fase === "compra_futura" || d.fase === "perdido");
    if (pode) { await move(db, { id: n.id, etapa: f.etapas[ti].id }, "DIANA (IA)"); out.feito = (atual.nome ? atual.nome + " → " : "") + f.etapas[ti].nome; }
  }
  // 2) último valor na mesa, produto e o que a IA entendeu
  const ia = { fase: d.fase, temperatura: d.temperatura, troca: d.troca, troca_aparelho: d.troca_aparelho || "", condicao: d.condicao_procurada, compra_futura: d.compra_futura_quando || (d.compra_futura ? "sim" : ""), conv: conv_id, em: Date.now() };
  const prod = d.iphone_procurado ? [d.iphone_procurado, d.memoria_procurada, d.condicao_procurada === "lacrado" ? "lacrado" : d.condicao_procurada === "seminovo" ? "seminovo" : ""].filter(Boolean).join(" ") : "";
  await pg(async k => {
    const val = +d.valor_negociado > 0 && Math.round(+d.valor_negociado) !== Math.round(+n.valor || 0) ? Math.round(+d.valor_negociado) : null;
    await k.query("update public.crm_negocio set valor = coalesce($2, valor), produto = coalesce(nullif(produto,''), $3), campos = coalesce(campos,'{}'::jsonb) || jsonb_build_object('ia', $4::jsonb) where id=$1", [n.id, val, prod || null, JSON.stringify(ia)]);
    if (val) { await ativ(k, n.id, "nota", "🤖 Valor na mesa: R$ " + val.toLocaleString("pt-BR") + (prod ? " · " + prod : ""), "DIANA (IA)"); out.valor = val; }
    // 3) reativação: cliente vai comprar depois, ou sumiu depois do orçamento/negociação → tarefa com a mensagem pronta (o celular do vendedor avisa na hora)
    const sumiu = ["cliente_sumiu", "orcamento_sem_retorno", "em_negociacao", "vai_comprar"].includes(d.resultado) && ["orcamento", "negociacao", "visita", "compra_futura"].includes(d.fase);
    if ((d.compra_futura || sumiu) && d.retomar_em_dias > 0) {
      const ja = (await k.query("select id from public.crm_ativ where negocio_id=$1 and tipo='tarefa' and not feito and texto like '🤖 Reativar%' limit 1", [n.id])).rows[0];
      if (!ja) { const quando = horaLoja(d.retomar_em_dias), txtT = "🤖 Reativar " + (nome || "cliente") + (d.compra_futura_quando ? " (disse: " + d.compra_futura_quando + ")" : "") + (d.mensagem_sugerida ? "\nMensagem: " + d.mensagem_sugerida : d.proximo_passo ? "\n" + d.proximo_passo : "");
        await ativ(k, n.id, "tarefa", txtT, "DIANA (IA)", { quando, feito: false }); out.tarefa = quando; }
    }
  });
  if (out.feito || out.valor || out.tarefa) out.negocio = n.id;
  return out;
}

// cria o negócio a partir de uma conversa (botão "Criar negócio" no Atendimento / Recuperar vendas)
async function deConversa(db, { tel, nome, origem, produto, valor, vendedor }, por) {
  const t = tel55(tel); if (!t) throw erro("Telefone inválido");
  const ja = await pg(async k => (await k.query("select * from public.crm_negocio where status='aberto' and right(tel,8)=$1 order by movido_em desc limit 1", [t.slice(-8)])).rows[0]);
  if (ja) return { ...limpa(ja), jaExistia: true };
  const vd = /sem vendedor/i.test(vendedor || "") ? "" : String(vendedor || "").split(/\s+/)[0].toUpperCase();
  return salva(db, { tel: t, nome, origem: origem || "WhatsApp", produto, valor: valor || undefined, vendedor: vd, distribuir: !vd }, por);
}

module.exports = { daAnalise, quadro, detalhe, salva, move, fecha, nota, ativFeita, ativApaga, ativVolta, apaga, volta, agenda, relatorio, funisSalva, importaDC, tick, deConversa, motivos, _int: { pg, funis, tel55 } };

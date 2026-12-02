"use strict";
// ANÁLISE DO GRUPO VIP (02/12/2026). Rota: GET /api/ads?op=vip_analise
// O WhatsApp NÃO guarda o histórico de quem entrou/saiu. Por isso, a partir de hoje o relógio tira uma "foto" da lista de membros
// a cada ~30 min (tabela vip_snap) e a diferença entre duas fotos vira entrada ou saída (tabela vip_evento).
// O resto vem de: mensagens do WhatsApp (convites enviados, o grupo), Meta (anúncio do grupo) e vendas (quem do grupo comprou).
const { store } = require("./_lib");
const LINK = "chat.whatsapp.com/FiwFyJlQyPU5jsPbg5qDud", GID = "120363425535195851@g.us";
const CHAT = "@(c\\.us|lid|s\\.whatsapp\\.net)$";

async function tabelas(k) {
  await k.query(`create table if not exists public.vip_snap (id bigserial primary key, em timestamptz default now(), membros int, fones text[]);
    create table if not exists public.vip_evento (id bigserial primary key, em timestamptz default now(), tipo text, fone text);
    create index if not exists vip_evento_em on public.vip_evento (em desc);`);
  for (const t of ["vip_snap", "vip_evento"]) await k.query(`revoke all on public.${t} from anon, authenticated`).catch(() => {});
}

// foto da lista de membros; a diferença para a foto anterior vira entrada/saída
async function snapshot(db) {
  const V = require("./_vip"); db = db || store();
  try { await db.hdel("waha:vip", "v"); } catch (_) {}   // força ler a lista nova do WhatsApp
  const I = await V.info(db); if (!I.gid || !I.fones.length) return { ok: false, motivo: "sem lista" };
  const k = await require("./_mensagens").conecta();
  try {
    await tabelas(k);
    const ant = (await k.query("select fones from public.vip_snap order by id desc limit 1")).rows[0];
    const agora = new Set(I.fones); let ent = 0, sai = 0;
    if (ant) {
      const antes = new Set(ant.fones || []);
      for (const f of agora) if (!antes.has(f)) { await k.query("insert into public.vip_evento (tipo, fone) values ('entrou',$1)", [f]); ent++; }
      for (const f of antes) if (!agora.has(f)) { await k.query("insert into public.vip_evento (tipo, fone) values ('saiu',$1)", [f]); sai++; }
    }
    await k.query("insert into public.vip_snap (membros, fones) values ($1,$2)", [agora.size, [...agora]]);
    await k.query("delete from public.vip_snap where em < now() - interval '3 days' and id not in (select max(id) from public.vip_snap group by (em at time zone 'America/Sao_Paulo')::date)");
    return { ok: true, membros: agora.size, entraram: ent, sairam: sai, primeira: !ant };
  } finally { await k.end().catch(() => {}); }
}

const g = async (p) => { const r = await fetch("https://graph.facebook.com/v21.0/" + p + (p.includes("?") ? "&" : "?") + "access_token=" + process.env.META_ACCESS_TOKEN, { signal: AbortSignal.timeout(15000) }); return r.json(); };
const nAc = (a, n) => +((a || []).find((x) => x.action_type === n) || {}).value || 0;

async function anuncio() {
  if (!process.env.META_ACCESS_TOKEN) return { erro: "Meta não conectada" };
  const conta = "act_" + String(process.env.META_AD_ACCOUNT || "886936090833264").replace(/\D/g, "");
  const cs = await g(conta + "/campaigns?fields=name,effective_status,created_time&limit=200");
  if (cs.error) return { erro: cs.error.message };
  const c = (cs.data || []).find((x) => /grupo vip/i.test(x.name)); if (!c) return { erro: "Campanha do grupo não achada" };
  const [tot, dia, ads] = await Promise.all([
    g(c.id + "/insights?fields=spend,reach,impressions,inline_link_clicks,actions&date_preset=maximum"),
    g(c.id + "/insights?fields=spend,inline_link_clicks,actions&time_increment=1&date_preset=maximum&limit=120"),
    g(c.id + "/ads?fields=name,effective_status,insights.date_preset(maximum){spend,inline_link_clicks,actions}&limit=30")]);
  const t = (tot.data || [])[0] || {}, CONV = "onsite_conversion.messaging_conversation_started_7d";
  return { nome: c.name, status: c.effective_status, desde: String(c.created_time || "").slice(0, 10), gasto: +t.spend || 0, alcance: +t.reach || 0, cliques: +t.inline_link_clicks || 0,
    conversas: nAc(t.actions, CONV), porDia: (dia.data || []).map((x) => ({ dia: x.date_start, gasto: +x.spend || 0, cliques: +x.inline_link_clicks || 0, conversas: nAc(x.actions, CONV) })),
    anuncios: (ads.data || []).map((a) => { const i = ((a.insights || {}).data || [])[0] || {}; return { nome: a.name, status: a.effective_status, gasto: +i.spend || 0, cliques: +i.inline_link_clicks || 0, conversas: nAc(i.actions, CONV) }; }) };
}

async function analise(db) {
  db = db || store();
  const V = require("./_vip"), I = await V.info(db), F = new Set(I.fones), k = await require("./_mensagens").conecta();
  try {
    await tabelas(k);
    const R = { grupo: { id: GID, nome: I.nome, membros: I.fones.length, criado: "2026-03-17" } };
    // 1) entradas e saídas (desde que começamos a medir)
    const ev = (await k.query("select (em at time zone 'America/Sao_Paulo')::date dia, count(*) filter (where tipo='entrou')::int entraram, count(*) filter (where tipo='saiu')::int sairam from public.vip_evento group by 1 order by 1")).rows;
    const sn = (await k.query("select min(em) ini, count(*)::int fotos from public.vip_snap")).rows[0];
    const dMed = sn.ini ? Math.max(1, (Date.now() - +new Date(sn.ini)) / 864e5) : 0, E = ev.reduce((s, x) => s + x.entraram, 0), S = ev.reduce((s, x) => s + x.sairam, 0);
    const hoje = (await k.query("select count(*) filter (where tipo='entrou')::int e, count(*) filter (where tipo='saiu')::int s from public.vip_evento where em > now() - interval '24 hours'")).rows[0];
    R.movimento = { medindoDesde: sn.ini, diasMedidos: Math.round(dMed * 10) / 10, entraram: E, sairam: S, saldo: E - S, mediaEntramDia: dMed ? Math.round(E / dMed * 10) / 10 : null, mediaSaemDia: dMed ? Math.round(S / dMed * 10) / 10 : null,
      ult24h: { entraram: hoje.e, sairam: hoje.s }, porDia: ev, taxaSaida: I.fones.length ? Math.round(S / (I.fones.length + S) * 1000) / 10 : null };
    // 2) convites enviados (mensagem da loja com o link do grupo)
    const cv = (await k.query(`select (criado_em at time zone 'America/Sao_Paulo')::date dia, count(distinct chat)::int chats from public.wa_mensagens where de_mim and texto ilike '%'||$1||'%' and chat ~ $2 group by 1 order by 1`, [LINK, CHAT])).rows;
    const cvC = (await k.query(`select chat, right(coalesce(telefone,''),8) f8 from public.wa_mensagens where de_mim and texto ilike '%'||$1||'%' and chat ~ $2 group by 1,2`, [LINK, CHAT])).rows;
    const noGrupo = cvC.filter((x) => F.has(x.f8)).length;
    R.convites = { enviados: cvC.length, entraramDeles: noGrupo, pctEntrou: cvC.length ? Math.round(noGrupo / cvC.length * 1000) / 10 : null, primeiro: cv[0] ? cv[0].dia : null, maiorDia: cv.slice().sort((a, b) => b.chats - a.chats)[0] || null, porDia: cv.slice(-30) };
    // 3) funil do anúncio do grupo: chamou no WhatsApp pelo anúncio → loja respondeu → recebeu o link → está no grupo
    const ld = (await k.query(`select chat, right(coalesce(telefone,''),8) f8, min(criado_em) filter (where not de_mim and anuncio::text like '%Entre no Grupo VIP%') primeiro, bool_or(de_mim and texto ilike '%'||$1||'%') convidado, count(*) filter (where de_mim)::int env, count(*) filter (where not de_mim)::int rec
      from public.wa_mensagens where chat ~ $2 group by chat, 2 having bool_or(not de_mim and anuncio::text like '%Entre no Grupo VIP%')`, [LINK, CHAT])).rows;
    const lc = ld.length, lConv = ld.filter((x) => x.convidado).length, lNo = ld.filter((x) => F.has(x.f8)).length;
    R.funil = { primeiroLead: ld.map((x) => x.primeiro).filter(Boolean).sort((a, b) => a - b)[0] || null, chamaram: lc, loja_respondeu: ld.filter((x) => x.env > 0).length, receberamLink: lConv, estaoNoGrupo: lNo, semLink: lc - lConv, falaramMaisDeUmaVez: ld.filter((x) => x.rec > 1).length };
    // 4) anúncio (Meta)
    R.anuncio = await anuncio().catch((e) => ({ erro: String(e.message || e).slice(0, 160) }));
    if (R.anuncio && !R.anuncio.erro && R.funil.primeiroLead) {
      const ini = new Date(R.funil.primeiroLead).toISOString().slice(0, 10), gasto = R.anuncio.porDia.filter((x) => x.dia >= ini).reduce((s, x) => s + x.gasto, 0), conv = R.anuncio.porDia.filter((x) => x.dia >= ini).reduce((s, x) => s + x.conversas, 0);
      R.anuncio.custoConversa = R.anuncio.conversas ? Math.round(R.anuncio.gasto / R.anuncio.conversas * 100) / 100 : null;
      R.anuncio.custoClique = R.anuncio.cliques ? Math.round(R.anuncio.gasto / R.anuncio.cliques * 100) / 100 : null;
      R.anuncio.custoPorMembro = lNo ? Math.round(gasto / lNo * 100) / 100 : null;   // gasto desde o 1º lead medido ÷ quem já está no grupo
      R.anuncio.desdeMedicao = { desde: ini, gasto: Math.round(gasto * 100) / 100, conversasMeta: conv, chatsNoSistema: lc };
    }
    // 5) o grupo em si: quem fala e o que a loja posta
    const gp = (await k.query(`select count(*) filter (where de_mim)::int posts_loja, count(*) filter (where not de_mim)::int msgs_membros, count(distinct contato) filter (where not de_mim)::int falantes, min(criado_em) ini from public.wa_mensagens where chat = $1`, [GID])).rows[0];
    R.atividade = { postsLoja: gp.posts_loja, msgsMembros: gp.msgs_membros, falantes: gp.falantes, desde: gp.ini, pctFalam: I.fones.length ? Math.round(gp.falantes / I.fones.length * 1000) / 10 : null };
    // 6) o grupo rende? vendas (acima de R$ 300) de clientes que estão no grupo, depois de 09/11 (início dos convites)
    const vd = (await k.query(`select right(regexp_replace(c.telefone,'[^0-9]','','g'),8) f8, v.total::float total, v.data from public.vendas v join public.clientes c on c.loja_id=v.loja_id and c.id_mf=v.cliente_id_mf where v.status='concluido' and v.total > 300 and v.data >= '2026-11-09' and length(regexp_replace(coalesce(c.telefone,''),'[^0-9]','','g'))>=8`)).rows;
    const dg = vd.filter((x) => F.has(x.f8));
    R.vendas = { totalLoja: vd.length, deMembros: dg.length, faturamentoMembros: Math.round(dg.reduce((s, x) => s + x.total, 0)), faturamentoLoja: Math.round(vd.reduce((s, x) => s + x.total, 0)), pct: vd.length ? Math.round(dg.length / vd.length * 1000) / 10 : null, desde: "2026-11-09",
      aviso: "Conta quem está no grupo HOJE e comprou desde 09/11. Pode ter entrado depois da compra." };
    return R;
  } finally { await k.end().catch(() => {}); }
}

module.exports = { analise, snapshot };

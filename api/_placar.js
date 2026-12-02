// PLACAR DA SEMANA (02/12/2026): os 6 números que o Paulo pediu, sempre comparando os últimos 7 dias com os 7 anteriores.
// Tudo calculado direto do banco (conversas, mensagens do WhatsApp e vendas). Rota: GET /api/ads?op=placar
const ORC = "R\\$\\s*[0-9]";                 // mensagem da loja com preço = orçamento
const CHAT = "@(c\\.us|lid|s\\.whatsapp\\.net)$"; // só conversa individual
const NAO_DIG = "[^0-9]";

const med = (a) => { a = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

async function periodo(k, ini, fim) {
  const R = {};
  // 1) tempo até a primeira resposta (minutos de horário da loja, já calculado na análise)
  const t = await k.query("select t_resp from public.conv_analise where ultima_msg >= $1 and ultima_msg < $2 and t_resp is not null", [ini, fim]);
  const T = t.rows.map((r) => +r.t_resp);
  R.resposta = { n: T.length, medianaMin: med(T), ate15: T.length ? T.filter((x) => x <= 15).length / T.length : null };
  // 2) orçamentos que o cliente respondeu em até 24 h (1 orçamento por conversa por dia)
  const o = (await k.query(`with o as (select chat, min(criado_em) t from public.wa_mensagens
      where de_mim and texto ~ $3 and chat ~ $4 and criado_em >= $1 and criado_em < $2 group by chat, (criado_em at time zone 'America/Sao_Paulo')::date)
    select count(*)::int n, count(*) filter (where exists (select 1 from public.wa_mensagens m where m.chat = o.chat and not m.de_mim and m.criado_em > o.t and m.criado_em < o.t + interval '24 hours'))::int resp from o`, [ini, fim, ORC, CHAT])).rows[0];
  R.orcamentos = { n: o.n, respondidos: o.resp, pct: o.n ? o.resp / o.n : null };
  // 3) follow-ups: mensagem da loja depois de 20 h sem o cliente falar. Respondido = cliente fala em até 48 h
  const f = (await k.query(`with m as (select chat, de_mim, criado_em, lag(de_mim) over w pd, lag(criado_em) over w pt from public.wa_mensagens
      where chat ~ $3 and criado_em >= $1::timestamptz - interval '3 days' and criado_em < $2::timestamptz + interval '2 days' window w as (partition by chat order by criado_em)),
    fu as (select chat, criado_em t from m where de_mim and pd is true and criado_em - pt >= interval '20 hours' and criado_em >= $1 and criado_em < $2)
    select count(*)::int n, count(*) filter (where exists (select 1 from public.wa_mensagens x where x.chat = fu.chat and not x.de_mim and x.criado_em > fu.t and x.criado_em < fu.t + interval '48 hours'))::int resp from fu`, [ini, fim, CHAT])).rows[0];
  R.followups = { n: f.n, respondidos: f.resp, pct: f.n ? f.resp / f.n : null };
  // 4) vendas por origem e gatilho, 5) ticket por vendedor (só vendas acima de R$ 300, como no resto do sistema)
  const v = (await k.query("select coalesce(nullif(trim(tipo_venda),''),'sem origem') origem, coalesce(nullif(trim(gatilho),''),null) gatilho, vendedor, total::float total from public.vendas where status='concluido' and total > 300 and data >= $1 and data < $2", [ini, fim])).rows;
  const agr = (campo) => { const G = {}; v.forEach((x) => { const c = x[campo]; if (c == null) return; (G[c] = G[c] || { n: 0, soma: 0 }); G[c].n++; G[c].soma += x.total; }); return Object.entries(G).map(([nome, g]) => ({ nome, vendas: g.n, total: Math.round(g.soma), ticket: Math.round(g.soma / g.n) })).sort((a, b) => b.vendas - a.vendas); };
  R.vendas = { n: v.length, total: Math.round(v.reduce((s, x) => s + x.total, 0)), ticket: v.length ? Math.round(v.reduce((s, x) => s + x.total, 0) / v.length) : null,
    porOrigem: agr("origem"), porGatilho: agr("gatilho"), semGatilho: v.filter((x) => !x.gatilho).length, porVendedor: agr("vendedor") };
  // 6) dias entre o 1º orçamento e a venda (1º orçamento = primeira mensagem da loja com preço para o telefone do cliente)
  const d = (await k.query(`select extract(epoch from (v.data - (select min(m.criado_em) from public.wa_mensagens m where right(coalesce(m.telefone,''),8) = right(regexp_replace(c.telefone, $3, '', 'g'),8) and m.de_mim and m.texto ~ $4 and m.criado_em <= v.data and m.criado_em > v.data - interval '60 days')))/86400.0 dias
    from public.vendas v join public.clientes c on c.loja_id = v.loja_id and c.id_mf = v.cliente_id_mf
    where v.status='concluido' and v.total > 300 and v.data >= $1 and v.data < $2 and length(regexp_replace(coalesce(c.telefone,''), $3, '', 'g')) >= 8`, [ini, fim, NAO_DIG, ORC])).rows.map((r) => (r.dias == null ? null : Math.max(0, +r.dias)));
  const D = d.filter((x) => x != null);
  R.diasAteVenda = { n: D.length, semOrcamento: d.length - D.length, medianaDias: med(D) == null ? null : Math.round(med(D) * 10) / 10, mesmoDia: D.length ? D.filter((x) => x < 1).length / D.length : null };
  return R;
}

async function placar() {
  const { conecta } = require("./_mensagens");
  const k = await conecta();
  try {
    await k.query("alter table public.vendas add column if not exists gatilho text");
    const agora = Date.now(), dia = 864e5, iso = (t) => new Date(t).toISOString();
    const fim = iso(agora), ini = iso(agora - 7 * dia), iniAnt = iso(agora - 14 * dia);
    const [atual, anterior] = [await periodo(k, ini, fim), await periodo(k, iniAnt, ini)];
    return { de: ini, ate: fim, atual, anterior };
  } finally { await k.end().catch(() => {}); }
}

module.exports = { placar };

"use strict";
// 🔁 FOLLOW-UP (26/11, pedido do Paulo): quem parou de responder recebe uma nova mensagem no mesmo dia, 1, 3, 7 e 15 dias depois.
// Semiautomático: a DIANA acha quem sumiu e deixa a mensagem pronta; o VENDEDOR revisa e aperta "Enviar" (nada sai sozinho).
// Se o cliente responder, a sequência para (conta só os follow-ups depois da última mensagem do cliente).
// Envia pelo WhatsApp próprio (WAHA, 99794-8428). Não entra: quem comprou, pós-venda, perdido e "não era venda".
const PASSOS = [ // [horas depois que o cliente parou de responder, nome]
  [3, "Mesmo dia"], [24, "1 dia"], [72, "3 dias"], [168, "7 dias"], [360, "15 dias"]];
const FORA = /^(comprou|pos_venda|perdido|nao_era_venda)$/;

function texto(passo, c) {
  const nome = String(c.nome || "").replace(/^[^A-Za-zÀ-ú]+/, "").split(/\s+/).filter(w => !/^(dr|dra|sr|sra|srta|prof)\.?$/i.test(w) && /^[A-Za-zÀ-ú]/.test(w))[0] || "", oi = nome ? nome : "tudo bem", mod = c.modelo || "o iPhone";
  return [
    `Oi ${oi}! Conseguiu ver ${mod === "o iPhone" ? "as opções" : "o " + mod}? Se ficou alguma dúvida sobre valor ou parcelamento, me fala que eu te ajudo 😊`,
    `${nome || "Oi"}, separei aqui ${mod === "o iPhone" ? "uma opção" : "o " + mod} pra você. Quer que eu segure até amanhã? Também avalio seu iPhone na troca pra baixar a parcela.`,
    `Oi ${oi}! Ainda tenho ${mod === "o iPhone" ? "iPhone" : "o " + mod} a pronta entrega, com garantia e loja física no Shopping Serramar. O que falta pra gente fechar? 🙌`,
    `${nome || "Oi"}, chegou novidade aqui na Miami Place 📱 Ainda está procurando iPhone? Me conta o modelo que eu te passo a melhor condição da semana.`,
    `Oi ${oi}, tudo bem? Faz um tempinho que conversamos. Se ainda pensa em iPhone, estou por aqui. E se indicar um amigo que comprar, tem presente pra você 🎁`,
  ][passo];
}

async function esquema(k) {
  await k.query("create table if not exists public.conv_etapa (chat text primary key, etapa text not null, por text, em timestamptz not null default now()); alter table public.conv_etapa enable row level security;");
  await k.query("create table if not exists public.conv_followup (id bigserial primary key, chat text not null, passo int not null, acao text not null, por text, em timestamptz not null default now()); create index if not exists conv_followup_chat on public.conv_followup (chat, em desc); alter table public.conv_followup enable row level security;");
  await k.query("revoke all on public.conv_followup from anon, authenticated").catch(() => {});
}

// lista de quem está na hora do próximo follow-up
async function lista(k) {
  await esquema(k);
  const R = (await k.query(`with u as (select distinct on (chat) chat, de_mim, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - interval '20 days' order by chat, criado_em desc),
      cli as (select chat, max(criado_em) ult_cli from public.wa_mensagens where not de_mim and chat in (select chat from u where de_mim) group by chat),
      n as (select distinct on (chat) chat, contato from public.wa_mensagens where not de_mim and coalesce(contato,'') <> '' and chat in (select chat from u) order by chat, criado_em desc),
      t as (select distinct on (chat) chat, telefone from public.wa_mensagens where coalesce(telefone,'') <> '' and chat in (select chat from u) order by chat, criado_em desc),
      a as (select distinct on (right(tel,8)) right(tel,8) f, dados from public.conv_analise where dados is not null and coalesce(tel,'') <> '' and ultima_msg > now() - interval '50 days' order by right(tel,8), ultima_msg desc)
    select u.chat, u.criado_em ult, cli.ult_cli, n.contato, t.telefone, v.vendedor, a.dados->>'fase' fase, a.dados->>'temperatura' temp,
      coalesce(nullif(a.dados->>'iphone_procurado',''), nullif(a.dados->>'produto','')) modelo, a.dados->>'resumo' resumo,
      (select count(*) from public.conv_followup f where f.chat = u.chat and f.em > coalesce(cli.ult_cli, 'epoch')) feitos,
      (select max(em) from public.conv_followup f where f.chat = u.chat) ult_fu
    from u join cli using (chat) left join n using (chat) left join t using (chat) left join public.conv_vendedor v using (chat) left join a on a.f = right(t.telefone, 8) left join public.conv_etapa e using (chat)
    where u.de_mim and coalesce(e.etapa,'') not in ('comprou','perdido')`)).rows;
  const agora = Date.now(), out = [];
  for (const r of R) {
    if (FORA.test(r.fase || "")) continue;
    const parado = (agora - +new Date(r.ult_cli)) / 36e5;                 // horas sem o cliente responder
    // começa no passo certo para o tempo parado (quem sumiu há 8 dias recebe a mensagem de 7 dias, não "conseguiu ver?")
    let ate = -1; PASSOS.forEach(([h], i) => { if (parado >= h) ate = i; });
    const p = Math.max(+r.feitos, ate); if (ate < 0 || p >= PASSOS.length || parado < PASSOS[p][0]) continue;
    if (r.ult_fu && +r.feitos > 0 && agora - +new Date(r.ult_fu) < 20 * 36e5) continue; // no máximo 1 por dia
    if (parado > 24 * 20) continue;
    const c = { id: "w:" + r.chat, nome: r.contato || (r.telefone ? "+" + r.telefone : "Cliente"), tel: r.telefone || "", vendedor: r.vendedor || "", fase: r.fase || "", temp: r.temp || "", modelo: r.modelo || "", resumo: String(r.resumo || "").slice(0, 240), parado: Math.round(parado), passo: p, passoNome: PASSOS[p][1] };
    c.texto = texto(p, c); out.push(c);
  }
  return out.sort((a, b) => (b.temp === "quente") - (a.temp === "quente") || a.passo - b.passo || a.parado - b.parado);
}

async function marca(k, chat, passo, acao, por) { await esquema(k); await k.query("insert into public.conv_followup (chat, passo, acao, por) values ($1,$2,$3,$4)", [chat, passo, acao, por || null]); }

module.exports = { lista, marca, PASSOS };

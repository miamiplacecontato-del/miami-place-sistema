"use strict";
// 🔁 FOLLOW-UP (26/11, pedido do Paulo): quem parou de responder recebe uma nova mensagem no mesmo dia, 1, 3, 7 e 15 dias depois.
// Semiautomático: a DIANA acha quem sumiu e deixa a mensagem pronta; o VENDEDOR revisa e aperta "Enviar" (nada sai sozinho).
// Se o cliente responder, a sequência para (conta só os follow-ups depois da última mensagem do cliente).
// Envia pelo WhatsApp próprio (WAHA, 99794-8428). Não entra: quem comprou, pós-venda, perdido e "não era venda".
const PASSOS = [ // [horas depois que o cliente parou de responder, nome]
  [3, "Mesmo dia"], [24, "1 dia"], [72, "3 dias"], [168, "7 dias"], [360, "15 dias"]];
const FORA = /^(comprou|pos_venda|perdido|nao_era_venda)$/;
const GRUPO_VIP = "https://chat.whatsapp.com/FiwFyJlQyPU5jsPbg5qDud"; // convite do Grupo VIP (27/11/2026)

function texto(passo, c) {
  const nome = String(c.nome || "").replace(/^[^A-Za-zÀ-ú]+/, "").split(/\s+/).filter(w => !/^(dr|dra|sr|sra|srta|prof)\.?$/i.test(w) && /^[A-Za-zÀ-ú]/.test(w))[0] || "", oi = nome ? nome : "tudo bem", mod = c.modelo || "o iPhone";
  return [
    `Oi ${oi}! Conseguiu ver ${mod === "o iPhone" ? "as opções" : "o " + mod}? Se ficou alguma dúvida sobre valor ou parcelamento, me fala que eu te ajudo 😊`,
    `${nome || "Oi"}, separei aqui ${mod === "o iPhone" ? "uma opção" : "o " + mod} pra você. Quer que eu segure até amanhã? Também avalio seu iPhone na troca pra baixar a parcela.`,
    `Oi ${oi}! Ainda tenho ${mod === "o iPhone" ? "iPhone" : "o " + mod} a pronta entrega, com garantia e loja física no Shopping Serramar. O que falta pra gente fechar? 🙌`,
    `${nome || "Oi"}, chegou novidade aqui na Miami Place 📱 Ainda está procurando iPhone? Me conta o modelo que eu te passo a melhor condição da semana.\n\nE pra não perder as ofertas, entra no nosso *Grupo VIP*: lá a oferta sai primeiro, com preço e bateria na mensagem 👉 ${GRUPO_VIP}`,
    `Oi ${oi}, tudo bem? Faz um tempinho que conversamos. Se ainda pensa em iPhone, estou por aqui. E se indicar um amigo que comprar, tem presente pra você 🎁\n\nAs ofertas da semana saem primeiro no nosso *Grupo VIP* 👉 ${GRUPO_VIP}`,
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
    const H = PASSOS.map(([h], i) => i === 0 && r.temp === "quente" ? 1 : h); // quente: 1º follow-up em 1 h
    let ate = -1; H.forEach((h, i) => { if (parado >= h) ate = i; });
    const p = Math.max(+r.feitos, ate); if (ate < 0 || p >= PASSOS.length || parado < H[p]) continue;
    if (r.ult_fu && +r.feitos > 0 && agora - +new Date(r.ult_fu) < 20 * 36e5) continue; // no máximo 1 por dia
    if (parado > 24 * 20) continue;
    const c = { id: "w:" + r.chat, nome: r.contato || (r.telefone ? "+" + r.telefone : "Cliente"), tel: r.telefone || "", vendedor: r.vendedor || "", fase: r.fase || "", temp: r.temp || "", modelo: r.modelo || "", resumo: String(r.resumo || "").slice(0, 240), parado: Math.round(parado), passo: p, passoNome: PASSOS[p][1], chat: r.chat, horasLoja: (agora - +new Date(r.ult)) / 36e5 };
    c.texto = texto(p, c); out.push(c);
  }
  return out.sort((a, b) => (b.temp === "quente") - (a.temp === "quente") || a.passo - b.passo || a.parado - b.parado);
}

async function marca(k, chat, passo, acao, por) { await esquema(k); await k.query("insert into public.conv_followup (chat, passo, acao, por) values ($1,$2,$3,$4)", [chat, passo, acao, por || null]); }

// ---------- AUTOMÁTICO ----------
const CFG_PADRAO = { ligado: false, porVez: 3, maxDia: 60 }; // começa desligado; até 3 a cada 2 min e no máximo 60 por dia (protege o número)
async function cfgAuto(db) { try { return Object.assign({}, CFG_PADRAO, JSON.parse((db && await db.hget("fu:auto", "v")) || "{}")); } catch { return { ...CFG_PADRAO }; } }
async function cfgSalva(db, c) { const v = { ligado: !!c.ligado, porVez: Math.max(1, Math.min(10, Math.round(+c.porVez || 3))), maxDia: Math.max(5, Math.min(300, Math.round(+c.maxDia || 60))) }; await db.hset("fu:auto", "v", JSON.stringify(v)); return v; }
// roda no relógio do servidor (a cada ~2 min): manda até "porVez" follow-ups, no horário permitido e no limite por cliente
async function tickAuto(db) {
  const cfg = await cfgAuto(db); if (!cfg.ligado) return { ligado: false };
  const X = require("./_dianaexec"), M = require("./_dianamotor"), L = require("./_lib");
  const rg = await X.regrasEnvio(db), ag = X.brtAgora(), hm = s => { const p = String(s).split(":"); return (+p[0] || 0) * 60 + (+p[1] || 0); };
  if (rg.ligado && (ag.min < hm(rg.ini) || ag.min >= hm(rg.fim))) return { ligado: true, fora: rg.ini + "–" + rg.fim };
  const wa = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
  const jaHoje = await hoje(db); if (jaHoje >= cfg.maxDia) return { ligado: true, limiteDoDia: cfg.maxDia };
  const k = await require("./_mensagens").conecta(); const out = { ligado: true, enviados: 0, pulados: 0, erros: [] };
  try {
    const itens = await lista(k);
    for (const c of itens) {
      if (out.enviados >= cfg.porVez || jaHoje + out.enviados >= cfg.maxDia) break;
      if (c.horasLoja < 2) { out.pulados++; continue; }            // a loja falou com ele há pouco: não atropela o vendedor
      const chave = String(c.tel || c.chat).replace(/\D/g, "") || c.chat;
      if (rg.ligado && rg.maxDia > 0) {
        const raw = String((await db.hget("diana:envios", chave).catch(() => "")) || ""), [dd, nn] = raw.split(":"), n = dd === ag.dia ? (+nn || 0) : 0;
        if (n >= rg.maxDia) { out.pulados++; continue; }
        await db.hset("diana:envios", chave, ag.dia + ":" + (n + 1));
      }
      const txt = L.assina(c.vendedor || "", c.texto);
      await M.digitando(wa, c.chat, txt);
      const r = await M.waTexto(wa, c.chat, txt);
      if (!r.ok) { out.erros.push(String(r.erro || "falhou").slice(0, 80)); if (out.erros.length >= 3) break; continue; }
      await marca(k, c.chat, c.passo, "auto", "DIANA");
      out.enviados++;
      await new Promise(z => setTimeout(z, 1500 + Math.floor(Math.random() * 3000)));
    }
  } finally { await k.end().catch(() => {}); }
  if (out.enviados && db) { try { const h = JSON.parse((await db.hget("fu:auto", "hoje")) || "{}"); const n = h.dia === ag.dia ? +h.n || 0 : 0; await db.hset("fu:auto", "hoje", JSON.stringify({ dia: ag.dia, n: n + out.enviados })); } catch (_) {} }
  return out;
}
async function hoje(db) { try { const h = JSON.parse((await db.hget("fu:auto", "hoje")) || "{}"); return h.dia === require("./_dianaexec").brtAgora().dia ? +h.n || 0 : 0; } catch { return 0; } }

module.exports = { lista, marca, PASSOS, cfgAuto, cfgSalva, tickAuto, hoje };

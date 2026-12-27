"use strict";
// ⏰ MENSAGEM AGENDADA (26/12/2026, pedido do Paulo): o vendedor escreve, escolhe dia e hora, e a mensagem sai sozinha pelo WhatsApp da loja.
// Só sai o que uma PESSOA agendou. Quem dispara é o trabalhador do scripts/servidor.js, a cada 30 s (o servidor local de teste nunca dispara).
// NUNCA repete: a linha é reservada ("enviando") antes do envio; se cair no meio, vira "erro" para a pessoa conferir, e não tenta de novo sozinha.
const MAX_ATRASO_H = 2, MAX_TENT = 4;
let okEsq = false;
async function esquema(k) {
  if (okEsq) return;
  await k.query("create table if not exists public.msg_agendada (id bigserial primary key, chat text not null, nome text, texto text not null, quando timestamptz not null, se_responder boolean not null default false, status text not null default 'pendente', por text, tentativas int not null default 0, erro text, criado_em timestamptz not null default now(), pego_em timestamptz, enviado_em timestamptz); create index if not exists msg_agendada_fila on public.msg_agendada (status, quando); create index if not exists msg_agendada_chat on public.msg_agendada (chat, quando desc); alter table public.msg_agendada enable row level security;");
  await k.query("revoke all on public.msg_agendada from anon, authenticated");
  okEsq = true;
}
const falha = m => Object.assign(new Error(m), { code: "valor" });
const COL = "id, chat, nome, texto, quando, se_responder, status, por, erro, enviado_em";

async function salva(k, { id, chat, nome, texto, quando, se_responder, por, eu }) {
  await esquema(k);
  const t = String(texto || "").trim(), q = Date.parse(quando);
  if (!t) throw falha("Escreva a mensagem");
  if (t.length > 4000) throw falha("Mensagem muito grande");
  if (!q) throw falha("Escolha o dia e a hora");
  if (q < Date.now() + 20000) throw falha("Esse horário já passou. Escolha um mais à frente");
  if (q > Date.now() + 90 * 864e5) throw falha("Dá para agendar até 90 dias à frente");
  const em = new Date(q).toISOString();
  if (id) {
    const r = await k.query(`update public.msg_agendada set texto=$2, quando=$3, se_responder=$4, tentativas=0, erro=null where id=$1 and chat=$5 and status='pendente' and ($6::text is null or por=$6) returning ${COL}`, [+id, t, em, !!se_responder, chat, eu || null]);
    if (!r.rows[0]) throw falha("Essa mensagem já saiu ou foi cancelada");
    return r.rows[0];
  }
  return (await k.query(`insert into public.msg_agendada (chat, nome, texto, quando, se_responder, por) values ($1,$2,$3,$4,$5,$6) returning ${COL}`, [chat, String(nome || "").slice(0, 120) || null, t, em, !!se_responder, por || null])).rows[0];
}
// de uma conversa (pendentes + o que aconteceu nos últimos 3 dias) ou de todas (só pendentes e erros)
async function lista(k, { chat, eu }) {
  await esquema(k);
  if (chat) return (await k.query(`select ${COL} from public.msg_agendada where chat=$1 and (status in ('pendente','enviando') or (status<>'cancelada' and quando > now() - interval '3 days')) order by quando limit 40`, [chat])).rows;
  return (await k.query(`select ${COL} from public.msg_agendada where (status in ('pendente','enviando') or (status='erro' and quando > now() - interval '3 days')) and ($1::text is null or por=$1) order by quando limit 200`, [eu || null])).rows;
}
async function cancela(k, { id, eu }) {
  await esquema(k);
  const r = await k.query("update public.msg_agendada set status='cancelada' where id=$1 and status in ('pendente','erro') and ($2::text is null or por=$2) returning id", [+id || 0, eu || null]);
  if (!r.rows[0]) throw falha("Essa mensagem já saiu ou foi cancelada");
  return { ok: true };
}
// desfazer o cancelamento (só se o horário ainda não passou)
async function volta(k, { id, eu }) {
  await esquema(k);
  const r = await k.query("update public.msg_agendada set status='pendente' where id=$1 and status='cancelada' and quando > now() and ($2::text is null or por=$2) returning id", [+id || 0, eu || null]);
  if (!r.rows[0]) throw falha("O horário já passou. Agende de novo");
  return { ok: true };
}

// falhas em que o WhatsApp com certeza NÃO recebeu a mensagem: pode tentar de novo. Qualquer outra (demora, erro 500) pode ter saído.
const naoSaiu = e => /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|chave\)|\((401|404|422|502|503)\)/.test(e);
async function tick(k, { envia, avisa }) {
  await esquema(k);
  const out = { enviadas: 0, erros: 0, paradas: 0 }, ruins = [];
  // ficou presa em "enviando" (o servidor caiu no meio): não dá para saber se saiu → avisa, não repete
  ruins.push(...(await k.query("update public.msg_agendada set status='erro', erro='O servidor caiu durante o envio. Confira na conversa se ela saiu' where status='enviando' and pego_em < now() - interval '5 minutes' returning nome, chat, erro, por")).rows);
  // servidor ficou fora do ar e passou muito da hora: não manda fora de hora
  ruins.push(...(await k.query("update public.msg_agendada set status='erro', erro='Não saiu: o sistema estava fora do ar no horário' where status='pendente' and tentativas=0 and quando < now() - make_interval(hours => $1) returning nome, chat, erro, por", [MAX_ATRASO_H])).rows);
  // "só se ele não responder antes"
  out.paradas = (await k.query("update public.msg_agendada a set status='respondeu' where a.status='pendente' and a.se_responder and a.quando <= now() and exists (select 1 from public.wa_mensagens m where m.chat=a.chat and not m.de_mim and m.criado_em > a.criado_em)")).rowCount;
  for (let i = 0; i < 10; i++) {
    const a = (await k.query("update public.msg_agendada set status='enviando', pego_em=now(), tentativas=tentativas+1 where id = (select id from public.msg_agendada where status='pendente' and quando <= now() and (tentativas=0 or pego_em < now() - interval '2 minutes') order by quando limit 1 for update skip locked) returning *")).rows[0];
    if (!a) break;
    let r; try { r = await envia(a); } catch (e) { r = { ok: false, erro: String((e.cause && e.cause.code) || e.message || e) }; }
    if (r && r.ok) { out.enviadas++; await k.query("update public.msg_agendada set status='enviada', enviado_em=now(), erro=null where id=$1", [a.id]); }
    else {
      const e = String((r && r.erro) || "falhou").slice(0, 160), denovo = naoSaiu(e) && a.tentativas < MAX_TENT;
      const msg = naoSaiu(e) ? "Não saiu: WhatsApp da loja desconectado (" + e + ")" : "Pode não ter saído (" + e + "). Confira na conversa";
      await k.query("update public.msg_agendada set status=$2, erro=$3 where id=$1", [a.id, denovo ? "pendente" : "erro", msg]);
      if (!denovo) { out.erros++; ruins.push({ nome: a.nome, chat: a.chat, erro: msg, por: a.por }); }
    }
  }
  if (ruins.length && avisa) await avisa(ruins).catch(() => {});
  return out;
}

// chamado pelo servidor de produção a cada 30 s
let rodando = false;
async function tickProducao() {
  if (rodando || !process.env.SUPABASE_DB_URL) return null; rodando = true; let k;
  try {
    const L = require("./_lib"), D = require("./_dianamotor"), db = L.store(); let cfg = null;
    k = await require("./_mensagens").conecta();
    return await tick(k, {
      envia: async a => {
        if (!cfg) cfg = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
        const txt = /@g\.us$/.test(a.chat) ? a.texto : L.assina(a.por, a.texto);
        const r = await Promise.race([D.waTexto(cfg, a.chat, txt), new Promise(ok => setTimeout(() => ok({ ok: false, erro: "o WhatsApp demorou para responder" }), 60000).unref())]);
        if (r.ok && a.por && !/@g\.us$/.test(a.chat)) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'diana') on conflict (chat) do nothing", [a.chat, String(a.por).slice(0, 80)]).catch(() => {});
        return r;
      },
      // não saiu: avisa no celular de quem agendou (se não tiver aviso ligado, avisa a gerência)
      avisa: async R => { const E = require("./_espera"), T = await E.inscritos(db), p1 = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase().split(/\s+/)[0];
        for (const r of R) { const dele = T.filter(t => r.por && p1(t.nome) === p1(r.por)); await E.manda(db, dele.length ? dele : T.filter(t => !t.vendedor), { title: "⚠️ Mensagem agendada não saiu", body: (r.nome || "Cliente") + ": " + r.erro, tag: "agenda-" + r.chat, url: "/#crm" }); } }
    });
  } finally { rodando = false; if (k) await k.end().catch(() => {}); }
}
module.exports = { esquema, salva, lista, cancela, volta, tick, tickProducao, naoSaiu };

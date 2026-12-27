"use strict";
// 🏷️ TAGS DO CRM (27/12/2026, pedido do Paulo: "igual ao DataCrazy"). As tags do cliente ficam em diana_contato.tags (as mesmas das automações).
// Pôr ou tirar por aqui NÃO dispara automação e não manda nada ao cliente: só grava a tag. crm_tag guarda cor e se está escondida.
const ESQ = "create table if not exists public.crm_tag (nome text primary key, cor text, oculta boolean not null default false, por text, em timestamptz not null default now()); alter table public.crm_tag enable row level security;";
let ok = false; async function esquema(k) { if (ok) return; await k.query(ESQ); ok = true; }
const limpa = s => String(s || "").replace(/[<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, 30), t8 = s => String(s || "").replace(/\D/g, "").slice(-8);
const erro = m => Object.assign(new Error(m), { status: 400 });
async function catalogo(k) {
  await esquema(k);
  return (await k.query(`with u as (select t.tag nome, count(*)::int n from public.diana_contato c, jsonb_array_elements_text(case when jsonb_typeof(c.tags)='array' then c.tags else '[]'::jsonb end) t(tag) group by 1),
    j as (select coalesce(g.nome, u.nome) nome, coalesce(u.n, 0) n, g.cor, coalesce(g.oculta, false) oculta from u full join public.crm_tag g on lower(g.nome) = lower(u.nome))
    select nome, sum(n)::int n, max(cor) cor, bool_or(oculta) oculta from j group by nome order by 2 desc, 1`)).rows;
}
async function doCliente(k, tel) { const f = t8(tel); if (f.length < 8) return []; const r = (await k.query("select coalesce(jsonb_agg(distinct t.tag), '[]'::jsonb) l from public.diana_contato c, jsonb_array_elements_text(case when jsonb_typeof(c.tags)='array' then c.tags else '[]'::jsonb end) t(tag) where right(c.tel,8)=$1", [f])).rows[0]; return r.l; }
async function poe(k, { tel, nome, tag, cor, remover, por }) {
  await esquema(k); const T = limpa(tag); let d = String(tel || "").replace(/\D/g, ""); if (!T) throw erro("Escreva o nome da tag"); if (d.length < 10) throw erro("Esta conversa ainda não tem o telefone do cliente"); if (d.length <= 11) d = "55" + d;
  const igual = (await catalogo(k)).find(x => x.nome.toLowerCase() === T.toLowerCase()), N = igual ? igual.nome : T;
  if (remover) await k.query("update public.diana_contato c set tags=(select coalesce(jsonb_agg(t.tag),'[]'::jsonb) from jsonb_array_elements_text(c.tags) t(tag) where lower(t.tag)<>lower($2)), atualizado_em=now() where right(c.tel,8)=$1 and jsonb_typeof(c.tags)='array'", [t8(d), N]);
  else {
    await k.query("insert into public.crm_tag (nome, cor, por) values ($1,$2,$3) on conflict (nome) do update set oculta=false, cor=coalesce(excluded.cor, crm_tag.cor)", [N, /^#[0-9a-f]{6}$/i.test(cor || "") ? cor : null, por || null]);
    const c = (await k.query("select tel from public.diana_contato where right(tel,8)=$1 order by (tel=$2) desc limit 1", [t8(d), d])).rows[0], alvo = c ? c.tel : d;
    if (!c) await k.query("insert into public.diana_contato (tel, nome) values ($1,$2) on conflict (tel) do nothing", [alvo, String(nome || "").slice(0, 80) || null]);
    await k.query("update public.diana_contato set tags=(case when jsonb_typeof(tags)='array' then tags else '[]'::jsonb end) || to_jsonb($2::text), atualizado_em=now() where tel=$1 and not exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(tags)='array' then tags else '[]'::jsonb end) t(tag) where lower(t.tag)=lower($2))", [alvo, N]);
  }
  return { tags: await doCliente(k, d), tag: N };
}
async function salva(k, { nome, cor, oculta, por }) { await esquema(k); const N = limpa(nome); if (!N) throw erro("Escreva o nome da tag");
  await k.query("insert into public.crm_tag (nome, cor, oculta, por) values ($1,$2,coalesce($3,false),$4) on conflict (nome) do update set cor=coalesce($2, crm_tag.cor), oculta=coalesce($3, crm_tag.oculta)", [N, /^#[0-9a-f]{6}$/i.test(cor || "") ? cor : null, typeof oculta === "boolean" ? oculta : null, por || null]); return { ok: true }; }
module.exports = { esquema, catalogo, doCliente, poe, salva };

// CONTATOS DA DIANA AO VIVO (14/12/2026). Antes era uma cópia no Redis ("diana:base") que só mudava no botão
// Sincronizar e cortava em 300 clientes. Agora lê direto do banco a cada abertura:
//  - compradores: clientes do Miami Phone com venda concluída (gasto, compras, última compra, último produto)
//  - leads: clientes do Miami Phone sem compra + todo mundo que mandou mensagem no WhatsApp e não é cliente
// As etiquetas (tags) continuam guardadas no Redis, pelo id do contato.
const LOJA = 1;
const CHAT = "@(c\\.us|lid|s\\.whatsapp\\.net)$";

async function lista({ tipo, limite, busca }, tagMap = {}) {
  const k = await require("./_mensagens").conecta();
  try {
    await k.query("begin transaction read only");
    const cli = (await k.query(`select c.id_mf id, c.nome, c.telefone, c.email, c.origem, right(regexp_replace(coalesce(c.telefone,''),'\\D','','g'),8) t8,
        count(v.id_mf)::int compras, coalesce(sum(v.total),0)::float8 gasto, to_char(max(v.data),'YYYY-MM-DD') ultima_compra,
        (select i.produto from public.vendas v2 join public.venda_itens i on i.loja_id=v2.loja_id and i.venda_id_mf=v2.id_mf
          where v2.loja_id=c.loja_id and v2.cliente_id_mf=c.id_mf and v2.status='concluido' order by v2.data desc, i.valor_total desc nulls last limit 1) ultimo_produto
      from public.clientes c left join public.vendas v on v.loja_id=c.loja_id and v.cliente_id_mf=c.id_mf and v.status='concluido'
      where c.loja_id=$1 and c.nome not ilike 'consumidor%' group by c.loja_id, c.id_mf`, [LOJA])).rows;
    // conversas do WhatsApp por telefone (últimos 8 dígitos)
    const wa = (await k.query(`select right(regexp_replace(telefone,'\\D','','g'),8) t8, max(telefone) tel,
        (array_agg(contato order by criado_em desc) filter (where not de_mim and coalesce(contato,'') <> ''))[1] nome,
        min(criado_em) primeira, max(criado_em) ultima, bool_or(anuncio is not null) anuncio
      from public.wa_mensagens where coalesce(telefone,'') <> '' and chat ~ $1 group by 1 having bool_or(not de_mim)`, [CHAT])).rows;
    await k.query("commit");
    const waPor = {}; wa.forEach((w) => { if (w.t8 && w.t8.length === 8) waPor[w.t8] = w; });
    const doCliente = new Set();
    const arr = cli.map((c) => {
      const w = c.t8 && c.t8.length === 8 ? waPor[c.t8] : null; if (w) doCliente.add(c.t8);
      const origem = typeof c.origem === "string" ? c.origem : (c.origem && (c.origem.canal || c.origem.origem)) || null;
      return { id: c.id, mf_id: c.id, nome: c.nome, telefone: c.telefone, email: c.email, origem: origem || (w ? (w.anuncio ? "Anúncio (WhatsApp)" : "WhatsApp") : null),
        comprador: c.compras > 0, compras: c.compras, gasto: c.gasto, ultima_compra: c.ultima_compra, ultimo_produto: c.ultimo_produto,
        ultima_conversa: w ? w.ultima : null, tags: tagMap[String(c.id)] || [] };
    });
    for (const t8 in waPor) {
      if (doCliente.has(t8)) continue; const w = waPor[t8], id = "wa" + t8;
      arr.push({ id, mf_id: null, nome: w.nome || null, telefone: w.tel, email: null, origem: w.anuncio ? "Anúncio (WhatsApp)" : "WhatsApp", comprador: false, compras: 0, gasto: 0,
        ultima_compra: null, ultimo_produto: null, primeira_conversa: w.primeira, ultima_conversa: w.ultima, tags: tagMap[id] || [] });
    }
    const comprados = arr.filter((c) => c.comprador).length, leads = arr.length - comprados;
    let f = arr;
    if (tipo === "compradores") f = arr.filter((c) => c.comprador); else if (tipo === "leads") f = arr.filter((c) => !c.comprador);
    const q = String(busca || "").trim().toLowerCase(), qd = q.replace(/\D/g, "");
    if (q) f = f.filter((c) => String(c.nome || "").toLowerCase().includes(q) || (qd.length >= 4 && String(c.telefone || "").replace(/\D/g, "").includes(qd)));
    const tc = (c) => (c.ultima_conversa ? +new Date(c.ultima_conversa) : 0);
    if (tipo === "compradores") f.sort((a, c) => (c.gasto || 0) - (a.gasto || 0)); else f.sort((a, c) => tc(c) - tc(a) || (c.gasto || 0) - (a.gasto || 0));
    return { itens: f.slice(0, Math.min(1000, +limite || 300)), total: f.length, comprados, leads, sync: Date.now(), totalBase: arr.length, vazio: arr.length === 0, aoVivo: true };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}

module.exports = { lista };

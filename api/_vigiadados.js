// VIGIA DE DADOS (17/12/2026, auditoria — Paulo: "aviso quando algo parar de gravar").
// Roda no relógio do servidor (a cada ~10 min). Confere se as gravações importantes continuam acontecendo e, se algo parou,
// avisa o GERENTE (nunca cliente): faixa vermelha no topo do sistema + mensagem no WhatsApp pessoal do Paulo (pelo número da loja).
// Cada aviso repete no máximo a cada 6 h; quando volta ao normal, some sozinho.
const PAULO = "5512988459158@c.us";
const REPETE_MS = 6 * 3600e3;
const hBR = () => +new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }) % 24;
const min = t => Math.round((Date.now() - (+t || 0)) / 60000);

async function confere(db, R) {
  const P = [], h = hBR(), loja = h >= 10 && h < 22;
  // 1) cópia do Mercado Fone (vendas, estoque, caixa) parada
  const sy = +(await db.hget("sync:ult", "t").catch(() => 0)) || 0;
  if (loja && sy && min(sy) > 240) P.push({ id: "mfsync", txt: `A cópia do Mercado Fone (vendas/estoque/caixa) não roda há ${Math.round(min(sy) / 60)} h. As telas podem estar mostrando dados velhos.` });
  // 2) backup automático do servidor
  try { const b = JSON.parse((await db.hget("backup:meta", "ultimo").catch(() => null)) || "null"), dias = b && b.em ? (Date.now() - Date.parse(b.em)) / 864e5 : 99;
    if (dias > 2) { const e = JSON.parse((await db.hget("backup:meta", "erro").catch(() => null)) || "null"); P.push({ id: "backup", txt: `O backup automático do servidor não roda há ${Math.floor(dias)} dias${e && e.erro ? " (" + String(e.erro).slice(0, 80) + ")" : ""}. O backup do segundo cérebro a cada publicação continua.` }); } } catch (_) {}
  // 3) WhatsApp da loja: nenhuma mensagem salva no horário da loja
  let k; try { k = await require("./_mensagens").conecta();
    const u = (await k.query("select extract(epoch from now() - max(salvo_em))::int s from public.wa_mensagens")).rows[0];
    if (loja && h >= 11 && u && u.s > 3 * 3600) P.push({ id: "whats", txt: `Nenhuma mensagem do WhatsApp foi gravada há ${Math.round(u.s / 3600)} h. Confira DIANA › WhatsApp (pode precisar ler o QR).` });
    // 4) vendas: venda concluída sem item ou sem pagamento nas últimas 48 h (gravação pela metade)
    const v = (await k.query(`select count(*)::int n, string_agg(v.id_mf::text, ', ') ids from public.vendas v where v.status='concluido' and v.data > now() - interval '48 hours' and v.data < now() - interval '20 minutes'
      and (not exists (select 1 from public.venda_itens i where i.venda_id_mf=v.id_mf and i.loja_id=v.loja_id) or (v.total > 0 and not exists (select 1 from public.venda_pagamentos p where p.venda_id_mf=v.id_mf) and not exists (select 1 from public.caixa c where c.venda_id_mf=v.id_mf)))`)).rows[0];
    if (v && v.n) P.push({ id: "venda", txt: `${v.n} venda(s) concluída(s) gravada(s) pela metade (sem produto ou sem pagamento): ${String(v.ids).slice(0, 80)}. Abra e confira no Miami Phone.` });
    // 5) pagamento menor que o total (dinheiro faltando) nas últimas 48 h
    const f = (await k.query(`select string_agg(id_mf::text || ' (faltam R$ ' || round(falta)::text || ')', ', ') t from (select v.id_mf, v.total - coalesce(sum(p.valor),0) falta from public.vendas v left join public.venda_pagamentos p on p.venda_id_mf=v.id_mf where v.status='concluido' and v.data > now() - interval '48 hours' and v.data < now() - interval '20 minutes' group by v.id_mf, v.total having v.total - coalesce(sum(p.valor),0) > 5 and exists (select 1 from public.venda_pagamentos p2 where p2.venda_id_mf=v.id_mf)) x`)).rows[0];
    if (f && f.t) P.push({ id: "falta", txt: `Venda com pagamento MENOR que o total: ${String(f.t).slice(0, 120)}. Falta lançar pagamento ou desconto.` });
    // 6) OBJEÇÃO SEM RESPOSTA (consultor, 17/12): cliente disse "vou pensar / tá caro / achei mais barato" e ninguém chamou para pensar junto (mais de 2 h, últimos 3 dias)
    if (loja) { const O = (await require("./_followup").objecoes(k).catch(() => [])).filter(x => x.parado >= 2 && x.parado <= 72);
      if (O.length) P.push({ id: "objecao", txt: `${O.length} cliente(s) com OBJEÇÃO sem resposta: ${O.slice(0, 4).map(x => String(x.nome).slice(0, 18) + " (" + (String(x.vendedor).split(/,/)[0] || "sem vendedor") + ")").join(", ")}. Abra DIANA › Atendimento › Follow-up › 🛑 Objeção: a mensagem pronta já chama o cliente para pensar junto.` }); }
  } catch (_) {} finally { if (k) await k.end().catch(() => {}); }
  // 7) rotinas do relógio com erro
  const errs = Object.entries(R || {}).filter(([, x]) => x && x.erro).map(([n, x]) => n + ": " + String(x.erro).slice(0, 60));
  if (errs.length) { const c = +(await db.hget("vigiad:cont", "erros").catch(() => 0)) || 0; await db.hset("vigiad:cont", "erros", String(c + 1)).catch(() => {}); if (c + 1 >= 6) P.push({ id: "relogio", txt: "Rotina automática falhando seguido: " + errs.join(" · ") }); }
  else await db.hset("vigiad:cont", "erros", "0").catch(() => {});
  return P;
}

async function tick(db, R) {
  if (!db) return { pulou: "sem banco" };
  const ult = +(await db.hget("vigiad:cont", "ult").catch(() => 0)) || 0;
  if (Date.now() - ult < 10 * 60000) return { pulou: "recente" };
  await db.hset("vigiad:cont", "ult", String(Date.now())).catch(() => {});
  const P = await confere(db, R), ant = JSON.parse((await db.hget("vigiad:alertas", "v").catch(() => null)) || "{}") || {}, agora = Date.now(), novo = {};
  const mandar = [];
  for (const p of P) { const a = ant[p.id]; novo[p.id] = { txt: p.txt, desde: (a && a.desde) || agora, avisado: a ? a.avisado : 0 }; if (!a || agora - (a.avisado || 0) > REPETE_MS) { mandar.push(p); novo[p.id].avisado = agora; } }
  await db.hset("vigiad:alertas", "v", JSON.stringify(novo)).catch(() => {});
  let enviado = false;
  if (mandar.length) {
    const txt = "🚨 *Vigia do sistema Miami Phone*\n\n" + mandar.map(p => "• " + p.txt).join("\n\n") + "\n\n_Aviso automático só para o gerente. Repete no máximo a cada 6 h até normalizar._";
    try { const c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}; const r = await require("./_dianamotor").waTexto(c, PAULO, txt); enviado = !!(r && r.ok); } catch (_) {}
    try { await require("./_vigia").avisaGerente(db, "🚨 Vigia do sistema", mandar.map(p => p.txt).join(" · ").slice(0, 180)); } catch (_) {}
  }
  return { alertas: Object.keys(novo), novos: mandar.map(p => p.id), whatsapp: enviado };
}
async function lista(db) { try { return Object.entries(JSON.parse((await db.hget("vigiad:alertas", "v")) || "{}") || {}).map(([id, a]) => ({ id, ...a })); } catch (_) { return []; } }
module.exports = { tick, confere, lista };

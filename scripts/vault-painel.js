// PAINEL DA OPERAÇÃO (02/12/2026): reescreve a nota "PAINEL DA OPERAÇÃO" do segundo cérebro com dados REAIS
// (vendas, atendimento, funil, anúncios, Grupo VIP, estoque, equipe) e uma nota de 0 a 10 por área.
// Roda sozinho pela tarefa do Windows "Miami - Painel da operacao" (scripts/vault-painel.vbs, janela escondida), a cada 60 min.
// O que o Paulo escrever na nota é apagado na próxima atualização: ajustes de meta ficam em METAS, aqui embaixo.
const fs = require("fs"), path = require("path"), APP = path.resolve(__dirname, "..");
const NOTA = "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/PAINEL DA OPERAÇÃO.md", LOG = path.join(__dirname, "vault-painel.log");
for (const l of fs.readFileSync(path.join(APP, ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const log = (t) => { try { fs.writeFileSync(LOG, new Date().toLocaleString("pt-BR") + " · " + t + "\n"); } catch (_) {} };
// METAS (o Paulo pode mudar aqui): o que conta como nota 10 em cada número
const METAS = { iphonesMes: 50, resp15: 0.8, orcResp: 0.8, fuResp: 0.5, linkAnuncio: 0.9, custoConversa: 6, margemMin: 0.12, estoqueParadoDias: 45, notaAtend: 8 };
const br = (n) => "R$ " + Math.round(+n || 0).toLocaleString("pt-BR");
const pc = (v) => v == null ? "—" : Math.round(v * 100) + "%";
const nota = (v, alvo, menor) => { if (v == null || !isFinite(v)) return null; const r = menor ? alvo / Math.max(v, 1e-9) : v / alvo; return Math.max(0, Math.min(10, Math.round(r * 100) / 10)); };
const media = (a) => { a = a.filter((x) => x != null); return a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length * 10) / 10 : null; };
const emoji = (n) => n == null ? "⚪" : n >= 8 ? "🟢" : n >= 5 ? "🟡" : "🔴";
const fmtN = (n) => n == null ? "—" : String(n).replace(".", ",");

(async () => {
  const { conecta } = require(path.join(APP, "api/_mensagens")), db = require(path.join(APP, "api/_lib")).store();
  const k = await conecta();
  const hoje = new Date(), BR = (d) => new Date(d.getTime() - 3 * 3600e3), b = BR(hoje), diaMes = b.getUTCDate(), diasNoMes = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
  const iniMes = `${b.getUTCFullYear()}-${String(b.getUTCMonth() + 1).padStart(2, "0")}-01`, mesNome = b.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  const D = {};
  try {
    // ---- vendas do mês ----
    const v = (await k.query("select count(*)::int n, coalesce(sum(total),0)::float fat from public.vendas where status='concluido' and total > 300 and data >= $1", [iniMes])).rows[0];
    const ip = (await k.query("select coalesce(sum(i.quantidade),0)::float n, coalesce(sum(i.valor_total - coalesce(i.custo,0)*i.quantidade),0)::float lucro, coalesce(sum(i.valor_total),0)::float rec from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where v.status='concluido' and v.data >= $1 and i.tipo='IPHONE'", [iniMes])).rows[0];
    const vv = (await k.query("select vendedor, count(*)::int n, sum(total)::float fat from public.vendas where status='concluido' and total > 300 and data >= $1 group by 1 order by 3 desc", [iniMes])).rows;
    const mAnt = (await k.query("select count(*)::int n, coalesce(sum(total),0)::float fat from public.vendas where status='concluido' and total > 300 and data >= ($1::date - interval '1 month') and data < ($1::date - interval '1 month' + ($2 || ' days')::interval)", [iniMes, String(diaMes)])).rows[0];
    D.vendas = { n: v.n, fat: v.fat, iphones: ip.n, lucro: ip.lucro, rec: ip.rec, margem: ip.rec ? ip.lucro / ip.rec : null, projIphones: diaMes ? Math.round(ip.n / diaMes * diasNoMes) : 0, vendedores: vv, mesAnt: mAnt };
    // ---- funil das conversas (30 dias) ----
    const f = (await k.query("select coalesce(dados->>'resultado','sem classificação') res, count(*)::int n from public.conv_analise where ultima_msg > now() - interval '30 days' and coalesce((dados->>'vazio')::boolean,false) is false and dados->>'resultado' is distinct from 'nao_era_venda' group by 1 order by 2 desc")).rows;
    const ob = (await k.query("select dados->>'objecao_principal' o, count(*)::int n from public.conv_analise where ultima_msg > now() - interval '30 days' and coalesce(dados->>'objecao_principal','') not in ('','nenhuma') group by 1 order by 2 desc limit 5")).rows;
    const at = (await k.query("select atendente, round(avg((dados->>'nota_atendimento')::numeric),1)::float nota, count(*)::int n from public.conv_analise where ultima_msg > now() - interval '30 days' and (dados->>'nota_atendimento') ~ '^[0-9.]+$' and coalesce(atendente,'') <> '' group by 1 having count(*) >= 10 order by 2 desc")).rows;
    const tot = f.reduce((s, x) => s + x.n, 0), comprou = (f.find((x) => x.res === "comprou") || {}).n || 0;
    D.funil = { tot, comprou, pct: tot ? comprou / tot : null, res: f, objecoes: ob, atend: at, notaMedia: media(at.map((x) => x.nota)) };
    // ---- estoque ----
    const es = (await k.query("select count(*)::int n, coalesce(sum(quantidade),0)::int q, coalesce(sum(custo*quantidade),0)::float capital, count(*) filter (where entrada < now() - ($1 || ' days')::interval)::int parados, coalesce(sum(custo*quantidade) filter (where entrada < now() - ($1 || ' days')::interval),0)::float capparado from public.produtos where tipo='IPHONE' and quantidade > 0 and coalesce(disponibilidade,'') <> 'Laboratório'", [String(METAS.estoqueParadoDias)])).rows[0];
    const lab = (await k.query("select count(*)::int n, coalesce(sum(custo*quantidade),0)::float capital from public.produtos where quantidade > 0 and disponibilidade = 'Laboratório'")).rows[0];
    D.estoque = { ...es, lab };
  } finally { await k.end().catch(() => {}); }
  // ---- atendimento (Placar da semana) e Grupo VIP ----
  const P = await require(path.join(APP, "api/_placar")).placar().catch(() => null), VIP = await require(path.join(APP, "api/_vipanalise")).analise(db).catch(() => null);
  D.placar = P;
  // ---- anúncios (Meta, últimos 7 dias) ----
  try {
    const T = process.env.META_ACCESS_TOKEN, conta = "act_" + String(process.env.META_AD_ACCOUNT || "886936090833264").replace(/\D/g, "");
    if (T) {
      const g = await fetch(`https://graph.facebook.com/v21.0/${conta}/insights?fields=spend,reach,inline_link_clicks,actions&date_preset=last_7d&access_token=${T}`, { signal: AbortSignal.timeout(15000) }).then((r) => r.json());
      const x = (g.data || [])[0];
      if (x) { const c = +((x.actions || []).find((a) => a.action_type === "onsite_conversion.messaging_conversation_started_7d") || {}).value || 0; D.ads = { gasto: +x.spend, conversas: c, cliques: +x.inline_link_clicks, custoConv: c ? +x.spend / c : null }; }
    }
  } catch (_) {}

  // ---------- notas (0 a 10) ----------
  const A = (P && P.atual) || null, S = {};
  S.vendas = nota(D.vendas.projIphones, METAS.iphonesMes);
  S.margem = nota(D.vendas.margem, METAS.margemMin);
  S.resposta = A ? nota(A.resposta.ate15, METAS.resp15) : null;
  S.orcamento = A ? nota(A.orcamentos.pct, METAS.orcResp) : null;
  S.followup = A ? nota(A.followups.pct, METAS.fuResp) : null;
  S.qualidade = D.funil.notaMedia == null ? null : nota(D.funil.notaMedia, METAS.notaAtend);
  S.anuncio = D.ads && D.ads.custoConv ? nota(D.ads.custoConv, METAS.custoConversa, true) : null;
  S.grupo = VIP ? nota(VIP.funil.chamaram ? VIP.funil.receberamLink / VIP.funil.chamaram : null, METAS.linkAnuncio) : null;
  S.estoque = D.estoque.capital ? nota(1 - D.estoque.capparado / D.estoque.capital, 1) : null;
  const AREAS = [
    ["Vendas (ritmo do mês)", S.vendas, `${fmtN(D.vendas.iphones)} iPhones em ${diaMes} dia(s); no ritmo, ${D.vendas.projIphones} no mês (meta ${METAS.iphonesMes})`, "Fechar mais: sinal no Pix, as 4 perguntas em toda conversa, oferta do dia no Grupo VIP."],
    ["Margem dos iPhones", S.margem, `${pc(D.vendas.margem)} de margem (mínimo ${pc(METAS.margemMin)})`, "Rever preço de venda dos modelos com margem baixa e não baixar preço na primeira objeção."],
    ["Velocidade de resposta", S.resposta, A ? `${pc(A.resposta.ate15)} respondidos em até 15 min; mediana ${A.resposta.medianaMin} min (meta ${pc(METAS.resp15)} em 15 min)` : "sem dado", "Resposta em até 15 min no horário da loja. Quem está de plantão no WhatsApp, em escala."],
    ["Orçamentos respondidos", S.orcamento, A ? `${pc(A.orcamentos.pct)} de ${A.orcamentos.n} orçamentos (meta ${pc(METAS.orcResp)})` : "sem dado", "Mandar o orçamento só depois das perguntas de data e pagamento, e com a troca já abatida."],
    ["Follow-up", S.followup, A ? `${pc(A.followups.pct)} de ${A.followups.n} follow-ups respondidos (meta ${pc(METAS.fuResp)})` : "sem dado", "Cada toque traz algo novo (oferta, foto, bateria). Chamar no dia anterior à data que o cliente falou."],
    ["Qualidade do atendimento", S.qualidade, D.funil.notaMedia == null ? "sem dado" : `nota média ${fmtN(D.funil.notaMedia)} da IA (meta ${METAS.notaAtend})`, "Treinar pelo Padrão de Atendimento; revisar as piores conversas da semana."],
    ["Anúncios", S.anuncio, D.ads ? `${br(D.ads.gasto)} em 7 dias, ${D.ads.conversas} conversas, ${D.ads.custoConv ? "R$ " + D.ads.custoConv.toFixed(2).replace(".", ",") : "—"} por conversa (meta até R$ ${METAS.custoConversa})` : "sem dado da Meta", "Pausar criativo caro, repetir o que traz conversa barata."],
    ["Grupo VIP (link do anúncio)", S.grupo, VIP ? `${VIP.funil.receberamLink} de ${VIP.funil.chamaram} que clicaram no anúncio receberam o link (meta ${pc(METAS.linkAnuncio)})` : "sem dado", "Mandar o link do grupo na primeira resposta a quem chama pelo anúncio do grupo."],
    ["Estoque (giro)", S.estoque, `${D.estoque.n} iPhones, ${br(D.estoque.capital)} parados em estoque; ${D.estoque.parados} há mais de ${METAS.estoqueParadoDias} dias (${br(D.estoque.capparado)}) + ${D.estoque.lab.n} no laboratório (${br(D.estoque.lab.capital)})`, "Queimar o parado em oferta do dia e devolver ao estoque o que está no laboratório."],
  ];
  const valid = AREAS.filter((a) => a[1] != null), geral = media(valid.map((a) => a[1]));
  const ordem = valid.slice().sort((a, b) => a[1] - b[1]);
  const hora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const tabela = AREAS.map((a) => `| ${emoji(a[1])} | **${a[0]}** | **${a[1] == null ? "—" : fmtN(a[1])}** | ${a[2]} |`).join("\n");
  const prior = ordem.slice(0, 5).map((a, i) => `${i + 1}. **${a[0]}** (nota ${fmtN(a[1])}): ${a[3]}`).join("\n");
  const Vd = D.vendas, vend = Vd.vendedores.map((x) => `| ${x.vendedor || "—"} | ${x.n} | ${br(x.fat)} | ${br(x.n ? x.fat / x.n : 0)} |`).join("\n") || "| — | | | |";
  const res = D.funil.res.map((x) => `| ${x.res.replace(/_/g, " ")} | ${x.n} | ${pc(D.funil.tot ? x.n / D.funil.tot : 0)} |`).join("\n");
  const obj = D.funil.objecoes.map((x) => `- ${x.o}: ${x.n}`).join("\n") || "- —";
  const atn = D.funil.atend.map((x) => `| ${x.atendente} | ${fmtN(x.nota)} | ${x.n} |`).join("\n") || "| — | | |";
  const md = `---
tags: [painel, operacao, gestao, miami-place]
atualizado: "${hora}"
fonte: "Supabase, WhatsApp (WAHA) e Meta Ads, lidos direto (atualiza sozinha a cada 60 min)"
---

# 📊 PAINEL DA OPERAÇÃO

> [!info] Esta nota se atualiza sozinha, com dados reais
> Ela é reescrita a cada 60 min pela tarefa do Windows **"Miami - Painel da operacao"** (PC ligado), lendo o banco da loja, o WhatsApp e a Meta. **Não escreva aqui:** o que for escrito é apagado. Para mudar uma meta, é no arquivo \`scripts/vault-painel.js\` (peça ao Claude).
> Última atualização: **${hora}** · Mês de referência: **${mesNome}** (dia ${diaMes} de ${diasNoMes}).

## Nota geral da operação: ${emoji(geral)} ${fmtN(geral)} de 10
**Como a nota é feita:** cada área vale de 0 a 10 comparando o número real com a meta (a meta é o que dá nota 10). A nota geral é a média das áreas com dado. 🟢 8 ou mais · 🟡 de 5 a 8 · 🔴 abaixo de 5.

| | Área | Nota | O que está acontecendo |
|---|---|---|---|
${tabela}

## 🎯 Onde melhorar primeiro (as 5 notas mais baixas)
${prior}

## Vendas do mês
- **${Vd.n} vendas** acima de R$ 300, **${br(Vd.fat)}** faturados, **${fmtN(Vd.iphones)} iPhones**, lucro nos iPhones **${br(Vd.lucro)}** (margem ${pc(Vd.margem)}).
- Mesmo período do mês passado: ${Vd.mesAnt.n} vendas, ${br(Vd.mesAnt.fat)}.

| Vendedor | Vendas | Faturamento | Ticket |
|---|---|---|---|
${vend}

## Atendimento (últimos 7 dias, comparado ao padrão)
${A ? `- Primeira resposta: mediana **${A.resposta.medianaMin} min**, ${pc(A.resposta.ate15)} em até 15 min (${A.resposta.n} conversas).
- Orçamentos respondidos: **${pc(A.orcamentos.pct)}** (${A.orcamentos.respondidos} de ${A.orcamentos.n}).
- Follow-ups respondidos: **${pc(A.followups.pct)}** (${A.followups.respondidos} de ${A.followups.n}).
- Dias do 1º orçamento à venda: mediana **${A.diasAteVenda.medianaDias == null ? "—" : fmtN(A.diasAteVenda.medianaDias)}** (${A.diasAteVenda.n} vendas medidas).` : "- Sem dado do placar agora."}

Nota média da IA por vendedor (30 dias, quem tem 10 conversas ou mais):

| Vendedor | Nota | Conversas |
|---|---|---|
${atn}

## Funil das conversas (30 dias)
${D.funil.tot} conversas de venda, **${D.funil.comprou} compraram (${pc(D.funil.pct)})**.

| Resultado | Conversas | % |
|---|---|---|
${res}

Principais objeções:
${obj}

## Anúncios e Grupo VIP
${D.ads ? `- Meta, últimos 7 dias: **${br(D.ads.gasto)}** gastos, ${D.ads.cliques} cliques, **${D.ads.conversas} conversas** (R$ ${D.ads.custoConv ? D.ads.custoConv.toFixed(2).replace(".", ",") : "—"} por conversa).` : "- Meta sem dado agora."}
${VIP ? `- Grupo VIP: **${VIP.grupo.membros} membros**, ${VIP.convites.enviados} convites enviados (${pc(VIP.convites.pctEntrou / 100)} estão no grupo). Dos ${VIP.funil.chamaram} que chamaram pelo anúncio do grupo, só ${VIP.funil.receberamLink} receberam o link.
- Entradas e saídas medidas desde ${VIP.movimento.medindoDesde ? new Date(VIP.movimento.medindoDesde).toLocaleDateString("pt-BR") : "—"}: ${VIP.movimento.entraram} entraram, ${VIP.movimento.sairam} saíram.` : "- Grupo VIP sem dado agora."}
Análise completa: [[Vendas/ANÁLISE GRUPO VIP - 02-12-2026|Análise do Grupo VIP]].

## Estoque
- **${D.estoque.n} iPhones** à venda (${br(D.estoque.capital)} de custo). ${D.estoque.parados} estão há mais de ${METAS.estoqueParadoDias} dias (${br(D.estoque.capparado)}).
- No laboratório: ${D.estoque.lab.n} aparelhos, ${br(D.estoque.lab.capital)} de custo parado.

## Ligações
[[PADRÃO DE ATENDIMENTO MIAMI PLACE]] · [[Vendas/AVALIAÇÃO NOVEMBRO 2026 - Objeções|Objeções de novembro]] · [[Vendas/POR QUE FECHAMOS - Padrão de Vendas Miami Place.canvas|Por que fechamos]] · [[MIAMI PLACE - Organograma e Rotina do Gestor|Rotina do gestor]] · [[Automações/Sistema Miami Phone|Sistema Miami Phone]]

## Para vender mais
Olhe primeiro a nota **mais baixa entre resposta, orçamento e follow-up**. Quase sempre a venda se perde ali, e não no preço.
`;
  fs.writeFileSync(NOTA, md);
  // ---------- canvas (igual ao organograma): Paulo em cima, 3 departamentos, uma caixa por área com a nota e a cor ----------
  try {
    const cor = (n) => n == null ? undefined : n >= 8 ? "4" : n >= 5 ? "3" : "1", nodes = [], edges = [], A9 = Object.fromEntries(AREAS.map((a) => [a[0], a]));
    const caixa = (nome) => { const a = A9[nome]; return `### ${emoji(a[1])} ${nome}\n# ${a[1] == null ? "—" : fmtN(a[1]) + " / 10"}\n${a[2]}\n\n👉 ${a[3]}`; };
    const DEP = [
      ["ger", "## 🧭 GERÊNCIA\n**Paulo**\nvendas do mês · margem · estoque", "6", ["Vendas (ritmo do mês)", "Margem dos iPhones", "Estoque (giro)"], -1500],
      ["ven", "## 💬 ATENDIMENTO\n**Luiz · Lívia · Gabriel**\nresposta · orçamento · follow-up · qualidade", "4", ["Velocidade de resposta", "Orçamentos respondidos", "Follow-up", "Qualidade do atendimento"], -720],
      ["mkt", "## 📣 MARKETING\n**Paulo + Uperformance**\nanúncios · Grupo VIP", "5", ["Anúncios", "Grupo VIP (link do anúncio)"], 60],
    ];
    nodes.push({ id: "paulo", type: "text", x: -240, y: -840, width: 600, height: 230, color: cor(geral) || "1", text: `# 📊 NOTA DA OPERAÇÃO\n# ${emoji(geral)} ${fmtN(geral)} / 10\n${mesNome} · dia ${diaMes} de ${diasNoMes} · atualizado ${hora}\n${D.vendas.n} vendas · ${br(D.vendas.fat)} · ${fmtN(D.vendas.iphones)} iPhones` });
    for (const [id, tx, c, areas, x] of DEP) {
      nodes.push({ id, type: "text", x, y: -250, width: 700, height: 200, color: c, text: tx });
      edges.push({ id: "e_" + id, fromNode: "paulo", fromSide: "bottom", toNode: id, toSide: "top" });
      areas.forEach((nm, i) => { const nid = id + i; nodes.push({ id: nid, type: "text", x, y: 60 + i * 330, width: 700, height: 290, color: cor(A9[nm][1]), text: caixa(nm) }); edges.push({ id: "e_" + nid, fromNode: i ? id + (i - 1) : id, fromSide: "bottom", toNode: nid, toSide: "top" }); });
    }
    nodes.push({ id: "prior", type: "text", x: 900, y: -250, width: 820, height: 640, color: "1", text: `## 🎯 ONDE MELHORAR PRIMEIRO\n${prior}` });
    nodes.push({ id: "f_painel", type: "file", x: 900, y: 440, width: 820, height: 700, file: "PAINEL DA OPERAÇÃO.md" });
    nodes.push({ id: "f_pad", type: "file", x: 900, y: 1190, width: 820, height: 560, file: "PADRÃO DE ATENDIMENTO MIAMI PLACE.md" });
    edges.push({ id: "e_prior", fromNode: "paulo", fromSide: "right", toNode: "prior", toSide: "top" });
    fs.writeFileSync("C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/PAINEL DA OPERAÇÃO.canvas", JSON.stringify({ nodes, edges }, null, 1));
  } catch (e) { log("canvas: " + e.message); }
  log(`ok · geral ${geral} · ${valid.length} áreas`);
  process.exit(0);
})().catch((e) => { log("ERRO " + e.message); console.error(e); process.exit(1); });

"use strict";
// 🔁 FOLLOW-UP (26/11, pedido do Paulo): quem parou de responder recebe uma nova mensagem no mesmo dia, 1, 3, 7 e 15 dias depois.
// Semiautomático: a DIANA acha quem sumiu e deixa a mensagem pronta; o VENDEDOR revisa e aperta "Enviar" (nada sai sozinho).
// Se o cliente responder, a sequência para (conta só os follow-ups depois da última mensagem do cliente).
// Envia pelo WhatsApp próprio (WAHA, 99794-8428). Não entra: quem comprou, pós-venda, perdido e "não era venda".
// 16/12/2026 (curso de vendas, aula 06 — Paulo: "faça tudo"): cadência D0/D1/D2/D3/D5 + Grupo VIP no 15º dia,
// cada passo com um TIPO de follow-up e um MOTIVO NOVO. Proibido "conseguiu ver?" / "tem interesse?" / "está aí?".
const PASSOS = [ // [horas depois que o cliente parou de responder, nome, tipo]
  [3, "Mesmo dia", "retomada"], [24, "1 dia", "valor"], [48, "2 dias", "autoridade"], [72, "3 dias", "seguranca"], [120, "5 dias", "direto"], [360, "15 dias", "vip"]];
const PASSO_OBJ = 6; // 17/12/2026: "objeção sem resposta" (fora da sequência de sumiço)
const TIPO_FU = {
  objecao: "OBJEÇÃO SEM RESPOSTA (apontamento do consultor da Uperformance, 17/12/2026): o cliente disse que vai pensar / achou caro / achou mais barato / vai falar com alguém e a loja não respondeu. No mínimo se colocar à disposição, mas o ideal é CHAMAR O CLIENTE PARA PENSAR JUNTO e entender o que impede ele de comprar com a loja: acolha a objeção sem discutir, mostre que está do lado dele e termine com UMA pergunta aberta sobre o que pesa na decisão (valor, modelo, forma de pagar, confiança, a outra oferta). Nunca pressionar, nunca baixar preço por conta própria",
  retomada: "RETOMADA com contexto: mostre que lembra do que ele queria (modelo, uso, troca) e pergunte qual dúvida ficou (valor, modelo ou forma de pagar)",
  valor: "VALOR: reforce por que esse aparelho/loja vale a pena (durabilidade, garantia com nota, loja física, transferência de dados, troca abatendo) e pergunte se ainda faz sentido",
  autoridade: "AUTORIDADE: para quem pode estar comparando preço — mostre o que diferencia a loja (original e revisado, sem peça paralela escondida, garantia, nota) e ofereça explicar a diferença",
  seguranca: "REDUÇÃO DE RISCO + compromisso: tire o medo (suporte direto comigo, garantia, loja física, cliente satisfeito) e proponha separar no nome dele com sinal no Pix. Urgência SÓ se for real",
  direto: "DIRETO, encerrando: avise com leveza que vai encerrar o atendimento para não incomodar e deixe a porta aberta com uma resposta fácil (ex.: responder \"quero\")",
  vip: "GRUPO VIP: convide para o Grupo VIP, onde as ofertas saem primeiro, e pergunte se ainda procura iPhone"
};
const FORA = /^(comprou|pos_venda|perdido|nao_era_venda)$/;
const GRUPO_VIP = "https://chat.whatsapp.com/FiwFyJlQyPU5jsPbg5qDud"; // convite do Grupo VIP (27/11/2026)

function texto(passo, c) {
  const nome = String(c.nome || "").replace(/^[^A-Za-zÀ-ú]+/, "").split(/\s+/).filter(w => !/^(dr|dra|sr|sra|srta|prof)\.?$/i.test(w) && /^[A-Za-zÀ-ú]/.test(w))[0] || "", oi = nome ? nome : "tudo bem", mod = c.modelo || "o iPhone";
  return [
    `Oi ${oi}! Fiquei pensando no que você me falou sobre ${mod === "o iPhone" ? "o iPhone" : "o " + mod}. O que ficou de dúvida pra você: o valor, o modelo ou a forma de pagar? Te ajudo agora 😊`,
    `${nome || "Oi"}, ${mod === "o iPhone" ? "o iPhone que conversamos" : "o " + mod} é daqueles que duram anos sem dor de cabeça, e aqui sai com garantia, nota fiscal e a gente passa tudo do seu celular antigo pro novo. Ainda faz sentido pra você?`,
    `${nome || "Oi"}, muita gente pesquisa antes de fechar, e tá certo! Só fica de olho: tem muito aparelho com peça paralela por aí. O nosso é original e revisado, com garantia da loja. Quer que eu te explique a diferença rapidinho?`,
    `${nome || "Oi"}, fica tranquilo: qualquer coisa você tem suporte direto comigo e loja física no Shopping Serramar. Se quiser, separo ${mod === "o iPhone" ? "o aparelho" : "o " + mod} no seu nome com um sinal no Pix. Prefere que eu separe hoje?`,
    `${nome || "Oi"}, vou encerrar seu atendimento por aqui pra não te incomodar. Se ainda quiser ${mod === "o iPhone" ? "o iPhone" : "o " + mod}, é só me responder "quero" que eu retomo de onde paramos 🙌`,
    `${nome || "Oi"}, chegou novidade aqui na Miami Place 📱 Ainda está procurando iPhone? Me conta o modelo que eu te passo a melhor condição da semana.\n\nE pra não perder as ofertas, entra no nosso *Grupo VIP*: lá a oferta sai primeiro, com preço e bateria na mensagem 👉 ${GRUPO_VIP}`,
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
      coalesce(nullif(a.dados->>'iphone_procurado',''), nullif(a.dados->>'produto','')) modelo, a.dados->>'resumo' resumo, a.dados->>'chance_fechar' chance, a.dados->>'objecao_principal' obj, a.dados->>'dor_cliente' dor, a.dados->>'proxima_acao' prox,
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
    const c = { id: "w:" + r.chat, nome: r.contato || (r.telefone ? "+" + r.telefone : "Cliente"), tel: r.telefone || "", vendedor: r.vendedor || "", fase: r.fase || "", temp: r.temp || "", modelo: r.modelo || "", resumo: String(r.resumo || "").slice(0, 240), parado: Math.round(parado), passo: p, passoNome: PASSOS[p][1], chance: r.chance != null && r.chance !== "" ? Math.round(+r.chance) : null, obj: r.obj && r.obj !== "nenhuma" ? r.obj : "", dor: String(r.dor || "").slice(0, 140), prox: String(r.prox || "").slice(0, 140), chat: r.chat, horasLoja: (agora - +new Date(r.ult)) / 36e5 };
    c.texto = texto(p, c); out.push(c);
  }
  return out.sort((a, b) => (b.temp === "quente") - (a.temp === "quente") || a.passo - b.passo || a.parado - b.parado);
}

// OBJEÇÃO SEM RESPOSTA (17/12/2026 — consultor: "cliente diz que vai pensar, traz objeção… e não respondem mais esse lead").
// Conversa em que a última objeção do cliente (10 dias) não recebeu NENHUMA pergunta da loja depois (sem resposta, ou só "ok/fico à disposição").
const OBJ_SQL = "(t[aá]|ta|ficou|muito|bem|meio|achei|achei meio) caro|caro demais|salgad|(achei|tem|t[aá]|est[aá]|ficou|sai|saiu|encontrei|vi|acho) (um |uma |bem |at[eé] )?(mais barat|mais em conta)|achei (por|a |um|mais)|na minha cidade|em outr[ao] (loja|lugar)|outra loja|vou pensar|vou ver |vou ver$|vou analisar|deixa eu ver|vou pesquisar|pesquisar mais|(falar|ver|conversar|resolver|decidir) com (o |a )?(meu|minha|minha|meus) |(falar|ver|conversar) com (o |a )?(esposa|marido|m[aã]e|pai|namorad|noiv|fam[ií]lia|s[oó]ci|chefe|patr[aã]o)|n[aã]o compensa|t[aá] puxado|fora do (meu )?or[cç]amento|depois (eu )?(te )?(falo|chamo|vejo|retorno|aviso)|vou esperar|sem condi[cç][aã]o|n[aã]o tenho (o )?dinheiro";
function tipoObj(x) { x = String(x || "").toLowerCase(); return /caro|salgad|barato|em conta|achei|cidade|outr[ao] (loja|lugar)|compensa|puxado|or[cç]amento|dinheiro|condi[cç]/.test(x) ? "preco" : /falar com|ver com|conversar com/.test(x) ? "alguem" : "pensar"; }
function textoObj(c) {
  const nome = String(c.nome || "").replace(/^[^A-Za-zÀ-ú]+/, "").split(/\s+/).filter(w => /^[A-Za-zÀ-ú]/.test(w))[0] || "", n = nome ? ", " + nome : "", mod = c.modelo ? "o " + c.modelo : "o iPhone";
  if (c.tipoObj === "preco") return `Entendo${n}! Quero que você faça o melhor negócio, mesmo que não seja comigo 😊 Me conta o que você encontrou (modelo, estado, garantia) que eu comparo com você ponto a ponto. O que pesa mais pra você nessa compra?`;
  if (c.tipoObj === "alguem") return `Claro${n}, faz todo sentido decidir junto! Se quiser, te mando um resumo de ${mod} com tudo certinho pra você mostrar. Tem alguma dúvida que já posso responder pra vocês?`;
  return `Claro${n}, decisão importante tem que ser bem pensada mesmo! Fico à disposição, e se quiser posso pensar junto com você 😊 Me conta: o que ainda está te deixando em dúvida sobre ${mod}?`;
}
async function objecoes(k) {
  await esquema(k);
  const R = (await k.query(`with o as (select distinct on (chat) chat, texto, criado_em from public.wa_mensagens where not de_mim and chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - interval '10 days' and criado_em < now() - interval '30 minutes' and lower(coalesce(texto,'')) ~ $1 order by chat, criado_em desc)
    select o.chat, o.texto, o.criado_em, v.vendedor,
      (select contato from public.wa_mensagens n where n.chat = o.chat and not n.de_mim and coalesce(n.contato,'') <> '' order by criado_em desc limit 1) contato,
      (select telefone from public.wa_mensagens n where n.chat = o.chat and coalesce(n.telefone,'') <> '' order by criado_em desc limit 1) telefone,
      (select left(texto, 140) from public.wa_mensagens m where m.chat = o.chat and m.de_mim and m.criado_em > o.criado_em order by criado_em desc limit 1) resp,
      (select count(*) from public.wa_mensagens m where m.chat = o.chat and m.de_mim and m.criado_em > o.criado_em and m.texto like '%?%')::int perguntas,
      (select count(*) from public.wa_mensagens m where m.chat = o.chat and not m.de_mim and m.criado_em > o.criado_em and lower(coalesce(m.texto,'')) ~ '(fechad|vou querer|pode separar|separa pra mim|comprovante|paguei|fiz o pix|t[oô] indo|estou indo|chego a[ií])')::int fechou,
      (select count(*) from public.conv_followup f where f.chat = o.chat and f.passo = $2 and f.em > o.criado_em)::int feito
    from o left join public.conv_vendedor v using (chat) left join public.conv_etapa e using (chat)
    where coalesce(e.etapa,'') not in ('comprou','perdido','pos_venda')`, [OBJ_SQL, PASSO_OBJ])).rows;
  const tels = R.map(r => String(r.telefone || "").slice(-8)).filter(Boolean);
  const A = tels.length ? (await k.query("select distinct on (right(tel,8)) right(tel,8) f, dados->>'fase' fase, coalesce(nullif(dados->>'iphone_procurado',''), nullif(dados->>'produto','')) modelo, dados->>'temperatura' temp, dados->>'resumo' resumo from public.conv_analise where right(tel,8) = any($1) order by right(tel,8), ultima_msg desc", [tels])).rows : [];
  const out = [];
  for (const r of R) {
    if (r.perguntas > 0 || r.fechou > 0 || r.feito > 0) continue;
    const a = A.find(x => x.f === String(r.telefone || "").slice(-8)) || {};
    if (FORA.test(a.fase || "")) continue;
    const c = { id: "w:" + r.chat, nome: r.contato || (r.telefone ? "+" + r.telefone : "Cliente"), tel: r.telefone || "", vendedor: r.vendedor || "", fase: a.fase || "", temp: a.temp || "", modelo: a.modelo || "", resumo: String(a.resumo || "").slice(0, 240),
      parado: Math.round((Date.now() - +new Date(r.criado_em)) / 36e5), passo: PASSO_OBJ, passoNome: "🛑 Objeção sem resposta", objecao: true, falaCliente: String(r.texto || "").slice(0, 200), respLoja: r.resp || "", tipoObj: tipoObj(r.texto) };
    c.texto = textoObj(c); out.push(c);
  }
  return out.sort((a, b) => a.parado - b.parado);
}

async function marca(k, chat, passo, acao, por) { await esquema(k); await k.query("insert into public.conv_followup (chat, passo, acao, por) values ($1,$2,$3,$4)", [chat, passo, acao, por || null]); }

// ---------- AUTOMÁTICO ----------
const CFG_PADRAO = { ligado: false, porVez: 3, maxDia: 60 }; // começa desligado; até 3 a cada 2 min e no máximo 60 por dia (protege o número)
async function cfgAuto(db) { try { return Object.assign({}, CFG_PADRAO, JSON.parse((db && await db.hget("fu:auto", "v")) || "{}")); } catch { return { ...CFG_PADRAO }; } }
async function cfgSalva(db, c) { const v = { ligado: !!c.ligado, porVez: Math.max(1, Math.min(10, Math.round(+c.porVez || 3))), maxDia: Math.max(5, Math.min(300, Math.round(+c.maxDia || 60))) };
  // 16/12: lista de vendedores cujos clientes recebem o automático (sem lista = todos, como antes)
  if (Array.isArray(c.vendedores)) v.vendedores = [...new Set(c.vendedores.map(x => String(x).trim()).filter(Boolean))].slice(0, 30); else { const ant = await cfgAuto(db); if (Array.isArray(ant.vendedores)) v.vendedores = ant.vendedores; }
  await db.hset("fu:auto", "v", JSON.stringify(v)); return v; }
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
      if (Array.isArray(cfg.vendedores) && !String(c.vendedor || "").split(/,\s*/).some(v => cfg.vendedores.some(w => w.toUpperCase() === v.trim().toUpperCase()))) { out.foraVend = (out.foraVend || 0) + 1; continue; } // vendedor fora do automático: só à mão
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

// 15/12/2026 (Paulo: "analise mais seriamente os leads e veja o que mandar"): a DIANA lê a conversa inteira e diz
// se vale chamar, por quê, o que mandar (texto/áudio/vídeo) e escreve a mensagem do passo. Só sugere: o vendedor aperta Enviar.
async function analisa(k, chat, passo, db) {
  const M = (await k.query("select id, de_mim, tipo, texto, criado_em, midia_url, midia_tipo from public.wa_mensagens where chat = $1 order by criado_em desc limit 45", [chat])).rows.reverse();
  if (!M.length) throw new Error("Conversa sem mensagens");
  const ult = +new Date(M[M.length - 1].criado_em), chave = chat + ":" + passo;
  try { const c = JSON.parse((db && await db.hget("fu:ia", chave)) || "null"); if (c && c.ult === ult && Date.now() - c.em < 12 * 36e5) return Object.assign(c.r, { cache: true }); } catch (_) {}
  const tel = (await k.query("select telefone from public.wa_mensagens where chat = $1 and coalesce(telefone,'') <> '' limit 1", [chat])).rows[0];
  const an = tel ? (await k.query("select dados from public.conv_analise where right(tel,8) = right($1,8) order by ultima_msg desc limit 1", [tel.telefone])).rows[0] : null, d = (an && an.dados) || {};
  const hora = x => new Date(x).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const fotos = [], ehFoto = m => m.tipo === "imagem" || /^image\//.test(m.midia_tipo || "");
  for (const m of M.filter(ehFoto).slice(-5)) {
    try { // a foto vem do WhatsApp (WAHA) pelo id da mensagem; o link antigo do Blob está suspenso desde 28/11
      const u = String(m.midia_url || ""), r = /^https?:/.test(u) && !/blob\.vercel-storage/.test(u) ? await fetch(u, { signal: AbortSignal.timeout(12000) }) : await require("./_mensagens").arquivo(/^waha:/.test(u) ? u.slice(5) : m.id);
      if (r && r.ok) { const buf = Buffer.from(await r.arrayBuffer()); if (buf.length && buf.length < 4 * 1024 * 1024) { m._foto = fotos.length + 1; fotos.push({ mt: String(r.headers.get("content-type") || m.midia_tipo || "image/jpeg").split(";")[0], b64: buf.toString("base64") }); } } } catch (_) {}
  }
  const conversa = M.map(m => `[${hora(m.criado_em)}] ${m.de_mim ? "LOJA" : "CLIENTE"}${m._foto ? " (FOTO #" + m._foto + ")" : m.tipo && m.tipo !== "texto" ? " (" + m.tipo + ")" : ""}: ${String(m.texto || "").replace(/\s+/g, " ").slice(0, 400)}`).join("\n");
  const parado = Math.round((Date.now() - +new Date((M.filter(m => !m.de_mim).pop() || M[0]).criado_em)) / 36e5);
  const prompt = `Você é a DIANA, gerente comercial da Miami Place (loja de iPhone lacrado e seminovo no Shopping Serramar, Caraguatatuba). A loja também faz MANUTENÇÃO/assistência técnica (troca de tela, bateria, conserto): nunca diga que não faz; peça modelo, defeito e foto, e o técnico passa o valor (não invente preço). Analise A FUNDO esta conversa de WhatsApp de um cliente que parou de responder há ${parado} horas e decida o follow-up. ${passo === PASSO_OBJ ? "ATENÇÃO: este cliente trouxe uma OBJEÇÃO (vou pensar / tá caro / achei mais barato / vou falar com alguém) e ficou SEM resposta — não é follow-up de sumiço, é resposta à objeção." : `Este é o passo "${(PASSOS[passo] || PASSOS[0])[1]}" da sequência.`}
FOLLOW-UP COM MOTIVO NOVO (curso de vendas, 16/12/2026): todo follow-up traz um motivo NOVO para o cliente responder e segue 3 partes: (1) retomada leve com o contexto real (nome + o que ele queria), (2) o gancho novo deste passo, (3) uma pergunta fácil que pede resposta. PROIBIDO: "conseguiu ver?", "tem interesse?", "está aí?", "qualquer coisa me chama". Se o cliente conversa por áudio, prefira áudio de 20–30 s. TIPO DESTE PASSO: ${passo === PASSO_OBJ ? TIPO_FU.objecao : (TIPO_FU[(PASSOS[passo] || PASSOS[0])[2]] || "")}.
REGRAS DA LOJA: nunca mandar tabela ou lista de preços; atendimento personalizado com UMA pergunta no fim; fechar pelo WhatsApp com sinal no Pix ("vem pra loja" só em último caso); não inventar preço, estoque, promoção, prazo ou urgência que não estejam na conversa; mensagem curta (até 3 linhas), tom humano e próximo, sem parecer robô; usar o nome do cliente; não repetir a mesma mensagem que a loja já mandou; se o cliente disse que comprou em outro lugar, desistiu ou pediu para parar, NÃO vale mandar.
Áudio de 20–40 s funciona melhor para retomar cliente parado; foto/vídeo do aparelho quando o cliente quer ver o produto; texto quando é para confirmar valor/condição.
O que a análise anterior já sabe: ${JSON.stringify({ fase: d.fase, temperatura: d.temperatura, chance: d.chance_fechar, objecao: d.objecao_principal, dor: d.dor_cliente, procurado: d.iphone_procurado || d.produto, troca: d.troca_aparelho || d.troca, valor: d.valor_citado || d.valor_negociado, proxima_acao: d.proxima_acao }).slice(0, 900)}
CONVERSA (mais antiga → mais nova):
${conversa}
${fotos.length ? "\nAs FOTOS marcadas como (FOTO #n) vêm a seguir. OLHE cada uma de verdade (print de preço de concorrente, foto do aparelho do cliente para troca, tela quebrada, bateria, comprovante, modelo que ele quer…) e use o conteúdo na análise e na mensagem. Descreva cada uma em 'fotos'." : ""}
Responda SÓ em JSON.`;
  const A = require("./_analise")._int, esquemaR = { type: "object", properties: {
    vale_mandar: { type: "boolean" }, motivo: { type: "string", description: "por que vale ou não vale chamar agora, 1 frase" },
    situacao: { type: "string", description: "o que aconteceu na conversa e onde travou, 2 frases" }, chance: { type: "integer", description: "0 a 100" },
    objecao: { type: "string", description: "a objeção ou trava real do cliente, ou vazio" }, formato: { type: "string", enum: ["texto", "audio", "foto", "video"] },
    mensagem: { type: "string", description: "a mensagem pronta para enviar neste follow-up (se formato for audio, o texto que o vendedor fala)" },
    dica: { type: "string", description: "1 dica curta para o vendedor sobre este cliente" }, evitar: { type: "string", description: "o que NÃO fazer com este cliente, 1 frase" },
    fotos: { type: "array", description: "o que tem em cada FOTO #n e o que isso muda na venda", items: { type: "object", properties: { n: { type: "integer" }, conteudo: { type: "string" } }, required: ["n", "conteudo"] } } },
    required: ["vale_mandar", "motivo", "situacao", "chance", "formato", "mensagem", "dica"] };
  const j = await A.gemini(A.GEM_ANALISE, { contents: [{ role: "user", parts: [{ text: prompt }, ...fotos.flatMap((x, i) => [{ text: "FOTO #" + (i + 1) + ":" }, { inline_data: { mime_type: x.mt, data: x.b64 } }])] }], generationConfig: { temperature: 0.4, responseMimeType: "application/json", responseSchema: A.semAdd(esquemaR) } });
  let r; try { r = JSON.parse(A.gemTexto(j).replace(/^```json|```$/g, "").trim()); } catch (_) { throw new Error("A IA respondeu fora do formato, tente de novo"); }
  r.chance = Math.max(0, Math.min(100, Math.round(+r.chance || 0)));
  if (db) await db.hset("fu:ia", chave, JSON.stringify({ em: Date.now(), ult, r })).catch(() => {});
  return r;
}

module.exports = { objecoes, PASSO_OBJ, analisa, lista, marca, PASSOS, cfgAuto, cfgSalva, tickAuto, hoje };

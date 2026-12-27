// Leituras do chat do CRM direto no DataCrazy (sem n8n): lista de conversas e mensagens de uma conversa.
// GET ?op=convs&status=waiting|opened|all&take=50&q=busca → {count, data:[conversa]}
// GET ?op=pulso                                     → {em, l:[{id, u:última mensagem, w:esperando, c:último é do cliente}]}
// GET ?op=msgs&id=<conversa>                       → [mensagem] (da mais nova para a mais antiga)
// GET ?op=ficha&id=<lead>|tel=<fone>[&criar=1&nome=] → {lead, biz, conv} (criar=1 cadastra o contato se não existir)
const { send, requireAuth, store, readBody, safeEq } = require("./_lib");
const dc = require("./_dc");
const crypto = require("crypto");

// conversas do WhatsApp próprio (WAHA → Supabase), no mesmo formato das do DataCrazy; o vendedor vem de public.conv_vendedor
const PREV = { audio: "🎤 Áudio", imagem: "📷 Foto", video: "🎥 Vídeo", arquivo: "📎 Arquivo", figurinha: "💬 Figurinha" };
// nome editado / achado pela IA e campos livres do cliente (chave = 8 últimos dígitos do telefone)
const EXTRA_SQL = "create table if not exists public.crm_contato_extra (tel8 text primary key, nome text, nome_manual boolean not null default false, campos jsonb not null default '[]'::jsonb, por text, atualizado_em timestamptz not null default now()); alter table public.crm_contato_extra enable row level security;";
// PÓS-COMPRA (Paulo, 08/12/2026): sai das VENDAS REAIS, não mais do que a IA achou na conversa. Entra todo cliente com
// venda concluída de APARELHO (iPhone, iPad, Apple Watch, AirPods, MacBook) ou de CABO/ADAPTADOR/CARREGADOR ORIGINAL Apple.
// Capa, película, assistência e cabo/fonte de outra marca (Hmaston, Kaidi) não contam. Sem prazo: cliente que comprou fica.
// Quem nunca conversou no WhatsApp aparece também (conversa nova pelo número do cadastro). Ordem: compra mais recente primeiro.
const POS_ITEM = `upper(coalesce(i.tipo,'')) not in ('CAPA','PELICULA','PELICULA 3D','PELICULA CAMERA','ASSISTENCIA') and coalesce(i.produto,'') !~* '(hmaston|hmaaston|kaidi)'
  and (upper(coalesce(i.tipo,'')) in ('IPHONE','CELULAR','IPAD','APPLE WATCH','AIRPODS','MACBOOK','APARELHO')
    or (coalesce(i.produto,'') ~* '(iphone|ipad|apple watch|airpods|macbook)' and coalesce(i.produto,'') !~* '(capa|case|pel[ií]cula|cabo|adaptador|carregador|fonte|pulseira)')
    or (coalesce(i.produto,'') ~* '(cabo|adaptador|carregador|fonte)' and coalesce(i.produto,'') ~* '(apple|original)'))`;
// 16/12/2026 (curso de vendas, aula 07 — pós-venda ativo): quem comprou aparelho há 11–13 meses vem primeiro, marcado 🎂 1 ano de compra
const umAno = r => { const m = (Date.now() - new Date(r.data)) / (30.44 * 864e5); return m >= 11 && m <= 13 && /(iphone|ipad|apple watch|macbook)/i.test(r.prods || ""); };
// 20/12 (Paulo): filtro por DATA DE COMPRA (de/ate = AAAA-MM-DD, dia de São Paulo)
async function wPosCompra(k, { busca = "", dig = "", take = 50, skip = 0, eu = "", de = "", ate = "" } = {}) {
  const okD = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? String(d) : ""; de = okD(de); ate = okD(ate);
  const R = (await k.query(`with q as (select v.id_mf, v.data, v.cliente_id_mf, v.vendedor, v.cliente_nome, string_agg(distinct i.produto, ' + ') prods
              from public.vendas v join public.venda_itens i on i.venda_id_mf = v.id_mf and i.loja_id = v.loja_id
              where v.status = 'concluido' and ${POS_ITEM} group by 1,2,3,4,5),
            c as (select distinct on (right(regexp_replace(cl.telefone,'\\D','','g'), 8)) right(regexp_replace(cl.telefone,'\\D','','g'), 8) tel8, regexp_replace(cl.telefone,'\\D','','g') dig,
                coalesce(nullif(trim(cl.nome),''), q.cliente_nome) nome, q.data, q.prods, q.vendedor svend, (select count(*) from q q2 where q2.cliente_id_mf = q.cliente_id_mf)::int ncompras
              from q join public.clientes cl on cl.id_mf = q.cliente_id_mf where length(regexp_replace(coalesce(cl.telefone,''),'\\D','','g')) >= 10
              order by right(regexp_replace(cl.telefone,'\\D','','g'), 8), q.data desc),
            u as (select distinct on (chat) chat, texto, tipo, de_mim, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' order by chat, criado_em desc),
            t as (select distinct on (chat) chat, telefone from public.wa_mensagens where coalesce(telefone,'') <> '' order by chat, criado_em desc),
            ch as (select distinct on (right(t.telefone, 8)) right(t.telefone, 8) tel8, t.chat, u.texto, u.tipo, u.de_mim, u.criado_em from t join u using (chat) order by right(t.telefone, 8), u.criado_em desc)
            select c.*, ch.chat, ch.texto, ch.tipo, ch.de_mim, ch.criado_em, cv.vendedor from c left join ch using (tel8) left join public.conv_vendedor cv on cv.chat = ch.chat
            where ($1 = '' or c.nome ilike '%' || $1 || '%' or c.prods ilike '%' || $1 || '%' or ($2 <> '' and c.dig like '%' || $2 || '%'))
            and ($5 = '' or lower(split_part(trim(coalesce(c.svend,'')), ' ', 1)) = $5 or coalesce(trim(cv.vendedor),'') = '' or lower(trim(cv.vendedor)) = 'miami place'
                 or exists (select 1 from unnest(string_to_array(lower(cv.vendedor), ',')) x where split_part(trim(x), ' ', 1) = $5))
            and ($6 = '' or (c.data at time zone 'America/Sao_Paulo')::date >= $6::date) and ($7 = '' or (c.data at time zone 'America/Sao_Paulo')::date <= $7::date)
            order by ($6 = '' and $7 = '' and c.data between now() - interval '13 months' and now() - interval '11 months' and c.prods ~* '(iphone|ipad|apple watch|macbook)') desc, c.data desc limit $3 offset $4`, [busca, dig.length >= 4 ? dig : "", take, skip, String(eu || "").trim().toLowerCase().split(" ")[0], de, ate])).rows;
  const dt = d => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" });
  return R.map(r => { const tel = r.dig.length >= 12 && r.dig.startsWith("55") ? r.dig : "55" + r.dig, chat = r.chat || tel + "@c.us", quem = r.vendedor || r.svend || "";
    return { id: "w:" + chat, name: r.nome || "+" + tel, contactName: r.nome || "+" + tel, contactId: tel, tel, isGroup: false, grupo: false, diana: true,
      waiting: !!r.chat && !r.de_mim, lastFromClient: r.chat ? !r.de_mim : null, attendants: quem ? String(quem).split(/,\s*/).filter(Boolean).map(name => ({ name })) : [], foto: "",
      lastMessageDate: new Date(r.data).toISOString(), lastMessageBody: (umAno(r) ? "🎂 1 ANO DE COMPRA — ofereça a condição de aniversário pra renovar · " : "") + (r.chat ? "🛍️ " : "🆕 sem conversa · 🛍️ ") + dt(r.data) + " · " + String(r.prods || "").slice(0, 120) + (r.ncompras > 1 ? " · " + r.ncompras + " compras" : ""),
      compra: { data: r.data, itens: r.prods, vendedor: r.svend, compras: r.ncompras, semConversa: !r.chat, umAno: umAno(r) }, leadId: null }; });
}
// NÃO INICIADO (Paulo, 08/12/2026): status=novo → só conversas que o CLIENTE começou e que ninguém da loja respondeu (nenhuma mensagem nossa).
// 09/12/2026 (Paulo): "Marcar como lida" (vale para a equipe toda) e "Finalizar" (sai da fila; volta com mensagem nova).
// As tabelas nascem sozinhas na 1ª vez (só se não existirem), antes de a lista de conversas precisar delas.
async function garanteTabsConv(k) {
  if (global._convTabsOk) return;
  try {
    await k.query("do $$ begin if to_regclass('public.conv_lida') is null then create table if not exists public.conv_lida (chat text primary key, por text, em timestamptz not null default now()); alter table public.conv_lida enable row level security; end if; if to_regclass('public.conv_finalizada') is null then create table if not exists public.conv_finalizada (chat text primary key, por text, em timestamptz not null default now()); alter table public.conv_finalizada enable row level security; end if; exception when others then null; end $$;");
    global._convTabsOk = true;
  } catch (_) {}
}
async function wConvs(k, { espera = false, busca = "", dig = "", take = 50, skip = 0, eu = "", pos = false, novo = false, de = "", ate = "", tag = "" } = {}) {
  if (pos) return wPosCompra(k, { busca, dig, take, skip, eu, de, ate });
  await garanteTabsConv(k);
  const R = (await k.query(`with u as (select distinct on (chat) chat, texto, tipo, de_mim, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net|g\\.us)$' order by chat, criado_em desc),
            n as (select distinct on (chat) chat, contato from public.wa_mensagens where not de_mim and coalesce(contato,'') <> '' order by chat, criado_em desc),
            t as (select distinct on (chat) chat, telefone from public.wa_mensagens where coalesce(telefone,'') <> '' order by chat, criado_em desc),
            pos as (select distinct right(a.tel, 8) r from public.conv_analise a where $8::boolean and a.dados->>'fase' in ('comprou','pos_venda') and coalesce(a.tel,'') <> '')
            select u.*, n.contato, t.telefone, v.vendedor, ce.cnome, ia.pronta_em, tg.tags, li.em lida_em, fz.em fz_em from u left join n using (chat) left join t using (chat) left join public.conv_vendedor v using (chat) left join public.conv_lida li on li.chat = u.chat left join public.conv_finalizada fz on fz.chat = u.chat left join lateral (select x.nome cnome from public.crm_contato_extra x where x.tel8 = right(coalesce(t.telefone,''), 8) and coalesce(x.nome,'') <> '' limit 1) ce on true left join lateral (select a.ultima_msg pronta_em from public.conv_analise a where a.conv_id = 'w:' || u.chat and a.erro is null and coalesce(a.dados->>'mensagem_sugerida','') <> '' limit 1) ia on not u.de_mim left join (select right(d.tel,8) t8, jsonb_agg(distinct z.tag) tags from public.diana_contato d, jsonb_array_elements_text(case when jsonb_typeof(d.tags)='array' then d.tags else '[]'::jsonb end) z(tag) where length(d.tel) >= 8 group by 1) tg on tg.t8 = right(coalesce(t.telefone,''), 8)
            where ($1::boolean is false or (not u.de_mim and u.chat not like '%@g.us')) and ($2 = '' or n.contato ilike '%' || $2 || '%' or ce.cnome ilike '%' || $2 || '%' or ($3 <> '' and t.telefone like '%' || $3 || '%'))
            and ($2 <> '' or $3 <> '' or fz.em is null or fz.em < u.criado_em)
            and ($6 = '' or coalesce(trim(v.vendedor),'') = '' or lower(trim(v.vendedor)) = 'miami place' or exists (select 1 from unnest(string_to_array(lower(v.vendedor), ',')) x where split_part(trim(x), ' ', 1) in ($6, $7)))
            and ($8::boolean is false or right(coalesce(t.telefone,''), 8) in (select r from pos))
            and ($9::boolean is false or (u.chat not like '%@g.us' and not exists (select 1 from public.wa_mensagens m where m.chat = u.chat and m.de_mim)))
            and ($10 = '' or exists (select 1 from jsonb_array_elements_text(tg.tags) y(tag) where lower(y.tag) = lower($10)))
            order by u.criado_em desc limit $4 offset $5`, [espera, busca, dig.length >= 4 ? dig : "", take, skip, String(eu || "").trim().toLowerCase().split(" ")[0], "", !!pos, !!novo, String(tag || "").slice(0, 40)])).rows; // $7 vazio: os do Paulo não aparecem mais para o vendedor (07/12)
  const G = R.some(r => /@g\.us$/.test(r.chat)) ? await nomesGrupos() : {}, NL = {};
  const ind = R.filter(r => !/@g\.us$/.test(r.chat) && !r.de_mim).map(r => r.chat);
  if (ind.length) for (const x of (await k.query("select m.chat, count(*)::int n from public.wa_mensagens m where m.chat = any($1) and not m.de_mim and m.criado_em > coalesce((select max(l.criado_em) from public.wa_mensagens l where l.chat = m.chat and l.de_mim), '-infinity') group by m.chat", [ind]).catch(() => ({ rows: [] }))).rows) NL[x.chat] = x.n;
  return R.map(r => { const eg = /@g\.us$/.test(r.chat), nome = eg ? "👥 " + (G[r.chat] || "Grupo") : r.cnome || r.contato || (r.telefone ? "+" + r.telefone : "Cliente"); return { id: "w:" + r.chat, name: nome, contactName: nome, contactId: eg ? "" : r.telefone || "", tel: eg ? "" : r.telefone || "", isGroup: eg, grupo: eg, diana: true,
            tags: eg ? [] : r.tags || [], prontaEm: r.pronta_em && !eg ? new Date(r.pronta_em).toISOString() : null, waiting: !r.de_mim && !eg, lastFromClient: !r.de_mim && !eg, attendants: r.vendedor ? String(r.vendedor).split(/,\s*/).filter(Boolean).map(name => ({ name })) : [], foto: "", lastMessageDate: new Date(r.criado_em).toISOString(), lastMessageBody: r.tipo === "audio" ? "🎤 Mensagem de voz" + (r.segundos ? " (" + Math.floor(r.segundos / 60) + ":" + String(r.segundos % 60).padStart(2, "0") + ")" : "") : r.tipo && r.tipo !== "texto" ? (PREV[r.tipo] || "📎 Anexo") + (r.texto ? " " + r.texto : "") : (r.texto || ""), naoLidas: NL[r.chat] || 0, leadId: null, lidaEm: r.lida_em ? new Date(r.lida_em).toISOString() : null, finalizada: !!(r.fz_em && +new Date(r.fz_em) >= +new Date(r.criado_em)) }; });
}
// nomes dos grupos do WhatsApp (ex.: "VIP Miami Place 💎"), guardados 10 min
async function nomesGrupos() {
  const db = store(); try { const c = JSON.parse((db && await db.hget("waha:grupos", "v")) || "null"); if (c && Date.now() - c.em < 6e5) return c.m || {}; } catch (_) {}
  const m = {};
  try {
    const w = require("./_dianamotor").cfgWa(JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {});
    const g = await fetch(w.url + "/api/" + encodeURIComponent(w.sessao) + "/groups?limit=200", { headers: { "X-Api-Key": w.key }, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : []);
    for (const x of Array.isArray(g) ? g : Object.values(g || {})) { const id = String((x.id && (x.id._serialized || x.id)) || x.JID || ""), n = x.subject || x.name || (x.groupMetadata || {}).subject || ""; if (id && n) m[id] = String(n).slice(0, 80); }
    if (db) await db.hset("waha:grupos", "v", JSON.stringify({ em: Date.now(), m }));
  } catch (_) {}
  return m;
}
module.exports = async (req, res) => {
  const q = new URL(req.url, "http://x").searchParams;
  // webhook de automação da DIANA (página/formulário manda POST com nome e telefone; sem login, com chave própria da automação)
  if (q.get("op") === "gancho") {
    if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "Content-Type"); return send(res, 204, {}); }
    res.setHeader("Access-Control-Allow-Origin", "*");
    let corpo = {}; if (req.method === "POST") corpo = await readBody(req).catch(() => ({})); for (const [k, v] of q) if (!["op", "a", "k", "teste"].includes(k) && corpo[k] == null) corpo[k] = v;
    try { return send(res, 200, await require("./_dianaexec").gancho(String(q.get("a") || ""), String(q.get("k") || ""), corpo, q.get("teste") === "1")); }
    catch (e) { return send(res, e.status || 400, { error: { code: "gancho", message: String(e.message || e).slice(0, 200) } }); }
  }
  // entrada no padrão SellFlux (Fase 1): qualquer sistema manda venda/lead e a DIANA põe/tira etiquetas e dispara automações
  if (q.get("op") === "sellflux") {
    if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "Content-Type"); return send(res, 204, {}); }
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "Use POST com JSON." } });
    const corpo = await readBody(req).catch(() => ({}));
    try { return send(res, 200, await require("./_dianaexec").sellflux(String(q.get("k") || ""), corpo, q.get("teste") === "1")); }
    catch (e) { return send(res, e.status || 400, { error: { code: "sellflux", message: String(e.message || e).slice(0, 200) } }); }
  }
  // webhook do WAHA (sem login): a chave na URL é gerada pelo app (op=waha_cfg) e guardada no Redis
  if (q.get("op") === "waha") {
    // ECONOMIA DO REDIS (08/12/2026): cada evento do WhatsApp lia a chave no Redis; agora ela fica 5 min na memória
    const db = store(), cm = global._wahaChave, mem = cm && Date.now() - cm.em < 300000, chave = mem ? cm.v : (db ? await db.hget("waha:status", "chave").catch(() => null) : null);
    if (chave && !mem) global._wahaChave = { em: Date.now(), v: chave };
    // 08/12/2026: com o Redis travado a chave não era lida e TODA mensagem do WhatsApp era recusada (conversas sumiram). Cópia na Vercel: WAHA_CHAVE
    const chave2 = process.env.WAHA_CHAVE || "";
    if (chave2 && safeEq(String(q.get("k") || ""), chave2)) { if (!chave) global._wahaChave = { em: Date.now(), v: chave2 }; } else
    if (!chave || !safeEq(String(q.get("k") || ""), chave)) return send(res, 401, { error: { code: "chave", message: "chave inválida" } });
    // 1) guarda a mensagem no nosso banco (todas, recebidas e enviadas)  2) rastreio de anúncio
    const corpo = await readBody(req).catch(() => ({}));
    // responde "recebido" NA HORA e trabalha depois: o WAHA manda um aviso de cada vez e espera a resposta;
    // se o sistema demora (foto/áudio/vídeo sendo copiados), a fila do WhatsApp atrasa horas (aconteceu em 18–19/11)
    const trabalho = (async () => {
      try { const sv = await require("./_mensagens").salvar(corpo); if (sv && sv.salva && sv.tipo === "audio" && corpo.payload && corpo.payload.id) { try { await require("./_analise").transcreveChegada(corpo.payload.id); } catch (_) {} } } catch (e) { await db.hset("waha:status", "erroMsg", JSON.stringify({ em: Date.now(), erro: String(e.message).slice(0, 200) })).catch(() => {}); }
      // automações da DIANA: resposta de botão e gatilho "mensagem recebida"
      try { await require("./_dianaexec").recebida(corpo); } catch (_) {}
      try { await require("./_auto").wahaEvento(db, corpo); } catch (_) {}
      // conectou: puxa o histórico das últimas 48 h (padrão, 27/11)
      try { if (corpo && corpo.event === "session.status" && corpo.payload && corpo.payload.status === "WORKING") { if (!(await db.hget("waha:hist", "pendente"))) await require("./_wahahist").marca(db, 720, 180); } } catch (_) {} // 16/12: reconectou → puxa 30 dias, repassando por 3 h (histórico chega aos poucos)
    })();
    try { require("@vercel/functions").waitUntil(trabalho); } catch (_) { await trabalho; }
    return send(res, 200, { ok: true, recebido: true });
  }
  if (!(await requireAuth(req, res))) return;
  if (await require("./_lib").bloqueiaVendApp(req, res)) return; // CRM/conversas: só gerência
  const euCrm = await require("./_lib").vendedorCrm(req); // vendedor SÓ CRM: só vê os leads dele e os sem dono (gerente = vazio, vê tudo)
  const paraMim = o => euCrm && o && Array.isArray(o.l) ? { ...o, l: o.l.filter(x => !x.d || require("./_lib").vendedorVe(x.d.attendants, euCrm)) } : o;
  // áudio/foto/vídeo de uma mensagem do WhatsApp próprio, buscado no WAHA (01/12/2026, Blob suspenso).
  // A Vercel só devolve ~4,5 MB por resposta: vídeo grande vai em pedaços de 4 MB (o navegador pede por partes, "Range").
  if (q.get("op") === "wamidia") {
    const id = String(q.get("id") || ""); if (!/^(true|false)_[\w.@-]+$/.test(id)) return send(res, 400, { error: { code: "id", message: "Mensagem inválida" } });
    const LIM = 4 * 1024 * 1024, m = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range || ""));
    let rg = m ? `bytes=${m[1]}-${Math.min(m[2] ? +m[2] : Infinity, +m[1] + LIM - 1)}` : "";
    try {
      const M = require("./_mensagens"); let x = await M.arquivo(id, rg);
      if (!x) { res.statusCode = 404; return res.end("arquivo não encontrado no WhatsApp"); }
      if (!rg && +(x.headers.get("content-length") || 0) > LIM) { try { x.body && x.body.cancel(); } catch (_) {} rg = `bytes=0-${LIM - 1}`; x = await M.arquivo(id, rg); if (!x) { res.statusCode = 404; return res.end(""); } }
      const buf = Buffer.from(await x.arrayBuffer());
      res.statusCode = x.status === 206 ? 206 : 200;
      res.setHeader("Content-Type", x.headers.get("content-type") || "application/octet-stream");
      res.setHeader("Content-Length", buf.length); res.setHeader("Accept-Ranges", "bytes");
      if (x.headers.get("content-range")) res.setHeader("Content-Range", x.headers.get("content-range"));
      res.setHeader("Cache-Control", "private, max-age=604800");
      return res.end(buf);
    } catch (e) { res.statusCode = 502; return res.end("falhou: " + String(e.message || e).slice(0, 100)); }
  }
  try {
    // ----- Meta (anúncios): colar o token e o sistema faz o resto (api/_meta.js) -----
    if (/^meta_(cfg|conecta|tira)$/.test(q.get("op") || "")) {
      if (await require("./_lib").soDono(req, res)) return;
      const M = require("./_meta"), db = store(), op = q.get("op"), b = req.method === "POST" ? await readBody(req).catch(() => ({})) : {};
      try {
        if (op === "meta_cfg") return send(res, 200, await M.estado(db));
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        return send(res, 200, op === "meta_conecta" ? await M.conecta(db, b.token) : await M.tira(db));
      } catch (e) { return send(res, 400, { error: { code: "meta", message: String(e.message || e).slice(0, 240) } }); }
    }
    // ----- conectores SellFlux e Metrito (api/_conectores.js) -----
    if (/^conect_/.test(q.get("op") || "")) {
      if (await require("./_lib").soDono(req, res)) return;
      const X = require("./_conectores"), db = store(), op = q.get("op"), b = req.method === "POST" ? await readBody(req).catch(() => ({})) : {};
      try {
        if (op === "conect_cfg") return send(res, 200, await X.cfg(db));
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        if (op === "conect_salva") return send(res, 200, await X.salva(db, b));
        if (op === "conect_testa") return send(res, 200, await X.testa(db, b));
        return send(res, 404, { error: { code: "op", message: "Operação desconhecida" } });
      } catch (e) { return send(res, e.status || 500, { error: { code: "erro", message: e.message } }); }
    }
    // ----- CRM próprio da DIANA: negócios (api/_negocios.js) -----
    if (/^neg_/.test(q.get("op") || "")) {
      const N = require("./_negocios"), db = store(), op = q.get("op").slice(4), L = require("./_lib"), por = (await L.nomeAssinatura(req).catch(() => "")) || "Gerência";
      const b = req.method === "POST" ? await readBody(req).catch(() => ({})) : Object.fromEntries(q);
      const GET = { quadro: () => N.quadro(db, b), detalhe: () => N.detalhe(b.id), agenda: () => N.agenda(db, b), relatorio: () => N.relatorio(db, b) };
      const POST = { salva: () => N.salva(db, b, por), move: () => N.move(db, b, por), fecha: () => N.fecha(db, b, por), nota: () => N.nota(db, b, por), ativ_feita: () => N.ativFeita(db, b), ativ_apaga: () => N.ativApaga(db, b), ativ_volta: () => N.ativVolta(db, b),
        apaga: () => N.apaga(db, b), volta: () => N.volta(db, b), funis: () => N.funisSalva(db, b), importa: () => N.importaDC(db, b), de_conversa: () => N.deConversa(db, b, por),
        motivos: async () => { const M = (b.lista || []).map(x => String(x).trim().slice(0, 80)).filter(Boolean); if (!M.length) throw Object.assign(new Error("Lista vazia"), { status: 400 }); await db.hset("crm:cfg", "motivos", JSON.stringify(M)); return { ok: true, motivos: M }; } };
      const f = (req.method === "POST" ? POST : GET)[op]; if (!f) return send(res, 404, { error: { code: "op", message: "Operação desconhecida" } });
      try { return send(res, 200, await f()); } catch (e) { return send(res, e.status || 500, { error: { code: e.code || "erro", message: e.message } }); }
    }
    // endereço do webhook para colocar no WAHA (cria a chave na 1ª vez) e se ele está mandando mensagens
    // mensagens guardadas no nosso banco: resumo geral ou a conversa de um telefone (?tel=)
    if (q.get("op") === "wa_msgs") return send(res, 200, await require("./_mensagens").ler({ tel: q.get("tel"), limite: q.get("limite") }));
    if (q.get("op") === "waha_amostra") {
      const db = store(), A = (await db.hgetall("waha:amostra").catch(() => ({}))) || {}, S = (await db.hgetall("waha:semtel").catch(() => ({}))) || {};
      const mascara = t => String(t).replace(/\d(?=\d{4})/g, "•");
      const resumo = Object.values(A).map(v => { let p = {}; try { p = JSON.parse(v); } catch (_) {} const c = []; (function anda(o, cam, f) { if (!o || f > 8) return; if (typeof o === "string") { if (/@/.test(o) && o.length < 80) c.push(cam + " = " + mascara(o)); return; } if (typeof o === "object") for (const [k, x] of Object.entries(o)) anda(x, cam + "." + k, f + 1); })(p, "p", 0); return c.slice(0, 25); });
      return send(res, 200, { amostras: resumo, semTelefone: Object.values(S).length });
    }
    if (q.get("op") === "waha_cfg") {
      const db = store(); let chave = await db.hget("waha:status", "chave");
      if (!chave) { chave = crypto.randomBytes(18).toString("base64url"); await db.hset("waha:status", "chave", chave); }
      const ult = await db.hget("waha:status", "ultimo"), host = req.headers["x-forwarded-host"] || req.headers.host || "gerencia-sucesso.vercel.app";
      return send(res, 200, { webhook: `https://${host}/api/dc?op=waha&k=${chave}`, ultimo: ult ? JSON.parse(ult) : null, amostras: +((await db.hget("waha:status", "amostras")) || 0) });
    }
    // grupos do WhatsApp (o DataCrazy não traz): vêm do nosso banco de mensagens (WAHA), no mesmo formato das conversas
    // ----- Conversas 100% DIANA (fase 1): lidas do banco da DIANA e enviadas pelo WhatsApp dela -----
    // 🔁 FOLLOW-UP (api/_followup.js): lista quem sumiu; o vendedor revisa e envia (ou pula) cada mensagem
    // 16/12/2026: aba Avaliação no Google (DIANA › Marketing) — api/_googleav.js
    if (q.get("op") === "gav" || q.get("op") === "gav_envia" || q.get("op") === "gav_atualiza") {
      const G = require("./_googleav"), db = store();
      if (q.get("op") === "gav_atualiza") return send(res, 200, { google: await G.google(db, true) });
      const k = await require("./_mensagens").conecta();
      try {
        if (q.get("op") === "gav") { const g = await G.google(db, false); return send(res, 200, { google: g, lista: (await G.lista(k, db, g)).filter(i => require("./_lib").vendedorVe(i.vendedor, euCrm)) }); }
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})), chat = String(b.chat || ""), tel8 = String(b.tel8 || "").replace(/\D/g, "").slice(-8), t = String(b.texto || "").trim();
        if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat) || tel8.length !== 8 || !t) return send(res, 400, { error: { code: "dados", message: "Conversa ou texto inválido" } });
        const L = require("./_lib"), quem = await L.nomeAssinatura(req).catch(() => null), c = JSON.parse((await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
        const r = await require("./_dianamotor").waTexto(c, chat, L.assina(quem, t));
        if (!r.ok) return send(res, 502, { error: { code: "waha", message: "WhatsApp não enviou: " + r.erro } });
        await G.marca(db, tel8, quem);
        return send(res, 200, { ok: true });
      } finally { await k.end().catch(() => {}); }
    }
    if (q.get("op") === "wfollow" || q.get("op") === "wfollow_envia" || q.get("op") === "wfollow_pula" || q.get("op") === "wfollow_auto" || q.get("op") === "wfollow_ia") {
      const F = require("./_followup"), k = await require("./_mensagens").conecta();
      try {
        if (q.get("op") === "wfollow") { const dbf = store(); const ob = await F.objecoes(k).catch(() => []), L0 = await F.lista(k), idsOb = new Set(ob.map(x => x.id)); return send(res, 200, { itens: [...ob, ...L0.filter(x => !idsOb.has(x.id))].filter(i => require("./_lib").vendedorVe(i.vendedor, euCrm)), passos: F.PASSOS, auto: await F.cfgAuto(dbf), autoHoje: await F.hoje(dbf) }); }
        if (q.get("op") === "wfollow_auto") { if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } }); const b = await readBody(req).catch(() => ({})); return send(res, 200, { auto: await F.cfgSalva(store(), b) }); }
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})), chat = String(b.chat || "").replace(/^w:/, ""), passo = Math.max(0, Math.min(9, +b.passo || 0));
        if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
        const L = require("./_lib"), quem = await L.nomeAssinatura(req).catch(() => null);
        if (q.get("op") === "wfollow_ia") { try { return send(res, 200, { ia: await F.analisa(k, chat, passo, store()) }); } catch (e) { return send(res, 200, { erro: String(e.message || e).slice(0, 200) }); } }
        if (q.get("op") === "wfollow_pula") { await F.marca(k, chat, passo, "pulado", quem); return send(res, 200, { ok: true }); }
        const t = String(b.texto || "").trim(); if (!t) return send(res, 400, { error: { code: "texto", message: "Mensagem vazia" } });
        const db = store(), c = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
        const r = await require("./_dianamotor").waTexto(c, chat, L.assina(quem, t));
        if (!r.ok) return send(res, 502, { error: { code: "waha", message: "WhatsApp não enviou: " + r.erro } });
        await F.marca(k, chat, passo, "enviado", quem);
        if (quem) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'diana') on conflict (chat) do nothing", [chat, String(quem).slice(0, 80)]).catch(() => {});
        return send(res, 200, { ok: true });
      } finally { await k.end().catch(() => {}); }
    }
    // 09/12/2026 (Paulo): APAGAR ABA DE VENDEDOR no Pipeline = passar as conversas desse nome para outro vendedor (ou sem dono).
    // POST {de, para} → troca o nome em TODAS as conversas (inclusive nas que têm 2+ vendedores); cópia do antes em conv_vendedor_hist (lote).
    // POST {desfaz: lote} → volta como estava. Só o gerente.
    if (q.get("op") === "wvend_troca") {
      if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
      if (euCrm) return send(res, 403, { error: { code: "vendedor", message: "Só o gerente apaga aba de vendedor" } });
      const b = await readBody(req).catch(() => ({})), k = await require("./_mensagens").conecta();
      try {
        await k.query("create table if not exists public.conv_vendedor_hist (lote text not null, chat text not null, vendedor text, origem text, em timestamptz not null default now()); alter table public.conv_vendedor_hist enable row level security;");
        if (b.desfaz) {
          const lote = String(b.desfaz).slice(0, 40), R = (await k.query("select chat, vendedor, origem from public.conv_vendedor_hist where lote=$1", [lote])).rows;
          if (!R.length) return send(res, 404, { error: { code: "lote", message: "Nada para desfazer" } });
          await k.query("begin");
          try {
            await k.query("insert into public.conv_vendedor (chat, vendedor, origem) select x.ch, x.vv, coalesce(x.oo, 'crm') from unnest($1::text[], $2::text[], $3::text[]) x(ch, vv, oo) on conflict (chat) do update set vendedor=excluded.vendedor, origem=excluded.origem", [R.map(r => r.chat), R.map(r => r.vendedor), R.map(r => r.origem)]);
            await k.query("delete from public.conv_vendedor_hist where lote=$1", [lote]);
            await k.query("commit");
          } catch (e) { await k.query("rollback").catch(() => {}); throw e; }
          global._pulsoMem = null;
          return send(res, 200, { ok: true, voltou: R.length });
        }
        const de = String(b.de || "").replace(/\s+/g, " ").trim(), para = String(b.para || "").replace(/\s+/g, " ").trim().slice(0, 80);
        if (!de) return send(res, 400, { error: { code: "de", message: "Qual aba?" } });
        if (para && para.toLowerCase() === de.toLowerCase()) return send(res, 400, { error: { code: "para", message: "Escolha outro vendedor" } });
        const R = (await k.query("select chat, vendedor, origem from public.conv_vendedor where exists (select 1 from unnest(string_to_array(vendedor, ',')) x where lower(trim(x)) = lower($1))", [de])).rows;
        if (!R.length) return send(res, 200, { ok: true, mudou: 0 });
        const lote = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), up = [], del = [];
        for (const r of R) {
          const vist = new Set(), L = [];
          for (let n of String(r.vendedor || "").split(",").map(s => s.trim()).filter(Boolean)) { if (n.toLowerCase() === de.toLowerCase()) n = para; if (n && !vist.has(n.toLowerCase())) { vist.add(n.toLowerCase()); L.push(n); } }
          if (L.length) up.push([r.chat, L.join(", ")]); else del.push(r.chat);
        }
        await k.query("begin");
        try {
          await k.query("insert into public.conv_vendedor_hist (lote, chat, vendedor, origem) select $1, x.ch, x.vv, x.oo from unnest($2::text[], $3::text[], $4::text[]) x(ch, vv, oo)", [lote, R.map(r => r.chat), R.map(r => r.vendedor), R.map(r => r.origem || null)]);
          if (up.length) await k.query("update public.conv_vendedor t set vendedor = x.vv from unnest($1::text[], $2::text[]) x(ch, vv) where t.chat = x.ch", [up.map(u => u[0]), up.map(u => u[1])]);
          if (del.length) await k.query("delete from public.conv_vendedor where chat = any($1)", [del]);
          await k.query("commit");
        } catch (e) { await k.query("rollback").catch(() => {}); throw e; }
        global._pulsoMem = null;
        return send(res, 200, { ok: true, mudou: R.length, semDono: del.length, lote });
      } finally { await k.end().catch(() => {}); }
    }
    // QUADRO DO FUNIL no WhatsApp próprio (26/11, saída do DataCrazy): a IA põe cada cliente na etapa lendo a conversa
    // (conv_analise.dados.fase); o vendedor pode mudar (conv_etapa) — a mudança vale até o cliente mandar mensagem nova.
    if (q.get("op") === "wfunil" || q.get("op") === "wfunil_move") {
      // "Aguardando atendimento" (Paulo, 08/12/2026): o CLIENTE escreveu e ninguém da loja respondeu nada ainda (nem automação)
      const ETAPAS = [["novo", "Novo / sem resposta"], ["aguardando", "Aguardando atendimento"], ["atendimento", "Em atendimento"], ["orcamento", "Orçamento passado"], ["negociacao", "Negociação"], ["visita", "Visita / compra combinada"], ["comprou", "Comprou"], ["perdido", "Perdido"]];
      const FASE = { inicio_sem_resposta: "novo", atendimento: "atendimento", orcamento: "orcamento", negociacao: "negociacao", visita: "visita", compra_futura: "visita", comprou: "comprou", pos_venda: "comprou", perdido: "perdido", nao_era_venda: "fora" };
      const k = await require("./_mensagens").conecta();
      try {
        await k.query("create table if not exists public.conv_etapa (chat text primary key, etapa text not null, por text, em timestamptz not null default now()); alter table public.conv_etapa enable row level security;");
        if (q.get("op") === "wfunil_move") {
          if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
          const b = await readBody(req).catch(() => ({})), chat = String(b.chat || "").replace(/^w:/, ""), et = String(b.etapa || "");
          // 09/12 (Paulo): menu ⋯ do cartão — "fora" = excluir do funil (volta se o cliente mandar mensagem nova), "auto" = devolve para a IA, vendedor = troca o dono
          if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "etapa", message: "Conversa inválida" } });
          const quem = await require("./_lib").nomeAssinatura(req).catch(() => null);
          if (typeof b.vendedor === "string") {
            if (euCrm) return send(res, 403, { error: { code: "vendedor", message: "Só o gerente troca o vendedor" } });
            const v = b.vendedor.replace(/\s+/g, " ").trim().slice(0, 80);
            if (v) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'crm') on conflict (chat) do update set vendedor=excluded.vendedor", [chat, v]);
            else await k.query("delete from public.conv_vendedor where chat=$1", [chat]);
            if (!et) return send(res, 200, { ok: true });
          }
          if (et === "auto") { await k.query("delete from public.conv_etapa where chat=$1", [chat]); return send(res, 200, { ok: true }); }
          if (et !== "fora" && !ETAPAS.some(e => e[0] === et)) return send(res, 400, { error: { code: "etapa", message: "Etapa inválida" } });
          await k.query("insert into public.conv_etapa (chat, etapa, por) values ($1,$2,$3) on conflict (chat) do update set etapa=excluded.etapa, por=excluded.por, em=now()", [chat, et, quem]);
          return send(res, 200, { ok: true });
        }
        const dias = Math.min(120, Math.max(7, +q.get("dias") || 45));
        const R = (await k.query(`with u as (select distinct on (chat) chat, de_mim, criado_em from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$' and criado_em > now() - ($1 || ' days')::interval order by chat, criado_em desc),
          n as (select distinct on (chat) chat, contato from public.wa_mensagens where not de_mim and coalesce(contato,'') <> '' and chat in (select chat from u) order by chat, criado_em desc),
          t as (select distinct on (chat) chat, telefone from public.wa_mensagens where coalesce(telefone,'') <> '' and chat in (select chat from u) order by chat, criado_em desc),
          a as (select distinct on (right(tel,8)) right(tel,8) f, dados from public.conv_analise where dados is not null and coalesce(tel,'') <> '' and ultima_msg > now() - ($1 || ' days')::interval - interval '30 days' order by right(tel,8), ultima_msg desc)
          select u.chat, u.de_mim, u.criado_em, n.contato, t.telefone, v.vendedor, a.dados->>'fase' fase, a.dados->>'temperatura' temp, a.dados->>'chance_fechar' chance,
            coalesce(nullif(a.dados->>'iphone_procurado',''), nullif(a.dados->>'produto','')) modelo, a.dados->>'valor_citado' valor, e.etapa manual, e.em manual_em
            , ce.cnome, exists (select 1 from public.wa_mensagens m where m.chat = u.chat and m.de_mim) respondido
          from u left join n using (chat) left join t using (chat) left join public.conv_vendedor v using (chat) left join a on a.f = right(t.telefone, 8) left join public.conv_etapa e using (chat) left join lateral (select x.nome cnome from public.crm_contato_extra x where x.tel8 = right(coalesce(t.telefone,''), 8) and coalesce(x.nome,'') <> '' limit 1) ce on true
          order by u.criado_em desc limit 800`, [String(dias)])).rows;
        const cards = [];
        for (const r of R) { /* 14/12 (Paulo): "aguardando" = o CLIENTE mandou a última mensagem e a loja ainda não respondeu, no começo do atendimento (antes só quem nunca recebeu nada, e a boas-vindas automática deixava a coluna sempre vazia). Em orçamento/negociação/visita o card fica na etapa com "esperando resposta". */ const f0 = FASE[r.fase] || "novo", auto = !r.respondido || (!r.de_mim && ["novo", "atendimento"].includes(f0)) ? "aguardando" : f0, man = r.manual && r.manual_em && +new Date(r.manual_em) >= +new Date(r.criado_em) ? r.manual : null, et = man || auto;
          if (et === "fora") continue;
          if (euCrm && !require("./_lib").vendedorVe(r.vendedor, euCrm)) continue; // vendedor SÓ vê os clientes dele (e os sem dono)
          const nome = r.cnome || r.contato || (r.telefone ? "+" + r.telefone : "Cliente");
          cards.push({ id: "w:" + r.chat, nome, tel: r.telefone || "", vendedor: r.vendedor || "", etapa: et, manual: !!man, temp: r.temp || "", chance: r.chance != null && r.chance !== "" ? +r.chance : null, modelo: r.modelo || "", valor: r.valor || "", ult: new Date(r.criado_em).toISOString(), esperando: !r.de_mim }); }
        return send(res, 200, { etapas: ETAPAS, cards, dias });
      } finally { await k.end().catch(() => {}); }
    }
    // 27/12/2026: tags do CRM (não disparam automação). Esconder/trocar cor = só gerente
    if (/^tags(_poe|_salva)?$/.test(q.get("op") || "")) {
      const G = require("./_tags"), op = q.get("op"), L = require("./_lib"), k = await require("./_mensagens").conecta();
      try {
        if (op === "tags") return send(res, 200, q.get("tel") ? { tags: await G.doCliente(k, q.get("tel")) } : { cat: await G.catalogo(k) });
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})); b.por = await L.nomeAssinatura(req).catch(() => null);
        if (op === "tags_salva" && euCrm) return send(res, 403, { error: { code: "acesso", message: "Só a gerência muda a cor ou esconde tags" } });
        return send(res, 200, op === "tags_poe" ? await G.poe(k, b) : await G.salva(k, b));
      } catch (e) { if (e.status === 400) return send(res, 400, { error: { code: "tag", message: e.message } }); throw e; }
      finally { await k.end().catch(() => {}); }
    }
    if (q.get("op") === "contato" || q.get("op") === "contato_salva") {
      const k = await require("./_mensagens").conecta();
      try {
        await k.query(EXTRA_SQL);
        if (q.get("op") === "contato") { const t8 = String(q.get("tel") || "").replace(/\D/g, "").slice(-8); if (t8.length < 8) return send(res, 400, { error: { code: "tel", message: "Telefone inválido" } });
          const r = (await k.query("select nome, nome_manual, campos, atualizado_em, por from public.crm_contato_extra where tel8=$1", [t8])).rows[0] || {};
          return send(res, 200, { nome: r.nome || "", manual: !!r.nome_manual, campos: Array.isArray(r.campos) ? r.campos : [], em: r.atualizado_em || null, por: r.por || "" }); }
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})), t8 = String(b.tel || "").replace(/\D/g, "").slice(-8); if (t8.length < 8) return send(res, 400, { error: { code: "tel", message: "Telefone inválido" } });
        const quem = await require("./_lib").nomeAssinatura(req).catch(() => null);
        const campos = Array.isArray(b.campos) ? b.campos.slice(0, 40).map(c => ({ k: String((c && c.k) || "").trim().slice(0, 40), v: String((c && c.v) || "").trim().slice(0, c && c.k === "Notas" ? 2000 : 500) })).filter(c => c.k) : null;
        const nome = typeof b.nome === "string" ? b.nome.replace(/\s+/g, " ").trim().slice(0, 80) : null;
        await k.query(`insert into public.crm_contato_extra (tel8, nome, nome_manual, campos, por) values ($1, $2, $3, coalesce($4::jsonb, '[]'::jsonb), $5)
          on conflict (tel8) do update set nome = case when $2::text is null then crm_contato_extra.nome else $2 end, nome_manual = case when $2::text is null then crm_contato_extra.nome_manual else $3 end,
          campos = coalesce($4::jsonb, crm_contato_extra.campos), por = $5, atualizado_em = now()`, [t8, nome, nome != null && nome !== "", campos ? JSON.stringify(campos) : null, quem]);
        return send(res, 200, { ok: true });
      } finally { await k.end().catch(() => {}); }
    }
    // 09/12/2026 (Paulo): botões no topo da conversa. POST {chat, desfaz?}
    // wlida = "Marcar como lida" para a equipe toda (some a bolinha em todos os aparelhos; NÃO manda o ✓✓ azul ao cliente)
    // wfinaliza = "Finalizar": sai da fila; volta sozinha quando chegar mensagem nova (na busca sempre aparece)
    if (q.get("op") === "wlida" || q.get("op") === "wfinaliza") {
      if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
      const b = await readBody(req).catch(() => ({})), chat = String(b.chat || "").replace(/^w:/, "");
      if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
      const quem = await require("./_lib").nomeAssinatura(req).catch(() => null), tab = q.get("op") === "wlida" ? "public.conv_lida" : "public.conv_finalizada";
      const k = await require("./_mensagens").conecta();
      try {
        await garanteTabsConv(k);
        if (b.desfaz) await k.query("delete from " + tab + " where chat=$1", [chat]);
        else await k.query("insert into " + tab + " (chat, por) values ($1,$2) on conflict (chat) do update set por=excluded.por, em=now()", [chat, quem ? String(quem).slice(0, 80) : null]);
        global._pulsoMem = null; // a lista ao vivo (pulso) recalcula na hora
        return send(res, 200, { ok: true, em: new Date().toISOString() });
      } finally { await k.end().catch(() => {}); }
    }
    if (q.get("op") === "wfotos") {
      const db = store(), chats = String(q.get("chats") || "").split(",").map(x => x.replace(/^w:/, "").trim()).filter(x => /^[\w.-]+@(c\.us|lid|s\.whatsapp\.net)$/.test(x)).slice(0, 60), out = {}, falta = [];
      for (const c of chats) { try { const v = JSON.parse((db && await db.hget("waha:fotos", c)) || "null"); if (v && Date.now() - v.em < 2 * 864e5) { if (v.u) out["w:" + c] = v.u; continue; } } catch (_) {} falta.push(c); }
      if (falta.length) {
        const w = require("./_dianamotor").cfgWa(JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {});
        await Promise.all(falta.slice(0, 25).map(async c => { try {
          const r = await fetch(w.url + "/api/contacts/profile-picture?contactId=" + encodeURIComponent(c) + "&session=" + encodeURIComponent(w.sessao), { headers: { "X-Api-Key": w.key }, signal: AbortSignal.timeout(6000) });
          if (!r.ok) return; const j = await r.json().catch(() => ({})), u = String(j.profilePictureURL || j.url || ""); if (/^https:\/\//.test(u)) out["w:" + c] = u;
          if (db) await db.hset("waha:fotos", c, JSON.stringify({ u: /^https:\/\//.test(u) ? u : "", em: Date.now() }));
        } catch (_) {} }));
      }
      return send(res, 200, { fotos: out });
    }
    // ⏰ mensagem agendada (26/12/2026): quem escreve é a pessoa; quem dispara na hora é o scripts/servidor.js
    if (/^agenda_(lista|salva|cancela|volta)$/.test(q.get("op") || "")) {
      const A = require("./_agenda"), op = q.get("op"), L = require("./_lib"), escreve = op !== "agenda_lista";
      if (escreve && req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
      const chat = String(q.get("chat") || "").replace(/^[wg]:/, "");
      if ((chat || op === "agenda_salva") && !/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net|g\.us)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
      const b = escreve ? await readBody(req).catch(() => ({})) : {}, por = op === "agenda_salva" || euCrm ? await L.nomeAssinatura(req).catch(() => null) : null, eu = euCrm ? por || euCrm : null;
      if (op === "agenda_salva" && String(b.texto || "").trim() && !b.id) b.texto = await require("./_mensagens").melhoraTexto(String(b.texto).trim()); // mesma correção do envio normal, já mostrada ao vendedor
      const k = await require("./_mensagens").conecta();
      try {
        if (op === "agenda_lista") return send(res, 200, { itens: await A.lista(k, { chat, eu }) });
        if (op === "agenda_salva") return send(res, 200, { item: await A.salva(k, { id: b.id, chat, nome: b.nome, texto: b.texto, quando: b.quando, se_responder: b.se_responder, por, eu }) });
        return send(res, 200, await A[op === "agenda_volta" ? "volta" : "cancela"](k, { id: b.id, eu }));
      } catch (e) { if (e.code === "valor") return send(res, 400, { error: { code: "valor", message: e.message } }); throw e; } finally { await k.end().catch(() => {}); }
    }
    if (q.get("op") === "wconvs" || q.get("op") === "wmsgs" || q.get("op") === "wsend") {
      const M = require("./_mensagens"), k = await M.conecta();
      try {
        const PREV = { audio: "🎤 Áudio", imagem: "📷 Foto", video: "🎥 Vídeo", arquivo: "📎 Arquivo", figurinha: "💬 Figurinha" };
        if (q.get("op") === "wconvs") {
          const espera = q.get("status") === "waiting", busca = String(q.get("q") || "").trim(), dig = busca.replace(/\D/g, "");
          const take = Math.min(100, +q.get("take") || 50), skip = Math.max(0, +q.get("skip") || 0);
          const data = await wConvs(k, { espera, busca, dig, take, skip, eu: euCrm, pos: q.get("status") === "pos", novo: q.get("status") === "novo", de: q.get("de") || "", ate: q.get("ate") || "", tag: q.get("tag") || "" });
          const tot = +(await k.query("select count(distinct chat) n from public.wa_mensagens where chat ~ '@(c\\.us|lid|s\\.whatsapp\\.net)$'")).rows[0].n;
          return send(res, 200, { data, count: tot });
        }
        const chat = String(q.get("chat") || "").replace(/^w:/, ""); if (!/^[\w.-]+@(c\.us|lid|s\.whatsapp\.net|g\.us)$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Conversa inválida" } });
        if (q.get("op") === "wmsgs") {
          const R = (await k.query("select id, texto, tipo, de_mim, midia_url, midia_tipo, midia_nome, ack, anuncio, criado_em from public.wa_mensagens where chat=$1 order by criado_em desc limit $2", [chat, Math.min(300, +q.get("take") || 120)])).rows;
          // 16/12 (Paulo): de qual anúncio o cliente veio — se a mensagem do anúncio é mais antiga que as carregadas, busca à parte
          if (R.length && !R.some(r => r.anuncio)) { const ad = (await k.query("select anuncio from public.wa_mensagens where chat=$1 and anuncio is not null order by criado_em desc limit 1", [chat]).catch(() => ({ rows: [] }))).rows[0]; if (ad) R[R.length - 1].anuncio = ad.anuncio; }
          const tp = t => /audio/.test(t || "") ? "AUDIO" : /image/.test(t || "") ? "IMAGE" : /video/.test(t || "") ? "VIDEO" : "DOCUMENT";
          const ACK = { 1: "SENT", 2: "DELIVERED", 3: "READ", 4: "READ" };
          return send(res, 200, R.map(r => ({ id: r.id, createdAt: new Date(r.criado_em).toISOString(), body: r.texto || "", received: !r.de_mim, status: r.de_mim ? (ACK[r.ack] || "SENT") : "", isInternal: false, deleted: false, anuncio: r.anuncio || undefined,
            attachments: require("./_mensagens").anexoUrl(r.id, r.tipo) ? [{ type: r.tipo === "imagem" || r.tipo === "figurinha" ? "IMAGE" : r.tipo === "audio" ? "AUDIO" : r.tipo === "video" ? "VIDEO" : tp(r.midia_tipo), mimeType: r.midia_tipo || "", url: require("./_mensagens").anexoUrl(r.id, r.tipo), fileName: r.midia_nome || "" }] : [] })));
        }
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})), L = require("./_lib"); let texto = String(b.texto || "").trim(); if (!texto) return send(res, 400, { error: { code: "texto", message: "Mensagem vazia" } });
        if (b.cru !== true) texto = await require("./_mensagens").melhoraTexto(texto); // 20/12 (Paulo): arruma maiúscula, acento e pontuação antes de enviar
        const quem = await L.nomeAssinatura(req).catch(() => null); texto = L.assina(quem, texto);
        const db = store(), c = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {};
        const r = await require("./_dianamotor").waTexto(c, chat, texto);
        if (!r.ok) return send(res, 502, { error: { code: "waha", message: "WhatsApp da DIANA não enviou: " + r.erro } });
        // conversa sem vendedor: quem respondeu primeiro pela DIANA vira o vendedor dela (antes vinha dos atendentes do DataCrazy)
        if (quem) await k.query("insert into public.conv_vendedor (chat, vendedor, origem) values ($1,$2,'diana') on conflict (chat) do " + (euCrm ? "update set vendedor=excluded.vendedor, em=now(), origem='diana'" : "nothing"), [chat, String(quem).slice(0, 80)]).catch(() => {});
        return send(res, 200, { ok: true, id: r.id });
      } finally { await k.end().catch(() => {}); }
    }
    if (q.get("op") === "grupos" || q.get("op") === "gmsgs" || q.get("op") === "gsend") {
      const M = require("./_mensagens"), db = store(), k = await M.conecta();
      const wcfg = async () => { const c = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}; return { url: String(c.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, ""), key: String(c.key || process.env.WAHA_API_KEY || "miami2026xyz "), sessao: String(c.sessao || "default") }; };
      try {
        if (q.get("op") === "grupos") {
          const busca = String(q.get("q") || "").trim().toLowerCase();
          const R = (await k.query(`select distinct on (chat) chat, texto, tipo, de_mim, contato, criado_em from public.wa_mensagens where chat like '%@g.us' order by chat, criado_em desc`)).rows;
          const nomes = db ? (await db.hgetall("wa:grupos").catch(() => ({})) || {}) : {}, w = await wcfg();
          for (const r of R) if (!nomes[r.chat]) { try { const g = await fetch(`${w.url}/api/${w.sessao}/groups/${encodeURIComponent(r.chat)}`, { headers: { "X-Api-Key": w.key } }).then(x => x.ok ? x.json() : null); const nm = g && (g.subject || g.name || (g.groupMetadata && g.groupMetadata.subject)); if (nm) { nomes[r.chat] = nm; if (db) await db.hset("wa:grupos", r.chat, nm).catch(() => {}); } } catch (_) {} }
          const prev = r => r.tipo && r.tipo !== "texto" ? ({ audio: "🎤 Áudio", imagem: "📷 Foto", video: "🎥 Vídeo", arquivo: "📎 Arquivo", figurinha: "💬 figurinha" }[r.tipo] || "📎 Anexo") : (r.texto || "");
          const L = R.map(r => ({ id: "g:" + r.chat, name: nomes[r.chat] || "Grupo do WhatsApp", contactName: nomes[r.chat] || "Grupo do WhatsApp", contactId: "", isGroup: true, grupo: true, waiting: false, attendants: [], foto: "",
            lastMessageDate: new Date(r.criado_em).toISOString(), lastMessageBody: (r.de_mim ? "" : (r.contato ? r.contato.split(" ")[0] + ": " : "")) + prev(r), lastFromClient: !r.de_mim, leadId: null }))
            .filter(c => !busca || c.name.toLowerCase().includes(busca) || "grupo".includes(busca) || busca.includes("grupo"));
          return send(res, 200, { data: L });
        }
        const chat = String(q.get("chat") || "").replace(/^g:/, ""); if (!/^[\d-]+@g\.us$/.test(chat)) return send(res, 400, { error: { code: "chat", message: "Grupo inválido" } });
        if (q.get("op") === "gmsgs") {
          const R = (await k.query("select id, texto, tipo, de_mim, contato, midia_url, midia_tipo, midia_nome, criado_em from public.wa_mensagens where chat=$1 order by criado_em desc limit 120", [chat])).rows;
          const tp = t => /audio/.test(t || "") ? "AUDIO" : /image/.test(t || "") ? "IMAGE" : /video/.test(t || "") ? "VIDEO" : "DOCUMENT";
          return send(res, 200, R.map(r => ({ id: r.id, createdAt: new Date(r.criado_em).toISOString(), body: (r.de_mim || !r.contato ? "" : "👤 " + r.contato + "\n") + (r.texto || ""), received: !r.de_mim, status: "", isInternal: false, deleted: false,
            attachments: require("./_mensagens").anexoUrl(r.id, r.tipo) ? [{ type: r.tipo === "imagem" || r.tipo === "figurinha" ? "IMAGE" : r.tipo === "audio" ? "AUDIO" : r.tipo === "video" ? "VIDEO" : tp(r.midia_tipo), mimeType: r.midia_tipo || "", url: require("./_mensagens").anexoUrl(r.id, r.tipo), fileName: r.midia_nome || "" }] : [] })));
        }
        if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
        const b = await readBody(req).catch(() => ({})), texto = String(b.texto || "").trim(); if (!texto) return send(res, 400, { error: { code: "texto", message: "Mensagem vazia" } });
        const w = await wcfg(), r = await fetch(`${w.url}/api/sendText`, { method: "POST", headers: { "X-Api-Key": w.key, "Content-Type": "application/json" }, body: JSON.stringify({ session: w.sessao, chatId: chat, text: texto }) });
        if (!r.ok) return send(res, 502, { error: { code: "waha", message: "WhatsApp não enviou (" + r.status + "): " + (await r.text()).slice(0, 120) } });
        return send(res, 200, { ok: true });
      } finally { await k.end().catch(() => {}); }
    }
    // de onde veio cada cliente (final do telefone → anúncio), para marcar as conversas
    if (q.get("op") === "origens") {
      const db = store(), O = db ? ((await db.hgetall("origem:tel").catch(() => ({}))) || {}) : {}, out = {};
      for (const [tel, v] of Object.entries(O)) { try { const o = JSON.parse(v); out[String(tel).slice(-8)] = { n: o.nome || "Anúncio", a: o.adId || "", p: o.plataforma || "", d: o.dia || "", g: !!o.generico || !o.adId, v: o.via || "" }; } catch (_) {} }
      return send(res, 200, out);
    }
    if (q.get("op") === "convs") {
      const st = ["waiting", "opened", "all"].includes(q.get("status")) ? q.get("status") : "waiting";
      const r = await dc.conversas({ status: st, take: Math.min(100, +q.get("take") || 50), skip: Math.max(0, +q.get("skip") || 0), search: q.get("q") || "" });
      r.data = r.data.filter(c => !c.isGroup);
      return send(res, 200, r);
    }
    // pulso: as 25 conversas mais recentes só com a hora da última mensagem (o app pergunta a cada 5 s para saber o que mudou).
    // Guardado 4 s no Redis para várias telas abertas não estourarem o limite do DataCrazy.
    if (q.get("op") === "pulso") {
      // ECONOMIA DO REDIS (08/12/2026): o pulso roda a cada 5 s em cada tela aberta; o atalho de 3 s agora fica na memória do servidor, não no Redis
      const db = null, c = global._pulsoMem || null;
      if (c && Date.now() - c.em < 4000) return send(res, 200, paraMim(c));
      // 26/11: tudo pelo WhatsApp próprio (WAHA → Supabase). O DataCrazy só volta se CRM_FONTE=datacrazy na Vercel.
      if (process.env.CRM_FONTE !== "datacrazy") {
        const k = await require("./_mensagens").conecta(); let W = [];
        try { W = await wConvs(k, { take: 25 }); } catch (e) { if (c) return send(res, 200, paraMim(c)); throw e; } finally { await k.end().catch(() => {}); }
        const out = { em: Date.now(), l: W.map(x => ({ id: x.id, u: x.lastMessageDate, w: x.waiting, c: x.lastFromClient, d: x })) };
        global._pulsoMem = out;
        return send(res, 200, paraMim(out));
      }
      const [r, W] = await Promise.all([dc.conversas({ status: "all", take: 25 }).catch(() => (c ? null : { data: [] })), (async () => { const k = await require("./_mensagens").conecta();
        try { return (await k.query("select distinct on (chat) chat, de_mim, criado_em from public.wa_mensagens where criado_em > now() - interval '7 days' and chat ~ '@(c\.us|lid|s\.whatsapp\.net)$' order by chat, criado_em desc")).rows.sort((x, y) => y.criado_em - x.criado_em).slice(0, 25); } finally { await k.end().catch(() => {}); } })().catch(() => [])]);
      const lDc = r ? r.data.filter(x => !x.isGroup).map(x => ({ id: x.id, u: x.lastMessageDate, w: x.waiting, c: x.lastFromClient, d: x })) : c.l.filter(x => !String(x.id).startsWith("w:"));
      const out = { em: Date.now(), l: lDc.concat(W.map(x => ({ id: "w:" + x.chat, u: new Date(x.criado_em).toISOString(), w: !x.de_mim, c: !x.de_mim }))) };
      global._pulsoMem = out;
      return send(res, 200, out);
    }
    // ficha do cliente direto no DataCrazy (0,1–0,5 s; pelo n8n levava vários segundos ou travava).
    // id do lead, ou o telefone da conversa (as conversas não trazem o lead); conv = conversa já conhecida
    // ⛔ DataCrazy desligado (03/12/2026): ficha, funis e ferramentas do CRM agora vêm do banco da DIANA (api/_nativo.js)
    // PRÉ-CADASTRO de fechamento: GET = já foi cadastrado nesta conversa?  POST = cadastra o cliente no Mercado Fone
    if (q.get("op") === "precad") {
      const db = store(), chave = "precad:" + String(q.get("chat") || "").slice(0, 80);
      try {
        if (req.method === "GET") { const v = await db.hget("precad", chave).catch(() => null); return send(res, 200, v ? JSON.parse(v) : { feito: false }); }
        const b = await readBody(req).catch(() => ({})), L = require("./_lib"), por = (await L.nomeAssinatura(req).catch(() => "")) || "Gerência";
        const r = await require("./_precad").cadastra(b, por), out = { feito: true, existe: !!r.existe, id: r.id, nome: r.nome, por, em: Date.now(), aviso: r.aviso || "" };
        if (!String(b.chat || "").trim()) return send(res, 400, { error: { code: "chat", message: "Falta a conversa." } });
        const ch = "precad:" + String(b.chat || "").slice(0, 80); await db.hset("precad", ch, JSON.stringify(out)).catch(() => {});
        return send(res, 200, out);
      } catch (e) { return send(res, e.status || 500, { error: { code: "precad", message: String(e.message || e).slice(0, 250) } }); }
    }
    if (q.get("op") === "ficha") {
      try { return send(res, 200, await require("./_nativo").ficha(store(), { id: q.get("id"), tel: q.get("tel"), conv: q.get("conv"), criar: q.get("criar"), nome: q.get("nome") })); }
      catch (e) { return send(res, e.status || 500, { error: { code: e.code || "ficha", message: String(e.message || e).slice(0, 200) } }); }
    }
    if (q.get("op") === "pipes") { try { return send(res, 200, await require("./_nativo").pipes()); } catch (e) { return send(res, e.status || 500, { error: { code: "pipes", message: String(e.message || e).slice(0, 200) } }); } }
    if (q.get("op") === "nativo") {
      if (req.method !== "POST") return send(res, 405, { error: { code: "metodo", message: "use POST" } });
      const b = await readBody(req).catch(() => ({})), L = require("./_lib"), por = (await L.nomeAssinatura(req).catch(() => "")) || "Gerência";
      try { return send(res, 200, await require("./_nativo").ferramenta(store(), String(b.tool || ""), b.args || {}, por)); }
      catch (e) { return send(res, e.status || 500, { error: { code: e.code || "nativo", message: String(e.message || e).slice(0, 200) } }); }
    }
    if (q.get("op") === "funis") { return send(res, 200, (await require("./_nativo").pipes()).map(p => ({ id: p.id, nome: p.name, grupo: "", etapas: p.stages.length }))); }
    if (q.get("op") === "quadro" && q.get("pipe")) {
      const pid = String(q.get("pipe")).replace(/[^a-f0-9-]/gi, "");
      const st = await dc.dcGet(`/pipelines/${pid}/stages`), etapas = ((st.data || st) || []).sort((a, b) => a.index - b.index).map(s => ({ id: s.id, nome: s.name, cor: s.color || "", ordem: s.index }));
      const neg = [];
      if (etapas.length) for (let skip = 0; skip < 1000; skip += 200) {
        const j = await dc.dcGet(`/businesses?take=200&skip=${skip}&filter[status]=in_process&filter[stages]=${etapas.map(s => s.id).join(",")}`);
        const L = j.data || []; neg.push(...L); if (L.length < 200) break;
      }
      const db = store(), org = db ? await db.hgetall("lead:origem").catch(() => ({})) || {} : {};
      return send(res, 200, { pipe: pid, etapas, negocios: neg.map(b => {
        const l = b.lead || {}, ct = (l.contacts || []).find(c => c.platform === "WHATSAPP") || {};
        return { id: b.id, etapa: b.stageId, total: +b.total || 0, movido: b.lastMovedAt, criado: b.createdAt, codigo: b.code, produtos: b.productsCount || 0,
          lead: { id: b.leadId, nome: l.name || "Sem nome", tel: l.phone || l.rawPhone || ct.contactId || "", foto: l.image || "", tags: (l.tags || []).map(t => ({ nome: t.name, cor: t.color })), origem: org[b.leadId] ? JSON.parse(org[b.leadId]).nome : "" },
          atend: (b.attendant && b.attendant.name) || "" };
      }) });
    }
    if (q.get("op") === "msgs" && q.get("id")) { const idm = q.get("id"), tk = Math.min(60, +q.get("take") || 40);
      try { return send(res, 200, await dc.mensagens(idm, tk)); } catch (e1) {
        // reserva: 2ª tentativa rápida e, se ainda falhar, o histórico salvo no Supabase (conv_hist)
        try { await new Promise(r => setTimeout(r, 1200)); return send(res, 200, await dc.mensagens(idm, tk)); } catch (_) {}
        try { const k = await require("./_mensagens").conecta(); try { const a = (await k.query("select tel from public.conv_analise where conv_id=$1", [idm])).rows[0];
            if (a && a.tel) { const R = (await k.query("select id, criado_em, cliente, interna, texto, anexos from public.conv_hist where right(tel,8)=$1 order by criado_em desc limit $2", [String(a.tel).slice(-8), tk])).rows;
              if (R.length) { res.setHeader("X-Reserva", "1"); return send(res, 200, R.map(m => ({ id: m.id, createdAt: m.criado_em, body: m.texto || "", received: !!m.cliente, status: null, isInternal: !!m.interna, deleted: false, attachments: m.anexos || [] }))); } } } finally { await k.end().catch(() => {}); } } catch (_) {}
        throw e1; } }
    send(res, 400, { error: { code: "op", message: "op inválida" } });
  } catch (e) {
    send(res, e.status || 502, { error: { code: e.status === 429 ? "rate_limited" : "datacrazy", message: e.message, espera: e.espera || 0 } });
  }
};

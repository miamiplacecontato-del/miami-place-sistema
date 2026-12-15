"use strict";
// Ferramentas extras do conector do Claude (api/_mcp.js): automações completas da DIANA (blocos no formato do editor),
// execuções, contatos, banco de dados (só leitura), dados internos do app (Redis, só leitura) e WhatsApp.
const { store } = require("./_lib");
const S = d => ({ type: "string", description: d }), N = d => ({ type: "number", description: d }), B = d => ({ type: "boolean", description: d });
const obj = (p, req) => ({ type: "object", properties: p, required: req || [], additionalProperties: false });
const X = () => require("./_dianaexec");

// ---------- guia dos blocos (o mesmo formato que o editor da DIANA usa e que o motor executa) ----------
const GUIA_BLOCOS = {
  formato: "Automação = { nome, cat (categoria), ativo, dc: { blocks: [ {id, type, options} ] } }. Cada bloco aponta para o próximo pelo id (nextBlockId). Comece SEMPRE por 1 bloco type 'trigger'.",
  variaveis: "{leadFirstName} primeiro nome · {leadName} nome completo · {leadPhone} telefone · {campo|[Api-request-1]campo} dado que veio do webhook.",
  tipos: {
    trigger: { options: "{ triggers:[{name, options}], nextBlockId }", gatilhos: {
      "manually-lead-trigger": "Execução manual (diana_rodar_numero)", "lead-tag-added-trigger": "Etiqueta adicionada · options {resolvedReferences:{tags:[{name:'VIP'}]}}",
      "message-received-trigger": "Mensagem recebida · options {keywords:['quero'], type:'contains'|'equals'} (vazio = qualquer mensagem)",
      "business-entered-trigger": "Entrou na etapa · options {resolvedReferences:{stages:[{name:'Contato feito', pipelineName:'PAULO'}]}}",
      "business-created-trigger": "Negócio criado na etapa (mesmo formato)", "business-won-trigger": "Venda concluída no Miami Phone",
      "lead-birthday-trigger": "Aniversário · options {executeAt:'10:00'}", "json-http-request-trigger": "Webhook (página/formulário) · options {datasourceName:'Api-request-1'}" } },
    chat: { options: "{ messages:[...], nextBlockId, errorNextBlockId }", mensagens: {
      "send-text-message": "{text, buttons:[{text, nextBlockId}]} — botões viram lista numerada e a automação espera a resposta",
      "send-file-message": "{url, mimeType:'video/mp4'|'audio/ogg'|'image/jpeg'|'application/pdf', filename, text(legenda)}",
      "delay-message": "{seconds} pausa entre mensagens" } },
    condition: { options: "{ conditions:[{name, options, nextBlockId}], trueNextBlockId, falseNextBlockId }", condicoes: {
      "lead-has-tag-condition": "{resolvedReferences:{tags:[{name}]}}", "field-contains-condition": "{contains:'texto'} (procura na mensagem do cliente)", "field-has-value-condition": "{parameter}", "lead-exists-condition": "{}" } },
    delay: { options: "{ delay:{name:'seconds-delay'|'minutes-delay'|'hours-delay'|'days-delay'|'weeks-delay'|'months-delay', options:{seconds|minutes|hours|days|weeks|months:N}} (mês = 30 dias), nextBlockId } ou horário comercial: delay {name:'time-interval-delay', options:{startTime:'1970-01-01T12:30:00.000Z', endTime:'1970-01-01T01:00:00.000Z', daysOfWeek:[1,2,3,4,5]}} (UTC; 12:30Z = 9h30 de Brasília)" },
    action: { options: "{ actions:[{name, options}], nextBlockId, errorNextBlockId }", acoes: {
      "add-tag-action / remove-tag-action": "{resolvedReferences:{tags:[{name}]}}", "create-tag-action": "{name}", "create-lead-action": "{}", "delete-lead-action": "{}",
      "add-list-action / remove-list-action / create-list-action": "{lists:'VIP, Black'}", "add-lead-comment-action": "{comment}",
      "distribute-attendant-action": "{attendants:'Lívia\\nLuiz'} (um de cada vez)", "transfer-attendant-lead-action / transfer-attendant-business-action / transfer-attendant-conversation-action": "{attendantName}",
      "remove-attendant-lead-action / remove-attendant-business-action": "{}", "create-business-action / move-business-action": "{resolvedReferences:{stages:[{name, pipelineName}]}}",
      "win-business-action / restore-business-action": "{}", "lose-business-action": "{reason}", "duplicate-business-action": "{}", "add-product-business-action": "{product, price}", "remove-product-business-action": "{product}",
      "create-product-action": "{product, price}", "start-attendance-action / finish-attendance-action": "{}", "add-reply-suggestion-action": "{text}", "transfer-department-action": "{department}",
      "disable-chat-automations-action / enable-chat-automations-action": "{}", "assign-contact-lead-action": "{}",
      "run-automation-action": "{automationId}", "stop-automation-action": "{} encerra aqui", "notify-team-action": "{text} aviso no celular da equipe", "create-activity-action": "{title, days}" } },
    "field-operation": { options: "{ fieldOperations:[{name:'set-field-operation', options:{parameter:'leadName'|'leadPhone'|'leadEmail'|'additional-field[Nome]', value:'{nome|[Api-request-1]nome}'}}], nextBlockId }" },
    api: { options: "{ apis:[{name:'json-http-request-api', options:{method, url, body, headers:[{key,value}], query:[{key,value}]}}], nextBlockId, errorNextBlockId }" }
  },
  exemplo: { nome: "Pós-venda 7 dias", cat: "vendas", blocks: [
    { id: "t1", type: "trigger", options: { triggers: [{ name: "business-won-trigger", options: {} }], nextBlockId: "e1" } },
    { id: "e1", type: "delay", options: { delay: { name: "days-delay", options: { days: 7 } }, nextBlockId: "m1" } },
    { id: "m1", type: "chat", options: { messages: [{ name: "send-text-message", options: { text: "Oi {leadFirstName}! Tudo certo com o seu iPhone? 😊", buttons: [{ text: "Tudo ótimo", nextBlockId: "" }, { text: "Preciso de ajuda", nextBlockId: "a1" }] } }], nextBlockId: "" } },
    { id: "a1", type: "action", options: { actions: [{ name: "notify-team-action", options: { text: "{leadName} pediu ajuda no pós-venda" } }], nextBlockId: "" } }] }
};
const TIPOS = Object.keys(GUIA_BLOCOS.tipos);

const autoGet = async (db, id) => { const r = await db.hget("diana:autos", String(id || "")); if (!r) throw new Error("Automação não encontrada: " + id); return JSON.parse(r); };
// confere os blocos antes de gravar: 1 gatilho, ids únicos, ligações para blocos que existem
function confere(blocks) {
  if (!Array.isArray(blocks) || !blocks.length) throw new Error("Mande os blocos (blocks).");
  const ids = new Set(), err = [];
  blocks.forEach((b, i) => { if (!b || !b.id) err.push("bloco " + i + " sem id"); else if (ids.has(b.id)) err.push("id repetido: " + b.id); else ids.add(b.id);
    if (!TIPOS.includes(b && b.type)) err.push("tipo desconhecido em " + (b && b.id) + ": " + (b && b.type) + " (use " + TIPOS.join(", ") + ")"); if (b && (!b.options || typeof b.options !== "object")) b.options = {}; });
  if (blocks.filter(b => b.type === "trigger").length !== 1) err.push("precisa de exatamente 1 bloco trigger");
  const ref = (de, v) => { if (v && !ids.has(v)) err.push(de + " aponta para bloco que não existe: " + v); };
  for (const b of blocks) { const o = b.options || {}; ["nextBlockId", "errorNextBlockId", "trueNextBlockId", "falseNextBlockId"].forEach(k => ref(b.id + "." + k, o[k]));
    (o.conditions || []).forEach((c, i) => ref(b.id + ".conditions." + i, c.nextBlockId)); (o.messages || []).forEach((m, i) => ((m.options || {}).buttons || []).forEach((x, j) => ref(b.id + ".botao " + i + "." + j, x.nextBlockId))); }
  if (err.length) throw new Error("Blocos com problema: " + err.join("; "));
}
// posição dos cartões na tela: da esquerda para a direita, seguindo as ligações
function arruma(blocks, antigos) {
  const P = {}; (antigos || []).forEach(n => P[n.id] = n); const nivel = {}, fila = [], t = blocks.find(b => b.type === "trigger"); if (t) { nivel[t.id] = 0; fila.push(t.id); }
  const B = Object.fromEntries(blocks.map(b => [b.id, b])), prox = b => { const o = b.options || {}; return [o.nextBlockId, o.noReplyNextBlockId, o.errorNextBlockId, o.trueNextBlockId, o.falseNextBlockId, ...(o.conditions || []).map(c => c.nextBlockId), ...(o.messages || []).flatMap(m => ((m.options || {}).buttons || []).map(x => x.nextBlockId))].filter(Boolean); };
  while (fila.length) { const id = fila.shift(); for (const n of prox(B[id] || {})) if (nivel[n] == null && B[n]) { nivel[n] = nivel[id] + 1; fila.push(n); } }
  const porNivel = {}; return blocks.map(b => { if (P[b.id]) return P[b.id]; const lv = nivel[b.id] ?? (Math.max(0, ...Object.values(nivel)) + 1), k = porNivel[lv] = (porNivel[lv] || 0) + 1; return { id: b.id, tipo: "acao", x: 80 + lv * 360, y: 80 + (k - 1) * 330, cfg: { titulo: "" } }; });
}

// ---------- banco (só leitura) ----------
async function sqlLeitura(sql, limite) {
  const q = String(sql || "").trim().replace(/;+\s*$/, "");
  if (!/^(select|with|explain)\b/i.test(q) || /;/.test(q)) throw new Error("Só uma consulta de leitura (SELECT/WITH), sem ponto e vírgula no meio.");
  const { Client } = require("pg"), url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("Banco não configurado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false }, statement_timeout: 60000 }); await k.connect();
  try { await k.query("begin read only"); const r = await k.query(q); await k.query("rollback"); const lim = Math.min(20000, +limite || 1000);
    return { linhas: r.rows.slice(0, lim), total: r.rows.length, cortado: r.rows.length > lim ? "mostrando " + lim : undefined, colunas: (r.fields || []).map(f => f.name) };
  } finally { await k.end().catch(() => {}); }
}
// gravação no banco (15/12/2026, liberado pelo Paulo): qualquer comando (INSERT/UPDATE/DELETE/DDL), numa transação; DROP/TRUNCATE só com forcar
async function sqlGrava(sql, forcar) {
  const q = String(sql || "").trim().replace(/;+\s*$/, ""); if (!q) throw new Error("SQL vazio");
  if (/^\s*(set|reset)\b|\bset\s+session\b/i.test(q)) throw new Error("SET no pooler vaza para outras conexões: não pode.");
  if (/\b(drop|truncate)\b/i.test(q) && !forcar) throw new Error("DROP/TRUNCATE apaga tabela inteira: mande forcar=true (depois de o Paulo confirmar).");
  const { Client } = require("pg"), url = process.env.SUPABASE_DB_URL; if (!url) throw new Error("Banco não configurado");
  const k = new Client({ connectionString: url, ssl: { rejectUnauthorized: false }, statement_timeout: 60000 }); await k.connect();
  try { await k.query("begin"); const r = await k.query(q); await k.query("commit"); const R = Array.isArray(r) ? r[r.length - 1] : r;
    return { ok: true, comando: R.command, afetadas: R.rowCount, linhas: (R.rows || []).slice(0, 5000) };
  } catch (e) { await k.query("rollback").catch(() => {}); throw e; } finally { await k.end().catch(() => {}); }
}
const REDIS_PROIBIDO = /^(mcp:chave|api:chaves|sess|auth|senha|p:subs|waha:cfg|acessos?:)/i;

// ---------- WhatsApp ----------
async function wahaCfg(db) { const c = JSON.parse((db && await db.hget("waha:cfg", "dados").catch(() => null)) || "null") || {}; return { url: String(c.url || "https://waha-production-bfb4e79b.up.railway.app").trim().replace(/\/$/, ""), key: String(c.key || process.env.WAHA_API_KEY || "miami2026xyz "), sessao: String(c.sessao || "default") }; }

const FERRAMENTAS = [
  ["diana_guia_blocos", "LEIA ANTES de montar ou editar automação: formato dos blocos da DIANA (gatilhos, mensagens com botões/áudio/vídeo, condições, esperas, todas as ações, operação de campo, API) e um exemplo pronto.", obj({}), async () => GUIA_BLOCOS],
  ["diana_automacao", "Automação COMPLETA da DIANA (todos os blocos com todas as configurações), para ler ou editar. Use o id de diana_listar.", obj({ id: S("id da automação") }, ["id"]), async a => { const au = await autoGet(store(), a.id); return { id: au.id, nome: au.nome, cat: au.cat, ativo: !!au.ativo, blocks: (au.dc && au.dc.blocks) || null, formatoAntigo: au.dc ? undefined : au.flow, atualizado: au.atualizado }; }],
  ["diana_salvar_automacao", "Cria (sem id) ou substitui (com id) uma automação da DIANA com os blocos completos (formato de diana_guia_blocos). Confere ligações e arruma os cartões na tela. Nasce/continua DESLIGADA, a não ser que ligar=true. Confirme com o usuário antes de ligar: mensagens vão para clientes de verdade.",
    obj({ id: S("id para editar (vazio = nova)"), nome: S("Nome"), cat: S("Categoria: remarketing, vendas, grupo, lancamento, meta, blindagem"), blocks: { type: "array", items: { type: "object" }, description: "Blocos (veja diana_guia_blocos)" }, ligar: B("true liga já (cuidado)") }, ["nome", "blocks"]),
    async a => { const db = store(); if (!db) throw new Error("Sem banco"); confere(a.blocks);
      const ant = a.id ? await autoGet(db, a.id) : null, id = ant ? ant.id : "d" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      if (ant) await db.hset("diana:autos:bkp", id + ":" + Date.now(), JSON.stringify(ant)).catch(() => {});
      const au = { ...(ant || {}), id, nome: String(a.nome), cat: a.cat || (ant && ant.cat) || "vendas", ativo: a.ligar === true ? true : (ant ? !!ant.ativo && a.ligar !== false : false), criado: (ant && ant.criado) || Date.now(), atualizado: Date.now(),
        dc: { ...((ant && ant.dc) || {}), blocks: a.blocks, origem: (ant && ant.dc && ant.dc.origem) || "claude" } };
      au.flow = { nodes: arruma(a.blocks, ant && ant.flow && ant.flow.nodes), edges: [] }; await db.hset("diana:autos", id, JSON.stringify(au));
      return { ok: true, id, nome: au.nome, ligada: au.ativo, blocos: a.blocks.length, aviso: au.ativo ? "LIGADA: já roda para clientes." : "Salva desligada. Teste com diana_rodar_numero (teste:true) e ligue com diana_ligar." }; }],
  ["diana_apagar_automacao", "Apaga uma automação da DIANA (guarda uma cópia em diana:autos:lixeira). Confirme com o usuário antes.", obj({ id: S("id") }, ["id"]), async a => { const db = store(), au = await autoGet(db, a.id); await db.hset("diana:autos:lixeira", au.id, JSON.stringify({ ...au, apagadoEm: Date.now() })); await db.hdel("diana:autos", au.id); return { ok: true, apagada: au.nome }; }],
  ["diana_rodar_numero", "Coloca um número numa automação da DIANA agora (manda de verdade no WhatsApp). teste=true pula as esperas longas para ver tudo na hora. Confirme o número com o usuário.", obj({ id: S("id da automação"), telefone: S("Telefone com DDD"), nome: S("Nome do cliente"), teste: B("pula as esperas (padrão true)") }, ["id", "telefone"]), async a => X().manual(a.id, a.telefone, a.nome || "", a.teste !== false)],
  ["diana_execucoes", "Quem está/esteve numa automação da DIANA: status (pronto, rodando, resposta, fim, erro, parado), em que bloco está, quando acorda e o passo a passo (log). Sem id = todas.", obj({ id: S("id da automação (opcional)"), limite: N("máx. 300") }), async a => ({ itens: await X().execs(a.id || null, a.limite || 60) })],
  ["diana_parar_execucao", "Tira um cliente de uma automação da DIANA (para a execução).", obj({ exec: N("id da execução (diana_execucoes)") }, ["exec"]), async a => ({ parados: await X().parar(a.exec) })],
  ["diana_contato", "Contato da DIANA por telefone: etiquetas, funil/etapa, campos (origem, interesse, listas, atendente…) e anotações.", obj({ telefone: S("Telefone") }, ["telefone"]), async a => ({ contato: await X().contatoVer(a.telefone) })],
  ["diana_etiqueta", "Põe (ou tira) uma etiqueta num contato da DIANA. Pôr etiqueta DISPARA as automações ligadas com gatilho 'Etiqueta adicionada'.", obj({ telefone: S("Telefone"), etiqueta: S("Nome da etiqueta"), nome: S("Nome do cliente (opcional)"), remover: B("true tira") }, ["telefone", "etiqueta"]), async a => X().etiqueta(a.telefone, a.nome || "", a.etiqueta, !!a.remover)],
  ["conversa_whatsapp", "Mensagens de WhatsApp de um telefone (ou grupo xxx@g.us) guardadas pela DIANA, da mais nova para a mais antiga, com marca de anúncio.", obj({ telefone: S("Telefone ou id do grupo"), limite: N("máx. 500") }, ["telefone"]), async a => {
    const t = String(a.telefone), k = await require("./_mensagens").conecta();
    try { const g = /@g\.us$/.test(t), r = await k.query(g ? "select de_mim, contato, tipo, texto, midia_url, anuncio, criado_em from public.wa_mensagens where chat=$1 order by criado_em desc limit $2" : "select de_mim, contato, tipo, texto, midia_url, anuncio, criado_em from public.wa_mensagens where right(telefone,8)=$1 order by criado_em desc limit $2", [g ? t : t.replace(/\D/g, "").slice(-8), Math.min(500, +a.limite || 150)]); return { mensagens: r.rows }; } finally { await k.end().catch(() => {}); } }],
  ["whatsapp_enviar", "Manda mensagem de WhatsApp pelo número da loja (texto, ou mídia com url). Para número (DDD+telefone) ou grupo (id @g.us). Vai para o cliente DE VERDADE: confirme com o usuário o texto e o destino.", obj({ para: S("Telefone ou id do grupo"), texto: S("Texto (ou legenda da mídia)"), midia_url: S("URL de foto/vídeo/áudio/PDF (opcional)"), mime: S("tipo da mídia, ex. video/mp4 (opcional)") }, ["para"]), async a => {
    const M = require("./_dianamotor"), db = store(), w = await wahaCfg(db), para = String(a.para);
    if (/@g\.us$/.test(para)) { const r = await fetch(`${w.url}/api/sendText`, { method: "POST", headers: { "X-Api-Key": w.key, "Content-Type": "application/json" }, body: JSON.stringify({ session: w.sessao, chatId: para, text: String(a.texto || "") }) }); if (!r.ok) throw new Error("WhatsApp: " + r.status + " " + (await r.text()).slice(0, 150)); return { ok: true }; }
    if (a.midia_url) return M.waMidia(w, para, a.midia_url, a.texto || "", { mime: a.mime || "" });
    if (!a.texto) throw new Error("Faltou o texto"); return M.waTexto(w, para, a.texto); }],
  ["banco_sql", "Consulta QUALQUER tabela do banco (Supabase/Postgres) — só leitura (SELECT). Tabelas úteis: wa_mensagens (todas as mensagens do WhatsApp), diana_exec (execuções das automações), diana_contato (contatos da DIANA), e as do Miami Phone (vendas, clientes, produtos, OS, caixa…). Sem nome de tabela? rode: select table_name from information_schema.tables where table_schema='public'.", obj({ sql: S("SELECT ..."), limite: N("máx. 20000 linhas (padrão 1000)") }, ["sql"]), async a => sqlLeitura(a.sql, a.limite)],
  ["banco_gravar", "GRAVA no banco (Supabase/Postgres): INSERT, UPDATE, DELETE, ALTER, CREATE… numa transação (deu erro = nada muda). Use RETURNING para ver o que mudou. DROP/TRUNCATE exigem forcar=true. Vale de verdade: confirme com o usuário antes.", obj({ sql: S("Comando SQL"), forcar: B("true para DROP/TRUNCATE") }, ["sql"]), async a => sqlGrava(a.sql, a.forcar === true)],
  ["dados_app_gravar", "GRAVA nos dados internos do app (Redis): põe (valor) ou apaga (apagar=true) um campo de um hash. Valor pode ser texto ou objeto (vira JSON). Vale de verdade: confirme com o usuário antes.", obj({ chave: S("Chave (hash)"), campo: S("Campo"), valor: { description: "Valor novo (texto ou objeto)" }, apagar: B("true apaga o campo") }, ["chave", "campo"]), async a => {
    const db = store(); if (!db) throw new Error("Sem Redis"); const k = String(a.chave || ""), c = String(a.campo || ""); if (!k || !c) throw new Error("Falta chave/campo");
    if (REDIS_PROIBIDO.test(k)) throw new Error("Chave de senha/acesso: não se mexe por aqui.");
    const ant = await db.hget(k, c); if (ant != null) await db.hset("mcp:bkp", k + "|" + c + "|" + Date.now(), typeof ant === "string" ? ant : JSON.stringify(ant)).catch(() => {});
    if (a.apagar === true) { await db.hdel(k, c); return { ok: true, apagado: true, antes: ant }; }
    await db.hset(k, c, typeof a.valor === "string" ? a.valor : JSON.stringify(a.valor)); return { ok: true, antes: ant }; }],
  ["dados_app", "Lê os dados internos do app (Redis), só leitura: sem chave lista as chaves; com chave mostra o conteúdo (hash). Ex.: diana:autos (automações), origem:tel (de onde veio cada cliente), cupons, reclamacoes, qual:tel (qualidade dos leads), ads:codigos (código de cada anúncio).", obj({ chave: S("Nome da chave (vazio = lista)"), campo: S("Campo do hash (opcional)") }), async a => {
    const db = store(); if (!db) throw new Error("Sem Redis"); const k = String(a.chave || "");
    if (!k) { const L = await (db.keysAll ? db.keysAll() : Promise.resolve(null)); return { chaves: L || ["diana:autos", "diana:disparos", "origem:tel", "lead:origem", "qual:tel", "ads:codigos", "ads:cache", "cupons", "cupons:uso", "reclamacoes", "waha:status", "wa:grupos", "dc:pipes", "capi:auto"], aviso: L ? undefined : "lista das chaves principais" }; }
    if (REDIS_PROIBIDO.test(k)) throw new Error("Essa chave guarda senha/acesso: não é mostrada.");
    if (a.campo) { const v = await db.hget(k, String(a.campo)); try { return { valor: JSON.parse(v) }; } catch (_) { return { valor: v }; } }
    const H = (await db.hgetall(k)) || {}, out = {}; let n = 0; for (const [c, v] of Object.entries(H)) { if (n++ >= 5000) { out._cortado = "mais de 5000 campos: peça um campo específico"; break; } try { out[c] = JSON.parse(v); } catch (_) { out[c] = v; } } return out; }]
];
module.exports = { FERRAMENTAS, GUIA_BLOCOS };

// TESTE DA MENSAGEM AGENDADA: roda dentro de uma transação que é DESFEITA no fim (nada fica no banco) e com envio de mentira (nada sai no WhatsApp).
// Uso: node scripts/teste/agenda.js
const fs = require("fs"), path = require("path"), APP = path.resolve(__dirname, "../..");
for (const l of fs.readFileSync(APP + "/.env.segredos", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const A = require(APP + "/api/_agenda"), { Client } = require("pg"); let falhas = 0;
const ok = (c, n, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) falhas++; };
const erra = async f => { try { await f(); return ""; } catch (e) { return e.message; } };
(async () => {
  const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect(); await k.query("begin");
  try {
    await A.esquema(k); await k.query("update public.msg_agendada set status='cancelada'"); // só dentro desta transação: isola o teste
    const c = "000teste@c.us", fut = new Date(Date.now() + 36e5).toISOString(), novo = (o = {}) => A.salva(k, { chat: c, nome: "Teste", texto: "oi", quando: fut, por: "Livia", ...o });
    const st = async id => (await k.query("select status, tentativas, erro from public.msg_agendada where id=$1", [id])).rows[0], vence = (id, m = 1) => k.query("update public.msg_agendada set quando=now() - make_interval(mins => $2) where id=$1", [id, m]);
    let saiu = []; const bom = async a => { saiu.push(a.id); return { ok: true }; };
    ok(/já passou/.test(await erra(() => novo({ quando: new Date(Date.now() - 6e4).toISOString() }))), "recusa horário passado");
    ok(/Escreva/.test(await erra(() => novo({ texto: "  " }))), "recusa mensagem vazia");
    const a = await novo(); await A.tick(k, { envia: bom }); ok(!saiu.length, "não sai antes da hora");
    await vence(a.id); await A.tick(k, { envia: bom }); await A.tick(k, { envia: bom }); ok(saiu.length === 1 && (await st(a.id)).status === "enviada", "sai na hora e só uma vez", saiu);
    ok(/já saiu/.test(await erra(() => A.cancela(k, { id: a.id }))), "não cancela o que já saiu");
    const b = await novo(); await A.cancela(k, { id: b.id }); await vence(b.id); saiu = []; await A.tick(k, { envia: bom }); ok(!saiu.length, "cancelada não sai");
    const d = await novo(); await A.cancela(k, { id: d.id }); await A.volta(k, { id: d.id }); ok((await st(d.id)).status === "pendente", "desfazer volta para a agenda");
    const e = await novo({ id: d.id, texto: "mudei" }); ok(e.id === d.id && e.texto === "mudei", "edita"); ok(/já saiu/.test(await erra(() => A.cancela(k, { id: d.id, eu: "Gabriel" }))), "vendedor não mexe na do outro");
    ok((await A.lista(k, { eu: "Gabriel" })).length === 0 && (await A.lista(k, { eu: "Livia" })).length === 1, "lista geral só com as dele");
    const f = await novo(); await vence(f.id); let n = 0, av = []; const lento = async () => { n++; return { ok: false, erro: "falha ao enviar (500)" }; };
    await A.tick(k, { envia: lento, avisa: async r => av.push(...r) }); await A.tick(k, { envia: lento }); ok(n === 1 && (await st(f.id)).status === "erro" && av.length === 1, "falha duvidosa: não repete e avisa", { n, av });
    const g = await novo(); await vence(g.id); n = 0; const fora = async () => { n++; return { ok: false, erro: "falha ao enviar (422)" }; };
    for (let i = 0; i < 6; i++) { await A.tick(k, { envia: fora }); await k.query("update public.msg_agendada set pego_em=now()-interval '3 minutes' where id=$1", [g.id]); } ok(n === 4 && (await st(g.id)).status === "erro", "desconectado: tenta 4 vezes e avisa", { n, s: await st(g.id) });
    const h = await novo(); await vence(h.id, 200); saiu = []; await A.tick(k, { envia: bom }); ok(!saiu.length && (await st(h.id)).status === "erro", "muito atrasada não sai fora de hora");
    const i = await novo(); await k.query("update public.msg_agendada set status='enviando', pego_em=now()-interval '9 minutes' where id=$1", [i.id]); await A.tick(k, { envia: bom }); ok(!saiu.length && (await st(i.id)).status === "erro", "caiu no meio: não repete");
    await k.query("insert into public.wa_mensagens (id, chat, texto, tipo, de_mim, criado_em) values ('teste-agenda-1',$1,'oi','texto',false, now()+interval '1 second')", [c]);
    const j = await novo({ se_responder: true }), l = await novo(); await k.query("update public.msg_agendada set quando=now(), criado_em=now()-interval '1 minute' where id = any($1)", [[j.id, l.id]]); await A.tick(k, { envia: bom });
    ok((await st(j.id)).status === "respondeu" && saiu.length === 1 && saiu[0] === l.id, "cliente respondeu: só a marcada deixa de sair", saiu);
  } finally { await k.query("rollback"); await k.end(); }
  console.log(falhas ? falhas + " FALHA(S)" : "tudo certo (nada foi gravado nem enviado)"); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error("FALHOU", e); process.exit(1); });

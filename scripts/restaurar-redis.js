// Restaura o backup do Redis (formato {dados:{chave:{tipo,v}}}) num banco Upstash novo.
// Uso: UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... node scripts/restaurar-redis.js <arquivo.json> [--so-faltando]
// --so-faltando: não sobrescreve campos que já existem no banco novo (para juntar depois sem perder o que é mais novo).
const fs = require("fs");
const url = String(process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, ""), tok = process.env.UPSTASH_REDIS_REST_TOKEN;
const arq = process.argv[2], soFaltando = process.argv.includes("--so-faltando");
if (!url || !tok || !arq) { console.log("Uso: UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... node scripts/restaurar-redis.js arquivo.json"); process.exit(1); }
const pipe = async cmds => { const r = await fetch(url + "/pipeline", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify(cmds) }); const j = await r.json(); if (!Array.isArray(j)) throw new Error(JSON.stringify(j).slice(0, 200)); const e = j.find(x => x.error); if (e) throw new Error(e.error); return j; };
(async () => {
  const B = JSON.parse(fs.readFileSync(arq, "utf8")), D = B.dados || (B.redis && B.redis.dados) || {};
  let cmds = [], n = 0, campos = 0;
  const vai = async (force) => { if (cmds.length && (force || cmds.length >= 50)) { await pipe(cmds); cmds = []; } };
  for (const [k, { tipo, v }] of Object.entries(D)) {
    if (v == null) continue; n++;
    if (tipo === "hash") { const ents = Object.entries(v); campos += ents.length;
      if (soFaltando) for (const [f, x] of ents) { cmds.push(["HSETNX", k, f, String(x)]); await vai(); }
      else for (let i = 0; i < ents.length; i += 100) { cmds.push(["HSET", k, ...ents.slice(i, i + 100).flatMap(([f, x]) => [f, String(x)])]); await vai(); } }
    else if (tipo === "string") { cmds.push(soFaltando ? ["SET", k, String(v), "NX"] : ["SET", k, String(v)]); }
    else if (tipo === "set" && v.length) { cmds.push(["SADD", k, ...v.map(String)]); }
    else if (tipo === "list" && v.length && !soFaltando) { cmds.push(["DEL", k]); cmds.push(["RPUSH", k, ...v.map(String)]); }
    await vai();
  }
  await vai(true);
  const conf = await pipe([["DBSIZE"], ["HLEN", "usuarios"], ["HLEN", "diana:autos"]]);
  console.log(`restaurado: ${n} chaves, ${campos} campos de hash · no banco agora: ${conf[0].result} chaves, usuarios=${conf[1].result}, diana:autos=${conf[2].result}`);
})().catch(e => { console.error("ERRO:", e.message); process.exit(1); });

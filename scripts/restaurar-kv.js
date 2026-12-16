// Restaura um backup do Redis ({dados:{chave:{tipo,v}}}) na tabela public.kv_hash do Supabase (16/12/2026: dados do app saíram do Redis).
// Uso: node scripts/restaurar-kv.js "<pasta ou arquivo dados-do-app-redis.json>" [--so-faltando]
// --so-faltando: não sobrescreve campos que já existem (para juntar sem perder o que é mais novo).
const fs = require("fs"), path = require("path"), E = {};
for (const l of fs.readFileSync(path.join(__dirname, "../.env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) E[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
let arq = process.argv[2]; const soFaltando = process.argv.includes("--so-faltando");
if (!arq) { console.log("Uso: node scripts/restaurar-kv.js <backup> [--so-faltando]"); process.exit(1); }
if (fs.statSync(arq).isDirectory()) arq = path.join(arq, "dados-do-app-redis.json");
(async () => {
  const B = JSON.parse(fs.readFileSync(arq, "utf8")), D = B.dados || (B.redis && B.redis.dados) || {};
  const { Client } = require("pg"), c = new Client({ connectionString: process.env.SUPABASE_DB_URL || E.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await c.connect();
  await c.query("create table if not exists public.kv_hash (k text not null, f text not null, v text, em timestamptz not null default now(), primary key (k, f)); alter table public.kv_hash enable row level security; revoke all on public.kv_hash from anon, authenticated;");
  let ks = [], fs2 = [], vs = [], n = 0, chaves = 0;
  const vai = async () => { if (!ks.length) return; await c.query(`insert into public.kv_hash (k, f, v) select * from unnest($1::text[], $2::text[], $3::text[]) on conflict (k, f) ${soFaltando ? "do nothing" : "do update set v = excluded.v, em = now()"}`, [ks, fs2, vs]); ks = []; fs2 = []; vs = []; };
  for (const [k, o] of Object.entries(D)) { if (!o || o.tipo !== "hash" || !o.v) { if (o && o.v != null) console.log("pulei (não é hash):", k, o.tipo); continue; } chaves++;
    for (const [f, v] of Object.entries(o.v)) { ks.push(k); fs2.push(f); vs.push(v == null ? "" : String(v)); n++; if (ks.length >= 300) await vai(); } }
  await vai();
  const t = (await c.query("select count(distinct k)::int k, count(*)::int n from public.kv_hash")).rows[0];
  console.log(`ok: ${chaves} chaves / ${n} campos do backup (${B.em || "?"}). Na tabela agora: ${t.k} chaves, ${t.n} campos.`); await c.end();
})().catch(e => { console.error("ERRO:", e.message); process.exit(1); });

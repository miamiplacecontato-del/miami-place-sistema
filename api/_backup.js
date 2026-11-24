// Cópia de segurança do banco próprio: todas as tabelas, compactada e CRIPTOGRAFADA (AES-256-GCM), guardada no Vercel Blob.
// A chave vem do servidor (BACKUP_KEY, senão APP_PASSWORD): quem pegar o arquivo sem a chave não consegue ler. Ficam as 30 mais novas.
const crypto = require("crypto"), zlib = require("zlib"), { Client } = require("pg");
const SCHEMAS = ["public", "mf_bruto"], PASTA = "backup/", GUARDA = 30;
const chave = () => crypto.createHash("sha256").update("miami-backup-v1:" + String(process.env.BACKUP_KEY || process.env.APP_PASSWORD || "")).digest();
function cifra(buf) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", chave(), iv), dados = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([Buffer.from("MPBK1"), iv, c.getAuthTag(), dados]); }
function decifra(buf) { if (buf.slice(0, 5).toString() !== "MPBK1") throw new Error("Arquivo não é uma cópia do Miami Phone"); const iv = buf.slice(5, 17), tag = buf.slice(17, 33), d = crypto.createDecipheriv("aes-256-gcm", chave(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(buf.slice(33)), d.final()]); }
// lê o banco inteiro: {feito, tabelas: {"schema.tabela": {colunas, linhas}}}
async function exporta() {
  const k = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } }); await k.connect();
  try {
    await k.query("begin transaction read only");
    const T = (await k.query("select table_schema s, table_name t from information_schema.tables where table_type='BASE TABLE' and table_schema = any($1) order by 1,2", [SCHEMAS])).rows, out = { feito: new Date().toISOString(), tabelas: {} };
    for (const { s, t } of T) { const r = await k.query(`select * from "${s}"."${t}"`); out.tabelas[s + "." + t] = { colunas: r.fields.map(f => f.name), linhas: r.rows.map(x => r.fields.map(f => x[f.name])) }; }
    await k.query("commit"); return out;
  } finally { await k.end(); }
}
// também copia o Redis (logins, automações, configurações) — antes só o Supabase entrava no backup diário
async function exportaRedis() {
  const db = require("./_lib").store(); if (!db || !db.todas) return null; const out = { em: new Date().toISOString(), dados: {} };
  for (const k of await db.todas()) { const t = await db.tipo(k);
    out.dados[k] = { tipo: t, v: t === "hash" ? await db.hgetall(k) : t === "string" ? await db.get(k) : t === "set" ? await db.smembers(k) : t === "list" ? await db.lrange(k) : null }; }
  return out;
}
async function faz() {
  if (process.env.MOCK_MCP) return { pulou: "teste" };
  if (!process.env.SUPABASE_DB_URL || !process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Falta o banco ou o armazenamento (Blob) no servidor");
  const { put, list, del } = require("@vercel/blob"), d = await exporta(); try { d.redis = await exportaRedis(); } catch (e) { d.redis = { erro: String(e.message || e) }; } const cru = Buffer.from(JSON.stringify(d)), arq = cifra(zlib.gzipSync(cru, { level: 9 }));
  const nome = PASTA + d.feito.slice(0, 19).replace(/[:T]/g, "-") + "-" + crypto.randomBytes(8).toString("hex") + ".mpbk";
  const b = await put(nome, arq, { access: "public", contentType: "application/octet-stream", addRandomSuffix: false });
  const L = (await list({ prefix: PASTA, limit: 1000 })).blobs.sort((a, c) => String(c.uploadedAt).localeCompare(String(a.uploadedAt))), velhos = L.slice(GUARDA).map(x => x.url); if (velhos.length) await del(velhos);
  const linhas = Object.values(d.tabelas).reduce((s, t) => s + t.linhas.length, 0);
  return { ok: true, em: d.feito, tabelas: Object.keys(d.tabelas).length, linhas, tamanho: arq.length, url: b.url, guardadas: Math.min(L.length, GUARDA) };
}
// abre uma cópia (para conferir ou voltar)
async function abre(url) { const r = await fetch(url); if (!r.ok) throw new Error("Não baixei a cópia: " + r.status); return JSON.parse(zlib.gunzipSync(decifra(Buffer.from(await r.arrayBuffer()))).toString()); }
async function lista() { const { list } = require("@vercel/blob"); return (await list({ prefix: PASTA, limit: 1000 })).blobs.sort((a, c) => String(c.uploadedAt).localeCompare(String(a.uploadedAt))).map(x => ({ em: x.uploadedAt, tamanho: x.size, url: x.url })); }
module.exports = { exportaRedis, faz, abre, lista, exporta, cifra, decifra };

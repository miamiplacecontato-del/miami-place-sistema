// Banco de documentos JSON por caminho ("coleção/documento"), no mesmo formato do artefato do claude.ai.
// GET ?path=config/main          → um documento
// GET ?collection=processos      → todos os documentos da coleção
// GET ?export=1                  → tudo (backup)
// POST {op:"set"|"update"|"delete", path, data} · {op:"add", collection, data}
const crypto = require("crypto");
const { send, readBody, requireAuth, store } = require("./_lib");

const SEG = /^(?!\.+$)[A-Za-z0-9_\-.~:@+]{1,200}$/;
function split(path) {
  const p = String(path || "").split("/");
  if (p.length !== 2 || !p.every(s => SEG.test(s))) return null;
  return { key: "c:" + p[0], id: p[1] };
}
const okColl = c => SEG.test(String(c || ""));

module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  {
    const L = require("./_lib"), q = new URL(req.url || "/", "http://x").searchParams, vend = await L.ehVendApp(req);
    if (q.get("export") && await L.soDono(req, res)) return;
    if (vend) {
      const col = req.method === "GET" ? String(q.get("collection") || q.get("path") || "").split("/")[0] : null;
      if (req.method === "GET" && !/^(config|fidelidade|fidelidade_tipos)$/.test(col)) return send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } });
      if (req.method !== "GET") { const bb = await readBody(req).catch(() => ({})); req.body = bb; const c2 = String(bb.collection || bb.path || "").split("/")[0]; if (!/^(fidelidade)$/.test(c2)) return send(res, 403, { error: { code: "so_gerente", message: "Não liberado para o vendedor." } }); }
    }
  }
  const db = store();
  if (!db) return send(res, 500, { error: { code: "not_configured", message: "Banco não configurado (conecte o Upstash Redis no projeto da Vercel)." } });
  try {
    if (req.method === "GET") {
      const q = new URL(req.url, "http://x").searchParams;
      if (q.get("export")) {
        const out = {};
        for (const k of await db.keys()) {
          if (!k.startsWith("c:")) continue;
          const all = await db.hgetall(k);
          for (const [id, v] of Object.entries(all)) out[k.slice(2) + "/" + id] = JSON.parse(v);
        }
        return send(res, 200, { docs: out });
      }
      if (q.get("collection") != null) {
        const c = q.get("collection");
        if (!okColl(c)) return send(res, 400, { error: { code: "bad_path", message: "Coleção inválida" } });
        const all = await db.hgetall("c:" + c);
        return send(res, 200, { docs: Object.entries(all).map(([id, v]) => ({ id, data: JSON.parse(v) })) });
      }
      const p = split(q.get("path"));
      if (!p) return send(res, 400, { error: { code: "bad_path", message: "Caminho inválido" } });
      const v = await db.hget(p.key, p.id);
      return send(res, 200, { exists: v != null, data: v != null ? JSON.parse(v) : null });
    }
    if (req.method === "POST") {
      const b = await readBody(req);
      if (b.op === "add") {
        if (!okColl(b.collection)) return send(res, 400, { error: { code: "bad_path", message: "Coleção inválida" } });
        const id = Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
        await db.hset("c:" + b.collection, id, JSON.stringify(b.data || {}));
        return send(res, 200, { ok: true, id });
      }
      const p = split(b.path);
      if (!p) return send(res, 400, { error: { code: "bad_path", message: "Caminho inválido" } });
      if (b.op === "delete") { await db.hdel(p.key, p.id); return send(res, 200, { ok: true }); }
      if (b.op === "set" || b.op === "update") {
        if (!b.data || typeof b.data !== "object" || Array.isArray(b.data)) return send(res, 400, { error: { code: "bad_data", message: "data precisa ser um objeto" } });
        let data = b.data;
        if (b.op === "update") {
          const cur = await db.hget(p.key, p.id);
          data = Object.assign(cur ? JSON.parse(cur) : {}, b.data);
        }
        await db.hset(p.key, p.id, JSON.stringify(data));
        return send(res, 200, { ok: true });
      }
      return send(res, 400, { error: { code: "bad_op", message: "Operação inválida" } });
    }
    send(res, 405, { error: { code: "method", message: "Método não permitido" } });
  } catch (e) {
    send(res, 500, { error: { code: "db_error", message: e.message || String(e) } });
  }
};

/* Substitui o window.claude do claude.ai: as mesmas chamadas (mcp, db, user), agora falando com o backend próprio em /api. */
(function () {

  /* ---------- login ---------- */
  let loginP = null;
  function showLogin(msg) {
    if (loginP) return loginP;
    loginP = new Promise(resolve => {
      const el = document.createElement("div");
      el.id = "login";
      const nomeApp = /^sistema\./.test(location.hostname) || new URLSearchParams(location.search).has("mpsite") ? "Miami Phone" : "Gerência de Sucesso";
      el.innerHTML = `<style>
#login{position:fixed;inset:0;z-index:30;overflow:auto;background:linear-gradient(160deg,#f7f9ff 0%,#eef2fc 55%,#e6ecfa 100%);color:#0a1236;font-family:Poppins,system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;min-height:100%}
#login .lgcanto{position:absolute;top:-92px;left:-92px;width:190px;height:190px;border-radius:50%;background:linear-gradient(135deg,#050b2c,#0a1a5c);box-shadow:0 0 0 3px #2f6bf0;pointer-events:none}
#login .lgmeio{flex:1;width:100%;max-width:420px;margin:0 auto;box-sizing:border-box;padding:max(64px,calc(env(safe-area-inset-top) + 44px)) 22px 28px;display:flex;flex-direction:column;align-items:center;position:relative}
#login .lgloja{font-size:1.65rem;font-weight:400;letter-spacing:.3em;margin-right:-.3em;color:#0a1236;white-space:nowrap}
#login .lgfio{display:flex;align-items:center;gap:10px;width:230px;margin:10px 0}#login .lgfio i{flex:1;height:1px;background:linear-gradient(90deg,transparent,#0a1236)}#login .lgfio i:last-child{transform:scaleX(-1)}#login .lgfio b{width:7px;height:7px;border-radius:50%;background:#1f4fd8}
#login .lgpilula{border:1.5px solid #a9bdf0;background:#fff;color:#12308f;border-radius:99px;padding:8px 24px;font-size:.92rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase;box-shadow:0 6px 18px rgba(31,79,216,.12);text-align:center}
#login .lgtit{margin:34px 0 2px;font-size:3rem;line-height:1;font-weight:900;letter-spacing:-.02em;color:#0a0a0a;text-align:center}#login .lgsub{font-size:1.5rem;line-height:1.1;font-weight:900;color:#1540c4;text-align:center}
#login form{width:100%;margin-top:26px;background:#fff;border:1.5px solid #d6dff5;border-radius:18px;padding:18px;box-sizing:border-box;box-shadow:0 12px 34px rgba(16,40,120,.1)}
#login label{display:block;font-size:.76rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#0a1236}
#login input{display:block;width:100%;box-sizing:border-box;margin-top:7px;height:50px;padding:0 14px;font-size:16px;font-family:inherit;color:#0a1236!important;-webkit-text-fill-color:#0a1236;background:#f4f7ff!important;border:1.5px solid #c9d6f5!important;border-radius:12px!important;box-shadow:none!important;outline:0}#login input:focus{border-color:#1f4fd8!important;box-shadow:0 0 0 3px rgba(31,79,216,.15)!important}
#login .lgerr{min-height:20px;margin:8px 2px;font-size:.84rem;font-weight:600;color:#c62828}
#login button{display:block;width:100%;height:54px;border:0!important;border-radius:14px!important;font-family:inherit;font-size:1.06rem;font-weight:800;letter-spacing:.03em;color:#fff!important;-webkit-text-fill-color:#fff;background:linear-gradient(120deg,#050b2c 0%,#0a1f75 55%,#123cc0 100%)!important;box-shadow:0 10px 24px rgba(10,31,117,.32)!important;cursor:pointer}#login button:disabled{opacity:.6}
#login .lgrodape{background:#050b2c;color:#d8e2ff;display:flex;align-items:center;justify-content:center;gap:14px;padding:13px 16px calc(13px + env(safe-area-inset-bottom));font-size:.72rem;letter-spacing:.34em;text-transform:uppercase;white-space:nowrap}#login .lgrodape i{height:1px;width:60px;background:linear-gradient(90deg,transparent,#2f6bf0)}#login .lgrodape i:last-child{transform:scaleX(-1)}
</style><div class="lgcanto"></div><div class="lgmeio"><div class="lgloja">MIAMI PLACE</div><div class="lgfio"><i></i><b></b><i></i></div><div class="lgpilula">${nomeApp}</div>
<div class="lgtit">Entrar</div><div class="lgsub">no sistema</div>
<form><label for="lgPw">Senha</label><input id="lgPw" type="password" autocomplete="current-password" required><div id="lgCodBox" style="display:none;margin-top:14px"><label for="lgCod">Código do WhatsApp</label><input id="lgCod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 números"></div><div class="err lgerr" id="lgErr">${msg || ""}</div><button class="pri" type="submit">Entrar</button></form></div>
<div class="lgrodape"><i></i><span>Acesso restrito</span><i></i></div>`;
      document.body.appendChild(el);
      const f = el.querySelector("form");
      setTimeout(() => el.querySelector("#lgPw").focus(), 50);
      let nonce = null; // 17/12/2026: verificação em 2 etapas (código no WhatsApp do gerente)
      f.onsubmit = async e => {
        e.preventDefault();
        const b = f.querySelector("button"); b.disabled = true;
        try {
          const corpo = { senha: el.querySelector("#lgPw").value }; if (nonce) { corpo.nonce = nonce; corpo.codigo = el.querySelector("#lgCod").value; }
          const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.precisaCodigo) { nonce = j.nonce; el.querySelector("#lgCodBox").style.display = "block"; const er = el.querySelector("#lgErr"); er.style.color = "#1540c4"; er.textContent = j.mensagem || "Digite o código"; b.textContent = "Confirmar código"; b.disabled = false; setTimeout(() => el.querySelector("#lgCod").focus(), 50); return; }
          if (!r.ok && j.error && j.error.code === "codigo" && /venceu|Muitos/.test(j.error.message || "")) { nonce = null; el.querySelector("#lgCodBox").style.display = "none"; f.querySelector("button").textContent = "Entrar"; }
          el.querySelector("#lgErr").style.color = "";
          if (r.ok) { try { window.GS_PAPEL = j.papel || "gerente"; } catch (_) {} el.remove(); loginP = null; resolve(); return; }
          el.querySelector("#lgErr").textContent = (j.error && j.error.message) || "Não entrou";
        } catch (_) { el.querySelector("#lgErr").textContent = "Sem internet?"; }
        b.disabled = false;
      };
    });
    return loginP;
  }
  async function api(url, opts) {
    for (;;) {
      let r;
      try { r = await fetch(url, Object.assign({ credentials: "same-origin" }, opts)); }
      catch (_) { const e = new Error("Sem conexão com a internet"); e.code = "server_unavailable"; throw e; }
      if (r.status === 401) { await showLogin("Entre de novo para continuar."); continue; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error((j.error && j.error.message) || "Erro " + r.status); e.code = j.error && j.error.code; throw e; }
      return j;
    }
  }
  window.gsLogin = async function () {
    try {
      const r = await fetch("/api/auth", { credentials: "same-origin" });
      if (r.ok) { try { window.GS_PAPEL = (await r.clone().json()).papel || "gerente"; } catch (_) {} return; }
      if (r.status === 500) { const j = await r.json().catch(() => ({})); return showLogin((j.error && j.error.message) || "Servidor sem configuração"); }
    } catch (_) { return; } // sem internet: abre com o que tiver em cache
    return showLogin();
  };
  window.gsLogout = async function () { await fetch("/api/auth", { method: "DELETE" }); location.reload(); };

  /* ---------- cache das consultas (Cache Storage do navegador) ---------- */
  const CNAME = "gs-tools-v1";
  const ckey = (s, t, a) => "/__tool/" + encodeURIComponent(s + "|" + t + "|" + JSON.stringify(a || {}));
  async function cget(k) {
    try { const c = await caches.open(CNAME); const r = await c.match(k); return r ? await r.json() : null; } catch (_) { return null; }
  }
  async function cput(k, v) { try { const c = await caches.open(CNAME); await c.put(k, new Response(JSON.stringify(v))); } catch (_) {} }
  async function cdelTool(s, t) {
    try { const c = await caches.open(CNAME); const pre = "/__tool/" + encodeURIComponent(s + "|" + t + "|");
      for (const req of await c.keys()) if (new URL(req.url).pathname.startsWith(pre)) await c.delete(req); } catch (_) {}
  }

  /* ---------- mcp: chamadas no mesmo instante viram um único pedido ao backend ---------- */
  let queue = [], timer = null;
  function flush() {
    const batch = queue; queue = []; timer = null;
    for (let i = 0; i < batch.length; i += 30) {
      const part = batch.slice(i, i + 30);
      api("/api/tool", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ calls: part.map(c => ({ server: c.s, tool: c.t, args: c.a })) }) })
        .then(j => part.forEach((c, k) => { const r = j.results[k]; if (r && r.ok) c.ok(r.payload); else { const e = new Error((r && r.error && r.error.message) || "falha"); e.code = r && r.error && r.error.code; c.no(e); } }))
        .catch(e => part.forEach(c => c.no(e)));
    }
  }
  function rawCall(s, t, a) {
    return new Promise((ok, no) => { queue.push({ s, t, a, ok, no }); if (!timer) timer = setTimeout(flush, 25); });
  }
  const watchers = [];
  const mcp = {
    async callTool(s, t, a, o) {
      const cache = (o && o.cache) || {};
      const k = ckey(s, t, a);
      // só o que já está guardado no iPhone (para abrir na hora); sem nada guardado, avisa e não vai à internet
      if (cache.onlyCache) { const hit = await cget(k); if (hit) return { payload: hit.payload, cache: { storedAt: hit.at, guardado: true } }; const e = new Error("nada guardado"); e.code = "no_cache"; throw e; }
      if (!cache.refresh && cache.staleTime) {
        const hit = await cget(k);
        if (hit && Date.now() - hit.at < cache.staleTime) return { payload: hit.payload, cache: { storedAt: hit.at } };
      }
      const payload = await rawCall(s, t, a);
      const at = Date.now();
      if (cache.staleTime != null) cput(k, { at, payload });
      return { payload, cache: { storedAt: at } };
    },
    watchTool(s, t, a, cb, o) {
      const every = (o && o.refetchInterval) || 600000;
      const w = { s, t, run: null };
      w.run = async fresh => {
        try { cb({ type: "data", result: await mcp.callTool(s, t, a, { cache: { staleTime: fresh ? 0 : (o && o.cache && o.cache.staleTime) || 0 } }) }); }
        catch (e) { cb({ type: "error", error: e }); }
      };
      watchers.push(w);
      w.run(false);
      const id = setInterval(() => { if (document.visibilityState === "visible") w.run(true); }, every);
      return () => { clearInterval(id); watchers.splice(watchers.indexOf(w), 1); };
    },
    async invalidate(s, t) {
      await cdelTool(s, t);
      watchers.filter(w => w.s === s && w.t === t).forEach(w => w.run(true));
    }
  };

  /* ---------- db: imita a API de documentos do claude.ai, mas guarda tudo no próprio aparelho (IndexedDB) ----------
     Só o plano do dia vem do servidor: a automação das 8h47 grava lá, e o app copia para o aparelho. */
  let idbP = null;
  function idb() {
    if (idbP) return idbP;
    idbP = new Promise((ok, no) => {
      const r = indexedDB.open("gerencia", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("docs");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}
    return idbP;
  }
  async function tx(mode, fn) {
    const d = await idb();
    return new Promise((ok, no) => {
      const t = d.transaction("docs", mode), s = t.objectStore("docs");
      let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => ok(out); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    });
  }
  const lget = p => tx("readonly", s => s.get(p));
  const lput = (p, v) => tx("readwrite", s => s.put(v, p));
  const ldel = p => tx("readwrite", s => s.delete(p));
  async function lcoll(name) {
    const range = IDBKeyRange.bound(name + "/", name + "/￿");
    const [keys, vals] = await Promise.all([tx("readonly", s => s.getAllKeys(range)), tx("readonly", s => s.getAll(range))]);
    return keys.map((k, i) => ({ id: k.slice(name.length + 1), data: vals[i] }));
  }
  async function lall() {
    const [keys, vals] = await Promise.all([tx("readonly", s => s.getAllKeys()), tx("readonly", s => s.getAll())]);
    const out = {}; keys.forEach((k, i) => { out[k] = vals[i]; }); return out;
  }

  // Plano do dia: se o aparelho ainda não tem, busca o que a automação gravou no servidor.
  const planoTried = {};
  async function pullPlano(path) {
    if (planoTried[path] && Date.now() - planoTried[path] < 60000) return;
    planoTried[path] = Date.now();
    try {
      const j = await api("/api/db?path=" + encodeURIComponent(path));
      if (j.exists && (await lget(path)) === undefined) { await lput(path, j.data); notify(path); }
    } catch (_) {}
  }

  // Primeira abertura: traz metas, cobranças e plano que estavam salvos no artefato do claude.ai.
  let seedP = null;
  function seed() {
    if (seedP) return seedP;
    seedP = (async () => {
      try { if (localStorage.getItem("gsSeeded")) return; } catch (_) {}
      if (Object.keys(await lall()).length) return;
      try {
        const j = await api("/api/seed");
        for (const [p, v] of Object.entries(j.docs || {})) await lput(p, v);
        try { localStorage.setItem("gsSeeded", "1"); } catch (_) {}
      } catch (_) {}
    })();
    return seedP;
  }

  const listeners = new Set();
  function notify(path) {
    const coll = path.split("/")[0];
    listeners.forEach(l => { if (l.path === path || l.coll === coll) l.fire(); });
  }
  const clone = v => JSON.parse(JSON.stringify(v));
  function docRef(path) {
    const id = path.split("/")[1];
    return {
      id,
      async get() {
        await seed();
        const v = await lget(path);
        if (v === undefined && path.startsWith("plano/")) pullPlano(path);
        return { id, exists: v !== undefined, data: () => v };
      },
      async set(data) { await lput(path, clone(data)); notify(path); },
      async update(data) { const cur = (await lget(path)) || {}; await lput(path, Object.assign(cur, clone(data))); notify(path); },
      async delete() { await ldel(path); notify(path); },
      onSnapshot(cb, err) {
        const l = { path, fire: () => this.get().then(cb, err || (() => {})) };
        listeners.add(l); l.fire();
        return () => listeners.delete(l);
      }
    };
  }
  function collRef(name, ord, lim) {
    return {
      orderBy(field, dir) { return collRef(name, { field, dir: dir || "asc" }, lim); },
      limit(n) { return collRef(name, ord, n); },
      async get() {
        await seed();
        let docs = await lcoll(name);
        if (ord) docs.sort((a, b) => { const x = a.data[ord.field], y = b.data[ord.field]; const c = x < y ? -1 : x > y ? 1 : 0; return ord.dir === "desc" ? -c : c; });
        if (lim) docs = docs.slice(0, lim);
        return { docs: docs.map(d => ({ id: d.id, data: () => d.data })) };
      },
      async add(data) {
        const id = Date.now().toString(36) + Math.random().toString(16).slice(2, 10);
        await lput(name + "/" + id, clone(data));
        notify(name + "/" + id); return docRef(name + "/" + id);
      },
      onSnapshot(cb, err) {
        const l = { coll: name, fire: () => this.get().then(cb, err || (() => {})) };
        listeners.add(l); l.fire();
        return () => listeners.delete(l);
      }
    };
  }
  const db = { doc: docRef, collection: n => collRef(n) };
  // Volta ao app: confere de novo se o plano do dia já chegou.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") listeners.forEach(l => { if (l.path && l.path.startsWith("plano/")) l.fire(); }); });

  /* ---------- backup: baixar e restaurar tudo que está no aparelho ---------- */
  window.gsBackup = async function () {
    const blob = new Blob([JSON.stringify({ app: "gerencia", em: new Date().toISOString(), docs: await lall() }, null, 1)], { type: "application/json" });
    const name = "gerencia-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    const file = new File([blob], name, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  window.gsRestore = function () {
    return new Promise((ok, no) => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/json,.json";
      inp.onchange = async () => {
        try {
          const j = JSON.parse(await inp.files[0].text());
          if (!j || !j.docs || typeof j.docs !== "object") throw new Error("Arquivo não é um backup do app");
          await tx("readwrite", s => s.clear());
          for (const [p, v] of Object.entries(j.docs)) await lput(p, v);
          try { localStorage.setItem("gsSeeded", "1"); } catch (_) {}
          listeners.forEach(l => l.fire()); ok(Object.keys(j.docs).length);
        } catch (e) { no(e); }
      };
      inp.click();
    });
  };

  window.claude = {
    async use(name) {
      if (name === "mcp") return mcp;
      if (name === "db") return db;
      if (name === "user") return { id: async () => "paulo" };
      throw Object.assign(new Error("indisponível"), { code: "capability_disabled" });
    }
  };
})();

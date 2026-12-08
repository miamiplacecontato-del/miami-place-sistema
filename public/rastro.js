/* RASTREADOR (Paulo, 08/12/2026): todo erro de tela, chamada ao servidor que falhou, demora, travamento, tela branca e
   abertura do sistema, de QUALQUER aparelho (Mac, PC, iPhone, Android), vai para o banco (tabela public.rastro), com o
   aparelho, o navegador, quem estava logado e os últimos cliques antes do problema. Ver em DIANA › Rastreador.
   - Fica num arquivo separado do script principal: continua gravando mesmo se a tela inteira quebrar.
   - Escrito em JavaScript antigo (sem => nem ?.) de propósito: o Safari do iMac 2013 da loja tem de entender.
   - Nunca grava o que foi digitado (nem senha): só QUAL botão/campo foi usado. */
(function () {
  if (window.__rastro) return; window.__rastro = 1;
  var F = window.fetch ? window.fetch.bind(window) : null; if (!F) return;
  var Q = [], T = [], cont = {}, total = 0, MAX = 80, enviando = false, versao = "";
  var sessao = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  try { if (window.caches && caches.keys) caches.keys().then(function (k) { for (var i = 0; i < k.length; i++) { var m = /gs-shell-(v\d+)/.exec(k[i]); if (m) { versao = m[1]; break; } } }); } catch (_) {}

  function corta(s, n) { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n) + "…" : s; }
  function disp() {
    var u = navigator.userAgent || "", p = "Outro";
    if (/iPhone/.test(u)) p = "iPhone"; else if (/iPad/.test(u)) p = "iPad";
    else if (/Macintosh/.test(u)) p = navigator.maxTouchPoints > 1 ? "iPad" : "Mac";
    else if (/Android/.test(u)) p = "Android"; else if (/Windows/.test(u)) p = "Windows"; else if (/Linux/.test(u)) p = "Linux";
    var b = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "?";
    var v = (b === "Safari" ? /Version\/([\d.]+)/.exec(u) : /(?:Edg|OPR|Chrome|Firefox)\/([\d.]+)/.exec(u)) || [];
    var so = (/Mac OS X ([\d_.]+)/.exec(u) || /Windows NT ([\d.]+)/.exec(u) || /OS ([\d_]+) like/.exec(u) || /Android ([\d.]+)/.exec(u) || [])[1] || "";
    var pwa = false; try { pwa = !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches)); } catch (_) {}
    return { p: p, nav: b + " " + (v[1] || "").split(".").slice(0, 2).join("."), so: String(so).replace(/_/g, "."), tela: screen.width + "x" + screen.height, janela: innerWidth + "x" + innerHeight, app: pwa, online: navigator.onLine, ua: corta(u, 300) };
  }
  function onde() { return location.hostname.split(".")[0] + (location.hash || location.pathname); }
  function descreve(el) {
    try {
      if (!el || !el.tagName) return "?";
      var tg = el.tagName.toLowerCase(), s = tg; if (el.id) s += "#" + el.id;
      var a = el.attributes || []; for (var i = 0; i < a.length && i < 15; i++) if (/^data-/.test(a[i].name)) { s += "[" + a[i].name + (a[i].value ? "=" + corta(a[i].value, 30) : "") + "]"; break; }
      var t = /^(input|textarea|select)$/.test(tg) ? (el.getAttribute("placeholder") || el.getAttribute("aria-label") || el.name || el.type || "") : (el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || "");
      t = String(t).replace(/\s+/g, " ").trim(); if (t) s += ' "' + corta(t, 40) + '"';
      return s;
    } catch (_) { return "?"; }
  }
  function migalha(t) { T.push([Date.now(), corta(t, 160)]); if (T.length > 25) T.shift(); }
  function evento(tipo, msg, dados) {
    msg = corta(msg, 500); var k = tipo + "|" + msg; cont[k] = (cont[k] || 0) + 1;
    if (cont[k] > 3 || total >= MAX) return; total++;
    var e = { tipo: tipo, msg: msg, tela: corta(onde(), 200), em: new Date().toISOString(), dados: dados || {} };
    if (tipo !== "abriu") { var ag = Date.now(); e.dados.passos = T.slice(-15).map(function (x) { return "-" + Math.round((ag - x[0]) / 1000) + "s " + x[1]; }); }
    Q.push(e); setTimeout(envia, tipo === "abriu" ? 1500 : 800);
  }
  function envia(fechando) {
    if (!Q.length || (enviando && !fechando)) return;
    var b = JSON.stringify({ sessao: sessao, versao: versao, disp: disp(), ev: Q.splice(0, 40) });
    try {
      if (fechando && navigator.sendBeacon) { navigator.sendBeacon("/api/auth?rastro=1", new Blob([b], { type: "application/json" })); return; }
      enviando = true;
      F("/api/auth?rastro=1", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: b, keepalive: b.length < 60000 })
        .then(function () { enviando = false; if (Q.length) setTimeout(envia, 500); }, function () { enviando = false; });
    } catch (_) { enviando = false; }
  }
  window.rastreia = function (tipo, msg, dados) { evento(String(tipo || "aviso"), msg, dados); };

  // erros de JavaScript (inclusive os que derrubam a tela) e arquivo que não carregou
  window.addEventListener("error", function (ev) {
    var t = ev.target;
    if (t && t !== window && t.tagName) { if (t.tagName === "SCRIPT" || t.tagName === "LINK") evento("arquivo", "Não carregou " + t.tagName.toLowerCase() + ": " + corta(t.src || t.href, 200)); return; }
    evento("erro", ev.message || "Erro", { arquivo: corta(ev.filename, 200), linha: ev.lineno, coluna: ev.colno, pilha: corta(ev.error && ev.error.stack, 1500) });
  }, true);
  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev.reason; evento("erro", "Promessa sem tratamento: " + corta((r && r.message) || r, 300), { pilha: corta(r && r.stack, 1500) });
  });
  try {
    var ce = console.error;
    console.error = function () {
      try { var p = []; for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; p.push(a && a.message ? a.message : typeof a === "object" ? (function () { try { return JSON.stringify(a); } catch (_) { return String(a); } })() : String(a)); } evento("console", p.join(" ")); } catch (_) {}
      return ce.apply(console, arguments);
    };
  } catch (_) {}

  // chamadas ao servidor: as que falham, as que ficam sem resposta e as muito lentas
  window.fetch = function (url, op) {
    var u = String((url && url.url) || url), m = (op && op.method) || (url && url.method) || "GET", t0 = Date.now();
    var curto = u.replace(location.origin, "").replace(/([?&][^=&]+=)[^&]{20,}/g, "$1…"), opn = "";
    try { if (op && typeof op.body === "string" && op.body.length < 300000) { var mm = /"op"\s*:\s*"([^"]{1,40})"/.exec(op.body); if (mm) opn = " op=" + mm[1]; } } catch (_) {}
    var p = F(url, op);
    if (/rastro=1/.test(u)) return p;
    return p.then(function (r) {
      var ms = Date.now() - t0;
      if (!r.ok && r.status !== 401) {
        var nome = m + " " + corta(curto, 120) + opn + " → " + r.status;
        try { r.clone().text().then(function (tx) { evento("api", nome, { ms: ms, resposta: corta(tx, 600) }); }, function () { evento("api", nome, { ms: ms }); }); } catch (_) { evento("api", nome, { ms: ms }); }
      } else if (ms > 15000) evento("lento", m + " " + corta(curto, 120) + opn + " demorou " + Math.round(ms / 1000) + "s", { ms: ms });
      return r;
    }, function (er) {
      if (!(er && er.name === "AbortError")) evento("api", m + " " + corta(curto, 120) + opn + " → sem resposta: " + corta((er && er.message) || er, 150), { ms: Date.now() - t0, online: navigator.onLine });
      throw er;
    });
  };

  // o caminho até o problema: cliques, campos usados (sem o conteúdo) e troca de tela
  document.addEventListener("click", function (e) { var el = e.target && e.target.closest ? (e.target.closest("button,a,[role=button],[data-ddnav],input,select,label") || e.target) : e.target; migalha("clique " + descreve(el)); }, true);
  document.addEventListener("change", function (e) { var el = e.target; if (el && el.type !== "password") migalha("mudou " + descreve(el)); }, true);
  window.addEventListener("hashchange", function () { migalha("tela " + location.hash); });

  // tela travada (o JavaScript ficou ocupado) — ignora o computador dormindo
  var ult = Date.now();
  setInterval(function () { var a = Date.now(), g = a - ult - 1000; ult = a; if (g > 4000 && g < 120000 && document.visibilityState === "visible") evento("travou", "A tela ficou travada " + Math.round(g / 1000) + "s", {}); }, 1000);
  // tela branca: 12 s depois de abrir, nada desenhado e sem tela de login
  setTimeout(function () { var mn = document.getElementById("main"); if (mn && !mn.children.length && !String(mn.textContent || "").trim() && !document.getElementById("login")) evento("tela branca", "A tela ficou em branco 12s depois de abrir", {}); }, 12000);
  // cada abertura (para ver quem usa o quê e em qual aparelho)
  setTimeout(function () { evento("abriu", "Abriu " + location.hostname.split(".")[0], { veio: corta(document.referrer, 100) }); }, 2500);
  // fechando a aba: manda o que faltou
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") envia(true); });
  window.addEventListener("pagehide", function () { envia(true); });
})();

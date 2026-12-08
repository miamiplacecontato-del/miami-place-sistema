/* COMPATIBILIDADE COM SAFARI ANTIGO (Paulo, 08/12/2026 — "a DIANA no Mac está dando bug").
   O iMac 2013 da loja (macOS Catalina, Safari 14/15) não entende o seletor CSS :has(). Quando o navegador não entende,
   uma regra como "html:has(body.chatcheio),body.chatcheio{...}" é jogada fora INTEIRA — inclusive a parte que ele entende.
   Aqui: os :has() conhecidos viram classes (pf-…) que este arquivo mantém em dia; os outros saem da lista sem levar o resto.
   Navegador novo (que entende :has) não faz nada. JavaScript antigo de propósito. */
(function () {
  var ok = false; try { ok = CSS.supports("selector(:has(*))"); } catch (_) {}
  if (ok) return;
  var MAPA = [
    [/html\.mpcrm:has\(body:not\(\.chatcheio\)\)/g, "html.mpcrm.pf-semcheio"],
    [/html:has\(body\.chatcheio\)/g, "html.pf-chatcheio"],
    [/html:has\(\.dshell\)/g, "html.pf-dshell"],
    [/body:has\(\.c3\)/g, "body.pf-c3"],
    [/header:has\(\.dbusca\)/g, "header.pf-busca"],
    [/header:has\(#dTopAbas\)/g, "header.pf-topabas"],
    [/#dianaConteudo:has\(>?\s*\.c3\)/g, "#dianaConteudo.pf-c3"]
  ];
  // "a:has(x),b,c" → "b,c" (vírgula só conta fora de parênteses); se não sobrar nada, um seletor que nunca casa
  function semHas(lista) {
    var partes = [], d = 0, ini = 0;
    for (var i = 0; i < lista.length; i++) { var c = lista.charAt(i); if (c === "(") d++; else if (c === ")") d--; else if (c === "," && d === 0) { partes.push(lista.slice(ini, i)); ini = i + 1; } }
    partes.push(lista.slice(ini));
    var fica = partes.filter(function (p) { return p.indexOf(":has(") < 0; });
    return fica.length ? fica.join(",") : ".pf-nunca";
  }
  function troca(css) {
    for (var i = 0; i < MAPA.length; i++) css = css.replace(MAPA[i][0], MAPA[i][1]);
    if (css.indexOf(":has(") < 0) return css;
    return css.replace(/(^|[{};])([^{};@]*:has\([^{};]*)\{/g, function (_, a, sel) { return a + semHas(sel) + "{"; });
  }
  function arruma(st) { var t = st.textContent; if (t && t.indexOf(":has(") >= 0) { var n = troca(t); if (n !== t) st.textContent = n; } }
  function tg(el, c, on) { if (el && el.classList.contains(c) !== on) el.classList.toggle(c, on); }
  function classes() {
    var h = document.documentElement, b = document.body; if (!b) return;
    var cheio = b.classList.contains("chatcheio"), c3 = !!document.querySelector(".c3"), dc = document.getElementById("dianaConteudo");
    tg(h, "pf-chatcheio", cheio); tg(h, "pf-semcheio", !cheio); tg(h, "pf-dshell", !!document.querySelector(".dshell")); tg(b, "pf-c3", c3);
    if (dc) tg(dc, "pf-c3", !!dc.querySelector(".c3"));
    var hs = document.getElementsByTagName("header");
    for (var i = 0; i < hs.length; i++) { tg(hs[i], "pf-busca", !!hs[i].querySelector(".dbusca")); tg(hs[i], "pf-topabas", !!hs[i].querySelector("#dTopAbas")); }
  }
  var st0 = document.getElementsByTagName("style"); for (var i = 0; i < st0.length; i++) arruma(st0[i]);
  var marcado = false;
  function agenda() { if (marcado) return; marcado = true; (window.requestAnimationFrame || setTimeout)(function () { marcado = false; classes(); }); }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.target && m.target.tagName === "STYLE") arruma(m.target);
      for (var j = 0; j < m.addedNodes.length; j++) { var n = m.addedNodes[j]; if (n.tagName === "STYLE") arruma(n); else if (n.querySelectorAll) { var s = n.querySelectorAll("style"); for (var k = 0; k < s.length; k++) arruma(s[k]); } }
    }
    agenda();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  classes();
})();

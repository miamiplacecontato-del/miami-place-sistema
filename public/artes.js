/* Gerador de artes e etiquetas da Miami Place (regras do PDF "Prompt das Artes e Etiquetas").
   Desenha tudo no próprio aparelho (canvas), sem depender de IA:
   - "troca": arte azul clean (valor normal, ficha técnica)
   - "primeiro": arte café/areia "Seu primeiro iPhone" (Pix + total no cartão)
   - "capa": capa/papel de parede da promoção (sem preço)
   - "etiqueta": etiqueta cinza 766x413, montada em PDF A4 (6,4 x 3,5 cm, uma embaixo da outra)
   Fotos: biblioteca no servidor (modelo + cor -> PNG recortado). */
(function () {
  "use strict";
  const W = 1080, H = 1920, ESC = 2; // desenha em 1080x1920 e exporta em 2x (2160x3840)
  const SPECS = {
    "11": ["12MP", "6,1", "1792 X 828", "A13 BIONIC"], "11 PRO": ["12MP", "5,8", "2436 X 1125", "A13 BIONIC"], "11 PRO MAX": ["12MP", "6,5", "2688 X 1242", "A13 BIONIC"],
    "12 MINI": ["12MP", "5,4", "2340 X 1080", "A14 BIONIC"], "12": ["12MP", "6,1", "2532 X 1170", "A14 BIONIC"], "12 PRO": ["12MP", "6,1", "2532 X 1170", "A14 BIONIC"], "12 PRO MAX": ["12MP", "6,7", "2778 X 1284", "A14 BIONIC"],
    "13": ["12MP", "6,1", "2532 X 1170", "A15 BIONIC"], "13 MINI": ["12MP", "5,4", "2340 X 1080", "A15 BIONIC"], "13 PRO": ["12MP", "6,1", "2532 X 1170", "A15 BIONIC"], "13 PRO MAX": ["12MP", "6,7", "2778 X 1284", "A15 BIONIC"],
    "14": ["12MP", "6,1", "2532 X 1170", "A15 BIONIC"], "14 PLUS": ["12MP", "6,7", "2778 X 1284", "A15 BIONIC"], "14 PRO": ["48MP/12MP", "6,1", "2556 X 1179", "A16 BIONIC"], "14 PRO MAX": ["48MP/12MP", "6,7", "2796 X 1290", "A16 BIONIC"],
    "15": ["48MP/12MP", "6,1", "2556 X 1179", "A16 BIONIC"], "15 PLUS": ["48MP/12MP", "6,7", "2796 X 1290", "A16 BIONIC"], "15 PRO": ["48MP/12MP", "6,1", "2556 X 1179", "A17 PRO"], "15 PRO MAX": ["48MP/12MP", "6,7", "2796 X 1290", "A17 PRO"],
    "16E": ["48MP", "6,1", "2532 X 1170", "A18"], "16": ["48MP/12MP", "6,1", "2556 X 1179", "A18"], "16 PLUS": ["48MP/12MP", "6,7", "2796 X 1290", "A18"], "16 PRO": ["48MP/12MP", "6,3", "2622 X 1206", "A18 PRO"], "16 PRO MAX": ["48MP/12MP", "6,9", "2868 X 1320", "A18 PRO"],
    "17": ["48MP/48MP", "6,3", "2622 X 1206", "A19"], "17 AIR": ["48MP", "6,5", "2736 X 1260", "A19 PRO"], "AIR": ["48MP", "6,5", "2736 X 1260", "A19 PRO"], "17 PRO": ["48MP/48MP", "6,3", "2622 X 1206", "A19 PRO"], "17 PRO MAX": ["48MP/48MP", "6,9", "2868 X 1320", "A19 PRO"], "18 PRO": ["48MP", "6,3", "2622 X 1206", "A20 PRO"], "18 PRO MAX": ["48MP", "6,9", "2868 X 1320", "A20 PRO"]
  };
  const up = t => String(t || "").toUpperCase().replace(/\s+/g, " ").trim();
  const semAc = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  // "IPHONE 16 PRO MAX" -> "16 PRO MAX"
  const nucleo = m => semAc(m).replace(/^APPLE\s+/, "").replace(/^IPHONE\s*/, "").trim();
  const SPECS_OUTROS = {
    "IPAD 10": ["12MP", "10,9", "2360 X 1640", "A14 BIONIC"], "IPAD 11": ["12MP", "11", "2360 X 1640", "A16"], "IPAD A16": ["12MP", "11", "2360 X 1640", "A16"],
    "IPAD MINI 6": ["12MP", "8,3", "2266 X 1488", "A15 BIONIC"], "IPAD MINI 7": ["12MP", "8,3", "2266 X 1488", "A17 PRO"], "IPAD MINI A17": ["12MP", "8,3", "2266 X 1488", "A17 PRO"],
    "IPAD AIR M2 11": ["12MP", "11", "2360 X 1640", "M2"], "IPAD AIR M2 13": ["12MP", "13", "2732 X 2048", "M2"], "IPAD AIR M3 11": ["12MP", "11", "2360 X 1640", "M3"], "IPAD AIR M3 13": ["12MP", "13", "2732 X 2048", "M3"], "IPAD AIR M4 11": ["12MP", "11", "2360 X 1640", "M4"], "IPAD AIR M4 13": ["12MP", "13", "2732 X 2048", "M4"],
    "IPAD PRO M4 11": ["12MP", "11", "2420 X 1668", "M4"], "IPAD PRO M4 13": ["12MP", "13", "2752 X 2064", "M4"], "IPAD PRO M5 11": ["12MP", "11", "2420 X 1668", "M5"], "IPAD PRO M5 13": ["12MP", "13", "2752 X 2064", "M5"]
  };
  const specDe = m => { const k = nucleo(m); if (SPECS[k]) return SPECS[k]; const n = " " + semAc(m).replace(/["”]/g, "").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ") + " "; let melhor = null; for (const key of Object.keys(SPECS_OUTROS)) if (n.includes(" " + key + " ") && (!melhor || key.length > melhor.length)) melhor = key; return melhor ? SPECS_OUTROS[melhor] : null; };
  const ehIphone = m => /^(APPLE\s+)?IPHONE\b/.test(semAc(m));
  const brl = (v, cent = true) => "R$ " + (+v || 0).toLocaleString("pt-BR", { minimumFractionDigits: cent ? 2 : 0, maximumFractionDigits: cent ? 2 : 0 });
  const parcela = t => Math.round((+t || 0) / 12 * 100) / 100;
  const pctDesc = (normal, x) => normal ? Math.round((normal - x) / normal * 100) : 0;

  // ---------- fontes ----------
  let fontesOk = null;
  function fontes() {
    if (fontesOk) return fontesOk;
    let css = document.getElementById("artesFontes"); const cssOk = new Promise(ok => { if (css && css.sheet) return ok(); if (!css) { css = document.createElement("link"); css.id = "artesFontes"; css.rel = "stylesheet"; css.href = "https://fonts.googleapis.com/css2?family=Anton&family=Montserrat:wght@400;500;600;700;800;900&family=Poppins:wght@400;600;700;800&display=swap"; document.head.appendChild(css); } css.addEventListener("load", ok); css.addEventListener("error", ok); setTimeout(ok, 5000); });
    const L = ["400 40px Anton", "500 40px Montserrat", "600 40px Montserrat", "700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat", "400 40px Poppins", "600 40px Poppins", "700 40px Poppins", "800 40px Poppins"];
    // espera a folha de estilos chegar e baixa cada peso de fonte (sem isso o canvas desenha com a fonte de reserva)
    fontesOk = (async () => { await cssOk; try { await Promise.race([Promise.all(L.map(f => document.fonts.load(f, "AÉ12"))), new Promise(r => setTimeout(r, 8000))]); } catch (_) {} await document.fonts.ready; })();
    return fontesOk;
  }

  // ---------- utilitários de desenho ----------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  // texto com espaçamento entre letras (funciona em qualquer navegador)
  function txtEsp(c, t, x, y, esp, alinha) {
    t = String(t); const ws = [...t].map(ch => c.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0) + esp * (t.length - 1);
    let px = alinha === "center" ? x - tot / 2 : alinha === "right" ? x - tot : x; const al = c.textAlign; c.textAlign = "left";
    [...t].forEach((ch, i) => { c.fillText(ch, px, y); px += ws[i] + esp; }); c.textAlign = al; return tot;
  }
  function ajusta(c, t, fonte, tam, maxW) { let s = tam; c.font = fonte.replace("#", s); while (c.measureText(t).width > maxW && s > 10) { s -= 2; c.font = fonte.replace("#", s); } return s; }
  const APPLE = new Path2D("M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701");
  function apple(c, cx, cy, tam, cor) { c.save(); c.translate(cx - tam / 2, cy - tam / 2); c.scale(tam / 24, tam / 24); c.fillStyle = cor; c.fill(APPLE); c.restore(); }
  function sombra(c, cor, blur, oy) { c.shadowColor = cor; c.shadowBlur = blur; c.shadowOffsetX = 0; c.shadowOffsetY = oy || 0; }
  function semSombra(c) { c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0; }
  // ícones simples (linhas)
  const IC = {
    celular(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .09; rr(c, x - s * .28, y - s * .45, s * .56, s * .9, s * .1); c.stroke(); c.beginPath(); c.moveTo(x - s * .07, y - s * .36); c.lineTo(x + s * .07, y - s * .36); c.stroke(); },
    chip(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .08; rr(c, x - s * .32, y - s * .38, s * .64, s * .76, s * .1); c.stroke(); rr(c, x - s * .18, y - s * .02, s * .36, s * .22, s * .04); c.stroke(); for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * s * .1, y - s * .38); c.lineTo(x + i * s * .1, y - s * .25); c.stroke(); } },
    bateria(c, x, y, s, cor, nivel) { c.strokeStyle = cor; c.lineWidth = s * .08; rr(c, x - s * .5, y - s * .26, s * .92, s * .52, s * .1); c.stroke(); c.fillStyle = cor; rr(c, x + s * .45, y - s * .1, s * .08, s * .2, s * .03); c.fill(); c.fillStyle = "#4da3ff"; rr(c, x - s * .43, y - s * .19, s * .78 * Math.max(.05, Math.min(1, nivel == null ? 1 : nivel)), s * .38, s * .06); c.fill(); },
    camera(c, x, y, s, cor) { c.fillStyle = cor; c.beginPath(); c.arc(x, y, s * .45, 0, 7); c.fill(); c.fillStyle = "#fff"; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; c.beginPath(); c.moveTo(x, y); c.arc(x, y, s * .36, a, a + .55); c.closePath(); c.fill(); } c.fillStyle = cor; c.beginPath(); c.arc(x, y, s * .14, 0, 7); c.fill(); },
    tela(c, x, y, s, cor) { IC.celular(c, x, y, s, cor); },
    barras(c, x, y, s, cor) { c.fillStyle = cor; let px = x - s * .5; const L = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2]; L.forEach((w, i) => { if (i % 2 === 0) c.fillRect(px, y - s * .35, w * s * .025, s * .55); px += w * s * .025 + s * .018; }); c.font = `500 ${s * .14}px Montserrat`; c.textAlign = "center"; c.fillText("0123 4567", x, y + s * .38); },
    processador(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .07; rr(c, x - s * .25, y - s * .25, s * .5, s * .5, s * .05); c.stroke(); c.strokeRect(x - s * .12, y - s * .12, s * .24, s * .24); for (let i = -1; i <= 1; i++) for (const d of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { c.beginPath(); const ox = d[0] ? d[0] * s * .25 : i * s * .14, oy = d[1] ? d[1] * s * .25 : i * s * .14; c.moveTo(x + ox, y + oy); c.lineTo(x + ox + d[0] * s * .12, y + oy + d[1] * s * .12); c.stroke(); } },
    setas(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .13; c.lineCap = "round"; c.beginPath(); c.arc(x, y, s * .36, Math.PI * 1.1, Math.PI * 1.85); c.stroke(); c.beginPath(); c.arc(x, y, s * .36, Math.PI * .1, Math.PI * .85); c.stroke(); c.lineCap = "butt"; c.fillStyle = cor; const p = (a, d) => { const px = x + Math.cos(a) * s * .36, py = y + Math.sin(a) * s * .36; c.beginPath(); c.moveTo(px + Math.cos(a + d) * s * .2, py + Math.sin(a + d) * s * .2); c.lineTo(px + Math.cos(a + Math.PI / 2) * s * .14, py + Math.sin(a + Math.PI / 2) * s * .14); c.lineTo(px - Math.cos(a + Math.PI / 2) * s * .14, py - Math.sin(a + Math.PI / 2) * s * .14); c.fill(); }; p(Math.PI * 1.85, 0); p(Math.PI * .85, 0); },
    medalha(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .07; c.beginPath(); c.arc(x, y - s * .12, s * .3, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x - s * .13, y - s * .12); c.lineTo(x - s * .03, y - s * .02); c.lineTo(x + s * .15, y - s * .22); c.stroke(); c.beginPath(); c.moveTo(x - s * .18, y + s * .12); c.lineTo(x - s * .26, y + s * .45); c.lineTo(x - s * .12, y + s * .38); c.lineTo(x - s * .04, y + s * .48); c.lineTo(x, y + s * .2); c.lineTo(x + s * .04, y + s * .48); c.lineTo(x + s * .12, y + s * .38); c.lineTo(x + s * .26, y + s * .45); c.lineTo(x + s * .18, y + s * .12); c.stroke(); },
    escudo(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .08; c.beginPath(); c.moveTo(x, y - s * .42); c.lineTo(x + s * .34, y - s * .28); c.quadraticCurveTo(x + s * .34, y + s * .25, x, y + s * .44); c.quadraticCurveTo(x - s * .34, y + s * .25, x - s * .34, y - s * .28); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(x - s * .14, y); c.lineTo(x - s * .03, y + s * .11); c.lineTo(x + s * .16, y - s * .1); c.stroke(); },
    caixa(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .08; c.beginPath(); c.moveTo(x, y - s * .38); c.lineTo(x + s * .36, y - s * .2); c.lineTo(x + s * .36, y + s * .22); c.lineTo(x, y + s * .4); c.lineTo(x - s * .36, y + s * .22); c.lineTo(x - s * .36, y - s * .2); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(x - s * .36, y - s * .2); c.lineTo(x, y - s * .02); c.lineTo(x + s * .36, y - s * .2); c.moveTo(x, y - s * .02); c.lineTo(x, y + s * .4); c.stroke(); },
    regua(c, x, y, s, cor) { c.strokeStyle = cor; c.lineWidth = s * .08; c.strokeRect(x - s * .42, y - s * .14, s * .84, s * .28); for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(x + i * s * .11, y - s * .14); c.lineTo(x + i * s * .11, y - s * (i % 2 ? .02 : -.04)); c.stroke(); } }
  };
  // foto do iPhone: cabe na caixa, apoiada embaixo, com sombra
  function foto(c, img, x, y, w, h) {
    if (!img) { c.save(); c.globalAlpha = .5; c.fillStyle = "#c9d4f2"; rr(c, x + w * .28, y + h * .05, w * .44, h * .9, 40); c.fill(); c.globalAlpha = 1; c.fillStyle = "#6b7aa8"; c.font = "700 30px Montserrat"; c.textAlign = "center"; c.fillText("SEM FOTO", x + w / 2, y + h / 2); c.font = "500 22px Montserrat"; c.fillText("adicione na biblioteca", x + w / 2, y + h / 2 + 36); c.restore(); return; }
    const k = Math.min(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
    c.save(); sombra(c, "rgba(10,20,60,.25)", 40, 18); c.drawImage(img, x + (w - iw) / 2, y + h - ih, iw, ih); c.restore();
  }
  function pedestal(c, cx, cy, rx, ry, cores) {
    c.save(); sombra(c, "rgba(10,20,60,.18)", 30, 10); c.fillStyle = cores.topo; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.fill(); c.restore();
    c.fillStyle = cores.lado; c.beginPath(); c.ellipse(cx, cy + 14, rx, ry, 0, 0, Math.PI); c.fill();
    c.fillStyle = cores.topo; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.fill();
    c.strokeStyle = cores.filete; c.lineWidth = 5; c.beginPath(); c.ellipse(cx, cy + 16, rx - 4, ry, 0, Math.PI * .05, Math.PI * .95); c.stroke();
  }

  // ---------- ARTE 1: troca (azul clean) ----------
  function arteTroca(c, d, img) {
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#F7F8FC"); g.addColorStop(.5, "#EEF1F8"); g.addColorStop(1, "#F6F7FB"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    g = c.createRadialGradient(290, 760, 20, 290, 760, 460); g.addColorStop(0, "rgba(29,107,255,.13)"); g.addColorStop(1, "rgba(29,107,255,0)"); c.fillStyle = g; c.fillRect(0, 200, 760, 1100);
    // círculo do canto
    c.save(); sombra(c, "rgba(29,107,255,.8)", 40); c.fillStyle = "#01040F"; c.beginPath(); c.arc(-40, -70, 250, 0, 7); c.fill(); c.restore(); c.strokeStyle = "#1D6BFF"; c.lineWidth = 7; c.beginPath(); c.arc(-40, -70, 250, 0, 7); c.stroke();
    // topo
    c.fillStyle = "#0B1A3A"; c.font = "500 46px Montserrat"; txtEsp(c, "MIAMI PLACE", 540, 196, 15, "center");
    c.strokeStyle = "#0B1A3A"; c.lineWidth = 2; c.beginPath(); c.moveTo(398, 232); c.lineTo(505, 232); c.moveTo(575, 232); c.lineTo(682, 232); c.stroke(); apple(c, 540, 228, 30, "#0B1A3A");
    c.save(); sombra(c, "rgba(10,63,214,.18)", 16, 4); c.fillStyle = "#fff"; rr(c, 365, 248, 350, 64, 32); c.fill(); c.restore(); c.strokeStyle = "#5679e6"; c.lineWidth = 2.5; rr(c, 365, 248, 350, 64, 32); c.stroke();
    c.fillStyle = "#002B99"; c.font = "700 31px Montserrat"; txtEsp(c, d.lacrado ? "LACRADO" : "SEMI-NOVO", 540, 292, 9, "center");
    // foto + pedestal
    pedestal(c, 290, 1150, 255, 44, { topo: "#ffffff", lado: "#e3e8f4", filete: "#2f6bff" });
    foto(c, img, 30, 365, 520, 790);
    // modelo
    const n = nucleo(d.modelo), partes = n.match(/^(\S+)\s*(.*)$/) || [, n, ""];
    let l1 = "iPHONE" + (partes[2] ? " " + partes[1] : ""), l2 = partes[2] || partes[1];
    if (!d.iphone) { const w = up(d.modeloTxt).split(" "); l1 = w.slice(0, Math.min(2, w.length - 1) || 1).join(" ").replace(/^IPAD/, "iPAD"); l2 = w.slice(l1.split(" ").length).join(" ") || ""; }
    c.textAlign = "center"; c.fillStyle = "#111";
    ajusta(c, l1, "400 #px Anton", 132, 500); c.fillText(l1, 805, 510);
    const t2 = ajusta(c, l2, "400 #px Anton", 132, 500); g = c.createLinearGradient(0, 520, 0, 640); g.addColorStop(0, "#1C5CFF"); g.addColorStop(1, "#002B99"); c.fillStyle = g; c.fillText(l2, 805, 520 + t2 * .98);
    // cor e GB
    const linha = (y, ic, t) => { c.save(); sombra(c, "rgba(10,30,90,.16)", 14, 4); c.fillStyle = "#fff"; c.beginPath(); c.arc(625, y, 38, 0, 7); c.fill(); c.restore(); c.strokeStyle = "#dfe5f3"; c.lineWidth = 2; c.beginPath(); c.arc(625, y, 38, 0, 7); c.stroke(); IC[ic](c, 625, y, 44, "#0B1A3A"); c.fillStyle = "#0B1A3A"; c.textAlign = "left"; ajusta(c, t, "700 #px Montserrat", 29, 370); c.fillText(t, 684, y + 11); };
    linha(688, "celular", up(d.cor)); linha(792, "chip", semAc(d.gb).replace(/(\d)\s*GB/, "$1 GB"));
    // quadro da parcela (levemente inclinado)
    const p = parcela(d.total), pi = Math.floor(p), pc = String(Math.round((p - pi) * 100)).padStart(2, "0");
    c.save(); c.translate(808, 945); c.rotate(-.02);
    sombra(c, "rgba(10,30,90,.16)", 22, 6); c.fillStyle = "#fff"; rr(c, -255, -88, 510, 176, 24); c.fill(); semSombra(c); c.strokeStyle = "#C9D4F2"; c.lineWidth = 2; rr(c, -255, -88, 510, 176, 24); c.stroke();
    g = c.createLinearGradient(0, -78, 0, 78); g.addColorStop(0, "#0A3FD6"); g.addColorStop(1, "#002B99"); c.fillStyle = g; c.save(); c.transform(1, 0, -.06, 1, 0, 0); rr(c, -240, -76, 178, 152, 18); c.fill(); c.restore();
    c.fillStyle = "#fff"; c.textAlign = "left"; c.font = "800 25px Montserrat"; c.fillText("EM ATÉ", -222, -40); c.font = "400 104px Anton"; c.fillText("12X", -228, 64);
    c.fillStyle = "#002B99"; c.textAlign = "right"; c.font = "400 54px Anton"; const wc = c.measureText("," + pc).width; c.fillText("," + pc, 236, 20);
    c.font = "400 116px Anton"; const wi = c.measureText(String(pi)).width; c.fillText(String(pi), 236 - wc, 20); c.font = "400 46px Anton"; c.fillText("R$", 236 - wc - wi - 6, 20);
    c.fillStyle = "#0B1A3A"; c.font = "800 23px Montserrat"; c.fillText("SEM JUROS", 236, 68); c.restore();
    // valor total
    c.save(); sombra(c, "rgba(2,10,42,.35)", 22, 8); g = c.createLinearGradient(560, 0, 1050, 0); g.addColorStop(0, "#020A2A"); g.addColorStop(1, "#002B99"); c.fillStyle = g; rr(c, 562, 1050, 488, 122, 20); c.fill(); c.restore();
    c.fillStyle = "#9EC0FF"; c.textAlign = "left"; c.font = "800 24px Montserrat"; c.fillText("VALOR TOTAL:", 594, 1094); c.fillStyle = "#fff"; ajusta(c, brl(d.total), "900 #px Montserrat", 60, 430); c.fillText(brl(d.total), 592, 1152);
    // faixa NA TROCA
    c.save(); sombra(c, "rgba(10,30,90,.1)", 18, 4); c.fillStyle = "#fff"; rr(c, 58, 1286, 964, 130, 16); c.fill(); c.restore(); c.strokeStyle = "#dfe5f3"; c.lineWidth = 2; rr(c, 58, 1286, 964, 130, 16); c.stroke();
    c.font = "800 47px Montserrat"; const tA = "COM SEU iPHONE", wA = c.measureText(tA).width, tB = "NA TROCA", wB = c.measureText(tB).width + 36, tot = 70 + 22 + wA + 22 + wB, x0 = 540 - tot / 2;
    IC.setas(c, x0 + 35, 1351, 70, "#0A3FD6"); c.fillStyle = "#0B1A3A"; c.textAlign = "left"; c.fillText(tA, x0 + 92, 1368);
    g = c.createLinearGradient(0, 1318, 0, 1386); g.addColorStop(0, "#0A3FD6"); g.addColorStop(1, "#002B99"); c.fillStyle = g; rr(c, x0 + 92 + wA + 22, 1314, wB, 72, 10); c.fill(); c.fillStyle = "#fff"; c.fillText(tB, x0 + 92 + wA + 40, 1368);
    // ficha técnica
    const sp = d.spec || specDe(d.modelo) || ["", "", "", ""];
    c.save(); sombra(c, "rgba(10,30,90,.1)", 18, 4); c.fillStyle = "#fff"; rr(c, 42, 1440, 996, 266, 18); c.fill(); c.restore(); c.strokeStyle = "#dfe5f3"; c.lineWidth = 2; rr(c, 42, 1440, 996, 266, 18); c.stroke();
    c.strokeStyle = "#e6eaf4"; c.lineWidth = 2; c.beginPath(); c.moveTo(540, 1456); c.lineTo(540, 1690); c.moveTo(60, 1528); c.lineTo(1020, 1528); c.moveTo(60, 1616); c.lineTo(1020, 1616); c.stroke();
    const cel = (cx, cy, ic, linhas, tag) => { IC[ic](c, cx + 48, cy, 62, "#0B1A3A", ic === "bateria" ? (+d.bateria || 100) / 100 : null); c.fillStyle = "#0B1A3A"; c.textAlign = "left"; c.font = "800 19px Montserrat"; const y0 = cy - (linhas.length - 1) * 12 + 6; linhas.forEach((l, i) => c.fillText(l, cx + 112, y0 + i * 24));
      if (tag) { const w0 = c.measureText(linhas[0]).width; c.font = "800 14px Montserrat"; const wt = c.measureText(tag).width + 16; c.fillStyle = "#0A3FD6"; rr(c, cx + 122 + w0, y0 - 17, wt, 24, 6); c.fill(); c.fillStyle = "#fff"; c.fillText(tag, cx + 130 + w0, y0); } };
    const bat = d.troca === "bateria" ? "BATERIA TROCADA" : null, tel = d.troca === "tela" ? "TELA TROCADA" : d.troca === "telagen" ? "TELA GENUÍNA" : null;
    cel(58, 1484, "bateria", ["SAÚDE DA BATERIA", (d.bateria ? d.bateria + "%" : "—")], bat);
    cel(556, 1484, "chip", ["CAPACIDADE", semAc(d.gb).replace(/\s/g, "")]);
    cel(58, 1572, "camera", ["CÂMERA", sp[0]]);
    cel(556, 1572, "tela", ["TELA", (sp[1] ? sp[1] + " POLEGADAS" : ""), sp[2]].filter(Boolean), tel);
    cel(58, 1660, "barras", ["ACEITAMOS PAGAMENTOS EM", "PIX, DINHEIRO, DÉBITO E CRÉDITO"]);
    cel(556, 1660, "processador", ["PROCESSADOR", sp[3] ? "CHIP " + sp[3] : ""]);
    // garantia
    c.font = "900 68px Montserrat"; const wg = c.measureText("6 MESES").width, gx = 540 - (110 + wg) / 2;
    IC.medalha(c, gx + 40, 1782, 96, "#0B1A3A"); c.fillStyle = "#0B1A3A"; c.textAlign = "left"; c.fillText("6 MESES", gx + 100, 1790); c.fillStyle = "#0A3FD6"; c.font = "800 37px Montserrat"; c.fillText("DE GARANTIA", gx + 102, 1834);
    rodapeAzul(c);
  }
  function rodapeAzul(c) {
    const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#020A2A"); g.addColorStop(.5, "#002B99"); g.addColorStop(1, "#020A2A"); c.fillStyle = g; c.fillRect(0, H - 52, W, 52);
    c.fillStyle = "#fff"; c.font = "500 23px Montserrat"; const w = txtEsp(c, "ESTOQUE LIMITADO", 540, H - 18, 14, "center");
    c.strokeStyle = "#3d7bff"; c.lineWidth = 2; c.beginPath(); c.moveTo(120, H - 26); c.lineTo(540 - w / 2 - 30, H - 26); c.moveTo(540 + w / 2 + 30, H - 26); c.lineTo(W - 120, H - 26); c.stroke();
  }

  // ---------- ARTE 2: "Seu primeiro iPhone" (café/areia) ----------
  function selo(c, x, y, r, t1, t2) {
    c.save(); const g = c.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, "#9A6639"); g.addColorStop(1, "#5B3518"); c.fillStyle = g; c.beginPath();
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, rr2 = i % 2 ? r : r * .9; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } c.closePath(); c.fill();
    c.strokeStyle = "#E6CFB3"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * .74, 0, 7); c.stroke();
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = `900 ${r * .42}px Montserrat`; c.fillText(t1, x, y + r * .02); c.font = `800 ${r * .15}px Montserrat`; t2.split("\n").forEach((l, i) => c.fillText(l, x, y + r * .26 + i * r * .18)); c.restore();
  }
  function artePrimeiro(c, d, img) {
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#FCFAF7"); g.addColorStop(.5, "#F6EFE7"); g.addColorStop(1, "#FBF8F4"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    g = c.createRadialGradient(280, 980, 20, 280, 980, 460); g.addColorStop(0, "rgba(176,122,74,.16)"); g.addColorStop(1, "rgba(176,122,74,0)"); c.fillStyle = g; c.fillRect(0, 500, 800, 1000);
    const circ = (x, y, r) => { const gg = c.createLinearGradient(x - r, y - r, x + r, y + r); gg.addColorStop(0, "#9A6639"); gg.addColorStop(1, "#5B3518"); c.fillStyle = gg; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = "#E6CFB3"; c.lineWidth = 6; c.beginPath(); c.arc(x, y, r - 14, 0, 7); c.stroke(); };
    circ(-60, -80, 250); circ(W + 70, H + 60, 260);
    c.fillStyle = "#1B1714"; c.font = "500 46px Montserrat"; txtEsp(c, "MIAMI PLACE", 540, 150, 15, "center");
    g = c.createLinearGradient(330, 0, 750, 0); g.addColorStop(0, "rgba(176,122,74,0)"); g.addColorStop(.5, "#B07A4A"); g.addColorStop(1, "rgba(176,122,74,0)"); c.strokeStyle = g; c.lineWidth = 2; c.beginPath(); c.moveTo(330, 180); c.lineTo(750, 180); c.stroke();
    c.textAlign = "center"; c.fillStyle = "#1B1714"; c.font = "900 112px Montserrat"; c.fillText("SEU PRIMEIRO", 540, 320);
    g = c.createLinearGradient(0, 330, 0, 560); g.addColorStop(0, "#B27B4E"); g.addColorStop(.5, "#7D4A26"); g.addColorStop(1, "#4E2B12"); c.save(); sombra(c, "rgba(78,43,18,.25)", 18, 8); c.fillStyle = g; ajusta(c, "iPHONE", "900 #px Montserrat", 258, 960); c.fillText("iPHONE", 540, 545); c.restore();
    c.fillStyle = "#1B1714"; c.font = "500 37px Montserrat"; c.fillText("Sua conquista começa na Miami Place.", 540, 625);
    pedestal(c, 270, 1290, 235, 40, { topo: "#FFFDF9", lado: "#EADFD1", filete: "#B07A4A" }); foto(c, img, 30, 700, 480, 600);
    const X = 545; c.textAlign = "left"; c.fillStyle = "#1B1714"; ajusta(c, d.modeloTxt, "800 #px Montserrat", 50, 500); c.fillText(d.modeloTxt, X, 760);
    g = c.createLinearGradient(X, 0, X + 230, 0); g.addColorStop(0, "#8A5A34"); g.addColorStop(1, "#4A2A12"); c.fillStyle = g; rr(c, X, 785, 238, 52, 26); c.fill(); c.fillStyle = "#fff"; c.font = "700 24px Montserrat"; txtEsp(c, d.lacrado ? "LACRADO" : "SEMINOVO", X + 119, 820, 6, "center");
    const lin = (y, ic, t, extra) => { c.fillStyle = "#E6CFB3"; c.beginPath(); c.arc(X + 30, y, 30, 0, 7); c.fill(); IC[ic](c, X + 30, y, 34, "#4A2A12", ic === "bateria" ? (+d.bateria || 100) / 100 : null); c.fillStyle = "#1B1714"; c.textAlign = "left"; ajusta(c, t, "600 #px Montserrat", 29, 440); c.fillText(t, X + 76, y + 10); if (extra) { c.fillStyle = "#8A5A34"; c.font = "800 19px Montserrat"; c.fillText(extra, X + 76, y + 40); } };
    const tTela = d.troca === "tela" ? "TELA TROCADA • PEÇA NOVA" : d.troca === "telagen" ? "TELA TROCADA • ORIGINAL GENUÍNA" : null;
    lin(890, "celular", d.corTxt + " • " + d.gbTxt, tTela); lin(tTela ? 990 : 970, "bateria", "Saúde da bateria: " + (d.bateria ? d.bateria + "%" : "—"), d.troca === "bateria" ? "BATERIA TROCADA • PEÇA NOVA" : null);
    // cartões de preço
    const y1 = 1070, pPix = pctDesc(d.normal, d.pix), pCre = pctDesc(d.normal, d.total);
    c.save(); sombra(c, "rgba(74,42,18,.3)", 20, 6); g = c.createLinearGradient(X, y1, X + 500, y1 + 150); g.addColorStop(0, "#8A5A34"); g.addColorStop(1, "#4A2A12"); c.fillStyle = g; rr(c, X, y1, 500, 150, 22); c.fill(); c.restore();
    selo(c, X + 78, y1 + 75, 62, pPix + "%", "DE DESCONTO\nNO PIX"); c.fillStyle = "#fff"; c.textAlign = "left"; ajusta(c, brl(d.pix), "900 #px Montserrat", 56, 330); c.fillText(brl(d.pix), X + 160, y1 + 82); c.font = "600 24px Montserrat"; c.fillStyle = "#F1E7DC"; c.fillText("À vista no Pix", X + 162, y1 + 118);
    const y2 = y1 + 172; c.save(); sombra(c, "rgba(74,42,18,.12)", 16, 4); c.fillStyle = "#FBF6EF"; rr(c, X, y2, 500, 160, 22); c.fill(); c.restore(); c.strokeStyle = "#E6CFB3"; c.lineWidth = 3; rr(c, X, y2, 500, 160, 22); c.stroke();
    selo(c, X + 78, y2 + 80, 62, pCre + "%", "DE DESCONTO\nNO CRÉDITO"); c.fillStyle = "#5B3518"; c.textAlign = "left"; c.font = "600 22px Montserrat"; c.fillText("ou 12x de", X + 162, y2 + 46); ajusta(c, brl(parcela(d.total)), "900 #px Montserrat", 52, 320); c.fillStyle = "#4A2A12"; c.fillText(brl(parcela(d.total)), X + 160, y2 + 102); c.font = "600 21px Montserrat"; c.fillStyle = "#5B3518"; c.fillText("Total no cartão: " + brl(d.total), X + 162, y2 + 136);
    // garantias
    const gy = 1500; const gar = (x, ic, t) => { c.fillStyle = "#E6CFB3"; c.beginPath(); c.arc(x, gy, 34, 0, 7); c.fill(); IC[ic](c, x, gy, 40, "#4A2A12"); c.fillStyle = "#1B1714"; c.textAlign = "left"; c.font = "800 26px Montserrat"; c.fillText(t, x + 50, gy + 9); };
    gar(250, "escudo", "PRODUTO TESTADO"); c.strokeStyle = "#D8C3A8"; c.lineWidth = 2; c.beginPath(); c.moveTo(560, gy - 34); c.lineTo(560, gy + 34); c.stroke(); gar(620, "caixa", "ESTOQUE LIMITADO");
    c.save(); sombra(c, "rgba(74,42,18,.3)", 20, 6); g = c.createLinearGradient(80, 0, 1000, 0); g.addColorStop(0, "#8A5A34"); g.addColorStop(.5, "#5B3518"); g.addColorStop(1, "#4A2A12"); c.fillStyle = g; rr(c, 80, 1590, 920, 120, 60); c.fill(); c.restore();
    c.font = "800 42px Montserrat"; const wa = c.measureText("6 MESES ").width, wb = c.measureText("DE GARANTIA").width, tx = 540 - (70 + wa + wb) / 2; IC.escudo(c, tx + 26, 1650, 54, "#fff"); c.strokeStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.moveTo(tx + 62, 1622); c.lineTo(tx + 62, 1678); c.stroke();
    c.textAlign = "left"; c.fillStyle = "#fff"; c.fillText("6 MESES ", tx + 78, 1665); c.fillStyle = "#E6CFB3"; c.fillText("DE GARANTIA", tx + 78 + wa, 1665);
    c.fillStyle = "#5B3518"; c.textAlign = "center"; c.font = "500 26px Montserrat"; c.fillText("Oferta válida para compra sem aparelho de entrada.", 540, 1790);
  }

  // ---------- ARTE 3: capa da promoção (sem preço) ----------
  function arteCapa(c, d, img) {
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#F7F8FC"); g.addColorStop(1, "#EEF1F8"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const circ = (x, y, r) => { c.save(); sombra(c, "rgba(29,107,255,.8)", 40); c.fillStyle = "#01040F"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore(); c.strokeStyle = "#1D6BFF"; c.lineWidth = 7; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
    circ(-40, -70, 250); circ(W + 120, 1150, 230);
    c.fillStyle = "#0B1A3A"; c.font = "500 46px Montserrat"; txtEsp(c, "MIAMI PLACE", 540, 160, 15, "center");
    c.strokeStyle = "#0B1A3A"; c.lineWidth = 2; c.beginPath(); c.moveTo(398, 196); c.lineTo(505, 196); c.moveTo(575, 196); c.lineTo(682, 196); c.stroke(); apple(c, 540, 192, 30, "#0B1A3A");
    g = c.createLinearGradient(0, 214, 0, 276); g.addColorStop(0, "#0A3FD6"); g.addColorStop(1, "#002B99"); c.fillStyle = g; rr(c, 380, 214, 320, 62, 31); c.fill(); c.fillStyle = "#fff"; c.font = "700 30px Montserrat"; txtEsp(c, "PROMOÇÃO", 540, 256, 8, "center");
    c.textAlign = "center"; c.fillStyle = "#111"; c.font = "400 150px Anton"; c.fillText("SEU", 540, 470);
    g = c.createLinearGradient(0, 500, 0, 730); g.addColorStop(0, "#1C5CFF"); g.addColorStop(1, "#002B99"); c.fillStyle = g; ajusta(c, "PRIMEIRO", "400 #px Anton", 250, 1000); c.fillText("PRIMEIRO", 540, 735);
    c.fillStyle = "#111"; c.font = "400 250px Anton"; c.fillText("iPHONE", 540, 990);
    pedestal(c, 540, 1560, 300, 50, { topo: "#ffffff", lado: "#e3e8f4", filete: "#2f6bff" }); foto(c, img, 190, 1040, 700, 525);
    c.font = "800 40px Montserrat"; const tA = "SEMINOVOS COM", wA = c.measureText(tA).width, tB = "6 MESES DE GARANTIA", wB = c.measureText(tB).width + 40, x0 = 540 - (wA + 20 + wB) / 2;
    c.fillStyle = "#0B1A3A"; c.textAlign = "left"; c.fillText(tA, x0, 1720); g = c.createLinearGradient(0, 1676, 0, 1740); g.addColorStop(0, "#0A3FD6"); g.addColorStop(1, "#002B99"); c.fillStyle = g; rr(c, x0 + wA + 20, 1674, wB, 66, 10); c.fill(); c.fillStyle = "#fff"; c.fillText(tB, x0 + wA + 40, 1720);
    rodapeAzul(c);
  }

  // ---------- ETIQUETA (766 x 413) ----------
  function etiqueta(c, d) {
    const EW = 766, EH = 413; c.fillStyle = "#ececec"; c.fillRect(0, 0, EW, EH);
    c.save(); c.globalAlpha = .55; for (const [x, w] of [[120, 70], [300, 140], [560, 60]]) { const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.5, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w - 260, EH); c.lineTo(x - 260, EH); c.fill(); } c.restore();
    // mesmo desenho da etiqueta impressa da loja (modelo do Canva "IPHONES ETIQUETAS")
    const cz = "#545454"; c.fillStyle = cz; c.textAlign = "left"; ajusta(c, up(d.modeloTxt), "800 #px Poppins", 44, 460); c.fillText(up(d.modeloTxt), 16, 66);
    c.font = "400 38px Poppins"; c.fillText(d.estadoTxt || (d.lacrado ? "LACRADO" : "SEMINOVO"), 500, 68);
    c.fillStyle = cz; c.fillRect(15, 113, 388, 115); c.fillStyle = "#fff"; c.textAlign = "center"; ajusta(c, brl(d.total), "800 #px Poppins", 46, 360); c.fillText(brl(d.total), 209, 187);
    c.fillStyle = cz; ajusta(c, "12X " + brl(parcela(d.total)), "800 #px Poppins", 44, 400); c.fillText("12X " + brl(parcela(d.total)), 205, 296); c.font = "800 46px Poppins"; c.fillText("SEM JUROS", 207, 368);
    const sp = d.spec || specDe(d.modelo) || ["", "", "", ""], L = [["chip", semAc(d.gb).replace(/\s/g, "")], ["camera", String(sp[0] || "").split("/")[0]], ["regua", sp[1] ? sp[1] + " POLEGADAS" : ""], ["processador", sp[3] ? "CHIP " + sp[3].replace(/^CHIP\s+/i, "") : ""], ["celular", sp[2] ? sp[2] + " PIXELS" : ""]].filter(x => x[1]);
    L.forEach(([ic, t], i) => { const y = 137 + i * 38; IC[ic](c, 448, y - 9, 30, cz); c.fillStyle = cz; c.textAlign = "left"; ajusta(c, t, "800 #px Poppins", 26, 280); c.fillText(t, 478, y); });
  }

  // ---------- imagens ----------
  const cacheImg = {};
  function carregaImg(url) { if (!url) return Promise.resolve(null); if (cacheImg[url]) return cacheImg[url]; cacheImg[url] = new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; }); return cacheImg[url]; }
  async function render(tipo, d, fotoUrl) {
    await fontes(); const img = await carregaImg(fotoUrl);
    if (tipo === "etiqueta") { const cv = document.createElement("canvas"); cv.width = 766 * 3; cv.height = 413 * 3; const c = cv.getContext("2d"); c.scale(3, 3); etiqueta(c, d); return cv; }
    const cv = document.createElement("canvas"); cv.width = W * ESC; cv.height = H * ESC; const c = cv.getContext("2d"); c.scale(ESC, ESC); c.textBaseline = "alphabetic";
    (tipo === "primeiro" ? artePrimeiro : tipo === "capa" ? arteCapa : arteTroca)(c, d, img); return cv;
  }
  // dados prontos para desenhar, a partir do formulário
  function dados(f) {
    const nucleoM = nucleo(f.modelo), modeloTxt = ehIphone(f.modelo) || !/[A-Z]/i.test(String(f.modelo || "")) ? "iPhone " + nucleoM.toLowerCase().replace(/\b(pro|max|plus|mini|air)\b/g, s => s[0].toUpperCase() + s.slice(1)).replace(/\bcpo\b/, "CPO") : String(f.modelo || "").replace(/^APPLE\s+/i, "").trim();
    const cap = s => String(s || "").toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase());
    return { modelo: f.modelo, modeloTxt, cor: f.cor, corTxt: cap(f.cor), gb: f.gb, gbTxt: semAc(f.gb).replace(/(\d)\s*GB/, "$1 GB"), bateria: f.bateria, lacrado: f.estado === "LACRADO", estadoTxt: f.estado || "", iphone: ehIphone(f.modelo) || !/[A-Z]/i.test(String(f.modelo || "")), troca: f.troca || "",
      normal: +f.normal || 0, pix: +f.pix || 0, total: +(f.tipo === "troca" || f.tipo === "etiqueta" ? f.normal : f.total) || 0, spec: f.spec && f.spec.some(Boolean) ? f.spec : null };
  }
  window.ARTES = { render, dados, specDe, nucleo, semAc, parcela, pctDesc, brl, SPECS, fontes, carregaImg };
})();

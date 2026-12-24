/* Tela "Artes" (só gerente).
   Primeira tela: lista dos iPhones do estoque. Tocar num iPhone abre a tela DELE (arte de troca, Seu primeiro iPhone, etiqueta em PDF).
   Também: capa da promoção, folha com várias etiquetas e biblioteca de fotos (modelo + cor). Usa window.ARTES (artes.js). */
(function () {
  "use strict";
  const A = () => window.ARTES;
  const st = () => (S.art = S.art || { tela: "lista", tipo: "troca", f: { estado: "SEMINOVO", troca: "" }, fotos: null, est: null, q: "", prev: null, cv: null, etq: [], msg: "", capaFoto: "" });
  const pinta = () => { if (typeof MP_SITE !== "undefined" && MP_SITE && typeof mpPinta === "function") mpPinta(); else render(); window.scrollTo && window.scrollTo(0, 0); };
  const repinta = () => { if (typeof MP_SITE !== "undefined" && MP_SITE && typeof mpPinta === "function") mpPinta(); else render(); };
  const post = b => vnPost(b);
  async function fotosCarrega() { try { st().fotos = (await post({ op: "arteFotos" })).fotos || []; } catch (e) { st().fotos = []; st().msg = "Não carregou a biblioteca: " + e.message; } repinta(); }
  async function estCarrega() { try { const j = await trApi({ v: "estoque" }); st().est = (j.itens || []); } catch (e) { st().est = []; st().msg = "Não carregou o estoque: " + e.message; } repinta(); }
  const chaveDe = (modelo, cor) => A().nucleo(modelo) + "|" + A().semAc(cor);
  // cor "de verdade" para casar estoque com foto: tira TITÂNIO/MATTE/PROFUNDO e traduz o inglês (DESERT = DESERTO, SILVER = PRATA…)
  const COR_EN = { DESERT: "DESERTO", SILVER: "PRATA", BLACK: "PRETO", WHITE: "BRANCO", BLUE: "AZUL", GOLD: "DOURADO", PURPLE: "ROXO", STARLIGHT: "BRANCO", ESTELAR: "BRANCO", "MEIA NOITE": "MIDNIGHT", "MEIA-NOITE": "MIDNIGHT", GRAPHITE: "GRAFITE", PINK: "ROSA", GREEN: "VERDE", RED: "VERMELHO", YELLOW: "AMARELO", ORANGE: "LARANJA", GLACIER: "GLACIER", NATURAL: "NATURAL" };
  const canon = c => { let t = " " + A().semAc(c).replace(/[()]/g, " ") + " "; for (const w of ["TITANIO", "TITANIUM", "MATTE", "FOSCO", "PROFUNDO", "DEEP", "SPACE", "ESPACIAL", "COSMIC", "COSMICO", "SIERRA", "ALPINE", "ALPINO", "PRODUCT"]) t = t.split(" " + w + " ").join(" "); for (const [en, pt] of Object.entries(COR_EN)) t = t.split(" " + en + " ").join(" " + pt + " "); return t.split(" ").filter(Boolean).join(" "); };
  const fotoKey = (modelo, cor) => { const L = st().fotos || [], n = A().nucleo(modelo || ""), c = canon(cor || ""); const x = L.find(z => z.chave === chaveDe(modelo || "", cor || "")) || L.find(z => A().nucleo(z.modelo) === n && canon(z.cor) === c && c); return x ? x.url : null; };
  const fotoDe = f => fotoKey(f.modelo, f.cor);
  const nomeIt = x => ((x.modelo || x.descricao || "").replace(/^APPLE\s+/i, "") + " " + (x.memoria || "")).trim();
  // tipo do produto para os filtros da lista
  const catDe = x => { const t = A().semAc((x.tipo || "") + " " + (x.modelo || "") + " " + (x.descricao || "")); return /^IPHONE/.test(A().semAc(x.tipo)) ? "iphone" : /CAPA|PELICULA|CASE|CABO|CARREGADOR|ADAPTADOR|FONTE|SUPORTE|PULSEIRA|CAPINHA|BLINDAGEM|PROTETOR/.test(t) ? "acc" : /IPAD/.test(t) ? "ipad" : /APPLE ?WATCH|\bWATCH\b/.test(t) ? "watch" : /AIRPODS/.test(t) ? "airpods" : /MACBOOK|\bMAC\b|IMAC|MAC MINI/.test(t) ? "mac" : "acc"; };
  const CATS = [["todos", "Tudo"], ["iphone", "iPhone"], ["ipad", "iPad"], ["watch", "Watch"], ["airpods", "AirPods"], ["mac", "Mac"], ["acc", "Acessórios"], ["fora", "Não temos (tabela)"]];
  const ICONE = { iphone: "📱", ipad: "📲", watch: "⌚", airpods: "🎧", mac: "💻", acc: "🔌" };
  function abre(tela, extra) { const s = st(); s.tela = tela; s.prev = null; s.cv = null; Object.assign(s, extra || {}); try { history.pushState({ gsArte: tela }, "", location.hash); } catch (_) {} pinta(); }
  function fDe(x) { return escolhe(x, true); }
  function escolhe(x, soDados) {
    const s = st(), f = { estado: "SEMINOVO", troca: "" }; if (!soDados) s.f = f; f.id = x.id; f.modelo = (x.modelo || x.descricao || "").replace(/^APPLE\s+/i, ""); f.cor = x.cor || ""; f.gb = x.memoria || ""; f.bateria = x.bateria ? String(x.bateria).replace("%", "") : "";
    const cat = catDe(x); f.estado = /SEMI/i.test(x.estado || "") ? "SEMINOVO" : cat === "acc" ? "NOVO" : /NOVO|LACR/i.test(x.estado || "") || cat !== "iphone" ? "LACRADO" : "SEMINOVO"; if (cat !== "iphone" && s.tipo !== "etiqueta") s.tipo = "etiqueta"; f.normal = x.venda2 || x.venda || ""; f.pix = x.venda || ""; f.total = x.venda2 || x.venda || "";
    const sp = A().specDe(f.modelo); f.spec = sp ? sp.slice() : ["", "", "", ""]; if (soDados) return f; if (s.tipo === "capa") s.tipo = "troca"; s.livre = false; abre("det");
  }
  // ---------- iPhone que NÃO temos no estoque: preço da tabela VALORES IPHONE (24/12/2026, Paulo) ----------
  async function valCarregaArt() { const s = st(); s.valEm = Date.now(); try { const r = await fetch("/api/ads?op=valores", { credentials: "same-origin" }), j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || "erro " + r.status); s.val = j.itens || []; s.valErro = ""; autoPreco(true); } catch (e) { s.val = s.val || []; s.valErro = e.message; } repinta(); }
  // "SN - iPhone 17 Pro Max TB 1" → modelo "iPhone 17 Pro Max" + "1TB"
  const valLimpa = x => { const gb = A().semAc(x.gb).replace(/\s/g, ""), n = gb.replace(/\D/g, ""); let m = String(x.modelo || "").replace(/^SN\s*-\s*/i, "").replace(/\b(TB\s*\d|\d+\s*(GB|TB))\b/gi, " ").replace(/\b(ANATEL|USA)\b/gi, " "); if (n) m = m.replace(new RegExp("\\s" + n + "\\s*$"), " "); return { modelo: m.replace(/\s+/g, " ").trim(), gb }; };
  const valSemi = x => /SEMI/i.test(x.estado || ""), chaveVal = (m, gb, semi) => A().nucleo(m).replace(/^17 AIR/, "AIR") + "|" + A().semAc(gb).replace(/\s/g, "") + "|" + (semi ? "S" : "L");
  function valFora() { const s = st(); if (!s.est || !s.val) return [];
    const tem = new Set(s.est.filter(x => catDe(x) === "iphone" && (+x.quantidade || 0) > 0).map(x => chaveVal(x.modelo || x.descricao, x.memoria, valSemi(x))));
    return s.val.filter(x => /iphone/i.test(x.modelo || "") && +x.parcelado > 0 && !/ASIS/i.test(x.modelo)).map(x => ({ x, ...valLimpa(x) })).filter(v => !tem.has(chaveVal(v.modelo, v.gb, valSemi(v.x)))).sort((a, b) => a.modelo.localeCompare(b.modelo, "pt-BR", { numeric: true }) || a.gb.localeCompare(b.gb, "pt-BR", { numeric: true })); }
  const valData = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "sem data";
  function valHtml(v) { const velho = !v.x.data || (Date.now() - Date.parse(v.x.data + "T12:00:00-03:00")) / 864e5 > 3;
    return `<button type="button" class="artcard" data-artval="${esc(String(v.x.id))}"><span class="artth">📱</span><span class="arttx"><b>${esc(v.modelo + " " + v.gb)}</b><small>${valSemi(v.x) ? "seminovo" : "lacrado"} · não tem no estoque${/ANATEL/i.test(v.x.modelo) ? " · Anatel" : /\bUSA\b/i.test(v.x.modelo) ? " · USA" : ""}</small><small>${A().brl(v.x.parcelado)} em 12x · ${A().brl(v.x.avista)} à vista</small><small${velho ? ' class="c-bad"' : ""}>preço de ${valData(v.x.data)}${velho ? " · confira antes de imprimir" : ""}</small></span><span class="artseta">›</span></button>`; }
  function escolheVal(id) { const s = st(), v = valFora().find(z => String(z.x.id) === id); if (!v) return; const sp = A().specDe(v.modelo);
    s.f = { estado: valSemi(v.x) ? "SEMINOVO" : "LACRADO", troca: "", modelo: v.modelo, cor: "", gb: v.gb, bateria: "", valDia: valData(v.x.data), normal: v.x.parcelado, pix: v.x.avista, total: v.x.parcelado, spec: sp ? sp.slice() : ["", "", "", ""] };
    s.tipo = "etiqueta"; s.livre = false; abre("det"); }
  // "Produto fora do estoque": escolheu modelo + GB + estado → o preço vem da tabela sozinho. Preço digitado à mão não é trocado.
  function autoPreco(trocaEstado) {
    const s = st(), f = s.f; if (!s.livre || !/^(APPLE )?IPHONE/.test(A().semAc(f.modelo)) || f.precoMao) return;
    const limpa = () => { if (f.valDia) { f.valDia = ""; f.normal = f.pix = f.total = ""; } };
    if (!s.val || !f.gb) { limpa(); f.valMsg = f.gb ? "" : "Escolha o armazenamento para puxar o preço da tabela."; return; }
    const acha = semi => s.val.filter(x => /iphone/i.test(x.modelo || "") && +x.parcelado > 0 && !/ASIS/i.test(x.modelo)).filter(x => { const v = valLimpa(x); return valSemi(x) === semi && chaveVal(v.modelo, v.gb, semi) === chaveVal(f.modelo, f.gb, semi); }).sort((a, b) => /ANATEL|\bUSA\b/i.test(a.modelo) - /ANATEL|\bUSA\b/i.test(b.modelo) || String(b.data || "").localeCompare(String(a.data || "")))[0];
    const semi = f.estado === "SEMINOVO"; let x = acha(semi); if (!x && trocaEstado && (x = acha(!semi))) f.estado = semi ? "LACRADO" : "SEMINOVO";
    if (!x) { limpa(); f.valMsg = "Este modelo não está na tabela VALORES IPHONE como " + (semi ? "seminovo" : "lacrado") + ". Digite o preço."; return; }
    const velho = !x.data || (Date.now() - Date.parse(x.data + "T12:00:00-03:00")) / 864e5 > 3;
    f.normal = f.total = x.parcelado; f.pix = x.avista; f.valDia = valData(x.data); f.valMsg = "💰 Preço puxado da tabela (" + f.valDia + ")" + (velho ? ": está antigo, confira antes de imprimir" : "") + ".";
  }
  // ---------- arte automática: todo seminovo do estoque ganha a arte de troca, gerada aqui e guardada no servidor ----------
  const assinDe = x => [x.venda2 || x.venda, x.bateria, A().semAc(x.cor), A().semAc(x.memoria), A().semAc(x.modelo), fotoKey(x.modelo || x.descricao, x.cor) || "sem-foto"].join("|"); // a foto usada entra na assinatura: trocou a foto, a arte é refeita
  async function autoCarrega() { try { st().auto = (await post({ op: "arteAutoLista" })).itens || []; } catch (_) { st().auto = st().auto || []; } }
  const autoDe = id => (st().auto || []).find(a => String(a.id) === String(id));
  window.artesAutoGera = async function (max) {
    if (window._artAutoRodando) return; window._artAutoRodando = true; let feitas = 0;
    try {
      await A().fontes(); const [fj, ej] = await Promise.all([post({ op: "arteFotos" }), trApi({ v: "estoque", filtro: "iphone" })]); st().fotos = fj.fotos || []; await autoCarrega();
      const L = (ej.itens || []).filter(x => /SEMI/i.test(x.estado || "") && (+x.quantidade || 0) > 0);
      for (const x of L) {
        const a = autoDe(x.id), assin = assinDe(x); if (a && a.assin === assin) continue; if (feitas >= (max || 4)) break;
        const f = fDe(x), d = A().dados({ ...f, tipo: "troca" }), foto = fotoDe(f), cv = await A().render("troca", d, foto);
        const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.92)); // JPG alta qualidade: ~400 KB em vez de 3 MB
        blobCli = blobCli || await import("https://esm.sh/@vercel/blob@2.8.2/client");
        const up = await blobCli.upload("artes/auto/" + x.id + ".jpg", new File([blob], x.id + ".jpg", { type: "image/jpeg" }), { access: "public", handleUploadUrl: "/api/midia?op=blob", contentType: "image/jpeg" });
        await post({ op: "arteAutoSalva", id: x.id, url: up.url, modelo: f.modelo, cor: f.cor, gb: f.gb, bateria: f.bateria, preco: d.total, assin, temFoto: !!foto }); feitas++;
      }
      await autoCarrega();
    } catch (e) { console.warn("arte automática:", e.message); } finally { window._artAutoRodando = false; }
    if (feitas && S.art && (S.tab === "artes" || (typeof MP_SITE !== "undefined" && MP_SITE))) repinta();
    return feitas;
  };
  function telaProntas(s) {
    if (s.auto === undefined) { s.auto = null; autoCarrega().then(repinta); }
    const ids = new Set((s.est || []).map(x => String(x.id))), L = (s.auto || []).filter(a => !s.est || ids.has(String(a.id)));
    return `${volta}<div class="vh"><div><div class="eyebrow">Geradas sozinhas para os seminovos do estoque</div><h2>Artes prontas</h2></div></div>
    <div class="card small muted">Quando um iPhone seminovo entra no estoque (ou muda de preço, bateria ou cor), a arte de troca é feita sozinha com o app ou o site aberto. <button type="button" class="ghost sm" data-artautoja>Gerar agora</button></div>
    ${s.auto === null ? '<div class="card small muted">Buscando…</div>' : L.length ? `<div class="artprontas">${L.map(a => `<div class="artpronta"><img src="${esc(a.url)}" alt="" loading="lazy"><b>${esc((a.modelo + " " + a.gb).trim())}</b><small>${esc([a.cor, a.bateria ? "bateria " + a.bateria + "%" : "", a.preco ? A().brl(a.preco) : ""].filter(Boolean).join(" · "))}${a.temFoto ? "" : " · sem foto"}</small><div class="row" style="gap:6px;flex-wrap:wrap"><a class="pri sm" href="${esc(a.url)}" download="${esc((a.modelo + " " + a.cor + " " + a.gb).trim())}.jpg" target="_blank" rel="noopener">⬇️ Baixar</a><button type="button" class="ghost sm" data-artcompurl="${esc(a.url)}" data-artnome="${esc((a.modelo + " " + a.cor).trim())}">Compartilhar</button></div></div>`).join("")}</div>` : '<div class="card small muted">Nenhuma arte pronta ainda. Toque em "Gerar agora".</div>'}`;
  }
  // iPhone que NÃO está no estoque: escolhe modelo/GB/cor da lista e a ficha técnica vem sozinha
  const MODELOS_ARTE = ["iPhone 11", "iPhone 11 Pro", "iPhone 11 Pro Max", "iPhone 12 mini", "iPhone 12", "iPhone 12 Pro", "iPhone 12 Pro Max", "iPhone 13 mini", "iPhone 13", "iPhone 13 Pro", "iPhone 13 Pro Max", "iPhone 14", "iPhone 14 Plus", "iPhone 14 Pro", "iPhone 14 Pro Max", "iPhone 15", "iPhone 15 Plus", "iPhone 15 Pro", "iPhone 15 Pro Max", "iPhone 16e", "iPhone 16", "iPhone 16 Plus", "iPhone 16 Pro", "iPhone 16 Pro Max", "iPhone 17", "iPhone Air", "iPhone 17 Pro", "iPhone 17 Pro Max"], GBS_ARTE = ["64GB", "128GB", "256GB", "512GB", "1TB", "2TB"];
  function livre() { const s = st(); s.f = { estado: "SEMINOVO", troca: "", modelo: "", cor: "", gb: "", bateria: "", normal: "", pix: "", total: "", spec: ["", "", "", ""] }; if (s.tipo === "capa") s.tipo = "etiqueta"; s.livre = true; if (!s.valEm || Date.now() - s.valEm > 10 * 60000) valCarregaArt(); abre("det"); }
  addEventListener("popstate", () => { const s = S.art; if (!s || s.tela === "lista") return; const est = history.state || {}; if (!est.gsArte) { s.tela = "lista"; s.prev = null; s.cv = null; pinta(); } });
  const volta = `<button type="button" class="ghost sm" data-artvolta style="margin-bottom:10px">‹ Voltar ao estoque</button>`;
  const prevHtml = s => (s.gerando ? '<div class="small muted" style="margin-top:8px">Desenhando…</div>' : "") + (s.prev ? `<div class="artprev"><img src="${s.prev}" alt="Arte gerada"><div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="pri" data-artbaixa>⬇️ Baixar PNG</button><button type="button" class="ghost" data-artcomp>Compartilhar</button></div></div>` : "");
  // ---------- telas ----------
  // resultados da busca: atualizados sozinhos enquanto digita (o app não redesenha a tela com o campo em foco)
  function listaHtml(s) {
    const cat = s.cat || "todos", palavras = A().semAc(s.q).split(" ").filter(Boolean);
    if (!s.valEm || Date.now() - s.valEm > 10 * 60000) { s.valEm = Date.now(); setTimeout(valCarregaArt, 0); }
    // aparece na aba própria e, quando há busca, embaixo do que tem no estoque
    const fora = cat === "fora" || (palavras.length && (cat === "todos" || cat === "iphone")) ? valFora().filter(v => palavras.every(p => A().semAc(v.x.modelo + " " + v.modelo + " " + v.gb + " " + (valSemi(v.x) ? "SEMINOVO" : "LACRADO")).includes(p))) : [];
    const foraH = fora.length ? `<div class="small" style="margin-top:6px"><b>Não temos no estoque · preço da tabela VALORES IPHONE</b></div>` + fora.map(valHtml).join("") : "";
    if (cat === "fora") return foraH || `<div class="small muted">${s.valErro ? "Não abriu a tabela de valores: " + esc(s.valErro) : !s.val || !s.est ? "Buscando na tabela de valores…" : "Nada encontrado."}</div>`;
    const L = (s.est || []).filter(x => (cat === "todos" || catDe(x) === cat) && palavras.every(p => A().semAc([x.id, x.modelo, x.descricao, x.tipo, x.cor, x.memoria].join(" ")).includes(p)));
    if (s.est === undefined || s.est === null) return '<div class="small muted">Buscando no estoque…</div>';
    return L.slice(0, 120).map(x => { const fu = fotoKey(x.modelo || x.descricao, x.cor); return `<button type="button" class="artcard" data-artpick="${esc(String(x.id))}"><span class="artth">${fu ? `<img src="${esc(fu)}" alt="">` : ICONE[catDe(x)] || "📦"}</span><span class="arttx"><b>${esc(nomeIt(x))}</b><small>${esc([x.cor, /SEMI/i.test(x.estado || "") ? "seminovo" : x.estado ? "lacrado" : "", x.bateria ? "bateria " + String(x.bateria).replace("%", "") + "%" : "", catDe(x) === "acc" && x.quantidade ? x.quantidade + " un." : ""].filter(Boolean).join(" · "))}</small><small>${x.venda2 ? A().brl(x.venda2) + " em 12x" : ""}${x.venda ? (x.venda2 ? " · " : "") + A().brl(x.venda) + " à vista" : ""}</small></span>${autoDe(x.id) ? '<span class="artok" title="Arte pronta">✅</span>' : ""}<span class="artseta">›</span></button>`; }).join("") + foraH || '<div class="small muted">Nada encontrado.</div>';
  }
  function sugHtml(s) {
    const CAT = [...new Set([].concat(typeof CAT_ORC_IPH !== "undefined" ? CAT_ORC_IPH : [], typeof CAT_ORC !== "undefined" ? CAT_ORC : []))], pq = A().semAc(s.catq || "").split(" ").filter(Boolean);
    if (!pq.length) return "";
    return CAT.filter(n => pq.every(p => A().semAc(n).includes(p))).slice(0, 12).map(n => `<button type="button" data-artcatpick="${esc(n)}">${esc(n)}</button>`).join("") + `<button type="button" data-artcatpick="${esc(s.catq)}">Usar “${esc(s.catq)}”</button>`;
  }
  function telaLista(s) {
    const cat = s.cat || "todos";
    const conta = k => k === "fora" ? valFora().length || 1 : (s.est || []).filter(x => k === "todos" || catDe(x) === k).length;
    return `<div class="vh"><div><div class="eyebrow">Artes e etiquetas · sem depender de IA</div><h2>Produtos no estoque</h2></div></div>
    ${s.msg ? `<div class="card small c-bad">${esc(s.msg)}</div>` : ""}
    <div class="artatal"><button type="button" data-artlivre>➕<span>Produto fora do estoque</span></button><button type="button" data-artir="prontas">✅<span>Artes prontas${(s.auto || []).length ? " (" + (s.auto || []).length + ")" : ""}</span></button><button type="button" data-artir="capa">🖼️<span>Capa da promoção</span></button><button type="button" data-artir="folha">🏷️<span>Folha de etiquetas${s.etq.length ? " (" + s.etq.length + ")" : ""}</span></button>${typeof mpEhVendApp === "function" && mpEhVendApp() ? "" : `<button type="button" data-artir="bib">📚<span>Fotos (${(s.fotos || []).length})</span></button>`}</div>
    <input type="search" data-artq placeholder="🔎 Buscar: iPhone 15, iPad, AirPods, capa, código…" value="${esc(s.q)}" autocomplete="off" style="margin:10px 0">
    <div class="artcats">${CATS.filter(([k]) => k === "todos" || conta(k)).map(([k, n]) => `<button type="button" data-artcat="${k}" aria-pressed="${cat === k}">${n} <small>${conta(k)}</small></button>`).join("")}</div>
    <div class="artlista" id="artLista">${listaHtml(s)}</div>`;
  }
  function telaDet(s) {
    const f = s.f, foto = fotoDe(f), d = A().dados({ ...f, tipo: s.tipo }), p = A().parcela(d.total);
    const I = (k, lb, ex) => `<label class="f">${lb}<input data-artf="${k}" value="${esc(f[k] == null ? "" : String(f[k]))}" ${ex || ""}></label>`;
    const selM = `<label class="f">Modelo<select data-artf="modelo"><option value="">— escolha o iPhone —</option>${MODELOS_ARTE.map(n => `<option${A().nucleo(f.modelo) === A().nucleo(n) ? " selected" : ""}>${n}</option>`).join("")}</select></label>`, selG = `<label class="f">Armazenamento<select data-artf="gb"><option value="">—</option>${GBS_ARTE.map(n => `<option${A().semAc(f.gb).replace(/\s/g, "") === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
    // busca no catálogo (todos os iPhones + iPad, Mac, Watch, AirPods… da calculadora); dá para usar o que foi digitado
    const busca = `<label class="f" style="grid-column:1/-1">Produto<input type="search" data-artcatq placeholder="🔎 Digite: iPhone 15 Pro, iPad Air, AirPods, capa…" value="${esc(s.catq || "")}" autocomplete="off"></label><div class="artsug" id="artSug" style="grid-column:1/-1">${sugHtml(s)}</div>`;
    const topoLivre = s.livre ? `<div class="card"><h3>➕ Produto fora do estoque</h3><div class="small muted">Busque o produto: em iPhone e iPad a ficha técnica entra sozinha. Para acessório, só nome e preço.</div><div class="grid g2" style="margin-top:8px">${busca}${f.modelo ? `<div class="small" style="grid-column:1/-1">Escolhido: <b>${esc(f.modelo)}</b></div>` : ""}${selG}${I("cor", "Cor")}<label class="f">Estado<select data-artf="estado">${["SEMINOVO", "LACRADO", "NOVO"].map(e => `<option${f.estado === e ? " selected" : ""}>${e}</option>`).join("")}</select></label>${I("normal", "Preço (total em 12x)", 'inputmode="decimal"')}${I("bateria", "Saúde da bateria (%)", 'inputmode="numeric"')}</div>${f.valMsg ? `<div class="small" style="margin-top:8px"><b>${esc(f.valMsg)}</b></div>` : ""}${f.spec && f.spec.some(Boolean) ? `<div class="small" style="margin-top:6px">📋 ${esc(f.spec.filter(Boolean).join(" · "))}</div>` : ""}</div>` : "";
    return `${volta}<div class="vh"><div><div class="eyebrow">${s.livre ? "Fora do estoque" : f.valDia ? "Não temos no estoque · preço da tabela de " + esc(f.valDia) : "Código " + esc(String(f.id || "—"))} · ${esc(String(f.estado || "").toLowerCase())}</div><h2>${esc((f.modelo || "Escolha o iPhone") + " " + (f.gb || ""))}</h2><div class="small muted">${esc(f.cor)}${f.bateria ? " · bateria " + esc(f.bateria) + "%" : ""}</div></div></div>
    ${topoLivre}<div class="seg" style="margin-bottom:10px;flex-wrap:wrap">${[["troca", "🔵 Arte de troca"], ["primeiro", "🟤 Seu primeiro iPhone"], ["etiqueta", "🏷️ Etiqueta"]].map(([k, n]) => `<button type="button" data-arttipo="${k}" aria-pressed="${s.tipo === k}">${n}</button>`).join("")}</div>
    <div class="card">${s.tipo === "etiqueta" ? `<div class="small">Etiqueta 6,4 × 3,5 cm em folha A4 · total <b>${A().brl(d.total)}</b> · 12x de <b>${A().brl(p)}</b> sem juros</div>
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="pri" data-artetq1>📄 Gerar etiqueta (PDF)</button><button type="button" class="ghost" data-artetqadd>+ Pôr na folha com outras${s.etq.length ? " (" + s.etq.length + ")" : ""}</button></div>`
      : `<div class="small">${s.tipo === "primeiro" ? `Pix <b>${A().brl(d.pix)}</b> (${A().pctDesc(d.normal, d.pix)}% de desconto) · cartão <b>${A().brl(d.total)}</b> (${A().pctDesc(d.normal, d.total)}%) · 12x de ${A().brl(p)}` : `12x de <b>${A().brl(p)}</b> sem juros · total <b>${A().brl(d.total)}</b>`}</div>
      ${foto ? "" : `<div class="small c-bad" style="margin-top:6px">Sem foto de ${esc(f.modelo)} ${esc(f.cor)}: a arte sai com o espaço vazio. Adicione a foto abaixo.</div>`}
      <div class="row" style="gap:8px;margin-top:10px"><button type="button" class="pri" data-artgera>✨ Gerar arte</button></div>${prevHtml(s)}`}</div>
    <details class="card"${s.livre || f.modelo ? "" : " open"}><summary><b>✎ Conferir ou mudar os dados</b></summary><div class="grid g2" style="margin-top:8px">${I("modelo", "Modelo")}${I("cor", "Cor")}${I("gb", "Armazenamento (GB)")}${I("bateria", "Saúde da bateria (%)", 'inputmode="numeric"')}
      <label class="f">Estado<select data-artf="estado">${["SEMINOVO", "LACRADO", "NOVO"].map(e => `<option${f.estado === e ? " selected" : ""}>${e}</option>`).join("")}</select></label>
      <label class="f">Peça trocada<select data-artf="troca">${[["", "Nenhuma"], ["bateria", "Bateria trocada"], ["tela", "Tela trocada"], ["telagen", "Tela genuína Apple"]].map(([k, n]) => `<option value="${k}"${(f.troca || "") === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      ${I("normal", "Valor normal (cheio, 12x)", 'inputmode="decimal"')}${I("pix", "À vista no Pix (Seu primeiro iPhone)", 'inputmode="decimal"')}${I("total", "Total no cartão (Seu primeiro iPhone)", 'inputmode="decimal"')}
      ${["Câmera", "Tela (polegadas)", "Resolução", "Chip"].map((n, i) => `<label class="f">${n}<input data-artspec="${i}" value="${esc((f.spec || [])[i] || "")}"></label>`).join("")}</div></details>
    ${typeof mpEhVendApp === "function" && mpEhVendApp() ? "" : `<div class="card"><h3>📷 Foto deste modelo e cor</h3>${foto ? `<img src="${esc(foto)}" alt="" style="height:120px;border-radius:10px;background:#eef1f8;display:block;margin:6px 0">` : ""}
      <label class="ghost sm artup">📷 ${foto ? "Trocar a foto" : "Adicionar foto desta cor"}<input type="file" accept="image/*" data-artup hidden></label><label class="small artchk"><input type="checkbox" data-artfundo checked> Tirar o fundo branco da foto</label></div>`}`;
  }
  function telaCapa(s) {
    const L = s.fotos || [];
    return `${volta}<div class="vh"><div><div class="eyebrow">Sem preço · para fundo e capa de vídeo</div><h2>Capa da promoção</h2></div></div>
    <div class="card"><label class="f">Foto do iPhone na capa<select data-artcapafoto><option value="">Sem foto</option>${L.map(x => `<option value="${esc(x.url)}"${s.capaFoto === x.url ? " selected" : ""}>${esc(x.modelo + " · " + x.cor)}</option>`).join("")}</select></label>
      <div class="row" style="gap:8px;margin-top:10px"><button type="button" class="pri" data-artgera>✨ Gerar capa</button></div>${prevHtml(s)}</div>`;
  }
  function telaFolha(s) {
    return `${volta}<div class="vh"><div><div class="eyebrow">Várias etiquetas na mesma folha A4</div><h2>Folha de etiquetas</h2></div></div>
    <div class="card">${s.etq.length ? s.etq.map((e, i) => `<div class="row sp" style="padding:6px 0;border-bottom:1px solid rgba(127,127,160,.2)"><span>${i + 1}. ${esc(e.modeloTxt)} ${esc(e.gb || "")} · ${e.lacrado ? "lacrado" : "seminovo"} · ${A().brl(e.total)}</span><button type="button" class="ghost sm" data-artetqtira="${i}">✕</button></div>`).join("") : '<div class="small muted">Nenhuma etiqueta ainda. Abra um iPhone, toque em "Etiqueta" e em "+ Pôr na folha com outras".</div>'}
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="pri" data-artetqpdf ${s.etq.length ? "" : "disabled"}>📄 Gerar PDF A4 (${s.etq.length})</button>${s.etq.length ? '<button type="button" class="ghost sm" data-artetqlimpa>Limpar folha</button>' : ""}</div></div>`;
  }
  function telaBib(s) {
    return `${volta}<div class="vh"><div><div class="eyebrow">Uma foto por modelo e cor · vale para o app e o site</div><h2>Fotos dos iPhones</h2></div></div>
    <div class="card"><div class="artbib">${(s.fotos || []).map(x => `<div class="artbibit"><img src="${esc(x.url)}" alt=""><span>${esc(x.modelo)}<br><small>${esc(x.cor)}</small></span><button type="button" class="ghost sm" data-artfotoapaga="${esc(x.chave)}">Apagar</button></div>`).join("") || '<div class="small muted">Nenhuma foto ainda.</div>'}</div></div>
    <div class="card"><h3>Adicionar foto</h3><div class="small muted">PNG da frente + traseira. O fundo branco sai sozinho.</div><div class="grid g2" style="margin-top:8px"><label class="f">Modelo<input data-artbib="modelo" placeholder="ex.: 16 PRO MAX"></label><label class="f">Cor<input data-artbib="cor" placeholder="ex.: TITÂNIO DESERTO"></label></div>
      <label class="ghost sm artup">📷 Escolher foto e salvar<input type="file" accept="image/*" data-artupbib hidden></label></div>`;
  }
  window.artesTela = function () {
    const s = st(); if (!window.ARTES) return loadingCard("Abrindo o gerador…");
    if (s.fotos === null) { s.fotos = undefined; fotosCarrega(); } if (s.est === null) { s.est = undefined; estCarrega(); }
    if (s.auto === undefined && s.tela !== "prontas") { s.auto = null; autoCarrega().then(repinta); }
    return s.tela === "prontas" ? telaProntas(s) : s.tela === "det" ? telaDet(s) : s.tela === "capa" ? telaCapa(s) : s.tela === "folha" ? telaFolha(s) : s.tela === "bib" ? telaBib(s) : telaLista(s);
  };
  // ---------- foto: tirar fundo branco (só o que encosta na borda, para não furar iPhone branco) ----------
  async function semFundo(file) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d"); c.drawImage(img, 0, 0, w, h);
    const D = c.getImageData(0, 0, w, h), px = D.data, vis = new Uint8Array(w * h), pilha = [], claro = i => px[i * 4 + 3] < 20 || (px[i * 4] > 232 && px[i * 4 + 1] > 232 && px[i * 4 + 2] > 232 && Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) - Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < 18);
    for (let x = 0; x < w; x++) pilha.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) pilha.push(y * w, y * w + w - 1);
    while (pilha.length) { const i = pilha.pop(); if (vis[i] || !claro(i)) continue; vis[i] = 1; px[i * 4 + 3] = 0; const x = i % w, y = (i / w) | 0; if (x > 0) pilha.push(i - 1); if (x < w - 1) pilha.push(i + 1); if (y > 0) pilha.push(i - w); if (y < h - 1) pilha.push(i + w); }
    c.putImageData(D, 0, 0); return await new Promise(ok => cv.toBlob(ok, "image/png"));
  }
  async function sobeFoto(file, modelo, cor, tirarFundo) {
    if (!modelo || !cor) return alert("Coloque o modelo e a cor da foto.");
    toast("Enviando a foto…");
    try {
      const b = tirarFundo ? await semFundo(file) : file;
      blobCli = blobCli || await import("https://esm.sh/@vercel/blob@2.8.2/client");
      const up = await blobCli.upload("artes/fotos/" + A().semAc(modelo + " " + cor).toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png", new File([b], "foto.png", { type: "image/png" }), { access: "public", handleUploadUrl: "/api/midia?op=blob", contentType: "image/png" });
      st().fotos = (await post({ op: "arteFotoSalva", modelo, cor, url: up.url })).fotos || []; st().prev = null; toast("✓ Foto salva na biblioteca"); repinta();
    } catch (e) { alert("Não salvou a foto: " + e.message); }
  }
  async function etiquetasPdf(lista, nome) {
    toast("Gerando o PDF…");
    // tamanho fixo (igual à etiqueta impressa da loja): A4 em pé, etiqueta 64 x 35 mm, centralizada, 4 mm do topo, 4 mm entre elas
    try { await carregaLib(LIB_PDF, "jspdf"); const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait" }); let y = 4; const imgs = [];
      for (const d of lista) { if (y + 35 > 293) { doc.addPage(); y = 4; imgs.push(null); } const cv = await A().render("etiqueta", d, null), u = cv.toDataURL("image/png"); imgs.push(u); doc.addImage(u, "PNG", (210 - 64) / 2, y, 64, 35); y += 35 + 4; }
      await reciboEntrega(doc, nome, "Etiquetas de preço", { imprimir: () => imprimeEtiquetas(imgs) }); } catch (x) { alert("Não gerou o PDF: " + x.message); }
  }
  // Imprimir: página própria com o tamanho travado em mm (100%, sem "ajustar à página")
  function imprimeEtiquetas(imgs) {
    const pags = [[]]; imgs.forEach(u => { if (u === null) pags.push([]); else pags[pags.length - 1].push(u); });
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><style>@page{size:210mm 297mm;margin:0}*{margin:0;padding:0;box-sizing:border-box}html,body{width:210mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}.pg img{position:absolute;left:73mm;width:64mm;height:35mm}</style></head><body>${pags.filter(p => p.length).map(p => `<div class="pg">${p.map((u, i) => `<img src="${u}" style="top:${4 + i * 39}mm" alt="">`).join("")}</div>`).join("")}</body></html>`;
    let fr = document.getElementById("etqPrintFr"); if (fr) fr.remove(); fr = document.createElement("iframe"); fr.id = "etqPrintFr"; fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0"; document.body.appendChild(fr);
    const dd = fr.contentWindow.document; dd.open(); dd.write(html); dd.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (_) { const w = window.open("", "_blank"); if (w) { w.document.write(html); w.document.close(); w.print(); } } }, 500);
  }
  // ---------- eventos ----------
  document.addEventListener("input", e => { const t = e.target; if (!t || !t.closest || !S.art) return;
    if (t.matches("[data-artf]")) { S.art.f[t.dataset.artf] = t.value; S.art.prev = null; if (t.dataset.artf === "normal") { S.art.f.precoMao = !!t.value.trim(); S.art.f.valMsg = ""; } if (t.dataset.artf === "modelo") { const sp = A().specDe(t.value); if (sp) S.art.f.spec = sp.slice(); } }
    else if (t.matches("[data-artspec]")) { S.art.f.spec = S.art.f.spec || ["", "", "", ""]; S.art.f.spec[+t.dataset.artspec] = t.value; S.art.prev = null; }
    else if (t.matches("[data-artcatq]")) { S.art.catq = t.value; const el = document.getElementById("artSug"); if (el) el.innerHTML = sugHtml(S.art); }
    else if (t.matches("[data-artq]")) { S.art.q = t.value; const el = document.getElementById("artLista"); if (el) el.innerHTML = listaHtml(S.art); } }, true);
  document.addEventListener("change", e => { const t = e.target; if (!t || !t.closest || !S.art) return;
    if (t.matches("select[data-artf]")) { S.art.f[t.dataset.artf] = t.value; S.art.prev = null; if (t.dataset.artf === "modelo") { const sp = A().specDe(t.value); S.art.f.spec = sp ? sp.slice() : ["", "", "", ""]; } autoPreco(t.dataset.artf !== "estado"); t.blur(); repinta(); }
    else if (t.matches("[data-artcapafoto]")) { S.art.capaFoto = t.value; S.art.prev = null; }
    else if (t.matches("[data-artup]") && t.files[0]) sobeFoto(t.files[0], S.art.f.modelo, S.art.f.cor, !!(document.querySelector("[data-artfundo]") || {}).checked);
    else if (t.matches("[data-artupbib]") && t.files[0]) sobeFoto(t.files[0], (document.querySelector('[data-artbib="modelo"]') || {}).value, (document.querySelector('[data-artbib="cor"]') || {}).value, true); });
  document.addEventListener("click", async e => { const b = e.target.closest && e.target.closest("[data-artautoja],[data-artcompurl],[data-artcat],[data-artcatpick],[data-artvolta],[data-artlivre],[data-artir],[data-arttipo],[data-artpick],[data-artval],[data-artgera],[data-artbaixa],[data-artcomp],[data-artetq1],[data-artetqadd],[data-artetqpdf],[data-artetqlimpa],[data-artetqtira],[data-artfotoapaga]"); if (!b || !S.art) return; e.preventDefault();
    const s = S.art;
    if (b.hasAttribute("data-artautoja")) { b.disabled = true; b.textContent = "Gerando…"; const n = await window.artesAutoGera(20); toast(n ? "✓ " + n + " arte(s) nova(s)" : "Tudo em dia"); return repinta(); }
    if (b.dataset.artcompurl) { try { const r = await fetch(b.dataset.artcompurl), bl = await r.blob(), f = new File([bl], (b.dataset.artnome || "arte") + ".jpg", { type: bl.type || "image/jpeg" }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else window.open(b.dataset.artcompurl, "_blank"); } catch (_) {} return; }
    if (b.hasAttribute("data-artvolta")) { if (history.state && history.state.gsArte) history.back(); else { s.tela = "lista"; s.prev = null; pinta(); } return; }
    if (b.hasAttribute("data-artlivre")) { tique(); s.catq = ""; return livre(); }
    if (b.dataset.artcat) { s.cat = b.dataset.artcat; tique(); return repinta(); }
    if (b.dataset.artcatpick != null && b.hasAttribute("data-artcatpick")) { const nome = b.dataset.artcatpick.trim(), m = nome.match(/\s(\d+\s?(GB|TB))\b/i); s.f.modelo = m ? nome.replace(m[0], "").replace(/\s+/g, " ").trim() : nome; if (m) s.f.gb = m[1].replace(/\s/g, "").toUpperCase(); const sp = A().specDe(s.f.modelo); s.f.spec = sp ? sp.slice() : ["", "", "", ""]; if (!/^IPHONE/i.test(s.f.modelo)) { s.f.estado = /CAPA|PEL[IÍ]CULA|CABO|CARREGADOR|FONTE|ADAPTADOR/i.test(nome) ? "NOVO" : "LACRADO"; if (s.tipo !== "etiqueta") s.tipo = "etiqueta"; } s.f.precoMao = false; s.f.normal = s.f.pix = s.f.total = s.f.valDia = s.f.valMsg = ""; autoPreco(true); s.catq = ""; s.prev = null; tique(); return repinta(); }
    if (b.dataset.artir) return abre(b.dataset.artir);
    if (b.dataset.arttipo) { s.tipo = b.dataset.arttipo; s.prev = null; s.cv = null; tique(); return repinta(); }
    if (b.dataset.artval) { tique(); return escolheVal(b.dataset.artval); }
    if (b.dataset.artpick) { const x = (s.est || []).find(z => String(z.id) === b.dataset.artpick); if (x) { tique(); escolhe(x); } return; }
    if (b.hasAttribute("data-artgera")) { const capa = s.tela === "capa"; s.gerando = 1; s.prev = null; repinta();
      try { const cv = capa ? await A().render("capa", A().dados({ modelo: "", tipo: "capa" }), s.capaFoto || null) : await A().render(s.tipo, A().dados({ ...s.f, tipo: s.tipo }), fotoDe(s.f)); s.cv = cv; s.prev = cv.toDataURL("image/jpeg", .85); } catch (x) { alert("Não gerou: " + x.message); }
      s.gerando = 0; tique(); return repinta(); }
    const nomeArq = () => (s.tela === "capa" ? "Capa promocao" : (s.tipo === "primeiro" ? "Primeiro iPhone " : "Troca ") + [s.f.modelo, s.f.cor, s.f.gb].join(" ")).replace(/\s+/g, " ").trim() + ".png";
    const blobDe = () => new Promise(ok => s.cv.toBlob(ok, "image/png"));
    if (b.hasAttribute("data-artbaixa") && s.cv) { const bl = await blobDe(), u = URL.createObjectURL(bl), a = document.createElement("a"); a.href = u; a.download = nomeArq(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return toast("✓ Arte baixada"); }
    if (b.hasAttribute("data-artcomp") && s.cv) { const f = new File([await blobDe()], nomeArq(), { type: "image/png" }); if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (_) {} } else alert("Este aparelho não compartilha arquivos. Use Baixar PNG."); return; }
    if (b.hasAttribute("data-artetq1")) return etiquetasPdf([A().dados({ ...s.f, tipo: "etiqueta" })], "Etiqueta " + [s.f.modelo, s.f.gb, s.f.id].join(" ").replace(/\s+/g, " ").trim() + ".pdf");
    if (b.hasAttribute("data-artetqadd")) { s.etq.push({ ...A().dados({ ...s.f, tipo: "etiqueta" }), gb: s.f.gb }); toast("✓ Na folha (" + s.etq.length + " etiqueta" + (s.etq.length > 1 ? "s" : "") + ")"); return repinta(); }
    if (b.hasAttribute("data-artetqlimpa")) { s.etq = []; return repinta(); }
    if (b.dataset.artetqtira) { s.etq.splice(+b.dataset.artetqtira, 1); return repinta(); }
    if (b.hasAttribute("data-artetqpdf")) return etiquetasPdf(s.etq, "Etiquetas " + TODAY + ".pdf");
    if (b.dataset.artfotoapaga) { if (!confirm("Apagar esta foto da biblioteca?")) return; try { s.fotos = (await post({ op: "arteFotoApaga", chave: b.dataset.artfotoapaga })).fotos || []; repinta(); } catch (x) { alert(x.message); } }
  });
  const css = document.createElement("style"); css.textContent = `.artatal{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.artprontas{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.artpronta{display:flex;flex-direction:column;gap:4px;padding:8px;border:1px solid rgba(127,127,160,.3);border-radius:12px}.artpronta img{width:100%;border-radius:8px;aspect-ratio:9/16;object-fit:cover;background:#eef1f8}.artpronta small{opacity:.75}.artpronta a.pri{text-decoration:none;display:inline-block;padding:6px 10px;border-radius:9px}.artcats{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:8px}.artcats button{all:unset;cursor:pointer;white-space:nowrap;padding:7px 12px;border-radius:99px;border:1px solid rgba(127,127,160,.35);font-weight:700;font-size:.85em}.artcats button[aria-pressed="true"]{background:#7c5cff;border-color:#7c5cff;color:#fff}.artcats small{opacity:.7;font-weight:600}.artsug{display:grid;gap:6px;max-height:260px;overflow:auto}.artsug button{all:unset;cursor:pointer;padding:9px 12px;border:1px solid rgba(127,127,160,.3);border-radius:10px}.artsug button:hover{background:rgba(124,92,255,.12)}.artatal button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px;border:1px solid rgba(127,127,160,.3);border-radius:14px;text-align:center;font-size:1.3em}.artatal span{font-size:.62em;font-weight:700}
.artlista{display:grid;gap:8px}.artcard{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:64px 1fr 16px;gap:12px;align-items:center;padding:10px 12px;border:1px solid rgba(127,127,160,.3);border-radius:14px}.artcard:hover{background:rgba(91,124,250,.08)}
.artth{width:64px;height:72px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:rgba(127,127,160,.12);font-size:1.8em;overflow:hidden}.artth img{max-width:100%;max-height:100%;object-fit:contain}.arttx{display:flex;flex-direction:column;gap:2px;min-width:0}.arttx small{opacity:.75}.artseta{opacity:.5;font-size:1.3em}
.artprev img{width:100%;max-width:420px;border-radius:14px;margin-top:10px;display:block;box-shadow:0 8px 30px rgba(0,0,0,.25)}.artbib{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}.artbibit{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;border:1px solid rgba(127,127,160,.3);border-radius:10px;text-align:center;font-size:.8em}.artbibit img{height:90px;object-fit:contain}.artup{display:inline-flex;align-items:center;gap:6px;margin-top:8px;cursor:pointer;padding:10px 16px;border-radius:12px;border:1.5px solid rgba(124,92,255,.7);font-weight:700}.artchk{display:flex!important;gap:8px;align-items:center;margin-top:10px}.artchk input{width:20px!important;height:20px;flex:none;margin:0}`;
  document.head.appendChild(css);
})();

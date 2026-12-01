// Reescreve a nota "NATAL MIAMI PLACE 2026 - Ofertas e Valores" do segundo cérebro com as ofertas do site
// (DIANA › Marketing). Roda sozinho a cada 30 min pela tarefa do Windows "Miami - Ofertas no segundo cerebro"
// (scripts/vault-ofertas.vbs, janela escondida). Lê o estoque (Supabase) e os ajustes do Paulo (Redis mkt:ofertas)
// direto, com as chaves do .env.segredos. Log em scripts/vault-ofertas.log (só a última execução).
const fs = require("fs"), path = require("path"), APP = path.resolve(__dirname, "..");
const NOTA = "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/NATAL MIAMI PLACE 2026 - Ofertas e Valores.md", LOG = path.join(__dirname, "vault-ofertas.log");
for (const l of fs.readFileSync(path.join(APP, ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const log = t => { try { fs.writeFileSync(LOG, new Date().toLocaleString("pt-BR") + " · " + t + "\n"); } catch (_) {} };
const br = n => "R$ " + (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nomeM = m => String(m || "").toLowerCase().replace(/iphone/, "iPhone").replace(/\b(pro|max|plus|mini|air)\b/g, w => w[0].toUpperCase() + w.slice(1));
(async () => {
  const d = await require(path.join(APP, "api/_mkt")).ofertas(require(path.join(APP, "api/_lib")).store());
  const V = d.itens.filter(x => !x.oculta), O = d.itens.filter(x => x.oculta), hora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const env = x => x.enviado ? "✅ " + new Date(x.enviado.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
  const linha = (x, i) => `| ${i + 1} | ${nomeM(x.modelo)} · ${x.gb || ""} · ${x.cor || ""} | ${String(x.estado || "").replace(" (lacrado)", "")} | ${x.bateria ? x.bateria + "%" : "—"} | **${br(x.pix)}** | 12x ${br(x.parcela)}${x.kit ? " 🎁" : ""} | ${x.dias || 0} dias${x.dias >= 45 ? " 🔴" : ""} | ${env(x)} |`;
  const md = `---
tags: [natal, ofertas, grupo-vip, valores, copiar-colar, miami-place]
atualizado: "${hora}"
fonte: "DIANA › Marketing (atualiza sozinha a cada 30 min)"
---

# 🎄 NATAL — OFERTAS E VALORES (copiar e mandar)

> [!info] Esta nota se atualiza sozinha
> Ela vem da **DIANA › Marketing** (diana.miamiplace.com.br). **Mude valores lá**: o que mudar aqui é apagado na próxima atualização (a cada 30 min, com o PC ligado).
> Lá também tem o botão **📤 Enviar no grupo**, que manda a arte de Natal + o texto no VIP Miami Place 💎.
> Última atualização: **${hora}**.

Voltar: [[NATAL MIAMI PLACE 2026 - Plano Mestre]] · [[NATAL MIAMI PLACE  01.12.26.canvas|Mapa do Natal]] · [[MIAMI PLACE - Organograma e Rotina do Gestor|Organograma]]

**Regras:** o Pix é o preço do iPhone · o cartão é 12x e, do iPhone 15 ao 16 Pro Max, já inclui o **Kit Ultra 360 AMET (R$ ${d.kit})** 🎁 · 🔴 = parado há mais de 45 dias (oferecer primeiro) · Roleta no texto: **${d.roleta ? "LIGADA" : "desligada (falta o OK do contador)"}**.

## Estoque e valores (${V.length} iPhones)

| # | Aparelho | Estado | Bateria | Pix | Cartão | Na loja há | Enviado no grupo |
|---|---|---|---|---|---|---|---|
${V.map(linha).join("\n")}
${O.length ? "\n**Ocultos (reservados/fora da lista):** " + O.map(x => nomeM(x.modelo) + " " + (x.gb || "") + " " + (x.cor || "")).join(" · ") + "\n" : ""}
> Estoque curto para a meta de 50 em dezembro: a **compra de segunda** precisa trazer de 12 a 15 iPhones (veja o [[MIAMI PLACE - Organograma e Rotina do Gestor|Organograma]]).

## Textos prontos (o mesmo que vai no grupo)

${V.map((x, i) => `### ${i + 1}. ${nomeM(x.modelo)} · ${x.gb || ""} · ${x.cor || ""}${x.dias >= 45 ? " 🔴" : ""}\n\`\`\`\n${x.texto}\n\`\`\``).join("\n\n")}

### Achado de Natal AMET (quintas, 19h)
\`\`\`
🎁 ACHADO DE NATAL · GRUPO VIP
🛡️ KIT ULTRA 360 AMET (proteção de tela) · 6 MESES DE GARANTIA DE TELA
Para iPhone até a linha 16

❌ De ~R$ 389,90~
✅ Por R$ 259,00 (33% OFF)

O presente perfeito pra quem já tem iPhone 🎄
👉 Comente EU QUERO que eu te chamo agora no PV
*Estoque limitado*
\`\`\`

> **Para vender mais:** mande primeiro o que está 🔴 (parado há mais tempo). Dinheiro parado em estoque é margem perdida, e no Natal o cliente quer presente pronto: com o kit incluso no cartão, ele leva tudo de uma vez.
`;
  fs.writeFileSync(NOTA, md);
  log("ok · " + V.length + " ofertas");
  process.exit(0);
})().catch(e => { log("ERRO · " + (e.message || e)); process.exit(1); });

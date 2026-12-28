// TESTE DAS REGRAS DA LOJA — roda sozinho antes de cada publicação (scripts/publicar.js) e também avulso:
//   node scripts/teste/regras.js
// Cada regra que o Paulo já ditou vira um caso aqui. Se alguém (eu) quebrar uma, a publicação é BLOQUEADA.
// Para adicionar uma regra nova: acrescente uma linha em CASOS (conversa → o que DEVE e o que NÃO DEVE aparecer na resposta).
const fs = require("fs"), vm = require("vm"), path = require("path");
const APP = path.join(__dirname, "..", "..");
const ler = f => fs.readFileSync(path.join(APP, f), "utf8");

// carrega a pré-resposta do app (código de navegador) num ambiente falso
function carrega(estoque, eu) {
  const ctx = { document: { addEventListener() {} }, window: {}, setInterval() {}, setTimeout() {}, console: { log() {} },
    S: { nome: (eu && eu.nome) || "Paulo", papel: (eu && eu.papel) || "gerente", estoque: estoque || [] }, fetch: () => ({ then: () => ({ then: () => ({ catch() {} }) }) }) };
  vm.createContext(ctx);
  try { vm.runInContext(ler("src/22b-pre-resposta.js"), ctx); } catch (e) { if (!/is not defined/.test(e.message)) throw e; }
  return ctx;
}
const conv = (...t) => t.map((b, i) => ({ received: true, body: b, createdAt: new Date(Date.now() + i * 1000).toISOString() }));
const est = (aparelho, estado) => ({ tipoProdutoDescricao: "IPHONE", disponibilidade: "Disponível para venda", aparelhoDescricao: aparelho, estadoProdutoDescricao: estado });
const LS = /lacrado ou seminovo|ou seminovo\?/i;

// [nome, estoque, mensagens, deve (regex[]), nãoDeve (regex[])]
const CASOS = [
  ["18 Pro Max (lançamento): nunca pergunta lacrado ou seminovo (caso Andressa 03/12)", [],
    conv("Olá! Quero atendimento na Miami Place.\nNome: Andressa.\nProcuro: Apple iPhone 18 Pro Max 512GB Preto.", "tem disponivel emloja?"),
    [/Andressa/, /18 Pro Max/], [LS]],
  ["18 Pro Max com ele em estoque: avisa que tem", [est("iPhone 18 Pro Max", "Novo")],
    conv("Nome: Rafa\nProcuro: iPhone 18 Pro Max"), [/estoque/], [LS]],
  ["18 Pro Max e cliente pede seminovo: explica que ainda não existe", [],
    conv("Nome: Rafa\nProcuro: iPhone 18 Pro Max seminovo"), [/ainda não existe seminovo/], [LS]],
  ["16 Pro Max (não existe lacrado): não pergunta e fala só seminovo", [est("iPhone 16 Pro Max", "Seminovo")],
    conv("Nome: Bia\nProcuro: iPhone 16 Pro Max lacrado"), [/seminovo/, /garantia da loja de 9 meses/], [LS]],
  ["17 Pro Max (lacrado e seminovo existem): pode perguntar a condição", [est("iPhone 17 Pro Max", "Novo")],
    conv("Nome: Caio\nProcuro: iPhone 17 Pro Max"), [/lacrado ou seminovo/], []],
  ["Pede tabela: loja não trabalha com tabela e não manda preço", [],
    conv("Oi, me manda a tabela de preços"), [/não trabalha com tabela/], [/R\$\s?\d/]],
  ["Quer vender o iPhone 12: a loja não compra e não aceita 12 na troca", [],
    conv("Vocês compram iPhone 12? quero vender o meu iPhone 12"), [/não compra/, /a partir do iPhone 13/], []],
];

let falhas = 0;
// APRESENTAÇÃO POR VENDEDOR (03/12): cada login se apresenta com o próprio nome, sem artigo errado ("o Lia") e sem se apresentar duas vezes
{ const msgs = conv("Nome: Rafa\nProcuro: iPhone 17 Pro Max");
  const lia = carrega([], { nome: "Lia", papel: "user" }).prTexto({ id: "t1", nome: "Rafa" }, msgs) || "";
  const pau = carrega([], { nome: "Paulo", papel: "gerente" }).prTexto({ id: "t1", nome: "Rafa" }, msgs) || "";
  const jaDisse = [...msgs, { received: false, body: "Rafa, prazer! Aqui é Lia, da Miami Place", createdAt: new Date(Date.now() + 5000).toISOString() }, { received: true, body: "oi", createdAt: new Date(Date.now() + 9000).toISOString() }];
  const repete = carrega([], { nome: "Lia", papel: "user" }).prTexto({ id: "t1", nome: "Rafa" }, jaDisse);
  const T = [["vendedora Lia se apresenta com o nome dela, sem \"o Lia\"", /Lia/.test(lia) && !/o Lia/i.test(lia)], ["Paulo continua com \"o Paulo\"", /o Paulo/.test(pau)], ["quem já se apresentou não se apresenta de novo", repete === ""]];
  for (const [n, c] of T) { if (c) console.log("✓ " + n); else { falhas++; console.error("✗ " + n + " → Lia: " + lia + " | Paulo: " + pau + " | repete: " + repete); } } }
for (const [nome, estoque, msgs, deve, naoDeve] of CASOS) {
  const ctx = carrega(estoque);
  let r = "";
  try { r = ctx.prTexto({ id: "teste", nome: "Cliente" }, msgs) || ""; } catch (e) { r = "ERRO: " + e.message; }
  const erros = [...deve.filter(x => !x.test(r)).map(x => "faltou " + x), ...naoDeve.filter(x => x.test(r)).map(x => "não podia ter " + x)];
  if (erros.length) { falhas++; console.error("✗ " + nome + "\n   " + erros.join("; ") + "\n   resposta: " + r); } else console.log("✓ " + nome);
}

// REGRAS DE TEXTO ESPALHADAS PELO CÓDIGO (prompt da IA, artes, texto de venda)
const TEXTO = [
  ["Pix do sinal exato no prompt, só no fechamento", () => { const t = ler("api/_analise.js"); return t.includes("*Pix Miami Place*\\n57303483000110\\nCNPJ\\nC. SILVA COSTA") && /SÓ no momento do fechamento/.test(t); }],
  ["relatório do Instagram: mesmo período do mês passado (virada de ano, mês curto, dia 1)", () => { const R = require("../../api/_igrelatorio"); return R.mesAnterior("2026-12-03") === "2026-11-03" && R.mesAnterior("2026-01-15") === "2025-12-15" && R.mesAnterior("2026-03-31") === "2026-02-28" && R.mesAnterior("2026-12-01") === "2026-11-01" && R.periodo({ de: "2026-12-01", ate: "2026-12-03" }).ateAnt === "2026-11-03"; }],
  ["pré-cadastro do fechamento no prompt, exato", () => ler("api/_analise.js").includes("Nome completo :\\nData de nascimento:\\ncep e número da casa :\\nCPF:\\nTelefone:\\nEmail:")],
  ["garantia do seminovo é 9 meses no prompt da IA", () => /garantia da loja de 9 MESES/.test(ler("api/_analise.js"))],
  ["garantia do seminovo é 9 meses no texto de venda", () => /gar:"9 meses"/.test(ler("src/19-acesso-site-os.js")) && !/g\.gar\|\|"6 meses"/.test(ler("src/19-acesso-site-os.js"))],
  ["garantia do seminovo é 9 meses nas artes", () => /9 MESES DE GARANTIA DA LOJA/.test(ler("api/_mkt.js")) && /9 meses de garantia/.test(ler("src/17j-diana-marketing.js"))],
  ["nenhuma frase 'garantia da loja' com prazo diferente de 9 meses", () => {
    for (const f of ["api/_analise.js", "api/_mkt.js", "src/17j-diana-marketing.js", "src/19-acesso-site-os.js", "src/22b-pre-resposta.js"])
      if (/(3|6|12) ?meses de garantia da loja/i.test(ler(f))) return false; return true; }],
];
// 26/12/2026: lista do Tete sem a palavra "lacrado" e com preço "R$10,650,00" não era lida, e o grupo era cobrado o dia todo
TEXTO.push(["lista do Tete: lacrados sem título e preço com vírgula no milhar", () => { const L = require("../../api/_valores").leLista("🔥 IPHONE 18 PRO MAX— 512GB\n🖤 Black —R$10,650,00\n🔥 IPHONE 18 PRO— 256GB\n🍷 Burgundy — R$ 8,050,0"); return L.estado === "LACRADO" && L.itens.length === 2 && L.itens[0].custo === 10650 && L.itens[1].custo === 8050; }],
  ["lista do Tete: usado sem título não vira lacrado", () => require("../../api/_valores").leLista("IPHONE 16 PRO 256GB\nGRADE A+ 🔋90%\nPreto R$4,250,00") === null],
  ["Tete disse que não tem lista: não cobrar", () => { const d = t => (require("../../api/_valores").regraResposta(t) || {}).tipo; return d("Não tem lista atualizada") === "sem_lista" && d("Antiga") === "usar_antiga" && d("Usar antiga") === "usar_antiga" && d("Usa lista de ontem mesma lista , Não teve atualização") === "usar_antiga" && d("Pode usar de ontem") === "usar_antiga" && d("Lista só amanhã") === "sem_lista" && d("Tentando achar") === "aguarde" && d("não tem lista ainda, já mando") === "aguarde" && d("Pode usar essa lista?") === "nada" && !d("não usar antiga"); }],
  ["Tete respondeu só dos seminovos: lacrados continuam sendo cobrados", () => { const V = require("../../api/_valores"), E = { conf: {}, espera: 0 }; V.aplicaResposta(E, V.regraResposta("semi pode usar antiga"), { dia: "2026-12-28", hora: "10:05", contato: "Tete Prado", texto: "semi pode usar antiga" }, ["SEMINOVO", "LACRADO"]); return !!E.conf.SEMINOVO && !E.conf.LACRADO; }]);
// 27/12/2026: o Copiloto disse que o iPhone 16 normal não é mais fabricado
TEXTO.push(["iPhone 16 normal continua lacrado: IA não pode dizer que saiu de linha", () => { const P = require("../../api/_precos"), f = P.foraDeLinhaErrado;
  return f("O iPhone 16 não é mais fabricado pela Apple") && f("A Apple parou de fabricar o 16 lacrado, tenho seminovo") && f("O 17 saiu de linha")
    && !f("O 16 Pro Max não é mais fabricado lacrado") && !f("O 15 Pro não existe mais lacrado, mas tenho o 17 Pro") && !f("Tenho o iPhone 16 lacrado em 12x") && /CONTINUAM EXISTINDO LACRADOS: iPhone 16/.test(P.texto()); }]);
TEXTO.push(["lista do Tete lida pela metade é avisada", () => { const f = require("../../api/_valores").leLista, b = "SEMINOVOS\n📌 IPHONE 16 PRO 256GB\nPreto R$4,250,00\n";
  return f(b + "Azul R$4,250,00\n".repeat(6)).parcial === false && f(b + "MACBOOK AIR\n" + "Azul R$4,250,00\n".repeat(6)).parcial === true; }]);
// 27/12/2026: IA mandou 12x de R$ 824,92 (tabela velha) e a calculadora dava R$ 856,48
TEXTO.push(["preço da IA = calculadora (VALORES IPHONE + taxa de 12x)", () => { const P = require("../../api/_precos"), n = Date.parse("2026-12-27T12:00:00Z"), b = { tipo: "IPHONE", estado: "LACRADO", gb: "256GB", data: "2026-12-24" };
  const L = P.deValores([{ ...b, modelo: "iPhone 17 Pro 256GB", avista: 9250 }, { ...b, modelo: "iPhone 17 Pro USA 256GB", avista: 9000 }, { ...b, modelo: "iPhone 16 Pro 256GB", avista: 7880 }, { ...b, modelo: "iPhone 18 Pro 256 GB", avista: 10060, data: "2026-10-01" }], "", n);
  return L.length === 1 && L[0].modelo === "iPhone 17 Pro" && P.parcela(L[0].preco) === 856.48 && /"12":10,/.test(ler("src/10-base.js")); }]);
for (const [nome, ok] of TEXTO) { let v = false; try { v = ok(); } catch (_) {} if (!v) { falhas++; console.error("✗ " + nome); } else console.log("✓ " + nome); }

if (falhas) { console.error("\n" + falhas + " regra(s) da loja quebrada(s) — NÃO publicar."); process.exit(1); }
console.log("\nTodas as regras da loja estão ok (" + (CASOS.length + TEXTO.length) + ").");

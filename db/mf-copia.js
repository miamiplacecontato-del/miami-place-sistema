// Copia tudo do Mercado Fone para uma pasta local. Só leitura. Na tela, só contagens.
// Uso: cd gerencia-app && node db/mf-copia.js
const fs = require("fs"), path = require("path");
const RAIZ = path.join(__dirname, "..");
process.chdir(RAIZ);
for (const f of [".env.segredos", ".env.local"]) { try { for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch {} }
const { session, cfg } = require(path.join(RAIZ, "api/tool.js"));
const parse = p => { if (typeof p === "string") { const i = p.search(/[\[{]/); p = i < 0 ? {} : JSON.parse(p.slice(i)); } if (Array.isArray(p)) p = p[0]; if (p && p.type === "text") return parse(p.text); return p || {}; };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const OUT = path.join("C:/Users/cpaul/Downloads/Copia Mercado Fone", hoje);
fs.mkdirSync(OUT, { recursive: true });
const grava = (n, d) => fs.writeFileSync(path.join(OUT, n + ".json"), JSON.stringify(d, null, 1));
let chamadas = 0;
const paginas = async (s, tool, extra = {}) => { let T = [], total = 0; for (let p = 1; p <= 40; p++) { const r = parse(await s.call(tool, { page: p, limit: 300, ...extra })); chamadas++; const I = (r.data && r.data.itens) || []; total = r.data && r.data.totalItens; T = T.concat(I); if (!I.length || T.length >= total) break; } if (T.length !== total) throw new Error(tool + ": veio " + T.length + " de " + total); return T; };
(async () => {
  const mf = await session(cfg("MERCADO_FONE")), ct = await session(cfg("CONTROLE_TOTAL"));
  const V = await paginas(ct, "Consultar_Vendas_Todas", { dataInicio: "", dataFim: "" }); grava("vendas", V); console.log("vendas:", V.length);
  const C = await paginas(ct, "Consultar_clientes_Todos"); if (C[0] && C[0].nome === undefined) throw new Error("clientes vieram errados"); grava("clientes", C); console.log("clientes:", C.length);
  const X = await paginas(ct, "Consultar_Caixa_Todos"); if (X[0] && X[0].dataTransacao === undefined) throw new Error("caixa veio errado"); grava("fluxo_caixa", X); console.log("caixa:", X.length);
  const det = [], dia = d => new Date(d).toISOString().slice(0, 10);
  const busca = async (a, b) => { const r = parse(await mf.call("Consultar_Venda_Detalhe", { dataVendaInicial: a, dataVendaFinal: b })); chamadas++; const I = r.data.itens || []; if ((r.data.totalItens || 0) > I.length && a < b) { const n = Math.floor((Date.parse(b) - Date.parse(a)) / 864e5 / 2), m = dia(Date.parse(a) + n * 864e5); await busca(a, m); await busca(dia(Date.parse(m) + 864e5), b); } else det.push(...I); };
  await busca("2024-01-01", hoje); grava("vendas_detalhe", det); console.log("linhas de detalhe:", det.length);
  const e = parse(await mf.call("Consultar_Estoque", { input: JSON.stringify({ page: 1, limit: 5000 }) })); chamadas++; grava("estoque", e.data.itens); console.log("estoque:", e.data.itens.length);
  const o = parse(await ct.call("Consultar_Ordem_de_Servico", {})); chamadas++; grava("ordens_servico", o.data.itens); console.log("ordens de serviço:", o.data.itens.length, "de", o.data.totalItens);
  // vendas concluídas sem pagamento no caixa: busca uma a uma
  const comCx = new Set(); X.forEach(x => { const m = /Venda #(\d+)/.exec(x.observacao || ""); if (m) comCx.add(+m[1]); });
  const falta = V.filter(v => v.status === "concluido" && !comCx.has(+v.id)), comp = [];
  for (const v of falta.slice(0, 20)) { const r = parse(await ct.call("Consultar_Venda_Completa", { vendaId: String(v.id) })); chamadas++; comp.push(r.data || r); }
  grava("vendas_completas_extra", comp);
  console.log("concluídas sem pagamento no caixa:", falta.length, "| buscadas:", comp.length, "| com pagamento nelas:", comp.filter(c => (c.pagamentos || []).length).length);
  console.log("execuções do n8n:", chamadas, "| pasta:", OUT);
})().catch(e => { console.log("FALHA", String(e.message).replace(/\s+/g, " ").slice(0, 300)); process.exit(1); });

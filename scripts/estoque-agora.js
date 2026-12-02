// Estoque atual direto do banco (Supabase), sem precisar do site — usado quando a Vercel está fora do ar.
// Uso: node scripts/estoque-agora.js  → imprime e salva "MIAMI PLACE - ARQUIVOS\Relatórios\AAAA-MM-DD Estoque atual.md"
const fs = require("fs"), path = require("path"), APP = path.resolve(__dirname, "..");
for (const l of fs.readFileSync(path.join(APP, ".env.segredos"), "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const br = n => "R$ " + (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
(async () => {
  const k = await require(path.join(APP, "api/_mensagens")).conecta();
  const r = (await k.query("select id_mf id, modelo, tipo, memoria, cor, estado, bateria, quantidade q, custo::float8 custo, venda::float8 venda, venda2::float8 venda2, disponibilidade disp, (current_date-entrada)::int dias from public.produtos where quantidade>0 order by (tipo='IPHONE') desc nulls last, tipo, modelo, memoria, cor")).rows;
  await k.end();
  const iph = r.filter(x => x.tipo === "IPHONE" && x.disp !== "Laboratório"), lab = r.filter(x => x.disp === "Laboratório"), out = r.filter(x => x.tipo !== "IPHONE" && x.disp !== "Laboratório");
  const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const linha = x => `| ${x.modelo} | ${x.memoria || ""} | ${x.cor || ""} | ${x.estado || ""} | ${x.bateria ? x.bateria + "%" : "—"} | ${x.q} | **${br(x.venda)}** | ${br(x.venda2)} | ${x.dias ?? "—"} |`;
  const soma = L => L.reduce((a, x) => ({ q: a.q + (+x.q || 0), custo: a.custo + (+x.custo || 0) * (+x.q || 0), venda: a.venda + (+x.venda || 0) * (+x.q || 0) }), { q: 0, custo: 0, venda: 0 });
  const si = soma(iph), so = soma(out);
  const md = `# Estoque atual — ${hoje.split("-").reverse().join("/")}\n\n> Lido direto do banco (o site estava fora do ar). Pix = preço de venda · Cartão = preço a prazo do sistema.\n\n## iPhones (${si.q} unidades · custo ${br(si.custo)} · venda ${br(si.venda)})\n\n| Modelo | GB | Cor | Estado | Bateria | Qtd | Pix | Cartão | Dias na loja |\n|---|---|---|---|---|---|---|---|---|\n${iph.map(linha).join("\n")}\n\n## Outros produtos (${so.q} unidades · venda ${br(so.venda)})\n\n| Produto | GB | Cor | Estado | Bateria | Qtd | Venda | Prazo | Dias |\n|---|---|---|---|---|---|---|---|---|\n${out.map(linha).join("\n")}\n${lab.length ? `\n## No laboratório (${lab.length})\n\n| Modelo | GB | Cor | Estado | Bateria | Qtd | Venda | Prazo | Dias |\n|---|---|---|---|---|---|---|---|---|\n${lab.map(linha).join("\n")}\n` : ""}`;
  const dir = "C:/Users/cpaul/Downloads/MIAMI PLACE - ARQUIVOS/Relatórios"; fs.mkdirSync(dir, { recursive: true });
  const arq = path.join(dir, hoje + " Estoque atual.md"); fs.writeFileSync(arq, md);
  console.log(JSON.stringify({ arq, iphones: iph.map(x => [x.modelo, x.memoria, x.cor, x.estado, x.bateria, x.q, x.venda, x.dias]), outros: out.length, outrosQtd: so.q, lab: lab.length, si, so }));
  process.exit(0);
})().catch(e => { console.error("ERRO", e.message); process.exit(1); });

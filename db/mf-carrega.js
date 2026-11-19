// Carrega a cópia do Mercado Fone no banco e confere os totais. Pode repetir: troca os dados importados da loja.
// Uso: cd gerencia-app/db && node mf-carrega.js [pasta da cópia]
const fs = require("fs"), path = require("path"), { Client } = require("pg");
const env = fs.readFileSync(path.join(__dirname, "../.env.segredos"), "utf8");
const pw = env.match(/^SUPABASE_DB_PASSWORD=(.*)$/m)[1].trim(), ref = env.match(/^SUPABASE_URL=https:\/\/([a-z0-9]+)\./m)[1];
const base = "C:/Users/cpaul/Downloads/Copia Mercado Fone";
const pasta = process.argv[2] || path.join(base, fs.readdirSync(base).sort().pop());
const ler = n => JSON.parse(fs.readFileSync(path.join(pasta, n + ".json"), "utf8"));
const txt = v => (v === null || v === undefined || v === "" ? null : String(v));
const num = v => (v === null || v === undefined || v === "" || !isFinite(+v) ? null : +v);
const data = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) && !String(v).startsWith("0000") ? String(v).slice(0, 10) : null);
const quando = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 19) : null);
const soma = (L, f) => Math.round(L.reduce((a, x) => a + (+f(x) || 0), 0) * 100) / 100;
(async () => {
  const k = new Client({ host: "aws-1-sa-east-1.pooler.supabase.com", port: 5432, user: "postgres." + ref, password: pw, database: "postgres", ssl: { rejectUnauthorized: false } });
  await k.connect();
  const V = ler("vendas"), C = ler("clientes"), X = ler("fluxo_caixa"), D = ler("vendas_detalhe"), E = ler("estoque"), O = ler("ordens_servico");
  const insere = async (tab, cols, linhas) => { for (let i = 0; i < linhas.length; i += 200) { const L = linhas.slice(i, i + 200), P = []; const vals = L.map(r => "(" + r.map(v => { P.push(v); return "$" + P.length; }).join(",") + ")").join(","); await k.query(`insert into ${tab} (${cols.join(",")}) values ${vals}`, P); } };
  await k.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  const loja = (await k.query("select id from public.lojas where nome='Miami Place'")).rows[0].id;
  await k.query("begin");
  try {
    await k.query("delete from mf_bruto.registros");
    const bruto = []; const put = (t, ch, d) => bruto.push([t, String(ch), JSON.stringify(d)]);
    V.forEach(x => put("venda", x.id, x)); C.forEach(x => put("cliente", x.id, x)); E.forEach(x => put("produto", x.id, x)); O.forEach(x => put("os", x.id, x));
    X.forEach((x, i) => put("caixa", i + 1, x)); D.forEach((x, i) => put("detalhe", i + 1, x));
    try { ler("vendas_completas_extra").forEach(x => put("venda_completa", x.id, x)); } catch {}
    await insere("mf_bruto.registros", ["tipo", "chave", "dados"], bruto);
    throw new Error("Carga completa desligada: agora existem vendas feitas no site que ela apagaria. Use a atualização (mf-sync-local.js).");
    const cads = new Set(C.map(c => +c.id));
    const clientes = C.map(c => [loja, c.id, txt(c.nome), txt(c.telefone), txt(c.cpfCnpj), txt(c.email), data(c.dataNascimento), txt(c.cep), txt(c.rua || c.endereco), txt(c.numero), txt(c.complemento), txt(c.bairro), txt(c.cidade), txt(c.estado), txt(c.ibge), txt(c.tipoCliente), txt(c.instagram), txt(c.profissao), txt(c.observacao), data(c.dataUltimaCompra), "cadastro"]);
    const soVenda = {}; V.forEach(v => { if (v.clienteId && !cads.has(+v.clienteId)) soVenda[v.clienteId] = v; });
    Object.values(soVenda).forEach(v => { const c = v.cliente || {}; clientes.push([loja, v.clienteId, txt(c.nome || v.clienteNome), txt(c.telefone), txt(c.cpf), txt(c.email), data(c.dataNascimento), null, txt(c.rua), null, null, null, null, null, null, null, null, null, null, null, "venda"]); });
    await insere("public.clientes", ["loja_id", "id_mf", "nome", "telefone", "cpf_cnpj", "email", "nascimento", "cep", "rua", "numero", "complemento", "bairro", "cidade", "estado", "ibge", "tipo_cliente", "instagram", "profissao", "observacao", "ultima_compra", "origem"], clientes);
    await insere("public.produtos", ["loja_id", "id_mf", "modelo_id_mf", "modelo", "descricao", "tipo", "memoria", "cor", "estado", "imei", "imei2", "serial", "bateria", "quantidade", "quantidade_minima", "custo", "venda", "venda2", "venda3", "disponibilidade", "fornecedor", "sku", "codigo_barras", "observacao", "entrada"],
      E.filter(x => !x.excluido).map(x => [loja, x.id, num(x.aparelhoId), txt(x.aparelhoDescricao), txt(x.descricao), txt(x.tipoProdutoDescricao), txt(x.gbDescricao), txt(x.corDescricao), txt(x.estadoProdutoDescricao), txt(x.imei), txt(x.imei2), txt(x.serialNumber), num(x.saudeBateria), num(x.quantidade) || 0, num(x.quantidadeMinima), num(x.valorCusto), num(x.valorVenda), num(x.valorVenda2), num(x.valorVenda3), txt(x.disponibilidade), txt(x.fornecedorNome), txt(x.sku), txt(x.codEan), txt(x.obs), data(x.dataEntrada)]));
    await insere("public.vendas", ["loja_id", "id_mf", "data", "status", "total", "cliente_id_mf", "cliente_nome", "vendedor_id_mf", "vendedor", "tipo_venda", "entrega", "observacao"],
      V.map(v => [loja, v.id, quando(v.dataVenda), txt(v.status), num(v.totalVenda), num(v.clienteId), txt(v.clienteNome), num(v.vendedorId), txt(v.vendedorNome), txt(v.tipoVendaDescricao), txt(v.tipoEntregaDescricao), txt(v.observacao)]));
    // cada item da venda ganha IMEI, custo e estado da linha de detalhe; a venda continua a fonte dos valores
    const porVenda = {}; D.forEach(d => { (porVenda[d.vendaId] = porVenda[d.vendaId] || []).push(d); });
    const itens = []; let semDet = 0;
    V.forEach(v => (v.itens || []).forEach(i => { const L = porVenda[v.id] || [], p = L.findIndex(d => +d.produtoId === +i.produtoId), d = p >= 0 ? L.splice(p, 1)[0] : null; if (!d) semDet++; const q = num(i.quantidade) || 1; itens.push([loja, v.id, num(i.produtoId), txt(i.produtoNome), txt(d && d.produtoDescricao), txt(d && d.tipoProdutoDescricao), txt(d && d.estadoProdutoDescricao), txt(d && d.imei1), txt(d && d.imei2), txt(d && d.serialNumber), num(d && d.saudeBateria), q, num(i.valorUnitario), num(i.valorCliente), num(i.desconto), num(i.valorTotal), d ? num(d.valorCusto) : null]); }));
    await insere("public.venda_itens", ["loja_id", "venda_id_mf", "produto_id_mf", "produto", "descricao_completa", "tipo", "estado", "imei", "imei2", "serial", "bateria", "quantidade", "valor_unitario", "valor_cliente", "desconto", "valor_total", "custo"], itens);
    await insere("public.caixa", ["loja_id", "data", "valor", "forma", "banco", "origem", "observacao", "venda_id_mf"],
      X.map(x => { const m = /Venda #(\d+)/.exec(x.observacao || ""); return [loja, quando(x.dataTransacao), num(x.valor), txt(x.formaPagamentoDescricao), txt(x.bancoDescricao), txt(x.origem), txt(x.observacao), m ? +m[1] : null]; }));
    await insere("public.ordens_servico", ["loja_id", "id_mf", "codigo", "cliente_id_mf", "cliente_nome", "situacao", "dados"], O.map(o => [loja, o.id, num(o.codigo), num(o.clienteId), txt(o.clienteNome), txt(o.situacaoDescricao || o.situacao), JSON.stringify(o)]));
    // conferência com a cópia: se não bater, desfaz tudo
    const q = async s => (await k.query(s, [loja])).rows[0];
    const prod = E.filter(x => !x.excluido), conc = V.filter(v => v.status === "concluido");
    const T = [
      ["Clientes", (await q("select count(*)::int n from public.clientes where loja_id=$1")).n, clientes.length],
      ["Produtos", (await q("select count(*)::int n from public.produtos where loja_id=$1")).n, prod.length],
      ["Unidades em estoque", (await q("select sum(quantidade)::int n from public.produtos where loja_id=$1")).n, prod.reduce((a, x) => a + (+x.quantidade || 0), 0)],
      ["Custo do estoque", +(await q("select round(sum(quantidade*coalesce(custo,0)),2) n from public.produtos where loja_id=$1")).n, soma(prod, x => (+x.quantidade || 0) * (+x.valorCusto || 0))],
      ["Vendas", (await q("select count(*)::int n from public.vendas where loja_id=$1")).n, V.length],
      ["Total vendido (concluídas)", +(await q("select sum(total) n from public.vendas where loja_id=$1 and status='concluido'")).n, soma(conc, v => v.totalVenda)],
      ["Itens de venda", (await q("select count(*)::int n from public.venda_itens where loja_id=$1")).n, V.reduce((a, v) => a + (v.itens || []).length, 0)],
      ["Lançamentos do caixa", (await q("select count(*)::int n from public.caixa where loja_id=$1")).n, X.length],
      ["Soma do caixa", +(await q("select round(sum(valor),2) n from public.caixa where loja_id=$1")).n, soma(X, x => x.valor)],
      ["Ordens de serviço", (await q("select count(*)::int n from public.ordens_servico where loja_id=$1")).n, O.length],
      ["Registros originais guardados", (await k.query("select count(*)::int n from mf_bruto.registros")).rows[0].n, bruto.length]
    ];
    let ruim = 0; for (const [n, b, a] of T) { const ok = Math.abs(+b - +a) < .005; if (!ok) ruim++; console.log((ok ? "OK    " : "ERRO  ") + n.padEnd(32), "banco", String(b).padStart(12), "| cópia", a); }
    const it = await q("select count(*) filter (where v.status='concluido')::int conc, count(*) filter (where v.status='concluido' and i.descricao_completa is null)::int sem from public.venda_itens i join public.vendas v on v.loja_id=i.loja_id and v.id_mf=i.venda_id_mf where i.loja_id=$1");
    const pg = await q("select count(*)::int conc, count(*) filter (where not exists (select 1 from public.caixa c where c.loja_id=v.loja_id and c.venda_id_mf=v.id_mf))::int sem from public.vendas v where v.loja_id=$1 and v.status='concluido'");
    console.log("itens concluídos sem detalhe:", it.sem, "de", it.conc, "| concluídas sem pagamento no caixa:", pg.sem, "de", pg.conc, "| clientes só das vendas:", Object.keys(soVenda).length);
    if (ruim) throw new Error(ruim + " totais não bateram");
    await k.query("commit"); console.log("GRAVADO. Pasta:", pasta);
  } catch (e) { await k.query("rollback"); throw e; }
  const seg = await k.query("select c.relname, c.relrowsecurity rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1");
  console.log("proteção ligada em:", seg.rows.filter(r => r.rls).length, "de", seg.rows.length, "tabelas");
  await k.end();
})().catch(e => { console.log("FALHA", String(e.message).replace(/\s+/g, " ").slice(0, 400)); process.exit(1); });

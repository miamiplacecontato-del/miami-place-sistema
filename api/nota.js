// Dados do cliente para o pedido de nota fiscal de UMA venda (botão "Nota" da tela de vendas).
// POST {vid, cid, nome} → {cli:{nome,cpf,cep,rua,numero,bairro,cidade,uf,tel,email}, cadastro, venda}
// 1) Cadastro completo do cliente (CEP, número, bairro, cidade) pelo servidor CONTROLE TOTAL, se estiver configurado.
// 2) Senão / complemento: a própria venda no Mercado Fone (CPF, telefone, e-mail e rua).
// Nada é guardado: devolve só os campos da nota, só desse cliente.
const { send, readBody, requireAuth } = require("./_lib");
const { cfg, session } = require("./tool");

function parse(p) {
  if (typeof p === "string") { const i = p.search(/[[{]/); if (i < 0) return null; p = JSON.parse(p.slice(i)); }
  if (Array.isArray(p)) p = p[0];
  if (p && p.type === "text" && typeof p.text === "string") return parse(p.text);
  return p;
}
const itens = p => (p && p.data && p.data.itens) || (p && p.itens) || [];
const limpa = s => (s == null ? "" : String(s).replace(/\s+/g, " ").trim().replace(/[ ,]+$/, ""));

async function daVenda(vid) {
  const c = cfg("MERCADO_FONE"); if (!c) return null;
  const s = await session(c);
  const r = parse(await s.call("Consultar_Vendas", { input: JSON.stringify({ page: 1, limit: 300, order: "id", direction: "desc" }) }));
  const v = itens(r).find(x => String(x.id) === String(vid));
  if (!v) return null;
  const k = v.cliente || {};
  return { cid: v.clienteId, nome: limpa(k.nome || v.clienteNome), cpf: limpa(k.cpf), tel: limpa(k.telefone || k.telefoneSecundario), email: limpa(k.email), rua: limpa(k.rua) };
}

async function doCadastro(cid, nome) {
  const c = cfg("CONTROLE_TOTAL"); if (!c || !cid || !nome) return null;
  const s = await session(c);
  // o filtro por id do n8n não funciona; o por nome sim. Busca pelo nome e confere o id.
  const r = parse(await s.call("Consultar_Cliente", { clienteId: "", nome: String(nome).trim().split(/\s+/).slice(0, 3).join(" ") }));
  const k = itens(r).find(x => String(x.id) === String(cid));
  if (!k) return null;
  return { nome: limpa(k.nome), cpf: limpa(k.cpfCnpj), cep: limpa(k.cep), rua: limpa(k.rua || k.endereco), numero: limpa(k.numero),
    bairro: limpa(k.bairro), cidade: limpa(k.cidade), uf: limpa(k.estado), tel: limpa(k.telefone), email: limpa(k.email) };
}

// Dados do recibo em PDF: venda completa (valores e pagamentos), texto de cada produto e cadastro do cliente
async function reciboDados(vid) {
  const ct = await session(cfg("CONTROLE_TOTAL")), v = parse(await ct.call("Consultar_Venda_Completa", { vendaId: String(vid) })), V = (v && v.data) || v;
  if (!V || !V.id) throw new Error("Venda não encontrada");
  const dia = String(V.dataVenda || "").slice(0, 10), mf = await session(cfg("MERCADO_FONE")), det = itens(parse(await mf.call("Consultar_Venda_Detalhe", { dataVendaInicial: dia, dataVendaFinal: dia }))).filter(x => String(x.vendaId) === String(vid));
  const cad = (await doCadastro(V.clienteId, V.clienteNome).catch(() => null)) || {}, bas = (await daVenda(vid).catch(() => null)) || {}, val = k => cad[k] || bas[k] || "";
  let st = V.status || ""; if (!st) try { const k = await require("./_mensagens").conecta(); try { st = ((await k.query("select status from public.vendas where id_mf=$1 limit 1", [+vid])).rows[0] || {}).status || ""; } finally { await k.end().catch(() => {}); } } catch (_) {}
  const ob = await require("./_sitevenda").obsLe(vid).catch(() => ({ obs: "", dets: [] }));
  return { vid: V.id, status: st, data: dia.split("-").reverse().join("/"), vendedor: V.vendedorNome || "", obs: V.observacao || ob.obs || "",
    cli: { nome: val("nome") || V.clienteNome || "", tel: val("tel"), cpf: val("cpf"), email: val("email"), rua: val("rua"), numero: val("numero"), bairro: val("bairro"), cep: val("cep"), cidade: val("cidade"), uf: val("uf") },
    itens: (V.itens || []).map(i => { const d = det.find(x => x.produtoId === i.produtoId) || {}; return { cod: i.produtoId, desc: d.produtoDescricao || i.produtoNome || "", q: i.quantidade, unit: i.valorCliente, descV: i.desconto, total: i.valorTotal, estado: d.estadoProdutoDescricao || "", imei: d.imei1 || d.imei || "", serial: d.serialNumber || "" }; }),
    pags: (V.pagamentos || []).map((p, k) => ({ forma: p.formaPagamentoDescricao || "", detalhes: p.detalhes || ob.dets[k] || "", valor: p.valor, parcela: p.parcela || "" })) };
}
module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== "POST") return send(res, 405, { error: { code: "method", message: "Use POST" } });
  const b = await readBody(req).catch(() => ({}));
  if (!b.vid) return send(res, 400, { error: { code: "vid", message: "Falta o número da venda" } });
  if (b.recibo) { try { const sv = require("./_sitevenda"); return send(res, 200, sv.ehSite(b.vid) ? await sv.recibo(+b.vid) : { ...await reciboDados(b.vid), termo: (await sv.extraLe(+b.vid).catch(() => ({}))).termo || "" }); } catch (e) { return send(res, 502, { error: { code: "recibo", message: String(e.message || e).slice(0, 240) } }); } }
  const erros = [];
  const venda = await daVenda(b.vid).catch(e => { erros.push("Mercado Fone: " + (e.message || e)); return null; });
  const cid = b.cid || (venda && venda.cid), nome = b.nome || (venda && venda.nome);
  const cad = await doCadastro(cid, nome).catch(e => { erros.push("Cadastro: " + (e.message || e)); return null; });
  const cli = {};
  for (const k of ["nome", "cpf", "cep", "rua", "numero", "bairro", "cidade", "uf", "tel", "email"]) cli[k] = (cad && cad[k]) || (venda && venda[k]) || "";
  cli.nasc = ""; if (cid) try { const k = await require("./_mensagens").conecta(); try { const r = (await k.query("select to_char(nascimento,'YYYY-MM-DD') nasc, cpf_cnpj, cep, rua, numero, bairro, estado from public.clientes where id_mf::text=$1 limit 1", [String(cid)])).rows[0];
      if (r) { cli.nasc = r.nasc || ""; for (const [a, b2] of [["cpf", "cpf_cnpj"], ["cep", "cep"], ["rua", "rua"], ["numero", "numero"], ["bairro", "bairro"], ["uf", "estado"]]) if (!cli[a] && r[b2]) cli[a] = limpa(r[b2]); } } finally { await k.end().catch(() => {}); } } catch (e) { erros.push("Nascimento: " + (e.message || e)); }
  send(res, 200, { cli, cadastro: !!cad, venda: !!venda, cadastroLigado: !!cfg("CONTROLE_TOTAL"), erros });
};

module.exports.reciboDados = reciboDados;

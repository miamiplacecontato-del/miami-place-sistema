// Histórico de retorno de caixa (abril a outubro de 2026), importado da planilha "operação miami", abas RETORNO.
// Fica atrás do login porque tem nome de cliente e valores.
const { send, requireAuth, bloqueiaVendApp } = require("./_lib");
const hist = require("./_caixa_hist.json");

module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  if (await bloqueiaVendApp(req, res)) return;
  send(res, 200, hist);
};

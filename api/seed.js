// Dados que estavam salvos no artefato do claude.ai (27/10/2026). O app copia para o aparelho na primeira abertura.
const { send, requireAuth } = require("./_lib");
const docs = require("./_seed.json");

module.exports = async (req, res) => {
  if (!(await requireAuth(req, res))) return;
  if (await require("./_lib").soDono(req, res)) return;
  send(res, 200, { docs });
};

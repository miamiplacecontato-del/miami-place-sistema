"use strict";
// PRÉ-CADASTRO DE FECHAMENTO (03/12/2026, pedido do Paulo): o cliente responde o formulário
//   Nome completo / Data de nascimento / CEP e número da casa / CPF / Telefone / Email
// e o vendedor cadastra o cliente no Mercado Fone com 1 toque. Aqui: valida, acha o endereço pelo CEP,
// não duplica (CPF já cadastrado) e cadastra pelo mesmo caminho da tela de vendas (clienteNovo).
const D = s => String(s == null ? "" : s).replace(/\D/g, "");
function cpfOk(c) { c = D(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const d = (s * 10 % 11) % 10; if (d !== +c[n]) return false; } return true; }
function nascISO(t) { const m = String(t || "").match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})/); if (!m) return ""; let [, d, mo, a] = m; if (a.length === 2) a = (+a > 30 ? "19" : "20") + a; d = +d; mo = +mo; if (mo < 1 || mo > 12 || d < 1 || d > 31 || +a < 1900) return "";
  return a + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0"); }
async function viacep(cep) { cep = D(cep); if (cep.length !== 8) return null;
  try { const r = await fetch("https://viacep.com.br/ws/" + cep + "/json/", { signal: AbortSignal.timeout(4000) }); const j = await r.json(); if (!j || j.erro) return null;
    return { rua: j.logradouro || "", bairro: j.bairro || "", cidade: j.localidade || "", estado: j.uf || "", ibge: j.ibge || "" }; } catch (_) { return null; } }
// o CPF já está no Miami Phone? (só leitura; compara só os números)
async function achaCpf(cpf) {
  const k = await require("./_mensagens").conecta();
  try { return (await k.query("select id_mf id, nome from public.clientes where regexp_replace(coalesce(cpf_cnpj,''), '[^0-9]', '', 'g') = $1 limit 1", [D(cpf)])).rows[0] || null; } finally { await k.end().catch(() => {}); }
}
// cadastra; devolve { ok, id, nome, aviso } ou { existe, id, nome } se o CPF já está no sistema
async function cadastra(b, por) {
  const cpf = D(b.cpf), tel = D(b.tel), nome = String(b.nome || "").trim(), nasc = nascISO(b.nasc), email = String(b.email || "").trim();
  if (nome.split(/\s+/).length < 2) throw Object.assign(new Error("Falta o nome completo (nome e sobrenome)"), { status: 400 });
  if (!cpfOk(cpf)) throw Object.assign(new Error("CPF inválido: confira os 11 números"), { status: 400 });
  if (tel.length < 10) throw Object.assign(new Error("Telefone com DDD"), { status: 400 });
  const ja = await achaCpf(cpf); if (ja) return { existe: true, id: ja.id, nome: ja.nome };
  const end = (await viacep(b.cep)) || {};
  const corpo = { nome, telefone: tel, cpfCnpj: cpf, email, dataNascimento: nasc, cep: D(b.cep), numero: String(b.numero || "").trim(), ...end, observacao: "Pré-cadastro de fechamento pelo WhatsApp (DIANA)" + (por ? " · " + por : "") };
  const T = require("./tool"), cap = { statusCode: 200, headers: {}, setHeader(a, v) { this.headers[a] = v; }, end(x) { this.corpo = x; } };
  await T.comEspelho(cap, c => T.clienteNovo(c, corpo), "espelhaClientes");
  let j = {}; try { j = JSON.parse(cap.corpo || "{}"); } catch (_) {}
  if (cap.statusCode !== 200 || !j.id) throw Object.assign(new Error((j.error && j.error.message) || "O Mercado Fone não cadastrou"), { status: 502 });
  return { ok: true, id: j.id, nome: j.nome || nome, aviso: j.aviso || (end.rua ? "" : "Endereço não achado pelo CEP: complete no Mercado Fone.") };
}
module.exports = { cadastra, achaCpf, cpfOk, nascISO };

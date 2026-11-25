// SEGUNDO CÉREBRO → IA DO ATENDIMENTO
// Lê as notas de vendas do vault do Paulo e monta api/_playbook.json (trechos curtos, por assunto).
// A análise de cada conversa escolhe os trechos que combinam com o que o cliente falou e manda junto para a IA.
// Rodar depois de mudar as notas:  node scripts/playbook.js   (e publicar)
const fs = require("fs"), path = require("path");
const VAULT = process.env.VAULT || "C:/Users/cpaul/Downloads/SEGUNDO CEREBRO/Base de Conhecimento";
const NOTAS = [
  "Miami Place/OBJEÇÃO.md",
  "Miami Place/Respostas que funcionaram (Paulo).md",
  "Miami Place/Psicologia de Vendas - Miami Place (Treinamento da Equipe).md",
  "Vendas pelo WhatsApp - Curso Completo/07 - Os Primeiros 60 Segundos.md",
  "Vendas pelo WhatsApp - Curso Completo/08 - Estrutura de uma Conversa de Venda Completa.md",
  "Vendas pelo WhatsApp - Curso Completo/09 - Áudio x Texto.md",
  "Vendas pelo WhatsApp - Curso Completo/10 - Uso de Mídia na Conversa.md",
  "Vendas pelo WhatsApp - Curso Completo/11 - Leitura de Sinais de Compra.md",
  "Vendas pelo WhatsApp - Curso Completo/13 - O Jogo do Silêncio e do Tempo de Resposta.md",
  "Vendas pelo WhatsApp - Curso Completo/14 - Ancoragem de Preço no Chat.md",
  "Vendas pelo WhatsApp - Curso Completo/15 - Fechamento — Scripts e Gatilhos.md",
  "Vendas pelo WhatsApp - Curso Completo/16 - Objeções Mais Comuns no Chat.md",
  "Vendas pelo WhatsApp - Curso Completo/17 - Pós-venda, Reativação e Indicação.md"
];
// assunto → palavras que o cliente costuma usar (para escolher o trecho certo)
const TEMAS = {
  preco: ["caro", "preço", "preco", "valor", "desconto", "barato", "menos", "orçamento", "orcamento"],
  parcelamento: ["parcel", "vezes", "juros", "cartão", "cartao", "entrada", "pix", "à vista", "a vista"],
  confianca: ["original", "garantia", "procedência", "procedencia", "seminovo", "confiança", "confianca", "golpe", "nota", "bateria"],
  pensar: ["pensar", "ver com", "esposa", "marido", "depois", "mês que vem", "mes que vem", "vou ver"],
  troca: ["troca", "meu iphone", "usado", "dar o meu"],
  silencio: ["sumiu", "não respondeu", "nao respondeu", "visualiz"],
  fechamento: ["quero", "fecha", "separa", "reserva", "vou levar", "como faço", "como faco", "endereço", "endereco", "horário", "horario"],
  midia: ["foto", "vídeo", "video", "mostra", "ver de perto", "pessoalmente"],
  pos_venda: ["comprei", "chegou", "entrega", "defeito", "carregador"]
};
const limpa = s => s.replace(/^---[\s\S]*?---\s*/, "").replace(/>\s*\[![^\]]+\][^\n]*/g, "").replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, "$2").replace(/^>\s?/gm, "").replace(/\*\*/g, "").replace(/\n{3,}/g, "\n\n").trim();
const out = [];
for (const rel of NOTAS) {
  const f = path.join(VAULT, rel); if (!fs.existsSync(f)) { console.log("faltou:", rel); continue; }
  const nota = path.basename(rel, ".md"), txt = limpa(fs.readFileSync(f, "utf8"));
  for (const sec of txt.split(/\n(?=## )/)) {
    const t = sec.replace(/^#+ /gm, "").trim(); if (t.length < 120) continue;
    const titulo = t.split("\n")[0].slice(0, 90), corpo = t.slice(0, 1100), low = t.toLowerCase();
    const temas = Object.entries(TEMAS).filter(([, ps]) => ps.some(p => low.includes(p))).map(([k]) => k);
    out.push({ nota, titulo, texto: corpo, temas });
  }
}
fs.writeFileSync(path.join(__dirname, "..", "api", "_playbook.json"), JSON.stringify({ feito: new Date().toISOString(), temas: TEMAS, trechos: out }));
console.log("playbook:", out.length, "trechos de", NOTAS.length, "notas ·", Math.round(JSON.stringify(out).length / 1024), "KB");

# Gerência de Sucesso: app de iPhone (PWA)

Versão instalável do artefato "Gerência de Sucesso" (claude.ai/artifact/F84psRpTh6ZizTjmdfmkFX).

## Como está montado

| Parte | Arquivo | O que faz |
|---|---|---|
| Telas | `public/index.html` | O mesmo HTML do artefato, com metatags de app de iPhone, login e service worker |
| Ponte | `public/shim.js` | Imita o `window.claude` (mcp, db, user). Os dados ficam **só no aparelho** (IndexedDB), com Baixar/Restaurar backup na aba Como usar |
| Offline | `public/sw.js`, `manifest.webmanifest`, `icon-*.png` | Ícone, tela cheia e abertura sem internet |
| Login | `api/auth.js` | Senha única (`APP_PASSWORD`) que gera um cookie de 1 ano |
| Plano do dia | `api/db.js` | Caixa de entrada no Upstash Redis só para a automação das 8h47 gravar o plano; o app copia para o aparelho |
| Primeira abertura | `api/seed.js` + `api/_seed.json` | Entrega ao aparelho as metas e cobranças que estavam no artefato |
| Dados ao vivo | `api/tool.js` | Chama os servidores MCP do n8n (Mercado Fone e DataCrazy). Só 4 consultas de leitura estão liberadas (vendas, estoque, fluxo de caixa, CRM) |
| Caixa | `api/caixa.js` + `api/_caixa_hist.json` | Histórico de retorno de abril a outubro/2026, vindo da planilha "operação miami" (abas RETORNO). Fica atrás do login |

## Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Nome | O que é |
|---|---|
| `APP_PASSWORD` | Senha para entrar no app |
| `API_TOKEN` | Chave para automações gravarem no banco (plano do dia, importação) |
| `MCP_MERCADO_FONE_URL` | URL de produção do nó "MCP Server Trigger" do Mercado Fone no n8n |
| `MCP_MERCADO_FONE_TOKEN` | Token Bearer desse MCP (se tiver autenticação) |
| `MCP_DATACRAZY_URL` / `MCP_DATACRAZY_TOKEN` | O mesmo para o DataCrazy |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Criadas sozinhas ao conectar o Upstash Redis (aba Storage) |

## Gravar no banco por automação (ex: plano do dia às 8h47)

```
POST https://SEU-APP.vercel.app/api/db
Authorization: Bearer <API_TOKEN>
{"op":"set","path":"plano/2026-10-28","data":{"texto":"...","origem":"Tarefa das 8h47","dia":"2026-10-28"}}
```
`GET /api/db?export=1` (com o mesmo token) devolve o banco inteiro como backup.

## Testar no PC

```
APP_PASSWORD=teste API_TOKEN=tok123 DEV_DB_FILE=dev-db.json MOCK_MCP=1 node scripts/dev.js
```
Abre em http://localhost:3005 com Mercado Fone e DataCrazy simulados.

## Dados do artefato

Na primeira abertura o app copia `api/_seed.json` (gerado de `backup-artefato/`) para o aparelho. Não precisa importar nada.

## Aba Caixa (retorno em dinheiro)

Mesma conta da planilha "RETORNO": de cada venda, quanto virou dinheiro (PIX, dinheiro, débito, cartão) e quanto virou aparelho de troca.
**Balanço de caixa = dinheiro que entrou − custo do que saiu (aparelho + brindes) = lucro − troca.**

- Formas de pagamento: `Consultar_FluxoCaixa` do Mercado Fone. O n8n devolve só as ~100 últimas linhas, então o app guarda cada leitura no aparelho (`caixa/pagamentos`) e o histórico vai crescendo sozinho.
- Meses que o sistema não cobre: `api/_caixa_hist.json`. Para regerar a partir da planilha, baixe cada aba RETORNO em CSV e rode `scripts/importar-caixa.js` (instruções no topo do arquivo).

## Notificação de venda (aba Notificações)

Cada venda finalizada no Mercado Fone vira uma notificação no iPhone, mesmo com o app fechado.

- `api/push.js` confere as vendas de hoje e avisa as novas (uma vez por venda, só das últimas 3 horas). `api/_push.js` faz o Web Push sem bibliotecas (VAPID + aes128gcm).
- Precisa de: `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` na Vercel (já colocadas; gerar de novo com `node scripts/gerar-vapid.js`) e do **Upstash Redis** conectado (guarda os aparelhos inscritos e as vendas já avisadas).
- Quem dispara: a automação do n8n `scripts/n8n-aviso-de-venda.json` (a cada minuto, `POST /api/push {"op":"check"}` com `Authorization: Bearer API_TOKEN`). Com o app aberto, ele mesmo confere a cada 1,5 min.
- Som: com o app fechado o iPhone usa o som padrão dele. Com o app aberto toca o toque escolhido. Toques próprios: arquivo em `public/sons/` + uma linha em `SONS` no `public/index.html`.

## Automação do CRM (DataCrazy)

Toda manhã (n8n `scripts/n8n-crm-do-dia.json`, 7h a cada 2 min) o servidor (`api/crm.js`):
1. Pega quem já comprou (últimas ~300 vendas do Mercado Fone, com telefone).
2. Escolhe ~12 por atendente que trabalha no dia (quem vendeu → o mesmo atendente; Paulo/Loja → quem estiver de turno). Não repete o mesmo cliente por 30 dias.
3. No DataCrazy: acha o lead pelo telefone (ou cria), escreve nas **Notas** a última compra e o que oferecer do estoque (aparelho acima do que ele tem; se não souber, o mais parado), põe o atendente e cria o negócio em **Luiz GDS → Prospectar**, **Lia → Reativar** ou **PAULO → PROSPECTAR** (só esses três funis) (pula quem já tem negócio aberto nesse funil).
4. Monta o **plano do dia** (`plano/AAAA-MM-DD`), que aparece no app para copiar e mandar no grupo.

Folgas: terça a Lívia, quarta o Luiz. Blindagem está **desligada** (`POR_DIA.blindagem = 0` em `api/crm.js`).
No app (aba CRM → Automação do CRM): lista de cada um com botão de WhatsApp e mensagem pronta, e botões "+5 para o Luiz / Lívia / Paulo / quem só comprou acessório". O número da loja (5512997107799) nunca é mexido.

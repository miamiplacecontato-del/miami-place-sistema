# Miami Phone / DIANA / Gerência — guia para o Claude

Dono: Paulo, da loja Miami Place (iPhone, Caraguatatuba). Ele não é programador.
- Responder **sempre em português**, curto e sem jargão.
- Decisões técnicas: decidir sozinho e só relatar no fim.

## Regras de ouro
- **Publicar SÓ quando o Paulo disser "publique"** (ou "faça e publique").
- **Nunca** editar `public/index.html` à mão. Editar `src/*` e rodar `node scripts/montar.js`.
- **Sem janelas de confirmação** no app: a ação acontece no primeiro toque e oferece "Desfazer" (`rcBarraDesfaz(txt, fn)`).
- **Nunca** imprimir ou commitar segredos. Ficam em `.env.segredos`, que já está no .gitignore.
- Toda publicação vai registrada em `C:\Users\cpaul\Downloads\SEGUNDO CEREBRO\Automações\Sistema Miami Phone.md`:
  - uma seção nova `## vNNN`;
  - atualizar a versão na linha "STATUS ATUAL" (linha 17);
  - incluir uma dica "Para vender mais".

## Endereços (um só projeto Vercel: gerencia-sucesso, time gerencia7)
| Site | Endereço |
|---|---|
| Gerência | gerencia-sucesso.vercel.app |
| Miami Phone | miamiphone.miamiplace.com.br |
| DIANA (site de automação/CRM) | diana.miamiplace.com.br |

## Publicar (passo a passo)
1. Subir a versão: trocar `gs-shell-vNNN` em `public/sw.js` (+1).
2. Montar e conferir: `node scripts/montar.js --conferir` (deve dizer "igual").
3. Commit e tag: `git add -A && git commit -m "vNNN: …" && git tag vNNN`.
   - O commit termina com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
4. Deploy: `npx -y vercel@latest deploy --prod --yes --scope gerencia7`.
5. Conferir nos 3 hosts com `curl -s https://HOST/sw.js | grep -o 'gs-shell-v[0-9]*'`.
6. Se o Paulo disser "não mudou": é o cache do PWA. Pedir para tocar em "Atualizar app".

## Estrutura
- **Tela:** `src/` tem 21 partes; a ordem está em `src/ordem.json` e o mapa em `src/LEIA-ME.md`.
  - `17-diana.js`: menu `DMENU` e rotas da DIANA (`mpDiana`).
  - `17b-diana-recupera.js`: Recuperar vendas.
  - `17c-diana-negocios.js`: CRM próprio e cartões SellFlux/Metrito.
  - `22-crm-app.js` e `24-eventos.js`: Conversas (DataCrazy, ou DIANA `w:`).
- **Servidor:** `api/`. **Limite de 12 funções no plano Hobby**, então NÃO criar arquivo novo sem `_` em `api/`.
  - Rotas novas entram como `op=` em um arquivo que já existe, geralmente `api/dc.js` (ex.: `neg_*`, `conect_*`) ou `api/ads.js`.
  - Arquivos `api/_*.js` são bibliotecas, não contam no limite.
- **Relógio:** pg_cron do Supabase a cada 2 min chama `POST /api/ads {op:"relogio"}`, que roda os módulos via `vez(nome, ms)`:
  - instagram, diana, vigia (WAHA), espera (cliente esperando), conectores, negocios, analise, qualidade.
- **Banco:** Supabase Postgres (`SUPABASE_DB_URL`, pooler na porta 6543, modo transação).
  - Conexão de gravação: `require("./_mensagens").conecta()`.
  - Leitura do app: `api/_fonte.js`.
  - **NUNCA usar `SET`/`set session …` no pooler**: vaza para outras conexões (incidente v422 → v424). Para só leitura, usar `begin transaction read only … commit` em cada consulta.
- **Redis:** `store()` de `api/_lib.js`. Não tem `hincrby`; usar hget e hset.
- **Login:**
  - Papéis: `gerente`, `api` (Bearer API_TOKEN), `equipe`, e `user` tipo "app" (vendedores).
  - Funções em `_lib.js`: `requireAuth`, `soDono`, `ehVendApp`, `bloqueiaVendApp`.
- **Integrações:**
  - DataCrazy: `api/_dc.js`, `dcGet(path, body)`; com body é POST; limite de cerca de 30 por minuto por rota.
  - Mercado Fone: sincronizado por `_mfsync.js`.
  - WAHA (WhatsApp próprio): Railway.
  - Gemini: análise do atendimento.
  - Meta (CAPI): `crm.js`.

## Armadilhas que já custaram caro
- **Barras invertidas somem** em patches feitos com `node -e`/heredoc no bash (`/\s+/` vira `/s+/`, `/\D/` vira `/D/`).
  - Usar Edit ou Write, ou `String.fromCharCode(92)`.
  - Depois de patch, procurar `split(/s+/)`, `replace(/D/` e `/^d+`.
- Em scripts de patch com template string, escapar `${` como `\${`.
- `public/index.html` tem cerca de 1,5 MB: não ler inteiro, procurar com Grep em `src/`.

## Testar antes de dizer que funciona
- **Servidor local:** `scripts/dev.js`, com `DEV_DB_FILE` (Redis falso) e o `SUPABASE_DB_URL` real montado a partir de `.env.segredos`.
- **Testes prontos** (na pasta de rascunho da sessão; podem ter sido apagados):
  - `segtest/run.js`: testes de segurança.
  - `ng-ui.js`, `rc-ui.js`: Chrome headless via CDP, cookie forjado com HMAC do `SESSION_SECRET` de teste e host `diana.teste`.
- Conferir de verdade (rodar, abrir, medir). Não confiar só na leitura do código nem no "ok" da API.

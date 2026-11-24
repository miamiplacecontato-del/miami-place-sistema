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

## Atalhos (use em vez de montar comandos à mão — economiza tempo e contexto)
- **Publicar:** `node scripts/publicar.js "o que mudou"` → versão +1, monta, commit+tag, deploy, confere os 3 sites, **backup no segundo cérebro**. Depois só falta a seção `## vNNN` no vault. Detalhes: skill `publicar-miami-phone`.
- **Backup avulso:** `node scripts/backup-vault.js [vNNN] ["o que mudou"]` (código + Supabase + Redis em `SEGUNDO CEREBRO\Backups`). O Paulo quer backup a CADA publicação.
- **Testar tela:** `node scripts/teste/foto.js "<js>" nome.png [largura] ["<js extra>"]` (foto em `%TEMP%\miami-teste`). Detalhes: skill `testar-tela`.
- **Editar código:** skill `editar-codigo-seguro` (patch por script, nunca `node -e` com `\` ou `${`).
- **Trabalho braçal:** pode ir para o agente `executor` (Haiku) — buscar trecho, aplicar troca exata, rodar teste. Decisão, publicação e conversa com o Paulo ficam com o Claude principal.
- `.env.segredos` tem tudo para testar local: SUPABASE_DB_URL, UPSTASH_REDIS_REST_*, GEMINI_API_KEYS, DATACRAZY_API_TOKEN. A chave da Meta só existe na Vercel.
- Se o Paulo disser "não mudou": é o cache do PWA. Pedir "Atualizar app" / Ctrl+Shift+R.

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
- **Servidor local + Chrome:** `scripts/teste/foto.js` já sobe o `scripts/dev.js` (Redis falso, banco real) e abre o Chrome headless logado (host `diana.teste`).
- Módulos novos desde v439: `api/_tendencias.js` + `src/17f-diana-tendencias.js` (Tendências), `api/_playbook.json` (segundo cérebro da IA; refazer com `node scripts/playbook.js`), tela de 3 colunas no fim de `src/22-crm-app.js` (`c3HTML`).
- Conferir de verdade (rodar, abrir, medir). Não confiar só na leitura do código nem no "ok" da API.

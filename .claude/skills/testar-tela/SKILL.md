---
name: testar-tela
description: Use para testar de verdade uma mudança de tela ou de servidor do gerencia-app antes de dizer que funciona (Chrome headless local ou o Chrome do Paulo).
---

Versão: v1

# Passo a passo
1. Teste local (banco Supabase real, Redis falso, Meta falsa), na pasta gerencia-app:
   `ESPERA=8000 node scripts/teste/foto.js "<js que abre a tela>" nome.png 1280 "(async()=>{ ...; return JSON.stringify({...}) })()"`
   - Abrir tela da DIANA: `S.dianaSub="tendencias"; mpVai(false)` · Conversas: `location.hash="#crm/conversas"; setTimeout(()=>{S.tab="crm";S.crmSub="conversas";render(true)},1200)` · Abrir chat: `abreChat({id:"6a6ccbd5bc9c10deea1364f3",nome:"Enzo"})`.
   - `DC_REAL=1` usa as conversas reais do DataCrazy (só leitura). Largura 420 = celular.
   - A foto sai em `%TEMP%\miami-teste\nome.png`: abra com Read e OLHE.
   - `SALVAR=caminho.mp4`: se o JS extra devolver "b64:<base64>", o arquivo é gravado (ex.: vídeo gerado na tela).
   - Vídeo/áudio no Chrome de teste: o foto.js já liga `--autoplay-policy=no-user-gesture-required` (sem isso o som trava a gravação).
2. Função do servidor com dados reais: `node -e` com `require("./api/_arquivo")` depois de carregar o `.env.segredos` (tem SUPABASE_DB_URL, GEMINI_API_KEYS, UPSTASH_*). A chave da Meta só existe na Vercel: teste Instagram/Meta pelo site.
3. Teste no site de verdade (depois de publicar): Chrome do Paulo pela extensão (`mcp__claude-in-chrome__*`), aba já logada em diana.miamiplace.com.br. `location.reload()` primeiro (versão nova). Rotas: `fetch('/api/ads?op=...',{credentials:'same-origin'})`.
4. Verifique: o resultado do JS extra confere o que importa (contagens, texto, campo preenchido) e a linha "erros JS: nenhum". Sem isso, não diga que funciona.

# Lições aprendidas
- v1: depois de publicar, o site recarrega sozinho com a versão nova — um `javascript_tool` longo pode morrer com "target navigated"; rode de novo.

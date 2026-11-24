---
name: editar-codigo-seguro
description: Use antes de alterar src/*.js ou api/*.js do gerencia-app, para não quebrar o código com escapes e sem ler arquivos gigantes.
---

Versão: v3

# Passo a passo
1. Ache só o trecho: `grep -n "texto" src/arquivo.js | cut -c1-200` (as linhas são enormes; nunca leia public/index.html nem arquivo inteiro).
2. Troca pequena e exata → ferramenta Edit (precisa Read das linhas antes) ou `edits` direto.
3. Troca com crases, `${`, barras invertidas ou várias trocas → escreva um script com Write na pasta de rascunho e rode `node script.js`. Dentro do script use `const t=(a,b)=>{if(s.split(a).length!==2)throw ...;s=s.replace(a,()=>b)}` (falha se não achar exatamente 1 vez) e `replace(a,()=>b)` (não interpreta `$`).
4. NUNCA `node -e '...'` com regex com `\` ou com `${` dentro de bash: a barra some (`/\s+/` vira `/s+/`) e o `${` quebra. Nunca `arguments` dentro de arrow function no código da tela.
5. Tela: edite `src/*`, depois `node scripts/montar.js` (ele recusa JS com erro). Servidor: `node -e 'require("./api/arquivo")'` para conferir.
6. Verifique: `node scripts/montar.js --conferir` diz "igual" e o require do api não dá erro; depois rode a skill `testar-tela`.

# Lições aprendidas
- v1: erros que já custaram tempo: `/\D/` virou `/D/` num patch bash; script com template literal quebrou em `${tdN(...)}`; `const rr=arguments[0]` dentro de arrow quebrou o botão.
- v2: em `node -e "..." a b` os argumentos ficam em `process.argv[1]` e `[2]` (não há nome de script) — melhor `cp` + `sed` simples. E caminho do Windows com `\` dentro de `sed` vira lixo (`C:\Users` → `C:SERS`): use `/` ou um nome curto.
- v3: errei de novo com `node -e` numa troca de 1 linha com `/\s+/` (a barra sumiu e o patch falhou). Regra sem exceção: regex com `\` → Edit (com Read da linha antes), nunca `node -e`.

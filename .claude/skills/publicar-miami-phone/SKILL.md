---
name: publicar-miami-phone
description: Use quando o Paulo disser "publique" / "faça e publique" no projeto gerencia-app (Miami Phone, DIANA, Gerência).
---

Versão: v1

# Passo a passo
1. Só publique com "publique" do Paulo. Antes, teste a mudança (skill `testar-tela`).
2. Rode UM comando, na pasta gerencia-app:
   `node scripts/publicar.js "o que mudou, em uma frase"`
   Ele faz: confere o JS do servidor → sobe a versão (`gs-shell-vNNN` em public/sw.js) → monta e confere → commit + tag → deploy (`npx -y vercel@latest deploy --prod --yes --scope gerencia7`) → confere os 3 sites → backup completo no segundo cérebro (código + Supabase + Redis).
3. Registre no vault: acrescente `## vNNN — data · título` no fim de `C:\Users\cpaul\Downloads\SEGUNDO CEREBRO\Automações\Sistema Miami Phone.md` (o que mudou, em linguagem simples, + `> **Para vender mais:** ...`) e troque a versão na linha 17 (`sed -i '17s/vANTIGA/vNOVA/'`).
4. Se o Paulo disser "não mudou": é o cache do PWA. Confira com `curl -s https://diana.miamiplace.com.br/sw.js | grep -o 'gs-shell-v[0-9]*'` e peça "Atualizar app" / Ctrl+Shift+R.
5. Verifique: a saída do script mostra `✓` nos 3 sites e `backup ok: ...`. Se algum site ficou `✗`, rode o curl de novo depois de 1 min (a Vercel às vezes demora) antes de dizer que publicou.

# Lições aprendidas
- v1: antes do script, cada publicação eram ~6 comandos montados à mão; a gerencia-sucesso.vercel.app às vezes responde a versão antiga por ~1 min — o script já espera e tenta 8 vezes.

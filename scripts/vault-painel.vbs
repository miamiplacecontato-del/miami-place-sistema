' Roda scripts/vault-painel.js sem abrir janela (tarefa do Windows "Miami - Painel da operacao", a cada 60 min)
Set s = CreateObject("WScript.Shell")
s.Run """C:\Program Files\nodejs\node.exe"" ""C:\Users\cpaul\Downloads\gerencia-app\scripts\vault-painel.js""", 0, False

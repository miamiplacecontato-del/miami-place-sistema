' Roda scripts/vault-ofertas.js sem abrir janela (tarefa do Windows "Miami - Ofertas no segundo cerebro", a cada 30 min)
Set s = CreateObject("WScript.Shell")
s.Run """C:\Program Files\nodejs\node.exe"" ""C:\Users\cpaul\Downloads\gerencia-app\scripts\vault-ofertas.js""", 0, False

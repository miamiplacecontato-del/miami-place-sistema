# Partes da tela (public/index.html)

A tela do app é montada a partir destas partes, na ordem de `ordem.json`.

- **Para mexer:** edite a parte certa aqui em `src/` (nunca direto no `public/index.html`).
- **Antes de publicar:** `node scripts/montar.js`. Ele confere o JavaScript e só grava se estiver sem erro.
- **Para conferir se está tudo montado:** `node scripts/montar.js --conferir`

| Parte | O que tem |
|---|---|
| 00-topo / 02-meio / 99-fim | HTML, abertura, tema do site |
| 01-estilo.css | estilos |
| 10-base | configuração, estado, conexões, navegação, componentes |
| 11-hoje-metas | Hoje, comparativo de vendedores, metas |
| 12-estoque | estoque, cadastro pela foto da caixa, pedido |
| 13-crm-equipe | CRM, equipe/alinhamento, reclamações |
| 14-ads | anúncios, pixel, IA de anúncios, controle de tráfego, quadro do CRM |
| 15-vendas-caixa | nova venda, menu de vendas, caixa, lucro real |
| 16-miami-phone | consultas do banco, Pixels, PDV rápido |
| 16z-diana-ds | DIANA: sistema de design (paleta oficial, Inter, ícones Lucide, botões .dbtn, cartões .dcard, campos .dinput, badges, skeleton) |
| 17-diana | DIANA, Meta Ads, qualidade dos leads, análise do atendimento, Instagram, imprimir |
| 17b-diana-recupera | Recuperar vendas (clientes parados com a mensagem de retomada pronta) |
| 17d-diana-instagram | Instagram: Análise (esta semana × semana passada) e Automações (comentário/direct) |
| 17e-diana-atendimento | Atendimento: conversas por dia, conversão, iPhone na troca; abas que juntam Atendimento/CRM e Fluxos/Recuperar/Modelos |
| 18-diana-automacoes | editor de automações (estilo DataCrazy) |
| 19-acesso-site-os | acessos, venda do site, cupons, OS, peças, dinheiro, retorno, oferta do grupo |
| 20-fidelidade-trocas | Miami 12 (películas), trocas e devoluções |
| 21-comissoes-config | comissões, notificações, automação do CRM, configuração |
| 22-crm-app | CRM dentro do app (DataCrazy ao vivo), CRM Hoje |
| 23-ferramentas | calculadora, processos, projetos, liderança, estudos, guia, ajuda |
| 24-eventos | cliques e eventos da tela |

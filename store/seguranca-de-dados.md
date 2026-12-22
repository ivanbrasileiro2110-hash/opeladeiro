# Respostas para "Segurança dos dados" (Google Play) e "Privacidade do app" (Apple)

O app coleta e vincula ao usuário (não vende nem usa para publicidade; não rastreia entre apps):

| Dado | Finalidade | Opcional |
|---|---|---|
| E-mail | Conta e login (e-mail e senha ou Login com Google) | Não |
| Nome, apelido, foto de perfil | Funcionamento (aparecer na pelada) | Foto: sim |
| Data de nascimento | Verificar idade (personagem 3D só para maiores de 18) | Sim |
| Fotos de rosto (só para gerar o personagem 3D) | Geração de imagem por IA (Google Gemini). NÃO são armazenadas: somem ao fim da geração. Só a imagem final gerada fica salva | Sim |
| Dados do jogo (presença, gols, notas, votos, caixinha) | Funcionamento | Não |
| Identificador do aparelho para notificações (token push, Firebase/APNs) | Notificações | Sim |
| Histórico de compras (status da assinatura, via Google Play/App Store e RevenueCat) | Liberar o plano Pro | Sim |
| Logs de erros (mensagem de erro, aparelho/navegador, sem dados pessoais) | Diagnóstico | Não |

Respostas Google Play:
- Compartilha dados com terceiros: Fotos de rosto são enviadas ao Google (Gemini) apenas para gerar a imagem, sem armazenamento (declarar como "processamento por prestador de serviço"). Os demais prestadores (Supabase, Vercel, Firebase, RevenueCat) tratam dados em nome do app.
- Dados criptografados em trânsito: Sim (HTTPS).
- Usuário pode pedir exclusão: Sim, no app (Perfil > Excluir minha conta) e por e-mail. URL de exclusão: https://opeladeiro.com.br/excluir-conta/ · Privacidade: https://opeladeiro.com.br/privacidade/
- Público: 13+ (não é direcionado a crianças). Personagem 3D por IA: só maiores de 18.
- Anúncios: Não.
- Compras no app: Sim (assinatura Pro por pelada, mensal e anual, com 14 dias grátis, e campeonato avulso).
- Categorias a marcar: Informações pessoais (nome, e-mail, ID de usuário), Fotos, Informações de compra, Atividade no app, Informações do aparelho (ID para notificações), Registros de falhas.

Respostas Apple (Nutrition Labels): Dados vinculados à identidade: Informações de contato (e-mail, nome), Conteúdo do usuário (fotos), Compras, Identificadores (ID de usuário, ID do aparelho), Diagnósticos. Usados para: Funcionalidade do app. Rastreamento: Não.

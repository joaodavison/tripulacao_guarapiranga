 # Tecnologias
 
 O site deve utilizar Javascript e banco de dados para usuários e eventos.
 
 # Tela inicial

O site deve possuir uma tematica relacionada a competição de veleiros.

Se o usuário não estiver logado, a página inicial deve mostrar opções de cadastro e login, o calendario de eventos do mês atual e um texto pedindo para logar para poder utilizar o site.

Se o usuário não estiver logado, clicar em um evento no calendário não deve ter efeito.

Para qualquer usuário, mesmo deslogado, o site deve possuir uma função de pesquisa de eventos e de usuários.

Quando o usuário estiver logado, os botões "Cadastrar evento" e "Buscar tripulantes" na página inicial devem ter a mesma cor de fundo.

A imagem de fundo da página inicial deve mostrar mais de um veleiro.
 
# Cadastro e Login

O site deve permitir o cadastro de usuários com email e senha.

Ao realizar o cadastro, os dados do usuário devem ser gravados no banco de dados e a conta criada deve permitir que ele faça login.

O site deve permitir o login de usuários com email e senha.

# Perfil 

O site deve permitir o usuário definir para o seu perfil: apelido, idade, tempo de experiência.

O site deve permitir o usuário definir uma foto para seu perfil.

O site deve permitir ao usuário cadastrar os barcos que possui: nome, modelo e foto.
 
# Cadastro de evento

Se o usuário estiver logado, ao clicar sobre o botão "Cadastrar evento", o site deve abrir uma página para o cadastro de nome do evento, data (um ou mais dias), classes participantes (uma ou mais, entre M.O., laser, star, hobiecat), e link opcional para Aviso de Regata.

O eventos podem ser de um dia ou mais. No caso de múltiplos dias, todos devem ficar associados ao evento.

# Entrar em evento

Se o usuário estiver logado, ao clicar sobre um evento no calendário, o site deve abrir uma página com as opções "Estou disponível" e "Tenho barco".

Se o usuário estiver logado, ao clicar sobre o botão "Estou disponível", o site deve deve abrir uma página de texto com as regras de funcionamento do site e em seguida exibir um cadastro para a função pretendida e um campo de texto livre para ele se apresentar, sugerindo contar a sua experiência.

Após o preenchimento inicial, esta página do "Estou disponível" ficará disponível para visualização e edição.

Se o evento possuir mais de um dia, o site deve mostrar check boxes para o usuário informar os dias de disponibilidade.

Se o usuário estiver logado, ao clicar sobre o botão "Tenho barco", o site deve abrir uma página onde ele deve selecionar o barco que possui que participará do evento e informar os nomes da tripulação confirmada em campos de texto individuais. A tela deve exibir inicialmente três campos para nomes e permitir adicionar novos campos.

Após o preenchimento inicial, esta página do "Tenho barco" ficará disponível para visualização e edição.

Na tela "Tenho barco", deve haver um botão "Quero buscar tripulação". Ao clicá-lo, os dados do formulário, incluindo o barco e os nomes preenchidos, devem ser salvos antes de abrir a tela de busca por usuários. Se o salvamento falhar, a tela de busca não deve ser aberta.

# Busca de usuários

O site deve apresentar a lista de usuários, que quando clicado, mostrar todos os detalhes do perfil dele.

Na lista de usuários, deve haver a opcao Convidar.

Se um usuário receber um convite, este deve aparecer em um icone de notificação que quando clicado mostrará os detalhes do evento e do barco solicitante, assim como as opções de "Aceitar" ou "Recusar".

Quando o convidado aceitar ou recusar um convite, o usuário solicitante deve receber uma notificação sobre sua decisão. 

Se o usuário aceitar o convite, ele deve ser adicionado à tripulação do barco no evento associado.

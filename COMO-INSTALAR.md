# Como colocar o Checklist ABTS no ar

Você faz isto uma vez só, de preferência no computador. Depois, os celulares se atualizam pelo próprio aplicativo.
Os nomes dos botões do Firebase e do GitHub podem mudar um pouco.

## 1. Servidor da lista (Firebase, plano grátis)

1. Entre em https://console.firebase.google.com com uma conta Google e crie um projeto, por exemplo `checklist-abts`. Pode desligar o Analytics.
2. Abra **Realtime Database** (não é o Firestore), clique em **Criar banco de dados** e escolha o **modo bloqueado**.
3. Na aba **Regras**, apague tudo, cole o conteúdo de `firebase-regras.json` e clique em **Publicar**.
4. Abra **Authentication**, clique em **Começar** e ative **E-mail/senha**.
5. Na aba **Usuários**, adicione estes dois, com senhas diferentes de pelo menos 8 caracteres:
   - `admin@example.com`: a sua senha. Só ela altera a lista de materiais.
   - `guarnicao@example.com`: a senha que você passa para a guarnição.

   Os e-mails precisam ser exatamente esses. Eles não existem de verdade; no aplicativo só se digita a senha.
6. Copie dois dados:
   - o endereço do banco, no alto da aba **Dados** (começa com `https://`);
   - a **chave de API da Web**, em **Configurações do projeto > Geral**. Se ela não aparecer, adicione um app da Web nessa mesma tela.
7. O arquivo `app/src/main/assets/config.js` guarda esses dois dados (já está preenchido com o projeto `checklist-abts`).

## 2. Gerador do aplicativo (GitHub, grátis)

1. Crie uma conta em https://github.com e um repositório **público**, por exemplo `checklist-abts`, sem nenhum arquivo.
   Ele precisa ser público para os celulares baixarem as versões novas. Ali ficam só o programa e o brasão.
   Materiais, comandantes, conferências e senhas ficam apenas no Firebase e só aparecem para quem entra com a senha.
2. No repositório, abra **Settings > Secrets and variables > Actions > New repository secret**.
   - Nome: `CHAVE_APP`
   - Valor: todo o conteúdo do arquivo `chave-secreta-do-app.txt`
3. Abra **Settings > Pages** e, em **Source**, escolha **GitHub Actions**. Isso cria o endereço usado no iPhone.
4. Na página do repositório, clique em **uploading an existing file** e arraste **tudo o que está dentro** da pasta `checklist-abts`, incluindo a pasta `.github`. Clique em **Commit changes**.
   - No Mac, a pasta `.github` fica oculta. Aperte Cmd + Shift + ponto para vê-la.
   - **Nunca envie** `chave-secreta-do-app.txt` para o repositório.
5. Abra a aba **Actions** e espere a tarefa "Gerar aplicativo" ficar verde.
6. Mande os links para a guarnição:
   - **Android:** a página **Releases**, onde está `checklist-abts.apk`.
   - **iPhone:** o endereço que aparece em **Settings > Pages** (`https://SEU-USUARIO.github.io/checklist-abts/`).

Guarde `chave-secreta-do-app.txt` em lugar seguro. Sem ela, os celulares recusam as próximas versões e será preciso desinstalar e instalar de novo.

## 3. Primeiro acesso

1. Entre **você primeiro**, como **Administrador**. Na tela **Lista**, toque em **Importar lista** e escolha o arquivo `lista-de-materiais.txt`. Isso é feito uma vez só.
   Não envie esse arquivo ao GitHub.
2. Depois a guarnição instala e entra como **Guarnição**. O Android pede autorização para instalar apps de fora da Play Store.

**No iPhone:** abra o endereço no Safari, toque em **Compartilhar > Adicionar à Tela de Início** e abra pelo ícone. Entre com a senha já dentro do aplicativo aberto pelo ícone.

## 4. Se o Android bloquear a instalação

Desde 30/09/2026, o Google exige registro do desenvolvedor para apps no Brasil. Se aparecer aviso de aplicativo não registrado, há dois caminhos:
- criar uma conta gratuita de **distribuição limitada** no Android Developer Console, registrar o app `br.checklist.abts` e convidar os celulares (há limite de aparelhos);
- em cada celular, ativar o **fluxo avançado** do Android, que tem espera de um dia.

Enquanto isso, o Android também pode usar o endereço do iPhone: abra no Chrome e escolha **Adicionar à tela inicial**.

## Quantos celulares

O plano grátis do Firebase aceita 100 conexões ao mesmo tempo, e cada aparelho com o aplicativo aberto na tela usa uma. Cinquenta celulares cabem com folga.

## Mudanças depois

| O que mudar | Como | O que os celulares fazem |
|---|---|---|
| Materiais, quantidades, compartimentos, viaturas | No aplicativo, tela **Lista**, como administrador | Recebem sozinhos, sem versão nova |
| Telas ou funções do aplicativo | Envie os arquivos alterados ao GitHub e escreva o que mudou em `novidades.txt` | Mostram "Versão nova disponível" com o botão **Atualizar** |

## Brasão

O brasão está em `app/src/main/assets/brasao.png` (topo), `icone.png` (iPhone) e nas pastas `res` (ícone do Android).

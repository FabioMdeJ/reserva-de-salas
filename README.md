# Reserva_Salas

Aplicação web desenvolvida com Next.js para consulta de salas e criação de reservas por hora. O sistema permite que visitantes consultem a disponibilidade e solicitem uma reserva sem precisar criar uma conta.

O projeto está em desenvolvimento, com interface web, APIs para gerenciamento de salas, consulta de disponibilidade e criação de reservas de visitantes.

## Status do projeto

### Implementado

- Interface em Next.js para listar salas ativas e exibir descrição e valor por hora.
- API para consultar e cadastrar salas.
- API para consultar horários disponíveis, considerando o expediente e as reservas existentes no banco de dados.
- Fluxo de reservas de visitantes com validação no servidor.
- Prevenção de conflitos entre reservas simultâneas.
- Reservas pendentes com expiração após 15 minutos.
- Tratamento de datas e horários no fuso `America/Sao_Paulo`.
- Persistência de dados com PostgreSQL e Prisma ORM.
- Migrações do banco de dados versionadas no projeto.
- Área administrativa para gerenciar salas, protegida por login ADMIN.
- Limitação compartilhada de tentativas de login e validação de origem nas operações administrativas.

### Pendente

- Integração de pagamentos com o Asaas, incluindo cobrança sandbox e webhooks autenticados.
- Gerenciamento administrativo de reservas.
- Envio de e-mails.

## Tecnologias utilizadas

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- PostgreSQL
- Prisma 7 com adaptador `pg`

## Pré-requisitos

Antes de executar o projeto, instale:

- Node.js e npm.
- PostgreSQL.
- Git, para clonar o repositório.

## Configuração local

### 1. Clone o repositório

```bash
git clone https://github.com/FabioMdeJ/reserva-de-salas.git
cd reserva-de-salas
```

### 2. Instale as dependências

```bash
npm ci
```

### 3. Configure as variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto e configure a variável `DATABASE_URL` com os dados do seu PostgreSQL.

Exemplo com valores fictícios:

```dotenv
DATABASE_URL="postgresql://USUARIO:SUA_SENHA_LOCAL@localhost:5432/reserva_salas?schema=public"
```

Substitua `USUARIO` e `SUA_SENHA_LOCAL` pelas credenciais do seu ambiente.

Crie o banco de dados `reserva_salas` no PostgreSQL, caso ainda não exista.

**Importante:** nunca publique o arquivo `.env` nem inclua senhas, tokens ou outras credenciais reais no Git.

### 4. Confira e aplique as migrações do banco de dados

Com o PostgreSQL em execução, confirme que `DATABASE_URL` aponta para o banco local/homologação correto e confira o estado:

```bash
npx prisma migrate status
```

Faça um backup restaurável antes de aplicar migrations. Depois de revisar o destino e o backup, aplique somente as migrations versionadas:

```bash
npx prisma migrate deploy
```

Não use esse procedimento contra produção nesta etapa. A migration `20261106000000_admin_login_rate_limit` cria a tabela usada pelo limitador administrativo; o login depende dessa tabela.

### 5. Gere o Prisma Client

```bash
npx prisma generate
```

### 6. Inicie a aplicação

```bash
npm run dev
```

### 7. Acesse o sistema

Abra o navegador em:

[http://localhost:3000](http://localhost:3000)

## Endpoints da API

### Salas

- `GET /api/salas` — consulta somente as salas ativas para visitantes.
- `POST /api/salas` — cadastra uma sala; exige uma sessão ADMIN.

### Administração

- `POST /api/admin/login` — inicia uma sessão administrativa.
- `POST /api/admin/logout` — encerra a sessão no navegador.
- `GET /api/admin/salas` — lista todas as salas; exige ADMIN.
- `POST /api/admin/salas` — cadastra uma sala; exige ADMIN.
- `PATCH /api/admin/salas/:salaId` — edita ou ativa/desativa uma sala; exige ADMIN.
- `DELETE /api/admin/salas/:salaId` — exclui a sala apenas se não houver reservas vinculadas; exige ADMIN.

### Acessar e administrar

Com o primeiro administrador provisionado e as migrations aplicadas, abra `http://localhost:3000/admin/login`. Após entrar, o painel fica em `/admin` e o gerenciamento de salas em `/admin/salas`. Para cadastrar ou editar, informe o valor por hora; para salas com reservas históricas, desative em vez de excluir.

Exemplo de corpo JSON para cadastro:

```json
{
  "nome": "Sala de reunião",
  "descricao": "Espaço para reuniões e atendimentos.",
  "valorHora": 80
}
```

### Primeiro administrador

Não existe cadastro administrativo público. Configure `ADMIN_SESSION_SECRET` no arquivo local de ambiente, sem versioná-lo. Gere um segredo aleatório com:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Copie o resultado para `ADMIN_SESSION_SECRET` no `.env` local. O valor deve ter pelo menos 32 bytes. O cookie da sessão é HttpOnly, SameSite Strict, dura oito horas e usa Secure em produção. O servidor consulta o usuário e o papel ADMIN em cada requisição protegida.

Para criar o primeiro administrador, abra um PowerShell interativo na raiz do projeto. A senha é digitada como SecureString e passada temporariamente ao processo; o script não a imprime nem grava no repositório:

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host "E-mail do administrador"
$env:ADMIN_BOOTSTRAP_NAME = Read-Host "Nome do administrador"
$senhaSegura = Read-Host "Senha (mínimo 12 caracteres)" -AsSecureString
$env:ADMIN_BOOTSTRAP_PASSWORD = [System.Net.NetworkCredential]::new("", $senhaSegura).Password
try {
  node scripts/bootstrap-admin.mjs
} finally {
  Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL -ErrorAction SilentlyContinue
  Remove-Item Env:ADMIN_BOOTSTRAP_NAME -ErrorAction SilentlyContinue
  Remove-Item Env:ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  Remove-Variable senhaSegura -ErrorAction SilentlyContinue
}
```

O script exige `DATABASE_URL`, gera hash bcrypt e recusa qualquer e-mail que já exista; ele nunca converte automaticamente uma conta CLIENTE em ADMIN. Depois, acesse `/admin/login`.

Para conferir administradores existentes sem consultar nem exibir hashes de senha, execute na raiz do projeto:

```powershell
node scripts/list-admins.mjs
```

Para redefinir a senha de um administrador existente (e opcionalmente trocar seu e-mail), execute:

```powershell
node scripts/reset-admin-password.mjs
```

O comando solicita o e-mail atual, o novo e-mail (pressione Enter para manter o atual), a nova senha e sua confirmação. A senha não aparece enquanto é digitada. Ela segue as mesmas regras do provisionamento: mínimo de 12 caracteres e máximo de 72 bytes. O script atualiza somente a linha do usuário ADMIN informado, recusa e-mails já usados por qualquer conta e não altera outros usuários, reservas ou tabelas. Execute ambos os comandos em um PowerShell interativo aberto na raiz; o `DATABASE_URL` é carregado silenciosamente do `.env` local.

Para testar o login real sem alterar credenciais, inicie `npm run dev` na porta 3000 e execute:

```powershell
node scripts/verify-admin-login.mjs
```

O teste pede e-mail e senha, verifica o bcrypt contra o PostgreSQL, envia a autenticação à API local, testa o cookie e as páginas `/admin` e `/admin/salas`, e encerra a sessão. Ele imprime apenas os resultados das verificações, nunca credenciais, hash ou cookie.

Se o terminal integrado não permitir a entrada oculta do Node, use este fallback no PowerShell. As senhas são lidas como `SecureString`, convertidas apenas em memória e enviadas ao Node por stdin em base64; não são exibidas, passadas em argumentos ou gravadas em variáveis de ambiente:

```powershell
$emailAtual = Read-Host "E-mail atual do administrador"
$novoEmail = Read-Host "Novo e-mail (Enter mantém o atual)"
$senhaSegura = Read-Host "Nova senha (mínimo 12 caracteres)" -AsSecureString
$confirmacaoSegura = Read-Host "Confirme a nova senha" -AsSecureString
$ptrSenha = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($senhaSegura)
$ptrConfirmacao = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($confirmacaoSegura)
try {
  $senha = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrSenha)
  $confirmacao = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrConfirmacao)
  $dados = [ordered]@{
    emailAtual = $emailAtual
    novoEmail = $novoEmail
    senha = $senha
    confirmacao = $confirmacao
  } | ConvertTo-Json -Compress
  $entradaSegura = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($dados))
  $entradaSegura | node scripts/reset-admin-password.mjs --stdin-json-base64
  if ($LASTEXITCODE -ne 0) {
    Write-Error "A redefinição falhou; consulte a mensagem técnica segura acima."
  }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrSenha)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrConfirmacao)
  $senha = $null
  $confirmacao = $null
  $dados = $null
  $entradaSegura = $null
  $senhaSegura.Dispose()
  $confirmacaoSegura.Dispose()
  Remove-Variable emailAtual, novoEmail, senhaSegura, confirmacaoSegura, ptrSenha, ptrConfirmacao -ErrorAction SilentlyContinue
}
```

Para executar o teste real de login pelo mesmo fallback seguro, use este bloco:

```powershell
$emailAdmin = Read-Host "E-mail do administrador"
$senhaAdminSegura = Read-Host "Senha do administrador" -AsSecureString
$ptrSenhaAdmin = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($senhaAdminSegura)
try {
  $senhaAdmin = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrSenhaAdmin)
  $dadosLogin = [ordered]@{ email = $emailAdmin; senha = $senhaAdmin } | ConvertTo-Json -Compress
  $entradaLogin = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($dadosLogin))
  $entradaLogin | node scripts/verify-admin-login.mjs --stdin-json-base64
  if ($LASTEXITCODE -ne 0) {
    Write-Error "A verificação falhou; consulte os resultados seguros exibidos pelo script."
  }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrSenhaAdmin)
  $senhaAdmin = $null
  $dadosLogin = $null
  $entradaLogin = $null
  $senhaAdminSegura.Dispose()
  Remove-Variable emailAdmin, senhaAdminSegura, ptrSenhaAdmin -ErrorAction SilentlyContinue
}
```

Tentativas de login são limitadas por conta administrativa e pelo IP encaminhado pelo proxy: até 10 por conta e 30 por IP em janelas de 15 minutos. Os identificadores da tabela são HMACs, não e-mails ou endereços IP em texto. O limitador usa PostgreSQL para funcionar entre várias instâncias. Antes de publicar esta versão, aplique a migração `20261106000000_admin_login_rate_limit`. O proxy de produção deve sobrescrever `X-Forwarded-For` com o endereço real do cliente; não confie nesse cabeçalho se o servidor puder ser acessado sem o proxy confiável.

### Disponibilidade

- `GET /api/disponibilidade?salaId=<id>&data=AAAA-MM-DD` — consulta os horários disponíveis para uma sala em determinada data.

A consulta considera as reservas pendentes ainda válidas e as reservas confirmadas existentes no banco de dados.

### Reservas

- `POST /api/reservas` — cria uma reserva pendente para um visitante.

Os dados da solicitação incluem:

- `salaId`: identificador da sala.
- `data`: data da reserva, no formato `AAAA-MM-DD`.
- `horaInicio`: horário de início, no formato `HH:mm`.
- `nome`: nome do visitante.
- `email`: e-mail do visitante.
- `telefone`: telefone do visitante, opcional.

Uma reserva pendente bloqueia o horário por 15 minutos. Após esse período, ela pode expirar e deixar de bloquear a disponibilidade, conforme as regras implementadas no sistema.

### Teste de concorrência com PostgreSQL isolado

O teste `tests/reserva-postgres.integration.test.mjs` só é executado quando `TEST_DATABASE_URL` aponta para um banco dedicado cujo nome começa com `reserva_salas_test_`. Aponte a variável apenas para um banco de teste com as migrations já aplicadas; o teste cria uma sala e reservas sintéticas e remove esses registros ao terminar. Não use `DATABASE_URL` de desenvolvimento com dados reais nem uma URL de produção.

No PowerShell, configure a variável somente na sessão de teste e rode:

```powershell
$env:TEST_DATABASE_URL = "postgresql://USUARIO:SENHA@localhost:5432/reserva_salas_test_local?schema=public"
node --test tests/reserva-postgres.integration.test.mjs
Remove-Item Env:TEST_DATABASE_URL
```

O exemplo contém placeholders fictícios. O teste não cria o banco nem aplica migrations automaticamente.

## Regras de funcionamento

O sistema utiliza o fuso horário `America/Sao_Paulo` para tratar as datas, os horários e a validação de horários futuros.

O expediente configurado é:

- **Segunda a sexta-feira:** das 08h às 18h.
- **Sábado:** das 08h às 12h.
- **Domingo:** sem expediente.

A disponibilidade é organizada em intervalos de uma hora.

## Próximas etapas

1. Implementar e testar a integração do Asaas em sandbox, com idempotência e webhooks autenticados.
2. Gerenciar reservas na área administrativa.
3. Implementar o envio de e-mails para notificações relacionadas às reservas.
4. Ampliar os testes integrados, incluindo concorrência contra PostgreSQL isolado.
5. Revisar e aplicar as migrations pendentes em cada ambiente após backup.

## Segurança

- Não versionar arquivos `.env`.
- Não publicar credenciais reais no repositório.
- Utilizar variáveis de ambiente para configurar o acesso ao banco de dados.
- Verificar o estado das migrações antes de executar comandos que alterem o banco.

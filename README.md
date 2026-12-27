# LIBRASstudy

Plataforma web para aprender **LIBRAS** (Língua Brasileira de Sinais) com feedback em tempo real pela câmera. O reconhecimento das mãos roda **inteiramente no navegador**: nenhuma imagem da câmera é enviada ao servidor.

> Projeto iniciado como TCC do ensino técnico (2024) e em evolução para um MVP.

## Estrutura

```
backend/            API em Go (net/http + MySQL)
  migrations/       esquema do banco versionado (goose)
  BACKLOG_LBS.md    backlog com tarefas LBS-xxx
src/                app React com reconhecimento de gestos (legado, será migrado)
index/ View/ Js/    site estático antigo (legado)
CLAUDE.md           convenções do repositório e regras de segurança
```

## Rodando o backend

Pré-requisitos: Go 1.26.12+ (qualquer Go a partir do 1.21 baixa essa versão sozinho) e MySQL 8 ou MariaDB 10.4+ (o do XAMPP serve).

1. Crie o banco (ex.: `CREATE DATABASE libras_study;`) e um usuário com acesso a ele.
2. Copie `backend/.env.example` para `backend/.env` e preencha.
3. Aplique as migrations (dentro de `backend/`):
   ```bash
   go run github.com/pressly/goose/v3/cmd/goose@v3.30.2 -dir migrations mysql "USER:PASS@tcp(127.0.0.1:3306)/libras_study?parseTime=true" up
   ```
   > ⚠️ **Nunca importe os arquivos de `migrations/` no phpMyAdmin.** Cada um contém também o comando que desfaz a migration (`DROP TABLE`), e o phpMyAdmin executa tudo, apagando os dados. Use sempre o goose.
4. Suba a API:
   ```bash
   go run .
   ```
   Ela responde em `http://localhost:8080`.

### API

| Rota | Acesso | Corpo |
|---|---|---|
| `GET /health` | público | — |
| `POST /auth/register` | público | `{nome, email, password}` |
| `POST /auth/login` | público | `{email, password}` → cookie de sessão |
| `POST /auth/logout` | público | — |
| `GET /me` | logado | — |
| `PUT /me` | logado | `{nome, email, currentPassword?}` (senha atual só ao trocar o e-mail) |
| `PUT /me/password` | logado | `{currentPassword, newPassword}` |
| `DELETE /me` | logado | `{currentPassword}` |

A sessão fica num cookie `HttpOnly`; o frontend deve chamar a API com `credentials: "include"` e estar listado em `ALLOWED_ORIGINS`. Em desenvolvimento local via http, use `COOKIE_SECURE=false`.

### Testando pelo Postman

Importe `backend/postman/LibrasStudy.postman_collection.json` (Postman → **Import**) e rode a collection inteira, em ordem. Requer as migrations aplicadas e `COOKIE_SECURE=false` no `backend/.env`. Cada execução cria um usuário de teste e o exclui no final. Mais de 2 execuções em 15 minutos esbarram no limite de tentativas de login (o cadastro também tem limite, de 40 por hora por IP); reinicie a API para zerar.

Verificações locais (o CI do GitHub roda estas e outras a cada push, inclusive a collection do Postman):

```bash
gofmt -l .   # deve sair vazio
go vet ./...
go test ./...
```

## Rodando o frontend (legado)

```bash
npm install
npm start    # http://localhost:3000
```

O site estático em `index/` e `View/` ainda aponta para uma API antiga que não existe mais. Ele será substituído pela migração do frontend.

## Contribuindo

- Escolha uma tarefa em `backend/BACKLOG_LBS.md`.
- Desenvolva e teste na branch `develop`; commits em português, no imperativo.
- Quando a `develop` estiver estável, abra o PR `develop → main` com a evidência de que `go vet` e `go test` passaram.

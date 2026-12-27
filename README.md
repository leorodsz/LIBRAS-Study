# LIBRASstudy

Plataforma web para aprender **LIBRAS** (Língua Brasileira de Sinais) com feedback em tempo real pela câmera. O reconhecimento das mãos roda **inteiramente no navegador**: nenhuma imagem da câmera é enviada ao servidor.

> Projeto iniciado como TCC do ensino técnico (2024) e em evolução para um MVP.

## Estrutura

```
backend/            API em Go (net/http + MySQL)
  migrations/       esquema do banco versionado (goose)
  BACKLOG_LBS.md    backlog com tarefas LBS-xxx
frontend/           site em React + Vite + TypeScript (ver frontend/README.md)
src/                app React antigo (legado, substituído por frontend/)
index/ View/ Js/    site estático antigo (legado, substituído por frontend/)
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
| `GET /lessons` | público | — |
| `GET /me` | logado | — |
| `PUT /me` | logado | `{nome, email, currentPassword?}` (senha atual só ao trocar o e-mail) |
| `PUT /me/password` | logado | `{currentPassword, newPassword}` |
| `DELETE /me` | logado | `{currentPassword}` |
| `GET /me/progress` | logado | — |
| `POST /me/lessons/{id}/complete` | logado | `{resultados: [{sinal, acertou}]}` → XP ganho e progresso |
| `GET /ranking` | logado | — |
| `PUT /me/ranking` | logado | `{apelido}` (entra no ranking ou troca o apelido) |
| `DELETE /me/ranking` | logado | — |

As lições e o XP de cada uma ficam em `backend/services/lessons.go`. O acerto dos sinais é avaliado no navegador, porque o vídeo não sai de lá; por isso o servidor não confia em pontos enviados: ele dá um XP fixo por lição, na ordem da trilha, com teto diário para repetições.

A sessão fica num cookie `HttpOnly`; o frontend deve chamar a API com `credentials: "include"` e estar listado em `ALLOWED_ORIGINS`. Em desenvolvimento local via http, use `COOKIE_SECURE=false`.

### Testando pelo Postman

Importe `backend/postman/LibrasStudy.postman_collection.json` (Postman → **Import**) e rode a collection inteira, em ordem. Requer as migrations aplicadas e `COOKIE_SECURE=false` no `backend/.env`. Cada execução cria um usuário de teste e o exclui no final. Mais de 2 execuções em 15 minutos esbarram no limite de tentativas de login (o cadastro também tem limite, de 40 por hora por IP); reinicie a API para zerar.

Verificações locais (o CI do GitHub roda estas e outras a cada push, inclusive a collection do Postman):

```bash
gofmt -l .   # deve sair vazio
go vet ./...
go test ./...
```

## Rodando o frontend

Pré-requisitos: Node.js 22 (LTS) e, para cadastro e login, a API rodando em `http://localhost:8080`.

```bash
cd frontend
npm ci            # instala as dependências
npm run modelo    # baixa o modelo que reconhece a mão (só na primeira vez)
npm run dev       # http://localhost:5173
```

Detalhes, decisões de segurança e publicação: [`frontend/README.md`](frontend/README.md).

As pastas `src/`, `index/`, `View/` e `Js/` são do site antigo e não funcionam mais: chamam uma API que não existe.

## Contribuindo

- Escolha uma tarefa em `backend/BACKLOG_LBS.md`.
- Desenvolva e teste na branch `develop`; commits em português, no imperativo.
- Quando a `develop` estiver estável, abra o PR `develop → main` com a evidência de que `go vet` e `go test` passaram.

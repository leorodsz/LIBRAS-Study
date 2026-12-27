# LibrasStudy — guia do repositório

Plataforma web para aprender LIBRAS com feedback da câmera em tempo real. Nasceu como TCC (2024) e está sendo evoluída para um **MVP real**: custo zero de infraestrutura, arquitetura simples, mas com práticas de segurança e desenvolvimento de mercado.

Idioma do projeto: **português** (código de domínio, mensagens de API, commits, docs).

## Estrutura

| Pasta | O que é | Situação |
|---|---|---|
| `backend/` | API em Go (stdlib `net/http`) + MySQL | Ativa — onde está o trabalho atual |
| `backend/migrations/` | SQL versionado no formato goose | Fonte da verdade do esquema |
| `backend/BACKLOG_LBS.md` | Backlog com tarefas `LBS-xxx` e critérios de aceite | Consultar antes de começar tarefa |
| `backend/ANALISE_BACKEND.md` | Explicação didática do backend (pode estar desatualizada) | Referência de estudo |
| `src/` | App React (create-react-app) com reconhecimento de gestos (handpose + fingerpose) | Legado — será migrado para Vite + TS + MediaPipe |
| `index/`, `View/`, `Js/`, `img/` | Site estático antigo (landing e login) | Legado — chama uma API antiga (`localhost:7072`) que não existe mais |

## Comandos

Backend (rodar dentro de `backend/`):

```bash
go run .                 # sobe a API em :8080 (precisa de backend/.env — ver .env.example)
go build ./...
go vet ./...
go test ./...
gofmt -l .               # deve sair vazio
go mod tidy
```

Migrations (goose, sem instalar dependência no projeto):

```bash
go run github.com/pressly/goose/v3/cmd/goose@v3.30.2 -dir migrations mysql "USER:PASS@tcp(HOST:PORT)/DB?parseTime=true" status
go run github.com/pressly/goose/v3/cmd/goose@v3.30.2 -dir migrations mysql "..." up
```

Frontend React (raiz): `npm install`, `npm start`. Node não está instalado na máquina de desenvolvimento atualmente.

## Convenções

- **Branches**: todo o desenvolvimento e os testes acontecem direto na `develop`. Quando a `develop` estiver estável, ela sobe para a `main` via PR `develop → main`. Não criar branches por tarefa (`LBS-xxx`).
- **IDs do backlog** (`LBS-xxx`) continuam sendo usados para organizar o trabalho — cite-os no corpo do commit quando fizer sentido.
- **Commits**: português, imperativo, descrevendo o que muda ("Adiciona hash de senha com bcrypt", "Corrige ..."). Pequenos e coerentes.
- **Tarefa pronta** = critérios de aceite do backlog atendidos + `gofmt`, `go vet` e `go test` passando.
- **Esquema do banco** só muda via nova migration numerada em `backend/migrations/` — nunca editar uma migration já aplicada.
- **CI** (`.github/workflows/ci.yml`): todo push na `develop`/`main` e todo PR rodam formatação, testes com `-race`, `govulncheck`, migrations e a collection do Postman em MySQL e MariaDB. Só abrir PR com o CI verde.
- **Testes** de handler usam `httptest` + repositório fake; `go test ./...` nunca depende de banco real.

## Arquitetura do backend

`middlewares` (headers de segurança → CORS → CSRF → `RequireAuth` nas rotas protegidas) → `routes` (mux com padrões `"MÉTODO /path"`) → `controllers` (só HTTP: decode, status, JSON) → `services` (regras de negócio, validação, hash) → `repositories` (SQL). O `*sql.DB` é criado **uma vez** no `main` e injetado. Respostas JSON passam pelo pacote `respond`. Erros de API no formato:

```json
{ "error": { "code": "USER_NOT_FOUND", "message": "Usuário não encontrado" } }
```

Rotas: públicas — `GET /health`, `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`; protegidas (sessão) — `GET /me`, `PUT /me`, `PUT /me/password`, `DELETE /me`. **Nunca** criar rota que receba id de usuário do cliente: o usuário vem sempre da sessão (`middlewares.SessionFromContext`).

## Regras de segurança (não negociáveis)

- Senha **sempre** com hash (bcrypt); nunca retornar senha nem hash em resposta ou log.
- Erros internos → 500 com mensagem genérica; detalhe só no log do servidor.
- SQL sempre com placeholders `?`, nunca concatenação.
- Segredos só em variáveis de ambiente; `.env` nunca é versionado (modelo em `backend/.env.example`).
- Limite de tamanho de corpo e timeouts no `http.Server`.
- Vídeo da câmera é processado **apenas no navegador** — nunca enviar imagens ao servidor (diferencial de privacidade/LGPD).
- Autenticação por sessão: token aleatório em cookie `HttpOnly`/`Secure`/`SameSite`; no banco só o SHA-256 do token. Login com resposta genérica, limite de tentativas e tempo igual para e-mail inexistente. Cadastro com limite por IP.
- Ações sensíveis (trocar e-mail/senha, excluir conta) exigem a senha atual; trocar a senha derruba as outras sessões.
- Requisições que alteram dados vindas de origens fora de `ALLOWED_ORIGINS` são bloqueadas (CSRF, `http.CrossOriginProtection`).

## Banco local e versão do Go

Nunca alterar o banco local (`libras_study`) sem confirmar com o dono. Para testar, criar um banco temporário e apagá-lo no final. Os arquivos de `migrations/` só podem ser executados pelo goose: fora dele, a parte `Down` também roda e apaga as tabelas.

A versão do Go fica no `go.mod` (hoje 1.26.12) e é baixada sozinha pelo comando `go`. Manter sempre numa versão com suporte: conferir com `go run golang.org/x/vuln/cmd/govulncheck@latest ./...` antes de abrir PR.

## Direção de produto (MVP)

Datilologia (alfabeto manual) com feedback por câmera + progresso do usuário. Próximas evoluções técnicas previstas: Postgres em free tier (Neon) se a hospedagem exigir, Vite + TypeScript, MediaPipe HandLandmarker com classificador treinado em landmarks, deploy gratuito (Cloudflare Pages/Vercel + Render/Koyeb).
